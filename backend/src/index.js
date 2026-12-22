/**
 * KARVANDOR Backend — Express API Server
 * Barcha botlar va Mini Applar shu serverga ulanadi
 */
require('dotenv').config({ path: '../.env' });
const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
const morgan  = require('morgan');

const app = express();

// ── Dilersiz yetkazish (haqiqiy rejim): /api/dl, Mini App sahifalari /dl, dizayn /kv ──
// helmet'dan oldin: sahifalar inline skript va telegram-web-app.js ishlatadi.
// DEMO_AUTH=1 bilan birga yoqilsa, createLiveApp xato tashlaydi va server ishga tushmaydi.
if (process.env.DL_STORE === 'supabase') {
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
    'http://localhost:5173',  // Vite dev
    'http://localhost:5174',
    'http://localhost:5175',
  ],
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(morgan('dev'));

// ── Routes ────────────────────────────────────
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
app.use('/api/smart-match',   require('./api/routes/smartMatch'));

// ── Webhook (Telegram botlar shu yerga yuboradi) ──
app.use('/webhook', require('./api/routes/webhook'));

// ── Health check ──────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', version: '1.0.0', time: new Date().toISOString() });
});

// ── 404 ───────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// ── Error handler ─────────────────────────────
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

// ── Smart Match cron (har 1 daqiqada tekshiradi) ─
const { checkSmartTimers } = require('./services/smartMatch');
const cron = require('node-cron');
cron.schedule('* * * * *', checkSmartTimers);

// ── Server ────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ Karvandor Backend — http://localhost:${PORT}`);
});
