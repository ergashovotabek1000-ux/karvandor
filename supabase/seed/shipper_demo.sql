-- ============================================================
-- KARVANDOR — DEMO: yuk beruvchi (yuk egasi) va logistika takliflari (migration 011)
--
--   900000031  Dilnoza Rahimova — Navoiy Un Zavodi logistika bo'limi (rol cargo_owner)
-- Hamkor logistika kompaniyalari: Navoiy Trans (Sardor 900000003), Buxoro Logistik (Bobur 900000004).
-- Bitta yetkazilgan so'rov (narx tarixi uchun) va 2 ta taklifi bor bitta ochiq so'rov.
-- Barcha ism, narx va raqamlar soxta.
-- ============================================================

INSERT INTO users (id, telegram_id, full_name, phone, role, company_id, is_verified) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000031', 900000031, 'Dilnoza Rahimova (logistika bo''limi)', '+998901110031', 'cargo_owner', '22222222-0000-0000-0000-000000000001', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO cargo_partners (shipper_company_id, carrier_company_id, status) VALUES
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'approved'),
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000002', 'approved')
ON CONFLICT (shipper_company_id, carrier_company_id) DO NOTHING;

-- 1) Yetkazilgan: Navoiy → Samarqand, Navoiy Trans tanlangan (ochiq so'rovdagi "oldingi narxingiz" shundan)
INSERT INTO cargo_requests (id, company_id, created_by, request_no, cargo_name, cargo_weight, car_type_needed,
                            from_city, to_city, from_address, to_address, pickup_date, offer_deadline, contact_phone,
                            status, created_at, updated_at) VALUES
  ('dddddddd-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000031',
   'Y-D0001', 'Kepak', 12, 'tent', 'Navoiy', 'Samarqand', 'Zavod ombori', 'Samarqand, ulgurji baza',
   NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days 4 hours', '+998901110031', 'awarded',
   NOW() - INTERVAL '3 days 8 hours', NOW() - INTERVAL '3 days')
ON CONFLICT (id) DO NOTHING;
INSERT INTO cargo_request_targets (request_id, carrier_company_id) VALUES
  ('dddddddd-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001'),
  ('dddddddd-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000002')
ON CONFLICT DO NOTHING;
INSERT INTO cargo_offers (id, request_id, carrier_company_id, created_by, price_base, price_loading, price_docs, price_total,
                          ready_at, vehicle_note, status, created_at, updated_at) VALUES
  ('eeeeeeee-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001',
   'aaaaaaaa-0000-0000-0000-000000000003', 2950000, 200000, 50000, 3200000, NOW() - INTERVAL '3 days 1 hour', 'Fura, tent, 20 t',
   'accepted', NOW() - INTERVAL '3 days 6 hours', NOW() - INTERVAL '3 days 5 hours'),
  ('eeeeeeee-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000002',
   'aaaaaaaa-0000-0000-0000-000000000004', 3200000, 200000, 50000, 3450000, NOW() - INTERVAL '3 days', NULL,
   'rejected', NOW() - INTERVAL '3 days 6 hours', NOW() - INTERVAL '3 days 5 hours')
ON CONFLICT (id) DO NOTHING;
INSERT INTO orders (id, company_id, order_no, cargo_name, cargo_weight, car_type_needed, from_city, to_city, from_address, to_address,
                    customer_name, customer_phone, customer_company, price, pickup_date, notes, status, cargo_request_id,
                    created_at, updated_at) VALUES
  ('ffffffff-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'KRV-D00001', 'Kepak', 12, 'tent',
   'Navoiy', 'Samarqand', 'Zavod ombori', 'Samarqand, ulgurji baza', 'Dilnoza Rahimova (logistika bo''limi)', '+998901110031',
   'Navoiy Un Zavodi', 3200000, NOW() - INTERVAL '3 days', 'Yuk so''rovi Y-D0001 (Karvandor orqali tanlangan taklif)',
   'delivered', 'dddddddd-0000-0000-0000-000000000001', NOW() - INTERVAL '3 days 5 hours', NOW() - INTERVAL '2 days 18 hours')
ON CONFLICT (id) DO NOTHING;
UPDATE cargo_requests SET accepted_offer_id = 'eeeeeeee-0000-0000-0000-000000000001', order_id = 'ffffffff-0000-0000-0000-000000000001'
 WHERE id = 'dddddddd-0000-0000-0000-000000000001' AND order_id IS NULL;

-- 2) Ochiq: Navoiy → Samarqand, ikkala hamkordan taklif bor
INSERT INTO cargo_requests (id, company_id, created_by, request_no, cargo_name, cargo_weight, car_type_needed,
                            from_city, to_city, from_address, to_address, pickup_date, offer_deadline, contact_phone,
                            notes, status, created_at, updated_at) VALUES
  ('dddddddd-0000-0000-0000-000000000002', '22222222-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000031',
   'Y-D0002', 'Kepak', 12, 'tent', 'Navoiy', 'Samarqand', 'Zavod ombori', 'Samarqand, Siyob bozori yonidagi ombor',
   date_trunc('day', NOW()) + INTERVAL '2 days 8 hours', NOW() + INTERVAL '1 day', '+998901110031',
   'Qoplar palletda, yuklash 1 soat', 'open', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '2 hours')
ON CONFLICT (id) DO NOTHING;
INSERT INTO cargo_request_targets (request_id, carrier_company_id) VALUES
  ('dddddddd-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000001'),
  ('dddddddd-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000002')
ON CONFLICT DO NOTHING;
INSERT INTO cargo_offers (id, request_id, carrier_company_id, created_by, price_base, price_loading, price_docs, price_total,
                          ready_at, vehicle_note, note, status, created_at, updated_at) VALUES
  ('eeeeeeee-0000-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000002',
   'aaaaaaaa-0000-0000-0000-000000000004', 2800000, 200000, 50000, 3050000, date_trunc('day', NOW()) + INTERVAL '2 days 7 hours 30 minutes',
   'Volvo FH, tent, 20 t', NULL, 'active', NOW() - INTERVAL '90 minutes', NOW() - INTERVAL '90 minutes'),
  ('eeeeeeee-0000-0000-0000-000000000004', 'dddddddd-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000001',
   'aaaaaaaa-0000-0000-0000-000000000003', 3050000, 200000, 50000, 3300000, date_trunc('day', NOW()) + INTERVAL '2 days 6 hours 45 minutes',
   'Fura, tent', 'Haydovchi tajribali, yo''lni biladi', 'active', NOW() - INTERVAL '1 hour', NOW() - INTERVAL '1 hour')
ON CONFLICT (id) DO NOTHING;
