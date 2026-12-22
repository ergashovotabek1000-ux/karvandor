// Unit of work over a DB adapter: each run loads every dealerless table into a
// tracked memory store, runs the (synchronous) service, then writes back only
// the inserted/updated rows. Runs are serialized by one in-process lock, so one
// backend instance never loses an update. Notifications go out only after the
// write succeeded.
const crypto = require('crypto');
const { createStore } = require('./store');
const { createDealerlessService } = require('./service');
const { TABLES, toDb, fromDb } = require('./rowmap');

function createRunner({ adapter, clock, notifier }) {
  let chain = Promise.resolve();

  async function once(fn) {
    const raw = await adapter.loadAll();
    const rows = {};
    for (const t of TABLES) rows[t] = (raw[t] || []).map(r => fromDb(t, r));
    const store = createStore(rows, { newId: () => crypto.randomUUID(), track: true });
    const outbox = [];
    const service = createDealerlessService({ store, clock, notifier: { send: m => outbox.push(m) } });
    const result = await fn(service, store);
    const ch = store.changes();
    if (ch.inserts.length || ch.updates.length) {
      await adapter.apply({
        inserts: ch.inserts.map(i => ({ table: i.table, row: toDb(i.table, i.row) })),
        updates: ch.updates.map(u => ({ table: u.table, id: u.id, patch: toDb(u.table, u.patch) })),
      });
    }
    for (const m of outbox) {
      try { await notifier.send(m); } catch (e) { console.error('notify failed', e); }
    }
    return result;
  }

  function run(fn) {
    const p = chain.then(() => once(fn));
    chain = p.catch(() => {});
    return p;
  }

  return { run };
}

module.exports = { createRunner };
