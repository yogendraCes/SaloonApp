# Zenyme — Implementation Roadmap & Migration Strategy (`Phase 1`)

## 1. Safest Migration Path (Prototype → Full-Stack SaaS)

To keep the application deployable at every step and preserve existing UI components without a risky big-bang rewrite, follow a **strangler-pattern migration**:

1. **Harden Shared Domain Logic & Build First (Pre-Backend Cleanup)**:
   - Re-enable TypeScript/ESLint enforcement in `next.config.ts`.
   - Extract duplicated scheduling/date/money math into pure, unit-tested utilities (`src/lib/scheduling.ts`, `src/lib/date.ts`, `src/lib/payouts.ts`) and fix immediate client bugs (`?staff=` link, UTC dashboard date, `BookingModal` overlap check, empty-staff guard).
2. **Stand Up Database & Auth in Parallel (No UI Disruption)**:
   - Provision Supabase (PostgreSQL + Auth), add `@supabase/ssr` + `@supabase/supabase-js`, create SQL migrations + RLS policies, and verify schema/auth with integration tests while existing UI keeps working.
3. **Gate Demo Mode & Introduce Real Auth (`middleware.ts`)**:
   - Replace mock `/login` with real Supabase Auth flows (sign up, login, logout, forgot/reset password) and enforce server-side session + role checks on `(app)/*` routes.
   - Keep `RoleSwitcherBar` gated behind an explicit non-production/demo environment flag (`NEXT_PUBLIC_DEMO_MODE=false` in production) or remove it once auth is live.
4. **Migrate Domain Modules Slice-by-Slice to Server Operations**:
   - Migrate in dependency order: **Salons & Profiles → Services & Staff/Working Hours → Core Booking Engine (RPC/Exclusion Constraints) → Customer Views → Owner Dashboard → Freelancer Dashboard → Payments & Notifications**.
   - Refactor Zustand (`useStore.ts`) from a `localStorage` pseudo-database into a lightweight UI-state store (e.g., selected calendar date, active modal, filters), sourcing all business data from Server Components / Route Handlers / Server Actions.

---

## 2. Prioritized Implementation Backlog

### Phase 1.5 — Immediate Pre-Backend Stabilization (Quick Wins on Current Codebase)
| Priority | Task | Files Affected |
|---|---|---|
| Critical | Remove `ignoreDuringBuilds` & `ignoreBuildErrors`; fix 3 `<img>` warnings (`next/image`) and remove stale `dist/` | `next.config.ts`, `src/app/page.tsx`, `package.json` |
| High | Fix stylist deep-link query param (`?stylist=` → `?staff=`) and hardcoded `"Scan & Book Aisha"` | `src/app/(app)/freelancer/page.tsx`, `src/app/book/page.tsx` |
| High | Fix UTC date bug on `/dashboard` by unifying local date helper | `src/lib/date.ts`, `src/app/(app)/dashboard/page.tsx`, `src/store/useStore.ts` |
| High | Extract shared `hasConflict` / `getAvailableSlots` into `src/lib/scheduling.ts` and fix `BookingModal` duration-blind check | `src/lib/scheduling.ts`, `src/components/BookingModal.tsx`, `src/app/book/page.tsx`, `src/store/useStore.ts` |
| High | Guard empty `staff` array in `AppLayout` and `/freelancer`; add Zustand hydration guard | `src/components/layout/AppLayout.tsx`, `src/app/(app)/freelancer/page.tsx` |
| Medium | Fix `cancelled` status styling on `/dashboard` & `/freelancer`; install Vitest and test `scheduling` + payout helpers | `src/app/(app)/dashboard/page.tsx`, `src/app/(app)/freelancer/page.tsx` |

