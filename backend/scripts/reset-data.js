/**
 * O'rnatilgan (PGlite) bazani o'chirib, demo holatiga qaytaradi:  npm run reset
 * Keyingi `npm run demo` bazani noldan yaratadi va demo ma'lumotlarni qayta yuklaydi.
 * DATABASE_URL (tashqi Postgres) bilan ishlamaydi — u uchun: npm run db:reset-local -w backend
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const REPO = path.join(__dirname, '../..');
require('dotenv').config({ path: path.join(REPO, '.env') });
const dir = path.join(path.resolve(process.env.KARVANDOR_DATA_DIR || path.join(REPO, 'data')), 'pglite');

if (process.env.DATABASE_URL) {
  console.error("DATABASE_URL berilgan: bu buyruq faqat o'rnatilgan bazani tozalaydi.");
  process.exit(1);
}
const run = () => {
  fs.rmSync(dir, { recursive: true, force: true });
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
