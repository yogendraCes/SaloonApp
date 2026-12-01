# Zenyme — Feature Inventory (`Phase 1`)

Classification legend per `writing-block.md`:
- **Fully implemented**: Works end-to-end as designed in the current architecture without critical gaps.
- **Partially implemented**: Core flow exists, but key behaviors, edge cases, or persistence are incomplete.
- **UI only**: Rendered in the UI with no backing behavior or mutation.
- **Mock data**: Hardcoded/static display values or client-seeded data rather than real backend records.
- **Not implemented**: Required for target SaaS (per `writing-block.md`) and absent from the codebase.
- **Broken**: Implemented with a verified bug causing incorrect behavior, mismatch, or failure.

---

## 1. Public Storefront (`/`, `src/app/page.tsx` & `src/config/salon.config.ts`)

| Feature | Classification | Notes / Evidence |
|---|---|---|
| Luxury hero, stats pills, lookbook, interior gallery, FAQs, Google Maps embed | **Mock data** | Powered by static `SALON_CONFIG` (`src/config/salon.config.ts`); `stats.stylistsCount` (`6`) disagrees with store (`4` staff) and testimonial references non-existent `"Marcus"`. |
| Salon open/closed status badge | **Partially implemented** | Checks Monday closure and `10:00–21:00` (`SALON_CONFIG.hours`), but ignores weekend schedule (`09:00–21:30`), uses browser timezone instead of salon timezone, and hardcodes `"Open Tomorrow 10 AM"` (`src/app/page.tsx:654`). |
| Services menu & category filter pills | **Partially implemented** | Reads `services` from Zustand store, but categorizes via brittle substring matching on `service.name` (`src/app/page.tsx:52-87`); custom services can miss all category tabs. |
| Master stylists showcase & deep links | **Fully implemented** | Reads `staff` from Zustand and links to `/book?staff=<id>` (`src/app/page.tsx:535`). |
| Ambiance video tour modal | **UI only** | Opens YouTube `nocookie` embed iframe in modal (`src/app/page.tsx:450-477`). |
| WhatsApp inquiry links | **UI only** | Opens external `https://wa.me/...` URLs; no messaging backend. |
| Multi-salon discovery & search | **Not implemented** | App assumes a single salon configured in `SALON_CONFIG`. |

---

## 2. Customer Booking Wizard (`/book`, `src/app/book/page.tsx`)

| Feature | Classification | Notes / Evidence |
|---|---|---|
| 4-step wizard (Service → Stylist → Date/Time → Contact Details) | **Partially implemented** | Works in-browser against Zustand `localStorage`; no backend/database persistence or multi-user concurrency protection. |
| Service deep-link (`?service=<id>`) | **Fully implemented** | Pre-selects service and advances to step 2 (`src/app/book/page.tsx:66-73`). |
| Stylist deep-link from Freelancer Portal (`?stylist=<id>` vs `?staff=<id>`) | **Broken** | Freelancer portal links to `/book?stylist=...` (`src/app/(app)/freelancer/page.tsx:46,95`), but `/book` only reads `searchParams.get('staff')` (`src/app/book/page.tsx:56`). |
| Double-booking slot matrix & past-time lock | **Partially implemented** | Uses `hasConflict` against same-staff non-cancelled appointments and local time for today (`src/app/book/page.tsx:98-120`), but ignores `SALON_CONFIG.hours` (open on Mondays), `staff.workingDays`, breaks, and buffer times. |
| Customer creation / deduplication on booking | **Partially implemented** | Matches exact `phone` or `email` (`src/app/book/page.tsx:144-146`) without normalizing phone formatting; creates local record only. |
| WhatsApp 1-tap booking confirmation | **UI only** | Generates a `wa.me` share link (`src/app/book/page.tsx:180-191`); no automated WhatsApp/email/SMS delivery. |
| "Any available stylist" option | **Not implemented** | User must pick a specific stylist in step 2. |
| Customer portal (upcoming bookings, history, cancel, reschedule) | **Not implemented** | No customer account, dashboard, or self-service cancel/reschedule flow. |

---

## 3. Authentication & Access Control (`/login`, `RoleSwitcherBar`, `AppLayout`)

| Feature | Classification | Notes / Evidence |
|---|---|---|
| Staff/owner login form (`/login`) | **UI only** | `handleSubmit` (`src/app/login/page.tsx:14-20`) waits 300ms and navigates to `/dashboard` without validating credentials; password is prefilled (`password123`). |
| Quick Portfolio Demo auth bypass | **UI only** | Explicit button navigating directly to `/dashboard` (`src/app/login/page.tsx:137-143`). |
| Interactive Role Switcher (`RoleSwitcherBar`) | **Mock data** | Client-side Zustand toggle (`admin` / `freelancer` / `client`) + `activeStaffId` picker (`src/components/layout/RoleSwitcherBar.tsx`). |
| Route protection & server-side RBAC | **Not implemented** | No `middleware.ts`, no session/JWT, and no role restrictions (`freelancer` can open `/dashboard`, `/staff`, `/billing`, etc. via sidebar or URL). |
| Registration (Customer, Owner, Stylist), Forgot/Reset Password, Profile Mgmt | **Not implemented** | `"Forgot your password?"` renders a static demo notice (`src/app/login/page.tsx:117-121`). |

