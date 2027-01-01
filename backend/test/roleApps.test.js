/**
 * Ekotizm poydevori: rol botlari ro'yxati, bot gateway va rolga qarab Telegram kirishi.
 * Tarmoq yo'q: Telegram API soxta fetch bilan, baza soxta db.query bilan.
 */
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const express = require('express');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-0123456789-0123456789-abc';
process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'http://localhost:54321';
process.env.SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || 'test';

const { ROLE_APPS, botToken, miniAppUrl, roleAllowed } = require('../src/config/roleApps');
const { replyFor, plannedBots, pollOnce, startGateway } = require('../src/bots/gateway');
const { verifyInitData, telegramLoginRoute } = require('../src/modules/auth/telegramLogin');

const T = (n) => `70000000${n}:AAH${'x'.repeat(31)}${n}`;
const ENV = {
  PUBLIC_URL: 'https://karvandor.example.uz/',
  DRIVER_BOT_TOKEN: T(1), DIRECTOR_BOT_TOKEN: T(2), SHOP_BOT_TOKEN: T(3), CARGO_BOT_TOKEN: T(4),
  ADMIN_BOT_TOKEN: 'your_token_here',
};

function sign(token, user, authDate = Math.floor(Date.now() / 1000) - 30) {
  const params = new URLSearchParams({ auth_date: String(authDate), user: JSON.stringify(user) });
  const dcs = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  params.set('hash', crypto.createHmac('sha256', secret).update(dcs).digest('hex'));
  return params.toString();
}

test("ro'yxat: 6 rol ilovasi + eski umumiy admin, har birida token o'zgaruvchisi va rollar", () => {
  const keys = Object.keys(ROLE_APPS).filter((k) => !ROLE_APPS[k].legacy);
  assert.deepStrictEqual(keys, ['superadmin', 'director', 'dispatcher', 'logcompany', 'driver', 'cargo']);
  const envs = Object.values(ROLE_APPS).map((a) => a.env);
  assert.strictEqual(new Set(envs).size, envs.length, 'har bir botning o\'z tokeni');
  assert.ok(roleAllowed('driver', 'driver'));
  assert.ok(!roleAllowed('driver', 'director'));
  assert.ok(roleAllowed('admin', 'dispatcher'));
});

test("token: namunaviy qiymat qabul qilinmaydi; do'kon boti olib tashlangan", () => {
  assert.strictEqual(botToken('admin', ENV), null);
  assert.strictEqual(botToken('driver', ENV), T(1));
  assert.strictEqual(botToken('shop', ENV), null, "do'kon ilovasi yo'q (1-yanvar 2027)");
  assert.strictEqual(botToken('shop', { ADMIN_BOT_TOKEN: T(9) }, { forAuth: true }), null);
});

test('Mini App manzili: faqat HTTPS; tayyor bo\'lmagan ilova vaqtincha /admin/ ochadi; yuk egasi /yuk/', () => {
  assert.strictEqual(miniAppUrl('driver', ENV), 'https://karvandor.example.uz/haydovchi/?bot=driver');
  assert.strictEqual(miniAppUrl('director', ENV), 'https://karvandor.example.uz/admin/?bot=director');
  assert.strictEqual(miniAppUrl('cargo', ENV), 'https://karvandor.example.uz/yuk/?bot=cargo');
  assert.strictEqual(miniAppUrl('driver', { PUBLIC_URL: 'http://192.168.1.5:3000' }), null);
  assert.strictEqual(miniAppUrl('driver', { DRIVER_MINIAPP_URL: 'https://x.uz/d' }), 'https://x.uz/d');
});

