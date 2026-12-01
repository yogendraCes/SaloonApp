# Zenyme — API Reference

All routes return structured errors `{ error: { code, message, details? } }` via `src/lib/errors.ts`.

## Public & Health Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | App & Supabase connectivity check |
| `GET` | `/api/public/salon?slug=zenyme-studio` | Public | Active salon, working hours, services, and staff |
| `GET` | `/api/availability?salonSlug=...&date=YYYY-MM-DD&serviceIds=...&staffId=...` | Public | Computes 15-min available slots without exposing customer PII |

## Guest OTP & Booking Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/bookings/otp/send` | Public (Rate-limited) | Normalizes phone to E.164 and sends 6-digit OTP |
| `POST` | `/api/bookings/otp/verify` | Public (Lockout-protected) | Verifies OTP and issues signed `otpVerificationToken` |
| `POST` | `/api/bookings` | Session or `otpVerificationToken` | Calls `create_booking` RPC atomically; returns `409 SLOT_UNAVAILABLE` on GiST `23P01` |
| `GET` | `/api/bookings/[reference]` | Session or `x-guest-token` | Fetches booking summary for owner, stylist, customer, or scoped guest token |
| `PATCH` | `/api/bookings/[reference]` | Session or `x-guest-token` | Cancels or reschedules booking within salon cancellation window |

## Auth & Customer Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/auth/callback` | Public | Exchanges Supabase PKCE code and runs salon onboarding if pending |
| `POST` | `/api/auth/logout` | Session | Signs out Supabase Auth session |
| `GET` | `/api/customer/appointments` | Authenticated | Lists upcoming & past appointments for `profile_id = auth.uid()` |
| `POST` | `/api/customer/claim` | Authenticated + OTP | Links verified phone's guest customer records via `claim_customer_records()` |

## Salon Management & Stylist Endpoints

| Method | Path | Role | Description |
|---|---|---|---|
| `GET`, `PATCH` | `/api/salon/settings` | `salon_owner` | Read/update salon profile, booking rules, and 7-day hours |
| `POST`, `DELETE` | `/api/salon/holidays` | `salon_owner` | Add or remove salon holidays / closures |
| `GET`, `POST` | `/api/salon/services` | `salon_owner` | List or create services |
| `PATCH`, `DELETE` | `/api/salon/services/[id]` | `salon_owner` | Update or soft-deactivate a service |
| `GET`, `POST` | `/api/salon/staff` | `salon_owner` | List or create staff with services, hours, and compensation config |
| `PATCH`, `DELETE` | `/api/salon/staff/[id]` | `salon_owner` | Update or soft-deactivate staff (creates effective-dated compensation rows) |
| `GET` | `/api/salon/overview` | `salon_owner` | Real daily/weekly/monthly revenue, counts, and top performers |
| `GET`, `POST` | `/api/salon/appointments` | `salon_owner` / `stylist` | Role-scoped appointments feed and walk-in booking creation |
| `PATCH` | `/api/salon/appointments/[id]` | `salon_owner` / `stylist` | Complete (with tips/payment), no-show, cancel, or reschedule |
| `GET`, `POST` | `/api/salon/customers` | `salon_owner` | List customers with appointment history, or create customer |
| `PATCH` | `/api/salon/customers/[id]` | `salon_owner` | Edit customer details |
| `GET`, `POST` | `/api/salon/billing` | `salon_owner` | View transactions and record offline payments |
| `GET`, `PATCH` | `/api/stylist/portal` | `stylist` / `salon_owner` | Immutable ledger earnings, payouts, self-service bio/hours/days off |

## Payments & Webhooks (Razorpay)

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/payments/razorpay/order` | Owner / Customer / Guest token | Creates server-side Razorpay order from DB `total_price` |
| `POST` | `/api/payments/razorpay/verify` | Public + HMAC + API check | Verifies Razorpay signature & live payment status |
| `POST` | `/api/payments/razorpay/refund` | `salon_owner` | Triggers Razorpay refund for a paid transaction |
| `POST` | `/api/webhooks/razorpay` | `x-razorpay-signature` | Idempotent webhook handler for captured/failed/refunded events |
