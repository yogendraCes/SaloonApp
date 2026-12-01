# Zenyme — Phase 2 Database Architecture & Design (Revised)

> **Status:** Revised design for review. No migrations, application code changes, or Supabase connections have been implemented yet.

---

## 1. Design Principles

1. **Multi-Tenant Isolation from Day One**: Every salon-scoped table includes `salon_id UUID NOT NULL REFERENCES salons(id)`. Composite foreign keys `(salon_id, id)` prevent cross-salon references at the schema level.
2. **Database-Enforced Booking Concurrency**: Overlapping active bookings for the same stylist within a salon are prevented by a PostgreSQL GiST exclusion constraint (`btree_gist`) on `(salon_id, staff_id, time_window)` for blocking statuses (`pending`, `confirmed`).
3. **Immutable Financial Ledger & Snapshots**: `appointment_services` snapshots service name, duration, buffer, and price at booking time. Completed earnings, tips, and booth-rent charges are written to an append-only `stylist_earnings_ledger` so historical payouts never mutate when `staff_compensation_configs` change.
4. **Zero-Trust RLS & Scoped Guest Access**: All tables revoke `PUBLIC` access and enforce strict Row Level Security (`SECURITY DEFINER` helpers with pinned `search_path`). `anon` has zero direct access to `customers`, `appointments`, `payments`, `stylist_earnings_ledger`, or `booking_otp_challenges`.

---

## 2. Entity-Relationship Overview

```
auth.users (Supabase Auth)
   └── 1:1 ── profiles (global identity, verified phone_e164, is_platform_admin)
                 ├── 1:N ── salon_members (salon_id, profile_id, role)
                 └── 1:N ── customers (salon_id, profile_id NULLABLE, phone_e164)

salons (multi-tenant root: slug, timezone, slot_interval_minutes=15, default_buffer_minutes, lead/cancel windows)
   ├── 1:N ── salon_working_hours (day_of_week 0..6, is_closed, open_time, close_time)
   ├── 1:N ── salon_holidays (holiday_date, is_closed, open_time, close_time, reason)
   ├── 1:N ── services (category, name, duration_minutes, buffer_minutes, price, is_active)
   ├── 1:N ── staff (profile_id NULLABLE, name, role_title, bio, specialties, color, is_active)
   │             ├── N:M ── staff_services (staff_id, service_id)
   │             ├── 1:N ── staff_working_hours (day_of_week, start_time, end_time, break_start, break_end)
   │             ├── 1:N ── staff_availability_exceptions (exception_date, type, start_time, end_time)
   │             ├── 1:N ── staff_compensation_configs (model, commission_rate, booth_rent, effective_from/to)
   │             ├── 1:N ── stylist_earnings_ledger (append-only: service_commission, tip, booth_rent_charge, reversal)
   │             └── 1:N ── payouts (period_start, period_end, net_amount, status)
   ├── 1:N ── customers (salon_id, phone_e164 UNIQUE, profile_id NULLABLE)
   ├── 1:N ── booking_otp_challenges (phone_e164, otp_hash, expires_at, attempts, locked_until)
   └── 1:N ── appointments (customer_id, staff_id, starts_at, ends_at, blocked_until, status, booking_reference)
                 ├── 1:N ── appointment_services (sort_order, service_id, name/duration/buffer/price snapshots)
                 ├── 1:N ── guest_booking_tokens (token_hash, expires_at, revoked_at)
                 ├── 1:N ── payments (amount, status, provider, idempotency_key)
                 └── 1:N ── notifications (channel, template, status)
```

---

## 3. Proposed PostgreSQL Schema (DDL)

### 3.1 Extensions & Enums
```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

CREATE TYPE salon_member_role AS ENUM ('salon_owner', 'salon_staff', 'independent_stylist');
CREATE TYPE compensation_model AS ENUM ('commission_only', 'booth_rent_only', 'hybrid');
CREATE TYPE booth_rent_cadence AS ENUM ('daily_worked', 'daily_scheduled');
CREATE TYPE exception_type AS ENUM ('day_off', 'custom_hours', 'blocked_slot');
CREATE TYPE appointment_status AS ENUM ('pending', 'confirmed', 'completed', 'cancelled', 'no_show');
CREATE TYPE ledger_entry_type AS ENUM ('service_commission', 'tip', 'booth_rent_charge', 'adjustment', 'reversal');
CREATE TYPE payout_status AS ENUM ('draft', 'approved', 'paid', 'void');
CREATE TYPE payment_status AS ENUM ('pending', 'authorized', 'paid', 'failed', 'refunded');
CREATE TYPE notification_channel AS ENUM ('email', 'sms', 'whatsapp');
```

