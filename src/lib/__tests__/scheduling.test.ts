import { describe, expect, it } from 'vitest';
import {
  formatTime12h,
  generateTimeSlots,
  getSalonHoursForDate,
  hasConflict,
  isSlotAvailable,
  toMinutes,
} from '../scheduling';

describe('scheduling utilities', () => {
  it('converts HH:MM to minutes from midnight', () => {
    expect(toMinutes('00:00')).toBe(0);
    expect(toMinutes('09:30')).toBe(570);
    expect(toMinutes('21:15')).toBe(1275);
  });

  it('formats 24h time to 12h AM/PM', () => {
    expect(formatTime12h('09:00')).toBe('9:00 AM');
    expect(formatTime12h('12:30')).toBe('12:30 PM');
    expect(formatTime12h('16:45')).toBe('4:45 PM');
    expect(formatTime12h('')).toBe('');
  });

  it('detects overlapping windows accurately without false positives on adjacent slots', () => {
    // 10:00-10:45 vs 10:45-11:30 -> adjacent, no overlap
    expect(hasConflict('10:00', 45, '10:45', 45)).toBe(false);
    // 10:30 (120m -> 12:30) vs 11:30 (30m -> 12:00) -> overlap!
    expect(hasConflict('10:30', 120, '11:30', 30)).toBe(true);
    // 11:00 (30m) inside 10:00 (120m) -> overlap!
    expect(hasConflict('11:00', 30, '10:00', 120)).toBe(true);
  });

  it('returns SALON_CONFIG operating hours per weekday/weekend/Monday', () => {
    // 2026-11-30 is Monday
    expect(getSalonHoursForDate('2026-11-30')).toEqual({
      isClosed: true,
      openTime: '00:00',
      closeTime: '00:00',
    });
    // 2026-12-01 is Tuesday
    expect(getSalonHoursForDate('2026-12-01')).toEqual({
      isClosed: false,
      openTime: '10:00',
      closeTime: '21:00',
    });
    // 2026-12-05 is Saturday
    expect(getSalonHoursForDate('2026-12-05')).toEqual({
      isClosed: false,
      openTime: '09:00',
      closeTime: '21:30',
    });
  });

  it('generates 15-minute slots cleanly', () => {
    const slots = generateTimeSlots('10:00', '11:00', 15);
    expect(slots).toEqual(['10:00', '10:15', '10:30', '10:45']);
  });

  it('blocks slots that would overrun an existing appointment or salon closing', () => {
    const appointments = [
      {
        staffId: 's1',
        date: '2026-12-02', // Wednesday
        serviceId: 'srv1',
        startTime: '11:30',
        status: 'scheduled' as const,
      },
      {
        staffId: 's1',
        date: '2026-12-02',
        serviceId: 'srv1',
        startTime: '14:00',
        status: 'cancelled' as const,
      },
    ];
    const services = [{ id: 'srv1', duration: 60 }];
    const now = new Date('2026-12-01T08:00:00');

    // 10:30 with 120m service overlaps 11:30
    expect(
      isSlotAvailable({
        dateISO: '2026-12-02',
        slotTime: '10:30',
        serviceDuration: 120,
        staffId: 's1',
        appointments,
        services,
        now,
      }),
    ).toEqual({ available: false, reason: 'booked' });

    // 14:00 cancelled appointment does NOT block
    expect(
      isSlotAvailable({
        dateISO: '2026-12-02',
        slotTime: '14:00',
        serviceDuration: 60,
        staffId: 's1',
        appointments,
        services,
        now,
      }),
    ).toEqual({ available: true });

    // 20:30 with 60m service overruns 21:00 close
    expect(
      isSlotAvailable({
        dateISO: '2026-12-02',
        slotTime: '20:30',
        serviceDuration: 60,
        staffId: 's1',
        appointments,
        services,
        now,
      }),
    ).toEqual({ available: false, reason: 'closed' });
  });
});
