import { NextResponse } from 'next/server';
import { requireOwnerApiContext } from '@/lib/auth/api-guard';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { salonHolidaySchema } from '@/lib/validators/salon';

export async function POST(request: Request) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const body = await request.json();
    const parsed = salonHolidaySchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid holiday payload.', 400, parsed.error.flatten());
    }

    const supabase = await createSupabaseServerClient();
    const { is_closed, open_time, close_time, holiday_date, reason } = parsed.data;

    const { data, error } = await supabase
      .from('salon_holidays')
      .upsert(
        {
          salon_id: salonId,
          holiday_date,
          is_closed,
          open_time: is_closed ? null : open_time || '10:00',
          close_time: is_closed ? null : close_time || '18:00',
          reason: reason || null,
        },
        { onConflict: 'salon_id,holiday_date' },
      )
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);
    return NextResponse.json({ holiday: data }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      throw new AppError('BAD_REQUEST', 'Holiday id is required.', 400);
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from('salon_holidays')
      .delete()
      .eq('id', id)
      .eq('salon_id', salonId);

    if (error) throw mapPostgresError(error);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
