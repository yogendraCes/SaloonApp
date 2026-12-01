import { NextResponse } from 'next/server';
import { requireSalonMemberApiContext } from '@/lib/auth/api-guard';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { staffWorkingHourSchema } from '@/lib/validators/salon';
import * as z from 'zod';

const stylistUpdateSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('update_profile'),
    bio: z.string().trim().max(600).nullable().optional(),
    specialties: z.array(z.string().trim().min(1)).default([]),
  }),
  z.object({
    action: z.literal('update_working_hours'),
    working_hours: z.array(staffWorkingHourSchema).length(7),
  }),
  z.object({
    action: z.literal('add_exception'),
    exception_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    type: z.enum(['day_off', 'blocked_slot']).default('day_off'),
    start_time: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
    end_time: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
    reason: z.string().trim().max(200).nullable().optional(),
  }),
  z.object({
    action: z.literal('delete_exception'),
    exception_id: z.string().uuid(),
  }),
]);

export async function GET(request: Request) {
  try {
    const ctx = await requireSalonMemberApiContext();
    const { searchParams } = new URL(request.url);
    const requestedStaffId = searchParams.get('staffId');
    const fromDate = searchParams.get('from');
    const toDate = searchParams.get('to');

    const isOwner = ctx.effectiveRole === 'salon_owner' || ctx.effectiveRole === 'platform_admin';
    const targetStaffId = isOwner && requestedStaffId ? requestedStaffId : ctx.staffId;

    const supabase = await createSupabaseServerClient();

    if (!targetStaffId) {
      return NextResponse.json({
        staff: null,
        compensation: null,
        ledgerSummary: {
          grossBilling: 0,
          commissionEarned: 0,
          totalTips: 0,
          boothRentDeduction: 0,
          adjustments: 0,
          netTakeHome: 0,
        },
        ledgerEntries: [],
        payouts: [],
        appointments: [],
        workingHours: [],
        exceptions: [],
      });
    }

    const { data: staffRow, error: staffErr } = await supabase
      .from('staff')
      .select('*, salons!inner(slug, name, timezone)')
      .eq('salon_id', ctx.salonId)
      .eq('id', targetStaffId)
      .single();

    if (staffErr || !staffRow) {
      throw new AppError('NOT_FOUND', 'Stylist profile not found.', 404);
    }

    let ledgerQuery = supabase
      .from('stylist_earnings_ledger')
      .select('*')
      .eq('salon_id', ctx.salonId)
      .eq('staff_id', targetStaffId)
      .order('service_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
      ledgerQuery = ledgerQuery.gte('service_date', fromDate);
    }
    if (toDate && /^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
      ledgerQuery = ledgerQuery.lte('service_date', toDate);
    }

    const [compRes, ledgerRes, payoutsRes, apptsRes, hoursRes, excRes] = await Promise.all([
      supabase
        .from('staff_compensation_configs')
        .select('*')
        .eq('salon_id', ctx.salonId)
        .eq('staff_id', targetStaffId)
        .is('effective_to', null)
        .maybeSingle(),
      ledgerQuery,
      supabase
        .from('payouts')
        .select('*')
        .eq('salon_id', ctx.salonId)
        .eq('staff_id', targetStaffId)
        .order('period_end', { ascending: false })
        .limit(25),
      supabase
        .from('appointments')
        .select(
          `
          id, booking_reference, starts_at, ends_at, total_duration_minutes, total_price, tips_amount, status, notes,
          customers!inner(id, name, phone_e164),
          appointment_services(service_name_snapshot, price_snapshot)
        `,
        )
        .eq('salon_id', ctx.salonId)
        .eq('staff_id', targetStaffId)
        .order('starts_at', { ascending: false })
        .limit(100),
      supabase
        .from('staff_working_hours')
        .select('*')
        .eq('salon_id', ctx.salonId)
        .eq('staff_id', targetStaffId)
        .order('day_of_week', { ascending: true }),
      supabase
        .from('staff_availability_exceptions')
        .select('*')
        .eq('salon_id', ctx.salonId)
        .eq('staff_id', targetStaffId)
        .order('exception_date', { ascending: true }),
    ]);

    if (compRes.error) throw mapPostgresError(compRes.error);
    if (ledgerRes.error) throw mapPostgresError(ledgerRes.error);
    if (payoutsRes.error) throw mapPostgresError(payoutsRes.error);
    if (apptsRes.error) throw mapPostgresError(apptsRes.error);
    if (hoursRes.error) throw mapPostgresError(hoursRes.error);
    if (excRes.error) throw mapPostgresError(excRes.error);

    const ledgerEntries = ledgerRes.data ?? [];
    let grossBilling = 0;
    let commissionEarned = 0;
    let totalTips = 0;
    let boothRentDeduction = 0;
    let adjustments = 0;

    for (const row of ledgerEntries) {
      const amt = Number(row.amount ?? 0);
      if (row.entry_type === 'service_commission') {
        grossBilling += Number(row.commissionable_base_snapshot ?? 0);
        commissionEarned += amt;
      } else if (row.entry_type === 'tip') {
        totalTips += amt;
      } else if (row.entry_type === 'booth_rent_charge') {
        boothRentDeduction += Math.abs(amt);
      } else {
        adjustments += amt;
      }
    }

    const netTakeHome = commissionEarned + totalTips - boothRentDeduction + adjustments;

    return NextResponse.json({
      staff: staffRow,
      compensation: compRes.data ?? null,
      ledgerSummary: {
        grossBilling,
        commissionEarned,
        totalTips,
        boothRentDeduction,
        adjustments,
        netTakeHome,
      },
      ledgerEntries,
      payouts: payoutsRes.data ?? [],
      appointments: apptsRes.data ?? [],
      workingHours: hoursRes.data ?? [],
      exceptions: excRes.data ?? [],
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireSalonMemberApiContext();
    if (!ctx.staffId) {
      throw new AppError('FORBIDDEN', 'Only linked stylists can update their own portal settings.', 403);
    }

    const body = await request.json();
    const parsed = stylistUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid stylist update.', 400, parsed.error.flatten());
    }

    const supabase = await createSupabaseServerClient();

    if (parsed.data.action === 'update_profile') {
      const { error } = await supabase
        .from('staff')
        .update({
          bio: parsed.data.bio || null,
          specialties: parsed.data.specialties,
        })
        .eq('id', ctx.staffId)
        .eq('salon_id', ctx.salonId);
      if (error) throw mapPostgresError(error);
      return NextResponse.json({ ok: true });
    }

    if (parsed.data.action === 'update_working_hours') {
      const rows = parsed.data.working_hours.map((h) => ({
        salon_id: ctx.salonId,
        staff_id: ctx.staffId!,
        day_of_week: h.day_of_week,
        is_working: h.is_working,
        start_time: h.is_working ? h.start_time || '10:00' : null,
        end_time: h.is_working ? h.end_time || '21:00' : null,
        break_start: h.is_working && h.break_start ? h.break_start : null,
        break_end: h.is_working && h.break_end ? h.break_end : null,
      }));
      const { error } = await supabase
        .from('staff_working_hours')
        .upsert(rows, { onConflict: 'staff_id,day_of_week' });
      if (error) throw mapPostgresError(error);
      return NextResponse.json({ ok: true });
    }

    if (parsed.data.action === 'add_exception') {
      const { error } = await supabase.from('staff_availability_exceptions').insert({
        salon_id: ctx.salonId,
        staff_id: ctx.staffId,
        exception_date: parsed.data.exception_date,
        type: parsed.data.type,
        start_time: parsed.data.type === 'day_off' ? null : parsed.data.start_time || null,
        end_time: parsed.data.type === 'day_off' ? null : parsed.data.end_time || null,
        reason: parsed.data.reason || null,
      });
      if (error) throw mapPostgresError(error);
      return NextResponse.json({ ok: true }, { status: 201 });
    }

    if (parsed.data.action === 'delete_exception') {
      const { error } = await supabase
        .from('staff_availability_exceptions')
        .delete()
        .eq('id', parsed.data.exception_id)
        .eq('staff_id', ctx.staffId)
        .eq('salon_id', ctx.salonId);
      if (error) throw mapPostgresError(error);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
