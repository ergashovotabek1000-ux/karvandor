/**
 * KARVANDOR — barcha botlar bitta jarayonda (server uchun).
 * Tokeni bor har bir bot long polling bilan ishga tushadi: domen yoki HTTPS
 * shart emas, istalgan VPS'da `npm run bots` (yoki docker compose) yetarli.
 * Webhook rejimi kerak bo'lsa: BOT_MODE=webhook, botlar backend ichida
 * /tg/<bot> yo'lida ishlaydi va bu jarayon kerak emas (docs/deploy-server.md).
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { createBots } = require('./shared/registry');

if (process.env.BOT_MODE === 'webhook') {
  console.log('BOT_MODE=webhook: botlar backend ichida ishlaydi, bots/server.js kerak emas.');
  process.exit(0);
}

const bots = createBots(process.env);
if (!bots.length) {
  console.error('Hech qaysi bot tokeni sozlanmagan (.env: ADMIN/DRIVER/CARGO/SHOP_BOT_TOKEN).');
  process.exit(1);
}

for (const { type, bot } of bots) {
  // start() avval webhookni o'chiradi, keyin long polling boshlaydi.
  bot.start({ onStart: info => console.log(`✅ ${type} bot ishga tushdi: @${info.username}`) })
    .catch(e => { console.error(`${type} bot to'xtadi:`, e.message); process.exitCode = 1; });
}

const stop = () => { for (const { bot } of bots) bot.stop(); };
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
