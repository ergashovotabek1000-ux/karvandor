/**
 * Marketplace, haydovchi va hududiy reklama — to'liq senariy (haqiqiy Postgres funksiyalari + HTTP API).
 * TEST_DATABASE_URL bo'lmasa o'rnatilgan PGlite ishlatiladi.
 *
 * Do'kon ilovasi (/dokon/, shop endpointlari) 1-yanvar 2027 da olib tashlandi. Tekshiriladi: do'kon endpointlari yo'qligi,
 * sotuvchi qabul qilishi va transport biriktirishi, tenant izolyatsiyasi, haydovchi joylashuvi va yetib kelishi,
 * hududiy reklama (faqat superadmin), transport suratlari, audit.
 */
const test    = require('node:test');
const assert  = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const rpc = require('../src/modules/distribution/rpc');

const M = '22222222-0000-0000-0000-000000000001';   // Navoiy Un Zavodi
const SUT = '33333333-0000-0000-0000-000000000001'; // Zarafshon Sut (DEMO)
const NON = '33333333-0000-0000-0000-000000000003'; // Qiziltepa Non — faqat Qiziltepa
const U = (n) => `aaaaaaaa-0000-0000-0000-0000000000${n}`;
const ORDER1 = '77777777-0000-0000-0000-000000000001';
const ORDER2 = '77777777-0000-0000-0000-000000000002'; // DEMO: yangi, Zarafshon Sut

