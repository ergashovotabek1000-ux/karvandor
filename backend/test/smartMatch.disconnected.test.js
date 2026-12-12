/**
 * SEC-002 / SEC-003 (TASK-018): legacy Smart Return Matching uzilgan.
 * `/api/smart-match` routeri ulanmagan, `checkSmartTimers` cron'i hech qayerda schedule qilinmaydi,
 * ilova yuklanganda legacy SRM servisi umuman yuklanmaydi.
 */
const test    = require('node:test');
const assert  = require('node:assert');
const fs      = require('fs');
const path    = require('path');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');

const { app, fake } = loadAppWithFake();
const COMPANY_A = '11111111-0000-0000-0000-000000000001';
const dispatcherA = tokenFor({ userId: 'u-a', role: 'dispatcher', companyId: COMPANY_A });
const superadmin  = tokenFor({ userId: 'u-s', role: 'superadmin', companyId: null });

test('SEC-002: /api/smart-match marshrutlari ulanmagan (404) va bazaga hech narsa yozilmaydi', async () => {
  const cases = [
    ['/api/smart-match/start-trip', { driverId: 'boshqa-kompaniya-haydovchisi', fromCity: 'A', toCity: 'B', estimatedHours: 1 }],
    ['/api/smart-match/assign', { driverId: 'boshqa-kompaniya-haydovchisi', listingId: 'boshqa-kompaniya-elon' }],
    ['/api/smart-match/dismiss', { driverId: 'boshqa-kompaniya-haydovchisi' }],
  ];
  for (const token of [dispatcherA, superadmin]) {
    for (const [url, body] of cases) {
      fake.reset();
      const res = await request(app).post(url).set('Authorization', `Bearer ${token}`).send(body);
      assert.strictEqual(res.status, 404, url);
      assert.strictEqual(fake.calls.length, 0, `${url}: Supabase'ga so'rov ketmasligi kerak`);
    }
  }
});

test('SEC-003: ilova yuklanganda legacy SRM servisi (services/smartMatch) yuklanmaydi', () => {
  const svc = require.resolve('../src/services/smartMatch');
  const route = require.resolve('../src/api/routes/smartMatch');
  assert.strictEqual(require.cache[svc], undefined, 'services/smartMatch yuklangan');
  assert.strictEqual(require.cache[route], undefined, 'api/routes/smartMatch yuklangan');
});

test('SEC-002/003: checkSmartTimers hech qaysi ishga tushirish yo\'lida schedule qilinmaydi', () => {
  const root = path.join(__dirname, '..');
  const files = ['src/index.js', 'src/app.js', 'scripts/start.js'];
  for (const f of files) {
    const src = fs.readFileSync(path.join(root, f), 'utf8')
      .split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n'); // izohlar hisobga olinmaydi
    assert.doesNotMatch(src, /checkSmartTimers/, `${f}: checkSmartTimers chaqirilmoqda`);
    assert.doesNotMatch(src, /services\/smartMatch|routes\/smartMatch/, `${f}: legacy SRM ulangan`);
  }
});

test('SEC-002: services/smartMatch.js o\'chirilmagan, lekin "uzilgan" izohi bor', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/services/smartMatch.js'), 'utf8');
  assert.match(src.slice(0, 600), /UZILGAN/);
  assert.match(src.slice(0, 600), /SEC-002/);
});
