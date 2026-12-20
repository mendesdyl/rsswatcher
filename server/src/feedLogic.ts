import { RssItem } from './types.js';

/** Lowercased text of an RSS item that keywords are matched against. */
export function buildSearchText(item: RssItem): string {
  return `${item.title || ''} ${item['dc:content'] || ''} ${item.content || ''} ${item.summary || ''} ${item.contentSnippet || ''} ${item['content:encoded'] || ''}`.toLowerCase();
}

/** Keyword that matches every item (bare `*` only, no globs). */
export const MATCH_ALL_KEYWORD = '*';

/**
 * Returns the keywords that match the given text.
 * - Empty (or whitespace-only) keywords never match.
 * - A keyword that is exactly `*` matches every item.
 * - Everything else is a case-insensitive substring match.
 */
export function matchKeywords(text: string, keywords: string[]): string[] {
  const lowered = text.toLowerCase();
  return keywords.filter(keyword => {
    if (keyword.trim() === '') return false;
    if (keyword === MATCH_ALL_KEYWORD) return true;
    return lowered.includes(keyword.toLowerCase());
  });
}

/** Keywords suitable for the ntfy Tags header (`*` is excluded). */
export function tagKeywords(matchedKeywords: string[]): string[] {
  return matchedKeywords.filter(keyword => keyword !== MATCH_ALL_KEYWORD);
}

export type BaselineDecision = 'baseline' | 'normal';

/**
 * Decides how to treat a successful fetch of a feed.
 * - Feeds already marked baselined are processed normally.
 * - Feeds that already have history entries (pre-baseline installs) count as
 *   baselined (migration) and are processed normally.
 * - Otherwise this is the first successful fetch: baseline it.
 * A failed fetch never reaches this decision, so it is never baselined.
 */
export function decideBaseline(
  feedUrl: string,
  baselinedFeeds: ReadonlySet<string> | readonly string[],
  hasHistoryEntries: boolean
): BaselineDecision {
  const baselined = Array.isArray(baselinedFeeds)
    ? (baselinedFeeds as readonly string[]).includes(feedUrl)
    : (baselinedFeeds as ReadonlySet<string>).has(feedUrl);
  if (baselined || hasHistoryEntries) return 'normal';
  return 'baseline';
}

/** True if any keyword matches the item. Empty keyword list never matches. */
export function itemMatchesKeywords(item: RssItem, keywords: string[]): boolean {
  return matchKeywords(buildSearchText(item), keywords).length > 0;
}

/**
 * Pure helpers used by FeedMonitor. Kept free of I/O so they can be unit tested.
 */

/**
 * Returns the key used to remember an item as Seen: its guid, falling back to
 * its link. Returns null when the item has neither (it cannot be tracked).
 */
export function getItemKey(item: { guid?: string | null; link?: string | null }): string | null {
  const guid = typeof item.guid === 'string' ? item.guid.trim() : '';
  if (guid) return guid;
  const link = typeof item.link === 'string' ? item.link.trim() : '';
  if (link) return link;
  return null;
}

/**
 * Trims whitespace and removes trailing slashes from an ntfy server address so
 * that `${address}/${topic}` builds a valid URL.
 */
export function normalizeServerAddress(address: string): string {
  return address.trim().replace(/\/+$/, '');
}
