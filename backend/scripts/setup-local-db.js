/**
 * Bo'sh lokal Postgres bazasiga migratsiyalar va Smart Distribution demo seed'ini yuklaydi.
 *   DATABASE_URL=postgres://postgres@localhost:5432/karvandor npm run db:setup-local -w backend
 * Supabase'da esa migratsiyalar odatdagidek (SQL editor yoki `supabase db push`) qo'llanadi,
 * so'ng supabase/seed/smart_distribution_demo.sql ishga tushiriladi.
 */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { ROOT, SQL_FILES } = require('./sqlFiles');

(async () => {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL kerak');
    process.exit(1);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const { rows } = await pool.query("SELECT to_regclass('public.companies') AS t");
  if (rows[0].t) {
    console.error("Bazada jadvallar allaqachon bor. Bo'sh baza bering.");
    process.exit(1);
  }
  for (const f of SQL_FILES) {
    console.log(`→ ${f}`);
    await pool.query(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  }
  await pool.end();
  console.log('✅ Tayyor');
})().catch((e) => { console.error(e.message); process.exit(1); });
