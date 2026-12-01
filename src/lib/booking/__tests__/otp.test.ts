import { describe, expect, it, vi, beforeEach } from 'vitest';

describe('OTP token signing and verification', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-secret-for-test');
    vi.stubEnv('SERVER_OTP_SECRET', '0123456789abcdef0123456789abcdef');
  });

  it('signs and verifies valid OTP verification tokens and rejects tampering', async () => {
    const { signOtpVerificationToken, verifyOtpVerificationToken } = await import('../otp');
    const token = signOtpVerificationToken({
      salonId: 'salon-1',
      phoneE164: '+919876543210',
      challengeId: 'ch-1',
    });

    const claims = verifyOtpVerificationToken(token);
    expect(claims?.salonId).toBe('salon-1');
    expect(claims?.phoneE164).toBe('+919876543210');

    const tampered = `${token.slice(0, -2)}xx`;
    expect(verifyOtpVerificationToken(tampered)).toBeNull();
  });

  it('rejects expired OTP verification tokens', async () => {
    const { signOtpVerificationToken, verifyOtpVerificationToken } = await import('../otp');
    const expiredToken = signOtpVerificationToken(
      {
        salonId: 'salon-1',
        phoneE164: '+919876543210',
        challengeId: 'ch-1',
      },
      -10,
    );
    expect(verifyOtpVerificationToken(expiredToken)).toBeNull();
  });
});
