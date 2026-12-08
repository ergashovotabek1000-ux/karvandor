// In-memory table store used by the demo and tests. Phase 2 swaps in Supabase.
function createStore(seed = {}) {
  const tables = structuredClone(seed);
  const counters = {};
  const t = name => (tables[name] ||= []);

  return {
    all(table, pred = () => true) { return t(table).filter(pred); },
    get(table, id) { return t(table).find(r => r.id === id); },
    insert(table, row) {
      counters[table] = (counters[table] || t(table).length) + 1;
      const full = { id: `${table}-${counters[table]}`, created_at: new Date().toISOString(), ...row };
      t(table).push(full);
      return full;
    },
    update(table, id, patch) {
      const row = this.get(table, id);
      if (!row) throw new Error(`${table} ${id} not found`);
      Object.assign(row, patch);
      return row;
    },
    snapshot() { return structuredClone(tables); },
  };
}

module.exports = { createStore };
