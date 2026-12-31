#!/usr/bin/env node
/**
 * Professional dizayn (Otabek 31-dekabrda tasdiqlagan) → ilova panellari.
 *
 * design/pro/src/R-*.dc.html — dizayn kanvasidan olingan asl fayllar (o'zgartirilmaydi).
 * Bu skript har biridan ikkita fayl yasaydi:
 *   apps/pro-<panel>/index.html  — shablon (aynan dizayndagi markup) + runtime ulanishi
 *   apps/pro-<panel>/design.js   — dizayndagi mantiq (aynan o'sha kod)
 * Faqat bitta narsa almashtiriladi: kanvas rasm manzillari (/_blob/...) → /shared/pro/img/... fayllari.
 * Jonli ma'lumot va API ulanishi alohida qo'lda yozilgan live.js faylida (bu skript unga tegmaydi).
 *
 *   node design/pro/build-panels.js          — yozadi
 *   node design/pro/build-panels.js --check  — fayllar dizaynga mosligini tekshiradi (o'zgarsa 1 bilan chiqadi)
 */
const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '../..');
const SRC = path.join(__dirname, 'src');

const PANELS = [
  { src: 'R-Dispetcher.dc.html', dir: 'pro-dispetcher', title: 'Karvandor — Dispetcher', mobile: false },
  { src: 'R-Korxona.dc.html', dir: 'pro-rahbar', title: 'Karvandor — Logistika korxonasi rahbari', mobile: false },
  { src: 'R-Yuk-beruvchi.dc.html', dir: 'pro-yuk', title: 'Karvandor — Yuk beruvchi', mobile: false },
  { src: 'R-Haydovchi.dc.html', dir: 'pro-haydovchi', title: 'Karvandor — Haydovchi', mobile: true },
  { src: 'R-Admin.dc.html', dir: 'pro-admin', title: 'Karvandor — Admin', mobile: false },
];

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
<!-- Shablon: design/pro/src/${p.src} dan aynan ko'chirilgan (faqat rasm manzillari almashtirilgan).
     Qo'lda tahrirlamang, qayta yaratish: node design/pro/build-panels.js -->
<script type="text/x-dc-template" id="dc-template">
${assets(template, p.src)}
</script>
${p.mobile ? '<script src="https://telegram.org/js/telegram-web-app.js"></script>\n' : ''}<script src="/config.js"></script>
<script src="/shared/dc-runtime.js"></script>
<script src="/shared/pro/live-api.js"></script>
<script src="./design.js"></script>
<script src="./live.js"></script>
</body>
</html>
`;
  const design = `/* Avtomatik yaratilgan: design/pro/src/${p.src} mantiqi aynan (faqat rasm manzillari almashtirilgan).
   Qo'lda tahrirlamang: jonli ulanish live.js da. Qayta yaratish: node design/pro/build-panels.js */
${assets(logic, p.src).trim()}
`;
  return { index, design };
}

function main() {
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const p of PANELS) {
    const out = render(p);
    const dir = path.join(REPO, 'apps', p.dir);
    for (const [name, body] of [['index.html', out.index], ['design.js', out.design]]) {
      const file = path.join(dir, name);
      if (check) {
        const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
        if (cur !== body) { stale++; console.error(`Dizaynga mos emas: apps/${p.dir}/${name}`); }
      } else {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(file, body);
      }
    }
  }
  if (check && stale) process.exit(1);
  if (!check) console.log(`${PANELS.length} panel yozildi.`);
}

module.exports = { PANELS, BLOBS, split, render };
if (require.main === module) main();
