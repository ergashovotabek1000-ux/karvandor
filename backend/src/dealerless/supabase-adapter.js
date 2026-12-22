// The runner's DB adapter over supabase-js (service key, PostgREST).
// loadAll reads every dealerless table; apply writes inserts in FK order, then
// updates. drivers.vehicle_id ↔ vehicles.driver_id is circular, so a new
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
    async apply({ inserts = [], updates = [] }) {
      const deferred = [];
      for (const table of TABLES) {
        const rows = inserts.filter(i => i.table === table).map(({ row }) => {
          if (table !== 'drivers' || !row.vehicle_id) return row;
          deferred.push({ table, id: row.id, patch: { vehicle_id: row.vehicle_id } });
          const { vehicle_id, ...rest } = row;
          return rest;
        });
        if (rows.length) check(await client.from(table).insert(rows), `insert ${table}`);
      }
      for (const { table, id, patch } of [...deferred, ...updates]) {
        if (Object.keys(patch).length) check(await client.from(table).update(patch).eq('id', id), `update ${table}`);
      }
    },
  };
}

module.exports = { createSupabaseAdapter };
