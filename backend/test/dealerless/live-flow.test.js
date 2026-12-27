// The unit-of-work runner over a real Postgres (PGlite) with every migration.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createClock } = require('../../src/dealerless/clock');
const { demoSeed, DEMO_START } = require('../../src/dealerless/seed');
const { TABLES, toDb } = require('../../src/dealerless/rowmap');
const { createRunner } = require('../../src/dealerless/live');
const { createPgliteAdapter } = require('./pglite-adapter');
const { uuidSeed } = require('./uuid-seed');

const MIG = path.join(__dirname, '..', '..', '..', 'supabase', 'migrations');

async function freshDb() {
  const { PGlite } = await import('@electric-sql/pglite');
  const { uuid_ossp } = await import('@electric-sql/pglite/contrib/uuid_ossp');
  const db = new PGlite({ extensions: { uuid_ossp } });
  await db.exec(`CREATE SCHEMA auth; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ select 'service_role' $$;
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;`);
  for (const f of fs.readdirSync(MIG).filter(f => /^\d{3}_.*\.sql$/.test(f)).sort()) await db.exec(fs.readFileSync(path.join(MIG, f), 'utf8'));
  return db;
}

async function boot({ wrap = a => a } = {}) {
  const db = await freshDb();
  const { seed, ids } = uuidSeed(demoSeed());
  const base = createPgliteAdapter(db);
  await base.apply({ inserts: TABLES.flatMap(t => (seed[t] || []).map(row => ({ table: t, row: toDb(t, row) }))), updates: [] });
  const adapter = wrap(base);
  const clock = createClock(DEMO_START);
  const sent = [];
  const notifier = { send: m => sent.push(m) };
  const runner = createRunner({ adapter, clock, notifier });
  const id = k => ids[k];
  const user = k => runner.run((s, st) => st.get('users', id(k)));
  const driverOfVehicle = (st, vid) => st.get('users', st.all('drivers', d => d.vehicle_id === vid)[0].user_id);
  const load = async () => base.loadAll();
  return { db, base, adapter, clock, sent, notifier, runner, id, user, driverOfVehicle, load };
}

// createShipment for all orders → dispatchers confirm → start at depart time.
async function startAll(t) {
  const zavod = await t.user('u-zavod');
  const r = await t.runner.run((s, st) => s.createShipment(zavod, st.all('shop_orders').map(o => o.id)));
  for (const leg of r.legs.filter(l => l.kind === 'lastmile')) {
    const disp = await t.user(leg.region === 'Samarqand' ? 'u-disp-sam' : 'u-disp-qar');
    await t.runner.run(s => s.confirmLeg(disp, leg.id));
  }
  t.clock.advance(30);
  await t.runner.run(s => s.startShipment(zavod, r.shipment.id));
  return r.shipment.id;
}

// Tick until the fura stands at the linehaul stop of transfer point `tpKey`.
async function tickToStop(t, tpKey) {
  const fura = await t.user('u-fura');
  for (let k = 0; k < 200; k++) {
    const at = await t.runner.run(s => {
      const leg = s.driverLegs(fura)[0];
      const stop = leg.stops.find(x => x.transfer_point_id === t.id(tpKey));
      return leg.position.atStopSeq === stop.seq;
    });
    if (at) return;
    await t.runner.run(s => s.tick(5));
  }
  throw new Error('fura never reached ' + tpKey);
}

async function handoffsAt(t, tpKey) {
  return t.runner.run((s, st) => st.all('handoffs', h => h.transfer_point_id === t.id(tpKey)).map(h => ({
    id: h.id, lastmileDriver: t.driverOfVehicle(st, st.get('legs', h.lastmile_leg_id).vehicle_id), lastmileLeg: h.lastmile_leg_id,
  })));
}

test('full flow persists through the runner', async () => {
  const t = await boot();
  const sid = await startAll(t);
  const fura = await t.user('u-fura');
  for (const tp of ['tp-sam', 'tp-qar']) {
    await tickToStop(t, tp);
    for (const h of await handoffsAt(t, tp)) {
      await t.runner.run(s => s.confirmHandoff(fura, h.id));
      await t.runner.run(s => s.confirmHandoff(h.lastmileDriver, h.id));
      const stops = await t.runner.run(s => s.stopsOf(h.lastmileLeg));
      for (const st of stops) {
        await t.runner.run(s => s.markDelivered(h.lastmileDriver, st.id));
        await t.runner.run((s, store) => {
          const d = store.all('deliveries', x => x.stop_id === st.id)[0];
          const owner = store.get('users', store.get('shops', d.shop_id).owner_user_id);
          return s.confirmDelivery(owner, d.id, { items: d.items.map(i => ({ product_id: i.product_id, received: i.ordered, damaged: 0 })) });
        });
      }
    }
  }
  const db = await t.load();
  assert.equal(db.shipments.find(s => s.id === sid).status, 'completed');
  assert.equal(db.deliveries.find(d => d.shop_id === t.id('shop-nodira')).status, 'accepted');
  const lastmile = db.legs.filter(l => l.kind === 'lastmile');
  assert.ok(lastmile.length >= 5 && lastmile.every(l => l.alerted_at), 'every lastmile leg alerted');
  assert.equal(t.sent.length, lastmile.length);
});

test('alert is not re-sent after restart', async () => {
  const t = await boot();
  await startAll(t);
  for (let k = 0; k < 100 && t.sent.length < 3; k++) await t.runner.run(s => s.tick(5));
  assert.equal(t.sent.length, 3);
  const again = createRunner({ adapter: t.adapter, clock: t.clock, notifier: t.notifier });
  await again.run(s => s.tick(5));
  assert.equal(t.sent.length, 3);
});

test('concurrent handoff confirmations both land', async () => {
  const t = await boot();
  await startAll(t);
  await tickToStop(t, 'tp-sam');
  const fura = await t.user('u-fura');
  const [h] = await handoffsAt(t, 'tp-sam');
  await Promise.all([t.runner.run(s => s.confirmHandoff(fura, h.id)), t.runner.run(s => s.confirmHandoff(h.lastmileDriver, h.id))]);
  const row = (await t.load()).handoffs.find(x => x.id === h.id);
  assert.ok(row.linehaul_confirmed_at && row.lastmile_confirmed_at);
});

test('failed flush writes nothing and next run reloads', async () => {
  let calls = 0;
  const t = await boot({ wrap: a => ({ loadAll: a.loadAll, apply: async ch => { if (++calls === 1) throw new Error('db down'); return a.apply(ch); } }) });
  const zavod = await t.user('u-zavod');
  const create = () => t.runner.run((s, st) => s.createShipment(zavod, st.all('shop_orders').map(o => o.id)));
  calls = 0;
  await assert.rejects(create(), /db down/);
  assert.equal((await t.load()).shipments.length, 0);
  await create();
  assert.equal((await t.load()).shipments.length, 1);
});

test('notifier is not called when flush fails', async () => {
  let failed = false;
  const t = await boot({ wrap: a => ({ loadAll: a.loadAll, apply: async ch => {
    if (!failed && ch.inserts.some(i => i.table === 'notifications')) { failed = true; throw new Error('db down'); }
    return a.apply(ch);
  } }) });
  await startAll(t);
  let rejected = false;
  for (let k = 0; k < 100 && !failed; k++) await t.runner.run(s => s.tick(5)).catch(() => { rejected = true; });
  assert.ok(rejected);
  assert.equal(t.sent.length, 0);
  await t.runner.run(s => s.tick(0));
  assert.equal(t.sent.length, 3);
});
