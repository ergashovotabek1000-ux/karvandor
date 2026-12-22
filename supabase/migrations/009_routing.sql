-- ============================================================
-- KARVANDOR — Migration 009: yo'l bo'yicha marshrut (Valhalla)
-- legs.shape        — yo'l chizig'i [{lat,lng}, …] (xaritada chiziladi)
-- legs.road_km      — yo'l bo'yicha masofa, km
-- legs.route_source — 'valhalla' yoki 'straight' (Valhalla ishlamaganda)
-- ============================================================
ALTER TABLE legs ADD COLUMN IF NOT EXISTS shape JSONB;
ALTER TABLE legs ADD COLUMN IF NOT EXISTS road_km DOUBLE PRECISION;
ALTER TABLE legs ADD COLUMN IF NOT EXISTS route_source TEXT;
