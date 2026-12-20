import { describe, it, expect } from 'vitest';
import {
  buildSearchText,
  getMatchedKeywords,
  itemMatchesKeywords,
} from '../feedLogic.js';
import type { RssItem } from '../types.js';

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

