-- ============================================================
-- KARVANDOR — Migration 010: Asosiy API (korxona, xodimlar, transport, buyurtmalar)
--
-- Eski Express routerlar (/api/companies, /api/users, /api/vehicles, /api/orders) faqat Supabase
-- bilan ishlaydi. Rol ilovalari (rahbar, dispetcher, superadmin, logistika) uchun shu qoidalar
-- Postgres funksiyalariga ko'chirildi: lokal (PGlite), server Postgres va Supabase'da bir xil ishlaydi.
--
-- Yondashuv Smart Distribution bilan bir xil:
--  p_ctx = {"company_id", "user_id", "role"} faqat JWT'dan; xatolar SD400/403/404/409; har o'zgarish audit_logs ga.
-- Hech narsa o'chirilmaydi: xodim faolsizlantiriladi, buyurtma bekor qilinadi.
-- ============================================================

-- ─────────────────────────────────────────────
-- Sxema qo'shimchalari (faqat qo'shish)
-- ─────────────────────────────────────────────
CREATE SEQUENCE IF NOT EXISTS core_order_seq;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_no TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancel_reason TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_order_no ON orders(order_no) WHERE order_no IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_idem ON orders(company_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

-- ─────────────────────────────────────────────
-- Yordamchilar
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_require(p_ctx JSONB, p_roles TEXT[]) RETURNS VOID AS $$
BEGIN
  IF NOT (COALESCE(p_ctx->>'role', '') = ANY (p_roles)) THEN
    PERFORM sd_err('SD403', 'Bu amal uchun ruxsat yo''q');
  END IF;
END $$ LANGUAGE plpgsql;

-- Qaysi korxona ustida ishlanadi: superadmin istalganini tanlaydi, qolganlar faqat o'zinikini
CREATE OR REPLACE FUNCTION core_scope(p_ctx JSONB, p_company UUID) RETURNS UUID AS $$
BEGIN
  IF p_ctx->>'role' = 'superadmin' THEN
    IF p_company IS NULL THEN PERFORM sd_err('SD400', 'Korxona tanlanmagan (company_id)'); END IF;
    IF NOT EXISTS (SELECT 1 FROM companies WHERE id = p_company) THEN PERFORM sd_err('SD404', 'Korxona topilmadi'); END IF;
    RETURN p_company;
  END IF;
  RETURN sd_company(p_ctx);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION core_num(p_val TEXT, p_field TEXT, p_min NUMERIC DEFAULT 0) RETURNS NUMERIC AS $$
DECLARE v NUMERIC;
BEGIN
  IF p_val IS NULL OR trim(p_val) = '' THEN RETURN NULL; END IF;
  IF trim(p_val) !~ '^-?\d{1,12}(\.\d{1,3})?$' THEN PERFORM sd_err('SD400', format('%s son bo''lishi kerak', p_field)); END IF;
  v := trim(p_val)::NUMERIC;
  IF v < p_min THEN PERFORM sd_err('SD400', format('%s %s dan kam bo''lmasin', p_field, p_min)); END IF;
  RETURN v;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION core_user_json(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', u.id, 'telegram_id', u.telegram_id, 'telegram_username', u.telegram_username, 'full_name', u.full_name,
    'phone', u.phone, 'role', u.role, 'company_id', u.company_id, 'is_active', u.is_active, 'created_at', u.created_at,
    'driver', CASE WHEN d.id IS NOT NULL THEN jsonb_build_object(
      'id', d.id, 'status', d.status,
      'vehicle', (SELECT jsonb_build_object('id', v.id, 'plate_number', v.plate_number, 'type', v.type, 'model', v.model)
                  FROM vehicles v WHERE v.driver_id = d.id ORDER BY v.created_at LIMIT 1),
      'position', drv_last_position(d.id)) END)
  FROM users u LEFT JOIN drivers d ON d.user_id = u.id WHERE u.id = p_id
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION core_vehicle_json(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', v.id, 'company_id', v.company_id, 'plate_number', v.plate_number, 'type', v.type, 'model', v.model,
    'year', v.year, 'capacity_tons', v.capacity_tons, 'volume_m3', v.volume_m3, 'status', v.status,
    'is_approved', v.is_approved, 'driver_id', v.driver_id, 'driver_name', u.full_name,
    'photos', (SELECT COUNT(*) FROM drv_vehicle_photos p WHERE p.vehicle_id = v.id),
    'active_order', (SELECT jsonb_build_object('id', o.id, 'order_no', o.order_no, 'status', o.status)
                     FROM orders o WHERE o.vehicle_id = v.id AND o.status IN ('loading','on_road') LIMIT 1))
  FROM vehicles v LEFT JOIN drivers d ON d.id = v.driver_id LEFT JOIN users u ON u.id = d.user_id WHERE v.id = p_id
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION core_order_json(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', o.id, 'order_no', o.order_no, 'company_id', o.company_id, 'status', o.status,
    'cargo_name', o.cargo_name, 'cargo_weight', o.cargo_weight, 'car_type_needed', o.car_type_needed,
    'from_city', o.from_city, 'to_city', o.to_city, 'from_address', o.from_address, 'to_address', o.to_address,
    'customer_name', o.customer_name, 'customer_phone', o.customer_phone, 'customer_company', o.customer_company,
    'price', o.price, 'currency', o.currency, 'pickup_date', o.pickup_date, 'delivery_date', o.delivery_date,
    'notes', o.notes, 'cancel_reason', o.cancel_reason, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'driver', CASE WHEN o.driver_id IS NOT NULL THEN jsonb_build_object('id', d.id, 'name', du.full_name, 'phone', du.phone) END,
    'vehicle', CASE WHEN o.vehicle_id IS NOT NULL THEN jsonb_build_object('id', v.id, 'plate_number', v.plate_number, 'type', v.type) END)
  FROM orders o
  LEFT JOIN drivers d ON d.id = o.driver_id LEFT JOIN users du ON du.id = d.user_id
  LEFT JOIN vehicles v ON v.id = o.vehicle_id
  WHERE o.id = p_id
$$ LANGUAGE sql STABLE;

-- ─────────────────────────────────────────────
-- Men kimman (har qanday rol)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_me(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE u JSONB := core_user_json(sd_user(p_ctx));
BEGIN
  IF u IS NULL THEN PERFORM sd_err('SD404', 'Foydalanuvchi topilmadi'); END IF;
  RETURN u || jsonb_build_object('company', (SELECT jsonb_build_object('id', c.id, 'name', c.name, 'company_type', c.company_type)
                                              FROM companies c WHERE c.id = (u->>'company_id')::UUID));
END $$ LANGUAGE plpgsql STABLE;

-- ─────────────────────────────────────────────
-- Superadmin: korxonalar
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_companies_admin(p_ctx JSONB) RETURNS JSONB AS $$
BEGIN
  PERFORM core_require(p_ctx, ARRAY['superadmin']);
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'company_type', c.company_type, 'is_active', c.is_active, 'created_at', c.created_at,
      'users', (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id AND u.is_active),
      'vehicles', (SELECT COUNT(*) FROM vehicles v WHERE v.company_id = c.id),
      'active_orders', (SELECT COUNT(*) FROM orders o WHERE o.company_id = c.id AND o.status IN ('pending','loading','on_road')))
    ORDER BY c.name) FROM companies c), '[]');
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION core_company_save(p_ctx JSONB, p_id UUID, p_data JSONB) RETURNS JSONB AS $$
DECLARE
  v_name TEXT := mp_text(p_data->>'name', 'Korxona nomi', 120, p_id IS NULL);
  v_type TEXT := NULLIF(p_data->>'company_type', '');
  v_active BOOLEAN := CASE WHEN p_data ? 'is_active' THEN (p_data->>'is_active')::BOOLEAN END;
  v_id UUID := p_id;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['superadmin']);
  IF v_type IS NOT NULL AND v_type NOT IN ('carrier','manufacturer') THEN PERFORM sd_err('SD400', 'Korxona turi: carrier yoki manufacturer'); END IF;
  IF v_name IS NOT NULL AND EXISTS (SELECT 1 FROM companies WHERE lower(name) = lower(v_name) AND id IS DISTINCT FROM p_id) THEN
    PERFORM sd_err('SD409', 'Bu nomdagi korxona bor');
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO companies(name, company_type) VALUES (v_name, COALESCE(v_type, 'carrier')) RETURNING id INTO v_id;
  ELSE
    UPDATE companies SET name = COALESCE(v_name, name), company_type = COALESCE(v_type, company_type),
           is_active = COALESCE(v_active, is_active), updated_at = NOW() WHERE id = p_id;
    IF NOT FOUND THEN PERFORM sd_err('SD404', 'Korxona topilmadi'); END IF;
  END IF;
  PERFORM write_audit(p_ctx, CASE WHEN p_id IS NULL THEN 'core.company.create' ELSE 'core.company.update' END,
                      'company', v_id, p_data);
  RETURN (SELECT jsonb_build_object('id', c.id, 'name', c.name, 'company_type', c.company_type, 'is_active', c.is_active)
          FROM companies c WHERE c.id = v_id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Xodimlar (users + drivers)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_staff_list(p_ctx JSONB, p_company UUID DEFAULT NULL) RETURNS JSONB AS $$
DECLARE c UUID;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher','logcompany','superadmin']);
  c := core_scope(p_ctx, p_company);
  RETURN COALESCE((SELECT jsonb_agg(core_user_json(u.id) ORDER BY u.is_active DESC, u.role, u.full_name)
                   FROM users u WHERE u.company_id = c), '[]');
END $$ LANGUAGE plpgsql STABLE;

-- Rahbar o'z korxonasiga dispetcher, haydovchi, logistika xodimini qo'shadi; superadmin rahbarni ham.
CREATE OR REPLACE FUNCTION core_staff_save(p_ctx JSONB, p_id UUID, p_data JSONB, p_company UUID DEFAULT NULL) RETURNS JSONB AS $$
DECLARE
  c UUID;
  me TEXT := p_ctx->>'role';
  old users;
  v_role TEXT := NULLIF(p_data->>'role', '');
  v_name TEXT := mp_text(p_data->>'full_name', 'F.I.Sh.', 120, p_id IS NULL);
  v_phone TEXT := mp_text(p_data->>'phone', 'Telefon', 30);
  v_tg BIGINT;
  v_id UUID := p_id;
  allowed TEXT[];
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','superadmin']);
  c := core_scope(p_ctx, p_company);
  allowed := CASE WHEN me = 'superadmin' THEN ARRAY['director','dispatcher','driver','logcompany']
                  ELSE ARRAY['dispatcher','driver','logcompany'] END;
  IF v_role IS NOT NULL AND NOT v_role = ANY (allowed) THEN
    PERFORM sd_err('SD403', format('Bu rolni berishga ruxsat yo''q: %s', v_role));
  END IF;
  IF p_data ? 'telegram_id' THEN
    IF COALESCE(p_data->>'telegram_id', '') !~ '^\d{3,15}$' THEN PERFORM sd_err('SD400', 'Telegram ID raqam bo''lishi kerak'); END IF;
    v_tg := (p_data->>'telegram_id')::BIGINT;
  END IF;

  IF p_id IS NULL THEN
    IF v_tg IS NULL THEN PERFORM sd_err('SD400', 'Telegram ID kiritilishi shart'); END IF;
    IF v_role IS NULL THEN PERFORM sd_err('SD400', 'Rol tanlanmagan'); END IF;
    IF EXISTS (SELECT 1 FROM users WHERE telegram_id = v_tg) THEN PERFORM sd_err('SD409', 'Bu Telegram ID bilan foydalanuvchi bor'); END IF;
    INSERT INTO users(telegram_id, full_name, phone, role, company_id, is_verified)
    VALUES (v_tg, v_name, v_phone, v_role, c, true) RETURNING id INTO v_id;
  ELSE
    SELECT * INTO old FROM users WHERE id = p_id AND company_id = c;
    IF NOT FOUND THEN PERFORM sd_err('SD404', 'Xodim topilmadi'); END IF;
    IF NOT old.role = ANY (allowed) THEN PERFORM sd_err('SD403', 'Bu xodimni o''zgartirishga ruxsat yo''q'); END IF;
    IF v_tg IS NOT NULL AND EXISTS (SELECT 1 FROM users WHERE telegram_id = v_tg AND id <> p_id) THEN
      PERFORM sd_err('SD409', 'Bu Telegram ID bilan foydalanuvchi bor');
    END IF;
    IF old.role = 'driver' AND v_role IS NOT NULL AND v_role <> 'driver'
       AND EXISTS (SELECT 1 FROM orders o JOIN drivers d ON d.id = o.driver_id
                   WHERE d.user_id = p_id AND o.status IN ('loading','on_road')) THEN
      PERFORM sd_err('SD409', 'Haydovchining faol buyurtmasi bor, rolini hozir o''zgartirib bo''lmaydi');
    END IF;
    UPDATE users SET full_name = COALESCE(v_name, full_name), phone = CASE WHEN p_data ? 'phone' THEN v_phone ELSE phone END,
           role = COALESCE(v_role, role), telegram_id = COALESCE(v_tg, telegram_id), updated_at = NOW()
     WHERE id = p_id;
  END IF;

  -- Haydovchi profili (bo'lmasa yaratiladi; o'chirilmaydi)
  IF (SELECT role FROM users WHERE id = v_id) = 'driver' THEN
    INSERT INTO drivers(user_id, company_id, is_pending, status) VALUES (v_id, c, false, 'offline')
    ON CONFLICT (user_id) DO UPDATE SET company_id = EXCLUDED.company_id;
  END IF;

  PERFORM write_audit(p_ctx || jsonb_build_object('company_id', c),
                      CASE WHEN p_id IS NULL THEN 'core.staff.create' ELSE 'core.staff.update' END, 'user', v_id, p_data);
  RETURN core_user_json(v_id);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION core_staff_set_active(p_ctx JSONB, p_id UUID, p_active BOOLEAN, p_company UUID DEFAULT NULL) RETURNS JSONB AS $$
DECLARE c UUID; old users;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','superadmin']);
  c := core_scope(p_ctx, p_company);
  IF p_id = sd_user(p_ctx) THEN PERFORM sd_err('SD409', 'O''zingizni faolsizlantira olmaysiz'); END IF;
  SELECT * INTO old FROM users WHERE id = p_id AND company_id = c;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Xodim topilmadi'); END IF;
  IF old.role = 'director' AND p_ctx->>'role' <> 'superadmin' THEN PERFORM sd_err('SD403', 'Rahbarni faqat superadmin o''zgartiradi'); END IF;
  IF NOT p_active AND EXISTS (SELECT 1 FROM orders o JOIN drivers d ON d.id = o.driver_id
                              WHERE d.user_id = p_id AND o.status IN ('loading','on_road')) THEN
    PERFORM sd_err('SD409', 'Haydovchining faol buyurtmasi bor');
  END IF;
  UPDATE users SET is_active = p_active, updated_at = NOW() WHERE id = p_id;
  PERFORM write_audit(p_ctx || jsonb_build_object('company_id', c), 'core.staff.active', 'user', p_id, jsonb_build_object('is_active', p_active));
  RETURN core_user_json(p_id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Transport
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_vehicles_list(p_ctx JSONB, p_company UUID DEFAULT NULL) RETURNS JSONB AS $$
DECLARE c UUID;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher','logcompany','superadmin']);
  c := core_scope(p_ctx, p_company);
  RETURN COALESCE((SELECT jsonb_agg(core_vehicle_json(v.id) ORDER BY v.plate_number) FROM vehicles v WHERE v.company_id = c), '[]');
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION core_vehicle_save(p_ctx JSONB, p_id UUID, p_data JSONB) RETURNS JSONB AS $$
DECLARE
  c UUID;
  old vehicles;
  v_plate TEXT := upper(mp_text(p_data->>'plate_number', 'Davlat raqami', 20, p_id IS NULL));
  v_type TEXT := NULLIF(p_data->>'type', '');
  v_status TEXT := NULLIF(p_data->>'status', '');
  v_driver UUID;
  v_id UUID := p_id;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher','logcompany']);
  c := sd_company(p_ctx);
  IF v_type IS NOT NULL AND v_type NOT IN ('fura','yuk','termo','tir','van','container') THEN PERFORM sd_err('SD400', 'Transport turi noto''g''ri'); END IF;
  IF p_id IS NULL AND v_type IS NULL THEN PERFORM sd_err('SD400', 'Transport turi tanlanmagan'); END IF;
  IF v_status IS NOT NULL AND v_status NOT IN ('available','maintenance','inactive') THEN
    PERFORM sd_err('SD400', 'Holat: available, maintenance yoki inactive (reysdagi holat buyurtmadan o''zgaradi)');
  END IF;
  IF v_plate IS NOT NULL AND EXISTS (SELECT 1 FROM vehicles WHERE company_id = c AND upper(plate_number) = v_plate AND id IS DISTINCT FROM p_id) THEN
    PERFORM sd_err('SD409', 'Bu raqamli transport korxonada bor');
  END IF;
  IF p_data ? 'driver_id' AND NULLIF(p_data->>'driver_id', '') IS NOT NULL THEN
    v_driver := (p_data->>'driver_id')::UUID;
    IF NOT EXISTS (SELECT 1 FROM drivers d JOIN users u ON u.id = d.user_id
                   WHERE d.id = v_driver AND d.company_id = c AND u.is_active) THEN
      PERFORM sd_err('SD404', 'Haydovchi korxonada topilmadi');
    END IF;
    IF EXISTS (SELECT 1 FROM vehicles WHERE driver_id = v_driver AND id IS DISTINCT FROM p_id) THEN
      PERFORM sd_err('SD409', 'Bu haydovchi boshqa transportga biriktirilgan');
    END IF;
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO vehicles(company_id, plate_number, type, model, year, capacity_tons, volume_m3, status, driver_id, is_approved)
    VALUES (c, v_plate, v_type, mp_text(p_data->>'model', 'Model', 60),
            core_num(p_data->>'year', 'Yil', 1970)::INT, core_num(p_data->>'capacity_tons', 'Sig''im (t)', 0),
            core_num(p_data->>'volume_m3', 'Hajm (m3)', 0), COALESCE(v_status, 'available'), v_driver, true)
    RETURNING id INTO v_id;
  ELSE
    SELECT * INTO old FROM vehicles WHERE id = p_id AND company_id = c;
    IF NOT FOUND THEN PERFORM sd_err('SD404', 'Transport topilmadi'); END IF;
    IF old.status = 'on_trip' AND (v_status IS NOT NULL OR p_data ? 'driver_id') THEN
      PERFORM sd_err('SD409', 'Transport reysda: holati va haydovchisi buyurtma tugagach o''zgaradi');
    END IF;
    UPDATE vehicles SET
      plate_number = COALESCE(v_plate, plate_number), type = COALESCE(v_type, type),
      model = CASE WHEN p_data ? 'model' THEN mp_text(p_data->>'model', 'Model', 60) ELSE model END,
      year = CASE WHEN p_data ? 'year' THEN core_num(p_data->>'year', 'Yil', 1970)::INT ELSE year END,
      capacity_tons = CASE WHEN p_data ? 'capacity_tons' THEN core_num(p_data->>'capacity_tons', 'Sig''im (t)', 0) ELSE capacity_tons END,
      volume_m3 = CASE WHEN p_data ? 'volume_m3' THEN core_num(p_data->>'volume_m3', 'Hajm (m3)', 0) ELSE volume_m3 END,
      status = COALESCE(v_status, status),
      driver_id = CASE WHEN p_data ? 'driver_id' THEN v_driver ELSE driver_id END,
      updated_at = NOW()
    WHERE id = p_id;
  END IF;
  PERFORM write_audit(p_ctx, CASE WHEN p_id IS NULL THEN 'core.vehicle.create' ELSE 'core.vehicle.update' END, 'vehicle', v_id, p_data);
  RETURN core_vehicle_json(v_id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Buyurtmalar: pending → loading → on_road → delivered; tugamaganini bekor qilish (sabab bilan)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_orders_list(p_ctx JSONB, p_status TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE c UUID; me TEXT := p_ctx->>'role';
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher','driver']);
  c := sd_company(p_ctx);
  IF p_status IS NOT NULL AND p_status NOT IN ('pending','loading','on_road','delivered','cancelled','active') THEN
    PERFORM sd_err('SD400', 'Holat filtri noto''g''ri');
  END IF;
  RETURN COALESCE((SELECT jsonb_agg(core_order_json(o.id) ORDER BY o.created_at DESC)
    FROM orders o
    WHERE o.company_id = c
      AND (me <> 'driver' OR o.driver_id = (SELECT id FROM drivers WHERE user_id = sd_user(p_ctx)))
      AND (p_status IS NULL OR (p_status = 'active' AND o.status IN ('pending','loading','on_road')) OR o.status = p_status)
    LIMIT 500), '[]');
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION core_order_of(p_ctx JSONB, p_id UUID) RETURNS orders AS $$
DECLARE o orders;
BEGIN
  SELECT * INTO o FROM orders WHERE id = p_id AND company_id = sd_company(p_ctx);
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Buyurtma topilmadi'); END IF;
  IF p_ctx->>'role' = 'driver' AND o.driver_id IS DISTINCT FROM (SELECT id FROM drivers WHERE user_id = sd_user(p_ctx)) THEN
    PERFORM sd_err('SD404', 'Buyurtma topilmadi');
  END IF;
  RETURN o;
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION core_order_get(p_ctx JSONB, p_id UUID) RETURNS JSONB AS $$
DECLARE o orders;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher','driver']);
  o := core_order_of(p_ctx, p_id);
  RETURN core_order_json(o.id) || jsonb_build_object('history', COALESCE((
    SELECT jsonb_agg(jsonb_build_object('action', a.action, 'role', a.actor_role, 'data', a.data, 'at', a.created_at) ORDER BY a.id)
    FROM audit_logs a WHERE a.entity = 'order' AND a.entity_id = o.id), '[]'));
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION core_order_create(p_ctx JSONB, p_data JSONB, p_key TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE c UUID; v_id UUID; v_pickup TIMESTAMPTZ; v_delivery TIMESTAMPTZ;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher']);
  c := sd_company(p_ctx);
  IF p_key IS NOT NULL THEN
    SELECT id INTO v_id FROM orders WHERE company_id = c AND idempotency_key = p_key;
    IF FOUND THEN RETURN core_order_json(v_id); END IF;
  END IF;
  BEGIN
    v_pickup := NULLIF(p_data->>'pickup_date', '')::TIMESTAMPTZ;
    v_delivery := NULLIF(p_data->>'delivery_date', '')::TIMESTAMPTZ;
  EXCEPTION WHEN others THEN PERFORM sd_err('SD400', 'Sana noto''g''ri');
  END;
  IF v_pickup IS NOT NULL AND v_delivery IS NOT NULL AND v_delivery < v_pickup THEN
    PERFORM sd_err('SD400', 'Yetkazish sanasi yuklash sanasidan oldin bo''lmasin');
  END IF;
  INSERT INTO orders(company_id, dispatcher_id, order_no, cargo_name, cargo_weight, car_type_needed, from_city, to_city,
                     from_address, to_address, customer_name, customer_phone, customer_company, price,
                     pickup_date, delivery_date, notes, status, idempotency_key)
  VALUES (c, sd_user(p_ctx), 'KRV-' || lpad(nextval('core_order_seq')::TEXT, 6, '0'),
          mp_text(p_data->>'cargo_name', 'Yuk nomi', 200, true), core_num(p_data->>'cargo_weight', 'Og''irlik (t)', 0),
          mp_text(p_data->>'car_type_needed', 'Transport turi', 20),
          mp_text(p_data->>'from_city', 'Qayerdan', 100, true), mp_text(p_data->>'to_city', 'Qayerga', 100, true),
          mp_text(p_data->>'from_address', 'Yuklash manzili', 300), mp_text(p_data->>'to_address', 'Tushirish manzili', 300),
          mp_text(p_data->>'customer_name', 'Mijoz', 120), mp_text(p_data->>'customer_phone', 'Mijoz telefoni', 30),
          mp_text(p_data->>'customer_company', 'Mijoz korxonasi', 120), core_num(p_data->>'price', 'Narx', 0),
          v_pickup, v_delivery, mp_text(p_data->>'notes', 'Izoh', 1000), 'pending', p_key)
  RETURNING id INTO v_id;
  PERFORM write_audit(p_ctx, 'core.order.create', 'order', v_id, jsonb_build_object('to', 'pending'));
  RETURN core_order_json(v_id);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION core_order_assign(p_ctx JSONB, p_id UUID, p_driver UUID, p_vehicle UUID) RETURNS JSONB AS $$
DECLARE o orders; c UUID; v vehicles;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher']);
  o := core_order_of(p_ctx, p_id);
  c := o.company_id;
  IF o.status <> 'pending' THEN PERFORM sd_err('SD409', 'Faqat yangi (pending) buyurtmaga biriktiriladi'); END IF;
  IF NOT EXISTS (SELECT 1 FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.id = p_driver AND d.company_id = c AND u.is_active) THEN
    PERFORM sd_err('SD404', 'Haydovchi korxonada topilmadi');
  END IF;
  SELECT * INTO v FROM vehicles WHERE id = p_vehicle AND company_id = c;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Transport korxonada topilmadi'); END IF;
  IF v.status IN ('maintenance','inactive') THEN PERFORM sd_err('SD409', 'Transport ta''mirda yoki faol emas'); END IF;
  IF EXISTS (SELECT 1 FROM orders WHERE id <> p_id AND status IN ('loading','on_road') AND (vehicle_id = p_vehicle OR driver_id = p_driver)) THEN
    PERFORM sd_err('SD409', 'Haydovchi yoki transport boshqa faol buyurtmada');
  END IF;
  UPDATE orders SET driver_id = p_driver, vehicle_id = p_vehicle, updated_at = NOW() WHERE id = p_id;
  PERFORM write_audit(p_ctx, 'core.order.assign', 'order', p_id, jsonb_build_object('driver_id', p_driver, 'vehicle_id', p_vehicle));
  RETURN core_order_json(p_id);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION core_order_status(p_ctx JSONB, p_id UUID, p_status TEXT, p_note TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE o orders; me TEXT := p_ctx->>'role'; v_note TEXT := mp_text(p_note, 'Izoh', 500);
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher','driver']);
  o := core_order_of(p_ctx, p_id);
  IF NOT (
       (o.status = 'pending' AND p_status IN ('loading','cancelled'))
    OR (o.status = 'loading' AND p_status IN ('on_road','cancelled'))
    OR (o.status = 'on_road' AND p_status IN ('delivered','cancelled'))) THEN
    PERFORM sd_err('SD409', format('Holat o''tishi mumkin emas: %s → %s', o.status, COALESCE(p_status, '-')));
  END IF;
  IF me = 'driver' AND p_status NOT IN ('on_road','delivered') THEN
    PERFORM sd_err('SD403', 'Haydovchi faqat "yo''lda" va "yetkazildi" holatini belgilaydi');
  END IF;
  IF p_status = 'loading' AND (o.driver_id IS NULL OR o.vehicle_id IS NULL) THEN
    PERFORM sd_err('SD409', 'Avval haydovchi va transport biriktiring');
  END IF;
  IF p_status = 'loading' AND EXISTS (SELECT 1 FROM orders WHERE id <> p_id AND status IN ('loading','on_road')
                                      AND (vehicle_id = o.vehicle_id OR driver_id = o.driver_id)) THEN
    PERFORM sd_err('SD409', 'Haydovchi yoki transport boshqa faol buyurtmada');
  END IF;
  IF p_status = 'cancelled' AND v_note IS NULL THEN PERFORM sd_err('SD400', 'Bekor qilish sababi kiritilishi shart'); END IF;

  UPDATE orders SET status = p_status, updated_at = NOW(),
         cancel_reason = CASE WHEN p_status = 'cancelled' THEN v_note ELSE cancel_reason END
   WHERE id = p_id;

  -- Transport va haydovchi holati buyurtmaga ergashadi
  IF p_status = 'loading' THEN
    UPDATE vehicles SET status = 'on_trip', updated_at = NOW() WHERE id = o.vehicle_id;
    UPDATE drivers SET status = 'on_trip', updated_at = NOW() WHERE id = o.driver_id;
  ELSIF p_status IN ('delivered','cancelled') AND o.status IN ('loading','on_road') THEN
    UPDATE vehicles SET status = 'available', updated_at = NOW() WHERE id = o.vehicle_id AND status = 'on_trip';
    UPDATE drivers SET status = 'online', updated_at = NOW() WHERE id = o.driver_id AND status = 'on_trip';
  END IF;

  PERFORM write_audit(p_ctx, 'core.order.status', 'order', p_id,
                      jsonb_build_object('from', o.status, 'to', p_status) || CASE WHEN v_note IS NOT NULL THEN jsonb_build_object('note', v_note) ELSE '{}' END);
  RETURN core_order_json(p_id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Xavfsizlik: funksiyalarni faqat backend (service_role) chaqira oladi
-- ─────────────────────────────────────────────
DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname LIKE 'core\_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;
