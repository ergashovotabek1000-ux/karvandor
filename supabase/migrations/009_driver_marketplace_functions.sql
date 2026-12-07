-- ============================================================
-- KARVANDOR — Migration 009: Haydovchi ilovasi va marketplace biznes qoidalari
--
-- Smart Distribution bilan bir xil yondashuv: barcha tekshiruv, holat o'tishlari va audit
-- shu funksiyalarda; Express faqat JWT'dan p_ctx ni to'ldirib chaqiradi.
-- p_ctx = {"company_id": "...", "user_id": "...", "role": "..."} (faqat JWT'dan, body'dan emas)
-- Xato kodlari: SD400 (noto'g'ri ma'lumot), SD403 (ruxsat yo'q), SD404 (topilmadi), SD409 (holat to'qnashuvi)
-- ============================================================

-- ─────────────────────────────────────────────
-- Umumiy yordamchilar
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION mp_text(p_val TEXT, p_field TEXT, p_max INT, p_required BOOLEAN DEFAULT false) RETURNS TEXT AS $$
DECLARE v TEXT := NULLIF(trim(COALESCE(p_val, '')), '');
BEGIN
  IF v IS NULL AND p_required THEN PERFORM sd_err('SD400', format('%s kiritilishi shart', p_field)); END IF;
  IF v IS NOT NULL AND length(v) > p_max THEN PERFORM sd_err('SD400', format('%s juda uzun (%s belgigacha)', p_field, p_max)); END IF;
  RETURN v;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION mp_check_region(p_province TEXT, p_district TEXT, p_allow_whole BOOLEAN DEFAULT false) RETURNS VOID AS $$
BEGIN
  IF p_district IS NULL AND p_allow_whole THEN
    IF NOT EXISTS (SELECT 1 FROM mp_regions WHERE province = p_province) THEN
      PERFORM sd_err('SD400', format('Noma''lum viloyat: %s', COALESCE(p_province, '-')));
    END IF;
  ELSIF NOT EXISTS (SELECT 1 FROM mp_regions WHERE province = p_province AND district = p_district) THEN
    PERFORM sd_err('SD400', format('Noma''lum hudud: %s, %s', COALESCE(p_province, '-'), COALESCE(p_district, '-')));
  END IF;
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION mp_regions_json() RETURNS JSONB AS $$
  SELECT COALESCE(jsonb_object_agg(province, districts), '{}') FROM (
    SELECT province, jsonb_agg(district ORDER BY sort, district) AS districts, MIN(sort) s
    FROM mp_regions GROUP BY province ORDER BY province) x
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION mp_regions_list(p_ctx JSONB) RETURNS JSONB AS $$
  SELECT mp_regions_json()
$$ LANGUAGE sql STABLE;

-- Sotuvchi shu hududga yetkazadimi (viloyat yoki aniq tuman bo'yicha)
CREATE OR REPLACE FUNCTION mp_serves(p_company UUID, p_province TEXT, p_district TEXT) RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM mp_service_zones z JOIN mp_supplier_profiles sp ON sp.company_id = z.company_id AND sp.is_active
                 WHERE z.company_id = p_company AND z.province = p_province AND (z.district IS NULL OR z.district = p_district))
$$ LANGUAGE sql STABLE;

-- Reklama shu hududdagi do'konga ko'rinadimi
CREATE OR REPLACE FUNCTION mp_ad_matches(p_ad UUID, p_province TEXT, p_district TEXT) RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM mp_ad_regions r
                 WHERE r.ad_id = p_ad AND r.province = p_province AND (r.district IS NULL OR r.district = p_district))
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION mp_ad_state(a mp_ads) RETURNS TEXT AS $$
  SELECT CASE WHEN a.status = 'paused' THEN 'paused'
              WHEN CURRENT_DATE < a.starts_on THEN 'scheduled'
              WHEN CURRENT_DATE > a.ends_on THEN 'ended'
              ELSE 'live' END
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION mp_ad_json(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', a.id, 'ad_no', a.ad_no, 'advertiser_company_id', a.advertiser_company_id, 'advertiser', c.name,
    'link_company_id', a.link_company_id, 'title', a.title, 'body', a.body, 'cta', a.cta, 'tone', a.tone,
    'image_data', a.image_data, 'starts_on', a.starts_on, 'ends_on', a.ends_on, 'status', a.status,
    'state', mp_ad_state(a), 'views', a.views, 'clicks', a.clicks,
    'regions', COALESCE((SELECT jsonb_agg(jsonb_build_object('province', r.province, 'district', r.district)
                                          ORDER BY r.province, r.district NULLS FIRST)
                         FROM mp_ad_regions r WHERE r.ad_id = a.id), '[]'))
  FROM mp_ads a JOIN companies c ON c.id = a.advertiser_company_id WHERE a.id = p_id
$$ LANGUAGE sql STABLE;

-- Do'kon egasi (faqat shop_owner roli)
CREATE OR REPLACE FUNCTION mp_shop_of(p_ctx JSONB) RETURNS mp_shops AS $$
DECLARE s mp_shops;
BEGIN
  IF p_ctx->>'role' IS DISTINCT FROM 'shop_owner' THEN PERFORM sd_err('SD403', 'Bu amal faqat do''kon egasi uchun'); END IF;
  SELECT * INTO s FROM mp_shops WHERE owner_user_id = sd_user(p_ctx);
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Do''kon ro''yxatdan o''tmagan'); END IF;
  RETURN s;
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION mp_require_superadmin(p_ctx JSONB) RETURNS VOID AS $$
BEGIN
  IF p_ctx->>'role' IS DISTINCT FROM 'superadmin' THEN PERFORM sd_err('SD403', 'Faqat Superadmin uchun'); END IF;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION mp_order_event(p_ctx JSONB, p_order UUID, p_from TEXT, p_to TEXT, p_reason TEXT DEFAULT NULL) RETURNS VOID AS $$
  INSERT INTO mp_order_events(order_id, from_status, to_status, reason, actor_id, actor_role)
  VALUES (p_order, p_from, p_to, p_reason, sd_user(p_ctx), p_ctx->>'role')
$$ LANGUAGE sql;

-- Audit: buyurtma bo'yicha yozuv sotuvchi kompaniyasi nomidan saqlanadi (sotuvchi o'z tarixini ko'radi)
CREATE OR REPLACE FUNCTION mp_audit(p_ctx JSONB, p_company UUID, p_action TEXT, p_entity TEXT, p_id UUID, p_data JSONB DEFAULT '{}') RETURNS VOID AS $$
BEGIN
  PERFORM write_audit(jsonb_build_object('company_id', p_company, 'user_id', p_ctx->>'user_id', 'role', p_ctx->>'role'),
                      p_action, p_entity, p_id, p_data);
END $$ LANGUAGE plpgsql;

