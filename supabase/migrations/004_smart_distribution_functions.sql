-- ============================================================
-- KARVANDOR — Migration 004: Smart Distribution (biznes qoidalari)
--
-- Nega Postgres funksiyalari?
--  * Har bir amal bitta tranzaksiyada: miqdor, holat, tarix va audit log
--    birga yoziladi yoki birga bekor bo'ladi.
--  * Jo'natma qatori FOR UPDATE bilan qulflanadi: bir vaqtda ikki marta
--    tasdiqlash (double-submit) imkonsiz.
--  * Backend (Express) supabase.rpc() orqali chaqiradi; company_id va rol
--    har doim JWT'dan olingan p_ctx'dan keladi, so'rov body'sidan emas.
--
-- p_ctx: {"company_id": uuid, "user_id": uuid, "role": text}
-- Xato kodlari (SQLSTATE): SD400 noto'g'ri ma'lumot, SD403 ruxsat yo'q,
--                          SD404 topilmadi, SD409 holat/takroriy tasdiqlash.
-- ============================================================

-- ─────────────────────────────────────────────
-- Yordamchilar
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_err(p_code TEXT, p_msg TEXT) RETURNS VOID AS $$
BEGIN
  RAISE EXCEPTION '%', p_msg USING ERRCODE = p_code;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION sd_company(p_ctx JSONB) RETURNS UUID AS $$
DECLARE v UUID := NULLIF(p_ctx->>'company_id', '')::UUID;
BEGIN
  IF v IS NULL THEN PERFORM sd_err('SD403', 'Foydalanuvchi kompaniyaga biriktirilmagan'); END IF;
  RETURN v;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION sd_user(p_ctx JSONB) RETURNS UUID AS $$
  SELECT NULLIF(p_ctx->>'user_id', '')::UUID
$$ LANGUAGE sql;

-- Jo'natmani boshqaruvchi rollar (ishlab chiqaruvchi kompaniyasida)
CREATE OR REPLACE FUNCTION sd_require_manager(p_ctx JSONB) RETURNS VOID AS $$
BEGIN
  IF NOT (p_ctx->>'role' = ANY (ARRAY['dispatcher','director','superadmin'])) THEN
    PERFORM sd_err('SD403', 'Bu amal uchun ruxsat yo''q (dispetcher yoki rahbar kerak)');
  END IF;
END $$ LANGUAGE plpgsql;

-- Musbat (yoki manfiy bo'lmagan) butun sonni JSON'dan o'qish
CREATE OR REPLACE FUNCTION sd_int(p_val TEXT, p_field TEXT, p_min INT DEFAULT 1) RETURNS INT AS $$
DECLARE v INT;
BEGIN
  IF p_val IS NULL OR p_val !~ '^\s*\d{1,9}\s*$' THEN
    PERFORM sd_err('SD400', format('%s butun son bo''lishi kerak', p_field));
  END IF;
  v := trim(p_val)::INT;
  IF v < p_min THEN
    PERFORM sd_err('SD400', format('%s kamida %s bo''lishi kerak', p_field, p_min));
  END IF;
  RETURN v;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION sd_next_no(p_company UUID, p_kind TEXT) RETURNS INT AS $$
  INSERT INTO sd_counters(company_id, kind, last_value) VALUES (p_company, p_kind, 1)
  ON CONFLICT (company_id, kind) DO UPDATE SET last_value = sd_counters.last_value + 1
  RETURNING last_value
$$ LANGUAGE sql;

CREATE OR REPLACE FUNCTION sd_driver_of_user(p_ctx JSONB) RETURNS UUID AS $$
  SELECT id FROM drivers WHERE user_id = sd_user(p_ctx) LIMIT 1
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION sd_is_partner(p_owner UUID, p_partner UUID) RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM sd_partners
                 WHERE company_id = p_owner AND partner_company_id = p_partner AND status = 'approved')
$$ LANGUAGE sql STABLE;

-- ─────────────────────────────────────────────
-- Holat mashinasi
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_rank(p_status TEXT) RETURNS INT AS $$
  SELECT CASE p_status
    WHEN 'created' THEN 0 WHEN 'planned' THEN 1 WHEN 'dispatched' THEN 2 WHEN 'in_transit' THEN 3
    WHEN 'arrived_at_crossdock' THEN 4 WHEN 'unloading' THEN 5 WHEN 'transferred' THEN 6
    WHEN 'out_for_delivery' THEN 7 WHEN 'delivered' THEN 8 END
$$ LANGUAGE sql IMMUTABLE;

-- Delayed holati ishni to'xtatmaydi: amallar avvalgi holatdan davom etadi.
-- Exception esa to'xtatadi (dispetcher hal qilishi kerak).
CREATE OR REPLACE FUNCTION sd_effective(p_status TEXT, p_prev TEXT) RETURNS TEXT AS $$
  SELECT CASE WHEN p_status = 'delayed' THEN p_prev ELSE p_status END
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION sd_transition_ok(p_from TEXT, p_to TEXT, p_prev TEXT) RETURNS BOOLEAN AS $$
DECLARE eff TEXT := sd_effective(p_from, p_prev);
BEGIN
  IF p_from IN ('delivered','cancelled') THEN RETURN false; END IF;
  IF p_to = 'cancelled' THEN RETURN true; END IF;
  IF p_to = 'delayed' THEN RETURN p_from NOT IN ('delayed','exception') AND sd_rank(p_from) BETWEEN 1 AND 7; END IF;
  IF p_to = 'exception' THEN RETURN p_from <> 'exception'; END IF;
  IF p_from = 'exception' THEN RETURN p_to = p_prev; END IF;        -- hal qilindi -> avvalgi holat
  IF p_from = 'delayed' AND p_to = p_prev THEN RETURN true; END IF; -- kechikish tugadi
  RETURN sd_rank(p_to) = sd_rank(eff) + 1;
END $$ LANGUAGE plpgsql IMMUTABLE;

-- Yo'nalish holatini o'zgartirish + tarixga yozish
CREATE OR REPLACE FUNCTION sd_set_dest_status(p_ctx JSONB, p_dest_id UUID, p_to TEXT, p_reason TEXT DEFAULT NULL)
RETURNS VOID AS $$
DECLARE d sd_destinations;
BEGIN
  SELECT * INTO d FROM sd_destinations WHERE id = p_dest_id FOR UPDATE;
  IF d.status = p_to THEN RETURN; END IF;
  IF NOT sd_transition_ok(d.status, p_to, d.previous_status) THEN
    PERFORM sd_err('SD409', format('%s yo''nalishi: holat o''tishi mumkin emas (%s -> %s)', d.city, d.status, p_to));
  END IF;
  UPDATE sd_destinations SET
    status = p_to,
    previous_status = CASE
      WHEN p_to IN ('delayed','exception') THEN sd_effective(d.status, d.previous_status)
      ELSE NULL END,
    status_reason = CASE WHEN p_to IN ('delayed','exception','cancelled') THEN p_reason ELSE NULL END,
    delivered_at = CASE WHEN p_to = 'delivered' THEN NOW() ELSE delivered_at END
  WHERE id = p_dest_id;
  INSERT INTO sd_status_events(company_id, shipment_id, destination_id, entity, from_status, to_status, reason, actor_id)
  VALUES (d.company_id, d.shipment_id, d.id, 'destination', d.status, p_to, p_reason, sd_user(p_ctx));
END $$ LANGUAGE plpgsql;

-- Jo'natma holati yo'nalishlar holatidan avtomatik hisoblanadi
CREATE OR REPLACE FUNCTION sd_refresh_shipment(p_ctx JSONB, p_shipment_id UUID) RETURNS VOID AS $$
DECLARE
  s sd_shipments;
  v_new TEXT;
  v_reason TEXT;
BEGIN
  SELECT * INTO s FROM sd_shipments WHERE id = p_shipment_id;
  IF s.status = 'cancelled' THEN RETURN; END IF;

  IF NOT EXISTS (SELECT 1 FROM sd_destinations WHERE shipment_id = s.id AND status <> 'cancelled') THEN
    v_new := CASE WHEN EXISTS (SELECT 1 FROM sd_destinations WHERE shipment_id = s.id) THEN 'cancelled' ELSE s.status END;
  ELSIF EXISTS (SELECT 1 FROM sd_destinations WHERE shipment_id = s.id AND status = 'exception') THEN
    v_new := 'exception';
    SELECT status_reason INTO v_reason FROM sd_destinations WHERE shipment_id = s.id AND status = 'exception' LIMIT 1;
  ELSIF EXISTS (SELECT 1 FROM sd_destinations WHERE shipment_id = s.id AND status = 'delayed') THEN
    v_new := 'delayed';
    SELECT status_reason INTO v_reason FROM sd_destinations WHERE shipment_id = s.id AND status = 'delayed' LIMIT 1;
  ELSE
    SELECT status INTO v_new FROM sd_destinations
    WHERE shipment_id = s.id AND status <> 'cancelled' ORDER BY sd_rank(status) ASC LIMIT 1;
  END IF;

  IF v_new IS DISTINCT FROM s.status THEN
    UPDATE sd_shipments SET
      status = v_new,
      status_reason = v_reason,
      delivered_at = CASE WHEN v_new = 'delivered' THEN NOW() ELSE delivered_at END,
      cancelled_at = CASE WHEN v_new = 'cancelled' THEN NOW() ELSE cancelled_at END
    WHERE id = s.id;
    INSERT INTO sd_status_events(company_id, shipment_id, entity, from_status, to_status, reason, actor_id)
    VALUES (s.company_id, s.id, 'shipment', s.status, v_new, v_reason, sd_user(p_ctx));
  END IF;
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Qulflash va kirish huquqi
-- ─────────────────────────────────────────────

-- Faqat egasi (ishlab chiqaruvchi) uchun
CREATE OR REPLACE FUNCTION sd_lock_shipment(p_ctx JSONB, p_id UUID) RETURNS sd_shipments AS $$
DECLARE s sd_shipments;
BEGIN
  SELECT * INTO s FROM sd_shipments WHERE id = p_id AND company_id = sd_company(p_ctx) FOR UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Jo''natma topilmadi'); END IF;
  RETURN s;
END $$ LANGUAGE plpgsql;

-- Egasi, line-haul tashuvchi hamkor yoki line-haul haydovchisi uchun
CREATE OR REPLACE FUNCTION sd_lock_shipment_linehaul(p_ctx JSONB, p_id UUID) RETURNS sd_shipments AS $$
DECLARE s sd_shipments; v_company UUID := sd_company(p_ctx); v_role TEXT := p_ctx->>'role';
BEGIN
  SELECT * INTO s FROM sd_shipments WHERE id = p_id FOR UPDATE;
  IF FOUND AND (
       (s.company_id = v_company AND v_role IN ('dispatcher','director','superadmin'))
    OR (s.carrier_company_id = v_company AND s.company_id <> v_company
        AND v_role IN ('dispatcher','director','logcompany') AND sd_is_partner(s.company_id, v_company))
    OR (v_role = 'driver' AND s.driver_id IS NOT NULL AND s.driver_id = sd_driver_of_user(p_ctx))
  ) THEN
    RETURN s;
  END IF;
  PERFORM sd_err('SD404', 'Jo''natma topilmadi');
