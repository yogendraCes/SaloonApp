-- Zenyme Phase 2: Triggers, Immutable Ledger Posting & Transactional RPCs

-- ── 1. Automatic updated_at ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_salons_updated_at BEFORE UPDATE ON salons FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_salon_members_updated_at BEFORE UPDATE ON salon_members FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_services_updated_at BEFORE UPDATE ON services FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_staff_updated_at BEFORE UPDATE ON staff FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_customers_updated_at BEFORE UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_appointments_updated_at BEFORE UPDATE ON appointments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 2. Appointment Status Lifecycle Enforcement ──────────────────────────────
CREATE OR REPLACE FUNCTION enforce_appointment_status_transition() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'pending' AND NEW.status IN ('confirmed', 'cancelled') THEN
    NULL;
  ELSIF OLD.status = 'confirmed' AND NEW.status IN ('completed', 'cancelled', 'no_show') THEN
    IF NEW.status = 'no_show' AND now() < NEW.starts_at THEN
      RAISE EXCEPTION 'Cannot mark no_show before appointment starts_at';
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid appointment status transition: % -> %', OLD.status, NEW.status;
  END IF;

  IF NEW.status = 'completed' AND NEW.completed_at IS NULL THEN
    NEW.completed_at := now();
  ELSIF NEW.status = 'cancelled' AND NEW.cancelled_at IS NULL THEN
    NEW.cancelled_at := now();
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_appointments_status_transition
  BEFORE UPDATE OF status ON appointments
  FOR EACH ROW EXECUTE FUNCTION enforce_appointment_status_transition();

-- ── 3. Immutable Earnings Ledger Protection ──────────────────────────────────
CREATE OR REPLACE FUNCTION enforce_ledger_immutability() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'stylist_earnings_ledger is append-only; deletions are prohibited';
  END IF;

  -- Allow only one-time assignment of payout_id when no other column changes
  IF OLD.payout_id IS NULL
     AND NEW.payout_id IS NOT NULL
     AND NEW.salon_id = OLD.salon_id
     AND NEW.staff_id = OLD.staff_id
     AND NEW.appointment_id IS NOT DISTINCT FROM OLD.appointment_id
     AND NEW.entry_type = OLD.entry_type
     AND NEW.amount = OLD.amount
     AND NEW.service_date = OLD.service_date THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'stylist_earnings_ledger is append-only; insert a reversal entry instead';
END;
$$;

CREATE TRIGGER trg_ledger_immutable
  BEFORE UPDATE OR DELETE ON stylist_earnings_ledger
  FOR EACH ROW EXECUTE FUNCTION enforce_ledger_immutability();

