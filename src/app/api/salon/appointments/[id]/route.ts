import { NextResponse } from 'next/server';
import { requireSalonMemberApiContext } from '@/lib/auth/api-guard';
import { zonedDateTimeToUtc } from '@/lib/booking/availability';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import * as z from 'zod';

const updateSchema = z.object({
  status: z.enum(['confirmed', 'completed', 'cancelled', 'no_show']).optional(),
  tips_amount: z.coerce.number().min(0).optional(),
  payment_method: z.enum(['cash', 'upi', 'card']).optional(),
  cancellation_reason: z.string().trim().max(300).optional(),
  reschedule_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reschedule_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSalonMemberApiContext();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid appointment update.', 400, parsed.error.flatten());
    }

    const supabase = await createSupabaseServerClient();
    const { data: appt, error: fetchErr } = await supabase
      .from('appointments')
      .select('*, salons!inner(timezone)')
      .eq('id', id)
      .eq('salon_id', ctx.salonId)
      .single();

    if (fetchErr || !appt) {
      throw new AppError('NOT_FOUND', 'Appointment not found.', 404);
    }

    const isOwner = ctx.effectiveRole === 'salon_owner' || ctx.effectiveRole === 'platform_admin';
    if (!isOwner && appt.staff_id !== ctx.staffId) {
      throw new AppError('FORBIDDEN', 'You can only update your own appointments.', 403);
    }

    const updates: Record<string, unknown> = {};
    if (parsed.data.tips_amount !== undefined) {
      updates.tips_amount = parsed.data.tips_amount;
    }
    if (parsed.data.status !== undefined) {
      updates.status = parsed.data.status;
    }
    if (parsed.data.cancellation_reason !== undefined) {
      updates.cancellation_reason = parsed.data.cancellation_reason;
    }

    if (parsed.data.reschedule_date && parsed.data.reschedule_time) {
      const tz = appt.salons?.timezone || 'Asia/Kolkata';
      const newStart = zonedDateTimeToUtc(parsed.data.reschedule_date, parsed.data.reschedule_time, tz);
      const newEnd = new Date(newStart.getTime() + appt.total_duration_minutes * 60_000);
      const newBlocked = new Date(newEnd.getTime() + appt.buffer_minutes * 60_000);
      updates.starts_at = newStart.toISOString();
      updates.ends_at = newEnd.toISOString();
      updates.blocked_until = newBlocked.toISOString();
    }

    const { data: updated, error: updErr } = await supabase
      .from('appointments')
      .update(updates)
      .eq('id', id)
      .eq('salon_id', ctx.salonId)
      .select('*')
      .single();

    if (updErr) throw mapPostgresError(updErr);

    // Record offline payment if completed with a payment_method
    if (parsed.data.status === 'completed' && parsed.data.payment_method && isOwner) {
      await supabase.from('payments').insert({
        salon_id: ctx.salonId,
        appointment_id: id,
        amount: Number(appt.total_price),
        currency: 'INR',
        status: 'paid',
        provider: parsed.data.payment_method,
        paid_at: new Date().toISOString(),
      });
    }

    return NextResponse.json({ appointment: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}
