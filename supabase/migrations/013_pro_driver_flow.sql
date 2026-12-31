-- ═══════════════════════════════════════════════════════════════
-- 013: Haydovchi ilovasi (Professional dizayn) uchun
--  * Haydovchi o'z reysida "Yuklash joyiga yetib keldim" bosganda buyurtma 'loading' holatiga o'tadi
--    (avval faqat dispetcher qila olardi). Qolgan qoidalar 010 dagidek: haydovchi bekor qila olmaydi,
--    faqat o'z buyurtmasi, haydovchi va transport biriktirilgan bo'lishi shart.
--  * Buyurtmada mas'ul dispetcher (ism, telefon): haydovchi faqat dispetcher bilan bog'lanadi.
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION core_order_json(p_id UUID) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'id', o.id, 'order_no', o.order_no, 'company_id', o.company_id, 'status', o.status,
    'cargo_name', o.cargo_name, 'cargo_weight', o.cargo_weight, 'car_type_needed', o.car_type_needed,
    'from_city', o.from_city, 'to_city', o.to_city, 'from_address', o.from_address, 'to_address', o.to_address,
    'customer_name', o.customer_name, 'customer_phone', o.customer_phone, 'customer_company', o.customer_company,
    'price', o.price, 'currency', o.currency, 'pickup_date', o.pickup_date, 'delivery_date', o.delivery_date,
    'notes', o.notes, 'cancel_reason', o.cancel_reason, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'driver', CASE WHEN o.driver_id IS NOT NULL THEN jsonb_build_object('id', d.id, 'name', du.full_name, 'phone', du.phone) END,
    'vehicle', CASE WHEN o.vehicle_id IS NOT NULL THEN jsonb_build_object('id', v.id, 'plate_number', v.plate_number, 'type', v.type, 'model', v.model) END,
    'dispatcher', CASE WHEN o.dispatcher_id IS NOT NULL THEN jsonb_build_object('name', pu.full_name, 'phone', pu.phone) END)
  FROM orders o
  LEFT JOIN drivers d ON d.id = o.driver_id LEFT JOIN users du ON du.id = d.user_id
  LEFT JOIN vehicles v ON v.id = o.vehicle_id
  LEFT JOIN users pu ON pu.id = o.dispatcher_id
  WHERE o.id = p_id
$$ LANGUAGE sql STABLE;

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
  IF me = 'driver' AND p_status NOT IN ('loading','on_road','delivered') THEN
    PERFORM sd_err('SD403', 'Haydovchi faqat "yuklanmoqda", "yo''lda" va "yetkazildi" holatini belgilaydi');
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

DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname IN ('core_order_json', 'core_order_status')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;
