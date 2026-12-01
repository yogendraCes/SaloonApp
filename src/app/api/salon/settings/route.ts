import { NextResponse } from 'next/server';
import { requireOwnerApiContext } from '@/lib/auth/api-guard';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { salonSettingsUpdateSchema } from '@/lib/validators/salon';

export async function GET() {
  try {
    const { salonId } = await requireOwnerApiContext();
    const supabase = await createSupabaseServerClient();

    const [salonRes, hoursRes, holidaysRes] = await Promise.all([
      supabase.from('salons').select('*').eq('id', salonId).single(),
      supabase
        .from('salon_working_hours')
        .select('*')
        .eq('salon_id', salonId)
        .order('day_of_week', { ascending: true }),
      supabase
        .from('salon_holidays')
        .select('*')
        .eq('salon_id', salonId)
        .order('holiday_date', { ascending: true }),
    ]);

    if (salonRes.error) throw mapPostgresError(salonRes.error);
    if (hoursRes.error) throw mapPostgresError(hoursRes.error);
    if (holidaysRes.error) throw mapPostgresError(holidaysRes.error);

    return NextResponse.json({
      salon: salonRes.data,
      workingHours: hoursRes.data ?? [],
      holidays: holidaysRes.data ?? [],
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const body = await request.json();
    const parsed = salonSettingsUpdateSchema.safeParse(body);

    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid salon settings.', 400, parsed.error.flatten());
    }

    const { working_hours, email, ...salonFields } = parsed.data;
    const supabase = await createSupabaseServerClient();

    const { data: updatedSalon, error: updateErr } = await supabase
      .from('salons')
      .update({
        ...salonFields,
        email: email && email.length > 0 ? email : null,
      })
      .eq('id', salonId)
      .select('*')
      .single();

    if (updateErr) throw mapPostgresError(updateErr);

    if (working_hours && working_hours.length === 7) {
      const rows = working_hours.map((h) => ({
        salon_id: salonId,
        day_of_week: h.day_of_week,
        is_closed: h.is_closed,
        open_time: h.is_closed ? null : h.open_time || '10:00',
        close_time: h.is_closed ? null : h.close_time || '21:00',
      }));

      const { error: hoursErr } = await supabase
        .from('salon_working_hours')
        .upsert(rows, { onConflict: 'salon_id,day_of_week' });

      if (hoursErr) throw mapPostgresError(hoursErr);
    }

    return NextResponse.json({ salon: updatedSalon });
  } catch (error) {
    return toErrorResponse(error);
  }
}
