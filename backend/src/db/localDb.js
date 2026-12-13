/**
 * Lokal/server bazasi: Supabase'siz ishga tushirish uchun.
 *
 *  - DATABASE_URL berilsa: oddiy Postgres (server, Docker).
 *  - Berilmasa: o'rnatilgan PGlite (Postgres'ning WebAssembly versiyasi) — hech narsa o'rnatish shart emas,
 *    ma'lumotlar diskda saqlanadi (standart: <loyiha>/data/pglite).
 *
 * Ikkala holatda ham { query(sql, params) } interfeysi (pg.Pool bilan bir xil) qaytariladi
 * va migratsiyalar avtomatik qo'llanadi (schema_migrations jadvali orqali).
 */
const fs = require('fs');
const path = require('path');
const { ROOT, MIGRATIONS, SEEDS } = require('../../scripts/sqlFiles');

async function openPglite(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const { PGlite } = await import('@electric-sql/pglite');
  const { uuid_ossp } = await import('@electric-sql/pglite/contrib/uuid_ossp');
  const db = await PGlite.create(dir, { extensions: { uuid_ossp } });
  return {
    kind: 'pglite',
    // Parametrsiz so'rovlar (SQL fayllar) bir nechta buyruqdan iborat bo'lishi mumkin
    async query(sql, params) {
      if (params && params.length) return db.query(sql, params);
      const results = await db.exec(sql);
      return results[results.length - 1] || { rows: [] };
    },
    async exec(sql) { await db.exec(sql); },
    async end() { await db.close(); },
  };
}

function openPostgres(url) {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: url });
  return {
    kind: 'postgres',
    query: (sql, params) => pool.query(sql, params),
    async exec(sql) {
      const c = await pool.connect();
      try { await c.query(sql); } finally { c.release(); }
    },
    end: () => pool.end(),
  };
}

/**
 * Qo'llanmagan migratsiyalarni (va demo rejimida demo seed'larni) tartib bilan qo'llaydi.
 * demo: true production bazada (belgi yoki haqiqiy foydalanuvchi) hech narsa yozmasdan Error tashlaydi.
 * Har bir fayl alohida tranzaksiyada. Eski usulda (setup-local-db) yaratilgan bazada
 * 001–007 va Smart Distribution seed qo'llangan deb belgilanadi.
 */
async function migrate(db, { demo, log = console.log } = {}) {
  // Demo seed production bazaga hech qachon yozilmasin (TASK-024, SEC-R23-01) — har qanday chaqiruvchi uchun
  if (demo) await require('./demoData').assertDemoAllowed(db);
  await db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  let applied = new Set((await db.query('SELECT name FROM schema_migrations', [])).rows.map((r) => r.name));
  if (applied.size === 0) {
    const { rows } = await db.query("SELECT to_regclass('public.companies') IS NOT NULL AS legacy", []);
    if (rows[0].legacy) {
      const legacy = MIGRATIONS.filter((f) => /\/00[1-7]_/.test(f)).concat('seed/smart_distribution_demo.sql');
      if (await hasRow(db, "SELECT 1 FROM pg_proc WHERE proname = 'mp_shop_home'")) legacy.push(...MIGRATIONS.filter((f) => /\/00[89]_/.test(f)));
      for (const f of legacy) await db.query('INSERT INTO schema_migrations(name) VALUES ($1) ON CONFLICT DO NOTHING', [f]);
      applied = new Set(legacy);
      log(`ℹ️  Mavjud baza topildi: ${legacy.length} ta fayl qo'llangan deb belgilandi`);
    } else {
      // Supabase shim (auth.role(), anon/authenticated/service_role rollari) — faqat Supabase bo'lmagan bazada
      await db.exec(fs.readFileSync(path.join(ROOT, 'tests/bootstrap.sql'), 'utf8'));
    }
  }
  const todo = [...MIGRATIONS, ...(demo ? SEEDS : [])].filter((f) => !applied.has(f));
  for (const f of todo) {
    const sql = fs.readFileSync(path.join(ROOT, f), 'utf8');
    log(`→ ${f}`);
    await db.exec(`BEGIN;\n${sql}\n;INSERT INTO schema_migrations(name) VALUES ('${f.replace(/'/g, "''")}');\nCOMMIT;`)
      .catch(async (e) => { await db.exec('ROLLBACK').catch(() => {}); throw new Error(`${f}: ${e.message}`); });
  }
  return todo;
}

async function hasRow(db, sql) {
  return (await db.query(sql, [])).rows.length > 0;
}

async function openDatabase({ url = process.env.DATABASE_URL, dataDir } = {}) {
  return url ? openPostgres(url) : openPglite(path.join(dataDir, 'pglite'));
}

module.exports = { openDatabase, migrate };
