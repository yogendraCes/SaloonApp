import { NextResponse } from 'next/server';
import { requireSalonMemberApiContext } from '@/lib/auth/api-guard';
import { zonedDateTimeToUtc } from '@/lib/booking/availability';
import { normalizePhoneE164 } from '@/lib/booking/phone';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import * as z from 'zod';

const internalBookingSchema = z.object({
  staffId: z.string().uuid(),
  serviceIds: z.array(z.string().uuid()).min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  customerId: z.string().uuid().optional(),
  customerName: z.string().trim().min(1).optional(),
  customerPhone: z.string().trim().min(7).optional(),
  customerEmail: z.string().trim().email().or(z.literal('')).optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireSalonMemberApiContext();
    const { searchParams } = new URL(request.url);
    const dateISO = searchParams.get('date');
    const statusFilter = searchParams.get('status');
    const staffFilter = searchParams.get('staffId');

    const supabase = await createSupabaseServerClient();
    const { data: salon, error: salonErr } = await supabase
      .from('salons')
      .select('id, slug, timezone')
      .eq('id', ctx.salonId)
      .single();
    if (salonErr) throw mapPostgresError(salonErr);

    const isOwner = ctx.effectiveRole === 'salon_owner' || ctx.effectiveRole === 'platform_admin';

    let staffQuery = supabase
      .from('staff')
      .select('id, name, role_title, color, is_active')
      .eq('salon_id', ctx.salonId)
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (!isOwner && ctx.staffId) {
      staffQuery = staffQuery.eq('id', ctx.staffId);
    }

    let apptQuery = supabase
      .from('appointments')
      .select(
        `
        id, booking_reference, customer_id, staff_id, starts_at, ends_at,
        total_duration_minutes, total_price, status, tips_amount, notes,
        customers!inner(id, name, phone_e164, email),
        staff!inner(id, name, role_title, color),
        appointment_services(service_id, service_name_snapshot, duration_minutes_snapshot, price_snapshot)
      `,
      )
      .eq('salon_id', ctx.salonId)
      .order('starts_at', { ascending: true });

    if (dateISO && /^\d{4}-\d{2}-\d{2}$/.test(dateISO)) {
      const startUtc = zonedDateTimeToUtc(dateISO, '00:00', salon.timezone);
      const endUtc = new Date(startUtc.getTime() + 24 * 60 * 60_000);
      apptQuery = apptQuery
        .gte('starts_at', startUtc.toISOString())
        .lt('starts_at', endUtc.toISOString());
    }

    if (statusFilter && statusFilter !== 'all') {
      apptQuery = apptQuery.eq('status', statusFilter);
    }

    if (!isOwner && ctx.staffId) {
      apptQuery = apptQuery.eq('staff_id', ctx.staffId);
    } else if (staffFilter && staffFilter !== 'all') {
      apptQuery = apptQuery.eq('staff_id', staffFilter);
    }

    const [staffRes, apptRes, srvRes, custRes] = await Promise.all([
      staffQuery,
      apptQuery,
      supabase
        .from('services')
        .select('id, name, duration_minutes, price, is_active')
        .eq('salon_id', ctx.salonId)
        .eq('is_active', true)
        .order('name', { ascending: true }),
      isOwner
        ? supabase
            .from('customers')
            .select('id, name, phone_e164')
            .eq('salon_id', ctx.salonId)
            .order('name', { ascending: true })
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (staffRes.error) throw mapPostgresError(staffRes.error);
    if (apptRes.error) throw mapPostgresError(apptRes.error);
    if (srvRes.error) throw mapPostgresError(srvRes.error);
    if (custRes.error) throw mapPostgresError(custRes.error);

    return NextResponse.json({
      salon,
      role: ctx.effectiveRole,
      myStaffId: ctx.staffId,
      staff: staffRes.data ?? [],
      appointments: apptRes.data ?? [],
      services: srvRes.data ?? [],
      customers: custRes.data ?? [],
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireSalonMemberApiContext();
    const body = await request.json();
    const parsed = internalBookingSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid booking payload.', 400, parsed.error.flatten());
    }

    const input = parsed.data;
    const isOwner = ctx.effectiveRole === 'salon_owner' || ctx.effectiveRole === 'platform_admin';
    if (!isOwner && ctx.staffId && input.staffId !== ctx.staffId) {
      throw new AppError('FORBIDDEN', 'Stylists can only book appointments for themselves.', 403);
    }

    const admin = createSupabaseAdminClient();
    const { data: salon, error: salonErr } = await admin
      .from('salons')
      .select('id, timezone')
      .eq('id', ctx.salonId)
      .single();
    if (salonErr) throw mapPostgresError(salonErr);

    let custName = input.customerName ?? '';
    let custPhone = input.customerPhone ? normalizePhoneE164(input.customerPhone) : null;
    let custEmail = input.customerEmail || null;

    if (input.customerId) {
      const { data: existingCust, error: cErr } = await admin
        .from('customers')
        .select('name, phone_e164, email')
        .eq('salon_id', ctx.salonId)
        .eq('id', input.customerId)
        .single();
      if (cErr || !existingCust) throw new AppError('BAD_REQUEST', 'Selected customer not found.', 400);
      custName = existingCust.name;
      custPhone = existingCust.phone_e164;
      custEmail = existingCust.email;
    }

    if (!custName || !custPhone) {
      throw new AppError('BAD_REQUEST', 'Customer name and valid phone are required.', 400);
    }

    const startsAtUtc = zonedDateTimeToUtc(input.date, input.time, salon.timezone);

    const { data: rpcRows, error: rpcErr } = await admin.rpc('create_booking', {
      p_salon_id: ctx.salonId,
      p_staff_id: input.staffId,
      p_service_ids: input.serviceIds,
      p_starts_at: startsAtUtc.toISOString(),
      p_customer_name: custName,
      p_customer_phone_e164: custPhone,
      p_customer_email: custEmail,
      p_notes: input.notes || null,
      p_idempotency_key: null,
      p_guest_token_hash: null,
      p_profile_id: null,
    });

    if (rpcErr) throw mapPostgresError(rpcErr);
    const created = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
    return NextResponse.json({ booking: created }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
