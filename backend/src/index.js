/**
 * KARVANDOR Backend — Express API Server
 * Barcha botlar va Mini Applar shu serverga ulanadi
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
// Xavfsiz bo'lmagan sozlama bilan (masalan production'da ALLOW_INSECURE_DEV_AUTH=true) ishga tushmaydi
try {
  require('./lib/env').assertSafeEnv();
} catch (e) {
  console.error(`❌ ${e.message}`);
  process.exit(1);
}
const cron = require('node-cron');
const app  = require('./app');

// Legacy Smart Match cron (checkSmartTimers) UZILGAN (TASK-018, SEC-002/SEC-003): u barcha kompaniyalarning
// e'lonlarini o'qib, natijani boshqa kompaniyaga yozardi. SRM D-012..D-014 bo'yicha qayta yozilguncha yoqilmasin.

// ── Smart Distribution: cross-docking kechikishi (har 1 daqiqada) ─
const { call: sdCall } = require('./modules/distribution/rpc');
cron.schedule('* * * * *', () => {
  sdCall('sd_flag_crossdock_delays', {}).catch((e) => console.error('Crossdock delay check:', e.message));
});

// ── Server ────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ Karvandor Backend — http://localhost:${PORT}`);
});
