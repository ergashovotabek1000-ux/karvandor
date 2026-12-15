/**
 * QA-028 (TASK-028, D-019): tasdiqlash oqimining chekka holatlari — task028 testida yo'q bo'lganlari.
 *  - superadmin qo'shgan haydovchi pending (D-003); superadmin tasdiqlay olmaydi (403); transportga bog'lanmaydi; rahbar tasdiqlaydi;
 *  - logistika (logcompany) qo'shgan transport pending;
 *  - dispetcher xodimni faollashtira/faolsizlantira olmaydi (403), rolsiz yaratish → 400;
 *  - eski (NULL) is_pending ro'yxatda "tasdiqlanmagan" (true) ko'rinadi, biriktirilmaydi;
 *  - haydovchi endpointi user id bilan → 404 (driver id kerak), audit yo'q;
 *  - tasdig'i bekor qilingan juftlikdagi buyurtmani bekor qilish (pending va loading dan) ishlaydi, resurslar bo'shaydi.
 */
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const rpc = require('../src/modules/distribution/rpc');

const M = '22222222-0000-0000-0000-000000000001';
const U = (n) => `aaaaaaaa-0000-0000-0000-0000000000${n}`;
const D = (n) => `bbbbbbbb-0000-0000-0000-0000000000${n}`;
const V = (n) => `cccccccc-0000-0000-0000-0000000000${n}`;

