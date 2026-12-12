/**
 * Muhit xavfsizligi: insecure auth va demo vositalari faqat development/test'da,
 * production'da xavfli sozlama bilan server ishga tushmaydi.
 */
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('child_process');
const path = require('path');
const env = require('../src/lib/env');

const GOOD_PROD = {
  NODE_ENV: 'production',
  JWT_SECRET: 'a'.repeat(20) + 'Zq8!kP2vLm9xRt4wYb7n', // 40 belgi
  SUPABASE_URL: 'https://abcdefghijklmnop.supabase.co',
  SUPABASE_SERVICE_KEY: 'eyJ' + 'x'.repeat(60),
  ADMIN_BOT_TOKEN: '7000000001:AAH' + 'k'.repeat(32),
  DRIVER_BOT_TOKEN: '7000000002:AAH' + 'm'.repeat(32),
};

test('insecure auth faqat NODE_ENV development/test va aniq true bo\'lsa', () => {
  assert.strictEqual(env.insecureDevAuthAllowed({ NODE_ENV: 'development', ALLOW_INSECURE_DEV_AUTH: 'true' }), true);
  assert.strictEqual(env.insecureDevAuthAllowed({ NODE_ENV: 'test', ALLOW_INSECURE_DEV_AUTH: 'true' }), true);
  assert.strictEqual(env.insecureDevAuthAllowed({ NODE_ENV: 'production', ALLOW_INSECURE_DEV_AUTH: 'true' }), false);
  assert.strictEqual(env.insecureDevAuthAllowed({ ALLOW_INSECURE_DEV_AUTH: 'true' }), false);            // NODE_ENV yo'q
  assert.strictEqual(env.insecureDevAuthAllowed({ NODE_ENV: 'staging', ALLOW_INSECURE_DEV_AUTH: 'true' }), false);
  assert.strictEqual(env.insecureDevAuthAllowed({ NODE_ENV: 'development', ALLOW_INSECURE_DEV_AUTH: '1' }), false);
  assert.strictEqual(env.demoToolsEnabled({ NODE_ENV: 'production', SD_DEMO_TOOLS: 'true' }), false);
  assert.strictEqual(env.demoToolsEnabled({ NODE_ENV: 'development', SD_DEMO_TOOLS: 'true' }), true);
});

test('production: to\'g\'ri sozlama xatosiz', () => {
  assert.deepStrictEqual(env.checkEnv(GOOD_PROD).errors, []);
});

test('production: xavfli sozlamalar xato beradi', () => {
  const errs = (extra) => env.checkEnv({ ...GOOD_PROD, ...extra }).errors.join(' | ');
  assert.match(errs({ ALLOW_INSECURE_DEV_AUTH: 'true' }), /ALLOW_INSECURE_DEV_AUTH/);
  assert.match(errs({ SD_DEMO_TOOLS: 'true' }), /SD_DEMO_TOOLS/);
  assert.match(errs({ JWT_SECRET: 'short' }), /JWT_SECRET zaif/);
  assert.match(errs({ JWT_SECRET: 'your_very_long_random_secret_here_min_32_chars' }), /JWT_SECRET zaif/);
  assert.match(errs({ JWT_SECRET: '' }), /JWT_SECRET berilmagan/);
  assert.match(errs({ SUPABASE_URL: 'https://xxxxxxxxxxxxxxxxxxxx.supabase.co' }), /SUPABASE_URL/);
  assert.match(errs({ SUPABASE_URL: 'http://localhost:54321' }), /SUPABASE_URL/);
  assert.match(errs({ SUPABASE_SERVICE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' }), /SUPABASE_SERVICE_KEY/);
  assert.match(errs({ ADMIN_BOT_TOKEN: '1234567890:ABCdefGHIjklMNOpqrSTUvwxYZ-abcdefgh' }), /ADMIN_BOT_TOKEN/);
});

test('development: zaif sozlamalar faqat ogohlantirish', () => {
  const r = env.checkEnv({ NODE_ENV: 'development', JWT_SECRET: 'dev-secret', ALLOW_INSECURE_DEV_AUTH: 'true' });
  assert.deepStrictEqual(r.errors, []);
  assert.ok(r.warnings.length > 0);
});

test('server production\'da ALLOW_INSECURE_DEV_AUTH=true bilan ishga tushmaydi', () => {
  const script = path.join(__dirname, '../src/index.js');
  const run = (extra) => spawnSync(process.execPath, [script], {
    env: { PATH: process.env.PATH, ...GOOD_PROD, ...extra, PORT: '0' }, encoding: 'utf8', timeout: 15000,
  });
  const bad = run({ ALLOW_INSECURE_DEV_AUTH: 'true' });
  assert.strictEqual(bad.status, 1, bad.stderr);
  assert.match(bad.stderr, /ALLOW_INSECURE_DEV_AUTH=true taqiqlangan/);
  const weak = run({ JWT_SECRET: 'dev-secret' });
  assert.strictEqual(weak.status, 1);
  assert.match(weak.stderr, /JWT_SECRET zaif/);
});

test('dev-pg-server production\'da ishga tushmaydi', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, '../scripts/dev-pg-server.js')], {
    env: { PATH: process.env.PATH, NODE_ENV: 'production', DATABASE_URL: 'postgres://x', JWT_SECRET: 'x' }, encoding: 'utf8', timeout: 15000,
  });
  assert.strictEqual(r.status, 1);
});

