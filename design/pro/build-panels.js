#!/usr/bin/env node
/**
 * Professional dizayn (Otabek 31-dekabrda tasdiqlagan) → ilova panellari.
 *
 * design/pro/src/R-*.dc.html — dizayn kanvasidan olingan asl fayllar (o'zgartirilmaydi).
 * Bu skript har biridan ikkita fayl yasaydi:
 *   apps/pro-<panel>/index.html  — shablon (aynan dizayndagi markup) + runtime ulanishi
 *   apps/pro-<panel>/design.js   — dizayndagi mantiq (aynan o'sha kod)
 * Ikki narsa almashtiriladi: kanvas rasm manzillari (/_blob/...) → /shared/pro/img/... fayllari, va har bir
 * dizayn faylida takrorlangan mavzu bloki (ranglar, tugma uslublari, logotiplar) → dizayn tizimi
 * apps/shared/pro/theme.js. Blok manbada o'zgarsa skript to'xtaydi (theme.js ni yangilash kerak).
 * Jonli ma'lumot va API ulanishi alohida qo'lda yozilgan live.js faylida (bu skript unga tegmaydi).
 *
 *   node design/pro/build-panels.js          — yozadi
 *   node design/pro/build-panels.js --check  — fayllar dizaynga mosligini tekshiradi (o'zgarsa 1 bilan chiqadi)
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REPO = path.join(__dirname, '../..');
const SRC = path.join(__dirname, 'src');

// maps: shablondagi xarita sxemalari (tartib bo'yicha) → haqiqiy xarita konteynerlari (apps/shared/pro/kv-map.js)
const PANELS = [
  { src: 'R-Dispetcher.dc.html', dir: 'pro-dispetcher', title: 'Karvandor — Dispetcher', mobile: false, maps: ['disp-sel', 'disp-net'] },
  { src: 'R-Korxona.dc.html', dir: 'pro-rahbar', title: 'Karvandor — Logistika korxonasi rahbari', mobile: false, maps: [] },
  { src: 'R-Yuk-beruvchi.dc.html', dir: 'pro-yuk', title: 'Karvandor — Yuk beruvchi', mobile: false, maps: ['yuk-track'] },
  { src: 'R-Haydovchi.dc.html', dir: 'pro-haydovchi', title: 'Karvandor — Haydovchi', mobile: true, maps: ['drv-trip', 'drv-loc'] },
  { src: 'R-Admin.dc.html', dir: 'pro-admin', title: 'Karvandor — Admin', mobile: false, maps: [] },
];

/**
 * Xaritalar (Otabek 31-dekabr: "mapcn.dev logistics-network komponenti qolib ketmasin"): dizayndagi chizilgan
 * <svg aria-label="Logistika tarmog'i xaritasi"> sxemasi o'rniga MapLibre xaritasi konteyneri qo'yiladi.
 * Ustidagi qatlamlar (afsona, +/− tugmalari, tanlangan reys yozuvi) dizayndagidek qoladi; +/− endi xaritani
 * kattalashtiradi (kv-map.js). Atribusiya matni plitka manbasiga moslanadi.
 */
