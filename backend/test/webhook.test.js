/**
 * TASK-022 (SEC-R18-01): Telegram webhook marshruti butunlay uzilgan — botlar long polling ishlatadi
 * (src/bots/gateway.js). /webhook/* har qanday secret bilan ham 404 qaytaradi va bazaga murojaat qilmaydi.
 */
const test    = require('node:test');
const assert  = require('node:assert');
const fs      = require('fs');
const path    = require('path');
const request = require('supertest');
const { loadAppWithFake } = require('./helpers/fakeSupabase');
const env = require('../src/lib/env');

const { app, fake } = loadAppWithFake();
const HDR = 'X-Telegram-Bot-Api-Secret-Token';
// Soxta SOS: avval /webhook/driver orqali notifications ga yozish mumkin edi
const SOS = { update_id: 1, message: { message_id: 1, chat: { id: 5550001 }, text: '/sos' } };

test('SEC-R18-01: /webhook/* 404 qaytaradi (secret bilan ham, secretsiz ham), bazaga murojaat yo\'q', async () => {
  const saved = process.env.WEBHOOK_SECRET;
  process.env.WEBHOOK_SECRET = 'Wh7_' + 'q'.repeat(20) + 'Zx9-Lm3PvT';
  try {
    for (const bot of ['admin', 'driver', 'cargo', 'unknown']) {
      for (const hdr of [null, process.env.WEBHOOK_SECRET]) {
        fake.reset();
        const r = request(app).post(`/webhook/${bot}`);
        if (hdr) r.set(HDR, hdr);
        const res = await r.send(SOS);
        assert.strictEqual(res.status, 404, `${bot} ${hdr ? 'secret bilan' : 'secretsiz'}`);
        assert.strictEqual(fake.calls.length, 0, `${bot}: bazaga murojaat bo'lmasligi kerak`);
      }
    }
    assert.strictEqual((await request(app).get('/webhook')).status, 404);
  } finally {
    if (saved === undefined) delete process.env.WEBHOOK_SECRET; else process.env.WEBHOOK_SECRET = saved;
  }
});

test('SEC-R18-01: webhook marshruti fayli yo\'q va WEBHOOK_SECRET endi talab qilinmaydi', () => {
  assert.strictEqual(fs.existsSync(path.join(__dirname, '../src/api/routes/webhook.js')), false);
  assert.strictEqual(env.webhookSecretProblem, undefined);
});
