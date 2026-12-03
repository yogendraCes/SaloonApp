import { NextResponse } from 'next/server';
import { requireOwnerApiContext } from '@/lib/auth/api-guard';
import { getZonedDateAndMinutes, zonedDateTimeToUtc } from '@/lib/booking/availability';
import { mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const { salonId } = await requireOwnerApiContext();
    const supabase = await createSupabaseServerClient();

    const { data: salon, error: salonErr } = await supabase
      .from('salons')
      .select('id, name, slug, timezone')
      .eq('id', salonId)
      .single();
    if (salonErr) throw mapPostgresError(salonErr);

    const tz = salon.timezone || 'Asia/Kolkata';
    const now = new Date();
    const { dateISO: todayISO } = getZonedDateAndMinutes(now, tz);

    const todayStartUtc = zonedDateTimeToUtc(todayISO, '00:00', tz);
    const todayEndUtc = new Date(todayStartUtc.getTime() + 24 * 60 * 60_000);
    const weekAgoUtc = new Date(todayStartUtc.getTime() - 6 * 24 * 60 * 60_000);
    const monthStartISO = `${todayISO.slice(0, 7)}-01`;
    const monthStartUtc = zonedDateTimeToUtc(monthStartISO, '00:00', tz);

    const [apptsRes, custCountRes] = await Promise.all([
      supabase
        .from('appointments')
        .select(
          `
          id, booking_reference, starts_at, ends_at, total_price, tips_amount, status,
          staff!inner(id, name),
          customers!inner(id, name, phone_e164),
          appointment_services(service_name_snapshot, price_snapshot)
        `,
        )
        .eq('salon_id', salonId)
        .order('starts_at', { ascending: false })
        .limit(500),
      supabase
        .from('customers')
        .select('id', { count: 'exact', head: true })
        .eq('salon_id', salonId),
    ]);

    if (apptsRes.error) throw mapPostgresError(apptsRes.error);
    if (custCountRes.error) throw mapPostgresError(custCountRes.error);

    const appts = apptsRes.data ?? [];

    let totalAppointments = 0;
    let todayCount = 0;
    let upcomingCount = 0;
    let completedCount = 0;
    let cancelledCount = 0;
    let noShowCount = 0;

    let dailyRevenue = 0;
    let weeklyRevenue = 0;
    let monthlyRevenue = 0;

    const staffPerf = new Map<string, { name: string; count: number; revenue: number }>();
    const servicePerf = new Map<string, { name: string; count: number; revenue: number }>();
    const todayAppointments: typeof appts = [];

    for (const a of appts) {
      totalAppointments += 1;
      const startMs = new Date(a.starts_at).getTime();
      const price = Number(a.total_price ?? 0);

      if (startMs >= todayStartUtc.getTime() && startMs < todayEndUtc.getTime()) {
        todayCount += 1;
        todayAppointments.push(a);
      }
      if ((a.status === 'pending' || a.status === 'confirmed') && startMs >= now.getTime()) {
        upcomingCount += 1;
      }
      if (a.status === 'completed') {
        completedCount += 1;
        if (startMs >= todayStartUtc.getTime() && startMs < todayEndUtc.getTime()) {
          dailyRevenue += price;
        }
        if (startMs >= weekAgoUtc.getTime() && startMs < todayEndUtc.getTime()) {
          weeklyRevenue += price;
        }
        if (startMs >= monthStartUtc.getTime() && startMs < todayEndUtc.getTime()) {
          monthlyRevenue += price;
        }

        const staffInfo = Array.isArray(a.staff) ? a.staff[0] : a.staff;
        if (staffInfo) {
          const prev = staffPerf.get(staffInfo.id) ?? { name: staffInfo.name, count: 0, revenue: 0 };
          prev.count += 1;
          prev.revenue += price;
          staffPerf.set(staffInfo.id, prev);
        }

        for (const srv of a.appointment_services ?? []) {
          const prev = servicePerf.get(srv.service_name_snapshot) ?? {
            name: srv.service_name_snapshot,
            count: 0,
            revenue: 0,
          };
          prev.count += 1;
          prev.revenue += Number(srv.price_snapshot ?? 0);
          servicePerf.set(srv.service_name_snapshot, prev);
        }
      } else if (a.status === 'cancelled') {
        cancelledCount += 1;
      } else if (a.status === 'no_show') {
        noShowCount += 1;
      }
    }

    return NextResponse.json({
      salon,
      todayISO,
      metrics: {
        totalCustomers: custCountRes.count ?? 0,
        totalAppointments,
        todayCount,
        upcomingCount,
        completedCount,
        cancelledCount,
        noShowCount,
        dailyRevenue,
        weeklyRevenue,
        monthlyRevenue,
      },
      todayAppointments: todayAppointments.sort(
        (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
      ),
      staffPerformance: Array.from(staffPerf.values()).sort((a, b) => b.revenue - a.revenue),
      servicePerformance: Array.from(servicePerf.values()).sort((a, b) => b.revenue - a.revenue),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
