/**
 * QA (TASK-024): hujjatlardagi to'liq hayot sikli HAQIQIY `npm` skriptlari orqali (task024.* testlari start.js'ni
 * to'g'ridan-to'g'ri chaqiradi; bu yerda foydalanuvchi yozadigan buyruqlar: npm run demo / npm run reset / npm start):
 *   toza papka → `npm run demo` → ishlab turganda `npm run reset` rad etadi (baza joyida) → demo to'xtaydi →
 *   demo bazada `npm start` rad etadi (TASK-023) → `npm run reset` → oldingi boot'dan qolgan qulf (pid tirik, lekin
 *   boshqa dasturga o'tgan) bilan `npm start` ishga tushadi → create-superadmin → `npm run demo` va
 *   `KARVANDOR_MODE=demo npm start` rad etadi (exit 1, hech narsa yozilmaydi, qulf qolmaydi) → production davom etadi.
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
const { PRODUCTION_MARKER } = require('../src/db/demoData');

const REPO = path.join(__dirname, '../..');
const SUPERADMIN = path.join(__dirname, '../scripts/create-superadmin.js');
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});
const exited = (c) => new Promise((r) => (c.exitCode !== null || c.signalCode ? r() : c.once('exit', r)));

test('QA-024: demo → reset (server ishlaganda rad) → production (boot\'dan oldingi qulf bilan) → superadmin → demo rad etiladi — npm skriptlari orqali', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-qa024-'));
  const env = {
    PATH: process.env.PATH, HOME: dir,
    // .env (agar bo'lsa) ta'sir qilmasin: dotenv mavjud kalitlarni qayta yozmaydi
    KARVANDOR_MODE: '', ALLOW_INSECURE_DEV_AUTH: '', SD_DEMO_TOOLS: '', DATABASE_URL: '', JWT_SECRET: '',
    KARVANDOR_DATA_DIR: dir, KARVANDOR_BOTS: 'off', KARVANDOR_NO_QR: '1', HOST: '127.0.0.1',
  };
  const prod = { JWT_SECRET: crypto.randomBytes(32).toString('hex'), ADMIN_BOT_TOKEN: '7000000001:AAH' + 'k'.repeat(32) };
  const npmSync = (args, extra = {}) =>
    spawnSync(NPM, args, { cwd: REPO, env: { ...env, PORT: '0', ...extra }, encoding: 'utf8', timeout: 90000 });
  const servers = [];
  const npmServer = async (args, extra = {}) => {
    const port = await freePort();
    // detached: npm va uning bola jarayoni (node start.js) bitta guruhda — to'xtatishda ikkalasiga signal
    const child = spawn(NPM, args, { cwd: REPO, env: { ...env, PORT: String(port), ...extra }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    servers.push(child);
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    let up = false;
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline && !up && child.exitCode === null && !child.signalCode) {
      try { up = (await fetch(`http://127.0.0.1:${port}/health`)).ok; } catch { /* hali tinglamayapti */ }
      if (!up) await new Promise((r) => setTimeout(r, 300));
    }
    const stop = async () => {
      if (child.exitCode === null && !child.signalCode) {
        try { process.kill(-child.pid, 'SIGTERM'); } catch { /* allaqachon yo'q */ }
        await exited(child);
      }
      // node start.js (guruhdagi bola) ham tugashini kutamiz: qulf bo'shashi kerak
      const until = Date.now() + 20000;
      while (Date.now() < until && fs.existsSync(lockPath(dir))) await new Promise((r) => setTimeout(r, 100));
    };
    return { child, port, up, out: () => out, stop };
  };
  const snapshot = async () => {
    const db = await openDatabase({ url: '', dataDir: dir });
    try {
      return {
        users: (await db.query('SELECT id::text, telegram_id::text, role FROM users ORDER BY id', [])).rows,
        migrations: (await db.query('SELECT name FROM schema_migrations ORDER BY name', [])).rows.map((r) => r.name),
      };
    } finally { await db.end(); }
  };
  const strayFiles = () => fs.readdirSync(dir).filter((f) => /^pglite\.lock/.test(f));
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 120000)'], { stdio: 'ignore' });

  try {
    // 1. Toza papka: `npm run demo` ishga tushadi
    const demo = await npmServer(['run', 'demo']);
    assert.ok(demo.up, `npm run demo toza papkada ishga tushmadi:\n${demo.out()}`);

    // 2. Demo ishlab turganda `npm run reset` rad etadi: hech narsa o'chmaydi, server ishlashda davom etadi
    const refused = npmSync(['run', 'reset', '--', '--yes']);
    assert.notStrictEqual(refused.status, 0, refused.stdout + refused.stderr);
    assert.match(refused.stderr, /Baza papkasi band/);
    assert.match(refused.stderr, /Baza o'chirilmadi/);
    assert.doesNotMatch(refused.stdout, /tozalandi/);
    assert.ok(fs.existsSync(path.join(dir, 'pglite', 'PG_VERSION')), 'server ishlab turganda baza o\'chmasin');
    assert.ok((await fetch(`http://127.0.0.1:${demo.port}/health`)).ok, 'demo server ishlashda davom etsin');
    await demo.stop();
    assert.deepStrictEqual(strayFiles(), [], 'demo to\'xtagach qulf/marker fayllar qolmasin');

    // 3. Demo bazada production rad etadi (TASK-023 saqlangan) va belgi yozmaydi
    const prodOnDemo = npmSync(['start'], prod);
    assert.notStrictEqual(prodOnDemo.status, 0, prodOnDemo.stdout + prodOnDemo.stderr);
    assert.match(prodOnDemo.stderr, /SEC-R22-01/);
    assert.ok(!(await snapshot()).migrations.includes(PRODUCTION_MARKER), 'rad etilgan production belgi yozmasin');

    // 4. Server to'xtagach `npm run reset` ishlaydi
    const ok = npmSync(['run', 'reset', '--', '--yes']);
    assert.strictEqual(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /Baza tozalandi/);
    assert.strictEqual(fs.existsSync(path.join(dir, 'pglite')), false);

    // 5. Elektr o'chishidan keyingi holat: qulfdagi pid hozir BOSHQA tirik dasturga tegishli, lekin qulf oldingi
    //    boot'dan — `npm start` uni eskirgan deb olishi kerak (SEC-R23-05)
    fs.writeFileSync(lockPath(dir), JSON.stringify({
      pid: sleeper.pid, host: os.hostname(), role: 'server', startedAt: '2026-01-01T00:00:00.000Z', bootId: 'oldingi-boot', bootTime: 0,
    }));
    const p1 = await npmServer(['start'], prod);
    assert.ok(p1.up, `npm start oldingi boot qulfi bilan ishga tushmadi:\n${p1.out()}`);
    assert.notStrictEqual(JSON.parse(fs.readFileSync(lockPath(dir), 'utf8')).pid, sleeper.pid, 'qulf yangi serverga o\'tsin');
    assert.strictEqual(sleeper.exitCode, null, 'begona tirik jarayonga tegilmasin');
    await p1.stop();
    assert.deepStrictEqual(strayFiles(), []);
    const afterProd = await snapshot();
    assert.ok(afterProd.migrations.includes(PRODUCTION_MARKER), 'production belgisi yozilsin');
    assert.ok(!afterProd.migrations.some((m) => m.startsWith('seed/')));

    // 6. Haqiqiy superadmin
    const sa = spawnSync(process.execPath, [SUPERADMIN, '--telegram-id', '555000777', '--name', 'QA Owner'],
      { env, encoding: 'utf8', timeout: 60000 });
    assert.strictEqual(sa.status, 0, sa.stdout + sa.stderr);
    const before = await snapshot();
    assert.deepStrictEqual(before.users.map((u) => u.telegram_id), ['555000777']);

    // 7. `npm run demo` va `KARVANDOR_MODE=demo npm start` rad etadi: hech narsa yozilmaydi, qulf qolmaydi
    for (const [args, extra] of [[['run', 'demo'], {}], [['start'], { KARVANDOR_MODE: 'demo' }]]) {
      const r = npmSync(args, extra);
      const label = `${extra.KARVANDOR_MODE ? 'KARVANDOR_MODE=demo ' : ''}npm ${args.join(' ')}`;
      assert.notStrictEqual(r.status, 0, `${label}:\n${r.stdout}${r.stderr}`);
      assert.match(r.stderr, /demo rejimi PRODUCTION bazada ishga tushmaydi \(SEC-R23-01\)/, label);
      assert.doesNotMatch(r.stdout, /ishga tushdi/, label);
      assert.doesNotMatch(r.stdout, /seed\//, label);
      assert.deepStrictEqual(strayFiles(), [], `${label}: qulf qolmasin`);
    }
    assert.deepStrictEqual(await snapshot(), before, 'demo urinishlari bazani o\'zgartirmasin');

    // 8. Production shu bazada ishlashda davom etadi
    const p2 = await npmServer(['start'], prod);
    assert.ok(p2.up, `production qayta ishga tushmadi:\n${p2.out()}`);
    await p2.stop();
    assert.deepStrictEqual(await snapshot(), before);
  } finally {
    for (const c of servers) {
      if (c.exitCode === null && !c.signalCode) { try { process.kill(-c.pid, 'SIGKILL'); } catch { /* yo'q */ } await exited(c); }
    }
    if (sleeper.exitCode === null && !sleeper.signalCode) sleeper.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
