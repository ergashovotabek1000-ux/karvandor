-- ============================================================
-- KARVANDOR — Marketplace, haydovchi va hududiy reklama DEMO ma'lumotlari
-- DIQQAT: barcha kompaniya, do'kon, narx va reklamalar SOXTA (faqat ko'rsatish uchun).
-- smart_distribution_demo.sql dan keyin ishga tushiring. Qayta ishga tushirsa ham xavfsiz.
--
-- Demo foydalanuvchilar (Telegram ID):
--   900000099  Superadmin (hududiy reklama)
--   900000021  "Oila market" egasi — Navoiy shahri
--   900000022  "Qiziltepa savdo" egasi — Qiziltepa tumani
--   900000001  Navoiy Un Zavodi rahbari (sotuvchi paneli), 900000002 dispetcher
--   900000012  Haydovchi Jasur (30 B 456 CD) — B-000001 buyurtmani olib kelyapti
-- ============================================================

-- Superadmin va do'kon egalari
INSERT INTO users (id, telegram_id, full_name, phone, role, company_id, is_verified) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000099', 900000099, 'Superadmin (DEMO)',      '+998901119999', 'superadmin', NULL, true),
  ('aaaaaaaa-0000-0000-0000-000000000021', 900000021, 'Nodir Qosimov (DEMO)',    '+998901150021', 'shop_owner', NULL, true),
  ('aaaaaaaa-0000-0000-0000-000000000022', 900000022, 'Gulchehra Aminova (DEMO)','+998901150022', 'shop_owner', NULL, true)
ON CONFLICT (id) DO NOTHING;

-- Sotuvchi kompaniyalar (Navoiy Un Zavodi smart_distribution_demo.sql da bor)
INSERT INTO companies (id, name, slug, company_type, plan) VALUES
  ('33333333-0000-0000-0000-000000000001', 'Zarafshon Sut (DEMO)',          'zarafshon-sut',   'manufacturer', 'pro'),
  ('33333333-0000-0000-0000-000000000002', 'Kogon Yog'' Kombinati (DEMO)',  'kogon-yog',       'manufacturer', 'pro'),
  ('33333333-0000-0000-0000-000000000003', 'Qiziltepa Non (DEMO)',          'qiziltepa-non',   'manufacturer', 'pro'),
  ('33333333-0000-0000-0000-000000000004', 'Samarqand Choy Fabrikasi (DEMO)','samarqand-choy', 'manufacturer', 'pro'),
  ('33333333-0000-0000-0000-000000000005', 'Buxoro Shakar Savdo (DEMO)',    'buxoro-shakar',   'manufacturer', 'pro')
ON CONFLICT (id) DO NOTHING;

INSERT INTO mp_supplier_profiles (company_id, delivery_days, min_order_sum, rating) VALUES
  ('22222222-0000-0000-0000-000000000001', 'Du, Cho, Ju',  500000, 4.8),
  ('33333333-0000-0000-0000-000000000001', 'Har kuni',     200000, 4.6),
  ('33333333-0000-0000-0000-000000000002', 'Se, Pa',       400000, 4.5),
  ('33333333-0000-0000-0000-000000000003', 'Har kuni',     100000, 4.7),
  ('33333333-0000-0000-0000-000000000004', 'Chorshanba',   300000, 4.4),
  ('33333333-0000-0000-0000-000000000005', 'Du, Pa',       600000, 4.3)
ON CONFLICT (company_id) DO NOTHING;

