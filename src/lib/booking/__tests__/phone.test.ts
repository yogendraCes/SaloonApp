import { describe, expect, it } from 'vitest';
import { normalizePhoneE164 } from '../phone';

describe('normalizePhoneE164', () => {
  it('normalizes 10-digit Indian mobile numbers to +91', () => {
    expect(normalizePhoneE164('9876543210')).toBe('+919876543210');
    expect(normalizePhoneE164('098765 43210')).toBe('+919876543210');
    expect(normalizePhoneE164('91-98765-43210')).toBe('+919876543210');
  });

  it('preserves valid E.164 international numbers', () => {
    expect(normalizePhoneE164('+14155552671')).toBe('+14155552671');
  });

  it('rejects invalid phone strings', () => {
    expect(normalizePhoneE164('12345')).toBeNull();
    expect(normalizePhoneE164('abc')).toBeNull();
  });
});
