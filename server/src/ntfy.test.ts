import { describe, expect, it } from 'vitest';
import { buildNtfyPayload, ntfyPublishUrl } from './ntfy.js';
import type { FeedConfig, FeedItem } from './types.js';

const item: FeedItem = {
  title: 'Café ouvert 🎉',
  link: 'https://example.com/a',
  description: 'desc',
  content: '',
  summary: '',
  contentSnippet: '',
  pubDate: '',
};

function feed(over: Partial<FeedConfig['notificationSettings']> = {}): FeedConfig {
  return {
    url: 'u',
    keywords: [],
    notificationSettings: {
      usePostTitle: true,
      usePostDescription: true,
      appendLink: false,
      priority: 'default',
      includeKeywordTags: false,
      includeOpenAction: false,
      ...over,
    },
  };
}

describe('buildNtfyPayload', () => {
  it('preserves UTF-8 titles', () => {
    const p = buildNtfyPayload(item, feed(), 'def', []);
    expect(p.title).toBe('Café ouvert 🎉');
    expect(JSON.parse(JSON.stringify(p)).title).toBe('Café ouvert 🎉');
  });
  it('resolves topic', () => {
    expect(buildNtfyPayload(item, feed(), 'def', []).topic).toBe('def');
    expect(buildNtfyPayload(item, feed({ ntfyTopic: 'mine' }), 'def', []).topic).toBe('mine');
  });
  it('uses custom title/description and appends link', () => {
    const p = buildNtfyPayload(
      item,
      feed({ usePostTitle: false, customTitle: 'T', usePostDescription: false, customDescription: 'D', appendLink: true }),
      'def',
      []
    );
    expect(p.title).toBe('T');
    expect(p.message).toBe('D\n\nhttps://example.com/a');
  });
  it('maps priority to integers', () => {
    expect(buildNtfyPayload(item, feed({ priority: 'urgent' }), 'd', []).priority).toBe(5);
    expect(buildNtfyPayload(item, feed({ priority: 'min' }), 'd', []).priority).toBe(1);
  });
  it('excludes the * keyword from tags', () => {
    expect(buildNtfyPayload(item, feed({ includeKeywordTags: true }), 'd', ['*', 'a']).tags).toEqual(['a']);
    expect(buildNtfyPayload(item, feed({ includeKeywordTags: true }), 'd', ['*']).tags).toBeUndefined();
  });
  it('adds tags only when enabled and matched', () => {
    expect(buildNtfyPayload(item, feed({ includeKeywordTags: true }), 'd', ['a', 'b']).tags).toEqual(['a', 'b']);
    expect(buildNtfyPayload(item, feed({ includeKeywordTags: true }), 'd', []).tags).toBeUndefined();
    expect(buildNtfyPayload(item, feed(), 'd', ['a']).tags).toBeUndefined();
  });
  it('adds view action only when enabled and link present', () => {
    expect(buildNtfyPayload(item, feed({ includeOpenAction: true }), 'd', []).actions).toEqual([
      { action: 'view', label: 'Open', url: 'https://example.com/a' },
    ]);
    expect(buildNtfyPayload({ ...item, link: '' }, feed({ includeOpenAction: true }), 'd', []).actions).toBeUndefined();
  });
});

describe('ntfyPublishUrl', () => {
  it('trims trailing slashes', () => {
    expect(ntfyPublishUrl('https://ntfy.example.com/')).toBe('https://ntfy.example.com/');
    expect(ntfyPublishUrl('https://ntfy.example.com')).toBe('https://ntfy.example.com/');
  });
});
