// Bots on a server: which bots start, and the webhook endpoint /tg/:type.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { enabledBots, BOT_DEFS } = require('../../../bots/shared/registry');
const { mountBotWebhooks } = require('../../src/bots/webhooks');

const TOKEN = '123456:TEST-shop-token';

test('all four bots are registered, the shop bot included', () => {
  assert.deepEqual(BOT_DEFS.map(b => b.type).sort(), ['admin', 'cargo', 'driver', 'shop']);
});

test('enabledBots keeps only bots with a real token (placeholders skipped)', () => {
  const env = { SHOP_BOT_TOKEN: TOKEN, DRIVER_BOT_TOKEN: '1234567890:ABCdefGHIjklMNOpqrSTUvwxYZ-abcdefgh', ADMIN_BOT_TOKEN: '' };
  assert.deepEqual(enabledBots(env).map(b => b.type), ['shop']);
});

async function serve(env) {
  const calls = [];
  const app = express();
  const mounted = mountBotWebhooks(app, env, {
    prepare: bot => {
      bot.botInfo = { id: 1, is_bot: true, first_name: 'Test', username: 'test_bot', can_join_groups: false, can_read_all_group_messages: false, supports_inline_queries: false };
      bot.api.config.use(async (prev, method, payload) => { calls.push({ method, payload }); return { ok: true, result: true }; });
    },
  });
  const server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  return { server, calls, mounted, base: `http://127.0.0.1:${server.address().port}` };
}

const startUpdate = text => ({ update_id: 1, message: { message_id: 1, date: 1, chat: { id: 42, type: 'private' }, from: { id: 42, is_bot: false, first_name: 'Ali' }, text, entities: [{ type: 'bot_command', offset: 0, length: 6 }] } });

test('webhook: wrong secret → 401, right secret → shop bot answers /start with the app button', async () => {
  const env = { SHOP_BOT_TOKEN: TOKEN, WEBHOOK_SECRET: 'sekret-123', DEALERLESS_APP_URL: 'https://api.example.uz' };
  const old = { ...process.env };
  Object.assign(process.env, env);
  const t = await serve(env);
  try {
    assert.deepEqual(t.mounted, ['shop']);
    const post = (secret, body) => fetch(`${t.base}/tg/shop`, { method: 'POST', headers: { 'content-type': 'application/json', ...(secret ? { 'x-telegram-bot-api-secret-token': secret } : {}) }, body: JSON.stringify(body) });
    assert.equal((await post('wrong', startUpdate('/start'))).status, 401);
    assert.equal((await post(null, startUpdate('/start'))).status, 401);
    assert.equal(t.calls.length, 0);
    assert.equal((await post('sekret-123', startUpdate('/start AB12CD34'))).status, 200);
    const msg = t.calls.find(c => c.method === 'sendMessage');
    assert.ok(msg, 'bot replied');
    assert.equal(msg.payload.reply_markup.inline_keyboard[0][0].web_app.url, 'https://api.example.uz/dl/index.html?bot=shop&startapp=AB12CD34');
    assert.equal((await fetch(`${t.base}/tg/driver`, { method: 'POST' })).status, 404);
  } finally { t.server.close(); process.env = old; }
});

test('webhook mode refuses to mount without WEBHOOK_SECRET', () => {
  assert.throws(() => mountBotWebhooks(express(), { SHOP_BOT_TOKEN: TOKEN }), /WEBHOOK_SECRET/);
});
