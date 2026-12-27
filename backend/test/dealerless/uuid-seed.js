// Test helper: turn demoSeed()'s readable ids into deterministic UUIDs so the
// seed can be inserted into Postgres. Users get telegram_id 1000 + index.
const crypto = require('crypto');

function uuidOf(id) {
  const h = crypto.createHash('sha1').update(String(id)).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

function uuidSeed(seed) {
  const ids = {};
  for (const rows of Object.values(seed)) for (const r of rows) if (r.id) ids[r.id] = uuidOf(r.id);
  const map = v => (typeof v === 'string' && ids[v] ? ids[v] : v);
  const out = {};
  for (const [t, rows] of Object.entries(seed)) {
    out[t] = rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, map(v)])));
  }
  out.users = out.users.map((u, i) => ({ ...u, telegram_id: 1000 + i }));
  return { seed: out, ids };
}

module.exports = { uuidSeed, uuidOf };
