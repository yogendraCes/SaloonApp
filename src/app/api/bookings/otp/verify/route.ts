import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { hashOtpCode, signOtpVerificationToken } from '@/lib/booking/otp';
import { normalizePhoneE164 } from '@/lib/booking/phone';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { otpVerifySchema } from '@/lib/validators/booking';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = otpVerifySchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid verification code.', 400, parsed.error.flatten());
    }

    const phoneE164 = normalizePhoneE164(parsed.data.phone);
    if (!phoneE164) {
      throw new AppError('BAD_REQUEST', 'Invalid phone number.', 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: salon, error: salonErr } = await admin
      .from('salons')
      .select('id')
      .eq('slug', parsed.data.salonSlug)
      .eq('is_active', true)
      .single();

    if (salonErr || !salon) {
      throw new AppError('NOT_FOUND', 'Salon not found.', 404);
    }

    const { data: challenge, error: chErr } = await admin
      .from('booking_otp_challenges')
      .select('*')
      .eq('salon_id', salon.id)
      .eq('phone_e164', phoneE164)
      .is('consumed_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (chErr) throw mapPostgresError(chErr);
    if (!challenge) {
      throw new AppError('BAD_REQUEST', 'No active OTP challenge found. Request a new code.', 400);
    }

    if (challenge.locked_until && new Date(challenge.locked_until).getTime() > Date.now()) {
      throw new AppError('RATE_LIMITED', 'Too many failed attempts. Please wait 15 minutes.', 429);
    }

    if (new Date(challenge.expires_at).getTime() <= Date.now()) {
      throw new AppError('BAD_REQUEST', 'OTP expired. Please request a new code.', 400);
    }

    const candidateHash = hashOtpCode(parsed.data.code);
    const a = Buffer.from(candidateHash);
    const b = Buffer.from(challenge.otp_hash as string);
    const matches = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!matches) {
      const nextAttempts = (challenge.attempts as number) + 1;
      const lockedUntil =
        nextAttempts >= 5 ? new Date(Date.now() + 15 * 60_000).toISOString() : null;

      await admin
        .from('booking_otp_challenges')
        .update({ attempts: nextAttempts, locked_until: lockedUntil })
        .eq('id', challenge.id);

      throw new AppError('BAD_REQUEST', 'Incorrect OTP code.', 400);
    }

    await admin
      .from('booking_otp_challenges')
      .update({ verified_at: new Date().toISOString() })
      .eq('id', challenge.id);

    const otpVerificationToken = signOtpVerificationToken({
      salonId: salon.id,
      phoneE164,
      challengeId: challenge.id,
    });

    return NextResponse.json({
      verified: true,
      phoneE164,
      otpVerificationToken,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
