import { describe, expect, it } from 'vitest';
import { AppError, mapPostgresError } from '../errors';

describe('database error mapping', () => {
  it('maps PostgreSQL exclusion violation (23P01) to 409 SLOT_UNAVAILABLE', () => {
    const err = mapPostgresError({ code: '23P01', message: 'conflicting key value' });
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(409);
    expect(err.code).toBe('SLOT_UNAVAILABLE');
  });

  it('maps unique violation (23505) to 409 CONFLICT', () => {
    const err = mapPostgresError({ code: '23505' });
    expect(err.status).toBe(409);
    expect(err.code).toBe('CONFLICT');
  });

  it('maps insufficient privilege (42501) to 403 FORBIDDEN', () => {
    const err = mapPostgresError({ code: '42501' });
    expect(err.status).toBe(403);
    expect(err.code).toBe('FORBIDDEN');
  });

  it('maps unknown errors to 500 INTERNAL_ERROR without leaking details', () => {
    const err = mapPostgresError({ code: '99999', message: 'sensitive internal db detail' });
    expect(err.status).toBe(500);
    expect(err.code).toBe('INTERNAL_ERROR');
    expect(err.message).not.toContain('sensitive');
  });
});
