import { describe, it, expect } from 'vitest';
import { effectiveTopic } from './effectiveTopic';

describe('effectiveTopic', () => {
  it('uses the feed topic when set', () => {
    expect(effectiveTopic({ notificationSettings: { ntfyTopic: 'mine' } }, 'def')).toBe('mine');
  });
  it('falls back to the default topic', () => {
    expect(effectiveTopic({ notificationSettings: {} }, 'def')).toBe('def');
    expect(effectiveTopic({ notificationSettings: { ntfyTopic: '  ' } }, 'def')).toBe('def');
  });
});
