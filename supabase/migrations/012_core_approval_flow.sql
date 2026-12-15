-- ============================================================
-- KARVANDOR — Migration 012: haydovchi va transportni tasdiqlash oqimi (D-019, TASK-028)
-- va TASK-021 xavfsizlik shartlari (SEC-R21-01, SEC-R21-02, SEC-R21-04).
--
-- D-019 (asoschi qarori):
--  1. Haydovchi va transportni faqat rahbar (director) tasdiqlaydi yoki tasdiqni bekor qiladi.
--     Dispetcher qo'sha oladi, lekin tasdiqlay olmaydi.
--  2. Dispetcher qo'shgani "tasdiq kutilmoqda" (drivers.is_pending = true, vehicles.is_approved = false)
--     holatida yaratiladi va tasdiqlanmaguncha buyurtmaga biriktirilmaydi (011). Rahbar qo'shgani darhol
--     tasdiqlangan — alohida audit yozuvi bilan (core.driver.approve / core.vehicle.approve, data.source = 'create').
--  3. Transportga bog'langan haydovchidan boshqasini tanlash MVPda taqiqlanmaydi (bu yerda o'zgarmaydi).
--  4. users.is_verified o'zgarmaydi; haydovchi tasdig'i manbai — drivers.is_pending.
--
-- Bu migratsiyada:
--  * core_driver_approve / core_vehicle_approve — yangi (faqat director, faqat o'z korxonasi, audit,
--    idempotent: holat allaqachon so'ralgandek bo'lsa hech narsa yozilmaydi va audit yo'q).
--    Faol reysdagi (buyurtma 'loading'/'on_road') haydovchi/transportning tasdig'ini bekor qilish → SD409
--    (010 dagi core_staff_set_active va core_vehicle_save 'on_trip' qoidalariga mos).
--  * core_staff_save — dispetcher faqat yangi haydovchi qo'sha oladi (pending); rahbar qo'shgan haydovchi
--    darhol tasdiqlangan + audit. Superadmin qo'shgan haydovchi ham pending (D-003: korxonaning o'zi tasdiqlaydi).
--    Tahrirlash tasdiq bayrog'iga tegmaydi.
--  * core_vehicle_save — rahbar qo'shgani tasdiqlangan + audit, boshqalar (dispatcher, logcompany) — pending.
--    Tahrirlash is_approved ga tegmaydi. Tasdiqlanmagan haydovchini transportga bog'lab bo'lmaydi (SEC-R21-04).
--  * core_user_json — haydovchi obyektida is_pending (ro'yxatlar uchun; NULL → true, ya'ni tasdiqlanmagan).
--  * core_order_assign — 011 bilan bir xil, haydovchi/transport qatorlari FOR SHARE bilan o'qiladi (SEC-R21-02).
--  * core_order_status — 'loading' va 'on_road' ga o'tishda tasdiq qayta tekshiriladi (SEC-R21-01),
--    qatorlar FOR NO KEY UPDATE bilan qulflanadi (SEC-R21-02).
--  * sd_approve_vehicle (muzlatilgan SD moduli, 004) — imzo va javob o'zgarmaydi, faqat rahbar (D-019).
--
-- Imzolar 010/011/004 dagidek; SECURITY DEFINER yo'q (010 dagidek invoker, faqat service_role chaqiradi).
-- Faqat CREATE OR REPLACE va ruxsatlar: 001–011 qo'llangan bazaga ham, yangi bazaga ham xavfsiz, qayta qo'llash no-op.
-- ============================================================

-- ─────────────────────────────────────────────
-- Ro'yxatlar uchun: haydovchining tasdiq holati
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_user_json(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', u.id, 'telegram_id', u.telegram_id, 'telegram_username', u.telegram_username, 'full_name', u.full_name,
    'phone', u.phone, 'role', u.role, 'company_id', u.company_id, 'is_active', u.is_active, 'created_at', u.created_at,
    'driver', CASE WHEN d.id IS NOT NULL THEN jsonb_build_object(
      'id', d.id, 'status', d.status, 'is_pending', d.is_pending IS DISTINCT FROM false,
      'vehicle', (SELECT jsonb_build_object('id', v.id, 'plate_number', v.plate_number, 'type', v.type, 'model', v.model)
                  FROM vehicles v WHERE v.driver_id = d.id ORDER BY v.created_at LIMIT 1),
      'position', drv_last_position(d.id)) END)
  FROM users u LEFT JOIN drivers d ON d.user_id = u.id WHERE u.id = p_id
$$ LANGUAGE sql STABLE;

