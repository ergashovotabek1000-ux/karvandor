/**
 * Birinchi (yoki qo'shimcha) superadminni yaratish — OPERATOR skripti (TASK-022, SEC-R18-04).
 *
 *   node backend/scripts/create-superadmin.js --telegram-id 987654321 --name "Ism Familiya" [--username login]
 *
 * Tarmoq endpointi superadminni avtomatik yaratmaydi (eski SUPERADMIN_TELEGRAM_ID bootstrap olib tashlangan).
 * Bu skript serverga (shell + .env) kirish huquqi bor odam tomonidan bir marta ishga tushiriladi.
 *
 *  - Baza: `npm start` bilan bir xil — DATABASE_URL bo'lsa Postgres, bo'lmasa o'rnatilgan PGlite
 *    (KARVANDOR_DATA_DIR yoki ./data). PGlite'ni bir vaqtda faqat bitta jarayon ochadi: server shu papkada
 *    ishlab turgan bo'lsa (qulf: <data>/pglite.lock), skript hech narsa yozmasdan rad etadi (exit 1, QA-022-01) —
 *    avval serverni to'xtating. DATABASE_URL (Postgres) bilan server ishlab turganda ham ishlaydi.
 *  - Migratsiya QILMAYDI: jadvallar yo'q bo'lsa, avval serverni bir marta ishga tushiring (npm start).
 *  - users ga superadmin (kompaniyasiz) qo'shadi va audit_logs ga yozadi — bitta SQL buyruqda (atomar).
 *  - Shu Telegram ID bilan foydalanuvchi bor bo'lsa — hech narsa o'zgartirmaydi (xato).
 *  - Faol superadmin allaqachon bor bo'lsa — faqat --additional bilan qo'shimcha superadmin yaratadi.
 *  - Muvaffaqiyatdan keyin bazaga production belgisini yozadi (schema_migrations 'mode/production'): bu bazada demo
 *    rejimi (imzosiz kirish) endi ishga tushmaydi (TASK-024, SEC-R23-01).
 *  - DEMO bazani rad etadi (findDemoData: seed qo'llangan / seed foydalanuvchilari): demo bazadagi har bir foydalanuvchi
 *    imzosiz kira oladi, shuning uchun haqiqiy superadmin u yerda yaratilmaydi (TASK-026, SEC-R24-01). Hech narsa
 *    yozilmaydi (na foydalanuvchi, na production belgisi). Production uchun alohida baza ishlating.
 *  - Demo seed Telegram ID oralig'idagi (SEED_TELEGRAM_ID_RANGE) ID'ni rad etadi: bunday foydalanuvchi bazani "demo"
 *    deb belgilaydi va keyingi `npm start` ishga tushmaydi (SEC-R24-01, B9).
 */
const path = require('path');
const { markProduction, findDemoData, SEED_TELEGRAM_ID_RANGE } = require('../src/db/demoData');

const ACTION = 'user.superadmin.create';
const SOURCE = 'scripts/create-superadmin.js';

function parseArgs(argv) {
  const out = { additional: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--additional') out.additional = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (['--telegram-id', '--name', '--username'].includes(a)) {
      const key = { '--telegram-id': 'telegramId', '--name': 'fullName', '--username': 'username' }[a];
      out[key] = argv[++i];
    } else throw new Error(`Noma'lum argument: ${a}`);
  }
  return out;
}

/**
 * @param db { query(sql, params) } — localDb.openDatabase() natijasi yoki pg.Pool
 * @returns {Promise<{ userId: string }>}
 */
