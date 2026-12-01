export type SalonMemberRole = 'salon_owner' | 'salon_staff' | 'independent_stylist';
export type CompensationModel = 'commission_only' | 'booth_rent_only' | 'hybrid';
export type BoothRentCadence = 'daily_worked' | 'daily_scheduled';
export type ExceptionType = 'day_off' | 'custom_hours' | 'blocked_slot';
export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';
export type LedgerEntryType = 'service_commission' | 'tip' | 'booth_rent_charge' | 'adjustment' | 'reversal';
export type PayoutStatus = 'draft' | 'approved' | 'paid' | 'void';
export type PaymentStatus = 'pending' | 'authorized' | 'paid' | 'failed' | 'refunded';
export type NotificationChannel = 'email' | 'sms' | 'whatsapp';

export interface DbSalon {
  id: string;
  slug: string;
  name: string;
  short_name: string | null;
  tagline: string | null;
  description: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  email: string | null;
  address_json: Record<string, unknown>;
  timezone: string;
  slot_interval_minutes: number;
  default_buffer_minutes: number;
  min_booking_lead_minutes: number;
  cancellation_window_minutes: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DbSalonWorkingHour {
  id: string;
  salon_id: string;
  day_of_week: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
}

export interface DbService {
  id: string;
  salon_id: string;
  category: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  buffer_minutes: number | null;
  price: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DbStaff {
  id: string;
  salon_id: string;
  profile_id: string | null;
  name: string;
  role_title: string;
  bio: string | null;
  specialties: string[];
  color: string;
  rating: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DbAppointment {
  id: string;
  salon_id: string;
  booking_reference: string;
  idempotency_key: string | null;
  customer_id: string;
  staff_id: string;
  starts_at: string;
  ends_at: string;
  blocked_until: string;
  total_duration_minutes: number;
  buffer_minutes: number;
  total_price: number;
  status: AppointmentStatus;
  pending_expires_at: string | null;
  tips_amount: number;
  notes: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbLedgerEntry {
  id: string;
  salon_id: string;
  staff_id: string;
  appointment_id: string | null;
  payout_id: string | null;
  entry_type: LedgerEntryType;
  amount: number;
  service_date: string;
  commissionable_base_snapshot: number | null;
  commission_rate_snapshot: number | null;
  compensation_model_snapshot: CompensationModel | null;
  compensation_config_id: string | null;
  notes: string | null;
  created_at: string;
}
