-- ============================================================
-- KARVANDOR — Migration 007: Smart Distribution demo vositalari
-- Faqat "DEMO" bilan belgilangan jo'natmalar uchun (notes 'DEMO...' bilan boshlanadi).
-- Backend bu funksiyalarni faqat SD_DEMO_TOOLS=true va NODE_ENV=development/test bo'lganda
-- chaqiradi (src/lib/env.js); production'da endpointlar o'chiq.
--   sd_demo_close      — faol demo jo'natmalarni yopadi: transportlar bo'shaydi, bazani tiklash shart emas
--   sd_demo_shift_time — demo cross-docking taymerini oldinga suradi (kechikishni sahnada ko'rsatish uchun)
-- Har ikkalasi audit va holatlar tarixiga yoziladi; hech narsa o'chirilmaydi.
-- ============================================================

CREATE OR REPLACE FUNCTION sd_is_demo(p_notes TEXT) RETURNS BOOLEAN AS $$
  SELECT COALESCE(p_notes LIKE 'DEMO%', false)
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION sd_demo_close(p_ctx JSONB, p_reason TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE
  v_company UUID := sd_company(p_ctx);
  v_reason TEXT := COALESCE(NULLIF(p_reason, ''), 'Demo yopildi');
  s sd_shipments; r RECORD; v_closed TEXT[] := '{}';
BEGIN
  PERFORM sd_require_manager(p_ctx);
  FOR s IN SELECT * FROM sd_shipments
           WHERE company_id = v_company AND sd_is_demo(notes) AND status NOT IN ('delivered','cancelled')
           ORDER BY created_at FOR UPDATE LOOP
    -- Reyslar
    FOR r IN SELECT * FROM sd_delivery_runs WHERE shipment_id = s.id AND status IN ('planned','loaded','out_for_delivery') LOOP
      UPDATE sd_delivery_runs SET status = 'cancelled' WHERE id = r.id;
      INSERT INTO sd_status_events(company_id, shipment_id, destination_id, delivery_run_id, entity, from_status, to_status, reason, actor_id)
      VALUES (s.company_id, s.id, r.destination_id, r.id, 'run', r.status, 'cancelled', v_reason, sd_user(p_ctx));
    END LOOP;
    -- Yetkazilmagan do'kon buyurtmalari
    FOR r IN SELECT * FROM sd_store_orders WHERE shipment_id = s.id AND status IN ('pending','assigned','loaded') LOOP
      UPDATE sd_store_orders SET status = 'cancelled', note = v_reason WHERE id = r.id;
      INSERT INTO sd_status_events(company_id, shipment_id, destination_id, delivery_run_id, entity, from_status, to_status, reason, actor_id)
      VALUES (s.company_id, s.id, r.destination_id, r.delivery_run_id, 'store_order', r.status, 'cancelled', v_reason, sd_user(p_ctx));
    END LOOP;
    -- Ochiq cross-docking sessiyalari panelda qolmasin
    UPDATE sd_crossdock_sessions SET status = 'completed', completed_at = NOW()
    WHERE shipment_id = s.id AND completed_at IS NULL;
    -- Yo'nalishlar va jo'natma
    FOR r IN SELECT * FROM sd_destinations WHERE shipment_id = s.id AND status NOT IN ('delivered','cancelled') LOOP
      UPDATE sd_destinations SET status = 'cancelled', status_reason = v_reason, updated_at = NOW() WHERE id = r.id;
      INSERT INTO sd_status_events(company_id, shipment_id, destination_id, entity, from_status, to_status, reason, actor_id)
      VALUES (s.company_id, s.id, r.id, 'destination', r.status, 'cancelled', v_reason, sd_user(p_ctx));
    END LOOP;
    UPDATE sd_shipments SET status = 'cancelled', status_reason = v_reason, cancelled_at = NOW(), updated_at = NOW() WHERE id = s.id;
    INSERT INTO sd_status_events(company_id, shipment_id, entity, from_status, to_status, reason, actor_id)
    VALUES (s.company_id, s.id, 'shipment', s.status, 'cancelled', v_reason, sd_user(p_ctx));
    v_closed := v_closed || s.shipment_no;
  END LOOP;
  IF array_length(v_closed, 1) > 0 THEN
    PERFORM write_audit(p_ctx, 'sd.demo.close', 'company', v_company, jsonb_build_object('shipments', to_jsonb(v_closed), 'reason', v_reason));
  END IF;
  RETURN jsonb_build_object('closed', to_jsonb(v_closed));
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION sd_demo_shift_time(p_ctx JSONB, p_shipment_id UUID, p_minutes INT) RETURNS JSONB AS $$
DECLARE s sd_shipments; v_count INT;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  SELECT * INTO s FROM sd_shipments WHERE id = p_shipment_id AND company_id = sd_company(p_ctx) FOR UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Jo''natma topilmadi'); END IF;
  IF NOT sd_is_demo(s.notes) THEN PERFORM sd_err('SD403', 'Vaqtni faqat DEMO jo''natmada surish mumkin'); END IF;
  IF p_minutes IS NULL OR p_minutes NOT BETWEEN 1 AND 240 THEN
    PERFORM sd_err('SD400', 'Daqiqa 1–240 oralig''ida bo''lishi kerak');
  END IF;
  UPDATE sd_crossdock_sessions SET arrived_at = arrived_at - make_interval(mins => p_minutes),
         unloading_at = unloading_at - make_interval(mins => p_minutes),
         verified_at = verified_at - make_interval(mins => p_minutes)
  WHERE shipment_id = s.id AND completed_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count = 0 THEN PERFORM sd_err('SD409', 'Bu jo''natmada ochiq cross-docking jarayoni yo''q'); END IF;
  PERFORM write_audit(p_ctx, 'sd.demo.time_shift', 'sd_shipment', s.id,
                      jsonb_build_object('minutes', p_minutes, 'sessions', v_count, 'simulation', true));
  RETURN sd_shipment_detail(s.id);
END $$ LANGUAGE plpgsql;

DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY['sd_is_demo(text)', 'sd_demo_close(jsonb, text)', 'sd_demo_shift_time(jsonb, uuid, integer)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;
