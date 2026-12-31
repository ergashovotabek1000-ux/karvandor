/**
 * Dispetcher paneli (Professional dizayn) jonli rejimda: haqiqiy API va Postgres (PGlite) bilan.
 * Dizayndagi tugmalar bosiladi: aniq narxli e'lonni qabul qilish → telefon ochiladi → kelishuv → buyurtma;
 * auksionda narx taklifi; boshqa dispetcher olgan e'lon "Band qilingan".
 */
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const { openPanel, supertestApi } = require('./helpers/proPanel');
const rpc = require('../src/modules/distribution/rpc');

const M = '22222222-0000-0000-0000-000000000001';
const T1 = '11111111-0000-0000-0000-000000000001';
const T2 = '11111111-0000-0000-0000-000000000002';
const U = (n) => 'aaaaaaaa-0000-0000-0000-0000000000' + n;
const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();

test('Dispetcher paneli jonli rejimda', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());
  const tok = {
    shp: tokenFor({ userId: U('31'), role: 'cargo_owner', companyId: M }),
    t1: tokenFor({ userId: U('03'), role: 'dispatcher', companyId: T1 }),
    t2: tokenFor({ userId: U('04'), role: 'dispatcher', companyId: T2 }),
  };
  const post = (who, path, body) => request(app).post(path).set('Authorization', 'Bearer ' + tok[who]).send(body);
  const get = (who, path) => request(app).get(path).set('Authorization', 'Bearer ' + tok[who]);
  const base = { cargo_name: 'Sement', cargo_weight: '22', from_city: 'Navoiy', to_city: 'Jizzax', car_type_needed: 'tent',
    contact_phone: '+998 90 111 22 33', pickup_date: inHours(30), offer_deadline: inHours(20), targets: [T1, T2] };
  const fixed = (await post('shp', '/api/v1/core/shipper/requests', { ...base, kind: 'fixed', price: '4800000' })).body;
  const taken = (await post('shp', '/api/v1/core/shipper/requests', { ...base, kind: 'fixed', price: '3000000', to_city: 'Qarshi' })).body;
  const auction = (await post('shp', '/api/v1/core/shipper/requests', { ...base, kind: 'auction', price: '4000000', to_city: 'Buxoro' })).body;
  assert.strictEqual((await post('t2', '/api/v1/core/cargo-requests/' + taken.id + '/claim')).status, 200);

  const p = await openPanel({ dir: 'pro-dispetcher', app: 'dispatcher', token: tok.t1, api: supertestApi(app) });
  t.after(() => p.close());
  try {
    assert.strictEqual(p.w.__dcApp.comp.constructor.name, 'Live', 'jonli komponent ishga tushdi');
    await p.click("Yuk so'rovlari");
    const txt = p.text();
    for (const r of [fixed, taken, auction]) assert.ok(txt.includes(r.request_no), "e'lon ko'rinadi: " + r.request_no);
    assert.ok(!txt.includes('+998 90 111 22 33'), 'qabul qilishdan oldin telefon yashirin');
    assert.ok(p.button('Band qilingan'), "boshqa dispetcher olgan e'lon band");

    await p.click('Qabul qilish');
    await p.flush();
    assert.ok(p.text().includes('+998 90 111 22 33'), 'qabul qilgach telefon ochildi');

    await p.click('Narx kelishildi, buyurtma ochish');
    await p.flush();
    const orders = (await get('t1', '/api/v1/core/orders')).body;
    const o = orders.find((x) => (x.notes || '').includes(fixed.request_no));
    assert.ok(o, 'buyurtma ochildi');
    assert.strictEqual(Number(o.price), 4800000);
    assert.ok(p.text().includes(o.order_no), "buyurtmalar ro'yxatida ko'rinadi");

    await p.click("Yuk so'rovlari");
    const bid = p.$$('#app input[inputmode="numeric"]')[0];
    await p.type(bid, '3 900 000');
    await p.click('Taklif yuborish');
    await p.flush();
    const inbox = (await get('t1', '/api/v1/core/cargo-requests')).body;
    assert.strictEqual(Number(inbox.find((r) => r.id === auction.id).my_offer.price_total), 3900000, 'auksion taklifi yuborildi');
    assert.deepStrictEqual(p.errors, []);
  } catch (e) { console.error(p.errors); throw e; }
});