### 3.2 Identity & Multi-Tenant Root
```sql
CREATE TABLE profiles (
  id                UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name         TEXT NOT NULL CHECK (char_length(trim(full_name)) > 0),
  phone_e164        TEXT UNIQUE CHECK (phone_e164 IS NULL OR phone_e164 ~ '^\+[1-9]\d{6,14}$'),
  phone_verified_at TIMESTAMPTZ,
  email             TEXT,
  is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE salons (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                        TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name                        TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  short_name                  TEXT,
  tagline                     TEXT,
  description                 TEXT,
  phone                       TEXT,
  whatsapp_number             TEXT,
  email                       TEXT,
  address_json                JSONB NOT NULL DEFAULT '{}'::jsonb,
  timezone                    TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  slot_interval_minutes       INTEGER NOT NULL DEFAULT 15 CHECK (slot_interval_minutes IN (10, 15, 20, 30, 60)),
  default_buffer_minutes      INTEGER NOT NULL DEFAULT 0 CHECK (default_buffer_minutes BETWEEN 0 AND 120),
  min_booking_lead_minutes    INTEGER NOT NULL DEFAULT 30 CHECK (min_booking_lead_minutes >= 0),
  cancellation_window_minutes INTEGER NOT NULL DEFAULT 120 CHECK (cancellation_window_minutes >= 0),
  is_active                   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE salon_members (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id   UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role       salon_member_role NOT NULL,
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (salon_id, profile_id)
);
```

### 3.3 Schedules, Services & Staff
```sql
CREATE TABLE salon_working_hours (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id    UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0=Sun..6=Sat
  is_closed   BOOLEAN NOT NULL DEFAULT FALSE,
  open_time   TIME,
  close_time  TIME,
  UNIQUE (salon_id, day_of_week),
  CHECK (is_closed OR (open_time IS NOT NULL AND close_time IS NOT NULL AND close_time > open_time))
);

CREATE TABLE salon_holidays (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id     UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  holiday_date DATE NOT NULL,
  is_closed    BOOLEAN NOT NULL DEFAULT TRUE,
  open_time    TIME,
  close_time   TIME,
  reason       TEXT,
  UNIQUE (salon_id, holiday_date),
  CHECK (is_closed OR (open_time IS NOT NULL AND close_time IS NOT NULL AND close_time > open_time))
);

CREATE TABLE services (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id         UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  category         TEXT NOT NULL CHECK (char_length(trim(category)) > 0),
  name             TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  description      TEXT,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 600),
  buffer_minutes   INTEGER CHECK (buffer_minutes IS NULL OR (buffer_minutes >= 0 AND buffer_minutes <= 120)),
  price            NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (salon_id, id)
);

CREATE TABLE staff (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id    UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  profile_id  UUID REFERENCES profiles(id) ON DELETE SET NULL,
  name        TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  role_title  TEXT NOT NULL,
  bio         TEXT,
  specialties TEXT[] NOT NULL DEFAULT '{}',
  color       TEXT NOT NULL DEFAULT 'warm',
  rating      NUMERIC(3,2) DEFAULT 4.90 CHECK (rating BETWEEN 0 AND 5),
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (salon_id, id),
  UNIQUE (salon_id, profile_id)
);

CREATE TABLE staff_services (
  salon_id   UUID NOT NULL,
  staff_id   UUID NOT NULL,
  service_id UUID NOT NULL,
  PRIMARY KEY (staff_id, service_id),
  FOREIGN KEY (salon_id, staff_id) REFERENCES staff(salon_id, id) ON DELETE CASCADE,
  FOREIGN KEY (salon_id, service_id) REFERENCES services(salon_id, id) ON DELETE CASCADE
);

CREATE TABLE staff_working_hours (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id    UUID NOT NULL,
  staff_id    UUID NOT NULL,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  is_working  BOOLEAN NOT NULL DEFAULT TRUE,
  start_time  TIME,
  end_time    TIME,
  break_start TIME,
  break_end   TIME,
  FOREIGN KEY (salon_id, staff_id) REFERENCES staff(salon_id, id) ON DELETE CASCADE,
  UNIQUE (staff_id, day_of_week),
  CHECK (NOT is_working OR (start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time)),
  CHECK (
    (break_start IS NULL AND break_end IS NULL)
    OR (break_start IS NOT NULL AND break_end IS NOT NULL AND break_end > break_start
        AND break_start >= start_time AND break_end <= end_time)
  )
);

CREATE TABLE staff_availability_exceptions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id       UUID NOT NULL,
  staff_id       UUID NOT NULL,
  exception_date DATE NOT NULL,
  type           exception_type NOT NULL,
  start_time     TIME,
  end_time       TIME,
  reason         TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (salon_id, staff_id) REFERENCES staff(salon_id, id) ON DELETE CASCADE,
  CHECK (type = 'day_off' OR (start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time))
);

CREATE TABLE staff_compensation_configs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id          UUID NOT NULL,
  staff_id          UUID NOT NULL,
  model             compensation_model NOT NULL,
  commission_rate   NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (commission_rate BETWEEN 0 AND 100),
  booth_rent_amount NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (booth_rent_amount >= 0),
  booth_rent_cadence booth_rent_cadence NOT NULL DEFAULT 'daily_worked',
  effective_from    DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to      DATE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (salon_id, staff_id) REFERENCES staff(salon_id, id) ON DELETE CASCADE,
  CHECK (effective_to IS NULL OR effective_to > effective_from),
  EXCLUDE USING gist (
    salon_id WITH =,
    staff_id WITH =,
    daterange(effective_from, COALESCE(effective_to, 'infinity'::date), '[)') WITH &&
  )
);
```

