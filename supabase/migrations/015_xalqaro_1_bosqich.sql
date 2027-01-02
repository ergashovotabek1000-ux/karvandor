-- ═══════════════════════════════════════════════════════════════
-- 015: Xalqaro tashuv, 1-bosqich (Otabek, 2027-01-02: "1-bosqichni boshla")
--
-- Faqat YANGI maydonlar va funksiyalar qo'shiladi; mavjud oqim (aniq narx, auksion, buyurtma holatlari)
-- o'zgarmaydi. Yangi maydonlarning hammasi ixtiyoriy yoki standart qiymatli, shuning uchun hozirgi pilot
-- ma'lumotlari va eski API so'rovlari avvalgidek ishlaydi.
--
--  * Yuk e'loni (cargo_requests) va buyurtma (orders): yuklash/tushirish mamlakati (ISO 3166-1 alpha-2,
--    standart UZ), valyuta (standart UZS), Incoterms 2020, hajm (m3), joy soni, ADR klassi, qabul qiluvchi.
--    Buyurtmada qo'shimcha: valyuta kursi (1 birlik = N so'm, dispetcher kiritadi).
--  * Narx takliflari e'lon valyutasida: taklif JSON'iga e'lon valyutasi qo'shiladi.
--  * E'londan ochilgan buyurtma xalqaro maydonlarni avtomatik oladi (trigger): deal/accept funksiyalari
--    o'zgartirilmaydi.
--  * Hujjatlar: xalqaro turlar (xalqaro guvohnoma, viza, Green card, CEMT, ikki tomonlama ruxsatnoma va h.k.),
--    muddat holati (ok / soon / expired) va muddati yaqin hujjatlar ro'yxati.
--  * CMR: buyurtma bo'yicha yuk xati ma'lumoti (PDF'ni backend yasaydi: backend/src/documents/cmr.js).
--
-- Jonli bazaga faqat Otabekning alohida roziligi bilan qo'llanadi.
-- ═══════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────
-- 1. Ustunlar
-- ─────────────────────────────────────────────
ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS from_country CHAR(2) NOT NULL DEFAULT 'UZ';
ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS to_country   CHAR(2) NOT NULL DEFAULT 'UZ';
ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS currency     TEXT    NOT NULL DEFAULT 'UZS';
ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS incoterms    TEXT;
ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS cargo_volume NUMERIC(8,2);
ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS cargo_places INT;
ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS adr_class    TEXT;
ALTER TABLE cargo_requests ADD COLUMN IF NOT EXISTS consignee    TEXT;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS from_country  CHAR(2) NOT NULL DEFAULT 'UZ';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS to_country    CHAR(2) NOT NULL DEFAULT 'UZ';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS incoterms     TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cargo_volume  NUMERIC(8,2);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cargo_places  INT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS adr_class     TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS consignee     TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(14,4);
UPDATE orders SET currency = 'UZS' WHERE currency IS NULL;

-- Ruxsat etilgan qiymatlar (eski qatorlar standart qiymatlarga mos keladi)
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['cargo_requests','orders'] LOOP
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', t, t || '_country_check');
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (from_country ~ ''^[A-Z]{2}$'' AND to_country ~ ''^[A-Z]{2}$'')', t, t || '_country_check');
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', t, t || '_currency_check');
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (currency IS NULL OR currency IN (''UZS'',''USD'',''EUR'',''RUB'',''CNY'',''KZT'',''TRY''))', t, t || '_currency_check');
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', t, t || '_incoterms_check');
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (incoterms IS NULL OR incoterms IN (''EXW'',''FCA'',''CPT'',''CIP'',''DAP'',''DPU'',''DDP'',''FAS'',''FOB'',''CFR'',''CIF''))', t, t || '_incoterms_check');
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', t, t || '_adr_check');
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (adr_class IS NULL OR adr_class IN (''1'',''2'',''3'',''4.1'',''4.2'',''4.3'',''5.1'',''5.2'',''6.1'',''6.2'',''7'',''8'',''9''))', t, t || '_adr_check');
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', t, t || '_units_check');
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK ((cargo_volume IS NULL OR cargo_volume > 0) AND (cargo_places IS NULL OR cargo_places > 0))', t, t || '_units_check');
  END LOOP;
END $$;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_exchange_rate_check;
ALTER TABLE orders ADD CONSTRAINT orders_exchange_rate_check CHECK (exchange_rate IS NULL OR exchange_rate > 0);

-- ─────────────────────────────────────────────
-- 2. Kiritishni tekshirish: p_data dagi xalqaro maydonlar → tozalangan JSONB (faqat berilgan kalitlar)
--    Bo'sh qator = qiymatni olib tashlash (mamlakat/valyutada standartga qaytish).
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_intl_clean(p_data JSONB) RETURNS JSONB AS $$
DECLARE
  out JSONB := '{}';
  v TEXT;
  n NUMERIC;
BEGIN
  IF p_data ? 'from_country' THEN
    v := upper(NULLIF(trim(COALESCE(p_data->>'from_country', '')), ''));
    IF v IS NOT NULL AND v !~ '^[A-Z]{2}$' THEN PERFORM sd_err('SD400', 'Yuklash mamlakati: ikki harfli kod (masalan, UZ)'); END IF;
    out := out || jsonb_build_object('from_country', COALESCE(v, 'UZ'));
  END IF;
  IF p_data ? 'to_country' THEN
    v := upper(NULLIF(trim(COALESCE(p_data->>'to_country', '')), ''));
    IF v IS NOT NULL AND v !~ '^[A-Z]{2}$' THEN PERFORM sd_err('SD400', 'Tushirish mamlakati: ikki harfli kod (masalan, KZ)'); END IF;
    out := out || jsonb_build_object('to_country', COALESCE(v, 'UZ'));
  END IF;
  IF p_data ? 'currency' THEN
    v := upper(NULLIF(trim(COALESCE(p_data->>'currency', '')), ''));
    IF v IS NOT NULL AND v NOT IN ('UZS','USD','EUR','RUB','CNY','KZT','TRY') THEN
      PERFORM sd_err('SD400', 'Valyuta: UZS, USD, EUR, RUB, CNY, KZT yoki TRY');
    END IF;
    out := out || jsonb_build_object('currency', COALESCE(v, 'UZS'));
  END IF;
  IF p_data ? 'incoterms' THEN
    v := upper(NULLIF(trim(COALESCE(p_data->>'incoterms', '')), ''));
    IF v IS NOT NULL AND v NOT IN ('EXW','FCA','CPT','CIP','DAP','DPU','DDP','FAS','FOB','CFR','CIF') THEN
      PERFORM sd_err('SD400', 'Incoterms 2020: EXW, FCA, CPT, CIP, DAP, DPU, DDP, FAS, FOB, CFR yoki CIF');
    END IF;
    out := out || jsonb_build_object('incoterms', v);
  END IF;
  IF p_data ? 'cargo_volume' THEN
    n := core_num(p_data->>'cargo_volume', 'Hajm (m3)', 0);
    IF n = 0 THEN n := NULL; END IF;
    IF n > 500 THEN PERFORM sd_err('SD400', 'Hajm (m3) 500 dan oshmasin'); END IF;
    out := out || jsonb_build_object('cargo_volume', n);
  END IF;
  IF p_data ? 'cargo_places' THEN
    v := NULLIF(trim(COALESCE(p_data->>'cargo_places', '')), '');
    IF v IS NOT NULL AND (v !~ '^\d{1,6}$' OR v::INT = 0) THEN PERFORM sd_err('SD400', 'Joy soni musbat butun son bo''lishi kerak'); END IF;
    out := out || jsonb_build_object('cargo_places', v::INT);
  END IF;
  IF p_data ? 'adr_class' THEN
    v := NULLIF(trim(COALESCE(p_data->>'adr_class', '')), '');
    IF v IS NOT NULL AND v NOT IN ('1','2','3','4.1','4.2','4.3','5.1','5.2','6.1','6.2','7','8','9') THEN
      PERFORM sd_err('SD400', 'ADR klassi: 1–9 (masalan, 3 yoki 4.1)');
    END IF;
    out := out || jsonb_build_object('adr_class', v);
  END IF;
  IF p_data ? 'consignee' THEN
    out := out || jsonb_build_object('consignee', mp_text(p_data->>'consignee', 'Qabul qiluvchi', 300));
  END IF;
  IF p_data ? 'exchange_rate' THEN
    n := core_num(p_data->>'exchange_rate', 'Valyuta kursi', 0);
    IF n = 0 THEN n := NULL; END IF;
    out := out || jsonb_build_object('exchange_rate', n);
  END IF;
  RETURN out;
END $$ LANGUAGE plpgsql;

-- JSON ko'rinishi (e'lon va buyurtma uchun bir xil)
CREATE OR REPLACE FUNCTION core_intl_json(p_from TEXT, p_to TEXT, p_currency TEXT, p_incoterms TEXT, p_volume NUMERIC,
                                          p_places INT, p_adr TEXT, p_consignee TEXT) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'from_country', p_from, 'to_country', p_to, 'international', p_from IS DISTINCT FROM p_to,
    'currency', COALESCE(p_currency, 'UZS'), 'incoterms', p_incoterms,
    'cargo_volume', p_volume, 'cargo_places', p_places, 'adr_class', p_adr, 'consignee', p_consignee)
