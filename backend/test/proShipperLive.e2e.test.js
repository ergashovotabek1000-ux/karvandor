/**
 * Yuk beruvchi paneli (Professional dizayn) jonli rejimda: haqiqiy API va PGlite bilan.
 * Forma orqali aniq narxli e'lon → dispetcher boshqa narx taklif qiladi → panelda rad etish (boshqa hamkorga qaytadi)
 * → ikkinchi dispetcher taklifi → tasdiqlash (buyurtma). Auksion: formadan yaratish, takliflardan tanlash.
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

test('Yuk beruvchi paneli jonli rejimda', async (t) => {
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

  const p = await openPanel({ dir: 'pro-yuk', app: 'shipper', token: tok.shp, api: supertestApi(app) });
  t.after(() => p.close());
  const comp = p.w.__dcApp.comp;
  const reload = async () => { await comp.reload(); await p.flush(); };
  // Dizayndagi standart sana ("02.01") shu kuni takliflar muddatidan oldin keladi: sinov kunidan qat'i nazar 5 kun keyingi sana
  const ahead = new Date(Date.now() + 5 * 86400e3);
  const future = ('0' + ahead.getDate()).slice(-2) + '.' + ('0' + (ahead.getMonth() + 1)).slice(-2);
  const fillForm = async (f) => { comp.setState({ f: Object.assign({}, comp.state.f, { date: future, ends: 'Ertaga 10:00' }, f) }); await p.flush(); };
  try {
    assert.strictEqual(comp.constructor.name, 'Live');

    // 1. Forma: aniq narx
    await p.click('Yangi yuk');
    assert.ok(p.$$('#app input').length >= 3, 'formada maydonlar bor');
    await fillForm({ kind: 'fixed', cargo: 'Sement M400', w: '22', budget: '7 000 000', to: 'Toshkent' });
    await p.click('Dispetcherlarga yuborish');
    let mine = (await get('shp', '/api/v1/core/shipper/requests')).body;
    const fx = mine.find((r) => r.cargo_name === 'Sement M400');
    assert.ok(fx, "e'lon yaratildi");
    assert.strictEqual(fx.kind, 'fixed');
    assert.strictEqual(Number(fx.price), 7000000);
    assert.strictEqual(fx.targets.length, 2, 'barcha hamkorlarga');
    assert.ok(p.text().includes(fx.request_no));
    assert.ok(p.text().includes('2 ta hamkor'), 'hamkorlar soni haqiqiy');

    // 2. Dispetcher qabul qilib boshqa narx taklif qiladi → panelda rad etish
    assert.strictEqual((await post('t1', '/api/v1/core/cargo-requests/' + fx.id + '/claim')).status, 200);
    assert.strictEqual((await post('t1', '/api/v1/core/cargo-requests/' + fx.id + '/deal', { price: '7400000' })).status, 200);
    await reload();
    assert.ok(p.text().includes('7 400 000'), "taklif qilingan narx ko'rinadi");
    await p.click('Rad etish, boshqasiga uzatish');
    let full = (await get('shp', '/api/v1/core/shipper/requests/' + fx.id)).body;
    assert.strictEqual(full.claimed_by, null);
    assert.strictEqual(full.passed.length, 1);

    // 3. Ikkinchi dispetcher → tasdiqlash → buyurtma
    await post('t2', '/api/v1/core/cargo-requests/' + fx.id + '/claim');
    await post('t2', '/api/v1/core/cargo-requests/' + fx.id + '/deal', { price: '7200000' });
    await reload();
    await p.click('Narxni tasdiqlash');
    full = (await get('shp', '/api/v1/core/shipper/requests/' + fx.id)).body;
    assert.strictEqual(full.status, 'awarded');
    assert.strictEqual(Number(full.order.price), 7200000);

    // 4. Auksion: formadan, takliflardan tanlash
    await p.click('Yangi yuk');
    await fillForm({ kind: 'auction', cargo: "G'isht", w: '15', budget: '4 000 000', to: 'Buxoro' });
    await p.click('Auksionni boshlash');
    mine = (await get('shp', '/api/v1/core/shipper/requests')).body;
    const au = mine.find((r) => r.cargo_name === "G'isht");
    assert.strictEqual(au.kind, 'auction');
    await post('t1', '/api/v1/core/cargo-requests/' + au.id + '/offer', { price_base: '3900000' });
    await post('t2', '/api/v1/core/cargo-requests/' + au.id + '/offer', { price_base: '3850000' });
    comp.setState({ sel: au.request_no });
    await reload();
    const pickBtns = p.$$('#app button').filter((b) => b.textContent.trim() === 'Tanlash');
    assert.strictEqual(pickBtns.length, 2, 'ikki taklif');
    await p.click(pickBtns[0]); // eng arzoni birinchi
    full = (await get('shp', '/api/v1/core/shipper/requests/' + au.id)).body;
    assert.strictEqual(full.status, 'awarded');
    assert.strictEqual(Number(full.accepted_offer.price_total), 3850000);
    assert.deepStrictEqual(p.errors, []);
  } catch (e) { console.error(p.errors); throw e; }
});
