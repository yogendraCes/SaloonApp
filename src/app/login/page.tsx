'use client';

import { Scissors, Eye, EyeOff, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/env';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next');
  const callbackError = searchParams.get('error');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    callbackError ? 'Authentication link expired or invalid. Please sign in again.' : null,
  );

  const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isSupabaseConfigured()) {
      setErrorMessage('Authentication service is not configured.');
      return;
    }

    setIsLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      const safeNext = nextPath && nextPath.startsWith('/') ? nextPath : '/dashboard';
      router.push(safeNext);
      router.refresh();
    } catch {
      setErrorMessage('Unable to sign in right now. Please try again.');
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
          Sign in to Zenyme
        </h2>
        <p className="mt-2 text-center text-sm text-[#7C756A]">
          Access your salon, stylist, or customer account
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

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-[#423F39]">
                Email address
              </label>
              <div className="mt-1">
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="appearance-none block w-full px-3 py-2 border border-[#CCC8C3] rounded-lg shadow-xs placeholder-gray-400 focus:outline-none focus:ring-[#A49A87] focus:border-[#A49A87] sm:text-sm text-[#262420]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-[#423F39]">
                Password
              </label>
              <div className="mt-1 relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="appearance-none block w-full px-3 py-2 pr-10 border border-[#CCC8C3] rounded-lg shadow-xs placeholder-gray-400 focus:outline-none focus:ring-[#A49A87] focus:border-[#A49A87] sm:text-sm text-[#262420]"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-[#968F83] hover:text-[#423F39] focus:outline-none"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end">
              <Link
                href="/forgot-password"
                className="text-sm font-medium text-[#8C8270] hover:text-[#6F6656]"
              >
                Forgot your password?
              </Link>
            </div>

            <div className="space-y-3">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex justify-center items-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-bold text-[#1C1A17] bg-[#A49A87] hover:bg-[#8C8270] hover:text-white focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#A49A87] transition-colors disabled:opacity-70"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-[#1C1A17] border-t-transparent rounded-full animate-spin" />
                ) : (
                  'Sign in'
                )}
              </button>

              {isDemoMode && (
                <button
                  type="button"
                  onClick={() => router.push('/dashboard')}
                  className="w-full flex justify-center items-center py-2.5 px-4 border border-[#CCC8C3] rounded-lg shadow-xs text-sm font-semibold text-[#2C2923] bg-[#E8E5DF] hover:bg-[#D8D3C8] transition-colors"
                >
                  Quick Portfolio Demo
                </button>
              )}
            </div>
          </form>

          <p className="mt-6 text-center text-xs text-[#7C756A]">
            New to Zenyme?{' '}
            <Link href="/register" className="font-semibold text-[#6F6656] hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F9F8F6] flex items-center justify-center text-sm text-[#7C756A]">
          Loading sign in...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
