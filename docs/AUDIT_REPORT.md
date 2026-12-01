# Zenyme — Phase 1 Source Code & Architecture Audit Report

**Audit Date:** 2026-12-01  
**Target Repository:** `SaloonApp` (`zenyme-app` v`0.1.0`)  
**Static Checks Executed:**
- `npx tsc --noEmit` → Exited `0` (0 TypeScript errors)
- `npm run lint` → Exited `0` (3 `@next/next/no-img-element` warnings in `src/app/page.tsx`)

---

## 1. Issue Summary by Severity

| Severity | Count | Key Themes |
|---|---|---|
| **Critical** | 5 | No backend/DB persistence, zero authentication/RBAC, broken client role isolation, plaintext PII in `localStorage`, disabled build safeguards |
| **High** | 7 | Broken stylist deep-link (`?stylist=` vs `?staff=`), UTC date bug on Dashboard, `BookingModal` duration-blind conflict check, dangling references & empty-staff crash, multi-day booth-rent math error, hydration mismatch risk, missing booking-rule enforcement |
| **Medium** | 8 | Duplicated scheduling logic, non-functional Receipt/QR/profile controls, brittle service categorization, hardcoded metrics & copy, CSS token aliasing drift, missing accessibility semantics |
| **Low** | 4 | Raw `<img>` tags, unused `date-fns` dependency, stale `dist/` Vite folder, zero automated tests |

---

## 2. Detailed Findings

### Critical Issues

#### C1. No Backend Persistence or Concurrency-Safe Booking Storage
- **Location**: `src/store/useStore.ts`
- **Finding**: All data (`staff`, `services`, `customers`, `appointments`) lives only in client memory and browser `localStorage` (`zenyme-storage`).
- **Impact**: Bookings made by one user are invisible to salon staff or other customers. Two simultaneous bookings cannot be serialized, making server-side double-booking prevention impossible.

#### C2. Complete Absence of Authentication & Session Management
- **Location**: `src/app/login/page.tsx`, `src/app/(app)/layout.tsx`
- **Finding**: `handleSubmit` (`src/app/login/page.tsx:14-20`) redirects to `/dashboard` after a `300ms` timeout without checking email or password, pre-fills `password123`, and provides a `"Quick Portfolio Demo — Bypasses Auth"` button. There is no `middleware.ts`, no session cookie/JWT, and `/` + `/book` link directly to `/dashboard` (`src/app/page.tsx:143`, `src/app/book/page.tsx:215`).
- **Impact**: Any anonymous internet user can access `/dashboard`, `/staff`, `/billing`, `/customers`, and `/freelancer`.

#### C3. Broken Client-Side Role Isolation & Authorization
- **Location**: `src/components/layout/RoleSwitcherBar.tsx`, `src/components/layout/AppLayout.tsx`
- **Finding**: `activeRole` (`'admin' | 'freelancer' | 'client'`) and `activeStaffId` are stored in client `localStorage` and freely switchable from the top bar. Moreover, `AppLayout` renders all admin links (`/dashboard`, `/staff`, `/services`, `/billing`, `/customers`) even when `activeRole === 'freelancer'`.
- **Impact**: No server-verified RBAC or tenant isolation; any user can impersonate any stylist or switch to owner/admin.

#### C4. Unencrypted Customer & Staff PII in `localStorage`
- **Location**: `src/store/useStore.ts:102-178, 243-245`
- **Finding**: Customer names, phone numbers, emails, notes, and staff phone numbers, emails, and compensation rates are persisted unencrypted in `localStorage`.
- **Impact**: Exposed to any XSS payload and shared across anyone using the same browser profile.

#### C5. Production Build Safety Checks Disabled
- **Location**: `next.config.ts:3-9`
- **Finding**: `eslint: { ignoreDuringBuilds: true }` and `typescript: { ignoreBuildErrors: true }` are enabled.
- **Impact**: Type errors and lint violations pass `next build` silently.

---

### High Issues

