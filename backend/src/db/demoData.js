/**
 * Bazada DEMO seed ma'lumotlari bormi (TASK-023, SEC-R22-01).
 *
 * Demo seed'lar (supabase/seed/*.sql) soxta foydalanuvchilarni, jumladan superadmin'ni (telegram_id 900000099)
 * yaratadi. Bu ID'lar haqiqiy Telegram akkauntlariga tegishli bo'lishi mumkin: shunday baza production'da
 * (Telegram imzosi tekshiriladigan rejimda) ishlatilsa, o'sha akkaunt egasi demo rolini (superadmin) oladi.
 * Shuning uchun production server seed'li bazada ishga tushmaydi (scripts/start.js).
 *
 * Belgilar (birortasi yetarli):
 *  1. schema_migrations da 'seed/%' yozuvi — `npm run demo` / migrate({ demo: true }) seed'ni qo'llaganda yozadi
 *     (eski setup-local-db bazasi ham seed qo'llangan deb belgilanadi).
 *  2. Seed'larning qat'iy UUID'li foydalanuvchilari (aaaaaaaa-0000-0000-0000-…) — seed qo'lda (masalan Supabase
 *     SQL Editor'da) qo'llangan bo'lsa ham topiladi. Haqiqiy foydalanuvchilar tasodifiy UUID oladi.
 *  3. UUID'i o'zgartirilgan, lekin telegram_id seed oralig'ida (900000000–900000999) bo'lgan foydalanuvchilar
 *     (TASK-024, SEC-R23-03). Oraliq shu faylda bitta joyda (SEED_TELEGRAM_ID_RANGE); testlar seed fayllar shu
 *     oraliqdan chiqmasligini tekshiradi.
 *
 * Kompaniyalar bo'yicha tekshirilmaydi: 001_initial_schema.sql o'zi ham 11111111-… kompaniyalarini qo'shadi
 * (foydalanuvchisiz), ular har qanday bazada bor — xavf foydalanuvchilarda (kirish huquqi).
 *
 * Teskari yo'nalish (TASK-024, SEC-R23-01): demo rejimi (seed + imzosiz kirish) PRODUCTION bazada ishga tushmaydi —
 * aks holda tarmoqdagi istalgan odam haqiqiy foydalanuvchi (masalan superadmin) nomidan kiradi. Belgilar:
 *  a. production belgisi: schema_migrations da 'mode/production' — production server (scripts/start.js) har ishga
 *     tushganda va create-superadmin muvaffaqiyatli bo'lganda yozadi. Yangi jadval/migratsiya kerak emas:
 *     schema_migrations start.js ishlatadigan har bir bazada bor (migrate() yaratadi), noma'lum nomlarni migrate()
 *     e'tiborsiz qoldiradi.
 *  b. seed'dan tashqari foydalanuvchi (UUID seed prefiksida emas VA telegram_id seed oralig'ida emas) — demo seed
 *     qo'llanmagan bazada (masalan belgidan oldingi kod bilan yaratilgan production yoki qo'lda migratsiya
 *     qilingan Postgres). Demo bazada (seed/% yozuvi bor) demo paytida UI orqali qo'shilgan xodimlar demo
 *     ma'lumoti hisoblanadi — aks holda demo qayta ishga tushmaydi.
 */
const SEED_USER_ID_PREFIX = 'aaaaaaaa-0000-0000-0000-';
/** Demo seed'lar (supabase/seed/*.sql) ishlatadigan Telegram ID oralig'i (yagona manba). */
const SEED_TELEGRAM_ID_RANGE = Object.freeze({ min: 900000000, max: 900000999 });
const PRODUCTION_MARKER = 'mode/production';

async function tables(db) {
  const { rows: [t] } = await db.query(
    `SELECT to_regclass('public.schema_migrations') IS NOT NULL AS mig,
            to_regclass('public.users') IS NOT NULL AS users`, []);
  return t;
}

/** @returns {Promise<string[]>} topilgan belgilar ro'yxati (bo'sh — demo ma'lumot yo'q) */
async function findDemoData(db) {
  const found = [];
  const t = await tables(db);
  if (t.mig) {
    const { rows } = await db.query("SELECT name FROM schema_migrations WHERE name LIKE 'seed/%' ORDER BY name", []);
    if (rows.length) found.push(`demo seed qo'llangan: ${rows.map((r) => r.name).join(', ')}`);
  }
  if (t.users) {
    const { rows: [u] } = await db.query('SELECT count(*)::int AS n FROM users WHERE id::text LIKE $1', [`${SEED_USER_ID_PREFIX}%`]);
    if (u.n > 0) found.push(`${u.n} ta demo foydalanuvchi (masalan superadmin 900000099)`);
    const { rows: [r] } = await db.query(
      'SELECT count(*)::int AS n FROM users WHERE id::text NOT LIKE $1 AND telegram_id BETWEEN $2 AND $3',
      [`${SEED_USER_ID_PREFIX}%`, SEED_TELEGRAM_ID_RANGE.min, SEED_TELEGRAM_ID_RANGE.max]);
    if (r.n > 0) found.push(`${r.n} ta foydalanuvchi demo seed Telegram ID oralig'ida (${SEED_TELEGRAM_ID_RANGE.min}–${SEED_TELEGRAM_ID_RANGE.max})`);
  }
  return found;
}

