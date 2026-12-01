import * as z from 'zod';

const timeHHMM = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use HH:MM format');

export const salonWorkingHourSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  is_closed: z.boolean(),
  open_time: timeHHMM.nullable().optional(),
  close_time: timeHHMM.nullable().optional(),
});

export const salonSettingsUpdateSchema = z.object({
  name: z.string().trim().min(1, 'Salon name is required').max(120),
  short_name: z.string().trim().max(80).nullable().optional(),
  tagline: z.string().trim().max(180).nullable().optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  whatsapp_number: z.string().trim().max(30).nullable().optional(),
  email: z.string().trim().email('Invalid email').or(z.literal('')).nullable().optional(),
  address_json: z
    .object({
      street: z.string().trim().max(200).optional(),
      area: z.string().trim().max(200).optional(),
      city: z.string().trim().max(100).optional(),
      state: z.string().trim().max(100).optional(),
      pincode: z.string().trim().max(20).optional(),
    })
    .optional(),
  timezone: z.string().trim().min(1).max(60),
  slot_interval_minutes: z.coerce.number().int().refine((v) => [10, 15, 20, 30, 60].includes(v), {
    message: 'Slot interval must be 10, 15, 20, 30, or 60 minutes',
  }),
  default_buffer_minutes: z.coerce.number().int().min(0).max(120),
  min_booking_lead_minutes: z.coerce.number().int().min(0).max(10080),
  cancellation_window_minutes: z.coerce.number().int().min(0).max(10080),
  working_hours: z.array(salonWorkingHourSchema).length(7).optional(),
});

export const salonHolidaySchema = z.object({
  holiday_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  is_closed: z.boolean().default(true),
  open_time: timeHHMM.nullable().optional(),
  close_time: timeHHMM.nullable().optional(),
  reason: z.string().trim().max(200).nullable().optional(),
});

export const serviceInputSchema = z.object({
  category: z.string().trim().min(1, 'Category is required').max(80),
  name: z.string().trim().min(1, 'Service name is required').max(120),
  description: z.string().trim().max(500).nullable().optional(),
  duration_minutes: z.coerce.number().int().min(5, 'Minimum 5 minutes').max(600),
  buffer_minutes: z.coerce.number().int().min(0).max(120).nullable().optional(),
  price: z.coerce.number().min(0, 'Price cannot be negative'),
  is_active: z.boolean().optional().default(true),
});

export const staffWorkingHourSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  is_working: z.boolean(),
  start_time: timeHHMM.nullable().optional(),
  end_time: timeHHMM.nullable().optional(),
  break_start: timeHHMM.nullable().optional(),
  break_end: timeHHMM.nullable().optional(),
});

export const staffInputSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  role_title: z.string().trim().min(1, 'Role is required').max(120),
  bio: z.string().trim().max(600).nullable().optional(),
  specialties: z.array(z.string().trim().min(1)).default([]),
  color: z.string().trim().min(1).default('bg-pink-100 border-pink-200 text-pink-700'),
  is_active: z.boolean().optional().default(true),
  service_ids: z.array(z.string().uuid()).optional(),
  compensation: z
    .object({
      model: z.enum(['commission_only', 'booth_rent_only', 'hybrid']),
      commission_rate: z.coerce.number().min(0).max(100),
      booth_rent_amount: z.coerce.number().min(0),
      booth_rent_cadence: z.enum(['daily_worked', 'daily_scheduled']).default('daily_worked'),
    })
    .optional(),
  working_hours: z.array(staffWorkingHourSchema).length(7).optional(),
});
