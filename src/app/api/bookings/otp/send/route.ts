import { NextResponse } from 'next/server';
import { generateNumericOtp, hashOtpCode, hashToken } from '@/lib/booking/otp';
import { normalizePhoneE164 } from '@/lib/booking/phone';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { otpSendSchema } from '@/lib/validators/booking';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = otpSendSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid phone number.', 400, parsed.error.flatten());
    }

    const phoneE164 = normalizePhoneE164(parsed.data.phone);
    if (!phoneE164) {
      throw new AppError('BAD_REQUEST', 'Enter a valid 10-digit Indian or E.164 phone number.', 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: salon, error: salonErr } = await admin
      .from('salons')
      .select('id, name')
      .eq('slug', parsed.data.salonSlug)
      .eq('is_active', true)
      .single();

    if (salonErr || !salon) {
      throw new AppError('NOT_FOUND', 'Salon not found.', 404);
    }

    const rawIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const ipHash = hashToken(rawIp);

    const tenMinsAgo = new Date(Date.now() - 10 * 60_000).toISOString();
    const oneHourAgo = new Date(Date.now() - 60 * 60_000).toISOString();

    const [phoneRateRes, ipRateRes] = await Promise.all([
      admin
        .from('booking_otp_challenges')
        .select('id', { count: 'exact', head: true })
        .eq('salon_id', salon.id)
        .eq('phone_e164', phoneE164)
        .gte('created_at', tenMinsAgo),
      admin
        .from('booking_otp_challenges')
        .select('id', { count: 'exact', head: true })
        .eq('request_ip_hash', ipHash)
        .gte('created_at', oneHourAgo),
    ]);

    if (phoneRateRes.error) throw mapPostgresError(phoneRateRes.error);
    if (ipRateRes.error) throw mapPostgresError(ipRateRes.error);

    if ((phoneRateRes.count ?? 0) >= 3 || (ipRateRes.count ?? 0) >= 10) {
      throw new AppError(
        'RATE_LIMITED',
        'Too many OTP requests. Please wait a few minutes before trying again.',
        429,
      );
    }

    const otp = generateNumericOtp(6);
    const otpHash = hashOtpCode(otp);
    const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();

    const { error: insertErr } = await admin.from('booking_otp_challenges').insert({
      salon_id: salon.id,
      phone_e164: phoneE164,
      otp_hash: otpHash,
      request_ip_hash: ipHash,
      expires_at: expiresAt,
    });

    if (insertErr) throw mapPostgresError(insertErr);

    // Server-side SMS/WhatsApp adapter hook (Phase 9 connects live provider).
    if (process.env.NODE_ENV !== 'production') {
      console.info(`[Zenyme DEV OTP] ${salon.name} (${phoneE164}): ${otp}`);
    }

    return NextResponse.json({
      ok: true,
      phoneE164,
      expiresInSeconds: 300,
      ...(process.env.NODE_ENV === 'development' ? { devPreviewCode: otp } : {}),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
