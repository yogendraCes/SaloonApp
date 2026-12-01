import { redirect } from 'next/navigation';
import { AppLayout } from '@/components/layout/AppLayout';
import { getAuthContext } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function Layout({ children }: { children: React.ReactNode }) {
  const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
  const auth = await getAuthContext();

  if (!auth && !isDemoMode) {
    redirect('/login');
  }

  return <AppLayout auth={auth} isDemoMode={isDemoMode}>{children}</AppLayout>;
}
