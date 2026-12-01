import { isSupabaseConfigured } from '@/lib/env';
import { mapPostgresError } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { DbSalon, DbSalonWorkingHour, DbService, DbStaff } from '@/types/database';

export interface PublicSalonCatalog {
  salon: DbSalon;
  workingHours: DbSalonWorkingHour[];
  services: DbService[];
  staff: DbStaff[];
}

/**
 * Loads public salon catalog data from Supabase using the RLS-enforced server client.
 * Returns null if Supabase env vars are not yet configured (e.g. local build before Phase 3).
 */
export async function getPublicSalonCatalog(
  slug = 'zenyme-studio',
): Promise<PublicSalonCatalog | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();

  const { data: salon, error: salonError } = await supabase
    .from('salons')
    .select('*')
    .eq('slug', slug)
    .eq('is_active', true)
    .single<DbSalon>();

  if (salonError) {
    throw mapPostgresError(salonError);
  }

  const [hoursRes, servicesRes, staffRes] = await Promise.all([
    supabase
      .from('salon_working_hours')
      .select('*')
      .eq('salon_id', salon.id)
      .order('day_of_week', { ascending: true }),
    supabase
      .from('services')
      .select('*')
      .eq('salon_id', salon.id)
      .eq('is_active', true)
      .order('name', { ascending: true }),
    supabase
      .from('staff')
      .select('*')
      .eq('salon_id', salon.id)
      .eq('is_active', true)
      .order('name', { ascending: true }),
  ]);

  if (hoursRes.error) throw mapPostgresError(hoursRes.error);
  if (servicesRes.error) throw mapPostgresError(servicesRes.error);
  if (staffRes.error) throw mapPostgresError(staffRes.error);

  return {
    salon,
    workingHours: (hoursRes.data ?? []) as DbSalonWorkingHour[],
    services: (servicesRes.data ?? []) as DbService[],
    staff: (staffRes.data ?? []) as DbStaff[],
  };
}
