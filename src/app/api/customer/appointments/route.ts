import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      throw new AppError('UNAUTHORIZED', 'Authentication required.', 401);
    }

    const supabase = await createSupabaseServerClient();
    const { data: customerRows, error: custErr } = await supabase
      .from('customers')
      .select('id')
      .eq('profile_id', auth.userId);

    if (custErr) throw mapPostgresError(custErr);
    const customerIds = (customerRows ?? []).map((c) => c.id);

    if (customerIds.length === 0) {
      return NextResponse.json({ appointments: [] });
    }

    const { data, error } = await supabase
      .from('appointments')
      .select(
        `
        id, booking_reference, salon_id, staff_id, starts_at, ends_at,
        total_duration_minutes, total_price, status, notes, created_at,
        salons!inner(slug, name, timezone, cancellation_window_minutes),
        staff!inner(id, name, role_title),
        appointment_services(service_id, service_name_snapshot, duration_minutes_snapshot, price_snapshot, sort_order)
      `,
      )
      .in('customer_id', customerIds)
      .order('starts_at', { ascending: false });

    if (error) throw mapPostgresError(error);
    return NextResponse.json({ appointments: data ?? [] });
  } catch (error) {
    return toErrorResponse(error);
  }
}
