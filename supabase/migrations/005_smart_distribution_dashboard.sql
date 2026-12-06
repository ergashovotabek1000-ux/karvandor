-- ============================================================
-- KARVANDOR — Migration 005: Smart Distribution operatsion dashboard
-- Bitta so'rovda: faol jo'natmalar, yo'ldagi transportlar, cross-docking,
-- kutilayotgan topshirishlar, yetkazilayotgan va yakunlangan buyurtmalar, kechikishlar.
-- ============================================================

CREATE OR REPLACE FUNCTION sd_dashboard(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE
  v_company UUID := sd_company(p_ctx);
  v_on_route JSONB; v_pending JSONB; v_delayed JSONB; v_progress JSONB;
BEGIN
  PERFORM sd_require_manager(p_ctx);

  -- Yo'ldagi transportlar: katta transport (hali biror cross-dockga yetmagan yo'nalish bor) + yo'ldagi reyslar
  SELECT COALESCE(jsonb_agg(x ORDER BY x->>'since'), '[]') INTO v_on_route FROM (
    SELECT jsonb_build_object(
      'kind', 'linehaul', 'shipment_id', s.id, 'shipment_no', s.shipment_no, 'since', s.departed_at,
      'vehicle', sd_vehicle_json(s.vehicle_id),
      'route', (SELECT o.city FROM sd_locations o WHERE o.id = s.origin_location_id) || ' → ' ||
               (SELECT string_agg(d.city, ' → ' ORDER BY d.seq) FROM sd_destinations d WHERE d.shipment_id = s.id AND d.status <> 'cancelled'),
      'next_stop', (SELECT d.city FROM sd_destinations d
                    WHERE d.shipment_id = s.id AND d.status <> 'cancelled'
                      AND NOT EXISTS (SELECT 1 FROM sd_crossdock_sessions c WHERE c.destination_id = d.id)
                    ORDER BY d.seq LIMIT 1),
      'qty', (SELECT COALESCE(SUM(d.planned_qty), 0) FROM sd_destinations d
              WHERE d.shipment_id = s.id AND d.status <> 'cancelled'
                AND NOT EXISTS (SELECT 1 FROM sd_crossdock_sessions c WHERE c.destination_id = d.id)),
      'status', s.status) AS x
    FROM sd_shipments s
    WHERE s.company_id = v_company AND s.departed_at IS NOT NULL AND s.status NOT IN ('delivered','cancelled')
      AND EXISTS (SELECT 1 FROM sd_destinations d WHERE d.shipment_id = s.id AND d.status <> 'cancelled'
                  AND NOT EXISTS (SELECT 1 FROM sd_crossdock_sessions c WHERE c.destination_id = d.id))
    UNION ALL
    SELECT jsonb_build_object(
      'kind', 'local', 'shipment_id', r.shipment_id, 'shipment_no', s.shipment_no, 'since', r.departed_at,
      'vehicle', sd_vehicle_json(r.vehicle_id), 'run_no', r.run_no,
      'route', d.city || ': ' || (SELECT COUNT(*) FROM sd_store_orders o WHERE o.delivery_run_id = r.id) || ' ta do''kon',
      'next_stop', (SELECT l.name FROM sd_store_orders o JOIN sd_locations l ON l.id = o.shop_location_id
                    WHERE o.delivery_run_id = r.id AND o.status = 'loaded' ORDER BY o.run_seq LIMIT 1),
      'qty', (SELECT COALESCE(SUM(o.qty), 0) FROM sd_store_orders o WHERE o.delivery_run_id = r.id AND o.status = 'loaded'),
      'status', r.status)
    FROM sd_delivery_runs r JOIN sd_shipments s ON s.id = r.shipment_id JOIN sd_destinations d ON d.id = r.destination_id
    WHERE r.company_id = v_company AND r.status = 'out_for_delivery'
  ) q;

  -- Kutilayotgan topshirishlar: zavodda yuklash va cross-dockdan kichik transportga yuklash
  SELECT COALESCE(jsonb_agg(x), '[]') INTO v_pending FROM (
    SELECT jsonb_build_object('kind', 'plant_loading', 'shipment_id', s.id, 'shipment_no', s.shipment_no,
      'location', (SELECT o.name FROM sd_locations o WHERE o.id = s.origin_location_id),
      'vehicle', sd_vehicle_json(s.vehicle_id), 'qty', s.total_qty, 'ready', true) AS x
    FROM sd_shipments s
    WHERE s.company_id = v_company AND s.dispatched_at IS NULL AND sd_effective(s.status, 'planned') = 'planned'
    UNION ALL
    SELECT jsonb_build_object('kind', 'crossdock_to_vehicle', 'shipment_id', r.shipment_id, 'shipment_no', s.shipment_no,
      'location', cd.name, 'city', d.city, 'run_id', r.id, 'run_no', r.run_no,
      'vehicle', sd_vehicle_json(r.vehicle_id), 'qty', r.planned_qty,
      'ready', EXISTS (SELECT 1 FROM sd_crossdock_sessions c WHERE c.destination_id = d.id AND c.verified_at IS NOT NULL))
    FROM sd_delivery_runs r JOIN sd_shipments s ON s.id = r.shipment_id
    JOIN sd_destinations d ON d.id = r.destination_id JOIN sd_locations cd ON cd.id = d.crossdock_location_id
    WHERE r.company_id = v_company AND r.status = 'planned' AND s.status <> 'cancelled'
  ) q;

  -- Kechikishlar: Delayed / Exception yo'nalishlar va maqsaddan oshgan cross-docking
  SELECT COALESCE(jsonb_agg(x), '[]') INTO v_delayed FROM (
    SELECT jsonb_build_object('kind', d.status, 'shipment_id', s.id, 'shipment_no', s.shipment_no, 'city', d.city,
      'reason', d.status_reason, 'since', d.updated_at) AS x
    FROM sd_destinations d JOIN sd_shipments s ON s.id = d.shipment_id
    WHERE d.company_id = v_company AND d.status IN ('delayed','exception')
    UNION ALL
    SELECT jsonb_build_object('kind', 'crossdock_overdue', 'shipment_id', s.id, 'shipment_no', s.shipment_no, 'city', d.city,
      'reason', format('Cross-docking %s daqiqa davom etmoqda (maqsad %s)',
                       floor(extract(epoch FROM NOW() - c.arrived_at) / 60), c.target_minutes),
      'since', c.arrived_at)
    FROM sd_crossdock_sessions c JOIN sd_destinations d ON d.id = c.destination_id JOIN sd_shipments s ON s.id = c.shipment_id
    WHERE c.company_id = v_company AND c.completed_at IS NULL
      AND NOW() - c.arrived_at > make_interval(mins => c.target_minutes)
  ) q;

  -- Yetkazilayotgan do'kon buyurtmalari (transportda)
  SELECT COALESCE(jsonb_agg(x ORDER BY x->>'shipment_no', (x->>'run_no')::INT, (x->>'seq')::INT), '[]') INTO v_progress FROM (
    SELECT jsonb_build_object('shipment_id', s.id, 'shipment_no', s.shipment_no, 'city', d.city, 'shop', l.name,
      'store_order_id', o.id, 'run_id', r.id,
      'qty', o.qty, 'seq', o.run_seq, 'run_no', r.run_no, 'run_status', r.status,
      'plate', (SELECT plate_number FROM vehicles WHERE id = r.vehicle_id)) AS x
    FROM sd_store_orders o JOIN sd_delivery_runs r ON r.id = o.delivery_run_id
    JOIN sd_shipments s ON s.id = o.shipment_id JOIN sd_destinations d ON d.id = o.destination_id
    JOIN sd_locations l ON l.id = o.shop_location_id
    WHERE o.company_id = v_company AND o.status = 'loaded'
  ) q;

  RETURN jsonb_build_object(
    'kpis', jsonb_build_object(
      'active_shipments', (SELECT COUNT(*) FROM sd_shipments WHERE company_id = v_company AND status NOT IN ('delivered','cancelled')),
      'active_qty', (SELECT COALESCE(SUM(total_qty), 0) FROM sd_shipments WHERE company_id = v_company AND status NOT IN ('delivered','cancelled')),
      'vehicles_on_route', jsonb_array_length(v_on_route),
      'crossdock_operations', (SELECT COUNT(*) FROM sd_crossdock_sessions WHERE company_id = v_company AND completed_at IS NULL),
      'pending_transfers', jsonb_array_length(v_pending),
      'deliveries_in_progress', jsonb_array_length(v_progress),
      'deliveries_in_progress_qty', (SELECT COALESCE(SUM(qty), 0) FROM sd_store_orders WHERE company_id = v_company AND status = 'loaded'),
      'completed_deliveries', (SELECT COUNT(*) FROM sd_store_orders WHERE company_id = v_company AND status IN ('delivered','partial')),
      'completed_qty', (SELECT COALESCE(SUM(delivered_qty), 0) FROM sd_store_orders WHERE company_id = v_company),
      'delayed_operations', jsonb_array_length(v_delayed)),
    'vehicles_on_route', v_on_route,
    'crossdock', sd_crossdock_board(p_ctx),
    'pending_transfers', v_pending,
    'deliveries_in_progress', v_progress,
    'delayed', v_delayed,
    'shipments', sd_list_shipments(p_ctx, 20)
  );
END $$ LANGUAGE plpgsql STABLE;

REVOKE ALL ON FUNCTION sd_dashboard(JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION sd_dashboard(JSONB) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION sd_dashboard(JSONB) TO service_role;
