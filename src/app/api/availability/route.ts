import { NextResponse } from 'next/server';
import { getAvailabilityForDate } from '@/lib/booking/server-availability';
import { AppError, toErrorResponse } from '@/lib/errors';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const salonSlug = searchParams.get('salonSlug') || 'zenyme-studio';
    const dateISO = searchParams.get('date') || '';
    const staffId = searchParams.get('staffId');
    const rawServices = searchParams.get('serviceIds') || '';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) {
      throw new AppError('BAD_REQUEST', 'Valid date (YYYY-MM-DD) is required.', 400);
    }

    const serviceIds = rawServices
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (serviceIds.length === 0) {
      throw new AppError('BAD_REQUEST', 'At least one serviceId is required.', 400);
    }

    const result = await getAvailabilityForDate({
      salonSlug,
      dateISO,
      serviceIds,
      staffId,
    });

    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
