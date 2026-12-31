/**
 * KARVANDOR — bitta buyruq bilan ishga tushirish:   npm start
 *
 * Nima qiladi:
 *  1. Baza: DATABASE_URL bo'lsa — Postgres; bo'lmasa — o'rnatilgan PGlite (./data/pglite, hech narsa o'rnatish shart emas)
 *  2. Migratsiyalarni avtomatik qo'llaydi; demo rejimida DEMO ma'lumotlarni yuklaydi
 *  3. API va barcha ilovalarni bitta portda beradi:
 *       /            — ishga tushirish sahifasi (qaysi ilovani ochish)
 *       /admin       — Admin panel (rahbar, dispetcher, superadmin)
 *       /haydovchi   — Haydovchi Mini App
 *       /dispetcher  — Dispetcher paneli (buyurtma, haydovchi biriktirish, xarita)
 *       /yuk         — Yuk beruvchi paneli (yuk so'rovi, takliflar, kuzatish)
 *       /rahbar      — Logistika korxonasi rahbari paneli
 *       /superadmin  — Admin: mijoz panellari va logistika kompaniyalari arizalari
 *       /eski/...    — avvalgi panellar (haydovchi, dispetcher, yuk)
 *       /dokon       — Do'kon (marketplace) Mini App
 *  4. Telefonda ochish uchun tarmoq manzili va QR kodni terminalga chiqaradi
 *
 * Rejimlar (KARVANDOR_MODE):
 *  production (standart) — Telegram imzosi majburiy, demo vositalari o'chiq, JWT_SECRET va kamida bitta bot
 *                     tokeni shart. KARVANDOR_MODE berilmasa ham shu rejim (SEC-001: xavfsiz standart).
 *                     Botlar long polling ishlatadi, /webhook marshruti yo'q (TASK-022).
 *  demo             — demo foydalanuvchini tanlab kirish (Telegram imzosi tekshirilmaydi), demo ma'lumotlar.
 *                     Faqat ANIQ yoqiladi: `npm run demo` (= --demo) yoki KARVANDOR_MODE=demo.
 *                     Faqat sinov uchun! Haqiqiy ma'lumot kiritmang.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const REPO = path.join(__dirname, '../..');
require('dotenv').config({ path: path.join(REPO, '.env') });

const { resolveMode } = require('../src/lib/env');
const modeResult = resolveMode(process.env, process.argv.slice(2));
if (modeResult.error) {
  console.error(`❌ ${modeResult.error}`);
  process.exit(1);
}
const MODE = modeResult.mode;
const DEMO = MODE === 'demo';
if (modeResult.defaulted) {
  console.warn("ℹ️  KARVANDOR_MODE berilmagan: production rejimi (xavfsiz standart). Demo uchun: npm run demo yoki KARVANDOR_MODE=demo");
}
const DATA_DIR = path.resolve(process.env.KARVANDOR_DATA_DIR || path.join(REPO, 'data'));
const PLACEHOLDER = /your_|xxxx|example|changeme|dev-secret/i;

// Rejim keyingi kodga (lib/env.js insecureDevAuthAllowed/demoToolsEnabled) aniq uzatiladi: --demo bilan ham
// KARVANDOR_MODE=demo bo'ladi, production'da esa 'production' (SEC-R18-03).
process.env.KARVANDOR_MODE = MODE;
if (DEMO) {
  process.env.NODE_ENV = 'development';
  process.env.ALLOW_INSECURE_DEV_AUTH = 'true';
  process.env.SD_DEMO_TOOLS = process.env.SD_DEMO_TOOLS || 'true';
} else {
  process.env.NODE_ENV = 'production';
  if (process.env.ALLOW_INSECURE_DEV_AUTH === 'true' || process.env.SD_DEMO_TOOLS === 'true') {
    console.error('❌ production rejimida ALLOW_INSECURE_DEV_AUTH va SD_DEMO_TOOLS yoqilmasin');
    process.exit(1);
  }
}

// JWT kaliti: berilmasa (yoki namunaviy bo'lsa) demo rejimida avtomatik yaratiladi va saqlanadi
if (!process.env.JWT_SECRET || PLACEHOLDER.test(process.env.JWT_SECRET)) {
  if (!DEMO) {
    console.error('❌ production rejimida JWT_SECRET (kamida 32 belgi) kerak');
    if (modeResult.defaulted) console.error("   Lokal sinov (demo) uchun: npm run demo  yoki  KARVANDOR_MODE=demo npm start");
    process.exit(1);
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const file = path.join(DATA_DIR, '.jwt-secret');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  process.env.JWT_SECRET = fs.readFileSync(file, 'utf8').trim();
}
if (!DEMO) {
  const problems = [];
  if (process.env.JWT_SECRET.length < 32) problems.push('JWT_SECRET kamida 32 belgi');
  // Kamida bitta rol boti sozlangan bo'lishi kerak (tokenlar faqat .env / hosting secrets ichida)
  const { ROLE_APPS: APPS_CFG, botToken: tokenOf } = require('../src/config/roleApps');
  if (!Object.keys(APPS_CFG).some((k) => tokenOf(k))) problems.push("kamida bitta bot tokeni (masalan DRIVER_BOT_TOKEN) — qarang: docs/botlar.md");
  if (problems.length) {
    console.error(`❌ production rejimi uchun sozlang: ${problems.join(', ')}`);
    if (modeResult.defaulted) console.error("   Lokal sinov (demo) uchun: npm run demo  yoki  KARVANDOR_MODE=demo npm start");
    process.exit(1);
  }
}
// Eski (Supabase) routerlar import paytida shu o'zgaruvchilarni talab qiladi; bu rejimda ular ishlatilmaydi
process.env.SUPABASE_URL = process.env.SUPABASE_URL && !PLACEHOLDER.test(process.env.SUPABASE_URL) ? process.env.SUPABASE_URL : 'http://localhost:54321';
process.env.SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || 'unused-in-local-mode';

const express = require('express');
const { openDatabase, migrate } = require('../src/db/localDb');
const { acquirePgliteLock } = require('../src/db/pgliteLock');
const { findDemoData, demoDataMessage, findProductionData, productionDataMessage, markProduction } = require('../src/db/demoData');
const { telegramLoginRoute } = require('../src/modules/auth/telegramLogin');
const { startGateway } = require('../src/bots/gateway');
const rpc = require('../src/modules/distribution/rpc');
const { pgRpc } = require('../src/modules/distribution/pgRpc');

const APPS = path.join(REPO, 'apps');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

function lanAddresses() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
}

async function main() {
  // O'rnatilgan PGlite'ni bir vaqtda faqat bitta jarayon ochadi: qulf (QA-022-01). Postgres'da kerak emas.
  // Boshqa host (masalan qayta yaratilgan konteyner) yozgan qulf tekshirib bo'lmaydi — server uni eskirgan deb oladi.
  if (!process.env.DATABASE_URL) acquirePgliteLock({ dataDir: DATA_DIR, role: 'server', trustForeignHost: true });
  const db = await openDatabase({ dataDir: DATA_DIR });
  console.log(db.kind === 'pglite' ? `🗄  Baza: o'rnatilgan PGlite (${path.join(DATA_DIR, 'pglite')})` : '🗄  Baza: Postgres (DATABASE_URL)');
  if (!DEMO) {
    // Demo seed foydalanuvchilari (superadmin 900000099 va h.k.) production'da haqiqiy akkauntga mos kelmasin (SEC-R22-01)
    const found = await findDemoData(db);
    if (found.length) {
      await db.end().catch(() => {});
      throw new Error(demoDataMessage(found, { pglite: db.kind === 'pglite' }));
    }
  } else {
    // Teskari yo'nalish: demo (seed + imzosiz kirish) production bazada ishga tushmasin (SEC-R23-01).
    // migrate({ demo: true }) ham shu tekshiruvni qiladi; bu yerda — seed'dan oldin, aniq xato matni bilan.
    const found = await findProductionData(db);
    if (found.length) {
      await db.end().catch(() => {});
      throw new Error(productionDataMessage(found));
    }
  }
  await migrate(db, { demo: DEMO });
  // Production belgisi (idempotent): bu bazada keyin demo rejimi ishga tushmaydi (SEC-R23-01)
  if (!DEMO) await markProduction(db);

  rpc.setImplementation(pgRpc(db));
  const app = require('../src/app');

  const outer = express();
  outer.disable('x-powered-by');
  outer.use((req, res, next) => {
    // Ilovalar shu serverdan beriladi; tashqi frontend (masalan Vite) uchun CORS faqat demo rejimida ochiq
    if (DEMO) {
      res.set('Access-Control-Allow-Origin', req.get('Origin') || '*');
      res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
    }
    next();
  });
  outer.post('/api/auth/telegram', express.json(), telegramLoginRoute(db));
  // Ilovalar uchun sozlama: API manzili (shu server), Yandex Maps kaliti, demo rejimi
  outer.get('/config.js', (req, res) => {
    res.type('application/javascript').set('Cache-Control', 'no-store').send(
      `window.KARVANDOR_CONFIG = ${JSON.stringify({ apiBase: '', demo: DEMO, yandexMapsKey: process.env.YANDEX_MAPS_API_KEY || '' })};`);
  });
  const stat = (dir) => express.static(path.join(APPS, dir), { extensions: ['html'], maxAge: DEMO ? 0 : '1h' });
  outer.use('/shared', stat('shared'));
  outer.use('/admin', stat('admin-miniapp'));
  // Professional dizayndagi panellar (design/pro → apps/pro-*, 31-dekabr tasdig'i)
  outer.use('/haydovchi', stat('pro-haydovchi'));
  outer.use('/dispetcher', stat('pro-dispetcher'));
  outer.use('/yuk', stat('pro-yuk'));
  outer.use('/rahbar', stat('pro-rahbar'));
  outer.use('/superadmin', stat('pro-admin'));
  // Avvalgi panellar (QR yorliq, cross-docking va h.k.) yangilari to'liq qoplaguncha shu yerda qoladi
  outer.use('/eski/haydovchi', stat('driver-miniapp'));
  outer.use('/eski/dispetcher', stat('dispatcher-miniapp'));
  outer.use('/eski/yuk', stat('shipper-panel'));
  outer.use('/dokon', stat('shop-miniapp'));
  // Xarita kutubxonasi (MapLibre GL) o'z serverimizdan: unpkg.com ochilmasa ham xarita ishlaydi (plitkalar OpenFreeMap'dan)
  outer.use('/vendor/maplibre', express.static(path.dirname(require.resolve('maplibre-gl/dist/maplibre-gl.js')), { maxAge: '7d' }));
  outer.get('/', (req, res) => res.sendFile(path.join(APPS, 'index.html')));
  outer.use(app);

  setInterval(() => {
    rpc.call('sd_flag_crossdock_delays', {}).catch((e) => console.error('Crossdock:', e.message));
  }, 60 * 1000);

  const server = outer.listen(PORT, HOST, async () => {
    const urls = [`http://localhost:${PORT}`, ...lanAddresses().map((ip) => `http://${ip}:${PORT}`)];
    console.log(`\n✅ Karvandor ishga tushdi (${DEMO ? 'DEMO rejimi — soxta ma\'lumotlar, Telegram imzosi tekshirilmaydi' : 'production'})`);
    console.log(`   Kompyuterda:  ${urls[0]}`);
    for (const u of urls.slice(1)) console.log(`   Telefonda (bir xil Wi-Fi): ${u}`);
    if (urls[1] && process.stdout.isTTY && process.env.KARVANDOR_NO_QR !== '1') {
      try {
        const QRCode = require('qrcode');
        console.log(`\n   Telefon kamerasi bilan skanerlang (${urls[1]}):`);
        console.log(await QRCode.toString(urls[1], { type: 'terminal', small: true }));
      } catch { /* QR ixtiyoriy */ }
    }
    console.log("   To'xtatish: Ctrl+C\n");
    // Rol botlari (tokenlar .env da bo'lsa). O'chirish: KARVANDOR_BOTS=off
    if (process.env.KARVANDOR_BOTS !== 'off') {
      const gw = startGateway();
      if (gw.bots.length) console.log(`🤖 Botlar: ${gw.bots.length} ta ishga tushirilmoqda (batafsil: docs/botlar.md)`);
      bots = gw;
    }
  });
  let bots = null;
  server.on('error', (e) => {
    console.error(`❌ ${e.message}`);
    if (e.code === 'EADDRINUSE') console.error(`   ${PORT}-port band. Boshqa port bilan: PORT=3001 npm start`);
    process.exit(1);
  });

  const stop = async () => {
    if (bots) bots.stop();
    server.close();
    await db.end().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((e) => {
  console.error(`❌ ${e.message}`);
  process.exit(1);
});