test('Marketplace (sotuvchi) + haydovchi + hududiy reklama senariy', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());

  const tok = {
    shop:   tokenFor({ userId: U('21'), role: 'shop_owner', companyId: null }),
    shop2:  tokenFor({ userId: U('22'), role: 'shop_owner', companyId: null }),
    sut:    tokenFor({ userId: U('02'), role: 'dispatcher', companyId: SUT }),
    mill:   tokenFor({ userId: U('01'), role: 'director', companyId: M }),
    driver: tokenFor({ userId: U('12'), role: 'driver', companyId: M }),
    other:  tokenFor({ userId: U('14'), role: 'driver', companyId: M }),
    admin:  tokenFor({ userId: U('99'), role: 'superadmin', companyId: null }),
  };
  const call = (who, method, path, body, headers = {}) => {
    let r = request(app)[method](path).set('Authorization', `Bearer ${tok[who]}`);
    for (const [k, v] of Object.entries(headers)) r = r.set(k, v);
    return body === undefined ? r : r.send(body);
  };
  const mp = (who, m, p, b, h) => call(who, m, `/api/v1/marketplace${p}`, b, h);
  const drv = (who, m, p, b) => call(who, m, `/api/v1/driver${p}`, b);

  await t.test("do'kon endpointlari olib tashlangan", async () => {
    assert.strictEqual((await mp('shop', 'get', '/shop/home')).status, 404);
    assert.strictEqual((await mp('shop', 'post', '/shop/orders', { supplier_id: SUT, lines: [] })).status, 404);
    assert.strictEqual((await request(app).post('/api/v1/marketplace/register').send({ initData: 'x', shop: {} })).status, 401,
      'ro\'yxatdan o\'tish yo\'li yo\'q (autentifikatsiyasiz so\'rov rad etiladi)');
    assert.strictEqual((await request(app).get('/api/v1/marketplace/regions')).status, 200, 'hududlar ro\'yxati qoladi');
  });

  await t.test('sotuvchi: faqat o\'z buyurtmalari, qabul va transport', async () => {
    const other = await mp('mill', 'post', `/supplier/orders/${ORDER2}/accept`);
    assert.strictEqual(other.status, 404, 'boshqa sotuvchi bu buyurtmani ko\'rmaydi');
    const asShop = await mp('shop', 'get', '/supplier');
    assert.strictEqual(asShop.status, 403);
    const d = await mp('sut', 'get', '/supplier');
    assert.ok(d.body.orders.some((o) => o.id === ORDER2));
    assert.strictEqual(d.body.orders.find((o) => o.id === ORDER2).confirm_code, null, 'kod sotuvchiga ko\'rinmaydi');
    const a = await mp('sut', 'post', `/supplier/orders/${ORDER2}/accept`);
    assert.strictEqual(a.status, 200, a.text);
    const twice = await mp('sut', 'post', `/supplier/orders/${ORDER2}/accept`);
    assert.strictEqual(twice.status, 409);
    const foreign = await mp('sut', 'post', `/supplier/orders/${ORDER2}/assign`, { vehicle_id: 'cccccccc-0000-0000-0000-000000000002' });
    assert.strictEqual(foreign.status, 404, 'boshqa kompaniya transporti biriktirilmaydi');
    assert.strictEqual((await mp('sut', 'post', `/supplier/orders/${ORDER2}/cancel`, {})).status, 400, 'sabab majburiy');
  });

  await t.test('haydovchi: topshiriqlar, joylashuv, yetib kelish', async () => {
    let r = await drv('driver', 'get', '/tasks');
    assert.strictEqual(r.status, 200, r.text);
    const o = r.body.shop_orders.find((x) => x.id === ORDER1);
    assert.ok(o, 'B-000001 haydovchida');
    assert.strictEqual(o.confirm_code, null, 'kod haydovchiga ko\'rinmaydi');
    assert.strictEqual((await drv('other', 'post', `/shop-orders/${ORDER1}/arrive`)).status, 404, 'boshqa haydovchi');
    assert.strictEqual((await drv('shop', 'get', '/tasks')).status, 403);

    r = await drv('driver', 'post', '/position', { lat: 40.0985, lng: 65.3730, accuracy: 12 });
    assert.deepStrictEqual(r.body, { saved: true });
    assert.strictEqual((await drv('driver', 'post', '/position', { lat: 95, lng: 65 })).status, 400);

    r = await drv('driver', 'post', `/shop-orders/${ORDER1}/arrive`);
    assert.strictEqual(r.body.status, 'arrived');
    r = await drv('driver', 'post', `/shop-orders/${ORDER1}/handover`, { code: '4827' });
    assert.strictEqual(r.status, 409, "qabul tasdiqlanmaguncha topshirib bo'lmaydi");
  });

  await t.test('superadmin: hududiy reklama, faqat superadmin', async () => {
    assert.strictEqual((await mp('mill', 'get', '/admin/ads')).status, 403);
    assert.strictEqual((await mp('shop', 'post', '/admin/ads', {})).status, 403);
    let r = await mp('admin', 'post', '/admin/ads', { advertiser_company_id: NON, link_company_id: NON, title: 'Qiziltepa patiri',
      starts_on: '2026-01-01', ends_on: '2099-01-01', regions: [{ province: 'Navoiy viloyati', district: 'Qiziltepa tumani' }] });
    assert.strictEqual(r.status, 201, r.text);
    const id = r.body.id;
    const preview = (district) => mp('admin', 'get', `/admin/ads/preview?province=${encodeURIComponent('Navoiy viloyati')}&district=${encodeURIComponent(district)}`);
    assert.ok((await preview('Qiziltepa tumani')).body.some((a) => a.id === id), 'Qiziltepa hududida ko\'rinadi');
    assert.ok(!(await preview('Navoiy shahri')).body.some((a) => a.id === id), 'Navoiy shahrida ko\'rinmaydi');
    r = await mp('admin', 'post', `/admin/ads/${id}/status`, { status: 'paused' });
    assert.strictEqual(r.body.state, 'paused');
    assert.ok(!(await preview('Qiziltepa tumani')).body.some((a) => a.id === id), "to'xtatilgan reklama ko'rinmaydi");
    r = await mp('admin', 'post', '/admin/ads', { advertiser_company_id: NON, title: 'x', starts_on: '2026-02-01', ends_on: '2026-01-01', regions: [{ province: 'Navoiy viloyati' }] });
    assert.strictEqual(r.status, 400, 'tugash sanasi boshlanishdan oldin');
    assert.strictEqual((await mp('admin', 'delete', `/admin/ads/${id}`)).status, 200);
  });

  await t.test('transport suratlari: faqat rasm, 500 KB gacha', async () => {
    const img = 'data:image/jpeg;base64,' + Buffer.from('test').toString('base64');
    let r = await drv('driver', 'put', '/vehicle/photos/front', { data_url: img });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.body.vehicle.photos.front, img);
    r = await drv('driver', 'put', '/vehicle/photos/front', { data_url: 'data:text/html;base64,PHNjcmlwdD4=' });
    assert.strictEqual(r.status, 400);
    r = await drv('driver', 'put', '/vehicle/photos/roof', { data_url: img });
    assert.strictEqual(r.status, 400);
    r = await drv('driver', 'put', '/vehicle', { capacity_tons: '500' });
    assert.strictEqual(r.status, 400);
  });

  await t.test('audit: marketplace amallari yozilgan', async () => {
    const { rows } = await db.pool.query("SELECT action FROM audit_logs WHERE action LIKE 'mp.%' OR action LIKE 'drv.%'", []);
    const actions = new Set(rows.map((x) => x.action));
    for (const a of ['mp.order.accept', 'mp.order.arrive', 'mp.ad.save', 'drv.vehicle.photo']) {
      assert.ok(actions.has(a), `audit: ${a}`);
    }
  });
});
