import crypto from 'crypto';
import { describe, expect, it } from 'vitest';
import {
  toPaise,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../razorpay';

describe('Razorpay payment & webhook security', () => {
  it('converts INR to integer paise accurately', () => {
    expect(toPaise(600)).toBe(60000);
    expect(toPaise(1499.5)).toBe(149950);
  });

  it('verifies valid Razorpay payment signature and rejects tampered ones', () => {
    const secret = 'test_key_secret_123';
    const orderId = 'order_ABC123';
    const paymentId = 'pay_XYZ789';
    const validSig = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    expect(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: validSig,
        secret,
      }),
    ).toBe(true);

    expect(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: 'tampered_signature',
        secret,
      }),
    ).toBe(false);
  });

  it('verifies Razorpay webhook HMAC signature', () => {
    const webhookSecret = 'whsec_test_999';
    const rawBody = JSON.stringify({ event: 'payment.captured' });
    const sig = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    expect(
      verifyRazorpayWebhookSignature({
        rawBody,
        signature: sig,
        webhookSecret,
      }),
    ).toBe(true);

    expect(
      verifyRazorpayWebhookSignature({
        rawBody: '{"event":"payment.captured","tampered":true}',
        signature: sig,
        webhookSecret,
      }),
    ).toBe(false);
  });
});
