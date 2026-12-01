import { describe, expect, it } from 'vitest';
import {
  computeSlotsForStaff,
  zonedDateTimeToUtc,
} from '../availability';

describe('booking availability engine', () => {
  it('converts Asia/Kolkata local date+time to exact UTC instant', () => {
    const utc = zonedDateTimeToUtc('2026-12-02', '10:00', 'Asia/Kolkata');
    // IST is UTC+05:30 -> 10:00 IST = 04:30 UTC
    expect(utc.toISOString()).toBe('2026-12-02T04:30:00.000Z');
  });

  it('generates 15-minute slots respecting breaks, buffers, lead time, and bookings', () => {
    const slots = computeSlotsForStaff({
      dateISO: '2026-12-02',
      timezone: 'Asia/Kolkata',
      slotIntervalMinutes: 15,
      minLeadMinutes: 30,
      serviceDurationMinutes: 45,
      bufferMinutes: 15,
      salonOpen: { isClosed: false, openTime: '10:00', closeTime: '14:00' },
      staffSchedule: {
        isWorking: true,
        startTime: '10:00',
        endTime: '14:00',
        breakStart: '12:00',
        breakEnd: '12:30',
      },
      staffExceptions: [],
      existingBookings: [
        // Existing 10:30 - 11:15 booking
        { startMin: 10 * 60 + 30, endMin: 11 * 60 + 15 },
      ],
      now: new Date('2026-12-02T04:15:00.000Z'), // 09:45 IST -> lead cutoff 10:15 IST
    });

    const map = new Map(slots.map((s) => [s.time, s.available]));
    // 10:00 is before 10:15 lead cutoff -> false
    expect(map.get('10:00')).toBe(false);
    // 10:15 + 45m + 15m buffer = 11:15, overlaps 10:30 -> false
    expect(map.get('10:15')).toBe(false);
    // 11:15 + 45m = 12:00 (plus 15m buffer = 12:15) overlaps break 12:00..12:30 -> false
    expect(map.get('11:15')).toBe(false);
    // 12:30 + 45m = 13:15 (plus 15m buffer = 13:30) -> true
    expect(map.get('12:30')).toBe(true);
    // 13:15 + 45m = 14:00 -> true
    expect(map.get('13:15')).toBe(true);
    // 13:30 + 45m = 14:15 > 14:00 -> not generated
    expect(map.has('13:30')).toBe(false);
  });

  it('returns empty slots when salon is closed or staff has day_off', () => {
    const closed = computeSlotsForStaff({
      dateISO: '2026-12-07',
      timezone: 'Asia/Kolkata',
      slotIntervalMinutes: 15,
      minLeadMinutes: 30,
      serviceDurationMinutes: 30,
      bufferMinutes: 0,
      salonOpen: { isClosed: true },
      staffSchedule: { isWorking: true, startTime: '10:00', endTime: '21:00' },
      staffExceptions: [],
      existingBookings: [],
    });
    expect(closed).toEqual([]);

    const dayOff = computeSlotsForStaff({
      dateISO: '2026-12-02',
      timezone: 'Asia/Kolkata',
      slotIntervalMinutes: 15,
      minLeadMinutes: 30,
      serviceDurationMinutes: 30,
      bufferMinutes: 0,
      salonOpen: { isClosed: false, openTime: '10:00', closeTime: '21:00' },
      staffSchedule: { isWorking: true, startTime: '10:00', endTime: '21:00' },
      staffExceptions: [{ type: 'day_off' }],
      existingBookings: [],
    });
    expect(dayOff).toEqual([]);
  });
});
