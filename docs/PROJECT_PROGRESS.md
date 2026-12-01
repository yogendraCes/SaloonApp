# Zenyme — Project Progress Checklist

Tracked per `writing-block.md` Section 16. A task is marked `[x]` only after implementation and verification.

## Phase 1 — Repository Audit and Architecture Review
- [x] Inspect complete folder structure, `package.json`, build config, and git state
- [x] Audit all routes, layouts, components, Zustand store, and business logic
- [x] Run `npx tsc --noEmit` and `npm run lint` baseline checks
- [x] Create `docs/CURRENT_ARCHITECTURE.md`
- [x] Create `docs/FEATURE_INVENTORY.md`
- [x] Create `docs/AUDIT_REPORT.md`
- [x] Create `docs/IMPLEMENTATION_ROADMAP.md`
- [x] Create `docs/PROJECT_PROGRESS.md`
- [x] Phase 2 DB design reviewed (`docs/DATABASE_DESIGN.md`, `docs/DATABASE_DESIGN_REVIEW.md`)

## Phase 1.5 — Pre-Backend Stabilization & Test Setup
- [x] Re-enable TypeScript & ESLint checks in `next.config.ts`, fix `<img>` warnings (`next/image`), remove stale `dist/`
- [x] Extract shared `src/lib/date.ts`, `src/lib/scheduling.ts`, and `src/lib/payouts.ts`
- [x] Fix `?stylist=` → `?staff=` deep-link, hardcoded QR label, and multi-day booth rent math on `/freelancer`
- [x] Fix UTC date bug on `/dashboard`, empty-staff guard in `AppLayout` & `/freelancer`, and `cancelled` badge styles
- [x] Fix `BookingModal` duration-blind slot check and add Zustand `hasHydrated` state
- [x] Install Vitest and pass unit tests for scheduling and payout calculations
- [ ] User approval to begin Phase 2 implementation

## Phase 2 — Backend and Database Foundation
- [x] Configure Supabase environment template and typed env helpers (`.env.example`, `src/lib/env.ts`)
- [x] Install and configure separate browser, server, admin, and middleware Supabase clients
- [x] Author SQL migrations for core, ledger, OTP/guest-token, and audit tables (`0001_initial_schema.sql`)
- [x] Configure database constraints (UUIDs, composite FKs, indexes, GiST exclusion constraints, lifecycle & ledger triggers, `create_booking` & `claim_customer_records` RPCs)
- [x] Configure Row Level Security (RLS) policies, grants, and `SECURITY DEFINER` helpers (`0002_rls_policies.sql`)
- [x] Add idempotent Zenyme Studio seed migration (`0004_seed_zenyme_studio.sql`)
- [x] Implement server-side database types, error mapping, and salon catalog helper (`src/types/database.ts`, `src/lib/errors.ts`, `src/lib/db/salon.ts`)
- [x] Apply migrations to live Supabase instance (`0001`–`0005`) and verify seeded catalog + RLS isolation (`42501` for `anon` on sensitive tables)

## Phase 3 — Authentication and Authorization
- [x] Implement customer, salon owner, and stylist registration (`/register`, `0006_auth_profile_trigger.sql`)
- [x] Implement real login, logout, forgot password, reset password, and PKCE callback (`/login`, `/api/auth/logout`, `/forgot-password`, `/reset-password`, `/auth/callback`)
- [x] Add `src/middleware.ts` session refresh and protected route enforcement
- [x] Implement server-side RBAC (`src/lib/auth/rbac.ts`, `src/lib/auth/session.ts`) and `/account` profile page
- [x] Gate demo `RoleSwitcherBar` behind `NEXT_PUBLIC_DEMO_MODE === 'true'`
- [x] Run `0006_auth_profile_trigger.sql` in Supabase SQL Editor and verify live signup/login & owner onboarding

## Phase 4 — Salon Management
- [x] Salon profile, booking rules, weekly operating hours, and holidays management (`/settings`, `/api/salon/settings`, `/api/salon/holidays`)
- [x] Services CRUD with categories, durations, buffers, pricing, and active/inactive toggle (`/services`, `/api/salon/services`)
- [x] Staff CRUD with profiles, assigned services, effective-dated compensation configs, and working hours/breaks (`/staff`, `/api/salon/staff`)