END $$ LANGUAGE plpgsql;

-- Mahalliy reys: egasi, reys tashuvchisi (hamkor) yoki reys haydovchisi
CREATE OR REPLACE FUNCTION sd_lock_run(p_ctx JSONB, p_run_id UUID, p_owner_only BOOLEAN DEFAULT false)
RETURNS sd_delivery_runs AS $$
DECLARE r sd_delivery_runs; s sd_shipments; v_company UUID := sd_company(p_ctx); v_role TEXT := p_ctx->>'role';
BEGIN
  SELECT * INTO r FROM sd_delivery_runs WHERE id = p_run_id;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Reys topilmadi'); END IF;
  -- Avval jo'natmani qulflaymiz (barcha amallar uchun yagona tartib)
  SELECT * INTO s FROM sd_shipments WHERE id = r.shipment_id FOR UPDATE;
  SELECT * INTO r FROM sd_delivery_runs WHERE id = p_run_id FOR UPDATE;
  IF (r.company_id = v_company AND v_role IN ('dispatcher','director','superadmin'))
     OR (NOT p_owner_only AND r.carrier_company_id = v_company AND r.company_id <> v_company
         AND v_role IN ('dispatcher','director','logcompany') AND sd_is_partner(r.company_id, v_company))
     OR (NOT p_owner_only AND v_role = 'driver' AND r.driver_id IS NOT NULL AND r.driver_id = sd_driver_of_user(p_ctx))
  THEN
    RETURN r;
  END IF;
  PERFORM sd_err('SD404', 'Reys topilmadi');
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION sd_lock_destination(p_ctx JSONB, p_dest_id UUID) RETURNS sd_destinations AS $$
DECLARE d sd_destinations;
BEGIN
  SELECT * INTO d FROM sd_destinations WHERE id = p_dest_id AND company_id = sd_company(p_ctx);
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Yo''nalish topilmadi'); END IF;
  PERFORM sd_lock_shipment(p_ctx, d.shipment_id);
  SELECT * INTO d FROM sd_destinations WHERE id = p_dest_id FOR UPDATE;
  RETURN d;
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Transport tekshiruvi (Vehicle Assignment)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_check_vehicle(
  p_company UUID, p_vehicle_id UUID, p_needed_kg NUMERIC,
  p_exclude_shipment UUID DEFAULT NULL, p_exclude_run UUID DEFAULT NULL
) RETURNS vehicles AS $$
DECLARE v vehicles;
BEGIN
  SELECT * INTO v FROM vehicles WHERE id = p_vehicle_id;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Transport topilmadi'); END IF;
  IF v.company_id IS DISTINCT FROM p_company AND NOT sd_is_partner(p_company, v.company_id) THEN
    PERFORM sd_err('SD403', 'Transport kompaniyangizga yoki tasdiqlangan logistika hamkoriga tegishli emas');
  END IF;
  IF NOT v.is_approved THEN
    PERFORM sd_err('SD400', format('%s transporti tasdiqlanmagan', v.plate_number));
  END IF;
  IF v.status IN ('maintenance','inactive') THEN
    PERFORM sd_err('SD409', format('%s transporti ishlatib bo''lmaydi (%s)', v.plate_number, v.status));
  END IF;
  IF v.driver_id IS NULL THEN
    PERFORM sd_err('SD400', format('%s transportiga haydovchi biriktirilmagan', v.plate_number));
  END IF;
  IF v.capacity_tons IS NULL OR v.capacity_tons * 1000 < p_needed_kg THEN
    PERFORM sd_err('SD400', format('Sig''im yetarli emas: %s kg kerak, %s transporti sig''imi %s kg',
      round(p_needed_kg), v.plate_number, COALESCE(round(v.capacity_tons * 1000), 0)));
  END IF;
  -- Band emasligini tekshirish: faol line-haul (hali hamma joyda tushirilmagan) yoki faol reys
  IF EXISTS (
    SELECT 1 FROM sd_shipments s
    WHERE s.vehicle_id = v.id AND s.id IS DISTINCT FROM p_exclude_shipment
      AND s.status NOT IN ('delivered','cancelled')
      AND EXISTS (SELECT 1 FROM sd_destinations d
                  LEFT JOIN sd_crossdock_sessions c ON c.destination_id = d.id
                  WHERE d.shipment_id = s.id AND d.status <> 'cancelled'
                    AND (c.id IS NULL OR c.verified_at IS NULL))
  ) OR EXISTS (
    SELECT 1 FROM sd_delivery_runs r
    WHERE r.vehicle_id = v.id AND r.id IS DISTINCT FROM p_exclude_run
      AND r.status IN ('planned','loaded','out_for_delivery')
  ) THEN
    PERFORM sd_err('SD409', format('%s transporti boshqa topshiriqda band', v.plate_number));
  END IF;
  RETURN v;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION sd_vehicle_json(p_vehicle_id UUID) RETURNS JSONB AS $$
  SELECT CASE WHEN v.id IS NULL THEN NULL ELSE jsonb_build_object(
    'id', v.id, 'plate_number', v.plate_number, 'type', v.type, 'model', v.model,
    'capacity_kg', round(v.capacity_tons * 1000), 'is_approved', v.is_approved,
    'company_id', v.company_id, 'company_name', c.name,
    'driver', CASE WHEN dr.id IS NULL THEN NULL ELSE
      jsonb_build_object('id', dr.id, 'full_name', u.full_name, 'phone', u.phone) END
  ) END
  FROM (SELECT p_vehicle_id AS id) x
  LEFT JOIN vehicles v ON v.id = x.id
  LEFT JOIN companies c ON c.id = v.company_id
  LEFT JOIN drivers dr ON dr.id = v.driver_id
  LEFT JOIN users u ON u.id = dr.user_id
$$ LANGUAGE sql STABLE;

-- ─────────────────────────────────────────────
-- Load Allocation: miqdorlarni hisoblash va ogohlantirishlar
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_allocation(p_shipment_id UUID) RETURNS JSONB AS $$
DECLARE
  s sd_shipments;
  v_unit TEXT;
  v_alloc INT;
  v_warn JSONB := '[]';
  v_dests JSONB;
  v_balanced BOOLEAN;
  r RECORD;
BEGIN
  SELECT * INTO s FROM sd_shipments WHERE id = p_shipment_id;
  SELECT unit INTO v_unit FROM sd_products WHERE id = s.product_id;
  SELECT COALESCE(SUM(planned_qty), 0) INTO v_alloc
    FROM sd_destinations WHERE shipment_id = s.id AND status <> 'cancelled';

  IF NOT EXISTS (SELECT 1 FROM sd_destinations WHERE shipment_id = s.id AND status <> 'cancelled') THEN
    v_warn := v_warn || to_jsonb('Yakuniy manzil qo''shilmagan'::TEXT);
  ELSIF v_alloc > s.total_qty THEN
    v_warn := v_warn || to_jsonb(format('Ortiqcha yuk: manzillarga %s %s ko''p ajratilgan (%s > %s)',
                                        v_alloc - s.total_qty, v_unit, v_alloc, s.total_qty));
  ELSIF v_alloc < s.total_qty THEN
    v_warn := v_warn || to_jsonb(format('Yetishmovchilik: %s %s hech qaysi manzilga ajratilmagan',
                                        s.total_qty - v_alloc, v_unit));
  END IF;

  FOR r IN
    SELECT d.city, d.planned_qty,
           COALESCE((SELECT SUM(o.qty) FROM sd_store_orders o
                     WHERE o.destination_id = d.id AND o.status <> 'cancelled'), 0)::INT AS store_qty
    FROM sd_destinations d WHERE d.shipment_id = s.id AND d.status <> 'cancelled' ORDER BY d.seq
  LOOP
    IF r.store_qty > r.planned_qty THEN
      v_warn := v_warn || to_jsonb(format('%s: do''kon buyurtmalari %s %s ortiqcha (%s > %s)',
                                          r.city, r.store_qty - r.planned_qty, v_unit, r.store_qty, r.planned_qty));
    ELSIF r.store_qty < r.planned_qty THEN
      v_warn := v_warn || to_jsonb(format('%s: %s %s hali do''konlarga biriktirilmagan',
                                          r.city, r.planned_qty - r.store_qty, v_unit));
    END IF;
  END LOOP;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'destination_id', d.id, 'city', d.city, 'planned_qty', d.planned_qty,
           'store_allocated_qty', x.store_qty,
           'store_remaining_qty', d.planned_qty - x.store_qty,
           'is_balanced', d.planned_qty = x.store_qty) ORDER BY d.seq), '[]')
    INTO v_dests
    FROM sd_destinations d
    CROSS JOIN LATERAL (SELECT COALESCE(SUM(o.qty), 0)::INT AS store_qty FROM sd_store_orders o
                        WHERE o.destination_id = d.id AND o.status <> 'cancelled') x
    WHERE d.shipment_id = s.id AND d.status <> 'cancelled';

  v_balanced := jsonb_array_length(v_warn) = 0;
  RETURN jsonb_build_object(
    'total_qty', s.total_qty, 'unit', v_unit,
    'allocated_qty', v_alloc, 'remaining_qty', s.total_qty - v_alloc,
    'is_balanced', v_balanced, 'warnings', v_warn, 'destinations', v_dests);
END $$ LANGUAGE plpgsql STABLE;

