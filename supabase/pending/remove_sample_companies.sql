-- ============================================================
-- KARVANDOR — namunaviy korxonalarni o'chirish (Dec 22, 2026 Otabek roziligi bilan jonli bazada bajarildi)
-- 001 migratsiya qo'shgan 2 ta namunaviy korxona: "Navoiy Trans MChJ",
-- "Buxoro Logistik LLC". Bu O'CHIRISH: faqat Otabek roziligidan keyin.
-- Dec 22, 2026 tekshiruv: jonli bazada bu korxonalarga hech qaysi foydalanuvchi,
-- haydovchi, mashina, do'kon yoki jo'natma bog'lanmagan.
-- Xavfsizlik: biror qator bog'langan bo'lsa, hech narsa o'chirilmaydi.
-- ============================================================
DO $$
DECLARE ids uuid[] := ARRAY['11111111-0000-0000-0000-000000000001','11111111-0000-0000-0000-000000000002']::uuid[];
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE company_id = ANY(ids))
     OR EXISTS (SELECT 1 FROM drivers WHERE company_id = ANY(ids))
     OR EXISTS (SELECT 1 FROM vehicles WHERE company_id = ANY(ids))
     OR EXISTS (SELECT 1 FROM products WHERE company_id = ANY(ids))
     OR EXISTS (SELECT 1 FROM shipments WHERE shipper_company_id = ANY(ids))
     OR EXISTS (SELECT 1 FROM shops WHERE shipper_company_id = ANY(ids)) THEN
    RAISE EXCEPTION 'Namunaviy korxonalarga yozuvlar bog''langan, o''chirilmadi';
  END IF;
  DELETE FROM companies WHERE id = ANY(ids);
END $$;
