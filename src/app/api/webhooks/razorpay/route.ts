import { NextResponse } from 'next/server';
import { AppError, toErrorResponse } from '@/lib/errors';
import {
  getRazorpayCredentials,
  verifyRazorpayWebhookSignature,
} from '@/lib/payments/razorpay';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

interface RazorpayWebhookPayload {
  event: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string } };
    refund?: { entity?: { payment_id?: string } };
  };
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-razorpay-signature') || '';
    const { webhookSecret } = getRazorpayCredentials();

    if (!webhookSecret) {
      throw new AppError('INTERNAL_ERROR', 'Webhook secret is not configured.', 500);
    }

    if (!verifyRazorpayWebhookSignature({ rawBody, signature, webhookSecret })) {
      throw new AppError('FORBIDDEN', 'Invalid webhook signature.', 403);
    }

    const body = JSON.parse(rawBody) as RazorpayWebhookPayload;
    const admin = createSupabaseAdminClient();

    if (body.event === 'payment.captured') {
      const entity = body.payload?.payment?.entity;
      if (entity?.order_id && entity?.id) {
        // Idempotent: only updates if not already 'paid'
        await admin
          .from('payments')
          .update({
            status: 'paid',
            provider_payment_id: entity.id,
            paid_at: new Date().toISOString(),
          })
          .eq('provider_order_id', entity.order_id)
          .neq('status', 'paid');
      }
    } else if (body.event === 'payment.failed') {
      const entity = body.payload?.payment?.entity;
      if (entity?.order_id) {
        await admin
          .from('payments')
          .update({ status: 'failed' })
          .eq('provider_order_id', entity.order_id)
          .eq('status', 'pending');
      }
    } else if (body.event === 'refund.processed') {
      const paymentId = body.payload?.refund?.entity?.payment_id;
      if (paymentId) {
        await admin
          .from('payments')
          .update({ status: 'refunded' })
          .eq('provider_payment_id', paymentId)
          .neq('status', 'refunded');
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
