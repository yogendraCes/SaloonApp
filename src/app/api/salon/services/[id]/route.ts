import { NextResponse } from 'next/server';
import { requireOwnerApiContext } from '@/lib/auth/api-guard';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { serviceInputSchema } from '@/lib/validators/salon';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = serviceInputSchema.partial().safeParse(body);

    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid service update.', 400, parsed.error.flatten());
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from('services')
      .update(parsed.data)
      .eq('id', id)
      .eq('salon_id', salonId)
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);
    return NextResponse.json({ service: data });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const { id } = await context.params;
    const supabase = await createSupabaseServerClient();

    // Soft-deactivate instead of hard delete to preserve historical appointment snapshots
    const { data, error } = await supabase
      .from('services')
      .update({ is_active: false })
      .eq('id', id)
      .eq('salon_id', salonId)
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);
    return NextResponse.json({ service: data });
  } catch (error) {
    return toErrorResponse(error);
  }
}
