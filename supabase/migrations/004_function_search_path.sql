-- ============================================================
-- KARVANDOR — Migration 004: Supabase security advisor (0011)
-- update_updated_at() search_path qat'iy belgilanadi; funksiya faqat
-- NEW.updated_at va pg_catalog.now() ishlatadi.
-- ============================================================

ALTER FUNCTION public.update_updated_at() SET search_path = '';