### 3.4 Customers, OTP Challenges & Bookings
```sql
CREATE TABLE customers (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id          UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  profile_id        UUID REFERENCES profiles(id) ON DELETE SET NULL,
  name              TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  phone_e164        TEXT NOT NULL CHECK (phone_e164 ~ '^\+[1-9]\d{6,14}$'),
  email             TEXT,
  phone_verified_at TIMESTAMPTZ,
  last_visit_at     TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (salon_id, id),
  UNIQUE (salon_id, phone_e164)
);

CREATE TABLE booking_otp_challenges (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id        UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  phone_e164      TEXT NOT NULL CHECK (phone_e164 ~ '^\+[1-9]\d{6,14}$'),
  otp_hash        TEXT NOT NULL,
  request_ip_hash TEXT NOT NULL,
  expires_at      TIMESTAMPTZ NOT NULL,
  attempts        SMALLINT NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  locked_until    TIMESTAMPTZ,
  verified_at     TIMESTAMPTZ,
  consumed_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE appointments (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id               UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  booking_reference      TEXT NOT NULL UNIQUE,
  idempotency_key        UUID,
  customer_id            UUID NOT NULL,
  staff_id               UUID NOT NULL,
  starts_at              TIMESTAMPTZ NOT NULL,
  ends_at                TIMESTAMPTZ NOT NULL,
  blocked_until          TIMESTAMPTZ NOT NULL,
  time_window            TSTZRANGE GENERATED ALWAYS AS (tstzrange(starts_at, blocked_until, '[)')) STORED,
  total_duration_minutes INTEGER NOT NULL CHECK (total_duration_minutes > 0),
  buffer_minutes         INTEGER NOT NULL DEFAULT 0 CHECK (buffer_minutes >= 0),
  total_price            NUMERIC(10,2) NOT NULL CHECK (total_price >= 0),
  status                 appointment_status NOT NULL DEFAULT 'confirmed',
  pending_expires_at     TIMESTAMPTZ,
  tips_amount            NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (tips_amount >= 0),
  notes                  TEXT,
  completed_at           TIMESTAMPTZ,
  cancelled_at           TIMESTAMPTZ,
  cancellation_reason    TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (salon_id, customer_id) REFERENCES customers(salon_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (salon_id, staff_id) REFERENCES staff(salon_id, id) ON DELETE RESTRICT,
  UNIQUE (salon_id, id),
  UNIQUE (salon_id, idempotency_key),
  CHECK (ends_at > starts_at AND blocked_until >= ends_at),
  -- Only active blocking statuses prevent overlapping bookings for the same salon + stylist
  EXCLUDE USING gist (
    salon_id WITH =,
    staff_id WITH =,
    time_window WITH &&
  ) WHERE (status IN ('pending', 'confirmed'))
);

CREATE TABLE appointment_services (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id                  UUID NOT NULL,
  appointment_id            UUID NOT NULL,
  sort_order                INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  service_id                UUID NOT NULL,
  service_name_snapshot     TEXT NOT NULL,
  duration_minutes_snapshot INTEGER NOT NULL CHECK (duration_minutes_snapshot > 0),
  buffer_minutes_snapshot   INTEGER NOT NULL DEFAULT 0 CHECK (buffer_minutes_snapshot >= 0),
  price_snapshot            NUMERIC(10,2) NOT NULL CHECK (price_snapshot >= 0),
  FOREIGN KEY (salon_id, appointment_id) REFERENCES appointments(salon_id, id) ON DELETE CASCADE,
  FOREIGN KEY (salon_id, service_id) REFERENCES services(salon_id, id) ON DELETE RESTRICT
);

CREATE TABLE guest_booking_tokens (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id       UUID NOT NULL,
  appointment_id UUID NOT NULL,
  token_hash     TEXT NOT NULL UNIQUE,
  expires_at     TIMESTAMPTZ NOT NULL,
  revoked_at     TIMESTAMPTZ,
  last_used_at   TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (salon_id, appointment_id) REFERENCES appointments(salon_id, id) ON DELETE CASCADE
);
```

