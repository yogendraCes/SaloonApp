import * as z from 'zod';

export const otpSendSchema = z.object({
  salonSlug: z.string().trim().min(1).default('zenyme-studio'),
  phone: z.string().trim().min(7, 'Valid phone number is required').max(20),
});

export const otpVerifySchema = z.object({
  salonSlug: z.string().trim().min(1).default('zenyme-studio'),
  phone: z.string().trim().min(7).max(20),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP code'),
});

export const createBookingSchema = z.object({
  salonSlug: z.string().trim().min(1).default('zenyme-studio'),
  staffId: z.string().trim().min(1), // UUID or 'any'
  serviceIds: z.array(z.string().uuid()).min(1, 'Select at least one service'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM'),
  customerName: z.string().trim().min(1, 'Name is required').max(120),
  customerPhone: z.string().trim().min(7, 'Phone is required').max(20),
  customerEmail: z.string().trim().email('Invalid email').or(z.literal('')).optional(),
  notes: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().uuid().optional(),
  otpVerificationToken: z.string().min(10).optional(),
});

export const bookingActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('cancel'),
    reason: z.string().trim().max(300).optional(),
  }),
  z.object({
    action: z.literal('reschedule'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().regex(/^\d{2}:\d{2}$/),
  }),
]);
