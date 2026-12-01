import { NextResponse } from 'next/server';

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'SLOT_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: ErrorCode, message: string, status = 400, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

interface PgLikeError {
  code?: string;
  message?: string;
  details?: string;
}

/**
 * Maps PostgreSQL / PostgREST error codes to safe client-facing AppErrors.
 */
export function mapPostgresError(error: unknown): AppError {
  const err = (error ?? {}) as PgLikeError;

  switch (err.code) {
    case '23P01': // exclusion_violation (e.g. overlapping booking time_window)
      return new AppError(
        'SLOT_UNAVAILABLE',
        'This time slot is no longer available for the selected stylist.',
        409,
      );
    case '23505': // unique_violation
      return new AppError('CONFLICT', 'A conflicting record already exists.', 409);
    case '23503': // foreign_key_violation
      return new AppError('BAD_REQUEST', 'Referenced salon, staff, or service does not exist.', 400);
    case '23514': // check_violation
      return new AppError('BAD_REQUEST', 'One or more values violate business constraints.', 400);
    case '42501': // insufficient_privilege / RLS
      return new AppError('FORBIDDEN', 'You do not have permission to perform this action.', 403);
    case 'PGRST116': // single row expected
      return new AppError('NOT_FOUND', 'Requested record was not found.', 404);
    default:
      return new AppError('INTERNAL_ERROR', 'An unexpected server error occurred.', 500);
  }
}

export function toErrorResponse(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status },
    );
  }

  console.error('[Zenyme Server Error]', error);
  return NextResponse.json(
    { error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' } },
    { status: 500 },
  );
}