const MAP_SVG_RE = /<svg\b[^>]*aria-label="Logistika tarmog'i xaritasi"[^>]*>/g;
function realMaps(template, p) {
  const ids = [...p.maps];
  let out = '';
  let pos = 0;
  let m;
  MAP_SVG_RE.lastIndex = 0;
  while ((m = MAP_SVG_RE.exec(template))) {
    // mos keluvchi </svg> (ichma-ich <svg> hisobga olinadi)
    const tag = /<svg\b|<\/svg>/g;
    tag.lastIndex = m.index;
    let depth = 0, end = -1, t;
    while ((t = tag.exec(template))) {
      depth += t[0] === '<svg' ? 1 : -1;
      if (depth === 0) { end = tag.lastIndex; break; }
    }
    if (end < 0) throw new Error(`${p.src}: xarita SVG yopilmagan`);
    const id = ids.shift();
    if (!id) throw new Error(`${p.src}: kutilmagan xarita sxemasi (PANELS.maps ni yangilang)`);
    out += template.slice(pos, m.index) +
      `<div data-kv-map="${id}" data-dc-keep="" role="img" aria-label="Logistika tarmog'i xaritasi" style="position: absolute; inset: 0; background: {{c.mapBg}}"></div>`;
    pos = end;
    MAP_SVG_RE.lastIndex = end;
  }
  if (ids.length) throw new Error(`${p.src}: xarita sxemasi topilmadi: ${ids.join(', ')}`);
  out += template.slice(pos);
  return out.split('© OpenStreetMap · sxema').join('© OpenFreeMap · © OpenStreetMap');
}

// Kanvasdagi rasm identifikatorlari → repodagi fayllar (apps/shared/pro/img)
const BLOBS = {
  f3e9c605a9f32605a975ce74fa475f59: 'karvandor.png',
  '49089e84c19c96952a3e9e7fd1788d9f': 'navoiy-trans-servis.png',
  c1f8f6649142828e709e2f4efc7caf0c: 'karmana-logistik.png',
  '29034c76932a07118dff42800186570c': 'buxoro-trans.png',
  f031a9e21ca3f8e3e9cd2c7ae2541eb4: 'navbahor-qurilish.png',
  '607c3d6930e7254e964611198f6c207d': 'zarafshon-metall.png',
  dbd55ccd963c4d8d3b268f14292e1202: 'konimex-agro.png',
  d5db9d6dcb0f8e7ab463111180ef2b0b: 'qarshi-yuk-servis.png',
  '5292fbc12c1703fc88d3f3bb167f0a20': 'samarqand-express.png',
  '94bc4d16db2461988f354745b955302a': 'navoiy-tekstil.png',
  '0967a1cad7b491a5e1ef471f93baf34f': 'qizilqum-savdo.png',
  '62fa9f8a99f98006f9b56cadc10e63fa': 'truck-shacman-x3000.jpg',
  e4451e2398076c04b76b3c210030a247: 'truck-howo-max.jpg',
  '04a4e911f7a74b0b150ff97faec353b6': 'truck-isuzu-npr.jpg',
  '4dbcba47300f62e7900cc977a06f1fe0': 'truck-man-tgx.jpg',
  '094b9d312e15e177a27f93b25c566e97': 'truck-kamaz-54901.jpg',
  '5406b019a36dc5c6d50e71b545637884': 'truck-gazel-next.jpg',
};

// Dizayn manbasidagi mavzu bloki (LOGOS … theme(false);) — apps/shared/pro/theme.js bilan bir xil qiymatlar
const THEME_SHA = '1baf625499149f65'; // 1-yanvar: tungi sahifa foni ochroq (#464B54)
const THEME_END = '\ntheme(false);';

function stripTheme(logic, file) {
  const t = logic.trim();
  const end = t.indexOf(THEME_END);
  if (!t.startsWith('var LOGOS =') || end < 0) throw new Error(`${file}: mavzu bloki topilmadi`);
  const block = t.slice(0, end + THEME_END.length);
  const sha = crypto.createHash('sha256').update(block).digest('hex').slice(0, 16);
  if (sha !== THEME_SHA) throw new Error(`${file}: dizayn manbasidagi mavzu bloki o'zgargan (${sha}) — apps/shared/pro/theme.js ni yangilang`);
  return '/* Ranglar, tugma uslublari, logotiplar: dizayn tizimi /shared/pro/theme.js */\n' + t.slice(end + THEME_END.length).replace(/^\n+/, '');
}

function assets(text, file) {
  return text.replace(/\/_blob\/([0-9a-f]{32})/g, (m, id) => {
    if (!BLOBS[id]) throw new Error(`${file}: noma'lum rasm ${m}`);
    return `/shared/pro/img/${BLOBS[id]}`;
  });
}

