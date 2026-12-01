import { NextResponse } from 'next/server';
import { requireOwnerApiContext } from '@/lib/auth/api-guard';
import { AppError, mapPostgresError, toErrorResponse } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { serviceInputSchema } from '@/lib/validators/salon';

export async function GET() {
  try {
    const { salonId } = await requireOwnerApiContext();
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase
      .from('services')
      .select('*')
      .eq('salon_id', salonId)
      .order('category', { ascending: true })
      .order('name', { ascending: true });

    if (error) throw mapPostgresError(error);
    return NextResponse.json({ services: data ?? [] });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { salonId } = await requireOwnerApiContext();
    const body = await request.json();
    const parsed = serviceInputSchema.safeParse(body);

    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'Invalid service data.', 400, parsed.error.flatten());
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from('services')
      .insert({
        salon_id: salonId,
        ...parsed.data,
        description: parsed.data.description || null,
        buffer_minutes: parsed.data.buffer_minutes ?? null,
      })
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);
    return NextResponse.json({ service: data }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
