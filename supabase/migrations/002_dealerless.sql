-- ============================================================
-- KARVANDOR — Migration 002: Dilersiz yetkazish (direct-to-retail)
-- Spec: docs/superpowers/specs/2026-12-07-dilersiz-yetkazish-design.md §7
-- Column names follow backend/src/dealerless store rows; existing tables keep
-- their names (vehicles.plate_number, capacity_tons) — the phase-2 Supabase
-- store maps plate → plate_number, capacity_t → capacity_tons.
-- ============================================================

-- ── Roles: zavod (shipper) va do'kon (shop) ─────────────────
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('driver','dispatcher','director','logcompany','superadmin','shipper','shop'));

-- ── Companies: shipper (zavod) yoki logistics; hudud va joylashuv ─
ALTER TABLE companies ADD COLUMN IF NOT EXISTS kind   TEXT DEFAULT 'logistics' CHECK (kind IN ('logistics','shipper'));
ALTER TABLE companies ADD COLUMN IF NOT EXISTS region TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS lat    DOUBLE PRECISION;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS lng    DOUBLE PRECISION;

-- ── G5: logistika korxonasi tasdig'i ────────────────────────
ALTER TABLE drivers  ADD COLUMN IF NOT EXISTS approved_by_company_at TIMESTAMPTZ;
ALTER TABLE drivers  ADD COLUMN IF NOT EXISTS vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS approved_by_company_at TIMESTAMPTZ;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS kind   TEXT DEFAULT 'fura' CHECK (kind IN ('fura','small'));
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS region TEXT;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS lat    DOUBLE PRECISION;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS lng    DOUBLE PRECISION;
CREATE INDEX IF NOT EXISTS idx_vehicles_assignable ON vehicles(region, kind, status) WHERE approved_by_company_at IS NOT NULL;

