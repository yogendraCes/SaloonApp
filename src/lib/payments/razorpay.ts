import crypto from 'crypto';

export function toPaise(amountInr: number): number {
  return Math.round(amountInr * 100);
}

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): boolean {
  const payload = `${params.orderId}|${params.paymentId}`;
  const expected = crypto.createHmac('sha256', params.secret).update(payload).digest('hex');
  const a = Buffer.from(params.signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}): boolean {
  const expected = crypto
    .createHmac('sha256', params.webhookSecret)
    .update(params.rawBody)
    .digest('hex');
  const a = Buffer.from(params.signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function getRazorpayCredentials(): {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
} {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';

  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured.');
  }
  return { keyId, keySecret, webhookSecret };
}

function authHeader(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{ id: string; amount: number; currency: string; status: string }> {
  const { keyId, keySecret } = getRazorpayCredentials();
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: authHeader(keyId, keySecret),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: 'INR',
      receipt: params.receipt,
      notes: params.notes ?? {},
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Razorpay order creation failed: ${res.status} ${errText}`);
  }
  return res.json();
}

export async function fetchRazorpayPayment(paymentId: string): Promise<{
  id: string;
  order_id: string;
  status: string;
  amount: number;
}> {
  const { keyId, keySecret } = getRazorpayCredentials();
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: authHeader(keyId, keySecret) },
  });
  if (!res.ok) {
    throw new Error(`Failed to verify Razorpay payment: ${res.status}`);
  }
  return res.json();
}

export async function refundRazorpayPayment(params: {
  paymentId: string;
  amountPaise?: number;
}): Promise<{ id: string; status: string; amount: number }> {
  const { keyId, keySecret } = getRazorpayCredentials();
  const res = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(params.paymentId)}/refund`,
    {
      method: 'POST',
      headers: {
        Authorization: authHeader(keyId, keySecret),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params.amountPaise ? { amount: params.amountPaise } : {}),
    },
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Razorpay refund failed: ${res.status} ${errText}`);
  }
  return res.json();
}
