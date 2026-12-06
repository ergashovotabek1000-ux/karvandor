/**
 * Yadro testlari: server yuklanadi, auth talab qilinadi,
 * har bir router so'rovlariga kompaniya filtri qo'shiladi.
 */
const test    = require('node:test');
const assert  = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');

const { app, fake } = loadAppWithFake();
const COMPANY_A = '11111111-0000-0000-0000-000000000001';
const dispatcherA = tokenFor({ userId: 'u-a', role: 'dispatcher', companyId: COMPANY_A });
const superadmin  = tokenFor({ userId: 'u-s', role: 'superadmin', companyId: null });
const noCompany   = tokenFor({ userId: 'u-x', role: 'dispatcher', companyId: null });

const hasCompanyFilter = (q, column = 'company_id') =>
  q.ops.some(([op, col, val]) => op === 'eq' && col === column && val === COMPANY_A);

test('health ishlaydi', async () => {
  const res = await request(app).get('/health');
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.status, 'ok');
});

test('barcha API routerlar tokensiz 401 qaytaradi', async () => {
  for (const path of ['/api/companies', '/api/users', '/api/drivers', '/api/vehicles', '/api/orders',
                      '/api/trips', '/api/listings', '/api/documents', '/api/notifications']) {
    const res = await request(app).get(path);
    assert.strictEqual(res.status, 401, path);
  }
});

test('kompaniyasiz foydalanuvchi 403 oladi', async () => {
  const res = await request(app).get('/api/vehicles').set('Authorization', `Bearer ${noCompany}`);
  assert.strictEqual(res.status, 403);
});

test("avvalgi placeholder routerlar haqiqiy jadvalga va kompaniya filtri bilan murojaat qiladi", async () => {
  const cases = [['/api/vehicles', 'vehicles'], ['/api/users', 'users'], ['/api/trips', 'trips'],
                 ['/api/listings', 'freight_listings'], ['/api/notifications', 'notifications']];
  for (const [path, table] of cases) {
    fake.reset();
    const res = await request(app).get(path).set('Authorization', `Bearer ${dispatcherA}`);
    assert.strictEqual(res.status, 200, path);
    assert.strictEqual(fake.calls[0].table, table, path);
    assert.ok(hasCompanyFilter(fake.calls[0]), `${path}: company filtri yo'q`);
  }
});

test('companies: faqat o\'z kompaniyasi', async () => {
  fake.reset();
  await request(app).get('/api/companies').set('Authorization', `Bearer ${dispatcherA}`);
  assert.ok(fake.calls[0].ops.some(([op, c, v]) => op === 'eq' && c === 'id' && v === COMPANY_A));
  const other = await request(app).get('/api/companies/22222222-0000-0000-0000-000000000002')
    .set('Authorization', `Bearer ${dispatcherA}`);
  assert.strictEqual(other.status, 403);
});

test('orders va drivers: bitta yozuv olish kompaniya bo\'yicha filtrlanadi, topilmasa 404', async () => {
  for (const [path, table] of [['/api/orders/abc', 'orders'], ['/api/drivers/abc', 'drivers']]) {
    fake.reset();
    fake.respond(() => ({ data: null, error: null }));
    const res = await request(app).get(path).set('Authorization', `Bearer ${dispatcherA}`);
    assert.strictEqual(res.status, 404, path);
    assert.strictEqual(fake.calls[0].table, table);
    assert.ok(hasCompanyFilter(fake.calls[0]), `${path}: company filtri yo'q`);
  }
});

test('orders POST: mass assignment himoyasi (company_id va status body\'dan olinmaydi)', async () => {
  fake.reset();
  fake.respond(() => ({ data: { id: 'o1' }, error: null }));
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${dispatcherA}`)
    .send({ cargo_name: 'Un', from_city: 'Navoiy', to_city: 'Samarqand',
            company_id: 'boshqa', status: 'delivered', price: 100 });
  assert.strictEqual(res.status, 201);
  const insert = fake.calls[0].ops.find(([op]) => op === 'insert')[1];
  assert.strictEqual(insert.company_id, COMPANY_A);
  assert.strictEqual(insert.status, 'pending');
  assert.strictEqual(insert.price, 100);
});

test("orders status: noto'g'ri status rad etiladi", async () => {
  const res = await request(app).patch('/api/orders/abc/status').set('Authorization', `Bearer ${dispatcherA}`)
    .send({ status: 'flying' });
  assert.strictEqual(res.status, 400);
});

test('vehicles POST: company_id tokendan olinadi', async () => {
  fake.reset();
  fake.respond(() => ({ data: { id: 'v1' }, error: null }));
  await request(app).post('/api/vehicles').set('Authorization', `Bearer ${dispatcherA}`)
    .send({ plate_number: '85A123BC', type: 'fura', company_id: 'boshqa' });
  const insert = fake.calls[0].ops.find(([op]) => op === 'insert')[1];
  assert.strictEqual(insert.company_id, COMPANY_A);
});

test('documents: egasi boshqa kompaniyada bo\'lsa 404', async () => {
  fake.reset();
  fake.respond(() => ({ data: null, error: null }));
  const res = await request(app).get('/api/documents?owner_type=driver&owner_id=d1')
    .set('Authorization', `Bearer ${dispatcherA}`);
  assert.strictEqual(res.status, 404);
  assert.ok(hasCompanyFilter(fake.calls[0]));
});

test('superadmin filtrsiz ko\'radi', async () => {
  fake.reset();
  await request(app).get('/api/vehicles').set('Authorization', `Bearer ${superadmin}`);
  assert.ok(!fake.calls[0].ops.some(([op, c]) => op === 'eq' && c === 'company_id'));
});

test('Telegram imzosi dev rejimida ham tekshiriladi', async () => {
  process.env.ADMIN_BOT_TOKEN = '123:abc';
  const res = await request(app).post('/api/auth/telegram')
    .send({ botType: 'admin', initData: 'user=%7B%22id%22%3A1%7D&hash=deadbeef' });
  assert.strictEqual(res.status, 401);
});

test('Telegram: to\'g\'ri imzo, lekin eskirgan auth_date rad etiladi', async () => {
  const crypto = require('crypto');
  process.env.ADMIN_BOT_TOKEN = '7000000001:AAHtesttokenvaluexxxxxxxxxxxxxxxxx';
  const sign = (authDate) => {
    const params = new URLSearchParams({ auth_date: String(authDate), user: JSON.stringify({ id: 42, first_name: 'Test' }) });
    const dcs = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
    const secret = crypto.createHmac('sha256', 'WebAppData').update(process.env.ADMIN_BOT_TOKEN).digest();
    params.set('hash', crypto.createHmac('sha256', secret).update(dcs).digest('hex'));
    return params.toString();
  };
  const old = await request(app).post('/api/auth/telegram').send({ botType: 'admin', initData: sign(Math.floor(Date.now() / 1000) - 2 * 86400) });
  assert.strictEqual(old.status, 401);
  assert.match(old.body.error, /eskirgan/);
  // Yangi initData imzo va muddat tekshiruvidan o'tadi (keyingi qadam — bazadan foydalanuvchini qidirish)
  const fresh = await request(app).post('/api/auth/telegram').send({ botType: 'admin', initData: sign(Math.floor(Date.now() / 1000) - 60) });
  assert.notStrictEqual(fresh.status, 401, JSON.stringify(fresh.body));
});
