import { NextResponse } from 'next/server';
import { getPublicSalonCatalog } from '@/lib/db/salon';
import { toErrorResponse } from '@/lib/errors';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get('slug') || 'zenyme-studio';
    const catalog = await getPublicSalonCatalog(slug);

    if (!catalog) {
      return NextResponse.json({ salon: null, workingHours: [], services: [], staff: [] });
    }

    return NextResponse.json(catalog);
  } catch (error) {
    return toErrorResponse(error);
  }
}
