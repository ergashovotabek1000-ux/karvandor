-- ============================================================
-- KARVANDOR — Migration 003: Dilersiz yetkazish, haqiqiy rejim
-- Spec: docs/superpowers/specs/2026-12-22-dilersiz-2-bosqich-design.md
-- Taklif kodlari (haydovchi, dispecher, zavod, do'kon) va do'konning zavodi.
-- ============================================================

CREATE TABLE invites (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code                TEXT UNIQUE NOT NULL,
  role                TEXT NOT NULL CHECK (role IN ('driver','dispatcher','shipper','shop')),
  company_id          UUID REFERENCES companies(id) ON DELETE CASCADE,
  shipper_company_id  UUID REFERENCES companies(id) ON DELETE CASCADE,   -- do'kon taklifi: qaysi zavod
  shop                JSONB,                                             -- do'kon taklifi: {name, region, district, lat, lng, phone}
  created_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  expires_at          TIMESTAMPTZ NOT NULL,
  used_at             TIMESTAMPTZ,
  used_by             UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- Do'kon qaysi zavoddan buyurtma beradi (taklif qilgan zavod).
ALTER TABLE shops ADD COLUMN IF NOT EXISTS shipper_company_id UUID REFERENCES companies(id) ON DELETE SET NULL;

-- Backend store har bir qatorga created_at yozadi; 002 da bu ustun yo'q edi.
ALTER TABLE shop_order_items  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE leg_stops         ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE vehicle_locations ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_all" ON invites FOR ALL USING (auth.role() = 'service_role');
