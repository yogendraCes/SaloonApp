import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export type BookingNotificationTemplate =
  | 'booking_confirmation'
  | 'booking_cancellation'
  | 'booking_rescheduled'
  | 'appointment_reminder';

interface SendEmailParams {
  salonId: string;
  appointmentId: string;
  toEmail: string | null | undefined;
  template: BookingNotificationTemplate;
  subject: string;
  html: string;
}

/**
 * Persists a notification record and sends via Resend when RESEND_API_KEY is configured.
 * Never marks a notification as 'sent' unless the provider confirms delivery.
 */
export async function sendBookingEmailNotification(params: SendEmailParams): Promise<void> {
  if (!params.toEmail || params.toEmail.trim().length === 0) {
    return;
  }

  const admin = createSupabaseAdminClient();
  const { data: row } = await admin
    .from('notifications')
    .insert({
      salon_id: params.salonId,
      appointment_id: params.appointmentId,
      channel: 'email',
      recipient: params.toEmail.trim(),
      template: params.template,
      status: 'queued',
    })
    .select('id')
    .single();

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.NOTIFICATION_FROM_EMAIL?.trim() || 'Zenyme <onboarding@resend.dev>';

  if (!apiKey) {
    if (process.env.NODE_ENV !== 'production') {
      console.info(`[Zenyme DEV Email] ${params.template} -> ${params.toEmail}: ${params.subject}`);
    }
    return;
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.toEmail.trim()],
        subject: params.subject,
        html: params.html,
      }),
    });

    if (!res.ok) {
      if (row?.id) {
        await admin.from('notifications').update({ status: 'failed' }).eq('id', row.id);
      }
      return;
    }

    const json = (await res.json()) as { id?: string };
    if (row?.id) {
      await admin
        .from('notifications')
        .update({
          status: 'sent',
          provider_message_id: json.id ?? null,
          sent_at: new Date().toISOString(),
        })
        .eq('id', row.id);
    }
  } catch {
    if (row?.id) {
      await admin.from('notifications').update({ status: 'failed' }).eq('id', row.id);
    }
  }
}
