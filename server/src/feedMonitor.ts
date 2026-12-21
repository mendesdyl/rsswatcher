import Parser from 'rss-parser';
import cron from 'node-cron';
import { FeedItem, FeedStatus, FeedHistory, FeedHistoryEntry, RssItemCustomFields, RssItem, FeedConfig, ItemOutcome, CheckEvent } from './types.js';
import { ConfigManager, DATA_DIR } from './config.js';
import { CheckLogManager } from './checkLog.js';
import { buildNtfyPayload, publishToNtfy } from './ntfy.js';
import { PostHistoryManager } from './postHistory.js';
import { buildSearchText, matchKeywords, itemMatchesKeywords, getItemKey, decideBaseline } from './feedLogic.js';
import { buildAuthHeader, resolveCredentials } from './ntfyAuth.js';

export class FeedMonitor {
  private parser: Parser<object, RssItemCustomFields>;
  private configManager: ConfigManager;
  private cronJob?: cron.ScheduledTask;
  private status: Record<string, FeedStatus> = {};
  private history: FeedHistory = {
    entries: [],
    maxEntries: 1000 // Store up to 1000 entries
  };
  private postHistoryManager: PostHistoryManager;
  private checkLog: CheckLogManager;

  constructor(configManager: ConfigManager) {
    this.parser = new Parser<object, RssItemCustomFields>({
      customFields: {
        item: [
          ['dc:content', 'dc:content'],
          ['content:encoded', 'content:encoded']
        ]
      }
    });
    this.configManager = configManager;
    this.postHistoryManager = new PostHistoryManager();
    this.checkLog = new CheckLogManager(DATA_DIR);
    
    // Initialize status for configured feeds
    const config = this.configManager.getConfig();
    config.feeds.forEach((feed: FeedConfig) => {
      this.status[feed.url] = {
        lastCheck: new Date(0).toISOString(),
        isChecking: false,
        error: undefined
      };
    });
    
    this.setupCronJob();
  }

  private setupCronJob() {
    const config = this.configManager.getConfig();
    if (this.cronJob) {
      this.cronJob.stop();
    }

    // Ensure we have a valid check interval
    const checkInterval = Math.max(1, config.checkIntervalMinutes || 15);

    // Convert minutes to cron expression
    const cronExpression = `*/${checkInterval} * * * *`;
    this.cronJob = cron.schedule(cronExpression, () => {
      this.checkFeeds().catch(console.error);
    });
  }

