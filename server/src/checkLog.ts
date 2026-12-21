import fs from 'fs';
import path from 'path';
import type { CheckEvent } from 'shared/types.js';
import { writeFileAtomic } from './atomicWrite.js';

export const MAX_CHECK_EVENTS = 500;

export type CheckResult = Omit<CheckEvent, 'firstAt' | 'lastAt' | 'count'> & { at: string };

function sameResult(a: CheckEvent, b: CheckResult): boolean {
  return a.newItems === b.newItems
    && a.sent === b.sent
    && a.failed === b.failed
    && Boolean(a.baseline) === Boolean(b.baseline)
    && (a.error ?? '') === (b.error ?? '');
}

/**
 * Adds a check result to the log (newest first). If the latest event for the same
 * feed had the same result, it is merged into that event instead of adding a line.
 * Returns a new array capped at `max` events.
 */
export function recordCheck(events: readonly CheckEvent[], result: CheckResult, max = MAX_CHECK_EVENTS): CheckEvent[] {
  const { at, ...rest } = result;
  const index = events.findIndex((e) => e.feedUrl === result.feedUrl);
  if (index !== -1 && sameResult(events[index], result)) {
    const merged: CheckEvent = { ...events[index], lastAt: at, count: events[index].count + 1 };
    return [merged, ...events.slice(0, index), ...events.slice(index + 1)].slice(0, max);
  }
  const event: CheckEvent = { ...rest, firstAt: at, lastAt: at, count: 1 };
  if (!event.baseline) delete event.baseline;
  if (!event.error) delete event.error;
  return [event, ...events].slice(0, max);
}

/** Persists the check log to check-log.json in the data directory. */
export class CheckLogManager {
  private events: CheckEvent[] = [];
  private readonly file: string;
  private writing: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    this.file = path.join(dataDir, 'check-log.json');
    try {
      if (fs.existsSync(this.file)) {
        const data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        if (Array.isArray(data?.events)) this.events = data.events;
      }
    } catch (error) {
      console.error('Failed to load check log:', error);
    }
  }

  public record(result: CheckResult) {
    this.events = recordCheck(this.events, result);
    const snapshot = JSON.stringify({ events: this.events }, null, 2);
    // Serialize writes so an older snapshot never lands after a newer one.
    this.writing = this.writing
      .then(() => writeFileAtomic(this.file, snapshot))
      .catch((error) => console.error('Error saving check log:', error));
  }

  public getEvents(): CheckEvent[] {
    return [...this.events];
  }

  /** Drops events for feeds that are no longer configured. */
  public forgetFeedsExcept(urls: ReadonlySet<string>) {
    const kept = this.events.filter((e) => urls.has(e.feedUrl));
    if (kept.length !== this.events.length) {
      this.events = kept;
      const snapshot = JSON.stringify({ events: this.events }, null, 2);
      this.writing = this.writing
        .then(() => writeFileAtomic(this.file, snapshot))
        .catch((error) => console.error('Error saving check log:', error));
    }
  }
}
