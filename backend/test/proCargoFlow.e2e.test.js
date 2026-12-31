/**
 * Professional dizayn oqimi (migration 012): aniq narx yoki auksion e'lon.
 *  - aniq narx: birinchi qabul qilgan dispetcher oladi, boshqasida "band"; telefon faqat olganda ochiladi;
 *    narx kelishilmasa boshqa hamkorlarga uzatiladi; kelishilsa buyurtma ochiladi
 *  - auksion: dispetcherlar takliflar soni va eng past narxni ko'radi (kimligini emas),
 *    yuk beruvchi tanlaganda yutgan dispetcherga telefon ochiladi
 */
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const rpc = require('../src/modules/distribution/rpc');

const M = '22222222-0000-0000-0000-000000000001';  // yuk beruvchi
const T1 = '11111111-0000-0000-0000-000000000001'; // hamkor 1
const T2 = '11111111-0000-0000-0000-000000000002'; // hamkor 2
const U = (n) => `aaaaaaaa-0000-0000-0000-0000000000${n}`;
const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();

test("Aniq narx va auksion e'lonlari", async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());
  const tok = {
    shp: tokenFor({ userId: U('31'), role: 'cargo_owner', companyId: M }),
    t1: tokenFor({ userId: U('03'), role: 'dispatcher', companyId: T1 }),
    t2: tokenFor({ userId: U('04'), role: 'dispatcher', companyId: T2 }),
  };
  const call = (who, method, path, body) => {
    const r = request(app)[method](path).set('Authorization', `Bearer ${tok[who]}`);
    return body === undefined ? r : r.send(body);
  };
  const inbox = async (who, id) => (await call(who, 'get', '/api/v1/core/cargo-requests')).body.find((r) => r.id === id);
  const base = { cargo_name: 'Sement', cargo_weight: '22', from_city: 'Navoiy', to_city: 'Jizzax', car_type_needed: 'tent',
    contact_phone: '+998 90 000 00 01', pickup_date: inHours(30), offer_deadline: inHours(20), targets: [T1, T2] };

  await t.test("aniq narxda narx majburiy; noto'g'ri tur rad etiladi", async () => {
    const r = await call('shp', 'post', '/api/v1/core/shipper/requests', { ...base, kind: 'fixed' });
    assert.strictEqual(r.status, 400, JSON.stringify(r.body));
    assert.strictEqual((await call('shp', 'post', '/api/v1/core/shipper/requests', { ...base, kind: 'birja', price: '100' })).status, 400);
  });

  let fid;
  await t.test("aniq narx: birinchi qabul qilgan oladi, telefon faqat unga ochiladi", async () => {
    const c = await call('shp', 'post', '/api/v1/core/shipper/requests', { ...base, kind: 'fixed', price: '4800000' });
    assert.strictEqual(c.status, 201, JSON.stringify(c.body));
    fid = c.body.id;
    assert.strictEqual(c.body.kind, 'fixed');
    assert.strictEqual(Number(c.body.price), 4800000);

    const before = await inbox('t1', fid);
    assert.strictEqual(before.contact_phone, null, "qabul qilishdan oldin telefon yashirin");
    assert.strictEqual(before.mine, false);
    assert.strictEqual(before.best_price, null, 'aniq narxda eng past taklif yo\'q');
    assert.strictEqual((await call('t1', 'post', `/api/v1/core/cargo-requests/${fid}/offer`, { price_base: '4000000' })).status, 409,
      'aniq narxli e\'longa taklif berilmaydi');

    const [a, b] = await Promise.all([
      call('t1', 'post', `/api/v1/core/cargo-requests/${fid}/claim`),
      call('t2', 'post', `/api/v1/core/cargo-requests/${fid}/claim`),
    ]);
    const winners = [a, b].filter((x) => x.status === 200);
    assert.strictEqual(winners.length, 1, `bitta g'olib: ${a.status} ${b.status}`);
    const winner = a.status === 200 ? 't1' : 't2';
    const loser = winner === 't1' ? 't2' : 't1';
    // soddalik uchun keyingi qadamlarda t1 g'olib bo'lishi kerak: kerak bo'lsa uzatib qaytaramiz
    const w = await inbox(winner, fid);
    assert.strictEqual(w.mine, true);
    assert.strictEqual(w.contact_phone, '+998 90 000 00 01');
    const l = await inbox(loser, fid);
    assert.strictEqual(l.claimed_by_other, true);
    assert.ok(l.claimed_by_name);
    assert.strictEqual(l.contact_phone, null);
    assert.strictEqual((await call(loser, 'post', `/api/v1/core/cargo-requests/${fid}/claim`)).status, 409);
    assert.strictEqual((await call(loser, 'post', `/api/v1/core/cargo-requests/${fid}/deal`, {})).status, 409);

    // narx kelishilmadi → uzatadi; endi ikkinchisi qabul qila oladi, birinchisi qayta qabul qilolmaydi
    const p = await call(winner, 'post', `/api/v1/core/cargo-requests/${fid}/pass`, { note: 'Narx kelishilmadi' });
    assert.strictEqual(p.status, 200, JSON.stringify(p.body));
    assert.strictEqual(p.body.passed_by_me, true);
    assert.strictEqual(p.body.contact_phone, null, 'uzatgach telefon yana yashirin');
    assert.strictEqual((await call(winner, 'post', `/api/v1/core/cargo-requests/${fid}/claim`)).status, 409);
    assert.strictEqual((await call(loser, 'post', `/api/v1/core/cargo-requests/${fid}/claim`)).status, 200);
    const full = await call('shp', 'get', `/api/v1/core/shipper/requests/${fid}`);
    assert.strictEqual(full.body.passed.length, 1);
    assert.strictEqual(full.body.claimed_by.id, loser === 't1' ? T1 : T2);

    // e'lon narxida kelishildi → darhol buyurtma
    const d = await call(loser, 'post', `/api/v1/core/cargo-requests/${fid}/deal`, {});
    assert.strictEqual(d.status, 200, JSON.stringify(d.body));
    assert.strictEqual(d.body.status, 'awarded');
    assert.ok(d.body.order && d.body.order.order_no);
    const orders = await call(loser, 'get', '/api/v1/core/orders');
    const o = orders.body.find((x) => x.id === d.body.order.id);
    assert.strictEqual(Number(o.price), 4800000);
    assert.strictEqual(o.status, 'pending');
    assert.strictEqual(o.customer_phone, '+998 90 000 00 01');
    const again = await call(loser, 'post', `/api/v1/core/cargo-requests/${fid}/deal`, {});
    assert.strictEqual(again.body.order.id, d.body.order.id, 'qayta bosilsa ikkinchi buyurtma yo\'q');
    const shp = await call('shp', 'get', `/api/v1/core/shipper/requests/${fid}`);
    assert.strictEqual(Number(shp.body.accepted_offer.price_total), 4800000);
  });

  await t.test("auksion: eng past narx va takliflar soni ko'rinadi, telefon yutgandagina", async () => {
    const c = await call('shp', 'post', '/api/v1/core/shipper/requests', { ...base, kind: 'auction', price: '4000000', to_city: 'Buxoro' });
    assert.strictEqual(c.status, 201, JSON.stringify(c.body));
    const id = c.body.id;
    assert.strictEqual((await call('t1', 'post', `/api/v1/core/cargo-requests/${id}/claim`)).status, 409, 'auksionda qabul emas, taklif');
    await call('t1', 'post', `/api/v1/core/cargo-requests/${id}/offer`, { price_base: '3900000' });
    const o2 = await call('t2', 'post', `/api/v1/core/cargo-requests/${id}/offer`, { price_base: '3850000' });
    assert.strictEqual(o2.status, 200, JSON.stringify(o2.body));
    const v1 = await inbox('t1', id);
    assert.strictEqual(Number(v1.best_price), 3850000);
    assert.strictEqual(Number(v1.offers_count), 2);
    assert.strictEqual(v1.offers, undefined, 'raqobatchilar ro\'yxati ko\'rinmaydi');
    assert.strictEqual(v1.contact_phone, null);

    const accept = await call('shp', 'post', `/api/v1/core/shipper/offers/${o2.body.my_offer.id}/accept`);
    assert.strictEqual(accept.status, 200, JSON.stringify(accept.body));
    const won = await inbox('t2', id);
    assert.strictEqual(won.mine, true);
    assert.strictEqual(won.contact_phone, '+998 90 000 00 01');
    const lost = await inbox('t1', id);
    assert.strictEqual(lost.awarded_other, true);
    assert.strictEqual(lost.contact_phone, null);
  });
});

