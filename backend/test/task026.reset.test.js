/**
 * TASK-026: `npm run reset` (scripts/reset-data.js, PGlite) production bazani o'chirmaydi (db:reset-local bilan muvofiq):
 *  - production baza (belgi yoki haqiqiy foydalanuvchi) bayroqsiz → exit 1, ma'lumot joyida;
 *  - --i-understand-production bilan → o'chiriladi;
 *  - demo baza → avvalgidek tozalanadi.
 */
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openDatabase, migrate } = require('../src/db/localDb');
const { markProduction } = require('../src/db/demoData');
const { lockPath } = require('../src/db/pgliteLock');

const RESET = path.join(__dirname, '../scripts/reset-data.js');
const FLAG = '--i-understand-production';
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-reset26-'));
const hermetic = (dir) => ({
  PATH: process.env.PATH, HOME: dir,
  KARVANDOR_MODE: '', ALLOW_INSECURE_DEV_AUTH: '', SD_DEMO_TOOLS: '', DATABASE_URL: '', JWT_SECRET: '',
  KARVANDOR_DATA_DIR: dir,
});
const reset = (dir, args, input) => spawnSync(process.execPath, [RESET, ...args],
  { env: hermetic(dir), encoding: 'utf8', timeout: 60000, input });

async function withDb(dir, fn) {
  const db = await openDatabase({ url: '', dataDir: dir });
  try { return await fn(db); } finally { await db.end(); }
}
const users = (dir) => withDb(dir, async (db) => (await db.query('SELECT telegram_id::text FROM users ORDER BY 1', [])).rows.map((r) => r.telegram_id));

test('TASK-026: npm run reset production bazani bayroqsiz rad etadi (ma\'lumot joyida), bayroq bilan o\'chiradi', async () => {
  const dir = tmpDir();
  try {
    await withDb(dir, async (db) => {
      await migrate(db, { demo: false, log: () => {} });
      await db.query("INSERT INTO users (telegram_id, full_name, role, is_active, is_verified) VALUES (555000666, 'Real', 'superadmin', true, true)", []);
    });

    // Haqiqiy foydalanuvchi (belgisiz ham) — --yes bilan ham rad
    let r = reset(dir, ['--yes']);
    assert.strictEqual(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /PRODUCTION baza/);
    assert.match(r.stderr, /1 ta haqiqiy/);
    assert.match(r.stderr, /Baza o'chirilmadi/);
    assert.match(r.stderr, /--i-understand-production/);
    assert.match(r.stderr, /Nothing was deleted/);
    assert.doesNotMatch(r.stdout, /tozalandi/);
    assert.deepStrictEqual(await users(dir), ['555000666'], 'ma\'lumot joyida qolsin');
    assert.strictEqual(fs.existsSync(lockPath(dir)), false, 'qulf qolmasin');

    // Faqat production belgisi (foydalanuvchisiz) — ham rad; tasdiqlash so'ralmasdan oldin (stdin kerak emas)
    await withDb(dir, async (db) => { await db.query('DELETE FROM users', []); await markProduction(db); });
    r = reset(dir, [], '');
    assert.strictEqual(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /production belgisi/);
    assert.doesNotMatch(r.stdout, /Davom etasizmi/);
    assert.ok(fs.existsSync(path.join(dir, 'pglite', 'PG_VERSION')));

    // Bayroq bilan, lekin tasdiqlashda "yo'q" — bekor
    r = reset(dir, [FLAG], "yo'q\n");
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /DIQQAT: bu PRODUCTION baza/);
    assert.match(r.stdout, /Bekor qilindi/);
    assert.ok(fs.existsSync(path.join(dir, 'pglite', 'PG_VERSION')));

    // Bayroq + --yes — o'chiriladi
    r = reset(dir, ['--yes', FLAG]);
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Baza tozalandi/);
    assert.strictEqual(fs.existsSync(path.join(dir, 'pglite')), false);
    assert.strictEqual(fs.existsSync(lockPath(dir)), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('TASK-026: npm run reset demo bazani va bazasiz papkani avvalgidek tozalaydi; o\'qib bo\'lmaydigan baza — rad', async () => {
  const dir = tmpDir();
  try {
    await withDb(dir, (db) => migrate(db, { demo: true, log: () => {} }));
    let r = reset(dir, ['--yes']);
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Baza tozalandi/);
    assert.strictEqual(fs.existsSync(path.join(dir, 'pglite')), false);

    // Baza yo'q — xato emas
    r = reset(dir, ['--yes']);
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);

    // Interaktiv tasdiqlash (demo baza): "ha" → tozalanadi
    await withDb(dir, (db) => migrate(db, { demo: true, log: () => {} }));
    r = reset(dir, [], 'ha\n');
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Davom etasizmi/);
    assert.strictEqual(fs.existsSync(path.join(dir, 'pglite')), false);

    // Buzilgan / o'qib bo'lmaydigan baza — production emasligini tasdiqlab bo'lmaydi: rad (bayroq bilan o'chadi)
    fs.mkdirSync(path.join(dir, 'pglite'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'pglite', 'PG_VERSION'), '17');
    r = reset(dir, ['--yes']);
    assert.strictEqual(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /tekshirib bo'lmadi/);
    assert.ok(fs.existsSync(path.join(dir, 'pglite', 'PG_VERSION')));
    r = reset(dir, ['--yes', FLAG]);
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    assert.strictEqual(fs.existsSync(path.join(dir, 'pglite')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