### 3.5 Immutable Financial Ledger, Payouts, Payments, Notifications & Audit
```sql
CREATE TABLE payouts (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id             UUID NOT NULL,
  staff_id             UUID NOT NULL,
  period_start         DATE NOT NULL,
  period_end           DATE NOT NULL,
  gross_service_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  commission_amount    NUMERIC(10,2) NOT NULL DEFAULT 0,
  booth_rent_deduction NUMERIC(10,2) NOT NULL DEFAULT 0,
  tips_amount          NUMERIC(10,2) NOT NULL DEFAULT 0,
  net_amount           NUMERIC(10,2) NOT NULL DEFAULT 0,
  status               payout_status NOT NULL DEFAULT 'draft',
  paid_at              TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (salon_id, staff_id) REFERENCES staff(salon_id, id) ON DELETE RESTRICT,
  UNIQUE (salon_id, id),
  CHECK (period_end >= period_start)
);

CREATE TABLE stylist_earnings_ledger (
  id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id                      UUID NOT NULL,
  staff_id                      UUID NOT NULL,
  appointment_id                UUID,
  payout_id                     UUID,
  entry_type                    ledger_entry_type NOT NULL,
  amount                        NUMERIC(10,2) NOT NULL, -- positive=credit, negative=deduction/reversal
  service_date                  DATE NOT NULL,
  commissionable_base_snapshot  NUMERIC(10,2),
  commission_rate_snapshot      NUMERIC(5,2),
  compensation_model_snapshot   compensation_model,
  compensation_config_id        UUID REFERENCES staff_compensation_configs(id) ON DELETE RESTRICT,
  notes                         TEXT,
  created_at                    TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (salon_id, staff_id) REFERENCES staff(salon_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (salon_id, appointment_id) REFERENCES appointments(salon_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (salon_id, payout_id) REFERENCES payouts(salon_id, id) ON DELETE RESTRICT
);

CREATE TABLE payments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id            UUID NOT NULL,
  appointment_id      UUID NOT NULL,
  amount              NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
  currency            TEXT NOT NULL DEFAULT 'INR',
  status              payment_status NOT NULL DEFAULT 'pending',
  provider            TEXT NOT NULL CHECK (provider IN ('razorpay', 'cash', 'upi', 'card')),
  provider_order_id   TEXT,
  provider_payment_id TEXT,
  idempotency_key     TEXT UNIQUE,
  paid_at             TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (salon_id, appointment_id) REFERENCES appointments(salon_id, id) ON DELETE RESTRICT
);

CREATE TABLE notifications (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id            UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  appointment_id      UUID REFERENCES appointments(id) ON DELETE SET NULL,
  channel             notification_channel NOT NULL,
  recipient           TEXT NOT NULL,
  template            TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed')),
  provider_message_id TEXT,
  sent_at             TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id         UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  actor_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  action           TEXT NOT NULL,
  entity_type      TEXT NOT NULL,
  entity_id        UUID NOT NULL,
  metadata         JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 3.6 Indexes
```sql
CREATE INDEX idx_appointments_salon_starts ON appointments (salon_id, starts_at);
CREATE INDEX idx_appointments_staff_starts ON appointments (staff_id, starts_at) WHERE status IN ('pending', 'confirmed');
CREATE INDEX idx_appointments_customer_starts ON appointments (customer_id, starts_at DESC);
CREATE INDEX idx_appointments_pending_expiry ON appointments (pending_expires_at) WHERE status = 'pending';
CREATE INDEX idx_customers_salon_profile ON customers (salon_id, profile_id) WHERE profile_id IS NOT NULL;
CREATE INDEX idx_otp_rate_limit ON booking_otp_challenges (salon_id, phone_e164, created_at DESC);
CREATE INDEX idx_otp_ip_rate_limit ON booking_otp_challenges (request_ip_hash, created_at DESC);
CREATE INDEX idx_ledger_staff_date ON stylist_earnings_ledger (salon_id, staff_id, service_date DESC);
CREATE INDEX idx_ledger_unsettled ON stylist_earnings_ledger (salon_id, staff_id) WHERE payout_id IS NULL;
CREATE UNIQUE INDEX uq_ledger_appt_credit ON stylist_earnings_ledger (appointment_id, entry_type)
  WHERE appointment_id IS NOT NULL AND entry_type IN ('service_commission', 'tip');