$$ LANGUAGE sql IMMUTABLE;

-- ─────────────────────────────────────────────
-- 3. Yuk e'loni: yaratish (xalqaro maydonlar bilan) va JSON
-- ─────────────────────────────────────────────
-- Avvalgi JSON funksiyasi o'z nomini o'zgartiradi, yangisi uning natijasiga xalqaro maydonlarni qo'shadi.
-- Shu tufayli claim, pass, deal, inbox va boshqa funksiyalar o'zgartirilmasdan yangi maydonlarni qaytaradi.
DO $$
BEGIN
  IF to_regprocedure('core_cargo_request_json_base(uuid, boolean, uuid)') IS NULL THEN
    ALTER FUNCTION core_cargo_request_json(UUID, BOOLEAN, UUID) RENAME TO core_cargo_request_json_base;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION core_cargo_request_json(p_id UUID, p_full BOOLEAN, p_carrier UUID DEFAULT NULL) RETURNS JSONB AS $$
DECLARE j JSONB; r cargo_requests;
BEGIN
  j := core_cargo_request_json_base(p_id, p_full, p_carrier);
  IF j IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO r FROM cargo_requests WHERE id = p_id;
  RETURN j || core_intl_json(r.from_country, r.to_country, r.currency, r.incoterms, r.cargo_volume, r.cargo_places, r.adr_class, r.consignee);
