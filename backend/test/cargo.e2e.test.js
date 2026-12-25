/**
 * Yuk beruvchi so'rovlari va logistika takliflari (/api/v1/core/shipper, /api/v1/core/cargo-requests) —
 * haqiqiy Postgres funksiyalari bilan (migration 011). TEST_DATABASE_URL bo'lmasa o'rnatilgan PGlite.
 *
 * Tekshiriladi: rollar, faqat hamkorlarga yuborish (D-002), raqobatchi narxi ko'rinmasligi, idempotentlik,
 * taklifni tanlashda bitta buyurtma, dispetcher biriktirgach yuk beruvchi holat va haydovchini ko'rishi,
 * muddat, bekor qilish, taklifni qaytarib olish.
 */
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const rpc = require('../src/modules/distribution/rpc');

const M = '22222222-0000-0000-0000-000000000001';  // Navoiy Un Zavodi (yuk beruvchi)
const T1 = '11111111-0000-0000-0000-000000000001'; // Navoiy Trans (hamkor)
const T2 = '11111111-0000-0000-0000-000000000002'; // Buxoro Logistik (hamkor)
const U = (n) => `aaaaaaaa-0000-0000-0000-0000000000${n}`;
const D = (n) => `bbbbbbbb-0000-0000-0000-0000000000${n}`;
const V = (n) => `cccccccc-0000-0000-0000-0000000000${n}`;
const OPEN = 'dddddddd-0000-0000-0000-000000000002';
const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();

