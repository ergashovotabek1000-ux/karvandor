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
 *       /dokon       — Do'kon (marketplace) Mini App
 *  4. Telefonda ochish uchun tarmoq manzili va QR kodni terminalga chiqaradi
 *
 * Rejimlar (KARVANDOR_MODE):
 *  demo (standart)  — demo foydalanuvchini tanlab kirish (Telegram imzosi tekshirilmaydi), demo ma'lumotlar.
 *                     Faqat sinov uchun! Haqiqiy ma'lumot kiritmang.
 *  production       — Telegram imzosi majburiy, demo vositalari o'chiq, JWT_SECRET va bot tokenlari shart.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const REPO = path.join(__dirname, '../..');
require('dotenv').config({ path: path.join(REPO, '.env') });

const MODE = (process.env.KARVANDOR_MODE || 'demo').toLowerCase();
if (!['demo', 'production'].includes(MODE)) {
  console.error(`❌ KARVANDOR_MODE faqat demo yoki production bo'lishi mumkin (hozir: ${MODE})`);
  process.exit(1);
}
const DEMO = MODE === 'demo';
const DATA_DIR = path.resolve(process.env.KARVANDOR_DATA_DIR || path.join(REPO, 'data'));
const PLACEHOLDER = /your_|xxxx|example|changeme|dev-secret/i;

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
  if (!/^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(process.env.ADMIN_BOT_TOKEN || '')) problems.push('ADMIN_BOT_TOKEN');
  if (!/^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(process.env.DRIVER_BOT_TOKEN || '')) problems.push('DRIVER_BOT_TOKEN');
  if (problems.length) {
    console.error(`❌ production rejimi uchun sozlang: ${problems.join(', ')}`);
    process.exit(1);
  }
}
// Eski (Supabase) routerlar import paytida shu o'zgaruvchilarni talab qiladi; bu rejimda ular ishlatilmaydi
process.env.SUPABASE_URL = process.env.SUPABASE_URL && !PLACEHOLDER.test(process.env.SUPABASE_URL) ? process.env.SUPABASE_URL : 'http://localhost:54321';
process.env.SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || 'unused-in-local-mode';

const express = require('express');
const jwt = require('jsonwebtoken');
const { openDatabase, migrate } = require('../src/db/localDb');
const { verifyTelegramInitData } = require('../src/middleware/auth');
const { insecureDevAuthAllowed } = require('../src/lib/env');
const rpc = require('../src/modules/distribution/rpc');
const { pgRpc } = require('../src/modules/distribution/pgRpc');

const APPS = path.join(REPO, 'apps');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

/** Telegram login (users jadvali bo'yicha). Yangi do'konchi /api/v1/marketplace/register orqali kiradi. */
function authRoute(db) {
  return async (req, res) => {
    try {
      const { initData, botType } = req.body || {};
      if (typeof initData !== 'string' || initData.length > 4096) return res.status(400).json({ error: 'initData kerak' });
      if (!insecureDevAuthAllowed()) {
        const token = { admin: process.env.ADMIN_BOT_TOKEN, driver: process.env.DRIVER_BOT_TOKEN,
                        shop: process.env.SHOP_BOT_TOKEN || process.env.ADMIN_BOT_TOKEN }[botType];
        if (!token || !verifyTelegramInitData(initData, token)) return res.status(401).json({ error: "initData noto'g'ri" });
        const authDate = Number(new URLSearchParams(initData).get('auth_date'));
        const maxAge = Number(process.env.TELEGRAM_AUTH_MAX_AGE_SEC) || 24 * 3600;
        if (!authDate || Date.now() / 1000 - authDate > maxAge) return res.status(401).json({ error: 'initData eskirgan' });
      }
      let tg;
      try { tg = JSON.parse(new URLSearchParams(initData).get('user') || '{}'); } catch { tg = {}; }
      if (!Number.isSafeInteger(tg.id)) return res.status(400).json({ error: 'Telegram foydalanuvchisi aniqlanmadi' });
      const { rows } = await db.query(
        'SELECT id, role, company_id, full_name FROM users WHERE telegram_id = $1 AND is_active IS NOT FALSE', [tg.id]);
      if (!rows[0]) return res.status(404).json({ error: 'Foydalanuvchi topilmadi', code: 'NOT_REGISTERED' });
      const u = rows[0];
      const token = jwt.sign({ userId: u.id, telegramId: tg.id, role: u.role, companyId: u.company_id },
                             process.env.JWT_SECRET, { expiresIn: '24h' });
      res.json({ token, user: u });
    } catch (e) {
      console.error('Auth:', e.message);
      res.status(500).json({ error: 'Server xatoligi' });
    }
  };
}

function lanAddresses() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
}

async function main() {
  const db = await openDatabase({ dataDir: DATA_DIR });
  console.log(db.kind === 'pglite' ? `🗄  Baza: o'rnatilgan PGlite (${path.join(DATA_DIR, 'pglite')})` : '🗄  Baza: Postgres (DATABASE_URL)');
  await migrate(db, { demo: DEMO });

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
  outer.post('/api/auth/telegram', express.json(), authRoute(db));
  // Ilovalar uchun sozlama: API manzili (shu server), Yandex Maps kaliti, demo rejimi
  outer.get('/config.js', (req, res) => {
    res.type('application/javascript').set('Cache-Control', 'no-store').send(
      `window.KARVANDOR_CONFIG = ${JSON.stringify({ apiBase: '', demo: DEMO, yandexMapsKey: process.env.YANDEX_MAPS_API_KEY || '' })};`);
  });
  const stat = (dir) => express.static(path.join(APPS, dir), { extensions: ['html'], maxAge: DEMO ? 0 : '1h' });
  outer.use('/shared', stat('shared'));
  outer.use('/admin', stat('admin-miniapp'));
  outer.use('/haydovchi', stat('driver-miniapp'));
  outer.use('/dokon', stat('shop-miniapp'));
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
  });
  server.on('error', (e) => {
    console.error(`❌ ${e.message}`);
    if (e.code === 'EADDRINUSE') console.error(`   ${PORT}-port band. Boshqa port bilan: PORT=3001 npm start`);
    process.exit(1);
  });

  const stop = async () => {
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
