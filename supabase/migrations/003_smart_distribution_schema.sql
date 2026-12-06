-- ============================================================
-- KARVANDOR — Migration 003: Smart Distribution (jadvallar)
--
-- Ishlab chiqaruvchi -> katta transport -> cross-docking nuqtasi
-- -> kichik transportlar -> do'konlar.
--
-- Barcha jadvallarda company_id = jo'natma egasi (ishlab chiqaruvchi).
-- Logistika hamkori (carrier) faqat unga biriktirilgan transport topshiriqlarini
-- ko'radi (sd_partner_tasks funksiyasi orqali), jadvallarga to'g'ridan-to'g'ri emas.
-- Miqdorlar butun son (qop, quti) — kasr bo'lmaydi.
-- ============================================================

-- ── Mavjud jadvallarga qo'shimchalar ──────────────────────────
ALTER TABLE companies ADD COLUMN IF NOT EXISTS company_type TEXT NOT NULL DEFAULT 'carrier'
  CHECK (company_type IN ('manufacturer', 'carrier'));

-- Transport Smart Distribution'da faqat tasdiqlangan bo'lsa ishlatiladi
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS is_approved BOOLEAN NOT NULL DEFAULT false;

-- ── Hamkorlar: ishlab chiqaruvchi -> tasdiqlangan logistika kompaniyasi ──
CREATE TABLE sd_partners (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id          UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  partner_company_id  UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','revoked')),
  approved_at         TIMESTAMPTZ,
  approved_by         UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, partner_company_id),
  CHECK (company_id <> partner_company_id)
);

-- ── Mahsulotlar ───────────────────────────────────────────────
CREATE TABLE sd_products (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id      UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  unit            TEXT NOT NULL DEFAULT 'qop',            -- qop, quti, palet
  unit_weight_kg  NUMERIC(10,3) NOT NULL CHECK (unit_weight_kg > 0),
  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, name)
);

-- ── Joylar: zavod, cross-docking nuqtasi, do'kon ──────────────
CREATE TABLE sd_locations (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id     UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  type           TEXT NOT NULL CHECK (type IN ('plant','cross_dock','shop')),
  name           TEXT NOT NULL,
  city           TEXT NOT NULL,
  address        TEXT,
  contact_name   TEXT,
  contact_phone  TEXT,
  lat            NUMERIC(9,6),
  lng            NUMERIC(9,6),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sd_locations_company ON sd_locations(company_id, type);

-- ── Kompaniya ichidagi ketma-ket raqamlar (SD-000001) ─────────
CREATE TABLE sd_counters (
  company_id  UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,
  last_value  INT  NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, kind)
);

-- Kuzatuv holatlari (Delivery Tracking state machine)
--   created -> planned -> dispatched -> in_transit -> arrived_at_crossdock
--   -> unloading -> transferred -> out_for_delivery -> delivered
--   + delayed, exception, cancelled

-- ── Jo'natma ──────────────────────────────────────────────────
CREATE TABLE sd_shipments (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id            UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  shipment_no           TEXT NOT NULL,
  product_id            UUID NOT NULL REFERENCES sd_products(id),
  total_qty             INT  NOT NULL CHECK (total_qty > 0),
  origin_location_id    UUID NOT NULL REFERENCES sd_locations(id),
  status                TEXT NOT NULL DEFAULT 'created' CHECK (status IN (
                          'created','planned','dispatched','in_transit','arrived_at_crossdock',
                          'unloading','transferred','out_for_delivery','delivered',
                          'delayed','exception','cancelled')),
  status_reason         TEXT,
  -- Katta transport (line-haul)
  vehicle_id            UUID REFERENCES vehicles(id),
  driver_id             UUID REFERENCES drivers(id),
  carrier_company_id    UUID REFERENCES companies(id),   -- transport egasi (o'zi yoki hamkor)
  loaded_qty            INT CHECK (loaded_qty >= 0),
  planned_departure_at  TIMESTAMPTZ,
  dispatched_at         TIMESTAMPTZ,
  departed_at           TIMESTAMPTZ,
  delivered_at          TIMESTAMPTZ,
  cancelled_at          TIMESTAMPTZ,
  notes                 TEXT,
  created_by            UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, shipment_no)
);
CREATE INDEX idx_sd_shipments_company ON sd_shipments(company_id, created_at DESC);
CREATE INDEX idx_sd_shipments_carrier ON sd_shipments(carrier_company_id);
CREATE INDEX idx_sd_shipments_driver  ON sd_shipments(driver_id);