-- ── Do'konlar ───────────────────────────────────────────────
CREATE TABLE shops (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  name           TEXT NOT NULL,
  phone          TEXT,
  address        TEXT,
  region         TEXT NOT NULL,
  district       TEXT NOT NULL,
  lat            DOUBLE PRECISION NOT NULL,
  lng            DOUBLE PRECISION NOT NULL,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_shops_region ON shops(region, district);
CREATE INDEX idx_shops_owner  ON shops(owner_user_id);

-- ── Zavod mahsulotlari ──────────────────────────────────────
CREATE TABLE products (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id  UUID REFERENCES companies(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  unit        TEXT NOT NULL DEFAULT 'qop',
  weight_kg   NUMERIC(8,2) NOT NULL DEFAULT 50,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ── Do'kon buyurtmalari ─────────────────────────────────────
CREATE TABLE shop_orders (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id             UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  shipper_company_id  UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  shipment_id         UUID,
  status              TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','planned','delivered','cancelled')),
  created_at          TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_shop_orders_shipper ON shop_orders(shipper_company_id, status);

CREATE TABLE shop_order_items (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id    UUID NOT NULL REFERENCES shop_orders(id) ON DELETE CASCADE,
  product_id  UUID NOT NULL REFERENCES products(id),
  qty         INT NOT NULL CHECK (qty > 0)
);
CREATE INDEX idx_shop_order_items_order ON shop_order_items(order_id);

-- ── Uzatish nuqtalari (kross-dok, ombor emas) ───────────────
CREATE TABLE transfer_points (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        TEXT NOT NULL,
  region      TEXT NOT NULL,
  lat         DOUBLE PRECISION NOT NULL,
  lng         DOUBLE PRECISION NOT NULL,
  is_default  BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_transfer_points_default ON transfer_points(region) WHERE is_default;

-- ── Jo'natmalar va bosqichlar ───────────────────────────────
CREATE TABLE shipments (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipper_company_id  UUID NOT NULL REFERENCES companies(id),
  status              TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_transit','completed','cancelled')),
  depart_at           TIMESTAMPTZ,
  started_at          TIMESTAMPTZ,
  completed_at        TIMESTAMPTZ,
  totals              JSONB,                       -- {bags, kg}
  created_at          TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE shop_orders ADD CONSTRAINT shop_orders_shipment_fk FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE SET NULL;

CREATE TABLE legs (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipment_id        UUID REFERENCES shipments(id) ON DELETE CASCADE,
  kind               TEXT NOT NULL CHECK (kind IN ('linehaul','lastmile')),
  transfer_point_id  UUID REFERENCES transfer_points(id),
  region             TEXT,
  district           TEXT,
  kg                 NUMERIC(10,2),
  bags               INT,
  vehicle_id         UUID REFERENCES vehicles(id),
  assignment_status  TEXT NOT NULL DEFAULT 'unassigned' CHECK (assignment_status IN ('unassigned','proposed','confirmed')),
  status             TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','completed')),
  origin             JSONB,                        -- {lat, lng}
  start_at           TIMESTAMPTZ,
  arrive_by          TIMESTAMPTZ,
  departed_at        TIMESTAMPTZ,
  confirmed_at       TIMESTAMPTZ,
  alerted_at         TIMESTAMPTZ,
  completed_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_legs_shipment ON legs(shipment_id);
CREATE INDEX idx_legs_vehicle  ON legs(vehicle_id) WHERE status <> 'completed';

CREATE TABLE leg_stops (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  leg_id             UUID NOT NULL REFERENCES legs(id) ON DELETE CASCADE,
  seq                INT NOT NULL,
  transfer_point_id  UUID REFERENCES transfer_points(id),
  shop_id            UUID REFERENCES shops(id),
  order_id           UUID REFERENCES shop_orders(id),
  bags               INT NOT NULL,
  eta                TIMESTAMPTZ,
  depart             TIMESTAMPTZ,
  lat                DOUBLE PRECISION,
  lng                DOUBLE PRECISION,
  status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done')),
  delivered_at       TIMESTAMPTZ,
  done_at            TIMESTAMPTZ,
  UNIQUE (leg_id, seq),
  CHECK ((transfer_point_id IS NULL) <> (shop_id IS NULL))
);

-- ── Furadan kichik mashinaga topshirish ─────────────────────
CREATE TABLE handoffs (
  id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipment_id            UUID REFERENCES shipments(id) ON DELETE CASCADE,
  linehaul_leg_id        UUID NOT NULL REFERENCES legs(id) ON DELETE CASCADE,
  lastmile_leg_id        UUID NOT NULL UNIQUE REFERENCES legs(id) ON DELETE CASCADE,
  transfer_point_id      UUID NOT NULL REFERENCES transfer_points(id),
  bags                   INT NOT NULL,
  linehaul_confirmed_at  TIMESTAMPTZ,
  lastmile_confirmed_at  TIMESTAMPTZ,
  created_at             TIMESTAMPTZ DEFAULT NOW()
);

-- ── Do'kon qabuli (qisman qabul bilan) ──────────────────────
CREATE TABLE deliveries (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipment_id   UUID REFERENCES shipments(id) ON DELETE CASCADE,
  order_id      UUID NOT NULL REFERENCES shop_orders(id),
  shop_id       UUID NOT NULL REFERENCES shops(id),
  leg_id        UUID REFERENCES legs(id) ON DELETE CASCADE,
  stop_id       UUID UNIQUE REFERENCES leg_stops(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','awaiting_shop','accepted')),
  items         JSONB NOT NULL DEFAULT '[]',     -- [{product_id, ordered, received, damaged}]
  photo         TEXT,                            -- Storage URL
  delivered_at  TIMESTAMPTZ,
  confirmed_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_deliveries_shop ON deliveries(shop_id, status);

-- ── Hududiy reklama (Superadmin boshqaradi) ─────────────────
CREATE TABLE ads (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id  UUID REFERENCES companies(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  body        TEXT,
  image       TEXT,
  regions     TEXT[] NOT NULL,
  starts_on   DATE NOT NULL,
  ends_on     DATE NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  CHECK (starts_on <= ends_on)
);
CREATE INDEX idx_ads_regions ON ads USING GIN (regions);

-- ── Haydovchining oxirgi joylashuvi ─────────────────────────
CREATE TABLE vehicle_locations (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id  UUID NOT NULL UNIQUE REFERENCES vehicles(id) ON DELETE CASCADE,
  lat         DOUBLE PRECISION NOT NULL,
  lng         DOUBLE PRECISION NOT NULL,
  at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Bildirishnomalar: haydovchiga yuborilgan xabar matni ────
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS leg_id UUID REFERENCES legs(id) ON DELETE CASCADE;

-- ── RLS ─────────────────────────────────────────────────────
ALTER TABLE shops             ENABLE ROW LEVEL SECURITY;
ALTER TABLE products          ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_orders       ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_order_items  ENABLE ROW LEVEL SECURITY;
ALTER TABLE transfer_points   ENABLE ROW LEVEL SECURITY;
ALTER TABLE shipments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE legs              ENABLE ROW LEVEL SECURITY;
ALTER TABLE leg_stops         ENABLE ROW LEVEL SECURITY;
ALTER TABLE handoffs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE deliveries        ENABLE ROW LEVEL SECURITY;
ALTER TABLE ads               ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_locations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_all" ON shops             FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON products          FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON shop_orders       FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON shop_order_items  FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON transfer_points   FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON shipments         FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON legs              FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON leg_stops         FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON handoffs          FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON deliveries        FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON ads               FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON vehicle_locations FOR ALL USING (auth.role() = 'service_role');
