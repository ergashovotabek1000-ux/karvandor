/**
 * TASK-023, SEC-R22-01: demo seed foydalanuvchilari (superadmin 900000099 va h.k.) production'da ishlatilmasin.
 * Production server demo ma'lumotli bazada ishga tushmaydi; toza bazada ishga tushadi.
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
const { findDemoData, demoDataMessage } = require('../src/db/demoData');
const { ROOT, SEEDS } = require('../scripts/sqlFiles');

const START = path.join(__dirname, '../scripts/start.js');
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-demodata-'));
const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});

test('findDemoData: toza baza — bo\'sh; demo seed — topiladi; qo\'lda (belgisiz) qo\'llangan seed ham topiladi', async () => {
  const dir = tmpDir();
  const db = await openDatabase({ url: '', dataDir: dir });
  try {
    assert.deepStrictEqual(await findDemoData(db), [], 'migratsiyasiz bo\'sh baza');
    await migrate(db, { demo: false, log: () => {} });
    assert.deepStrictEqual(await findDemoData(db), [], 'production migratsiyalari demo ma\'lumot emas (001 dagi kompaniyalar ham)');

    // Seed qo'lda (masalan Supabase SQL Editor'da) — schema_migrations belgisi yo'q
    for (const f of SEEDS) await db.exec(fs.readFileSync(path.join(ROOT, f), 'utf8'));
    const manual = await findDemoData(db);
    assert.strictEqual(manual.length, 1, JSON.stringify(manual));
    assert.match(manual[0], /demo foydalanuvchi .*900000099/);

    const msg = demoDataMessage(manual, { pglite: false });
    assert.match(msg, /SEC-R22-01/);
    assert.match(msg, /docker compose down -v/);
    assert.match(demoDataMessage(manual, { pglite: true }), /npm run reset/);
  } finally {
    await db.end();
    fs.rmSync(dir, { recursive: true, force: true });
  }

  const dir2 = tmpDir();
  const db2 = await openDatabase({ url: '', dataDir: dir2 });
  try {
    await migrate(db2, { demo: true, log: () => {} });
    const found = await findDemoData(db2);
    assert.strictEqual(found.length, 2, JSON.stringify(found));
    assert.match(found[0], /seed\/marketplace_demo\.sql/);
    assert.match(found[0], /seed\/smart_distribution_demo\.sql/);
  } finally {
    await db2.end();
    fs.rmSync(dir2, { recursive: true, force: true });
  }
});

test('SEC-R22-01: demo bazada production ishga tushmaydi; toza bazada ishga tushadi', async () => {
  const dir = tmpDir();
  const fresh = tmpDir();
  const hermetic = {
    PATH: process.env.PATH, HOME: dir,
    // .env (agar bo'lsa) ta'sir qilmasin: dotenv mavjud kalitlarni qayta yozmaydi
    KARVANDOR_MODE: '', ALLOW_INSECURE_DEV_AUTH: '', SD_DEMO_TOOLS: '', DATABASE_URL: '', JWT_SECRET: '',
    KARVANDOR_BOTS: 'off', KARVANDOR_NO_QR: '1', HOST: '127.0.0.1',
  };
  const prodEnv = { JWT_SECRET: crypto.randomBytes(32).toString('hex'), ADMIN_BOT_TOKEN: '7000000001:AAH' + 'a'.repeat(32) };

  async function runUntilHealthy(env) {
    const port = await freePort();
    const child = spawn(process.execPath, [START], { env: { ...hermetic, ...env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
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

  try {
    // 1. Demo (npm run demo bilan bir xil: --demo) — seed yuklanadi
    const demo = await runUntilHealthy({ KARVANDOR_DATA_DIR: dir, KARVANDOR_MODE: 'demo' });
    assert.ok(demo.up, `demo ishga tushmadi:\n${demo.out}`);
    assert.match(demo.out, /seed\/marketplace_demo\.sql/);

    // 2. Xuddi shu baza bilan production — rad etadi, superadmin 900000099 kira olmaydi
    const prod = spawnSync(process.execPath, [START], {
      env: { ...hermetic, ...prodEnv, KARVANDOR_DATA_DIR: dir, PORT: '0' }, encoding: 'utf8', timeout: 60000,
    });
    assert.strictEqual(prod.status, 1, prod.stdout + prod.stderr);
    assert.match(prod.stderr, /production rejimi DEMO ma'lumotli bazada ishga tushmaydi \(SEC-R22-01\)/);
    assert.match(prod.stderr, /demo seed qo'llangan/);
    assert.match(prod.stderr, /npm run reset/);
    assert.doesNotMatch(prod.stdout, /ishga tushdi/);
    assert.strictEqual(fs.existsSync(path.join(dir, 'pglite.lock')), false, 'rad etilganda qulf qolmasin');

    // KARVANDOR_MODE=production aniq berilsa ham xuddi shunday
    const prodExplicit = spawnSync(process.execPath, [START], {
      env: { ...hermetic, ...prodEnv, KARVANDOR_MODE: 'production', KARVANDOR_DATA_DIR: dir, PORT: '0' }, encoding: 'utf8', timeout: 60000,
    });
    assert.strictEqual(prodExplicit.status, 1, prodExplicit.stdout + prodExplicit.stderr);
    assert.match(prodExplicit.stderr, /SEC-R22-01/);

    // 3. Toza baza — production ishga tushadi
    const ok = await runUntilHealthy({ ...prodEnv, KARVANDOR_DATA_DIR: fresh });
    assert.ok(ok.up, `toza bazada production ishga tushmadi:\n${ok.out}`);
    assert.match(ok.out, /ishga tushdi \(production\)/);
    assert.doesNotMatch(ok.out, /SEC-R22-01/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(fresh, { recursive: true, force: true });
  }
});
