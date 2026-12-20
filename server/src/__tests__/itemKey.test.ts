import { describe, it, expect } from 'vitest';
import { getItemKey, normalizeServerAddress } from '../feedLogic.js';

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