-- Yetkazish hududlari (district NULL = butun viloyat).
-- "Oila market" (Navoiy shahri) Qiziltepa Non va Buxoro Shakar Savdoni KO'RMAYDI — hudud filtri shuni ko'rsatadi.
INSERT INTO mp_service_zones (company_id, province, district) VALUES
  ('22222222-0000-0000-0000-000000000001', 'Navoiy viloyati', NULL),
  ('22222222-0000-0000-0000-000000000001', 'Samarqand viloyati', NULL),
  ('33333333-0000-0000-0000-000000000001', 'Navoiy viloyati', 'Navoiy shahri'),
  ('33333333-0000-0000-0000-000000000001', 'Navoiy viloyati', 'Karmana tumani'),
  ('33333333-0000-0000-0000-000000000001', 'Navoiy viloyati', 'Qiziltepa tumani'),
  ('33333333-0000-0000-0000-000000000002', 'Buxoro viloyati', NULL),
  ('33333333-0000-0000-0000-000000000002', 'Navoiy viloyati', 'Navoiy shahri'),
  ('33333333-0000-0000-0000-000000000003', 'Navoiy viloyati', 'Qiziltepa tumani'),
  ('33333333-0000-0000-0000-000000000004', 'Samarqand viloyati', NULL),
  ('33333333-0000-0000-0000-000000000004', 'Navoiy viloyati', NULL),
  ('33333333-0000-0000-0000-000000000005', 'Buxoro viloyati', NULL)
ON CONFLICT DO NOTHING;