-- Oxirgi joylashuv (UI qancha oldin yangilanganini ko'rsatadi)
CREATE OR REPLACE FUNCTION drv_last_position(p_driver UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object('lat', lat, 'lng', lng, 'accuracy_m', accuracy_m, 'recorded_at', recorded_at)
  FROM drv_positions WHERE driver_id = p_driver
  ORDER BY recorded_at DESC LIMIT 1
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION mp_order_json(p_id UUID, p_for TEXT) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', o.id, 'order_no', o.order_no, 'status', o.status, 'status_reason', o.status_reason,
    'delivery_date', o.delivery_date, 'total_sum', o.total_sum, 'note', o.note,
    'created_at', o.created_at, 'accepted_at', o.accepted_at, 'departed_at', o.departed_at,
    'arrived_at', o.arrived_at, 'received_at', o.received_at, 'handed_over_at', o.handed_over_at,
    -- tasdiq kodi faqat do'konga ko'rinadi: haydovchi uni do'kondan eshitib kiritadi
    'confirm_code', CASE WHEN p_for = 'shop' THEN o.confirm_code END,
    'supplier', jsonb_build_object('id', c.id, 'name', c.name),
    'shop', jsonb_build_object('id', s.id, 'name', s.name, 'address', s.address, 'phone', s.phone,
                               'owner_name', s.owner_name, 'province', s.province, 'district', s.district,
                               'lat', s.lat, 'lng', s.lng),
    'driver', CASE WHEN o.driver_id IS NULL THEN NULL ELSE (
       SELECT jsonb_build_object('id', d.id, 'name', u.full_name, 'phone', u.phone) FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.id = o.driver_id) END,
    'vehicle', CASE WHEN o.vehicle_id IS NULL THEN NULL ELSE (
       SELECT jsonb_build_object('id', v.id, 'plate_number', v.plate_number, 'model', v.model, 'type', v.type) FROM vehicles v WHERE v.id = o.vehicle_id) END,
    'position', CASE WHEN o.driver_id IS NOT NULL AND o.status IN ('out_for_delivery','arrived') THEN drv_last_position(o.driver_id) END,
    'lines', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', l.id, 'product_id', l.product_id, 'name', l.name, 'pack', l.pack,
                         'price', l.price, 'qty', l.qty, 'received_qty', l.received_qty, 'condition', l.condition, 'note', l.note)
                       ORDER BY l.name) FROM mp_order_lines l WHERE l.order_id = o.id), '[]'),
    'events', COALESCE((SELECT jsonb_agg(jsonb_build_object('to', e.to_status, 'from', e.from_status, 'reason', e.reason, 'at', e.created_at) ORDER BY e.id)
                        FROM mp_order_events e WHERE e.order_id = o.id), '[]'))
  FROM mp_orders o JOIN companies c ON c.id = o.supplier_company_id JOIN mp_shops s ON s.id = o.shop_id
  WHERE o.id = p_id
$$ LANGUAGE sql STABLE;

-- ─────────────────────────────────────────────
-- Do'kon: ro'yxatdan o'tish va profil
-- ─────────────────────────────────────────────
-- Telegram imzosi backend'da tekshirilgandan keyin chaqiriladi.
CREATE OR REPLACE FUNCTION mp_register_shop(p_telegram_id BIGINT, p_username TEXT, p_data JSONB) RETURNS JSONB AS $$
DECLARE u users; v_name TEXT; v_prov TEXT; v_dist TEXT; v_shop UUID; v_lat NUMERIC; v_lng NUMERIC;
BEGIN
  IF p_telegram_id IS NULL THEN PERFORM sd_err('SD400', 'Telegram foydalanuvchisi aniqlanmadi'); END IF;
  v_name := mp_text(p_data->>'name', 'Do''kon nomi', 120, true);
  v_prov := mp_text(p_data->>'province', 'Viloyat', 60, true);
  v_dist := mp_text(p_data->>'district', 'Tuman', 60, true);
  PERFORM mp_check_region(v_prov, v_dist);
  IF NULLIF(p_data->>'inn', '') IS NOT NULL AND (p_data->>'inn') !~ '^\d{9}$' THEN PERFORM sd_err('SD400', 'STIR 9 xonali raqam bo''lishi kerak'); END IF;
  BEGIN
    v_lat := NULLIF(p_data->>'lat', '')::NUMERIC; v_lng := NULLIF(p_data->>'lng', '')::NUMERIC;
  EXCEPTION WHEN others THEN PERFORM sd_err('SD400', 'Koordinatalar noto''g''ri');
  END;
  IF (v_lat IS NULL) <> (v_lng IS NULL) OR v_lat NOT BETWEEN -90 AND 90 OR v_lng NOT BETWEEN -180 AND 180 THEN
    PERFORM sd_err('SD400', 'Koordinatalar noto''g''ri');
  END IF;

  SELECT * INTO u FROM users WHERE telegram_id = p_telegram_id;
  IF FOUND AND u.role <> 'shop_owner' THEN
    PERFORM sd_err('SD409', 'Bu Telegram akkaunt boshqa rolga biriktirilgan (haydovchi yoki xodim)');
  END IF;
  IF FOUND AND EXISTS (SELECT 1 FROM mp_shops WHERE owner_user_id = u.id) THEN
    PERFORM sd_err('SD409', 'Bu akkauntda do''kon allaqachon ro''yxatdan o''tgan');
  END IF;
  IF NOT FOUND THEN
    INSERT INTO users(telegram_id, telegram_username, full_name, phone, role, is_verified)
    VALUES (p_telegram_id, p_username, COALESCE(mp_text(p_data->>'owner_name', 'Egasi', 120), v_name),
            mp_text(p_data->>'phone', 'Telefon', 30), 'shop_owner', false)
    RETURNING * INTO u;
  END IF;
  INSERT INTO mp_shops(owner_user_id, name, owner_name, phone, shop_type, inn, province, district, address, lat, lng)
  VALUES (u.id, v_name, mp_text(p_data->>'owner_name', 'Egasi', 120), mp_text(p_data->>'phone', 'Telefon', 30),
          mp_text(p_data->>'shop_type', 'Do''kon turi', 60), NULLIF(p_data->>'inn', ''), v_prov, v_dist,
          mp_text(p_data->>'address', 'Manzil', 300), v_lat, v_lng)
  RETURNING id INTO v_shop;
  PERFORM write_audit(jsonb_build_object('user_id', u.id, 'role', 'shop_owner'), 'mp.shop.register', 'mp_shop', v_shop,
                      jsonb_build_object('name', v_name, 'province', v_prov, 'district', v_dist));
  RETURN jsonb_build_object('id', u.id, 'role', u.role, 'company_id', NULL, 'full_name', u.full_name, 'shop_id', v_shop);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION mp_shop_update(p_ctx JSONB, p_data JSONB) RETURNS JSONB AS $$
DECLARE s mp_shops := mp_shop_of(p_ctx); v_prov TEXT; v_dist TEXT; v_lat NUMERIC; v_lng NUMERIC;
BEGIN
  v_prov := COALESCE(mp_text(p_data->>'province', 'Viloyat', 60), s.province);
  v_dist := COALESCE(mp_text(p_data->>'district', 'Tuman', 60), s.district);
  PERFORM mp_check_region(v_prov, v_dist);
  BEGIN
    v_lat := COALESCE(NULLIF(p_data->>'lat', '')::NUMERIC, s.lat); v_lng := COALESCE(NULLIF(p_data->>'lng', '')::NUMERIC, s.lng);
  EXCEPTION WHEN others THEN PERFORM sd_err('SD400', 'Koordinatalar noto''g''ri');
  END;
  UPDATE mp_shops SET name = COALESCE(mp_text(p_data->>'name', 'Do''kon nomi', 120), name),
         address = COALESCE(mp_text(p_data->>'address', 'Manzil', 300), address),
         phone = COALESCE(mp_text(p_data->>'phone', 'Telefon', 30), phone),
         province = v_prov, district = v_dist, lat = v_lat, lng = v_lng
   WHERE id = s.id;
  PERFORM write_audit(p_ctx, 'mp.shop.update', 'mp_shop', s.id, jsonb_build_object('province', v_prov, 'district', v_dist));
  RETURN mp_shop_home(p_ctx);
END $$ LANGUAGE plpgsql;