test("Aniq narx: boshqa narx kelishilsa yuk beruvchi tasdiqlaydi yoki rad etadi", async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());
  const tok = {
    shp: tokenFor({ userId: U('31'), role: 'cargo_owner', companyId: M }),
    t1: tokenFor({ userId: U('03'), role: 'dispatcher', companyId: T1 }),
    t2: tokenFor({ userId: U('04'), role: 'dispatcher', companyId: T2 }),
  };
  const call = (who, method, path, body) => {
    const r = request(app)[method](path).set('Authorization', 'Bearer ' + tok[who]);
    return body === undefined ? r : r.send(body);
  };
  const base = { cargo_name: 'Sement', cargo_weight: '22', from_city: 'Navoiy', to_city: 'Toshkent', contact_phone: '+998 90 000 00 02',
    pickup_date: inHours(30), offer_deadline: inHours(20), targets: [T1, T2], kind: 'fixed', price: '7000000' };
  const id = (await call('shp', 'post', '/api/v1/core/shipper/requests', base)).body.id;

  assert.strictEqual((await call('t1', 'post', '/api/v1/core/cargo-requests/' + id + '/claim')).status, 200);
  let full = (await call('shp', 'get', '/api/v1/core/shipper/requests/' + id)).body;
  assert.ok(full.claimed_dispatcher, "yuk beruvchi qabul qilgan dispetcherni ko'radi");
  const prop = await call('t1', 'post', '/api/v1/core/cargo-requests/' + id + '/deal', { price: '7400000' });
  assert.strictEqual(prop.status, 200, JSON.stringify(prop.body));
  assert.strictEqual(prop.body.status, 'open', "boshqa narx: buyurtma hali ochilmaydi");
  full = (await call('shp', 'get', '/api/v1/core/shipper/requests/' + id)).body;
  const offer = full.offers.find((f) => f.status === 'active');
  assert.strictEqual(Number(offer.price_total), 7400000);
  assert.ok(offer.dispatcher, 'taklifda dispetcher ismi');

  const rej = await call('shp', 'post', '/api/v1/core/shipper/offers/' + offer.id + '/reject', { note: 'Qimmat' });
  assert.strictEqual(rej.status, 200, JSON.stringify(rej.body));
  assert.strictEqual(rej.body.claimed_by, null, "rad etilgach yuk boshqa hamkorlarga qaytdi");
  assert.strictEqual((await call('t1', 'post', '/api/v1/core/cargo-requests/' + id + '/claim')).status, 409, 'rad etilgan kompaniya qayta ololmaydi');

  assert.strictEqual((await call('t2', 'post', '/api/v1/core/cargo-requests/' + id + '/claim')).status, 200);
  await call('t2', 'post', '/api/v1/core/cargo-requests/' + id + '/deal', { price: '7200000' });
  full = (await call('shp', 'get', '/api/v1/core/shipper/requests/' + id)).body;
  const o2 = full.offers.find((f) => f.status === 'active');
  const acc = await call('shp', 'post', '/api/v1/core/shipper/offers/' + o2.id + '/accept');
  assert.strictEqual(acc.status, 200, JSON.stringify(acc.body));
  assert.strictEqual(acc.body.status, 'awarded');
  assert.strictEqual(Number(acc.body.order.price), 7200000);
  const inbox = (await call('t2', 'get', '/api/v1/core/cargo-requests')).body.find((r) => r.id === id);
  assert.strictEqual(inbox.mine, true);
  assert.strictEqual(inbox.contact_phone, '+998 90 000 00 02');
});