-- ── 4. Post Earnings & Update Customer/Tokens on Status Change ───────────────
CREATE OR REPLACE FUNCTION handle_appointment_status_side_effects() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tz           TEXT;
  v_service_date DATE;
  v_comp         staff_compensation_configs%ROWTYPE;
  v_commission   NUMERIC(10,2);
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'cancelled' THEN
    UPDATE guest_booking_tokens
    SET revoked_at = COALESCE(revoked_at, now())
    WHERE appointment_id = NEW.id AND revoked_at IS NULL;
    RETURN NEW;
  END IF;

  IF NEW.status = 'completed' THEN
    SELECT timezone INTO v_tz FROM salons WHERE id = NEW.salon_id;
    v_service_date := (NEW.starts_at AT TIME ZONE COALESCE(v_tz, 'Asia/Kolkata'))::date;

    UPDATE customers
    SET last_visit_at = GREATEST(COALESCE(last_visit_at, NEW.ends_at), NEW.ends_at)
    WHERE id = NEW.customer_id;

    SELECT * INTO v_comp
    FROM staff_compensation_configs
    WHERE salon_id = NEW.salon_id
      AND staff_id = NEW.staff_id
      AND effective_from <= v_service_date
      AND (effective_to IS NULL OR effective_to > v_service_date)
    ORDER BY effective_from DESC
    LIMIT 1;

    IF FOUND THEN
      IF v_comp.model = 'booth_rent_only' THEN
        v_commission := NEW.total_price;
      ELSE
        v_commission := ROUND((NEW.total_price * v_comp.commission_rate) / 100.0, 2);
      END IF;

      INSERT INTO stylist_earnings_ledger (
        salon_id, staff_id, appointment_id, entry_type, amount, service_date,
        commissionable_base_snapshot, commission_rate_snapshot, compensation_model_snapshot, compensation_config_id
      ) VALUES (
        NEW.salon_id, NEW.staff_id, NEW.id, 'service_commission', v_commission, v_service_date,
        NEW.total_price, v_comp.commission_rate, v_comp.model, v_comp.id
      ) ON CONFLICT DO NOTHING;

      IF v_comp.model IN ('booth_rent_only', 'hybrid') AND v_comp.booth_rent_amount > 0 THEN
        INSERT INTO stylist_earnings_ledger (
          salon_id, staff_id, appointment_id, entry_type, amount, service_date,
          compensation_model_snapshot, compensation_config_id, notes
        ) VALUES (
          NEW.salon_id, NEW.staff_id, NULL, 'booth_rent_charge', -v_comp.booth_rent_amount, v_service_date,
          v_comp.model, v_comp.id, 'Daily booth rent'
        ) ON CONFLICT DO NOTHING;
      END IF;
    END IF;

    IF NEW.tips_amount > 0 THEN
      INSERT INTO stylist_earnings_ledger (
        salon_id, staff_id, appointment_id, entry_type, amount, service_date
      ) VALUES (
        NEW.salon_id, NEW.staff_id, NEW.id, 'tip', NEW.tips_amount, v_service_date
      ) ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_appointments_status_side_effects
  AFTER UPDATE OF status ON appointments
  FOR EACH ROW EXECUTE FUNCTION handle_appointment_status_side_effects();

-- ── 5. Safe Customer Account Claiming ────────────────────────────────────────
CREATE OR REPLACE FUNCTION claim_customer_records() RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE
  v_uid   UUID := auth.uid();
  v_phone TEXT;
  v_ver   TIMESTAMPTZ;
  v_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT phone_e164, phone_verified_at INTO v_phone, v_ver
  FROM profiles WHERE id = v_uid;

  IF v_phone IS NULL OR v_ver IS NULL THEN
    RAISE EXCEPTION 'Verified phone number required before claiming booking history';
  END IF;

  WITH claimed AS (
    UPDATE customers
    SET profile_id = v_uid,
        phone_verified_at = COALESCE(phone_verified_at, v_ver),
        updated_at = now()
    WHERE phone_e164 = v_phone
      AND profile_id IS NULL
    RETURNING id
  )
  SELECT count(*) INTO v_count FROM claimed;

  UPDATE guest_booking_tokens g
  SET revoked_at = now()
  FROM appointments a
  JOIN customers c ON c.id = a.customer_id
  WHERE g.appointment_id = a.id
    AND c.profile_id = v_uid
    AND g.revoked_at IS NULL;

  RETURN v_count;
END;
$$;

