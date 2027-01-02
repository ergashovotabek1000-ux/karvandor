/**
 * Xalqaro tashuv, 1-bosqich — panellar: rus tili poydevori (intl.js + dc-runtime), valyuta ko'rinishi,
 * yuk beruvchi formasidagi xalqaro maydonlar (jonli, PGlite), dispetcherdagi CMR tugmasi.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const request = require('supertest');
const { JSDOM } = require('jsdom');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const { openPanel, supertestApi, APPS } = require('./helpers/proPanel');
const rpc = require('../src/modules/distribution/rpc');

const M = '22222222-0000-0000-0000-000000000001';
const T1 = '11111111-0000-0000-0000-000000000001';
const U = (n) => 'aaaaaaaa-0000-0000-0000-0000000000' + n;
const src = (p) => fs.readFileSync(path.join(APPS, p), 'utf8');

/** intl.js ni alohida muhitda yuklash (brauzersiz) */
function loadIntl(lang) {
  const store = {};
  const ctx = { localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = String(v); } }, URLSearchParams, URL };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src('shared/pro/intl.js'), ctx);
  if (lang) ctx.KI.setLang(lang);
  return ctx;
}

test("intl.js: o'zbekcha o'zgarmaydi, ruscha lug'at va tarkibli matnlar", () => {
  const uz = loadIntl();
  assert.strictEqual(uz.KI.lang(), 'uz');
  assert.strictEqual(uz.KI.t("Yuk so'rovlari"), "Yuk so'rovlari");
  const ru = loadIntl('ru');
  assert.strictEqual(ru.KI.lang(), 'ru');
  const t = ru.KI.t;
  assert.strictEqual(t("Yuk so'rovlari"), 'Заявки на груз');
  assert.strictEqual(t('  Yangi yuk  '), '  Новый груз  ', "chetdagi bo'sh joy saqlanadi");
  assert.strictEqual(t("Narx, so'm"), 'Цена, сум');
  assert.strictEqual(t('Narx, USD'), 'Цена, USD');
  assert.strictEqual(t("So'rov varag'i · Y-00012"), 'Карточка заявки · Y-00012');
  assert.strictEqual(t('03.01 gacha'), 'до 03.01');
  assert.strictEqual(t("Navoiy → Toshkent · Yo'lda"), 'Навои → Ташкент · В пути');
  assert.strictEqual(t('Hammasi 5'), 'Все 5');
  assert.strictEqual(t("O'zbekiston → Qozog'iston · USD · DAP"), 'Узбекистан → Казахстан · USD · DAP');
  assert.strictEqual(t('82,5 m³ · 33 joy · ADR 3'), '82,5 m³ · 33 мест · ADR 3');
  assert.strictEqual(t('85 A 123 BC'), '85 A 123 BC', "raqam va nomlar o'zgarmaydi");
  assert.strictEqual(t('12 500'), '12 500');
  // Til tugmasi
  const lv = ru.KI.langVals();
  assert.strictEqual(lv.langOn, true);
  assert.strictEqual(lv.langCode, 'UZ');
  lv.toggleLang();
  assert.strictEqual(ru.KI.lang(), 'uz');
});

test("intl.js: valyuta, mamlakat, forma ro'yxatlari", () => {
  const { KI } = loadIntl();
  assert.strictEqual(KI.money(7200000), "7 200 000 so'm");
  assert.strictEqual(KI.money(2500, 'USD'), '2 500 USD');
  assert.strictEqual(KI.price(2500, 'UZS'), '2 500');
  assert.strictEqual(KI.fix(KI.price(2500, 'USD') + " so'm"), '2 500 USD', "shablondagi so'm o'rniga valyuta");
  assert.strictEqual(KI.fix(KI.price(2500, 'USD')), '2 500 USD');
  assert.strictEqual(KI.fix("So'rov 6 ta ... " + KI.price(900, 'EUR') + " so'm aniq narx"), "So'rov 6 ta ... 900 EUR aniq narx");
  assert.strictEqual(KI.fix("7 200 000 so'm"), "7 200 000 so'm", "so'mda o'zgarmaydi");
  assert.strictEqual(KI.countryName('kz'), "Qozog'iston");
  assert.strictEqual(KI.countryName('KZ', 'ru'), 'Казахстан');
  assert.strictEqual(KI.countryName('KZ', 'en'), 'Kazakhstan');
  assert.strictEqual(KI.countryName('XX'), 'XX');
  assert.strictEqual(KI.isIntl({ from_country: 'UZ', to_country: 'UZ', currency: 'UZS' }), false);
  assert.strictEqual(KI.isIntl({ from_country: 'UZ', to_country: 'KZ' }), true);
  assert.strictEqual(KI.route({ from_country: 'UZ', to_country: 'KZ', currency: 'USD', incoterms: 'DAP' }), "O'zbekiston → Qozog'iston · USD · DAP");
  assert.strictEqual(KI.units({ cargo_volume: '82.50', cargo_places: 33, adr_class: '3' }), '82,5 m³ · 33 joy · ADR 3');
  assert.strictEqual(KI.units({}), 'Xavfsiz yuk');
  const o = KI.options();
  assert.strictEqual(o.countries[0].v, 'UZ');
  assert.strictEqual(o.incoterms[0].v, '');
  assert.ok(o.currencies.some((c) => c.v === 'USD'));
  assert.strictEqual(o.adr.length, 14);
});

