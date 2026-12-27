/**
 * KARVANDOR — Shop Bot (Do‘kon)
 * Do‘kon egalari: buyurtma berish, mashinani kuzatish, yukni qabul qilish.
 * Zavod yuborgan taklif havolasi: t.me/<bot>?start=<KOD>
 */
require('dotenv').config({ path: '../../../.env' });

const { Bot } = require('grammy');
const { startUrl, webAppKeyboard } = require('../../shared/start');

// Bir xil bot: lokal (long polling), serverda bots/server.js yoki backend webhook (/tg/shop).
function createBot(token = process.env.SHOP_BOT_TOKEN) {
  const bot = new Bot(token);

  bot.command('start', async (ctx) => {
    const firstName = ctx.from.first_name || 'Do‘kon egasi';
    const keyboard = webAppKeyboard([
      ['🏪 Ilovani ochish', process.env.DEALERLESS_APP_URL && startUrl(ctx.match, process.env.DEALERLESS_APP_URL, 'shop')],
    ]);
    await ctx.reply(
      `👋 Salom, ${firstName}!\n\n🏪 <b>Karvandor Do‘kon</b>\n\nBuyurtma bering, mashinani xaritada kuzating va yukni qabul qiling.`,
      { parse_mode: 'HTML', reply_markup: keyboard },
    );
  });

  bot.catch((err) => console.error('Shop bot error:', err.message));

  return bot;
}

module.exports = { createBot };

if (require.main === module) {
  createBot().start({ onStart: () => console.log('🏪 Shop bot ishga tushdi (Long Polling)') });
}
