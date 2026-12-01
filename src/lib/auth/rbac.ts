import type { SalonMemberRole } from '@/types/database';

export type EffectiveRole = SalonMemberRole | 'customer' | 'platform_admin';

export const PROTECTED_APP_PATHS = [
  '/dashboard',
  '/appointments',
  '/freelancer',
  '/customers',
  '/services',
  '/staff',
  '/billing',
  '/settings',
  '/my-bookings',
  '/account',
] as const;

const OWNER_ONLY_PATHS = [
  '/dashboard',
  '/customers',
  '/services',
  '/staff',
  '/billing',
  '/settings',
];

const STYLIST_ALLOWED_PATHS = ['/appointments', '/freelancer', '/my-bookings', '/account'];
const CUSTOMER_ALLOWED_PATHS = ['/my-bookings', '/account'];

export function isProtectedAppPath(pathname: string): boolean {
  return PROTECTED_APP_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function canRoleAccessPath(role: EffectiveRole, pathname: string): boolean {
  if (role === 'platform_admin' || role === 'salon_owner') {
    return true;
  }

  if (role === 'salon_staff' || role === 'independent_stylist') {
    if (OWNER_ONLY_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
      return false;
    }
    return STYLIST_ALLOWED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  }

  // customer
  return CUSTOMER_ALLOWED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function getDefaultHomeForRole(role: EffectiveRole): string {
  if (role === 'platform_admin' || role === 'salon_owner') return '/dashboard';
  if (role === 'salon_staff' || role === 'independent_stylist') return '/freelancer';
  return '/my-bookings';
}
