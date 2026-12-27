// In-memory table store. The demo and tests use it directly; the live runner
// loads DB rows into one per request with { newId, track } and flushes changes().
function createStore(seed = {}, { newId, track = false } = {}) {
  const tables = structuredClone(seed);
  const counters = {};
  const t = name => (tables[name] ||= []);
  const inserted = new Map(); // `${table}:${id}` → { table, row }  (row is live)
  const updated = new Map();  // `${table}:${id}` → { table, id, patch }

  const store = {
    all(table, pred = () => true) { return t(table).filter(pred); },
    get(table, id) { return t(table).find(r => r.id === id); },
    insert(table, row) {
      counters[table] = (counters[table] || t(table).length) + 1;
      const id = newId ? newId(table) : `${table}-${counters[table]}`;
      const full = { id, created_at: new Date().toISOString(), ...row };
      t(table).push(full);
      if (track) inserted.set(`${table}:${full.id}`, { table, row: full });
      return full;
    },
    update(table, id, patch) {
      const row = this.get(table, id);
      if (!row) throw new Error(`${table} ${id} not found`);
      Object.assign(row, patch);
      const key = `${table}:${id}`;
      if (track && !inserted.has(key)) {
        const u = updated.get(key) || { table, id, patch: {} };
        Object.assign(u.patch, patch);
        updated.set(key, u);
      }
      return row;
    },
    snapshot() { return structuredClone(tables); },
  };
  if (track) {
    store.changes = () => structuredClone({ inserts: [...inserted.values()], updates: [...updated.values()] });
  }
  return store;
}

module.exports = { createStore };