-- Do'kon bosh sahifasi: faqat shu hududga yetkazadigan sotuvchilar, ularning katalogi, takliflari,
-- hududga mos faol reklamalar va faol buyurtmalar. Reklama ko'rishlari hisoblanadi.
CREATE OR REPLACE FUNCTION mp_shop_home(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE s mp_shops := mp_shop_of(p_ctx); v_ads JSONB;
BEGIN
  WITH live AS (
    SELECT a.id FROM mp_ads a
    WHERE mp_ad_state(a) = 'live' AND mp_ad_matches(a.id, s.province, s.district)
    ORDER BY a.created_at DESC LIMIT 10
  ), upd AS (UPDATE mp_ads SET views = views + 1 WHERE id IN (SELECT id FROM live) RETURNING id)
  SELECT COALESCE(jsonb_agg(mp_ad_json(id) - 'views' - 'clicks'), '[]') INTO v_ads FROM upd;

  RETURN jsonb_build_object(
    'shop', to_jsonb(s) - 'owner_user_id',
    'regions', mp_regions_json(),
    'ads', v_ads,
    'suppliers', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'delivery_days', sp.delivery_days,
                             'min_order_sum', sp.min_order_sum, 'rating', sp.rating) ORDER BY c.name)
                           FROM mp_supplier_profiles sp JOIN companies c ON c.id = sp.company_id
                           WHERE sp.is_active AND mp_serves(c.id, s.province, s.district)), '[]'),
    'products', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'supplier_id', p.company_id, 'supplier', c.name,
                            'name', p.name, 'pack', p.pack, 'category', p.category, 'price', p.price, 'old_price', p.old_price)
                            ORDER BY (p.old_price IS NULL), c.name, p.name)
                          FROM mp_products p JOIN companies c ON c.id = p.company_id
                          WHERE p.is_active AND mp_serves(p.company_id, s.province, s.district)), '[]'),
    'offers', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', f.id, 'supplier_id', f.company_id, 'supplier', c.name,
                          'title', f.title, 'details', f.details, 'valid_until', f.valid_until) ORDER BY f.valid_until NULLS LAST)
                        FROM mp_offers f JOIN companies c ON c.id = f.company_id
                        WHERE f.is_active AND (f.valid_until IS NULL OR f.valid_until >= CURRENT_DATE)
                          AND mp_serves(f.company_id, s.province, s.district)), '[]'),
    'active_orders', COALESCE((SELECT jsonb_agg(mp_order_json(o.id, 'shop') ORDER BY o.created_at DESC)
                               FROM mp_orders o WHERE o.shop_id = s.id AND o.status IN ('out_for_delivery','arrived')), '[]'));
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION mp_ad_click(p_ctx JSONB, p_ad_id UUID) RETURNS JSONB AS $$
DECLARE s mp_shops := mp_shop_of(p_ctx);
BEGIN
  UPDATE mp_ads SET clicks = clicks + 1 WHERE id = p_ad_id AND mp_ad_matches(id, s.province, s.district);
  RETURN jsonb_build_object('ok', FOUND);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Do'kon: buyurtma
