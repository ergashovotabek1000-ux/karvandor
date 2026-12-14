/**
 * TASK-023, SEC-R22-03: scripts/dev-pg-server.js
 *  - KARVANDOR_MODE=demo aniq berilmasa ishga tushmaydi (standart qiymat yo'q);
 *  - SD_DEMO_TOOLS standart yoqilmaydi;
 *  - standart 127.0.0.1 da tinglaydi (HOST bilan o'zgartirish mumkin);
 *  - 500 javobida ichki xato matni qaytarilmaydi (server logiga yoziladi).
 * TASK-026, SEC-R24-02: tinglashdan oldin production bazani (belgi / haqiqiy foydalanuvchi) rad etadi; bazaga
 * ulanib bo'lmasa ham ishga tushmaydi.
 * Haqiqiy Postgres shart emas: `pg.Pool` test preload'i (helpers/pgliteAsPgPool.js) orqali vaqtinchalik PGlite
 * bazasiga yo'naltiriladi — skriptning haqiqiy kirish nuqtasi va haqiqiy `findProductionData` ishlaydi.
 */
const test = require('node:test');
const assert = require('node:assert');
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openDatabase, migrate } = require('../src/db/localDb');
const { markProduction } = require('../src/db/demoData');

const PRELOAD = path.join(__dirname, 'helpers/pgliteAsPgPool.js');
const SCRIPT = path.join(__dirname, '../scripts/dev-pg-server.js');
const JWT_SECRET = crypto.randomBytes(32).toString('hex');
const ADMIN_BOT_TOKEN = '7000000001:AAH' + 'a'.repeat(32);
// Yopiq port: ulanish xatosi (ECONNREFUSED 127.0.0.1:1) — bu matn mijozga chiqmasligi kerak
const DEAD_DB = 'postgres://postgres@127.0.0.1:1/karvandor_none';
const BASE = { PATH: process.env.PATH, DATABASE_URL: DEAD_DB, JWT_SECRET, ADMIN_BOT_TOKEN };

const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});

function signInitData(botToken, tgId) {
  const p = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: tgId, first_name: 'QA' }) };
  const dcs = Object.keys(p).sort().map((k) => `${k}=${p[k]}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  return new URLSearchParams({ ...p, hash: crypto.createHmac('sha256', secret).update(dcs).digest('hex') }).toString();
}

async function withServer(extraEnv, fn) {
  const port = await freePort();
  const child = spawn(process.execPath, ['-r', PRELOAD, SCRIPT], { env: { ...BASE, ...extraEnv, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  try {
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline && !/dev server/.test(out) && child.exitCode === null) await new Promise((r) => setTimeout(r, 100));
    assert.match(out, /dev server/, `dev-pg-server ishga tushmadi:\n${out}`);
    await fn({ port, out: () => out });
  } finally {
    if (child.exitCode === null) {
      child.kill('SIGTERM');
      await new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
    }
  }
}

test('SEC-R22-03: dev-pg-server KARVANDOR_MODE=demo siz ishga tushmaydi', () => {
  for (const mode of [undefined, '', 'production', 'staging']) {
    const env = { ...BASE, PORT: '0' };
    if (mode !== undefined) env.KARVANDOR_MODE = mode;
    const r = spawnSync(process.execPath, [SCRIPT], { env, encoding: 'utf8', timeout: 15000 });
    assert.strictEqual(r.status, 1, `KARVANDOR_MODE=${mode}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /KARVANDOR_MODE=demo ni aniq bering/);
  }
  const prod = spawnSync(process.execPath, [SCRIPT], { env: { ...BASE, KARVANDOR_MODE: 'demo', NODE_ENV: 'production', PORT: '0' },
    encoding: 'utf8', timeout: 15000 });
  assert.strictEqual(prod.status, 1, prod.stdout + prod.stderr);
});

