/**
 * KARVANDOR Backend — Express API Server
 * Barcha botlar va Mini Applar shu serverga ulanadi
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const cron = require('node-cron');
const app  = require('./app');

// ── Smart Match cron (har 1 daqiqada tekshiradi) ─
const { checkSmartTimers } = require('./services/smartMatch');
cron.schedule('* * * * *', checkSmartTimers);

// ── Server ────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ Karvandor Backend — http://localhost:${PORT}`);
});