-- ─────────────────────────────────────────────
-- Narx va jami summa faqat bazadagi narxdan hisoblanadi (mijoz yuborgan narx ishlatilmaydi).
CREATE OR REPLACE FUNCTION mp_place_order(p_ctx JSONB, p_supplier UUID, p_lines JSONB, p_delivery_date DATE,
                                          p_note TEXT DEFAULT NULL, p_key TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE
  s mp_shops := mp_shop_of(p_ctx); sp mp_supplier_profiles; v_order UUID; v_total BIGINT := 0; l JSONB; p mp_products;
  v_qty INT; v_existing UUID; v_count INT := 0;
BEGIN
  IF p_key IS NOT NULL THEN
    SELECT id INTO v_existing FROM mp_orders WHERE shop_id = s.id AND idempotency_key = p_key;
    IF FOUND THEN RETURN mp_order_json(v_existing, 'shop'); END IF;
  END IF;
  SELECT * INTO sp FROM mp_supplier_profiles WHERE company_id = p_supplier AND is_active;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Sotuvchi topilmadi'); END IF;
  IF NOT mp_serves(p_supplier, s.province, s.district) THEN
    PERFORM sd_err('SD403', 'Bu sotuvchi sizning hududingizga yetkazib bermaydi');
  END IF;
  IF jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 OR jsonb_array_length(p_lines) > 100 THEN
    PERFORM sd_err('SD400', 'Buyurtmada kamida bitta mahsulot bo''lishi kerak');
  END IF;
  IF p_delivery_date IS NOT NULL AND (p_delivery_date < CURRENT_DATE OR p_delivery_date > CURRENT_DATE + 30) THEN
    PERFORM sd_err('SD400', 'Yetkazish sanasi bugundan 30 kungacha bo''lishi kerak');
  END IF;

  INSERT INTO mp_orders(order_no, shop_id, supplier_company_id, delivery_date, total_sum, confirm_code, note, idempotency_key)
  VALUES ('B-' || lpad(nextval('mp_order_no_seq')::TEXT, 6, '0'), s.id, p_supplier, p_delivery_date, 0,
          lpad((floor(random() * 10000))::INT::TEXT, 4, '0'), mp_text(p_note, 'Izoh', 500), p_key)
  RETURNING id INTO v_order;

  FOR l IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
    v_qty := sd_int(l->>'qty', 'Miqdor', 1);
    IF v_qty > 10000 THEN PERFORM sd_err('SD400', 'Miqdor juda katta'); END IF;
    BEGIN
      SELECT * INTO p FROM mp_products WHERE id = (l->>'product_id')::UUID;
    EXCEPTION WHEN invalid_text_representation THEN PERFORM sd_err('SD400', 'Mahsulot noto''g''ri');
    END;
    IF NOT FOUND OR p.company_id <> p_supplier OR NOT p.is_active THEN
      PERFORM sd_err('SD400', 'Mahsulot bu sotuvchida mavjud emas');
    END IF;
    IF EXISTS (SELECT 1 FROM mp_order_lines WHERE order_id = v_order AND product_id = p.id) THEN
      PERFORM sd_err('SD400', format('%s ikki marta kiritilgan', p.name));
    END IF;
    INSERT INTO mp_order_lines(order_id, product_id, name, pack, price, qty) VALUES (v_order, p.id, p.name, p.pack, p.price, v_qty);
    v_total := v_total + p.price * v_qty; v_count := v_count + 1;
  END LOOP;
  IF v_total < sp.min_order_sum THEN
    PERFORM sd_err('SD400', format('Minimal buyurtma summasi %s so''m (hozir %s so''m)', sp.min_order_sum, v_total));
  END IF;
  UPDATE mp_orders SET total_sum = v_total WHERE id = v_order;
  PERFORM mp_order_event(p_ctx, v_order, NULL, 'new');
  PERFORM mp_audit(p_ctx, p_supplier, 'mp.order.create', 'mp_order', v_order,
                   jsonb_build_object('shop', s.name, 'total_sum', v_total, 'lines', v_count));
  RETURN mp_order_json(v_order, 'shop');
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION mp_shop_orders(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE s mp_shops := mp_shop_of(p_ctx);
BEGIN
  RETURN COALESCE((SELECT jsonb_agg(mp_order_json(o.id, 'shop') ORDER BY o.created_at DESC)
                   FROM (SELECT id, created_at FROM mp_orders WHERE shop_id = s.id ORDER BY created_at DESC LIMIT 50) o), '[]');
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION mp_shop_order(p_ctx JSONB, p_order_id UUID) RETURNS JSONB AS $$
DECLARE s mp_shops := mp_shop_of(p_ctx);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM mp_orders WHERE id = p_order_id AND shop_id = s.id) THEN
    PERFORM sd_err('SD404', 'Buyurtma topilmadi');
  END IF;
  RETURN mp_order_json(p_order_id, 'shop');
END $$ LANGUAGE plpgsql STABLE;

-- Yukni qabul qilish: har bir pozitsiya bo'yicha miqdor va holat. Farq bo'lsa izoh shart.
CREATE OR REPLACE FUNCTION mp_shop_receive(p_ctx JSONB, p_order_id UUID, p_lines JSONB, p_note TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE
  s mp_shops := mp_shop_of(p_ctx); o mp_orders; l mp_order_lines; inp JSONB; v_qty INT; v_cond TEXT;
  v_diff INT := 0; v_total_rcv INT := 0; v_status TEXT;
BEGIN
  SELECT * INTO o FROM mp_orders WHERE id = p_order_id AND shop_id = s.id FOR UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Buyurtma topilmadi'); END IF;
  IF o.status IN ('received','partial') THEN PERFORM sd_err('SD409', 'Bu buyurtma allaqachon qabul qilingan'); END IF;
  IF o.status NOT IN ('out_for_delivery','arrived') THEN
    PERFORM sd_err('SD409', 'Qabul faqat yuk yo''lda yoki yetib kelganda mumkin');
  END IF;
  IF jsonb_typeof(p_lines) <> 'array' THEN PERFORM sd_err('SD400', 'Pozitsiyalar ro''yxati kerak'); END IF;

  FOR l IN SELECT * FROM mp_order_lines WHERE order_id = o.id ORDER BY name FOR UPDATE LOOP
    SELECT e INTO inp FROM jsonb_array_elements(p_lines) e WHERE e->>'line_id' = l.id::TEXT LIMIT 1;
    IF inp IS NULL THEN PERFORM sd_err('SD400', format('%s bo''yicha qabul miqdori kiritilmagan', l.name)); END IF;
    v_qty := sd_int(inp->>'received_qty', l.name || ' miqdori', 0);
    IF v_qty > l.qty THEN PERFORM sd_err('SD400', format('%s: qabul (%s) buyurtmadan (%s) ko''p bo''lmasin', l.name, v_qty, l.qty)); END IF;
    v_cond := COALESCE(NULLIF(inp->>'condition', ''), CASE WHEN v_qty < l.qty THEN 'short' ELSE 'ok' END);
    IF v_cond NOT IN ('ok','short','damaged') THEN PERFORM sd_err('SD400', 'Holat: ok, short yoki damaged'); END IF;
    IF v_qty < l.qty AND v_cond = 'ok' THEN v_cond := 'short'; END IF;
    IF v_qty < l.qty OR v_cond <> 'ok' THEN v_diff := v_diff + 1; END IF;
    v_total_rcv := v_total_rcv + v_qty;
    UPDATE mp_order_lines SET received_qty = v_qty, condition = v_cond, note = mp_text(inp->>'note', 'Izoh', 300) WHERE id = l.id;
  END LOOP;

  IF v_diff > 0 AND mp_text(p_note, 'Izoh', 500) IS NULL
     AND NOT EXISTS (SELECT 1 FROM mp_order_lines WHERE order_id = o.id AND note IS NOT NULL) THEN
    PERFORM sd_err('SD400', 'Kamomad yoki shikast bo''lsa sababini yozing');
  END IF;
  v_status := CASE WHEN v_total_rcv = 0 THEN 'rejected' WHEN v_diff = 0 THEN 'received' ELSE 'partial' END;
  UPDATE mp_orders SET status = v_status, received_at = NOW(),
         arrived_at = COALESCE(arrived_at, NOW()), status_reason = mp_text(p_note, 'Izoh', 500)
   WHERE id = o.id;
  PERFORM mp_order_event(p_ctx, o.id, o.status, v_status, mp_text(p_note, 'Izoh', 500));
  PERFORM mp_audit(p_ctx, o.supplier_company_id, 'mp.order.receive', 'mp_order', o.id,
                   jsonb_build_object('result', v_status, 'lines_with_difference', v_diff));
  RETURN mp_order_json(o.id, 'shop');
END $$ LANGUAGE plpgsql;

-- Do'kon buyurtmani bekor qiladi (sotuvchi qabul qilmagan bo'lsa) yoki yetib kelgan yukni butunlay rad etadi
CREATE OR REPLACE FUNCTION mp_shop_cancel(p_ctx JSONB, p_order_id UUID, p_reason TEXT) RETURNS JSONB AS $$
DECLARE s mp_shops := mp_shop_of(p_ctx); o mp_orders; v_to TEXT;
BEGIN
  SELECT * INTO o FROM mp_orders WHERE id = p_order_id AND shop_id = s.id FOR UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Buyurtma topilmadi'); END IF;
  IF mp_text(p_reason, 'Sabab', 500) IS NULL THEN PERFORM sd_err('SD400', 'Sabab kiritilishi shart'); END IF;
  v_to := CASE WHEN o.status IN ('new','accepted') THEN 'cancelled'
               WHEN o.status IN ('out_for_delivery','arrived') THEN 'rejected' END;
  IF v_to IS NULL THEN PERFORM sd_err('SD409', 'Bu holatdagi buyurtmani bekor qilib bo''lmaydi'); END IF;
  UPDATE mp_orders SET status = v_to, status_reason = p_reason,
         received_at = CASE WHEN v_to = 'rejected' THEN NOW() END WHERE id = o.id;
  UPDATE mp_order_lines SET received_qty = 0, condition = 'short' WHERE order_id = o.id AND v_to = 'rejected';
  PERFORM mp_order_event(p_ctx, o.id, o.status, v_to, p_reason);
  PERFORM mp_audit(p_ctx, o.supplier_company_id, 'mp.order.' || v_to, 'mp_order', o.id, jsonb_build_object('reason', p_reason));
  RETURN mp_order_json(o.id, 'shop');
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Sotuvchi (ishlab chiqaruvchi kompaniya: rahbar yoki dispetcher)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION mp_supplier_dashboard(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE v_company UUID := sd_company(p_ctx);
BEGIN
  PERFORM sd_require_manager(p_ctx);
  RETURN jsonb_build_object(
    'profile', (SELECT to_jsonb(sp) FROM mp_supplier_profiles sp WHERE sp.company_id = v_company),
    'regions', mp_regions_json(),
    'zones', COALESCE((SELECT jsonb_agg(jsonb_build_object('province', province, 'district', district) ORDER BY province, district NULLS FIRST)
                       FROM mp_service_zones WHERE company_id = v_company), '[]'),
    'products', COALESCE((SELECT jsonb_agg(to_jsonb(p) - 'company_id' ORDER BY p.category, p.name) FROM mp_products p WHERE p.company_id = v_company), '[]'),
    'offers', COALESCE((SELECT jsonb_agg(to_jsonb(f) - 'company_id' ORDER BY f.created_at DESC) FROM mp_offers f WHERE f.company_id = v_company), '[]'),
    'orders', COALESCE((SELECT jsonb_agg(mp_order_json(o.id, 'supplier') ORDER BY o.created_at DESC)
                        FROM (SELECT id, created_at FROM mp_orders WHERE supplier_company_id = v_company
                              ORDER BY (status IN ('new','accepted','out_for_delivery','arrived')) DESC, created_at DESC LIMIT 100) o), '[]'),
    'vehicles', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', v.id, 'plate_number', v.plate_number, 'model', v.model,
                            'type', v.type, 'capacity_tons', v.capacity_tons, 'driver', u.full_name) ORDER BY v.plate_number)
                          FROM vehicles v JOIN drivers d ON d.id = v.driver_id JOIN users u ON u.id = d.user_id
                          WHERE v.company_id = v_company AND v.is_approved AND v.status <> 'inactive'), '[]'));
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION mp_supplier_lock(p_ctx JSONB, p_order_id UUID) RETURNS mp_orders AS $$
DECLARE o mp_orders;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  SELECT * INTO o FROM mp_orders WHERE id = p_order_id AND supplier_company_id = sd_company(p_ctx) FOR UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Buyurtma topilmadi'); END IF;
  RETURN o;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION mp_supplier_accept(p_ctx JSONB, p_order_id UUID) RETURNS JSONB AS $$
