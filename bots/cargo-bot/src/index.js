/**
 * KARVANDOR — Cargo Bot
 * Yuk beruvchilar uchun
 */
require('dotenv').config({ path: '../../../.env' });

const { Bot, InlineKeyboard } = require('grammy');
const { startUrl, webAppKeyboard } = require('../../shared/start');

// Bir xil bot: lokal (long polling), serverda bots/server.js yoki backend webhook (/tg/cargo).
function createBot(token = process.env.CARGO_BOT_TOKEN) {
  const bot = new Bot(token);

  bot.command('start', async (ctx) => {
    const firstName = ctx.from.first_name || 'Mijoz';
    // Dilersiz yetkazish: zavod jo‘natmalari; taklif kodi /start orqali keladi.
    const keyboard = webAppKeyboard([
      ['📦 Yuk e\'lon qilish', process.env.CARGO_MINIAPP_URL],
      ['🏭 Jo‘natmalar', process.env.DEALERLESS_APP_URL && startUrl(ctx.match, process.env.DEALERLESS_APP_URL, 'cargo')],
    ]);

    await ctx.reply(
      `👋 Salom, ${firstName}!\n\n📦 <b>Karvandor — Yuk Beruvchi Platformasi</b>\n\n` +
      `Yuk tashish uchun transport topish endi oson!\n\n` +
      `✅ Yuk e\'lon qoldiring\n` +
      `✅ Mos transport toping\n` +
      `✅ Buyurtma holatini kuzating\n\n` +
      `Boshlash uchun tugmani bosing:`,
      { parse_mode: 'HTML', reply_markup: keyboard }
    );
  });

  bot.catch((err) => console.error('Cargo bot error:', err.message));

  return bot;
}

module.exports = { createBot };

if (require.main === module) {
  createBot().start({ onStart: () => console.log('📦 Cargo bot ishga tushdi (Long Polling)') });
}