test('SEC-R22-03: 127.0.0.1 standart, umumiy 500 matni, demo vositalari standart o\'chiq', async () => {
  const token = jwt.sign({ userId: 'aaaaaaaa-0000-0000-0000-000000000002', role: 'dispatcher',
    companyId: '22222222-0000-0000-0000-000000000001' }, JWT_SECRET, { expiresIn: '5m' });
  const demoClose = (port) => fetch(`http://127.0.0.1:${port}/api/v1/distribution/demo/close`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: '{}',
  });

  // Bo'sh PGlite baza (jadvallar yo'q): production tekshiruvidan o'tadi, login so'rovi esa baza xatosi beradi
  const emptyDb = fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-devpg-empty-'));
  const DB = { TEST_PGLITE_POOL_DIR: emptyDb };
  try {
  await withServer({ KARVANDOR_MODE: 'demo', ...DB }, async ({ port, out }) => {
    assert.match(out(), new RegExp(`http://127\\.0\\.0\\.1:${port}`));

    // Haqiqiy imzo bilan login → baza xatosi → 500, lekin ichki tafsilot mijozga chiqmaydi
    const r = await fetch(`http://127.0.0.1:${port}/api/auth/telegram`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ botType: 'admin', initData: signInitData(ADMIN_BOT_TOKEN, 900000002) }),
    });
    assert.strictEqual(r.status, 500);
    const body = await r.json();
    assert.deepStrictEqual(body, { error: 'Ichki xato' });
    // Tafsilot server logida
    await new Promise((res) => setTimeout(res, 100));
    assert.match(out(), /auth\/telegram:.*(ECONNREFUSED|connect|users)/);

    // SD_DEMO_TOOLS berilmagan: demo vositalari mavjud emasdek 404
    assert.strictEqual((await demoClose(port)).status, 404);
  });

  // Aniq SD_DEMO_TOOLS=true bo'lsa — yo'l mavjud (404 emas; baza yo'qligi sababli xato)
  await withServer({ KARVANDOR_MODE: 'demo', SD_DEMO_TOOLS: 'true', ...DB }, async ({ port }) => {
    assert.notStrictEqual((await demoClose(port)).status, 404);
  });

  // HOST bilan o'zgartirish mumkin
  await withServer({ KARVANDOR_MODE: 'demo', HOST: 'localhost', ...DB }, async ({ port, out }) => {
    assert.match(out(), new RegExp(`http://localhost:${port}`));
  });
  } finally {
    fs.rmSync(emptyDb, { recursive: true, force: true });
  }
});

const runSync = (extraEnv) => spawnSync(process.execPath, ['-r', PRELOAD, SCRIPT],
  { env: { ...BASE, KARVANDOR_MODE: 'demo', PORT: '0', ...extraEnv }, encoding: 'utf8', timeout: 60000 });

test('SEC-R24-02: dev-pg-server production bazada (belgi yoki haqiqiy foydalanuvchi) ishga tushmaydi — exit 1, tinglamaydi', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-devpg-prod-'));
  try {
    const db = await openDatabase({ url: '', dataDir: dir });
    try {
      await migrate(db, { demo: false, log: () => {} });
      // Haqiqiy foydalanuvchi (seed'dan tashqari), production belgisisiz
      await db.query("INSERT INTO users (telegram_id, full_name, role, is_active, is_verified) VALUES (555000333, 'Real', 'superadmin', true, true)", []);
    } finally { await db.end(); }
    let r = runSync({ TEST_PGLITE_POOL_DIR: dir, ALLOW_INSECURE_DEV_AUTH: 'true' });
    assert.strictEqual(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /demo rejimi PRODUCTION bazada ishga tushmaydi/);
    assert.match(r.stderr, /1 ta haqiqiy/);
    assert.doesNotMatch(r.stdout, /dev server/);

    // Faqat production belgisi (foydalanuvchilar o'chirilgan) — baribir rad
    const db2 = await openDatabase({ url: '', dataDir: dir });
    try { await db2.query('DELETE FROM users', []); await markProduction(db2); } finally { await db2.end(); }
    r = runSync({ TEST_PGLITE_POOL_DIR: dir });
    assert.strictEqual(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /production belgisi/);
    assert.doesNotMatch(r.stdout, /dev server/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SEC-R24-02: bazaga ulanib bo\'lmasa dev-pg-server ishga tushmaydi (tekshirilmagan bazada imzosiz login yo\'q)', () => {
  const r = spawnSync(process.execPath, [SCRIPT], { env: { ...BASE, KARVANDOR_MODE: 'demo', PORT: '0' }, encoding: 'utf8', timeout: 30000 });
  assert.strictEqual(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /bazani tekshirib bo'lmadi/);
  assert.doesNotMatch(r.stderr, /karvandor_none/, 'baza manzili chiqarilmasin');
  assert.doesNotMatch(r.stdout, /dev server/);
});

test('SEC-R24-02: demo bazada (seed qo\'llangan) dev-pg-server ishga tushadi', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-devpg-demo-'));
  try {
    const db = await openDatabase({ url: '', dataDir: dir });
    try { await migrate(db, { demo: true, log: () => {} }); } finally { await db.end(); }
    await withServer({ KARVANDOR_MODE: 'demo', TEST_PGLITE_POOL_DIR: dir }, async ({ out }) => {
      assert.match(out(), /dev server/);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
