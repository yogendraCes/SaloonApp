import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { zonedDateTimeToUtc } from '@/lib/booking/availability';
import { hashToken } from '@/lib/booking/otp';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { sendBookingEmailNotification } from '@/lib/notifications/service';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { bookingActionSchema } from '@/lib/validators/booking';

async function authorizeBookingAccess(
  reference: string,
  request: Request,
) {
  const admin = createSupabaseAdminClient();
  const { data: appt, error } = await admin
    .from('appointments')
    .select(
      `
      *,
      salons!inner(id, slug, name, timezone, cancellation_window_minutes),
      staff!inner(id, name, role_title),
      customers!inner(id, name, phone_e164, email, profile_id),
      appointment_services(service_name_snapshot, duration_minutes_snapshot, price_snapshot, sort_order)
    `,
    )
    .eq('booking_reference', reference)
    .single();

  if (error || !appt) {
    throw new AppError('NOT_FOUND', 'Booking not found.', 404);
  }

  const auth = await getAuthContext();
  const guestToken =
    request.headers.get('x-guest-token') || new URL(request.url).searchParams.get('token');

  if (auth) {
    const isOwnerOrAdmin =
      (auth.effectiveRole === 'salon_owner' || auth.effectiveRole === 'platform_admin') &&
      auth.salonId === appt.salon_id;
    const isAssignedStylist = auth.staffId === appt.staff_id;
    const isBookingCustomer = appt.customers?.profile_id === auth.userId;

    if (isOwnerOrAdmin || isAssignedStylist || isBookingCustomer) {
      return { admin, appt, actorType: isOwnerOrAdmin ? 'owner' : isAssignedStylist ? 'staff' : 'customer' as const };
    }
  }

  if (guestToken) {
    const tokenHash = hashToken(guestToken);
    const { data: tokenRow } = await admin
      .from('guest_booking_tokens')
      .select('id, expires_at, revoked_at')
      .eq('appointment_id', appt.id)
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (
      tokenRow &&
      !tokenRow.revoked_at &&
      new Date(tokenRow.expires_at).getTime() > Date.now()
    ) {
      await admin
        .from('guest_booking_tokens')
        .update({ last_used_at: new Date().toISOString() })
        .eq('id', tokenRow.id);
      return { admin, appt, actorType: 'guest' as const };
    }
  }

  throw new AppError('UNAUTHORIZED', 'Valid session or guest booking token required.', 401);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  try {
    const { reference } = await context.params;
    const { appt } = await authorizeBookingAccess(reference, request);
    return NextResponse.json({ booking: appt });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  try {
    const { reference } = await context.params;
    const { admin, appt, actorType } = await authorizeBookingAccess(reference, request);

    const body = await request.json();
    const parsed = bookingActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid booking action.', 400, parsed.error.flatten());
    }

    if (appt.status !== 'pending' && appt.status !== 'confirmed') {
      throw new AppError('BAD_REQUEST', `Cannot modify a ${appt.status} appointment.`, 400);
    }

    if (actorType === 'customer' || actorType === 'guest') {
      const windowMins = appt.salons?.cancellation_window_minutes ?? 120;
      const cutoff = new Date(appt.starts_at).getTime() - windowMins * 60_000;
      if (Date.now() > cutoff) {
        throw new AppError(
          'FORBIDDEN',
          `Changes are only allowed at least ${windowMins} minutes before the appointment.`,
          403,
        );
      }
    }

    if (parsed.data.action === 'cancel') {
      const { data: updated, error } = await admin
        .from('appointments')
        .update({
          status: 'cancelled',
          cancellation_reason: parsed.data.reason || null,
        })
        .eq('id', appt.id)
        .select('*')
        .single();

      if (error) throw mapPostgresError(error);
      await sendBookingEmailNotification({
        salonId: appt.salon_id,
        appointmentId: appt.id,
        toEmail: appt.customers?.email,
        template: 'booking_cancellation',
        subject: `Booking Cancelled (${appt.booking_reference})`,
        html: `<p>Your appointment <strong>${appt.booking_reference}</strong> has been cancelled.</p>`,
      });
      return NextResponse.json({ booking: updated });
    }

    // Reschedule
    const newStartsAt = zonedDateTimeToUtc(
      parsed.data.date,
      parsed.data.time,
      appt.salons.timezone,
    );
    const newEndsAt = new Date(newStartsAt.getTime() + appt.total_duration_minutes * 60_000);
    const newBlockedUntil = new Date(newEndsAt.getTime() + appt.buffer_minutes * 60_000);

    const { data: updated, error } = await admin
      .from('appointments')
      .update({
        starts_at: newStartsAt.toISOString(),
        ends_at: newEndsAt.toISOString(),
        blocked_until: newBlockedUntil.toISOString(),
      })
      .eq('id', appt.id)
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);
    await sendBookingEmailNotification({
      salonId: appt.salon_id,
      appointmentId: appt.id,
      toEmail: appt.customers?.email,
      template: 'booking_rescheduled',
      subject: `Booking Rescheduled (${appt.booking_reference})`,
      html: `<p>Your appointment <strong>${appt.booking_reference}</strong> has been rescheduled to ${parsed.data.date} at ${parsed.data.time}.</p>`,
    });
    return NextResponse.json({ booking: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}
