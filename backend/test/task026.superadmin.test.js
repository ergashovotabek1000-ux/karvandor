/**
 * TASK-026, SEC-R24-01 / QA-024-01: create-superadmin demo bazani va demo seed Telegram ID oralig'ini rad etadi.
 *  - demo baza (seed qo'llangan) → exit 1, users o'zgarmaydi, production belgisi yozilmaydi;
 *  - --telegram-id SEED_TELEGRAM_ID_RANGE ichida → exit 1 (production bazada), production keyin ham ishga tushadi.
 */
const test = require('node:test');
const assert = require('node:assert');
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { openDatabase, migrate } = require('../src/db/localDb');
const { PRODUCTION_MARKER, SEED_TELEGRAM_ID_RANGE } = require('../src/db/demoData');
const { createSuperadmin } = require('../scripts/create-superadmin');

const START = path.join(__dirname, '../scripts/start.js');
const SUPERADMIN = path.join(__dirname, '../scripts/create-superadmin.js');
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-task026-'));
const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});
const hermetic = (dir) => ({
  PATH: process.env.PATH, HOME: dir,
  // .env (agar bo'lsa) ta'sir qilmasin: dotenv mavjud kalitlarni qayta yozmaydi
  KARVANDOR_MODE: '', ALLOW_INSECURE_DEV_AUTH: '', SD_DEMO_TOOLS: '', DATABASE_URL: '', JWT_SECRET: '',
  KARVANDOR_DATA_DIR: dir, KARVANDOR_BOTS: 'off', KARVANDOR_NO_QR: '1', HOST: '127.0.0.1',
});
const prodEnv = () => ({ JWT_SECRET: crypto.randomBytes(32).toString('hex'), ADMIN_BOT_TOKEN: '7000000001:AAH' + 'a'.repeat(32) });
const cli = (dir, args) => spawnSync(process.execPath, [SUPERADMIN, ...args], { env: hermetic(dir), encoding: 'utf8', timeout: 60000 });

async function withDb(dir, fn) {
  const db = await openDatabase({ url: '', dataDir: dir });
  try { return await fn(db); } finally { await db.end(); }
}
const snapshot = (dir) => withDb(dir, async (db) => ({
  users: (await db.query('SELECT id::text, telegram_id::text, role FROM users ORDER BY id', [])).rows,
  migrations: (await db.query('SELECT name FROM schema_migrations ORDER BY name', [])).rows.map((r) => r.name),
  audit: (await db.query("SELECT count(*)::int AS n FROM audit_logs WHERE action = 'user.superadmin.create'", [])).rows[0].n,
}));

async function runServer(env) {
  const port = await freePort();
  const child = spawn(process.execPath, [START], { env: { ...env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  let up = false;
  try {
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline && !up && child.exitCode === null) {
      try { up = (await fetch(`http://127.0.0.1:${port}/health`)).ok; } catch { /* hali tinglamayapti */ }
      if (!up) await new Promise((r) => setTimeout(r, 300));
    }
  } finally {
    if (child.exitCode === null) {
      child.kill('SIGTERM');
      await new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
    }
  }
  return { up, out };
}

test('SEC-R24-01: demo bazada create-superadmin rad etadi — exit 1, users o\'zgarmaydi, production belgisi yozilmaydi', async () => {
  const dir = tmpDir();
  try {
    await withDb(dir, (db) => migrate(db, { demo: true, log: () => {} }));
    const before = await snapshot(dir);
    assert.ok(before.migrations.some((m) => m.startsWith('seed/')), 'demo seed qo\'llangan bo\'lsin');

    // Seed'da faol superadmin bor: --additional bilan ham, usiz ham rad (demo tekshiruvi birinchi)
    for (const extra of [[], ['--additional']]) {
      const r = cli(dir, ['--telegram-id', '555000444', '--name', 'Real Owner', ...extra]);
      assert.strictEqual(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stderr, /DEMO baza/);
      assert.match(r.stderr, /SEC-R24-01/);
      assert.match(r.stderr, /This is a DEMO database/);
      assert.match(r.stderr, /KARVANDOR_DATA_DIR/);
      assert.doesNotMatch(r.stdout, /Superadmin yaratildi/);
      assert.strictEqual(fs.existsSync(path.join(dir, 'pglite.lock')), false, 'qulf qolmasin');
    }
    const after = await snapshot(dir);
    assert.deepStrictEqual(after, before, 'users / schema_migrations / audit o\'zgarmasin');
    assert.ok(!after.migrations.includes(PRODUCTION_MARKER), 'production belgisi yozilmasin');

    // Funksiya darajasida ham (Postgres/Docker yo'li — qulfsiz)
    await withDb(dir, async (db) => {
      await assert.rejects(createSuperadmin(db, { telegramId: '555000445', fullName: 'X', additional: true }),
        (e) => /DEMO baza/.test(e.message) && /Nothing was changed/.test(e.message));
    });
    assert.deepStrictEqual(await snapshot(dir), before);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SEC-R24-01: seed Telegram ID oralig\'idagi --telegram-id rad etiladi (production bazada); production keyin ham ishga tushadi', async () => {
  const dir = tmpDir();
  try {
    const first = await runServer({ ...hermetic(dir), ...prodEnv() });
    assert.ok(first.up, `production ishga tushmadi:\n${first.out}`);
    const before = await snapshot(dir);
    assert.ok(before.migrations.includes(PRODUCTION_MARKER));

    const { min, max } = SEED_TELEGRAM_ID_RANGE;
    for (const id of [min, 900000500, 900000099, max]) {
      const r = cli(dir, ['--telegram-id', String(id), '--name', 'Seed Range']);
      assert.strictEqual(r.status, 1, `${id}: ${r.stdout}${r.stderr}`);
      assert.match(r.stderr, /demo seed uchun ajratilgan oraliqda/);
      assert.match(r.stderr, new RegExp(`${min}–${max}`));
      assert.match(r.stderr, /reserved for demo seed/);
      assert.doesNotMatch(r.stdout, /Superadmin yaratildi/);
    }
    assert.deepStrictEqual(await snapshot(dir), before, 'hech narsa yozilmasin');

    // Oraliq chegaralaridan tashqarida — qabul (oraliq aynan konstantadan olinadi)
    const ok = cli(dir, ['--telegram-id', String(max + 1), '--name', 'Real Owner']);
    assert.strictEqual(ok.status, 0, ok.stdout + ok.stderr);
    await withDb(dir, async (db) => {
      await assert.rejects(createSuperadmin(db, { telegramId: String(min), fullName: 'X', additional: true }), /ajratilgan oraliqda/);
    });

    const again = await runServer({ ...hermetic(dir), ...prodEnv() });
    assert.ok(again.up, `production qayta ishga tushmadi:\n${again.out}`);
    assert.doesNotMatch(again.out, /DEMO ma'lumotli bazada/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
