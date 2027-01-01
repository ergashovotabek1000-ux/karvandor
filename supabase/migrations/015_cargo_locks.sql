-- ═══════════════════════════════════════════════════════════════
-- 015: Yuk e'lonlarida bir vaqtda bosilgan amallar (PR #4 tekshiruvidan)
--  * core_cargo_offer_accept avval taklifni qulfsiz o'qib, keyin so'rovni qulflardi: shu orada logistika
--    taklif narxini o'zgartirsa yoki qaytarib olsa, eski narx bilan buyurtma ochilishi mumkin edi.
--    Endi avval so'rov qulflanadi, keyin taklif qulf bilan qayta o'qiladi.
--  * core_cargo_target (taklif berish, qaytarib olish, qabul qilish, uzatish, kelishuv) so'rov qatorini
--    qulflaydi: qabul qilingan so'rovga eski taklif qayta "faol" bo'lib qolmaydi.
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION core_cargo_target(p_ctx JSONB, p_request UUID) RETURNS cargo_requests AS $$
DECLARE r cargo_requests;
BEGIN
  SELECT r2.* INTO r FROM cargo_requests r2
  JOIN cargo_request_targets t ON t.request_id = r2.id AND t.carrier_company_id = sd_company(p_ctx)
  WHERE r2.id = p_request
  FOR UPDATE OF r2;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Yuk so''rovi topilmadi'); END IF;
  RETURN r;
END $$ LANGUAGE plpgsql VOLATILE;

CREATE OR REPLACE FUNCTION core_cargo_offer_accept(p_ctx JSONB, p_offer UUID) RETURNS JSONB AS $$
DECLARE f cargo_offers; r cargo_requests; v_req UUID; v_user users; v_shipper TEXT; v_order UUID;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['cargo_owner']);
  SELECT request_id INTO v_req FROM cargo_offers WHERE id = p_offer;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Taklif topilmadi'); END IF;
  -- Avval so'rov qulflanadi (ikki marta bir vaqtda tanlansa ham bitta buyurtma), keyin taklif qulf bilan qayta o'qiladi
  SELECT * INTO r FROM cargo_requests WHERE id = v_req AND company_id = sd_company(p_ctx) FOR UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Taklif topilmadi'); END IF;
  SELECT * INTO f FROM cargo_offers WHERE id = p_offer AND request_id = r.id FOR UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Taklif topilmadi'); END IF;
  IF r.status = 'awarded' AND r.accepted_offer_id = f.id THEN RETURN core_cargo_request_json(r.id, true); END IF;
  IF r.status <> 'open' THEN PERFORM sd_err('SD409', 'So''rov ochiq emas: taklif allaqachon tanlangan yoki bekor qilingan'); END IF;
  IF f.status <> 'active' THEN PERFORM sd_err('SD409', 'Bu taklif endi amal qilmaydi'); END IF;
  IF NOT EXISTS (SELECT 1 FROM companies WHERE id = f.carrier_company_id AND is_active) THEN
    PERFORM sd_err('SD409', 'Logistika kompaniyasi faol emas');
  END IF;

  SELECT * INTO v_user FROM users WHERE id = sd_user(p_ctx);
  SELECT name INTO v_shipper FROM companies WHERE id = r.company_id;
  INSERT INTO orders(company_id, order_no, cargo_name, cargo_weight, car_type_needed, from_city, to_city,
                     from_address, to_address, customer_name, customer_phone, customer_company, price,
                     pickup_date, notes, status, cargo_request_id)
  VALUES (f.carrier_company_id, 'KRV-' || lpad(nextval('core_order_seq')::TEXT, 6, '0'),
          r.cargo_name, r.cargo_weight, r.car_type_needed, r.from_city, r.to_city, r.from_address, r.to_address,
          v_user.full_name, r.contact_phone, v_shipper, f.price_total, r.pickup_date,
          concat_ws(E'\n', 'Yuk so''rovi ' || r.request_no || ' (Karvandor orqali tanlangan taklif)', r.notes, f.vehicle_note),
          'pending', r.id)
  RETURNING id INTO v_order;

  UPDATE cargo_offers SET status = 'accepted', updated_at = NOW() WHERE id = f.id;
  UPDATE cargo_offers SET status = 'rejected', updated_at = NOW() WHERE request_id = r.id AND id <> f.id AND status = 'active';
  UPDATE cargo_requests SET status = 'awarded', accepted_offer_id = f.id, order_id = v_order, updated_at = NOW() WHERE id = r.id;

  PERFORM write_audit(p_ctx, 'cargo.offer.accept', 'cargo_request', r.id, jsonb_build_object('offer_id', f.id, 'order_id', v_order));
  -- Buyurtma tarixi logistika kompaniyasi nomidan boshlanadi (dispetcher panelida ko'rinadi)
  PERFORM write_audit(jsonb_build_object('company_id', f.carrier_company_id, 'user_id', sd_user(p_ctx), 'role', 'cargo_owner'),
                      'core.order.create', 'order', v_order, jsonb_build_object('to', 'pending', 'source', 'cargo_request', 'request_no', r.request_no));
  RETURN core_cargo_request_json(r.id, true);
END $$ LANGUAGE plpgsql;

DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname IN ('core_cargo_target', 'core_cargo_offer_accept')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;
