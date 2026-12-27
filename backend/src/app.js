/**
 * KARVANDOR — Express ilovasi (server ishga tushirilmaydi).
 * index.js shu ilovani tinglashga qo'yadi; testlar esa to'g'ridan-to'g'ri import qiladi.
 */
const express   = require('express');
const cors      = require('cors');
const helmet    = require('helmet');
const morgan    = require('morgan');
const rateLimit = require('express-rate-limit');

const app = express();
const DL_LIVE = process.env.DL_STORE === 'supabase';

// ── Dilersiz yetkazish (haqiqiy rejim, DL_STORE=supabase): /api/dl, Mini App sahifalari /dl, dizayn /kv ──
// helmet'dan oldin: sahifalar inline skript va telegram-web-app.js ishlatadi. Kod: src/dealerless (claude/open-map-gps).
if (DL_LIVE) {
  const { createLiveApp } = require('./dealerless/app');
  const { createSupabaseAdapter } = require('./dealerless/supabase-adapter');
  app.use(createLiveApp({ adapter: createSupabaseAdapter(require('./db/supabase')) }).app);
}

// ── Middleware ────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: [
    process.env.ADMIN_MINIAPP_URL,
    process.env.DRIVER_MINIAPP_URL,
    process.env.CARGO_MINIAPP_URL,
    process.env.DISTRIBUTION_APP_URL,
    'http://localhost:5173',  // Vite dev
    'http://localhost:5174',
    'http://localhost:5175',
    'http://localhost:8080',  // statik Mini App lokal serveri
  ].filter(Boolean),
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

// API so'rovlari uchun umumiy limit (IP bo'yicha, 1 daqiqada 300 ta)
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));

// ── Routes ────────────────────────────────────
// Eski /api/* routerlar dilersiz haqiqiy rejimda ulanmaydi: /api/auth/telegram har qanday Telegram
// foydalanuvchisini taklifsiz ro'yxatdan o'tkazadi (src/legacy-routes.js izohi).
if (!DL_LIVE) {
  app.use('/api/auth',          require('./api/routes/auth'));
  app.use('/api/companies',     require('./api/routes/companies'));
  app.use('/api/users',         require('./api/routes/users'));
  app.use('/api/drivers',       require('./api/routes/drivers'));
  app.use('/api/vehicles',      require('./api/routes/vehicles'));
  app.use('/api/orders',        require('./api/routes/orders'));
  app.use('/api/trips',         require('./api/routes/trips'));
  app.use('/api/listings',      require('./api/routes/listings'));
  app.use('/api/documents',     require('./api/routes/documents'));
  app.use('/api/notifications', require('./api/routes/notifications'));
}
// /api/smart-match UZILGAN (TASK-018, SEC-002/SEC-003): kompaniya chegarasini tekshirmaydi.
// Smart Return Matching D-012..D-014 bo'yicha qayta yozilguncha mount qilinmasin.
app.use('/api/v1/distribution', require('./modules/distribution/router'));
app.use('/api/v1/marketplace',  require('./modules/marketplace/router'));
app.use('/api/v1/driver',       require('./modules/driver/router'));
app.use('/api/v1/core',         require('./modules/core/router'));
// API hujjati (OpenAPI 3.1): mustaqil ilovalar va tashqi tizimlar uchun
const { buildSpec } = require('./openapi/spec');
app.get('/api/v1/openapi.json', (req, res) => res.json(buildSpec()));

// ── Dilersiz rejim botlari webhook orqali (BOT_MODE=webhook): POST /tg/<bot>, WEBHOOK_SECRET bilan (src/bots/webhooks.js).
// Standart BOT_MODE=polling: botlar alohida jarayonda (npm run bots).
if (process.env.BOT_MODE === 'webhook') {
  const mounted = require('./bots/webhooks').mountBotWebhooks(app, process.env);
  if (process.env.NODE_ENV !== 'test') console.log(`🤖 Webhook botlar: ${mounted.join(', ') || "yo'q"}`);
}

// /webhook UZILGAN (TASK-022, SEC-R18-01): botlar long polling ishlatadi (src/bots/gateway.js),
// Telegram webhook marshruti keraksiz hujum yuzasi edi (soxta /sos). /webhook/* → 404.

// ── Health check ──────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', version: '1.0.0', time: new Date().toISOString() });
});

// ── 404 ───────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// ── Error handler ─────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (process.env.NODE_ENV !== 'test') console.error(err.stack || err);
  const status = err.status || 500;
  // 500 xatolarda ichki tafsilotlarni foydalanuvchiga chiqarmaymiz
  res.status(status).json({ error: status >= 500 ? 'Server xatoligi' : err.message });
});

module.exports = app;
