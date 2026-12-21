import fs from 'fs';
import path from 'path';
import { PostHistory, FeedHistoryEntry, ItemOutcome } from './types.js';
import { DEFAULT_DATA_DIR } from './constants.js';

const DATA_DIR = process.env.RSS_WATCHER_DATA_DIR || DEFAULT_DATA_DIR;
const POST_HISTORY_FILE = path.join(DATA_DIR, 'history.json');
// Kept separate from history.json so the existing history format is unchanged.
const BASELINED_FEEDS_FILE = path.join(DATA_DIR, 'baselined-feeds.json');

export class PostHistoryManager {
    private history: PostHistory = {};
    private baselinedFeeds = new Set<string>();

    constructor() {
        this.loadHistory();
        this.loadBaselinedFeeds();
    }

    private loadBaselinedFeeds() {
        try {
            if (fs.existsSync(BASELINED_FEEDS_FILE)) {
                const data = JSON.parse(fs.readFileSync(BASELINED_FEEDS_FILE, 'utf-8'));
                if (Array.isArray(data?.baselinedFeeds)) {
                    this.baselinedFeeds = new Set(data.baselinedFeeds.filter((u: unknown) => typeof u === 'string'));
                }
            }
        } catch (error) {
            console.error('Failed to load baselined feeds:', error);
        }
    }

    private saveBaselinedFeeds() {
        try {
            fs.writeFileSync(BASELINED_FEEDS_FILE, JSON.stringify({ baselinedFeeds: [...this.baselinedFeeds] }, null, 2));
        } catch (error) {
            console.error('Error saving baselined feeds:', error);
        }
    }

    public getBaselinedFeeds(): ReadonlySet<string> {
        return this.baselinedFeeds;
    }

    public markBaselined(feedUrl: string) {
        if (this.baselinedFeeds.has(feedUrl)) return;
        this.baselinedFeeds.add(feedUrl);
        this.saveBaselinedFeeds();
    }

    public hasHistoryForFeed(feedUrl: string): boolean {
        return Object.values(this.history).some(entry => entry.feedUrl === feedUrl);
    }

    private loadHistory(): PostHistory {
        try {
            if (fs.existsSync(POST_HISTORY_FILE)) {
                const data = fs.readFileSync(POST_HISTORY_FILE, 'utf-8');
                this.history = JSON.parse(data);
            }
        } catch (error) {
            console.error('Failed to load post history:', error);
        }
        return this.history;
    }

    private saveHistory() {
        try {
            fs.writeFileSync(POST_HISTORY_FILE, JSON.stringify(this.history, null, 2));
        } catch (error) {
            console.error('Error saving post history:', error);
        }
    }

    public isPostChecked(guid: string): boolean {
        return guid in this.history;
    }

    public addCheckedPost(guid: string, feedUrl: string, title: string, link: string, matchedKeywords: string[] = [], outcome: ItemOutcome = 'unmatched', save = true) {
        this.history[guid] = {
            feedUrl,
            checkedAt: new Date().toISOString(),
            title,
            link,
            matchedKeywords,
            notificationSent: outcome === 'sent',
            outcome
        };
        if (save) this.saveHistory();
    }

    /** Writes history.json; use after a batch of addCheckedPost(..., save = false). */
    public flush() {
        this.saveHistory();
    }

    public getPostHistoryEntries(): FeedHistoryEntry[] {
        return Object.values(this.history).map((entry): FeedHistoryEntry => ({
            feedUrl: entry.feedUrl,
            title: entry.title,
            link: entry.link,
            checkedAt: entry.checkedAt,
            matchedKeywords: entry.matchedKeywords,
            notificationSent: entry.notificationSent,
            outcome: entry.outcome ?? (entry.notificationSent ? 'sent' : 'unmatched'),
            pubDate: entry.checkedAt,
            description: '',
            content: '',
            summary: '',
            contentSnippet: ''
        })).sort((a, b) => new Date(b.checkedAt).getTime() - new Date(a.checkedAt).getTime());
    }

    public getHistory(): PostHistory {
        return this.history;
    }
} 