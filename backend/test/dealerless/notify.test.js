const test = require('node:test');
const assert = require('node:assert/strict');
const { createTelegramNotifier, startScheduler } = require('../../src/dealerless/notify');
const { createStore } = require('../../src/dealerless/store');
const { createClock } = require('../../src/dealerless/clock');
const { demoSeed, DEMO_START } = require('../../src/dealerless/seed');
const { createDealerlessService } = require('../../src/dealerless/service');

const quiet = async fn => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };

test('notifier posts sendMessage with web_app button', async () => {
  const calls = [];
  const fetch = async (url, opts) => { calls.push({ url, opts }); return { ok: true, json: async () => ({ ok: true }) }; };
  const n = createTelegramNotifier({ token: '123:abc', fetch, miniAppUrl: 'https://app.example' });
  await n.send({ telegram_id: 777, text: 'Fura keladi', user_id: 'u' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.telegram.org/bot123:abc/sendMessage');
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0].opts.body), {
    chat_id: 777, text: 'Fura keladi',
    reply_markup: { inline_keyboard: [[{ text: 'Reysni ochish', web_app: { url: 'https://app.example/dl/kichik.html?bot=driver' } }]] },
  });
});

test('notifier skips messages without telegram_id', async () => {
  let called = 0;
  const n = createTelegramNotifier({ token: 't', fetch: async () => { called++; return { ok: true }; }, miniAppUrl: 'https://x' });
  await n.send({ text: 'x', user_id: 'u' });
  assert.equal(called, 0);
});

test('notifier logs a non-ok response or a network error, never throws', async () => {
  const bad = createTelegramNotifier({ token: 't', fetch: async () => ({ ok: false, status: 403, text: async () => 'Forbidden' }), miniAppUrl: 'https://x' });
  await quiet(() => bad.send({ telegram_id: 1, text: 'x' }));
  const down = createTelegramNotifier({ token: 't', fetch: async () => { throw new Error('offline'); }, miniAppUrl: 'https://x' });
  await quiet(() => down.send({ telegram_id: 1, text: 'x' }));
});

test('scheduler ticks through the runner and survives an error', async () => {
  let cb, ms;
  const fakeSetInterval = (fn, t) => { cb = fn; ms = t; return 42; };
  const seen = [];
  let n = 0;
  const runner = { run: fn => { n++; seen.push(fn); return n === 1 ? Promise.reject(new Error('db down')) : Promise.resolve(); } };
  const unhandled = [];
  const onUnhandled = e => unhandled.push(e);
  process.on('unhandledRejection', onUnhandled);
  try {
    const s = startScheduler({ runner, intervalMs: 1000, setInterval: fakeSetInterval, clearInterval: () => {} });
    assert.equal(ms, 1000);
    await quiet(async () => { await cb(); await cb(); });
    await new Promise(r => setImmediate(r));
    assert.equal(n, 2);
    let ticked;
    seen[1]({ tick: m => { ticked = m; } });
    assert.equal(ticked, 0);
    s.stop();
  } finally { process.off('unhandledRejection', onUnhandled); }
  assert.deepEqual(unhandled, []);
});

test('alert message includes telegram_id; the stored notification does not', () => {
  const seed = demoSeed();
  seed.users = seed.users.map(u => (u.id === 'u-sanjar' ? { ...u, telegram_id: 777 } : u));
  const store = createStore(seed);
  const clock = createClock(DEMO_START);
  const sent = [];
  const svc = createDealerlessService({ store, clock, notifier: { send: m => sent.push(m) } });
  const u = id => store.get('users', id);
  const r = svc.createShipment(u('u-zavod'), store.all('shop_orders').map(o => o.id));
  for (const l of r.legs.filter(x => x.kind === 'lastmile')) svc.confirmLeg(u(l.region === 'Samarqand' ? 'u-disp-sam' : 'u-disp-qar'), l.id);
  svc.startShipment(u('u-zavod'), r.shipment.id);
  for (let k = 0; k < 100 && !sent.some(m => m.user_id === 'u-sanjar'); k++) svc.tick(5);
  assert.equal(sent.find(m => m.user_id === 'u-sanjar').telegram_id, 777);
  assert.equal(sent.find(m => m.user_id === 'u-otabek').telegram_id, undefined);
  assert.ok(store.all('notifications').every(n => !('telegram_id' in n)));
});
