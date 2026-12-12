/**
 * QA (TASK-018): haqiqiy `npm start` serveri (scripts/start.js) end-to-end.
 * KARVANDOR_MODE BERILMAGAN, lekin production sozlamasi to'liq bo'lsa — server production rejimida ishga
 * tushishi (demo emas), demo kirishni rad etishi, /api/smart-match ulanmaganligi (404) va
 * /webhook uzilganligi (404, TASK-022) tekshiriladi (SEC-001, SEC-002, SEC-R18-01).
 * TASK-022: WEBHOOK_SECRET endi talab qilinmaydi — server usiz ishga tushishi kerak.
 * Bu tuzatishlar production yo'lini buzmaganini ham tasdiqlaydi.
 */
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const START = path.join(__dirname, '../scripts/start.js');

const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});

test('QA-018: KARVANDOR_MODE siz + to\'liq production sozlamasi → production server, demo kirish yo\'q, SRM 404, /webhook 404 (WEBHOOK_SECRET siz)', async () => {
  const port = await freePort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-qa018-'));
  const child = spawn(process.execPath, [START], {
    env: {
      PATH: process.env.PATH, HOME: dir,
      // .env (agar bo'lsa) ta'sir qilmasin: dotenv mavjud kalitlarni qayta yozmaydi
      KARVANDOR_MODE: '', ALLOW_INSECURE_DEV_AUTH: '', SD_DEMO_TOOLS: '', DATABASE_URL: '', WEBHOOK_SECRET: '',
      JWT_SECRET: crypto.randomBytes(32).toString('hex'),
      DRIVER_BOT_TOKEN: '7000000002:AAH' + 'm'.repeat(32),
      KARVANDOR_BOTS: 'off', KARVANDOR_NO_QR: '1', KARVANDOR_DATA_DIR: dir,
      PORT: String(port), HOST: '127.0.0.1',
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
    assert.match(out, /KARVANDOR_MODE berilmagan: production/);
    assert.match(out, /ishga tushdi \(production\)/);
    assert.doesNotMatch(out, /DEMO rejimi/);

    // Ilovalarga demo emasligi aytiladi
    const cfg = await (await fetch(`${base}/config.js`)).text();
    assert.match(cfg, /"demo":false/);

    // Demo (imzosiz) initData bilan seed foydalanuvchi sifatida kirib bo'lmaydi
    const initData = `user=${encodeURIComponent(JSON.stringify({ id: 900000001, first_name: 'Demo' }))}`
      + `&auth_date=${Math.floor(Date.now() / 1000)}&hash=demo`;
    const login = await fetch(`${base}/api/auth/telegram`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ botType: 'admin', initData }),
    });
    assert.strictEqual(login.status, 401);
    assert.strictEqual((await login.json()).token, undefined);

    // Legacy SRM ulanmagan
    for (const p of ['start-trip', 'assign', 'dismiss']) {
      const r = await fetch(`${base}/api/smart-match/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      assert.strictEqual(r.status, 404, p);
    }

    // Webhook uzilgan (TASK-022): har qanday bot va secret bilan 404
    for (const bot of ['admin', 'driver', 'cargo']) {
      const r = await fetch(`${base}/webhook/${bot}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'x'.repeat(40) },
        body: JSON.stringify({ update_id: 1, message: { chat: { id: 1 }, text: '/sos' } }),
      });
      assert.strictEqual(r.status, 404, bot);
    }
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
