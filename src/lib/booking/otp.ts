import crypto from 'crypto';
import { getServerSupabaseEnv } from '@/lib/env';

function getOtpSecret(): string {
  const { otpSecret, serviceRoleKey } = getServerSupabaseEnv();
  return otpSecret || serviceRoleKey;
}

export function generateNumericOtp(digits = 6): string {
  const max = 10 ** digits;
  const num = crypto.randomInt(0, max);
  return num.toString().padStart(digits, '0');
}

export function hashOtpCode(otp: string): string {
  return crypto.createHmac('sha256', getOtpSecret()).update(otp).digest('hex');
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateGuestToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  return { rawToken, tokenHash: hashToken(rawToken) };
}

export interface OtpVerificationClaims {
  salonId: string;
  phoneE164: string;
  challengeId: string;
  exp: number;
}

export function signOtpVerificationToken(
  claims: Omit<OtpVerificationClaims, 'exp'>,
  ttlSeconds = 600,
): string {
  const payload: OtpVerificationClaims = {
    ...claims,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getOtpSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOtpVerificationToken(token: string): OtpVerificationClaims | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getOtpSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as OtpVerificationClaims;
    if (!parsed.salonId || !parsed.phoneE164 || !parsed.challengeId || !parsed.exp) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