-- Mahsulotlar (narxlar soxta, so'mda)
INSERT INTO mp_products (id, company_id, name, pack, category, price, old_price) VALUES
  ('55555555-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000001', 'Un, oliy nav',        '50 kg qop',  'un',     420000, 445000),
  ('55555555-0000-0000-0000-000000000002', '22222222-0000-0000-0000-000000000001', 'Un, 1-nav',           '50 kg qop',  'un',     380000, NULL),
  ('55555555-0000-0000-0000-000000000003', '22222222-0000-0000-0000-000000000001', 'Un, oliy nav',        '10 kg qop',  'un',      92000, NULL),
  ('55555555-0000-0000-0000-000000000011', '33333333-0000-0000-0000-000000000001', 'Sut 3,2%',            '1 l, 12 dona','sut',   132000, NULL),
  ('55555555-0000-0000-0000-000000000012', '33333333-0000-0000-0000-000000000001', 'Qatiq',               '0,5 l, 20 dona','sut',  150000, 165000),
  ('55555555-0000-0000-0000-000000000013', '33333333-0000-0000-0000-000000000001', 'Tvorog',              '0,4 kg, 10 dona','sut', 210000, NULL),
  ('55555555-0000-0000-0000-000000000021', '33333333-0000-0000-0000-000000000002', 'Paxta yog''i',        '5 l, 4 dona', 'yog',   310000, 336000),
  ('55555555-0000-0000-0000-000000000022', '33333333-0000-0000-0000-000000000002', 'Kungaboqar yog''i',   '1 l, 15 dona','yog',   255000, NULL),
  ('55555555-0000-0000-0000-000000000031', '33333333-0000-0000-0000-000000000003', 'Patir non',           '20 dona',     'non',    80000, NULL),
  ('55555555-0000-0000-0000-000000000041', '33333333-0000-0000-0000-000000000004', 'Ko''k choy №95',      '100 g, 50 dona','choy', 300000, NULL),
  ('55555555-0000-0000-0000-000000000042', '33333333-0000-0000-0000-000000000004', 'Qora choy',           '250 g, 24 dona','choy', 336000, 360000),
  ('55555555-0000-0000-0000-000000000051', '33333333-0000-0000-0000-000000000005', 'Shakar',              '50 kg qop',  'shakar', 590000, NULL)
ON CONFLICT DO NOTHING;

INSERT INTO mp_offers (id, company_id, title, details, valid_until) VALUES
  ('55555555-1111-0000-0000-000000000001', '22222222-0000-0000-0000-000000000001', '10 qop olsangiz — yetkazish bepul',
     'Oliy nav un 50 kg, Navoiy viloyati bo''ylab', CURRENT_DATE + 20),
  ('55555555-1111-0000-0000-000000000002', '33333333-0000-0000-0000-000000000001', 'Qatiq 9% arzon',
     'Har bir buyurtmada, oy oxirigacha', CURRENT_DATE + 10),
  ('55555555-1111-0000-0000-000000000003', '33333333-0000-0000-0000-000000000004', 'Yangi mijozlarga 5% chegirma',
     'Birinchi buyurtma uchun', CURRENT_DATE + 30),
  ('55555555-1111-0000-0000-000000000004', '33333333-0000-0000-0000-000000000003', 'Ertalabki yetkazish 7:00 gacha',
     'Faqat Qiziltepa tumani', CURRENT_DATE + 30)
ON CONFLICT DO NOTHING;

-- Do'konlar
INSERT INTO mp_shops (id, owner_user_id, name, owner_name, phone, shop_type, inn, province, district, address, lat, lng) VALUES
  ('44444444-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000021', 'Oila market (DEMO)', 'Nodir Qosimov',
   '+998901150021', 'Oziq-ovqat do''koni', '301234567', 'Navoiy viloyati', 'Navoiy shahri', 'Navoiy sh., Galaba shoh ko''chasi 27', 40.099500, 65.372000),
  ('44444444-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000022', 'Qiziltepa savdo (DEMO)', 'Gulchehra Aminova',
   '+998901150022', 'Minimarket', NULL, 'Navoiy viloyati', 'Qiziltepa tumani', 'Qiziltepa sh., Mustaqillik ko''chasi 4', 40.032000, 64.851000)
ON CONFLICT DO NOTHING;

-- Haydovchi Jasur transportiga qo'shimcha ma'lumot
UPDATE vehicles SET year = 2021, volume_m3 = 18, body_type = 'Tent' WHERE id = 'cccccccc-0000-0000-0000-000000000002' AND year IS NULL;

-- Buyurtmalar: B-000001 yo'lda (Jasur olib kelyapti), B-000002 yangi
INSERT INTO mp_orders (id, order_no, shop_id, supplier_company_id, status, delivery_date, total_sum, driver_id, vehicle_id,
                       confirm_code, note, accepted_at, departed_at) VALUES
  ('77777777-0000-0000-0000-000000000001', 'B-000001', '44444444-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000001',
   'out_for_delivery', CURRENT_DATE, 3164000, 'bbbbbbbb-0000-0000-0000-000000000012', 'cccccccc-0000-0000-0000-000000000002',
   '4827', 'DEMO buyurtma', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '40 minutes'),
  ('77777777-0000-0000-0000-000000000002', 'B-000002', '44444444-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000001',
   'new', CURRENT_DATE + 1, 846000, NULL, NULL, '1590', 'DEMO buyurtma', NULL, NULL)
ON CONFLICT DO NOTHING;

INSERT INTO mp_order_lines (id, order_id, product_id, name, pack, price, qty) VALUES
  ('77777777-1111-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', '55555555-0000-0000-0000-000000000001', 'Un, oliy nav', '50 kg qop', 420000, 6),
  ('77777777-1111-0000-0000-000000000002', '77777777-0000-0000-0000-000000000001', '55555555-0000-0000-0000-000000000003', 'Un, oliy nav', '10 kg qop',  92000, 7),
  ('77777777-1111-0000-0000-000000000003', '77777777-0000-0000-0000-000000000002', '55555555-0000-0000-0000-000000000011', 'Sut 3,2%', '1 l, 12 dona', 132000, 3),
  ('77777777-1111-0000-0000-000000000004', '77777777-0000-0000-0000-000000000002', '55555555-0000-0000-0000-000000000012', 'Qatiq', '0,5 l, 20 dona', 150000, 3)
ON CONFLICT DO NOTHING;

INSERT INTO mp_order_events (order_id, from_status, to_status, actor_role, created_at)
SELECT * FROM (VALUES
  ('77777777-0000-0000-0000-000000000001'::UUID, NULL, 'new', 'shop_owner', NOW() - INTERVAL '3 hours'),
  ('77777777-0000-0000-0000-000000000001'::UUID, 'new', 'accepted', 'dispatcher', NOW() - INTERVAL '2 hours'),
  ('77777777-0000-0000-0000-000000000001'::UUID, 'accepted', 'out_for_delivery', 'dispatcher', NOW() - INTERVAL '40 minutes'),
  ('77777777-0000-0000-0000-000000000002'::UUID, NULL, 'new', 'shop_owner', NOW() - INTERVAL '25 minutes')
) v(order_id, from_status, to_status, actor_role, created_at)
WHERE NOT EXISTS (SELECT 1 FROM mp_order_events WHERE order_id IN ('77777777-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000002'));

-- Haydovchi Jasurning so'nggi joylashuvlari (zavoddan do'kon tomon, soxta)
INSERT INTO drv_positions (company_id, driver_id, lat, lng, accuracy_m, recorded_at)
SELECT '22222222-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000012', v.lat, v.lng, 15, NOW() - v.ago
FROM (VALUES (40.0790, 65.4060, INTERVAL '30 minutes'), (40.0850, 65.3950, INTERVAL '20 minutes'),
             (40.0910, 65.3860, INTERVAL '10 minutes'), (40.0948, 65.3790, INTERVAL '2 minutes')) v(lat, lng, ago)
