// The live app (Telegram auth + JWT + runner) over PGlite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { demoSeed } = require('../../src/dealerless/seed');
const { TABLES, toDb } = require('../../src/dealerless/rowmap');
const { createLiveApp } = require('../../src/dealerless/app');
const { createPgliteAdapter } = require('./pglite-adapter');
const { uuidSeed } = require('./uuid-seed');
const { makeInitData } = require('./tg-helper');

const MIG = path.join(__dirname, '..', '..', '..', 'supabase', 'migrations');
const ENV = {
  DL_STORE: 'supabase', JWT_SECRET: 'test-secret', SUPERADMIN_TELEGRAM_ID: '9001', MINI_APP_URL: 'https://app.example',
  DRIVER_BOT_TOKEN: '1:driver', SHOP_BOT_TOKEN: '2:shop', ADMIN_BOT_TOKEN: '3:admin', CARGO_BOT_TOKEN: '4:cargo',
  DRIVER_BOT_USERNAME: 'karvandor_driver_bot', SHOP_BOT_USERNAME: 'karvandor_dokon_bot', ADMIN_BOT_USERNAME: 'karvandor_admin_bot', CARGO_BOT_USERNAME: 'karvandor_cargo_bot',
};
const TOKENS = { driver: ENV.DRIVER_BOT_TOKEN, shop: ENV.SHOP_BOT_TOKEN, admin: ENV.ADMIN_BOT_TOKEN, cargo: ENV.CARGO_BOT_TOKEN };

