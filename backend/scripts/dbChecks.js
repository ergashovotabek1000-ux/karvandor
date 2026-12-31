/**
 * Postgres darajasidagi tekshiruvlar (lokal baza yoki Supabase Postgres ulanish qatori orqali):
 *  - barcha migratsiyalar qo'llanganmi (asosiy jadval va funksiyalar bor)
 *  - sd_* funksiyalarni anon/authenticated chaqira olmaydi (faqat service_role)
 *  - sd_* va audit jadvallarida RLS yoqilgan
 *  - append-only jadvallarda o'zgartirishni taqiqlovchi trigger bor
 */
const REQUIRED = {
  tables: ['audit_logs', 'sd_shipments', 'sd_destinations', 'sd_crossdock_sessions', 'sd_transfers', 'sd_status_events', 'sd_settings',
           'mp_shops', 'mp_orders', 'mp_order_events', 'mp_ads', 'drv_positions', 'drv_vehicle_photos',
           'cargo_partners', 'cargo_requests', 'cargo_request_targets', 'cargo_offers'],
  functions: ['write_audit', 'sd_create_shipment', 'sd_dashboard', 'sd_settings_set', 'sd_demo_close',
              'mp_shop_home', 'mp_place_order', 'mp_ad_save', 'drv_tasks', 'drv_order_handover',
              'core_staff_save', 'core_vehicle_save', 'core_order_create', 'core_order_status',
              'core_cargo_request_create', 'core_cargo_offer_save', 'core_cargo_offer_accept'],
  appendOnly: ['audit_logs', 'sd_transfers', 'sd_status_events', 'mp_order_events'],
};

async function runDbChecks(pool) {
  const problems = [];
  const ok = [];

  const { rows: tables } = await pool.query(
    `SELECT c.relname, c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r'`);
  const byName = Object.fromEntries(tables.map((t) => [t.relname, t]));
  const missingTables = REQUIRED.tables.filter((t) => !byName[t]);
  if (missingTables.length) problems.push(`Jadval yo'q (migratsiya qo'llanmagan?): ${missingTables.join(', ')}`);
  else ok.push(`Migratsiya jadvallari bor (${REQUIRED.tables.length})`);

  const noRls = tables.filter((t) => (/^(sd|mp|drv|cargo)_/.test(t.relname) || t.relname === 'audit_logs') && !t.relrowsecurity).map((t) => t.relname);
  if (noRls.length) problems.push(`RLS yoqilmagan: ${noRls.join(', ')}`);
  else ok.push('sd_*/mp_*/drv_*/cargo_* va audit_logs jadvallarida RLS yoqilgan');

  const { rows: fns } = await pool.query(
    `SELECT p.oid, p.proname, pg_get_function_identity_arguments(p.oid) AS args
     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND (p.proname LIKE 'sd\\_%' OR p.proname LIKE 'mp\\_%' OR p.proname LIKE 'drv\\_%' OR p.proname LIKE 'core\\_%' OR p.proname = 'write_audit')`);
  const names = new Set(fns.map((f) => f.proname));
  const missingFns = REQUIRED.functions.filter((f) => !names.has(f));
  if (missingFns.length) problems.push(`Funksiya yo'q: ${missingFns.join(', ')}`);

  const { rows: roles } = await pool.query(`SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')`);
  const open = [];
  for (const f of fns) {
    for (const { rolname } of roles) {
      const { rows } = await pool.query('SELECT has_function_privilege($1, $2::oid, \'EXECUTE\') AS x', [rolname, f.oid]);
      if (rows[0].x) open.push(`${f.proname}(${f.args}) → ${rolname}`);
    }
  }
  if (open.length) problems.push(`Ochiq funksiyalar (anon/authenticated chaqira oladi): ${open.slice(0, 10).join('; ')}${open.length > 10 ? ` … +${open.length - 10}` : ''}`);
  else ok.push(`${fns.length} ta sd_*/mp_*/drv_*/core_*/audit funksiyasi anon/authenticated uchun yopiq`);

  const { rows: trg } = await pool.query(
    `SELECT DISTINCT c.relname FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_proc p ON p.oid = t.tgfoid
     WHERE p.proname = 'forbid_mutation' AND NOT t.tgisinternal`);
  const guarded = new Set(trg.map((r) => r.relname));
  const unguarded = REQUIRED.appendOnly.filter((t) => byName[t] && !guarded.has(t));
  if (unguarded.length) problems.push(`Append-only trigger yo'q: ${unguarded.join(', ')}`);
  else ok.push('Tarix jadvallari o\'zgartirishdan himoyalangan (append-only)');

  return { ok, problems };
}

module.exports = { runDbChecks, REQUIRED };