// ── SEC-001: KARVANDOR_MODE berilmasa demo emas, production ─────────────────
test('SEC-001: resolveMode — standart production, demo faqat aniq so\'ralganda', () => {
  assert.deepStrictEqual(env.resolveMode({}), { mode: 'production', defaulted: true });
  assert.deepStrictEqual(env.resolveMode({ KARVANDOR_MODE: '' }), { mode: 'production', defaulted: true });
  assert.deepStrictEqual(env.resolveMode({ KARVANDOR_MODE: '  ' }), { mode: 'production', defaulted: true });
  assert.deepStrictEqual(env.resolveMode({ KARVANDOR_MODE: 'demo' }), { mode: 'demo', defaulted: false });
  assert.deepStrictEqual(env.resolveMode({ KARVANDOR_MODE: 'DEMO' }), { mode: 'demo', defaulted: false });
  assert.deepStrictEqual(env.resolveMode({ KARVANDOR_MODE: 'production' }), { mode: 'production', defaulted: false });
  assert.deepStrictEqual(env.resolveMode({}, ['--demo']), { mode: 'demo', defaulted: false });
  assert.match(env.resolveMode({ KARVANDOR_MODE: 'staging' }).error, /faqat demo yoki production/);
  assert.match(env.resolveMode({ KARVANDOR_MODE: 'production' }, ['--demo']).error, /zid/);
});

const START = path.join(__dirname, '../scripts/start.js');
const os = require('os');
const fs = require('fs');
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-start-'));
// .env (agar dasturchida bo'lsa) testga ta'sir qilmasligi uchun kalitlar bo'sh qiymat bilan beriladi:
// dotenv mavjud kalitlarni qayta yozmaydi.
const HERMETIC = { KARVANDOR_MODE: '', JWT_SECRET: '', ALLOW_INSECURE_DEV_AUTH: '', SD_DEMO_TOOLS: '', DATABASE_URL: '',
  KARVANDOR_BOTS: 'off', KARVANDOR_NO_QR: '1' };

test('SEC-001: npm start KARVANDOR_MODE siz demo\'ga tushmaydi — production tekshiruvi bilan to\'xtaydi', () => {
  const dir = tmpDir();
  const r = spawnSync(process.execPath, [START], {
    env: { PATH: process.env.PATH, HOME: dir, ...HERMETIC, KARVANDOR_DATA_DIR: dir, PORT: '0' }, encoding: 'utf8', timeout: 30000,
  });
  assert.strictEqual(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /production rejimida JWT_SECRET/);
  assert.match(r.stderr + r.stdout, /KARVANDOR_MODE berilmagan: production/);
  assert.doesNotMatch(r.stdout, /DEMO rejimi/);
  // Demo uchun JWT kaliti avtomatik yaratilmagan bo'lishi kerak (bu faqat demo'da bo'ladi)
  assert.strictEqual(fs.existsSync(path.join(dir, '.jwt-secret')), false);
});

test('SEC-001: aniq KARVANDOR_MODE=demo bilan demo ishga tushadi va /health javob beradi', async () => {
  const net = require('net');
  const { spawn } = require('child_process');
  const port = await new Promise((resolve) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
  const dir = tmpDir();
  const child = spawn(process.execPath, [START], {
    env: { PATH: process.env.PATH, HOME: dir, ...HERMETIC, KARVANDOR_MODE: 'demo', KARVANDOR_DATA_DIR: dir,
      PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  try {
    const deadline = Date.now() + 90000;
    let health = null;
    while (Date.now() < deadline && !health) {
      if (child.exitCode !== null) break;
      try {
        const res = await fetch(`http://127.0.0.1:${port}/health`);
        if (res.ok) health = await res.json();
      } catch { /* hali tinglamayapti */ }
      if (!health) await new Promise((r) => setTimeout(r, 300));
    }
    assert.ok(health, `demo server ishga tushmadi:\n${out}`);
    assert.strictEqual(health.status, 'ok');
    assert.match(out, /DEMO rejimi/);
    const cfg = await (await fetch(`http://127.0.0.1:${port}/config.js`)).text();
    assert.match(cfg, /"demo":true/);
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
  }
});

// ── TASK-022 (SEC-R18-01): /webhook uzildi — WEBHOOK_SECRET endi talab qilinmaydi ─────────────
test('SEC-R18-01: checkEnv WEBHOOK_SECRET ni talab qilmaydi (production va development)', () => {
  const prod = env.checkEnv({ ...GOOD_PROD });
  assert.deepStrictEqual(prod.errors, []);
  assert.ok(!prod.warnings.some((w) => /WEBHOOK/.test(w)));
  const dev = env.checkEnv({ NODE_ENV: 'development', JWT_SECRET: GOOD_PROD.JWT_SECRET });
  assert.ok(![...dev.errors, ...dev.warnings].some((m) => /WEBHOOK/.test(m)));
});

test('SEC-R18-01: src/index.js production\'da WEBHOOK_SECRET siz ishga tushadi', async () => {
  const { spawn } = require('child_process');
  const child = spawn(process.execPath, [path.join(__dirname, '../src/index.js')], {
    env: { PATH: process.env.PATH, ...GOOD_PROD, WEBHOOK_SECRET: '', KARVANDOR_MODE: '', PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  try {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline && child.exitCode === null && !/Karvandor Backend/.test(out)) {
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.match(out, /Karvandor Backend/, out);
    assert.doesNotMatch(out, /WEBHOOK/);
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
  }
});

