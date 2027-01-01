-- ============================================================
-- KARVANDOR — DEMO: yo'ldagi yuklar (yetkazishni kuzatish sinovi) va dispetcher ro'yxati uchun qo'shimcha buyurtmalar
--
-- Yuk beruvchi Dilnoza Rahimova (900000031, Navoiy Un Zavodi) uchun 3 ta yo'ldagi yuk:
--   Y-D0011 Navoiy → Toshkent (Navoiy Trans, haydovchi Sanjar, ~55%)
--   Y-D0012 Navoiy → Buxoro   (Navoiy Trans, haydovchi Bekzod, ~70%)
--   Y-D0013 Navoiy → Qarshi   (Buxoro Logistik, haydovchi Farrux, ~30%)
-- Haydovchilar joylashuvi (drv_positions) xaritadagi yoy bo'ylab, oxirgisi 2 daqiqa oldin.
-- Navoiy Trans dispetcheri (Sardor 900000003) ro'yxatida yana 5 ta buyurtma: 2 haydovchisiz, 1 rejada, 2 yetkazilgan.
-- Faqat demo rejimida qo'llanadi (localDb: demo seed production bazaga yozilmaydi). Barcha ism, narx va raqamlar soxta.
-- ============================================================

-- Bu ssenariy uchun alohida haydovchi va mashinalar (boshqa demo va testlardagi haydovchilar band bo'lmasin)
INSERT INTO users (id, telegram_id, full_name, phone, role, company_id, is_verified) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000041', 900000041, 'Sanjar Tursunov (DEMO)', '+998901120041', 'driver', '11111111-0000-0000-0000-000000000001', true),
  ('aaaaaaaa-0000-0000-0000-000000000042', 900000042, 'Bekzod Aliyev (DEMO)',   '+998901120042', 'driver', '11111111-0000-0000-0000-000000000001', true),
  ('aaaaaaaa-0000-0000-0000-000000000043', 900000043, 'Farrux Nazarov (DEMO)',  '+998901120043', 'driver', '11111111-0000-0000-0000-000000000002', true),
  ('aaaaaaaa-0000-0000-0000-000000000044', 900000044, 'Diyor Karimov (DEMO)',   '+998901120044', 'driver', '11111111-0000-0000-0000-000000000001', true)
ON CONFLICT (id) DO NOTHING;
INSERT INTO drivers (id, user_id, company_id, status, is_pending) VALUES
  ('bbbbbbbb-0000-0000-0000-000000000041', 'aaaaaaaa-0000-0000-0000-000000000041', '11111111-0000-0000-0000-000000000001', 'online', false),
  ('bbbbbbbb-0000-0000-0000-000000000042', 'aaaaaaaa-0000-0000-0000-000000000042', '11111111-0000-0000-0000-000000000001', 'online', false),
  ('bbbbbbbb-0000-0000-0000-000000000043', 'aaaaaaaa-0000-0000-0000-000000000043', '11111111-0000-0000-0000-000000000002', 'online', false),
  ('bbbbbbbb-0000-0000-0000-000000000044', 'aaaaaaaa-0000-0000-0000-000000000044', '11111111-0000-0000-0000-000000000001', 'online', false)
ON CONFLICT (id) DO NOTHING;
INSERT INTO vehicles (id, company_id, driver_id, plate_number, type, model, capacity_tons, status, is_approved) VALUES
  ('cccccccc-0000-0000-0000-000000000041', '11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000041', '85 A 401 KA', 'fura', 'Shacman X3000', 25, 'on_trip', true),
  ('cccccccc-0000-0000-0000-000000000042', '11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000042', '85 B 402 KA', 'fura', 'Howo Max', 20, 'on_trip', true),
  ('cccccccc-0000-0000-0000-000000000043', '11111111-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000043', '80 C 403 KA', 'fura', 'MAN TGX', 20, 'on_trip', true),
  ('cccccccc-0000-0000-0000-000000000044', '11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000044', '85 D 404 KA', 'yuk', 'Kamaz 54901', 20, 'available', true)
ON CONFLICT (id) DO NOTHING;

-- Y-D0011: Navoiy → Toshkent
INSERT INTO cargo_requests (id, company_id, created_by, request_no, cargo_name, cargo_weight, car_type_needed, from_city, to_city,
                            from_address, to_address, pickup_date, offer_deadline, contact_phone, kind, status, created_at, updated_at) VALUES
  ('dddddddd-0000-0000-0000-000000000011', '22222222-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000031', 'Y-D0011', 'Sement M400', 20, 'tent', 'Navoiy', 'Toshkent', 'Zavod ombori', 'Toshkent, Sergeli ulgurji bazasi',
   NOW() - INTERVAL '6 hours', NOW() - INTERVAL '9 hours', '+998901110031', 'auction', 'awarded', NOW() - INTERVAL '1 day', NOW() - INTERVAL '6 hours')
ON CONFLICT (id) DO NOTHING;
INSERT INTO cargo_request_targets (request_id, carrier_company_id) VALUES ('dddddddd-0000-0000-0000-000000000011', '11111111-0000-0000-0000-000000000001'), ('dddddddd-0000-0000-0000-000000000011', '11111111-0000-0000-0000-000000000002') ON CONFLICT DO NOTHING;
INSERT INTO cargo_offers (id, request_id, carrier_company_id, created_by, price_base, price_loading, price_docs, price_total,
                          ready_at, vehicle_note, status, created_at, updated_at) VALUES
  ('eeeeeeee-0000-0000-0000-000000000011', 'dddddddd-0000-0000-0000-000000000011', '11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003', 6550000, 200000, 50000, 6800000, NOW() - INTERVAL '7 hours', NULL, 'accepted',
   NOW() - INTERVAL '20 hours', NOW() - INTERVAL '10 hours')
ON CONFLICT (id) DO NOTHING;
INSERT INTO orders (id, company_id, order_no, cargo_name, cargo_weight, car_type_needed, from_city, to_city, from_address, to_address,
                    customer_name, customer_phone, customer_company, price, pickup_date, delivery_date, notes, status, cargo_request_id,
                    driver_id, vehicle_id, created_at, updated_at) VALUES
  ('ffffffff-0000-0000-0000-000000000011', '11111111-0000-0000-0000-000000000001', 'KRV-D00011', 'Sement M400', 20, 'tent', 'Navoiy', 'Toshkent', 'Zavod ombori', 'Toshkent, Sergeli ulgurji bazasi',
   'Dilnoza Rahimova (logistika bo''limi)', '+998901110031', 'Navoiy Un Zavodi', 6800000, NOW() - INTERVAL '6 hours', NOW() + INTERVAL '7 hours',
   'Yuk so''rovi Y-D0011 (DEMO: yetkazishni kuzatish)', 'on_road', 'dddddddd-0000-0000-0000-000000000011', 'bbbbbbbb-0000-0000-0000-000000000041', 'cccccccc-0000-0000-0000-000000000041', NOW() - INTERVAL '10 hours', NOW() - INTERVAL '5 hours')
ON CONFLICT (id) DO NOTHING;
UPDATE cargo_requests SET accepted_offer_id = 'eeeeeeee-0000-0000-0000-000000000011', order_id = 'ffffffff-0000-0000-0000-000000000011' WHERE id = 'dddddddd-0000-0000-0000-000000000011' AND order_id IS NULL;
INSERT INTO audit_logs (company_id, actor_id, actor_role, action, entity, entity_id, data, created_at)
SELECT '11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003', 'dispatcher', v.a, 'order', 'ffffffff-0000-0000-0000-000000000011', v.d::jsonb, NOW() - v.ago
FROM (VALUES ('core.order.create', '{}', INTERVAL '10 hours'), ('core.order.assign', '{}', INTERVAL '7 hours'),
             ('core.order.status', '{"to":"loading"}', INTERVAL '6 hours'), ('core.order.status', '{"to":"on_road"}', INTERVAL '5 hours')) v(a, d, ago)
WHERE NOT EXISTS (SELECT 1 FROM audit_logs WHERE entity = 'order' AND entity_id = 'ffffffff-0000-0000-0000-000000000011');

INSERT INTO drv_positions (company_id, driver_id, lat, lng, accuracy_m, recorded_at)
SELECT '11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000041', v.lat, v.lng, 12, NOW() - v.ago
FROM (VALUES (40.260146, 65.519729, INTERVAL '277 minutes'), (40.406646, 65.668571, INTERVAL '252 minutes'), (40.543399, 65.820428, INTERVAL '227 minutes'), (40.670407, 65.975299, INTERVAL '202 minutes'), (40.787669, 66.133183, INTERVAL '177 minutes'), (40.895184, 66.294081, INTERVAL '152 minutes'), (40.992954, 66.457994, INTERVAL '127 minutes'), (41.080977, 66.624920, INTERVAL '102 minutes'), (41.159255, 66.794860, INTERVAL '77 minutes'), (41.227786, 66.967814, INTERVAL '52 minutes'), (41.286571, 67.143782, INTERVAL '27 minutes'), (41.335611, 67.322763, INTERVAL '2 minutes')) v(lat, lng, ago)
WHERE NOT EXISTS (SELECT 1 FROM drv_positions WHERE driver_id = 'bbbbbbbb-0000-0000-0000-000000000041' AND recorded_at > NOW() - INTERVAL '6 hours');

-- Y-D0012: Navoiy → Buxoro
INSERT INTO cargo_requests (id, company_id, created_by, request_no, cargo_name, cargo_weight, car_type_needed, from_city, to_city,
                            from_address, to_address, pickup_date, offer_deadline, contact_phone, kind, status, created_at, updated_at) VALUES
  ('dddddddd-0000-0000-0000-000000000012', '22222222-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000031', 'Y-D0012', 'Un, oliy nav (50 kg qop)', 18, 'tent', 'Navoiy', 'Buxoro', 'Zavod ombori', 'Buxoro, Kogon yoli 12',
   NOW() - INTERVAL '6 hours', NOW() - INTERVAL '9 hours', '+998901110031', 'auction', 'awarded', NOW() - INTERVAL '1 day', NOW() - INTERVAL '6 hours')
ON CONFLICT (id) DO NOTHING;
INSERT INTO cargo_request_targets (request_id, carrier_company_id) VALUES ('dddddddd-0000-0000-0000-000000000012', '11111111-0000-0000-0000-000000000001'), ('dddddddd-0000-0000-0000-000000000012', '11111111-0000-0000-0000-000000000002') ON CONFLICT DO NOTHING;
INSERT INTO cargo_offers (id, request_id, carrier_company_id, created_by, price_base, price_loading, price_docs, price_total,
                          ready_at, vehicle_note, status, created_at, updated_at) VALUES
  ('eeeeeeee-0000-0000-0000-000000000012', 'dddddddd-0000-0000-0000-000000000012', '11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003', 2650000, 200000, 50000, 2900000, NOW() - INTERVAL '7 hours', NULL, 'accepted',
   NOW() - INTERVAL '20 hours', NOW() - INTERVAL '10 hours')
ON CONFLICT (id) DO NOTHING;
INSERT INTO orders (id, company_id, order_no, cargo_name, cargo_weight, car_type_needed, from_city, to_city, from_address, to_address,
                    customer_name, customer_phone, customer_company, price, pickup_date, delivery_date, notes, status, cargo_request_id,
                    driver_id, vehicle_id, created_at, updated_at) VALUES
  ('ffffffff-0000-0000-0000-000000000012', '11111111-0000-0000-0000-000000000001', 'KRV-D00012', 'Un, oliy nav (50 kg qop)', 18, 'tent', 'Navoiy', 'Buxoro', 'Zavod ombori', 'Buxoro, Kogon yoli 12',
   'Dilnoza Rahimova (logistika bo''limi)', '+998901110031', 'Navoiy Un Zavodi', 2900000, NOW() - INTERVAL '6 hours', NOW() + INTERVAL '2 hours',
   'Yuk so''rovi Y-D0012 (DEMO: yetkazishni kuzatish)', 'on_road', 'dddddddd-0000-0000-0000-000000000012', 'bbbbbbbb-0000-0000-0000-000000000042', 'cccccccc-0000-0000-0000-000000000042', NOW() - INTERVAL '10 hours', NOW() - INTERVAL '5 hours')
ON CONFLICT (id) DO NOTHING;
UPDATE cargo_requests SET accepted_offer_id = 'eeeeeeee-0000-0000-0000-000000000012', order_id = 'ffffffff-0000-0000-0000-000000000012' WHERE id = 'dddddddd-0000-0000-0000-000000000012' AND order_id IS NULL;
INSERT INTO audit_logs (company_id, actor_id, actor_role, action, entity, entity_id, data, created_at)
SELECT '11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003', 'dispatcher', v.a, 'order', 'ffffffff-0000-0000-0000-000000000012', v.d::jsonb, NOW() - v.ago
FROM (VALUES ('core.order.create', '{}', INTERVAL '10 hours'), ('core.order.assign', '{}', INTERVAL '7 hours'),
             ('core.order.status', '{"to":"loading"}', INTERVAL '6 hours'), ('core.order.status', '{"to":"on_road"}', INTERVAL '5 hours')) v(a, d, ago)
WHERE NOT EXISTS (SELECT 1 FROM audit_logs WHERE entity = 'order' AND entity_id = 'ffffffff-0000-0000-0000-000000000012');

INSERT INTO drv_positions (company_id, driver_id, lat, lng, accuracy_m, recorded_at)
SELECT '11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000042', v.lat, v.lng, 12, NOW() - v.ago
FROM (VALUES (40.053541, 65.329607, INTERVAL '277 minutes'), (40.007042, 65.283971, INTERVAL '252 minutes'), (39.964403, 65.236989, INTERVAL '227 minutes'), (39.925624, 65.188664, INTERVAL '202 minutes'), (39.890706, 65.138995, INTERVAL '177 minutes'), (39.859647, 65.087981, INTERVAL '152 minutes'), (39.832448, 65.035623, INTERVAL '127 minutes'), (39.809109, 64.981921, INTERVAL '102 minutes'), (39.789629, 64.926874, INTERVAL '77 minutes'), (39.774010, 64.870483, INTERVAL '52 minutes'), (39.762251, 64.812748, INTERVAL '27 minutes'), (39.754352, 64.753669, INTERVAL '2 minutes')) v(lat, lng, ago)
WHERE NOT EXISTS (SELECT 1 FROM drv_positions WHERE driver_id = 'bbbbbbbb-0000-0000-0000-000000000042' AND recorded_at > NOW() - INTERVAL '6 hours');

-- Y-D0013: Navoiy → Qarshi
INSERT INTO cargo_requests (id, company_id, created_by, request_no, cargo_name, cargo_weight, car_type_needed, from_city, to_city,
                            from_address, to_address, pickup_date, offer_deadline, contact_phone, kind, status, created_at, updated_at) VALUES
  ('dddddddd-0000-0000-0000-000000000013', '22222222-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000031', 'Y-D0013', 'Kepak', 15, 'tent', 'Navoiy', 'Qarshi', 'Zavod ombori', 'Qarshi, ulgurji bozor ombori',
   NOW() - INTERVAL '6 hours', NOW() - INTERVAL '9 hours', '+998901110031', 'auction', 'awarded', NOW() - INTERVAL '1 day', NOW() - INTERVAL '6 hours')
ON CONFLICT (id) DO NOTHING;
INSERT INTO cargo_request_targets (request_id, carrier_company_id) VALUES ('dddddddd-0000-0000-0000-000000000013', '11111111-0000-0000-0000-000000000001'), ('dddddddd-0000-0000-0000-000000000013', '11111111-0000-0000-0000-000000000002') ON CONFLICT DO NOTHING;
INSERT INTO cargo_offers (id, request_id, carrier_company_id, created_by, price_base, price_loading, price_docs, price_total,
                          ready_at, vehicle_note, status, created_at, updated_at) VALUES
  ('eeeeeeee-0000-0000-0000-000000000013', 'dddddddd-0000-0000-0000-000000000013', '11111111-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000004', 3350000, 200000, 50000, 3600000, NOW() - INTERVAL '7 hours', NULL, 'accepted',
   NOW() - INTERVAL '20 hours', NOW() - INTERVAL '10 hours')
ON CONFLICT (id) DO NOTHING;
INSERT INTO orders (id, company_id, order_no, cargo_name, cargo_weight, car_type_needed, from_city, to_city, from_address, to_address,
                    customer_name, customer_phone, customer_company, price, pickup_date, delivery_date, notes, status, cargo_request_id,
                    driver_id, vehicle_id, created_at, updated_at) VALUES
  ('ffffffff-0000-0000-0000-000000000013', '11111111-0000-0000-0000-000000000002', 'KRV-D00013', 'Kepak', 15, 'tent', 'Navoiy', 'Qarshi', 'Zavod ombori', 'Qarshi, ulgurji bozor ombori',
   'Dilnoza Rahimova (logistika bo''limi)', '+998901110031', 'Navoiy Un Zavodi', 3600000, NOW() - INTERVAL '6 hours', NOW() + INTERVAL '5 hours',
   'Yuk so''rovi Y-D0013 (DEMO: yetkazishni kuzatish)', 'on_road', 'dddddddd-0000-0000-0000-000000000013', 'bbbbbbbb-0000-0000-0000-000000000043', 'cccccccc-0000-0000-0000-000000000043', NOW() - INTERVAL '10 hours', NOW() - INTERVAL '5 hours')
ON CONFLICT (id) DO NOTHING;
UPDATE cargo_requests SET accepted_offer_id = 'eeeeeeee-0000-0000-0000-000000000013', order_id = 'ffffffff-0000-0000-0000-000000000013' WHERE id = 'dddddddd-0000-0000-0000-000000000013' AND order_id IS NULL;
INSERT INTO audit_logs (company_id, actor_id, actor_role, action, entity, entity_id, data, created_at)
SELECT '11111111-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000004', 'dispatcher', v.a, 'order', 'ffffffff-0000-0000-0000-000000000013', v.d::jsonb, NOW() - v.ago
FROM (VALUES ('core.order.create', '{}', INTERVAL '10 hours'), ('core.order.assign', '{}', INTERVAL '7 hours'),
             ('core.order.status', '{"to":"loading"}', INTERVAL '6 hours'), ('core.order.status', '{"to":"on_road"}', INTERVAL '5 hours')) v(a, d, ago)
WHERE NOT EXISTS (SELECT 1 FROM audit_logs WHERE entity = 'order' AND entity_id = 'ffffffff-0000-0000-0000-000000000013');

INSERT INTO drv_positions (company_id, driver_id, lat, lng, accuracy_m, recorded_at)
SELECT '11111111-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000043', v.lat, v.lng, 12, NOW() - v.ago
FROM (VALUES (40.078890, 65.402463, INTERVAL '277 minutes'), (40.053568, 65.430094, INTERVAL '252 minutes'), (40.027935, 65.456792, INTERVAL '227 minutes'), (40.001991, 65.482558, INTERVAL '202 minutes'), (39.975735, 65.507392, INTERVAL '177 minutes'), (39.949168, 65.531292, INTERVAL '152 minutes'), (39.922289, 65.554261, INTERVAL '127 minutes'), (39.895099, 65.576297, INTERVAL '102 minutes'), (39.867598, 65.597400, INTERVAL '77 minutes'), (39.839785, 65.617571, INTERVAL '52 minutes'), (39.811661, 65.636810, INTERVAL '27 minutes'), (39.783225, 65.655116, INTERVAL '2 minutes')) v(lat, lng, ago)
WHERE NOT EXISTS (SELECT 1 FROM drv_positions WHERE driver_id = 'bbbbbbbb-0000-0000-0000-000000000043' AND recorded_at > NOW() - INTERVAL '6 hours');

-- Navoiy Trans dispetcheri ro'yxati uchun qo'shimcha buyurtmalar (yuk so'rovisiz)

INSERT INTO orders (id, company_id, order_no, cargo_name, cargo_weight, car_type_needed, from_city, to_city, from_address, to_address,
                    customer_name, customer_phone, customer_company, price, pickup_date, delivery_date, notes, status, driver_id, vehicle_id,
                    created_at, updated_at) VALUES
  ('ffffffff-0000-0000-0000-000000000021', '11111111-0000-0000-0000-000000000001', 'KRV-D00021', 'Sement M500', 22, 'tent', 'Navoiy', 'Jizzax', 'Navoiy, ombor', 'Jizzax, ombor', 'Jizzax Qurilish (DEMO)', '+998901130021', 'Jizzax Qurilish', 5400000, NOW() + INTERVAL '1 day', NOW() + INTERVAL '1 day', 'DEMO buyurtma', 'pending', NULL, NULL, NOW() - INTERVAL '1 day', NOW() - INTERVAL '3 hours'),
  ('ffffffff-0000-0000-0000-000000000022', '11111111-0000-0000-0000-000000000001', 'KRV-D00022', 'Paxta tolasi (toy)', 16, 'tent', 'Navoiy', 'Andijon', 'Navoiy, ombor', 'Andijon, ombor', 'Andijon Tekstil (DEMO)', '+998901130022', 'Andijon Tekstil', 8900000, NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days', 'DEMO buyurtma', 'pending', NULL, NULL, NOW() - INTERVAL '1 day', NOW() - INTERVAL '3 hours'),
  ('ffffffff-0000-0000-0000-000000000023', '11111111-0000-0000-0000-000000000001', 'KRV-D00023', 'Metall prokat', 20, 'tent', 'Navoiy', 'Samarqand', 'Navoiy, ombor', 'Samarqand, ombor', 'Samarqand Metall Savdo (DEMO)', '+998901130023', 'Samarqand Metall Savdo', 3100000, NOW() + INTERVAL '1 day 3 hours', NOW() + INTERVAL '1 day 3 hours', 'DEMO buyurtma', 'pending', 'bbbbbbbb-0000-0000-0000-000000000044', 'cccccccc-0000-0000-0000-000000000044', NOW() - INTERVAL '1 day', NOW() - INTERVAL '3 hours'),
  ('ffffffff-0000-0000-0000-000000000024', '11111111-0000-0000-0000-000000000001', 'KRV-D00024', 'Shakar (50 kg qop)', 20, 'tent', 'Navoiy', 'Nukus', 'Navoiy, ombor', 'Nukus, ombor', 'Nukus Savdo Markazi (DEMO)', '+998901130024', 'Nukus Savdo Markazi', 9800000, NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', 'DEMO buyurtma', 'delivered', 'bbbbbbbb-0000-0000-0000-000000000041', 'cccccccc-0000-0000-0000-000000000041', NOW() - INTERVAL '1 day', NOW() - INTERVAL '3 hours'),
  ('ffffffff-0000-0000-0000-000000000025', '11111111-0000-0000-0000-000000000001', 'KRV-D00025', 'Guruch', 18, 'tent', 'Buxoro', 'Navoiy', 'Buxoro, ombor', 'Navoiy, ombor', 'Navoiy Oziq-ovqat (DEMO)', '+998901130025', 'Navoiy Oziq-ovqat', 2600000, NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days', 'DEMO buyurtma', 'delivered', 'bbbbbbbb-0000-0000-0000-000000000042', 'cccccccc-0000-0000-0000-000000000042', NOW() - INTERVAL '1 day', NOW() - INTERVAL '3 hours')
ON CONFLICT (id) DO NOTHING;