#### H1. Broken Stylist Deep-Link Query Parameter (`?stylist=` vs `?staff=`)
- **Location**: `src/app/(app)/freelancer/page.tsx:46, 95` vs `src/app/book/page.tsx:56`
- **Finding**: Freelancer Portal generates `/book?stylist=${currentStylist.id}`, while `BookingWizard` reads `searchParams.get('staff')`.
- **Impact**: Clicking `"Preview My Booking Link"` or using a stylist's copied share link fails to pre-select that stylist.

#### H2. UTC Date Shift Bug on Dashboard
- **Location**: `src/app/(app)/dashboard/page.tsx:9` vs `src/store/useStore.ts:95`
- **Finding**: `useStore` seeds `todayLocal` via `new Date().toLocaleDateString('en-CA')` (local timezone), as do `/appointments` and `/book`. However, `/dashboard` computes `today` via `new Date().toISOString().split('T')[0]` (UTC).
- **Impact**: Between 00:00 and 05:30 IST (and for any non-UTC timezone), `/dashboard` queries the wrong calendar day and shows `0` appointments and `₹0` revenue.

#### H3. `BookingModal` Slot Availability Ignores New Service Duration
- **Location**: `src/components/BookingModal.tsx:66-86`
- **Finding**: `availableSlots` only checks whether a candidate slot's start time falls inside an existing appointment (`slotMins >= appStartMins && slotMins < appEndMins`). It ignores the duration of the newly selected service (`watch('serviceId')` is not even read for slot availability).
- **Impact**: Selecting a 120-minute service at `10:30` before an `11:30` booking displays `10:30` as available, then fails with `conflictError` on submit.

#### H4. Missing Referential Integrity & Crash on Empty Staff List
- **Location**: `src/store/useStore.ts:223-241`, `src/components/layout/AppLayout.tsx:38, 99`, `src/app/(app)/freelancer/page.tsx:25, 63`
- **Finding**:
  - Deleting a service (`deleteService`) or staff member (`deleteStaff`) leaves orphaned IDs in `appointments`, silently dropping appointment revenue to `₹0` in `/dashboard`, `/billing`, and `/freelancer`.
  - Deleting all staff causes `staff[0]` to be `undefined`, crashing `currentStaff.name.charAt(0)` with a `TypeError` in `AppLayout` and `FreelancerPortalPage`.

#### H5. Freelancer Booth Rent & Period Accounting Defect
- **Location**: `src/app/(app)/freelancer/page.tsx:31-44`
- **Finding**: `completedApps` sums across **all dates** without any date filter, while `boothRentTotal` is subtracted **once** (`completedApps.length > 0 ? boothRentTotal : 0`).
- **Impact**: Over multiple days, daily booth rent is under-deducted and net take-home pay is overstated.

#### H6. Inconsistent Operating Hours & Missing Schedule/Holiday Enforcement
- **Location**: `src/config/salon.config.ts:85-91`, `src/app/book/page.tsx:77-81`, `src/components/BookingModal.tsx:50-57`, `src/app/(app)/appointments/page.tsx:9`
- **Finding**: Four files define four different schedules (`10:00–21:00` weekdays / `09:00–21:30` weekends / closed Mondays in `SALON_CONFIG`; `10:00–20:00` in `/book`; `09:00–18:30` in `BookingModal`; `09:00–19:00` grid in `/appointments`). Neither `/book` nor `BookingModal` blocks Mondays or respects `staff.workingDays`.

#### H7. Zustand `persist` SSR Hydration Mismatch Risk
- **Location**: `src/store/useStore.ts:95, 243-245`, all `(app)/*` pages, `src/app/page.tsx`, `src/app/book/page.tsx`
- **Finding**: Only `RoleSwitcherBar.tsx` waits for mount (`mounted` state). All other client pages render SSR/initial HTML from default seed state (including `todayLocal` evaluated at module load) before `localStorage` rehydrates.
- **Impact**: React hydration warnings/mismatches once persisted state diverges from seed data.

---

### Medium Issues