-- ── Yakuniy manzillar (yo'nalishlar) ──────────────────────────
CREATE TABLE sd_destinations (
  id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id             UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  shipment_id            UUID NOT NULL REFERENCES sd_shipments(id) ON DELETE CASCADE,
  seq                    INT  NOT NULL CHECK (seq > 0),        -- marshrutdagi tartib
  city                   TEXT NOT NULL,
  crossdock_location_id  UUID NOT NULL REFERENCES sd_locations(id),
  planned_qty            INT  NOT NULL CHECK (planned_qty > 0),
  status                 TEXT NOT NULL DEFAULT 'created' CHECK (status IN (
                           'created','planned','dispatched','in_transit','arrived_at_crossdock',
                           'unloading','transferred','out_for_delivery','delivered',
                           'delayed','exception','cancelled')),
  previous_status        TEXT,                                  -- delayed/exception'dan qaytish uchun
  status_reason          TEXT,
  delivered_at           TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shipment_id, seq),
  UNIQUE (shipment_id, crossdock_location_id)
);
CREATE INDEX idx_sd_destinations_shipment ON sd_destinations(shipment_id);

-- ── Mahalliy yetkazish reysi (kichik transport) ───────────────
CREATE TABLE sd_delivery_runs (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id          UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  shipment_id         UUID NOT NULL REFERENCES sd_shipments(id) ON DELETE CASCADE,
  destination_id      UUID NOT NULL REFERENCES sd_destinations(id) ON DELETE CASCADE,
  run_no              INT  NOT NULL,
  vehicle_id          UUID NOT NULL REFERENCES vehicles(id),
  driver_id           UUID REFERENCES drivers(id),
  carrier_company_id  UUID NOT NULL REFERENCES companies(id),
  status              TEXT NOT NULL DEFAULT 'planned'
                      CHECK (status IN ('planned','loaded','out_for_delivery','completed','cancelled')),
  planned_qty         INT  NOT NULL DEFAULT 0 CHECK (planned_qty >= 0),
  loaded_qty          INT  CHECK (loaded_qty >= 0),
  delivered_qty       INT  NOT NULL DEFAULT 0 CHECK (delivered_qty >= 0),
  loaded_at           TIMESTAMPTZ,
  departed_at         TIMESTAMPTZ,
  completed_at        TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (destination_id, run_no),
  CHECK (delivered_qty <= COALESCE(loaded_qty, 0))
);
CREATE INDEX idx_sd_runs_destination ON sd_delivery_runs(destination_id);
CREATE INDEX idx_sd_runs_carrier     ON sd_delivery_runs(carrier_company_id);
CREATE INDEX idx_sd_runs_driver      ON sd_delivery_runs(driver_id);

-- ── Do'kon buyurtmalari (oldindan shakllantirilgan) ───────────
CREATE TABLE sd_store_orders (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id        UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  shipment_id       UUID NOT NULL REFERENCES sd_shipments(id) ON DELETE CASCADE,
  destination_id    UUID NOT NULL REFERENCES sd_destinations(id) ON DELETE CASCADE,
  shop_location_id  UUID NOT NULL REFERENCES sd_locations(id),
  qty               INT  NOT NULL CHECK (qty > 0),
  delivery_run_id   UUID REFERENCES sd_delivery_runs(id) ON DELETE SET NULL,
  run_seq           INT,                                    -- yetkazish navbati
  status            TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','assigned','loaded','delivered','partial','failed','cancelled')),
  delivered_qty     INT  NOT NULL DEFAULT 0,
  received_by_name  TEXT,
  delivered_at      TIMESTAMPTZ,
  note              TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (destination_id, shop_location_id),
  CHECK (delivered_qty >= 0 AND delivered_qty <= qty)
);
CREATE INDEX idx_sd_store_orders_destination ON sd_store_orders(destination_id);
CREATE INDEX idx_sd_store_orders_run         ON sd_store_orders(delivery_run_id);

