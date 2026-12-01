import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { verifyOtpVerificationToken } from '@/lib/booking/otp';
import { normalizePhoneE164 } from '@/lib/booking/phone';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import * as z from 'zod';

const claimSchema = z.object({
  phone: z.string().trim().min(7),
  otpVerificationToken: z.string().min(10),
});

export async function POST(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      throw new AppError('UNAUTHORIZED', 'Authentication required.', 401);
    }

    const body = await request.json();
    const parsed = claimSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Valid phone and OTP verification token required.', 400);
    }

    const phoneE164 = normalizePhoneE164(parsed.data.phone);
    if (!phoneE164) {
      throw new AppError('BAD_REQUEST', 'Invalid phone number.', 400);
    }

    const claims = verifyOtpVerificationToken(parsed.data.otpVerificationToken);
    if (!claims || claims.phoneE164 !== phoneE164) {
      throw new AppError('UNAUTHORIZED', 'Invalid or expired OTP verification token.', 401);
    }

    const admin = createSupabaseAdminClient();
    const { data: challenge } = await admin
      .from('booking_otp_challenges')
      .select('id, verified_at, consumed_at')
      .eq('id', claims.challengeId)
      .maybeSingle();

    if (!challenge || !challenge.verified_at || challenge.consumed_at) {
      throw new AppError('UNAUTHORIZED', 'OTP verification already used or expired.', 401);
    }

    // Update profile's verified phone via admin (so phone_verified_at is trusted server-side)
    const nowIso = new Date().toISOString();
    const { error: profErr } = await admin
      .from('profiles')
      .update({ phone_e164: phoneE164, phone_verified_at: nowIso })
      .eq('id', auth.userId);

    if (profErr) throw mapPostgresError(profErr);

    // Call claim_customer_records() as the authenticated user
    const supabase = await createSupabaseServerClient();
    const { data: claimedCount, error: claimErr } = await supabase.rpc('claim_customer_records');
    if (claimErr) throw mapPostgresError(claimErr);

    await admin
      .from('booking_otp_challenges')
      .update({ consumed_at: nowIso })
      .eq('id', challenge.id);

    return NextResponse.json({
      ok: true,
      claimedCount: claimedCount ?? 0,
      phoneE164,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
