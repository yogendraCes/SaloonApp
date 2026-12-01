import { NextResponse } from 'next/server';
import { requireOwnerApiContext } from '@/lib/auth/api-guard';
import { normalizePhoneE164 } from '@/lib/booking/phone';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import * as z from 'zod';

const updateCustomerSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  email: z.string().trim().email().or(z.literal('')).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateCustomerSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid customer update.', 400, parsed.error.flatten());
    }

    const updates: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.email !== undefined) updates.email = parsed.data.email || null;
    if (parsed.data.phone !== undefined) {
      const e164 = normalizePhoneE164(parsed.data.phone);
      if (!e164) throw new AppError('BAD_REQUEST', 'Invalid phone number.', 400);
      updates.phone_e164 = e164;
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from('customers')
      .update(updates)
      .eq('id', id)
      .eq('salon_id', salonId)
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);
    return NextResponse.json({ customer: data });
  } catch (error) {
    return toErrorResponse(error);
  }
}
