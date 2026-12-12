/**
 * TASK-023, SEC-R22-03: scripts/dev-pg-server.js
 *  - KARVANDOR_MODE=demo aniq berilmasa ishga tushmaydi (standart qiymat yo'q);
 *  - SD_DEMO_TOOLS standart yoqilmaydi;
 *  - standart 127.0.0.1 da tinglaydi (HOST bilan o'zgartirish mumkin);
 *  - 500 javobida ichki xato matni qaytarilmaydi (server logiga yoziladi).
 * Haqiqiy Postgres shart emas: DATABASE_URL yopiq portga ishora qiladi (pg.Pool ulanishni so'rovda ochadi).
 */
const test = require('node:test');
const assert = require('node:assert');
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const net = require('net');
const path = require('path');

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
  const child = spawn(process.execPath, [SCRIPT], { env: { ...BASE, ...extraEnv, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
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

  await withServer({ KARVANDOR_MODE: 'demo' }, async ({ port, out }) => {
    assert.match(out(), new RegExp(`http://127\\.0\\.0\\.1:${port}`));

    // Haqiqiy imzo bilan login → baza ishlamaydi → 500, lekin ichki tafsilot mijozga chiqmaydi
    const r = await fetch(`http://127.0.0.1:${port}/api/auth/telegram`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ botType: 'admin', initData: signInitData(ADMIN_BOT_TOKEN, 900000002) }),
    });
    assert.strictEqual(r.status, 500);
    const body = await r.json();
    assert.deepStrictEqual(body, { error: 'Ichki xato' });
    // Tafsilot server logida
    await new Promise((res) => setTimeout(res, 100));
    assert.match(out(), /auth\/telegram:.*(ECONNREFUSED|connect)/);

    // SD_DEMO_TOOLS berilmagan: demo vositalari mavjud emasdek 404
    assert.strictEqual((await demoClose(port)).status, 404);
  });

  // Aniq SD_DEMO_TOOLS=true bo'lsa — yo'l mavjud (404 emas; baza yo'qligi sababli xato)
  await withServer({ KARVANDOR_MODE: 'demo', SD_DEMO_TOOLS: 'true' }, async ({ port }) => {
    assert.notStrictEqual((await demoClose(port)).status, 404);
  });

  // HOST bilan o'zgartirish mumkin
  await withServer({ KARVANDOR_MODE: 'demo', HOST: 'localhost' }, async ({ port, out }) => {
    assert.match(out(), new RegExp(`http://localhost:${port}`));
  });
});
