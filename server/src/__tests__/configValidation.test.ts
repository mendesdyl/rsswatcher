import { describe, it, expect } from 'vitest';
import { validateAppConfig, isHttpUrl } from '../configValidation.js';

const validConfig = () => ({
  feeds: [
    {
      url: 'https://example.com/feed.xml',
      keywords: ['rust', 'node'],
      notificationSettings: { priority: 'high', ntfyTopic: 'tech' },
    },
  ],
  ntfyServerAddress: 'https://ntfy.example.com',
  checkIntervalMinutes: 15,
  defaultNtfyTopic: 'rss',
});

describe('validateAppConfig', () => {
  it('accepts a valid config', () => {
    expect(validateAppConfig(validConfig())).toEqual([]);
  });

  it('accepts a feed title and rejects a non-string one', () => {
    const ok = validConfig();
    (ok.feeds[0] as Record<string, unknown>).title = 'My feed';
    expect(validateAppConfig(ok)).toEqual([]);
    const bad = validConfig();
    (bad.feeds[0] as Record<string, unknown>).title = 42;
    expect(validateAppConfig(bad)).toContain('feeds[0].title must be a string');
  });

  it('accepts an empty feed list and numeric priorities', () => {
    const cfg = { ...validConfig(), feeds: [] };
    expect(validateAppConfig(cfg)).toEqual([]);
    cfg.feeds = [{ ...validConfig().feeds[0], notificationSettings: { priority: 5 } } as never];
    expect(validateAppConfig(cfg)).toEqual([]);
  });

  it('rejects a non-object body', () => {
    expect(validateAppConfig(null).length).toBeGreaterThan(0);
    expect(validateAppConfig([]).length).toBeGreaterThan(0);
    expect(validateAppConfig('nope').length).toBeGreaterThan(0);
  });

  it('rejects feeds that are not an array', () => {
    expect(validateAppConfig({ ...validConfig(), feeds: {} })).toContain('feeds must be an array');
  });

  it('rejects feed urls that are not http(s)', () => {
    const cfg = validConfig();
    cfg.feeds[0].url = 'ftp://example.com/feed';
    expect(validateAppConfig(cfg)).toEqual(['feeds[0].url must be a valid http or https URL']);
    cfg.feeds[0].url = 'not a url';
    expect(validateAppConfig(cfg)).toHaveLength(1);
  });

  it('rejects keywords that are not an array of strings', () => {
    const cfg = validConfig();
    (cfg.feeds[0] as { keywords: unknown }).keywords = 'rust';
    expect(validateAppConfig(cfg)).toEqual(['feeds[0].keywords must be an array of strings']);
    (cfg.feeds[0] as { keywords: unknown }).keywords = ['rust', 3];
    expect(validateAppConfig(cfg)).toEqual(['feeds[0].keywords must be an array of strings']);
  });

  it('rejects a checkIntervalMinutes that is not a positive integer', () => {
    for (const bad of [0, -5, 1.5, '15', null]) {
      const cfg = { ...validConfig(), checkIntervalMinutes: bad };
      expect(validateAppConfig(cfg)).toEqual(['checkIntervalMinutes must be a positive integer']);
    }
  });

  it('rejects an ntfyServerAddress that is not http(s)', () => {
    const cfg = { ...validConfig(), ntfyServerAddress: 'ntfy.example.com' };
    expect(validateAppConfig(cfg)).toEqual(['ntfyServerAddress must be a valid http or https URL']);
  });

  it('rejects priorities outside 1-5 or unknown names', () => {
    const cfg = validConfig();
    for (const bad of [0, 6, 2.5, 'extreme']) {
      cfg.feeds[0].notificationSettings.priority = bad as never;
      expect(validateAppConfig(cfg)).toHaveLength(1);
    }
  });

  it('rejects non-string topics', () => {
    const cfg = validConfig();
    cfg.feeds[0].notificationSettings.ntfyTopic = 42 as never;
    expect(validateAppConfig(cfg)).toEqual(['feeds[0].notificationSettings.ntfyTopic must be a string']);
    expect(validateAppConfig({ ...validConfig(), defaultNtfyTopic: ['a'] })).toEqual([
      'defaultNtfyTopic must be a string',
    ]);
  });
});

describe('isHttpUrl', () => {
  it('only allows http and https', () => {
    expect(isHttpUrl('http://localhost:8080')).toBe(true);
    expect(isHttpUrl('https://ntfy.sh')).toBe(true);
    expect(isHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isHttpUrl('')).toBe(false);
    expect(isHttpUrl(undefined)).toBe(false);
  });
});
