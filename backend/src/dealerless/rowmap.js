// Translate service rows (store field names) ↔ database rows (migration columns).
// Existing tables keep their phase-0 column names; this is the only place that knows.

// FK-safe insert order. drivers.vehicle_id ↔ vehicles.driver_id is circular:
// adapters insert drivers without vehicle_id and set it in the update pass.
const TABLES = [
  'companies', 'users', 'drivers', 'vehicles', 'products', 'transfer_points', 'shops',
  'shop_orders', 'shop_order_items', 'shipments', 'legs', 'leg_stops', 'handoffs',
  'deliveries', 'ads', 'vehicle_locations', 'notifications', 'invites',
];

const NUMERIC = new Set(['kg', 'capacity_tons', 'weight_kg', 'rating']);
const DATE_ONLY = new Set(['starts_on', 'ends_on']);
const ISO_TS = /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/;

// Per-table renames: service field → db column.
const RENAME = {
  vehicles: { plate: 'plate_number', capacity_t: 'capacity_tons' },
  notifications: { user_id: 'target_user_id', text: 'body', at: 'created_at' },
};

function rename(row, map) {
  const out = {};
  for (const [k, v] of Object.entries(row)) out[map[k] || k] = v;
  return out;
}
const invert = m => Object.fromEntries(Object.entries(m).map(([a, b]) => [b, a]));

function toDb(table, row) {
  const out = rename(Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)), RENAME[table] || {});
  if (table === 'vehicles' && row.kind) out.type = row.kind === 'fura' ? 'fura' : 'yuk';
  if (table === 'notifications') { out.type ??= 'dl_alert'; out.title ??= out.type === 'dl_gps' ? 'Joylashuv kelmayapti' : 'Fura yaqinlashmoqda'; }
  return out;
}

function normalize(key, v) {
  if (v instanceof Date) return DATE_ONLY.has(key) ? v.toISOString().slice(0, 10) : v.toISOString();
  if (typeof v === 'string') {
    if (NUMERIC.has(key)) return Number(v);
    if (!DATE_ONLY.has(key) && ISO_TS.test(v)) return new Date(v).toISOString();
  }
  return v;
}

function fromDb(table, row) {
  const norm = Object.fromEntries(Object.entries(row).map(([k, v]) => [k, normalize(k, v)]));
  const out = rename(norm, invert(RENAME[table] || {}));
  if (table === 'vehicles') delete out.type;
  if (table === 'notifications') { if (out.type === 'dl_alert') delete out.type; delete out.title; }
  return out;
}

module.exports = { TABLES, toDb, fromDb };
