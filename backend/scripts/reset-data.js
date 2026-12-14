/**
 * O'rnatilgan (PGlite) bazani o'chirib, demo holatiga qaytaradi:  npm run reset
 * Keyingi `npm run demo` bazani noldan yaratadi va demo ma'lumotlarni qayta yuklaydi.
 * DATABASE_URL (tashqi Postgres) bilan ishlamaydi — u uchun: npm run db:reset-local -w backend
 *
 * O'chirishdan oldin PGlite qulfini oladi (role=reset, SEC-R23-05 / QA-023-01): server shu papkada ishlab turgan
 * bo'lsa — hech narsa o'chirmasdan rad etadi (exit 1). Eskirgan qulf (o'lik jarayon, boot'dan oldingi) olinadi.
 *
 * PRODUCTION bazani himoya qiladi (TASK-026; db:reset-local bilan muvofiq): qulf olingandan keyin bazani ochib
 * findProductionData bilan tekshiradi. Production belgisi yoki haqiqiy (demo seed'dan tashqari) foydalanuvchi bo'lsa —
 * hech narsa o'chirmasdan rad etadi (exit 1). Bazani ochib/tekshirib bo'lmasa ham rad etadi (xavfsiz tomon).
 * Baribir o'chirish kerak bo'lsa (masalan production ma'lumotidan voz kechish ataylab) — aniq bayroq:
 *
 *   npm run reset -- --i-understand-production        (so'ng tasdiqlash so'raladi; --yes bilan so'ralmaydi)
 *
 * Demo baza (seed qo'llangan) va bo'sh/mavjud bo'lmagan baza — avvalgidek, bayroqsiz tozalanadi.
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const PRODUCTION_FLAG = '--i-understand-production';
const REPO = path.join(__dirname, '../..');
require('dotenv').config({ path: path.join(REPO, '.env') });
const dataDir = path.resolve(process.env.KARVANDOR_DATA_DIR || path.join(REPO, 'data'));
const dir = path.join(dataDir, 'pglite');
const args = process.argv.slice(2);

if (process.env.DATABASE_URL) {
  console.error("DATABASE_URL berilgan: bu buyruq faqat o'rnatilgan bazani tozalaydi.");
  process.exit(1);
}

/** @returns {Promise<string[]|null>} production belgilari ([] — yo'q), null — bazani tekshirib bo'lmadi */
async function productionReasons() {
  if (!fs.existsSync(dir)) return [];
  const { openDatabase } = require('../src/db/localDb');
  const { findProductionData } = require('../src/db/demoData');
  let db;
  try {
    db = await openDatabase({ url: '', dataDir });
    return await findProductionData(db);
  } catch {
    return null;
  } finally {
    if (db) await db.end().catch(() => {});
  }
}

const ask = (q) => new Promise((resolve) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question(q, (a) => { rl.close(); resolve(a); });
});

async function main() {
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
    const found = await productionReasons();
    const isProduction = found === null || found.length > 0;
    if (isProduction && !args.includes(PRODUCTION_FLAG)) {
      console.error([
        found === null
          ? `❌ Bazani ochib/tekshirib bo'lmadi (${dir}) — u production baza emasligini tasdiqlab bo'lmaydi.`
          : "❌ Bu PRODUCTION baza — npm run reset uni o'chirmaydi:",
        ...(found || []).map((f) => `   - ${f}`),
        "   Baza o'chirilmadi. Demo uchun alohida papka ishlating: KARVANDOR_DATA_DIR=./data-demo npm run demo",
        `   Production ma'lumotini ATAYLAB butunlay o'chirish kerak bo'lsa (qaytarib bo'lmaydi; avval nusxa oling):`,
        `     npm run reset -- ${PRODUCTION_FLAG}`,
        found === null
          ? '   Cannot open/verify this database, so it may be a production one. Nothing was deleted.'
          : '   This is a PRODUCTION database (production marker or real users). Nothing was deleted.',
        `   To delete it on purpose (irreversible; back it up first): npm run reset -- ${PRODUCTION_FLAG}`,
      ].join('\n'));
      process.exitCode = 1;
      return;
    }
    if (!args.includes('--yes')) {
      const warn = isProduction ? ' DIQQAT: bu PRODUCTION baza (haqiqiy ma\'lumot).' : '';
      const a = await ask(`Barcha ma'lumotlar o'chadi (${dir}).${warn} Davom etasizmi? (ha/yo'q) `);
      if (!/^(ha|h|yes|y)$/i.test(a.trim())) { console.log('Bekor qilindi'); return; }
    }
    if (isProduction) console.warn(`⚠️  ${PRODUCTION_FLAG}: production baza o'chirilmoqda (${dir})`);
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(`✅ Baza tozalandi (${dir}). Endi: npm run demo`);
  } finally {
    lock.release();
  }
}

main().catch((e) => { console.error(`❌ ${e.message}`); process.exit(1); });