-- ─────────────────────────────────────────────
-- O'qish: jo'natma tafsilotlari
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_shipment_detail(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'shipment', to_jsonb(s) || jsonb_build_object(
        'product', (SELECT to_jsonb(p) FROM sd_products p WHERE p.id = s.product_id),
        'origin',  (SELECT to_jsonb(l) FROM sd_locations l WHERE l.id = s.origin_location_id),
        'vehicle', sd_vehicle_json(s.vehicle_id),
        'total_weight_kg', s.total_qty * (SELECT unit_weight_kg FROM sd_products WHERE id = s.product_id)),
    'allocation', sd_allocation(s.id),
    'destinations', COALESCE((
      SELECT jsonb_agg(to_jsonb(d) || jsonb_build_object(
        'crossdock', (SELECT to_jsonb(l) FROM sd_locations l WHERE l.id = d.crossdock_location_id),
        'session', (SELECT to_jsonb(c) || jsonb_build_object(
              'remaining_qty', COALESCE(c.received_qty, 0) - c.transferred_qty,
              'elapsed_minutes', floor(extract(epoch FROM (COALESCE(c.completed_at, NOW()) - c.arrived_at)) / 60),
              'is_overdue', COALESCE(c.completed_at, NOW()) - c.arrived_at > make_interval(mins => c.target_minutes))
            FROM sd_crossdock_sessions c WHERE c.destination_id = d.id),
        'store_orders', COALESCE((
          SELECT jsonb_agg(to_jsonb(o) || jsonb_build_object(
                   'shop', (SELECT jsonb_build_object('id', l.id, 'name', l.name, 'address', l.address,
                                                      'contact_name', l.contact_name, 'contact_phone', l.contact_phone)
                            FROM sd_locations l WHERE l.id = o.shop_location_id),
                   'remaining_qty', CASE WHEN o.status IN ('delivered','partial','failed','cancelled') THEN 0
                                         ELSE o.qty - o.delivered_qty END)
                 ORDER BY o.delivery_run_id NULLS LAST, o.run_seq, o.created_at)
          FROM sd_store_orders o WHERE o.destination_id = d.id), '[]'),
        'runs', COALESCE((
          SELECT jsonb_agg(to_jsonb(r) || jsonb_build_object('vehicle', sd_vehicle_json(r.vehicle_id)) ORDER BY r.run_no)
          FROM sd_delivery_runs r WHERE r.destination_id = d.id), '[]'),
        'delivered_qty', COALESCE((SELECT SUM(o.delivered_qty) FROM sd_store_orders o WHERE o.destination_id = d.id), 0)
      ) ORDER BY d.seq)
      FROM sd_destinations d WHERE d.shipment_id = s.id), '[]'),
    'transfers', COALESCE((
      SELECT jsonb_agg(to_jsonb(t) || jsonb_build_object('confirmed_by_name', u.full_name) ORDER BY t.confirmed_at)
      FROM sd_transfers t LEFT JOIN users u ON u.id = t.confirmed_by WHERE t.shipment_id = s.id), '[]'),
    'events', COALESCE((
      SELECT jsonb_agg(to_jsonb(e) ORDER BY e.id) FROM sd_status_events e WHERE e.shipment_id = s.id), '[]')
  )
  FROM sd_shipments s WHERE s.id = p_id
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION sd_get_shipment(p_ctx JSONB, p_shipment_id UUID) RETURNS JSONB AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM sd_shipments WHERE id = p_shipment_id AND company_id = sd_company(p_ctx)) THEN
    PERFORM sd_err('SD404', 'Jo''natma topilmadi');
  END IF;
  RETURN sd_shipment_detail(p_shipment_id);
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION sd_list_shipments(p_ctx JSONB, p_limit INT DEFAULT 50) RETURNS JSONB AS $$
  SELECT COALESCE(jsonb_agg(x ORDER BY x->>'created_at' DESC), '[]') FROM (
    SELECT jsonb_build_object(
      'id', s.id, 'shipment_no', s.shipment_no, 'status', s.status, 'status_reason', s.status_reason,
      'total_qty', s.total_qty, 'unit', p.unit, 'product_name', p.name, 'origin_city', o.city,
      'created_at', s.created_at, 'vehicle', sd_vehicle_json(s.vehicle_id), 'notes', s.notes,
      'delivered_qty', (SELECT COALESCE(SUM(o2.delivered_qty), 0) FROM sd_store_orders o2 WHERE o2.shipment_id = s.id),
      'is_balanced', (sd_allocation(s.id)->>'is_balanced')::BOOLEAN,
      'destinations', (SELECT jsonb_agg(jsonb_build_object('city', d.city, 'planned_qty', d.planned_qty, 'status', d.status) ORDER BY d.seq)
                       FROM sd_destinations d WHERE d.shipment_id = s.id),
      'has_overdue_crossdock', EXISTS (SELECT 1 FROM sd_crossdock_sessions c WHERE c.shipment_id = s.id
                       AND c.completed_at IS NULL AND NOW() - c.arrived_at > make_interval(mins => c.target_minutes))
    ) AS x
    FROM sd_shipments s
    JOIN sd_products p ON p.id = s.product_id
    JOIN sd_locations o ON o.id = s.origin_location_id
    WHERE s.company_id = sd_company(p_ctx)
    ORDER BY s.created_at DESC
    LIMIT LEAST(GREATEST(p_limit, 1), 200)
  ) q
$$ LANGUAGE sql STABLE;

-- Ma'lumotnomalar: mahsulotlar, joylar, hamkorlar, ishlatish mumkin bo'lgan transportlar
CREATE OR REPLACE FUNCTION sd_master_data(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE v_company UUID := sd_company(p_ctx);
BEGIN
  RETURN jsonb_build_object(
    'products', COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.name) FROM sd_products p
                          WHERE p.company_id = v_company AND p.is_active), '[]'),
    'locations', COALESCE((SELECT jsonb_agg(to_jsonb(l) ORDER BY l.type, l.city, l.name) FROM sd_locations l
                           WHERE l.company_id = v_company AND l.is_active), '[]'),
    'partners', COALESCE((SELECT jsonb_agg(to_jsonb(pt) || jsonb_build_object('partner_name', c.name))
                          FROM sd_partners pt JOIN companies c ON c.id = pt.partner_company_id
                          WHERE pt.company_id = v_company), '[]'),
    'vehicles', COALESCE((SELECT jsonb_agg(sd_vehicle_json(v.id) || jsonb_build_object(
                             'own', v.company_id = v_company, 'status', v.status) ORDER BY v.capacity_tons DESC NULLS LAST)
                          FROM vehicles v
                          WHERE v.is_approved AND (v.company_id = v_company OR sd_is_partner(v_company, v.company_id))), '[]')
  );
END $$ LANGUAGE plpgsql STABLE;

-- ─────────────────────────────────────────────
-- Ma'lumotnomalarni yaratish
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_create_product(p_ctx JSONB, p_data JSONB) RETURNS JSONB AS $$
DECLARE p sd_products;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  IF COALESCE(trim(p_data->>'name'), '') = '' THEN PERFORM sd_err('SD400', 'Mahsulot nomi kerak'); END IF;
  IF COALESCE((p_data->>'unit_weight_kg')::NUMERIC, 0) <= 0 THEN
    PERFORM sd_err('SD400', 'Birlik og''irligi (kg) musbat bo''lishi kerak');
  END IF;
  INSERT INTO sd_products(company_id, name, unit, unit_weight_kg)
  VALUES (sd_company(p_ctx), trim(p_data->>'name'), COALESCE(NULLIF(trim(p_data->>'unit'), ''), 'qop'),
          (p_data->>'unit_weight_kg')::NUMERIC)
  RETURNING * INTO p;
  PERFORM write_audit(p_ctx, 'sd.product.create', 'sd_product', p.id, to_jsonb(p));
  RETURN to_jsonb(p);
EXCEPTION WHEN unique_violation THEN
  PERFORM sd_err('SD409', 'Bu nomdagi mahsulot allaqachon mavjud');
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION sd_create_location(p_ctx JSONB, p_data JSONB) RETURNS JSONB AS $$
DECLARE l sd_locations;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  IF NOT (p_data->>'type' = ANY (ARRAY['plant','cross_dock','shop'])) THEN
    PERFORM sd_err('SD400', 'Joy turi: plant, cross_dock yoki shop');
  END IF;
  IF COALESCE(trim(p_data->>'name'), '') = '' OR COALESCE(trim(p_data->>'city'), '') = '' THEN
    PERFORM sd_err('SD400', 'Joy nomi va shahar kerak');
  END IF;
  INSERT INTO sd_locations(company_id, type, name, city, address, contact_name, contact_phone, lat, lng)
  VALUES (sd_company(p_ctx), p_data->>'type', trim(p_data->>'name'), trim(p_data->>'city'),
          p_data->>'address', p_data->>'contact_name', p_data->>'contact_phone',
          (p_data->>'lat')::NUMERIC, (p_data->>'lng')::NUMERIC)
  RETURNING * INTO l;
  PERFORM write_audit(p_ctx, 'sd.location.create', 'sd_location', l.id, to_jsonb(l));
  RETURN to_jsonb(l);
END $$ LANGUAGE plpgsql;

-- Logistika hamkorini tasdiqlash / bekor qilish
CREATE OR REPLACE FUNCTION sd_set_partner(p_ctx JSONB, p_partner_company_id UUID, p_status TEXT) RETURNS JSONB AS $$
DECLARE pt sd_partners; v_company UUID := sd_company(p_ctx);
BEGIN
  IF p_ctx->>'role' NOT IN ('director','superadmin') THEN
    PERFORM sd_err('SD403', 'Hamkorni faqat kompaniya rahbari tasdiqlaydi');
  END IF;
  IF p_status NOT IN ('approved','revoked') THEN PERFORM sd_err('SD400', 'Holat: approved yoki revoked'); END IF;
  IF NOT EXISTS (SELECT 1 FROM companies WHERE id = p_partner_company_id) THEN
    PERFORM sd_err('SD404', 'Hamkor kompaniya topilmadi');
  END IF;
  IF p_partner_company_id = v_company THEN PERFORM sd_err('SD400', 'O''z kompaniyangizni hamkor qilib bo''lmaydi'); END IF;
  INSERT INTO sd_partners(company_id, partner_company_id, status, approved_at, approved_by)
  VALUES (v_company, p_partner_company_id, p_status,
          CASE WHEN p_status = 'approved' THEN NOW() END, sd_user(p_ctx))
  ON CONFLICT (company_id, partner_company_id) DO UPDATE
    SET status = EXCLUDED.status, approved_at = EXCLUDED.approved_at, approved_by = EXCLUDED.approved_by
  RETURNING * INTO pt;
  PERFORM write_audit(p_ctx, 'sd.partner.' || p_status, 'sd_partner', pt.id, to_jsonb(pt));
  RETURN to_jsonb(pt);
END $$ LANGUAGE plpgsql;

