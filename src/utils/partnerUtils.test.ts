import { describe, expect, it } from 'vitest';
import {
  formatInviteCode,
  generateInviteCode,
  isValidInviteCode,
  normalizeInviteCode,
} from './partnerUtils';

describe('partnerUtils', () => {
  it('generates a 6-character unambiguous uppercase invite code', () => {
    for (let i = 0; i < 20; i += 1) {
      const code = generateInviteCode();
      expect(code).toHaveLength(6);
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    }
  });

  it('normalizes and formats invite codes cleanly', () => {
    expect(normalizeInviteCode('ab3-k9p')).toBe('AB3K9P');
    expect(normalizeInviteCode('  x7 m2 q9 extra')).toBe('X7M2Q9');
    expect(formatInviteCode('ab3k9p')).toBe('AB3-K9P');
    expect(formatInviteCode('ab')).toBe('AB');
  });

  it('validates invite code length after stripping separators', () => {
    expect(isValidInviteCode('ABC-123')).toBe(true);
    expect(isValidInviteCode('abc123')).toBe(true);
    expect(isValidInviteCode('ABC-12')).toBe(false);
    expect(isValidInviteCode('')).toBe(false);
  });
});