DECLARE o mp_orders := mp_supplier_lock(p_ctx, p_order_id);
BEGIN
  IF o.status <> 'new' THEN PERFORM sd_err('SD409', 'Faqat yangi buyurtmani qabul qilish mumkin'); END IF;
  UPDATE mp_orders SET status = 'accepted', accepted_at = NOW() WHERE id = o.id;
  PERFORM mp_order_event(p_ctx, o.id, 'new', 'accepted');
  PERFORM write_audit(p_ctx, 'mp.order.accept', 'mp_order', o.id, '{}');
  RETURN mp_order_json(o.id, 'supplier');
END $$ LANGUAGE plpgsql;

-- Transport (va uning haydovchisi) biriktiriladi: buyurtma yo'lga chiqadi, haydovchi ilovasida ko'rinadi
CREATE OR REPLACE FUNCTION mp_supplier_assign(p_ctx JSONB, p_order_id UUID, p_vehicle_id UUID) RETURNS JSONB AS $$
DECLARE o mp_orders := mp_supplier_lock(p_ctx, p_order_id); v vehicles;
BEGIN
  IF o.status NOT IN ('new','accepted') THEN PERFORM sd_err('SD409', 'Transport faqat yo''lga chiqmagan buyurtmaga biriktiriladi'); END IF;
  SELECT * INTO v FROM vehicles WHERE id = p_vehicle_id AND company_id = o.supplier_company_id;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Transport topilmadi (faqat o''z kompaniyangiz transporti)'); END IF;
  IF NOT v.is_approved THEN PERFORM sd_err('SD409', 'Transport tasdiqlanmagan'); END IF;
  IF v.driver_id IS NULL THEN PERFORM sd_err('SD409', 'Transportga haydovchi biriktirilmagan'); END IF;
  UPDATE mp_orders SET status = 'out_for_delivery', vehicle_id = v.id, driver_id = v.driver_id,
         accepted_at = COALESCE(accepted_at, NOW()), departed_at = NOW() WHERE id = o.id;
  PERFORM mp_order_event(p_ctx, o.id, o.status, 'out_for_delivery');
  PERFORM write_audit(p_ctx, 'mp.order.assign', 'mp_order', o.id, jsonb_build_object('vehicle', v.plate_number));
  RETURN mp_order_json(o.id, 'supplier');
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION mp_supplier_cancel(p_ctx JSONB, p_order_id UUID, p_reason TEXT) RETURNS JSONB AS $$
DECLARE o mp_orders := mp_supplier_lock(p_ctx, p_order_id);
BEGIN
  IF mp_text(p_reason, 'Sabab', 500) IS NULL THEN PERFORM sd_err('SD400', 'Sabab kiritilishi shart'); END IF;
  IF o.status NOT IN ('new','accepted') THEN PERFORM sd_err('SD409', 'Yo''lga chiqqan buyurtmani bekor qilib bo''lmaydi'); END IF;
  UPDATE mp_orders SET status = 'cancelled', status_reason = p_reason WHERE id = o.id;
  PERFORM mp_order_event(p_ctx, o.id, o.status, 'cancelled', p_reason);
  PERFORM write_audit(p_ctx, 'mp.order.cancel', 'mp_order', o.id, jsonb_build_object('reason', p_reason));
  RETURN mp_order_json(o.id, 'supplier');
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION mp_supplier_product_save(p_ctx JSONB, p_data JSONB) RETURNS JSONB AS $$
DECLARE v_company UUID := sd_company(p_ctx); v_id UUID; v_price BIGINT; v_old BIGINT;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  v_price := sd_int(p_data->>'price', 'Narx', 1);
  v_old := CASE WHEN NULLIF(p_data->>'old_price', '') IS NULL THEN NULL ELSE sd_int(p_data->>'old_price', 'Eski narx', 1) END;
  IF v_old IS NOT NULL AND v_old <= v_price THEN PERFORM sd_err('SD400', 'Eski narx yangi narxdan katta bo''lishi kerak'); END IF;
  IF COALESCE(p_data->>'category', '') NOT IN ('un','yog','sut','shakar','choy','non','boshqa') THEN
    PERFORM sd_err('SD400', 'Kategoriya noto''g''ri');
  END IF;
  IF NULLIF(p_data->>'id', '') IS NOT NULL THEN
    UPDATE mp_products SET name = mp_text(p_data->>'name', 'Nomi', 120, true), pack = mp_text(p_data->>'pack', 'Qadoq', 60, true),
           category = p_data->>'category', price = v_price, old_price = v_old,
           is_active = COALESCE((p_data->>'is_active')::BOOLEAN, is_active)
     WHERE id = (p_data->>'id')::UUID AND company_id = v_company RETURNING id INTO v_id;
    IF v_id IS NULL THEN PERFORM sd_err('SD404', 'Mahsulot topilmadi'); END IF;
  ELSE
    INSERT INTO mp_products(company_id, name, pack, category, price, old_price, is_active)
    VALUES (v_company, mp_text(p_data->>'name', 'Nomi', 120, true), mp_text(p_data->>'pack', 'Qadoq', 60, true),
            p_data->>'category', v_price, v_old, COALESCE((p_data->>'is_active')::BOOLEAN, true))
    RETURNING id INTO v_id;
  END IF;
  PERFORM write_audit(p_ctx, 'mp.product.save', 'mp_product', v_id, jsonb_build_object('price', v_price));
  RETURN mp_supplier_dashboard(p_ctx);
EXCEPTION WHEN unique_violation THEN
  PERFORM sd_err('SD409', 'Bunday nom va qadoqdagi mahsulot allaqachon bor');
END $$ LANGUAGE plpgsql;

