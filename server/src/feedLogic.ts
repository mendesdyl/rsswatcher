/** Keyword that matches every item. */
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
