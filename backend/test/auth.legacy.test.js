/**
 * SEC-004 (TASK-018): legacy Telegram login (middleware/auth.js, POST /api/auth/telegram) noma'lum
 * foydalanuvchini avtomatik `dispatcher`/`driver` qilib yaratmaydi; faolsizlantirilgan xodim kira olmaydi;
 * superadmin bootstrap faqat haqiqiy imzo + haqiqiy SUPERADMIN_TELEGRAM_ID bilan.
 */
const test    = require('node:test');
const assert  = require('node:assert');
const crypto  = require('crypto');
const jwt     = require('jsonwebtoken');
const request = require('supertest');
const { loadAppWithFake } = require('./helpers/fakeSupabase');
const env = require('../src/lib/env');

const { app, fake } = loadAppWithFake();
const BOT = { admin: '7000000001:AAHtesttokenvaluexxxxxxxxxxxxxxxxx', driver: '7000000002:AAHtesttokenvalueyyyyyyyyyyyyyyyyy' };
process.env.ADMIN_BOT_TOKEN = BOT.admin;
process.env.DRIVER_BOT_TOKEN = BOT.driver;

function sign(botType, tgId) {
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000) - 10),
    user: JSON.stringify({ id: tgId, first_name: 'Begona', username: 'stranger' }) });
  const dcs = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT[botType]).digest();
  params.set('hash', crypto.createHmac('sha256', secret).update(dcs).digest('hex'));
  return params.toString();
}

const NOT_FOUND = { data: null, error: { code: 'PGRST116', message: 'no rows' } };
const inserts = () => fake.calls.filter((q) => q.ops.some(([op]) => op === 'insert'));
// users jadvalidan qidirish → yo'q; insert → yangi qator (agar chaqirilsa)
const unknownUserDb = () => fake.respond((q) => (q.ops.some(([op]) => op === 'insert')
  ? { data: { id: 'new', role: q.ops.find(([op]) => op === 'insert')[1].role, company_id: null }, error: null }
  : NOT_FOUND));

function withEnv(vars, fn) {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  Object.assign(process.env, vars);
  return Promise.resolve(fn()).finally(() => {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  });
}

test('SEC-004: noma\'lum Telegram foydalanuvchi (admin va driver bot) 403 NOT_REGISTERED oladi, user yaratilmaydi', async () => {
  for (const botType of ['admin', 'driver']) {
    fake.reset();
    unknownUserDb();
    const res = await request(app).post('/api/auth/telegram').send({ botType, initData: sign(botType, 555000111) });
    assert.strictEqual(res.status, 403, `${botType}: ${JSON.stringify(res.body)}`);
    assert.strictEqual(res.body.code, 'NOT_REGISTERED');
    assert.strictEqual(res.body.token, undefined);
    assert.strictEqual(inserts().length, 0, `${botType}: users ga insert bo'lmasligi kerak`);
  }
});

test('SEC-004: ro\'yxatdagi faol xodim kiradi (JWT), faolsizlantirilgan xodim 403', async () => {
  fake.reset();
  fake.respond(() => ({ data: { id: 'u1', role: 'dispatcher', company_id: 'c1', is_active: true }, error: null }));
  const ok = await request(app).post('/api/auth/telegram').send({ botType: 'admin', initData: sign('admin', 777) });
  assert.strictEqual(ok.status, 200, JSON.stringify(ok.body));
  const payload = jwt.verify(ok.body.token, process.env.JWT_SECRET);
  assert.strictEqual(payload.role, 'dispatcher');
  assert.strictEqual(payload.companyId, 'c1');
  assert.strictEqual(inserts().length, 0);

  fake.reset();
  fake.respond(() => ({ data: { id: 'u2', role: 'dispatcher', company_id: 'c1', is_active: false }, error: null }));
  const off = await request(app).post('/api/auth/telegram').send({ botType: 'admin', initData: sign('admin', 778) });
  assert.strictEqual(off.status, 403);
  assert.strictEqual(off.body.code, 'INACTIVE');
  assert.strictEqual(off.body.token, undefined);
});

test('SEC-004: superadmin bootstrap faqat haqiqiy imzo va haqiqiy SUPERADMIN_TELEGRAM_ID bilan', async () => {
  // Haqiqiy ID + haqiqiy imzo → superadmin (kompaniyasiz) yaratiladi
  await withEnv({ SUPERADMIN_TELEGRAM_ID: '987654321' }, async () => {
    fake.reset();
    unknownUserDb();
    const res = await request(app).post('/api/auth/telegram').send({ botType: 'admin', initData: sign('admin', 987654321) });
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    const ins = inserts();
    assert.strictEqual(ins.length, 1);
    const row = ins[0].ops.find(([op]) => op === 'insert')[1];
    assert.strictEqual(row.role, 'superadmin');
    assert.strictEqual(row.company_id, undefined);
    // Boshqa ID → 403, yaratilmaydi
    fake.reset();
    unknownUserDb();
    const other = await request(app).post('/api/auth/telegram').send({ botType: 'admin', initData: sign('admin', 987654322) });
    assert.strictEqual(other.status, 403);
    assert.strictEqual(inserts().length, 0);
  });
  // .env.example dagi namunaviy ID → bootstrap o'chiq
  await withEnv({ SUPERADMIN_TELEGRAM_ID: '123456789' }, async () => {
    fake.reset();
    unknownUserDb();
    const res = await request(app).post('/api/auth/telegram').send({ botType: 'admin', initData: sign('admin', 123456789) });
    assert.strictEqual(res.status, 403);
    assert.strictEqual(inserts().length, 0);
  });
  // Imzo tekshirilmaydigan (demo/insecure) rejimda bootstrap yo'q — aks holda istalgan kishi superadmin bo'lardi
  await withEnv({ SUPERADMIN_TELEGRAM_ID: '987654321', ALLOW_INSECURE_DEV_AUTH: 'true', NODE_ENV: 'test', KARVANDOR_MODE: 'demo' }, async () => {
    fake.reset();
    unknownUserDb();
    const forged = `user=${encodeURIComponent(JSON.stringify({ id: 987654321 }))}&auth_date=${Math.floor(Date.now() / 1000)}&hash=demo`;
    const res = await request(app).post('/api/auth/telegram').send({ botType: 'admin', initData: forged });
    assert.strictEqual(res.status, 403, JSON.stringify(res.body));
    assert.strictEqual(inserts().length, 0);
  });
});

test('SEC-004: superadminBootstrapId namunaviy va noto\'g\'ri qiymatlarni rad etadi', () => {
  assert.strictEqual(env.superadminBootstrapId({}), null);
  assert.strictEqual(env.superadminBootstrapId({ SUPERADMIN_TELEGRAM_ID: '' }), null);
  assert.strictEqual(env.superadminBootstrapId({ SUPERADMIN_TELEGRAM_ID: '123456789' }), null);
  assert.strictEqual(env.superadminBootstrapId({ SUPERADMIN_TELEGRAM_ID: 'abc' }), null);
  assert.strictEqual(env.superadminBootstrapId({ SUPERADMIN_TELEGRAM_ID: '0123456' }), null);
  assert.strictEqual(env.superadminBootstrapId({ SUPERADMIN_TELEGRAM_ID: ' 987654321 ' }), '987654321');
});
