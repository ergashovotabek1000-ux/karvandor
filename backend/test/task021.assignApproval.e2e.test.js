/**
 * TASK-021 (biznes qoidasi 3, D-003): buyurtmaga faqat korxona tasdiqlagan transport va haydovchi biriktiriladi.
 * Haqiqiy /api/v1/core API va Postgres funksiyasi (migratsiya 011) bilan; TEST_DATABASE_URL bo'lmasa PGlite.
 *
 * Tekshiriladi: tasdiqlanmagan transport / tasdiqlanmagan (is_pending) haydovchi / faol bo'lmagan haydovchi rad etiladi,
 * rad etilganda buyurtma o'zgarmaydi va 'core.order.assign' audit yozuvi paydo bo'lmaydi; tasdiqlanganlar avvalgidek
 * biriktiriladi; boshqa korxona haydovchisi/transporti/buyurtmasi avvalgidek 404 (tasdiq holati oshkor bo'lmaydi);
 * 001–010 qo'llangan bazaga 011 alohida qo'llanadi.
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
const MIG011 = 'migrations/011_core_assign_requires_approval.sql';

test('TASK-021: biriktirish faqat tasdiqlangan transport va haydovchi bilan', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());

  const tok = {
    disp: tokenFor({ userId: U('02'), role: 'dispatcher', companyId: M }),
    dir: tokenFor({ userId: U('01'), role: 'director', companyId: M }),
    otherDisp: tokenFor({ userId: U('03'), role: 'dispatcher', companyId: T1 }),
  };
  const call = (who, method, p, body) => {
    const r = request(app)[method](p).set('Authorization', `Bearer ${tok[who]}`);
    return body === undefined ? r : r.send(body);
  };
  const q = async (sql, params = []) => (await db.pool.query(sql, params)).rows;
  const newOrder = async (name) => {
    const r = await call('disp', 'post', '/api/v1/core/orders', { cargo_name: `${name} (TEST)`, from_city: 'Navoiy', to_city: 'Qarshi' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    return r.body.id;
  };
  const assign = (who, id, driver, vehicle) => call(who, 'post', `/api/v1/core/orders/${id}/assign`, { driver_id: driver, vehicle_id: vehicle });
  const snapshot = async (id) => ({
    order: (await q('SELECT driver_id, vehicle_id, status, updated_at FROM orders WHERE id = $1', [id]))[0],
    assignAudits: (await q("SELECT COUNT(*)::int n FROM audit_logs WHERE entity = 'order' AND entity_id = $1 AND action = 'core.order.assign'", [id]))[0].n,
  });
  const assertRefused = async (res, status, re, id, before) => {
    assert.strictEqual(res.status, status, JSON.stringify(res.body));
    if (re) assert.match(JSON.stringify(res.body), re);
    assert.deepStrictEqual(await snapshot(id), before, 'rad etilganda buyurtma va audit o\'zgarmasin');
    assert.strictEqual(before.assignAudits, 0);
    assert.strictEqual(before.order.driver_id, null);
    assert.strictEqual(before.order.vehicle_id, null);
  };

  // Seed: V06 (01 F 333 GH) — M korxonasining tasdiqlanmagan transporti; D14/V04, D15/V05 — tasdiqlangan
  assert.deepStrictEqual(await q('SELECT company_id, is_approved FROM vehicles WHERE id = $1', [V('06')]), [{ company_id: M, is_approved: false }]);

  await t.test('tasdiqlanmagan transport → 409, buyurtma va audit o\'zgarmaydi', async () => {
    const id = await newOrder('Tasdiqlanmagan transport');
    const before = await snapshot(id);
    await assertRefused(await assign('disp', id, D('14'), V('06')), 409, /01 F 333 GH transporti tasdiqlanmagan/, id, before);
    // rahbar uchun ham qoida bir xil
    await assertRefused(await assign('dir', id, D('14'), V('06')), 409, /tasdiqlanmagan/, id, before);
  });

  await t.test('tasdiqlanmagan (is_pending) haydovchi → 409, buyurtma va audit o\'zgarmaydi', async () => {
    const id = await newOrder('Tasdiqlanmagan haydovchi');
    await q('UPDATE drivers SET is_pending = true WHERE id = $1', [D('15')]);
    try {
      const before = await snapshot(id);
      await assertRefused(await assign('disp', id, D('15'), V('05')), 409, /Haydovchi tasdiqlanmagan/, id, before);
      // ikkisi ham tasdiqlanmagan bo'lsa — haydovchi xatosi birinchi
      await assertRefused(await assign('disp', id, D('15'), V('06')), 409, /Haydovchi tasdiqlanmagan/, id, before);
      // is_pending NULL ham tasdiqlanmagan hisoblanadi
      await q('UPDATE drivers SET is_pending = NULL WHERE id = $1', [D('15')]);
      await assertRefused(await assign('disp', id, D('15'), V('05')), 409, /Haydovchi tasdiqlanmagan/, id, before);
    } finally {
      await q('UPDATE drivers SET is_pending = false WHERE id = $1', [D('15')]);
    }
  });

  await t.test('faol bo\'lmagan haydovchi → 404 (avvalgi xatti-harakat), buyurtma va audit o\'zgarmaydi', async () => {
    const id = await newOrder('Faolsiz haydovchi');
    await q('UPDATE users SET is_active = false WHERE id = $1', [U('14')]);
    try {
      const before = await snapshot(id);
      await assertRefused(await assign('disp', id, D('14'), V('04')), 404, /Haydovchi korxonada topilmadi/, id, before);
    } finally {
      await q('UPDATE users SET is_active = true WHERE id = $1', [U('14')]);
    }
  });

  await t.test('boshqa korxona: haydovchi, transport (tasdiqlanmagan bo\'lsa ham) va buyurtma → 404', async () => {
    const id = await newOrder('Boshqa korxona');
    const before = await snapshot(id);
    await assertRefused(await assign('disp', id, D('11'), V('04')), 404, /Haydovchi korxonada topilmadi/, id, before);
    await q('UPDATE vehicles SET is_approved = false WHERE id = $1', [V('01')]);
    try {
      // boshqa korxonaning tasdiqlanmagan transporti: 409 emas, 404 — tasdiq holati oshkor qilinmaydi
      await assertRefused(await assign('disp', id, D('14'), V('01')), 404, /Transport korxonada topilmadi/, id, before);
    } finally {
      await q('UPDATE vehicles SET is_approved = true WHERE id = $1', [V('01')]);
    }
    await assertRefused(await assign('otherDisp', id, D('11'), V('01')), 404, /Buyurtma topilmadi/, id, before);
  });

  await t.test('tasdiqlangan haydovchi va transport → avvalgidek 200 va audit', async () => {
    const id = await newOrder('Tasdiqlangan');
    const r = await assign('disp', id, D('14'), V('04'));
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.driver.id, D('14'));
    assert.strictEqual(r.body.vehicle.id, V('04'));
    assert.strictEqual(r.body.status, 'pending');
    const audit = await q("SELECT data FROM audit_logs WHERE entity = 'order' AND entity_id = $1 AND action = 'core.order.assign'", [id]);
    assert.deepStrictEqual(audit.map((a) => a.data), [{ driver_id: D('14'), vehicle_id: V('04') }]);
  });

  await t.test('transport keyinroq tasdiqlansa biriktiriladi (tekshiruv joriy holatga qaraydi)', async () => {
    const id = await newOrder('Keyin tasdiqlangan');
    assert.strictEqual((await assign('disp', id, D('12'), V('06'))).status, 409);
    await q('UPDATE vehicles SET is_approved = true WHERE id = $1', [V('06')]);
    try {
      const r = await assign('disp', id, D('12'), V('06'));
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    } finally {
      await q('UPDATE vehicles SET is_approved = false WHERE id = $1', [V('06')]);
    }
  });

  await t.test('funksiya darajasida: SD409 va ruxsatlar faqat service_role', async () => {
    const id = await newOrder('Funksiya');
    const ctx = JSON.stringify({ company_id: M, user_id: U('02'), role: 'dispatcher' });
    await assert.rejects(db.pool.query('SELECT core_order_assign($1::jsonb, $2, $3, $4)', [ctx, id, D('14'), V('06')]),
      (e) => e.code === 'SD409' && /tasdiqlanmagan/.test(e.message));
    const acl = await q(`SELECT has_function_privilege('anon', 'core_order_assign(jsonb,uuid,uuid,uuid)', 'EXECUTE') AS anon,
                                has_function_privilege('authenticated', 'core_order_assign(jsonb,uuid,uuid,uuid)', 'EXECUTE') AS auth,
                                has_function_privilege('service_role', 'core_order_assign(jsonb,uuid,uuid,uuid)', 'EXECUTE') AS srv`);
    assert.deepStrictEqual(acl, [{ anon: false, auth: false, srv: true }]);
  });
});

test('TASK-021: 011 migratsiyasi 001–010 qo\'llangan mavjud bazaga alohida qo\'llanadi', async () => {
  const { openDatabase, migrate } = require('../src/db/localDb');
  const { ROOT } = require('../scripts/sqlFiles');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-t021-'));
  const db = await openDatabase({ url: '', dataDir: dir });
  try {
    await migrate(db, { demo: true, log: () => {} });
    // 011 dan oldingi holatga qaytarish: 010 ning eski funksiyasi va schema_migrations da 011 yo'q
    await db.exec(fs.readFileSync(path.join(ROOT, 'migrations/010_core_functions.sql'), 'utf8'));
    await db.query('DELETE FROM schema_migrations WHERE name = $1', [MIG011]);
    const ctx = JSON.stringify({ company_id: M, user_id: U('02'), role: 'dispatcher' });
    const data = JSON.stringify({ cargo_name: 'X (TEST)', from_city: 'A', to_city: 'B' });
    const mk = async () => (await db.query("SELECT (core_order_create($1::jsonb, $2::jsonb)->>'id') AS id", [ctx, data])).rows[0].id;
    // eski (010) funksiya tasdiqlanmagan transportni biriktirib yuborardi — bo'shliq haqiqatan bor edi
    await db.query('SELECT core_order_assign($1::jsonb, $2, $3, $4)', [ctx, await mk(), D('14'), V('06')]);

    const applied = await migrate(db, { log: () => {} });
    assert.deepStrictEqual(applied, [MIG011], 'faqat 011 qo\'llansin');
    await assert.rejects(db.query('SELECT core_order_assign($1::jsonb, $2, $3, $4)', [ctx, await mk(), D('14'), V('06')]), /tasdiqlanmagan/);
    assert.deepStrictEqual(await migrate(db, { log: () => {} }), [], 'qayta ishga tushirish hech narsa qo\'llamasin');
  } finally {
    await db.end();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
