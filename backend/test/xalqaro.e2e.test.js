/**
 * Xalqaro tashuv, 1-bosqich (migration 015) — haqiqiy Postgres funksiyalari bilan (TEST_DATABASE_URL bo'lmasa PGlite).
 *
 * Tekshiriladi: e'londa mamlakat/valyuta/Incoterms/hajm/joy/ADR, noto'g'ri qiymatda hech narsa yozilmasligi,
 * eski (ichki) so'rovlar standart qiymatda qolishi, taklif e'lon valyutasida, buyurtmaga avtomatik o'tishi,
 * buyurtmada xalqaro maydonlarni tahrirlash (rollar, kompaniya chegarasi), CMR PDF (rollar, haydovchi faqat
 * o'z reysi), xalqaro hujjatlar va muddat eslatmasi.
 */
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const rpc = require('../src/modules/distribution/rpc');
const { cmrFields } = require('../src/documents/cmr');

const M = '22222222-0000-0000-0000-000000000001';  // Navoiy Un Zavodi (yuk beruvchi)
const T1 = '11111111-0000-0000-0000-000000000001'; // Navoiy Trans (hamkor)
const T2 = '11111111-0000-0000-0000-000000000002'; // Buxoro Logistik (hamkor)
const U = (n) => `aaaaaaaa-0000-0000-0000-0000000000${n}`;
const D = (n) => `bbbbbbbb-0000-0000-0000-0000000000${n}`;
const V = (n) => `cccccccc-0000-0000-0000-0000000000${n}`;
const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const inDays = (d) => new Date(Date.now() + d * 86400e3).toISOString().slice(0, 10);

/** supertest: PDF javobini Buffer sifatida olish */
function binary(res, cb) {
  const chunks = [];
  res.on('data', (c) => chunks.push(Buffer.from(c)));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
}

