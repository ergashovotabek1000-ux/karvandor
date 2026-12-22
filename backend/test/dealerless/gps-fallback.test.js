// GPS hardening: when the Mini App is closed or the phone is locked, the
// app stops sending GPS. The server notices and asks the driver to share a
// Telegram Live Location; the driver bot forwards it to the backend.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createStore } = require('../../src/dealerless/store');
const { createClock } = require('../../src/dealerless/clock');
const { demoSeed, DEMO_START } = require('../../src/dealerless/seed');
const { createDealerlessService } = require('../../src/dealerless/service');
const { createDealerlessRouter } = require('../../src/dealerless/router');

function started() {
  const seed = demoSeed();
  seed.users.forEach((u, i) => { u.telegram_id = 5000 + i; });
  const store = createStore(seed);
  const clock = createClock(DEMO_START);
  const notifier = { messages: [], send(m) { this.messages.push(m); } };
  const svc = createDealerlessService({ store, clock, notifier });
  const u = id => store.get('users', id);
  const r = svc.createShipment(u('u-zavod'), store.all('shop_orders').map(o => o.id));
  for (const l of r.legs.filter(x => x.kind === 'lastmile')) svc.confirmLeg(u(l.region === 'Samarqand' ? 'u-disp-sam' : 'u-disp-qar'), l.id);
  clock.advance(30);
  svc.startShipment(u('u-zavod'), r.shipment.id);
  const lh = store.all('legs', l => l.shipment_id === r.shipment.id && l.kind === 'linehaul')[0];
  const loc = vid => store.all('vehicle_locations', l => l.vehicle_id === vid)[0];
  return { store, clock, notifier, svc, u, lh, loc };
}
const nudges = t => t.notifier.messages.filter(m => m.type === 'dl_gps');

test('GPS silent for 10 minutes on an active leg → the driver is asked once for Live Location', () => {
  const t = started();
  t.svc.reportLocation(t.u('u-fura'), { lat: 40.05, lng: 65.6 });
  t.svc.tick(9);
  assert.equal(nudges(t).length, 0);
  t.svc.tick(2);
  const n = nudges(t);
  assert.equal(n.length, 1);
  assert.equal(n[0].user_id, 'u-fura');
  assert.equal(n[0].telegram_id, t.u('u-fura').telegram_id);
  assert.match(n[0].text, /Jonli joylashuv/);
  t.svc.tick(10);
  assert.equal(nudges(t).length, 1, 'not repeated');
});

test('a driver who never sent GPS is not nudged; planned-only legs (not started) are skipped', () => {
  const t = started();
  t.svc.tick(30);
  assert.equal(nudges(t).length, 0);
});

test('fresh GPS re-arms the nudge for the next silence', () => {
  const t = started();
  t.svc.reportLocation(t.u('u-fura'), { lat: 40.05, lng: 65.6 });
  t.svc.tick(11);
  t.svc.reportLocation(t.u('u-fura'), { lat: 40.0, lng: 65.8 });
  t.svc.tick(11);
  assert.equal(nudges(t).length, 2);
});

test('Telegram Live Location from the bot is stored as source telegram and counts as live', () => {
  const t = started();
  const r = t.svc.reportTelegramLocation({ telegram_id: t.u('u-fura').telegram_id, lat: 40.02, lng: 65.7, accuracy: 30 });
  assert.equal(r.source, 'telegram');
  t.svc.tick(2);
  const l = t.loc('veh-fura');
  assert.equal(l.source, 'telegram');
  assert.equal(l.lat, 40.02);
  assert.equal(l.accuracy_m, 30);
});

test('Telegram location from an unknown, non-driver or blocked user is refused', () => {
  const t = started();
  const rejects = (fn, code) => assert.throws(fn, e => e.code === code, code);
  rejects(() => t.svc.reportTelegramLocation({ telegram_id: 999999, lat: 40, lng: 65 }), 'NOT_REGISTERED');
  rejects(() => t.svc.reportTelegramLocation({ telegram_id: t.u('u-zavod').telegram_id, lat: 40, lng: 65 }), 'FORBIDDEN');
  t.svc.blockDriver(t.u('u-disp-sam'), 'drv-sanjar');
  rejects(() => t.svc.reportTelegramLocation({ telegram_id: t.u('u-sanjar').telegram_id, lat: 40, lng: 65 }), 'BLOCKED');
});

test('POST /internal/location needs the bot secret', async () => {
  const t = started();
  const app = express();
  app.use(express.json());
  app.use('/api/dl', createDealerlessRouter({ withService: fn => fn(t.svc, t.store), resolveActor: () => null, internalSecret: 'bot-secret-123456' }));
  const server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api/dl/internal/location`;
  const post = (secret, body) => fetch(base, { method: 'POST', headers: { 'content-type': 'application/json', ...(secret ? { 'x-karvandor-bot-secret': secret } : {}) }, body: JSON.stringify(body) });
  try {
    const body = { telegram_id: t.u('u-fura').telegram_id, lat: 40.01, lng: 65.75 };
    assert.equal((await post(null, body)).status, 401);
    assert.equal((await post('wrong', body)).status, 401);
    const ok = await post('bot-secret-123456', body);
    assert.equal(ok.status, 200);
    assert.equal(t.loc('veh-fura').source, 'telegram');
  } finally { server.close(); }
});

test('without a configured secret the internal route does not exist', async () => {
  const t = started();
  const app = express();
  app.use(express.json());
  app.use('/api/dl', createDealerlessRouter({ withService: fn => fn(t.svc, t.store), resolveActor: () => null }));
  app.use((req, res) => res.status(404).end());
  const server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/dl/internal/location`, { method: 'POST' });
    assert.equal(res.status, 404);
  } finally { server.close(); }
});

test('driver bot forwards a (live) location message to the backend', async () => {
  const { createBot } = require('../../../bots/driver-bot/src/index.js');
  const sent = [];
  const fetchFake = async (url, opts) => { sent.push({ url, opts }); return { ok: true, status: 200, json: async () => ({ ok: true }) }; };
  const bot = createBot('123456:TEST-driver', { fetch: fetchFake, backendUrl: 'http://backend:3000', secret: 'bot-secret-123456' });
  bot.botInfo = { id: 1, is_bot: true, first_name: 'T', username: 't_bot', can_join_groups: false, can_read_all_group_messages: false, supports_inline_queries: false };
  const calls = [];
  bot.api.config.use(async (prev, method, payload) => { calls.push({ method, payload }); return { ok: true, result: true }; });
  const from = { id: 777, is_bot: false, first_name: 'Ali' };
  await bot.handleUpdate({ update_id: 1, message: { message_id: 5, date: 1, chat: { id: 777, type: 'private' }, from, location: { latitude: 39.7, longitude: 66.1, live_period: 3600, horizontal_accuracy: 12 } } });
  await bot.handleUpdate({ update_id: 2, edited_message: { message_id: 5, date: 1, edit_date: 2, chat: { id: 777, type: 'private' }, from, location: { latitude: 39.71, longitude: 66.12, live_period: 3600 } } });
  assert.equal(sent.length, 2);
  assert.equal(sent[0].url, 'http://backend:3000/api/dl/internal/location');
  assert.equal(sent[0].opts.headers['x-karvandor-bot-secret'], 'bot-secret-123456');
  assert.deepEqual(JSON.parse(sent[1].opts.body), { telegram_id: 777, lat: 39.71, lng: 66.12, accuracy: null, live: true });
  assert.equal(calls.filter(c => c.method === 'sendMessage').length, 1, 'one confirmation, not one per live update');
});
