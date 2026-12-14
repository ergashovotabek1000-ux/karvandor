-- ============================================================
-- KARVANDOR — Migration 011: buyurtmaga faqat tasdiqlangan transport va haydovchi biriktiriladi
-- (biznes qoidasi 3, D-003; TASK-021; audit TASK-005 ziddiyat #5)
--
-- core_order_assign (010) imzosi, rollari, xato kodlari, audit va qaytaradigan JSON o'zgarmaydi.
-- Faqat ikki tekshiruv qo'shiladi:
--  * haydovchi tasdiqlangan bo'lsin:  drivers.is_pending = false   → aks holda SD409
--  * transport tasdiqlangan bo'lsin:  vehicles.is_approved = true  → aks holda SD409
-- Mavjud tekshiruvlar avvalgidek: boshqa korxona / faol bo'lmagan foydalanuvchi → SD404,
-- transport 'maintenance'/'inactive' → SD409, band haydovchi/transport → SD409.
--
-- users.is_verified ataylab tekshirilmaydi: u hech qayerda ruxsat qarori uchun o'qilmaydi, eski
-- /api/drivers tasdiqlash oqimi faqat is_pending ni o'zgartiradi (is_verified=false qoladi) —
-- qo'shilsa, tasdiqlangan haydovchilar ham rad etilardi. Haydovchi tasdig'i bayrog'i — drivers.is_pending.
--
-- 010 qo'llangan bazaga ham, yangi bazaga ham xavfsiz: faqat CREATE OR REPLACE va ruxsatlarni qayta o'rnatish.
-- ============================================================

CREATE OR REPLACE FUNCTION core_order_assign(p_ctx JSONB, p_id UUID, p_driver UUID, p_vehicle UUID) RETURNS JSONB AS $$
DECLARE o orders; c UUID; v vehicles; d drivers;
BEGIN
  PERFORM core_require(p_ctx, ARRAY['director','dispatcher']);
  o := core_order_of(p_ctx, p_id);
  c := o.company_id;
  IF o.status <> 'pending' THEN PERFORM sd_err('SD409', 'Faqat yangi (pending) buyurtmaga biriktiriladi'); END IF;
  SELECT dr.* INTO d FROM drivers dr JOIN users u ON u.id = dr.user_id WHERE dr.id = p_driver AND dr.company_id = c AND u.is_active;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Haydovchi korxonada topilmadi'); END IF;
  IF d.is_pending IS DISTINCT FROM false THEN
    PERFORM sd_err('SD409', 'Haydovchi tasdiqlanmagan: korxonangiz tasdiqlamaguncha buyurtmaga biriktirib bo''lmaydi');
  END IF;
  SELECT * INTO v FROM vehicles WHERE id = p_vehicle AND company_id = c;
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

-- Ruxsatlar 010 dagidek: faqat backend (service_role). CREATE OR REPLACE ruxsatlarni saqlaydi, bu — kafolat uchun.
REVOKE ALL ON FUNCTION core_order_assign(JSONB, UUID, UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION core_order_assign(JSONB, UUID, UUID, UUID) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION core_order_assign(JSONB, UUID, UUID, UUID) TO service_role;
