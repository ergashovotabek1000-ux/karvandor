/**
 * PR #4 avtomatik tekshiruvidagi (Graphify) P1 topilmalar bo'yicha testlar:
 *  1) core_* funksiyalari anon va authenticated uchun yopiq (topilma tasdiqlanmadi: bu test buni qotiradi)
 *  2) taklif qabul qilinganda narx taklifning eng so'nggi holatidan olinadi, qaytarilgan taklif qabul qilinmaydi
 *  3) og'irlik ming ajratgich bilan to'g'ri o'qiladi (KV.weight)
 *  4) reys yaratilib, haydovchi biriktirish muvaffaqiyatsiz bo'lsa: bitta buyurtma, aniq xabar, forma tozalanadi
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

test('PR #4 tekshiruvi: P1 topilmalar', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());
  const tok = {
    shp: tokenFor({ userId: U('31'), role: 'cargo_owner', companyId: M }),
    t1: tokenFor({ userId: U('03'), role: 'dispatcher', companyId: T1 }),
    t2: tokenFor({ userId: U('04'), role: 'dispatcher', companyId: T2 }),
  };
  const post = (who, path, body) => request(app).post(path).set('Authorization', 'Bearer ' + tok[who]).send(body || {});
  const get = (who, path) => request(app).get(path).set('Authorization', 'Bearer ' + tok[who]);

  await t.test('core_* funksiyalari faqat service_role uchun', async () => {
    const { rows } = await db.pool.query(
      `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname LIKE 'core\\_%'
          AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))`);
    assert.deepStrictEqual(rows, [], "anon yoki authenticated chaqira oladigan core_* funksiya yo'q");
    const { rows: cargo } = await db.pool.query(`SELECT count(*)::int n FROM pg_proc WHERE proname LIKE 'core\\_cargo\\_%'`);
    assert.ok(cargo[0].n >= 15, 'yopish sikli core_cargo_* funksiyalarini topadi');
  });

  await t.test("qabul qilishda taklifning so'nggi narxi; qaytarilgan taklif qabul qilinmaydi", async () => {
    const base = { cargo_name: 'Un', cargo_weight: '20', from_city: 'Navoiy', to_city: 'Samarqand', car_type_needed: 'tent',
      contact_phone: '+998 90 111 22 33', pickup_date: inHours(30), offer_deadline: inHours(20), targets: [T1, T2], kind: 'auction' };
    const req = (await post('shp', '/api/v1/core/shipper/requests', base)).body;
    assert.strictEqual((await post('t1', `/api/v1/core/cargo-requests/${req.id}/offer`, { price_base: '5000000' })).status, 200);
    assert.strictEqual((await post('t1', `/api/v1/core/cargo-requests/${req.id}/offer`, { price_base: '4500000' })).status, 200);
    assert.strictEqual((await post('t2', `/api/v1/core/cargo-requests/${req.id}/offer`, { price_base: '4700000' })).status, 200);
    assert.strictEqual((await post('t2', `/api/v1/core/cargo-requests/${req.id}/offer/withdraw`)).status, 200);
    const full = (await get('shp', `/api/v1/core/shipper/requests/${req.id}`)).body;
    const o1 = full.offers.find((o) => Number(o.price_total) === 4500000);
    const mine2 = (await get('t2', '/api/v1/core/cargo-requests')).body.find((r) => r.id === req.id).my_offer;
    const o2 = mine2 && mine2.status === 'withdrawn' ? mine2 : null;
    assert.ok(o1 && o2, "ikkala taklif ko'rinadi");
    assert.strictEqual((await post('shp', `/api/v1/core/shipper/offers/${o2.id}/accept`)).status, 409, 'qaytarilgan taklif qabul qilinmaydi');
    assert.strictEqual((await post('shp', `/api/v1/core/shipper/offers/${o1.id}/accept`)).status, 200);
    const order = (await get('t1', '/api/v1/core/orders')).body.find((x) => (x.notes || '').includes(req.request_no));
    assert.strictEqual(Number(order.price), 4500000, "buyurtma taklifning so'nggi narxi bilan");
    assert.strictEqual((await post('t2', `/api/v1/core/cargo-requests/${req.id}/offer`, { price_base: '4000000' })).status, 409,
      "tanlangan so'rovga yangi taklif berib bo'lmaydi");
  });

  await t.test("og'irlik: ming ajratgich va kasr", async () => {
    const p = await openPanel({ dir: 'pro-dispetcher', live: false });
    try {
      const w = (s) => p.w.KV.weight(s);
      assert.strictEqual(w('22'), '22');
      assert.strictEqual(w('22,5'), '22.5');
      assert.strictEqual(w('1 500'), '1500');
      assert.strictEqual(w('1.500,5'), '1500.5');
      assert.strictEqual(w('1,500.5'), '1500.5');
      assert.strictEqual(w('1.250.000'), '1250000');
      assert.strictEqual(w('18 t'), '18');
      assert.strictEqual(w(''), '');
    } finally { p.close(); }
  });

  await t.test('reys: haydovchi biriktirilmasa bitta buyurtma va aniq xabar', async () => {
    const base = supertestApi(app);
    const api = async (method, url, body, headers) => (/\/assign$/.test(url)
      ? { status: 409, body: { error: 'Transport band' } } : base(method, url, body, headers));
    const p = await openPanel({ dir: 'pro-dispetcher', app: 'dispatcher', token: tok.t1, api });
    try {
      const comp = p.w.__dcApp.comp;
      const staff = (await get('t1', '/api/v1/core/staff')).body.find((u) => u.role === 'driver' && u.driver && u.driver.vehicle);
      assert.ok(staff, 'mashinasi bor haydovchi bor');
      const before = (await get('t1', '/api/v1/core/orders')).body.length;
      comp.setState({ view: 'new', f: Object.assign({}, comp.state.f, { cargo: 'Sement', w: '1.500,5', drv: staff.full_name }) });
      await p.flush();
      await p.click('Reys yaratish');
      await p.flush();
      const orders = (await get('t1', '/api/v1/core/orders')).body;
      assert.strictEqual(orders.length, before + 1, 'bitta buyurtma ochildi');
      const o = orders.find((x) => x.cargo_name === 'Sement');
      assert.strictEqual(Number(o.cargo_weight), 1500.5, "og'irlik 1500.5 t saqlandi");
      assert.ok(!o.driver, 'haydovchi biriktirilmagan');
      assert.ok(/haydovchi biriktirilmadi/.test(comp.state.toast), 'aniq xabar: ' + comp.state.toast);
      assert.strictEqual(comp.state.f.cargo, '', 'forma tozalandi (qayta bosilsa ikkinchi buyurtma ochilmaydi)');
    } finally { p.close(); }
  });
});
