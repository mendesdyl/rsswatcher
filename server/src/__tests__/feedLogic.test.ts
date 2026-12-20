import { describe, it, expect } from 'vitest';
import {
  buildSearchText,
  itemMatchesKeywords,
  matchKeywords,
  tagKeywords,
  decideBaseline,
  getItemKey,
  normalizeServerAddress,
} from '../feedLogic.js';
import type { RssItem } from '../types.js';

describe('itemMatchesKeywords', () => {
  it('matches case-insensitively as substring', () => {
    const item: RssItem = { title: 'Big NEWS today' };
    expect(itemMatchesKeywords(item, ['news'])).toBe(true);
    expect(itemMatchesKeywords(item, ['NEW'])).toBe(true);
    expect(itemMatchesKeywords(item, ['sports'])).toBe(false);
  });

  it('never matches with empty keywords', () => {
    expect(itemMatchesKeywords({ title: 'anything' }, [])).toBe(false);
  });

  it('matches every item with *', () => {
    expect(itemMatchesKeywords({ title: 'anything' }, ['*'])).toBe(true);
  });

  it('searches content fields too', () => {
    const item = { title: 't', 'content:encoded': 'secret word' } as RssItem;
    expect(buildSearchText(item)).toContain('secret word');
    expect(itemMatchesKeywords(item, ['secret'])).toBe(true);
  });
});

describe('matchKeywords', () => {
  it('never matches with empty keywords', () => {
    expect(matchKeywords('anything', [])).toEqual([]);
    expect(matchKeywords('anything', [''])).toEqual([]);
    expect(matchKeywords('anything', ['  '])).toEqual([]);
  });
  it('matches * against every item', () => {
    expect(matchKeywords('whatever', ['*'])).toEqual(['*']);
    expect(matchKeywords('', ['*'])).toEqual(['*']);
  });
  it('is case-insensitive substring', () => {
    expect(matchKeywords('Hello World', ['world', 'nope'])).toEqual(['world']);
    expect(matchKeywords('hello', ['HELL'])).toEqual(['HELL']);
  });
  it('treats * inside a keyword literally (no globs)', () => {
    expect(matchKeywords('foobar', ['foo*'])).toEqual([]);
  });
});

describe('tagKeywords', () => {
  it('excludes *', () => {
    expect(tagKeywords(['*', 'a'])).toEqual(['a']);
    expect(tagKeywords(['*'])).toEqual([]);
  });
});

describe('decideBaseline', () => {
  it('baselines a new feed', () => {
    expect(decideBaseline('u', new Set(), false)).toBe('baseline');
  });
  it('is normal once baselined', () => {
    expect(decideBaseline('u', new Set(['u']), false)).toBe('normal');
    expect(decideBaseline('u', ['u'], false)).toBe('normal');
  });
  it('treats feeds with existing history as baselined (migration)', () => {
    expect(decideBaseline('u', new Set(), true)).toBe('normal');
  });
  it('treats a changed URL as a new feed', () => {
    expect(decideBaseline('u2', new Set(['u']), false)).toBe('baseline');
  });
  it('baselines an empty feed so a later item notifies (decision is per-marker, not per-items)', () => {
    // First fetch of an empty feed: baseline decision, then marked baselined.
    const baselined = new Set<string>();
    expect(decideBaseline('u', baselined, false)).toBe('baseline');
    baselined.add('u');
    expect(decideBaseline('u', baselined, false)).toBe('normal');
  });
  it('a failed fetch never reaches the decision, so the feed stays unbaselined', () => {
    const baselined = new Set<string>();
    // no markBaselined call on failure
    expect(decideBaseline('u', baselined, false)).toBe('baseline');
  });
});

describe('getItemKey', () => {
  it('prefers guid', () => {
    expect(getItemKey({ guid: 'abc', link: 'https://x.test/1' })).toBe('abc');
  });

  it('falls back to link when guid is missing or blank', () => {
    expect(getItemKey({ link: 'https://x.test/1' })).toBe('https://x.test/1');
    expect(getItemKey({ guid: '   ', link: 'https://x.test/1' })).toBe('https://x.test/1');
  });

  it('trims surrounding whitespace', () => {
    expect(getItemKey({ guid: '  abc  ' })).toBe('abc');
  });

  it('returns null when neither guid nor link is usable', () => {
    expect(getItemKey({})).toBeNull();
    expect(getItemKey({ guid: '', link: '  ' })).toBeNull();
    expect(getItemKey({ guid: null, link: null })).toBeNull();
  });
});

describe('normalizeServerAddress', () => {
  it('removes trailing slashes', () => {
    expect(normalizeServerAddress('https://ntfy.example.com/')).toBe('https://ntfy.example.com');
    expect(normalizeServerAddress('https://ntfy.example.com///')).toBe('https://ntfy.example.com');
  });

  it('trims whitespace', () => {
    expect(normalizeServerAddress('  https://ntfy.sh  ')).toBe('https://ntfy.sh');
    expect(normalizeServerAddress(' https://ntfy.sh/ ')).toBe('https://ntfy.sh');
  });

  it('leaves a clean address unchanged', () => {
    expect(normalizeServerAddress('https://ntfy.sh')).toBe('https://ntfy.sh');
  });
});
