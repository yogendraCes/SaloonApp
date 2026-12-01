import { NextResponse } from 'next/server';
import { requireOwnerApiContext } from '@/lib/auth/api-guard';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { refundRazorpayPayment, toPaise } from '@/lib/payments/razorpay';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import * as z from 'zod';

const refundSchema = z.object({
  paymentId: z.string().uuid(),
  amountInr: z.number().positive().optional(),
});

export async function POST(request: Request) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const body = await request.json();
    const parsed = refundSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid refund payload.', 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: payment, error: fetchErr } = await admin
      .from('payments')
      .select('*')
      .eq('id', parsed.data.paymentId)
      .eq('salon_id', salonId)
      .single();

    if (fetchErr || !payment) {
      throw new AppError('NOT_FOUND', 'Payment not found.', 404);
    }
    if (payment.provider !== 'razorpay' || !payment.provider_payment_id) {
      throw new AppError('BAD_REQUEST', 'Only captured Razorpay payments can be refunded online.', 400);
    }
    if (payment.status !== 'paid') {
      throw new AppError('BAD_REQUEST', `Cannot refund a ${payment.status} payment.`, 400);
    }

    const refund = await refundRazorpayPayment({
      paymentId: payment.provider_payment_id,
      amountPaise: parsed.data.amountInr ? toPaise(parsed.data.amountInr) : undefined,
    });

    const { error: updErr } = await admin
      .from('payments')
      .update({ status: 'refunded' })
      .eq('id', payment.id);

    if (updErr) throw mapPostgresError(updErr);

    return NextResponse.json({ ok: true, refund });
  } catch (error) {
    return toErrorResponse(error);
  }
}
