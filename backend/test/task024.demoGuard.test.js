/**
 * TASK-024, SEC-R23-01: demo rejimi production bazani rad etadi (teskari yo'nalish: demo → production baza).
 * SEC-R23-03: findDemoData seed Telegram ID oralig'idagi (UUID'i o'zgartirilgan) foydalanuvchilarni ham topadi.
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
const {
  findDemoData, findProductionData, markProduction, SEED_USER_ID_PREFIX, SEED_TELEGRAM_ID_RANGE, PRODUCTION_MARKER,
} = require('../src/db/demoData');
const { ROOT, SEEDS } = require('../scripts/sqlFiles');

const START = path.join(__dirname, '../scripts/start.js');
const SUPERADMIN = path.join(__dirname, '../scripts/create-superadmin.js');
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-demoguard-'));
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

/** Serverni ishga tushiradi; sog'lom bo'lsa SIGTERM bilan to'xtatadi. */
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
const startSync = (env, args = []) =>
  spawnSync(process.execPath, [START, ...args], { env: { ...env, PORT: '0' }, encoding: 'utf8', timeout: 90000 });
const superadmin = (dir) => spawnSync(process.execPath, [SUPERADMIN, '--telegram-id', '555000111', '--name', 'Real Owner'],
  { env: hermetic(dir), encoding: 'utf8', timeout: 60000 });

async function withDb(dir, fn) {
  const db = await openDatabase({ url: '', dataDir: dir });
  try { return await fn(db); } finally { await db.end(); }
}
const snapshot = (dir) => withDb(dir, async (db) => ({
  users: (await db.query('SELECT id::text, telegram_id::text, role FROM users ORDER BY id', [])).rows,
  migrations: (await db.query('SELECT name FROM schema_migrations ORDER BY name', [])).rows.map((r) => r.name),
}));
const dropMarker = (db) => db.query('DELETE FROM schema_migrations WHERE name = $1', [PRODUCTION_MARKER]);

test('SEC-R23-03: seed fayllaridagi barcha foydalanuvchilar seed UUID prefiksi va Telegram ID oralig\'ida', () => {
  const users = [];
  for (const f of SEEDS) {
    const sql = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const block of sql.split(/INSERT INTO users\b/i).slice(1)) {
      const values = block.split(/ON CONFLICT|;/i)[0];
      for (const m of values.matchAll(/\(\s*'([0-9a-f-]{36})'\s*,\s*(\d+)\s*,/g)) users.push({ f, id: m[1], tg: Number(m[2]) });
    }
  }
  assert.ok(users.length >= 10, `seed foydalanuvchilari topilmadi: ${users.length}`);
  for (const u of users) {
    assert.ok(u.id.startsWith(SEED_USER_ID_PREFIX), `${u.f}: ${u.id}`);
    assert.ok(u.tg >= SEED_TELEGRAM_ID_RANGE.min && u.tg <= SEED_TELEGRAM_ID_RANGE.max, `${u.f}: telegram_id ${u.tg} oraliqdan tashqarida`);
  }
});