CREATE UNIQUE INDEX uq_ledger_daily_booth_rent ON stylist_earnings_ledger (salon_id, staff_id, service_date)
  WHERE entry_type = 'booth_rent_charge';
```

---

## 4. Booking Lifecycle & MVP Payment-Independent Behavior

| Status | Meaning | Blocking? | Valid Next States | Who Can Transition |
|---|---|---|---|---|
| `pending` | Slot temporarily held (future online payment flow or manual approval). Expires at `pending_expires_at`. | **Yes** | `confirmed`, `cancelled` | Owner/Staff, Payment Webhook, Expiry Job |
| `confirmed` | Active booked appointment. **MVP default** immediately upon OTP/session booking. | **Yes** | `completed`, `cancelled`, `no_show` | Owner/Staff (`completed`/`no_show`/`cancelled`), Customer/Guest (`cancelled` within window) |
| `completed` | Service delivered. Triggers `stylist_earnings_ledger` entries & `customers.last_visit_at`. | No | *(Terminal)* | — |
| `cancelled` | Released slot. Revokes active `guest_booking_tokens`. | No | *(Terminal)* | — |
| `no_show` | Customer did not arrive (`now() >= starts_at`). | No | *(Terminal)* | — |

- **MVP Payment-Independent Behavior**: In MVP (Phases 2–8), payments are recorded offline (`cash`/`upi`/`card` at reception) or deferred to Phase 9 (Razorpay). Therefore, verified bookings enter `confirmed` directly without requiring a `paid` payment record, and `appointments.status = 'completed'` can occur independently of `payments` until Phase 9 enables online pre-payment.
- **Trigger Enforcement**: A `BEFORE UPDATE OF status ON appointments` trigger rejects invalid state transitions (e.g., `cancelled` → `confirmed`).

---

## 5. Multi-Service Duration & Buffer Calculation

When an appointment includes $k \ge 1$ services ordered by `sort_order`:
1. **Service Duration**: $\text{total\_duration\_minutes} = \sum_{i=1}^{k} \text{service}_i.\text{duration\_minutes}$
2. **Buffer Time**: Applied **once after the final service** (chair sanitization/turnaround, not between back-to-back services in the same visit):
   $\text{buffer\_minutes} = \text{COALESCE}(\text{last\_service}.\text{buffer\_minutes}, \text{salon}.\text{default\_buffer\_minutes})$
3. **Timestamps**:
   - `ends_at = starts_at + make_interval(mins => total_duration_minutes)`
   - `blocked_until = ends_at + make_interval(mins => buffer_minutes)`
4. All services are verified to belong to the same `salon_id` and be offered by the selected `staff_id` (via `staff_services` when configured).

---

## 6. Secure Guest Booking, OTP, Token Expiry & Rate Limiting

1. **OTP Generation & Storage (`POST /api/bookings/otp/send`)**:
   - Normalize phone to E.164 (`+91...`).
   - Enforce rate limits before sending: max **3 OTP sends per 10 minutes** per `(salon_id, phone_e164)` and max **10 sends per hour** per `request_ip_hash`.
   - Generate 6-digit CSPRNG OTP, store `HMAC-SHA256(otp, SERVER_OTP_SECRET)` in `booking_otp_challenges` with `expires_at = now() + interval '5 minutes'`.
2. **OTP Verification (`POST /api/bookings/otp/verify`)**:
   - Reject if `locked_until > now()` or `expires_at <= now()` or `consumed_at IS NOT NULL`.
   - Increment `attempts`; on **5th failed attempt**, set `locked_until = now() + interval '15 minutes'`.
   - On success, set `verified_at = now()` and issue a short-lived (10-min) server-signed `otpVerificationToken` bound to `(salon_id, phone_e164, challenge_id)`.
3. **Scoped Guest Booking Token (`guest_booking_tokens`)**:
   - On booking creation, generate a 32-byte CSPRNG token (`raw_token` returned once in the confirmation response/URL, `SHA-256(raw_token)` stored in `guest_booking_tokens`).
   - **Expiry**: `expires_at = ends_at + interval '7 days'`.
   - **Revocation**: `revoked_at = now()` automatically on appointment cancellation, customer account claiming, or explicit rotation.
   - **Endpoint Security**: `/api/guest/bookings/[reference]` requires `raw_token` in header/query, rate-limits failed token lookups per IP, and uses the server client to return only that single appointment's safe summary.

---

## 7. Customer Account Claiming & Duplicate Handling

1. **Duplicate Prevention on Booking**:
   - `customers` enforces `UNIQUE (salon_id, phone_e164)`.
   - `create_booking` upserts on `(salon_id, phone_e164)` without overwriting an existing `profile_id`:
     ```sql
     INSERT INTO customers (salon_id, profile_id, name, phone_e164, email, phone_verified_at)
     VALUES (p_salon_id, p_profile_id, p_name, p_phone_e164, NULLIF(p_email, ''), now())
     ON CONFLICT (salon_id, phone_e164) DO UPDATE
       SET name = EXCLUDED.name,
           email = COALESCE(EXCLUDED.email, customers.email),
           phone_verified_at = COALESCE(customers.phone_verified_at, EXCLUDED.phone_verified_at),
           updated_at = now()
     RETURNING id INTO v_customer_id;
     ```
2. **Safe Account Claiming**:
   - Claiming runs **only** via a `SECURITY DEFINER` RPC after `profiles.phone_verified_at IS NOT NULL` (verified via Supabase Phone Auth).
   - Links `UPDATE customers SET profile_id = auth.uid(), phone_verified_at = COALESCE(phone_verified_at, now()) WHERE phone_e164 = v_verified_phone AND profile_id IS NULL`.
   - Revokes any active `guest_booking_tokens` for those claimed appointments so access transitions cleanly to authenticated RLS.
3. **Owner Duplicate Merge**:
   - Admin/owner-only `merge_customers(p_salon_id, p_source_id, p_target_id)` reassigns `appointments.customer_id` and `customers.last_visit_at` inside one transaction and deletes `p_source_id`.

---

## 8. Immutable Earnings Ledger Rules

- **`stylist_earnings_ledger` Immutability Trigger**:
  - `BEFORE DELETE` → always `RAISE EXCEPTION`.
  - `BEFORE UPDATE` → `RAISE EXCEPTION` unless *only* `payout_id` transitions from `NULL` to a valid `payouts.id`.
- **Automatic Posting on Completion**:
  - When an appointment transitions `confirmed → completed` (via server RPC), look up the active `staff_compensation_configs` row covering `service_date`:
    - `commission_only`: insert `service_commission` = `round(total_price * commission_rate / 100, 2)`.
    - `booth_rent_only`: insert `service_commission` = `total_price`; insert `booth_rent_charge` = `-booth_rent_amount` (idempotent per `(salon_id, staff_id, service_date)` via `uq_ledger_daily_booth_rent`).
    - `hybrid`: insert `service_commission` = `round(total_price * commission_rate / 100, 2)` and `booth_rent_charge` = `-booth_rent_amount` (idempotent per day).
    - If `tips_amount > 0`: insert `tip` = `tips_amount`.
  - Future edits to `staff_compensation_configs` create a new effective-dated row and **never** alter past ledger rows.

---

## 9. Row Level Security (RLS) SQL Policies & Grants

```sql
-- 1. Lock down default privileges
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;

