import { describe, it, expect } from 'vitest';
import { recordCheck, type CheckResult } from '../checkLog.js';
import type { CheckEvent } from 'shared/types.js';

const quiet = (feedUrl: string, at: string): CheckResult => ({ feedUrl, at, newItems: 0, sent: 0, failed: 0 });

describe('recordCheck', () => {
  it('adds a first event with count 1', () => {
    const events = recordCheck([], quiet('a', '2026-01-01T00:00:00Z'));
    expect(events).toEqual([{ feedUrl: 'a', firstAt: '2026-01-01T00:00:00Z', lastAt: '2026-01-01T00:00:00Z', count: 1, newItems: 0, sent: 0, failed: 0 }]);
  });

  it('merges consecutive checks of a feed with the same result', () => {
    let events: CheckEvent[] = [];
    events = recordCheck(events, quiet('a', '2026-01-01T00:00:00Z'));
    events = recordCheck(events, quiet('a', '2026-01-01T00:15:00Z'));
    events = recordCheck(events, quiet('a', '2026-01-01T00:30:00Z'));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ count: 3, firstAt: '2026-01-01T00:00:00Z', lastAt: '2026-01-01T00:30:00Z' });
  });

  it('merges per feed even when other feeds are checked in between, and moves the line to the top', () => {
    let events: CheckEvent[] = [];
    events = recordCheck(events, quiet('a', 't1'));
    events = recordCheck(events, quiet('b', 't1'));
    events = recordCheck(events, quiet('a', 't2'));
    expect(events.map((e) => [e.feedUrl, e.count])).toEqual([['a', 2], ['b', 1]]);
  });

  it('starts a new line when the result changes, and does not merge into older lines', () => {
    let events: CheckEvent[] = [];
    events = recordCheck(events, quiet('a', 't1'));
    events = recordCheck(events, { feedUrl: 'a', at: 't2', newItems: 2, sent: 1, failed: 0 });
    events = recordCheck(events, quiet('a', 't3'));
    expect(events.map((e) => [e.newItems, e.count])).toEqual([[0, 1], [2, 1], [0, 1]]);
  });

  it('treats different errors as different results', () => {
    let events: CheckEvent[] = [];
    events = recordCheck(events, { ...quiet('a', 't1'), error: 'HTTP 500' });
    events = recordCheck(events, { ...quiet('a', 't2'), error: 'HTTP 500' });
    events = recordCheck(events, { ...quiet('a', 't3'), error: 'timeout' });
    expect(events.map((e) => [e.error, e.count])).toEqual([['timeout', 1], ['HTTP 500', 2]]);
  });

  it('caps the log length', () => {
    let events: CheckEvent[] = [];
    for (let i = 0; i < 5; i++) events = recordCheck(events, { feedUrl: 'a', at: `t${i}`, newItems: i, sent: 0, failed: 0 }, 3);
    expect(events.map((e) => e.newItems)).toEqual([4, 3, 2]);
  });
});
