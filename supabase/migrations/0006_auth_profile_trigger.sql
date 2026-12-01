-- Zenyme Phase 3: Auto-create profiles on auth.users signup + salon onboarding RPC

CREATE OR REPLACE FUNCTION handle_new_auth_user() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE
  v_name TEXT;
BEGIN
  v_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'Zenyme User'
  );

  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, v_name, NEW.email)
  ON CONFLICT (id) DO UPDATE
    SET email = COALESCE(EXCLUDED.email, public.profiles.email);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_auth_user();

-- Creates a new salon + default working hours + owner membership for the authenticated user
CREATE OR REPLACE FUNCTION create_salon_for_owner(
  p_salon_name TEXT,
  p_salon_slug TEXT
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE
  v_uid      UUID := auth.uid();
  v_salon_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO salons (slug, name, short_name)
  VALUES (lower(trim(p_salon_slug)), trim(p_salon_name), trim(p_salon_name))
  RETURNING id INTO v_salon_id;

  INSERT INTO salon_working_hours (salon_id, day_of_week, is_closed, open_time, close_time) VALUES
    (v_salon_id, 0, FALSE, '09:00', '21:30'),
    (v_salon_id, 1, TRUE,  NULL,    NULL),
    (v_salon_id, 2, FALSE, '10:00', '21:00'),
    (v_salon_id, 3, FALSE, '10:00', '21:00'),
    (v_salon_id, 4, FALSE, '10:00', '21:00'),
    (v_salon_id, 5, FALSE, '10:00', '21:00'),
    (v_salon_id, 6, FALSE, '09:00', '21:30');

  INSERT INTO salon_members (salon_id, profile_id, role, is_active)
  VALUES (v_salon_id, v_uid, 'salon_owner', TRUE);

  RETURN v_salon_id;
END;
$$;
