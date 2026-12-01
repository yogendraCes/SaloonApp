import { getLocalDateISO, getWeekdayShort } from './date';

export interface SchedulableAppointment {
  staffId: string;
  date: string;
  serviceId: string;
  startTime: string;
  status: 'scheduled' | 'completed' | 'cancelled';
}

export interface SchedulableService {
  id: string;
  duration: number;
}

/** Convert HH:MM string to total minutes from midnight. */
export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Format HH:MM (24h) into 12-hour AM/PM string. */
export function formatTime12h(time: string): string {
  if (!time) return '';
  const [h, m] = time.split(':');
  const hour = parseInt(h, 10);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${m} ${ampm}`;
}

/** Returns true if two [start, start + duration) windows overlap. */
export function hasConflict(
  startA: string,
  durA: number,
  startB: string,
  durB: number,
): boolean {
  const a1 = toMinutes(startA);
  const a2 = a1 + durA;
  const b1 = toMinutes(startB);
  const b2 = b1 + durB;
  return a1 < b2 && b1 < a2;
}

/**
 * Returns salon operating hours (HH:MM) for a YYYY-MM-DD date based on SALON_CONFIG defaults:
 * Mon: closed | Tue-Fri: 10:00-21:00 | Sat-Sun: 09:00-21:30
 */
export function getSalonHoursForDate(dateISO: string): {
  isClosed: boolean;
  openTime: string;
  closeTime: string;
} {
  const [y, m, d] = dateISO.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay(); // 0=Sun, 1=Mon
  if (day === 1) {
    return { isClosed: true, openTime: '00:00', closeTime: '00:00' };
  }
  if (day === 0 || day === 6) {
    return { isClosed: false, openTime: '09:00', closeTime: '21:30' };
  }
  return { isClosed: false, openTime: '10:00', closeTime: '21:00' };
}

/**
 * Generates HH:MM slots at `intervalMinutes` increments between openTime and closeTime.
 */
export function generateTimeSlots(
  openTime: string,
  closeTime: string,
  intervalMinutes = 30,
): string[] {
  const start = toMinutes(openTime);
  const end = toMinutes(closeTime);
  const slots: string[] = [];
  for (let mins = start; mins < end; mins += intervalMinutes) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    slots.push(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`);
  }
  return slots;
}

/**
 * Checks whether a candidate slot is available for a stylist & service duration on a given date.
 */
export function isSlotAvailable(params: {
  dateISO: string;
  slotTime: string;
  serviceDuration: number;
  staffId: string;
  staffWorkingDays?: string[];
  appointments: SchedulableAppointment[];
  services: SchedulableService[];
  now?: Date;
  enforceSalonHours?: boolean;
}): { available: boolean; reason?: 'closed' | 'staff_off' | 'past' | 'booked' } {
  const {
    dateISO,
    slotTime,
    serviceDuration,
    staffId,
    staffWorkingDays,
    appointments,
    services,
    now = new Date(),
    enforceSalonHours = true,
  } = params;

  if (enforceSalonHours) {
    const hours = getSalonHoursForDate(dateISO);
    if (hours.isClosed) {
      return { available: false, reason: 'closed' };
    }
    const slotStart = toMinutes(slotTime);
    const slotEnd = slotStart + serviceDuration;
    if (slotStart < toMinutes(hours.openTime) || slotEnd > toMinutes(hours.closeTime)) {
      return { available: false, reason: 'closed' };
    }
  }

  if (staffWorkingDays && staffWorkingDays.length > 0) {
    const dayShort = getWeekdayShort(dateISO);
    if (!staffWorkingDays.includes(dayShort)) {
      return { available: false, reason: 'staff_off' };
    }
  }

  const todayISO = getLocalDateISO(now);
  if (dateISO < todayISO) {
    return { available: false, reason: 'past' };
  }
  if (dateISO === todayISO) {
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    if (toMinutes(slotTime) <= currentMinutes) {
      return { available: false, reason: 'past' };
    }
  }

  const conflict = appointments.some((existing) => {
    if (existing.staffId !== staffId) return false;
    if (existing.date !== dateISO) return false;
    if (existing.status === 'cancelled') return false;
    const existingService = services.find((s) => s.id === existing.serviceId);
    const existingDuration = existingService?.duration ?? 30;
    return hasConflict(slotTime, serviceDuration, existing.startTime, existingDuration);
  });

  if (conflict) {
    return { available: false, reason: 'booked' };
  }

  return { available: true };
}