test('Xalqaro tashuv, 1-bosqich', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());

  const tok = {
    shp: tokenFor({ userId: U('31'), role: 'cargo_owner', companyId: M }),
    t1: tokenFor({ userId: U('03'), role: 'dispatcher', companyId: T1 }),
    t2: tokenFor({ userId: U('04'), role: 'dispatcher', companyId: T2 }),
    drv11: tokenFor({ userId: U('11'), role: 'driver', companyId: T1 }),
    drv13: tokenFor({ userId: U('13'), role: 'driver', companyId: T1 }),
    drv16: tokenFor({ userId: U('16'), role: 'driver', companyId: T2 }),
  };
  const call = (who, method, path, body, headers = {}) => {
    let r = request(app)[method](path).set('Authorization', `Bearer ${tok[who]}`);
    for (const [k, v] of Object.entries(headers)) r = r.set(k, v);
    return body === undefined ? r : r.send(body);
  };
  const base = { cargo_name: 'Paxta tolasi', cargo_weight: '20', car_type_needed: 'tent', from_city: 'Navoiy', to_city: 'Almati',
    pickup_date: inHours(24), offer_deadline: inHours(3), targets: [T1, T2] };

  let rid;
  await t.test("e'lon: xalqaro maydonlar saqlanadi va JSON'da qaytadi", async () => {
    const r = await call('shp', 'post', '/api/v1/core/shipper/requests', {
      ...base, kind: 'auction', from_country: 'uz', to_country: 'KZ', currency: 'usd', incoterms: 'DAP',
      cargo_volume: '82.5', cargo_places: '33', adr_class: '3', consignee: 'Almaty Textile LLP, Almaty',
    }, { 'Idempotency-Key': 'intl-1' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    rid = r.body.id;
    assert.strictEqual(r.body.from_country, 'UZ');
    assert.strictEqual(r.body.to_country, 'KZ');
    assert.strictEqual(r.body.international, true);
    assert.strictEqual(r.body.currency, 'USD');
    assert.strictEqual(r.body.incoterms, 'DAP');
    assert.strictEqual(Number(r.body.cargo_volume), 82.5);
    assert.strictEqual(r.body.cargo_places, 33);
    assert.strictEqual(r.body.adr_class, '3');
    assert.strictEqual(r.body.consignee, 'Almaty Textile LLP, Almaty');
    // Idempotent qayta yuborish: bir xil e'lon, maydonlar o'zgarmaydi
    const again = await call('shp', 'post', '/api/v1/core/shipper/requests', { ...base, currency: 'EUR' }, { 'Idempotency-Key': 'intl-1' });
    assert.strictEqual(again.body.id, rid);
    assert.strictEqual(again.body.currency, 'USD');
  });

  await t.test("noto'g'ri qiymat: 400 va hech narsa yozilmaydi", async () => {
    const before = (await db.pool.query('SELECT COUNT(*)::int AS n FROM cargo_requests')).rows[0].n;
    const bad = async (extra, msg) => {
      const r = await call('shp', 'post', '/api/v1/core/shipper/requests', { ...base, ...extra });
      assert.strictEqual(r.status, 400, `${msg}: ${JSON.stringify(r.body)}`);
    };
    await bad({ currency: 'GBP' }, 'valyuta');
    await bad({ incoterms: 'XYZ' }, 'Incoterms');
    await bad({ adr_class: '10' }, 'ADR');
    await bad({ to_country: 'Qozog' }, 'mamlakat');
    await bad({ cargo_places: '0' }, 'joy soni');
    await bad({ cargo_volume: '-3' }, 'hajm');
    const after = (await db.pool.query('SELECT COUNT(*)::int AS n FROM cargo_requests')).rows[0].n;
    assert.strictEqual(after, before, "xato bo'lsa e'lon yaratilmaydi");
  });

  await t.test("ichki (eski) e'lon: standart UZ, UZS", async () => {
    const r = await call('shp', 'post', '/api/v1/core/shipper/requests', { ...base, to_city: 'Toshkent', kind: 'fixed', price: '7000000' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.strictEqual(r.body.from_country, 'UZ');
    assert.strictEqual(r.body.to_country, 'UZ');
    assert.strictEqual(r.body.currency, 'UZS');
    assert.strictEqual(r.body.international, false);
    assert.strictEqual(r.body.incoterms, null);
    const demo = (await call('shp', 'get', '/api/v1/core/shipper/requests')).body.find((x) => x.id === 'dddddddd-0000-0000-0000-000000000002');
    assert.ok(demo, "demo so'rov");
    assert.strictEqual(demo.currency, 'UZS', "eski so'rovlar so'mda qoladi");
  });

  let offerT1;
  await t.test("logistika: inbox'da xalqaro maydonlar, taklif e'lon valyutasida", async () => {
    const inbox = (await call('t1', 'get', '/api/v1/core/cargo-requests')).body;
    const mine = inbox.find((x) => x.id === rid);
    assert.ok(mine, 'inbox');
    assert.strictEqual(mine.currency, 'USD');
    assert.strictEqual(mine.to_country, 'KZ');
    const o = await call('t1', 'post', `/api/v1/core/cargo-requests/${rid}/offer`, { price_base: '2500' });
    assert.strictEqual(o.status, 200, JSON.stringify(o.body));
    assert.strictEqual(o.body.my_offer.currency, 'USD');
    const full = (await call('shp', 'get', `/api/v1/core/shipper/requests/${rid}`)).body;
    offerT1 = full.offers[0].id;
    assert.strictEqual(full.offers[0].currency, 'USD');
    assert.strictEqual(Number(full.offers[0].price_total), 2500);
  });

  let orderId;
  await t.test('taklif tanlanganda buyurtma xalqaro maydonlarni oladi', async () => {
    const a = await call('shp', 'post', `/api/v1/core/shipper/offers/${offerT1}/accept`);
    assert.strictEqual(a.status, 200, JSON.stringify(a.body));
    orderId = a.body.order.id;
    const o = (await call('t1', 'get', `/api/v1/core/orders/${orderId}`)).body;
    assert.strictEqual(o.currency, 'USD');
    assert.strictEqual(o.from_country, 'UZ');
    assert.strictEqual(o.to_country, 'KZ');
    assert.strictEqual(o.incoterms, 'DAP');
    assert.strictEqual(o.cargo_places, 33);
    assert.strictEqual(o.adr_class, '3');
    assert.strictEqual(o.international, true);
    assert.strictEqual(Number(o.price), 2500);
  });

  await t.test('buyurtmada xalqaro maydonlarni tahrirlash: rollar va kompaniya chegarasi', async () => {
    const r = await call('t1', 'put', `/api/v1/core/orders/${orderId}/intl`, { exchange_rate: '12650.5', incoterms: 'cpt' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(Number(r.body.exchange_rate), 12650.5);
    assert.strictEqual(r.body.incoterms, 'CPT');
    assert.strictEqual(r.body.currency, 'USD', "berilmagan maydon o'zgarmaydi");
    assert.strictEqual((await call('t2', 'put', `/api/v1/core/orders/${orderId}/intl`, { incoterms: 'EXW' })).status, 404, 'boshqa kompaniya');
    assert.strictEqual((await call('shp', 'put', `/api/v1/core/orders/${orderId}/intl`, { incoterms: 'EXW' })).status, 403, 'yuk beruvchi');
    assert.strictEqual((await call('drv11', 'put', `/api/v1/core/orders/${orderId}/intl`, { incoterms: 'EXW' })).status, 403, 'haydovchi');
    assert.strictEqual((await call('t1', 'put', `/api/v1/core/orders/${orderId}/intl`, { adr_class: '11' })).status, 400);
    assert.strictEqual((await call('t1', 'put', `/api/v1/core/orders/${orderId}/intl`, { exchange_rate: 'abc' })).status, 400);
  });

  await t.test("dispetcher to'g'ridan-to'g'ri xalqaro buyurtma ochadi", async () => {
    const r = await call('t1', 'post', '/api/v1/core/orders', { cargo_name: 'Mis sim', cargo_weight: '18', from_city: 'Navoiy', to_city: 'Moskva',
      price: '4200', from_country: 'UZ', to_country: 'RU', currency: 'USD', incoterms: 'FCA', cargo_places: '12' }, { 'Idempotency-Key': 'intl-order-1' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.strictEqual(r.body.to_country, 'RU');
    assert.strictEqual(r.body.currency, 'USD');
    assert.strictEqual(r.body.incoterms, 'FCA');
    const plain = await call('t1', 'post', '/api/v1/core/orders', { cargo_name: 'Un', from_city: 'Navoiy', to_city: 'Buxoro' });
    assert.strictEqual(plain.status, 201, JSON.stringify(plain.body));
    assert.strictEqual(plain.body.currency, 'UZS');
    assert.strictEqual(plain.body.international, false);
    assert.strictEqual((await call('t1', 'post', '/api/v1/core/orders', { cargo_name: 'X', from_city: 'A', to_city: 'B', currency: 'BTC' })).status, 400);
  });

  await t.test("CMR PDF: dispetcher va o'z reysidagi haydovchi; boshqalar yo'q", async () => {
    const as = await call('t1', 'post', `/api/v1/core/orders/${orderId}/assign`, { driver_id: D('11'), vehicle_id: V('01') });
    assert.strictEqual(as.status, 200, JSON.stringify(as.body));
    const pdf = await call('t1', 'get', `/api/v1/core/orders/${orderId}/cmr.pdf`).buffer(true).parse(binary);
    assert.strictEqual(pdf.status, 200);
    assert.match(pdf.headers['content-type'], /application\/pdf/);
    assert.match(pdf.headers['content-disposition'], /attachment; filename="CMR-KRV-\d+\.pdf"/);
    assert.strictEqual(pdf.body.slice(0, 5).toString(), '%PDF-');
    assert.ok(pdf.body.length > 5000, "shrift bilan to'liq PDF");
    const en = await call('t1', 'get', `/api/v1/core/orders/${orderId}/cmr.pdf?lang=en`).buffer(true).parse(binary);
    assert.strictEqual(en.status, 200);
    const drv = await call('drv11', 'get', `/api/v1/core/orders/${orderId}/cmr.pdf`).buffer(true).parse(binary);
    assert.strictEqual(drv.status, 200, "o'z reysi");
    assert.strictEqual((await call('drv13', 'get', `/api/v1/core/orders/${orderId}/cmr.pdf`)).status, 404, 'boshqa haydovchi reysi');
    assert.strictEqual((await call('drv16', 'get', `/api/v1/core/orders/${orderId}/cmr.pdf`)).status, 404, 'boshqa kompaniya');
    assert.strictEqual((await call('t2', 'get', `/api/v1/core/orders/${orderId}/cmr.pdf`)).status, 404);
    assert.strictEqual((await call('shp', 'get', `/api/v1/core/orders/${orderId}/cmr.pdf`)).status, 403);
    assert.strictEqual((await call('t1', 'get', '/api/v1/core/orders/abc/cmr.pdf')).status, 400);
  });

  await t.test("CMR kataklari: buyurtma ma'lumotidan to'ldiriladi", async () => {
    const { rows } = await db.pool.query('SELECT core_order_cmr($1::jsonb, $2::uuid) AS j',
      [JSON.stringify({ company_id: T1, user_id: U('03'), role: 'dispatcher' }), orderId]);
    const data = rows[0].j;
    assert.match(data.cmr_no, /^CMR-KRV-/);
    assert.strictEqual(data.sender.name, 'Navoiy Un Zavodi');
    const ru = cmrFields(data, 'ru');
    assert.match(ru.b1, /Navoiy Un Zavodi/);
    assert.match(ru.b1, /Узбекистан/);
    assert.match(ru.b2, /Almaty Textile LLP/);
    assert.match(ru.b2, /Казахстан/);
    assert.match(ru.b3, /Almati, Казахстан/);
    assert.strictEqual(ru.b7, '33');
    assert.strictEqual(ru.b9, 'Paxta tolasi');
    assert.strictEqual(ru.b11, '20 000');
    assert.strictEqual(ru.b12, '82.5');
    assert.match(ru.b13, /: 3$/);
    assert.strictEqual(ru.b14, 'CPT Almati');
    assert.match(ru.b16, /85 A 123 BC/);
    assert.match(ru.b19, /Фрахт: 2 500 USD/);
    assert.match(ru.b19, /1 USD = 12650.5 UZS/);
    const en = cmrFields(data, 'en');
    assert.match(en.b2, /Kazakhstan/);
    assert.match(en.b19, /Freight: 2 500 USD/);
    const empty = cmrFields({ cmr_no: 'CMR-1' }, 'ru');
    assert.strictEqual(empty.b11, '');
    assert.match(empty.b13, /неопасный/i);
  });

  await t.test('hujjatlar: xalqaro turlar, muddat holati va eslatma', async () => {
    const types = (await call('t1', 'get', '/api/v1/core/documents/types')).body;
    const codes = types.map((x) => x.code);
    for (const c of ['intl_license', 'visa', 'green_card', 'cemt_permit', 'bilateral_permit', 'tir_permit']) assert.ok(codes.includes(c), c);
    assert.ok(types.find((x) => x.code === 'visa').intl);
    assert.strictEqual(types.find((x) => x.code === 'green_card').name_ru, 'Зелёная карта');

    const save = (who, b) => call(who, 'post', '/api/v1/core/documents', b);
    let r = await save('t1', { owner_type: 'driver', owner_id: D('11'), doc_type: 'visa', number: 'KZ-123', expiry_date: inDays(10) });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.strictEqual(r.body.state, 'soon');
    assert.strictEqual(r.body.days_left, 10);
    assert.strictEqual(r.body.intl, true);
    // Shu tur qayta saqlansa: yangi yozuv emas, yangilanadi
    r = await save('t1', { owner_type: 'driver', owner_id: D('11'), doc_type: 'visa', number: 'KZ-124', expiry_date: inDays(200) });
    assert.strictEqual(r.body.state, 'ok');
    assert.strictEqual(r.body.number, 'KZ-124');
    r = await save('t1', { owner_type: 'vehicle', owner_id: V('01'), doc_type: 'green_card', expiry_date: inDays(-2) });
    assert.strictEqual(r.body.state, 'expired');
    r = await save('t1', { owner_type: 'vehicle', owner_id: V('03'), doc_type: 'cemt_permit', expiry_date: inDays(20) });
    assert.strictEqual(r.body.state, 'soon');

    assert.strictEqual((await save('t1', { owner_type: 'driver', owner_id: D('11'), doc_type: 'green_card' })).status, 400, 'tur va egasi mos emas');
    assert.strictEqual((await save('t1', { owner_type: 'driver', owner_id: D('11'), doc_type: 'nomalum' })).status, 400);
    assert.strictEqual((await save('t1', { owner_type: 'driver', owner_id: D('16'), doc_type: 'visa' })).status, 404, 'boshqa kompaniya haydovchisi');
    assert.strictEqual((await save('t1', { owner_type: 'driver', owner_id: D('11'), doc_type: 'visa', expiry_date: '10.05.2027' })).status, 400);
    assert.strictEqual((await save('drv11', { owner_type: 'driver', owner_id: D('11'), doc_type: 'visa' })).status, 403);

    const soon = (await call('t1', 'get', '/api/v1/core/documents?expiring=30')).body;
    assert.deepStrictEqual(soon.map((x) => x.doc_type).sort(), ['cemt_permit', 'green_card']);
    assert.strictEqual(soon[0].doc_type, 'green_card', "muddati o'tgani birinchi");
    const all = (await call('t1', 'get', '/api/v1/core/documents')).body;
    assert.strictEqual(all.length, 3);
    assert.deepStrictEqual((await call('t2', 'get', '/api/v1/core/documents')).body, [], "boshqa kompaniya ko'rmaydi");
    // Haydovchi: o'z hujjati va o'z mashinasiniki
    const mine = (await call('drv11', 'get', '/api/v1/core/documents')).body.map((x) => x.doc_type).sort();
    assert.deepStrictEqual(mine, ['green_card', 'visa']);
    assert.strictEqual((await call('t1', 'get', '/api/v1/core/documents?expiring=abc')).status, 400);
    assert.strictEqual((await call('shp', 'get', '/api/v1/core/documents')).status, 403);
  });
});
