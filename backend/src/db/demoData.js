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
 *
 * Kompaniyalar bo'yicha tekshirilmaydi: 001_initial_schema.sql o'zi ham 11111111-… kompaniyalarini qo'shadi
 * (foydalanuvchisiz), ular har qanday bazada bor — xavf foydalanuvchilarda (kirish huquqi).
 */
const SEED_USER_ID_PREFIX = 'aaaaaaaa-0000-0000-0000-';

/** @returns {Promise<string[]>} topilgan belgilar ro'yxati (bo'sh — demo ma'lumot yo'q) */
async function findDemoData(db) {
  const found = [];
  const { rows: [t] } = await db.query(
    `SELECT to_regclass('public.schema_migrations') IS NOT NULL AS mig,
            to_regclass('public.users') IS NOT NULL AS users`, []);
  if (t.mig) {
    const { rows } = await db.query("SELECT name FROM schema_migrations WHERE name LIKE 'seed/%' ORDER BY name", []);
    if (rows.length) found.push(`demo seed qo'llangan: ${rows.map((r) => r.name).join(', ')}`);
  }
  if (t.users) {
    const { rows: [u] } = await db.query('SELECT count(*)::int AS n FROM users WHERE id::text LIKE $1', [`${SEED_USER_ID_PREFIX}%`]);
    if (u.n > 0) found.push(`${u.n} ta demo foydalanuvchi (masalan superadmin 900000099)`);
  }
  return found;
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

module.exports = { findDemoData, demoDataMessage, SEED_USER_ID_PREFIX };
