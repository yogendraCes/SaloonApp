import { getPublicSalonCatalog } from '@/lib/db/salon';
import { StorefrontClient } from '@/components/StorefrontClient';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const catalog = await getPublicSalonCatalog('zenyme-studio').catch(() => null);
  return <StorefrontClient initialCatalog={catalog} />;
}