## Phase 5 — Core Booking Engine
- [x] Implement server-side 15-minute availability calculator (`src/lib/booking/availability.ts`, `src/lib/booking/server-availability.ts`, `/api/availability`)
- [x] Implement guest OTP verification with rate limiting & lockout (`/api/bookings/otp/send`, `/api/bookings/otp/verify`)
- [x] Implement concurrency-safe `POST /api/bookings` via `create_booking` RPC (multi-service duration, buffer, `'any'` stylist support, `23P01` conflict mapping)
- [x] Implement `GET/PATCH /api/bookings/[reference]` for cancellation, rescheduling, and scoped guest token authorization
- [x] Wire `/book` wizard to PostgreSQL catalog, 15-minute availability, OTP verification, and live booking creation

## Phase 6 — Customer Application
- [x] Wire `/` storefront to live PostgreSQL catalog, categories, stylists, and timezone-aware open/closed hours (`StorefrontClient`)
- [x] End-to-end guest & customer booking flow with OTP verification and scoped guest link (`/book`, `/booking/[reference]`)
- [x] Customer portal (`/my-bookings`, `/api/customer/appointments`, `/api/customer/claim`) with upcoming/history, cancel, reschedule, and OTP-verified history claiming

## Phase 7 — Salon Owner Dashboard
- [x] Real database-backed KPI overview, daily/weekly/monthly revenue, and stylist/service performance (`/dashboard`, `/api/salon/overview`)
- [x] Appointment management calendar with role-scoping, status filter, walk-in booking, completion with tips/payment, no-show, and cancel (`/appointments`, `/api/salon/appointments`)
- [x] Customer CRM with search, edit, and appointment history (`/customers`, `/api/salon/customers`)
- [x] Billing & downloadable receipts (`/billing`, `/api/salon/billing`)

## Phase 8 — Independent Stylist Dashboard
- [x] Stylist-scoped appointments, self-service profile, working hours, and days-off exceptions (`/freelancer`, `/api/stylist/portal`)
- [x] Immutable `stylist_earnings_ledger` breakdown (commission, tips, booth rent, net take-home) with period filtering and payout history
- [x] Working `/book?staff=<id>` deep-link and scannable `QRCodeSVG` generation

## Phase 9 — Payments and Notifications
- [x] Razorpay order creation, server-side HMAC signature + API verification, idempotent webhook handler, and owner refunds (`/api/payments/razorpay/*`, `/api/webhooks/razorpay`)
- [x] Transactional email notification service with `notifications` table persistence & Resend adapter (`src/lib/notifications/service.ts`)
- [ ] Configure live `RAZORPAY_*` & `RESEND_API_KEY` secrets when ready for live payment/email testing (and evaluate official WhatsApp Business API templates)

## Phase 10 — Testing and Security
- [x] Vitest unit tests (availability, RBAC, payouts, phone E.164, OTP tokens, Razorpay HMAC, DB error mapping)
- [x] Live integration tests (`tests/integration/supabase-rls-and-concurrency.test.ts` — RLS isolation + concurrent `23P01` double-booking lock)
- [x] Playwright E2E smoke test suite configured (`playwright.config.ts`, `e2e/smoke.spec.ts`)
- [x] Security hardening headers in `next.config.ts` (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`)

## Phase 11 — Production Readiness
- [x] Add `/privacy`, `/terms`, `/support`, `/api/health`, and `src/app/error.tsx` boundary
- [x] Security headers & strict TypeScript/ESLint build enforcement in `next.config.ts`
- [ ] Rotate Supabase secret key, configure production Vercel env vars, and deploy to custom domain

## Phase 12 — Documentation and Portfolio
- [x] Update `README.md` with verified full-stack architecture, setup, and scripts
- [x] Create `docs/API_REFERENCE.md` and `docs/ARCHITECTURE_AND_ER.md`
- [ ] Capture production screenshots & demo walkthrough video after Vercel deploy
