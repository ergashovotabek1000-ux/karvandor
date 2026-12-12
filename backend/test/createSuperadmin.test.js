/**
 * TASK-022 (SEC-R18-04): birinchi superadmin operator skripti bilan yaratiladi (tarmoq bootstrap'i yo'q).
 * Haqiqiy baza (PGlite yoki TEST_DATABASE_URL emas — o'rnatilgan PGlite) va haqiqiy migratsiyalar bilan.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { openDatabase, migrate } = require('../src/db/localDb');
const { createSuperadmin, parseArgs } = require('../scripts/create-superadmin');

const SCRIPT = path.join(__dirname, '../scripts/create-superadmin.js');

test('SEC-R18-04: create-superadmin skripti superadmin + audit_logs yozadi, takror va noto\'g\'ri holatlarni rad etadi', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-superadmin-'));
  let db = await openDatabase({ url: '', dataDir: dir });
  try {
    // Jadvallar yo'q → aniq xato (skript migratsiya qilmaydi)
    await assert.rejects(createSuperadmin(db, { telegramId: '987654321', fullName: 'Ali' }), /avval serverni bir marta ishga tushiring/);
    await migrate(db, { demo: false, log: () => {} });

    // Noto'g'ri ID / ism
    for (const bad of ['', 'abc', '123456789', '0123456', '12']) {
      await assert.rejects(createSuperadmin(db, { telegramId: bad, fullName: 'Ali' }), /telegram-id/, bad);
    }
    await assert.rejects(createSuperadmin(db, { telegramId: '987654321', fullName: '  ' }), /--name/);

    const r = await createSuperadmin(db, { telegramId: '987654321', fullName: 'Ali Valiyev', username: '@ali', operator: 'ops' });
    const { rows: [u] } = await db.query('SELECT * FROM users WHERE id = $1', [r.userId]);
    assert.strictEqual(u.role, 'superadmin');
    assert.strictEqual(String(u.telegram_id), '987654321');
    assert.strictEqual(u.company_id, null);
    assert.strictEqual(u.is_active, true);
    assert.strictEqual(u.telegram_username, 'ali');
    const { rows: audit } = await db.query("SELECT * FROM audit_logs WHERE action = 'user.superadmin.create'", []);
    assert.strictEqual(audit.length, 1);
    assert.strictEqual(audit[0].entity, 'user');
    assert.strictEqual(audit[0].entity_id, r.userId);
    assert.strictEqual(audit[0].actor_role, 'operator');
    assert.strictEqual(audit[0].data.telegram_id, '987654321');
    assert.strictEqual(audit[0].data.operator, 'ops');

    // Shu ID qayta → xato, hech narsa o'zgarmaydi
    await assert.rejects(createSuperadmin(db, { telegramId: '987654321', fullName: 'Boshqa' }), /allaqachon bor/);
    // Boshqa ID, lekin faol superadmin bor → --additional siz rad etiladi
    await assert.rejects(createSuperadmin(db, { telegramId: '987654322', fullName: 'Ikkinchi' }), /--additional/);
    const r2 = await createSuperadmin(db, { telegramId: '987654322', fullName: 'Ikkinchi', additional: true });
    assert.ok(r2.userId);
    const { rows: [{ n }] } = await db.query("SELECT count(*)::int AS n FROM users WHERE role = 'superadmin'", []);
    assert.strictEqual(n, 2);
    const { rows: [{ a }] } = await db.query("SELECT count(*)::int AS a FROM audit_logs WHERE action = 'user.superadmin.create'", []);
    assert.strictEqual(a, 2);
    await db.end();
    db = null;

    // CLI: .env ta'sir qilmasin (bo'sh qiymatlar), shu PGlite papkasi bilan
    const cli = (args) => spawnSync(process.execPath, [SCRIPT, ...args], {
      env: { PATH: process.env.PATH, HOME: dir, DATABASE_URL: '', KARVANDOR_DATA_DIR: dir }, encoding: 'utf8', timeout: 60000,
    });
    const dup = cli(['--telegram-id', '987654321', '--name', 'Ali']);
    assert.strictEqual(dup.status, 1, dup.stdout + dup.stderr);
    assert.match(dup.stderr, /allaqachon bor/);
    const ok = cli(['--telegram-id', '987654323', '--name', 'Uchinchi', '--additional']);
    assert.strictEqual(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /Superadmin yaratildi/);
    assert.strictEqual(cli([]).status, 2);
  } finally {
    if (db) await db.end().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SEC-R18-04: parseArgs', () => {
  assert.deepStrictEqual(parseArgs(['--telegram-id', '5', '--name', 'A', '--additional']), { additional: true, telegramId: '5', fullName: 'A' });
  assert.throws(() => parseArgs(['--role', 'x']), /Noma'lum argument/);
});
