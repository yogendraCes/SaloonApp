import { NextResponse } from 'next/server';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import {
  fetchRazorpayPayment,
  getRazorpayCredentials,
  verifyRazorpayPaymentSignature,
} from '@/lib/payments/razorpay';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import * as z from 'zod';

const verifySchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid Razorpay verification payload.', 400);
    }

    const { keySecret } = getRazorpayCredentials();
    const validSig = verifyRazorpayPaymentSignature({
      orderId: parsed.data.razorpay_order_id,
      paymentId: parsed.data.razorpay_payment_id,
      signature: parsed.data.razorpay_signature,
      secret: keySecret,
    });

    if (!validSig) {
      throw new AppError('FORBIDDEN', 'Invalid payment signature.', 403);
    }

    // Double-check actual payment state directly with Razorpay API
    const rzpPayment = await fetchRazorpayPayment(parsed.data.razorpay_payment_id);
    if (rzpPayment.order_id !== parsed.data.razorpay_order_id) {
      throw new AppError('FORBIDDEN', 'Payment order mismatch.', 403);
    }
    if (rzpPayment.status !== 'captured' && rzpPayment.status !== 'authorized') {
      throw new AppError('BAD_REQUEST', `Payment is in ${rzpPayment.status} state.`, 400);
    }

    const admin = createSupabaseAdminClient();
    const nextStatus = rzpPayment.status === 'captured' ? 'paid' : 'authorized';

    const { data: updated, error } = await admin
      .from('payments')
      .update({
        status: nextStatus,
        provider_payment_id: rzpPayment.id,
        paid_at: nextStatus === 'paid' ? new Date().toISOString() : null,
      })
      .eq('provider_order_id', parsed.data.razorpay_order_id)
      .select('id, appointment_id, status')
      .single();

    if (error) throw mapPostgresError(error);

    return NextResponse.json({ ok: true, payment: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}
