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
