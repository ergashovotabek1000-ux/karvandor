/**
 * KARVANDOR — Cargo Bot
 * Yuk beruvchilar uchun
 */
require('dotenv').config({ path: '../../../.env' });

const { Bot, InlineKeyboard } = require('grammy');

const bot = new Bot(process.env.CARGO_BOT_TOKEN);

bot.command('start', async (ctx) => {
  const firstName = ctx.from.first_name || 'Mijoz';
  const keyboard = new InlineKeyboard()
    .webApp('📦 Yuk e\'lon qilish', process.env.CARGO_MINIAPP_URL);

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

// LEGACY (TASK-022): bu paket ishlatilmaydi. Hozirgi rol botlari — backend/src/bots/gateway.js (npm start).
// Production'da bu bot hech qanday update qabul qilmaydi: backend'dagi /webhook marshruti olib tashlangan
// (SEC-R18-01) va bu export'ni hech kim chaqirmaydi.
if (process.env.NODE_ENV === 'production') {
  module.exports = bot;
} else {
  bot.start({ onStart: () => console.log('📦 Cargo bot ishga tushdi (Long Polling)') });
}
