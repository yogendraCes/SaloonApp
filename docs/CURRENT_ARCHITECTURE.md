# Zenyme — Current Architecture (`Phase 1`)

## 1. High-Level Overview

Zenyme (`zenyme-app`, v`0.1.0`) is currently a **100% client-side Next.js 15 App Router prototype**. Every route, layout (except `src/app/layout.tsx`), and interactive component uses the `'use client'` directive. There are **no API route handlers**, **no server actions**, **no database**, **no middleware**, and **no authentication backend**.

All mutable domain data and user role state live in a single Zustand store (`src/store/useStore.ts`) persisted to browser `localStorage` under the key `zenyme-storage`. Static storefront branding, media URLs, location details, testimonials, and FAQs live in `src/config/salon.config.ts`.

```
+-----------------------------------------------------------------------+
|                         Browser (Client-Only)                         |
|                                                                       |
|  Public Routes                Protected-Intended Routes ((app)/)      |
|  - / (Storefront)             - /dashboard                            |
|  - /book (4-step Wizard)      - /appointments                         |
|  - /login (Mock Auth UI)      - /freelancer                           |
|                               - /customers                            |
|                               - /services                             |
|                               - /staff                                |
|                               - /billing                              |
|                                                                       |
|  +---------------------------+    +--------------------------------+  |
|  | src/config/salon.config.ts|    | src/store/useStore.ts (Zustand)|  |
|  | Static salon metadata,    |    | - activeRole, activeStaffId    |  |
|  | hours, media, FAQs,       |    | - staff[], services[]          |  |
|  | testimonials              |    | - customers[], appointments[]  |  |
|  +---------------------------+    +---------------+----------------+  |
|                                                   |                   |
|                                                   v                   |
|                                    localStorage ("zenyme-storage")    |
+-----------------------------------------------------------------------+
```

---

## 2. Repository & Directory Structure

| Path | Purpose |
|---|---|
| `src/app/layout.tsx` | Root HTML/body layout, loads `Inter` via `next/font/google`, imports `globals.css`, sets static metadata. |
| `src/app/globals.css` | Tailwind CSS v4 `@import "tailwindcss"` and `@theme` palette definitions (including aliases over `slate`, `indigo`, `blue`, `amber`, `gray`, `zinc`). |
| `src/app/page.tsx` | Public luxury salon storefront (`SalonPublicStorefront`). |
| `src/app/book/page.tsx` | Public 4-step online booking wizard (`PublicBookingPage` -> `BookingWizard` wrapped in `Suspense`). |
| `src/app/login/page.tsx` | Simulated login screen with password toggle and instant auth-bypass demo button. |
| `src/app/(app)/layout.tsx` | Route-group wrapper rendering `AppLayout`. |
| `src/app/(app)/dashboard/page.tsx` | Owner KPI overview and today's appointments feed. |
| `src/app/(app)/appointments/page.tsx` | Desktop multi-staff hourly calendar grid + mobile grouped list + booking/detail modals. |
| `src/app/(app)/freelancer/page.tsx` | Independent stylist payout calculator, personal schedule, availability display, and shareable link/QR card. |
| `src/app/(app)/customers/page.tsx` | Searchable customer directory and creation modal. |
| `src/app/(app)/services/page.tsx` | Service menu CRUD table and modal. |
| `src/app/(app)/staff/page.tsx` | Staff/freelancer CRUD table and modal (commission split, daily booth rent, calendar color). |
| `src/app/(app)/billing/page.tsx` | Invoice summary cards and transaction list with "Generate Bill" status mutation. |
| `src/components/BookingModal.tsx` | Exports `BookingModal` (internal create form) and `AppointmentDetailModal` (view/complete/cancel). |
| `src/components/layout/AppLayout.tsx` | Responsive desktop sidebar + mobile drawer + `RoleSwitcherBar`. |
| `src/components/layout/RoleSwitcherBar.tsx` | Top bar switching `activeRole` (`admin`, `freelancer`, `client`) and `activeStaffId`. |
| `src/config/salon.config.ts` | Static `SALON_CONFIG` object (name, address, WhatsApp/phone, hours, stats, media URLs, testimonials, FAQs). |
| `src/lib/utils.ts` | `cn(...inputs)` utility combining `clsx` and `tailwind-merge`. |
| `src/store/useStore.ts` | Zustand `useStore` hook with `persist` middleware and `hasConflict` helper. |
| `next.config.ts` | Disables ESLint and TypeScript build failures; whitelists `images.unsplash.com` and `i.pravatar.cc`. |
| `dist/` | Leftover static Vite build artifacts (`dist/index.html`, `dist/assets/*`) unrelated to Next.js build output. |

