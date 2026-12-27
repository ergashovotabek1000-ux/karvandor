-- ============================================================
-- KARVANDOR — Migration 008: Haydovchi ilovasi va do'kon marketplace (jadvallar)
--
-- drv_*  — haydovchi: transport suratlari, jonli joylashuv, QR skanerlash
-- mp_*   — marketplace: hududlar, do'konlar, sotuvchilar (ishlab chiqaruvchilar),
--          katalog, takliflar, buyurtmalar, yukni qabul qilish, hududiy reklama
--
-- Marketplace yopiq tizim: do'kon faqat o'z hududiga yetkazib bera oladigan
-- sotuvchilarni ko'radi. To'lov tizimda yo'q (sotuvchi bilan kelishuv bo'yicha).
-- ============================================================

-- Do'kon egasi uchun yangi rol
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('driver','dispatcher','director','logcompany','superadmin','shop_owner',
                  'shipper','shop'));  -- shipper, shop: dilersiz yetkazish (002_dealerless)

-- Transport tafsilotlari (haydovchi ilovasida to'ldiriladi)
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS volume_m3 NUMERIC(6,1);
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS body_type TEXT;

-- ─────────────────────────────────────────────
-- Haydovchi
-- ─────────────────────────────────────────────
-- Transport suratlari. MVP: kichraytirilgan JPEG data URL (≈ 300 KB) bazada.
-- Keyingi bosqich: obyekt saqlash (Supabase Storage / S3) va bu yerda faqat havola.
CREATE TABLE drv_vehicle_photos (
  vehicle_id   UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  slot         TEXT NOT NULL CHECK (slot IN ('front','side','cargo','cabin')),
  data_url     TEXT NOT NULL CHECK (data_url LIKE 'data:image/%' AND length(data_url) <= 700000),
  uploaded_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  uploaded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (vehicle_id, slot)
);

-- Jonli joylashuv (haydovchi ilovasi har 30 soniyada yuboradi)
CREATE TABLE drv_positions (
  id           BIGSERIAL PRIMARY KEY,
  company_id   UUID REFERENCES companies(id) ON DELETE CASCADE,
  driver_id    UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  lat          NUMERIC(9,6) NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng          NUMERIC(9,6) NOT NULL CHECK (lng BETWEEN -180 AND 180),
  accuracy_m   INT CHECK (accuracy_m >= 0),
  recorded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_drv_positions_driver ON drv_positions(driver_id, recorded_at DESC);

-- Kichik transport reysida yuklarni QR orqali tekshirish (har do'kon buyurtmasi = bitta yorliq)
CREATE TABLE drv_run_scans (
  run_id          UUID NOT NULL REFERENCES sd_delivery_runs(id) ON DELETE CASCADE,
  store_order_id  UUID NOT NULL REFERENCES sd_store_orders(id) ON DELETE CASCADE,
  company_id      UUID REFERENCES companies(id) ON DELETE CASCADE,
  scanned_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  scanned_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (run_id, store_order_id)
);

-- ─────────────────────────────────────────────
-- Marketplace
-- ─────────────────────────────────────────────
-- Hududlar ma'lumotnomasi (viloyat -> tuman/shahar). Do'kon, sotuvchi zonasi va reklama shu ro'yxatdan.
CREATE TABLE mp_regions (
  province  TEXT NOT NULL,
  district  TEXT NOT NULL,
  sort      INT NOT NULL DEFAULT 0,
  PRIMARY KEY (province, district)
);

-- Sotuvchi (ishlab chiqaruvchi/savdo kompaniyasi) profili
CREATE TABLE mp_supplier_profiles (
  company_id     UUID PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
  delivery_days  TEXT NOT NULL DEFAULT 'Har kuni',
  min_order_sum  BIGINT NOT NULL DEFAULT 0 CHECK (min_order_sum >= 0),
  rating         NUMERIC(2,1) CHECK (rating BETWEEN 0 AND 5),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Sotuvchi qaysi hududlarga yetkazadi: district NULL = butun viloyat
CREATE TABLE mp_service_zones (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id  UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  province    TEXT NOT NULL,
  district    TEXT
);
CREATE UNIQUE INDEX uq_mp_zone ON mp_service_zones(company_id, province, COALESCE(district, ''));

CREATE TABLE mp_products (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id  UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name        TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  pack        TEXT NOT NULL CHECK (length(pack) BETWEEN 1 AND 60),     -- "50 kg qop", "1 L × 12"
  category    TEXT NOT NULL CHECK (category IN ('un','yog','sut','shakar','choy','non','boshqa')),
  price       BIGINT NOT NULL CHECK (price > 0),                       -- so'm
  old_price   BIGINT CHECK (old_price IS NULL OR old_price > 0),
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, name, pack)
);
CREATE INDEX idx_mp_products_company ON mp_products(company_id) WHERE is_active;

CREATE TABLE mp_offers (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id   UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  title        TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  details      TEXT CHECK (length(details) <= 300),
  valid_until  DATE,
  is_active    BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE mp_shops (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_user_id  UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name           TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  owner_name     TEXT CHECK (length(owner_name) <= 120),
  phone          TEXT CHECK (length(phone) <= 30),
  shop_type      TEXT CHECK (length(shop_type) <= 60),
  inn            TEXT CHECK (inn IS NULL OR inn ~ '^\d{9}$'),
  province       TEXT NOT NULL,
  district       TEXT NOT NULL,
  address        TEXT CHECK (length(address) <= 300),
  lat            NUMERIC(9,6) CHECK (lat BETWEEN -90 AND 90),
  lng            NUMERIC(9,6) CHECK (lng BETWEEN -180 AND 180),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (province, district) REFERENCES mp_regions(province, district)
);

CREATE SEQUENCE mp_order_no_seq;
CREATE TABLE mp_orders (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_no             TEXT NOT NULL UNIQUE,
  shop_id              UUID NOT NULL REFERENCES mp_shops(id) ON DELETE CASCADE,
  supplier_company_id  UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  status               TEXT NOT NULL DEFAULT 'new' CHECK (status IN
                         ('new','accepted','out_for_delivery','arrived','received','partial','rejected','cancelled')),
  delivery_date        DATE,
  total_sum            BIGINT NOT NULL CHECK (total_sum >= 0),
  driver_id            UUID REFERENCES drivers(id) ON DELETE SET NULL,
  vehicle_id           UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  confirm_code         TEXT NOT NULL CHECK (confirm_code ~ '^\d{4}$'),   -- do'kon haydovchiga aytadi
  note                 TEXT CHECK (length(note) <= 500),
  status_reason        TEXT CHECK (length(status_reason) <= 500),
  idempotency_key      TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at          TIMESTAMPTZ,
  departed_at          TIMESTAMPTZ,
  arrived_at           TIMESTAMPTZ,
  received_at          TIMESTAMPTZ,
  handed_over_at       TIMESTAMPTZ,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_id, idempotency_key)
);
CREATE INDEX idx_mp_orders_shop     ON mp_orders(shop_id, created_at DESC);
CREATE INDEX idx_mp_orders_supplier ON mp_orders(supplier_company_id, created_at DESC);
CREATE INDEX idx_mp_orders_driver   ON mp_orders(driver_id) WHERE driver_id IS NOT NULL;

CREATE TABLE mp_order_lines (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id      UUID NOT NULL REFERENCES mp_orders(id) ON DELETE CASCADE,
  product_id    UUID REFERENCES mp_products(id) ON DELETE SET NULL,
  name          TEXT NOT NULL,          -- buyurtma paytidagi nom, qadoq va narx (keyin o'zgarsa ham saqlanadi)
  pack          TEXT NOT NULL,
  price         BIGINT NOT NULL CHECK (price > 0),
  qty           INT NOT NULL CHECK (qty > 0 AND qty <= 10000),
  received_qty  INT CHECK (received_qty >= 0 AND received_qty <= qty),
  condition     TEXT CHECK (condition IN ('ok','short','damaged')),
  note          TEXT CHECK (length(note) <= 300)
);
CREATE INDEX idx_mp_order_lines_order ON mp_order_lines(order_id);

-- Buyurtma holati tarixi (append-only)
CREATE TABLE mp_order_events (
  id           BIGSERIAL PRIMARY KEY,
  order_id     UUID NOT NULL REFERENCES mp_orders(id) ON DELETE CASCADE,
  from_status  TEXT,
  to_status    TEXT NOT NULL,
  reason       TEXT,
  actor_id     UUID,
  actor_role   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_mp_order_events_order ON mp_order_events(order_id, id);

-- Hududiy reklama (ishlab chiqaruvchilar bannerlari). Hozircha Superadmin boshqaradi.
CREATE SEQUENCE mp_ad_no_seq;
CREATE TABLE mp_ads (
  id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ad_no                  TEXT NOT NULL UNIQUE,
  advertiser_company_id  UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  link_company_id        UUID REFERENCES companies(id) ON DELETE SET NULL,  -- tugma ochadigan sotuvchi
  title                  TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 40),
  body                   TEXT CHECK (length(body) <= 110),
  cta                    TEXT CHECK (length(cta) <= 22),
  tone                   TEXT NOT NULL DEFAULT 'primary' CHECK (tone IN ('primary','light','accent')),
  image_data             TEXT CHECK (image_data IS NULL OR (image_data LIKE 'data:image/%' AND length(image_data) <= 700000)),
  starts_on              DATE NOT NULL,
  ends_on                DATE NOT NULL,
  status                 TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
  views                  INT NOT NULL DEFAULT 0,
  clicks                 INT NOT NULL DEFAULT 0,
  created_by             UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_on >= starts_on)
);
CREATE TABLE mp_ad_regions (
  ad_id     UUID NOT NULL REFERENCES mp_ads(id) ON DELETE CASCADE,
  province  TEXT NOT NULL,
  district  TEXT                       -- NULL = butun viloyat
);
CREATE UNIQUE INDEX uq_mp_ad_region ON mp_ad_regions(ad_id, province, COALESCE(district, ''));

-- ── Triggerlar ──
CREATE TRIGGER trg_mp_order_events_append_only
  BEFORE UPDATE OR DELETE ON mp_order_events FOR EACH ROW
  WHEN (pg_trigger_depth() = 0) EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER trg_mp_products_updated_at BEFORE UPDATE ON mp_products FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_mp_shops_updated_at    BEFORE UPDATE ON mp_shops    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_mp_orders_updated_at   BEFORE UPDATE ON mp_orders   FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_mp_ads_updated_at      BEFORE UPDATE ON mp_ads      FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── RLS: faqat backend (service_role) ──
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['drv_vehicle_photos','drv_positions','drv_run_scans','mp_regions','mp_supplier_profiles',
    'mp_service_zones','mp_products','mp_offers','mp_shops','mp_orders','mp_order_lines','mp_order_events','mp_ads','mp_ad_regions']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "service_all" ON %I FOR ALL USING (auth.role() = ''service_role'')', t);
  END LOOP;
END $$;

-- ── Hududlar (boshlang'ich ro'yxat: Navoiy to'liq, qo'shni viloyatlar) ──
INSERT INTO mp_regions(province, district, sort) VALUES
  ('Navoiy viloyati','Navoiy shahri',1), ('Navoiy viloyati','Zarafshon shahri',2), ('Navoiy viloyati','Karmana tumani',3),
  ('Navoiy viloyati','Qiziltepa tumani',4), ('Navoiy viloyati','Xatirchi tumani',5), ('Navoiy viloyati','Navbahor tumani',6),
  ('Navoiy viloyati','Nurota tumani',7), ('Navoiy viloyati','Konimex tumani',8), ('Navoiy viloyati','Uchquduq tumani',9),
  ('Navoiy viloyati','Tomdi tumani',10),
  ('Buxoro viloyati','Buxoro shahri',1), ('Buxoro viloyati','Kogon shahri',2), ('Buxoro viloyati','G''ijduvon tumani',3),
  ('Buxoro viloyati','Vobkent tumani',4),
  ('Samarqand viloyati','Samarqand shahri',1), ('Samarqand viloyati','Kattaqo''rg''on shahri',2),
  ('Samarqand viloyati','Urgut tumani',3), ('Samarqand viloyati','Pastdarg''om tumani',4)
ON CONFLICT DO NOTHING;
