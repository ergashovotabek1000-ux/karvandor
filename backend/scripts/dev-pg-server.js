/**
 * Lokal demo server: Supabase o'rniga oddiy Postgres bilan Smart Distribution'ni ishga tushiradi.
 *
 *   KARVANDOR_MODE=demo DATABASE_URL=postgres://postgres@localhost:5432/karvandor \
 *   JWT_SECRET=dev-secret ALLOW_INSECURE_DEV_AUTH=true npm run dev:pg -w backend
 *
 * Bu server faqat lokal demo uchun (TASK-023, SEC-R22-03):
 *  - KARVANDOR_MODE=demo ANIQ berilishi shart (standart qiymat yo'q); NODE_ENV=production bilan ishga tushmaydi.
 *  - Demo vositalari (SD_DEMO_TOOLS) standart o'chiq: kerak bo'lsa SD_DEMO_TOOLS=true ni aniq bering.
 *  - Standart faqat 127.0.0.1 da tinglaydi (boshqa interfeys uchun HOST=0.0.0.0 ni aniq bering).
 *  - 500 javobida ichki xato matni qaytarilmaydi (u server logiga yoziladi).
 *
 * Faqat /api/auth/telegram va /api/v1/distribution ishlaydi (boshqa routerlar Supabase talab qiladi).
 * Production'da ishlatilmaydi: u yerda `npm start` (scripts/start.js).
 */
const crypto  = require('crypto');
const express = require('express');
const jwt     = require('jsonwebtoken');
const { Pool } = require('pg');

// Lokal demo server: NODE_ENV berilmasa development deb olinadi (insecure auth baribir ALLOW_INSECURE_DEV_AUTH=true
// va KARVANDOR_MODE=demo ni aniq talab qiladi — lib/env.js); production'da ishlamaydi
process.env.NODE_ENV = process.env.NODE_ENV || 'development';
if (process.env.NODE_ENV === 'production' || String(process.env.KARVANDOR_MODE || '').trim().toLowerCase() !== 'demo') {
  console.error('dev-pg-server faqat lokal demo uchun: KARVANDOR_MODE=demo ni aniq bering (production uchun emas)');
  process.exit(1);
}
const env = require('../src/lib/env');
// Supabase va bot sozlamalari bu serverda ishlatilmaydi
env.checkEnv().warnings.filter((w) => !/SUPABASE|BOT_TOKEN/.test(w)).forEach((w) => console.warn(`⚠️  ${w}`));
if (env.insecureDevAuthAllowed()) console.warn('⚠️  ALLOW_INSECURE_DEV_AUTH: Telegram imzosi tekshirilmaydi (faqat lokal demo)');
for (const k of ['DATABASE_URL', 'JWT_SECRET']) {
  if (!process.env[k]) { console.error(`${k} kerak`); process.exit(1); }
}
process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'http://localhost:54321';
process.env.SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || 'unused-in-dev-pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const rpc = require('../src/modules/distribution/rpc');
rpc.setImplementation(require('../src/modules/distribution/pgRpc').pgRpc(pool));
const app = require('../src/app');

function verifyInitData(initData, botToken) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash') || '';
  params.delete('hash');
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken || '').digest();
  const computed = crypto.createHmac('sha256', secret).update(check).digest('hex');
  return hash.length === computed.length && crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(computed));
}

const outer = express();
outer.use((req, res, next) => {
  // Lokal statik Mini App (masalan http://localhost:8080) uchun CORS
  res.set('Access-Control-Allow-Origin', req.get('Origin') || '*');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
// Telegram login: users jadvalidan Postgres orqali (Supabase o'rniga)
outer.post('/api/auth/telegram', express.json(), async (req, res) => {
  try {
    const { initData, botType } = req.body || {};
    if (!initData) return res.status(400).json({ error: 'initData kerak' });
    const botToken = { admin: process.env.ADMIN_BOT_TOKEN, driver: process.env.DRIVER_BOT_TOKEN, cargo: process.env.CARGO_BOT_TOKEN }[botType];
    if (!env.insecureDevAuthAllowed() && !verifyInitData(initData, botToken)) {
      return res.status(401).json({ error: "initData noto'g'ri" });
    }
    const tgUser = JSON.parse(new URLSearchParams(initData).get('user') || '{}');
    const { rows } = await pool.query('SELECT id, role, company_id, full_name FROM users WHERE telegram_id = $1', [tgUser.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Foydalanuvchi topilmadi (demo seed yuklanganmi?)' });
    const u = rows[0];
    const token = jwt.sign({ userId: u.id, telegramId: tgUser.id, role: u.role, companyId: u.company_id },
                           process.env.JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, user: u });
  } catch (e) {
    // Tafsilot (masalan baza manzili) faqat server logida; mijozga umumiy matn (SEC-R22-03)
    console.error('auth/telegram:', e.message);
    res.status(500).json({ error: 'Ichki xato' });
  }
});
outer.use(app);

// Cross-docking kechikishini har daqiqada tekshirish
setInterval(() => {
  rpc.call('sd_flag_crossdock_delays', {})
    .then((n) => n && console.log(`⚠️  ${n} ta cross-docking kechikishi haqida ogohlantirish`))
    .catch((e) => console.error(e.message));
}, 60 * 1000);

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';
outer.listen(PORT, HOST, () => console.log(`✅ Smart Distribution dev server (Postgres) — http://${HOST}:${PORT}`));