  private async checkFeed(url: string, keywords: string[]): Promise<void> {
    const config = this.configManager.getConfig();
    const feedConfig = config.feeds.find(f => f.url === url);
    if (!feedConfig) return;

    const previousTitle = this.status[url]?.feedTitle;
    this.status[url] = {
      lastCheck: new Date().toISOString(),
      isChecking: true,
      feedTitle: previousTitle
    };

    try {
      const feed = await this.parser.parseURL(url);
      const feedTitle = (feed.title || '').trim() || previousTitle;

      // Items not Seen before, deduped within this fetch.
      const newItems: { key: string; item: RssItem }[] = [];
      const keysInThisFetch = new Set<string>();
      for (const item of feed.items as RssItem[]) {
        const key = getItemKey(item);
        if (!key) {
          console.warn(`⚠️ Skipping item with no guid or link in feed ${url}: "${item.title || ''}"`);
          continue;
        }
        if (this.postHistoryManager.isPostChecked(key) || keysInThisFetch.has(key)) continue;
        keysInThisFetch.add(key);
        newItems.push({ key, item });
      }

      // Baseline: first successful fetch of a new feed marks everything Seen, sends nothing.
      const decision = decideBaseline(
        url,
        this.postHistoryManager.getBaselinedFeeds(),
        this.postHistoryManager.hasHistoryForFeed(url)
      );
      if (decision === 'baseline') {
        for (const { key, item } of newItems) {
          this.postHistoryManager.addCheckedPost(
            key, url, (item.title || '').trim(), item.link || '',
            matchKeywords(buildSearchText(item), keywords), 'baseline', false
          );
        }
        this.postHistoryManager.flush();
        this.postHistoryManager.markBaselined(url);
        const at = new Date().toISOString();
        this.checkLog.record({ feedUrl: url, at, newItems: newItems.length, sent: 0, failed: 0, baseline: true });
        this.status[url] = { lastCheck: at, isChecking: false, feedTitle };
        return;
      }
      this.postHistoryManager.markBaselined(url);

      let sent = 0;
      let failed = 0;
      const checkedAt = new Date().toISOString();
      for (const { key, item } of newItems) {
        const title = (item.title || '').trim();
        const link = item.link || '';
        const matchedKeywords = matchKeywords(buildSearchText(item), keywords);
        let outcome: ItemOutcome = 'unmatched';

        if (itemMatchesKeywords(item, keywords)) {
          const feedItem: FeedItem = {
            title,
            link,
            description: item['dc:content'] || item['content:encoded'] || item.content || item.summary || item.contentSnippet || '',
            content: item['dc:content'] || item['content:encoded'] || item.content || '',
            summary: item.summary || '',
            contentSnippet: item.contentSnippet || '',
            pubDate: item.pubDate || ''
          };
          const ok = await this.sendNotification(feedItem, matchedKeywords, feedConfig);
          outcome = ok ? 'sent' : 'failed';
          if (ok) sent++; else failed++;
          this.addToHistory({ ...feedItem, feedUrl: url, checkedAt, notificationSent: ok, matchedKeywords, outcome });
        }

        // Seen either way, so a failed send is not retried on every check.
        this.postHistoryManager.addCheckedPost(key, url, title, link, matchedKeywords, outcome, false);
      }
      if (newItems.length > 0) this.postHistoryManager.flush();

      this.checkLog.record({ feedUrl: url, at: checkedAt, newItems: newItems.length, sent, failed });
      this.status[url] = {
        lastCheck: checkedAt,
        isChecking: false,
        feedTitle
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      const at = new Date().toISOString();
      this.checkLog.record({ feedUrl: url, at, newItems: 0, sent: 0, failed: 0, error: message });
      this.status[url] = {
        lastCheck: at,
        isChecking: false,
        error: message,
        feedTitle: previousTitle
      };
      console.error(`Error checking feed ${url}:`, error);
    }
  }

  private addToHistory(entry: FeedHistoryEntry) {
    this.history.entries.unshift(entry);
    if (this.history.entries.length > this.history.maxEntries) {
      this.history.entries.pop();
    }
  }

  /** Returns true if ntfy accepted the notification. */
  private async sendNotification(item: FeedItem, matchedKeywords: string[], feedConfig: FeedConfig): Promise<boolean> {
    const config = this.configManager.getConfig();
    const payload = buildNtfyPayload(item, feedConfig, config.defaultNtfyTopic, matchedKeywords);

    try {
      console.log(`🔔 Sending notification: "${payload.title}" to ${config.ntfyServerAddress} (topic ${payload.topic})`);
      const authHeader = buildAuthHeader(resolveCredentials(config.ntfyAuth, this.configManager.getSecrets()));
      await publishToNtfy(config.ntfyServerAddress, payload, authHeader);
      return true;
    } catch (error) {
      console.error(`❌ Failed to send "${payload.title}"\n  → Error: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }

  public async checkFeeds(): Promise<void> {
    const config = this.configManager.getConfig();
    const checkPromises = config.feeds.map((feed: FeedConfig) => 
      this.checkFeed(feed.url, feed.keywords)
    );
    await Promise.all(checkPromises);
  }

  public getStatus(): Record<string, FeedStatus> {
    return { ...this.status };
  }

  public updateConfig() {
    const config = this.configManager.getConfig();
    this.setupCronJob();
    
    // Get current config and URLs
    const configuredUrls = new Set(config.feeds.map((feed: FeedConfig) => feed.url));
    
    this.checkLog.forgetFeedsExcept(configuredUrls);

    // Remove status entries for feeds that are no longer in the config
    Object.keys(this.status).forEach(url => {
      if (!configuredUrls.has(url)) {
        delete this.status[url];
      }
    });
    
    // Initialize status entries for all configured feeds
    config.feeds.forEach((feed: FeedConfig) => {
      if (!this.status[feed.url]) {
        this.status[feed.url] = {
          lastCheck: new Date(0).toISOString(),
          isChecking: false,
          error: undefined
        };
      }
    });
  }

  public stop() {
    if (this.cronJob) {
      this.cronJob.stop();
    }
  }

  public getHistory(): FeedHistory {
    return { ...this.history };
  }

  public getPostHistoryEntries(): FeedHistoryEntry[] {
    return this.postHistoryManager.getPostHistoryEntries();
  }

  public getCheckEvents(): CheckEvent[] {
    return this.checkLog.getEvents();
  }

  /** Throws if ntfy did not accept the notification. */
  public async sendTestNotification(topic?: string): Promise<void> {
    const config = this.configManager.getConfig();
    const testItem: FeedItem = {
      title: "Test Notification",
      description: "This is a test notification from your RSS Feed Monitor",
      content: "This is a test notification from your RSS Feed Monitor",
      summary: "This is a test notification from your RSS Feed Monitor",
      contentSnippet: "This is a test notification from your RSS Feed Monitor",
      link: config.ntfyServerAddress,
      pubDate: new Date().toISOString()
    };

    const testConfig: FeedConfig = {
      url: "test",
      keywords: [],
      notificationSettings: {
        usePostTitle: true,
        usePostDescription: true,
        appendLink: true,
        priority: 'default',
        includeKeywordTags: true,
        includeOpenAction: true,
        ntfyTopic: topic || config.defaultNtfyTopic
      }
    };

    const ok = await this.sendNotification(testItem, ["keyword1", "keyword2"], testConfig);
    if (!ok) throw new Error('ntfy did not accept the test notification');
  }
} 