/** Production belgisini yozadi (idempotent). schema_migrations bo'lmasa (masalan Supabase) — hech narsa qilmaydi. */
async function markProduction(db) {
  const t = await tables(db);
  if (!t.mig) return false;
  await db.query('INSERT INTO schema_migrations(name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [PRODUCTION_MARKER]);
  return true;
}

/** Baza production ishlatilganmi (demo rejimi uchun). @returns {Promise<string[]>} sabablar (bo'sh — demo mumkin) */
async function findProductionData(db) {
  const found = [];
  const t = await tables(db);
  let demoDb = false;
  if (t.mig) {
    const { rows } = await db.query(
      "SELECT name FROM schema_migrations WHERE name = $1 OR name LIKE 'seed/%'", [PRODUCTION_MARKER]);
    if (rows.some((r) => r.name === PRODUCTION_MARKER)) {
      found.push("bazada production belgisi bor (production server yoki create-superadmin ishlatilgan)");
    }
    demoDb = rows.some((r) => r.name.startsWith('seed/'));
  }
  if (t.users && !demoDb) {
    const { rows: [u] } = await db.query(
      `SELECT count(*)::int AS n FROM users
        WHERE id::text NOT LIKE $1 AND (telegram_id IS NULL OR telegram_id NOT BETWEEN $2 AND $3)`,
      [`${SEED_USER_ID_PREFIX}%`, SEED_TELEGRAM_ID_RANGE.min, SEED_TELEGRAM_ID_RANGE.max]);
    if (u.n > 0) found.push(`${u.n} ta haqiqiy (demo seed'dan tashqari) foydalanuvchi`);
  }
  return found;
}

/** Demo rejimi uchun xato matni (o'zbekcha + inglizcha). */
function productionDataMessage(found) {
  return [
    "demo rejimi PRODUCTION bazada ishga tushmaydi (SEC-R23-01); demo seed qo'llanmadi:",
    ...found.map((f) => `   - ${f}`),
    "   Demo (imzosiz kirish + soxta ma'lumot) bu bazada istalgan odamga haqiqiy foydalanuvchi (masalan superadmin)",
    "   nomidan kirish imkonini beradi. Demo uchun ALOHIDA baza ishlating:",
    "   - o'rnatilgan baza: KARVANDOR_DATA_DIR=./data-demo npm run demo",
    "   - Docker: KARVANDOR_MODE=demo docker compose -p karvandor-demo up -d   (alohida volume'lar)",
    "   Demo mode refuses a production database (production marker or real users found); no seed was applied.",
    "   Use a separate database for demo: KARVANDOR_DATA_DIR=<other dir> npm run demo, or",
    "   KARVANDOR_MODE=demo docker compose -p karvandor-demo up -d.",
  ].join('\n');
}

/** Demo seed'ni qo'llashdan oldin chaqiriladi; production bazada Error (code PRODUCTION_DATABASE). */
async function assertDemoAllowed(db) {
  const found = await findProductionData(db);
  if (!found.length) return;
  const err = new Error(productionDataMessage(found));
  err.code = 'PRODUCTION_DATABASE';
  err.found = found;
  throw err;
}

/** Production uchun foydalanuvchiga tushunarli xato matni. */
function demoDataMessage(found, { pglite }) {
  return [
    "production rejimi DEMO ma'lumotli bazada ishga tushmaydi (SEC-R22-01):",
    ...found.map((f) => `   - ${f}`),
    "   Demo foydalanuvchilarning Telegram ID'lari haqiqiy akkauntlarga tegishli bo'lishi mumkin: production'da ular",
    "   demo rolini (masalan superadmin) olib qoladi. Production uchun toza baza kerak:",
    pglite
      ? "   - o'rnatilgan baza: npm run reset (yoki boshqa KARVANDOR_DATA_DIR), so'ng npm start"
      : "   - Docker: docker compose down -v && docker compose up -d   (DIQQAT: bazadagi hamma ma'lumot o'chadi)\n" +
        "   - boshqa Postgres (DATABASE_URL): yangi, bo'sh baza yarating",
    "   Demo'ni davom ettirish uchun: npm run demo (yoki KARVANDOR_MODE=demo docker compose up -d).",
  ].join('\n');
}

module.exports = {
  findDemoData, demoDataMessage, findProductionData, productionDataMessage, assertDemoAllowed, markProduction,
  SEED_USER_ID_PREFIX, SEED_TELEGRAM_ID_RANGE, PRODUCTION_MARKER,
};
