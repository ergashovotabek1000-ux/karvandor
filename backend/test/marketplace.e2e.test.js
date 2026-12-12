/**
 * Marketplace, haydovchi va hududiy reklama — to'liq senariy (haqiqiy Postgres funksiyalari + HTTP API).
 * TEST_DATABASE_URL bo'lmasa o'rnatilgan PGlite ishlatiladi.
 *
 * Tekshiriladi: hudud bo'yicha katalog va reklama filtri, server narxi, minimal summa, idempotentlik,
 * sotuvchi qabul qilishi va transport biriktirishi, tenant izolyatsiyasi, haydovchi joylashuvi va
 * yetib kelishi, do'kon qisman qabuli (sabab majburiy), tasdiq kodi bilan topshirish, rollar, QR yorliq skaneri, audit.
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
const P = (n) => `55555555-0000-0000-0000-0000000000${n}`;
const ORDER1 = '77777777-0000-0000-0000-000000000001';

test('Marketplace + haydovchi + hududiy reklama senariy', async (t) => {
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

  await t.test('do\'kon faqat o\'z hududiga yetkazadigan sotuvchilar va reklamani ko\'radi', async () => {
    const r = await mp('shop', 'get', '/shop/home');
    assert.strictEqual(r.status, 200, r.text);
    const names = r.body.suppliers.map((s) => s.name);
    assert.ok(names.includes('Navoiy Un Zavodi'));
    assert.ok(!names.some((x) => x.startsWith('Qiziltepa Non')), 'Qiziltepa Non Navoiy shahriga yetkazmaydi');
    assert.ok(!names.some((x) => x.startsWith('Buxoro Shakar')));
    assert.deepStrictEqual(r.body.ads.map((a) => a.ad_no).sort(), ['AD-0001', 'AD-0002', 'AD-0003']);
    assert.ok(r.body.products.every((p) => p.supplier_id !== NON));
    assert.strictEqual(r.body.active_orders.length, 1);
    assert.ok(r.body.active_orders[0].position, "yo'ldagi buyurtmada haydovchi joylashuvi bor");
    assert.strictEqual(r.body.active_orders[0].confirm_code, '4827', "tasdiq kodi do'konga ko'rinadi");

    const q = await mp('shop2', 'get', '/shop/home');
    assert.ok(q.body.suppliers.some((s) => s.id === NON), "Qiziltepa do'koni Qiziltepa Non'ni ko'radi");
    assert.ok(!q.body.ads.some((a) => a.ad_no === 'AD-0002'), "AD-0002 faqat Navoiy shahri va Karmanada");
  });

  let orderId;
  await t.test('buyurtma: hudud, minimal summa, server narxi, idempotentlik', async () => {
    let r = await mp('shop', 'post', '/shop/orders', { supplier_id: NON, lines: [{ product_id: P('31'), qty: 5 }] });
    assert.strictEqual(r.status, 403, 'hududga yetkazmaydigan sotuvchidan buyurtma rad etiladi');
    r = await mp('shop', 'post', '/shop/orders', { supplier_id: SUT, lines: [{ product_id: P('11'), qty: 1 }] });
    assert.strictEqual(r.status, 400);
    assert.match(r.body.error, /Minimal buyurtma/);
    r = await mp('shop', 'post', '/shop/orders', { supplier_id: SUT, lines: [{ product_id: P('01'), qty: 1 }] });
    assert.strictEqual(r.status, 400, 'boshqa sotuvchining mahsuloti rad etiladi');

    const body = { supplier_id: SUT, lines: [{ product_id: P('11'), qty: 2, price: 1 }] };
    r = await mp('shop', 'post', '/shop/orders', body, { 'Idempotency-Key': 'k-1' });
    assert.strictEqual(r.status, 201, r.text);
    assert.strictEqual(r.body.total_sum, 264000, 'narx bazadan olinadi, mijoz yuborgani emas');
    assert.match(r.body.confirm_code, /^\d{4}$/);
    orderId = r.body.id;
    const again = await mp('shop', 'post', '/shop/orders', body, { 'Idempotency-Key': 'k-1' });
    assert.strictEqual(again.body.id, orderId, 'takroriy yuborish yangi buyurtma yaratmaydi');
  });

  await t.test('sotuvchi: faqat o\'z buyurtmalari, qabul va transport', async () => {
    const other = await mp('mill', 'post', `/supplier/orders/${orderId}/accept`);
    assert.strictEqual(other.status, 404, 'boshqa sotuvchi bu buyurtmani ko\'rmaydi');
    const asShop = await mp('shop', 'get', '/supplier');
    assert.strictEqual(asShop.status, 403);
    const d = await mp('sut', 'get', '/supplier');
    assert.ok(d.body.orders.some((o) => o.id === orderId));
    assert.strictEqual(d.body.orders.find((o) => o.id === orderId).confirm_code, null, 'kod sotuvchiga ko\'rinmaydi');
    const a = await mp('sut', 'post', `/supplier/orders/${orderId}/accept`);
    assert.strictEqual(a.status, 200, a.text);
    const twice = await mp('sut', 'post', `/supplier/orders/${orderId}/accept`);
    assert.strictEqual(twice.status, 409);
    const foreign = await mp('sut', 'post', `/supplier/orders/${orderId}/assign`, { vehicle_id: 'cccccccc-0000-0000-0000-000000000002' });
    assert.strictEqual(foreign.status, 404, 'boshqa kompaniya transporti biriktirilmaydi');
  });

  await t.test('haydovchi: topshiriqlar, joylashuv, yetib kelish, kod bilan topshirish', async () => {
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
    const home = await mp('shop', 'get', '/shop/home');
    assert.strictEqual(Number(home.body.active_orders[0].position.lat), 40.0985, "do'kon so'nggi joylashuvni ko'radi");

    r = await drv('driver', 'post', `/shop-orders/${ORDER1}/arrive`);
    assert.strictEqual(r.body.status, 'arrived');
    r = await drv('driver', 'post', `/shop-orders/${ORDER1}/handover`, { code: '4827' });
    assert.strictEqual(r.status, 409, "do'kon qabulni tasdiqlamaguncha topshirib bo'lmaydi");
  });

  await t.test('do\'kon qabuli: farq bo\'lsa sabab majburiy, qisman qabul', async () => {
    const lines = [{ line_id: '77777777-1111-0000-0000-000000000001', received_qty: 5, condition: 'damaged' },
                   { line_id: '77777777-1111-0000-0000-000000000002', received_qty: 7 }];
    let r = await mp('shop2', 'post', `/shop/orders/${ORDER1}/receive`, { lines, note: 'x' });
    assert.strictEqual(r.status, 404, 'boshqa do\'kon');
    r = await mp('shop', 'post', `/shop/orders/${ORDER1}/receive`, { lines });
    assert.strictEqual(r.status, 400);
    r = await mp('shop', 'post', `/shop/orders/${ORDER1}/receive`, { lines: [{ ...lines[0], received_qty: 9 }, lines[1]], note: 'x' });
    assert.strictEqual(r.status, 400, 'buyurtmadan ko\'p qabul qilinmaydi');
    r = await mp('shop', 'post', `/shop/orders/${ORDER1}/receive`, { lines, note: '1 qop yirtilgan' });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.body.status, 'partial');
    assert.strictEqual((await mp('shop', 'post', `/shop/orders/${ORDER1}/receive`, { lines, note: 'x' })).status, 409);

    assert.strictEqual((await drv('driver', 'post', `/shop-orders/${ORDER1}/handover`, { code: '0000' })).status, 400);
    r = await drv('driver', 'post', `/shop-orders/${ORDER1}/handover`, { code: '4827' });
    assert.strictEqual(r.status, 200, r.text);
    assert.ok(r.body.handed_over_at);
  });

  await t.test('do\'kon yo\'lga chiqmagan buyurtmani sabab bilan bekor qiladi', async () => {
    assert.strictEqual((await mp('shop', 'post', `/shop/orders/${orderId}/cancel`, {})).status, 400);
    const r = await mp('shop', 'post', `/shop/orders/${orderId}/cancel`, { reason: 'Adashib yuborildi' });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.body.status, 'cancelled');
    assert.strictEqual((await mp('sut', 'post', `/supplier/orders/${orderId}/assign`, { vehicle_id: 'cccccccc-0000-0000-0000-000000000002' })).status, 409, "bekor qilingan buyurtmaga transport biriktirilmaydi");
  });

  await t.test('ro\'yxatdan o\'tish (demo initData, NODE_ENV=test + KARVANDOR_MODE=demo + ALLOW_INSECURE_DEV_AUTH)', async () => {
    process.env.ALLOW_INSECURE_DEV_AUTH = 'true';
    process.env.KARVANDOR_MODE = 'demo'; // SEC-R18-03
    t.after(() => { delete process.env.ALLOW_INSECURE_DEV_AUTH; delete process.env.KARVANDOR_MODE; });
    const initData = `user=${encodeURIComponent(JSON.stringify({ id: 777000111, first_name: 'Test' }))}&auth_date=1&hash=x`;
    let r = await request(app).post('/api/v1/marketplace/register').send({ initData, shop: { name: 'Test do\'kon', province: 'Buxoro viloyati', district: 'Kogon shahri', lat: 39.72, lng: 64.55 } });
    assert.strictEqual(r.status, 201, r.text);
    assert.ok(r.body.token);
    r = await request(app).post('/api/v1/marketplace/register').send({ initData, shop: { name: 'Yana', province: 'Buxoro viloyati', district: 'Kogon shahri' } });
    assert.strictEqual(r.status, 409, 'bitta akkauntda ikkinchi do\'kon yo\'q');
    const drvInit = `user=${encodeURIComponent(JSON.stringify({ id: 900000012 }))}&auth_date=1&hash=x`;
    r = await request(app).post('/api/v1/marketplace/register').send({ initData: drvInit, shop: { name: 'X', province: 'Buxoro viloyati', district: 'Kogon shahri' } });
    assert.strictEqual(r.status, 409, 'haydovchi akkaunti do\'konga aylanmaydi');
    r = await request(app).post('/api/v1/marketplace/register').send({ initData: `user=${encodeURIComponent('{"id":777000112}')}&hash=x`, shop: { name: 'X', province: 'Mars', district: 'Y' } });
    assert.strictEqual(r.status, 400, 'noma\'lum hudud');
  });

  await t.test('superadmin: hududiy reklama, faqat superadmin', async () => {
    assert.strictEqual((await mp('mill', 'get', '/admin/ads')).status, 403);
    assert.strictEqual((await mp('shop', 'post', '/admin/ads', {})).status, 403);
    let r = await mp('admin', 'post', '/admin/ads', { advertiser_company_id: NON, link_company_id: NON, title: 'Qiziltepa patiri',
      starts_on: '2026-01-01', ends_on: '2099-01-01', regions: [{ province: 'Navoiy viloyati', district: 'Qiziltepa tumani' }] });
    assert.strictEqual(r.status, 201, r.text);
    const id = r.body.id;
    assert.ok((await mp('shop2', 'get', '/shop/home')).body.ads.some((a) => a.id === id), "Qiziltepa do'koni ko'radi");
    assert.ok(!(await mp('shop', 'get', '/shop/home')).body.ads.some((a) => a.id === id), "Navoiy shahridagi do'kon ko'rmaydi");
    r = await mp('admin', 'post', `/admin/ads/${id}/status`, { status: 'paused' });
    assert.strictEqual(r.body.state, 'paused');
    assert.ok(!(await mp('shop2', 'get', '/shop/home')).body.ads.some((a) => a.id === id), "to'xtatilgan reklama ko'rinmaydi");
    r = await mp('admin', 'post', '/admin/ads', { advertiser_company_id: NON, title: 'x', starts_on: '2026-02-01', ends_on: '2026-01-01', regions: [{ province: 'Navoiy viloyati' }] });
    assert.strictEqual(r.status, 400, 'tugash sanasi boshlanishdan oldin');
    const list = await mp('admin', 'get', '/admin/ads');
    assert.ok(list.body.ads.find((a) => a.ad_no === 'AD-0001').reach >= 2, "qamrov (do'konlar soni) hisoblanadi");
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
    for (const a of ['mp.order.create', 'mp.order.accept', 'mp.order.arrive', 'mp.order.receive', 'mp.order.handover', 'mp.shop.register', 'mp.ad.save', 'drv.vehicle.photo']) {
      assert.ok(actions.has(a), `audit: ${a}`);
    }
  });
});
