import { describe, expect, it } from 'vitest';
import { calculateStylistPayout } from '../payouts';

describe('calculateStylistPayout', () => {
  const services = [
    { id: 'srv1', price: 1000 },
    { id: 'srv2', price: 2000 },
  ];

  it('deducts booth rent once per distinct worked day in hybrid mode', () => {
    const result = calculateStylistPayout({
      appointments: [
        { date: '2026-12-01', serviceId: 'srv1', status: 'completed', tips: 100 },
        { date: '2026-12-01', serviceId: 'srv2', status: 'completed', tips: 50 },
        { date: '2026-12-02', serviceId: 'srv1', status: 'completed', tips: 0 },
        { date: '2026-12-03', serviceId: 'srv2', status: 'cancelled', tips: 500 },
      ],
      services,
      commissionRate: 70,
      boothRent: 300,
      model: 'hybrid',
    });

    expect(result.completedCount).toBe(3);
    expect(result.workedDaysCount).toBe(2); // Dec 1 and Dec 2
    expect(result.grossBilling).toBe(4000);
    expect(result.commissionEarned).toBe(2800);
    expect(result.totalTips).toBe(150);
    expect(result.boothRentDeduction).toBe(600); // 2 days * 300
    expect(result.netTakeHome).toBe(2350); // 2800 + 150 - 600
  });

  it('supports commission_only with zero booth rent', () => {
    const result = calculateStylistPayout({
      appointments: [{ date: '2026-12-01', serviceId: 'srv2', status: 'completed', tips: 100 }],
      services,
      commissionRate: 60,
      boothRent: 300,
      model: 'commission_only',
    });

    expect(result.commissionEarned).toBe(1200);
    expect(result.boothRentDeduction).toBe(0);
    expect(result.netTakeHome).toBe(1300);
  });

  it('supports booth_rent_only keeping 100% of service revenue minus rent', () => {
    const result = calculateStylistPayout({
      appointments: [{ date: '2026-12-01', serviceId: 'srv2', status: 'completed', tips: 100 }],
      services,
      commissionRate: 60,
      boothRent: 300,
      model: 'booth_rent_only',
    });

    expect(result.commissionEarned).toBe(2000);
    expect(result.boothRentDeduction).toBe(300);
    expect(result.netTakeHome).toBe(1800);
  });
});
