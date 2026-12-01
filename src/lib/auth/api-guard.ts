import { AppError } from '@/lib/errors';
import { getAuthContext, type AuthContext } from './session';

export interface OwnerAuthContext extends AuthContext {
  salonId: string;
}

/**
 * Ensures the caller is an authenticated salon_owner (or platform_admin) with an active salonId.
 */
export async function requireOwnerApiContext(): Promise<OwnerAuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    throw new AppError('UNAUTHORIZED', 'Authentication required.', 401);
  }
  if (ctx.effectiveRole !== 'salon_owner' && ctx.effectiveRole !== 'platform_admin') {
    throw new AppError('FORBIDDEN', 'Salon owner permissions required.', 403);
  }
  if (!ctx.salonId) {
    throw new AppError('BAD_REQUEST', 'No active salon found for this account.', 400);
  }
  return { ...ctx, salonId: ctx.salonId };
}

export interface SalonMemberApiContext extends AuthContext {
  salonId: string;
}

/**
 * Ensures the caller is an active salon member (owner, staff, or independent stylist).
 */
export async function requireSalonMemberApiContext(): Promise<SalonMemberApiContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    throw new AppError('UNAUTHORIZED', 'Authentication required.', 401);
  }
  if (
    ctx.effectiveRole !== 'salon_owner' &&
    ctx.effectiveRole !== 'platform_admin' &&
    ctx.effectiveRole !== 'salon_staff' &&
    ctx.effectiveRole !== 'independent_stylist'
  ) {
    throw new AppError('FORBIDDEN', 'Salon staff or owner permissions required.', 403);
  }
  if (!ctx.salonId) {
    throw new AppError('BAD_REQUEST', 'No active salon found for this account.', 400);
  }
  return { ...ctx, salonId: ctx.salonId };
}
