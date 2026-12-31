-- ═══════════════════════════════════════════════════════════════
-- 015: Xarita va jonli kuzatuv (Otabek 31-dekabr: A va B yo'nalishi)
--  * Buyurtma JSON'ida haydovchining oxirgi joylashuvi (faqat yuklanmoqda / yo'lda bo'lganda) —
--    dispetcher va rahbar xaritasida mashina haqiqiy joyida ko'rinadi.
--  * Reys izi (bosib o'tilgan yo'l): core_order_track (dispetcher, rahbar, haydovchi) va
--    core_cargo_track (yuk beruvchi, o'z yuki bo'yicha). Nuqtalar drv_positions jadvalidan:
--    Mini App (har 30 soniya) va Telegram jonli joylashuvi (haydovchi boti) yozadi.
-- Jadval o'zgarmaydi: faqat funksiyalar.
-- ═══════════════════════════════════════════════════════════════

-- Haydovchining reys davomidagi nuqtalari: reys boshlangan (yuklanmoqda/yo'lda) paytdan, ko'pi bilan 72 soat
-- va 1500 nuqta (ko'p bo'lsa teng oraliqda siyraklashtiriladi). Yetkazilgan reysda yetkazilgan paytgacha.
CREATE OR REPLACE FUNCTION core_track_points(p_order UUID) RETURNS JSONB AS $$
DECLARE o orders; v_from TIMESTAMPTZ; v_to TIMESTAMPTZ; v_n INT; v_step INT;
BEGIN
  SELECT * INTO o FROM orders WHERE id = p_order;
  IF NOT FOUND OR o.driver_id IS NULL OR o.status NOT IN ('loading','on_road','delivered') THEN RETURN '[]'; END IF;
  SELECT MIN(a.created_at) INTO v_from FROM audit_logs a
   WHERE a.entity = 'order' AND a.entity_id = o.id AND a.data->>'to' IN ('loading','on_road');
  IF o.status = 'delivered' THEN
    SELECT MAX(a.created_at) INTO v_to FROM audit_logs a
     WHERE a.entity = 'order' AND a.entity_id = o.id AND a.data->>'to' = 'delivered';
  END IF;
  v_to := COALESCE(v_to, NOW());
  v_from := GREATEST(COALESCE(v_from, v_to - INTERVAL '24 hours'), v_to - INTERVAL '72 hours');
  SELECT COUNT(*) INTO v_n FROM drv_positions WHERE driver_id = o.driver_id AND recorded_at BETWEEN v_from AND v_to;
  v_step := GREATEST(1, CEIL(v_n / 1500.0)::INT);
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object('lat', t.lat, 'lng', t.lng, 'at', t.recorded_at) ORDER BY t.recorded_at)
    FROM (SELECT p.lat, p.lng, p.recorded_at, row_number() OVER (ORDER BY p.recorded_at) AS rn, COUNT(*) OVER () AS total
            FROM drv_positions p WHERE p.driver_id = o.driver_id AND p.recorded_at BETWEEN v_from AND v_to) t
    WHERE (t.rn - 1) % v_step = 0 OR t.rn = t.total), '[]');
END $$ LANGUAGE plpgsql STABLE;

-- Dispetcher / rahbar / haydovchi: o'z korxonasi buyurtmasining izi (haydovchi faqat o'z reysini)
CREATE OR REPLACE FUNCTION core_order_track(p_ctx JSONB, p_id UUID) RETURNS JSONB AS $$
DECLARE o orders;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher','driver']);
  o := core_order_of(p_ctx, p_id);
  RETURN jsonb_build_object('order_no', o.order_no, 'status', o.status,
    'position', CASE WHEN o.driver_id IS NOT NULL AND o.status IN ('loading','on_road') THEN drv_last_position(o.driver_id) END,
    'points', core_track_points(o.id));
END $$ LANGUAGE plpgsql STABLE;

-- Yuk beruvchi: o'z yuk so'rovidan ochilgan reysning izi
CREATE OR REPLACE FUNCTION core_cargo_track(p_ctx JSONB, p_request UUID) RETURNS JSONB AS $$
DECLARE r cargo_requests; o orders;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['cargo_owner']);
  SELECT * INTO r FROM cargo_requests WHERE id = p_request AND company_id = sd_company(p_ctx);
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Yuk so''rovi topilmadi'); END IF;
  IF r.order_id IS NULL THEN RETURN jsonb_build_object('status', NULL, 'position', NULL, 'points', '[]'::jsonb); END IF;
  SELECT * INTO o FROM orders WHERE id = r.order_id;
  RETURN jsonb_build_object('order_no', o.order_no, 'status', o.status,
    'position', CASE WHEN o.driver_id IS NOT NULL AND o.status IN ('loading','on_road') THEN drv_last_position(o.driver_id) END,
    'points', core_track_points(o.id));
END $$ LANGUAGE plpgsql STABLE;

-- Buyurtma JSON'i (013 dagi bilan bir xil) + haydovchi joylashuvi faqat faol reysda
CREATE OR REPLACE FUNCTION core_order_json(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', o.id, 'order_no', o.order_no, 'company_id', o.company_id, 'status', o.status,
    'cargo_name', o.cargo_name, 'cargo_weight', o.cargo_weight, 'car_type_needed', o.car_type_needed,
    'from_city', o.from_city, 'to_city', o.to_city, 'from_address', o.from_address, 'to_address', o.to_address,
    'customer_name', o.customer_name, 'customer_phone', o.customer_phone, 'customer_company', o.customer_company,
    'price', o.price, 'currency', o.currency, 'pickup_date', o.pickup_date, 'delivery_date', o.delivery_date,
    'notes', o.notes, 'cancel_reason', o.cancel_reason, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'driver', CASE WHEN o.driver_id IS NOT NULL THEN jsonb_build_object('id', d.id, 'name', du.full_name, 'phone', du.phone,
      'position', CASE WHEN o.status IN ('loading','on_road') THEN drv_last_position(d.id) END) END,
    'vehicle', CASE WHEN o.vehicle_id IS NOT NULL THEN jsonb_build_object('id', v.id, 'plate_number', v.plate_number, 'type', v.type, 'model', v.model) END,
    'dispatcher', CASE WHEN o.dispatcher_id IS NOT NULL THEN jsonb_build_object('name', pu.full_name, 'phone', pu.phone) END)
  FROM orders o
  LEFT JOIN drivers d ON d.id = o.driver_id LEFT JOIN users du ON du.id = d.user_id
  LEFT JOIN vehicles v ON v.id = o.vehicle_id
  LEFT JOIN users pu ON pu.id = o.dispatcher_id
  WHERE o.id = p_id
$$ LANGUAGE sql STABLE;

DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname IN ('core_track_points', 'core_order_track', 'core_cargo_track', 'core_order_json')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;
