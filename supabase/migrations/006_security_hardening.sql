-- ============================================================
-- KARVANDOR — Migration 006: pilotdan oldingi xavfsizlik
-- 1) biznesbop_backup sxemasidagi har bir jadvalda RLS yoqiladi va
--    anon/authenticated huquqlari olinadi. Faqat himoya qo'shadi:
--    hech narsa o'chirilmaydi, service_role avvalgidek o'qiy oladi.
-- 2) Ishdan ketgan haydovchini bloklash: drivers.blocked_at.
--    users.is_active (001) bilan birga ishlatiladi.
-- Takroriy ishga tushirish xavfsiz (idempotent).
-- ============================================================

DO $$
DECLARE t text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'biznesbop_backup') THEN
    FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'biznesbop_backup' AND c.relkind IN ('r', 'p') LOOP
      EXECUTE format('ALTER TABLE biznesbop_backup.%I ENABLE ROW LEVEL SECURITY', t);
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA biznesbop_backup FROM anon';
      EXECUTE 'REVOKE ALL ON SCHEMA biznesbop_backup FROM anon';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA biznesbop_backup FROM authenticated';
      EXECUTE 'REVOKE ALL ON SCHEMA biznesbop_backup FROM authenticated';
    END IF;
  END IF;
END $$;

ALTER TABLE drivers ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMPTZ;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS blocked_by UUID REFERENCES users(id) ON DELETE SET NULL;