---

## 3. Dependencies (`package.json`)

### Runtime Dependencies
- `next` (`^15.2.9`), `react` (`19.0.0`), `react-dom` (`19.0.0`)
- `zustand` (`^5.0.3`) — client store + `persist` middleware
- `react-hook-form` (`^7.54.2`), `@hookform/resolvers` (`^3.9.1`), `zod` (`^3.24.1`) — client form validation
- `lucide-react` (`^0.473.0`) — icons
- `clsx` (`^2.1.1`), `tailwind-merge` (`^2.6.0`) — class merging
- `date-fns` (`^4.1.0`) — **installed, currently unused**

### Dev Dependencies
- `typescript` (`^5`), `@types/node` (`^20`), `@types/react` (`^19`), `@types/react-dom` (`^19`)
- `tailwindcss` (`^4`), `@tailwindcss/postcss` (`^4`)
- `eslint` (`^9`), `eslint-config-next` (`^15.2.9`)
- **No test runner** (Vitest/Jest/Playwright not installed).

---

## 4. State Model & Data Flow

### Zustand Entities (`src/store/useStore.ts`)
- `activeRole`: `'admin' | 'freelancer' | 'client'` (default `'admin'`)
- `activeStaffId`: `string` (default `'s1'`)
- `staff`: `Staff[]` — `{ id, name, role, color, commissionRate, boothRent, bio?, specialties?, rating?, workingDays?, phone?, email? }` (seeded with 4 records: `s1`–`s4`)
- `services`: `Service[]` — `{ id, name, duration, price }` (seeded with 5 records: `srv1`–`srv5`)
- `customers`: `Customer[]` — `{ id, name, phone, email, lastVisit }` (seeded with 4 records: `c1`–`c4`)
- `appointments`: `Appointment[]` — `{ id, customerId, staffId, serviceId, date, startTime, status: 'scheduled' | 'completed' | 'cancelled', tips?, notes? }` (seeded with 4 records: `a1`–`a4` for `todayLocal`)

### Business Logic Locations
1. **Overlap detection**:
   - `toMinutes` + `hasConflict` in `src/store/useStore.ts` (enforced inside `addAppointment`).
   - Duplicate `toMinutes` + `hasConflict` in `src/app/book/page.tsx`.
   - Separate inline slot-start overlap loop in `src/components/BookingModal.tsx`.
2. **Financial math**:
   - `src/app/(app)/dashboard/page.tsx` — sums `service.price` for `completed` appointments matching UTC `today`.
   - `src/app/(app)/billing/page.tsx` — sums `service.price` across `completed` (`Paid`) vs `scheduled` (`Pending`) appointments.
   - `src/app/(app)/freelancer/page.tsx` — sums gross billing, calculates `Math.round((grossBilling * commissionRate) / 100)`, adds `tips`, and subtracts `boothRent` once if `completedApps.length > 0`.
3. **Storefront open/closed & service filtering**:
   - `src/app/page.tsx` calculates `isOpenNow` from `SALON_CONFIG.hours.startHour` (`10`) to `endHour` (`21`), excluding Mondays (`day === 1`).
   - Service categories are inferred by substring checks on `service.name`.

---

## 5. Styling & Rendering Architecture

- **Theme System (`src/app/globals.css`)**: Defines custom `warm-*`, `sage-*`, and `stone-*` scales alongside overrides of Tailwind's `slate-*`, `indigo-*`, `blue-*`, `amber-*`, `gray-*`, and `zinc-*` tokens to warm neutral/taupe/sage hexes.
- **Storefront & Booking Dark Theme**: `/` and `/book` use dark `#1C1A17` / `#262420` backgrounds mixed with `slate-*` and `amber-*` classes in lower sections.
- **Management Light Theme**: `(app)/*` and `/login` use light `#F9F8F6` / `#FFFFFF` surfaces with `indigo-*`, `slate-*`, and `emerald-*` semantic classes (rendered as warm taupe/sage/stone via `globals.css` aliases, except `emerald` and `rose` which remain unaliased).
- **Rendering**: Because every page starts with `'use client'`, Next.js renders initial HTML using default Zustand seed state, while `localStorage` rehydration happens client-side after mount. Only `RoleSwitcherBar.tsx` gates rendering with a `mounted` check.
