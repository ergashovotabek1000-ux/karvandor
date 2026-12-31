/**
 * Karvandor admin paneli (Professional dizayn) jonli rejimda: haqiqiy API va Postgres (PGlite) bilan.
 * Mijoz paneli sozlamasi bazaga yoziladi va yuk beruvchining /me javobida brend sifatida qaytadi;
 * yangi korxona mijoz qo'shiladi; logistika kompaniyasi to'xtatiladi; umumiy ko'rinishda harakatlar.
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
const U = (n) => 'aaaaaaaa-0000-0000-0000-0000000000' + n;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('Admin paneli jonli rejimda', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());
  const tok = {
    adm: tokenFor({ userId: U('99'), role: 'superadmin', companyId: null }),
    shp: tokenFor({ userId: U('31'), role: 'cargo_owner', companyId: M }),
  };
  const get = (who, path) => request(app).get(path).set('Authorization', 'Bearer ' + tok[who]);
  const put = (who, path, body) => request(app).put(path).set('Authorization', 'Bearer ' + tok[who]).send(body);

  const p = await openPanel({ dir: 'pro-admin', app: 'superadmin', token: tok.adm, api: supertestApi(app) });
  t.after(() => p.close());
  try {
    assert.strictEqual(p.w.__dcApp.comp.constructor.name, 'Live', 'jonli komponent ishga tushdi');
    assert.ok(p.text().includes('Navoiy Un Zavodi'), 'korxona mijoz ro\'yxatda');
    assert.ok(!p.text().includes('Zarafshon Metall'), 'namuna mijoz yo\'q');

    // Mavjud mijoz: subdomen + logotip, panelni tayyorlash
    const inputs = () => p.$$('#app input:not([type="file"])');
    await p.click(p.$$('#app [onclick], #app button').find((b) => b.textContent.includes('Navoiy Un Zavodi')));
    const nameIdx = inputs().findIndex((i) => i.value === 'Navoiy Un Zavodi');
    await p.type(inputs()[nameIdx + 1], 'Navoiy-Un');
    p.w.__dcApp.comp.updC({ logo: PNG, brand: '#7A2E2E' }); // fayl tanlash oynasi jsdom'da yo'q: dizayndagi yuklash natijasi
    await p.flush();
    await p.click('Panelni tayyorlash');
    await p.flush();
    const co = (await get('adm', '/api/v1/core/admin/companies')).body.find((c) => c.id === M);
    assert.strictEqual(co.branding.sub, 'navoiy-un');
    assert.strictEqual(co.branding.ready, true);
    assert.strictEqual(co.branding.logo, PNG);
    const me = (await get('shp', '/api/v1/core/me')).body;
    assert.strictEqual(me.company.branding.brand, '#7A2E2E', 'yuk beruvchi uchun brend rangi');
    const y = await openPanel({ dir: 'pro-yuk', app: 'shipper', token: tok.shp, api: supertestApi(app) });
    try {
      assert.strictEqual(y.w.__dcApp.comp.props.brand, '#7A2E2E', 'yuk beruvchi paneli brend rangida');
      const accent = String(y.w.eval('CUR.t')).toLowerCase();
      assert.notStrictEqual(accent, String(y.w.eval('mix("#1F4E8C", "#FFFFFF", 0.38)')).toLowerCase(), 'urg\'u rangi standartdan farqli');
      assert.ok(y.w.document.getElementById('app').innerHTML.toLowerCase().includes(accent), 'urg\'u rangi sahifada');
      assert.ok(y.$$('#app img').some((i) => i.getAttribute('src') === PNG), 'yuk beruvchi panelida korxona logotipi');
    } finally { y.close(); }

    // Yangi mijoz
    await p.click('Yangi');
    const n2 = inputs().findIndex((i) => i.value === 'Yangi korxona');
    await p.type(inputs()[n2], 'Qizilqum Savdo');
    await p.type(inputs()[n2 + 1], 'qizilqum');
    await p.click('Panelni tayyorlash');
    await p.flush();
    const nw = (await get('adm', '/api/v1/core/admin/companies')).body.find((c) => c.name === 'Qizilqum Savdo');
    assert.ok(nw && nw.company_type === 'manufacturer' && nw.branding.sub === 'qizilqum', 'yangi korxona mijoz saqlandi');

    // Server tekshiruvlari: band subdomen, noto'g'ri logotip, ruxsat
    assert.strictEqual((await put('adm', `/api/v1/core/admin/companies/${nw.id}/branding`, { sub: 'navoiy-un', brand: '#1F4E8C', mode: 'light', mods: [true, true, false, false] })).status, 409);
    assert.strictEqual((await put('adm', `/api/v1/core/admin/companies/${nw.id}/branding`, { sub: 'qizilqum', brand: '#1F4E8C', mode: 'light', mods: [true, true, false, false], logo: 'data:image/svg+xml;base64,AAAA' })).status, 400);
    assert.strictEqual((await put('shp', `/api/v1/core/admin/companies/${M}/branding`, { sub: 'x1', brand: '#1F4E8C', mode: 'light', mods: [true, true, false, false] })).status, 403);

    // Logistika kompaniyasini to'xtatish
    await p.click('Logistika kompaniyalari');
    assert.ok(p.text().includes('Navoiy Trans MChJ'));
    const rowBtn = p.$$('#app button').find((b) => {
      if (b.textContent.trim() !== "To'xtatish") return false;
      let el = b.parentElement;
      while (el && el.querySelectorAll('button').length < 2 && !el.textContent.includes('MChJ') && !el.textContent.includes('LLC')) el = el.parentElement;
      return el && el.textContent.includes('Navoiy Trans MChJ') && !el.textContent.includes('Buxoro');
    });
    await p.click(rowBtn);
    await p.flush();
    const t1 = (await get('adm', '/api/v1/core/admin/companies')).body.find((c) => c.id === T1);
    assert.strictEqual(t1.is_active, false, 'logistika kompaniyasi to\'xtatildi');

    await p.click("Umumiy ko'rinish");
    assert.ok(p.text().includes('Navoiy Un Zavodi paneli sozlandi'), 'so\'nggi harakatlar');
    assert.deepStrictEqual(p.errors, []);
  } catch (e) { console.error(p.errors); throw e; }
});
