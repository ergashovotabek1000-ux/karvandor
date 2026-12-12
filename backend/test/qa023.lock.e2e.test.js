/**
 * QA (TASK-023, QA-022-01 qayta tekshiruv): haqiqiy server jarayoni SIGKILL bilan o'ldirilganda (elektr o'chishi,
 * OOM) PGlite qulfi diskda qoladi. Keyingi create-superadmin va `npm start` uni eskirgan deb tanib, qo'lda
 * hech narsa qilmasdan ishlashi kerak; yaratilgan superadmin server qayta ishga tushgach haqiqiy Telegram imzosi
 * bilan kira olishi kerak. (pgliteLock.test.js o'lik pid'ni sun'iy yozadi; bu yerda haqiqiy start.js jarayoni.)
 */
const test = require('node:test');
const assert = require('node:assert');
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { lockPath } = require('../src/db/pgliteLock');
const { openDatabase } = require('../src/db/localDb');

const START = path.join(__dirname, '../scripts/start.js');
const SCRIPT = path.join(__dirname, '../scripts/create-superadmin.js');
const SUPERADMIN_BOT_TOKEN = '7000000009:AAH' + 'q'.repeat(32);
const TG_ID = 444555666;

const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});

function signInitData(botToken, tgId) {
  const p = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: tgId, first_name: 'QA' }) };
  const dcs = Object.keys(p).sort().map((k) => `${k}=${p[k]}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  return new URLSearchParams({ ...p, hash: crypto.createHmac('sha256', secret).update(dcs).digest('hex') }).toString();
}

test('QA-023: SIGKILL qilingan server qulfi eskirgan deb olinadi; skript va server qo\'lda aralashuvsiz tiklanadi', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-qa023-'));
  const baseEnv = {
    PATH: process.env.PATH, HOME: dir,
    KARVANDOR_MODE: '', ALLOW_INSECURE_DEV_AUTH: '', SD_DEMO_TOOLS: '', DATABASE_URL: '', KARVANDOR_DATA_DIR: dir,
  };
  const serverEnv = (port) => ({
    ...baseEnv, KARVANDOR_MODE: 'production', JWT_SECRET: crypto.randomBytes(32).toString('hex'), SUPERADMIN_BOT_TOKEN,
    KARVANDOR_BOTS: 'off', KARVANDOR_NO_QR: '1', PORT: String(port), HOST: '127.0.0.1',
  });
  const startServer = async () => {
    const port = await freePort();
    const child = spawn(process.execPath, [START], { env: serverEnv(port), stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const deadline = Date.now() + 90000;
    let up = false;
    while (Date.now() < deadline && !up && child.exitCode === null) {
      try { up = (await fetch(`http://127.0.0.1:${port}/health`)).ok; } catch { /* hali tinglamayapti */ }
      if (!up) await new Promise((r) => setTimeout(r, 300));
    }
    return { child, port, up, out: () => out };
  };
  const kill = async (child, sig) => {
    if (child.exitCode !== null || child.signalCode) return;
    child.kill(sig);
    await new Promise((r) => (child.exitCode !== null || child.signalCode ? r() : child.once('exit', r)));
  };
  const cli = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { env: baseEnv, encoding: 'utf8', timeout: 60000 });
  const superadmins = async () => {
    const db = await openDatabase({ url: '', dataDir: dir });
    try { return (await db.query("SELECT telegram_id FROM users WHERE role = 'superadmin'", [])).rows.map((r) => String(r.telegram_id)); } finally { await db.end(); }
  };

  let srv;
  try {
    // 1. Server ishga tushadi (migratsiyalar) va SIGKILL bilan o'ldiriladi: qulf diskda qoladi
    srv = await startServer();
    assert.ok(srv.up, `server ishga tushmadi:\n${srv.out()}`);
    await kill(srv.child, 'SIGKILL');
    assert.ok(fs.existsSync(lockPath(dir)), 'SIGKILL dan keyin qulf fayli qolishi kutiladi (eskirgan qulf)');
    assert.strictEqual(JSON.parse(fs.readFileSync(lockPath(dir), 'utf8')).pid, srv.child.pid);

    // 2. Operator skripti eskirgan qulfni taniydi va ishlaydi
    const ok = cli(['--telegram-id', String(TG_ID), '--name', 'QA Superadmin']);
    assert.strictEqual(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /Superadmin yaratildi/);
    assert.strictEqual(fs.existsSync(lockPath(dir)), false, 'skript tugaganda qulf o\'chirilishi kerak');

    // 3. Yana SIGKILL: server ham eskirgan qulfni taniydi
    srv = await startServer();
    assert.ok(srv.up, `server qayta ishga tushmadi:\n${srv.out()}`);
    await kill(srv.child, 'SIGKILL');
    assert.ok(fs.existsSync(lockPath(dir)));
    srv = await startServer();
    assert.ok(srv.up, `server eskirgan qulf bilan ishga tushmadi:\n${srv.out()}`);
    assert.strictEqual(JSON.parse(fs.readFileSync(lockPath(dir), 'utf8')).pid, srv.child.pid);

    // 4. Superadmin saqlangan va haqiqiy imzo bilan kiradi; soxta imzo rad etiladi
    const login = (initData) => fetch(`http://127.0.0.1:${srv.port}/api/auth/telegram`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ botType: 'superadmin', initData }),
    });
    const good = await login(signInitData(SUPERADMIN_BOT_TOKEN, TG_ID));
    const body = await good.json();
    assert.strictEqual(good.status, 200, JSON.stringify(body));
    assert.ok(body.token, 'JWT qaytishi kerak');
    assert.strictEqual(body.user.role, 'superadmin');
    assert.strictEqual(body.user.company_id, null);
    const forged = await login(signInitData('7000000009:AAH' + 'z'.repeat(32), TG_ID));
    assert.strictEqual(forged.status, 401);

    await kill(srv.child, 'SIGTERM');
    assert.strictEqual(fs.existsSync(lockPath(dir)), false, 'SIGTERM bilan to\'xtaganda qulf o\'chirilishi kerak');
    assert.deepStrictEqual(await superadmins(), [String(TG_ID)]);
  } finally {
    if (srv) await kill(srv.child, 'SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