test("Yuk beruvchi so'rovi senariysi", async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());

  const tok = {
    shp: tokenFor({ userId: U('31'), role: 'cargo_owner', companyId: M }),
    t1: tokenFor({ userId: U('03'), role: 'dispatcher', companyId: T1 }),
    t2: tokenFor({ userId: U('04'), role: 'dispatcher', companyId: T2 }),
    own: tokenFor({ userId: U('02'), role: 'dispatcher', companyId: M }),
    drv16: tokenFor({ userId: U('16'), role: 'driver', companyId: T2 }),
  };
  const call = (who, method, path, body, headers = {}) => {
    let r = request(app)[method](path).set('Authorization', `Bearer ${tok[who]}`);
    for (const [k, v] of Object.entries(headers)) r = r.set(k, v);
    return body === undefined ? r : r.send(body);
  };

  await t.test("hamkorlar va demo so'rovlar; boshqa rollar kira olmaydi", async () => {
    const p = await call('shp', 'get', '/api/v1/core/shipper/partners');
    assert.strictEqual(p.status, 200, JSON.stringify(p.body));
    assert.deepStrictEqual(p.body.map((x) => x.id).sort(), [T1, T2]);
    const list = await call('shp', 'get', '/api/v1/core/shipper/requests');
    assert.strictEqual(list.status, 200, JSON.stringify(list.body));
    const open = list.body.find((r) => r.id === OPEN);
    assert.strictEqual(open.status, 'open');
    const full = await call('shp', 'get', `/api/v1/core/shipper/requests/${OPEN}`);
    assert.strictEqual(full.body.offers.length, 2);
    assert.strictEqual(full.body.route_history.count, 1, "shu yo'nalishdagi oldingi narx");
    assert.strictEqual((await call('t1', 'get', '/api/v1/core/shipper/requests')).status, 403);
    assert.strictEqual((await call('shp', 'get', '/api/v1/core/cargo-requests')).status, 403);
  });

  let rid;
  await t.test("so'rov yaratish: faqat hamkorlarga, idempotent, sana tekshiruvi", async () => {
    const body = { cargo_name: 'Un', cargo_weight: '20', car_type_needed: 'tent', from_city: 'Navoiy', to_city: 'Toshkent',
      pickup_date: inHours(24), offer_deadline: inHours(3), targets: [T1, T2] };
    const r = await call('shp', 'post', '/api/v1/core/shipper/requests', body, { 'Idempotency-Key': 'cargo-test-1' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.match(r.body.request_no, /^Y-/);
    rid = r.body.id;
    const again = await call('shp', 'post', '/api/v1/core/shipper/requests', body, { 'Idempotency-Key': 'cargo-test-1' });
    assert.strictEqual(again.body.id, rid);
    const bad = (b) => call('shp', 'post', '/api/v1/core/shipper/requests', { cargo_name: 'X', from_city: 'A', to_city: 'B', ...b });
    assert.strictEqual((await bad({ targets: [M] })).status, 403, "hamkor bo'lmagan korxonaga yuborilmaydi");
    assert.strictEqual((await bad({ targets: [] })).status, 400);
    assert.strictEqual((await bad({ targets: ['abc'] })).status, 400);
    assert.strictEqual((await bad({ targets: [T1], offer_deadline: inHours(-1) })).status, 400);
    assert.strictEqual((await bad({ targets: [T1], pickup_date: inHours(1), offer_deadline: inHours(2) })).status, 400);
  });

  let offerT2;
  await t.test("logistika: inbox, taklif, yangilash; raqobatchi narxi ko'rinmaydi", async () => {
    const inbox = await call('t1', 'get', '/api/v1/core/cargo-requests');
    assert.strictEqual(inbox.status, 200, JSON.stringify(inbox.body));
    assert.ok(inbox.body.find((r) => r.id === rid));
    assert.ok(inbox.body.every((r) => r.offers === undefined), "boshqa takliflar ko'rinmaydi");
    assert.strictEqual((await call('own', 'get', '/api/v1/core/cargo-requests')).body.length, 0);

    const o1 = await call('t1', 'post', `/api/v1/core/cargo-requests/${rid}/offer`, { price_base: '5200000', price_loading: '200000', price_docs: '50000' });
    assert.strictEqual(o1.status, 200, JSON.stringify(o1.body));
    assert.strictEqual(Number(o1.body.my_offer.price_total), 5450000);
    await call('t2', 'post', `/api/v1/core/cargo-requests/${rid}/offer`, { price_base: '5000000' });
    const o2 = await call('t2', 'post', `/api/v1/core/cargo-requests/${rid}/offer`, { price_base: '4900000', price_loading: '100000' });
    assert.strictEqual(Number(o2.body.my_offer.price_total), 5000000);
    offerT2 = o2.body.my_offer.id;
    assert.strictEqual((await call('own', 'post', `/api/v1/core/cargo-requests/${rid}/offer`, { price_base: '1000' })).status, 404);
    assert.strictEqual((await call('t1', 'post', `/api/v1/core/cargo-requests/${rid}/offer`, { price_base: '0' })).status, 400);
  });

  let oid;
  await t.test('taklifni tanlash: bitta buyurtma, qolganlari rad etiladi', async () => {
    const get = await call('shp', 'get', `/api/v1/core/shipper/requests/${rid}`);
    assert.deepStrictEqual(get.body.offers.map((f) => Number(f.price_total)).sort(), [5000000, 5450000]);
    assert.strictEqual((await call('t1', 'post', `/api/v1/core/shipper/offers/${offerT2}/accept`)).status, 403);
    const a = await call('shp', 'post', `/api/v1/core/shipper/offers/${offerT2}/accept`);
    assert.strictEqual(a.status, 200, JSON.stringify(a.body));
    assert.strictEqual(a.body.status, 'awarded');
    assert.strictEqual(a.body.order.status, 'pending');
    oid = a.body.order.id;
    const again = await call('shp', 'post', `/api/v1/core/shipper/offers/${offerT2}/accept`);
    assert.strictEqual(again.body.order.id, oid, 'takror bosilsa yangi buyurtma ochilmaydi');
    assert.strictEqual(a.body.offers.find((f) => f.carrier.id === T1).status, 'rejected');
    assert.strictEqual((await call('t1', 'post', `/api/v1/core/cargo-requests/${rid}/offer`, { price_base: '1000' })).status, 409);
    assert.strictEqual((await call('shp', 'post', `/api/v1/core/shipper/requests/${rid}/cancel`, { note: 'x' })).status, 409);
  });

  await t.test("dispetcher biriktiradi, haydovchi yo'lga chiqadi, yuk beruvchi kuzatadi", async () => {
    const o = await call('t2', 'get', `/api/v1/core/orders/${oid}`);
    assert.strictEqual(o.status, 200, JSON.stringify(o.body));
    assert.strictEqual(Number(o.body.price), 5000000);
    assert.strictEqual((await call('t1', 'get', `/api/v1/core/orders/${oid}`)).status, 404);
    const as = await call('t2', 'post', `/api/v1/core/orders/${oid}/assign`, { driver_id: D('16'), vehicle_id: V('07') });
    assert.strictEqual(as.status, 200, JSON.stringify(as.body));
    const ld = await call('t2', 'post', `/api/v1/core/orders/${oid}/status`, { status: 'loading' });
    assert.strictEqual(ld.status, 200, JSON.stringify(ld.body));
    const rd = await call('drv16', 'post', `/api/v1/core/orders/${oid}/status`, { status: 'on_road' });
    assert.strictEqual(rd.status, 200, JSON.stringify(rd.body));
    const r = await call('shp', 'get', `/api/v1/core/shipper/requests/${rid}`);
    assert.strictEqual(r.body.order.status, 'on_road');
    assert.strictEqual(r.body.order.vehicle.plate_number, '80 G 444 HI');
    assert.ok(r.body.order.driver.name);
    assert.ok(r.body.order.history.length >= 4);
  });

  await t.test('bekor qilish, muddat va taklifni qaytarib olish', async () => {
    const r2 = await call('shp', 'post', '/api/v1/core/shipper/requests', { cargo_name: 'Kepak', from_city: 'Navoiy', to_city: 'Buxoro', targets: [T1] });
    assert.strictEqual(r2.status, 201, JSON.stringify(r2.body));
    assert.strictEqual((await call('shp', 'post', `/api/v1/core/shipper/requests/${r2.body.id}/cancel`, {})).status, 400);
    const c = await call('shp', 'post', `/api/v1/core/shipper/requests/${r2.body.id}/cancel`, { note: "Reja o'zgardi" });
    assert.strictEqual(c.body.status, 'cancelled');

    await db.pool.query(`UPDATE cargo_requests SET offer_deadline = NOW() - interval '1 minute' WHERE id = '${OPEN}'`);
    const exp = await call('shp', 'get', `/api/v1/core/shipper/requests/${OPEN}`);
    assert.strictEqual(exp.body.status, 'expired');
    assert.strictEqual((await call('t1', 'post', `/api/v1/core/cargo-requests/${OPEN}/offer`, { price_base: '1000' })).status, 409);
    const late = await call('shp', 'post', '/api/v1/core/shipper/offers/eeeeeeee-0000-0000-0000-000000000003/accept');
    assert.strictEqual(late.status, 200, JSON.stringify(late.body));
    assert.strictEqual(late.body.status, 'awarded', 'muddat tugagach ham kelgan taklif tanlanadi');

    const r3 = await call('shp', 'post', '/api/v1/core/shipper/requests', { cargo_name: 'Un', from_city: 'Navoiy', to_city: 'Jizzax', targets: [T1] });
    await call('t1', 'post', `/api/v1/core/cargo-requests/${r3.body.id}/offer`, { price_base: '2000000' });
    const w = await call('t1', 'post', `/api/v1/core/cargo-requests/${r3.body.id}/offer/withdraw`);
    assert.strictEqual(w.status, 200, JSON.stringify(w.body));
    assert.strictEqual(w.body.my_offer.status, 'withdrawn');
    const after = await call('shp', 'get', `/api/v1/core/shipper/requests/${r3.body.id}`);
    assert.ok(after.body.offers.every((f) => f.status !== 'active'));
    assert.strictEqual((await call('t1', 'post', `/api/v1/core/cargo-requests/${r3.body.id}/offer/withdraw`)).status, 409);
  });
});
