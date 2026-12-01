import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ status: 'degraded', database: 'unconfigured' }, { status: 200 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from('salons').select('id').limit(1);
    if (error) {
      return NextResponse.json({ status: 'error', database: 'unreachable' }, { status: 503 });
    }
    return NextResponse.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
  } catch {
    return NextResponse.json({ status: 'error', database: 'unreachable' }, { status: 503 });
  }
}
