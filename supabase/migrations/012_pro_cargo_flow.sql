-- ═══════════════════════════════════════════════════════════════
-- 012: Professional dizayn oqimi (Otabek, 30–31 dekabr)
--
--  * Yuk e'loni ikki turda:
--      fixed   — "Aniq narx": narx majburiy, hamkor dispetcherlardan BIRINCHI qabul qilgan oladi,
--                boshqalarda qabul qilish tugmasi o'chadi ("Band");
--      auction — "Auksion": boshlang'ich narx ixtiyoriy, dispetcherlar narx taklif qiladi,
--                yuk beruvchi bittasini tanlaydi (011 dagi taklif oqimi).
--  * Mijoz (yuk beruvchi) telefoni dispetcherga faqat yuk unga tegishli bo'lgandan keyin ko'rinadi:
--    aniq narxda qabul qilgach, auksionda yuk beruvchi uning taklifini tanlagach.
--  * Aniq narxda dispetcher mijoz bilan boshqa narx kelishsa, u yuk beruvchi tasdig'iga taklif bo'ladi:
--    tasdiqlasa buyurtma ochiladi, rad etsa yuk boshqa hamkorlarga qaytadi.
--  * Narx kelishilmasa dispetcher yukni boshqa hamkor kompaniyalar dispetcherlariga uzatadi:
--    o'zi ro'yxatdan chiqadi, yuk boshqalarda yana ochiq bo'ladi.
--  * Auksionda dispetcherlar takliflar sonini va eng past narxni ko'radi (kim berganini emas).
-- Haydovchi va yuk beruvchi to'g'ridan-to'g'ri bog'lanmaydi: o'rtada logistika korxonasi (o'zgarmagan).
-- ═══════════════════════════════════════════════════════════════

ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'auction';
ALTER TABLE cargo_requests DROP CONSTRAINT IF EXISTS cargo_requests_kind_check;
ALTER TABLE cargo_requests ADD CONSTRAINT cargo_requests_kind_check CHECK (kind IN ('auction','fixed'));
ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS price NUMERIC(14,2);
ALTER TABLE cargo_requests DROP CONSTRAINT IF EXISTS cargo_requests_price_check;
ALTER TABLE cargo_requests ADD CONSTRAINT cargo_requests_price_check CHECK (price IS NULL OR price > 0);
ALTER TABLE cargo_requests DROP CONSTRAINT IF EXISTS cargo_requests_fixed_price_check;
ALTER TABLE cargo_requests ADD CONSTRAINT cargo_requests_fixed_price_check CHECK (kind <> 'fixed' OR price IS NOT NULL);
-- Aniq narx: yukni birinchi qabul qilgan logistika kompaniyasi
ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS claimed_by UUID REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ;
ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS claimed_user UUID REFERENCES users(id) ON DELETE SET NULL;  -- qabul qilgan dispetcher

-- Taklif: qaysi dispetcher berdi (yuk beruvchi u bilan bog'lanadi; haydovchi bilan emas)
CREATE OR REPLACE FUNCTION core_cargo_offer_json(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', f.id, 'request_id', f.request_id, 'status', f.status,
    'carrier', jsonb_build_object('id', c.id, 'name', c.name),
    'dispatcher', CASE WHEN u.id IS NOT NULL THEN jsonb_build_object('name', u.full_name, 'phone', u.phone) END,
    'price_base', f.price_base, 'price_loading', f.price_loading, 'price_docs', f.price_docs, 'price_total', f.price_total,
    'ready_at', f.ready_at, 'vehicle_note', f.vehicle_note, 'note', f.note,
    'created_at', f.created_at, 'updated_at', f.updated_at,
    'delivered_orders', (SELECT COUNT(*) FROM orders o WHERE o.company_id = c.id AND o.status = 'delivered'))
  FROM cargo_offers f JOIN companies c ON c.id = f.carrier_company_id LEFT JOIN users u ON u.id = f.created_by WHERE f.id = p_id
$$ LANGUAGE sql STABLE;

-- Narx kelishilmay uzatgan kompaniyalar (ular endi bu yukni qabul qila olmaydi)
CREATE TABLE IF NOT EXISTS cargo_request_passes (
  request_id         UUID NOT NULL REFERENCES cargo_requests(id) ON DELETE CASCADE,
  carrier_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  note               TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (request_id, carrier_company_id)
);
ALTER TABLE cargo_request_passes ENABLE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────────
-- JSON: turi, narxi, kim qabul qilgani; telefon faqat yuk egasiga va yukni olgan kompaniyaga
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_cargo_request_json(p_id UUID, p_full BOOLEAN, p_carrier UUID DEFAULT NULL) RETURNS JSONB AS $$
DECLARE r cargo_requests; j JSONB; o orders; v_winner UUID; v_mine BOOLEAN;
BEGIN
  SELECT * INTO r FROM cargo_requests WHERE id = p_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT f.carrier_company_id INTO v_winner FROM cargo_offers f WHERE f.id = r.accepted_offer_id;
  j := jsonb_build_object(
    'id', r.id, 'request_no', r.request_no, 'status', core_cargo_state(r), 'kind', r.kind, 'price', r.price,
    'shipper', (SELECT jsonb_build_object('id', c.id, 'name', c.name) FROM companies c WHERE c.id = r.company_id),
    'cargo_name', r.cargo_name, 'cargo_weight', r.cargo_weight, 'car_type_needed', r.car_type_needed,
    'from_city', r.from_city, 'to_city', r.to_city, 'from_address', r.from_address, 'to_address', r.to_address,
    'pickup_date', r.pickup_date, 'offer_deadline', r.offer_deadline,
    'notes', r.notes, 'cancel_reason', r.cancel_reason, 'created_at', r.created_at, 'updated_at', r.updated_at,
    'claimed', r.claimed_by IS NOT NULL,
    'targets', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) ORDER BY c.name)
                         FROM cargo_request_targets t JOIN companies c ON c.id = t.carrier_company_id
                         WHERE t.request_id = r.id), '[]'),
    'offers_count', (SELECT COUNT(*) FROM cargo_offers f WHERE f.request_id = r.id AND f.status IN ('active','accepted')));

  IF p_full THEN
    j := j || jsonb_build_object(
      'contact_phone', r.contact_phone,
      'claimed_by', (SELECT jsonb_build_object('id', c.id, 'name', c.name) FROM companies c WHERE c.id = r.claimed_by),
      'claimed_dispatcher', (SELECT jsonb_build_object('name', u.full_name, 'phone', u.phone) FROM users u WHERE u.id = r.claimed_user),
      'passed', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'note', p.note, 'at', p.created_at) ORDER BY p.created_at)
                          FROM cargo_request_passes p JOIN companies c ON c.id = p.carrier_company_id WHERE p.request_id = r.id), '[]'),
      'offers', COALESCE((SELECT jsonb_agg(core_cargo_offer_json(f.id) ORDER BY (f.status = 'accepted') DESC, f.price_total, f.created_at)
                          FROM cargo_offers f WHERE f.request_id = r.id AND f.status <> 'withdrawn'), '[]'),
      'accepted_offer', CASE WHEN r.accepted_offer_id IS NOT NULL THEN core_cargo_offer_json(r.accepted_offer_id) END,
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
    v_mine := COALESCE(r.claimed_by = p_carrier, false) OR COALESCE(v_winner = p_carrier, false);
    j := j || jsonb_build_object(
      'mine', v_mine,
      'claimed_by_other', r.claimed_by IS NOT NULL AND r.claimed_by <> p_carrier,
      'claimed_by_name', CASE WHEN r.claimed_by IS NOT NULL AND r.claimed_by <> p_carrier
                              THEN (SELECT name FROM companies WHERE id = r.claimed_by) END,
      'awarded_other', v_winner IS NOT NULL AND v_winner <> p_carrier,
      'passed_by_me', EXISTS (SELECT 1 FROM cargo_request_passes p WHERE p.request_id = r.id AND p.carrier_company_id = p_carrier),
      'contact_phone', CASE WHEN v_mine THEN r.contact_phone END,
      'contact_name', CASE WHEN v_mine THEN (SELECT full_name FROM users WHERE id = r.created_by) END,
      'best_price', CASE WHEN r.kind = 'auction' THEN (SELECT MIN(f.price_total) FROM cargo_offers f WHERE f.request_id = r.id AND f.status IN ('active','accepted')) END,
      'my_offer', (SELECT core_cargo_offer_json(f.id) FROM cargo_offers f WHERE f.request_id = r.id AND f.carrier_company_id = p_carrier),
      'order', CASE WHEN r.order_id IS NOT NULL AND EXISTS (SELECT 1 FROM orders x WHERE x.id = r.order_id AND x.company_id = p_carrier)
                    THEN (SELECT jsonb_build_object('id', x.id, 'order_no', x.order_no, 'status', x.status) FROM orders x WHERE x.id = r.order_id) END);
  END IF;
  RETURN j;