### Phase 2 — Backend & Database Foundation (Supabase + PostgreSQL)
- Configure Supabase project, environment variables (`.env.local`, `.env.example`), browser/server/admin clients (`src/lib/supabase/*`).
- Create versioned SQL migrations for core entities: `profiles`, `salons`, `salon_members`, `customers`, `staff`, `services`, `staff_services`, `working_hours`, `staff_availability_exceptions`, `appointments`, `appointment_services`, `payments`, `notifications`, plus `commissions`/`payouts`/`audit_logs` as needed.
- Enforce UUID PKs, foreign keys (`ON DELETE RESTRICT` or soft-delete `is_active` flags to preserve historical billing), timestamps, indexes, and PostgreSQL **exclusion constraints** (`btree_gist` + `tstzrange`) on `appointments` to guarantee zero overlapping non-cancelled bookings per stylist.
- Author and test strict **Row Level Security (RLS)** policies for salon-level isolation.

### Phase 3 — Authentication & Authorization
- Implement Supabase Auth: customer, salon owner, and stylist registration; login; logout; forgot/reset password; session refresh in `middleware.ts`.
- Define server-side RBAC helpers checking `salon_members` / `profiles` roles (`customer`, `salon_owner`, `salon_staff`, `independent_stylist`, `platform_admin`).
- Enforce authorization in every Server Action / Route Handler and disable `RoleSwitcherBar` in authenticated production mode.

### Phase 4 — Salon Management (Profile, Services, Staff)
- Salon onboarding & settings CRUD (name, slug, description, address, coordinates, contact, logo/images in Supabase Storage, business hours, timezone).
- Services CRUD with explicit `category`, `is_active`, and `staff_services` mapping.
- Staff CRUD with full profile fields (`bio`, `specialties`, `working_hours`, breaks, days off/exceptions, compensation model & rate).

### Phase 5 — Core Booking Engine (MVP Anchor)
- Server-side availability engine computing open slots from salon hours, stylist `working_hours`, exceptions/holidays, service duration, buffer time, lead time, and existing appointments in salon timezone.
- Transactional booking creation RPC/Route Handler generating unique booking references (`ZNY-XXXX`), locking slots atomically, and enforcing valid status transitions (`pending` → `confirmed` → `completed` / `cancelled` / `no_show`).
- Support cancellation, rescheduling, and `"Any available stylist"` assignment.

### Phase 6 — Customer Application
- Salon discovery/search (`/salons` or `/` directory) + public salon detail/booking routes (`/book` or `/salons/[slug]/book`).
- Authenticated customer portal: upcoming appointments, booking history, self-service cancellation/rescheduling, profile & notification preferences.
- Accessible UI, loading/empty/error states, normalized phone validation.

### Phase 7 — Salon Owner Dashboard
- Replace hardcoded KPIs with real server-aggregated daily/weekly/monthly metrics and revenue reports.
- Upgrade `/appointments` calendar with filtering, rescheduling, no-show handling, tips/notes entry at completion, and inline new-customer creation.
- Upgrade `/customers` (edit, profile, appointment history) and `/billing` (real invoice/receipt generation + export).

### Phase 8 — Independent Stylist Dashboard
- Isolate `/freelancer` to the authenticated stylist's own records via RLS.
- Implement confirmed compensation models (`commission_only`, `booth_rent_only`, `hybrid`) with date-range filtering, accurate per-day booth rent math, payout history, self-service availability/profile editing, and real scannable QR code generation.

### Phase 9 — Payments & Notifications
- Evaluate & integrate Razorpay: server-side order creation, signature verification, idempotent webhook handler, status reconciliation, refunds.
- Implement transactional email notifications (booking confirmation, cancellation, reschedule, reminders) first, then evaluate official WhatsApp Business API templates.

### Phase 10 — Testing & Security Hardening
- **Vitest**: availability math, timezone conversions, status transitions, commission/booth-rent calculations.
- **Integration tests**: auth, RLS cross-salon isolation, concurrent double-booking rejection, Razorpay webhook idempotency.
- **Playwright E2E**: full customer, owner, and stylist journeys.
- **Security review**: rate limiting on public endpoints, Zod validation on all inputs, CSP/security headers, XSS/SQLi verification.

### Phase 11 & 12 — Production Readiness & Documentation
- Production Supabase + Vercel configuration, Sentry error tracking, analytics, image/query optimization, legal pages (Privacy Policy, Terms), production smoke tests.
- Update `README.md`, architecture/ER diagrams, API docs, screenshots, and portfolio materials strictly reflecting verified implemented features.
