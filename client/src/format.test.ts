import { describe, it, expect } from 'vitest';
import { feedName, prettyUrl, timeAgo } from './format';

describe('feedName', () => {
  it('prefers the configured name, then the feed title, then a short URL', () => {
    expect(feedName('https://www.example.com/feed/', 'Mine', 'Theirs')).toBe('Mine');
    expect(feedName('https://www.example.com/feed/', '  ', 'Theirs')).toBe('Theirs');
    expect(feedName('https://www.example.com/feed/')).toBe('example.com/feed');
  });
});

describe('prettyUrl', () => {
  it('drops protocol, www and trailing slash', () => {
    expect(prettyUrl('http://www.a.b/c/')).toBe('a.b/c');
  });
});

describe('timeAgo', () => {
  const now = Date.parse('2026-01-02T12:00:00Z');
  it('formats recent times', () => {
    expect(timeAgo('2026-01-02T11:59:50Z', now)).toBe('just now');
    expect(timeAgo('2026-01-02T11:55:00Z', now)).toBe('5 min ago');
    expect(timeAgo('2026-01-02T09:00:00Z', now)).toBe('3 h ago');
    expect(timeAgo('2026-01-01T10:00:00Z', now)).toBe('yesterday');
    expect(timeAgo(new Date(0).toISOString(), now)).toBe('never');
  });
});
