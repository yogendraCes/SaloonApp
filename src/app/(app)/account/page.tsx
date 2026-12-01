'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/env';
import { CheckCircle2, AlertCircle, UserCircle, Building2, Calendar, ArrowRight } from 'lucide-react';

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function AccountPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [hasSalonMembership, setHasSalonMembership] = useState(true);
  const [pendingSalonName, setPendingSalonName] = useState('');
  const [creatingSalon, setCreatingSalon] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!isSupabaseConfigured()) {
        setLoading(false);
        return;
      }
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !active) {
        setLoading(false);
        return;
      }
      const [{ data: profile }, { data: membership }] = await Promise.all([
        supabase
          .from('profiles')
          .select('full_name, phone_e164, email')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('salon_members')
          .select('id')
          .eq('profile_id', user.id)
          .eq('is_active', true)
          .limit(1)
          .maybeSingle(),
      ]);

      if (active) {
        setFullName(profile?.full_name ?? '');
        setEmail(profile?.email ?? user.email ?? '');
        setPhone(profile?.phone_e164 ?? '');
        setHasSalonMembership(Boolean(membership));
        if (typeof user.user_metadata?.salon_name === 'string') {
          setPendingSalonName(user.user_metadata.salon_name);
        }
        setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!isSupabaseConfigured()) return;

    setSaving(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setMessage({ type: 'err', text: 'You must be signed in.' });
        return;
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          phone_e164: phone.trim() ? phone.trim() : null,
        })
        .eq('id', user.id);

      if (error) {
        setMessage({ type: 'err', text: error.message });
        return;
      }
      setMessage({ type: 'ok', text: 'Profile updated.' });
    } catch {
      setMessage({ type: 'err', text: 'Failed to update profile.' });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSalon = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!isSupabaseConfigured() || !toSlug(pendingSalonName)) {
      setMessage({ type: 'err', text: 'Please enter a valid salon name.' });
      return;
    }

    setCreatingSalon(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const slug = `${toSlug(pendingSalonName)}-${Math.random().toString(36).slice(2, 6)}`;
      const { error } = await supabase.rpc('create_salon_for_owner', {
        p_salon_name: pendingSalonName.trim(),
        p_salon_slug: slug,
      });

      if (error) {
        setMessage({ type: 'err', text: error.message });
        return;
      }

      router.push('/dashboard');
      router.refresh();
    } catch {
      setMessage({ type: 'err', text: 'Unable to create salon right now.' });
    } finally {
      setCreatingSalon(false);
    }
  };

  if (loading) {
    return <div className="p-6 text-sm text-[#7C756A]">Loading account...</div>;
  }

  return (
    <div className="p-4 md:p-8 max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <UserCircle className="w-7 h-7 text-[#8C8270]" />
          <div>
            <h1 className="text-2xl font-bold text-[#262420]">Account & Profile</h1>
            <p className="text-sm text-[#7C756A]">Manage your personal details and contact number.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/book"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-[#A49A87] text-[#1C1A17] hover:bg-[#8C8270] hover:text-white transition-colors"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Book Appointment</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold border border-[#E8E5DF] bg-white text-[#605B52] hover:bg-[#F5F4F3] transition-colors"
          >
            <span>Storefront</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-[#E8E5DF] p-6 shadow-xs">
        {message && (
          <div
            className={`mb-4 flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-xs font-medium border ${
              message.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {message.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="fullName" className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
              Full Name
            </label>
            <input
              id="fullName"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm text-[#262420] focus:outline-none focus:ring-2 focus:ring-[#A49A87]"
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
              Email
            </label>
            <input
              id="email"
              type="email"
              disabled
              value={email}
              className="w-full px-3 py-2 border border-[#E8E5DF] bg-[#F9F8F6] rounded-lg text-sm text-[#7C756A]"
            />
          </div>

          <div>
            <label htmlFor="phone" className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
              Phone (E.164 format, e.g. +919876543210)
            </label>
            <input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919876543210"
              className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm text-[#262420] focus:outline-none focus:ring-2 focus:ring-[#A49A87]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg text-sm font-bold text-[#1C1A17] bg-[#A49A87] hover:bg-[#8C8270] hover:text-white transition-colors disabled:opacity-70"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      </div>

      {!hasSalonMembership && (
        <div className="bg-white rounded-xl border border-[#E8E5DF] p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-[#8C8270]" />
            <div>
              <h2 className="text-base font-bold text-[#262420]">Own a Salon? Complete Salon Setup</h2>
              <p className="text-xs text-[#7C756A]">
                Create your salon workspace to unlock the Owner Dashboard, Staff, Services, and Billing.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateSalon} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              value={pendingSalonName}
              onChange={(e) => setPendingSalonName(e.target.value)}
              placeholder="Enter your salon name"
              className="flex-1 px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm text-[#262420] focus:outline-none focus:ring-2 focus:ring-[#A49A87]"
            />
            <button
              type="submit"
              disabled={creatingSalon}
              className="px-4 py-2 rounded-lg text-sm font-bold text-[#1C1A17] bg-[#A49A87] hover:bg-[#8C8270] hover:text-white transition-colors disabled:opacity-70"
            >
              {creatingSalon ? 'Creating...' : 'Create Salon Workspace'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
