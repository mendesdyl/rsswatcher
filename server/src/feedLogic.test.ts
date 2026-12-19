import { describe, it, expect } from 'vitest';
import { matchKeywords, tagKeywords, decideBaseline } from './feedLogic.js';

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