END $$ LANGUAGE plpgsql STABLE;

-- Taklif narxi e'lon valyutasida
CREATE OR REPLACE FUNCTION core_cargo_offer_json(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', f.id, 'request_id', f.request_id, 'status', f.status,
    'carrier', jsonb_build_object('id', c.id, 'name', c.name),
    'dispatcher', CASE WHEN u.id IS NOT NULL THEN jsonb_build_object('name', u.full_name, 'phone', u.phone) END,
    'price_base', f.price_base, 'price_loading', f.price_loading, 'price_docs', f.price_docs, 'price_total', f.price_total,
    'currency', COALESCE(q.currency, 'UZS'),
    'ready_at', f.ready_at, 'vehicle_note', f.vehicle_note, 'note', f.note,
    'created_at', f.created_at, 'updated_at', f.updated_at,
    'delivered_orders', (SELECT COUNT(*) FROM orders o WHERE o.company_id = c.id AND o.status = 'delivered'))
  FROM cargo_offers f JOIN companies c ON c.id = f.carrier_company_id JOIN cargo_requests q ON q.id = f.request_id
  LEFT JOIN users u ON u.id = f.created_by WHERE f.id = p_id
$$ LANGUAGE sql STABLE;

-- Yaratish: avval xalqaro maydonlar tekshiriladi (xato bo'lsa hech narsa yozilmaydi),
-- keyin 012 dagi yaratish funksiyasi (o'zgarmagan), so'ng maydonlar shu tranzaksiyada yoziladi.
CREATE OR REPLACE FUNCTION core_cargo_request_create_intl(p_ctx JSONB, p_data JSONB, p_targets JSONB, p_key TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE v_intl JSONB := core_intl_clean(COALESCE(p_data, '{}') - 'exchange_rate'); j JSONB; v_id UUID; v_existing BOOLEAN := false;
BEGIN
  IF p_key IS NOT NULL THEN
    v_existing := EXISTS (SELECT 1 FROM cargo_requests WHERE company_id = sd_company(p_ctx) AND idempotency_key = p_key);
  END IF;
  j := core_cargo_request_create(p_ctx, p_data, p_targets, p_key);
  v_id := (j->>'id')::UUID;
  IF NOT v_existing AND v_intl <> '{}' THEN
    UPDATE cargo_requests SET
      from_country = COALESCE(v_intl->>'from_country', from_country),
      to_country   = COALESCE(v_intl->>'to_country', to_country),
      currency     = COALESCE(v_intl->>'currency', currency),
      incoterms    = v_intl->>'incoterms',
      cargo_volume = (v_intl->>'cargo_volume')::NUMERIC,
      cargo_places = (v_intl->>'cargo_places')::INT,
      adr_class    = v_intl->>'adr_class',
      consignee    = v_intl->>'consignee'
    WHERE id = v_id;
    PERFORM write_audit(p_ctx, 'cargo.request.intl', 'cargo_request', v_id, v_intl);
  END IF;
  RETURN core_cargo_request_json(v_id, true);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- 4. Buyurtma: e'londan o'tkazish (trigger), JSON, yaratish va tahrirlash
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_order_intl_from_request() RETURNS TRIGGER AS $$
DECLARE r cargo_requests;
BEGIN
  IF NEW.cargo_request_id IS NOT NULL THEN
    SELECT * INTO r FROM cargo_requests WHERE id = NEW.cargo_request_id;
    IF FOUND THEN
      NEW.from_country := r.from_country; NEW.to_country := r.to_country; NEW.currency := r.currency;
      NEW.incoterms := r.incoterms; NEW.cargo_volume := r.cargo_volume; NEW.cargo_places := r.cargo_places;
      NEW.adr_class := r.adr_class; NEW.consignee := r.consignee;
    END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_orders_intl_from_request ON orders;
CREATE TRIGGER trg_orders_intl_from_request BEFORE INSERT ON orders FOR EACH ROW EXECUTE FUNCTION core_order_intl_from_request();

CREATE OR REPLACE FUNCTION core_order_json(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', o.id, 'order_no', o.order_no, 'company_id', o.company_id, 'status', o.status,
    'cargo_name', o.cargo_name, 'cargo_weight', o.cargo_weight, 'car_type_needed', o.car_type_needed,
    'from_city', o.from_city, 'to_city', o.to_city, 'from_address', o.from_address, 'to_address', o.to_address,
    'customer_name', o.customer_name, 'customer_phone', o.customer_phone, 'customer_company', o.customer_company,
    'price', o.price, 'currency', o.currency, 'pickup_date', o.pickup_date, 'delivery_date', o.delivery_date,
    'notes', o.notes, 'cancel_reason', o.cancel_reason, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'driver', CASE WHEN o.driver_id IS NOT NULL THEN jsonb_build_object('id', d.id, 'name', du.full_name, 'phone', du.phone) END,
    'vehicle', CASE WHEN o.vehicle_id IS NOT NULL THEN jsonb_build_object('id', v.id, 'plate_number', v.plate_number, 'type', v.type, 'model', v.model) END,
    'dispatcher', CASE WHEN o.dispatcher_id IS NOT NULL THEN jsonb_build_object('name', pu.full_name, 'phone', pu.phone) END)
    || core_intl_json(o.from_country, o.to_country, o.currency, o.incoterms, o.cargo_volume, o.cargo_places, o.adr_class, o.consignee)
    || jsonb_build_object('exchange_rate', o.exchange_rate)
  FROM orders o
  LEFT JOIN drivers d ON d.id = o.driver_id LEFT JOIN users du ON du.id = d.user_id
  LEFT JOIN vehicles v ON v.id = o.vehicle_id
  LEFT JOIN users pu ON pu.id = o.dispatcher_id
  WHERE o.id = p_id
$$ LANGUAGE sql STABLE;

-- Xalqaro maydonlarni yozish (faqat berilgan kalitlar). Rahbar va dispetcher, o'z kompaniyasining buyurtmasi.
CREATE OR REPLACE FUNCTION core_order_intl_save(p_ctx JSONB, p_id UUID, p_data JSONB) RETURNS JSONB AS $$
DECLARE o orders; v JSONB := core_intl_clean(COALESCE(p_data, '{}'));
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher']);
  o := core_order_of(p_ctx, p_id);
  IF o.status IN ('delivered','cancelled') THEN PERFORM sd_err('SD409', 'Yakunlangan buyurtmani o''zgartirib bo''lmaydi'); END IF;
  IF v = '{}' THEN RETURN core_order_json(o.id); END IF;
  UPDATE orders SET
    from_country  = CASE WHEN v ? 'from_country' THEN v->>'from_country' ELSE from_country END,
    to_country    = CASE WHEN v ? 'to_country' THEN v->>'to_country' ELSE to_country END,
    currency      = CASE WHEN v ? 'currency' THEN v->>'currency' ELSE currency END,
    incoterms     = CASE WHEN v ? 'incoterms' THEN v->>'incoterms' ELSE incoterms END,
    cargo_volume  = CASE WHEN v ? 'cargo_volume' THEN (v->>'cargo_volume')::NUMERIC ELSE cargo_volume END,
    cargo_places  = CASE WHEN v ? 'cargo_places' THEN (v->>'cargo_places')::INT ELSE cargo_places END,
    adr_class     = CASE WHEN v ? 'adr_class' THEN v->>'adr_class' ELSE adr_class END,
    consignee     = CASE WHEN v ? 'consignee' THEN v->>'consignee' ELSE consignee END,
    exchange_rate = CASE WHEN v ? 'exchange_rate' THEN (v->>'exchange_rate')::NUMERIC ELSE exchange_rate END,
    updated_at    = NOW()
  WHERE id = o.id;
  PERFORM write_audit(p_ctx, 'core.order.intl', 'order', o.id, v);
  RETURN core_order_json(o.id);
END $$ LANGUAGE plpgsql;

-- Yaratish: 010 dagi funksiya (o'zgarmagan) + xalqaro maydonlar shu tranzaksiyada
CREATE OR REPLACE FUNCTION core_order_create_intl(p_ctx JSONB, p_data JSONB, p_key TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE v_intl JSONB := core_intl_clean(COALESCE(p_data, '{}')); j JSONB;
BEGIN
  j := core_order_create(p_ctx, p_data, p_key);
  IF v_intl = '{}' THEN RETURN j; END IF;
  RETURN core_order_intl_save(p_ctx, (j->>'id')::UUID, v_intl);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- 5. CMR yuk xati uchun ma'lumot (PDF backendda yasaladi)
--    Rahbar, dispetcher (o'z kompaniyasi) va haydovchi (o'z reysi).
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_order_cmr(p_ctx JSONB, p_id UUID) RETURNS JSONB AS $$
DECLARE o orders; r cargo_requests; v_sender TEXT; v_sender_phone TEXT;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher','driver']);
  o := core_order_of(p_ctx, p_id);
  IF o.cargo_request_id IS NOT NULL THEN
    SELECT * INTO r FROM cargo_requests WHERE id = o.cargo_request_id;
    SELECT name INTO v_sender FROM companies WHERE id = r.company_id;
    v_sender_phone := r.contact_phone;
  END IF;
  RETURN core_order_json(o.id) || jsonb_build_object(
    'cmr_no', 'CMR-' || COALESCE(o.order_no, left(o.id::TEXT, 8)),
    'sender', jsonb_build_object('name', COALESCE(v_sender, o.customer_company, o.customer_name),
                                 'phone', COALESCE(v_sender_phone, o.customer_phone), 'address', o.from_address),
    'carrier', (SELECT jsonb_build_object('name', c.name) FROM companies c WHERE c.id = o.company_id),
    'request_no', r.request_no,
    'issued_at', NOW());
END $$ LANGUAGE plpgsql STABLE;

-- ─────────────────────────────────────────────
-- 6. Hujjatlar: xalqaro turlar, muddat holati va eslatma
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS core_document_types (
  code        TEXT PRIMARY KEY,
  owner_type  TEXT NOT NULL CHECK (owner_type IN ('driver','vehicle')),
  name_uz     TEXT NOT NULL,
  name_ru     TEXT NOT NULL,
  intl        BOOLEAN NOT NULL DEFAULT false,
  sort        INT NOT NULL DEFAULT 0
);
ALTER TABLE core_document_types ENABLE ROW LEVEL SECURITY;
INSERT INTO core_document_types(code, owner_type, name_uz, name_ru, intl, sort) VALUES
  ('passport',         'driver',  'Pasport',                          'Паспорт',                          false, 10),
  ('license',          'driver',  'Haydovchilik guvohnomasi',         'Водительское удостоверение',       false, 20),
  ('med_cert',         'driver',  'Tibbiy ma''lumotnoma',             'Медицинская справка',              false, 30),
  ('intl_license',     'driver',  'Xalqaro haydovchilik guvohnomasi', 'Международное водительское удостоверение', true, 40),
  ('visa',             'driver',  'Viza',                             'Виза',                             true,  50),
  ('adr_driver',       'driver',  'ADR guvohnomasi (haydovchi)',      'Свидетельство ДОПОГ (водитель)',   true,  60),
  ('tech_passport',    'vehicle', 'Texnik pasport',                   'Техпаспорт',                       false, 110),
  ('insurance',        'vehicle', 'Sug''urta (OSAGO)',                'Страховка (ОСАГО)',                false, 120),
  ('green_card',       'vehicle', 'Green card sug''urtasi',           'Зелёная карта',                    true,  130),
  ('cemt_permit',      'vehicle', 'CEMT ruxsatnomasi',                'Разрешение ЕКМТ',                  true,  140),
  ('bilateral_permit', 'vehicle', 'Ikki tomonlama ruxsatnoma',        'Двустороннее разрешение',          true,  150),
  ('tir_permit',       'vehicle', 'TIR (karnet/ruxsatnoma)',          'TIR (книжка МДП)',                 true,  160),
  ('adr_permit',       'vehicle', 'ADR ruxsatnomasi (transport)',     'Свидетельство ДОПОГ (ТС)',         true,  170),
  ('tachograph',       'vehicle', 'Taxograf kartasi',                 'Карта тахографа',                  true,  180)
ON CONFLICT (code) DO UPDATE SET owner_type = EXCLUDED.owner_type, name_uz = EXCLUDED.name_uz, name_ru = EXCLUDED.name_ru,
  intl = EXCLUDED.intl, sort = EXCLUDED.sort;

-- Muddat holati: 30 kun qolganda 'soon', o'tgan bo'lsa 'expired'
CREATE OR REPLACE FUNCTION core_doc_state(p_expiry DATE) RETURNS TEXT AS $$
  SELECT CASE WHEN p_expiry IS NULL THEN 'none'
              WHEN p_expiry < CURRENT_DATE THEN 'expired'
              WHEN p_expiry <= CURRENT_DATE + 30 THEN 'soon'
              ELSE 'ok' END
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION core_document_json(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', x.id, 'owner_type', x.owner_type, 'owner_id', x.owner_id, 'doc_type', x.doc_type,
    'name_uz', COALESCE(t.name_uz, x.doc_type), 'name_ru', COALESCE(t.name_ru, x.doc_type), 'intl', COALESCE(t.intl, false),
    'number', x.notes, 'expiry_date', x.expiry_date, 'state', core_doc_state(x.expiry_date),
    'days_left', CASE WHEN x.expiry_date IS NOT NULL THEN x.expiry_date - CURRENT_DATE END,
    'owner_name', CASE WHEN x.owner_type = 'driver' THEN (SELECT u.full_name FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.id = x.owner_id)
                       ELSE (SELECT v.plate_number FROM vehicles v WHERE v.id = x.owner_id) END,
    'updated_at', x.updated_at)
  FROM documents x LEFT JOIN core_document_types t ON t.code = x.doc_type WHERE x.id = p_id
$$ LANGUAGE sql STABLE;

-- Egasi qaysi kompaniyaga tegishli (documents jadvalida company_id yo'q)
CREATE OR REPLACE FUNCTION core_doc_owner_company(p_owner_type TEXT, p_owner_id UUID) RETURNS UUID AS $$
  SELECT CASE WHEN p_owner_type = 'driver' THEN (SELECT company_id FROM drivers WHERE id = p_owner_id)
              WHEN p_owner_type = 'vehicle' THEN (SELECT company_id FROM vehicles WHERE id = p_owner_id) END
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION core_document_types_list() RETURNS JSONB AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('code', code, 'owner_type', owner_type, 'name_uz', name_uz, 'name_ru', name_ru, 'intl', intl)
                            ORDER BY sort), '[]') FROM core_document_types
$$ LANGUAGE sql STABLE;

-- Kompaniya hujjatlari. p_days berilsa: faqat muddati shu kun ichida tugaydigan yoki o'tganlar (eslatma).
-- Haydovchi faqat o'z hujjatlari va o'z mashinasinikini ko'radi.
CREATE OR REPLACE FUNCTION core_documents_list(p_ctx JSONB, p_days INT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE c UUID; v_driver UUID; v_is_driver BOOLEAN := p_ctx->>'role' = 'driver';
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher','driver']);
  c := sd_company(p_ctx);
  IF v_is_driver THEN SELECT id INTO v_driver FROM drivers WHERE user_id = sd_user(p_ctx); END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(core_document_json(x.id) ORDER BY x.expiry_date NULLS LAST, x.doc_type)
    FROM documents x
    WHERE core_doc_owner_company(x.owner_type, x.owner_id) = c
      AND (NOT v_is_driver
           OR (x.owner_type = 'driver' AND x.owner_id = v_driver)
           OR (x.owner_type = 'vehicle' AND x.owner_id IN (SELECT id FROM vehicles WHERE driver_id = v_driver)))
      AND (p_days IS NULL OR (x.expiry_date IS NOT NULL AND x.expiry_date <= CURRENT_DATE + p_days))), '[]');
END $$ LANGUAGE plpgsql STABLE;

-- Hujjat qo'shish yoki yangilash (egasi + turi bo'yicha bitta yozuv). Rahbar va dispetcher.
CREATE OR REPLACE FUNCTION core_document_save(p_ctx JSONB, p_data JSONB) RETURNS JSONB AS $$
DECLARE
  c UUID; v_id UUID; t core_document_types;
  v_owner_type TEXT := p_data->>'owner_type';
  v_owner UUID;
  v_expiry DATE;
  v_number TEXT := mp_text(p_data->>'number', 'Hujjat raqami', 100);
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher']);
  c := sd_company(p_ctx);
  SELECT * INTO t FROM core_document_types WHERE code = p_data->>'doc_type';
  IF NOT FOUND THEN PERFORM sd_err('SD400', 'Hujjat turi noma''lum'); END IF;
  IF v_owner_type IS DISTINCT FROM t.owner_type THEN PERFORM sd_err('SD400', 'Bu hujjat turi boshqa egaga tegishli'); END IF;
  BEGIN
    v_owner := NULLIF(p_data->>'owner_id', '')::UUID;
    v_expiry := NULLIF(p_data->>'expiry_date', '')::DATE;
  EXCEPTION WHEN others THEN PERFORM sd_err('SD400', 'Egasi yoki muddat noto''g''ri');
  END;
  IF v_owner IS NULL OR core_doc_owner_company(v_owner_type, v_owner) IS DISTINCT FROM c THEN
    PERFORM sd_err('SD404', 'Egasi topilmadi');
  END IF;
  IF v_expiry IS NOT NULL AND (v_expiry < DATE '2000-01-01' OR v_expiry > CURRENT_DATE + 7300) THEN
    PERFORM sd_err('SD400', 'Muddat sanasi noto''g''ri');
  END IF;
  SELECT id INTO v_id FROM documents WHERE owner_type = v_owner_type AND owner_id = v_owner AND doc_type = t.code
   ORDER BY created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO documents(owner_type, owner_id, doc_type, expiry_date, notes, status)
    VALUES (v_owner_type, v_owner, t.code, v_expiry, v_number, 'pending') RETURNING id INTO v_id;
  ELSE
    UPDATE documents SET expiry_date = v_expiry, notes = v_number WHERE id = v_id;
  END IF;
  UPDATE documents SET status = CASE core_doc_state(v_expiry) WHEN 'expired' THEN 'expired' WHEN 'soon' THEN 'warning'
                                                              WHEN 'ok' THEN 'ok' ELSE 'pending' END WHERE id = v_id;
  PERFORM write_audit(p_ctx, 'core.document.save', 'document', v_id,
                      jsonb_build_object('doc_type', t.code, 'owner_type', v_owner_type, 'expiry_date', v_expiry));
  RETURN core_document_json(v_id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Huquqlar: faqat backend (service_role)
-- ─────────────────────────────────────────────
DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND (p.proname LIKE 'core\_cargo\_%' OR p.proname LIKE 'core\_order\_%'
                                    OR p.proname LIKE 'core\_intl\_%' OR p.proname LIKE 'core\_doc%')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;
