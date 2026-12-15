/**
 * Asosiy API (/api/v1/core): korxona, xodimlar, transport, buyurtmalar — haqiqiy Postgres funksiyalari bilan.
 * TEST_DATABASE_URL bo'lmasa o'rnatilgan PGlite.
 *
 * Tekshiriladi: rollar, tenant izolyatsiyasi, takroriy Telegram ID / davlat raqami, buyurtma holat mashinasi,
 * transport va haydovchi holati buyurtmaga ergashishi, bekor qilish sababi, idempotentlik, haydovchi huquqlari, audit.
 */
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const rpc = require('../src/modules/distribution/rpc');

const M = '22222222-0000-0000-0000-000000000001';  // Navoiy Un Zavodi
const T1 = '11111111-0000-0000-0000-000000000001'; // Navoiy Trans
const U = (n) => `aaaaaaaa-0000-0000-0000-0000000000${n}`;
const D = (n) => `bbbbbbbb-0000-0000-0000-0000000000${n}`;
const V = (n) => `cccccccc-0000-0000-0000-0000000000${n}`;

test('Asosiy API senariy', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());

  const tok = {
    dir: tokenFor({ userId: U('01'), role: 'director', companyId: M }),
    disp: tokenFor({ userId: U('02'), role: 'dispatcher', companyId: M }),
    otherDisp: tokenFor({ userId: U('03'), role: 'dispatcher', companyId: T1 }),
    drv: tokenFor({ userId: U('14'), role: 'driver', companyId: M }),
    drv15: tokenFor({ userId: U('15'), role: 'driver', companyId: M }),
    admin: tokenFor({ userId: U('99'), role: 'superadmin', companyId: null }),
  };
  const call = (who, method, path, body, headers = {}) => {
    let r = request(app)[method](path).set('Authorization', `Bearer ${tok[who]}`);
    for (const [k, v] of Object.entries(headers)) r = r.set(k, v);
    return body === undefined ? r : r.send(body);
  };

  await t.test('me: foydalanuvchi va korxona', async () => {
    const r = await call('dir', 'get', '/api/v1/core/me');
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.role, 'director');
    assert.strictEqual(r.body.company.id, M);
  });

  await t.test('superadmin: korxonalar; boshqalar kira olmaydi', async () => {
    const list = await call('admin', 'get', '/api/v1/core/admin/companies');
    assert.strictEqual(list.status, 200);
    assert.ok(list.body.find((c) => c.id === M).users >= 5);
    assert.strictEqual((await call('dir', 'get', '/api/v1/core/admin/companies')).status, 403);
    const created = await call('admin', 'post', '/api/v1/core/admin/companies', { name: 'Test Logistika (TEST)', company_type: 'carrier' });
    assert.strictEqual(created.status, 201, JSON.stringify(created.body));
    assert.strictEqual((await call('admin', 'post', '/api/v1/core/admin/companies', { name: 'test logistika (test)' })).status, 409);
    const off = await call('admin', 'put', `/api/v1/core/admin/companies/${created.body.id}`, { is_active: false });
    assert.strictEqual(off.body.is_active, false);
  });

  let newDriver;
  await t.test('xodimlar: rahbar qo\'shadi, dispetcher boshqa rol qo\'sha olmaydi, rahbar rahbar yarata olmaydi', async () => {
    const list = await call('disp', 'get', '/api/v1/core/staff');
    assert.strictEqual(list.status, 200);
    assert.ok(list.body.every((u) => u.company_id === M));
    // D-019 (TASK-028): dispetcher faqat haydovchi qo'sha oladi (pending) — boshqa rol 403 (task028 testida to'liq)
    assert.strictEqual((await call('disp', 'post', '/api/v1/core/staff', { telegram_id: 900000501, full_name: 'X', role: 'dispatcher' })).status, 403);
    assert.strictEqual((await call('dir', 'post', '/api/v1/core/staff', { telegram_id: 900000501, full_name: 'X', role: 'director' })).status, 403);
    const r = await call('dir', 'post', '/api/v1/core/staff', { telegram_id: 900000501, full_name: 'Yangi Haydovchi (TEST)', phone: '+998900000501', role: 'driver' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.ok(r.body.driver && r.body.driver.id, 'haydovchi profili yaratildi');
    newDriver = r.body;
    assert.strictEqual((await call('dir', 'post', '/api/v1/core/staff', { telegram_id: 900000501, full_name: 'Y', role: 'dispatcher' })).status, 409);
    assert.strictEqual((await call('dir', 'post', '/api/v1/core/staff', { telegram_id: 'abc', full_name: 'Y', role: 'dispatcher' })).status, 400);
    // superadmin boshqa korxonaga rahbar qo'shadi
    const boss = await call('admin', 'post', `/api/v1/core/staff?company_id=${T1}`, { telegram_id: 900000502, full_name: 'Rahbar (TEST)', role: 'director' });
    assert.strictEqual(boss.status, 201, JSON.stringify(boss.body));
    assert.strictEqual(boss.body.company_id, T1);
    assert.strictEqual((await call('admin', 'get', '/api/v1/core/staff')).status, 400, 'superadmin korxona tanlashi shart');
  });

  await t.test('xodimlar: boshqa korxona xodimini ko\'rmaydi va o\'zgartira olmaydi; o\'zini faolsizlantira olmaydi', async () => {
    assert.strictEqual((await call('otherDisp', 'get', '/api/v1/core/staff')).body.some((u) => u.id === newDriver.id), false);
    assert.strictEqual((await call('dir', 'put', `/api/v1/core/staff/${U('03')}`, { full_name: 'Hack' })).status, 404);
    assert.strictEqual((await call('dir', 'post', `/api/v1/core/staff/${U('01')}/active`, { is_active: false })).status, 409);
    const upd = await call('dir', 'put', `/api/v1/core/staff/${newDriver.id}`, { phone: '+998900000999' });
    assert.strictEqual(upd.body.phone, '+998900000999');
  });

  let vehicle;
  await t.test('transport: qo\'shish, takroriy raqam, boshqa korxona haydovchisi, band haydovchi', async () => {
    const r = await call('disp', 'post', '/api/v1/core/vehicles', { plate_number: '01 t 777 aa', type: 'yuk', model: 'Isuzu', capacity_tons: 6, driver_id: newDriver.driver.id });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.strictEqual(r.body.plate_number, '01 T 777 AA');
    assert.strictEqual(r.body.driver_name, 'Yangi Haydovchi (TEST)');
    vehicle = r.body;
    assert.strictEqual((await call('disp', 'post', '/api/v1/core/vehicles', { plate_number: '01 T 777 AA', type: 'van' })).status, 409);
    assert.strictEqual((await call('disp', 'post', '/api/v1/core/vehicles', { plate_number: '01 T 778 AA', type: 'van', driver_id: D('11') })).status, 404);
    assert.strictEqual((await call('disp', 'post', '/api/v1/core/vehicles', { plate_number: '01 T 779 AA', type: 'van', driver_id: newDriver.driver.id })).status, 409);
    assert.strictEqual((await call('disp', 'post', '/api/v1/core/vehicles', { plate_number: '01 T 780 AA', type: 'raketa' })).status, 400);
    assert.strictEqual((await call('drv', 'post', '/api/v1/core/vehicles', { plate_number: '01 T 781 AA', type: 'van' })).status, 403);
    const list = await call('otherDisp', 'get', '/api/v1/core/vehicles');
    assert.ok(!list.body.some((v) => v.id === vehicle.id));
  });

  let order;
  await t.test('buyurtma: yaratish, idempotentlik, majburiy maydonlar', async () => {
    const body = { cargo_name: 'Un 50 kg (TEST)', cargo_weight: 5, from_city: 'Navoiy', to_city: 'Samarqand', price: 2500000 };
    const r = await call('disp', 'post', '/api/v1/core/orders', body, { 'Idempotency-Key': 'order-test-1' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.match(r.body.order_no, /^KRV-\d{6}$/);
    assert.strictEqual(r.body.status, 'pending');
    order = r.body;
    const again = await call('disp', 'post', '/api/v1/core/orders', body, { 'Idempotency-Key': 'order-test-1' });
    assert.strictEqual(again.body.id, order.id);
    assert.strictEqual((await call('disp', 'post', '/api/v1/core/orders', { cargo_name: 'X', from_city: 'Navoiy' })).status, 400);
    assert.strictEqual((await call('disp', 'post', '/api/v1/core/orders', { ...body, price: -1 })).status, 400);
    assert.strictEqual((await call('otherDisp', 'get', `/api/v1/core/orders/${order.id}`)).status, 404);
  });

  await t.test('buyurtma holatlari: biriktirmasdan yuklab bo\'lmaydi, transport va haydovchi holati ergashadi', async () => {
    const id = order.id;
    assert.strictEqual((await call('disp', 'post', `/api/v1/core/orders/${id}/status`, { status: 'loading' })).status, 409);
    assert.strictEqual((await call('disp', 'post', `/api/v1/core/orders/${id}/status`, { status: 'delivered' })).status, 409);
    assert.strictEqual((await call('disp', 'post', `/api/v1/core/orders/${id}/assign`, { driver_id: D('11'), vehicle_id: vehicle.id })).status, 404);
    const a = await call('disp', 'post', `/api/v1/core/orders/${id}/assign`, { driver_id: D('14'), vehicle_id: V('04') });
    assert.strictEqual(a.status, 200, JSON.stringify(a.body));
    assert.strictEqual(a.body.driver.id, D('14'));
    const l = await call('disp', 'post', `/api/v1/core/orders/${id}/status`, { status: 'loading' });
    assert.strictEqual(l.status, 200, JSON.stringify(l.body));
    const v4 = (await call('disp', 'get', '/api/v1/core/vehicles')).body.find((v) => v.id === V('04'));
    assert.strictEqual(v4.status, 'on_trip');
    assert.strictEqual(v4.active_order.id, id);
    // reysdagi transportni qo'lda o'zgartirib bo'lmaydi
    assert.strictEqual((await call('disp', 'put', `/api/v1/core/vehicles/${V('04')}`, { status: 'maintenance' })).status, 409);
    // shu transportni boshqa buyurtmaga yuklab bo'lmaydi
    const o2 = (await call('disp', 'post', '/api/v1/core/orders', { cargo_name: 'Ikkinchi (TEST)', from_city: 'Navoiy', to_city: 'Buxoro' })).body;
    await call('disp', 'post', `/api/v1/core/orders/${o2.id}/assign`, { driver_id: D('15'), vehicle_id: V('04') }).expect(409);
    // haydovchi: faqat o'z buyurtmasi, faqat yo'lda/yetkazildi
    assert.ok((await call('drv', 'get', '/api/v1/core/orders')).body.every((o) => o.driver && o.driver.id === D('14')));
    assert.strictEqual((await call('drv15', 'get', `/api/v1/core/orders/${id}`)).status, 404);
    assert.strictEqual((await call('drv', 'post', `/api/v1/core/orders/${id}/status`, { status: 'cancelled', note: 'x' })).status, 403);
    assert.strictEqual((await call('drv', 'post', `/api/v1/core/orders/${id}/status`, { status: 'on_road' })).status, 200);
    const done = await call('drv', 'post', `/api/v1/core/orders/${id}/status`, { status: 'delivered' });
    assert.strictEqual(done.body.status, 'delivered');
    const v4b = (await call('disp', 'get', '/api/v1/core/vehicles')).body.find((v) => v.id === V('04'));
    assert.strictEqual(v4b.status, 'available');
    assert.strictEqual((await call('disp', 'post', `/api/v1/core/orders/${id}/status`, { status: 'cancelled', note: 'kech' })).status, 409);
    // bekor qilish sababsiz bo'lmaydi
    assert.strictEqual((await call('disp', 'post', `/api/v1/core/orders/${o2.id}/status`, { status: 'cancelled' })).status, 400);
    const c = await call('disp', 'post', `/api/v1/core/orders/${o2.id}/status`, { status: 'cancelled', note: 'Mijoz rad etdi' });
    assert.strictEqual(c.body.cancel_reason, 'Mijoz rad etdi');
  });

  await t.test('buyurtma tarixi va audit', async () => {
    const r = await call('dir', 'get', `/api/v1/core/orders/${order.id}`);
    assert.deepStrictEqual(r.body.history.map((h) => h.action),
      ['core.order.create', 'core.order.assign', 'core.order.status', 'core.order.status', 'core.order.status']);
    assert.deepStrictEqual(r.body.history.slice(2).map((h) => h.data.to), ['loading', 'on_road', 'delivered']);
    const { rows } = await db.pool.query("SELECT COUNT(*)::int n FROM audit_logs WHERE action LIKE 'core.%'");
    assert.ok(rows[0].n >= 10);
    const filtered = await call('disp', 'get', '/api/v1/core/orders?status=active');
    assert.ok(filtered.body.every((o) => ['pending', 'loading', 'on_road'].includes(o.status)));
    assert.strictEqual((await call('disp', 'get', '/api/v1/core/orders?status=hack')).status, 400);
  });
});