END $$ LANGUAGE plpgsql STABLE;

-- ─────────────────────────────────────────────
-- Yaratish: turi va narxi (011 dagi tekshiruvlar o'zgarmagan)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_cargo_request_create(p_ctx JSONB, p_data JSONB, p_targets JSONB, p_key TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE
  c UUID;
  v_id UUID;
  v_pickup TIMESTAMPTZ := core_cargo_ts(p_data->>'pickup_date', 'Yuklash vaqti');
  v_deadline TIMESTAMPTZ := COALESCE(core_cargo_ts(p_data->>'offer_deadline', 'Takliflar muddati'), NOW() + INTERVAL '4 hours');
  v_kind TEXT := COALESCE(NULLIF(p_data->>'kind', ''), 'auction');
  v_price NUMERIC := core_num(p_data->>'price', 'Narx', 0);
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

  IF v_kind NOT IN ('auction','fixed') THEN PERFORM sd_err('SD400', 'E''lon turi: aniq narx yoki auksion'); END IF;
  IF v_price = 0 THEN v_price := NULL; END IF;
  IF v_kind = 'fixed' AND v_price IS NULL THEN PERFORM sd_err('SD400', 'Aniq narxli e''londa narx kiritilishi shart'); END IF;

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
                             contact_phone, notes, idempotency_key, kind, price)
  VALUES (c, sd_user(p_ctx), 'Y-' || lpad(nextval('cargo_request_seq')::TEXT, 5, '0'),
          mp_text(p_data->>'cargo_name', 'Yuk nomi', 200, true), core_num(p_data->>'cargo_weight', 'Og''irlik (t)', 0),
          mp_text(p_data->>'car_type_needed', 'Transport turi', 20),
          mp_text(p_data->>'from_city', 'Qayerdan', 100, true), mp_text(p_data->>'to_city', 'Qayerga', 100, true),
          mp_text(p_data->>'from_address', 'Yuklash manzili', 300), mp_text(p_data->>'to_address', 'Tushirish manzili', 300),
          v_pickup, v_deadline,
          COALESCE(mp_text(p_data->>'contact_phone', 'Telefon', 30), v_user.phone),
          mp_text(p_data->>'notes', 'Izoh', 1000), p_key, v_kind, v_price)
  RETURNING id INTO v_id;
  INSERT INTO cargo_request_targets(request_id, carrier_company_id) SELECT v_id, unnest(v_targets);
  PERFORM write_audit(p_ctx, 'cargo.request.create', 'cargo_request', v_id,
                      jsonb_build_object('targets', to_jsonb(v_targets), 'kind', v_kind, 'price', v_price));
  RETURN core_cargo_request_json(v_id, true);