-- 2. Enable RLS on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE salons ENABLE ROW LEVEL SECURITY;
ALTER TABLE salon_working_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE salon_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE salon_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_working_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_availability_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_compensation_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointment_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE guest_booking_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE stylist_earnings_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- 3. Secure Helper Functions (pinned search_path)
CREATE OR REPLACE FUNCTION is_platform_admin() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_platform_admin = TRUE);
$$;

CREATE OR REPLACE FUNCTION is_salon_member(p_salon_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
  SELECT EXISTS (
    SELECT 1 FROM salon_members
    WHERE salon_id = p_salon_id AND profile_id = auth.uid() AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION is_salon_owner(p_salon_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
  SELECT EXISTS (
    SELECT 1 FROM salon_members
    WHERE salon_id = p_salon_id AND profile_id = auth.uid()
      AND role = 'salon_owner' AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION my_staff_id(p_salon_id UUID) RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
  SELECT id FROM staff
  WHERE salon_id = p_salon_id AND profile_id = auth.uid() AND is_active = TRUE
  LIMIT 1;
$$;

-- 4. Table Grants
GRANT SELECT ON salons, salon_working_hours, salon_holidays, services, staff, staff_services, staff_working_hours TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT SELECT, UPDATE ON profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON salon_working_hours, salon_holidays, salon_members, services, staff,
  staff_services, staff_working_hours, staff_availability_exceptions, staff_compensation_configs,
  customers, appointments, appointment_services, payouts, payments, notifications TO authenticated;
GRANT SELECT, INSERT ON stylist_earnings_ledger TO authenticated;
GRANT SELECT ON salons, audit_logs TO authenticated;

-- 5. Policies
-- profiles
CREATE POLICY profiles_self_select ON profiles FOR SELECT USING (id = auth.uid() OR is_platform_admin());
CREATE POLICY profiles_self_update ON profiles FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- salons & public schedule/catalog
CREATE POLICY salons_public_select ON salons FOR SELECT USING (is_active = TRUE OR is_salon_member(id));
CREATE POLICY salons_owner_write ON salons FOR ALL USING (is_salon_owner(id)) WITH CHECK (is_salon_owner(id));

CREATE POLICY salon_hours_public_select ON salon_working_hours FOR SELECT USING (TRUE);
CREATE POLICY salon_hours_owner_write ON salon_working_hours FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));

CREATE POLICY salon_holidays_public_select ON salon_holidays FOR SELECT USING (TRUE);
CREATE POLICY salon_holidays_owner_write ON salon_holidays FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));

