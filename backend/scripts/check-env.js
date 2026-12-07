/**
 * Deploy / namoyish oldidan sozlamalarni tekshirish.
 *   npm run check:env -w backend                 # .env (muhit o'zgaruvchilari)
 *   DATABASE_URL=... npm run check:env -w backend  # + baza: migratsiyalar, RLS, funksiya huquqlari
 *
 * Supabase uchun DATABASE_URL — Supabase Dashboard > Project Settings > Database > Connection string.
 * Qo'shimcha: SUPABASE_URL + SUPABASE_ANON_KEY berilsa, anon kalit bilan sd_dashboard chaqirib
 * ko'riladi — rad etilishi kerak (funksiyalar faqat backend orqali).
 * Chiqish kodi: 0 — muammo yo'q, 1 — muammo bor.
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const { checkEnv } = require('../src/lib/env');

(async () => {
  let failed = false;
  const { errors, warnings } = checkEnv();
  console.log(`NODE_ENV=${process.env.NODE_ENV || '(berilmagan)'}`);
  errors.forEach((e) => { failed = true; console.log(`❌ ${e}`); });
  warnings.forEach((w) => console.log(`⚠️  ${w}`));
  if (!errors.length) console.log('✅ Muhit o\'zgaruvchilari: xato yo\'q');

  if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 8000 });
    try {
      const { runDbChecks } = require('./dbChecks');
      const { ok, problems } = await runDbChecks(pool);
      ok.forEach((x) => console.log(`✅ ${x}`));
      problems.forEach((x) => { failed = true; console.log(`❌ ${x}`); });
    } catch (e) {
      failed = true;
      console.log(`❌ Bazaga ulanib bo'lmadi: ${e.message}`);
    } finally {
      await pool.end().catch(() => {});
    }
  } else {
    console.log('ℹ️  DATABASE_URL berilmagan: baza tekshiruvlari o\'tkazib yuborildi');
  }

  if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY && /^https:/.test(process.env.SUPABASE_URL)) {
    try {
      const res = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/sd_dashboard`, {
        method: 'POST',
        headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: `Bearer ${process.env.SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_ctx: {} }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) { failed = true; console.log('❌ Anon kalit bilan sd_dashboard chaqirildi — funksiyalar ochiq!'); }
      else console.log(`✅ Anon kalit bilan sd_* funksiyalarni chaqirib bo'lmaydi (HTTP ${res.status})`);
    } catch (e) {
      failed = true;
      console.log(`❌ Supabase'ga ulanib bo'lmadi: ${e.message}`);
    }
  }
  process.exit(failed ? 1 : 0);
})();
