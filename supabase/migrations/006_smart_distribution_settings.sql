-- ============================================================
-- KARVANDOR — Migration 006: Smart Distribution sozlamalari
-- Cross-docking maqsadli vaqti (1–3 soat) va "yaqinlashmoqda" ogohlantirish chegarasi
-- har bir kompaniya uchun sozlanadi. Kelish paytidagi qiymatlar sessiyada saqlanadi
-- (keyin sozlama o'zgarsa ham o'tgan jarayonlar hisobi o'zgarmaydi).
-- Mavjud ma'lumot o'zgarmaydi: yangi jadval va bitta nullable ustun qo'shiladi.
-- ============================================================

CREATE TABLE IF NOT EXISTS sd_settings (
  company_id               UUID PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
  crossdock_target_minutes INT NOT NULL DEFAULT 180 CHECK (crossdock_target_minutes BETWEEN 60 AND 180),
  crossdock_warn_minutes   INT NOT NULL DEFAULT 120 CHECK (crossdock_warn_minutes >= 15),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by               UUID,
  CHECK (crossdock_warn_minutes < crossdock_target_minutes)
);
ALTER TABLE sd_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "service_all" ON sd_settings;
CREATE POLICY "service_all" ON sd_settings FOR ALL USING (auth.role() = 'service_role');

-- Kelish paytidagi ogohlantirish chegarasi (eski sessiyalarda NULL -> maqsadning 2/3 qismi)
ALTER TABLE sd_crossdock_sessions ADD COLUMN IF NOT EXISTS warn_minutes INT CHECK (warn_minutes IS NULL OR warn_minutes >= 1);

-- Kompaniya sozlamasi (yozuv bo'lmasa standart qiymatlar)
CREATE OR REPLACE FUNCTION sd_company_settings(p_company UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'crossdock_target_minutes', COALESCE(st.crossdock_target_minutes, 180),
    'crossdock_warn_minutes',   COALESCE(st.crossdock_warn_minutes, 120),
    'crossdock_target_range',   jsonb_build_array(60, 180),
    'updated_at', st.updated_at)
  FROM (SELECT 1) one LEFT JOIN sd_settings st ON st.company_id = p_company
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION sd_settings_get(p_ctx JSONB) RETURNS JSONB AS $$
BEGIN
  PERFORM sd_require_manager(p_ctx);
  RETURN sd_company_settings(sd_company(p_ctx));
END $$ LANGUAGE plpgsql STABLE;

-- Faqat rahbar o'zgartiradi; audit'ga yoziladi
CREATE OR REPLACE FUNCTION sd_settings_set(p_ctx JSONB, p_data JSONB) RETURNS JSONB AS $$
DECLARE
  v_company UUID := sd_company(p_ctx);
  v_old JSONB := sd_company_settings(v_company);
  v_target INT := COALESCE((p_data->>'crossdock_target_minutes')::INT, (v_old->>'crossdock_target_minutes')::INT);
  v_warn INT := COALESCE((p_data->>'crossdock_warn_minutes')::INT, (v_old->>'crossdock_warn_minutes')::INT);
BEGIN
  IF p_ctx->>'role' NOT IN ('director','superadmin') THEN
    PERFORM sd_err('SD403', 'Sozlamalarni faqat kompaniya rahbari o''zgartiradi');
  END IF;
  IF v_target NOT BETWEEN 60 AND 180 THEN
    PERFORM sd_err('SD400', format('Cross-docking maqsadli vaqti 60–180 daqiqa (1–3 soat) bo''lishi kerak, berildi: %s', v_target));
  END IF;
  IF v_warn < 15 OR v_warn >= v_target THEN
    PERFORM sd_err('SD400', format('Ogohlantirish chegarasi 15 daqiqadan katta va maqsaddan (%s) kichik bo''lishi kerak, berildi: %s', v_target, v_warn));
  END IF;
  INSERT INTO sd_settings(company_id, crossdock_target_minutes, crossdock_warn_minutes, updated_at, updated_by)
  VALUES (v_company, v_target, v_warn, NOW(), sd_user(p_ctx))
  ON CONFLICT (company_id) DO UPDATE SET crossdock_target_minutes = EXCLUDED.crossdock_target_minutes,
    crossdock_warn_minutes = EXCLUDED.crossdock_warn_minutes, updated_at = NOW(), updated_by = EXCLUDED.updated_by;
  PERFORM write_audit(p_ctx, 'sd.settings.update', 'sd_settings', v_company,
                      jsonb_build_object('old', v_old - 'updated_at' - 'crossdock_target_range',
                                         'new', jsonb_build_object('crossdock_target_minutes', v_target, 'crossdock_warn_minutes', v_warn)));
  RETURN sd_company_settings(v_company);
END $$ LANGUAGE plpgsql;

-- Kelish: maqsad berilmasa kompaniya sozlamasi; berilsa 60–180 oralig'ida bo'lishi shart.
-- Ogohlantirish chegarasi maqsaddan kichik qilib saqlanadi.
CREATE OR REPLACE FUNCTION sd_crossdock_arrive(p_ctx JSONB, p_destination_id UUID, p_target_minutes INT DEFAULT NULL)
RETURNS JSONB AS $$
DECLARE d sd_destinations; s sd_shipments; c sd_crossdock_sessions; v_set JSONB; v_target INT; v_warn INT;
BEGIN
  SELECT * INTO d FROM sd_destinations WHERE id = p_destination_id;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Yo''nalish topilmadi'); END IF;
  s := sd_lock_shipment_linehaul(p_ctx, d.shipment_id);
  SELECT * INTO d FROM sd_destinations WHERE id = p_destination_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM sd_crossdock_sessions WHERE destination_id = d.id) THEN
    PERFORM sd_err('SD409', format('%s: kelish allaqachon qayd etilgan', d.city));
  END IF;
  IF sd_effective(d.status, d.previous_status) <> 'in_transit' THEN
    PERFORM sd_err('SD409', format('%s yo''nalishi "%s" holatida: transport yo''lda emas', d.city, d.status));
  END IF;
  v_set := sd_company_settings(d.company_id);   -- jo'natma egasi sozlamasi (kim bosganidan qat'i nazar)
  v_target := COALESCE(p_target_minutes, (v_set->>'crossdock_target_minutes')::INT);
  IF v_target NOT BETWEEN 60 AND 180 THEN
    PERFORM sd_err('SD400', format('Cross-docking maqsadli vaqti 60–180 daqiqa (1–3 soat) bo''lishi kerak, berildi: %s', v_target));
  END IF;
  v_warn := LEAST((v_set->>'crossdock_warn_minutes')::INT, v_target - 15);
  INSERT INTO sd_crossdock_sessions(company_id, shipment_id, destination_id, location_id, expected_qty,
                                    target_minutes, warn_minutes, arrived_by)
  VALUES (d.company_id, d.shipment_id, d.id, d.crossdock_location_id, d.planned_qty,
          v_target, v_warn, sd_user(p_ctx))
  RETURNING * INTO c;
  PERFORM sd_set_dest_status(p_ctx, d.id, 'arrived_at_crossdock');
  PERFORM sd_refresh_shipment(p_ctx, s.id);
  PERFORM write_audit(p_ctx, 'sd.crossdock.arrive', 'sd_crossdock_session', c.id,
                      jsonb_build_object('city', d.city, 'expected_qty', d.planned_qty, 'target_minutes', v_target, 'warn_minutes', v_warn));
  RETURN CASE WHEN s.company_id = sd_company(p_ctx) THEN sd_shipment_detail(s.id)
              ELSE jsonb_build_object('id', s.id, 'destination_id', d.id, 'status', 'arrived_at_crossdock') END;
