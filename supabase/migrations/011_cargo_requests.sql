-- ============================================================
-- KARVANDOR — Migration 011: Yuk beruvchi (yuk egasi) so'rovlari va logistika takliflari
--
-- Oqim:
--   1. Yuk beruvchi (rol cargo_owner, korxonasi odatda manufacturer) yuk so'rovini yaratadi va uni
--      o'zi tanlagan HAMKOR logistika kompaniyalariga yuboradi (cargo_partners). Ommaviy birja emas (D-002).
--   2. Hamkor kompaniya dispetcheri yoki rahbari muddat tugaguncha narx taklifini beradi
--      (asosiy narx + yuklash/kutish + hujjat to'lovi).
--   3. Yuk beruvchi bitta taklifni tanlaydi: logistika kompaniyasida oddiy buyurtma (orders, pending)
--      yaratiladi, qolgan takliflar rad etiladi. Shundan keyin dispetcher odatdagidek haydovchi va
--      transport biriktiradi; yuk beruvchi holat va haydovchi joylashuvini kuzatadi.
--
-- Cross-docking (sd_*) va freight_listings jadvallariga tegilmaydi (D-007, 23-dekabr qarori).
-- mp_offers (do'kon aksiyalari) bilan bog'liq emas.
-- Yondashuv 010 bilan bir xil: p_ctx JWT'dan, xatolar SD400/403/404/409, har o'zgarish audit_logs ga.
-- ============================================================

-- Yuk egasi roli (roleApps.js da bor edi, bazada yo'q edi)
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('driver','dispatcher','director','logcompany','superadmin','shop_owner','cargo_owner',
                  'shipper','shop'));  -- shipper, shop: dilersiz yetkazish (002_dealerless)

-- Yuk beruvchining hamkor logistika kompaniyalari (sd_partners dan alohida: cross-docking bilan aralashmasin)
CREATE TABLE IF NOT EXISTS cargo_partners (
  shipper_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  carrier_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  status             TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved','paused')),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (shipper_company_id, carrier_company_id),
  CHECK (shipper_company_id <> carrier_company_id)
);

CREATE SEQUENCE IF NOT EXISTS cargo_request_seq;

CREATE TABLE IF NOT EXISTS cargo_requests (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id       UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,   -- yuk beruvchi korxona
  created_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  request_no       TEXT NOT NULL UNIQUE,
  cargo_name       TEXT NOT NULL,
  cargo_weight     NUMERIC(10,3),
  car_type_needed  TEXT,
  from_city        TEXT NOT NULL,
  to_city          TEXT NOT NULL,
  from_address     TEXT,
  to_address       TEXT,
  pickup_date      TIMESTAMPTZ,
  offer_deadline   TIMESTAMPTZ NOT NULL,
  contact_phone    TEXT,
  notes            TEXT,
  status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','awarded','cancelled')),
  accepted_offer_id UUID,
  order_id         UUID REFERENCES orders(id) ON DELETE SET NULL,
  cancel_reason    TEXT,
  idempotency_key  TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_cargo_requests_company ON cargo_requests(company_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cargo_requests_idem ON cargo_requests(company_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS cargo_request_targets (
  request_id         UUID NOT NULL REFERENCES cargo_requests(id) ON DELETE CASCADE,
  carrier_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  PRIMARY KEY (request_id, carrier_company_id)
);
CREATE INDEX IF NOT EXISTS idx_cargo_targets_carrier ON cargo_request_targets(carrier_company_id);

CREATE TABLE IF NOT EXISTS cargo_offers (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  request_id         UUID NOT NULL REFERENCES cargo_requests(id) ON DELETE CASCADE,
  carrier_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  created_by         UUID REFERENCES users(id) ON DELETE SET NULL,
  price_base         NUMERIC(14,2) NOT NULL CHECK (price_base > 0),
  price_loading      NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (price_loading >= 0),
  price_docs         NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (price_docs >= 0),
  price_total        NUMERIC(14,2) NOT NULL,
  ready_at           TIMESTAMPTZ,
  vehicle_note       TEXT,
  note               TEXT,
  status             TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','withdrawn','accepted','rejected')),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (request_id, carrier_company_id),
  CHECK (price_total = price_base + price_loading + price_docs)
);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS cargo_request_id UUID REFERENCES cargo_requests(id) ON DELETE SET NULL;

-- Jadvallarga to'g'ridan-to'g'ri kirish yo'q: faqat quyidagi funksiyalar (service_role) orqali
ALTER TABLE cargo_partners        ENABLE ROW LEVEL SECURITY;
ALTER TABLE cargo_requests        ENABLE ROW LEVEL SECURITY;
ALTER TABLE cargo_request_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE cargo_offers          ENABLE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────────
-- Yordamchilar
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_cargo_ts(p_val TEXT, p_field TEXT) RETURNS TIMESTAMPTZ AS $$
DECLARE v TIMESTAMPTZ;
BEGIN
  IF p_val IS NULL OR trim(p_val) = '' THEN RETURN NULL; END IF;
  BEGIN
    v := trim(p_val)::TIMESTAMPTZ;
  EXCEPTION WHEN others THEN
    PERFORM sd_err('SD400', format('%s noto''g''ri sana', p_field));
  END;
  RETURN v;
END $$ LANGUAGE plpgsql;

-- Ko'rinadigan holat: muddati o'tgan ochiq so'rov 'expired' deb ko'rsatiladi (bazada open qoladi)
CREATE OR REPLACE FUNCTION core_cargo_state(r cargo_requests) RETURNS TEXT AS $$
  SELECT CASE WHEN r.status = 'open' AND r.offer_deadline <= NOW() THEN 'expired' ELSE r.status END
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION core_cargo_offer_json(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', f.id, 'request_id', f.request_id, 'status', f.status,
    'carrier', jsonb_build_object('id', c.id, 'name', c.name),
    'price_base', f.price_base, 'price_loading', f.price_loading, 'price_docs', f.price_docs, 'price_total', f.price_total,
    'ready_at', f.ready_at, 'vehicle_note', f.vehicle_note, 'note', f.note,
    'created_at', f.created_at, 'updated_at', f.updated_at,
    -- Ishonch belgisi: shu kompaniya Karvandor'da yetkazgan buyurtmalar soni
    'delivered_orders', (SELECT COUNT(*) FROM orders o WHERE o.company_id = c.id AND o.status = 'delivered'))
  FROM cargo_offers f JOIN companies c ON c.id = f.carrier_company_id WHERE f.id = p_id
$$ LANGUAGE sql STABLE;

-- Yuk so'rovi. p_full = true — yuk beruvchi uchun (hamma takliflar, buyurtma, haydovchi joylashuvi);
-- p_carrier — logistika kompaniyasi uchun (faqat o'z taklifi, raqobatchilar narxi ko'rinmaydi)
CREATE OR REPLACE FUNCTION core_cargo_request_json(p_id UUID, p_full BOOLEAN, p_carrier UUID DEFAULT NULL) RETURNS JSONB AS $$
DECLARE r cargo_requests; j JSONB; o orders;
BEGIN
  SELECT * INTO r FROM cargo_requests WHERE id = p_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  j := jsonb_build_object(
    'id', r.id, 'request_no', r.request_no, 'status', core_cargo_state(r),
    'shipper', (SELECT jsonb_build_object('id', c.id, 'name', c.name) FROM companies c WHERE c.id = r.company_id),
    'cargo_name', r.cargo_name, 'cargo_weight', r.cargo_weight, 'car_type_needed', r.car_type_needed,
    'from_city', r.from_city, 'to_city', r.to_city, 'from_address', r.from_address, 'to_address', r.to_address,
    'pickup_date', r.pickup_date, 'offer_deadline', r.offer_deadline, 'contact_phone', r.contact_phone,
    'notes', r.notes, 'cancel_reason', r.cancel_reason, 'created_at', r.created_at, 'updated_at', r.updated_at,
    'targets', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) ORDER BY c.name)
                         FROM cargo_request_targets t JOIN companies c ON c.id = t.carrier_company_id
                         WHERE t.request_id = r.id), '[]'),
    'offers_count', (SELECT COUNT(*) FROM cargo_offers f WHERE f.request_id = r.id AND f.status IN ('active','accepted')));

  IF p_full THEN
    j := j || jsonb_build_object(
      'offers', COALESCE((SELECT jsonb_agg(core_cargo_offer_json(f.id) ORDER BY (f.status = 'accepted') DESC, f.price_total, f.created_at)
                          FROM cargo_offers f WHERE f.request_id = r.id AND f.status <> 'withdrawn'), '[]'),
      'accepted_offer', CASE WHEN r.accepted_offer_id IS NOT NULL THEN core_cargo_offer_json(r.accepted_offer_id) END,
      -- Shu yo'nalishda shu yuk beruvchining oldingi narxlari (faqat o'z ma'lumoti)
      'route_history', (SELECT jsonb_build_object('count', COUNT(*), 'avg', ROUND(AVG(f.price_total)), 'min', MIN(f.price_total), 'max', MAX(f.price_total))
                        FROM cargo_requests q JOIN cargo_offers f ON f.id = q.accepted_offer_id
                        WHERE q.company_id = r.company_id AND q.id <> r.id
                          AND lower(q.from_city) = lower(r.from_city) AND lower(q.to_city) = lower(r.to_city)));
    IF r.order_id IS NOT NULL THEN
      SELECT * INTO o FROM orders WHERE id = r.order_id;
      j := j || jsonb_build_object('order', core_order_json(r.order_id) || jsonb_build_object(
        'position', CASE WHEN o.driver_id IS NOT NULL AND o.status IN ('loading','on_road') THEN drv_last_position(o.driver_id) END,
        'history', COALESCE((SELECT jsonb_agg(jsonb_build_object('action', a.action, 'data', a.data, 'at', a.created_at) ORDER BY a.id)
                             FROM audit_logs a WHERE a.entity = 'order' AND a.entity_id = r.order_id), '[]')));
    END IF;
  ELSIF p_carrier IS NOT NULL THEN
    j := j || jsonb_build_object(
      'my_offer', (SELECT core_cargo_offer_json(f.id) FROM cargo_offers f WHERE f.request_id = r.id AND f.carrier_company_id = p_carrier),
      'order', CASE WHEN r.order_id IS NOT NULL AND EXISTS (SELECT 1 FROM orders x WHERE x.id = r.order_id AND x.company_id = p_carrier)
                    THEN (SELECT jsonb_build_object('id', x.id, 'order_no', x.order_no, 'status', x.status) FROM orders x WHERE x.id = r.order_id) END);
  END IF;
  RETURN j;
END $$ LANGUAGE plpgsql STABLE;

-- Yuk beruvchining so'rovi (boshqa korxonaniki — 404)
CREATE OR REPLACE FUNCTION core_cargo_own(p_ctx JSONB, p_id UUID) RETURNS cargo_requests AS $$
DECLARE r cargo_requests;
BEGIN
  SELECT * INTO r FROM cargo_requests WHERE id = p_id AND company_id = sd_company(p_ctx);
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Yuk so''rovi topilmadi'); END IF;
  RETURN r;
END $$ LANGUAGE plpgsql STABLE;

-- ─────────────────────────────────────────────
-- Yuk beruvchi (cargo_owner)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_cargo_partners(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE c UUID;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['cargo_owner']);
  c := sd_company(p_ctx);
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id', k.id, 'name', k.name, 'status', p.status,
      'vehicles', (SELECT COUNT(*) FROM vehicles v WHERE v.company_id = k.id),
      'delivered_orders', (SELECT COUNT(*) FROM orders o WHERE o.company_id = k.id AND o.status = 'delivered'),
      'my_orders', (SELECT COUNT(*) FROM cargo_requests q JOIN cargo_offers f ON f.id = q.accepted_offer_id
                    WHERE q.company_id = c AND f.carrier_company_id = k.id))
    ORDER BY k.name)
    FROM cargo_partners p JOIN companies k ON k.id = p.carrier_company_id
    WHERE p.shipper_company_id = c AND k.is_active), '[]');
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION core_cargo_requests(p_ctx JSONB, p_status TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE c UUID;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['cargo_owner']);
  c := sd_company(p_ctx);
  IF p_status IS NOT NULL AND p_status NOT IN ('open','awarded','cancelled','expired') THEN
    PERFORM sd_err('SD400', 'Holat filtri noto''g''ri');
  END IF;
  RETURN COALESCE((SELECT jsonb_agg(x.j ORDER BY x.created_at DESC) FROM (
      SELECT r.created_at, core_cargo_request_json(r.id, true) AS j
      FROM cargo_requests r
      WHERE r.company_id = c AND (p_status IS NULL OR core_cargo_state(r) = p_status)
      ORDER BY r.created_at DESC LIMIT 300) x), '[]');
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION core_cargo_request_get(p_ctx JSONB, p_id UUID) RETURNS JSONB AS $$
DECLARE r cargo_requests;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['cargo_owner']);
  r := core_cargo_own(p_ctx, p_id);
  RETURN core_cargo_request_json(r.id, true);
