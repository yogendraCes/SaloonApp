import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/dashboard';

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (
        user &&
        user.user_metadata?.intended_role === 'salon_owner' &&
        typeof user.user_metadata?.salon_name === 'string' &&
        user.user_metadata.salon_name.trim().length > 0
      ) {
        const { data: existingMember } = await supabase
          .from('salon_members')
          .select('id')
          .eq('profile_id', user.id)
          .limit(1)
          .maybeSingle();

        if (!existingMember) {
          const salonName = user.user_metadata.salon_name.trim();
          const slug = `${toSlug(salonName) || 'salon'}-${Math.random().toString(36).slice(2, 6)}`;
          await supabase.rpc('create_salon_for_owner', {
            p_salon_name: salonName,
            p_salon_slug: slug,
          });
          return NextResponse.redirect(`${origin}/dashboard`);
        }
      }

      const safeNext = next.startsWith('/') ? next : '/dashboard';
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
