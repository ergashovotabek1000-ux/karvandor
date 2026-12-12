/**
 * QA (TASK-022, SEC-R18-04): SETUP.md "Birinchi superadmin" bo'limi oxirigacha, haqiqiy `npm start` serveri
 * (scripts/start.js, production, KARVANDOR_MODE berilmagan, WEBHOOK_SECRET yo'q) va haqiqiy CLI skripti bilan:
 *  1. Eski SUPERADMIN_TELEGRAM_ID ga teng noma'lum ID haqiqiy Telegram imzosi bilan kirsa ham — token yo'q,
 *     users ga qator yozilmaydi (bootstrap olib tashlangan).
 *  2. Server to'xtatilgach: create-superadmin.js → exit 0, users + audit_logs; --additional siz ikkinchisi va
 *     namunaviy 123456789 → nol bo'lmagan exit.
 *  3. Server qayta ishga tushirilgach — yaratilgan superadmin superadmin boti imzosi bilan kira oladi (rol superadmin).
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
const SCRIPT = path.join(__dirname, '../scripts/create-superadmin.js');

const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});

/** Telegram WebApp initData'ni berilgan bot tokeni bilan haqiqiy imzolash. */
function signInitData(botToken, tgId) {
  const p = {
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: 'qa022',
    user: JSON.stringify({ id: tgId, first_name: 'QA', username: 'qa022' }),
  };
  const dcs = Object.keys(p).sort().map((k) => `${k}=${p[k]}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  return new URLSearchParams({ ...p, hash: crypto.createHmac('sha256', secret).update(dcs).digest('hex') }).toString();
}

const OLD_BOOTSTRAP_ID = 555666777;
const NEW_SUPERADMIN_ID = 987654321;

test('QA-022: SETUP "Birinchi superadmin" — bootstrap yo\'q, operator skripti, yaratilgan superadmin kira oladi', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-qa022-'));
  const SUPERADMIN_BOT_TOKEN = '7000000009:AAH' + 's'.repeat(32);
  const DRIVER_BOT_TOKEN = '7000000002:AAH' + 'm'.repeat(32);
  const baseEnv = {
    PATH: process.env.PATH, HOME: dir,
    // .env (agar bo'lsa) ta'sir qilmasin: dotenv mavjud kalitlarni qayta yozmaydi
    KARVANDOR_MODE: '', ALLOW_INSECURE_DEV_AUTH: '', SD_DEMO_TOOLS: '', DATABASE_URL: '', WEBHOOK_SECRET: '',
    KARVANDOR_DATA_DIR: dir,
  };

  async function withServer(fn) {
    const port = await freePort();
    const child = spawn(process.execPath, [START], {
      env: {
        ...baseEnv,
        SUPERADMIN_TELEGRAM_ID: String(OLD_BOOTSTRAP_ID),
        JWT_SECRET: crypto.randomBytes(32).toString('hex'),
        SUPERADMIN_BOT_TOKEN, DRIVER_BOT_TOKEN,
        KARVANDOR_BOTS: 'off', KARVANDOR_NO_QR: '1', PORT: String(port), HOST: '127.0.0.1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const base = `http://127.0.0.1:${port}`;
    try {
      const deadline = Date.now() + 90000;
      let up = false;
      while (Date.now() < deadline && !up && child.exitCode === null) {
        try { up = (await fetch(`${base}/health`)).ok; } catch { /* hali tinglamayapti */ }
        if (!up) await new Promise((r) => setTimeout(r, 300));
      }
      assert.ok(up, `production server ishga tushmadi:\n${out}`);
      assert.match(out, /ishga tushdi \(production\)/);
      await fn(base);
    } finally {
      child.kill('SIGTERM');
      await new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
    }
  }

  const login = (base, botType, token, tgId) => fetch(`${base}/api/auth/telegram`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ botType, initData: signInitData(token, tgId) }),
  });

  const rowsFor = async (sql, params) => {
    const db = await openDatabase({ url: '', dataDir: dir });
    try { return (await db.query(sql, params)).rows; } finally { await db.end(); }
  };

  const cli = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { env: baseEnv, encoding: 'utf8', timeout: 60000 });

  try {
    // 1. Eski bootstrap ID: haqiqiy imzo bilan ham avtomatik yaratilmaydi
    await withServer(async (base) => {
      for (const [botType, token] of [['superadmin', SUPERADMIN_BOT_TOKEN], ['driver', DRIVER_BOT_TOKEN]]) {
        const r = await login(base, botType, token, OLD_BOOTSTRAP_ID);
        const body = await r.json();
        assert.notStrictEqual(r.status, 200, `${botType}: ${JSON.stringify(body)}`);
        assert.strictEqual(body.code, 'NOT_REGISTERED', botType);
        assert.strictEqual(body.token, undefined, botType);
      }
    });
    assert.deepStrictEqual(await rowsFor('SELECT id FROM users WHERE telegram_id = $1', [OLD_BOOTSTRAP_ID]), []);
    assert.deepStrictEqual(await rowsFor("SELECT id FROM users WHERE role = 'superadmin'", []), []);

    // 2. Server to'xtatilgan: operator skripti (SETUP.md 3-qadam)
    const first = cli(['--telegram-id', String(NEW_SUPERADMIN_ID), '--name', 'QA Superadmin', '--username', 'qa']);
    assert.strictEqual(first.status, 0, first.stdout + first.stderr);
    assert.match(first.stdout, /Superadmin yaratildi/);
    const second = cli(['--telegram-id', '987654322', '--name', 'QA Ikkinchi']);
    assert.notStrictEqual(second.status, 0, second.stdout + second.stderr);
    assert.match(second.stderr, /--additional/);
    const sample = cli(['--telegram-id', '123456789', '--name', 'QA', '--additional']);
    assert.notStrictEqual(sample.status, 0, sample.stdout + sample.stderr);
    assert.match(sample.stderr, /123456789/);

    const admins = await rowsFor("SELECT id, telegram_id, role, company_id, is_active FROM users WHERE role = 'superadmin'", []);
    assert.strictEqual(admins.length, 1);
    assert.strictEqual(String(admins[0].telegram_id), String(NEW_SUPERADMIN_ID));
    assert.strictEqual(admins[0].company_id, null);
    assert.strictEqual(admins[0].is_active, true);
    const audit = await rowsFor("SELECT entity, entity_id, actor_role FROM audit_logs WHERE action = 'user.superadmin.create'", []);
    assert.strictEqual(audit.length, 1);
    assert.strictEqual(audit[0].entity_id, admins[0].id);
    assert.strictEqual(audit[0].actor_role, 'operator');

    // 3. Server qayta: yaratilgan superadmin superadmin boti orqali kiradi; eski ID hamon kira olmaydi
    await withServer(async (base) => {
      const ok = await login(base, 'superadmin', SUPERADMIN_BOT_TOKEN, NEW_SUPERADMIN_ID);
      const body = await ok.json();
      assert.strictEqual(ok.status, 200, JSON.stringify(body));
      assert.ok(body.token);
      assert.strictEqual(body.user.role, 'superadmin');
      assert.strictEqual(body.app, 'superadmin');
      const old = await login(base, 'superadmin', SUPERADMIN_BOT_TOKEN, OLD_BOOTSTRAP_ID);
      assert.strictEqual(old.status, 404);
    });
    assert.deepStrictEqual(await rowsFor('SELECT id FROM users WHERE telegram_id = $1', [OLD_BOOTSTRAP_ID]), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
