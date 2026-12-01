# Zenyme — Full-Stack Salon & Independent Stylist SaaS

Zenyme is a multi-tenant salon management and appointment-booking SaaS platform built with **Next.js 15**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **Supabase (PostgreSQL + Auth + Row Level Security)**.

---

## Key Features

### 1. Public Storefront & Online Booking (`/`, `/book`, `/booking/[reference]`)
- **Live PostgreSQL Storefront (`/`)**: Displays active salon services by category, master stylists, and timezone-aware open/closed status (`Asia/Kolkata`).
- **4-Step Booking Wizard (`/book`)**:
  - Multi-service selection with combined duration & trailing buffer calculation.
  - Specific stylist or **Any Available Master Stylist** assignment.
  - Real-time **15-minute availability engine** (`/api/availability`) respecting salon operating hours, holidays, stylist breaks, exceptions, and minimum lead time.
  - **Guest OTP Phone Verification** (`/api/bookings/otp/send` & `/verify`) with rate limiting and lockout.
  - **Database-Enforced Double-Booking Lock**: PostgreSQL GiST exclusion constraint (`btree_gist`) prevents concurrent overlapping bookings (`23P01` → `409 Conflict`).
  - **Scoped Guest Link (`/booking/[reference]?token=...`)**: View or cancel a booking within the salon's cancellation window.

### 2. Customer Portal (`/my-bookings`, `/account`)
- **Upcoming & Past Bookings**: View, reschedule, or cancel appointments.
- **OTP-Verified History Claiming**: Link past guest bookings by verifying phone ownership (`claim_customer_records()` RPC).

### 3. Salon Owner Workspace (`/dashboard`, `/appointments`, `/customers`, `/services`, `/staff`, `/billing`, `/settings`)
- **Overview Dashboard (`/dashboard`)**: Real daily/weekly/monthly revenue, appointment counts, and top stylist/service performance.
- **Appointments Calendar (`/appointments`)**: Multi-staff time grid, status filtering, walk-in booking, completion with tips & payment method, no-show, and cancel.
- **Salon Settings (`/settings`)**: Profile, booking rules, weekly hours, and holidays/closures.
- **Services & Staff (`/services`, `/staff`)**: Categories, durations, buffers, soft-deactivation, service assignments, weekly hours/breaks, and effective-dated compensation configs (`commission_only`, `booth_rent_only`, `hybrid`).
- **Customers & Billing (`/customers`, `/billing`)**: Searchable CRM, appointment history, offline payment recording, and downloadable receipts.

### 4. Independent Stylist Portal (`/freelancer`, `/appointments`)
- **Immutable Earnings Ledger**: Powered by `stylist_earnings_ledger` (append-only triggers) with period filtering (`Last 7 Days`, `This Month`, `All Time`), tips, daily booth-rent deductions, and payout history.
- **Self-Service Schedule & Profile**: Update bio, specialties, weekly hours, and days-off exceptions.
- **Direct Booking Link & Scannable QR Code**: `/book?staff=<id>` deep-link + `QRCodeSVG`.

### 5. Payments & Notifications (`/api/payments/razorpay/*`, `/api/webhooks/razorpay`)
- Server-side Razorpay order creation, HMAC-SHA256 payment & webhook signature verification, idempotent webhook processing, and owner refunds.
- Transactional email notification service (`notifications` table + Resend adapter).

---

## Technology Stack
- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons, `qrcode.react`
- **Backend & Database**: Supabase (PostgreSQL 15+, Supabase Auth, `@supabase/ssr`, Row Level Security)
- **Validation**: Zod + React Hook Form
- **Testing**: Vitest (unit & live Supabase integration) + Playwright (E2E smoke suite)

---

## Setup & Local Development

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:
```bash
cp .env.example .env.local
```
Required variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY`
- `SERVER_OTP_SECRET` (random 32-byte hex string)

Optional (Phase 9 live payments & email):
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `RESEND_API_KEY`, `NOTIFICATION_FROM_EMAIL`

### 3. Apply Database Migrations
Run the SQL files in `supabase/migrations/` (`0001` through `0007`) in order in the Supabase **SQL Editor**.

### 4. Run Dev Server & Checks
```bash
npm run dev          # Start local dev server
npx tsc --noEmit     # TypeScript check
npm run lint         # ESLint check
npm test             # Vitest unit tests
npm run test:integration # Live Supabase RLS & concurrency tests
npm run build        # Production Next.js build
```

---

## Documentation Index
- [Current Architecture](docs/CURRENT_ARCHITECTURE.md)
- [Database Design](docs/DATABASE_DESIGN.md)
- [Architecture & ER Diagrams](docs/ARCHITECTURE_AND_ER.md)
- [API Reference](docs/API_REFERENCE.md)
- [Audit Report](docs/AUDIT_REPORT.md)
- [Project Progress](docs/PROJECT_PROGRESS.md)
