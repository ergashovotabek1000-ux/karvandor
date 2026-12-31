/**
 * Haydovchi ilovasi (Professional dizayn) jonli rejimda: haqiqiy API va PGlite bilan.
 * Dispetcher reys yaratib biriktiradi → haydovchi ilovasida reys ko'rinadi → holat tugmasi bilan
 * yuklash (loading), yo'lga chiqish (on_road), manzilga yetish (ilovada), topshirish (delivered).
 * Haydovchi buyurtmani bekor qila olmaydi; dispetcher telefoni buyurtmada.
 */
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const { openPanel, supertestApi } = require('./helpers/proPanel');
const rpc = require('../src/modules/distribution/rpc');

const M = '22222222-0000-0000-0000-000000000001';
const U = (n) => 'aaaaaaaa-0000-0000-0000-0000000000' + n;
const D = (n) => 'bbbbbbbb-0000-0000-0000-0000000000' + n;
const V = (n) => 'cccccccc-0000-0000-0000-0000000000' + n;

test('Haydovchi ilovasi jonli rejimda', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());
  const tok = {
    disp: tokenFor({ userId: U('02'), role: 'dispatcher', companyId: M }),
    drv: tokenFor({ userId: U('14'), role: 'driver', companyId: M }),
  };
  const post = (who, path, body) => request(app).post(path).set('Authorization', 'Bearer ' + tok[who]).send(body || {});
  const get = (who, path) => request(app).get(path).set('Authorization', 'Bearer ' + tok[who]);

  const o = (await post('disp', '/api/v1/core/orders', { cargo_name: 'Un (TEST)', cargo_weight: '10', from_city: 'Navoiy', to_city: 'Buxoro',
    from_address: 'Navoiy Un Zavodi', to_address: 'Buxoro, bozor' })).body;
  assert.strictEqual((await post('disp', '/api/v1/core/orders/' + o.id + '/assign', { driver_id: D('14'), vehicle_id: V('04') })).status, 200);
  assert.ok((await get('drv', '/api/v1/core/orders/' + o.id)).body.dispatcher, "buyurtmada mas'ul dispetcher");
  assert.strictEqual((await post('drv', '/api/v1/core/orders/' + o.id + '/status', { status: 'cancelled', note: 'x' })).status, 403,
    'haydovchi bekor qila olmaydi');

  const p = await openPanel({ dir: 'pro-haydovchi', app: 'driver', token: tok.drv, api: supertestApi(app) });
  t.after(() => p.close());
  const comp = p.w.__dcApp.comp;
  const statusOf = async () => (await get('drv', '/api/v1/core/orders/' + o.id)).body.status;
  const pill = async () => { comp.renderVals().pillAct(); await p.flush(); await p.flush(); };
  try {
    assert.strictEqual(comp.constructor.name, 'Live');
    comp.setState({ screen: 'app', tab: 'trips' });
    await p.flush();
    assert.ok(p.text().includes(o.order_no), "reys ilovada ko'rinadi");
    assert.ok(p.text().includes('Navoiy Un Zavodi'), 'yuklash manzili');

    await pill(); // Yuklash joyiga yetib keldim
    assert.strictEqual(await statusOf(), 'loading');
    await pill(); // Yuk ortildi, yo'lga chiqdim
    assert.strictEqual(await statusOf(), 'on_road');
    await pill(); // Manzilga yetib keldim (faqat ilovada)
    assert.strictEqual(await statusOf(), 'on_road');
    assert.strictEqual(comp.state.step, 3);
    await pill(); // Yuk topshirildi
    assert.strictEqual(await statusOf(), 'delivered');
    assert.strictEqual(comp.state.step, 4, 'yakunlandi ekrani');
    await pill(); // Keyingi reysni ochish
    assert.strictEqual(comp.state.trip, null, "boshqa reys yo'q");
    assert.deepStrictEqual(p.errors, []);
  } catch (e) { console.error(p.errors); throw e; }
});
