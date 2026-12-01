import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { zonedDateTimeToUtc } from '@/lib/booking/availability';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasEnv = Boolean(url && anonKey && serviceKey);

describe.skipIf(!hasEnv)('Supabase live RLS & booking concurrency', () => {
  it('blocks anonymous reads on sensitive tables and allows public salon catalog', async () => {
    const anon = createClient(url!, anonKey!);

    const salonRes = await anon.from('salons').select('id, slug').eq('slug', 'zenyme-studio').single();
    expect(salonRes.error).toBeNull();
    expect(salonRes.data?.slug).toBe('zenyme-studio');

    for (const table of [
      'customers',
      'appointments',
      'stylist_earnings_ledger',
      'booking_otp_challenges',
      'guest_booking_tokens',
    ]) {
      const res = await anon.from(table).select('id').limit(1);
      expect(res.error?.code).toBe('42501');
    }
  });

  it('prevents concurrent overlapping bookings via GiST exclusion constraint (23P01)', async () => {
    const admin = createClient(url!, serviceKey!, { auth: { persistSession: false } });
    const { data: salon } = await admin
      .from('salons')
      .select('id, timezone')
      .eq('slug', 'zenyme-studio')
      .single();
    const { data: staff } = await admin
      .from('staff')
      .select('id')
      .eq('salon_id', salon!.id)
      .eq('is_active', true)
      .limit(1)
      .single();
    const { data: service } = await admin
      .from('services')
      .select('id')
      .eq('salon_id', salon!.id)
      .eq('is_active', true)
      .limit(1)
      .single();

    // Pick a future Wednesday 30 days out at 11:00 IST
    const future = new Date(Date.now() + 30 * 24 * 60 * 60_000);
    while (future.getUTCDay() !== 3) {
      future.setUTCDate(future.getUTCDate() + 1);
    }
    const dateISO = future.toISOString().slice(0, 10);
    const startsAt = zonedDateTimeToUtc(dateISO, '11:00', salon!.timezone).toISOString();

    const [r1, r2] = await Promise.all([
      admin.rpc('create_booking', {
        p_salon_id: salon!.id,
        p_staff_id: staff!.id,
        p_service_ids: [service!.id],
        p_starts_at: startsAt,
        p_customer_name: 'Concurrent Test A',
        p_customer_phone_e164: '+919999900001',
      }),
      admin.rpc('create_booking', {
        p_salon_id: salon!.id,
        p_staff_id: staff!.id,
        p_service_ids: [service!.id],
        p_starts_at: startsAt,
        p_customer_name: 'Concurrent Test B',
        p_customer_phone_e164: '+919999900002',
      }),
    ]);

    const successes = [r1, r2].filter((r) => !r.error);
    const failures = [r1, r2].filter((r) => r.error);

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);
    expect(failures[0].error?.code).toBe('23P01');

    // Clean up test appointment & customers
    const createdId = Array.isArray(successes[0].data)
      ? successes[0].data[0]?.appointment_id
      : successes[0].data?.appointment_id;
    if (createdId) {
      await admin.from('appointments').delete().eq('id', createdId);
    }
    await admin
      .from('customers')
      .delete()
      .eq('salon_id', salon!.id)
      .in('phone_e164', ['+919999900001', '+919999900002']);
  });
});