CREATE POLICY salon_members_select ON salon_members FOR SELECT USING (profile_id = auth.uid() OR is_salon_owner(salon_id));
CREATE POLICY salon_members_owner_write ON salon_members FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));

CREATE POLICY services_public_select ON services FOR SELECT USING (is_active = TRUE OR is_salon_member(salon_id));
CREATE POLICY services_owner_write ON services FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));

CREATE POLICY staff_public_select ON staff FOR SELECT USING (is_active = TRUE OR is_salon_member(salon_id));
CREATE POLICY staff_owner_write ON staff FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));
CREATE POLICY staff_self_update ON staff FOR UPDATE USING (profile_id = auth.uid()) WITH CHECK (profile_id = auth.uid());

CREATE POLICY staff_services_public_select ON staff_services FOR SELECT USING (TRUE);
CREATE POLICY staff_services_owner_write ON staff_services FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));

CREATE POLICY staff_hours_public_select ON staff_working_hours FOR SELECT USING (TRUE);
CREATE POLICY staff_hours_write ON staff_working_hours FOR ALL
  USING (is_salon_owner(salon_id) OR staff_id = my_staff_id(salon_id))
  WITH CHECK (is_salon_owner(salon_id) OR staff_id = my_staff_id(salon_id));

CREATE POLICY staff_exc_select ON staff_availability_exceptions FOR SELECT
  USING (is_salon_owner(salon_id) OR staff_id = my_staff_id(salon_id));
CREATE POLICY staff_exc_write ON staff_availability_exceptions FOR ALL
  USING (is_salon_owner(salon_id) OR staff_id = my_staff_id(salon_id))
  WITH CHECK (is_salon_owner(salon_id) OR staff_id = my_staff_id(salon_id));

CREATE POLICY comp_configs_select ON staff_compensation_configs FOR SELECT
  USING (is_salon_owner(salon_id) OR staff_id = my_staff_id(salon_id));
CREATE POLICY comp_configs_owner_write ON staff_compensation_configs FOR ALL
  USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));

-- customers (zero anon access)
CREATE POLICY customers_owner_all ON customers FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));
CREATE POLICY customers_self_select ON customers FOR SELECT USING (profile_id = auth.uid());
CREATE POLICY customers_self_update ON customers FOR UPDATE USING (profile_id = auth.uid()) WITH CHECK (profile_id = auth.uid());
CREATE POLICY customers_staff_select ON customers FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM appointments a
    WHERE a.customer_id = customers.id AND a.staff_id = my_staff_id(customers.salon_id)
  )
);

-- appointments & appointment_services (zero anon access)
CREATE POLICY appt_owner_all ON appointments FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));
CREATE POLICY appt_staff_select ON appointments FOR SELECT USING (staff_id = my_staff_id(salon_id));
CREATE POLICY appt_staff_update ON appointments FOR UPDATE
  USING (staff_id = my_staff_id(salon_id)) WITH CHECK (staff_id = my_staff_id(salon_id));
