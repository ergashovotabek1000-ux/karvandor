// Test helper: the runner's DB adapter contract over PGlite (real Postgres).
const { TABLES } = require('../../src/dealerless/rowmap');

const q = c => `"${c}"`;
// TEXT[] columns take JS string arrays as-is; every other object is JSONB.
const val = v => (v === null || v === undefined || v instanceof Date || typeof v !== 'object' ? v
  : Array.isArray(v) && v.every(x => typeof x === 'string') ? v : JSON.stringify(v));

function createPgliteAdapter(db) {
  return {
    async loadAll() {
      const out = {};
      for (const t of TABLES) out[t] = (await db.query(`SELECT * FROM ${t}`)).rows;
      return out;
    },
    async apply({ inserts = [], updates = [] }) {
      await db.transaction(async tx => {
        const deferred = [];
        const sorted = [...inserts].sort((a, b) => TABLES.indexOf(a.table) - TABLES.indexOf(b.table));
        for (const { table, row: r } of sorted) {
          const row = { ...r };
          if (table === 'drivers' && row.vehicle_id) { deferred.push({ table, id: row.id, patch: { vehicle_id: row.vehicle_id } }); delete row.vehicle_id; }
          const cols = Object.keys(row);
          await tx.query(`INSERT INTO ${table} (${cols.map(q).join(',')}) VALUES (${cols.map((_, i) => '$' + (i + 1)).join(',')})`, cols.map(c => val(row[c])));
        }
        for (const { table, id, patch } of [...deferred, ...updates]) {
          const cols = Object.keys(patch);
          if (!cols.length) continue;
          await tx.query(`UPDATE ${table} SET ${cols.map((c, i) => `${q(c)} = $${i + 2}`).join(',')} WHERE id = $1`, [id, ...cols.map(c => val(patch[c]))]);
        }
      });
    },
  };
}

module.exports = { createPgliteAdapter };
