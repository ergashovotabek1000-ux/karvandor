/**
 * Baza darajasidagi xavfsizlik: barcha migratsiyalardan keyin sd_* funksiyalari
 * anon/authenticated uchun yopiq, RLS yoqilgan, tarix jadvallari append-only.
 * (scripts/check-env.js ham shu tekshiruvlardan foydalanadi.) TEST_DATABASE_URL kerak.
 */
const test = require('node:test');
const assert = require('node:assert');
const { createTestDatabase } = require('./helpers/pgDatabase');
const { runDbChecks } = require('../scripts/dbChecks');

test('Baza xavfsizligi: funksiya huquqlari, RLS, append-only', { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL berilmagan' }, async (t) => {
  const db = await createTestDatabase();
  t.after(() => db.cleanup());
  const { ok, problems } = await runDbChecks(db.pool);
  assert.deepStrictEqual(problems, []);
  assert.strictEqual(ok.length, 4);

  // Tekshiruv haqiqatan xatoni topishini isbotlaymiz
  await db.pool.query('GRANT EXECUTE ON FUNCTION sd_dashboard(jsonb) TO anon');
  await db.pool.query('ALTER TABLE sd_settings DISABLE ROW LEVEL SECURITY');
  const bad = await runDbChecks(db.pool);
  assert.ok(bad.problems.some((p) => p.includes('sd_dashboard') && p.includes('anon')), bad.problems.join('\n'));
  assert.ok(bad.problems.some((p) => p.includes('RLS') && p.includes('sd_settings')));
});
