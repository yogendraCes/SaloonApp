export type CompensationModel = 'commission_only' | 'booth_rent_only' | 'hybrid';

export interface PayoutAppointment {
  date: string;
  serviceId: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  tips?: number;
}

export interface PayoutService {
  id: string;
  price: number;
}

export interface StylistPayoutResult {
  completedCount: number;
  workedDaysCount: number;
  grossBilling: number;
  commissionEarned: number;
  totalTips: number;
  boothRentDeduction: number;
  netTakeHome: number;
}

/**
 * Computes stylist earnings from completed appointments.
 * Deducts daily booth rent once per distinct worked date (not once across all history).
 */
export function calculateStylistPayout(params: {
  appointments: PayoutAppointment[];
  services: PayoutService[];
  commissionRate: number;
  boothRent: number;
  model?: CompensationModel;
}): StylistPayoutResult {
  const {
    appointments,
    services,
    commissionRate,
    boothRent,
    model = 'hybrid',
  } = params;

  const completedApps = appointments.filter((a) => a.status === 'completed');
  const workedDates = new Set(completedApps.map((a) => a.date));
  const workedDaysCount = workedDates.size;

  const grossBilling = completedApps.reduce((sum, app) => {
    const service = services.find((s) => s.id === app.serviceId);
    return sum + (service?.price ?? 0);
  }, 0);

  const commissionEarned =
    model === 'booth_rent_only'
      ? grossBilling
      : Math.round((grossBilling * commissionRate) / 100);

  const totalTips = completedApps.reduce((sum, app) => sum + (app.tips ?? 0), 0);

  const boothRentDeduction =
    model === 'commission_only' ? 0 : workedDaysCount * boothRent;

  const netTakeHome = commissionEarned + totalTips - boothRentDeduction;

  return {
    completedCount: completedApps.length,
    workedDaysCount,
    grossBilling,
    commissionEarned,
    totalTips,
    boothRentDeduction,
    netTakeHome,
  };
}