END $$ LANGUAGE plpgsql;

-- Panel: ogohlantirish holati qo'shildi (is_warning — chegaradan o'tgan, lekin hali kechikmagan)
CREATE OR REPLACE FUNCTION sd_crossdock_board(p_ctx JSONB) RETURNS JSONB AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'session_id', c.id, 'shipment_id', c.shipment_id, 'shipment_no', s.shipment_no,
    'destination_id', d.id, 'city', d.city, 'crossdock', l.name, 'status', c.status,
    'expected_qty', c.expected_qty, 'received_qty', c.received_qty, 'transferred_qty', c.transferred_qty,
    'remaining_qty', COALESCE(c.received_qty, 0) - c.transferred_qty,
    'arrived_at', c.arrived_at, 'target_minutes', c.target_minutes,
    'warn_minutes', COALESCE(c.warn_minutes, c.target_minutes * 2 / 3),
    'elapsed_minutes', floor(extract(epoch FROM NOW() - c.arrived_at) / 60),
    'is_warning', NOW() - c.arrived_at > make_interval(mins => COALESCE(c.warn_minutes, c.target_minutes * 2 / 3))
                  AND NOW() - c.arrived_at <= make_interval(mins => c.target_minutes),
    'is_overdue', NOW() - c.arrived_at > make_interval(mins => c.target_minutes)) ORDER BY c.arrived_at), '[]')
  FROM sd_crossdock_sessions c
  JOIN sd_destinations d ON d.id = c.destination_id
  JOIN sd_shipments s ON s.id = c.shipment_id
  JOIN sd_locations l ON l.id = c.location_id
  WHERE c.company_id = sd_company(p_ctx) AND c.completed_at IS NULL
$$ LANGUAGE sql STABLE;

DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY['sd_company_settings(uuid)', 'sd_settings_get(jsonb)', 'sd_settings_set(jsonb, jsonb)',
                           'sd_crossdock_arrive(jsonb, uuid, integer)', 'sd_crossdock_board(jsonb)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;