/** Dizayn faylini qismlarga ajratadi: shablon (<x-dc>…</x-dc>) va mantiq (<script type="text/x-dc">). */
function split(html, file) {
  const t0 = html.indexOf('<x-dc>');
  const s0 = html.indexOf('<script type="text/x-dc"');
  if (t0 < 0 || s0 < 0) throw new Error(`${file}: <x-dc> yoki mantiq skripti topilmadi`);
  const tEnd = html.lastIndexOf('</x-dc>', s0);
  const template = html.slice(t0, tEnd + '</x-dc>'.length);
  const sBody = html.indexOf('>', s0) + 1;
  const logic = html.slice(sBody, html.indexOf('</script>', sBody));
  if (/<\/script/i.test(template)) throw new Error(`${file}: shablon ichida </script> bor`);
  return { template, logic };
}

function render(p) {
  const html = fs.readFileSync(path.join(SRC, p.src), 'utf8');
  const { template, logic } = split(html, p.src);
  const viewport = p.mobile
    ? 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover'
    : 'width=device-width, initial-scale=1';
  const index = `<!doctype html>
<html lang="uz">
<head>
<meta charset="utf-8">
<meta name="viewport" content="${viewport}">
<meta name="robots" content="noindex">
<title>${p.title}</title>
<style>html,body{margin:0;min-height:100%}#app{min-height:100vh}</style>
</head>
<body>
<div id="app"></div>
<!-- Shablon: design/pro/src/${p.src} dan aynan ko'chirilgan (faqat rasm manzillari va xarita sxemasi → haqiqiy xarita almashtirilgan).
     Qo'lda tahrirlamang, qayta yaratish: node design/pro/build-panels.js -->
<script type="text/x-dc-template" id="dc-template">
${realMaps(assets(template, p.src), p)}
</script>
${p.mobile ? '<script src="https://telegram.org/js/telegram-web-app.js"></script>\n' : ''}<script src="/config.js"></script>
<script src="/shared/dc-runtime.js"></script>
<script src="/shared/pro/live-api.js"></script>
<script src="/shared/pro/theme.js"></script>
${p.maps.length ? '<script src="/shared/pro/uz-places.js"></script>\n<script src="/shared/pro/kv-map.js"></script>\n<script src="/shared/pro/kv-map-data.js"></script>\n' : ''}<script src="./design.js"></script>
<script src="./live.js"></script>
</body>
</html>
`;
  const design = `/* Avtomatik yaratilgan: design/pro/src/${p.src} mantiqi aynan (faqat rasm manzillari almashtirilgan).
   Rasm manzillari almashtirilgan, mavzu bloki dizayn tizimiga (theme.js) ko'chirilgan.
   Qo'lda tahrirlamang: jonli ulanish live.js da. Qayta yaratish: node design/pro/build-panels.js */
${stripTheme(assets(logic, p.src), p.src).trim()}
`;
  return { index, design };
}

// ── Dizayn tizimi tokenlari: theme.js → apps/shared/pro/tokens.css (shablonsiz sahifalar uchun) ──
const TOKENS = [['page', 'sahifa foni'], ['bg', 'karta va oyna'], ['side', 'yon menyu'], ['btn', 'oddiy tugma'], ['row', "ro'yxat qatori, maydon"],
  ['ink', 'asosiy matn'], ['mut', 'ikkinchi darajali matn'], ['t', "urg'u"], ['td', "urg'u, to'q"], ['onT', "urg'u ustidagi matn"],
  ['cta', "qo'ng'iroq, tasdiq"], ['onCta', 'tasdiq ustidagi matn'], ['warn', 'ogohlantirish'], ['track', "chiziq, bo'sh ustun"], ['link', 'havola'],
  ['sideMut', 'menyu matni'], ['sideRing', 'menyu tugmasi chegarasi'], ['toastBg', 'xabar foni'], ['toastInk', 'xabar matni'], ['overlay', 'oyna orqa foni'],
  ['mapBg', 'xarita foni'], ['mapLand', 'xarita quruqlik'], ['mapBorder', 'xarita chegara'], ['mapRoad', "xarita yo'l"], ['mapWater', 'xarita suv'], ['mapTxt', 'xarita yozuv']];
