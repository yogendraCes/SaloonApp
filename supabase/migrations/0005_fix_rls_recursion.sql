-- Fix 42P17 infinite RLS recursion between customers and appointments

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

DROP POLICY IF EXISTS customers_staff_select ON customers;
CREATE POLICY customers_staff_select ON customers FOR SELECT
  USING (staff_serves_customer(id, salon_id));

DROP POLICY IF EXISTS appt_customer_select ON appointments;
CREATE POLICY appt_customer_select ON appointments FOR SELECT
  USING (is_customer_profile(customer_id));
