// BOT_MODE=webhook: the bots run inside the backend at POST /tg/<type>.
// Telegram sends the secret in X-Telegram-Bot-Api-Secret-Token; anything
// else gets 401 before the bot sees it. Register with bots/set-webhooks.js.
const express = require('express');
const { webhookCallback } = require('grammy');
const { createBots } = require('../../../bots/shared/registry');

function mountBotWebhooks(app, env = process.env, { prepare = () => {}, load } = {}) {
  const secret = env.WEBHOOK_SECRET;
  if (!secret) throw new Error('BOT_MODE=webhook needs WEBHOOK_SECRET');
  const bots = createBots(env, load ? { load } : {});
  const router = express.Router();
  for (const { type, bot } of bots) {
    prepare(bot);
    router.post(`/${type}`, express.json({ limit: '1mb' }), webhookCallback(bot, 'express', { secretToken: secret }));
  }
  app.use('/tg', router);
  return bots.map(b => b.type);
}

module.exports = { mountBotWebhooks };