-- Yetkazish hududlari va sotuvchi shartlari (to'liq almashtiriladi)
CREATE OR REPLACE FUNCTION mp_supplier_settings_set(p_ctx JSONB, p_data JSONB) RETURNS JSONB AS $$
DECLARE v_company UUID := sd_company(p_ctx); z JSONB;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  INSERT INTO mp_supplier_profiles(company_id, delivery_days, min_order_sum)
  VALUES (v_company, COALESCE(mp_text(p_data->>'delivery_days', 'Yetkazish kunlari', 60), 'Har kuni'),
          CASE WHEN NULLIF(p_data->>'min_order_sum', '') IS NULL THEN 0 ELSE sd_int(p_data->>'min_order_sum', 'Minimal summa', 0) END)
  ON CONFLICT (company_id) DO UPDATE SET delivery_days = EXCLUDED.delivery_days, min_order_sum = EXCLUDED.min_order_sum;
  IF p_data ? 'zones' THEN
    IF jsonb_typeof(p_data->'zones') <> 'array' THEN PERFORM sd_err('SD400', 'Hududlar ro''yxati kerak'); END IF;
    DELETE FROM mp_service_zones WHERE company_id = v_company;
    FOR z IN SELECT * FROM jsonb_array_elements(p_data->'zones') LOOP
      PERFORM mp_check_region(z->>'province', NULLIF(z->>'district', ''), true);
      INSERT INTO mp_service_zones(company_id, province, district) VALUES (v_company, z->>'province', NULLIF(z->>'district', ''))
      ON CONFLICT DO NOTHING;
    END LOOP;
  END IF;
  PERFORM write_audit(p_ctx, 'mp.supplier.settings', 'company', v_company, p_data - 'zones');
  RETURN mp_supplier_dashboard(p_ctx);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Haydovchi
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION drv_me(p_ctx JSONB) RETURNS drivers AS $$
DECLARE d drivers;
BEGIN
  IF p_ctx->>'role' IS DISTINCT FROM 'driver' THEN PERFORM sd_err('SD403', 'Faqat haydovchi uchun'); END IF;
  SELECT * INTO d FROM drivers WHERE user_id = sd_user(p_ctx);
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Haydovchi profili topilmadi'); END IF;
  RETURN d;
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION drv_my_vehicle(p_driver UUID) RETURNS vehicles AS $$
  SELECT * FROM vehicles WHERE driver_id = p_driver AND status <> 'inactive' ORDER BY is_approved DESC, created_at LIMIT 1
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION drv_profile(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE d drivers := drv_me(p_ctx); v vehicles := drv_my_vehicle(d.id);
BEGIN
  RETURN jsonb_build_object(
    'driver', (SELECT jsonb_build_object('id', d.id, 'name', u.full_name, 'phone', u.phone, 'company', c.name)
               FROM users u LEFT JOIN companies c ON c.id = d.company_id WHERE u.id = d.user_id),
    'vehicle', CASE WHEN v.id IS NULL THEN NULL ELSE jsonb_build_object(
       'id', v.id, 'plate_number', v.plate_number, 'type', v.type, 'model', v.model, 'year', v.year,
       'capacity_tons', v.capacity_tons, 'volume_m3', v.volume_m3, 'body_type', v.body_type, 'is_approved', v.is_approved,
       'photos', COALESCE((SELECT jsonb_object_agg(slot, data_url) FROM drv_vehicle_photos WHERE vehicle_id = v.id), '{}')) END,
    'documents', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.expiry_date NULLS LAST) FROM (
       SELECT doc.owner_type, doc.doc_type, doc.expiry_date, doc.status FROM documents doc
       WHERE (doc.owner_type = 'driver' AND doc.owner_id = d.id)
          OR (v.id IS NOT NULL AND doc.owner_type = 'vehicle' AND doc.owner_id = v.id)) x), '[]'));
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION drv_vehicle_update(p_ctx JSONB, p_data JSONB) RETURNS JSONB AS $$
DECLARE d drivers := drv_me(p_ctx); v vehicles := drv_my_vehicle(d.id); v_year INT; v_cap NUMERIC; v_vol NUMERIC;
BEGIN
  IF v.id IS NULL THEN PERFORM sd_err('SD404', 'Sizga transport biriktirilmagan'); END IF;
  BEGIN
    v_year := NULLIF(p_data->>'year', '')::INT; v_cap := NULLIF(p_data->>'capacity_tons', '')::NUMERIC; v_vol := NULLIF(p_data->>'volume_m3', '')::NUMERIC;
  EXCEPTION WHEN others THEN PERFORM sd_err('SD400', 'Raqamli maydonlar noto''g''ri');
  END;
  IF v_year IS NOT NULL AND v_year NOT BETWEEN 1980 AND EXTRACT(YEAR FROM NOW())::INT + 1 THEN PERFORM sd_err('SD400', 'Yil noto''g''ri'); END IF;
  IF v_cap IS NOT NULL AND v_cap NOT BETWEEN 0.1 AND 60 THEN PERFORM sd_err('SD400', 'Yuk ko''tarish 0,1–60 t oralig''ida'); END IF;
  IF v_vol IS NOT NULL AND v_vol NOT BETWEEN 0.5 AND 150 THEN PERFORM sd_err('SD400', 'Hajm 0,5–150 m³ oralig''ida'); END IF;
  -- Davlat raqami va tasdiq holatini haydovchi o'zgartira olmaydi (dispetcher ishi)
  UPDATE vehicles SET model = COALESCE(mp_text(p_data->>'model', 'Model', 60), model), year = COALESCE(v_year, year),
         capacity_tons = COALESCE(v_cap, capacity_tons), volume_m3 = COALESCE(v_vol, volume_m3),
         body_type = COALESCE(mp_text(p_data->>'body_type', 'Kuzov', 60), body_type)
   WHERE id = v.id;
  PERFORM write_audit(p_ctx, 'drv.vehicle.update', 'vehicle', v.id, p_data);
  RETURN drv_profile(p_ctx);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION drv_photo_set(p_ctx JSONB, p_slot TEXT, p_data_url TEXT) RETURNS JSONB AS $$
DECLARE d drivers := drv_me(p_ctx); v vehicles := drv_my_vehicle(d.id);
BEGIN
  IF v.id IS NULL THEN PERFORM sd_err('SD404', 'Sizga transport biriktirilmagan'); END IF;
  IF p_slot NOT IN ('front','side','cargo','cabin') THEN PERFORM sd_err('SD400', 'Surat joyi noto''g''ri'); END IF;
  IF p_data_url IS NULL THEN
    DELETE FROM drv_vehicle_photos WHERE vehicle_id = v.id AND slot = p_slot;
  ELSE
    IF p_data_url !~ '^data:image/(jpeg|png|webp);base64,' OR length(p_data_url) > 700000 THEN
      PERFORM sd_err('SD400', 'Rasm JPEG/PNG/WebP va 500 KB gacha bo''lishi kerak');
    END IF;
    INSERT INTO drv_vehicle_photos(vehicle_id, slot, data_url, uploaded_by) VALUES (v.id, p_slot, p_data_url, sd_user(p_ctx))
    ON CONFLICT (vehicle_id, slot) DO UPDATE SET data_url = EXCLUDED.data_url, uploaded_by = EXCLUDED.uploaded_by, uploaded_at = NOW();
  END IF;
  PERFORM write_audit(p_ctx, 'drv.vehicle.photo', 'vehicle', v.id, jsonb_build_object('slot', p_slot, 'removed', p_data_url IS NULL));
  RETURN drv_profile(p_ctx);
END $$ LANGUAGE plpgsql;