test('gateway: /start tugma bilan javob, boshqa matnga javob yo\'q, tayyor bo\'lmagan ilovaga ogohlantirish', () => {
  const r = replyFor('driver', '/start', 'https://a.uz/haydovchi/');
  assert.strictEqual(r.reply_markup.inline_keyboard[0][0].web_app.url, 'https://a.uz/haydovchi/');
  assert.ok(replyFor('driver', '/start@karvandor_bot abc', 'https://a.uz/'));
  assert.strictEqual(replyFor('driver', 'salom', 'https://a.uz/'), null);
  assert.match(replyFor('director', '/start', 'https://a.uz/admin/').text, /tayyorlanmoqda/);
  const none = replyFor('cargo', '/start', null);
  assert.match(none.text, /tayyorlanmoqda/);
  assert.strictEqual(none.reply_markup, undefined);
});

test('gateway: faqat tokeni bor botlar, bir xil token ikki marta ishga tushmaydi', () => {
  const keys = plannedBots({ ...ENV, DISPATCHER_BOT_TOKEN: T(2) }).map((b) => b.key);
  assert.deepStrictEqual(keys, ['director', 'driver', 'cargo']);
});

test('gateway: getUpdates → sendMessage (soxta Telegram)', async () => {
  const sent = [];
  const call = async (method, body) => {
    if (method === 'getUpdates') {
      return [{ update_id: 10, message: { chat: { id: 5 }, text: '/start' } },
              { update_id: 11, message: { chat: { id: 5 }, text: 'salom' } }];
    }
    sent.push({ method, body });
    return {};
  };
  const next = await pollOnce({ key: 'driver', url: 'https://a.uz/haydovchi/', log() {} }, call, 0, 0);
  assert.strictEqual(next, 12);
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].body.chat_id, 5);
  assert.strictEqual(sent[0].body.reply_markup.inline_keyboard[0][0].web_app.url, 'https://a.uz/haydovchi/');
});

test('gateway: ishga tushganda getMe va menyu tugmasi; token URL dan boshqa joyga chiqmaydi', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const method = url.split('/').pop();
    calls.push({ url, method, body: JSON.parse(init.body) });
    const result = method === 'getMe' ? { username: 'test_bot' } : method === 'getUpdates' ? [] : true;
    await new Promise((r) => setTimeout(r, 5));
    return { status: 200, json: async () => ({ ok: true, result }) };
  };
  const logs = [];
  const gw = startGateway({ env: { PUBLIC_URL: 'https://a.uz', DRIVER_BOT_TOKEN: T(1) }, fetchImpl, log: (m) => logs.push(m) });
  await new Promise((r) => setTimeout(r, 60));
  gw.stop();
  assert.deepStrictEqual(gw.bots, [{ key: 'driver', url: 'https://a.uz/haydovchi/?bot=driver' }]);
  assert.deepStrictEqual(calls.slice(0, 2).map((c) => c.method), ['getMe', 'setChatMenuButton']);
  assert.strictEqual(calls[1].body.menu_button.web_app.url, 'https://a.uz/haydovchi/?bot=driver');
  assert.ok(logs.every((l) => !l.includes(T(1))), 'token logga yozilmaydi');
});

