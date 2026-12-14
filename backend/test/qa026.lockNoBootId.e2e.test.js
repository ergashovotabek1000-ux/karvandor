/**
 * QA-026 regressiya (TASK-026, SEC-R24-02 / SEC-R24-03) — haqiqiy jarayonlar bilan:
 *  1. boot_id YO'Q tizim (macOS/Windows simulyatsiyasi, preload orqali): ishlab turgan production server qulfini
 *     devor soati ±10 daqiqa siljigan boshqa jarayon (npm run reset, create-superadmin) OLMAYDI — exit 1, ma'lumot joyida.
 *     uptime qayta boshlangan (reboot simulyatsiyasi) jarayon esa tirik pid'li qulfni eskirgan deb OLADI.
 *  2. dev-pg-server bazaga ulana olmasa yoki URL buzuq bo'lsa — DATABASE_URL dagi parol/foydalanuvchi/baza nomi
 *     konsolga chiqmaydi (exit 1, tinglamaydi).
 * Preload faqat shu test ichida vaqtinchalik faylga yoziladi; product kodi o'zgartirilmaydi.
 */
const test = require('node:test');
const assert = require('node:assert');
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { openDatabase } = require('../src/db/localDb');

const START = path.join(__dirname, '../scripts/start.js');
const RESET = path.join(__dirname, '../scripts/reset-data.js');
const SUPERADMIN = path.join(__dirname, '../scripts/create-superadmin.js');
const DEVPG = path.join(__dirname, '../scripts/dev-pg-server.js');

const tmpDir = (p) => fs.mkdtempSync(path.join(os.tmpdir(), `karvandor-qa026-${p}-`));
const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});
const hermetic = (dir, extra = {}) => ({
  PATH: process.env.PATH, HOME: dir,
  KARVANDOR_MODE: '', ALLOW_INSECURE_DEV_AUTH: '', SD_DEMO_TOOLS: '', DATABASE_URL: '', JWT_SECRET: '',
  KARVANDOR_DATA_DIR: dir, KARVANDOR_BOTS: 'off', KARVANDOR_NO_QR: '1', HOST: '127.0.0.1', ...extra,
});

/** boot_id ni yashiradi; QA_CLOCK_SHIFT_MS — Date.now siljishi; QA_UPTIME — os.uptime() qiymati (reboot). */
function writePreload(dir) {
  const file = path.join(dir, 'no-boot-id.js');
  fs.writeFileSync(file, `
const fs = require('fs'); const os = require('os');
const orig = fs.readFileSync;
fs.readFileSync = function (p, ...a) {
  if (String(p) === '/proc/sys/kernel/random/boot_id') { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e; }
  return orig.call(this, p, ...a);
};
const shift = Number(process.env.QA_CLOCK_SHIFT_MS || 0);
if (shift) { const real = Date.now; Date.now = () => real() + shift; }
if (process.env.QA_UPTIME) { const u = Number(process.env.QA_UPTIME); os.uptime = () => u; }
`);
  return file;
}

async function users(dir) {
  const db = await openDatabase({ url: '', dataDir: dir });
  try { return (await db.query('SELECT telegram_id::text AS t FROM users ORDER BY telegram_id', [])).rows.map((r) => r.t); } finally { await db.end(); }
}

