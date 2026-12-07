/**
 * Ishga tushgan Karvandor serverini tekshirish (hakaton oldidan, deploydan keyin):
 *   npm run check:server -- https://karvandor.example.uz
 * Manzil berilmasa: http://localhost:3000
 *
 * Tekshiriladi: HTTPS, sahifalar, API, OpenAPI; DEMO rejimida har bir rol demo foydalanuvchisi bilan
 * kirib, asosiy ma'lumotni ola olishi (haydovchi, do'kon, dispetcher, rahbar, superadmin).
 * Hech narsa o'zgartirilmaydi (faqat o'qish so'rovlari va kirish).
 */
const base = (process.argv[2] || process.env.CHECK_URL || 'http://localhost:3000').replace(/\/+$/, '');
let failed = 0;
const ok = (m) => console.log(`  ✓ ${m}`);
const bad = (m) => { failed++; console.log(`  ✗ ${m}`); };
const warn = (m) => console.log(`  ! ${m}`);

async function get(path, headers = {}) {
  const res = await fetch(base + path, { headers, redirect: 'follow', signal: AbortSignal.timeout(15000) });
  const text = await res.text();
  return { status: res.status, text, json: () => JSON.parse(text) };
}

async function demoLogin(tg, botType) {
  const initData = `user=${encodeURIComponent(JSON.stringify({ id: tg, first_name: 'Check' }))}&auth_date=${Math.floor(Date.now() / 1000)}&hash=demo`;
  const res = await fetch(`${base}/api/auth/telegram`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ initData, botType }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${body.error || ''}`);
  return body.token;
}

(async () => {
  console.log(`\nKarvandor server tekshiruvi: ${base}\n`);
  if (base.startsWith('https://')) ok('HTTPS (Telegram Mini App uchun shart)');
  else warn("HTTPS emas: Telegram ichida ochilmaydi (brauzerda sinash uchun yetarli)");

  let demo = false;
  try {
    const h = await get('/health');
    h.status === 200 ? ok('Server javob beryapti (/health)') : bad(`/health → ${h.status}`);
    const c = await get('/config.js');
    const m = c.text.match(/KARVANDOR_CONFIG = (\{.*\});/);
    if (!m) bad('/config.js topilmadi');
    else {
      const cfg = JSON.parse(m[1]);
      demo = !!cfg.demo;
      ok(`Rejim: ${demo ? 'DEMO (soxta ma\'lumotlar, demo kirish)' : 'production (faqat Telegram imzosi)'}`);
      cfg.yandexMapsKey ? ok('Yandex xarita kaliti bor') : warn("Yandex xarita kaliti yo'q: sxematik xarita ko'rsatiladi");
    }
  } catch (e) {
    bad(`Serverga ulanib bo'lmadi: ${e.message}`);
    process.exit(1);
  }

  for (const [path, name] of [['/', 'Bosh sahifa'], ['/admin/', 'Admin panel'], ['/haydovchi/', 'Haydovchi ilovasi'], ['/dokon/', "Do'kon ilovasi"]]) {
    const r = await get(path).catch((e) => ({ status: e.message, text: '' }));
    r.status === 200 && /<html/i.test(r.text) ? ok(`${name} (${path})`) : bad(`${name} (${path}) → ${r.status}`);
  }
  const api = await get('/api/v1/openapi.json').catch(() => ({ status: 0 }));
  api.status === 200 ? ok(`API hujjati: ${Object.keys(api.json().paths).length} ta yo'l`) : bad(`/api/v1/openapi.json → ${api.status}`);
  const reg = await get('/api/v1/marketplace/regions').catch(() => ({ status: 0 }));
  reg.status === 200 ? ok(`Hududlar: ${Object.keys(reg.json()).length} ta viloyat`) : bad(`/api/v1/marketplace/regions → ${reg.status}`);

  if (!demo) {
    warn("production rejimi: rollar faqat Telegram ichida sinaladi (demo kirish o'chiq)");
  } else {
    const roles = [
      ['Haydovchi (Jasur)', 900000012, 'driver', '/api/v1/driver/me'],
      ["Do'kon (Oila market)", 900000021, 'shop', '/api/v1/marketplace/shop/home'],
      ['Dispetcher (Malika)', 900000002, 'admin', '/api/v1/distribution/dashboard'],
      ['Rahbar (Dilshod)', 900000001, 'admin', '/api/v1/core/staff'],
      ['Superadmin', 900000099, 'admin', '/api/v1/marketplace/admin/ads'],
    ];
    for (const [name, tg, botType, path] of roles) {
      try {
        const token = await demoLogin(tg, botType);
        const r = await get(path, { Authorization: `Bearer ${token}` });
        r.status === 200 ? ok(`${name}: kirish va ${path}`) : bad(`${name}: ${path} → ${r.status} ${r.text.slice(0, 120)}`);
      } catch (e) {
        bad(`${name}: kirib bo'lmadi (${e.message}) — demo ma'lumotlar yuklanganmi? (npm run reset)`);
      }
    }
  }

  console.log(failed ? `\n❌ ${failed} ta muammo\n` : '\n✅ Hammasi joyida\n');
  process.exit(failed ? 1 : 0);
})();
