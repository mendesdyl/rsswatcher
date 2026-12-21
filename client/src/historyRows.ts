import type { CheckEvent, ItemOutcome } from '../../shared/types';
import { plural } from './format';

export interface HistoryItem {
  feedUrl: string;
  title: string;
  link: string;
  checkedAt: string;
  matchedKeywords: string[];
  notificationSent: boolean;
  outcome?: ItemOutcome;
}

/** Notifications: sent or failed items. Activity: those plus checks. Everything: also unmatched and baseline items. */
export type HistoryView = 'notifications' | 'activity' | 'everything';

interface RowBase {
  key: string;
  feedUrl: string;
  /** Latest time this row stands for. */
  at: string;
  firstAt: string;
  /** How many history lines this row stands for (1 = no duplicates). */
  count: number;
}

export interface ItemRow extends RowBase {
  kind: 'item';
  title: string;
  link: string;
  keywords: string[];
  outcome: ItemOutcome;
}

export interface CheckRow extends RowBase {
  kind: 'check';
  summary: string;
  tone: 'quiet' | 'news' | 'error';
}

export type HistoryRow = ItemRow | CheckRow;

export interface HistoryFilter {
  view: HistoryView;
  feedUrl?: string | null;
  query?: string;
}

export function outcomeOf(item: HistoryItem): ItemOutcome {
  return item.outcome ?? (item.notificationSent ? 'sent' : 'unmatched');
}

export function describeCheck(c: Pick<CheckEvent, 'newItems' | 'sent' | 'failed' | 'baseline' | 'error'>): { summary: string; tone: CheckRow['tone'] } {
  if (c.error) return { summary: `Check failed: ${c.error}`, tone: 'error' };
  if (c.baseline) {
    return {
      summary: c.newItems === 0
        ? 'First check: nothing new to mark. New items from now on can notify.'
        : `First check: ${plural(c.newItems, 'existing item')} marked as seen. Nothing sent.`,
      tone: 'quiet',
    };
  }
  if (c.newItems === 0) return { summary: 'Checked: no new items', tone: 'quiet' };
  const parts: string[] = [];
  if (c.sent > 0) parts.push(`${c.sent} sent`);
  if (c.failed > 0) parts.push(`${c.failed} failed to send`);
  if (parts.length === 0) parts.push('none matched');
  return {
    summary: `Checked: ${plural(c.newItems, 'new item')}, ${parts.join(', ')}`,
    tone: c.failed > 0 ? 'error' : c.sent > 0 ? 'news' : 'quiet',
  };
}

function showsItem(outcome: ItemOutcome, view: HistoryView): boolean {
  if (view === 'everything') return true;
  return outcome === 'sent' || outcome === 'failed';
}

/**
 * Builds the History tab's rows, newest first. Check events arrive already merged
 * by the server; adjacent item rows with the same feed, title and outcome are merged
 * here so repeats show as one line with a count.
 */
export function buildHistoryRows(items: readonly HistoryItem[], checks: readonly CheckEvent[], filter: HistoryFilter): HistoryRow[] {
  const query = filter.query?.trim().toLowerCase() ?? '';
  const feedOk = (url: string) => !filter.feedUrl || url === filter.feedUrl;
  const rows: HistoryRow[] = [];

  for (const item of items) {
    const outcome = outcomeOf(item);
    if (!feedOk(item.feedUrl) || !showsItem(outcome, filter.view)) continue;
    if (query && !item.title.toLowerCase().includes(query)) continue;
    rows.push({
      kind: 'item',
      key: `i:${item.feedUrl}:${item.link || item.title}:${item.checkedAt}`,
      feedUrl: item.feedUrl,
      at: item.checkedAt,
      firstAt: item.checkedAt,
      count: 1,
      title: item.title,
      link: item.link,
      keywords: item.matchedKeywords.filter((k) => k !== '*'),
      outcome,
    });
  }

  if (filter.view !== 'notifications' && !query) {
    for (const c of checks) {
      if (!feedOk(c.feedUrl)) continue;
      rows.push({
        kind: 'check',
        key: `c:${c.feedUrl}:${c.firstAt}`,
        feedUrl: c.feedUrl,
        at: c.lastAt,
        firstAt: c.firstAt,
        count: c.count,
        ...describeCheck(c),
      });
    }
  }

  // Newest first; on equal times, items above the check that found them.
  rows.sort((a, b) => {
    const d = new Date(b.at).getTime() - new Date(a.at).getTime();
    if (d !== 0) return d;
    return a.kind === b.kind ? 0 : a.kind === 'item' ? -1 : 1;
  });

  const merged: HistoryRow[] = [];
  for (const row of rows) {
    const prev = merged[merged.length - 1];
    if (
      prev && prev.kind === 'item' && row.kind === 'item'
      && prev.feedUrl === row.feedUrl && prev.title === row.title && prev.outcome === row.outcome
    ) {
      merged[merged.length - 1] = { ...prev, count: prev.count + row.count, firstAt: row.firstAt };
      continue;
    }
    merged.push(row);
  }
  return merged;
}

/** Tooltip for the count chip on the left of a merged row. */
export function countTooltip(count: number, firstAt: string, lastAt: string, fmt: (iso: string) => string): string {
  return `This line is in the history ${count} times, from ${fmt(firstAt)} to ${fmt(lastAt)}.`;
}