-- ── Cross-docking sessiyasi (har yo'nalishda bitta) ───────────
CREATE TABLE sd_crossdock_sessions (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id        UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  shipment_id       UUID NOT NULL REFERENCES sd_shipments(id) ON DELETE CASCADE,
  destination_id    UUID NOT NULL UNIQUE REFERENCES sd_destinations(id) ON DELETE CASCADE,
  location_id       UUID NOT NULL REFERENCES sd_locations(id),
  status            TEXT NOT NULL DEFAULT 'arrived'
                    CHECK (status IN ('arrived','unloading','verified','distributing','completed')),
  expected_qty      INT NOT NULL CHECK (expected_qty > 0),
  received_qty      INT CHECK (received_qty >= 0),          -- sifatli qabul qilingan
  damaged_qty       INT CHECK (damaged_qty >= 0),
  missing_qty       INT CHECK (missing_qty >= 0),
  transferred_qty   INT NOT NULL DEFAULT 0 CHECK (transferred_qty >= 0),
  condition         TEXT CHECK (condition IN ('good','minor_damage','damaged')),
  condition_note    TEXT,
  target_minutes    INT NOT NULL DEFAULT 180 CHECK (target_minutes BETWEEN 15 AND 720),
  arrived_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  unloading_at      TIMESTAMPTZ,
  verified_at       TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  delay_alerted_at  TIMESTAMPTZ,
  arrived_by        UUID REFERENCES users(id) ON DELETE SET NULL,
  verified_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  CHECK (received_qty IS NULL OR received_qty + damaged_qty + missing_qty = expected_qty),
  CHECK (transferred_qty <= COALESCE(received_qty, 0))
);
CREATE INDEX idx_sd_crossdock_open ON sd_crossdock_sessions(arrived_at) WHERE completed_at IS NULL;

-- ── Topshirish-qabul qilish tarixi (append-only) ──────────────
CREATE TABLE sd_transfers (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id            UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  shipment_id           UUID NOT NULL REFERENCES sd_shipments(id) ON DELETE CASCADE,
  destination_id        UUID REFERENCES sd_destinations(id) ON DELETE CASCADE,
  crossdock_session_id  UUID REFERENCES sd_crossdock_sessions(id) ON DELETE CASCADE,
  delivery_run_id       UUID REFERENCES sd_delivery_runs(id) ON DELETE CASCADE,
  store_order_id        UUID REFERENCES sd_store_orders(id) ON DELETE CASCADE,
  kind                  TEXT NOT NULL CHECK (kind IN
                          ('plant_loading','crossdock_receipt','crossdock_to_vehicle','shop_delivery')),
  qty                   INT  NOT NULL CHECK (qty >= 0),
  from_party            TEXT,
  to_party              TEXT,
  idempotency_key       TEXT NOT NULL,
  confirmed_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  confirmed_role        TEXT,
  confirmed_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  note                  TEXT,
  data                  JSONB NOT NULL DEFAULT '{}',
  UNIQUE (company_id, idempotency_key)        -- takroriy tasdiqlashdan himoya
);
CREATE INDEX idx_sd_transfers_shipment ON sd_transfers(shipment_id, confirmed_at);

-- ── Holatlar tarixi (append-only) ─────────────────────────────
CREATE TABLE sd_status_events (
  id               BIGSERIAL PRIMARY KEY,
  company_id       UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  shipment_id      UUID NOT NULL REFERENCES sd_shipments(id) ON DELETE CASCADE,
  destination_id   UUID REFERENCES sd_destinations(id) ON DELETE CASCADE,
  delivery_run_id  UUID REFERENCES sd_delivery_runs(id) ON DELETE CASCADE,
  entity           TEXT NOT NULL CHECK (entity IN ('shipment','destination','run','store_order')),
  from_status      TEXT,
  to_status        TEXT NOT NULL,
  reason           TEXT,
  actor_id         UUID,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sd_status_events_shipment ON sd_status_events(shipment_id, created_at);

CREATE TRIGGER trg_sd_transfers_append_only
  BEFORE UPDATE OR DELETE ON sd_transfers FOR EACH ROW
  WHEN (pg_trigger_depth() = 0) EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER trg_sd_status_events_append_only
  BEFORE UPDATE OR DELETE ON sd_status_events FOR EACH ROW
  WHEN (pg_trigger_depth() = 0) EXECUTE FUNCTION forbid_mutation();

-- updated_at triggerlari (001'dagi funksiya)
CREATE TRIGGER trg_sd_shipments_updated_at    BEFORE UPDATE ON sd_shipments    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_sd_destinations_updated_at BEFORE UPDATE ON sd_destinations FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_sd_runs_updated_at         BEFORE UPDATE ON sd_delivery_runs FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_sd_store_orders_updated_at BEFORE UPDATE ON sd_store_orders FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── RLS: faqat backend (service_role). Anon/authenticated kalit bilan ochiq emas ──
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sd_partners','sd_products','sd_locations','sd_counters','sd_shipments',
    'sd_destinations','sd_delivery_runs','sd_store_orders','sd_crossdock_sessions','sd_transfers','sd_status_events']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "service_all" ON %I FOR ALL USING (auth.role() = ''service_role'')', t);
  END LOOP;
END $$;
