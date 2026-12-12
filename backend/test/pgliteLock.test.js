/**
 * TASK-023, QA-022-01: o'rnatilgan PGlite bazasini bir vaqtda faqat bitta jarayon ochadi.
 * create-superadmin.js server ishlab turgan papkada rad etadi (yolg'on "muvaffaqiyat" va yo'qolgan qator o'rniga),
 * server to'xtagach esa ishlaydi. Ikkinchi server ham shu papkada ishga tushmaydi.
 */
const test = require('node:test');
const assert = require('node:assert');
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { acquirePgliteLock, inspectLock, lockPath } = require('../src/db/pgliteLock');
const { openDatabase } = require('../src/db/localDb');

const START = path.join(__dirname, '../scripts/start.js');
const SCRIPT = path.join(__dirname, '../scripts/create-superadmin.js');
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-lock-'));
const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});
const writeLock = (dir, owner) => fs.writeFileSync(lockPath(dir), JSON.stringify(owner));

test('pgliteLock: olish, qayta olish (o\'z jarayoni), bo\'shatish', () => {
  const dir = tmpDir();
  try {
    const a = acquirePgliteLock({ dataDir: dir, role: 'test' });
    const owner = JSON.parse(fs.readFileSync(a.file, 'utf8'));
    assert.strictEqual(owner.pid, process.pid);
    assert.strictEqual(owner.host, os.hostname());
    assert.strictEqual(owner.role, 'test');
    // O'z jarayonimizning qulfi bizni bloklamaydi
    assert.strictEqual(inspectLock(dir).held, false);
    a.release();
    assert.strictEqual(fs.existsSync(a.file), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('pgliteLock: tirik boshqa jarayon — rad; o\'lik pid — eskirgan, olinadi; boshqa host — skript rad, server oladi', async () => {
  const dir = tmpDir();
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
  try {
    // 1. Tirik jarayon (shu host)
    writeLock(dir, { pid: sleeper.pid, host: os.hostname(), role: 'server', startedAt: 'x' });
    assert.throws(() => acquirePgliteLock({ dataDir: dir, role: 'create-superadmin' }),
      (e) => e.code === 'PGLITE_LOCKED' && /Baza papkasi band/.test(e.message) && /serverni to'xtating/.test(e.message));
    assert.throws(() => acquirePgliteLock({ dataDir: dir, role: 'server', trustForeignHost: true }), /Baza papkasi band/);

    // 2. O'lik jarayon (eskirgan qulf: SIGKILL, elektr o'chishi)
    sleeper.kill('SIGKILL');
    await new Promise((r) => (sleeper.exitCode !== null || sleeper.signalCode ? r() : sleeper.once('exit', r)));
    const got = acquirePgliteLock({ dataDir: dir, role: 'create-superadmin' });
    assert.strictEqual(JSON.parse(fs.readFileSync(got.file, 'utf8')).pid, process.pid);
    got.release();

    // 3. Boshqa host (tekshirib bo'lmaydi): skript xavfsiz tomonga — rad, faylni o'chirish yo'lini aytadi
    writeLock(dir, { pid: 1, host: 'boshqa-konteyner', role: 'server', startedAt: 'x' });
    assert.throws(() => acquirePgliteLock({ dataDir: dir, role: 'create-superadmin' }),
      (e) => e.code === 'PGLITE_LOCKED' && e.message.includes(lockPath(dir)));
    // Server (qayta yaratilgan konteyner) uni eskirgan deb oladi
    const srv = acquirePgliteLock({ dataDir: dir, role: 'server', trustForeignHost: true });
    srv.release();

    // 4. Buzilgan fayl: skript rad etadi
    fs.writeFileSync(lockPath(dir), 'buzilgan');
    assert.throws(() => acquirePgliteLock({ dataDir: dir, role: 'create-superadmin' }), /o'qib bo'lmaydigan/);
  } finally {
    if (sleeper.exitCode === null && !sleeper.signalCode) sleeper.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('QA-022-01: server ishlab turganda create-superadmin rad etadi (qator yozilmaydi), to\'xtagach ishlaydi', async () => {
  const dir = tmpDir();
  const baseEnv = {
    PATH: process.env.PATH, HOME: dir,
    // .env (agar bo'lsa) ta'sir qilmasin: dotenv mavjud kalitlarni qayta yozmaydi
    KARVANDOR_MODE: '', ALLOW_INSECURE_DEV_AUTH: '', SD_DEMO_TOOLS: '', DATABASE_URL: '', KARVANDOR_DATA_DIR: dir,
  };
  const startServer = async () => {
    const port = await freePort();
    const child = spawn(process.execPath, [START], {
      env: { ...baseEnv, JWT_SECRET: crypto.randomBytes(32).toString('hex'), DRIVER_BOT_TOKEN: '7000000002:AAH' + 'm'.repeat(32),
        KARVANDOR_BOTS: 'off', KARVANDOR_NO_QR: '1', PORT: String(port), HOST: '127.0.0.1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const deadline = Date.now() + 90000;
    let up = false;
    while (Date.now() < deadline && !up && child.exitCode === null) {
      try { up = (await fetch(`http://127.0.0.1:${port}/health`)).ok; } catch { /* hali tinglamayapti */ }
      if (!up) await new Promise((r) => setTimeout(r, 300));
    }
    return { child, up, out: () => out };
  };
  const stop = async (child) => {
    if (child.exitCode !== null) return;
    child.kill('SIGTERM');
    await new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
  };
  const cli = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { env: baseEnv, encoding: 'utf8', timeout: 60000 });
  const superadmins = async () => {
    const db = await openDatabase({ url: '', dataDir: dir });
    try { return (await db.query("SELECT telegram_id FROM users WHERE role = 'superadmin'", [])).rows; } finally { await db.end(); }
  };

  let srv;
  try {
    srv = await startServer();
    assert.ok(srv.up, `server ishga tushmadi:\n${srv.out()}`);
    const lock = JSON.parse(fs.readFileSync(lockPath(dir), 'utf8'));
    assert.strictEqual(lock.pid, srv.child.pid);
    assert.strictEqual(lock.role, 'server');

    // Server ishlab turibdi: skript rad etadi, "yaratildi" demaydi
    const refused = cli(['--telegram-id', '987654321', '--name', 'QA Superadmin']);
    assert.strictEqual(refused.status, 1, refused.stdout + refused.stderr);
    assert.match(refused.stderr, /Baza papkasi band/);
    assert.match(refused.stderr, /serverni to'xtating/);
    assert.doesNotMatch(refused.stdout, /yaratildi/);

    // Ikkinchi server ham shu papkada ishga tushmaydi
    const second = spawnSync(process.execPath, [START], {
      env: { ...baseEnv, JWT_SECRET: crypto.randomBytes(32).toString('hex'), DRIVER_BOT_TOKEN: '7000000002:AAH' + 'm'.repeat(32),
        KARVANDOR_BOTS: 'off', KARVANDOR_NO_QR: '1', PORT: '0', HOST: '127.0.0.1' },
      encoding: 'utf8', timeout: 60000,
    });
    assert.strictEqual(second.status, 1, second.stdout + second.stderr);
    assert.match(second.stderr, /Baza papkasi band/);

    await stop(srv.child);
    assert.strictEqual(fs.existsSync(lockPath(dir)), false, 'server to\'xtaganda qulf o\'chirilishi kerak');
    assert.deepStrictEqual(await superadmins(), [], 'rad etilgan urinish qator yozmasligi kerak');

    // Server to'xtagan: skript ishlaydi va qator saqlanadi
    const ok = cli(['--telegram-id', '987654321', '--name', 'QA Superadmin']);
    assert.strictEqual(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /Superadmin yaratildi/);
    assert.strictEqual(fs.existsSync(lockPath(dir)), false, 'skript tugaganda qulf o\'chirilishi kerak');
    assert.deepStrictEqual((await superadmins()).map((r) => String(r.telegram_id)), ['987654321']);

    // Server qayta ishga tushadi va qator joyida
    srv = await startServer();
    assert.ok(srv.up, `server qayta ishga tushmadi:\n${srv.out()}`);
    await stop(srv.child);
    assert.deepStrictEqual((await superadmins()).map((r) => String(r.telegram_id)), ['987654321']);
  } finally {
    if (srv) await stop(srv.child);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
