/**
 * Professional dizayn panellari (apps/pro-*): dizaynga moslik, shablon dvigateli va har bir tugma xatosiz ishlashi.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const DC = require('../../apps/shared/dc-runtime.js');
const { openPanel } = require('./helpers/proPanel');

const REPO = path.join(__dirname, '../..');
const PANELS = ['pro-dispetcher', 'pro-rahbar', 'pro-yuk', 'pro-haydovchi', 'pro-admin'];

test('panellar dizayn manbasiga aynan mos (design/pro/src → apps/pro-*)', () => {
  execFileSync(process.execPath, [path.join(REPO, 'design/pro/build-panels.js'), '--check'], { stdio: 'pipe' });
  const { BLOBS } = require('../../design/pro/build-panels.js');
  for (const f of Object.values(BLOBS)) assert.ok(fs.existsSync(path.join(REPO, 'apps/shared/pro/img', f)), f);
  for (const p of PANELS) assert.ok(!/\/_blob\//.test(fs.readFileSync(path.join(REPO, 'apps', p, 'index.html'), 'utf8')), p);
});

test('dc-runtime: shablon tahlili va bog\'lamalar', () => {
  const t = DC.parse('<table><tbody><sc-for list="{{rows}}" as="r"><tr><td style="color: {{c.ink}}">{{r.n}}</td></tr></sc-for></tbody></table><sc-if value="{{show}}"><b>ha</b></sc-if><svg viewBox="0 0 2 2"><path d="M0 0"/></svg><input value="{{q}}" onChange="{{setQ}}">');
  const fn = () => {};
  const out = DC.build(t, { v: { rows: [{ n: 'A' }, { n: 'B' }], c: { ink: '#111' }, show: false, q: 'x', setQ: fn } });
  const tbody = out[0].c[0];
  assert.strictEqual(tbody.c.length, 2, "sc-for jadval ichida joyida qoladi");
  assert.strictEqual(tbody.c[1].c[0].a.style, 'color: #111');
  assert.strictEqual(tbody.c[1].c[0].c[0], 'B');
  assert.ok(!out.some((v) => v.t === 'b'), 'sc-if false → chizilmaydi');
  const svg = out.find((v) => v.t === 'svg');
  assert.strictEqual(svg.a.viewBox, '0 0 2 2', 'SVG atributi katta-kichik harfi saqlanadi');
  const inp = out.find((v) => v.t === 'input');
  assert.strictEqual(inp.p.value, 'x');
  assert.strictEqual(inp.e.input, fn, 'matn maydonida onChange → input hodisasi');
});

for (const dir of PANELS) {
  test(`${dir}: namuna rejimida ochiladi va hamma tugma xatosiz ishlaydi`, async () => {
    const p = await openPanel({ dir, live: false, api: async () => ({ status: 404, body: {} }) });
    try {
      assert.ok(p.$$('#app *').length > 20, 'panel chizildi');
      const clicks = await p.walk(3);
      assert.ok(clicks > 3, `${clicks} ta bosish`);
      for (const el of p.$$('#app input:not([type=file]):not([type=color]), #app textarea')) await p.type(el, '12');
      for (const s of p.$$('#app select')) if (s.options.length > 1) await p.type(s, s.options[1].value);
      assert.deepStrictEqual(p.errors, []);
    } finally { p.close(); }
  });
}

test('server: yangi panellar ulangan, eski dizayn panellari olib tashlangan', () => {
  const s = fs.readFileSync(path.join(REPO, 'backend/scripts/start.js'), 'utf8');
  for (const [route, dir] of [['/dispetcher', 'pro-dispetcher'], ['/haydovchi', 'pro-haydovchi'], ['/yuk', 'pro-yuk'], ['/rahbar', 'pro-rahbar'], ['/superadmin', 'pro-admin']]) {
    assert.ok(s.includes(`outer.use('${route}', stat('${dir}'))`), route);
  }
  for (const old of ['dispatcher-miniapp', 'driver-miniapp', 'shipper-panel', 'cargo-miniapp']) {
    assert.ok(!s.includes(old), `eski panel ulanmagan: ${old}`);
    assert.ok(!fs.existsSync(path.join(REPO, 'apps', old)), `eski panel o'chirilgan: ${old}`);
  }
  assert.ok(!fs.existsSync(path.join(REPO, 'design/v2')), 'eski dizayn tizimi olib tashlangan');
});