test("dc-runtime: tarjima matn va atributlarga, <option> ga emas; __post bog'lamali matnga", () => {
  const dom = new JSDOM('<div id="app"></div>', { runScripts: 'outside-only', url: 'http://localhost/?lang=ru' });
  const w = dom.window;
  w.eval(src('shared/dc-runtime.js'));
  w.eval(src('shared/pro/intl.js'));
  const tpl = '<x-dc><label>Valyuta<select><option value="UZ">Toshkent</option></select></label>'
    + '<input placeholder="Masalan, Almati"><b>{{p}} so\'m</b><i>Hammasi</i></x-dc>';
  w.__Vals = () => ({ p: w.KI.price(2500, 'USD'), __post: w.KI.fix });
  w.eval('class __C extends DCLogic { renderVals() { return window.__Vals(); } }; window.__C = __C;');
  w.DC.mount(w.document.getElementById('app'), tpl, w.__C, {});
  const app = w.document.getElementById('app');
  assert.match(app.querySelector('label').textContent, /^Валюта/);
  assert.strictEqual(app.querySelector('option').textContent, 'Toshkent', '<option> tarjima qilinmaydi');
  assert.strictEqual(app.querySelector('input').getAttribute('placeholder'), 'Например, Алматы');
  assert.strictEqual(app.querySelector('b').textContent, '2 500 USD');
  assert.strictEqual(app.querySelector('i').textContent, 'Все');
  w.close();
});

test("Yuk beruvchi paneli: xalqaro e'lon formadan, so'rov varag'ida xalqaro qator, ruscha til", async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());
  const tok = {
    shp: tokenFor({ userId: U('31'), role: 'cargo_owner', companyId: M }),
    t1: tokenFor({ userId: U('03'), role: 'dispatcher', companyId: T1 }),
  };
  const get = (who, p) => request(app).get(p).set('Authorization', 'Bearer ' + tok[who]);
  const post = (who, p, b) => request(app).post(p).set('Authorization', 'Bearer ' + tok[who]).send(b || {});

  const p = await openPanel({ dir: 'pro-yuk', app: 'shipper', token: tok.shp, api: supertestApi(app) });
  t.after(() => p.close());
  const comp = p.w.__dcApp.comp;
  const field = (label) => {
    const l = p.$$('#app label').find((x) => x.firstChild && x.firstChild.textContent.trim() === label);
    assert.ok(l, 'maydon: ' + label);
    return l.querySelector('select, input');
  };
  try {
    assert.strictEqual(comp.constructor.name, 'Live');
    await p.click('Yangi yuk');
    assert.ok(p.text().includes('Xalqaro reys'), "formada xalqaro bo'lim");
    await p.type(field('Tushirish mamlakati'), 'KZ');
    assert.ok(p.text().includes('Tushirish shahri'), 'chet el shahri maydoni chiqdi');
    await p.type(field('Valyuta'), 'USD');
    assert.ok(p.text().includes('Narx, USD'), "narx yorlig'i valyutada");
    await p.type(field('Incoterms 2020'), 'DAP');
    await p.type(field('Hajm, m³'), '82,5');
    await p.type(field('Joy soni'), '33');
    await p.type(field('ADR klassi (xavfli yuk)'), '3');
    await p.type(field('Qabul qiluvchi'), 'Almaty Textile LLP');
    comp.setState({ f: Object.assign({}, comp.state.f, { kind: 'fixed', cargo: 'Paxta tolasi', w: '20', budget: '2 500', date: '05.01', ends: 'Ertaga 10:00' }) });
    await p.flush();
    await p.click('Dispetcherlarga yuborish');
    assert.ok(p.text().includes('Chet el shahrini kiriting.'), 'chet el shahri majburiy');
    await p.type(field('Tushirish shahri'), 'Almati');
    await p.click('Dispetcherlarga yuborish');
    const mine = (await get('shp', '/api/v1/core/shipper/requests')).body;
    const r = mine.find((x) => x.cargo_name === 'Paxta tolasi');
    assert.ok(r, "e'lon yaratildi: " + comp.state.err + ' | ' + comp.state.toast + ' | ' + JSON.stringify(comp.state.f));
    assert.strictEqual(r.to_city, 'Almati');
    assert.strictEqual(r.to_country, 'KZ');
    assert.strictEqual(r.currency, 'USD');
    assert.strictEqual(r.incoterms, 'DAP');
    assert.strictEqual(Number(r.cargo_volume), 82.5);
    assert.strictEqual(r.cargo_places, 33);
    assert.strictEqual(r.adr_class, '3');
    assert.strictEqual(r.consignee, 'Almaty Textile LLP');
    assert.strictEqual(Number(r.price), 2500);
    // So'rov varag'i: xalqaro qator va narx valyutada
    comp.setState({ sel: r.request_no });
    await comp.reload(); await p.flush();
    assert.ok(p.text().includes("O'zbekiston → Qozog'iston · USD · DAP"), p.text().slice(0, 400));
    assert.ok(p.text().includes('82,5 m³ · 33 joy · ADR 3'));
    await post('t1', '/api/v1/core/cargo-requests/' + r.id + '/claim');
    await post('t1', '/api/v1/core/cargo-requests/' + r.id + '/deal', { price: '2700' });
    await comp.reload(); await p.flush();
    assert.ok(p.text().includes('2 700 USD'), 'taklif narxi valyutada');
    assert.ok(!p.text().includes("2 700 so'm"));

    // Til: ruscha va qaytish
    await p.click("Rus tiliga o'tish");
    assert.ok(p.text().includes('Заявки на груз'), 'ruscha menyu');
    assert.ok(p.text().includes('Международный рейс'));
    assert.ok(p.text().includes('Узбекистан → Казахстан · USD · DAP'));
    assert.strictEqual(p.w.localStorage.getItem('karvandor-lang'), 'ru');
    await p.click('Перейти на узбекский');
    assert.ok(p.text().includes("Yuk so'rovlari"));
    assert.deepStrictEqual(p.errors, []);
  } catch (e) { console.error(p.errors); throw e; }
});

