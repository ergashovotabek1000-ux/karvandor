-- ============================================================
-- KARVANDOR — Migration 005: dilersiz yozuvlar bitta tranzaksiyada
-- Backend runner har so'rov oxirida o'zgarishlarni shu funksiyaga beradi
-- (supabase.rpc('dl_apply')). Funksiya bitta SQL buyruq: biror qadam xato
-- bersa, hech narsa yozilmaydi.
-- changes = {inserts: [{table, row}], updates: [{table, id, patch}]}
-- Faqat ro'yxatdagi jadvallar; faqat service_role chaqira oladi.
-- ============================================================

CREATE OR REPLACE FUNCTION public.dl_apply(changes jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  allowed CONSTANT text[] := ARRAY[
    'companies','users','transfer_points','vehicles','drivers','shops','products',
    'shop_orders','shop_order_items','shipments','legs','leg_stops','handoffs',
    'deliveries','ads','vehicle_locations','notifications','invites'];
  op   jsonb;
  t    text;
  cols text;
BEGIN
  FOR op IN SELECT value FROM jsonb_array_elements(COALESCE(changes->'inserts', '[]'::jsonb)) LOOP
    t := op->>'table';
    IF t IS NULL OR NOT t = ANY (allowed) THEN RAISE EXCEPTION 'dl_apply: table % not allowed', t; END IF;
    SELECT string_agg(quote_ident(k), ',') INTO cols FROM jsonb_object_keys(op->'row') AS k;
    CONTINUE WHEN cols IS NULL;
    EXECUTE format('INSERT INTO public.%I (%s) SELECT %s FROM jsonb_populate_record(NULL::public.%I, $1)', t, cols, cols, t)
      USING op->'row';
  END LOOP;

  FOR op IN SELECT value FROM jsonb_array_elements(COALESCE(changes->'updates', '[]'::jsonb)) LOOP
    t := op->>'table';
    IF t IS NULL OR NOT t = ANY (allowed) THEN RAISE EXCEPTION 'dl_apply: table % not allowed', t; END IF;
    SELECT string_agg(quote_ident(k), ',') INTO cols FROM jsonb_object_keys(op->'patch') AS k;
    CONTINUE WHEN cols IS NULL;
    EXECUTE format('UPDATE public.%I SET (%s) = (SELECT %s FROM jsonb_populate_record(NULL::public.%I, $1)) WHERE id = ($2)::uuid', t, cols, cols, t)
      USING op->'patch', op->>'id';
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.dl_apply(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dl_apply(jsonb) TO service_role;
