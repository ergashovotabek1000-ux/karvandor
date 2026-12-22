-- ============================================================
-- KARVANDOR — Migration 007: haqiqiy GPS
-- vehicle_locations: joy qayerdan kelgani (source) va aniqligi.
--   gps      — haydovchi telefoni (Mini App)
--   telegram — haydovchi botga yuborgan Live Location
--   plan     — GPS yo'q yoki eskirgan: rejadagi taxminiy joy
-- Yangi GPS (5 daqiqadan yangi) rejadagi joydan ustun turadi.
-- ============================================================
ALTER TABLE vehicle_locations ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'gps';
ALTER TABLE vehicle_locations ADD COLUMN IF NOT EXISTS accuracy_m INT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vehicle_locations_source_check') THEN
    ALTER TABLE vehicle_locations ADD CONSTRAINT vehicle_locations_source_check CHECK (source IN ('gps', 'telegram', 'plan'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vehicle_locations_accuracy_check') THEN
    ALTER TABLE vehicle_locations ADD CONSTRAINT vehicle_locations_accuracy_check CHECK (accuracy_m IS NULL OR accuracy_m >= 0);
  END IF;
END $$;
