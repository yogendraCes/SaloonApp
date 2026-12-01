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
- [ ] Apply migrations to a live/local Supabase instance once credentials are configured in `.env.local`

## Phase 3 — Authentication and Authorization
- [ ] Implement customer, salon owner, and stylist registration
- [ ] Implement login, logout, forgot password, and password reset
- [ ] Add `middleware.ts` session refresh and protected route enforcement
- [ ] Implement server-side RBAC across all roles
- [ ] Gate/remove demo `RoleSwitcherBar` from authenticated production flows

## Phase 4 — Salon Management
- [ ] Salon creation, profile editing, address/hours, and image uploads
- [ ] Services CRUD with categories, active status, and stylist assignments
- [ ] Staff CRUD with profiles, working hours, breaks, and days off

## Phase 5 — Core Booking Engine
- [ ] Implement server-side availability calculator (hours, exceptions, duration, buffers, timezone)
- [ ] Implement concurrency-safe appointment booking endpoint/RPC
- [ ] Enforce appointment status transitions (`pending`, `confirmed`, `completed`, `cancelled`, `no_show`)
- [ ] Support cancellation, rescheduling, and unique booking references

## Phase 6 — Customer Application
- [ ] Salon discovery/search and service/stylist browsing
- [ ] End-to-end customer booking flow backed by database
- [ ] Customer dashboard (upcoming, history, cancel, reschedule, profile)

## Phase 7 — Salon Owner Dashboard
- [ ] Real database-backed KPI overview and revenue reports
- [ ] Appointment management (calendar, filters, confirm, cancel, reschedule, complete, no-show)
- [ ] Customer CRM (profiles, edit, appointment history)
- [ ] Billing & downloadable/printable receipts

## Phase 8 — Independent Stylist Dashboard
- [ ] Stylist-scoped appointments, availability, and profile management
- [ ] Verified commission / booth-rent / hybrid earnings calculator and payout history
- [ ] Working deep-link and scannable QR code generation

## Phase 9 — Payments and Notifications
- [ ] Razorpay integration with server-side signature & idempotent webhook verification
- [ ] Refund and transaction reconciliation workflows
- [ ] Email notifications (and WhatsApp API evaluation)

## Phase 10 — Testing and Security
- [ ] Vitest unit tests (availability, status transitions, payouts, timezone)
- [ ] Integration tests (auth, RLS isolation, concurrent booking, webhooks)
- [ ] Playwright E2E tests for core user journeys
- [ ] Security audit (rate limiting, headers, input validation, cross-tenant checks)

## Phase 11 — Production Readiness
- [ ] Production Supabase migrations, backups, and Vercel env setup
- [ ] Sentry error monitoring, analytics, performance & image optimization
- [ ] Legal pages (Privacy Policy, Terms, Support) and production verification

## Phase 12 — Documentation and Portfolio
- [ ] Update `README.md`, architecture/ER diagrams, setup guide, and API docs
- [ ] Capture verified screenshots and demo walkthrough
