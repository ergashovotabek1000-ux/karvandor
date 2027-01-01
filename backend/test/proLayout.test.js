/** 1-yanvar 2027: dispetcher (2-bosishda ma'lumot paneli) va yuk beruvchi (yetkazishni kuzatish) ko'rinishi */
const test = require('node:test'); const assert = require('node:assert');
const { openPanel } = require('./helpers/proPanel');
test('dispetcher: 1-bosish xarita, 2-bosish ma\'lumot paneli', async () => {
  const p = await openPanel({ dir: 'pro-dispetcher', live: false, api: async () => ({ status: 404, body: {} }) });
  try {
    const has = () => p.$$('#app .kdet').length;
    const hint = () => (p.$$('#app .kmap')[0] || {}).textContent || '';
    assert.strictEqual(has(), 0, 'boshida panel yo\'q');
    assert.ok(!p.$$('#app .kmap')[0].textContent.includes("Bosib o'tildi"), 'xarita ostidagi kartalar yo\'q');
    const cards = () => p.$$('#app .klist > button');
    cards()[1].click(); await new Promise(r => setTimeout(r, 30));
    assert.strictEqual(has(), 0, 'boshqa yuk bir bosishda panel ochilmaydi');
    cards()[1].click(); await new Promise(r => setTimeout(r, 30));
    assert.strictEqual(has(), 1, '2-bosishda panel');
    cards()[1].click(); await new Promise(r => setTimeout(r, 30));
    assert.strictEqual(has(), 0, '3-bosishda yopiladi');
    assert.strictEqual(p.$$('#app aside [title="Nodira Qodirova"]').length, 0);
    assert.deepStrictEqual(p.errors, []);
  } finally { p.close(); }
});
test('yuk: kuzatish bo\'limi', async () => {
  const p = await openPanel({ dir: 'pro-yuk', live: false, api: async () => ({ status: 404, body: {} }) });
  try {
    const nav = p.$$('#app button').find(b => /Kuzatish/.test(b.getAttribute('aria-label') || b.textContent));
    nav.click(); await new Promise(r => setTimeout(r, 30));
    const t = p.$$('#app main')[0].textContent;
    assert.ok(/Yukni kuzatish/.test(t)); assert.ok(/Qolgan yo'l/.test(t));
    const sb = p.$$('#app button').find(b => /Yo'l tarixi/.test(b.textContent)); sb.click(); await new Promise(r => setTimeout(r, 30));
    assert.ok(/Yo'l tarixini yopish/.test(p.$$('#app main')[0].textContent));
    assert.deepStrictEqual(p.errors, []);
  } finally { p.close(); }
});

test('KVTrack: qolgan yo\'l GPS nuqtasidan hisoblanadi, xarita sahnasi bilan bir xil', () => {
  const vm = require('vm'), fs = require('fs'), path = require('path');
  const ctx = { console, Math, JSON, Date, Object, Array, String, Number, isFinite, Infinity }; ctx.window = ctx; ctx.document = {};
  vm.createContext(ctx);
  for (const f of ['uz-places', 'kv-map', 'kv-map-data']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../../apps/shared/pro', f + '.js'), 'utf8'), ctx);
  const half = ctx.KVTrack({ fr: 'Navoiy', to: 'Toshkent', prog: 2 }, 5);
  assert.strictEqual(half.frac, 0.5);
  assert.ok(half.km > 350 && half.km < 600, String(half.km));
  const mid = ctx.KVMap.pointOnArc(half.from, half.to, 0.3, 0.75);
  const gps = ctx.KVTrack({ fr: 'Navoiy', to: 'Toshkent', geo: { pos: { lat: mid[1], lng: mid[0] } } }, 0);
  assert.ok(Math.abs(gps.frac - 0.75) < 0.02, String(gps.frac));
  const sc = ctx.KVMapData['yuk-track']({ tr: { id: 'Y', fr: 'Navoiy', to: 'Toshkent', prog: 2 }, stops: [1, 2, 3, 4, 5], c: {} });
  assert.strictEqual(sc.tracker.label, half.label);
});