test('QA-028: tasdiqlash oqimi chekka holatlari', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());
  const tok = {
    sa: tokenFor({ userId: U('99'), role: 'superadmin', companyId: null }),
    dir: tokenFor({ userId: U('01'), role: 'director', companyId: M }),
    disp: tokenFor({ userId: U('02'), role: 'dispatcher', companyId: M }),
    log: tokenFor({ userId: U('02'), role: 'logcompany', companyId: M }),
  };
  const call = (who, method, p, body) => {
    const r = request(app)[method](p).set('Authorization', `Bearer ${tok[who]}`);
    return body === undefined ? r : r.send(body);
  };
  const q = async (sql, params = []) => (await db.pool.query(sql, params)).rows;
  const auditCount = async () => (await q('SELECT COUNT(*)::int n FROM audit_logs'))[0].n;
  const newOrder = async (name) => {
    const r = await call('disp', 'post', '/api/v1/core/orders', { cargo_name: `${name} (QA028)`, from_city: 'Navoiy', to_city: 'Qarshi' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    return r.body.id;
  };
  const assign = (who, id, d, v) => call(who, 'post', `/api/v1/core/orders/${id}/assign`, { driver_id: d, vehicle_id: v });
  const status = (who, id, s, note) => call(who, 'post', `/api/v1/core/orders/${id}/status`, note ? { status: s, note } : { status: s });

  await t.test('superadmin qo\'shgan haydovchi pending; superadmin tasdiqlay olmaydi; rahbar tasdiqlaydi', async () => {
    const r = await call('sa', 'post', `/api/v1/core/staff?company_id=${M}`, { telegram_id: 770028901, full_name: 'SA haydovchisi (QA028)', role: 'driver' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.strictEqual(r.body.driver.is_pending, true);
    const drv = r.body.driver.id;
    assert.strictEqual((await q("SELECT COUNT(*)::int n FROM audit_logs WHERE entity_id = $1 AND action = 'core.driver.approve'", [drv]))[0].n, 0);
    const before = await auditCount();
    assert.strictEqual((await call('sa', 'post', `/api/v1/core/drivers/${drv}/approval`, { approved: true })).status, 403);
    assert.strictEqual((await call('sa', 'post', `/api/v1/core/vehicles/${V('06')}/approval`, { approved: true })).status, 403);
    // haydovchi endpointi user id bilan emas, driver id bilan ishlaydi
    assert.strictEqual((await call('dir', 'post', `/api/v1/core/drivers/${r.body.id}/approval`, { approved: true })).status, 404);
    assert.strictEqual(await auditCount(), before);
    assert.strictEqual((await call('dir', 'put', `/api/v1/core/vehicles/${V('06')}`, { driver_id: drv })).status, 409);
    const id = await newOrder('SA haydovchi');
    assert.strictEqual((await assign('disp', id, drv, V('04'))).status, 409);
    const a = await call('dir', 'post', `/api/v1/core/drivers/${drv}/approval`, { approved: true });
    assert.strictEqual(a.status, 200, JSON.stringify(a.body));
    assert.strictEqual(a.body.driver.is_pending, false);
    assert.strictEqual((await assign('disp', id, drv, V('04'))).status, 200);
    await status('disp', id, 'cancelled', 'QA028 tozalash').expect(200);
  });

  await t.test('logistika qo\'shgan transport pending; dispetcher faollashtira olmaydi; rolsiz → 400', async () => {
    const v = await call('log', 'post', '/api/v1/core/vehicles', { plate_number: '01 Q 028 LG', type: 'van' });
    assert.strictEqual(v.status, 201, JSON.stringify(v.body));
    assert.strictEqual(v.body.is_approved, false);
    assert.strictEqual((await q("SELECT COUNT(*)::int n FROM audit_logs WHERE entity_id = $1 AND action = 'core.vehicle.approve'", [v.body.id]))[0].n, 0);
    assert.strictEqual((await call('disp', 'post', `/api/v1/core/staff/${U('14')}/active`, { is_active: false })).status, 403);
    assert.strictEqual((await call('disp', 'post', '/api/v1/core/staff', { telegram_id: 770028902, full_name: 'Rolsiz' })).status, 400);
    assert.deepStrictEqual(await q('SELECT is_active FROM users WHERE id = $1', [U('14')]), [{ is_active: true }]);
  });

  await t.test('eski NULL is_pending: ro\'yxatda tasdiqlanmagan, biriktirilmaydi', async () => {
    await q('UPDATE drivers SET is_pending = NULL WHERE id = $1', [D('15')]);
    try {
      const staff = await call('disp', 'get', '/api/v1/core/staff');
      assert.strictEqual(staff.body.find((u) => u.driver?.id === D('15')).driver.is_pending, true);
      const id = await newOrder('NULL pending');
      assert.strictEqual((await assign('disp', id, D('15'), V('04'))).status, 409);
      await status('disp', id, 'cancelled', 'QA028 tozalash').expect(200);
    } finally {
      await q('UPDATE drivers SET is_pending = false WHERE id = $1', [D('15')]);
    }
  });

  await t.test('tasdig\'i bekor qilingan juftlik: pending va loading buyurtmani bekor qilish ishlaydi', async () => {
    const id = await newOrder('Bekor (pending)');
    assert.strictEqual((await assign('disp', id, D('14'), V('04'))).status, 200);
    await call('dir', 'post', `/api/v1/core/drivers/${D('14')}/approval`, { approved: false }).expect(200);
    try {
      assert.strictEqual((await status('disp', id, 'loading')).status, 409);
      const c = await status('disp', id, 'cancelled', 'haydovchi tasdig\'i bekor qilindi');
      assert.strictEqual(c.status, 200, JSON.stringify(c.body));
      assert.strictEqual(c.body.status, 'cancelled');
    } finally {
      await call('dir', 'post', `/api/v1/core/drivers/${D('14')}/approval`, { approved: true }).expect(200);
    }
    // loading dan: muzlatilgan SD yo'li bilan transport tasdig'i bekor qilinsa on_road 409, cancelled 200, resurslar bo'shaydi
    const id2 = await newOrder('Bekor (loading)');
    assert.strictEqual((await assign('disp', id2, D('14'), V('04'))).status, 200);
    assert.strictEqual((await status('disp', id2, 'loading')).status, 200);
    await call('dir', 'post', `/api/v1/distribution/vehicles/${V('04')}/approval`, { approved: false }).expect(200);
    try {
      assert.strictEqual((await status('dir', id2, 'on_road')).status, 409);
      assert.strictEqual((await status('dir', id2, 'cancelled', 'transport tasdig\'i bekor qilindi')).status, 200);
      assert.deepStrictEqual(await q('SELECT (SELECT status FROM vehicles WHERE id = $1) v, (SELECT status FROM drivers WHERE id = $2) d', [V('04'), D('14')]),
        [{ v: 'available', d: 'online' }]);
    } finally {
      await call('dir', 'post', `/api/v1/core/vehicles/${V('04')}/approval`, { approved: true }).expect(200);
    }
  });
});
