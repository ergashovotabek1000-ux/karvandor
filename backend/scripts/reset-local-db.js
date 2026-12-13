/**
 * Lokal demo bazasini boshlang'ich holatga qaytaradi (hackathon / namoyish oldidan).
 *   DATABASE_URL=postgres://postgres@localhost:5432/karvandor_demo npm run db:reset-local -w backend -- --yes
 *
 * Bazadagi BARCHA ma'lumot o'chadi: public va auth sxemalari qayta yaratiladi, so'ng
 * migratsiyalar va demo seed qayta yuklanadi. Production'da va --yes'siz ishlamaydi; production belgisi yoki
 * haqiqiy foydalanuvchisi bor bazani rad etadi (TASK-024, SEC-R23-01).
 */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { ROOT, SQL_FILES } = require('./sqlFiles');
const { findProductionData, productionDataMessage } = require('../src/db/demoData');

(async () => {
  if (process.env.NODE_ENV === 'production') {
    console.error("Production'da ishlatib bo'lmaydi");
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL kerak');
    process.exit(1);
  }
  if (!process.argv.includes('--yes')) {
    console.error("Bazadagi barcha ma'lumot o'chadi. Tasdiqlash uchun --yes qo'shing.");
    process.exit(1);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const host = new URL(process.env.DATABASE_URL);
  const local = ['localhost', '127.0.0.1', ''].includes(host.hostname) || host.searchParams.get('host');
  if (!local) {
    console.error("Faqat lokal bazani tiklash mumkin (host: localhost)");
    process.exit(1);
  }
  // Production bazani (belgi yoki haqiqiy foydalanuvchi) o'chirib demo seed yozmaymiz (TASK-024, SEC-R23-01)
  const found = await findProductionData(pool);
  if (found.length) {
    await pool.end();
    console.error(`❌ ${productionDataMessage(found)}`);
    process.exit(1);
  }
  await pool.query('DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS auth CASCADE; CREATE SCHEMA public;');
  for (const f of SQL_FILES) {
    console.log(`→ ${f}`);
    await pool.query(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  }
  await pool.end();
  console.log('✅ Demo baza boshlang\'ich holatga qaytarildi');
})().catch((e) => { console.error(e.message); process.exit(1); });
