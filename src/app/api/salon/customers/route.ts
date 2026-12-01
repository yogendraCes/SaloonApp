import { NextResponse } from 'next/server';
import { requireOwnerApiContext } from '@/lib/auth/api-guard';
import { normalizePhoneE164 } from '@/lib/booking/phone';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import * as z from 'zod';

const customerInputSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  phone: z.string().trim().min(7, 'Valid phone is required').max(20),
  email: z.string().trim().email('Invalid email').or(z.literal('')).optional(),
});

export async function GET() {
  try {
    const { salonId } = await requireOwnerApiContext();
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase
      .from('customers')
      .select(
        `
        id, name, phone_e164, email, last_visit_at, created_at,
        appointments(id, booking_reference, starts_at, total_price, status)
      `,
      )
      .eq('salon_id', salonId)
      .order('name', { ascending: true });

    if (error) throw mapPostgresError(error);
    return NextResponse.json({ customers: data ?? [] });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const body = await request.json();
    const parsed = customerInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid customer details.', 400, parsed.error.flatten());
    }

    const phoneE164 = normalizePhoneE164(parsed.data.phone);
    if (!phoneE164) {
      throw new AppError('BAD_REQUEST', 'Enter a valid 10-digit or E.164 phone number.', 400);
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from('customers')
      .insert({
        salon_id: salonId,
        name: parsed.data.name,
        phone_e164: phoneE164,
        email: parsed.data.email || null,
      })
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);
    return NextResponse.json({ customer: data }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
