-- Zenyme Phase 2: Idempotent Seed Data for Zenyme Studio

DO $$
DECLARE
  v_salon_id UUID := '11111111-1111-4111-8111-111111111111';
  v_s1 UUID := '22222222-2222-4222-8222-222222222201';
  v_s2 UUID := '22222222-2222-4222-8222-222222222202';
  v_s3 UUID := '22222222-2222-4222-8222-222222222203';
  v_s4 UUID := '22222222-2222-4222-8222-222222222204';
  v_srv1 UUID := '33333333-3333-4333-8333-333333333301';
  v_srv2 UUID := '33333333-3333-4333-8333-333333333302';
  v_srv3 UUID := '33333333-3333-4333-8333-333333333303';
  v_srv4 UUID := '33333333-3333-4333-8333-333333333304';
  v_srv5 UUID := '33333333-3333-4333-8333-333333333305';
  v_staff_id UUID;
  v_dow SMALLINT;
BEGIN
  INSERT INTO salons (
    id, slug, name, short_name, tagline, description, phone, whatsapp_number, email, address_json,
    timezone, slot_interval_minutes, default_buffer_minutes, min_booking_lead_minutes, cancellation_window_minutes
  ) VALUES (
    v_salon_id,
    'zenyme-studio',
    'Zenyme hair Studio & Spa',
    'Zenyme Studio',
    'Bespoke Hair Artistry, Grooming & Luxury Wellness',
    'Experience world-class salon luxury in Indiranagar.',
    '+91 98765 43210',
    '919876543210',
    'concierge@zenymestudio.com',
    '{"street":"Plot 42, 100 Feet Road","area":"HAL 2nd Stage, Indiranagar","city":"Bengaluru","state":"Karnataka","pincode":"560038"}'::jsonb,
    'Asia/Kolkata',
    15,
    0,
    30,
    120
  ) ON CONFLICT (slug) DO NOTHING;

  -- Operating hours: Mon closed; Tue-Fri 10:00-21:00; Sat-Sun 09:00-21:30
  INSERT INTO salon_working_hours (salon_id, day_of_week, is_closed, open_time, close_time) VALUES
    (v_salon_id, 0, FALSE, '09:00', '21:30'),
    (v_salon_id, 1, TRUE,  NULL,    NULL),
    (v_salon_id, 2, FALSE, '10:00', '21:00'),
    (v_salon_id, 3, FALSE, '10:00', '21:00'),
    (v_salon_id, 4, FALSE, '10:00', '21:00'),
    (v_salon_id, 5, FALSE, '10:00', '21:00'),
    (v_salon_id, 6, FALSE, '09:00', '21:30')
  ON CONFLICT (salon_id, day_of_week) DO NOTHING;

  INSERT INTO services (id, salon_id, category, name, duration_minutes, price) VALUES
    (v_srv1, v_salon_id, 'Hair & Styling',     'Signature Haircut & Style',      45,  600),
    (v_srv2, v_salon_id, 'Color & Treatments', 'Balayage & Color Correction',   120, 3200),
    (v_srv3, v_salon_id, 'Beard & Grooming',   'Beard Sculpt & Razor Finish',    30,  350),
    (v_srv4, v_salon_id, 'Skin & Spa',         'Gold Glow Facial Therapy',       60, 1500),
    (v_srv5, v_salon_id, 'Skin & Spa',         'Aromatherapy Full Body Massage', 60, 1800)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO staff (id, salon_id, name, role_title, bio, specialties, color, rating) VALUES
    (v_s1, v_salon_id, 'Aisha Khan',   'Master Stylist & Freelancer', '10+ years experience in bridal hair styling and luxury cut transformations.', ARRAY['Balayage','Haircut','Keratin'], 'bg-pink-100 border-pink-200 text-pink-700', 4.90),
    (v_s2, v_salon_id, 'Rahul Verma',  'Freelance Barber Specialist', 'Precision beard sculpting and modern fade cuts for gentlemen.', ARRAY['Fade Cuts','Beard Trim','Head Massage'], 'bg-blue-100 border-blue-200 text-blue-700', 4.80),
    (v_s3, v_salon_id, 'Priya Sharma', 'Creative Colorist',           'Specialist in organic hair coloring and ombre highlights.', ARRAY['Hair Color','Highlights','Facial'], 'bg-purple-100 border-purple-200 text-purple-700', 4.95),
    (v_s4, v_salon_id, 'Vikram Singh', 'Spa & Wellness Therapist',    'Certified Swedish and deep tissue therapy practitioner.', ARRAY['Massage','Facial'], 'bg-green-100 border-green-200 text-green-700', 4.85)
  ON CONFLICT (id) DO NOTHING;

  -- Compensation configs separated from appointments
  IF NOT EXISTS (SELECT 1 FROM staff_compensation_configs WHERE salon_id = v_salon_id) THEN
    INSERT INTO staff_compensation_configs (salon_id, staff_id, model, commission_rate, booth_rent_amount, booth_rent_cadence) VALUES
      (v_salon_id, v_s1, 'hybrid', 70, 300, 'daily_worked'),
      (v_salon_id, v_s2, 'hybrid', 75, 250, 'daily_worked'),
      (v_salon_id, v_s3, 'hybrid', 65, 200, 'daily_worked'),
      (v_salon_id, v_s4, 'hybrid', 80, 400, 'daily_worked');
  END IF;

  -- Default Tue-Sun working hours for seeded stylists (Mon closed)
  FOREACH v_staff_id IN ARRAY ARRAY[v_s1, v_s2, v_s3, v_s4] LOOP
    FOR v_dow IN 0..6 LOOP
      INSERT INTO staff_working_hours (salon_id, staff_id, day_of_week, is_working, start_time, end_time)
      VALUES (
        v_salon_id,
        v_staff_id,
        v_dow,
        v_dow <> 1,
        CASE WHEN v_dow IN (0, 6) THEN TIME '09:00' WHEN v_dow = 1 THEN NULL ELSE TIME '10:00' END,
        CASE WHEN v_dow IN (0, 6) THEN TIME '21:30' WHEN v_dow = 1 THEN NULL ELSE TIME '21:00' END
      )
      ON CONFLICT (staff_id, day_of_week) DO NOTHING;
    END LOOP;
  END LOOP;
END $$;