#### M1. Duplicated Scheduling & Time-Formatting Logic
- **Location**: `src/store/useStore.ts:75-92`, `src/app/book/page.tsx:24-35`, `src/components/BookingModal.tsx:66-109`, `src/app/(app)/appointments/page.tsx:34-38`
- **Finding**: `toMinutes`, `hasConflict`, and 12-hour time formatting are duplicated or reimplemented slightly differently across three modules.

#### M2. Incomplete / UI-Only Controls in Core Flows
- **Location**:
  - `src/app/(app)/billing/page.tsx:108-110`: `"Receipt"` button has no `onClick` handler.
  - `src/app/(app)/freelancer/page.tsx:290-298`: QR card renders a static icon and hardcodes `"Scan & Book Aisha"` regardless of selected stylist.
  - `src/app/(app)/customers/page.tsx`: No edit, delete, duplicate check, or visit history; `customer.lastVisit` is never updated upon appointment completion.
  - `src/components/BookingModal.tsx:301-304` & `src/app/(app)/billing/page.tsx:37-43`: Completing/billing an appointment provides no input for `tips`, `notes`, or payment method.
  - `src/app/(app)/staff/page.tsx`: `Staff` fields (`bio`, `specialties`, `rating`, `workingDays`, `phone`, `email`) cannot be created or edited via UI.

#### M3. Brittle Service Categorization on Storefront
- **Location**: `src/app/page.tsx:52-87`
- **Finding**: Services are filtered into categories by substring matching on `service.name` (`cut`, `beard`, `balayage`, `facial`, etc.) instead of a `category` property on `Service`.

#### M4. Hardcoded Metrics, Status Badges, and Storefront Copy
- **Location**:
  - `src/app/(app)/dashboard/page.tsx:20-23` & `src/app/(app)/billing/page.tsx:56`: Trend deltas (`+12%`, `+8%`, `+15%`, `24.5%`) are hardcoded.
  - `src/app/(app)/dashboard/page.tsx:80` & `src/app/(app)/freelancer/page.tsx:188`: `cancelled` appointments render with the same badge style as `scheduled`.
  - `src/config/salon.config.ts:98, 178` & `src/app/page.tsx:252, 654`: `stylistsCount: 6` vs 4 in store; testimonial mentions `"Marcus"`; `"Open Tomorrow 10 AM"` ignores weekends/Sunday→Tuesday closure.

#### M5. Confusing Tailwind Color Aliasing & Mixed Theme Tokens
- **Location**: `src/app/globals.css:44-112`, `src/app/page.tsx`, `src/app/book/page.tsx`, `src/app/(app)/staff/page.tsx:21-30`
- **Finding**: `globals.css` overrides Tailwind's `slate`, `indigo`, `blue`, `amber`, `gray`, and `zinc` variables to warm taupe/sage/stone colors, while `pink`, `purple`, `green`, `rose`, and `cyan` remain standard. Pages also mix raw hex codes (`#1C1A17`, `#A49A87`) with `bg-indigo-600` / `bg-slate-900`.

#### M6. All Routes Marked `'use client'` & Lack Route Metadata
- **Location**: `src/app/**/page.tsx`, `src/app/(app)/layout.tsx`
- **Finding**: No Server Components are used outside `src/app/layout.tsx`, preventing server-side data loading, route-specific SEO metadata, and server-enforced auth gates.

#### M7. Accessibility Gaps
- **Location**: `src/app/book/page.tsx:365, 425`, `src/app/(app)/appointments/page.tsx:171-180, 196`, all modal dialogs
- **Finding**: Interactive service/stylist cards and calendar slots use clickable `<div>` elements without `tabIndex`/`onKeyDown`; modals are copy-pasted across 5 files without focus trapping or consistent `Escape` handling.

#### M8. Lack of Input Normalization & Phone Validation on `/book`
- **Location**: `src/app/book/page.tsx:144-146, 646-653`
- **Finding**: `/book` accepts any non-empty `tel` string (unlike `/customers` Zod `10–15` digit validation) and compares `c.phone === customerPhone` without stripping `+91`, spaces, or hyphens.

