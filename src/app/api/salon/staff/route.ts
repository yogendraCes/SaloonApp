import { NextResponse } from 'next/server';
import { requireOwnerApiContext } from '@/lib/auth/api-guard';
import { getLocalDateISO } from '@/lib/date';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { staffInputSchema } from '@/lib/validators/salon';

export async function GET() {
  try {
    const { salonId } = await requireOwnerApiContext();
    const supabase = await createSupabaseServerClient();

    const [staffRes, staffServicesRes, hoursRes, compRes] = await Promise.all([
      supabase.from('staff').select('*').eq('salon_id', salonId).order('name', { ascending: true }),
      supabase.from('staff_services').select('staff_id, service_id').eq('salon_id', salonId),
      supabase
        .from('staff_working_hours')
        .select('*')
        .eq('salon_id', salonId)
        .order('day_of_week', { ascending: true }),
      supabase
        .from('staff_compensation_configs')
        .select('*')
        .eq('salon_id', salonId)
        .is('effective_to', null),
    ]);

    if (staffRes.error) throw mapPostgresError(staffRes.error);
    if (staffServicesRes.error) throw mapPostgresError(staffServicesRes.error);
    if (hoursRes.error) throw mapPostgresError(hoursRes.error);
    if (compRes.error) throw mapPostgresError(compRes.error);

    const servicesByStaff = new Map<string, string[]>();
    for (const row of staffServicesRes.data ?? []) {
      const list = servicesByStaff.get(row.staff_id) ?? [];
      list.push(row.service_id);
      servicesByStaff.set(row.staff_id, list);
    }

    const hoursByStaff = new Map<string, unknown[]>();
    for (const row of hoursRes.data ?? []) {
      const list = hoursByStaff.get(row.staff_id) ?? [];
      list.push(row);
      hoursByStaff.set(row.staff_id, list);
    }

    const compByStaff = new Map<string, unknown>();
    for (const row of compRes.data ?? []) {
      compByStaff.set(row.staff_id, row);
    }

    const enriched = (staffRes.data ?? []).map((member) => ({
      ...member,
      service_ids: servicesByStaff.get(member.id) ?? [],
      working_hours: hoursByStaff.get(member.id) ?? [],
      compensation: compByStaff.get(member.id) ?? null,
    }));

    return NextResponse.json({ staff: enriched });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const body = await request.json();
    const parsed = staffInputSchema.safeParse(body);

    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid staff payload.', 400, parsed.error.flatten());
    }

    const { service_ids, compensation, working_hours, ...staffFields } = parsed.data;
    const supabase = await createSupabaseServerClient();

    const { data: created, error: createErr } = await supabase
      .from('staff')
      .insert({
        salon_id: salonId,
        ...staffFields,
        bio: staffFields.bio || null,
      })
      .select('*')
      .single();

    if (createErr) throw mapPostgresError(createErr);

    if (service_ids && service_ids.length > 0) {
      const rows = service_ids.map((serviceId) => ({
        salon_id: salonId,
        staff_id: created.id,
        service_id: serviceId,
      }));
      const { error: srvErr } = await supabase.from('staff_services').insert(rows);
      if (srvErr) throw mapPostgresError(srvErr);
    }

    if (compensation) {
      const { error: compErr } = await supabase.from('staff_compensation_configs').insert({
        salon_id: salonId,
        staff_id: created.id,
        model: compensation.model,
        commission_rate: compensation.commission_rate,
        booth_rent_amount: compensation.booth_rent_amount,
        booth_rent_cadence: compensation.booth_rent_cadence,
        effective_from: getLocalDateISO(),
      });
      if (compErr) throw mapPostgresError(compErr);
    }

    if (working_hours && working_hours.length === 7) {
      const rows = working_hours.map((h) => ({
        salon_id: salonId,
        staff_id: created.id,
        day_of_week: h.day_of_week,
        is_working: h.is_working,
        start_time: h.is_working ? h.start_time || '10:00' : null,
        end_time: h.is_working ? h.end_time || '21:00' : null,
        break_start: h.is_working && h.break_start ? h.break_start : null,
        break_end: h.is_working && h.break_end ? h.break_end : null,
      }));
      const { error: hoursErr } = await supabase.from('staff_working_hours').insert(rows);
      if (hoursErr) throw mapPostgresError(hoursErr);
    }

    return NextResponse.json({ staff: created }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
