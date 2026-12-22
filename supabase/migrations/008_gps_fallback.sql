-- ============================================================
-- KARVANDOR — Migration 008: GPS uzilsa Telegram Live Location
-- vehicle_locations.gps_at — oxirgi haqiqiy (telefon yoki Telegram) joy vaqti;
--   rejadagi joy yozilganda o'zgarmaydi.
-- legs.gps_nudged_at — haydovchiga "Jonli joylashuv yuboring" xabari
--   yuborilgan vaqt (bitta uzilish uchun bir marta).
-- ============================================================
ALTER TABLE vehicle_locations ADD COLUMN IF NOT EXISTS gps_at TIMESTAMPTZ;
ALTER TABLE legs ADD COLUMN IF NOT EXISTS gps_nudged_at TIMESTAMPTZ;
