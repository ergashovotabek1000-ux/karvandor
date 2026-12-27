// The runner's DB adapter over supabase-js (service key, PostgREST).
// loadAll reads every dealerless table; apply sends inserts in FK order, then
// updates, to public.dl_apply in one transaction. drivers.vehicle_id ↔ vehicles.driver_id is circular, so a new
// driver's vehicle_id is set in the update pass.
const { TABLES } = require('./rowmap');

const check = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

// PostgREST caps a response at 1000 rows by default: read in pages.
const PAGE = 1000;
async function selectAll(client, table) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const data = check(await client.from(table).select('*').range(from, from + PAGE - 1), `select ${table}`) || [];
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

function createSupabaseAdapter(client) {
  return {
    async loadAll() {
      const results = await Promise.all(TABLES.map(t => selectAll(client, t)));
      return Object.fromEntries(TABLES.map((t, i) => [t, results[i]]));
    },
    // One request: public.dl_apply (migration 005) applies the whole change
    // set in a single statement, so a failure part-way writes nothing.
    async apply({ inserts = [], updates = [] }) {
      const deferred = [];
      const ordered = [];
      for (const table of TABLES) {
        for (const { row } of inserts.filter(i => i.table === table)) {
          if (table === 'drivers' && row.vehicle_id) {
            deferred.push({ table, id: row.id, patch: { vehicle_id: row.vehicle_id } });
            const { vehicle_id, ...rest } = row;
            ordered.push({ table, row: rest });
          } else ordered.push({ table, row });
        }
      }
      const changes = { inserts: ordered, updates: [...deferred, ...updates].filter(u => Object.keys(u.patch).length) };
      if (!changes.inserts.length && !changes.updates.length) return;
      check(await client.rpc('dl_apply', { changes }), 'dl_apply');
    },
  };
}

module.exports = { createSupabaseAdapter };
