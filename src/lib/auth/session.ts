import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import type { SalonMemberRole } from '@/types/database';
import { canRoleAccessPath, type EffectiveRole } from './rbac';

export interface AuthContext {
  userId: string;
  email: string | null;
  fullName: string;
  phoneE164: string | null;
  isPlatformAdmin: boolean;
  salonId: string | null;
  salonRole: SalonMemberRole | null;
  staffId: string | null;
  effectiveRole: EffectiveRole;
}

/**
 * Resolves the authenticated user's real identity, salon membership, and RBAC role
 * from Supabase Auth + PostgreSQL (never trusts client state).
 */
export async function getAuthContext(): Promise<AuthContext | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase
      .from('profiles')
      .select('full_name, phone_e164, is_platform_admin')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('salon_members')
      .select('salon_id, role')
      .eq('profile_id', user.id)
      .eq('is_active', true)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);

  let staffId: string | null = null;
  if (membership?.salon_id) {
    const { data: staffRow } = await supabase
      .from('staff')
      .select('id')
      .eq('salon_id', membership.salon_id)
      .eq('profile_id', user.id)
      .eq('is_active', true)
      .maybeSingle();
    staffId = staffRow?.id ?? null;
  }

  const isPlatformAdmin = Boolean(profile?.is_platform_admin);
  const salonRole = (membership?.role as SalonMemberRole | undefined) ?? null;

  const effectiveRole: EffectiveRole = isPlatformAdmin
    ? 'platform_admin'
    : salonRole ?? 'customer';

  return {
    userId: user.id,
    email: user.email ?? null,
    fullName:
      profile?.full_name ||
      (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : null) ||
      user.email?.split('@')[0] ||
      'User',
    phoneE164: profile?.phone_e164 ?? null,
    isPlatformAdmin,
    salonId: membership?.salon_id ?? null,
    salonRole,
    staffId,
    effectiveRole,
  };
}

export async function requireAuthContext(pathname?: string): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    const next = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
    redirect(`/login${next}`);
  }
  if (pathname && !canRoleAccessPath(ctx.effectiveRole, pathname)) {
    redirect('/account');
  }
  return ctx;
}