END $$ LANGUAGE plpgsql STABLE;

-- p_targets: hamkor logistika kompaniyalari id'lari (JSON massiv)
CREATE OR REPLACE FUNCTION core_cargo_request_create(p_ctx JSONB, p_data JSONB, p_targets JSONB, p_key TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE
  c UUID;
  v_id UUID;
  v_pickup TIMESTAMPTZ := core_cargo_ts(p_data->>'pickup_date', 'Yuklash vaqti');
  v_deadline TIMESTAMPTZ := COALESCE(core_cargo_ts(p_data->>'offer_deadline', 'Takliflar muddati'), NOW() + INTERVAL '4 hours');
  v_target UUID;
  v_targets UUID[] := ARRAY[]::UUID[];
  v_user users;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['cargo_owner']);
  c := sd_company(p_ctx);
  IF p_key IS NOT NULL THEN
    SELECT id INTO v_id FROM cargo_requests WHERE company_id = c AND idempotency_key = p_key;
    IF FOUND THEN RETURN core_cargo_request_json(v_id, true); END IF;
  END IF;

  IF jsonb_typeof(p_targets) IS DISTINCT FROM 'array' OR jsonb_array_length(p_targets) = 0 THEN
    PERFORM sd_err('SD400', 'Kamida bitta hamkor logistika kompaniyasini tanlang');
  END IF;
  FOR v_target IN SELECT DISTINCT (e #>> '{}')::UUID FROM jsonb_array_elements(p_targets) e LOOP
    IF NOT EXISTS (SELECT 1 FROM cargo_partners p JOIN companies k ON k.id = p.carrier_company_id
                   WHERE p.shipper_company_id = c AND p.carrier_company_id = v_target AND p.status = 'approved' AND k.is_active) THEN
      PERFORM sd_err('SD403', 'Tanlangan kompaniya hamkorlaringiz ro''yxatida yo''q');
    END IF;
    v_targets := v_targets || v_target;
  END LOOP;

  IF v_deadline <= NOW() THEN PERFORM sd_err('SD400', 'Takliflar muddati kelajakda bo''lishi kerak'); END IF;
  IF v_pickup IS NOT NULL AND v_pickup < NOW() - INTERVAL '1 hour' THEN PERFORM sd_err('SD400', 'Yuklash vaqti o''tib ketgan'); END IF;
  IF v_pickup IS NOT NULL AND v_deadline > v_pickup THEN PERFORM sd_err('SD400', 'Takliflar muddati yuklash vaqtidan oldin tugashi kerak'); END IF;

  SELECT * INTO v_user FROM users WHERE id = sd_user(p_ctx);
  INSERT INTO cargo_requests(company_id, created_by, request_no, cargo_name, cargo_weight, car_type_needed,
                             from_city, to_city, from_address, to_address, pickup_date, offer_deadline,
                             contact_phone, notes, idempotency_key)
  VALUES (c, sd_user(p_ctx), 'Y-' || lpad(nextval('cargo_request_seq')::TEXT, 5, '0'),
          mp_text(p_data->>'cargo_name', 'Yuk nomi', 200, true), core_num(p_data->>'cargo_weight', 'Og''irlik (t)', 0),
          mp_text(p_data->>'car_type_needed', 'Transport turi', 20),
          mp_text(p_data->>'from_city', 'Qayerdan', 100, true), mp_text(p_data->>'to_city', 'Qayerga', 100, true),
          mp_text(p_data->>'from_address', 'Yuklash manzili', 300), mp_text(p_data->>'to_address', 'Tushirish manzili', 300),
          v_pickup, v_deadline,
          COALESCE(mp_text(p_data->>'contact_phone', 'Telefon', 30), v_user.phone),
          mp_text(p_data->>'notes', 'Izoh', 1000), p_key)
  RETURNING id INTO v_id;
  INSERT INTO cargo_request_targets(request_id, carrier_company_id) SELECT v_id, unnest(v_targets);
  PERFORM write_audit(p_ctx, 'cargo.request.create', 'cargo_request', v_id, jsonb_build_object('targets', to_jsonb(v_targets)));
  RETURN core_cargo_request_json(v_id, true);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION core_cargo_request_cancel(p_ctx JSONB, p_id UUID, p_note TEXT) RETURNS JSONB AS $$
DECLARE r cargo_requests; v_note TEXT := mp_text(p_note, 'Sabab', 500);
BEGIN
  PERFORM core_require(p_ctx, ARRAY['cargo_owner']);
  r := core_cargo_own(p_ctx, p_id);
  IF r.status <> 'open' THEN
    PERFORM sd_err('SD409', 'Faqat ochiq so''rov bekor qilinadi (tanlangan bo''lsa buyurtmani logistika kompaniyasi bilan hal qiling)');
  END IF;
  IF v_note IS NULL THEN PERFORM sd_err('SD400', 'Bekor qilish sababi kiritilishi shart'); END IF;
  UPDATE cargo_requests SET status = 'cancelled', cancel_reason = v_note, updated_at = NOW() WHERE id = p_id;
  UPDATE cargo_offers SET status = 'rejected', updated_at = NOW() WHERE request_id = p_id AND status = 'active';
  PERFORM write_audit(p_ctx, 'cargo.request.cancel', 'cargo_request', p_id, jsonb_build_object('note', v_note));
  RETURN core_cargo_request_json(p_id, true);
END $$ LANGUAGE plpgsql;

-- Taklifni tanlash: logistika kompaniyasida buyurtma (pending) yaratiladi
CREATE OR REPLACE FUNCTION core_cargo_offer_accept(p_ctx JSONB, p_offer UUID) RETURNS JSONB AS $$
DECLARE f cargo_offers; r cargo_requests; v_user users; v_shipper TEXT; v_order UUID;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['cargo_owner']);
  SELECT * INTO f FROM cargo_offers WHERE id = p_offer;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Taklif topilmadi'); END IF;
  -- Qatorni qulflaymiz: ikki marta bir vaqtda tanlansa ham bitta buyurtma yaratiladi
  SELECT * INTO r FROM cargo_requests WHERE id = f.request_id AND company_id = sd_company(p_ctx) FOR UPDATE;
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