async function boot() {
  const { PGlite } = await import('@electric-sql/pglite');
  const { uuid_ossp } = await import('@electric-sql/pglite/contrib/uuid_ossp');
  const db = new PGlite({ extensions: { uuid_ossp } });
  await db.exec(`CREATE SCHEMA auth; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ select 'service_role' $$;
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;`);
  for (const f of fs.readdirSync(MIG).filter(f => /^\d{3}_.*\.sql$/.test(f)).sort()) await db.exec(fs.readFileSync(path.join(MIG, f), 'utf8'));
  const { seed, ids } = uuidSeed(demoSeed());
  const adapter = createPgliteAdapter(db);
  await adapter.apply({ inserts: TABLES.flatMap(t => (seed[t] || []).map(row => ({ table: t, row: toDb(t, row) }))), updates: [] });
  const sent = [];
  const fetchFake = async (url, opts) => { sent.push({ url, body: JSON.parse(opts.body) }); return { ok: true }; };
  const { app } = createLiveApp({ adapter, env: ENV, fetch: fetchFake, schedule: false });
  const server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (token, method, p, body) => {
    const res = await fetch(base + p, {
      method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const tgOf = key => seed.users.find(u => u.id === ids[key]).telegram_id;
  const login = async (botType, tgUser, extra = {}) => call(null, 'POST', '/api/dl/auth/telegram', { initData: makeInitData(TOKENS[botType], { user: tgUser }), botType, ...extra });
  const tokenFor = async (key, botType) => (await login(botType, { id: tgOf(key), first_name: key })).body.token;
  return { server, call, login, tokenFor, tgOf, ids, base };
}

test('login with an unknown Telegram user → 403 NOT_REGISTERED; bad initData → 401', async () => {
  const t = await boot();
  try {
    const r = await t.login('driver', { id: 55555, first_name: 'Begona' });
    assert.equal(r.status, 403);
    assert.equal(r.body.error, 'NOT_REGISTERED');
    const bad = await t.call(null, 'POST', '/api/dl/auth/telegram', { initData: makeInitData('9:wrong', { user: { id: 1 } }), botType: 'driver' });
    assert.equal(bad.status, 401);
    assert.equal((await t.call(null, 'POST', '/api/dl/auth/telegram', { initData: 'x', botType: 'nope' })).status, 400);
  } finally { t.server.close(); }
});

test('invite → login → registerVehicle → dispatcher approves → GET /driver/legs is [] with 200', async () => {
  const t = await boot();
  try {
    const disp = await t.tokenFor('u-disp-sam', 'admin');
    const me = await t.call(disp, 'GET', '/api/dl/me');
    assert.equal(me.body.role, 'dispatcher');
    assert.equal(me.body.transferPoint.id, t.ids['tp-sam'], 'dispatcher /me carries the region\'s default transfer point');
    assert.deepEqual(me.body.bots, { driver: 'karvandor_driver_bot', shop: 'karvandor_dokon_bot', admin: 'karvandor_admin_bot', cargo: 'karvandor_cargo_bot' });
    const inv = await t.call(disp, 'POST', '/api/dl/invites', { role: 'driver' });
    assert.equal(inv.status, 201);
    const joined = await t.login('driver', { id: 4242, first_name: 'Yangi' }, { inviteCode: inv.body.code });
    assert.equal(joined.status, 200);
    assert.equal(joined.body.user.role, 'driver');
    const drv = joined.body.token;
    const before = await t.call(drv, 'GET', '/api/dl/driver/legs');
    assert.equal(before.status, 200);
    assert.deepEqual(before.body, []);
    assert.equal((await t.call(drv, 'GET', '/api/dl/me')).body.vehicle, null);
    const veh = await t.call(drv, 'POST', '/api/dl/vehicles', { plate: '30 Y 001 YA', kind: 'small', capacity_t: 4 });
    assert.equal(veh.status, 201);
    assert.equal((await t.call(drv, 'GET', '/api/dl/me')).body.vehicle.kind, 'small');
    const view = await t.call(disp, 'GET', `/api/dl/dispatch/${t.ids['tp-sam']}`);
    const pending = view.body.pendingApproval.find(p => p.vehicle.id === veh.body.id);
    assert.ok(pending);
    const ok = await t.call(disp, 'POST', `/api/dl/drivers/${pending.vehicle.driver_id}/approve`);
    assert.equal(ok.status, 200);
    assert.ok(ok.body.approved_by_company_at);
    const legs = await t.call(drv, 'GET', '/api/dl/driver/legs');
    assert.equal(legs.status, 200);
    assert.deepEqual(legs.body, []);
    const again = await t.login('driver', { id: 4242, first_name: 'Yangi' }, { inviteCode: inv.body.code });
    assert.equal(again.status, 200, 'a registered user logs in again even with a used code in start_param');
  } finally { t.server.close(); }
});

test('request without token → 401; dispatcher token for another company\'s leg → 403', async () => {
  const t = await boot();
  try {
    assert.equal((await t.call(null, 'GET', '/api/dl/me')).status, 401);
    assert.equal((await t.call('garbage', 'GET', '/api/dl/me')).status, 401);
    const zavod = await t.tokenFor('u-zavod', 'cargo');
    const orders = await t.call(zavod, 'GET', '/api/dl/shop-orders');
    const created = await t.call(zavod, 'POST', '/api/dl/shipments', { orderIds: orders.body.map(o => o.id) });
    assert.equal(created.status, 201);
    const samLeg = created.body.legs.find(l => l.kind === 'lastmile' && l.region === 'Samarqand');
    const qar = await t.tokenFor('u-disp-qar', 'admin');
    const r = await t.call(qar, 'POST', `/api/dl/legs/${samLeg.id}/confirm`);
    assert.equal(r.status, 403);
    const sam = await t.tokenFor('u-disp-sam', 'admin');
    assert.equal((await t.call(sam, 'POST', `/api/dl/legs/${samLeg.id}/confirm`)).status, 200);
  } finally { t.server.close(); }
});

test('serves the Mini App pages at /dl and design assets at /kv; no demo routes', async () => {
  const t = await boot();
  try {
    assert.equal((await fetch(`${t.base}/dl/kichik.html`)).status, 200);
    assert.equal((await fetch(`${t.base}/kv/kv.css`)).status, 200);
    assert.equal((await t.call(null, 'POST', '/api/dl/demo/tick', { minutes: 5 })).status, 404);
  } finally { t.server.close(); }
});

test('createLiveApp refuses DEMO_AUTH with DL_STORE=supabase, and a missing JWT_SECRET', () => {
  const adapter = { loadAll: async () => ({}), apply: async () => {} };
  assert.throws(() => createLiveApp({ adapter, env: { ...ENV, DEMO_AUTH: '1' }, schedule: false }), /DEMO_AUTH and DL_STORE=supabase cannot be combined/);
  assert.throws(() => createLiveApp({ adapter, env: { ...ENV, JWT_SECRET: '' }, schedule: false }), /JWT_SECRET/);
});

test('the driver alert button uses DEALERLESS_APP_URL, falling back to MINI_APP_URL', () => {
  const { dealerlessAppUrl } = require('../../src/dealerless/app');
  assert.equal(dealerlessAppUrl({ DEALERLESS_APP_URL: 'https://a', MINI_APP_URL: 'https://b' }), 'https://a');
  assert.equal(dealerlessAppUrl({ MINI_APP_URL: 'https://b' }), 'https://b');
  assert.equal(dealerlessAppUrl({}), '');
});

test('dispatcher blocks a driver who left: the driver\'s token and a new login get 403 BLOCKED', async () => {
  const t = await boot();
  try {
    const drv = await t.tokenFor('u-sanjar', 'driver');
    assert.equal((await t.call(drv, 'GET', '/api/dl/driver/legs')).status, 200);
    const sam = await t.tokenFor('u-disp-sam', 'admin');
    const qar = await t.tokenFor('u-disp-qar', 'admin');
    assert.equal((await t.call(qar, 'POST', `/api/dl/drivers/${t.ids['drv-sanjar']}/block`)).status, 403);
    const b = await t.call(sam, 'POST', `/api/dl/drivers/${t.ids['drv-sanjar']}/block`);
    assert.equal(b.status, 200);
    assert.ok(b.body.driver.blocked_at);
    const after = await t.call(drv, 'GET', '/api/dl/driver/legs');
    assert.equal(after.status, 403);
    assert.equal(after.body.error, 'BLOCKED');
    assert.equal((await t.call(drv, 'GET', '/api/dl/me')).status, 403);
    const relog = await t.login('driver', { id: t.tgOf('u-sanjar'), first_name: 'Sanjar' });
    assert.equal(relog.status, 403);
    assert.equal(relog.body.error, 'BLOCKED');
    assert.equal((await t.call(sam, 'POST', `/api/dl/drivers/${t.ids['drv-sanjar']}/unblock`)).status, 200);
    assert.equal((await t.call(drv, 'GET', '/api/dl/driver/legs')).status, 200);
  } finally { t.server.close(); }
});
