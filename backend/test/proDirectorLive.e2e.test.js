/**
 * Logistika korxonasi rahbari paneli (Professional dizayn) jonli rejimda: haqiqiy API va Postgres (PGlite) bilan.
 * Park va dispetcherlar serverdan keladi; tasdiq kutayotgan dispetcher "Tasdiqlash" bilan faollashadi;
 * "Mashina qo'shish" formasi parkka yangi mashina yozadi.
 */
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const { openPanel, supertestApi } = require('./helpers/proPanel');
const rpc = require('../src/modules/distribution/rpc');

const T1 = '11111111-0000-0000-0000-000000000001';
const U = (n) => 'aaaaaaaa-0000-0000-0000-0000000000' + n;

test('Rahbar paneli jonli rejimda', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());
  await db.pool.query(
    `INSERT INTO users (id, telegram_id, full_name, phone, role, company_id, is_verified, is_active) VALUES
       ($1, 900000051, 'Sanjar Yoqubov', '+998901130051', 'director', $3, true, true),
       ($2, 900000052, 'Zarina Olimova', '+998901130052', 'dispatcher', $3, true, false)`,
    [U('51'), U('52'), T1],
  );
  const tok = tokenFor({ userId: U('51'), role: 'director', companyId: T1 });
  const get = (path) => request(app).get(path).set('Authorization', 'Bearer ' + tok);

  const p = await openPanel({ dir: 'pro-rahbar', app: 'director', token: tok, api: supertestApi(app) });
  t.after(() => p.close());
  try {
    assert.strictEqual(p.w.__dcApp.comp.constructor.name, 'Live', 'jonli komponent ishga tushdi');
    const head = p.text();
    assert.ok(head.includes('Sanjar Yoqubov') && head.includes('Navoiy Trans MChJ'), 'sarlavhada haqiqiy ism va korxona');
    assert.ok(!head.includes('Rustam Ergashev') && !head.includes('namuna ma\'lumotlar'), 'namuna ism va izoh yo\'q');
    assert.ok(p.$$('#app img').every((i) => !i.getAttribute('src').includes('navoiy-trans-servis')), 'namuna logotip almashtirildi');
    await p.click('Park va haydovchilar');
    assert.ok(p.text().includes('A 123 BC'), 'korxona mashinasi ko\'rinadi');
    assert.ok(!p.text().includes('G 444 HI'), 'boshqa korxona mashinasi ko\'rinmaydi');

    await p.click('Dispetcherlar');
    assert.ok(p.text().includes('Zarina Olimova'), 'tasdiq kutayotgan dispetcher ko\'rinadi');
    await p.click('Tasdiqlash');
    await p.flush();
    const staff = (await get('/api/v1/core/staff')).body;
    assert.strictEqual(staff.find((u) => u.id === U('52')).is_active, true, 'dispetcher faollashdi');

    await p.click('Park va haydovchilar');
    await p.click("Mashina qo'shish");
    const input = (ph) => p.$$('#app input').find((i) => i.getAttribute('placeholder') === ph);
    await p.type(input('Masalan, Shacman X3000'), 'Shacman X3000');
    await p.type(input('85 A 000 AA'), '85 z 777 zz');
    await p.type(input('20'), '25');
    await p.click('Saqlash');
    await p.flush();
    const veh = (await get('/api/v1/core/vehicles')).body.find((v) => v.plate_number === '85 Z 777 ZZ');
    assert.ok(veh, "mashina parkka qo'shildi");
    assert.strictEqual(Number(veh.capacity_tons), 25);
    assert.ok(p.text().includes('Z 777 ZZ'), 'yangi mashina ro\'yxatda');
    assert.deepStrictEqual(p.errors, []);
  } catch (e) { console.error(p.errors); throw e; }
});
