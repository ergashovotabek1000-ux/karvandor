-- ============================================================
-- KARVANDOR — Supabase PostgreSQL Schema (Migration 001)
-- Barcha jadvallar, indexlar va RLS policy'lar
-- ============================================================

-- UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─────────────────────────────────────────────
-- 1. COMPANIES — Logistika kompaniyalari (SaaS)
-- ─────────────────────────────────────────────
CREATE TABLE companies (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          TEXT NOT NULL,
  slug          TEXT UNIQUE,                      -- url-friendly nom
  logo_url      TEXT,                             -- Supabase Storage URL
  primary_color TEXT DEFAULT '#1a56db',
  plan          TEXT DEFAULT 'free'               -- 'free'|'pro'|'enterprise'
                CHECK (plan IN ('free','pro','enterprise')),
  is_active     BOOLEAN DEFAULT true,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ─────────────────────────────────────────────
-- 2. USERS — Barcha foydalanuvchilar
-- ─────────────────────────────────────────────
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  telegram_id     BIGINT UNIQUE NOT NULL,
  telegram_username TEXT,
  full_name       TEXT NOT NULL,
  phone           TEXT,
  role            TEXT NOT NULL
                  CHECK (role IN ('driver','dispatcher','director','logcompany','superadmin')),
  company_id      UUID REFERENCES companies(id) ON DELETE SET NULL,
  is_active       BOOLEAN DEFAULT true,
  is_verified     BOOLEAN DEFAULT false,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_users_telegram_id ON users(telegram_id);
CREATE INDEX idx_users_company_id  ON users(company_id);
CREATE INDEX idx_users_role        ON users(role);

-- ─────────────────────────────────────────────
-- 3. DRIVERS — Haydovchi profillari
-- ─────────────────────────────────────────────
CREATE TABLE drivers (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  company_id      UUID REFERENCES companies(id) ON DELETE SET NULL,
  status          TEXT DEFAULT 'offline'
                  CHECK (status IN ('offline','online','on_trip','returning')),
  car_type        TEXT,                           -- 'fura'|'yuk'|'termo'|'tir'|'van'
  car_model       TEXT,
  plate_number    TEXT,
  car_photo_url   TEXT,
  profile_photo_url TEXT,
  experience_years INT DEFAULT 0,
  rating          NUMERIC(3,2) DEFAULT 5.0,
  total_trips     INT DEFAULT 0,
  current_trip_id UUID,                           -- faol safar (trips jadvalidan)
  is_pending      BOOLEAN DEFAULT true,           -- tasdiqlash kutilmoqda
  pending_data    JSONB,                          -- qo'shilish so'rovi ma'lumotlari
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_drivers_company_id ON drivers(company_id);
CREATE INDEX idx_drivers_status     ON drivers(status);
CREATE INDEX idx_drivers_user_id    ON drivers(user_id);

-- ─────────────────────────────────────────────
-- 4. VEHICLES — Transport vositalari
-- ─────────────────────────────────────────────
CREATE TABLE vehicles (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id      UUID REFERENCES companies(id) ON DELETE CASCADE,
  driver_id       UUID REFERENCES drivers(id) ON DELETE SET NULL,
  plate_number    TEXT NOT NULL,
  type            TEXT NOT NULL
                  CHECK (type IN ('fura','yuk','termo','tir','van','container')),
  model           TEXT,
  year            INT,
  capacity_tons   NUMERIC(6,2),
  status          TEXT DEFAULT 'available'
                  CHECK (status IN ('available','on_trip','maintenance','inactive')),
  photo_url       TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_vehicles_company_id ON vehicles(company_id);
CREATE INDEX idx_vehicles_driver_id  ON vehicles(driver_id);

-- ─────────────────────────────────────────────
-- 5. DOCUMENTS — Hujjatlar (haydovchi + mashina)
-- ─────────────────────────────────────────────
CREATE TABLE documents (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_type      TEXT NOT NULL CHECK (owner_type IN ('driver','vehicle')),
  owner_id        UUID NOT NULL,                  -- driver.id yoki vehicle.id
  doc_type        TEXT NOT NULL,
  -- Driver: 'passport'|'license'|'med_cert'
  -- Vehicle: 'tech_passport'|'insurance'|'tir_permit'|'adr_permit'
  file_url        TEXT,                           -- Supabase Storage URL
  expiry_date     DATE,
  status          TEXT DEFAULT 'pending'
                  CHECK (status IN ('ok','warning','expired','pending','missing')),
  verified_by     UUID REFERENCES users(id),
  verified_at     TIMESTAMPTZ,
  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_documents_owner ON documents(owner_type, owner_id);
CREATE INDEX idx_documents_expiry ON documents(expiry_date);

-- ─────────────────────────────────────────────
-- 6. ORDERS — Buyurtmalar
-- ─────────────────────────────────────────────
CREATE TABLE orders (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id      UUID REFERENCES companies(id) ON DELETE SET NULL,
  dispatcher_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  driver_id       UUID REFERENCES drivers(id) ON DELETE SET NULL,
  vehicle_id      UUID REFERENCES vehicles(id) ON DELETE SET NULL,

  -- Yuk ma'lumotlari
  cargo_name      TEXT NOT NULL,
  cargo_weight    NUMERIC(8,2),                   -- tonna
  car_type_needed TEXT,
  from_city       TEXT NOT NULL,
  to_city         TEXT NOT NULL,
  from_address    TEXT,
  to_address      TEXT,

  -- Mijoz
  customer_name   TEXT,
  customer_phone  TEXT,
  customer_company TEXT,

  -- Narx
  price           NUMERIC(14,2),
  currency        TEXT DEFAULT 'UZS',

  -- Holat
  status          TEXT DEFAULT 'pending'
                  CHECK (status IN ('pending','loading','on_road','delivered','cancelled')),

  -- Vaqtlar
  pickup_date     TIMESTAMPTZ,
  delivery_date   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW(),

  -- Qo'shimcha
  notes           TEXT,
  contact_log     JSONB DEFAULT '[]',             -- [{by,role,text,ts,done}]
  images          JSONB DEFAULT '[]',             -- [url, ...]
  border_crossings JSONB DEFAULT '[]'             -- [{name,waitTime,updatedAt}]
);

CREATE INDEX idx_orders_company_id   ON orders(company_id);
CREATE INDEX idx_orders_driver_id    ON orders(driver_id);
CREATE INDEX idx_orders_status       ON orders(status);
CREATE INDEX idx_orders_created_at   ON orders(created_at DESC);

-- ─────────────────────────────────────────────
-- 7. TRIPS — Safarlar tarixi
-- ─────────────────────────────────────────────
CREATE TABLE trips (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id        UUID REFERENCES orders(id) ON DELETE SET NULL,
  driver_id       UUID REFERENCES drivers(id) ON DELETE SET NULL,
  vehicle_id      UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  company_id      UUID REFERENCES companies(id) ON DELETE SET NULL,

  from_city       TEXT NOT NULL,
  to_city         TEXT NOT NULL,
  started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  estimated_hours NUMERIC(5,2),
  ended_at        TIMESTAMPTZ,
  status          TEXT DEFAULT 'active'
                  CHECK (status IN ('active','completed','cancelled')),
  distance_km     NUMERIC(8,2),
  earnings        NUMERIC(14,2),

  -- Smart Match
  smart_alert_fired    BOOLEAN DEFAULT false,
  smart_alert_at       TIMESTAMPTZ,
  smart_dismissed      BOOLEAN DEFAULT false,
  return_load_id       UUID,                      -- freight_listings.id

  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_trips_driver_id  ON trips(driver_id);
CREATE INDEX idx_trips_status     ON trips(status);
CREATE INDEX idx_trips_started_at ON trips(started_at DESC);

-- ─────────────────────────────────────────────
-- 8. FREIGHT_LISTINGS — Yuk birjasi e'lonlari
-- ─────────────────────────────────────────────
CREATE TABLE freight_listings (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id      UUID REFERENCES companies(id) ON DELETE SET NULL,
  created_by      UUID REFERENCES users(id) ON DELETE SET NULL,

  from_city       TEXT NOT NULL,
  to_city         TEXT NOT NULL,
  cargo_name      TEXT,
  cargo_weight    NUMERIC(8,2),
  car_type_needed TEXT,
  price           NUMERIC(14,2),
  currency        TEXT DEFAULT 'UZS',
  contact_phone   TEXT,
  contact_name    TEXT,

  status          TEXT DEFAULT 'open'
                  CHECK (status IN ('open','matched','closed','expired')),
  matched_driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
  matched_at      TIMESTAMPTZ,
  expires_at      TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '7 days'),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_listings_status    ON freight_listings(status);
CREATE INDEX idx_listings_route     ON freight_listings(from_city, to_city);
CREATE INDEX idx_listings_expires   ON freight_listings(expires_at);

-- ─────────────────────────────────────────────
-- 9. SMART_TIMERS — Smart Match timerlar
-- ─────────────────────────────────────────────
CREATE TABLE smart_timers (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id         UUID REFERENCES trips(id) ON DELETE CASCADE,
  driver_id       UUID REFERENCES drivers(id) ON DELETE CASCADE,
  company_id      UUID REFERENCES companies(id),
  alert_at        TIMESTAMPTZ NOT NULL,           -- qachon ogohlantirish
  alert_fired     BOOLEAN DEFAULT false,
  dismissed       BOOLEAN DEFAULT false,
  return_load_id  UUID REFERENCES freight_listings(id),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_smart_timers_alert_at  ON smart_timers(alert_at)
  WHERE alert_fired = false AND dismissed = false;
CREATE INDEX idx_smart_timers_driver_id ON smart_timers(driver_id);

-- ─────────────────────────────────────────────
-- 10. NOTIFICATIONS — Bildirishnomalar
-- ─────────────────────────────────────────────
CREATE TABLE notifications (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id      UUID REFERENCES companies(id) ON DELETE CASCADE,
  target_role     TEXT,                           -- 'dispatcher'|'driver'|null(hammaga)
  target_user_id  UUID REFERENCES users(id) ON DELETE CASCADE,
  type            TEXT NOT NULL,                  -- 'smart_match'|'order'|'doc_expiry'|...
  title           TEXT NOT NULL,
  body            TEXT,
  data            JSONB DEFAULT '{}',             -- qo'shimcha ma'lumot
  is_read         BOOLEAN DEFAULT false,
  sent_via_tg     BOOLEAN DEFAULT false,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notifications_user    ON notifications(target_user_id, is_read);
CREATE INDEX idx_notifications_company ON notifications(company_id, is_read);
CREATE INDEX idx_notifications_created ON notifications(created_at DESC);

-- ─────────────────────────────────────────────
-- ROW LEVEL SECURITY (RLS)
-- ─────────────────────────────────────────────
ALTER TABLE companies          ENABLE ROW LEVEL SECURITY;
ALTER TABLE users              ENABLE ROW LEVEL SECURITY;
ALTER TABLE drivers            ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicles           ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents          ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders             ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips              ENABLE ROW LEVEL SECURITY;
ALTER TABLE freight_listings   ENABLE ROW LEVEL SECURITY;
ALTER TABLE smart_timers       ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications      ENABLE ROW LEVEL SECURITY;

-- Service role (backend) hammani ko'ra oladi
CREATE POLICY "service_all" ON companies       FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON users           FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON drivers         FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON vehicles        FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON documents       FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON orders          FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON trips           FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON freight_listings FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON smart_timers    FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all" ON notifications   FOR ALL USING (auth.role() = 'service_role');

-- ─────────────────────────────────────────────
-- UPDATED_AT auto-trigger
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_companies_updated_at
  BEFORE UPDATE ON companies FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_drivers_updated_at
  BEFORE UPDATE ON drivers FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_vehicles_updated_at
  BEFORE UPDATE ON vehicles FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON documents FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────────
-- SEED — Demo ma'lumotlar
-- ─────────────────────────────────────────────
INSERT INTO companies (id, name, slug, primary_color, plan) VALUES
  ('11111111-0000-0000-0000-000000000001', 'Navoiy Trans MChJ', 'navoiy-trans', '#1a56db', 'pro'),
  ('11111111-0000-0000-0000-000000000002', 'Buxoro Logistik LLC', 'buxoro-logistik', '#16a34a', 'pro');