WHERE NOT EXISTS (SELECT 1 FROM drv_positions WHERE driver_id = 'bbbbbbbb-0000-0000-0000-000000000012');

-- Hududiy reklamalar (soxta matnlar)
INSERT INTO mp_ads (id, ad_no, advertiser_company_id, link_company_id, title, body, cta, tone, starts_on, ends_on, status, created_by) VALUES
  ('66666666-0000-0000-0000-000000000001', 'AD-0001', '22222222-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000001',
   'Oliy nav un — yangi hosil', '10 qop va undan ko''p buyurtmaga yetkazish bepul', 'Katalogni ochish', 'primary',
   CURRENT_DATE - 3, CURRENT_DATE + 27, 'active', 'aaaaaaaa-0000-0000-0000-000000000099'),
  ('66666666-0000-0000-0000-000000000002', 'AD-0002', '33333333-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000001',
   'Zarafshon Sut — har kuni yangi', 'Ertalab 8:00 gacha yetkazamiz', 'Buyurtma berish', 'light',
   CURRENT_DATE - 1, CURRENT_DATE + 14, 'active', 'aaaaaaaa-0000-0000-0000-000000000099'),
  ('66666666-0000-0000-0000-000000000003', 'AD-0003', '33333333-0000-0000-0000-000000000004', '33333333-0000-0000-0000-000000000004',
   'Choy haftaligi: −7%', 'Ko''k va qora choy, barcha qadoqlar', 'Ko''rish', 'accent',
   CURRENT_DATE, CURRENT_DATE + 7, 'active', 'aaaaaaaa-0000-0000-0000-000000000099'),
  ('66666666-0000-0000-0000-000000000004', 'AD-0004', '33333333-0000-0000-0000-000000000005', '33333333-0000-0000-0000-000000000005',
   'Buxoro shakari ulgurji', 'Faqat Buxoro viloyati do''konlari uchun', 'Ko''rish', 'primary',
   CURRENT_DATE, CURRENT_DATE + 30, 'active', 'aaaaaaaa-0000-0000-0000-000000000099')
ON CONFLICT DO NOTHING;

INSERT INTO mp_ad_regions (ad_id, province, district) VALUES
  ('66666666-0000-0000-0000-000000000001', 'Navoiy viloyati', NULL),
  ('66666666-0000-0000-0000-000000000002', 'Navoiy viloyati', 'Navoiy shahri'),
  ('66666666-0000-0000-0000-000000000002', 'Navoiy viloyati', 'Karmana tumani'),
  ('66666666-0000-0000-0000-000000000003', 'Navoiy viloyati', NULL),
  ('66666666-0000-0000-0000-000000000003', 'Samarqand viloyati', NULL),
  ('66666666-0000-0000-0000-000000000004', 'Buxoro viloyati', NULL)
ON CONFLICT DO NOTHING;

-- Ketma-ket raqamlar demo yozuvlardan keyin davom etsin
SELECT setval('mp_order_no_seq', GREATEST((SELECT COALESCE(MAX(substr(order_no, 3)::INT), 0) FROM mp_orders), 1));
SELECT setval('mp_ad_no_seq', GREATEST((SELECT COALESCE(MAX(substr(ad_no, 4)::INT), 0) FROM mp_ads), 1));