test('Dispetcher paneli: xalqaro buyurtmada CMR tugmasi PDF ni yuklab oladi', async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());
  const tok = tokenFor({ userId: U('03'), role: 'dispatcher', companyId: T1 });
  const o = await request(app).post('/api/v1/core/orders').set('Authorization', 'Bearer ' + tok)
    .send({ cargo_name: 'Mis sim', cargo_weight: '18', from_city: 'Navoiy', to_city: 'Moskva', price: '4200', to_country: 'RU', currency: 'USD', incoterms: 'FCA' });
  assert.strictEqual(o.status, 201, JSON.stringify(o.body));

  const p = await openPanel({ dir: 'pro-dispetcher', app: 'dispatcher', token: tok, api: supertestApi(app) });
  t.after(() => p.close());
  const comp = p.w.__dcApp.comp;
  try {
    comp.setState({ view: 'orders', filter: 'all', sel: o.body.order_no });
    await comp.reload(); await p.flush();
    comp.setState({ sel: o.body.order_no }); await p.flush();
    assert.ok(p.text().includes("Xalqaro reys: O'zbekiston → Rossiya · USD · FCA"), p.text().slice(0, 300));
    assert.ok(p.text().includes('4 200 USD'), 'narx valyutada');
    const calls = [];
    const orig = p.w.fetch;
    p.w.fetch = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200, blob: async () => new p.w.Blob(['%PDF-1.3']), json: async () => ({}) }; };
    p.w.URL.createObjectURL = () => 'blob:cmr';
    p.w.URL.revokeObjectURL = () => {};
    p.w.HTMLAnchorElement.prototype.click = function () { calls.push({ saved: this.download }); }; // jsdom sahifadan chiqa olmaydi
    await p.click('CMR yuk xati (PDF)');
    p.w.fetch = orig;
    assert.strictEqual(calls.length, 2);
    assert.strictEqual(calls[1].saved, 'CMR-' + o.body.order_no + '.pdf', 'fayl nomi');
    assert.strictEqual(calls[0].url, '/api/v1/core/orders/' + o.body.id + '/cmr.pdf?lang=ru');
    assert.match(calls[0].init.headers.Authorization, /^Bearer /);
    assert.ok(p.text().includes('CMR yuk xati yuklab olindi'));
    assert.deepStrictEqual(p.errors, []);
  } catch (e) { console.error(p.errors); throw e; }
});