test('QA-026: boot_id yo\'q — soat ±10 daqiqa siljisa ham ishlab turgan server qulfi olinmaydi; uptime qayta boshlansa olinadi', async () => {
  const dir = tmpDir('data');
  const pre = tmpDir('preload');
  const preload = writePreload(pre);
  const prod = { JWT_SECRET: crypto.randomBytes(32).toString('hex'), ADMIN_BOT_TOKEN: '7000000001:AAH' + 'a'.repeat(32) };
  const port = await freePort();
  const srv = spawn(process.execPath, ['-r', preload, START], { env: hermetic(dir, { ...prod, PORT: String(port) }), stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  srv.stdout.on('data', (d) => { out += d; });
  srv.stderr.on('data', (d) => { out += d; });
  const exited = () => new Promise((r) => (srv.exitCode !== null ? r() : srv.once('exit', r)));
  try {
    let up = false;
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline && !up && srv.exitCode === null) {
      try { up = (await fetch(`http://127.0.0.1:${port}/health`)).ok; } catch { /* hali yo'q */ }
      if (!up) await new Promise((r) => setTimeout(r, 300));
    }
    assert.ok(up, `server ishga tushmadi:\n${out}`);
    const lock = JSON.parse(fs.readFileSync(path.join(dir, 'pglite.lock'), 'utf8'));
    assert.strictEqual(lock.bootId, null, 'preload boot_id ni yashirsin');
    assert.ok(Number.isFinite(lock.uptimeAtStart));

    for (const shift of [10 * 60 * 1000, -10 * 60 * 1000]) {
      const env = hermetic(dir, { QA_CLOCK_SHIFT_MS: String(shift) });
      const r = spawnSync(process.execPath, ['-r', preload, RESET, '--yes', '--i-understand-production'], { env, encoding: 'utf8', timeout: 60000 });
      assert.strictEqual(r.status, 1, `reset shift=${shift}: ${r.stdout}${r.stderr}`);
      assert.match(r.stderr, /Baza papkasi band/);
      const c = spawnSync(process.execPath, ['-r', preload, SUPERADMIN, '--telegram-id', '555026001', '--name', 'QA'],
        { env, encoding: 'utf8', timeout: 60000 });
      assert.strictEqual(c.status, 1, `create-superadmin shift=${shift}: ${c.stdout}${c.stderr}`);
      assert.match(c.stderr, /Baza papkasi band/);
      assert.ok(fs.existsSync(path.join(dir, 'pglite', 'PG_VERSION')), 'baza joyida qolsin');
    }
  } finally {
    if (srv.exitCode === null) { srv.kill('SIGTERM'); await exited(); }
  }
  assert.deepStrictEqual(await users(dir), [], 'server ishlab turganda hech narsa yozilmasin');

  // Reboot simulyatsiyasi: qulf tirik (boshqa, qayta ishlatilgan) pid'da, lekin hozirgi uptime qulfdagidan kichik
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
  try {
    const writeLock = () => fs.writeFileSync(path.join(dir, 'pglite.lock'), JSON.stringify({
      pid: sleeper.pid, host: os.hostname(), role: 'server', startedAt: 'x', bootId: null, bootTime: 0,
      uptimeAtStart: os.uptime(), nonce: 'qa026',
    }));
    writeLock();
    const same = spawnSync(process.execPath, ['-r', preload, SUPERADMIN, '--telegram-id', '555026002', '--name', 'QA'],
      { env: hermetic(dir), encoding: 'utf8', timeout: 60000 });
    assert.strictEqual(same.status, 1, 'shu boot (uptime o\'smoqda) — tirik qulf olinmasin');
    assert.match(same.stderr, /Baza papkasi band/);

    writeLock();
    const rebooted = spawnSync(process.execPath, ['-r', preload, SUPERADMIN, '--telegram-id', '555026003', '--name', 'QA'],
      { env: hermetic(dir, { QA_UPTIME: '5' }), encoding: 'utf8', timeout: 60000 });
    assert.strictEqual(rebooted.status, 0, rebooted.stdout + rebooted.stderr);
    assert.match(rebooted.stdout, /Superadmin yaratildi/);
    assert.strictEqual(fs.existsSync(path.join(dir, 'pglite.lock')), false, 'qulf bo\'shatilsin');
  } finally {
    sleeper.kill();
  }
  assert.deepStrictEqual(await users(dir), ['555026003']);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(pre, { recursive: true, force: true });
});

test('QA-026: dev-pg-server ulanib bo\'lmaydigan / buzuq DATABASE_URL da parol va baza nomini chiqarmaydi', () => {
  const SECRET = 'QaS3cretPassw0rd';
  const base = {
    PATH: process.env.PATH, KARVANDOR_MODE: 'demo', PORT: '0',
    JWT_SECRET: crypto.randomBytes(32).toString('hex'), ADMIN_BOT_TOKEN: '7000000001:AAH' + 'a'.repeat(32),
  };
  for (const url of [
    `postgres://qa_secret_user:${SECRET}@127.0.0.1:1/qa_secret_db`, // yopiq port (ECONNREFUSED)
    `postgres://qa_secret_user:${SECRET}@127.0.0.1:notaport/qa_secret_db`, // buzuq URL
  ]) {
    const r = spawnSync(process.execPath, [DEVPG], { env: { ...base, DATABASE_URL: url }, encoding: 'utf8', timeout: 30000 });
    const all = r.stdout + r.stderr;
    assert.strictEqual(r.status, 1, all);
    assert.match(r.stderr, /bazani tekshirib bo'lmadi/);
    assert.doesNotMatch(all, new RegExp(SECRET), 'parol chiqmasin');
    assert.doesNotMatch(all, /qa_secret_user|qa_secret_db/, 'foydalanuvchi/baza nomi chiqmasin');
    assert.doesNotMatch(all, /dev server/);
  }
});
