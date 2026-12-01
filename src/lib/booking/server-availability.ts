import { AppError, mapPostgresError } from '@/lib/errors';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  computeSlotsForStaff,
  getZonedDateAndMinutes,
  zonedDateTimeToUtc,
  type TimeWindowMinutes,
} from './availability';

export interface ComputedDayAvailability {
  salonId: string;
  timezone: string;
  slotIntervalMinutes: number;
  totalDurationMinutes: number;
  bufferMinutes: number;
  slots: Array<{
    time: string;
    available: boolean;
    availableStaffIds: string[];
  }>;
}

/**
 * Computes real 15-minute availability slots for a salon, date, service list, and optional staffId ('any' or UUID).
 */
export async function getAvailabilityForDate(params: {
  salonSlug: string;
  dateISO: string;
  serviceIds: string[];
  staffId?: string | null; // null or 'any' checks all eligible active stylists
}): Promise<ComputedDayAvailability> {
  const { salonSlug, dateISO, serviceIds, staffId } = params;
  if (serviceIds.length === 0) {
    throw new AppError('BAD_REQUEST', 'At least one serviceId is required.', 400);
  }

  const admin = createSupabaseAdminClient();

  const { data: salon, error: salonErr } = await admin
    .from('salons')
    .select('*')
    .eq('slug', salonSlug)
    .eq('is_active', true)
    .single();

  if (salonErr || !salon) {
    throw new AppError('NOT_FOUND', 'Salon not found.', 404);
  }

  const { data: servicesData, error: srvErr } = await admin
    .from('services')
    .select('id, duration_minutes, buffer_minutes')
    .eq('salon_id', salon.id)
    .in('id', serviceIds)
    .eq('is_active', true);

  if (srvErr) throw mapPostgresError(srvErr);
  const serviceMap = new Map((servicesData ?? []).map((s) => [s.id, s]));

  let totalDurationMinutes = 0;
  let bufferMinutes = salon.default_buffer_minutes as number;
  for (const sid of serviceIds) {
    const srv = serviceMap.get(sid);
    if (!srv) {
      throw new AppError('BAD_REQUEST', 'One or more selected services are unavailable.', 400);
    }
    totalDurationMinutes += srv.duration_minutes;
    bufferMinutes = srv.buffer_minutes ?? salon.default_buffer_minutes;
  }

  const [y, m, d] = dateISO.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();

  const [holidayRes, salonHoursRes, staffRes, staffSrvRes] = await Promise.all([
    admin
      .from('salon_holidays')
      .select('*')
      .eq('salon_id', salon.id)
      .eq('holiday_date', dateISO)
      .maybeSingle(),
    admin
      .from('salon_working_hours')
      .select('*')
      .eq('salon_id', salon.id)
      .eq('day_of_week', dow)
      .maybeSingle(),
    staffId && staffId !== 'any'
      ? admin
          .from('staff')
          .select('id')
          .eq('salon_id', salon.id)
          .eq('id', staffId)
          .eq('is_active', true)
      : admin.from('staff').select('id').eq('salon_id', salon.id).eq('is_active', true),
    admin.from('staff_services').select('staff_id, service_id').eq('salon_id', salon.id),
  ]);

  if (holidayRes.error) throw mapPostgresError(holidayRes.error);
  if (salonHoursRes.error) throw mapPostgresError(salonHoursRes.error);
  if (staffRes.error) throw mapPostgresError(staffRes.error);
  if (staffSrvRes.error) throw mapPostgresError(staffSrvRes.error);

  const salonOpen = holidayRes.data
    ? {
        isClosed: holidayRes.data.is_closed as boolean,
        openTime: holidayRes.data.open_time as string | null,
        closeTime: holidayRes.data.close_time as string | null,
      }
    : {
        isClosed: salonHoursRes.data ? Boolean(salonHoursRes.data.is_closed) : true,
        openTime: (salonHoursRes.data?.open_time as string | null) ?? null,
        closeTime: (salonHoursRes.data?.close_time as string | null) ?? null,
      };

  // Filter stylists who can perform all selected services (when staff_services mappings exist for that stylist)
  const servicesByStaff = new Map<string, Set<string>>();
  for (const row of staffSrvRes.data ?? []) {
    const set = servicesByStaff.get(row.staff_id) ?? new Set<string>();
    set.add(row.service_id);
    servicesByStaff.set(row.staff_id, set);
  }

  const candidateStaffIds = (staffRes.data ?? [])
    .map((s) => s.id as string)
    .filter((id) => {
      const assigned = servicesByStaff.get(id);
      if (!assigned || assigned.size === 0) return true; // if no explicit restriction, allow
      return serviceIds.every((sid) => assigned.has(sid));
    });

  if (candidateStaffIds.length === 0 || salonOpen.isClosed) {
    return {
      salonId: salon.id,
      timezone: salon.timezone,
      slotIntervalMinutes: salon.slot_interval_minutes,
      totalDurationMinutes,
      bufferMinutes,
      slots: [],
    };
  }

  const dayStartUtc = zonedDateTimeToUtc(dateISO, '00:00', salon.timezone);
  const dayEndUtc = new Date(dayStartUtc.getTime() + 24 * 60 * 60_000);

  const [staffHoursRes, staffExcRes, apptsRes] = await Promise.all([
    admin
      .from('staff_working_hours')
      .select('*')
      .eq('salon_id', salon.id)
      .eq('day_of_week', dow)
      .in('staff_id', candidateStaffIds),
    admin
      .from('staff_availability_exceptions')
      .select('*')
      .eq('salon_id', salon.id)
      .eq('exception_date', dateISO)
      .in('staff_id', candidateStaffIds),
    admin
      .from('appointments')
      .select('staff_id, starts_at, blocked_until')
      .eq('salon_id', salon.id)
      .in('staff_id', candidateStaffIds)
      .in('status', ['pending', 'confirmed'])
      .lt('starts_at', dayEndUtc.toISOString())
      .gt('blocked_until', dayStartUtc.toISOString()),
  ]);

  if (staffHoursRes.error) throw mapPostgresError(staffHoursRes.error);
  if (staffExcRes.error) throw mapPostgresError(staffExcRes.error);
  if (apptsRes.error) throw mapPostgresError(apptsRes.error);

  const staffHoursMap = new Map((staffHoursRes.data ?? []).map((h) => [h.staff_id as string, h]));
  const excByStaff = new Map<string, typeof staffExcRes.data>();
  for (const e of staffExcRes.data ?? []) {
    const list = excByStaff.get(e.staff_id) ?? [];
    list.push(e);
    excByStaff.set(e.staff_id, list);
  }

  const bookingsByStaff = new Map<string, TimeWindowMinutes[]>();
  for (const appt of apptsRes.data ?? []) {
    const sZoned = getZonedDateAndMinutes(new Date(appt.starts_at), salon.timezone);
    const eZoned = getZonedDateAndMinutes(new Date(appt.blocked_until), salon.timezone);
    const startMin = sZoned.dateISO < dateISO ? 0 : sZoned.minutes;
    const endMin = eZoned.dateISO > dateISO ? 24 * 60 : eZoned.minutes;
    const list = bookingsByStaff.get(appt.staff_id) ?? [];
    list.push({ startMin, endMin });
    bookingsByStaff.set(appt.staff_id, list);
  }

  const slotMap = new Map<string, Set<string>>();
  const orderedTimes: string[] = [];

  for (const sid of candidateStaffIds) {
    const sh = staffHoursMap.get(sid);
    const staffSchedule = sh
      ? {
          isWorking: Boolean(sh.is_working),
          startTime: (sh.start_time as string | null) ?? null,
          endTime: (sh.end_time as string | null) ?? null,
          breakStart: (sh.break_start as string | null) ?? null,
          breakEnd: (sh.break_end as string | null) ?? null,
        }
      : {
          isWorking: true,
          startTime: salonOpen.openTime,
          endTime: salonOpen.closeTime,
          breakStart: null,
          breakEnd: null,
        };

    const staffSlots = computeSlotsForStaff({
      dateISO,
      timezone: salon.timezone,
      slotIntervalMinutes: salon.slot_interval_minutes,
      minLeadMinutes: salon.min_booking_lead_minutes,
      serviceDurationMinutes: totalDurationMinutes,
      bufferMinutes,
      salonOpen,
      staffSchedule,
      staffExceptions: (excByStaff.get(sid) ?? []).map((e) => ({
        type: e.type,
        startTime: e.start_time,
        endTime: e.end_time,
      })),
      existingBookings: bookingsByStaff.get(sid) ?? [],
    });

    for (const slot of staffSlots) {
      if (!slotMap.has(slot.time)) {
        slotMap.set(slot.time, new Set());
        orderedTimes.push(slot.time);
      }
      if (slot.available) {
        slotMap.get(slot.time)!.add(sid);
      }
    }
  }

  orderedTimes.sort();

  return {
    salonId: salon.id,
    timezone: salon.timezone,
    slotIntervalMinutes: salon.slot_interval_minutes,
    totalDurationMinutes,
    bufferMinutes,
    slots: orderedTimes.map((time) => {
      const staffSet = slotMap.get(time)!;
      return {
        time,
        available: staffSet.size > 0,
        availableStaffIds: Array.from(staffSet),
      };
    }),
  };
}
