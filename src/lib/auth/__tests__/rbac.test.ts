import { describe, expect, it } from 'vitest';
import {
  canRoleAccessPath,
  getDefaultHomeForRole,
  isProtectedAppPath,
} from '../rbac';

describe('RBAC route authorization', () => {
  it('identifies protected management routes accurately', () => {
    expect(isProtectedAppPath('/dashboard')).toBe(true);
    expect(isProtectedAppPath('/freelancer')).toBe(true);
    expect(isProtectedAppPath('/account')).toBe(true);
    expect(isProtectedAppPath('/book')).toBe(false);
    expect(isProtectedAppPath('/login')).toBe(false);
    expect(isProtectedAppPath('/')).toBe(false);
  });

  it('grants salon_owner and platform_admin full management access', () => {
    expect(canRoleAccessPath('salon_owner', '/dashboard')).toBe(true);
    expect(canRoleAccessPath('salon_owner', '/staff')).toBe(true);
    expect(canRoleAccessPath('salon_owner', '/billing')).toBe(true);
    expect(canRoleAccessPath('salon_owner', '/settings')).toBe(true);
    expect(canRoleAccessPath('platform_admin', '/dashboard')).toBe(true);
  });

  it('restricts stylists to appointments, freelancer portal, and account', () => {
    expect(canRoleAccessPath('independent_stylist', '/freelancer')).toBe(true);
    expect(canRoleAccessPath('independent_stylist', '/appointments')).toBe(true);
    expect(canRoleAccessPath('independent_stylist', '/account')).toBe(true);

    expect(canRoleAccessPath('independent_stylist', '/dashboard')).toBe(false);
    expect(canRoleAccessPath('independent_stylist', '/staff')).toBe(false);
    expect(canRoleAccessPath('independent_stylist', '/billing')).toBe(false);
    expect(canRoleAccessPath('independent_stylist', '/settings')).toBe(false);
    expect(canRoleAccessPath('salon_staff', '/customers')).toBe(false);
  });

  it('restricts customers from owner and stylist workspaces', () => {
    expect(canRoleAccessPath('customer', '/my-bookings')).toBe(true);
    expect(canRoleAccessPath('customer', '/account')).toBe(true);
    expect(canRoleAccessPath('customer', '/dashboard')).toBe(false);
    expect(canRoleAccessPath('customer', '/freelancer')).toBe(false);
    expect(getDefaultHomeForRole('customer')).toBe('/my-bookings');
  });
});
