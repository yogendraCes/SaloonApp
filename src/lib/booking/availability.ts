export interface TimeWindowMinutes {
  startMin: number;
  endMin: number;
}

export interface AvailabilityInput {
  dateISO: string; // YYYY-MM-DD in salon timezone
  timezone: string;
  slotIntervalMinutes: number;
  minLeadMinutes: number;
  serviceDurationMinutes: number;
  bufferMinutes: number;
  salonOpen: { isClosed: boolean; openTime?: string | null; closeTime?: string | null };
  staffSchedule: {
    isWorking: boolean;
    startTime?: string | null;
    endTime?: string | null;
    breakStart?: string | null;
    breakEnd?: string | null;
  };
  staffExceptions: Array<{
    type: 'day_off' | 'custom_hours' | 'blocked_slot';
    startTime?: string | null;
    endTime?: string | null;
  }>;
  existingBookings: TimeWindowMinutes[]; // in salon local minutes for dateISO
  now?: Date;
}

export interface AvailabilitySlot {
  time: string; // HH:MM
  available: boolean;
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

/**
 * Returns local YYYY-MM-DD and minutes-from-midnight in an IANA timezone (e.g. 'Asia/Kolkata').
 */
export function getZonedDateAndMinutes(date: Date, timeZone: string): {
  dateISO: string;
  minutes: number;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));

  return {
    dateISO: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: hour * 60 + minute,
  };
}

/**
 * Converts a salon-local date (YYYY-MM-DD) + HH:MM into a UTC Date.
 */
export function zonedDateTimeToUtc(dateISO: string, timeHHMM: string, timeZone: string): Date {
  const [y, m, d] = dateISO.split('-').map(Number);
  const [hh, mm] = timeHHMM.split(':').map(Number);
  const utcGuess = new Date(Date.UTC(y, m - 1, d, hh, mm, 0));

  const zoned = getZonedDateAndMinutes(utcGuess, timeZone);
  const [zy, zm, zd] = zoned.dateISO.split('-').map(Number);
  const zonedAsUtc = Date.UTC(zy, zm - 1, zd, Math.floor(zoned.minutes / 60), zoned.minutes % 60, 0);
  const offsetMs = zonedAsUtc - utcGuess.getTime();

  return new Date(utcGuess.getTime() - offsetMs);
}

/**
 * Computes 15-minute (or configured interval) availability slots for a stylist on a given date.
 */
export function computeSlotsForStaff(input: AvailabilityInput): AvailabilitySlot[] {
  const {
    dateISO,
    timezone,
    slotIntervalMinutes,
    minLeadMinutes,
    serviceDurationMinutes,
    bufferMinutes,
    salonOpen,
    staffSchedule,
    staffExceptions,
    existingBookings,
    now = new Date(),
  } = input;

  if (salonOpen.isClosed || !salonOpen.openTime || !salonOpen.closeTime) {
    return [];
  }

  if (staffExceptions.some((e) => e.type === 'day_off')) {
    return [];
  }

  const customHours = staffExceptions.find((e) => e.type === 'custom_hours');
  const staffStartStr = customHours?.startTime ?? staffSchedule.startTime;
  const staffEndStr = customHours?.endTime ?? staffSchedule.endTime;

  if ((!customHours && !staffSchedule.isWorking) || !staffStartStr || !staffEndStr) {
    return [];
  }

  const salonStart = timeToMinutes(salonOpen.openTime);
  const salonEnd = timeToMinutes(salonOpen.closeTime);
  const effectiveStart = Math.max(salonStart, timeToMinutes(staffStartStr));
  const effectiveEnd = Math.min(salonEnd, timeToMinutes(staffEndStr));

  if (effectiveEnd <= effectiveStart) {
    return [];
  }

  const blockedWindows: TimeWindowMinutes[] = [...existingBookings];

  if (staffSchedule.breakStart && staffSchedule.breakEnd) {
    blockedWindows.push({
      startMin: timeToMinutes(staffSchedule.breakStart),
      endMin: timeToMinutes(staffSchedule.breakEnd),
    });
  }

  for (const exc of staffExceptions) {
    if (exc.type === 'blocked_slot' && exc.startTime && exc.endTime) {
      blockedWindows.push({
        startMin: timeToMinutes(exc.startTime),
        endMin: timeToMinutes(exc.endTime),
      });
    }
  }

  const leadCutoff = new Date(now.getTime() + minLeadMinutes * 60_000);
  const cutoffLocal = getZonedDateAndMinutes(leadCutoff, timezone);

  const slots: AvailabilitySlot[] = [];
  const totalOccupied = serviceDurationMinutes + bufferMinutes;

  for (let start = effectiveStart; start + serviceDurationMinutes <= effectiveEnd; start += slotIntervalMinutes) {
    const serviceEnd = start + serviceDurationMinutes;
    const occupiedEnd = start + totalOccupied;

    let available = true;

    if (dateISO < cutoffLocal.dateISO) {
      available = false;
    } else if (dateISO === cutoffLocal.dateISO && start < cutoffLocal.minutes) {
      available = false;
    }

    if (available) {
      for (const blk of blockedWindows) {
        if (start < blk.endMin && blk.startMin < occupiedEnd) {
          available = false;
          break;
        }
      }
    }

    // Ensure service itself finishes before closing (buffer may trail up to close or beyond if desired; keep service within hours)
    if (serviceEnd > effectiveEnd) {
      available = false;
    }

    slots.push({
      time: minutesToTime(start),
      available,
    });
  }

  return slots;
}
