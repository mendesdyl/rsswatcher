import { describe, it, expect } from 'vitest';
import { buildHistoryRows, countTooltip, describeCheck, type HistoryItem } from './historyRows';
import type { CheckEvent } from '../../shared/types';

const item = (over: Partial<HistoryItem>): HistoryItem => ({
  feedUrl: 'https://a.example/feed', title: 'Post', link: 'https://a.example/1', checkedAt: '2026-01-01T10:00:00Z',
  matchedKeywords: [], notificationSent: false, ...over,
});
const check = (over: Partial<CheckEvent>): CheckEvent => ({
  feedUrl: 'https://a.example/feed', firstAt: '2026-01-01T09:00:00Z', lastAt: '2026-01-01T09:00:00Z', count: 1,
  newItems: 0, sent: 0, failed: 0, ...over,
});

describe('buildHistoryRows', () => {
  const items = [
    item({ title: 'Sent one', outcome: 'sent', notificationSent: true, matchedKeywords: ['rust', '*'], checkedAt: '2026-01-01T12:00:00Z' }),
    item({ title: 'Ignored', outcome: 'unmatched', checkedAt: '2026-01-01T11:00:00Z' }),
    item({ title: 'Old baseline', outcome: 'baseline', checkedAt: '2026-01-01T08:00:00Z' }),
    item({ title: 'Legacy sent', notificationSent: true, checkedAt: '2026-01-01T07:00:00Z' }),
  ];
  const checks = [check({ count: 12, firstAt: '2026-01-01T06:00:00Z', lastAt: '2026-01-01T11:30:00Z' })];

  it('Notifications shows sent and failed items only', () => {
    const rows = buildHistoryRows(items, checks, { view: 'notifications' });
    expect(rows.map((r) => r.kind === 'item' && r.title)).toEqual(['Sent one', 'Legacy sent']);
  });

  it('Activity adds checks, newest first, with merged counts', () => {
    const rows = buildHistoryRows(items, checks, { view: 'activity' });
    expect(rows.map((r) => r.kind)).toEqual(['item', 'check', 'item']);
    expect(rows[1]).toMatchObject({ kind: 'check', count: 12, at: '2026-01-01T11:30:00Z', firstAt: '2026-01-01T06:00:00Z' });
  });

  it('Everything includes unmatched and baseline items', () => {
    expect(buildHistoryRows(items, checks, { view: 'everything' })).toHaveLength(5);
  });

  it('hides * from keyword chips', () => {
    const [row] = buildHistoryRows(items, [], { view: 'notifications' });
    expect(row.kind === 'item' && row.keywords).toEqual(['rust']);
  });

  it('filters by feed and by title search (search hides checks)', () => {
    const other = item({ feedUrl: 'https://b.example/feed', title: 'B post', outcome: 'sent' });
    expect(buildHistoryRows([...items, other], checks, { view: 'activity', feedUrl: 'https://b.example/feed' })).toHaveLength(1);
    const found = buildHistoryRows(items, checks, { view: 'everything', query: 'IGNO' });
    expect(found.map((r) => r.kind === 'item' && r.title)).toEqual(['Ignored']);
  });

  it('merges adjacent repeats of the same item into one line with a count', () => {
    const repeats = [1, 2, 3].map((h) => item({ title: 'Same', outcome: 'sent', link: `https://a.example/${h}`, checkedAt: `2026-01-01T0${h}:00:00Z` }));
    const rows = buildHistoryRows(repeats, [], { view: 'notifications' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ count: 3, at: '2026-01-01T03:00:00Z', firstAt: '2026-01-01T01:00:00Z' });
  });
});

describe('describeCheck', () => {
  it('describes quiet, news, partial failure, baseline and errors', () => {
    expect(describeCheck({ newItems: 0, sent: 0, failed: 0 }).summary).toBe('Checked: no new items');
    expect(describeCheck({ newItems: 3, sent: 1, failed: 0 })).toEqual({ summary: 'Checked: 3 new items, 1 sent', tone: 'news' });
    expect(describeCheck({ newItems: 2, sent: 0, failed: 0 }).summary).toBe('Checked: 2 new items, none matched');
    expect(describeCheck({ newItems: 2, sent: 1, failed: 1 }).tone).toBe('error');
    expect(describeCheck({ newItems: 1, sent: 0, failed: 0, baseline: true }).summary).toContain('1 existing item marked as seen');
    expect(describeCheck({ newItems: 0, sent: 0, failed: 0, error: 'HTTP 500' })).toEqual({ summary: 'Check failed: HTTP 500', tone: 'error' });
  });
});

describe('countTooltip', () => {
  it('says how many times the line is in the history', () => {
    expect(countTooltip(4, 'A', 'B', (s) => s)).toBe('This line is in the history 4 times, from A to B.');
  });
});