CREATE POLICY appt_customer_select ON appointments FOR SELECT USING (
  EXISTS (SELECT 1 FROM customers c WHERE c.id = appointments.customer_id AND c.profile_id = auth.uid())
);

CREATE POLICY appt_srv_select ON appointment_services FOR SELECT USING (
  EXISTS (SELECT 1 FROM appointments a WHERE a.id = appointment_services.appointment_id)
);
CREATE POLICY appt_srv_owner_write ON appointment_services FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));

-- ledger & payouts
CREATE POLICY ledger_select ON stylist_earnings_ledger FOR SELECT
  USING (is_salon_owner(salon_id) OR staff_id = my_staff_id(salon_id));
CREATE POLICY ledger_owner_insert ON stylist_earnings_ledger FOR INSERT WITH CHECK (is_salon_owner(salon_id));

CREATE POLICY payouts_select ON payouts FOR SELECT
  USING (is_salon_owner(salon_id) OR staff_id = my_staff_id(salon_id));
CREATE POLICY payouts_owner_write ON payouts FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));

-- payments, notifications, audit_logs
CREATE POLICY payments_owner_all ON payments FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));
CREATE POLICY payments_customer_select ON payments FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM appointments a JOIN customers c ON c.id = a.customer_id
    WHERE a.id = payments.appointment_id AND c.profile_id = auth.uid()
  )
);

CREATE POLICY notifications_owner_all ON notifications FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));
CREATE POLICY audit_logs_owner_select ON audit_logs FOR SELECT USING (is_salon_owner(salon_id));
-- booking_otp_challenges and guest_booking_tokens have RLS enabled with NO anon/authenticated policies (service_role / SECURITY DEFINER RPC only).
```

---

## 10. Transaction & Concurrent Booking Handling

1. **Idempotency**: `POST /api/bookings` accepts a client-generated `idempotency_key` (`UUID`). If an identical `(salon_id, idempotency_key)` already exists, the RPC returns the existing booking without error.
2. **Single-Transaction `create_booking` RPC (`READ COMMITTED`)**:
   - Validates `otpVerificationToken` (for guests) or `auth.uid()` (for signed-in customers/staff).
   - Computes `total_duration_minutes`, `buffer_minutes`, `ends_at`, and `blocked_until` from active `services`.
   - Validates `starts_at >= now() + min_booking_lead_minutes`, `salon_working_hours`, `salon_holidays`, `staff_working_hours` (including breaks), and `staff_availability_exceptions` in `salons.timezone`.
   - Upserts `customers` on `(salon_id, phone_e164)`.
   - Inserts `appointments` and `appointment_services` (+ `guest_booking_tokens` for guests).
3. **Race Condition Resolution**:
   - When two users book overlapping times for the same `(salon_id, staff_id)` simultaneously, PostgreSQL's GiST index on `appointments` serializes conflicting index entries: Transaction A commits; Transaction B immediately fails with SQLSTATE `23P01` (`exclusion_violation`).
   - The RPC/API catches `23P01` and returns HTTP `409 Conflict` (`SLOT_UNAVAILABLE`) so the UI refreshes available slots cleanly.
   - No `SERIALIZABLE` retries or coarse table locks are required.

---

## 11. Remaining Assumptions Requiring Business Decisions

1. **Pending Status Usage in MVP**: Design defaults online bookings to `confirmed` immediately upon OTP/auth verification (`pending` reserved for Phase 9 online-payment holds). Confirm whether salon owners ever want manual approval (`pending` → `confirmed`) for walk-ins/online bookings in MVP.
2. **OTP Delivery Provider**: Design supports any SMS/WhatsApp OTP sender via a server adapter (`booking_otp_challenges`). Confirm provider choice for Phase 3/5 (e.g., Twilio, MSG91, or Supabase Phone Auth).
3. **Multi-Service Buffer Rule**: Design applies the **last service's** `buffer_minutes` (falling back to `salons.default_buffer_minutes`) once at the end of the appointment. Confirm if `MAX(service.buffer_minutes)` across selected services is preferred instead.
4. **Stylist Self-Service Cancellation / No-Show**: RLS currently allows stylists (`staff_id = my_staff_id()`) to update their own appointments, restricted by the status-transition trigger. Confirm whether stylists can mark `completed`/`no_show`/`cancelled` themselves or only `completed`.
5. **Booth Rent Cadence Default**: `daily_worked` (charge daily booth rent only on dates with ≥1 completed appointment) vs `daily_scheduled` (charge on every scheduled working day). Confirm which should be the default for Zenyme Studio stylists.