-- Kompaniya o'z transportini Smart Distribution uchun tasdiqlaydi
CREATE OR REPLACE FUNCTION sd_approve_vehicle(p_ctx JSONB, p_vehicle_id UUID, p_approved BOOLEAN) RETURNS JSONB AS $$
DECLARE v vehicles;
BEGIN
  IF p_ctx->>'role' NOT IN ('director','dispatcher','logcompany','superadmin') THEN
    PERFORM sd_err('SD403', 'Bu amal uchun ruxsat yo''q');
  END IF;
  UPDATE vehicles SET is_approved = p_approved
  WHERE id = p_vehicle_id AND company_id = sd_company(p_ctx) RETURNING * INTO v;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Transport topilmadi'); END IF;
  PERFORM write_audit(p_ctx, CASE WHEN p_approved THEN 'sd.vehicle.approve' ELSE 'sd.vehicle.unapprove' END,
                      'vehicle', v.id, jsonb_build_object('plate_number', v.plate_number));
  RETURN sd_vehicle_json(v.id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- 1. Shipment Management
-- ─────────────────────────────────────────────

-- Yo'nalishlarni (yakuniy manzillar) yozish: faqat 'created' holatida
CREATE OR REPLACE FUNCTION sd_apply_destinations(p_ctx JSONB, p_shipment_id UUID, p_dests JSONB) RETURNS VOID AS $$
DECLARE
  v_company UUID := sd_company(p_ctx);
  e JSONB; i INT := 0; v_qty INT; v_loc sd_locations;
  v_keep UUID[] := '{}';
BEGIN
  IF jsonb_typeof(p_dests) IS DISTINCT FROM 'array' THEN
    PERFORM sd_err('SD400', 'destinations massiv bo''lishi kerak');
  END IF;
  -- Vaqtincha seq'ni siljitamiz (unique(shipment_id, seq) to'qnashmasligi uchun)
  UPDATE sd_destinations SET seq = seq + 1000 WHERE shipment_id = p_shipment_id;

  FOR e IN SELECT * FROM jsonb_array_elements(p_dests) LOOP
    i := i + 1;
    v_qty := sd_int(e->>'planned_qty', format('%s-manzil miqdori', i));
    SELECT * INTO v_loc FROM sd_locations
      WHERE id = NULLIF(e->>'crossdock_location_id', '')::UUID AND company_id = v_company AND type = 'cross_dock';
    IF NOT FOUND THEN PERFORM sd_err('SD400', format('%s-manzil: cross-docking nuqtasi topilmadi', i)); END IF;
    IF v_loc.id = ANY (v_keep) THEN
      PERFORM sd_err('SD400', format('%s cross-docking nuqtasi ikki marta tanlangan', v_loc.name));
    END IF;
    v_keep := v_keep || v_loc.id;

    INSERT INTO sd_destinations(company_id, shipment_id, seq, city, crossdock_location_id, planned_qty)
    VALUES (v_company, p_shipment_id, i, COALESCE(NULLIF(trim(e->>'city'), ''), v_loc.city), v_loc.id, v_qty)
    ON CONFLICT (shipment_id, crossdock_location_id) DO UPDATE
      SET seq = EXCLUDED.seq, city = EXCLUDED.city, planned_qty = EXCLUDED.planned_qty;
  END LOOP;

  DELETE FROM sd_destinations WHERE shipment_id = p_shipment_id AND NOT (crossdock_location_id = ANY (v_keep));
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION sd_create_shipment(p_ctx JSONB, p_data JSONB) RETURNS JSONB AS $$
DECLARE
  v_company UUID := sd_company(p_ctx);
  s sd_shipments; v_qty INT; v_no INT;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  v_qty := sd_int(p_data->>'total_qty', 'Umumiy miqdor');
  IF NOT EXISTS (SELECT 1 FROM sd_products WHERE id = NULLIF(p_data->>'product_id', '')::UUID
                 AND company_id = v_company AND is_active) THEN
    PERFORM sd_err('SD400', 'Mahsulot topilmadi');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM sd_locations WHERE id = NULLIF(p_data->>'origin_location_id', '')::UUID
                 AND company_id = v_company AND type = 'plant') THEN
    PERFORM sd_err('SD400', 'Jo''natish joyi (zavod) topilmadi');
  END IF;

  v_no := sd_next_no(v_company, 'shipment');
  INSERT INTO sd_shipments(company_id, shipment_no, product_id, total_qty, origin_location_id,
                           planned_departure_at, notes, created_by)
  VALUES (v_company, 'SD-' || lpad(v_no::TEXT, 6, '0'), (p_data->>'product_id')::UUID, v_qty,
          (p_data->>'origin_location_id')::UUID, NULLIF(p_data->>'planned_departure_at', '')::TIMESTAMPTZ,
          p_data->>'notes', sd_user(p_ctx))
  RETURNING * INTO s;

  INSERT INTO sd_status_events(company_id, shipment_id, entity, to_status, actor_id)
  VALUES (v_company, s.id, 'shipment', 'created', sd_user(p_ctx));

  IF p_data ? 'destinations' THEN
    PERFORM sd_apply_destinations(p_ctx, s.id, p_data->'destinations');
  END IF;

  PERFORM write_audit(p_ctx, 'sd.shipment.create', 'sd_shipment', s.id,
                      jsonb_build_object('shipment_no', s.shipment_no, 'total_qty', v_qty,
                                         'destinations', p_data->'destinations'));
  RETURN sd_shipment_detail(s.id);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION sd_set_destinations(p_ctx JSONB, p_shipment_id UUID, p_dests JSONB) RETURNS JSONB AS $$