-- ─────────────────────────────────────────────
-- Tasdiqlash / tasdiqni bekor qilish (faqat rahbar)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_driver_approve(p_ctx JSONB, p_driver_id UUID, p_approved BOOLEAN) RETURNS JSONB AS $$
DECLARE c UUID; d drivers;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director']);
  IF p_approved IS NULL THEN PERFORM sd_err('SD400', 'approved true yoki false bo''lishi kerak'); END IF;
  c := sd_company(p_ctx);
  -- Qulf: bir vaqtdagi biriktirish (FOR SHARE) va reysni boshlash bilan ketma-ket bajariladi (SEC-R21-02)
  SELECT * INTO d FROM drivers WHERE id = p_driver_id AND company_id = c FOR NO KEY UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Haydovchi topilmadi'); END IF;
  -- Idempotent: holat allaqachon so'ralgandek — o'zgarish ham, audit ham yo'q
  IF d.is_pending IS NOT DISTINCT FROM (NOT p_approved) THEN RETURN core_user_json(d.user_id); END IF;
  IF NOT p_approved AND EXISTS (SELECT 1 FROM orders WHERE driver_id = d.id AND status IN ('loading','on_road')) THEN
    PERFORM sd_err('SD409', 'Haydovchi reysda: tasdiqni buyurtma tugagach bekor qiling');
  END IF;
  UPDATE drivers SET is_pending = NOT p_approved, updated_at = NOW() WHERE id = d.id;
  PERFORM write_audit(p_ctx, CASE WHEN p_approved THEN 'core.driver.approve' ELSE 'core.driver.revoke' END,
                      'driver', d.id, jsonb_build_object('user_id', d.user_id, 'is_pending', NOT p_approved));
  RETURN core_user_json(d.user_id);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION core_vehicle_approve(p_ctx JSONB, p_vehicle_id UUID, p_approved BOOLEAN) RETURNS JSONB AS $$