-- Joylashuv: 10 soniyadan tez-tez kelganlari saqlanmaydi
CREATE OR REPLACE FUNCTION drv_position_add(p_ctx JSONB, p_lat NUMERIC, p_lng NUMERIC, p_accuracy INT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE d drivers := drv_me(p_ctx);
BEGIN
  IF p_lat IS NULL OR p_lng IS NULL OR p_lat NOT BETWEEN -90 AND 90 OR p_lng NOT BETWEEN -180 AND 180 THEN
    PERFORM sd_err('SD400', 'Koordinatalar noto''g''ri');
  END IF;
  IF EXISTS (SELECT 1 FROM drv_positions WHERE driver_id = d.id AND recorded_at > NOW() - INTERVAL '10 seconds') THEN
    RETURN jsonb_build_object('saved', false);
  END IF;
  INSERT INTO drv_positions(company_id, driver_id, lat, lng, accuracy_m) VALUES (d.company_id, d.id, p_lat, p_lng, GREATEST(p_accuracy, 0));
  RETURN jsonb_build_object('saved', true);
END $$ LANGUAGE plpgsql;

-- Yorliq kodi (QR ichida): KV- + buyurtma id'sining birinchi 8 belgisi
CREATE OR REPLACE FUNCTION drv_label_code(p_store_order UUID) RETURNS TEXT AS $$
  SELECT 'KV-' || upper(substr(replace(p_store_order::TEXT, '-', ''), 1, 8))
$$ LANGUAGE sql IMMUTABLE;

-- Haydovchi topshiriqlari: Smart Distribution reyslari (+ skanerlangan yorliqlar) va marketplace buyurtmalari
CREATE OR REPLACE FUNCTION drv_tasks(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE d drivers := drv_me(p_ctx); v_sd JSONB;
BEGIN
  v_sd := sd_driver_tasks(p_ctx);
  RETURN jsonb_build_object(
    'linehaul', v_sd->'linehaul',
    'local', COALESCE((SELECT jsonb_agg(t || jsonb_build_object(
                 'scanned', COALESCE((SELECT jsonb_agg(store_order_id) FROM drv_run_scans WHERE run_id = (t->>'run_id')::UUID), '[]')))
               FROM jsonb_array_elements(v_sd->'local') t), '[]'),
    'shop_orders', COALESCE((SELECT jsonb_agg(mp_order_json(o.id, 'driver') ORDER BY o.departed_at)
                             FROM mp_orders o WHERE o.driver_id = d.id
                               AND (o.status IN ('out_for_delivery','arrived')
                                    OR (o.status IN ('received','partial','rejected') AND o.handed_over_at IS NULL))), '[]'),
    'done_today', (SELECT count(*) FROM mp_orders o WHERE o.driver_id = d.id AND o.handed_over_at::DATE = CURRENT_DATE));
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION drv_run_scan(p_ctx JSONB, p_run_id UUID, p_code TEXT) RETURNS JSONB AS $$
DECLARE d drivers := drv_me(p_ctx); r sd_delivery_runs; o RECORD; v_code TEXT := upper(trim(COALESCE(p_code, '')));
BEGIN
  SELECT * INTO r FROM sd_delivery_runs WHERE id = p_run_id AND driver_id = d.id;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Reys topilmadi'); END IF;
  IF r.status NOT IN ('planned','loaded') THEN PERFORM sd_err('SD409', 'Bu reys bo''yicha yuk olish yakunlangan'); END IF;
  SELECT so.id, l.name AS shop_name, so.qty, so.run_seq INTO o
  FROM sd_store_orders so JOIN sd_locations l ON l.id = so.shop_location_id
  WHERE so.delivery_run_id = r.id AND drv_label_code(so.id) = v_code;
  IF NOT FOUND THEN
    PERFORM sd_err('SD400', format('%s — bu yuk sizning reysingizga tegishli emas', NULLIF(v_code, '')));
  END IF;
  INSERT INTO drv_run_scans(run_id, store_order_id, company_id, scanned_by) VALUES (r.id, o.id, r.company_id, sd_user(p_ctx))
  ON CONFLICT DO NOTHING;
  IF FOUND THEN
    PERFORM write_audit(jsonb_build_object('company_id', r.company_id, 'user_id', p_ctx->>'user_id', 'role', 'driver'),
                        'drv.run.scan', 'sd_store_order', o.id, jsonb_build_object('code', v_code));
  END IF;
  RETURN jsonb_build_object('store_order_id', o.id, 'shop_name', o.shop_name, 'qty', o.qty, 'seq', o.run_seq,
    'scanned', (SELECT jsonb_agg(store_order_id) FROM drv_run_scans WHERE run_id = r.id),
    'total', (SELECT count(*) FROM sd_store_orders WHERE delivery_run_id = r.id));
END $$ LANGUAGE plpgsql;

-- Dispetcher uchun yorliqlar (QR chop etish)
CREATE OR REPLACE FUNCTION drv_run_labels(p_ctx JSONB, p_run_id UUID) RETURNS JSONB AS $$
DECLARE r sd_delivery_runs;
BEGIN
  PERFORM sd_require_manager(p_ctx);
  SELECT * INTO r FROM sd_delivery_runs WHERE id = p_run_id AND company_id = sd_company(p_ctx);
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Reys topilmadi'); END IF;
  RETURN jsonb_build_object('run_no', r.run_no,
    'shipment_no', (SELECT shipment_no FROM sd_shipments WHERE id = r.shipment_id),
    'vehicle', (SELECT plate_number FROM vehicles WHERE id = r.vehicle_id),
    'product', (SELECT p.name || ', ' || p.unit FROM sd_shipments s JOIN sd_products p ON p.id = s.product_id WHERE s.id = r.shipment_id),
    'labels', COALESCE((SELECT jsonb_agg(jsonb_build_object('code', drv_label_code(so.id), 'seq', so.run_seq,
                           'shop', l.name, 'address', l.address, 'qty', so.qty) ORDER BY so.run_seq)
                         FROM sd_store_orders so JOIN sd_locations l ON l.id = so.shop_location_id
                         WHERE so.delivery_run_id = r.id), '[]'));
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION drv_order_lock(p_ctx JSONB, p_order_id UUID) RETURNS mp_orders AS $$
DECLARE d drivers := drv_me(p_ctx); o mp_orders;
BEGIN
  SELECT * INTO o FROM mp_orders WHERE id = p_order_id AND driver_id = d.id FOR UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Buyurtma topilmadi'); END IF;
  RETURN o;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION drv_order_arrive(p_ctx JSONB, p_order_id UUID) RETURNS JSONB AS $$
DECLARE o mp_orders := drv_order_lock(p_ctx, p_order_id);
BEGIN
  IF o.status <> 'out_for_delivery' THEN PERFORM sd_err('SD409', 'Buyurtma yo''lda holatida emas'); END IF;
  UPDATE mp_orders SET status = 'arrived', arrived_at = NOW() WHERE id = o.id;
  PERFORM mp_order_event(p_ctx, o.id, o.status, 'arrived');
  PERFORM mp_audit(p_ctx, o.supplier_company_id, 'mp.order.arrive', 'mp_order', o.id, '{}');
  RETURN mp_order_json(o.id, 'driver');
END $$ LANGUAGE plpgsql;

-- Topshirish: do'kon qabulni tasdiqlagan bo'lishi va do'kon aytgan kod mos kelishi kerak
CREATE OR REPLACE FUNCTION drv_order_handover(p_ctx JSONB, p_order_id UUID, p_code TEXT) RETURNS JSONB AS $$
DECLARE o mp_orders := drv_order_lock(p_ctx, p_order_id);
BEGIN
  IF o.handed_over_at IS NOT NULL THEN PERFORM sd_err('SD409', 'Allaqachon topshirilgan'); END IF;
  IF o.status IN ('out_for_delivery','arrived') THEN
    PERFORM sd_err('SD409', 'Do''kon hali qabulni tasdiqlamagan: do''konchi ilovada «Qabulni tasdiqlash» ni bossin');
  END IF;
  IF o.status NOT IN ('received','partial','rejected') THEN PERFORM sd_err('SD409', 'Buyurtma topshirish holatida emas'); END IF;
  IF trim(COALESCE(p_code, '')) <> o.confirm_code THEN PERFORM sd_err('SD400', 'Tasdiq kodi noto''g''ri'); END IF;
  UPDATE mp_orders SET handed_over_at = NOW() WHERE id = o.id;
  PERFORM mp_audit(p_ctx, o.supplier_company_id, 'mp.order.handover', 'mp_order', o.id, jsonb_build_object('result', o.status));
  RETURN mp_order_json(o.id, 'driver');
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Superadmin: hududiy reklama
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION mp_ads_admin(p_ctx JSONB) RETURNS JSONB AS $$
BEGIN
  PERFORM mp_require_superadmin(p_ctx);
  RETURN jsonb_build_object(
    'ads', COALESCE((SELECT jsonb_agg(mp_ad_json(a.id) || jsonb_build_object('reach',
               (SELECT count(*) FROM mp_shops s WHERE mp_ad_matches(a.id, s.province, s.district))) ORDER BY a.created_at DESC)
             FROM mp_ads a), '[]'),
    'advertisers', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) ORDER BY c.name)
                             FROM companies c JOIN mp_supplier_profiles sp ON sp.company_id = c.id), '[]'),
    'regions', mp_regions_json(),
    'shops_by_district', COALESCE((SELECT jsonb_object_agg(district, n) FROM
                             (SELECT district, count(*) n FROM mp_shops GROUP BY district) x), '{}'),
    'shops_total', (SELECT count(*) FROM mp_shops));
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION mp_ad_save(p_ctx JSONB, p_data JSONB) RETURNS JSONB AS $$
DECLARE v_id UUID; v_start DATE; v_end DATE; z JSONB; v_adv UUID; v_link UUID; v_img TEXT;
BEGIN
  PERFORM mp_require_superadmin(p_ctx);
  BEGIN
    v_start := (p_data->>'starts_on')::DATE; v_end := (p_data->>'ends_on')::DATE;
    v_adv := (p_data->>'advertiser_company_id')::UUID; v_link := NULLIF(p_data->>'link_company_id', '')::UUID;
  EXCEPTION WHEN others THEN PERFORM sd_err('SD400', 'Sana yoki reklama beruvchi noto''g''ri');
  END;
  IF v_start IS NULL OR v_end IS NULL THEN PERFORM sd_err('SD400', 'Boshlanish va tugash sanasi kerak'); END IF;
  IF v_end < v_start THEN PERFORM sd_err('SD400', 'Tugash sanasi boshlanishdan oldin bo''lmasin'); END IF;
  IF NOT EXISTS (SELECT 1 FROM companies WHERE id = v_adv) THEN PERFORM sd_err('SD404', 'Reklama beruvchi topilmadi'); END IF;
  IF COALESCE(p_data->>'tone', 'primary') NOT IN ('primary','light','accent') THEN PERFORM sd_err('SD400', 'Fon noto''g''ri'); END IF;
  IF COALESCE(p_data->>'status', 'active') NOT IN ('active','paused') THEN PERFORM sd_err('SD400', 'Holat noto''g''ri'); END IF;
  v_img := NULLIF(p_data->>'image_data', '');
  IF v_img IS NOT NULL AND (v_img !~ '^data:image/(jpeg|png|webp);base64,' OR length(v_img) > 700000) THEN
    PERFORM sd_err('SD400', 'Rasm JPEG/PNG/WebP va 500 KB gacha bo''lishi kerak');
  END IF;
  IF jsonb_typeof(p_data->'regions') <> 'array' OR jsonb_array_length(p_data->'regions') = 0 THEN
    PERFORM sd_err('SD400', 'Kamida bitta hudud tanlang');
  END IF;

  IF NULLIF(p_data->>'id', '') IS NOT NULL THEN
    UPDATE mp_ads SET advertiser_company_id = v_adv, link_company_id = v_link,
           title = mp_text(p_data->>'title', 'Sarlavha', 40, true), body = mp_text(p_data->>'body', 'Matn', 110),
           cta = mp_text(p_data->>'cta', 'Tugma matni', 22), tone = COALESCE(p_data->>'tone', 'primary'), image_data = v_img,
           starts_on = v_start, ends_on = v_end, status = COALESCE(p_data->>'status', 'active')
     WHERE id = (p_data->>'id')::UUID RETURNING id INTO v_id;
    IF v_id IS NULL THEN PERFORM sd_err('SD404', 'Reklama topilmadi'); END IF;
    DELETE FROM mp_ad_regions WHERE ad_id = v_id;
  ELSE
    INSERT INTO mp_ads(ad_no, advertiser_company_id, link_company_id, title, body, cta, tone, image_data, starts_on, ends_on, status, created_by)
    VALUES ('AD-' || lpad(nextval('mp_ad_no_seq')::TEXT, 4, '0'), v_adv, v_link, mp_text(p_data->>'title', 'Sarlavha', 40, true),
            mp_text(p_data->>'body', 'Matn', 110), mp_text(p_data->>'cta', 'Tugma matni', 22), COALESCE(p_data->>'tone', 'primary'),
            v_img, v_start, v_end, COALESCE(p_data->>'status', 'active'), sd_user(p_ctx))
    RETURNING id INTO v_id;
  END IF;
  FOR z IN SELECT * FROM jsonb_array_elements(p_data->'regions') LOOP
    PERFORM mp_check_region(z->>'province', NULLIF(z->>'district', ''), true);
    INSERT INTO mp_ad_regions(ad_id, province, district) VALUES (v_id, z->>'province', NULLIF(z->>'district', '')) ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM write_audit(p_ctx, 'mp.ad.save', 'mp_ad', v_id, (p_data - 'image_data') || jsonb_build_object('has_image', v_img IS NOT NULL));
  RETURN mp_ad_json(v_id);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION mp_ad_set_status(p_ctx JSONB, p_ad_id UUID, p_status TEXT) RETURNS JSONB AS $$