DECLARE s sd_shipments;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  s := sd_lock_shipment(p_ctx, p_shipment_id);
  IF s.status <> 'created' THEN
    PERFORM sd_err('SD409', 'Reja tasdiqlangan: manzillarni o''zgartirib bo''lmaydi');
  END IF;
  PERFORM sd_apply_destinations(p_ctx, s.id, p_dests);
  PERFORM write_audit(p_ctx, 'sd.shipment.set_destinations', 'sd_shipment', s.id, jsonb_build_object('destinations', p_dests));
  RETURN sd_shipment_detail(s.id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- 2. Load Allocation: do'kon buyurtmalari
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_set_store_orders(p_ctx JSONB, p_destination_id UUID, p_orders JSONB) RETURNS JSONB AS $$
DECLARE
  d sd_destinations; s sd_shipments; e JSONB; i INT := 0; v_qty INT;
  v_shop UUID; v_keep UUID[] := '{}';
BEGIN
  PERFORM sd_require_manager(p_ctx);
  d := sd_lock_destination(p_ctx, p_destination_id);
  SELECT * INTO s FROM sd_shipments WHERE id = d.shipment_id;
  IF s.status <> 'created' THEN
    PERFORM sd_err('SD409', 'Reja tasdiqlangan: do''kon buyurtmalarini o''zgartirib bo''lmaydi (miqdorni kamaytirish uchun tuzatish amalidan foydalaning)');
  END IF;
  IF jsonb_typeof(p_orders) IS DISTINCT FROM 'array' THEN
    PERFORM sd_err('SD400', 'orders massiv bo''lishi kerak');
  END IF;

  FOR e IN SELECT * FROM jsonb_array_elements(p_orders) LOOP
    i := i + 1;
    v_qty := sd_int(e->>'qty', format('%s-do''kon miqdori', i));
    SELECT id INTO v_shop FROM sd_locations
      WHERE id = NULLIF(e->>'shop_location_id', '')::UUID AND company_id = d.company_id AND type = 'shop';
    IF v_shop IS NULL THEN PERFORM sd_err('SD400', format('%s-do''kon topilmadi', i)); END IF;
    IF v_shop = ANY (v_keep) THEN PERFORM sd_err('SD400', 'Bir do''kon ikki marta kiritilgan'); END IF;
    v_keep := v_keep || v_shop;
    INSERT INTO sd_store_orders(company_id, shipment_id, destination_id, shop_location_id, qty, note)
    VALUES (d.company_id, d.shipment_id, d.id, v_shop, v_qty, e->>'note')
    ON CONFLICT (destination_id, shop_location_id) DO UPDATE SET qty = EXCLUDED.qty, note = EXCLUDED.note;
  END LOOP;
  DELETE FROM sd_store_orders WHERE destination_id = d.id AND NOT (shop_location_id = ANY (v_keep));

  PERFORM write_audit(p_ctx, 'sd.allocation.set_store_orders', 'sd_destination', d.id,
                      jsonb_build_object('city', d.city, 'orders', p_orders));
  RETURN sd_allocation(d.shipment_id);
END $$ LANGUAGE plpgsql;

-- Kamomad bo'lsa do'kon buyurtmasini kamaytirish (yuklanmagan bo'lsa). 0 => bekor.
CREATE OR REPLACE FUNCTION sd_adjust_store_order(p_ctx JSONB, p_order_id UUID, p_new_qty INT, p_reason TEXT)
RETURNS JSONB AS $$
DECLARE o sd_store_orders;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  SELECT * INTO o FROM sd_store_orders WHERE id = p_order_id AND company_id = sd_company(p_ctx);
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Do''kon buyurtmasi topilmadi'); END IF;
  PERFORM sd_lock_shipment(p_ctx, o.shipment_id);
  SELECT * INTO o FROM sd_store_orders WHERE id = p_order_id FOR UPDATE;
  IF o.status NOT IN ('pending','assigned') THEN
    PERFORM sd_err('SD409', 'Yuklangan yoki yetkazilgan buyurtmani o''zgartirib bo''lmaydi');
  END IF;
  IF p_new_qty IS NULL OR p_new_qty < 0 OR p_new_qty >= o.qty THEN
    PERFORM sd_err('SD400', format('Yangi miqdor 0 dan %s gacha bo''lishi kerak (faqat kamaytirish)', o.qty - 1));
  END IF;
  IF COALESCE(trim(p_reason), '') = '' THEN PERFORM sd_err('SD400', 'Sabab kiritilishi shart'); END IF;

  IF p_new_qty = 0 THEN
    UPDATE sd_store_orders SET status = 'cancelled', delivery_run_id = NULL, note = p_reason WHERE id = o.id;
  ELSE
    UPDATE sd_store_orders SET qty = p_new_qty, note = p_reason WHERE id = o.id;
  END IF;
  IF o.delivery_run_id IS NOT NULL THEN
    UPDATE sd_delivery_runs r SET planned_qty = COALESCE((SELECT SUM(qty) FROM sd_store_orders
        WHERE delivery_run_id = r.id AND status <> 'cancelled'), 0) WHERE r.id = o.delivery_run_id;
  END IF;
  PERFORM write_audit(p_ctx, 'sd.store_order.adjust', 'sd_store_order', o.id,
                      jsonb_build_object('from_qty', o.qty, 'to_qty', p_new_qty, 'reason', p_reason));
  RETURN sd_shipment_detail(o.shipment_id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- 3. Vehicle Assignment
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_assign_linehaul(p_ctx JSONB, p_shipment_id UUID, p_vehicle_id UUID) RETURNS JSONB AS $$
DECLARE s sd_shipments; v vehicles; v_kg NUMERIC;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  s := sd_lock_shipment(p_ctx, p_shipment_id);
  IF s.status NOT IN ('created','planned') THEN
    PERFORM sd_err('SD409', 'Jo''natma yo''lga chiqqan: katta transportni almashtirib bo''lmaydi');
  END IF;
  SELECT s.total_qty * unit_weight_kg INTO v_kg FROM sd_products WHERE id = s.product_id;
  v := sd_check_vehicle(s.company_id, p_vehicle_id, v_kg, s.id, NULL);
  UPDATE sd_shipments SET vehicle_id = v.id, driver_id = v.driver_id, carrier_company_id = v.company_id
  WHERE id = s.id;
  PERFORM write_audit(p_ctx, 'sd.shipment.assign_linehaul', 'sd_shipment', s.id,
                      jsonb_build_object('vehicle_id', v.id, 'plate_number', v.plate_number,
                                         'carrier_company_id', v.company_id, 'needed_kg', v_kg));
  RETURN sd_shipment_detail(s.id);
END $$ LANGUAGE plpgsql;

-- Rejani tasdiqlash: miqdorlar to'liq mos va katta transport biriktirilgan bo'lishi shart
CREATE OR REPLACE FUNCTION sd_plan_shipment(p_ctx JSONB, p_shipment_id UUID) RETURNS JSONB AS $$
DECLARE s sd_shipments; a JSONB; d RECORD;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  s := sd_lock_shipment(p_ctx, p_shipment_id);
  IF s.status <> 'created' THEN PERFORM sd_err('SD409', 'Reja allaqachon tasdiqlangan'); END IF;
  a := sd_allocation(s.id);
  IF NOT (a->>'is_balanced')::BOOLEAN THEN
    PERFORM sd_err('SD400', 'Miqdorlar mos emas: ' ||
      (SELECT string_agg(w, '; ') FROM jsonb_array_elements_text(a->'warnings') w));
  END IF;
  IF s.vehicle_id IS NULL THEN PERFORM sd_err('SD400', 'Katta transport biriktirilmagan'); END IF;

  FOR d IN SELECT id FROM sd_destinations WHERE shipment_id = s.id AND status <> 'cancelled' LOOP
    PERFORM sd_set_dest_status(p_ctx, d.id, 'planned');
  END LOOP;
  PERFORM sd_refresh_shipment(p_ctx, s.id);
  PERFORM write_audit(p_ctx, 'sd.shipment.plan', 'sd_shipment', s.id, a);
  RETURN sd_shipment_detail(s.id);
END $$ LANGUAGE plpgsql;

-- Zavodda yuklash tasdig'i (topshirish: zavod -> katta transport)
CREATE OR REPLACE FUNCTION sd_dispatch_shipment(p_ctx JSONB, p_shipment_id UUID, p_loaded_qty INT, p_key TEXT DEFAULT NULL)
RETURNS JSONB AS $$
DECLARE s sd_shipments; d RECORD; v_origin TEXT;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  s := sd_lock_shipment(p_ctx, p_shipment_id);
  IF s.dispatched_at IS NOT NULL THEN PERFORM sd_err('SD409', 'Yuklash allaqachon tasdiqlangan'); END IF;
  IF sd_effective(s.status, NULL) <> 'planned' THEN
    PERFORM sd_err('SD409', format('Jo''natma "%s" holatida: avval rejani tasdiqlang', s.status));
  END IF;
  IF p_loaded_qty IS DISTINCT FROM s.total_qty THEN
    PERFORM sd_err('SD400', format('Yuklangan miqdor (%s) umumiy miqdorga (%s) teng emas', COALESCE(p_loaded_qty::TEXT, '-'), s.total_qty));
  END IF;
  SELECT name INTO v_origin FROM sd_locations WHERE id = s.origin_location_id;

  INSERT INTO sd_transfers(company_id, shipment_id, kind, qty, from_party, to_party, idempotency_key,
                           confirmed_by, confirmed_role)
  VALUES (s.company_id, s.id, 'plant_loading', p_loaded_qty, v_origin,
          (SELECT plate_number FROM vehicles WHERE id = s.vehicle_id),
          COALESCE(NULLIF(p_key, ''), 'plant_loading:' || s.id), sd_user(p_ctx), p_ctx->>'role');

  UPDATE sd_shipments SET loaded_qty = p_loaded_qty, dispatched_at = NOW() WHERE id = s.id;
  FOR d IN SELECT id FROM sd_destinations WHERE shipment_id = s.id AND status <> 'cancelled' LOOP
    PERFORM sd_set_dest_status(p_ctx, d.id, 'dispatched');
  END LOOP;
  PERFORM sd_refresh_shipment(p_ctx, s.id);
  PERFORM write_audit(p_ctx, 'sd.shipment.dispatch', 'sd_shipment', s.id, jsonb_build_object('loaded_qty', p_loaded_qty));
  RETURN sd_shipment_detail(s.id);
EXCEPTION WHEN unique_violation THEN
  PERFORM sd_err('SD409', 'Bu yuklash allaqachon tasdiqlangan');
END $$ LANGUAGE plpgsql;

-- Katta transport yo'lga chiqdi
CREATE OR REPLACE FUNCTION sd_depart_shipment(p_ctx JSONB, p_shipment_id UUID) RETURNS JSONB AS $$
DECLARE s sd_shipments; d RECORD;
BEGIN
  s := sd_lock_shipment_linehaul(p_ctx, p_shipment_id);
  IF s.departed_at IS NOT NULL THEN PERFORM sd_err('SD409', 'Transport allaqachon yo''lga chiqqan'); END IF;
  IF s.dispatched_at IS NULL THEN PERFORM sd_err('SD409', 'Avval zavodda yuklashni tasdiqlang'); END IF;
  FOR d IN SELECT id FROM sd_destinations WHERE shipment_id = s.id AND status NOT IN ('cancelled') LOOP
    PERFORM sd_set_dest_status(p_ctx, d.id, 'in_transit');
  END LOOP;
  UPDATE sd_shipments SET departed_at = NOW() WHERE id = s.id;
  PERFORM sd_refresh_shipment(p_ctx, s.id);
  PERFORM write_audit(p_ctx, 'sd.shipment.depart', 'sd_shipment', s.id, '{}');
  RETURN CASE WHEN s.company_id = sd_company(p_ctx) THEN sd_shipment_detail(s.id)
              ELSE jsonb_build_object('id', s.id, 'status', 'in_transit') END;
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- 4. Cross-Docking Management
-- ─────────────────────────────────────────────

-- 1) Katta transport cross-docking nuqtasiga keldi
CREATE OR REPLACE FUNCTION sd_crossdock_arrive(p_ctx JSONB, p_destination_id UUID, p_target_minutes INT DEFAULT 180)
RETURNS JSONB AS $$
DECLARE d sd_destinations; s sd_shipments; c sd_crossdock_sessions;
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
  INSERT INTO sd_crossdock_sessions(company_id, shipment_id, destination_id, location_id, expected_qty,
                                    target_minutes, arrived_by)
  VALUES (d.company_id, d.shipment_id, d.id, d.crossdock_location_id, d.planned_qty,
          COALESCE(p_target_minutes, 180), sd_user(p_ctx))
  RETURNING * INTO c;
  PERFORM sd_set_dest_status(p_ctx, d.id, 'arrived_at_crossdock');
  PERFORM sd_refresh_shipment(p_ctx, s.id);
  PERFORM write_audit(p_ctx, 'sd.crossdock.arrive', 'sd_crossdock_session', c.id,
                      jsonb_build_object('city', d.city, 'expected_qty', d.planned_qty));
  RETURN CASE WHEN s.company_id = sd_company(p_ctx) THEN sd_shipment_detail(s.id)
              ELSE jsonb_build_object('id', s.id, 'destination_id', d.id, 'status', 'arrived_at_crossdock') END;
END $$ LANGUAGE plpgsql;

-- 2) Tushirish boshlandi
CREATE OR REPLACE FUNCTION sd_crossdock_start_unloading(p_ctx JSONB, p_destination_id UUID) RETURNS JSONB AS $$
DECLARE d sd_destinations; c sd_crossdock_sessions;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  d := sd_lock_destination(p_ctx, p_destination_id);
  SELECT * INTO c FROM sd_crossdock_sessions WHERE destination_id = d.id FOR UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD409', 'Avval transport kelishini qayd eting'); END IF;
  IF c.status <> 'arrived' THEN PERFORM sd_err('SD409', 'Tushirish allaqachon boshlangan'); END IF;
  UPDATE sd_crossdock_sessions SET status = 'unloading', unloading_at = NOW() WHERE id = c.id;
  PERFORM sd_set_dest_status(p_ctx, d.id, 'unloading');
  PERFORM sd_refresh_shipment(p_ctx, d.shipment_id);
  PERFORM write_audit(p_ctx, 'sd.crossdock.start_unloading', 'sd_crossdock_session', c.id, jsonb_build_object('city', d.city));
  RETURN sd_shipment_detail(d.shipment_id);
END $$ LANGUAGE plpgsql;

-- 3) Qabul qilingan miqdor va yuk holatini tekshirish/tasdiqlash
CREATE OR REPLACE FUNCTION sd_crossdock_verify(
  p_ctx JSONB, p_destination_id UUID, p_received_qty INT, p_damaged_qty INT,
  p_condition TEXT, p_note TEXT DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  d sd_destinations; c sd_crossdock_sessions; s sd_shipments;
  v_missing INT; v_store INT; v_unit TEXT; v_warn JSONB := '[]';
BEGIN
  PERFORM sd_require_manager(p_ctx);
  d := sd_lock_destination(p_ctx, p_destination_id);
  SELECT * INTO s FROM sd_shipments WHERE id = d.shipment_id;
  SELECT unit INTO v_unit FROM sd_products WHERE id = s.product_id;
  SELECT * INTO c FROM sd_crossdock_sessions WHERE destination_id = d.id FOR UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD409', 'Avval transport kelishini qayd eting'); END IF;
  IF c.verified_at IS NOT NULL THEN PERFORM sd_err('SD409', 'Qabul allaqachon tasdiqlangan'); END IF;
  IF c.status <> 'unloading' THEN PERFORM sd_err('SD409', 'Avval tushirishni boshlang'); END IF;
  IF p_received_qty IS NULL OR p_received_qty < 0 OR COALESCE(p_damaged_qty, 0) < 0 THEN
    PERFORM sd_err('SD400', 'Miqdorlar manfiy bo''lishi mumkin emas');
  END IF;
  IF p_received_qty + COALESCE(p_damaged_qty, 0) > c.expected_qty THEN
    PERFORM sd_err('SD400', format('Ortiqcha: qabul qilingan + shikastlangan (%s) kutilgan miqdordan (%s) ko''p',
                                   p_received_qty + COALESCE(p_damaged_qty, 0), c.expected_qty));
  END IF;
  IF p_condition IS NULL OR p_condition NOT IN ('good','minor_damage','damaged') THEN
    PERFORM sd_err('SD400', 'Yuk holati: good, minor_damage yoki damaged');
  END IF;
  v_missing := c.expected_qty - p_received_qty - COALESCE(p_damaged_qty, 0);

  UPDATE sd_crossdock_sessions SET
    status = 'verified', received_qty = p_received_qty, damaged_qty = COALESCE(p_damaged_qty, 0),
    missing_qty = v_missing, condition = p_condition, condition_note = p_note,
    verified_at = NOW(), verified_by = sd_user(p_ctx)
  WHERE id = c.id;

  INSERT INTO sd_transfers(company_id, shipment_id, destination_id, crossdock_session_id, kind, qty,
                           from_party, to_party, idempotency_key, confirmed_by, confirmed_role, note, data)
  VALUES (d.company_id, d.shipment_id, d.id, c.id, 'crossdock_receipt', p_received_qty,
          (SELECT plate_number FROM vehicles WHERE id = s.vehicle_id),
          (SELECT name FROM sd_locations WHERE id = c.location_id),
          'crossdock_receipt:' || c.id, sd_user(p_ctx), p_ctx->>'role', p_note,
          jsonb_build_object('expected_qty', c.expected_qty, 'damaged_qty', COALESCE(p_damaged_qty, 0),
                             'missing_qty', v_missing, 'condition', p_condition));

  IF v_missing > 0 THEN v_warn := v_warn || to_jsonb(format('Yetishmovchilik: %s %s yetib kelmadi', v_missing, v_unit)); END IF;
  IF COALESCE(p_damaged_qty, 0) > 0 THEN v_warn := v_warn || to_jsonb(format('%s %s shikastlangan', p_damaged_qty, v_unit)); END IF;
  SELECT COALESCE(SUM(qty), 0) INTO v_store FROM sd_store_orders WHERE destination_id = d.id AND status <> 'cancelled';
  IF p_received_qty < v_store THEN
    v_warn := v_warn || to_jsonb(format('Do''kon buyurtmalari uchun %s %s yetmaydi: buyurtmalarni kamaytiring', v_store - p_received_qty, v_unit));
  END IF;

  PERFORM write_audit(p_ctx, 'sd.crossdock.verify', 'sd_crossdock_session', c.id,
                      jsonb_build_object('city', d.city, 'expected_qty', c.expected_qty, 'received_qty', p_received_qty,
                                         'damaged_qty', COALESCE(p_damaged_qty, 0), 'missing_qty', v_missing,
                                         'condition', p_condition));
  RETURN sd_shipment_detail(d.shipment_id) || jsonb_build_object('warnings', v_warn);
END $$ LANGUAGE plpgsql;

-- Mahalliy reys yaratish: kichik transport + do'kon buyurtmalari (navbat tartibida)
CREATE OR REPLACE FUNCTION sd_create_delivery_run(p_ctx JSONB, p_destination_id UUID, p_vehicle_id UUID, p_order_ids JSONB)
RETURNS JSONB AS $$
DECLARE
  d sd_destinations; s sd_shipments; v vehicles; r sd_delivery_runs;
  v_qty INT; v_kg NUMERIC; v_ids UUID[]; i INT;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  d := sd_lock_destination(p_ctx, p_destination_id);
  SELECT * INTO s FROM sd_shipments WHERE id = d.shipment_id;
  IF sd_rank(sd_effective(d.status, d.previous_status)) NOT BETWEEN 1 AND 5 THEN
    PERFORM sd_err('SD409', format('%s yo''nalishi "%s" holatida: reys yaratib bo''lmaydi (reja tasdiqlangan va yuk hali taqsimlanmagan bo''lishi kerak)', d.city, d.status));
  END IF;
  IF jsonb_typeof(p_order_ids) IS DISTINCT FROM 'array' OR jsonb_array_length(p_order_ids) = 0 THEN
    PERFORM sd_err('SD400', 'Kamida bitta do''kon buyurtmasini tanlang');
  END IF;
  SELECT array_agg(x::UUID ORDER BY n) INTO v_ids FROM jsonb_array_elements_text(p_order_ids) WITH ORDINALITY t(x, n);
  IF (SELECT COUNT(DISTINCT u) FROM unnest(v_ids) u) <> array_length(v_ids, 1) THEN
    PERFORM sd_err('SD400', 'Bir buyurtma ikki marta tanlangan');
  END IF;
  IF (SELECT COUNT(*) FROM sd_store_orders WHERE id = ANY (v_ids) AND destination_id = d.id) <> array_length(v_ids, 1) THEN
    PERFORM sd_err('SD400', 'Buyurtmalar shu yo''nalishga tegishli emas');
  END IF;
  IF EXISTS (SELECT 1 FROM sd_store_orders WHERE id = ANY (v_ids) AND status <> 'pending') THEN
    PERFORM sd_err('SD409', 'Ba''zi buyurtmalar allaqachon boshqa reysga biriktirilgan');
  END IF;

  SELECT SUM(qty) INTO v_qty FROM sd_store_orders WHERE id = ANY (v_ids);
  SELECT v_qty * unit_weight_kg INTO v_kg FROM sd_products WHERE id = s.product_id;
  v := sd_check_vehicle(s.company_id, p_vehicle_id, v_kg, NULL, NULL);

  INSERT INTO sd_delivery_runs(company_id, shipment_id, destination_id, run_no, vehicle_id, driver_id,
                               carrier_company_id, planned_qty)
  VALUES (d.company_id, d.shipment_id, d.id,
          COALESCE((SELECT MAX(run_no) FROM sd_delivery_runs WHERE destination_id = d.id), 0) + 1,
          v.id, v.driver_id, v.company_id, v_qty)
  RETURNING * INTO r;

  FOR i IN 1 .. array_length(v_ids, 1) LOOP
    UPDATE sd_store_orders SET delivery_run_id = r.id, run_seq = i, status = 'assigned' WHERE id = v_ids[i];
  END LOOP;

  INSERT INTO sd_status_events(company_id, shipment_id, destination_id, delivery_run_id, entity, to_status, actor_id)
  VALUES (r.company_id, r.shipment_id, d.id, r.id, 'run', 'planned', sd_user(p_ctx));
  PERFORM write_audit(p_ctx, 'sd.run.create', 'sd_delivery_run', r.id,
                      jsonb_build_object('city', d.city, 'vehicle_id', v.id, 'plate_number', v.plate_number,
                                         'planned_qty', v_qty, 'order_ids', p_order_ids));
  RETURN sd_shipment_detail(d.shipment_id);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION sd_cancel_delivery_run(p_ctx JSONB, p_run_id UUID) RETURNS JSONB AS $$
DECLARE r sd_delivery_runs;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  r := sd_lock_run(p_ctx, p_run_id, true);
  IF r.status <> 'planned' THEN PERFORM sd_err('SD409', 'Faqat yuklanmagan reysni bekor qilish mumkin'); END IF;
  UPDATE sd_store_orders SET delivery_run_id = NULL, run_seq = NULL, status = 'pending'
    WHERE delivery_run_id = r.id AND status = 'assigned';
  UPDATE sd_delivery_runs SET status = 'cancelled', planned_qty = 0 WHERE id = r.id;
  INSERT INTO sd_status_events(company_id, shipment_id, destination_id, delivery_run_id, entity, from_status, to_status, actor_id)
  VALUES (r.company_id, r.shipment_id, r.destination_id, r.id, 'run', r.status, 'cancelled', sd_user(p_ctx));
  PERFORM write_audit(p_ctx, 'sd.run.cancel', 'sd_delivery_run', r.id, '{}');
  RETURN sd_shipment_detail(r.shipment_id);
END $$ LANGUAGE plpgsql;

-- 4-5) Kichik transportga topshirish (cross-dock -> reys). Qoldiq avtomatik hisoblanadi.
CREATE OR REPLACE FUNCTION sd_load_run(p_ctx JSONB, p_run_id UUID, p_qty INT, p_key TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE
  r sd_delivery_runs; c sd_crossdock_sessions; d sd_destinations;
  v_remaining INT; v_unit TEXT; v_left INT; v_warn JSONB := '[]';
BEGIN
  PERFORM sd_require_manager(p_ctx);
  r := sd_lock_run(p_ctx, p_run_id, true);
  SELECT * INTO d FROM sd_destinations WHERE id = r.destination_id FOR UPDATE;
  SELECT unit INTO v_unit FROM sd_products p JOIN sd_shipments s ON s.product_id = p.id WHERE s.id = r.shipment_id;
  IF r.status <> 'planned' THEN
    PERFORM sd_err('SD409', CASE WHEN r.status = 'cancelled' THEN 'Reys bekor qilingan'
                                 ELSE 'Bu reysga yuklash allaqachon tasdiqlangan' END);
  END IF;
  IF d.status = 'exception' THEN PERFORM sd_err('SD409', 'Yo''nalish Exception holatida: avval muammoni hal qiling'); END IF;
  SELECT * INTO c FROM sd_crossdock_sessions WHERE destination_id = d.id FOR UPDATE;
  IF NOT FOUND OR c.verified_at IS NULL THEN
    PERFORM sd_err('SD409', 'Avval cross-dockda qabul qilingan miqdorni tasdiqlang');
  END IF;
  IF p_qty IS DISTINCT FROM r.planned_qty THEN
    PERFORM sd_err('SD400', format('Yuklanayotgan miqdor (%s) reys buyurtmalari yig''indisiga (%s) teng bo''lishi kerak',
                                   COALESCE(p_qty::TEXT, '-'), r.planned_qty));
  END IF;
  v_remaining := c.received_qty - c.transferred_qty;
  IF p_qty > v_remaining THEN
    PERFORM sd_err('SD400', format('Cross-dockda yetarli mahsulot yo''q: qolgan %s %s, kerak %s %s', v_remaining, v_unit, p_qty, v_unit));
  END IF;

  INSERT INTO sd_transfers(company_id, shipment_id, destination_id, crossdock_session_id, delivery_run_id, kind, qty,
                           from_party, to_party, idempotency_key, confirmed_by, confirmed_role)
  VALUES (r.company_id, r.shipment_id, d.id, c.id, r.id, 'crossdock_to_vehicle', p_qty,
          (SELECT name FROM sd_locations WHERE id = c.location_id),
          (SELECT plate_number FROM vehicles WHERE id = r.vehicle_id),
          COALESCE(NULLIF(p_key, ''), 'load_run:' || r.id), sd_user(p_ctx), p_ctx->>'role');

  UPDATE sd_crossdock_sessions SET transferred_qty = transferred_qty + p_qty, status = 'distributing' WHERE id = c.id;
  UPDATE sd_delivery_runs SET status = 'loaded', loaded_qty = p_qty, loaded_at = NOW() WHERE id = r.id;
  UPDATE sd_store_orders SET status = 'loaded' WHERE delivery_run_id = r.id AND status = 'assigned';
  INSERT INTO sd_status_events(company_id, shipment_id, destination_id, delivery_run_id, entity, from_status, to_status, actor_id)
  VALUES (r.company_id, r.shipment_id, d.id, r.id, 'run', 'planned', 'loaded', sd_user(p_ctx));

  v_left := v_remaining - p_qty;
  -- Barcha do'kon buyurtmalari yuklandi => cross-docking tugadi
  IF NOT EXISTS (SELECT 1 FROM sd_store_orders WHERE destination_id = d.id AND status IN ('pending','assigned')) THEN
    UPDATE sd_crossdock_sessions SET status = 'completed', completed_at = NOW() WHERE id = c.id;
    PERFORM sd_set_dest_status(p_ctx, d.id, 'transferred');
    IF EXISTS (SELECT 1 FROM sd_delivery_runs WHERE destination_id = d.id AND status IN ('out_for_delivery','completed')) THEN
      PERFORM sd_set_dest_status(p_ctx, d.id, 'out_for_delivery');
    END IF;
    IF v_left > 0 THEN
      v_warn := v_warn || to_jsonb(format('Cross-dockda %s %s taqsimlanmay qoldi', v_left, v_unit));
    END IF;
  END IF;
  PERFORM sd_refresh_shipment(p_ctx, r.shipment_id);
  PERFORM write_audit(p_ctx, 'sd.run.load', 'sd_delivery_run', r.id,
                      jsonb_build_object('qty', p_qty, 'crossdock_remaining', v_left));
  RETURN sd_shipment_detail(r.shipment_id) || jsonb_build_object('warnings', v_warn, 'crossdock_remaining_qty', v_left);
EXCEPTION WHEN unique_violation THEN
  PERFORM sd_err('SD409', 'Bu topshirish allaqachon tasdiqlangan');
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- 5. Local Delivery
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_run_depart(p_ctx JSONB, p_run_id UUID) RETURNS JSONB AS $$
DECLARE r sd_delivery_runs; d sd_destinations;
BEGIN
  r := sd_lock_run(p_ctx, p_run_id, false);
  IF r.status <> 'loaded' THEN
    PERFORM sd_err('SD409', CASE WHEN r.status = 'planned' THEN 'Avval yuklashni tasdiqlang'
                                 ELSE 'Reys allaqachon yo''lga chiqqan' END);
  END IF;
  UPDATE sd_delivery_runs SET status = 'out_for_delivery', departed_at = NOW() WHERE id = r.id;
  INSERT INTO sd_status_events(company_id, shipment_id, destination_id, delivery_run_id, entity, from_status, to_status, actor_id)
  VALUES (r.company_id, r.shipment_id, r.destination_id, r.id, 'run', 'loaded', 'out_for_delivery', sd_user(p_ctx));
  SELECT * INTO d FROM sd_destinations WHERE id = r.destination_id;
  IF sd_effective(d.status, d.previous_status) = 'transferred' THEN
    PERFORM sd_set_dest_status(p_ctx, d.id, 'out_for_delivery');
  END IF;
  PERFORM sd_refresh_shipment(p_ctx, r.shipment_id);
  PERFORM write_audit(p_ctx, 'sd.run.depart', 'sd_delivery_run', r.id, '{}');
  RETURN jsonb_build_object('run_id', r.id, 'status', 'out_for_delivery');
END $$ LANGUAGE plpgsql;

-- Do'kon qabul qilganini tasdiqlash (to'liq, qisman yoki yetkazilmadi)
CREATE OR REPLACE FUNCTION sd_confirm_store_delivery(
  p_ctx JSONB, p_order_id UUID, p_delivered_qty INT, p_received_by TEXT, p_note TEXT DEFAULT NULL, p_key TEXT DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  o sd_store_orders; r sd_delivery_runs; d sd_destinations;
  v_status TEXT; v_warn JSONB := '[]'; v_shop TEXT;
BEGIN
  SELECT * INTO o FROM sd_store_orders WHERE id = p_order_id;
  IF NOT FOUND OR o.delivery_run_id IS NULL THEN PERFORM sd_err('SD404', 'Do''kon buyurtmasi topilmadi'); END IF;
  r := sd_lock_run(p_ctx, o.delivery_run_id, false);
  SELECT * INTO o FROM sd_store_orders WHERE id = p_order_id FOR UPDATE;
  IF o.status IN ('delivered','partial','failed') THEN
    PERFORM sd_err('SD409', 'Bu do''kon yetkazishi allaqachon tasdiqlangan');
  END IF;
  IF r.status <> 'out_for_delivery' OR o.status <> 'loaded' THEN
    PERFORM sd_err('SD409', 'Reys hali yo''lga chiqmagan yoki buyurtma yuklanmagan');
  END IF;
  IF p_delivered_qty IS NULL OR p_delivered_qty < 0 OR p_delivered_qty > o.qty THEN
    PERFORM sd_err('SD400', format('Yetkazilgan miqdor 0 va %s oralig''ida bo''lishi kerak', o.qty));
  END IF;
  IF p_delivered_qty > 0 AND COALESCE(trim(p_received_by), '') = '' THEN
    PERFORM sd_err('SD400', 'Qabul qilgan shaxs ismi kerak');
  END IF;
  IF p_delivered_qty < o.qty AND COALESCE(trim(p_note), '') = '' THEN
    PERFORM sd_err('SD400', 'To''liq yetkazilmagan bo''lsa izoh (sabab) kiritilishi shart');
  END IF;
  v_status := CASE WHEN p_delivered_qty = o.qty THEN 'delivered' WHEN p_delivered_qty = 0 THEN 'failed' ELSE 'partial' END;

  IF EXISTS (SELECT 1 FROM sd_store_orders WHERE delivery_run_id = r.id AND status = 'loaded' AND run_seq < o.run_seq) THEN
    v_warn := v_warn || to_jsonb('Yetkazish navbati o''zgardi: oldingi do''kon hali tasdiqlanmagan'::TEXT);
  END IF;
  SELECT name INTO v_shop FROM sd_locations WHERE id = o.shop_location_id;

  INSERT INTO sd_transfers(company_id, shipment_id, destination_id, delivery_run_id, store_order_id, kind, qty,
                           from_party, to_party, idempotency_key, confirmed_by, confirmed_role, note, data)
  VALUES (o.company_id, o.shipment_id, o.destination_id, r.id, o.id, 'shop_delivery', p_delivered_qty,
          (SELECT plate_number FROM vehicles WHERE id = r.vehicle_id), v_shop,
          COALESCE(NULLIF(p_key, ''), 'deliver:' || o.id), sd_user(p_ctx), p_ctx->>'role', p_note,
          jsonb_build_object('ordered_qty', o.qty, 'received_by', p_received_by, 'result', v_status));

  UPDATE sd_store_orders SET status = v_status, delivered_qty = p_delivered_qty, received_by_name = p_received_by,
         delivered_at = NOW(), note = COALESCE(p_note, note) WHERE id = o.id;
  UPDATE sd_delivery_runs SET delivered_qty = delivered_qty + p_delivered_qty WHERE id = r.id;
  INSERT INTO sd_status_events(company_id, shipment_id, destination_id, delivery_run_id, entity, from_status, to_status, reason, actor_id)
  VALUES (o.company_id, o.shipment_id, o.destination_id, r.id, 'store_order', 'loaded', v_status, p_note, sd_user(p_ctx));

  -- Reys tugadimi?
  IF NOT EXISTS (SELECT 1 FROM sd_store_orders WHERE delivery_run_id = r.id AND status = 'loaded') THEN
    UPDATE sd_delivery_runs SET status = 'completed', completed_at = NOW() WHERE id = r.id;
    INSERT INTO sd_status_events(company_id, shipment_id, destination_id, delivery_run_id, entity, from_status, to_status, actor_id)
    VALUES (r.company_id, r.shipment_id, r.destination_id, r.id, 'run', 'out_for_delivery', 'completed', sd_user(p_ctx));
  END IF;
  -- Yo'nalish tugadimi?
  SELECT * INTO d FROM sd_destinations WHERE id = o.destination_id FOR UPDATE;
  IF sd_effective(d.status, d.previous_status) = 'out_for_delivery'
     AND NOT EXISTS (SELECT 1 FROM sd_store_orders WHERE destination_id = d.id AND status IN ('pending','assigned','loaded')) THEN
    PERFORM sd_set_dest_status(p_ctx, d.id, 'delivered');
  END IF;
  PERFORM sd_refresh_shipment(p_ctx, o.shipment_id);
  PERFORM write_audit(p_ctx, 'sd.store_order.confirm_delivery', 'sd_store_order', o.id,
                      jsonb_build_object('shop', v_shop, 'ordered_qty', o.qty, 'delivered_qty', p_delivered_qty,
                                         'result', v_status, 'received_by', p_received_by));
  RETURN jsonb_build_object('store_order_id', o.id, 'status', v_status, 'delivered_qty', p_delivered_qty,
                            'remaining_qty', o.qty - p_delivered_qty, 'warnings', v_warn);
EXCEPTION WHEN unique_violation THEN
  PERFORM sd_err('SD409', 'Bu do''kon yetkazishi allaqachon tasdiqlangan');
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- 6. Delivery Tracking: Delayed / Exception / Cancelled / davom ettirish
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_set_status(
  p_ctx JSONB, p_shipment_id UUID, p_destination_id UUID, p_action TEXT, p_reason TEXT
) RETURNS JSONB AS $$
DECLARE s sd_shipments; d RECORD; v_to TEXT; v_count INT := 0;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  s := sd_lock_shipment(p_ctx, p_shipment_id);
  IF p_action NOT IN ('delayed','exception','cancelled','resume') THEN
    PERFORM sd_err('SD400', 'Amal: delayed, exception, cancelled yoki resume');
  END IF;
  IF p_action <> 'resume' AND COALESCE(trim(p_reason), '') = '' THEN
    PERFORM sd_err('SD400', 'Sabab kiritilishi shart');
  END IF;

  FOR d IN SELECT * FROM sd_destinations
           WHERE shipment_id = s.id AND (p_destination_id IS NULL OR id = p_destination_id)
             AND status NOT IN ('delivered','cancelled')
           ORDER BY seq FOR UPDATE
  LOOP
    v_to := CASE WHEN p_action = 'resume' THEN d.previous_status ELSE p_action END;
    IF p_action = 'resume' AND d.status NOT IN ('delayed','exception') THEN CONTINUE; END IF;
    IF p_action = 'delayed' AND p_destination_id IS NULL
       AND (d.status IN ('delayed','exception') OR sd_rank(d.status) NOT BETWEEN 1 AND 7) THEN CONTINUE; END IF;
    IF p_action = 'cancelled' AND sd_rank(sd_effective(d.status, d.previous_status)) > 3 THEN
      PERFORM sd_err('SD409', format('%s: yuk cross-dockga yetib kelgan, bekor qilib bo''lmaydi (Exception holatidan foydalaning)', d.city));
    END IF;
    PERFORM sd_set_dest_status(p_ctx, d.id, v_to, p_reason);
    IF p_action = 'cancelled' THEN
      UPDATE sd_store_orders SET status = 'cancelled' WHERE destination_id = d.id AND status IN ('pending','assigned');
      UPDATE sd_delivery_runs SET status = 'cancelled' WHERE destination_id = d.id AND status = 'planned';
    END IF;
    v_count := v_count + 1;
  END LOOP;

  IF v_count = 0 THEN
    PERFORM sd_err('SD409', 'Bu amalni qo''llash mumkin bo''lgan yo''nalish yo''q');
  END IF;
  PERFORM sd_refresh_shipment(p_ctx, s.id);
  PERFORM write_audit(p_ctx, 'sd.status.' || p_action, 'sd_shipment', s.id,
                      jsonb_build_object('destination_id', p_destination_id, 'reason', p_reason, 'affected', v_count));
  RETURN sd_shipment_detail(s.id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Hamkor va haydovchi ko'rinishlari (faqat ruxsat berilgan topshiriqlar)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_run_task_json(p_run_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'type', 'local_delivery', 'run_id', r.id, 'run_no', r.run_no, 'status', r.status,
    'shipment_no', s.shipment_no, 'owner_company', oc.name, 'product', p.name, 'unit', p.unit,
    'city', d.city, 'pickup', jsonb_build_object('name', cd.name, 'address', cd.address),
    'planned_qty', r.planned_qty, 'loaded_qty', r.loaded_qty, 'delivered_qty', r.delivered_qty,
    'vehicle', sd_vehicle_json(r.vehicle_id),
    'stops', COALESCE((SELECT jsonb_agg(jsonb_build_object(
               'store_order_id', o.id, 'seq', o.run_seq, 'shop_name', l.name, 'address', l.address,
               'contact_name', l.contact_name, 'contact_phone', l.contact_phone,
               'qty', o.qty, 'delivered_qty', o.delivered_qty, 'status', o.status) ORDER BY o.run_seq)
             FROM sd_store_orders o JOIN sd_locations l ON l.id = o.shop_location_id
             WHERE o.delivery_run_id = r.id), '[]'))
  FROM sd_delivery_runs r
  JOIN sd_shipments s ON s.id = r.shipment_id
  JOIN companies oc ON oc.id = r.company_id
  JOIN sd_products p ON p.id = s.product_id
  JOIN sd_destinations d ON d.id = r.destination_id
  JOIN sd_locations cd ON cd.id = d.crossdock_location_id
  WHERE r.id = p_run_id
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION sd_linehaul_task_json(p_shipment_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'type', 'linehaul', 'shipment_id', s.id, 'shipment_no', s.shipment_no, 'status', s.status,
    'owner_company', oc.name, 'product', p.name, 'unit', p.unit, 'total_qty', s.total_qty,
    'origin', jsonb_build_object('name', o.name, 'city', o.city, 'address', o.address),
    'vehicle', sd_vehicle_json(s.vehicle_id),
    'stops', (SELECT jsonb_agg(jsonb_build_object('destination_id', d.id, 'seq', d.seq, 'city', d.city,
                       'crossdock', cd.name, 'address', cd.address, 'qty', d.planned_qty, 'status', d.status) ORDER BY d.seq)
              FROM sd_destinations d JOIN sd_locations cd ON cd.id = d.crossdock_location_id
              WHERE d.shipment_id = s.id AND d.status <> 'cancelled'))
  FROM sd_shipments s
  JOIN companies oc ON oc.id = s.company_id
  JOIN sd_products p ON p.id = s.product_id
  JOIN sd_locations o ON o.id = s.origin_location_id
  WHERE s.id = p_shipment_id
$$ LANGUAGE sql STABLE;

-- Logistika hamkori: faqat unga biriktirilgan (va hamkorlik tasdiqlangan) topshiriqlar
CREATE OR REPLACE FUNCTION sd_partner_tasks(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE v_company UUID := sd_company(p_ctx);
BEGIN
  RETURN jsonb_build_object(
    'linehaul', COALESCE((SELECT jsonb_agg(sd_linehaul_task_json(s.id) ORDER BY s.created_at DESC)
                          FROM sd_shipments s
                          WHERE s.carrier_company_id = v_company AND s.company_id <> v_company
                            AND s.status NOT IN ('created','cancelled') AND sd_is_partner(s.company_id, v_company)), '[]'),
    'local', COALESCE((SELECT jsonb_agg(sd_run_task_json(r.id) ORDER BY r.created_at DESC)
                       FROM sd_delivery_runs r
                       WHERE r.carrier_company_id = v_company AND r.company_id <> v_company
                         AND r.status <> 'cancelled' AND sd_is_partner(r.company_id, v_company)), '[]'));
END $$ LANGUAGE plpgsql STABLE;

-- Haydovchi: o'ziga biriktirilgan faol topshiriqlar
CREATE OR REPLACE FUNCTION sd_driver_tasks(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE v_driver UUID := sd_driver_of_user(p_ctx);
BEGIN
  IF v_driver IS NULL THEN PERFORM sd_err('SD404', 'Haydovchi profili topilmadi'); END IF;
  RETURN jsonb_build_object(
    'linehaul', COALESCE((SELECT jsonb_agg(sd_linehaul_task_json(s.id) ORDER BY s.created_at DESC)
                          FROM sd_shipments s WHERE s.driver_id = v_driver
                            AND s.status NOT IN ('created','delivered','cancelled')), '[]'),
    'local', COALESCE((SELECT jsonb_agg(sd_run_task_json(r.id) ORDER BY r.created_at DESC)
                       FROM sd_delivery_runs r WHERE r.driver_id = v_driver
                         AND r.status IN ('planned','loaded','out_for_delivery')), '[]'));
END $$ LANGUAGE plpgsql STABLE;

-- ─────────────────────────────────────────────
-- Cross-docking kechikishi: dispetcherga ogohlantirish (cron har daqiqada)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_flag_crossdock_delays() RETURNS INT AS $$
DECLARE c RECORD; v_count INT := 0;
BEGIN
  FOR c IN
    SELECT cs.*, d.city, s.shipment_no
    FROM sd_crossdock_sessions cs
    JOIN sd_destinations d ON d.id = cs.destination_id
    JOIN sd_shipments s ON s.id = cs.shipment_id
    WHERE cs.completed_at IS NULL AND cs.delay_alerted_at IS NULL
      AND NOW() - cs.arrived_at > make_interval(mins => cs.target_minutes)
    FOR UPDATE OF cs SKIP LOCKED
  LOOP
    UPDATE sd_crossdock_sessions SET delay_alerted_at = NOW() WHERE id = c.id;
    INSERT INTO notifications(company_id, target_role, type, title, body, data)
    VALUES (c.company_id, 'dispatcher', 'crossdock_delay',
            format('Cross-docking kechikmoqda: %s', c.city),
            format('%s jo''natmasi %s cross-docking nuqtasida %s daqiqadan oshdi (maqsad: %s daqiqa)',
                   c.shipment_no, c.city, floor(extract(epoch FROM NOW() - c.arrived_at) / 60), c.target_minutes),
            jsonb_build_object('shipment_id', c.shipment_id, 'destination_id', c.destination_id, 'session_id', c.id));
    PERFORM write_audit(jsonb_build_object('company_id', c.company_id, 'role', 'system'),
                        'sd.crossdock.delay_alert', 'sd_crossdock_session', c.id,
                        jsonb_build_object('city', c.city, 'target_minutes', c.target_minutes));
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END $$ LANGUAGE plpgsql;

-- Dispetcher paneli uchun: ochiq cross-docking jarayonlari
CREATE OR REPLACE FUNCTION sd_crossdock_board(p_ctx JSONB) RETURNS JSONB AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'session_id', c.id, 'shipment_id', c.shipment_id, 'shipment_no', s.shipment_no,
    'destination_id', d.id, 'city', d.city, 'crossdock', l.name, 'status', c.status,
    'expected_qty', c.expected_qty, 'received_qty', c.received_qty, 'transferred_qty', c.transferred_qty,
    'remaining_qty', COALESCE(c.received_qty, 0) - c.transferred_qty,
    'arrived_at', c.arrived_at, 'target_minutes', c.target_minutes,
    'elapsed_minutes', floor(extract(epoch FROM NOW() - c.arrived_at) / 60),
    'is_overdue', NOW() - c.arrived_at > make_interval(mins => c.target_minutes)) ORDER BY c.arrived_at), '[]')
  FROM sd_crossdock_sessions c
  JOIN sd_destinations d ON d.id = c.destination_id
  JOIN sd_shipments s ON s.id = c.shipment_id
  JOIN sd_locations l ON l.id = c.location_id
  WHERE c.company_id = sd_company(p_ctx) AND c.completed_at IS NULL
