/**
 * O'rnatilgan (PGlite) bazani o'chirib, demo holatiga qaytaradi:  npm run reset
 * Keyingi `npm run demo` bazani noldan yaratadi va demo ma'lumotlarni qayta yuklaydi.
 * DATABASE_URL (tashqi Postgres) bilan ishlamaydi — u uchun: npm run db:reset-local -w backend
 *
 * O'chirishdan oldin PGlite qulfini oladi (role=reset, SEC-R23-05 / QA-023-01): server shu papkada ishlab turgan
 * bo'lsa — hech narsa o'chirmasdan rad etadi (exit 1). Eskirgan qulf (o'lik jarayon, boot'dan oldingi) olinadi.
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const REPO = path.join(__dirname, '../..');
require('dotenv').config({ path: path.join(REPO, '.env') });
const dataDir = path.resolve(process.env.KARVANDOR_DATA_DIR || path.join(REPO, 'data'));
const dir = path.join(dataDir, 'pglite');

if (process.env.DATABASE_URL) {
  console.error("DATABASE_URL berilgan: bu buyruq faqat o'rnatilgan bazani tozalaydi.");
  process.exit(1);
}
const run = () => {
  const { acquirePgliteLock } = require('../src/db/pgliteLock');
  let lock;
  try {
    lock = acquirePgliteLock({ dataDir, role: 'reset' });
  } catch (e) {
    console.error(`❌ ${e.message}`);
    console.error('   Baza o\'chirilmadi.');
    process.exit(1);
  }
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } finally {
    lock.release();
  }
  console.log(`✅ Baza tozalandi (${dir}). Endi: npm run demo`);
};
if (process.argv.includes('--yes')) run();
else {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question(`Barcha ma'lumotlar o'chadi (${dir}). Davom etasizmi? (ha/yo'q) `, (a) => {
    rl.close();
    if (/^(ha|h|yes|y)$/i.test(a.trim())) run(); else console.log('Bekor qilindi');
  });
}
