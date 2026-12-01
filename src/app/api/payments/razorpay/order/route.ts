import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { hashToken } from '@/lib/booking/otp';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createRazorpayOrder, getRazorpayCredentials, toPaise } from '@/lib/payments/razorpay';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import * as z from 'zod';

const orderSchema = z.object({
  bookingReference: z.string().trim().min(3),
  guestToken: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = orderSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Booking reference is required.', 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: appt, error: apptErr } = await admin
      .from('appointments')
      .select('id, salon_id, booking_reference, total_price, status, customers!inner(profile_id)')
      .eq('booking_reference', parsed.data.bookingReference)
      .single();

    if (apptErr || !appt) {
      throw new AppError('NOT_FOUND', 'Appointment not found.', 404);
    }

    // Authorize caller (authenticated owner/customer or valid guest token)
    const auth = await getAuthContext();
    const customerRel = Array.isArray(appt.customers) ? appt.customers[0] : appt.customers;
    let authorized = Boolean(
      auth &&
        ((auth.salonId === appt.salon_id &&
          (auth.effectiveRole === 'salon_owner' || auth.effectiveRole === 'platform_admin')) ||
          customerRel?.profile_id === auth.userId),
    );

    if (!authorized && parsed.data.guestToken) {
      const { data: tok } = await admin
        .from('guest_booking_tokens')
        .select('id, expires_at, revoked_at')
        .eq('appointment_id', appt.id)
        .eq('token_hash', hashToken(parsed.data.guestToken))
        .maybeSingle();
      if (tok && !tok.revoked_at && new Date(tok.expires_at).getTime() > Date.now()) {
        authorized = true;
      }
    }

    if (!authorized) {
      throw new AppError('UNAUTHORIZED', 'Not authorized to initiate payment for this booking.', 401);
    }

    const amountPaise = toPaise(Number(appt.total_price));
    if (amountPaise <= 0) {
      throw new AppError('BAD_REQUEST', 'Appointment total must be greater than zero.', 400);
    }

    const { keyId } = getRazorpayCredentials();
    const order = await createRazorpayOrder({
      amountPaise,
      receipt: appt.booking_reference,
      notes: { salon_id: appt.salon_id, appointment_id: appt.id },
    });

    const { error: payErr } = await admin.from('payments').insert({
      salon_id: appt.salon_id,
      appointment_id: appt.id,
      amount: Number(appt.total_price),
      currency: 'INR',
      status: 'pending',
      provider: 'razorpay',
      provider_order_id: order.id,
      idempotency_key: `rzp-order-${order.id}`,
    });

    if (payErr) throw mapPostgresError(payErr);

    return NextResponse.json({
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      keyId,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