$$ LANGUAGE sql STABLE;

-- Audit log ko'rinishi (faqat o'z kompaniyasi, rahbar/dispetcher)
CREATE OR REPLACE FUNCTION sd_audit_list(p_ctx JSONB, p_entity_id UUID DEFAULT NULL, p_limit INT DEFAULT 100) RETURNS JSONB AS $$
BEGIN
  PERFORM sd_require_manager(p_ctx);
  -- Boshqa kompaniya jo'natmasi: bo'sh ro'yxat emas, boshqa endpointlar kabi 404
  IF p_entity_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sd_shipments WHERE id = p_entity_id AND company_id = sd_company(p_ctx)) THEN
    PERFORM sd_err('SD404', 'Jo''natma topilmadi');
  END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(to_jsonb(a) || jsonb_build_object('actor_name', u.full_name) ORDER BY a.id DESC)
    FROM (SELECT * FROM audit_logs
          WHERE company_id = sd_company(p_ctx) AND action LIKE 'sd.%'
            AND (p_entity_id IS NULL OR entity_id = p_entity_id
                 -- jo'natma bo'yicha: uning yo'nalishlari, sessiyalari, reyslari va buyurtmalari ham
                 OR entity_id IN (SELECT id FROM sd_destinations WHERE shipment_id = p_entity_id
                                  UNION ALL SELECT id FROM sd_crossdock_sessions WHERE shipment_id = p_entity_id
                                  UNION ALL SELECT id FROM sd_delivery_runs WHERE shipment_id = p_entity_id
                                  UNION ALL SELECT id FROM sd_store_orders WHERE shipment_id = p_entity_id))
          ORDER BY id DESC LIMIT LEAST(GREATEST(p_limit, 1), 500)) a
    LEFT JOIN users u ON u.id = a.actor_id), '[]');
END $$ LANGUAGE plpgsql STABLE;

-- ─────────────────────────────────────────────
-- Xavfsizlik: funksiyalarni faqat backend (service_role) chaqira oladi.
-- Anon/authenticated kalit bilan /rpc orqali chaqirish yopiladi.
-- ─────────────────────────────────────────────
DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND (p.proname LIKE 'sd\_%' OR p.proname IN ('write_audit','forbid_mutation'))
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;