const SHADOWS = [['up', 'karta, oyna'], ['ups', 'tugma'], ['in', 'maydon (botiq)'], ['inSm', 'kichik maydon'], ['pbs', "urg'u tugma nuri"], ['ctas', "tasdiq tugma nuri"]];
const kebab = (k) => k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());

function tokensCss() {
  const vm = require('vm');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(REPO, 'apps/shared/pro/theme.js'), 'utf8'), ctx);
  const block = (P) => [
    ...TOKENS.map(([k, note]) => `  --kv-${kebab(k)}: ${P[k]}; /* ${note} */`),
    ...SHADOWS.map(([k, note]) => `  --kv-shadow-${kebab(k)}: ${P[k]}; /* ${note} */`),
    ...Object.entries(P.tone).map(([k, [bg, ink]]) => `  --kv-tone-${k}-bg: ${bg};\n  --kv-tone-${k}-ink: ${ink};`),
  ].join('\n');
  return `/**
 * Karvandor dizayn tizimi — Professional uslub: CSS o'zgaruvchilari (tokenlar).
 * Avtomatik yaratilgan: apps/shared/pro/theme.js dan (node design/pro/build-panels.js). Qo'lda tahrirlamang.
 * Tungi rejim standart; kunduzgi: <html data-theme="light">. Hujjat: design/pro/DESIGN_SYSTEM.md
 */
:root {
  --kv-font: Poppins, system-ui, sans-serif;
  --kv-text-xs: 10px; --kv-text-sm: 12px; --kv-text-md: 13px; --kv-text-base: 14px; --kv-text-lg: 16px;
  --kv-text-xl: 18px; --kv-text-2xl: 24px; --kv-text-3xl: 28px; --kv-text-4xl: 32px;
  --kv-weight-regular: 400; --kv-weight-medium: 500; --kv-weight-semibold: 600;
  --kv-radius-xs: 8px; --kv-radius-sm: 14px; --kv-radius-md: 18px; --kv-radius-lg: 24px; --kv-radius-pill: 999px;
  --kv-space-1: 6px; --kv-space-2: 8px; --kv-space-3: 10px; --kv-space-4: 12px; --kv-space-5: 14px; --kv-space-6: 16px; --kv-space-7: 20px; --kv-space-8: 24px;
  --kv-control-sm: 36px; --kv-control: 40px; --kv-input: 44px; --kv-control-lg: 48px; --kv-rail: 96px;
  --kv-motion: .15s ease;
${block(ctx.DARK)}
}
[data-theme="light"] {
${block(ctx.LIGHT)}
}
`;
}

function main() {
  const check = process.argv.includes('--check');
  let stale = 0;
  const outputs = [[path.join(REPO, 'apps/shared/pro/tokens.css'), tokensCss()]];
  for (const p of PANELS) {
    const out = render(p);
    outputs.push([path.join(REPO, 'apps', p.dir, 'index.html'), out.index], [path.join(REPO, 'apps', p.dir, 'design.js'), out.design]);
  }
  for (const [file, body] of outputs) {
    if (check) {
      const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
      if (cur !== body) { stale++; console.error(`Dizaynga mos emas: ${path.relative(REPO, file)}`); }
    } else {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, body);
    }
  }
  if (check && stale) process.exit(1);
  if (!check) console.log(`${PANELS.length} panel va tokens.css yozildi.`);
}

module.exports = { PANELS, BLOBS, split, render, stripTheme, realMaps };
if (require.main === module) main();
