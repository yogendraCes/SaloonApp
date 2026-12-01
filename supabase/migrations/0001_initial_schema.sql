-- Zenyme Phase 2: Initial Multi-Tenant PostgreSQL Schema
-- Requires PostgreSQL 15+ (Supabase)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- ── Enums ────────────────────────────────────────────────────────────────────
CREATE TYPE salon_member_role AS ENUM ('salon_owner', 'salon_staff', 'independent_stylist');
CREATE TYPE compensation_model AS ENUM ('commission_only', 'booth_rent_only', 'hybrid');
CREATE TYPE booth_rent_cadence AS ENUM ('daily_worked', 'daily_scheduled');
CREATE TYPE exception_type AS ENUM ('day_off', 'custom_hours', 'blocked_slot');
CREATE TYPE appointment_status AS ENUM ('pending', 'confirmed', 'completed', 'cancelled', 'no_show');
CREATE TYPE ledger_entry_type AS ENUM ('service_commission', 'tip', 'booth_rent_charge', 'adjustment', 'reversal');
CREATE TYPE payout_status AS ENUM ('draft', 'approved', 'paid', 'void');
CREATE TYPE payment_status AS ENUM ('pending', 'authorized', 'paid', 'failed', 'refunded');
CREATE TYPE notification_channel AS ENUM ('email', 'sms', 'whatsapp');

-- ── 1. Identity & Multi-Tenant Root ──────────────────────────────────────────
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

-- ── 2. Schedules, Services & Staff ───────────────────────────────────────────
CREATE TABLE salon_working_hours (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id    UUID NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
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
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id           UUID NOT NULL,
  staff_id           UUID NOT NULL,
  model              compensation_model NOT NULL,
  commission_rate    NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (commission_rate BETWEEN 0 AND 100),
  booth_rent_amount  NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (booth_rent_amount >= 0),
  booth_rent_cadence booth_rent_cadence NOT NULL DEFAULT 'daily_worked',
  effective_from     DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to       DATE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (salon_id, staff_id) REFERENCES staff(salon_id, id) ON DELETE CASCADE,
  CHECK (effective_to IS NULL OR effective_to > effective_from),
  EXCLUDE USING gist (
    salon_id WITH =,
    staff_id WITH =,
    daterange(effective_from, COALESCE(effective_to, 'infinity'::date), '[)') WITH &&
  )
);

-- ── 3. Customers, OTP Challenges & Bookings ──────────────────────────────────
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

-- ── 4. Immutable Financial Ledger, Payouts, Payments, Notifications, Audit ───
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
  id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id                     UUID NOT NULL,
  staff_id                     UUID NOT NULL,
  appointment_id               UUID,
  payout_id                    UUID,
  entry_type                   ledger_entry_type NOT NULL,
  amount                       NUMERIC(10,2) NOT NULL,
  service_date                 DATE NOT NULL,
  commissionable_base_snapshot NUMERIC(10,2),
  commission_rate_snapshot     NUMERIC(5,2),
  compensation_model_snapshot  compensation_model,
  compensation_config_id       UUID REFERENCES staff_compensation_configs(id) ON DELETE RESTRICT,
  notes                        TEXT,
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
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

-- ── 5. Indexes ───────────────────────────────────────────────────────────────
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
