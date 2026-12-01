import { NextResponse } from 'next/server';
import { requireOwnerApiContext } from '@/lib/auth/api-guard';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import * as z from 'zod';

const billSchema = z.object({
  appointmentId: z.string().uuid(),
  paymentMethod: z.enum(['cash', 'upi', 'card']).default('cash'),
  tipsAmount: z.coerce.number().min(0).default(0),
});

export async function GET() {
  try {
    const { salonId } = await requireOwnerApiContext();
    const supabase = await createSupabaseServerClient();

    const [salonRes, apptsRes] = await Promise.all([
      supabase.from('salons').select('name, timezone, phone').eq('id', salonId).single(),
      supabase
        .from('appointments')
        .select(
          `
          id, booking_reference, starts_at, total_price, tips_amount, status,
          customers!inner(name, phone_e164),
          staff!inner(name),
          appointment_services(service_name_snapshot, price_snapshot),
          payments(id, amount, status, provider, paid_at)
        `,
        )
        .eq('salon_id', salonId)
        .in('status', ['pending', 'confirmed', 'completed'])
        .order('starts_at', { ascending: false })
        .limit(200),
    ]);

    if (salonRes.error) throw mapPostgresError(salonRes.error);
    if (apptsRes.error) throw mapPostgresError(apptsRes.error);

    return NextResponse.json({
      salon: salonRes.data,
      transactions: apptsRes.data ?? [],
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const body = await request.json();
    const parsed = billSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid billing request.', 400, parsed.error.flatten());
    }

    const supabase = await createSupabaseServerClient();
    const { data: appt, error: fetchErr } = await supabase
      .from('appointments')
      .select('id, total_price, status')
      .eq('id', parsed.data.appointmentId)
      .eq('salon_id', salonId)
      .single();

    if (fetchErr || !appt) {
      throw new AppError('NOT_FOUND', 'Appointment not found.', 404);
    }

    if (appt.status === 'pending' || appt.status === 'confirmed') {
      const { error: updErr } = await supabase
        .from('appointments')
        .update({ status: 'completed', tips_amount: parsed.data.tipsAmount })
        .eq('id', appt.id)
        .eq('salon_id', salonId);
      if (updErr) throw mapPostgresError(updErr);
    }

    const { error: payErr } = await supabase.from('payments').insert({
      salon_id: salonId,
      appointment_id: appt.id,
      amount: Number(appt.total_price),
      currency: 'INR',
      status: 'paid',
      provider: parsed.data.paymentMethod,
      paid_at: new Date().toISOString(),
    });
    if (payErr) throw mapPostgresError(payErr);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