async function createSuperadmin(db, { telegramId, fullName, username, additional = false, operator } = {}) {
  const id = String(telegramId || '').trim();
  if (!/^[1-9]\d{4,14}$/.test(id) || id === '123456789') {
    throw new Error('--telegram-id haqiqiy raqamli Telegram ID bo\'lishi kerak (@userinfobot), namunaviy 123456789 emas');
  }
  if (Number(id) >= SEED_TELEGRAM_ID_RANGE.min && Number(id) <= SEED_TELEGRAM_ID_RANGE.max) {
    throw new Error(
      `--telegram-id ${id} demo seed uchun ajratilgan oraliqda (${SEED_TELEGRAM_ID_RANGE.min}–${SEED_TELEGRAM_ID_RANGE.max}): ` +
      "bunday foydalanuvchi bazani demo deb belgilaydi va production server ishga tushmaydi. Haqiqiy Telegram ID ni kiriting.\n" +
      `   Telegram ID range ${SEED_TELEGRAM_ID_RANGE.min}-${SEED_TELEGRAM_ID_RANGE.max} is reserved for demo seed data; ` +
      'use the real Telegram ID. Nothing was changed.');
  }
  const name = String(fullName || '').trim();
  if (!name) throw new Error('--name kerak (superadmin ismi)');
  const uname = username ? String(username).trim().replace(/^@/, '') : null;

  const { rows: tables } = await db.query(
    "SELECT to_regclass('public.users') IS NOT NULL AS users, to_regclass('public.audit_logs') IS NOT NULL AS audit", []);
  if (!tables[0].users || !tables[0].audit) {
    throw new Error('users/audit_logs jadvallari topilmadi: avval serverni bir marta ishga tushiring (npm start), keyin qayta urinib ko\'ring');
  }

  // Demo bazada haqiqiy superadmin yaratilmaydi: demo server uni imzosiz login bilan ochib qo'yadi (SEC-R24-01)
  const demo = await findDemoData(db);
  if (demo.length) {
    throw new Error([
      "bu DEMO baza — haqiqiy superadmin bu yerda yaratilmaydi (SEC-R24-01). Hech narsa o'zgartirilmadi:",
      ...demo.map((f) => `   - ${f}`),
      "   Demo bazadagi har bir foydalanuvchi imzosiz (Telegram imzosisiz) kira oladi. Production uchun ALOHIDA baza ishlating:",
      "   - o'rnatilgan baza: boshqa KARVANDOR_DATA_DIR (masalan ./data), avval npm start, so'ng shu skript",
      "   - Postgres/Docker: production DATABASE_URL (demo'dan alohida baza/volume)",
      '   This is a DEMO database (demo seed data found); a real superadmin is not created here. Nothing was changed.',
      '   Use a separate production database (another KARVANDOR_DATA_DIR or production DATABASE_URL).',
    ].join('\n'));
  }

  const { rows: existing } = await db.query('SELECT id, role, is_active FROM users WHERE telegram_id = $1::bigint', [id]);
  if (existing.length) {
    const u = existing[0];
    throw new Error(`Bu Telegram ID bilan foydalanuvchi allaqachon bor (rol: ${u.role}, faol: ${u.is_active !== false}). Hech narsa o'zgartirilmadi`);
  }
  const { rows: admins } = await db.query("SELECT count(*)::int AS n FROM users WHERE role = 'superadmin' AND is_active IS NOT FALSE", []);
  if (admins[0].n > 0 && !additional) {
    throw new Error(`Faol superadmin allaqachon bor (${admins[0].n} ta). Qo'shimcha superadmin uchun --additional qo'shing`);
  }

  // Bitta buyruq: user + audit birga yoziladi yoki ikkalasi ham yozilmaydi.
  // ON CONFLICT: parallel ishga tushirilsa ham bitta qator (telegram_id UNIQUE).
  const { rows } = await db.query(
    `WITH ins AS (
       INSERT INTO users (telegram_id, telegram_username, full_name, role, company_id, is_active, is_verified)
       VALUES ($1::bigint, $2, $3, 'superadmin', NULL, true, true)
       ON CONFLICT (telegram_id) DO NOTHING
       RETURNING id
     ), aud AS (
       INSERT INTO audit_logs (company_id, actor_id, actor_role, action, entity, entity_id, data)
       SELECT NULL, NULL, 'operator', $4, 'user', ins.id,
              jsonb_build_object('telegram_id', $1::text, 'source', $5::text, 'operator', $6::text, 'additional', $7::boolean)
       FROM ins
       RETURNING id
     )
     SELECT (SELECT id FROM ins) AS user_id, (SELECT id FROM aud) AS audit_id`,
    [id, uname, name, ACTION, SOURCE, operator || null, admins[0].n > 0]);
  if (!rows[0] || !rows[0].user_id) throw new Error('Superadmin yaratilmadi (shu ID parallel ravishda qo\'shilgan bo\'lishi mumkin)');
  // Haqiqiy superadmin bor baza — production: demo rejimi uni rad etsin (TASK-024, SEC-R23-01)
  await markProduction(db);
  return { userId: rows[0].user_id, auditId: rows[0].audit_id };
}

async function main() {
  let args;
  try { args = parseArgs(process.argv.slice(2)); } catch (e) { console.error(`❌ ${e.message}`); process.exit(2); }
  if (args.help || !args.telegramId) {
    console.log('Foydalanish: node backend/scripts/create-superadmin.js --telegram-id <ID> --name "<Ism>" [--username <login>] [--additional]');
    process.exit(args.help ? 0 : 2);
  }
  const REPO = path.join(__dirname, '../..');
  require('dotenv').config({ path: path.join(REPO, '.env') });
  const { openDatabase } = require('../src/db/localDb');
  const dataDir = path.resolve(process.env.KARVANDOR_DATA_DIR || path.join(REPO, 'data'));
  // PGlite: server shu papkani ochib turgan bo'lsa, bu jarayon yozgan qator server to'xtaganda yo'qoladi —
  // shuning uchun qulf olinmasa rad etamiz (xato matni qanday to'xtatishni aytadi). Postgres'da qulf kerak emas.
  if (!process.env.DATABASE_URL) {
    const { acquirePgliteLock } = require('../src/db/pgliteLock');
    acquirePgliteLock({ dataDir, role: 'create-superadmin' });
  }
  const db = await openDatabase({ dataDir });
  try {
    const os = require('os');
    let operator = null;
    try { operator = os.userInfo().username; } catch { /* ixtiyoriy */ }
    const r = await createSuperadmin(db, { ...args, operator });
    console.log(`✅ Superadmin yaratildi (users.id=${r.userId}), audit_logs ga yozildi (id=${r.auditId}).`);
    console.log('   Endi u superadmin boti (SUPERADMIN_BOT_TOKEN) yoki admin bot orqali Telegram imzosi bilan kira oladi.');
  } finally {
    await db.end().catch(() => {});
  }
}

if (require.main === module) {
  main().catch((e) => { console.error(`❌ ${e.message}`); process.exit(1); });
}

module.exports = { createSuperadmin, parseArgs };