BEGIN
  PERFORM mp_require_superadmin(p_ctx);
  IF p_status NOT IN ('active','paused') THEN PERFORM sd_err('SD400', 'Holat noto''g''ri'); END IF;
  UPDATE mp_ads SET status = p_status WHERE id = p_ad_id;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Reklama topilmadi'); END IF;
  PERFORM write_audit(p_ctx, 'mp.ad.status', 'mp_ad', p_ad_id, jsonb_build_object('status', p_status));
  RETURN mp_ad_json(p_ad_id);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION mp_ad_delete(p_ctx JSONB, p_ad_id UUID) RETURNS JSONB AS $$
DECLARE v_no TEXT;
BEGIN
  PERFORM mp_require_superadmin(p_ctx);
  DELETE FROM mp_ads WHERE id = p_ad_id RETURNING ad_no INTO v_no;
  IF v_no IS NULL THEN PERFORM sd_err('SD404', 'Reklama topilmadi'); END IF;
  PERFORM write_audit(p_ctx, 'mp.ad.delete', 'mp_ad', p_ad_id, jsonb_build_object('ad_no', v_no));
  RETURN jsonb_build_object('deleted', v_no);
END $$ LANGUAGE plpgsql;

-- Tanlangan hududdagi do'kon qaysi bannerlarni ko'radi (ko'rishlar hisoblanmaydi)
CREATE OR REPLACE FUNCTION mp_ads_preview(p_ctx JSONB, p_province TEXT, p_district TEXT) RETURNS JSONB AS $$
BEGIN
  PERFORM mp_require_superadmin(p_ctx);
  PERFORM mp_check_region(p_province, p_district);
  RETURN COALESCE((SELECT jsonb_agg(mp_ad_json(a.id) ORDER BY a.created_at DESC) FROM mp_ads a
                   WHERE mp_ad_state(a) = 'live' AND mp_ad_matches(a.id, p_province, p_district)), '[]');
END $$ LANGUAGE plpgsql STABLE;

-- ─────────────────────────────────────────────
-- Xavfsizlik: funksiyalarni faqat backend (service_role) chaqira oladi
-- ─────────────────────────────────────────────
DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND (p.proname LIKE 'mp\_%' OR p.proname LIKE 'drv\_%')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;
