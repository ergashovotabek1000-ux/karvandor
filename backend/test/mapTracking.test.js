/**
 * Xarita va jonli kuzatuv (31-dekabr, A va B yo'nalishi) — bazasiz qismlar:
 * shahar koordinatalari, mapcn yoylari, panel xarita sahnalari, build-panels xarita almashtiruvi,
 * Telegram jonli joylashuvi (bot gateway) va dc-runtime data-dc-keep.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const REPO = path.join(__dirname, '../..');
const APPS = path.join(REPO, 'apps');
const read = (p) => fs.readFileSync(path.join(APPS, p), 'utf8');

function panelCtx(dir) {
  const ctx = { console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Promise,
    document: { getElementById: () => null, head: { appendChild() {} }, createElement: () => ({}) } };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ['shared/dc-runtime.js', 'shared/pro/theme.js', 'shared/pro/uz-places.js', 'shared/pro/kv-map.js', 'shared/pro/kv-map-data.js']) {
    vm.runInContext(read(f), ctx, { filename: f });
  }
  if (dir) vm.runInContext(read(`${dir}/design.js`) + '\n;this.Component = Component;', ctx, { filename: dir });
  return ctx;
}

test("shahar nomlari koordinataga (apostrof, qo'shimcha, ruscha yozuv farqsiz)", () => {
  const P = require('../../apps/shared/pro/uz-places.js');
  assert.strictEqual(P.find("Farg'ona sh.").name, "Farg'ona");
  assert.strictEqual(P.find('FARGONA').name, "Farg'ona");
  assert.strictEqual(P.find('Qo‘qon').name, "Qo'qon");
  assert.strictEqual(P.find('Navoiy, 2-zavod').name, 'Navoiy');
  assert.strictEqual(P.find('ташкент').name, 'Toshkent');
  assert.strictEqual(P.find(''), null);
  assert.strictEqual(P.find('Noma\'lum joy'), null);
  const n = P.find('Navoiy');
  assert.ok(n.lat > 39 && n.lat < 41 && n.lng > 64 && n.lng < 66, 'Navoiy koordinatasi');
});

test('mapcn MapArc: kvadratik Bezye, uchlari aniq, egrilik 0 → to\'g\'ri chiziq', () => {
  const ctx = panelCtx();
  const pts = ctx.KVMap.buildArcCoordinates([65.37, 40.1], [69.24, 41.3], 0.3, 64);
  assert.strictEqual(pts.length, 65);
  assert.deepStrictEqual([...pts[0]], [65.37, 40.1]); // vm: boshqa realm massivi
  assert.deepStrictEqual([...pts[64]].map((x) => Math.round(x * 100) / 100), [69.24, 41.3]);
  assert.strictEqual(ctx.KVMap.buildArcCoordinates([1, 1], [2, 2], 0, 64).length, 2);
});

test('xarita palitrasi: kun/tun ranglari asos uslubga qo\'llanadi', () => {
  const ctx = panelCtx();
  const base = { version: 8, sources: {}, layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#fff' } },
    { id: 'water', type: 'fill', 'source-layer': 'water', paint: { 'fill-color': '#00f' } },
    { id: 'highway_major', type: 'line', 'source-layer': 'transportation', paint: { 'line-color': '#ccc' } },
    { id: 'building', type: 'fill', 'source-layer': 'building', paint: {} },
    { id: 'poi', type: 'symbol', 'source-layer': 'poi', paint: {} },
    { id: 'place_city', type: 'symbol', 'source-layer': 'place', paint: {}, layout: {} },
  ] };
  const c = ctx.theme(false); // Professional: tungi standart
  const st = ctx.KVMap.recolor(base, c);
  const by = Object.fromEntries(st.layers.map((l) => [l.id, l]));
  assert.strictEqual(by.background.paint['background-color'], c.mapBg);
  assert.strictEqual(by.water.paint['fill-color'], c.mapWater);
  assert.strictEqual(by.highway_major.paint['line-color'], c.mapRoad);
  assert.strictEqual(by.place_city.paint['text-color'], c.mapTxt);
  assert.ok(!by.building && !by.poi, 'bino va POI yashirin');
  assert.strictEqual(ctx.KVMap.recolor(null, c).layers[0].paint['background-color'], c.mapBg, 'plitka yuklanmasa ham fon palitrada');
});

test('panel xaritalari namuna rejimida: reyslar, tanlangan reys, mashina va hablar', () => {
  const d = panelCtx('pro-dispetcher');
  const comp = new d.Component({});
  comp.state.view = 'map';
  const v = comp.renderVals();
  assert.strictEqual(v.mapZoom, '', '+/− endi SVG emas, xaritani kattalashtiradi');
  const sel = d.KVMapData['disp-sel'](v, comp);
  assert.ok(sel.routes.length >= 3);
  assert.deepStrictEqual([...sel.routes.filter((r) => r.sel).map((r) => r.id)], [v.sel.id]);
  assert.strictEqual(sel.trucks.length, 1);
  assert.ok(sel.hubs.some((h) => h.name === 'Navoiy' && h.label));
  const net = d.KVMapData['disp-net'](v, comp);
  assert.ok(net.trucks.length >= 2, "yo'ldagi va yuklanayotgan mashinalar");
  assert.ok(net.fitKey.startsWith('net:'));

  const y = panelCtx('pro-yuk');
  const yc = new y.Component({});
  yc.state.view = 'track';
  const yt = y.KVMapData['yuk-track'](yc.renderVals(), yc);
  // mapcn Delivery Tracker: bitta yuk, bosib o'tilgan/qolgan yo'l va "... qoldi" yozuvi
  assert.ok(yt.tracker && yt.tracker.from && yt.tracker.to);
  assert.ok(yt.tracker.frac > 0 && yt.tracker.frac <= 1);
  assert.match(yt.tracker.label, /qoldi|Yetib keldi/);

  const h = panelCtx('pro-haydovchi');
  const hc = new h.Component({});
  hc.state.step = 2;
  const ht = h.KVMapData['drv-trip'](hc.renderVals(), hc);
  assert.strictEqual(ht.routes.length, 1);
  assert.strictEqual(ht.hubs.length, 2);
  assert.ok(ht.mobile);
});

test('jonli rejim: GPS bo\'lsa mashina haqiqiy joyida, eskirgani xira, GPSsiz mashina chizilmaydi, kechikish sariq', () => {
  const d = panelCtx();
  const c = d.theme(false);
  const T = d.KVMapData.__test;
  const now = new Date().toISOString();
  const old = new Date(Date.now() - 2 * 3600e3).toISOString();
  const base = { id: 'KV-1', fr: 'Navoiy', to: 'Toshkent', t: 'go', drv: 'Aziz', plate: '85 A 245 BA' };
  const r = T.route(base, c, false);
  const live = T.truck({ ...base, geo: { pos: { lat: 40.5, lng: 66.9, at: now } } }, c, r);
  assert.deepStrictEqual([live.lng, live.lat, live.stale], [66.9, 40.5, false]);
  assert.match(live.sub, /GPS hozirgina/);
  assert.strictEqual(T.truck({ ...base, geo: { pos: { lat: 40.5, lng: 66.9, at: old } } }, c, r).stale, true);
  assert.strictEqual(T.truck({ ...base, geo: { pos: null } }, c, r), null);
  assert.strictEqual(T.truck({ ...base, t: 'plan', geo: { pos: { lat: 1, lng: 1, at: now } } }, c, r), null, 'rejadagi reysda mashina yo\'q');
  assert.strictEqual(T.route({ ...base, geo: { late: true } }, c, false).color, '#F59E0B');
  const sc = T.scene([{ ...base, geo: { pos: null, trail: [{ lat: 40.1, lng: 65.4 }, { lat: 40.3, lng: 66 }] } }], 'KV-1', c, { focusSel: true, fitKey: 'x' });
  assert.strictEqual(sc.trail.length, 2, 'reys izi');
  assert.ok(sc.focus.length >= 4);
});

test('build-panels: xarita sxemasi haqiqiy xarita konteyneriga almashtiriladi, qolgan shablon aynan', () => {
  const { PANELS, realMaps } = require('../../design/pro/build-panels.js');
  const p = PANELS.find((x) => x.dir === 'pro-dispetcher');
  assert.deepStrictEqual(p.maps, ['disp-sel', 'disp-net']);
  const tpl = '<section><svg viewBox="0 0 1 1" role="img" aria-label="Logistika tarmog\'i xaritasi" style="x"><g><svg><path/></svg></g></svg><div>+</div></section>'
    + '<svg aria-label="Logistika tarmog\'i xaritasi"></svg><span>© OpenStreetMap · sxema</span>';
  const out = realMaps(tpl, { src: 't', maps: ['a', 'b'] });
  assert.ok(out.includes('<div data-kv-map="a" data-dc-keep=""'));
  assert.ok(out.includes('<div data-kv-map="b" data-dc-keep=""'));
  assert.ok(out.includes('<div>+</div></section>'), 'ustidagi qatlamlar saqlanadi');
  assert.ok(!out.includes('<svg'), 'ichma-ich SVG ham olib tashlanadi');
  assert.ok(out.includes('© OpenFreeMap · © OpenStreetMap'));
  assert.throws(() => realMaps(tpl, { src: 't', maps: ['a'] }), /kutilmagan/);
  assert.throws(() => realMaps(tpl, { src: 't', maps: ['a', 'b', 'c'] }), /topilmadi/);
  for (const q of PANELS) {
    const html = read(`${q.dir}/index.html`);
    assert.strictEqual((html.match(/data-kv-map=/g) || []).length, q.maps.length, q.dir);
    assert.strictEqual(html.includes('/shared/pro/kv-map.js'), q.maps.length > 0, q.dir);
  }
});

test('dc-runtime: data-dc-keep ichki DOM\'ga tegmaydi, afterRender chaqiriladi', () => {
  const DC = require('../../apps/shared/dc-runtime.js');
  const out = DC.build(DC.parse('<div data-kv-map="m" data-dc-keep=""></div>'), { v: {} });
  assert.strictEqual(out[0].a['data-dc-keep'], '');
  assert.strictEqual(typeof DC.afterRender, 'function');
});

test('haydovchi boti: Telegram jonli joylashuvi saqlanadi, javob faqat birinchi xabarga', async () => {
  const { pollOnce, locationOf, locationReply } = require('../src/bots/gateway');
  assert.strictEqual(locationOf({ from: { id: 5 }, location: { latitude: 99, longitude: 1 } }, false), null, "noto'g'ri koordinata");
  const l = locationOf({ from: { id: 5 }, location: { latitude: 40.1, longitude: 65.3, live_period: 3600, horizontal_accuracy: 12.4 } }, false);
  assert.deepStrictEqual(l, { tgId: 5, lat: 40.1, lng: 65.3, accuracy: 12, live: true, first: true });
  assert.match(locationReply('saved', l), /Jonli joylashuv ulandi/);
  assert.strictEqual(locationReply('saved', { ...l, first: false }), null);
  assert.match(locationReply('not_driver', l), /ro'yxatdan o'tmagan/);
  assert.match(locationReply('saved', { ...l, live: false }), /jonli joylashuvni ulashing/);

  const calls = [];
  const saved = [];
  const call = async (method, body) => {
    calls.push([method, body]);
    if (method === 'getUpdates') {
      return [
        { update_id: 1, message: { chat: { id: 7 }, from: { id: 900000014 }, location: { latitude: 40.1, longitude: 65.37, live_period: 28800 } } },
        { update_id: 2, edited_message: { chat: { id: 7 }, from: { id: 900000014 }, location: { latitude: 40.2, longitude: 65.5, live_period: 28800 } } },
        { update_id: 3, message: { chat: { id: 7 }, from: { id: 900000014 }, text: '/joylashuv' } },
      ];
    }
    return {};
  };
  const bot = { key: 'driver', url: 'https://x/haydovchi/', log() {}, onLocation: async (loc) => { saved.push(loc); return 'saved'; } };
  const next = await pollOnce(bot, call, 0, 0);
  assert.strictEqual(next, 4);
  assert.deepStrictEqual(calls[0][1].allowed_updates, ['message', 'edited_message']);
  assert.deepStrictEqual(saved.map((s) => [s.lat, s.first]), [[40.1, true], [40.2, false]]);
  const sent = calls.filter((c) => c[0] === 'sendMessage').map((c) => c[1].text);
  assert.strictEqual(sent.length, 2, 'jonli yangilanishga javob yo\'q');
  assert.match(sent[0], /Jonli joylashuv ulandi/);
  assert.match(sent[1], /Jonli joylashuvni ulashish/);

  // Boshqa botlar joylashuvni olmaydi
  const calls2 = [];
  await pollOnce({ key: 'dispatcher', url: 'u', log() {} }, async (m, b) => { calls2.push([m, b]); return []; }, 0, 0);
  assert.deepStrictEqual(calls2[0][1].allowed_updates, ['message']);
});
