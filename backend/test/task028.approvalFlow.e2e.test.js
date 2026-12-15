/**
 * TASK-028 (D-019, SEC-R21-01/02/04): haydovchi va transportni tasdiqlash oqimi — haqiqiy /api/v1/core API va
 * Postgres funksiyalari (migratsiya 012) bilan; TEST_DATABASE_URL bo'lmasa PGlite.
 *
 * Tekshiriladi:
 *  - faqat rahbar tasdiqlaydi/bekor qiladi (200 + audit); dispetcher va haydovchi → 403; boshqa korxona → 404; idempotent;
 *  - dispetcher qo'shgan haydovchi/transport pending va tasdiqlanmaguncha biriktirilmaydi (409); rahbar qo'shgani darhol
 *    tasdiqlangan va audit yozuvi bor;
 *  - dispetcher tasdiqlay olmaydi: sd_approve_vehicle (403) va save funksiyalarini tahrirlash orqali ham;
 *  - SEC-R21-04: tasdiqlanmagan haydovchi transportga bog'lanmaydi;
 *  - SEC-R21-01: biriktirilgandan keyin tasdiq bekor qilinsa 'loading' (va 'on_road') → 409, buyurtma o'zgarmaydi;
 *    faol reysdagi haydovchi/transport tasdig'ini bekor qilish → 409;
 *  - ro'yxatlar tasdiq holatini qaytaradi; ruxsatlar faqat service_role;
 *  - 012 001–011 qo'llangan bazaga alohida qo'llanadi, qayta ishga tushirish no-op;
 *  - SEC-R21-02 (faqat haqiqiy Postgres, TEST_DATABASE_URL): bekor qilish tranzaksiyasi tugaguncha biriktirish kutadi va 409.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const rpc = require('../src/modules/distribution/rpc');

const M = '22222222-0000-0000-0000-000000000001';  // Navoiy Un Zavodi
const T1 = '11111111-0000-0000-0000-000000000001'; // Navoiy Trans
const U = (n) => `aaaaaaaa-0000-0000-0000-0000000000${n}`;
const D = (n) => `bbbbbbbb-0000-0000-0000-0000000000${n}`;
const V = (n) => `cccccccc-0000-0000-0000-0000000000${n}`;
const MIG012 = 'migrations/012_core_approval_flow.sql';

async function setup(t) {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());
  const tok = {
    dir: tokenFor({ userId: U('01'), role: 'director', companyId: M }),
    disp: tokenFor({ userId: U('02'), role: 'dispatcher', companyId: M }),
    log: tokenFor({ userId: U('02'), role: 'logcompany', companyId: M }),
    otherDir: tokenFor({ userId: U('03'), role: 'director', companyId: T1 }),
    drv14: tokenFor({ userId: U('14'), role: 'driver', companyId: M }),
  };
  const call = (who, method, p, body) => {
    const r = request(app)[method](p).set('Authorization', `Bearer ${tok[who]}`);
    return body === undefined ? r : r.send(body);
  };
  const q = async (sql, params = []) => (await db.pool.query(sql, params)).rows;
  const audits = async (entity, id, action) => (await q(
    'SELECT COUNT(*)::int n FROM audit_logs WHERE entity = $1 AND entity_id = $2 AND action = $3', [entity, id, action]))[0].n;
  const newOrder = async (name) => {
    const r = await call('disp', 'post', '/api/v1/core/orders', { cargo_name: `${name} (T028)`, from_city: 'Navoiy', to_city: 'Qarshi' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    return r.body.id;
  };
  const assign = (who, id, d, v) => call(who, 'post', `/api/v1/core/orders/${id}/assign`, { driver_id: d, vehicle_id: v });
  const status = (who, id, s, note) => call(who, 'post', `/api/v1/core/orders/${id}/status`, note ? { status: s, note } : { status: s });
  const vApprove = (who, id, approved) => call(who, 'post', `/api/v1/core/vehicles/${id}/approval`, { approved });
  const dApprove = (who, id, approved) => call(who, 'post', `/api/v1/core/drivers/${id}/approval`, { approved });
  return { db, call, q, audits, newOrder, assign, status, vApprove, dApprove };
}

test('TASK-028: tasdiqlash oqimi (D-019) va TASK-021 shartlari', async (t) => {
  const { db, call, q, audits, newOrder, assign, status, vApprove, dApprove } = await setup(t);

  await t.test('ro\'yxatlar tasdiq holatini qaytaradi', async () => {
    const staff = await call('disp', 'get', '/api/v1/core/staff');
    assert.strictEqual(staff.status, 200);
    const drivers = staff.body.filter((u) => u.driver);
    assert.ok(drivers.length >= 3);
    assert.ok(drivers.every((u) => typeof u.driver.is_pending === 'boolean'));
    assert.strictEqual(drivers.find((u) => u.driver.id === D('14')).driver.is_pending, false);
    const vehicles = await call('disp', 'get', '/api/v1/core/vehicles');
    assert.strictEqual(vehicles.body.find((v) => v.id === V('06')).is_approved, false);
    assert.strictEqual(vehicles.body.find((v) => v.id === V('04')).is_approved, true);
  });

  await t.test('transport: rahbar bekor qiladi va tasdiqlaydi (audit, idempotent)', async () => {
    const r = await vApprove('dir', V('05'), false);
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.is_approved, false);
    assert.strictEqual(await audits('vehicle', V('05'), 'core.vehicle.revoke'), 1);
    // takroriy so'rov: 200, o'zgarish va yangi audit yo'q
    assert.strictEqual((await vApprove('dir', V('05'), false)).status, 200);
    assert.strictEqual(await audits('vehicle', V('05'), 'core.vehicle.revoke'), 1);
    const a = await vApprove('dir', V('05'), true);
    assert.strictEqual(a.status, 200);
    assert.strictEqual(a.body.is_approved, true);
    assert.strictEqual(await audits('vehicle', V('05'), 'core.vehicle.approve'), 1);
    assert.strictEqual((await vApprove('dir', V('05'), true)).status, 200);
    assert.strictEqual(await audits('vehicle', V('05'), 'core.vehicle.approve'), 1);
    const [row] = await q("SELECT actor_role, company_id, data FROM audit_logs WHERE entity_id = $1 AND action = 'core.vehicle.approve'", [V('05')]);
    assert.deepStrictEqual(row, { actor_role: 'director', company_id: M, data: { plate_number: '70 E 222 FG', is_approved: true } });
  });

  await t.test('haydovchi: rahbar bekor qiladi va tasdiqlaydi (audit, idempotent)', async () => {
    const r = await dApprove('dir', D('15'), false);
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.driver.id, D('15'));
    assert.strictEqual(r.body.driver.is_pending, true);
    assert.strictEqual(await audits('driver', D('15'), 'core.driver.revoke'), 1);
    assert.strictEqual((await dApprove('dir', D('15'), false)).status, 200);
    assert.strictEqual(await audits('driver', D('15'), 'core.driver.revoke'), 1);
    const a = await dApprove('dir', D('15'), true);
    assert.strictEqual(a.body.driver.is_pending, false);
    assert.strictEqual(await audits('driver', D('15'), 'core.driver.approve'), 1);
  });

  await t.test('rad etiladi: dispetcher/logistika/haydovchi → 403, boshqa korxona → 404, noto\'g\'ri kiritish → 400', async () => {
    const before = await q('SELECT COUNT(*)::int n FROM audit_logs');
    for (const who of ['disp', 'log', 'drv14']) {
      assert.strictEqual((await vApprove(who, V('06'), true)).status, 403, who);
      assert.strictEqual((await dApprove(who, D('15'), false)).status, 403, who);
    }
    // boshqa korxona rahbari: 404, tasdiq holati oshkor qilinmaydi
    for (const [r, re] of [[await vApprove('otherDir', V('06'), true), /Transport topilmadi/],
                           [await dApprove('otherDir', D('15'), false), /Haydovchi topilmadi/]]) {
      assert.strictEqual(r.status, 404, JSON.stringify(r.body));
      assert.match(JSON.stringify(r.body), re);
      assert.doesNotMatch(JSON.stringify(r.body), /tasdiq/);
    }
    // o'z korxonasi rahbari boshqa korxona transportini/haydovchisini o'zgartira olmaydi
    assert.strictEqual((await vApprove('dir', V('01'), false)).status, 404);
    assert.strictEqual((await dApprove('dir', D('11'), false)).status, 404);
    assert.strictEqual((await call('dir', 'post', `/api/v1/core/vehicles/${V('06')}/approval`, { approved: 'true' })).status, 400);
    assert.strictEqual((await call('dir', 'post', '/api/v1/core/vehicles/abc/approval', { approved: true })).status, 400);
    assert.deepStrictEqual(await q('SELECT COUNT(*)::int n FROM audit_logs'), before, 'rad etilganda audit yozilmasin');
    assert.deepStrictEqual(await q('SELECT is_approved FROM vehicles WHERE id = ANY($1) ORDER BY id', [[V('01'), V('06')]]),
      [{ is_approved: true }, { is_approved: false }]);
    assert.deepStrictEqual(await q('SELECT is_pending FROM drivers WHERE id = ANY($1) ORDER BY id', [[D('11'), D('15')]]),
      [{ is_pending: false }, { is_pending: false }]);
  });

  let pendingDriver;
  let pendingVehicle;
  await t.test('dispetcher qo\'shgan haydovchi pending: biriktirilmaydi, transportga bog\'lanmaydi (SEC-R21-04)', async () => {
    const r = await call('disp', 'post', '/api/v1/core/staff', { telegram_id: 900000801, full_name: 'Pending Haydovchi (T028)', role: 'driver' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.strictEqual(r.body.driver.is_pending, true);
    pendingDriver = r.body.driver.id;
    assert.strictEqual(await audits('driver', pendingDriver, 'core.driver.approve'), 0);
    // dispetcher boshqa rol qo'sha olmaydi va xodimni tahrirlay olmaydi
    assert.strictEqual((await call('disp', 'post', '/api/v1/core/staff', { telegram_id: 900000802, full_name: 'X', role: 'dispatcher' })).status, 403);
    assert.strictEqual((await call('disp', 'put', `/api/v1/core/staff/${r.body.id}`, { full_name: 'Y' })).status, 403);
    const id = await newOrder('Pending haydovchi');
    const a = await assign('disp', id, pendingDriver, V('04'));
    assert.strictEqual(a.status, 409, JSON.stringify(a.body));
    assert.match(JSON.stringify(a.body), /Haydovchi tasdiqlanmagan/);
    assert.strictEqual(await audits('order', id, 'core.order.assign'), 0);
    // SEC-R21-04: transportga bog'lab bo'lmaydi (yangi ham, mavjud ham)
    const b = await call('disp', 'post', '/api/v1/core/vehicles', { plate_number: '01 P 001 AA', type: 'van', driver_id: pendingDriver });
    assert.strictEqual(b.status, 409, JSON.stringify(b.body));
    assert.match(JSON.stringify(b.body), /Haydovchi tasdiqlanmagan/);
    assert.strictEqual((await call('dir', 'put', `/api/v1/core/vehicles/${V('06')}`, { driver_id: pendingDriver })).status, 409);
    assert.strictEqual((await q('SELECT COUNT(*)::int n FROM vehicles WHERE driver_id = $1', [pendingDriver]))[0].n, 0);
  });

  await t.test('dispetcher qo\'shgan transport pending: biriktirilmaydi; tahrirlash va SD yo\'li bilan tasdiqlay olmaydi', async () => {
    const r = await call('disp', 'post', '/api/v1/core/vehicles', { plate_number: '01 P 002 AA', type: 'van', is_approved: true });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.strictEqual(r.body.is_approved, false);
    pendingVehicle = r.body.id;
    assert.strictEqual(await audits('vehicle', pendingVehicle, 'core.vehicle.approve'), 0);
    const id = await newOrder('Pending transport');
    const a = await assign('disp', id, D('12'), pendingVehicle);
    assert.strictEqual(a.status, 409, JSON.stringify(a.body));
    assert.match(JSON.stringify(a.body), /01 P 002 AA transporti tasdiqlanmagan/);
    // tahrirlash orqali (HTTP va funksiya darajasida) is_approved o'zgarmaydi
    assert.strictEqual((await call('disp', 'put', `/api/v1/core/vehicles/${pendingVehicle}`, { model: 'Damas', is_approved: true })).status, 200);
    const ctx = JSON.stringify({ company_id: M, user_id: U('02'), role: 'dispatcher' });
    await db.pool.query('SELECT core_vehicle_save($1::jsonb, $2, $3::jsonb)', [ctx, pendingVehicle, JSON.stringify({ is_approved: 'true', model: 'X' })]);
    await db.pool.query('SELECT core_staff_save($1::jsonb, NULL, $2::jsonb)', [ctx, JSON.stringify({ telegram_id: '900000803', full_name: 'Z', role: 'driver', is_pending: 'false' })])
      .then((res) => assert.strictEqual(res.rows[0].core_staff_save.driver.is_pending, true));
    // muzlatilgan SD yo'li: faqat rahbar
    for (const who of ['disp', 'log']) {
      const s = await call(who, 'post', `/api/v1/distribution/vehicles/${pendingVehicle}/approval`, { approved: true });
      assert.strictEqual(s.status, 403, `${who}: ${JSON.stringify(s.body)}`);
    }
    await assert.rejects(db.pool.query('SELECT sd_approve_vehicle($1::jsonb, $2, true)', [ctx, pendingVehicle]), (e) => e.code === 'SD403');
    assert.deepStrictEqual(await q('SELECT is_approved FROM vehicles WHERE id = $1', [pendingVehicle]), [{ is_approved: false }]);
    assert.strictEqual(await audits('vehicle', pendingVehicle, 'sd.vehicle.approve'), 0);
    assert.strictEqual((await assign('disp', id, D('12'), pendingVehicle)).status, 409);
  });

  await t.test('rahbar tasdiqlagach biriktiriladi; SD yo\'li ham rahbar uchun ishlaydi', async () => {
    assert.strictEqual((await dApprove('dir', pendingDriver, true)).status, 200);
    assert.strictEqual((await vApprove('dir', pendingVehicle, true)).status, 200);
    const id = await newOrder('Tasdiqlangach');
    const a = await assign('disp', id, pendingDriver, pendingVehicle);
    assert.strictEqual(a.status, 200, JSON.stringify(a.body));
    // endi transportga bog'lash ham mumkin
    assert.strictEqual((await call('disp', 'put', `/api/v1/core/vehicles/${pendingVehicle}`, { driver_id: pendingDriver })).status, 200);
    const sd = await call('dir', 'post', `/api/v1/distribution/vehicles/${V('06')}/approval`, { approved: true });
    assert.strictEqual(sd.status, 200, JSON.stringify(sd.body));
    await call('dir', 'post', `/api/v1/distribution/vehicles/${V('06')}/approval`, { approved: false }).expect(200);
    await status('disp', id, 'cancelled', 'T028 tozalash').expect(200);
  });

  await t.test('rahbar qo\'shgan haydovchi va transport darhol tasdiqlangan, audit bilan', async () => {
    const d = await call('dir', 'post', '/api/v1/core/staff', { telegram_id: 900000804, full_name: 'Rahbar haydovchisi (T028)', role: 'driver' });
    assert.strictEqual(d.status, 201, JSON.stringify(d.body));
    assert.strictEqual(d.body.driver.is_pending, false);
    const [da] = await q("SELECT actor_role, data FROM audit_logs WHERE entity = 'driver' AND entity_id = $1 AND action = 'core.driver.approve'", [d.body.driver.id]);
    assert.deepStrictEqual(da, { actor_role: 'director', data: { user_id: d.body.id, is_pending: false, source: 'create' } });
    const v = await call('dir', 'post', '/api/v1/core/vehicles', { plate_number: '01 R 001 AA', type: 'yuk', driver_id: d.body.driver.id });
    assert.strictEqual(v.status, 201, JSON.stringify(v.body));
    assert.strictEqual(v.body.is_approved, true);
    const [va] = await q("SELECT data FROM audit_logs WHERE entity = 'vehicle' AND entity_id = $1 AND action = 'core.vehicle.approve'", [v.body.id]);
    assert.deepStrictEqual(va.data, { plate_number: '01 R 001 AA', is_approved: true, source: 'create' });
    const id = await newOrder('Rahbar qo\'shgan');
    assert.strictEqual((await assign('disp', id, d.body.driver.id, v.body.id)).status, 200);
    await status('disp', id, 'cancelled', 'T028 tozalash').expect(200);
    // tahrirlash approve auditini qayta yozmaydi
    await call('dir', 'put', `/api/v1/core/staff/${d.body.id}`, { phone: '+998900000804' }).expect(200);
    assert.strictEqual(await audits('driver', d.body.driver.id, 'core.driver.approve'), 1);
  });

  const orderSnap = async (id) => ({
    order: (await q('SELECT status, driver_id, vehicle_id, updated_at FROM orders WHERE id = $1', [id]))[0],
    statusAudits: await audits('order', id, 'core.order.status'),
    busy: (await q('SELECT (SELECT status FROM vehicles WHERE id = $1) v, (SELECT status FROM drivers WHERE id = $2) d', [V('04'), D('14')]))[0],
  });

  await t.test('SEC-R21-01: biriktirilgandan keyin transport tasdig\'i bekor qilinsa loading → 409, buyurtma o\'zgarmaydi', async () => {
    const id = await newOrder('R21-01 transport');
    assert.strictEqual((await assign('disp', id, D('14'), V('04'))).status, 200);
    assert.strictEqual((await vApprove('dir', V('04'), false)).status, 200, 'pending buyurtmadagi transport tasdig\'ini bekor qilish mumkin');
    try {
      const before = await orderSnap(id);
      for (const who of ['disp', 'dir']) {
        const r = await status(who, id, 'loading');
        assert.strictEqual(r.status, 409, JSON.stringify(r.body));
        assert.match(JSON.stringify(r.body), /70 D 111 EF transporti tasdiqlanmagan/);
      }
      assert.deepStrictEqual(await orderSnap(id), before);
      assert.deepStrictEqual(before.busy, { v: 'available', d: 'online' });
      assert.strictEqual(before.statusAudits, 0);
    } finally {
      await vApprove('dir', V('04'), true).expect(200);
    }
    // haydovchi tasdig'i bekor qilinsa ham
    assert.strictEqual((await dApprove('dir', D('14'), false)).status, 200);
    try {
      const before = await orderSnap(id);
      const r = await status('disp', id, 'loading');
      assert.strictEqual(r.status, 409, JSON.stringify(r.body));
      assert.match(JSON.stringify(r.body), /Haydovchi tasdiqlanmagan/);
      assert.deepStrictEqual(await orderSnap(id), before);
    } finally {
      await dApprove('dir', D('14'), true).expect(200);
    }
    // qayta tasdiqlangach reys boshlanadi
    assert.strictEqual((await status('disp', id, 'loading')).status, 200);

    // faol reysda tasdiqni bekor qilish rad etiladi (core yo'li)
    const rv = await vApprove('dir', V('04'), false);
    assert.strictEqual(rv.status, 409, JSON.stringify(rv.body));
    assert.strictEqual((await dApprove('dir', D('14'), false)).status, 409);
    assert.deepStrictEqual(await q('SELECT (SELECT is_approved FROM vehicles WHERE id = $1) v, (SELECT is_pending FROM drivers WHERE id = $2) d',
      [V('04'), D('14')]), [{ v: true, d: false }]);

    // muzlatilgan SD yo'li faol reysni tekshirmaydi — on_road da qayta tekshiruv ushlaydi
    await call('dir', 'post', `/api/v1/distribution/vehicles/${V('04')}/approval`, { approved: false }).expect(200);
    try {
      const before = await orderSnap(id);
      const r = await status('drv14', id, 'on_road');
      assert.strictEqual(r.status, 409, JSON.stringify(r.body));
      assert.deepStrictEqual(await orderSnap(id), before);
    } finally {
      await vApprove('dir', V('04'), true).expect(200);
    }
    assert.strictEqual((await status('drv14', id, 'on_road')).status, 200);
    assert.strictEqual((await status('drv14', id, 'delivered')).status, 200);
    assert.deepStrictEqual((await orderSnap(id)).busy, { v: 'available', d: 'online' });
  });

  await t.test('ruxsatlar: yangi va o\'zgargan funksiyalar faqat service_role', async () => {
    for (const sig of ['core_driver_approve(jsonb,uuid,boolean)', 'core_vehicle_approve(jsonb,uuid,boolean)',
      'core_staff_save(jsonb,uuid,jsonb,uuid)', 'core_vehicle_save(jsonb,uuid,jsonb)', 'core_order_assign(jsonb,uuid,uuid,uuid)',
      'core_order_status(jsonb,uuid,text,text)', 'core_user_json(uuid)', 'sd_approve_vehicle(jsonb,uuid,boolean)']) {
      const acl = await q(`SELECT has_function_privilege('anon', $1, 'EXECUTE') AS anon,
                                  has_function_privilege('authenticated', $1, 'EXECUTE') AS auth,
                                  has_function_privilege('service_role', $1, 'EXECUTE') AS srv`, [sig]);
      assert.deepStrictEqual(acl, [{ anon: false, auth: false, srv: true }], sig);
      const [p] = await q('SELECT prosecdef FROM pg_proc WHERE oid = $1::regprocedure', [sig]);
      assert.strictEqual(p.prosecdef, false, `${sig}: SECURITY DEFINER bo'lmasin`);
    }
  });
});

test('TASK-028: SEC-R21-02 — bekor qilish va biriktirish ketma-ket (faqat haqiqiy Postgres)',
  { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL yo\'q (PGlite bitta ulanish)' }, async (t) => {
    const { db, newOrder } = await setup(t);
    const dir = JSON.stringify({ company_id: M, user_id: U('01'), role: 'director' });
    const disp = JSON.stringify({ company_id: M, user_id: U('02'), role: 'dispatcher' });
    const id = await newOrder('R21-02');
    const b = await db.pool.connect();
    try {
      await b.query('BEGIN');
      await b.query('SELECT core_vehicle_approve($1::jsonb, $2, false)', [dir, V('05')]);
      let done = false;
      const a = db.pool.query('SELECT core_order_assign($1::jsonb, $2, $3, $4)', [disp, id, D('15'), V('05')])
        .then(() => { done = true; return null; }, (e) => { done = true; return e; });
      await new Promise((r) => setTimeout(r, 500));
      assert.strictEqual(done, false, 'biriktirish bekor qilish tranzaksiyasini kutishi kerak');
      await b.query('COMMIT');
      const err = await a;
      assert.ok(err && err.code === 'SD409', `SD409 kutilgan: ${err && err.message}`);
      assert.deepStrictEqual((await db.pool.query('SELECT driver_id, vehicle_id FROM orders WHERE id = $1', [id])).rows,
        [{ driver_id: null, vehicle_id: null }]);

      // teskari: reys boshlanayotganda (loading tranzaksiyasi ochiq) bekor qilish kutadi va 409
      await b.query('SELECT core_vehicle_approve($1::jsonb, $2, true)', [dir, V('05')]);
      await db.pool.query('SELECT core_order_assign($1::jsonb, $2, $3, $4)', [disp, id, D('15'), V('05')]);
      await b.query('BEGIN');
      await b.query("SELECT core_order_status($1::jsonb, $2, 'loading')", [disp, id]);
      done = false;
      const r = db.pool.query('SELECT core_vehicle_approve($1::jsonb, $2, false)', [dir, V('05')])
        .then(() => { done = true; return null; }, (e) => { done = true; return e; });
      await new Promise((res) => setTimeout(res, 500));
      assert.strictEqual(done, false, 'bekor qilish reys boshlanishini kutishi kerak');
      await b.query('COMMIT');
      const err2 = await r;
      assert.ok(err2 && err2.code === 'SD409', `SD409 kutilgan: ${err2 && err2.message}`);
    } finally {
      await b.query('ROLLBACK').catch(() => {});
      b.release();
    }
  });

test('TASK-028: 012 migratsiyasi 001–011 qo\'llangan mavjud bazaga alohida qo\'llanadi', async () => {
  const { openDatabase, migrate } = require('../src/db/localDb');
  const { ROOT } = require('../scripts/sqlFiles');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-t028-'));
  const db = await openDatabase({ url: '', dataDir: dir });
  try {
    await migrate(db, { demo: true, log: () => {} });
    // 012 dan oldingi holat: 010/011 funksiyalari, yangi funksiyalar yo'q, schema_migrations da 012 yo'q
    await db.exec(fs.readFileSync(path.join(ROOT, 'migrations/010_core_functions.sql'), 'utf8'));
    await db.exec(fs.readFileSync(path.join(ROOT, 'migrations/011_core_assign_requires_approval.sql'), 'utf8'));
    await db.exec('DROP FUNCTION core_driver_approve(jsonb,uuid,boolean); DROP FUNCTION core_vehicle_approve(jsonb,uuid,boolean);');
    await db.query('DELETE FROM schema_migrations WHERE name = $1', [MIG012]);
    const ctx = JSON.stringify({ company_id: M, user_id: U('02'), role: 'dispatcher' });
    const save = async (plate) => (await db.query("SELECT (core_vehicle_save($1::jsonb, NULL, $2::jsonb)->>'is_approved') AS a",
      [ctx, JSON.stringify({ plate_number: plate, type: 'van' })])).rows[0].a;
    assert.strictEqual(await save('01 M 001 AA'), 'true', 'eski (010) xatti-harakat: dispetcher qo\'shgani darhol tasdiqlangan');

    const applied = await migrate(db, { log: () => {} });
    assert.deepStrictEqual(applied, [MIG012], 'faqat 012 qo\'llansin');
    assert.strictEqual(await save('01 M 002 AA'), 'false');
    assert.deepStrictEqual(await migrate(db, { log: () => {} }), [], 'qayta ishga tushirish hech narsa qo\'llamasin');
    // 012 ni qayta bajarish ham xatosiz (CREATE OR REPLACE + ruxsatlar)
    await db.exec(fs.readFileSync(path.join(ROOT, MIG012), 'utf8'));
    assert.strictEqual(await save('01 M 003 AA'), 'false');
  } finally {
    await db.end();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
