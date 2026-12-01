-- Zenyme Phase 2: Row Level Security (RLS), Grants & Security Helpers

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;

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

-- ── Security Helper Functions (pinned search_path) ───────────────────────────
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

CREATE OR REPLACE FUNCTION is_customer_profile(p_customer_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
  SELECT EXISTS (
    SELECT 1 FROM customers
    WHERE id = p_customer_id AND profile_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION staff_serves_customer(p_customer_id UUID, p_salon_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
  SELECT EXISTS (
    SELECT 1 FROM appointments
    WHERE customer_id = p_customer_id AND staff_id = my_staff_id(p_salon_id)
  );
$$;

-- ── Explicit Table Grants ────────────────────────────────────────────────────
GRANT SELECT ON salons, salon_working_hours, salon_holidays, services, staff, staff_services, staff_working_hours TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT SELECT, UPDATE ON profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON salon_working_hours, salon_holidays, salon_members, services, staff,
  staff_services, staff_working_hours, staff_availability_exceptions, staff_compensation_configs,
  customers, appointments, appointment_services, payouts, payments, notifications TO authenticated;
GRANT SELECT, INSERT ON stylist_earnings_ledger TO authenticated;
GRANT SELECT, UPDATE ON salons TO authenticated;
GRANT SELECT ON audit_logs TO authenticated;

-- ── Policies ─────────────────────────────────────────────────────────────────
-- profiles
CREATE POLICY profiles_self_select ON profiles FOR SELECT USING (id = auth.uid() OR is_platform_admin());
CREATE POLICY profiles_self_update ON profiles FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- salons & public catalog/hours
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
  staff_serves_customer(id, salon_id)
);

-- appointments & appointment_services (zero anon access)
CREATE POLICY appt_owner_all ON appointments FOR ALL USING (is_salon_owner(salon_id)) WITH CHECK (is_salon_owner(salon_id));
CREATE POLICY appt_staff_select ON appointments FOR SELECT USING (staff_id = my_staff_id(salon_id));
CREATE POLICY appt_staff_update ON appointments FOR UPDATE
  USING (staff_id = my_staff_id(salon_id)) WITH CHECK (staff_id = my_staff_id(salon_id));
CREATE POLICY appt_customer_select ON appointments FOR SELECT USING (
  is_customer_profile(customer_id)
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
-- booking_otp_challenges and guest_booking_tokens remain inaccessible to anon/authenticated (service_role / SECURITY DEFINER RPC only).
