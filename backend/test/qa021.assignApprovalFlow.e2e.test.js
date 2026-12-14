/**
 * QA-021 (TASK-021 tekshiruvi): task021 testida yo'q bo'lgan holatlar.
 *  - boshqa korxonaning TASDIQLANMAGAN (is_pending) haydovchisi → 404, 409 emas (tasdiq holati oshkor bo'lmaydi);
 *  - rahbar uchun ham is_pending haydovchi → 409;
 *  - transport haqiqiy API bilan tasdiqlanadi (POST /api/v1/distribution/vehicles/:id/approval), keyin biriktirish 200;
 *  - tasdiqlangan juftlik bilan to'liq hayot sikli: assign → loading → on_road (haydovchi) → delivered (haydovchi),
 *    transport/haydovchi holati qaytadi, tarix (audit) to'liq.
 * TEST_DATABASE_URL bo'lmasa PGlite.
 */
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const rpc = require('../src/modules/distribution/rpc');

const M = '22222222-0000-0000-0000-000000000001';  // Navoiy Un Zavodi
const U = (n) => `aaaaaaaa-0000-0000-0000-0000000000${n}`;
const D = (n) => `bbbbbbbb-0000-0000-0000-0000000000${n}`;
const V = (n) => `cccccccc-0000-0000-0000-0000000000${n}`;

test('QA-021: tasdiq qoidasi — oshkor qilmaslik, rahbar, API orqali tasdiqlash va hayot sikli', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());

  const tok = {
    disp: tokenFor({ userId: U('02'), role: 'dispatcher', companyId: M }),
    dir: tokenFor({ userId: U('01'), role: 'director', companyId: M }),
    drv14: tokenFor({ userId: U('14'), role: 'driver', companyId: M }),
  };
  const call = (who, method, p, body) => {
    const r = request(app)[method](p).set('Authorization', `Bearer ${tok[who]}`);
    return body === undefined ? r : r.send(body);
  };
  const q = async (sql, params = []) => (await db.pool.query(sql, params)).rows;
  const newOrder = async (who, name) => {
    const r = await call(who, 'post', '/api/v1/core/orders', { cargo_name: `${name} (QA021)`, from_city: 'Navoiy', to_city: 'Qarshi' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    return r.body.id;
  };
  const assign = (who, id, d, v) => call(who, 'post', `/api/v1/core/orders/${id}/assign`, { driver_id: d, vehicle_id: v });
  const assignAudits = async (id) => (await q(
    "SELECT COUNT(*)::int n FROM audit_logs WHERE entity = 'order' AND entity_id = $1 AND action = 'core.order.assign'", [id]))[0].n;

  await t.test('boshqa korxonaning is_pending haydovchisi → 404 (409 emas)', async () => {
    const id = await newOrder('disp', 'Boshqa korxona pending');
    await q('UPDATE drivers SET is_pending = true WHERE id = $1', [D('13')]); // D13 — Navoiy Trans (boshqa korxona)
    try {
      for (const who of ['disp', 'dir']) {
        const r = await assign(who, id, D('13'), V('04'));
        assert.strictEqual(r.status, 404, JSON.stringify(r.body));
        assert.match(JSON.stringify(r.body), /Haydovchi korxonada topilmadi/);
        assert.doesNotMatch(JSON.stringify(r.body), /tasdiqlanmagan/);
      }
    } finally {
      await q('UPDATE drivers SET is_pending = false WHERE id = $1', [D('13')]);
    }
    assert.strictEqual(await assignAudits(id), 0);
  });

  await t.test('rahbar: is_pending haydovchi → 409, buyurtma o\'zgarmaydi', async () => {
    const id = await newOrder('dir', 'Rahbar pending');
    await q('UPDATE drivers SET is_pending = true WHERE id = $1', [D('15')]);
    try {
      const r = await assign('dir', id, D('15'), V('05'));
      assert.strictEqual(r.status, 409, JSON.stringify(r.body));
      assert.match(JSON.stringify(r.body), /Haydovchi tasdiqlanmagan/);
    } finally {
      await q('UPDATE drivers SET is_pending = false WHERE id = $1', [D('15')]);
    }
    const [o] = await q('SELECT driver_id, vehicle_id, status FROM orders WHERE id = $1', [id]);
    assert.deepStrictEqual(o, { driver_id: null, vehicle_id: null, status: 'pending' });
    assert.strictEqual(await assignAudits(id), 0);
  });

  await t.test('transport API orqali tasdiqlangach biriktiriladi; tasdiq bekor qilinsa yana 409', async () => {
    const id = await newOrder('disp', 'API tasdiq');
    assert.strictEqual((await assign('disp', id, D('12'), V('06'))).status, 409);
    const ap = await call('dir', 'post', `/api/v1/distribution/vehicles/${V('06')}/approval`, { approved: true });
    assert.strictEqual(ap.status, 200, JSON.stringify(ap.body));
    try {
      const r = await assign('disp', id, D('12'), V('06'));
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
      assert.strictEqual(await assignAudits(id), 1);
      // tasdiq bekor qilinsa — boshqa pending buyurtmaga yana biriktirilmaydi
      const un = await call('dir', 'post', `/api/v1/distribution/vehicles/${V('06')}/approval`, { approved: false });
      assert.strictEqual(un.status, 200, JSON.stringify(un.body));
      const id2 = await newOrder('disp', 'Tasdiq bekor');
      const r2 = await assign('disp', id2, D('12'), V('06'));
      assert.strictEqual(r2.status, 409, JSON.stringify(r2.body));
      assert.strictEqual(await assignAudits(id2), 0);
    } finally {
      await q('UPDATE vehicles SET is_approved = false WHERE id = $1', [V('06')]);
      await call('disp', 'post', `/api/v1/core/orders/${id}/status`, { status: 'cancelled', note: 'QA tozalash' });
    }
  });

  await t.test('tasdiqlangan juftlik: assign → loading → on_road → delivered (regressiya yo\'q)', async () => {
    const id = await newOrder('disp', 'Hayot sikli');
    assert.strictEqual((await assign('disp', id, D('14'), V('04'))).status, 200);
    assert.strictEqual((await call('disp', 'post', `/api/v1/core/orders/${id}/status`, { status: 'loading' })).status, 200);
    const busy = async () => (await q('SELECT (SELECT status FROM vehicles WHERE id = $1) v, (SELECT status FROM drivers WHERE id = $2) d',
      [V('04'), D('14')]))[0];
    assert.deepStrictEqual(await busy(), { v: 'on_trip', d: 'on_trip' });
    assert.strictEqual((await call('drv14', 'post', `/api/v1/core/orders/${id}/status`, { status: 'on_road' })).status, 200);
    assert.strictEqual((await call('drv14', 'post', `/api/v1/core/orders/${id}/status`, { status: 'delivered' })).status, 200);
    assert.deepStrictEqual(await busy(), { v: 'available', d: 'online' });
    const g = await call('disp', 'get', `/api/v1/core/orders/${id}`);
    assert.strictEqual(g.status, 200);
    assert.strictEqual(g.body.status, 'delivered');
    assert.deepStrictEqual(g.body.history.map((h) => h.action),
      ['core.order.create', 'core.order.assign', 'core.order.status', 'core.order.status', 'core.order.status']);
  });
});