test("kirish: imzo qaysi botdan kelgani tokendan aniqlanadi (botType faqat maslahat)", () => {
  const saved = { ...process.env };
  Object.assign(process.env, ENV, { ALLOW_INSECURE_DEV_AUTH: 'false' });
  try {
    const user = { id: 42, first_name: 'Test' };
    const v = verifyInitData(sign(T(1), user), { hint: 'director' });
    assert.strictEqual(v.ok, true);
    assert.strictEqual(v.app, 'driver');
    assert.strictEqual(verifyInitData(sign(T(7), user)).status, 401);
    assert.match(verifyInitData(sign(T(1), user, 1000)).error, /eskirgan/);
    assert.strictEqual(verifyInitData(sign(T(1), user), { only: ['cargo'] }).status, 401);
    assert.strictEqual(verifyInitData(sign(T(4), user), { only: ['cargo'] }).app, 'cargo');
    assert.strictEqual(verifyInitData(sign(T(3), user)).status, 401, "eski do'kon boti tokeni kiritmaydi");
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
});

test('kirish: rol shu botga mos kelmasa 403 ROLE_MISMATCH, mos kelsa token', async () => {
  const saved = { ...process.env };
  Object.assign(process.env, ENV, { ALLOW_INSECURE_DEV_AUTH: 'false' });
  const users = {
    42: { id: 'u42', role: 'driver', company_id: 'c1', full_name: 'Haydovchi' },
    43: { id: 'u43', role: 'director', company_id: 'c1', full_name: 'Rahbar' },
  };
  const db = { query: async (sql, [tg]) => ({ rows: users[tg] ? [users[tg]] : [] }) };
  const app = express().post('/login', express.json(), telegramLoginRoute(db));
  try {
    const okRes = await request(app).post('/login').send({ initData: sign(T(1), { id: 42 }), botType: 'driver' });
    assert.strictEqual(okRes.status, 200, JSON.stringify(okRes.body));
    assert.strictEqual(okRes.body.app, 'driver');
    const p = JSON.parse(Buffer.from(okRes.body.token.split('.')[1], 'base64url'));
    assert.strictEqual(p.app, 'driver');
    assert.strictEqual(p.role, 'driver');

    const wrong = await request(app).post('/login').send({ initData: sign(T(1), { id: 43 }), botType: 'driver' });
    assert.strictEqual(wrong.status, 403);
    assert.strictEqual(wrong.body.code, 'ROLE_MISMATCH');

    const dir = await request(app).post('/login').send({ initData: sign(T(2), { id: 43 }), botType: 'admin' });
    assert.strictEqual(dir.status, 200);
    assert.strictEqual(dir.body.app, 'director');

    const none = await request(app).post('/login').send({ initData: sign(T(4), { id: 99 }) });
    assert.strictEqual(none.status, 404);
    assert.strictEqual(none.body.code, 'NOT_REGISTERED');
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
});

test('kirish DEMO rejimida: imzo tekshirilmaydi, lekin rol botType bo\'yicha tekshiriladi', async () => {
  const saved = { ...process.env };
  process.env.ALLOW_INSECURE_DEV_AUTH = 'true';
  process.env.KARVANDOR_MODE = 'demo'; // SEC-R18-03: demo rejimi aniq bo'lishi shart
  const db = { query: async () => ({ rows: [{ id: 'u43', role: 'director', company_id: 'c1' }] }) };
  const app = express().post('/login', express.json(), telegramLoginRoute(db));
  const init = `user=${encodeURIComponent(JSON.stringify({ id: 43 }))}&auth_date=1&hash=demo`;
  try {
    assert.strictEqual((await request(app).post('/login').send({ initData: init, botType: 'admin' })).status, 200);
    assert.strictEqual((await request(app).post('/login').send({ initData: init, botType: 'driver' })).status, 403);
  } finally {
    for (const k of ['ALLOW_INSECURE_DEV_AUTH', 'KARVANDOR_MODE']) {
      if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
    }
  }
});

test('SEC-R18-03: ALLOW_INSECURE_DEV_AUTH=true, lekin KARVANDOR_MODE=demo siz — imzo tekshiriladi (401)', async () => {
  const saved = { ALLOW_INSECURE_DEV_AUTH: process.env.ALLOW_INSECURE_DEV_AUTH, KARVANDOR_MODE: process.env.KARVANDOR_MODE };
  process.env.ALLOW_INSECURE_DEV_AUTH = 'true';
  delete process.env.KARVANDOR_MODE;
  const db = { query: async () => ({ rows: [{ id: 'u43', role: 'director', company_id: 'c1' }] }) };
  const app = express().post('/login', express.json(), telegramLoginRoute(db));
  const init = `user=${encodeURIComponent(JSON.stringify({ id: 43 }))}&auth_date=1&hash=demo`;
  try {
    const r = await request(app).post('/login').send({ initData: init, botType: 'admin' });
    assert.strictEqual(r.status, 401, JSON.stringify(r.body));
  } finally {
    for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  }
});