DECLARE c UUID; v vehicles;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director']);
  IF p_approved IS NULL THEN PERFORM sd_err('SD400', 'approved true yoki false bo''lishi kerak'); END IF;
  c := sd_company(p_ctx);
  SELECT * INTO v FROM vehicles WHERE id = p_vehicle_id AND company_id = c FOR NO KEY UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Transport topilmadi'); END IF;
  IF v.is_approved IS NOT DISTINCT FROM p_approved THEN RETURN core_vehicle_json(v.id); END IF;
  IF NOT p_approved AND EXISTS (SELECT 1 FROM orders WHERE vehicle_id = v.id AND status IN ('loading','on_road')) THEN
    PERFORM sd_err('SD409', 'Transport reysda: tasdiqni buyurtma tugagach bekor qiling');
  END IF;
  UPDATE vehicles SET is_approved = p_approved, updated_at = NOW() WHERE id = v.id;
  PERFORM write_audit(p_ctx, CASE WHEN p_approved THEN 'core.vehicle.approve' ELSE 'core.vehicle.revoke' END,
                      'vehicle', v.id, jsonb_build_object('plate_number', v.plate_number, 'is_approved', p_approved));
  RETURN core_vehicle_json(v.id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Xodimlar: dispetcher faqat yangi haydovchi qo'shadi (pending); rahbar qo'shgani tasdiqlangan
-- ─────────────────────────────────────────────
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
  v_drv UUID;
  v_new_drv BOOLEAN := false;
  allowed TEXT[];
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher','superadmin']);
  c := core_scope(p_ctx, p_company);
  IF me = 'dispatcher' AND p_id IS NOT NULL THEN
    PERFORM sd_err('SD403', 'Dispetcher faqat yangi haydovchi qo''sha oladi');
  END IF;
  allowed := CASE WHEN me = 'superadmin' THEN ARRAY['director','dispatcher','driver','logcompany']
                  WHEN me = 'dispatcher' THEN ARRAY['driver']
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

  -- Haydovchi profili (bo'lmasa yaratiladi; o'chirilmaydi). Faqat rahbar qo'shgani darhol tasdiqlangan (D-019).
  -- Mavjud profilning tasdiq holatiga tahrirlash tegmaydi.
  IF (SELECT role FROM users WHERE id = v_id) = 'driver' THEN
    INSERT INTO drivers(user_id, company_id, is_pending, status) VALUES (v_id, c, me <> 'director', 'offline')
    ON CONFLICT (user_id) DO NOTHING
    RETURNING id INTO v_drv;
    IF v_drv IS NULL THEN
      UPDATE drivers SET company_id = c WHERE user_id = v_id;
    ELSE
      v_new_drv := true;
    END IF;
  END IF;

  PERFORM write_audit(p_ctx || jsonb_build_object('company_id', c),
                      CASE WHEN p_id IS NULL THEN 'core.staff.create' ELSE 'core.staff.update' END, 'user', v_id, p_data);
  IF v_new_drv AND me = 'director' THEN
    PERFORM write_audit(p_ctx || jsonb_build_object('company_id', c), 'core.driver.approve', 'driver', v_drv,
                        jsonb_build_object('user_id', v_id, 'is_pending', false, 'source', 'create'));
  END IF;
  RETURN core_user_json(v_id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Transport: rahbar qo'shgani tasdiqlangan, boshqalar qo'shgani pending; tasdiqlanmagan haydovchi bog'lanmaydi
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_vehicle_save(p_ctx JSONB, p_id UUID, p_data JSONB) RETURNS JSONB AS $$
DECLARE
  c UUID;
  old vehicles;
  d drivers;
  v_plate TEXT := upper(mp_text(p_data->>'plate_number', 'Davlat raqami', 20, p_id IS NULL));
  v_type TEXT := NULLIF(p_data->>'type', '');
  v_status TEXT := NULLIF(p_data->>'status', '');
  v_driver UUID;
  v_id UUID := p_id;
  v_approved BOOLEAN := (p_ctx->>'role') IS NOT DISTINCT FROM 'director';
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
    SELECT dr.* INTO d FROM drivers dr JOIN users u ON u.id = dr.user_id
     WHERE dr.id = v_driver AND dr.company_id = c AND u.is_active FOR SHARE OF dr;
    IF NOT FOUND THEN PERFORM sd_err('SD404', 'Haydovchi korxonada topilmadi'); END IF;
    -- SEC-R21-04: tasdiqlanmagan haydovchi transportga bog'lanmaydi (SD/MP yo'llari transport haydovchisini ishlatadi)
    IF d.is_pending IS DISTINCT FROM false THEN
      PERFORM sd_err('SD409', 'Haydovchi tasdiqlanmagan: rahbar tasdiqlamaguncha transportga bog''lab bo''lmaydi');
    END IF;
    IF EXISTS (SELECT 1 FROM vehicles WHERE driver_id = v_driver AND id IS DISTINCT FROM p_id) THEN
      PERFORM sd_err('SD409', 'Bu haydovchi boshqa transportga biriktirilgan');
    END IF;
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO vehicles(company_id, plate_number, type, model, year, capacity_tons, volume_m3, status, driver_id, is_approved)
    VALUES (c, v_plate, v_type, mp_text(p_data->>'model', 'Model', 60),
            core_num(p_data->>'year', 'Yil', 1970)::INT, core_num(p_data->>'capacity_tons', 'Sig''im (t)', 0),
            core_num(p_data->>'volume_m3', 'Hajm (m3)', 0), COALESCE(v_status, 'available'), v_driver, v_approved)
    RETURNING id INTO v_id;
  ELSE
    SELECT * INTO old FROM vehicles WHERE id = p_id AND company_id = c;
    IF NOT FOUND THEN PERFORM sd_err('SD404', 'Transport topilmadi'); END IF;
    IF old.status = 'on_trip' AND (v_status IS NOT NULL OR p_data ? 'driver_id') THEN
      PERFORM sd_err('SD409', 'Transport reysda: holati va haydovchisi buyurtma tugagach o''zgaradi');
    END IF;
    -- is_approved bu yerda hech qachon o'zgarmaydi (faqat core_vehicle_approve)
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
  IF p_id IS NULL AND v_approved THEN
    PERFORM write_audit(p_ctx, 'core.vehicle.approve', 'vehicle', v_id,
                        jsonb_build_object('plate_number', v_plate, 'is_approved', true, 'source', 'create'));
  END IF;
  RETURN core_vehicle_json(v_id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Biriktirish: 011 bilan bir xil + qatorlar FOR SHARE (SEC-R21-02)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_order_assign(p_ctx JSONB, p_id UUID, p_driver UUID, p_vehicle UUID) RETURNS JSONB AS $$
DECLARE o orders; c UUID; v vehicles; d drivers;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher']);
  o := core_order_of(p_ctx, p_id);
  c := o.company_id;
  IF o.status <> 'pending' THEN PERFORM sd_err('SD409', 'Faqat yangi (pending) buyurtmaga biriktiriladi'); END IF;
  SELECT dr.* INTO d FROM drivers dr JOIN users u ON u.id = dr.user_id
   WHERE dr.id = p_driver AND dr.company_id = c AND u.is_active FOR SHARE OF dr;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Haydovchi korxonada topilmadi'); END IF;
  IF d.is_pending IS DISTINCT FROM false THEN
    PERFORM sd_err('SD409', 'Haydovchi tasdiqlanmagan: korxonangiz tasdiqlamaguncha buyurtmaga biriktirib bo''lmaydi');
  END IF;
  SELECT * INTO v FROM vehicles WHERE id = p_vehicle AND company_id = c FOR SHARE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Transport korxonada topilmadi'); END IF;
  IF v.is_approved IS DISTINCT FROM true THEN
    PERFORM sd_err('SD409', format('%s transporti tasdiqlanmagan: korxonangiz tasdiqlamaguncha buyurtmaga biriktirib bo''lmaydi', v.plate_number));
  END IF;
  IF v.status IN ('maintenance','inactive') THEN PERFORM sd_err('SD409', 'Transport ta''mirda yoki faol emas'); END IF;
  IF EXISTS (SELECT 1 FROM orders WHERE id <> p_id AND status IN ('loading','on_road') AND (vehicle_id = p_vehicle OR driver_id = p_driver)) THEN
    PERFORM sd_err('SD409', 'Haydovchi yoki transport boshqa faol buyurtmada');
  END IF;
  UPDATE orders SET driver_id = p_driver, vehicle_id = p_vehicle, updated_at = NOW() WHERE id = p_id;
  PERFORM write_audit(p_ctx, 'core.order.assign', 'order', p_id, jsonb_build_object('driver_id', p_driver, 'vehicle_id', p_vehicle));
  RETURN core_order_json(p_id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Holat o'tishi: reysni boshlash (loading) va davom ettirish (on_road) da tasdiq qayta tekshiriladi (SEC-R21-01)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION core_order_status(p_ctx JSONB, p_id UUID, p_status TEXT, p_note TEXT DEFAULT NULL) RETURNS JSONB AS $$
DECLARE o orders; me TEXT := p_ctx->>'role'; v_note TEXT := mp_text(p_note, 'Izoh', 500); d drivers; v vehicles;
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
  -- Reys boshlanadi yoki davom etadi: haydovchi va transport hozir ham tasdiqlangan bo'lsin.
  -- Qulf (haydovchi → transport tartibida, biriktirish bilan bir xil) tasdiqni bekor qilish bilan poygani yopadi.
  IF p_status IN ('loading','on_road') THEN
    IF o.driver_id IS NOT NULL THEN
      SELECT * INTO d FROM drivers WHERE id = o.driver_id FOR NO KEY UPDATE;
      IF d.is_pending IS DISTINCT FROM false THEN
        PERFORM sd_err('SD409', 'Haydovchi tasdiqlanmagan: korxonangiz tasdiqlamaguncha reysni boshlab bo''lmaydi');
      END IF;
    END IF;
    IF o.vehicle_id IS NOT NULL THEN
      SELECT * INTO v FROM vehicles WHERE id = o.vehicle_id FOR NO KEY UPDATE;
      IF v.is_approved IS DISTINCT FROM true THEN
        PERFORM sd_err('SD409', format('%s transporti tasdiqlanmagan: korxonangiz tasdiqlamaguncha reysni boshlab bo''lmaydi', v.plate_number));
      END IF;
    END IF;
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
-- Smart Distribution (muzlatilgan, D-010): transportni faqat rahbar tasdiqlaydi (D-019).
-- 004 dagi funksiyadan yagona farq — rol tekshiruvi; imzo, xato matni, audit va javob o'zgarmaydi.
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION sd_approve_vehicle(p_ctx JSONB, p_vehicle_id UUID, p_approved BOOLEAN) RETURNS JSONB AS $$
DECLARE v vehicles;
BEGIN
  IF (p_ctx->>'role') IS DISTINCT FROM 'director' THEN
    PERFORM sd_err('SD403', 'Bu amal uchun ruxsat yo''q');
  END IF;
  UPDATE vehicles SET is_approved = p_approved
  WHERE id = p_vehicle_id AND company_id = sd_company(p_ctx) RETURNING * INTO v;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Transport topilmadi'); END IF;
  PERFORM write_audit(p_ctx, CASE WHEN p_approved THEN 'sd.vehicle.approve' ELSE 'sd.vehicle.unapprove' END,
                      'vehicle', v.id, jsonb_build_object('plate_number', v.plate_number));
  RETURN sd_vehicle_json(v.id);
END $$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- Ruxsatlar 010/004 dagidek: faqat backend (service_role)
-- ─────────────────────────────────────────────
DO $$
DECLARE s TEXT;
BEGIN
  FOREACH s IN ARRAY ARRAY[
    'core_user_json(uuid)',
    'core_driver_approve(jsonb,uuid,boolean)',
    'core_vehicle_approve(jsonb,uuid,boolean)',
    'core_staff_save(jsonb,uuid,jsonb,uuid)',
    'core_vehicle_save(jsonb,uuid,jsonb)',
    'core_order_assign(jsonb,uuid,uuid,uuid)',
    'core_order_status(jsonb,uuid,text,text)',
    'sd_approve_vehicle(jsonb,uuid,boolean)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', s);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', s);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', s);
  END LOOP;
END $$;