test('SEC-R23-03: UUID\'i o\'zgartirilgan seed foydalanuvchilari topiladi va production rad etiladi', async () => {
  const dir = tmpDir();
  try {
    await withDb(dir, async (db) => {
      await migrate(db, { demo: false, log: () => {} });
      // Seed qo'lda, foydalanuvchi UUID'lari o'zgartirilgan, schema_migrations da seed/% yo'q (2.1-jadval, C holati)
      for (const f of SEEDS) {
        await db.exec(fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/aaaaaaaa-0000-0000-0000-/g, 'cccccccc-1234-4000-8000-'));
      }
      const found = await findDemoData(db);
      assert.strictEqual(found.length, 1, JSON.stringify(found));
      assert.match(found[0], /demo seed Telegram ID oralig'ida \(900000000–900000999\)/);
    });
    const prod = startSync({ ...hermetic(dir), ...prodEnv() });
    assert.strictEqual(prod.status, 1, prod.stdout + prod.stderr);
    assert.match(prod.stderr, /production rejimi DEMO ma'lumotli bazada ishga tushmaydi \(SEC-R22-01\)/);
    assert.match(prod.stderr, /Telegram ID oralig'ida/);
    assert.doesNotMatch(prod.stdout, /ishga tushdi/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SEC-R23-01: jonli qayta ishlab chiqarish (production → create-superadmin → demo) 3-qadamda to\'xtaydi', async () => {
  const dir = tmpDir();
  try {
    // 1. Production, toza baza — ishga tushadi va production belgisini yozadi
    const prod = await runServer({ ...hermetic(dir), ...prodEnv() });
    assert.ok(prod.up, `production ishga tushmadi:\n${prod.out}`);
    assert.ok((await snapshot(dir)).migrations.includes(PRODUCTION_MARKER), 'production belgisi yozilsin');

    // 2. Haqiqiy superadmin
    const sa = superadmin(dir);
    assert.strictEqual(sa.status, 0, sa.stdout + sa.stderr);
    const before = await snapshot(dir);

    // 3. Demo (KARVANDOR_MODE=demo va --demo) — rad etadi: exit 1, seed qo'llanmaydi, users o'zgarmaydi
    for (const [env, args] of [[{ KARVANDOR_MODE: 'demo' }, []], [{}, ['--demo']]]) {
      const demo = startSync({ ...hermetic(dir), ...env }, args);
      assert.strictEqual(demo.status, 1, demo.stdout + demo.stderr);
      assert.match(demo.stderr, /demo rejimi PRODUCTION bazada ishga tushmaydi \(SEC-R23-01\)/);
      assert.match(demo.stderr, /production belgisi/);
      assert.match(demo.stderr, /KARVANDOR_DATA_DIR/);
      assert.match(demo.stderr, /docker compose -p karvandor-demo/);
      assert.match(demo.stderr, /Demo mode refuses a production database/);
      assert.doesNotMatch(demo.stdout, /seed\//);
      assert.doesNotMatch(demo.stdout, /ishga tushdi/);
      assert.strictEqual(fs.existsSync(path.join(dir, 'pglite.lock')), false, 'rad etilganda qulf qolmasin');
    }
    const after = await snapshot(dir);
    assert.deepStrictEqual(after.users, before.users, 'users jadvali o\'zgarmasin');
    assert.deepStrictEqual(after.migrations, before.migrations, 'seed qo\'llanmasin');
    assert.ok(!after.migrations.some((m) => m.startsWith('seed/')));

    // Production esa shu bazada ishlashda davom etadi (belgi idempotent)
    const again = await runServer({ ...hermetic(dir), ...prodEnv() });
    assert.ok(again.up, `production qayta ishga tushmadi:\n${again.out}`);
    assert.deepStrictEqual(await snapshot(dir), before);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SEC-R23-01: production server ishlatilmagan, lekin create-superadmin bilan haqiqiy superadmin bor baza — demo rad etadi', async () => {
  const dir = tmpDir();
  try {
    // Migratsiyalar boshqa yo'l bilan qo'llangan, production belgisi yo'q
    await withDb(dir, (db) => migrate(db, { demo: false, log: () => {} }));
    assert.ok(!(await snapshot(dir)).migrations.includes(PRODUCTION_MARKER));

    const sa = superadmin(dir);
    assert.strictEqual(sa.status, 0, sa.stdout + sa.stderr);
    const before = await snapshot(dir);
    assert.ok(before.migrations.includes(PRODUCTION_MARKER), 'create-superadmin production belgisini yozsin');

    const demo = startSync({ ...hermetic(dir), KARVANDOR_MODE: 'demo' });
    assert.strictEqual(demo.status, 1, demo.stdout + demo.stderr);
    assert.match(demo.stderr, /SEC-R23-01/);
    assert.match(demo.stderr, /1 ta haqiqiy \(demo seed'dan tashqari\) foydalanuvchi/);
    assert.deepStrictEqual(await snapshot(dir), before, 'hech narsa yozilmasin');

    // Belgisiz ham (masalan belgidan oldingi kod bilan yaratilgan production): haqiqiy foydalanuvchi yetarli
    await withDb(dir, async (db) => {
      await dropMarker(db);
      assert.deepStrictEqual(await findProductionData(db), ["1 ta haqiqiy (demo seed'dan tashqari) foydalanuvchi"]);
      // migrate({ demo: true }) ham (start.js'dan tashqari chaqiruvchilar uchun) rad etadi va hech narsa yozmaydi
      await assert.rejects(migrate(db, { demo: true, log: () => {} }),
        (e) => e.code === 'PRODUCTION_DATABASE' && /SEC-R23-01/.test(e.message));
      const { rows } = await db.query("SELECT count(*)::int AS n FROM schema_migrations WHERE name LIKE 'seed/%'", []);
      assert.strictEqual(rows[0].n, 0);
    });
    const demo2 = startSync({ ...hermetic(dir), KARVANDOR_MODE: 'demo' });
    assert.strictEqual(demo2.status, 1, demo2.stdout + demo2.stderr);
    assert.doesNotMatch(demo2.stderr, /production belgisi/);
    assert.match(demo2.stderr, /haqiqiy \(demo seed'dan tashqari\) foydalanuvchi/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SEC-R23-01: toza baza — demo ishlaydi; demo baza — demo qayta ishga tushadi (UI\'da qo\'shilgan xodim bilan ham); production rad etiladi', async () => {
  const dir = tmpDir();
  try {
    const first = await runServer({ ...hermetic(dir), KARVANDOR_MODE: 'demo' });
    assert.ok(first.up, `toza bazada demo ishga tushmadi:\n${first.out}`);
    assert.match(first.out, /seed\/marketplace_demo\.sql/);
    assert.ok(!(await snapshot(dir)).migrations.includes(PRODUCTION_MARKER), 'demo production belgisini yozmasin');

    // Demo paytida admin panel orqali qo'shilgan xodim (tasodifiy UUID, oddiy telegram_id) — baza hali ham demo
    await withDb(dir, async (db) => {
      await db.query("INSERT INTO users (telegram_id, full_name, role, company_id) VALUES (998901234567, 'Demo xodim', 'driver', '11111111-0000-0000-0000-000000000001')", []);
      assert.deepStrictEqual(await findProductionData(db), []);
    });

    const second = await runServer({ ...hermetic(dir), KARVANDOR_MODE: 'demo' });
    assert.ok(second.up, `demo bazada demo qayta ishga tushmadi:\n${second.out}`);
    assert.doesNotMatch(second.out, /SEC-R23-01/);

    // TASK-023 xatti-harakati saqlangan: demo bazada production rad etiladi va belgi yozmaydi
    const prod = startSync({ ...hermetic(dir), ...prodEnv() });
    assert.strictEqual(prod.status, 1, prod.stdout + prod.stderr);
    assert.match(prod.stderr, /SEC-R22-01/);
    assert.ok(!(await snapshot(dir)).migrations.includes(PRODUCTION_MARKER), 'rad etilgan production belgi yozmasin');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('markProduction idempotent; schema_migrations yo\'q bazada hech narsa qilmaydi; seed oralig\'i va haqiqiy foydalanuvchi', async () => {
  const dir = tmpDir();
  try {
    await withDb(dir, async (db) => {
      assert.deepStrictEqual(await findProductionData(db), []);
      assert.strictEqual(await markProduction(db), false);
      await migrate(db, { demo: false, log: () => {} });
      assert.deepStrictEqual(await findProductionData(db), []);
      assert.strictEqual(await markProduction(db), true);
      assert.strictEqual(await markProduction(db), true);
      const { rows } = await db.query('SELECT count(*)::int AS n FROM schema_migrations WHERE name = $1', [PRODUCTION_MARKER]);
      assert.strictEqual(rows[0].n, 1);
      // Belgi migrate() ga xalaqit bermaydi (noma'lum nom e'tiborsiz)
      assert.deepStrictEqual(await migrate(db, { demo: false, log: () => {} }), []);
      await dropMarker(db);
      // Seed oralig'idagi telegram_id, lekin tasodifiy UUID — haqiqiy hisoblanmaydi (UUID'i o'zgartirilgan seed);
      // oraliqdan tashqari — haqiqiy
      await db.query("INSERT INTO users (telegram_id, full_name, role) VALUES (900000500, 'Seed oralig''i', 'dispatcher')", []);
      assert.deepStrictEqual(await findProductionData(db), []);
      await db.query("INSERT INTO users (telegram_id, full_name, role) VALUES (555000222, 'Haqiqiy', 'dispatcher')", []);
      assert.strictEqual((await findProductionData(db)).length, 1);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
