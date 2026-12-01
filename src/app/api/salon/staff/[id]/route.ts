import { NextResponse } from 'next/server';
import { requireOwnerApiContext } from '@/lib/auth/api-guard';
import { getLocalDateISO } from '@/lib/date';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { staffInputSchema } from '@/lib/validators/salon';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = staffInputSchema.partial().safeParse(body);

    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid staff update.', 400, parsed.error.flatten());
    }

    const { service_ids, compensation, working_hours, ...staffFields } = parsed.data;
    const supabase = await createSupabaseServerClient();

    if (Object.keys(staffFields).length > 0) {
      const { error: updErr } = await supabase
        .from('staff')
        .update({
          ...staffFields,
          bio: staffFields.bio === undefined ? undefined : staffFields.bio || null,
        })
        .eq('id', id)
        .eq('salon_id', salonId);
      if (updErr) throw mapPostgresError(updErr);
    }

    if (service_ids !== undefined) {
      const { error: delErr } = await supabase
        .from('staff_services')
        .delete()
        .eq('salon_id', salonId)
        .eq('staff_id', id);
      if (delErr) throw mapPostgresError(delErr);

      if (service_ids.length > 0) {
        const rows = service_ids.map((serviceId) => ({
          salon_id: salonId,
          staff_id: id,
          service_id: serviceId,
        }));
        const { error: insErr } = await supabase.from('staff_services').insert(rows);
        if (insErr) throw mapPostgresError(insErr);
      }
    }

    if (compensation) {
      const today = getLocalDateISO();
      const { data: activeComp } = await supabase
        .from('staff_compensation_configs')
        .select('id, effective_from')
        .eq('salon_id', salonId)
        .eq('staff_id', id)
        .is('effective_to', null)
        .maybeSingle();

      if (activeComp && activeComp.effective_from === today) {
        const { error: compUpdErr } = await supabase
          .from('staff_compensation_configs')
          .update({
            model: compensation.model,
            commission_rate: compensation.commission_rate,
            booth_rent_amount: compensation.booth_rent_amount,
            booth_rent_cadence: compensation.booth_rent_cadence,
          })
          .eq('id', activeComp.id);
        if (compUpdErr) throw mapPostgresError(compUpdErr);
      } else {
        if (activeComp) {
          const { error: closeErr } = await supabase
            .from('staff_compensation_configs')
            .update({ effective_to: today })
            .eq('id', activeComp.id);
          if (closeErr) throw mapPostgresError(closeErr);
        }
        const { error: insCompErr } = await supabase.from('staff_compensation_configs').insert({
          salon_id: salonId,
          staff_id: id,
          model: compensation.model,
          commission_rate: compensation.commission_rate,
          booth_rent_amount: compensation.booth_rent_amount,
          booth_rent_cadence: compensation.booth_rent_cadence,
          effective_from: today,
        });
        if (insCompErr) throw mapPostgresError(insCompErr);
      }
    }

    if (working_hours && working_hours.length === 7) {
      const rows = working_hours.map((h) => ({
        salon_id: salonId,
        staff_id: id,
        day_of_week: h.day_of_week,
        is_working: h.is_working,
        start_time: h.is_working ? h.start_time || '10:00' : null,
        end_time: h.is_working ? h.end_time || '21:00' : null,
        break_start: h.is_working && h.break_start ? h.break_start : null,
        break_end: h.is_working && h.break_end ? h.break_end : null,
      }));
      const { error: hoursErr } = await supabase
        .from('staff_working_hours')
        .upsert(rows, { onConflict: 'staff_id,day_of_week' });
      if (hoursErr) throw mapPostgresError(hoursErr);
    }

    const { data: updated, error: fetchErr } = await supabase
      .from('staff')
      .select('*')
      .eq('id', id)
      .eq('salon_id', salonId)
      .single();

    if (fetchErr) throw mapPostgresError(fetchErr);
    return NextResponse.json({ staff: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const { id } = await context.params;
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase
      .from('staff')
      .update({ is_active: false })
      .eq('id', id)
      .eq('salon_id', salonId)
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);
    return NextResponse.json({ staff: data });
  } catch (error) {
    return toErrorResponse(error);
  }
}
