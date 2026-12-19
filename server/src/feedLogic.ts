import { AppConfig, FeedConfig, FeedItem, RssItem } from './types.js';

/** Lowercased text of an RSS item that keywords are matched against. */
export function buildSearchText(item: RssItem): string {
  return `${item.title || ''} ${item['dc:content'] || ''} ${item.content || ''} ${item.summary || ''} ${item.contentSnippet || ''} ${item['content:encoded'] || ''}`.toLowerCase();
}

/** Keywords (case-insensitive substring) found in the given text. */
export function getMatchedKeywords(text: string, keywords: string[]): string[] {
  const lower = text.toLowerCase();
  return keywords.filter(keyword => lower.includes(keyword.toLowerCase()));
}

/** True if any keyword matches the item. Empty keyword list never matches. */
export function itemMatchesKeywords(item: RssItem, keywords: string[]): boolean {
  const text = buildSearchText(item);
  return keywords.some(keyword => text.includes(keyword.toLowerCase()));
}

/** Key used to dedupe items against Seen history (currently the guid). */
export function getDedupeKey(item: RssItem): string | undefined {
  return item.guid;
}

export interface NtfyRequest {
  url: string;
  title: string;
  body: string;
  headers: Record<string, string>;
}

/** Builds the ntfy publish request (URL, body, headers) for an item. */
export function buildNtfyRequest(
  item: FeedItem,
  matchedKeywords: string[],
  feedConfig: FeedConfig,
  config: Pick<AppConfig, 'ntfyServerAddress' | 'defaultNtfyTopic'>
): NtfyRequest {
  const settings = feedConfig.notificationSettings;
  const ntfyTopic = settings.ntfyTopic || config.defaultNtfyTopic;
  const url = `${config.ntfyServerAddress}/${ntfyTopic}`;

  const title = settings.usePostTitle ? item.title : (settings.customTitle || '');
  const sanitizedTitle = title.replace(/[^\x20-\x7E]/g, '');

  let body = settings.usePostDescription ? item.description : (settings.customDescription || '');
  if (settings.appendLink && item.link) {
    body = `${body}\n\n${item.link}`;
  }

  const headers: Record<string, string> = {
    'Title': sanitizedTitle,
    'Priority': settings.priority,
  };
  if (settings.includeKeywordTags && matchedKeywords.length > 0) {
    headers['Tags'] = matchedKeywords.join(',');
  }
  if (settings.includeOpenAction && item.link) {
    headers['Actions'] = `view, Open, ${item.link}`;
  }

  return { url, title: sanitizedTitle, body, headers };
}
