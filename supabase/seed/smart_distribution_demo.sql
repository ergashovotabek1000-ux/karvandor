-- ============================================================
-- KARVANDOR — Smart Distribution demo ma'lumotlari
-- Senariy: Navoiydagi un zavodi 375 qop un jo'natadi:
--   Samarqand 150 qop + Qarshi 225 qop, ikkalasida ham cross-docking.
-- Migratsiyalardan (001-004) keyin ishga tushiring. Qayta ishga tushirsa ham xavfsiz.
-- Jo'natmaning o'zi API orqali yaratiladi (backend/scripts/demo-smart-distribution.js).
-- ============================================================

-- Kompaniyalar
INSERT INTO companies (id, name, slug, company_type, plan) VALUES
  ('22222222-0000-0000-0000-000000000001', 'Navoiy Un Zavodi', 'navoiy-un', 'manufacturer', 'pro')
ON CONFLICT (id) DO NOTHING;
INSERT INTO companies (id, name, slug, plan) VALUES
  ('11111111-0000-0000-0000-000000000001', 'Navoiy Trans MChJ', 'navoiy-trans', 'pro'),
  ('11111111-0000-0000-0000-000000000002', 'Buxoro Logistik LLC', 'buxoro-logistik', 'pro')
ON CONFLICT (id) DO NOTHING;
UPDATE companies SET company_type = 'manufacturer' WHERE id = '22222222-0000-0000-0000-000000000001';

-- Foydalanuvchilar (telegram_id demo uchun soxta)
INSERT INTO users (id, telegram_id, full_name, phone, role, company_id, is_verified) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 900000001, 'Dilshod Rahimov (zavod rahbari)', '+998901110001', 'director',   '22222222-0000-0000-0000-000000000001', true),
  ('aaaaaaaa-0000-0000-0000-000000000002', 900000002, 'Malika Karimova (dispetcher)',    '+998901110002', 'dispatcher', '22222222-0000-0000-0000-000000000001', true),
  ('aaaaaaaa-0000-0000-0000-000000000003', 900000003, 'Sardor Aliyev (Navoiy Trans)',    '+998901110003', 'dispatcher', '11111111-0000-0000-0000-000000000001', true),
  ('aaaaaaaa-0000-0000-0000-000000000004', 900000004, 'Bobur Toshev (Buxoro Logistik)',  '+998901110004', 'dispatcher', '11111111-0000-0000-0000-000000000002', true),
  ('aaaaaaaa-0000-0000-0000-000000000005', 900000005, 'Anvar Qosimov (Navoiy Trans rahbari)', '+998901110005', 'director', '11111111-0000-0000-0000-000000000001', true),
  ('aaaaaaaa-0000-0000-0000-000000000011', 900000011, 'Akmal Yusupov',   '+998901120011', 'driver', '11111111-0000-0000-0000-000000000001', true),
  ('aaaaaaaa-0000-0000-0000-000000000012', 900000012, 'Jasur Nazarov',   '+998901120012', 'driver', '22222222-0000-0000-0000-000000000001', true),
  ('aaaaaaaa-0000-0000-0000-000000000013', 900000013, 'Otabek Sobirov',  '+998901120013', 'driver', '11111111-0000-0000-0000-000000000001', true),
  ('aaaaaaaa-0000-0000-0000-000000000014', 900000014, 'Rustam Qodirov',  '+998901120014', 'driver', '22222222-0000-0000-0000-000000000001', true),
  ('aaaaaaaa-0000-0000-0000-000000000015', 900000015, 'Sherzod Ergashev','+998901120015', 'driver', '22222222-0000-0000-0000-000000000001', true),
  ('aaaaaaaa-0000-0000-0000-000000000016', 900000016, 'Ulug''bek Hamidov','+998901120016','driver', '11111111-0000-0000-0000-000000000002', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO drivers (id, user_id, company_id, status, is_pending) VALUES
  ('bbbbbbbb-0000-0000-0000-000000000011', 'aaaaaaaa-0000-0000-0000-000000000011', '11111111-0000-0000-0000-000000000001', 'online', false),
  ('bbbbbbbb-0000-0000-0000-000000000012', 'aaaaaaaa-0000-0000-0000-000000000012', '22222222-0000-0000-0000-000000000001', 'online', false),
  ('bbbbbbbb-0000-0000-0000-000000000013', 'aaaaaaaa-0000-0000-0000-000000000013', '11111111-0000-0000-0000-000000000001', 'online', false),
  ('bbbbbbbb-0000-0000-0000-000000000014', 'aaaaaaaa-0000-0000-0000-000000000014', '22222222-0000-0000-0000-000000000001', 'online', false),
  ('bbbbbbbb-0000-0000-0000-000000000015', 'aaaaaaaa-0000-0000-0000-000000000015', '22222222-0000-0000-0000-000000000001', 'online', false),
  ('bbbbbbbb-0000-0000-0000-000000000016', 'aaaaaaaa-0000-0000-0000-000000000016', '11111111-0000-0000-0000-000000000002', 'online', false)
ON CONFLICT (id) DO NOTHING;

-- Transportlar
INSERT INTO vehicles (id, company_id, driver_id, plate_number, type, model, capacity_tons, status, is_approved) VALUES
  -- Katta transport (hamkor Navoiy Trans): 375 qop x 50 kg = 18 750 kg
  ('cccccccc-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000011', '85 A 123 BC', 'fura', 'MAN TGX', 20, 'available', true),
  -- Samarqand kichik transportlari
  ('cccccccc-0000-0000-0000-000000000002', '22222222-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000012', '30 B 456 CD', 'van', 'Isuzu NPR', 5, 'available', true),
  ('cccccccc-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000013', '30 C 789 DE', 'yuk', 'Isuzu NQR', 5, 'available', true),
  -- Qarshi kichik transportlari
  ('cccccccc-0000-0000-0000-000000000004', '22222222-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000014', '70 D 111 EF', 'yuk', 'Isuzu FVR', 7, 'available', true),
  ('cccccccc-0000-0000-0000-000000000005', '22222222-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000015', '70 E 222 FG', 'yuk', 'Isuzu FVR', 7, 'available', true),
  -- Tasdiqlanmagan transport (rad etilishi kerak)
  ('cccccccc-0000-0000-0000-000000000006', '22222222-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000012', '01 F 333 GH', 'van', 'Damas', 3, 'available', false),
  -- Hamkor bo'lmagan kompaniya transporti (rad etilishi kerak)
  ('cccccccc-0000-0000-0000-000000000007', '11111111-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000016', '80 G 444 HI', 'fura', 'Volvo FH', 20, 'available', true)
ON CONFLICT (id) DO NOTHING;

-- Tasdiqlangan logistika hamkori: Navoiy Trans (Buxoro Logistik hamkor emas)
INSERT INTO sd_partners (company_id, partner_company_id, status, approved_at, approved_by) VALUES
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'approved', NOW(), 'aaaaaaaa-0000-0000-0000-000000000001')
ON CONFLICT (company_id, partner_company_id) DO NOTHING;

