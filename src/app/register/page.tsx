'use client';

import { Scissors, AlertCircle, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/env';

type RegistrationRole = 'customer' | 'salon_owner' | 'independent_stylist';

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function RegisterPage() {
  const router = useRouter();
  const [role, setRole] = useState<RegistrationRole>('customer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [salonName, setSalonName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!isSupabaseConfigured()) {
      setErrorMessage('Authentication service is not configured.');
      return;
    }

    if (role === 'salon_owner' && !toSlug(salonName)) {
      setErrorMessage('Please enter a valid salon name.');
      return;
    }

    setIsLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const origin = window.location.origin;

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=/account`,
          data: {
            full_name: fullName.trim(),
            intended_role: role,
            salon_name: role === 'salon_owner' ? salonName.trim() : undefined,
          },
        },
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      if (data.session && role === 'salon_owner') {
        const slug = `${toSlug(salonName)}-${Math.random().toString(36).slice(2, 6)}`;
        const { error: salonErr } = await supabase.rpc('create_salon_for_owner', {
          p_salon_name: salonName.trim(),
          p_salon_slug: slug,
        });
        if (salonErr) {
          setErrorMessage(salonErr.message);
          return;
        }
        router.push('/dashboard');
        router.refresh();
        return;
      }

      if (data.session) {
        router.push(role === 'independent_stylist' ? '/account' : '/book');
        router.refresh();
        return;
      }

      setSuccessMessage(
        'Account created! Please check your email inbox to confirm your address before signing in.',
      );
    } catch {
      setErrorMessage('Unable to register right now. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9F8F6] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 text-[#262420]">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <Link href="/" className="bg-[#A49A87] text-[#1C1A17] p-2.5 rounded-xl shadow-md">
            <Scissors className="w-8 h-8" />
          </Link>
        </div>
        <h2 className="mt-6 text-center text-3xl font-extrabold text-[#262420]">
          Create your Zenyme account
        </h2>
        <p className="mt-2 text-center text-sm text-[#7C756A]">
          Choose how you want to use Zenyme
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow-sm sm:rounded-xl sm:px-10 border border-[#E8E5DF]">
          {errorMessage && (
            <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-700">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-sm text-[#423F39]">{successMessage}</p>
              <Link
                href="/login"
                className="inline-block w-full py-2.5 px-4 rounded-lg text-sm font-bold text-[#1C1A17] bg-[#A49A87] hover:bg-[#8C8270] hover:text-white transition-colors"
              >
                Go to Sign in
              </Link>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C756A] mb-2">
                  Account Type
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'customer', label: 'Customer' },
                    { id: 'salon_owner', label: 'Salon Owner' },
                    { id: 'independent_stylist', label: 'Stylist' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRole(item.id as RegistrationRole)}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-colors ${
                        role === item.id
                          ? 'bg-[#A49A87] text-[#1C1A17] border-[#A49A87]'
                          : 'bg-[#F9F8F6] text-[#605B52] border-[#E8E5DF] hover:border-[#CCC8C3]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="fullName" className="block text-sm font-medium text-[#423F39]">
                  Full Name
                </label>
                <input
                  id="fullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="mt-1 block w-full px-3 py-2 border border-[#CCC8C3] rounded-lg sm:text-sm text-[#262420] focus:outline-none focus:ring-[#A49A87] focus:border-[#A49A87]"
                />
              </div>

              {role === 'salon_owner' && (
                <div>
                  <label htmlFor="salonName" className="block text-sm font-medium text-[#423F39]">
                    Salon Name
                  </label>
                  <input
                    id="salonName"
                    type="text"
                    required
                    value={salonName}
                    onChange={(e) => setSalonName(e.target.value)}
                    placeholder="Luxe Hair Lounge"
                    className="mt-1 block w-full px-3 py-2 border border-[#CCC8C3] rounded-lg sm:text-sm text-[#262420] focus:outline-none focus:ring-[#A49A87] focus:border-[#A49A87]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-[#423F39]">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 block w-full px-3 py-2 border border-[#CCC8C3] rounded-lg sm:text-sm text-[#262420] focus:outline-none focus:ring-[#A49A87] focus:border-[#A49A87]"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-[#423F39]">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="mt-1 block w-full px-3 py-2 border border-[#CCC8C3] rounded-lg sm:text-sm text-[#262420] focus:outline-none focus:ring-[#A49A87] focus:border-[#A49A87]"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-lg shadow-sm text-sm font-bold text-[#1C1A17] bg-[#A49A87] hover:bg-[#8C8270] hover:text-white transition-colors disabled:opacity-70"
              >
                {isLoading ? 'Creating account...' : 'Create account'}
              </button>
            </form>
          )}

          <p className="mt-6 text-center text-xs text-[#7C756A]">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-[#6F6656] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