---

### Low Issues

#### L1. Unoptimized `<img>` Elements
- **Location**: `src/app/page.tsx:412, 428, 575`
- **Finding**: Triggers 3 ESLint `@next/next/no-img-element` warnings despite `images.remotePatterns` being configured in `next.config.ts`.

#### L2. Unused Dependency (`date-fns`)
- **Location**: `package.json:14`
- **Finding**: `date-fns` (`^4.1.0`) is installed but never imported.

#### L3. Leftover Build Directory (`dist/`)
- **Location**: `dist/`
- **Finding**: Stale Vite build output (`dist/index.html`, `dist/assets/*`) sits in the repository root.

#### L4. Zero Automated Test Coverage
- **Location**: Repository-wide
- **Finding**: No unit, integration, or E2E tests exist (`package.json` has no `test` script).

---

## 3. Approved Business Rules & Architecture Decisions

The following business rules have been approved as the canonical defaults for Zenyme (resolving the ambiguities identified in the initial audit):

1. **Salon Architecture (Single-Salon Launch + Multi-Tenant DB)**:
   - `/` remains Zenyme Studio's branded storefront for the initial release.
   - The PostgreSQL database is designed as a multi-tenant system from day one (`salon_id` scoping + Row Level Security isolation across all salon-owned entities).
   - Multi-salon public discovery/marketplace search is deferred to a future post-MVP phase.

2. **Stylist Compensation Models & Calculation Rules**:
   - Supports `commission_only`, `booth_rent_only`, and `hybrid` (commission + booth rent).
   - Compensation configurations are stored separately from `appointments` (with effective date ranges) so historical records remain accurate when rates change.
   - **Calculation Rules** (computed in integer minor units / paise or `NUMERIC(10,2)`):
     - **Commissionable Base**: Sum of completed `appointment_services.price_snapshot` (excluding tips and taxes) for the stylist in the settlement period.
     - `commission_only`: `stylist_gross_commission = round(commissionable_base * commission_rate / 100)`. `booth_rent_deduction = 0`.
     - `booth_rent_only`: `stylist_gross_commission = commissionable_base` (stylist keeps 100% of service revenue) minus `booth_rent_deduction`.
     - `hybrid`: `stylist_gross_commission = round(commissionable_base * commission_rate / 100)` minus `booth_rent_deduction`.
     - **Booth Rent Deduction**: `booth_rent_amount * billable_days` (where `billable_days` is based on the stylist's configured cadence: e.g., distinct worked dates with completed appointments or scheduled working days in the period, excluding approved salon holidays/time off).
     - **Tips**: `tips_total` is 100% attributed to the stylist (`net_payout = stylist_gross_commission + tips_total - booth_rent_deduction`).

3. **Guest Booking, OTP Verification & Account Claiming**:
   - Customers may book without creating an account using `name` and normalized `phone` (optional `email`).
   - **OTP Verification**: Phone ownership must be verified via OTP before final booking confirmation.
   - **Data Protection**: Anonymous users cannot query `customers` or `appointments`. Guest booking lookup/cancellation requires a scoped, high-entropy booking token/reference verified server-side.
   - **History Claiming**: When a customer later registers and verifies their phone number, matching `customers` records (`salon_id` + verified `phone_e164`) are linked to their `profile_id`, surfacing past and upcoming appointments.

4. **Operating Hours, Increments & Availability Rules**:
   - Zenyme Studio initial default schedule (salon timezone `Asia/Kolkata`):
     - **Monday**: Closed
     - **Tuesday–Friday**: `10:00 – 21:00`
     - **Saturday–Sunday**: `09:00 – 21:30`
   - **Slot Increments**: `15`-minute availability grid (`slot_interval_minutes = 15`).
   - **Duration & Buffers**: Appointment end time is determined by the selected service's duration plus configurable buffer time (`buffer_minutes`).
   - **Exceptions**: Supports configurable salon holidays, exceptional closures, and per-stylist working hours, breaks, and time-off exceptions.
