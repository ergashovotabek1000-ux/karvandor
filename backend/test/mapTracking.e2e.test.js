/**
 * Jonli kuzatuv (migration 015) haqiqiy API va PGlite bilan:
 * haydovchi joylashuvi (Mini App va Telegram jonli joylashuvi) → buyurtmada mashina joylashuvi → reys izi;
 * yuk beruvchi faqat o'z yukining izini ko'radi; boshqa korxona ko'rmaydi.
 */
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const { makeDriverLocationSaver } = require('../src/bots/driverLocation');
const rpc = require('../src/modules/distribution/rpc');

const M = '22222222-0000-0000-0000-000000000001';
const U = (n) => 'aaaaaaaa-0000-0000-0000-0000000000' + n;
const D = (n) => 'bbbbbbbb-0000-0000-0000-0000000000' + n;
const V = (n) => 'cccccccc-0000-0000-0000-0000000000' + n;

test('Jonli kuzatuv: joylashuv, reys izi va ruxsatlar', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());
  const tok = {
    disp: tokenFor({ userId: U('02'), role: 'dispatcher', companyId: M }),
    drv: tokenFor({ userId: U('14'), role: 'driver', companyId: M }),
    other: tokenFor({ userId: U('99'), role: 'dispatcher', companyId: '22222222-0000-0000-0000-000000000099' }),
  };
  const post = (who, p, body) => request(app).post(p).set('Authorization', 'Bearer ' + tok[who]).send(body || {});
  const get = (who, p) => request(app).get(p).set('Authorization', 'Bearer ' + tok[who]);
  const ago = (min) => db.pool.query("UPDATE drv_positions SET recorded_at = NOW() - ($1 || ' minutes')::interval WHERE driver_id = $2 AND recorded_at > NOW() - interval '5 seconds'", [String(min), D('14')]);

  const o = (await post('disp', '/api/v1/core/orders', { cargo_name: 'Sement (TEST)', cargo_weight: '18', from_city: 'Navoiy', to_city: 'Toshkent' })).body;
  assert.strictEqual((await post('disp', '/api/v1/core/orders/' + o.id + '/assign', { driver_id: D('14'), vehicle_id: V('04') })).status, 200);

  // Reys boshlanmagan: iz bo'sh, buyurtmada joylashuv yo'q
  let tr = await get('disp', '/api/v1/core/orders/' + o.id + '/track');
  assert.strictEqual(tr.status, 200);
  assert.deepStrictEqual(tr.body.points, []);
  assert.strictEqual(tr.body.position, null);

  assert.strictEqual((await post('drv', '/api/v1/core/orders/' + o.id + '/status', { status: 'loading' })).status, 200);
  assert.strictEqual((await post('drv', '/api/v1/core/orders/' + o.id + '/status', { status: 'on_road' })).status, 200);

  // Reys 10 daqiqa oldin boshlangan deb olamiz (iz reys boshlangan paytdan olinadi)
  await db.pool.query("UPDATE audit_logs SET created_at = created_at - interval '10 minutes' WHERE entity = 'order' AND entity_id = $1", [o.id]);
  // Mini App nuqtasi (3 daqiqa oldinga surib, 10 soniyalik cheklovdan o'tamiz)
  assert.strictEqual((await post('drv', '/api/v1/driver/position', { lat: 40.11, lng: 65.40, accuracy: 15 })).body.saved, true);
  await ago(3);
  // Telegram jonli joylashuvi (haydovchi boti) — xuddi shu jadvalga
  const save = makeDriverLocationSaver({ db: db.pool, call: rpc.call });
  assert.strictEqual(await save({ tgId: 900000014, lat: 40.30, lng: 66.10, accuracy: 20, live: true, first: true }), 'saved');
  assert.strictEqual(await save({ tgId: 900000014, lat: 40.31, lng: 66.11, accuracy: 20, live: true, first: false }), 'skipped', '10 soniyalik cheklov');
  assert.strictEqual(await save({ tgId: 123, lat: 40, lng: 65, accuracy: null, live: true, first: true }), 'not_driver');
  assert.strictEqual(await save({ tgId: 900000003, lat: 40, lng: 65, accuracy: null, live: true, first: true }), 'not_driver', 'dispetcher haydovchi emas');

  tr = (await get('disp', '/api/v1/core/orders/' + o.id + '/track')).body;
  assert.strictEqual(tr.points.length, 2, 'Mini App va Telegram nuqtalari izda');
  assert.ok(new Date(tr.points[0].at) < new Date(tr.points[1].at), 'vaqt tartibida');
  assert.strictEqual(Number(tr.position.lat), 40.3);

  const list = (await get('disp', '/api/v1/core/orders')).body;
  const mine = list.find((x) => x.id === o.id);
  assert.strictEqual(Number(mine.driver.position.lng), 66.1, "buyurtmalar ro'yxatida mashina joylashuvi");
  assert.strictEqual((await get('drv', '/api/v1/core/orders/' + o.id + '/track')).status, 200, "haydovchi o'z reysini ko'radi");
  assert.strictEqual((await get('other', '/api/v1/core/orders/' + o.id + '/track')).status, 404, "boshqa korxona ko'rmaydi");
  assert.strictEqual((await get('disp', '/api/v1/core/orders/not-a-uuid/track')).status, 400);

  // Yetkazilgandan keyin joylashuv yashirinadi, iz qoladi
  assert.strictEqual((await post('drv', '/api/v1/core/orders/' + o.id + '/status', { status: 'delivered' })).status, 200);
  const done = (await get('disp', '/api/v1/core/orders')).body.find((x) => x.id === o.id);
  assert.strictEqual(done.driver.position, null, "yetkazilgan reysda haydovchi joylashuvi ko'rsatilmaydi");
  assert.strictEqual((await get('disp', '/api/v1/core/orders/' + o.id + '/track')).body.points.length, 2);
});