---

## 4. Salon Owner Dashboard & Operations (`(app)/*`)

| Feature | Classification | Notes / Evidence |
|---|---|---|
| Owner Dashboard KPIs (`/dashboard`) | **Broken** | Uses UTC `new Date().toISOString().split('T')[0]` (`src/app/(app)/dashboard/page.tsx:9`) while store seeds local date `todayLocal` (`src/store/useStore.ts:95`), causing wrong-day counts in IST 00:00–05:30; growth deltas (`+12%`, `+8%`, `24.5%`) are **Mock data** (`lines 20-23`). |
| Appointments Calendar Grid & Mobile List (`/appointments`) | **Partially implemented** | Displays staff columns, day navigation, and mobile grouped list (`src/app/(app)/appointments/page.tsx`), using local date; lacks filtering, search, drag/reschedule, and `no-show` status. |
| Internal Booking Modal (`BookingModal`) | **Broken** | `availableSlots` (`src/components/BookingModal.tsx:66-86`) only checks whether slot start time is inside an existing appointment, ignoring selected service duration; also hardcodes `09:00–18:30` instead of salon/staff hours and cannot edit/reschedule existing bookings or add a new customer inline. |
| Appointment Detail Modal (`AppointmentDetailModal`) | **Partially implemented** | Allows marking `scheduled` appointments `completed` or `cancelled` (`src/components/BookingModal.tsx:286-377`); does not allow entering `tips`, `notes`, payment mode, rescheduling, or updating `customer.lastVisit`. |
| Customers Directory (`/customers`) | **Partially implemented** | Supports search by name/phone and creating a customer with Zod validation (`src/app/(app)/customers/page.tsx`); lacks edit, delete, duplicate check, and appointment history. |
| Services Management (`/services`) | **Partially implemented** | Full client-side Add/Edit/Delete (`src/app/(app)/services/page.tsx`), but lacks categories, active/inactive toggle, stylist assignments, and referential protection (deleting a service breaks revenue/labels on existing appointments). |
| Staff Management (`/staff`) | **Partially implemented** | Client-side Add/Edit/Delete (`src/app/(app)/staff/page.tsx`) for `name`, `role`, `color`, `commissionRate`, `boothRent`; cannot edit `bio`, `specialties`, `workingDays`, `phone`, `email`, and deleting all staff crashes `AppLayout` and `/freelancer`. |
| Billing & Invoices (`/billing`) | **Partially implemented** | Lists `scheduled` (`Pending`) and `completed` (`Paid`) appointments and marks them `completed` via `"Generate Bill"` (`src/app/(app)/billing/page.tsx:37-43`), but `"Receipt"` download button (`line 108`) is **UI only** (no handler), `+15% from last month` is **Mock data**, and there is no payment gateway, tips input, tax, or refund flow. |

---

## 5. Independent Stylist / Freelancer Portal (`/freelancer`, `src/app/(app)/freelancer/page.tsx`)

| Feature | Classification | Notes / Evidence |
|---|---|---|
| Earnings & Take-Home Payout Calculator | **Broken** | Aggregates all historical `completed` appointments across all dates while subtracting `boothRent` only once (`completedApps.length > 0 ? boothRentTotal : 0`, `src/app/(app)/freelancer/page.tsx:44`); also assumes every stylist uses combined commission + daily booth rent. |
| Personal Appointments List | **Partially implemented** | Filters `appointments` by `activeStaffId`; `cancelled` appointments render with the same amber badge style as `scheduled` (`src/app/(app)/freelancer/page.tsx:188`). |
| Availability & Schedule Display | **UI only** | Displays static `workingDays` chips (`src/app/(app)/freelancer/page.tsx:238-253`) with no ability for the stylist to edit schedule, hours, or time off. |
| Direct Booking Link & QR Card | **Broken** | Copies `/book?stylist=<id>` (wrong query param name), hardcodes `"Scan & Book Aisha"` (`src/app/(app)/freelancer/page.tsx:296`), and renders a static `QrCode` icon instead of a real scannable QR code. |
| Stylist Bio & Specialties Card | **UI only** | Read-only display of `bio` and `specialties`; no self-service profile editing. |

---

## 6. Cross-Cutting Infrastructure (Target SaaS vs. Current)

| Capability | Classification | Notes / Evidence |
|---|---|---|
| PostgreSQL / Supabase backend & migrations | **Not implemented** | No `supabase/` config, DB client, or SQL schema. |
| Payments (Razorpay, webhooks, refunds) | **Not implemented** | No payment integration. |
| Notifications (Email / WhatsApp API) | **Not implemented** | Only `wa.me` deep links on `/book` and `/`. |
| Automated Tests (Unit / Integration / E2E) | **Not implemented** | No test framework or test files exist. |
| Error Monitoring (Sentry) & Analytics | **Not implemented** | No monitoring SDK configured. |
| Production Build Safeguards (`next.config.ts`) | **Broken** | `eslint.ignoreDuringBuilds` and `typescript.ignoreBuildErrors` are both `true` (`src/next.config.ts:4-9`). |