-- ── 6. Atomic Concurrency-Safe Booking RPC ───────────────────────────────────
CREATE OR REPLACE FUNCTION create_booking(
  p_salon_id            UUID,
  p_staff_id            UUID,
  p_service_ids         UUID[],
  p_starts_at           TIMESTAMPTZ,
  p_customer_name       TEXT,
  p_customer_phone_e164 TEXT,
  p_customer_email      TEXT DEFAULT NULL,
  p_notes               TEXT DEFAULT NULL,
  p_idempotency_key     UUID DEFAULT NULL,
  p_guest_token_hash    TEXT DEFAULT NULL,
  p_profile_id          UUID DEFAULT NULL
) RETURNS TABLE (
  appointment_id    UUID,
  booking_reference TEXT,
  starts_at         TIMESTAMPTZ,
  ends_at           TIMESTAMPTZ,
  total_price       NUMERIC
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_salon         salons%ROWTYPE;
  v_staff_active  BOOLEAN;
  v_existing      appointments%ROWTYPE;
  v_total_dur     INTEGER := 0;
  v_last_buf      INTEGER;
  v_buffer        INTEGER := 0;
  v_total_price   NUMERIC(10,2) := 0;
  v_ends_at       TIMESTAMPTZ;
  v_blocked_until TIMESTAMPTZ;
  v_local_date    DATE;
  v_local_start   TIME;
  v_local_end     TIME;
  v_dow           SMALLINT;
  v_hol           salon_holidays%ROWTYPE;
  v_swh           salon_working_hours%ROWTYPE;
  v_stwh          staff_working_hours%ROWTYPE;
  v_exc           staff_availability_exceptions%ROWTYPE;
  v_open          TIME;
  v_close         TIME;
  v_customer_id   UUID;
  v_appt_id       UUID;
  v_ref           TEXT;
  v_srv           services%ROWTYPE;
  v_sid           UUID;
  v_idx           INTEGER := 0;
BEGIN
  IF array_length(p_service_ids, 1) IS NULL OR array_length(p_service_ids, 1) = 0 THEN
    RAISE EXCEPTION 'At least one service must be selected';
  END IF;

  SELECT * INTO v_salon FROM salons WHERE id = p_salon_id AND is_active = TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Salon not found or inactive';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM appointments
    WHERE salon_id = p_salon_id AND idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN QUERY SELECT v_existing.id, v_existing.booking_reference, v_existing.starts_at, v_existing.ends_at, v_existing.total_price;
      RETURN;
    END IF;
  END IF;

  SELECT is_active INTO v_staff_active FROM staff WHERE salon_id = p_salon_id AND id = p_staff_id;
  IF NOT FOUND OR NOT v_staff_active THEN
    RAISE EXCEPTION 'Stylist not found or inactive';
  END IF;

  IF p_starts_at < now() + make_interval(mins => v_salon.min_booking_lead_minutes) THEN
    RAISE EXCEPTION 'Booking time violates minimum lead time requirement';
  END IF;

  FOREACH v_sid IN ARRAY p_service_ids LOOP
    SELECT * INTO v_srv FROM services WHERE salon_id = p_salon_id AND id = v_sid AND is_active = TRUE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Service % not found or inactive', v_sid;
    END IF;
    v_total_dur := v_total_dur + v_srv.duration_minutes;
    v_total_price := v_total_price + v_srv.price;
    v_last_buf := COALESCE(v_srv.buffer_minutes, v_salon.default_buffer_minutes);
  END LOOP;

  v_buffer := COALESCE(v_last_buf, v_salon.default_buffer_minutes);
  v_ends_at := p_starts_at + make_interval(mins => v_total_dur);
  v_blocked_until := v_ends_at + make_interval(mins => v_buffer);

  -- Convert to salon local date & time for schedule validation
  v_local_date := (p_starts_at AT TIME ZONE v_salon.timezone)::date;
  v_local_start := (p_starts_at AT TIME ZONE v_salon.timezone)::time;
  v_local_end := (v_ends_at AT TIME ZONE v_salon.timezone)::time;
  v_dow := EXTRACT(DOW FROM v_local_date)::smallint;

  IF (v_ends_at AT TIME ZONE v_salon.timezone)::date <> v_local_date THEN
    RAISE EXCEPTION 'Appointment cannot cross midnight in salon timezone';
  END IF;

  -- Check salon holiday override first, then regular salon_working_hours
  SELECT * INTO v_hol FROM salon_holidays WHERE salon_id = p_salon_id AND holiday_date = v_local_date;
  IF FOUND THEN
    IF v_hol.is_closed THEN
      RAISE EXCEPTION 'Salon is closed on this holiday';
    END IF;
    v_open := v_hol.open_time;
    v_close := v_hol.close_time;
  ELSE
    SELECT * INTO v_swh FROM salon_working_hours WHERE salon_id = p_salon_id AND day_of_week = v_dow;
    IF NOT FOUND OR v_swh.is_closed THEN
      RAISE EXCEPTION 'Salon is closed on this day';
    END IF;
    v_open := v_swh.open_time;
    v_close := v_swh.close_time;
  END IF;

  IF v_local_start < v_open OR v_local_end > v_close THEN
    RAISE EXCEPTION 'Requested time is outside salon operating hours';
  END IF;

  -- Check staff exceptions & working hours
  SELECT * INTO v_exc
  FROM staff_availability_exceptions
  WHERE salon_id = p_salon_id AND staff_id = p_staff_id AND exception_date = v_local_date AND type = 'day_off'
  LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Stylist is unavailable on this date';
  END IF;

  SELECT * INTO v_stwh
  FROM staff_working_hours
  WHERE salon_id = p_salon_id AND staff_id = p_staff_id AND day_of_week = v_dow;
  IF FOUND THEN
    IF NOT v_stwh.is_working OR v_local_start < v_stwh.start_time OR v_local_end > v_stwh.end_time THEN
      RAISE EXCEPTION 'Requested time is outside stylist working hours';
    END IF;
    IF v_stwh.break_start IS NOT NULL AND v_local_start < v_stwh.break_end AND v_stwh.break_start < v_local_end THEN
      RAISE EXCEPTION 'Requested time overlaps stylist break';
    END IF;
  END IF;

  -- Upsert customer safely without overwriting an existing claimed profile_id
  INSERT INTO customers (salon_id, profile_id, name, phone_e164, email, phone_verified_at)
  VALUES (p_salon_id, p_profile_id, trim(p_customer_name), p_customer_phone_e164, NULLIF(trim(COALESCE(p_customer_email, '')), ''), now())
  ON CONFLICT (salon_id, phone_e164) DO UPDATE
    SET name = EXCLUDED.name,
        email = COALESCE(EXCLUDED.email, customers.email),
        phone_verified_at = COALESCE(customers.phone_verified_at, EXCLUDED.phone_verified_at),
        updated_at = now()
  RETURNING id INTO v_customer_id;

  v_ref := 'ZNY-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO appointments (
    salon_id, booking_reference, idempotency_key, customer_id, staff_id,
    starts_at, ends_at, blocked_until, total_duration_minutes, buffer_minutes, total_price, status, notes
  ) VALUES (
    p_salon_id, v_ref, p_idempotency_key, v_customer_id, p_staff_id,
    p_starts_at, v_ends_at, v_blocked_until, v_total_dur, v_buffer, v_total_price, 'confirmed', p_notes
  )
  RETURNING id INTO v_appt_id;

  FOREACH v_sid IN ARRAY p_service_ids LOOP
    SELECT * INTO v_srv FROM services WHERE salon_id = p_salon_id AND id = v_sid;
    INSERT INTO appointment_services (
      salon_id, appointment_id, sort_order, service_id,
      service_name_snapshot, duration_minutes_snapshot, buffer_minutes_snapshot, price_snapshot
    ) VALUES (
      p_salon_id, v_appt_id, v_idx, v_srv.id,
      v_srv.name, v_srv.duration_minutes, COALESCE(v_srv.buffer_minutes, v_salon.default_buffer_minutes), v_srv.price
    );
    v_idx := v_idx + 1;
  END LOOP;

  IF p_guest_token_hash IS NOT NULL THEN
    INSERT INTO guest_booking_tokens (salon_id, appointment_id, token_hash, expires_at)
    VALUES (p_salon_id, v_appt_id, p_guest_token_hash, v_ends_at + interval '7 days');
  END IF;

  RETURN QUERY SELECT v_appt_id, v_ref, p_starts_at, v_ends_at, v_total_price;
END;
$$;