-- Mahsulot
INSERT INTO sd_products (id, company_id, name, unit, unit_weight_kg) VALUES
  ('ffffffff-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000001', 'Un, oliy nav (50 kg)', 'qop', 50)
ON CONFLICT (id) DO NOTHING;

-- Joylar: zavod, cross-docking nuqtalari, do'konlar
INSERT INTO sd_locations (id, company_id, type, name, city, address, contact_name, contact_phone) VALUES
  ('eeeeeeee-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000001', 'plant',      'Navoiy un zavodi',        'Navoiy',    'Navoiy sh., Sanoat zonasi 4',       'Dilshod Rahimov', '+998901110001'),
  ('eeeeeeee-0000-0000-0000-000000000002', '22222222-0000-0000-0000-000000000001', 'cross_dock', 'Samarqand cross-dock',    'Samarqand', 'Samarqand sh., Spitamen shoh yo''li 12', 'Hub operatori', '+998901130002'),
  ('eeeeeeee-0000-0000-0000-000000000003', '22222222-0000-0000-0000-000000000001', 'cross_dock', 'Qarshi cross-dock',       'Qarshi',    'Qarshi sh., Mustaqillik ko''chasi 88',  'Hub operatori', '+998901130003'),
  ('eeeeeeee-0000-0000-0000-000000000011', '22222222-0000-0000-0000-000000000001', 'shop', 'Registon oziq-ovqat',     'Samarqand', 'Registon ko''chasi 5',     'Aziz', '+998901140011'),
  ('eeeeeeee-0000-0000-0000-000000000012', '22222222-0000-0000-0000-000000000001', 'shop', 'Siyob bozori do''koni',   'Samarqand', 'Siyob bozori, 3-qator',    'Nodira', '+998901140012'),
  ('eeeeeeee-0000-0000-0000-000000000013', '22222222-0000-0000-0000-000000000001', 'shop', 'Bog''ishamol market',      'Samarqand', 'Bog''ishamol ko''chasi 21', 'Farrux', '+998901140013'),
  ('eeeeeeee-0000-0000-0000-000000000014', '22222222-0000-0000-0000-000000000001', 'shop', 'Dagbit savdo',            'Samarqand', 'Dagbit ko''chasi 7',        'Lola', '+998901140014'),
  ('eeeeeeee-0000-0000-0000-000000000021', '22222222-0000-0000-0000-000000000001', 'shop', 'Nasaf savdo markazi',     'Qarshi',    'Nasaf ko''chasi 2',          'Bekzod', '+998901140021'),
  ('eeeeeeee-0000-0000-0000-000000000022', '22222222-0000-0000-0000-000000000001', 'shop', 'Qarshi markaziy bozor',   'Qarshi',    'Markaziy bozor, 1-blok',     'Gulnora', '+998901140022'),
  ('eeeeeeee-0000-0000-0000-000000000023', '22222222-0000-0000-0000-000000000001', 'shop', 'Kasbi oziq-ovqat',        'Qarshi',    'Kasbi yo''li 15',            'Ravshan', '+998901140023'),
  ('eeeeeeee-0000-0000-0000-000000000024', '22222222-0000-0000-0000-000000000001', 'shop', 'Shayxali market',         'Qarshi',    'Shayxali mahallasi 9',       'Mohira', '+998901140024')
ON CONFLICT (id) DO NOTHING;
