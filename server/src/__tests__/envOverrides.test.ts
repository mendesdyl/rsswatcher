import { describe, it, expect, vi } from 'vitest';
import { applyEnvOverrides, keepStoredLockedValues, readEnvOverrides } from '../envOverrides.js';
import type { AppConfig } from '../types.js';

const stored: AppConfig = { feeds: [], ntfyServerAddress: 'https://stored.example', checkIntervalMinutes: 15, defaultNtfyTopic: 'stored' };

describe('env overrides', () => {
  it('locks nothing when no variables are set', () => {
    expect(readEnvOverrides({})).toEqual({ values: {}, locked: [] });
  });

  it('reads all three settings', () => {
    const o = readEnvOverrides({
      RSS_WATCHER_NTFY_SERVER_ADDRESS: 'https://ntfy.home',
      RSS_WATCHER_DEFAULT_TOPIC: ' news ',
      RSS_WATCHER_CHECK_INTERVAL_MINUTES: '5',
    });
    expect(o.values).toEqual({ ntfyServerAddress: 'https://ntfy.home', defaultNtfyTopic: 'news', checkIntervalMinutes: 5 });
    expect(o.locked.sort()).toEqual(['checkIntervalMinutes', 'defaultNtfyTopic', 'ntfyServerAddress']);
  });

  it('ignores an invalid interval with a warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(readEnvOverrides({ RSS_WATCHER_CHECK_INTERVAL_MINUTES: '0' }).locked).toEqual([]);
    expect(readEnvOverrides({ RSS_WATCHER_CHECK_INTERVAL_MINUTES: '2.5' }).locked).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('applies overrides on top of stored config', () => {
    const o = readEnvOverrides({ RSS_WATCHER_DEFAULT_TOPIC: 'env-topic' });
    expect(applyEnvOverrides(stored, o)).toMatchObject({ defaultNtfyTopic: 'env-topic', ntfyServerAddress: 'https://stored.example' });
  });

  it('never writes env values back: locked keys keep their stored value on save', () => {
    const o = readEnvOverrides({ RSS_WATCHER_DEFAULT_TOPIC: 'env-topic' });
    const incoming: AppConfig = { ...stored, defaultNtfyTopic: 'env-topic', ntfyServerAddress: 'https://new.example' };
    expect(keepStoredLockedValues(incoming, stored, o)).toMatchObject({ defaultNtfyTopic: 'stored', ntfyServerAddress: 'https://new.example' });
  });
});
