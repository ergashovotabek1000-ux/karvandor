/**
 * SEC-007 (TASK-018): /webhook/:botType faqat to'g'ri X-Telegram-Bot-Api-Secret-Token bilan qabul qilinadi.
 * Secret sozlanmagan bo'lsa — hamma so'rov rad etiladi (fail-closed).
 */
const test    = require('node:test');
const assert  = require('node:assert');
const request = require('supertest');
const { loadAppWithFake } = require('./helpers/fakeSupabase');
const { webhookSecretOk } = require('../src/api/routes/webhook');

const { app, fake } = loadAppWithFake();
const SECRET = 'Wh7_' + 'q'.repeat(20) + 'Zx9-Lm3PvT';
const HDR = 'X-Telegram-Bot-Api-Secret-Token';
// Soxta SOS: hujumchi haydovchi chat.id sini biladi deb faraz qilamiz
const SOS = { update_id: 1, message: { message_id: 1, chat: { id: 5550001 }, text: '/sos' } };

function withSecret(value, fn) {
  const saved = process.env.WEBHOOK_SECRET;
  if (value === undefined) delete process.env.WEBHOOK_SECRET; else process.env.WEBHOOK_SECRET = value;
  return Promise.resolve(fn()).finally(() => {
    if (saved === undefined) delete process.env.WEBHOOK_SECRET; else process.env.WEBHOOK_SECRET = saved;
  });
}

test('SEC-007: secret sozlanmagan bo\'lsa webhook hamma so\'rovni rad etadi', async () => {
  await withSecret(undefined, async () => {
    for (const bot of ['admin', 'driver', 'cargo']) {
      fake.reset();
      const noHdr = await request(app).post(`/webhook/${bot}`).send(SOS);
      assert.strictEqual(noHdr.status, 403, bot);
      const anyHdr = await request(app).post(`/webhook/${bot}`).set(HDR, 'anything').send(SOS);
      assert.strictEqual(anyHdr.status, 403, bot);
      assert.strictEqual(fake.calls.length, 0, `${bot}: bazaga murojaat bo'lmasligi kerak`);
    }
  });
  await withSecret('', async () => {
    const res = await request(app).post('/webhook/driver').set(HDR, '').send(SOS);
    assert.strictEqual(res.status, 403);
  });
});

test('SEC-007: secretsiz yoki noto\'g\'ri secret bilan soxta /sos rad etiladi, SOS yozilmaydi', async () => {
  await withSecret(SECRET, async () => {
    for (const hdr of [null, 'wrong', SECRET.slice(0, -1), SECRET + 'x', SECRET.toLowerCase()]) {
      fake.reset();
      const r = request(app).post('/webhook/driver');
      if (hdr !== null) r.set(HDR, hdr);
      const res = await r.send(SOS);
      assert.strictEqual(res.status, 403, String(hdr));
      assert.strictEqual(fake.calls.length, 0, `${hdr}: notifications ga yozilmasligi kerak`);
    }
  });
});

test('SEC-007: to\'g\'ri secret bilan webhook qabul qilinadi (200)', async () => {
  await withSecret(SECRET, async () => {
    // message'siz update — handler hech narsa qilmaydi (tashqi Telegram API chaqirilmaydi)
    const res = await request(app).post('/webhook/admin').set(HDR, SECRET).send({ update_id: 2 });
    assert.strictEqual(res.status, 200);
  });
});

test('SEC-007: webhookSecretOk birlik testi', () => {
  assert.strictEqual(webhookSecretOk(SECRET, SECRET), true);
  assert.strictEqual(webhookSecretOk(SECRET, undefined), false);
  assert.strictEqual(webhookSecretOk(SECRET, ''), false);
  assert.strictEqual(webhookSecretOk(undefined, SECRET), false);
  assert.strictEqual(webhookSecretOk('', SECRET), false);
  assert.strictEqual(webhookSecretOk(['a'], SECRET), false);
  assert.strictEqual(webhookSecretOk('x', SECRET), false);
});