END $$ LANGUAGE plpgsql;

-- Auksion taklifi: aniq narxli e'longa taklif berilmaydi (u qabul qilinadi), uzatgan kompaniya qayta taklif bermaydi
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
  IF r.kind = 'fixed' THEN PERFORM sd_err('SD409', 'Aniq narxli e''lon: taklif emas, qabul qilinadi'); END IF;
  IF EXISTS (SELECT 1 FROM cargo_request_passes p WHERE p.request_id = r.id AND p.carrier_company_id = c) THEN
    PERFORM sd_err('SD409', 'Bu yukni boshqa kompaniyalarga uzatgansiz');
  END IF;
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

-- ─────────────────────────────────────────────
-- Aniq narx: birinchi qabul qilgan oladi (qator qulflanadi — bir vaqtda bosilsa ham bitta g'olib)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_cargo_claim(p_ctx JSONB, p_request UUID) RETURNS JSONB AS $$
DECLARE c UUID; r cargo_requests;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher']);
  c := sd_company(p_ctx);
  PERFORM core_cargo_target(p_ctx, p_request);
  SELECT * INTO r FROM cargo_requests WHERE id = p_request FOR UPDATE;
  IF r.kind <> 'fixed' THEN PERFORM sd_err('SD409', 'Auksion e''loni: narx taklif qiling'); END IF;
  IF r.claimed_by = c THEN RETURN core_cargo_request_json(r.id, false, c); END IF;
  IF EXISTS (SELECT 1 FROM cargo_request_passes p WHERE p.request_id = r.id AND p.carrier_company_id = c) THEN
    PERFORM sd_err('SD409', 'Bu yukni boshqa kompaniyalarga uzatgansiz');
  END IF;
  IF core_cargo_state(r) <> 'open' THEN PERFORM sd_err('SD409', 'E''lon yopilgan'); END IF;
  IF r.claimed_by IS NOT NULL THEN PERFORM sd_err('SD409', 'Boshqa dispetcher birinchi bo''lib qabul qildi'); END IF;
  UPDATE cargo_requests SET claimed_by = c, claimed_at = NOW(), claimed_user = sd_user(p_ctx), updated_at = NOW() WHERE id = r.id;
  PERFORM write_audit(p_ctx, 'cargo.request.claim', 'cargo_request', r.id, jsonb_build_object('carrier', c));
  RETURN core_cargo_request_json(r.id, false, c);
END $$ LANGUAGE plpgsql;

-- Narx kelishilmadi: boshqa hamkor kompaniyalar dispetcherlariga uzatish
CREATE OR REPLACE FUNCTION core_cargo_pass(p_ctx JSONB, p_request UUID, p_note TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE c UUID; r cargo_requests; v_note TEXT := mp_text(p_note, 'Izoh', 500);
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher']);
  c := sd_company(p_ctx);
  PERFORM core_cargo_target(p_ctx, p_request);
  SELECT * INTO r FROM cargo_requests WHERE id = p_request FOR UPDATE;
  IF r.status <> 'open' THEN PERFORM sd_err('SD409', 'E''lon yopilgan'); END IF;
  IF r.kind = 'fixed' AND r.claimed_by IS DISTINCT FROM c THEN PERFORM sd_err('SD409', 'Avval yukni qabul qiling'); END IF;
  INSERT INTO cargo_request_passes(request_id, carrier_company_id, note) VALUES (r.id, c, v_note)
  ON CONFLICT (request_id, carrier_company_id) DO NOTHING;
  UPDATE cargo_requests SET claimed_by = NULL, claimed_at = NULL, claimed_user = NULL, updated_at = NOW() WHERE id = r.id AND claimed_by = c;
  UPDATE cargo_offers SET status = 'withdrawn', updated_at = NOW() WHERE request_id = r.id AND carrier_company_id = c AND status = 'active';
  PERFORM write_audit(p_ctx, 'cargo.request.pass', 'cargo_request', r.id, jsonb_build_object('carrier', c, 'note', v_note));
  RETURN core_cargo_request_json(r.id, false, c);
END $$ LANGUAGE plpgsql;

-- Aniq narx: mijoz bilan kelishildi → logistika kompaniyasida buyurtma (pending). Narx berilmasa e'lon narxi.
CREATE OR REPLACE FUNCTION core_cargo_deal(p_ctx JSONB, p_request UUID, p_price TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE c UUID; r cargo_requests; v_price NUMERIC := core_num(p_price, 'Narx', 0); v_offer UUID; v_order UUID; v_shipper TEXT; v_owner users;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher']);
  c := sd_company(p_ctx);
  PERFORM core_cargo_target(p_ctx, p_request);
  SELECT * INTO r FROM cargo_requests WHERE id = p_request FOR UPDATE;
  IF r.status = 'awarded' AND r.claimed_by = c THEN RETURN core_cargo_request_json(r.id, false, c); END IF;
  IF r.kind <> 'fixed' OR r.claimed_by IS DISTINCT FROM c THEN PERFORM sd_err('SD409', 'Avval yukni qabul qiling'); END IF;
  IF core_cargo_state(r) <> 'open' THEN PERFORM sd_err('SD409', 'E''lon yopilgan'); END IF;
  IF v_price IS NULL OR v_price = 0 THEN v_price := r.price; END IF;

  -- E'lon narxidan farqli narx: yuk beruvchi tasdiqlaydi (taklif sifatida), buyurtma hali ochilmaydi
  IF v_price <> r.price THEN
    INSERT INTO cargo_offers(request_id, carrier_company_id, created_by, price_base, price_total, note, status)
    VALUES (r.id, c, sd_user(p_ctx), v_price, v_price, 'Aniq narxli e''lon: mijoz bilan kelishilgan narx', 'active')
    ON CONFLICT (request_id, carrier_company_id) DO UPDATE SET created_by = EXCLUDED.created_by, price_base = EXCLUDED.price_base,
      price_loading = 0, price_docs = 0, price_total = EXCLUDED.price_total, status = 'active', updated_at = NOW();
    PERFORM write_audit(p_ctx, 'cargo.request.propose', 'cargo_request', r.id, jsonb_build_object('price', v_price));
    RETURN core_cargo_request_json(r.id, false, c);
  END IF;

  INSERT INTO cargo_offers(request_id, carrier_company_id, created_by, price_base, price_total, note, status)
  VALUES (r.id, c, sd_user(p_ctx), v_price, v_price, 'Aniq narxli e''lon: mijoz bilan kelishilgan', 'accepted')
  ON CONFLICT (request_id, carrier_company_id) DO UPDATE SET price_base = EXCLUDED.price_base, price_loading = 0, price_docs = 0,
    price_total = EXCLUDED.price_total, status = 'accepted', updated_at = NOW()
  RETURNING id INTO v_offer;

  SELECT * INTO v_owner FROM users WHERE id = r.created_by;
  SELECT name INTO v_shipper FROM companies WHERE id = r.company_id;
  INSERT INTO orders(company_id, dispatcher_id, order_no, cargo_name, cargo_weight, car_type_needed, from_city, to_city,
                     from_address, to_address, customer_name, customer_phone, customer_company, price,
                     pickup_date, notes, status, cargo_request_id)
  VALUES (c, sd_user(p_ctx), 'KRV-' || lpad(nextval('core_order_seq')::TEXT, 6, '0'),
          r.cargo_name, r.cargo_weight, r.car_type_needed, r.from_city, r.to_city, r.from_address, r.to_address,
          v_owner.full_name, r.contact_phone, v_shipper, v_price, r.pickup_date,
          concat_ws(E'\n', 'Yuk e''loni ' || r.request_no || ' (aniq narx, Karvandor orqali)', r.notes), 'pending', r.id)
  RETURNING id INTO v_order;
  UPDATE cargo_requests SET status = 'awarded', accepted_offer_id = v_offer, order_id = v_order, updated_at = NOW() WHERE id = r.id;
  PERFORM write_audit(p_ctx, 'cargo.request.deal', 'cargo_request', r.id, jsonb_build_object('order_id', v_order, 'price', v_price));
  PERFORM write_audit(p_ctx, 'core.order.create', 'order', v_order, jsonb_build_object('to', 'pending', 'source', 'cargo_request', 'request_no', r.request_no));
  RETURN core_cargo_request_json(r.id, false, c);
END $$ LANGUAGE plpgsql;

-- Yuk beruvchi narxni rad etadi. Aniq narxda yuk boshqa hamkor kompaniyalar dispetcherlariga qaytadi.
CREATE OR REPLACE FUNCTION core_cargo_offer_reject(p_ctx JSONB, p_offer UUID, p_note TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE f cargo_offers; r cargo_requests; v_note TEXT := mp_text(p_note, 'Sabab', 500);
BEGIN
  PERFORM core_require(p_ctx, ARRAY['cargo_owner']);
  SELECT * INTO f FROM cargo_offers WHERE id = p_offer;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Taklif topilmadi'); END IF;
  SELECT * INTO r FROM cargo_requests WHERE id = f.request_id AND company_id = sd_company(p_ctx) FOR UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Taklif topilmadi'); END IF;
  IF r.status <> 'open' OR f.status <> 'active' THEN PERFORM sd_err('SD409', 'Bu taklif endi amal qilmaydi'); END IF;
  UPDATE cargo_offers SET status = 'rejected', updated_at = NOW() WHERE id = f.id;
  IF r.kind = 'fixed' THEN
    INSERT INTO cargo_request_passes(request_id, carrier_company_id, note) VALUES (r.id, f.carrier_company_id, COALESCE(v_note, 'Yuk beruvchi narxni rad etdi'))
    ON CONFLICT (request_id, carrier_company_id) DO NOTHING;
    UPDATE cargo_requests SET claimed_by = NULL, claimed_at = NULL, claimed_user = NULL, updated_at = NOW()
     WHERE id = r.id AND claimed_by = f.carrier_company_id;
  END IF;
  PERFORM write_audit(p_ctx, 'cargo.offer.reject', 'cargo_request', r.id, jsonb_build_object('offer_id', f.id, 'note', v_note));
  RETURN core_cargo_request_json(r.id, true);
END $$ LANGUAGE plpgsql;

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
