import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { zonedDateTimeToUtc } from '@/lib/booking/availability';
import { generateGuestToken, verifyOtpVerificationToken } from '@/lib/booking/otp';
import { normalizePhoneE164 } from '@/lib/booking/phone';
import { getAvailabilityForDate } from '@/lib/booking/server-availability';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { sendBookingEmailNotification } from '@/lib/notifications/service';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createBookingSchema } from '@/lib/validators/booking';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createBookingSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid booking details.', 400, parsed.error.flatten());
    }

    const input = parsed.data;
    const phoneE164 = normalizePhoneE164(input.customerPhone);
    if (!phoneE164) {
      throw new AppError('BAD_REQUEST', 'Enter a valid 10-digit or E.164 phone number.', 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: salon, error: salonErr } = await admin
      .from('salons')
      .select('id, timezone')
      .eq('slug', input.salonSlug)
      .eq('is_active', true)
      .single();

    if (salonErr || !salon) {
      throw new AppError('NOT_FOUND', 'Salon not found.', 404);
    }

    const auth = await getAuthContext();
    let verifiedChallengeId: string | null = null;

    if (!auth) {
      if (!input.otpVerificationToken) {
        throw new AppError('UNAUTHORIZED', 'Phone OTP verification is required before confirming.', 401);
      }
      const claims = verifyOtpVerificationToken(input.otpVerificationToken);
      if (!claims || claims.salonId !== salon.id || claims.phoneE164 !== phoneE164) {
        throw new AppError('UNAUTHORIZED', 'Invalid or expired OTP verification token.', 401);
      }

      const { data: challenge } = await admin
        .from('booking_otp_challenges')
        .select('id, verified_at, consumed_at')
        .eq('id', claims.challengeId)
        .maybeSingle();

      if (!challenge || !challenge.verified_at || challenge.consumed_at) {
        throw new AppError('UNAUTHORIZED', 'OTP verification has already been used or expired.', 401);
      }
      verifiedChallengeId = challenge.id;
    }

    const startsAtUtc = zonedDateTimeToUtc(input.date, input.time, salon.timezone);

    let candidateStaffIds: string[] = [];
    if (input.staffId === 'any') {
      const avail = await getAvailabilityForDate({
        salonSlug: input.salonSlug,
        dateISO: input.date,
        serviceIds: input.serviceIds,
        staffId: 'any',
      });
      const slot = avail.slots.find((s) => s.time === input.time);
      candidateStaffIds = slot?.availableStaffIds ?? [];
      if (candidateStaffIds.length === 0) {
        throw new AppError('SLOT_UNAVAILABLE', 'No stylists are available for the selected time.', 409);
      }
    } else {
      candidateStaffIds = [input.staffId];
    }

    const { rawToken, tokenHash } = auth ? { rawToken: null, tokenHash: null } : generateGuestToken();

    let lastConflictError: unknown = null;
    for (const targetStaffId of candidateStaffIds) {
      const { data: rpcRows, error: rpcErr } = await admin.rpc('create_booking', {
        p_salon_id: salon.id,
        p_staff_id: targetStaffId,
        p_service_ids: input.serviceIds,
        p_starts_at: startsAtUtc.toISOString(),
        p_customer_name: input.customerName,
        p_customer_phone_e164: phoneE164,
        p_customer_email: input.customerEmail || null,
        p_notes: input.notes || null,
        p_idempotency_key: input.idempotencyKey || null,
        p_guest_token_hash: tokenHash,
        p_profile_id: auth?.userId ?? null,
      });

      if (rpcErr) {
        if (rpcErr.code === '23P01') {
          lastConflictError = rpcErr;
          continue; // Try next available stylist if 'any' was chosen
        }
        throw mapPostgresError(rpcErr);
      }

      if (verifiedChallengeId) {
        await admin
          .from('booking_otp_challenges')
          .update({ consumed_at: new Date().toISOString() })
          .eq('id', verifiedChallengeId);
      }

      const booking = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;

      if (input.customerEmail) {
        await sendBookingEmailNotification({
          salonId: salon.id,
          appointmentId: booking.appointment_id,
          toEmail: input.customerEmail,
          template: 'booking_confirmation',
          subject: `Booking Confirmed (${booking.booking_reference})`,
          html: `<p>Hi ${input.customerName},</p><p>Your appointment <strong>${booking.booking_reference}</strong> is confirmed for ${input.date} at ${input.time}.</p>`,
        });
      }

      return NextResponse.json(
        {
          booking: {
            appointmentId: booking.appointment_id,
            bookingReference: booking.booking_reference,
            startsAt: booking.starts_at,
            endsAt: booking.ends_at,
            totalPrice: booking.total_price,
            staffId: targetStaffId,
          },
          ...(rawToken ? { guestAccessToken: rawToken } : {}),
        },
        { status: 201 },
      );
    }

    throw mapPostgresError(lastConflictError ?? { code: '23P01' });
  } catch (error) {
    return toErrorResponse(error);
  }
}
