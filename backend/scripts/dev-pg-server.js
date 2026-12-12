/**
 * Lokal demo server: Supabase o'rniga oddiy Postgres bilan Smart Distribution'ni ishga tushiradi.
 *
 *   DATABASE_URL=postgres://postgres@localhost:5432/karvandor \
 *   JWT_SECRET=dev-secret ALLOW_INSECURE_DEV_AUTH=true npm run dev:pg -w backend
 *
 * Bu server faqat demo uchun: `npm run demo` kabi KARVANDOR_MODE=demo ni o'zi qo'yadi (SEC-R18-03);
 * KARVANDOR_MODE=production yoki NODE_ENV=production bilan ishga tushmaydi.
 *
 * Faqat /api/auth/telegram va /api/v1/distribution ishlaydi (boshqa routerlar Supabase talab qiladi).
 * Production'da ishlatilmaydi: u yerda src/index.js + Supabase.
 */
const crypto  = require('crypto');
const express = require('express');
const jwt     = require('jsonwebtoken');
const { Pool } = require('pg');

// Lokal demo server: NODE_ENV berilmasa development deb olinadi; production'da ishlamaydi
process.env.NODE_ENV = process.env.NODE_ENV || 'development';
// Lokal demo serverda demo vositalari standart yoqiq (o'chirish: SD_DEMO_TOOLS=false)
process.env.SD_DEMO_TOOLS = process.env.SD_DEMO_TOOLS || 'true';
process.env.KARVANDOR_MODE = process.env.KARVANDOR_MODE || 'demo';
if (process.env.NODE_ENV === 'production' || process.env.KARVANDOR_MODE.trim().toLowerCase() !== 'demo') {
  console.error('dev-pg-server production uchun emas (faqat KARVANDOR_MODE=demo)');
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
    res.status(500).json({ error: e.message });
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
outer.listen(PORT, () => console.log(`✅ Smart Distribution dev server (Postgres) — http://localhost:${PORT}`));
