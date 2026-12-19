import { describe, it, expect } from 'vitest';
import {
  buildSearchText,
  getMatchedKeywords,
  itemMatchesKeywords,
  getDedupeKey,
  buildNtfyRequest,
} from '../feedLogic.js';
import type { FeedConfig, FeedItem, RssItem } from '../types.js';

const feedItem: FeedItem = {
  title: 'Hello World',
  link: 'https://example.com/post',
  description: 'A description',
  content: 'content',
  summary: 'summary',
  contentSnippet: 'snippet',
  pubDate: '',
};

const feedConfig = (overrides: Partial<FeedConfig['notificationSettings']> = {}): FeedConfig => ({
  url: 'https://example.com/feed',
  keywords: ['hello'],
  notificationSettings: {
    usePostTitle: true,
    usePostDescription: true,
    appendLink: false,
    priority: 'default',
    includeKeywordTags: false,
    includeOpenAction: false,
    ...overrides,
  },
});

const server = { ntfyServerAddress: 'https://ntfy.example', defaultNtfyTopic: 'rss' };

describe('keyword matching', () => {
  it('matches case-insensitively as substring', () => {
    const item: RssItem = { title: 'Big NEWS today' };
    expect(itemMatchesKeywords(item, ['news'])).toBe(true);
    expect(itemMatchesKeywords(item, ['NEW'])).toBe(true);
    expect(itemMatchesKeywords(item, ['sports'])).toBe(false);
  });

  it('never matches with empty keywords', () => {
    expect(itemMatchesKeywords({ title: 'anything' }, [])).toBe(false);
  });

  it('searches content fields too', () => {
    const item = { title: 't', 'content:encoded': 'secret word' } as RssItem;
    expect(buildSearchText(item)).toContain('secret word');
    expect(itemMatchesKeywords(item, ['secret'])).toBe(true);
  });

  it('returns the matched keywords', () => {
    expect(getMatchedKeywords('Foo and BAR', ['foo', 'bar', 'baz'])).toEqual(['foo', 'bar']);
  });
});

describe('dedupe key', () => {
  it('is the guid', () => {
    expect(getDedupeKey({ guid: 'abc', link: 'x' })).toBe('abc');
  });
  it('is undefined without a guid (current behavior)', () => {
    expect(getDedupeKey({ link: 'x' })).toBeUndefined();
  });
});

describe('buildNtfyRequest', () => {
  it('uses default topic and post title/description', () => {
    const req = buildNtfyRequest(feedItem, [], feedConfig(), server);
    expect(req.url).toBe('https://ntfy.example/rss');
    expect(req.body).toBe('A description');
    expect(req.headers).toEqual({ Title: 'Hello World', Priority: 'default' });
  });

  it('prefers the per-feed topic', () => {
    const req = buildNtfyRequest(feedItem, [], feedConfig({ ntfyTopic: 'special' }), server);
    expect(req.url).toBe('https://ntfy.example/special');
  });

  it('uses custom title and description when configured', () => {
    const req = buildNtfyRequest(
      feedItem,
      [],
      feedConfig({ usePostTitle: false, customTitle: 'Custom', usePostDescription: false, customDescription: 'Body' }),
      server
    );
    expect(req.headers.Title).toBe('Custom');
    expect(req.body).toBe('Body');
  });

  it('appends link, tags and open action', () => {
    const req = buildNtfyRequest(
      feedItem,
      ['a', 'b'],
      feedConfig({ appendLink: true, includeKeywordTags: true, includeOpenAction: true, priority: 'high' }),
      server
    );
    expect(req.body).toBe('A description\n\nhttps://example.com/post');
    expect(req.headers.Tags).toBe('a,b');
    expect(req.headers.Actions).toBe('view, Open, https://example.com/post');
    expect(req.headers.Priority).toBe('high');
  });

  it('omits Tags when there are no matched keywords', () => {
    const req = buildNtfyRequest(feedItem, [], feedConfig({ includeKeywordTags: true }), server);
    expect(req.headers.Tags).toBeUndefined();
  });

  it('strips non-ASCII characters from the title (current behavior)', () => {
    const req = buildNtfyRequest({ ...feedItem, title: 'Café ☕ news' }, [], feedConfig(), server);
    expect(req.headers.Title).toBe('Caf  news');
  });
});