-- ─────────────────────────────────────────────
-- Logistika kompaniyasi (dispetcher, rahbar): kelgan so'rovlar va takliflar
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_cargo_inbox(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE c UUID;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher']);
  c := sd_company(p_ctx);
  RETURN COALESCE((SELECT jsonb_agg(x.j ORDER BY x.sort_open DESC, x.created_at DESC) FROM (
      SELECT r.created_at, (core_cargo_state(r) = 'open') AS sort_open, core_cargo_request_json(r.id, false, c) AS j
      FROM cargo_requests r JOIN cargo_request_targets t ON t.request_id = r.id AND t.carrier_company_id = c
      WHERE r.created_at > NOW() - INTERVAL '60 days'
      ORDER BY r.created_at DESC LIMIT 200) x), '[]');
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION core_cargo_target(p_ctx JSONB, p_request UUID) RETURNS cargo_requests AS $$
DECLARE r cargo_requests;
BEGIN
  SELECT r2.* INTO r FROM cargo_requests r2
  JOIN cargo_request_targets t ON t.request_id = r2.id AND t.carrier_company_id = sd_company(p_ctx)
  WHERE r2.id = p_request;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Yuk so''rovi topilmadi'); END IF;
  RETURN r;
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION core_cargo_offer_save(p_ctx JSONB, p_request UUID, p_data JSONB) RETURNS JSONB AS $$
DECLARE
  c UUID; r cargo_requests; v_id UUID;
  v_base NUMERIC := core_num(p_data->>'price_base', 'Asosiy narx', 0);
  v_load NUMERIC := COALESCE(core_num(p_data->>'price_loading', 'Yuklash va kutish', 0), 0);
  v_docs NUMERIC := COALESCE(core_num(p_data->>'price_docs', 'Hujjatlar', 0), 0);
  v_ready TIMESTAMPTZ := core_cargo_ts(p_data->>'ready_at', 'Mashina tayyor vaqti');
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher']);
  c := sd_company(p_ctx);
  r := core_cargo_target(p_ctx, p_request);
  IF r.status <> 'open' THEN PERFORM sd_err('SD409', 'So''rov yopilgan: taklif berib bo''lmaydi'); END IF;
  IF r.offer_deadline <= NOW() THEN PERFORM sd_err('SD409', 'Takliflar muddati tugagan'); END IF;
  IF v_base IS NULL OR v_base <= 0 THEN PERFORM sd_err('SD400', 'Asosiy narx kiritilishi shart'); END IF;

  INSERT INTO cargo_offers(request_id, carrier_company_id, created_by, price_base, price_loading, price_docs, price_total,
                           ready_at, vehicle_note, note, status)
  VALUES (r.id, c, sd_user(p_ctx), v_base, v_load, v_docs, v_base + v_load + v_docs, v_ready,
          mp_text(p_data->>'vehicle_note', 'Mashina', 200), mp_text(p_data->>'note', 'Izoh', 500), 'active')
  ON CONFLICT (request_id, carrier_company_id) DO UPDATE SET
    created_by = EXCLUDED.created_by, price_base = EXCLUDED.price_base, price_loading = EXCLUDED.price_loading,
    price_docs = EXCLUDED.price_docs, price_total = EXCLUDED.price_total, ready_at = EXCLUDED.ready_at,
    vehicle_note = EXCLUDED.vehicle_note, note = EXCLUDED.note, status = 'active', updated_at = NOW()
  RETURNING id INTO v_id;
  PERFORM write_audit(p_ctx, 'cargo.offer.save', 'cargo_offer', v_id,
                      jsonb_build_object('request_id', r.id, 'price_total', v_base + v_load + v_docs));
  RETURN core_cargo_request_json(r.id, false, c);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION core_cargo_offer_withdraw(p_ctx JSONB, p_request UUID) RETURNS JSONB AS $$
DECLARE c UUID; r cargo_requests; v_id UUID;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher']);
  c := sd_company(p_ctx);
  r := core_cargo_target(p_ctx, p_request);
  UPDATE cargo_offers SET status = 'withdrawn', updated_at = NOW()
   WHERE request_id = r.id AND carrier_company_id = c AND status = 'active' RETURNING id INTO v_id;
  IF v_id IS NULL THEN PERFORM sd_err('SD409', 'Faol taklif yo''q (tanlangan taklifni qaytarib bo''lmaydi)'); END IF;
  PERFORM write_audit(p_ctx, 'cargo.offer.withdraw', 'cargo_offer', v_id, jsonb_build_object('request_id', r.id));
  RETURN core_cargo_request_json(r.id, false, c);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Xavfsizlik: funksiyalarni faqat backend (service_role) chaqira oladi
-- ─────────────────────────────────────────────
DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname LIKE 'core\_cargo\_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;
