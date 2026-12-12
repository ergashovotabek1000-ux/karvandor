/**
 * KARVANDOR — Driver Bot
 * Haydovchilar uchun Telegram Mini App
 */
require('dotenv').config({ path: '../../../.env' });

const { Bot, InlineKeyboard } = require('grammy');

const bot = new Bot(process.env.DRIVER_BOT_TOKEN);

// ── /start ────────────────────────────────────
bot.command('start', async (ctx) => {
  const args = ctx.match; // /start <company_invite_code>
  const firstName = ctx.from.first_name || 'Haydovchi';

  const keyboard = new InlineKeyboard()
    .webApp('🚛 Ilovani ochish', process.env.DRIVER_MINIAPP_URL);

  let welcomeText = `👋 Salom, ${firstName}!\n\n🚛 <b>Karvandor Haydovchi Ilovasi</b>\n\n`;

  if (args) {
    // Kompaniya taklif kodi bilan kelgan
    welcomeText += `📋 Kompaniya taklifini qabul qildingiz.\nIlovani ochib ro\'yxatdan o\'ting:`;
  } else {
    welcomeText += `Yuk topish, safar boshqarish va hujjatlarni kuzatish uchun ilovani oching:`;
  }

  await ctx.reply(welcomeText, {
    parse_mode: 'HTML',
    reply_markup: keyboard,
  });
});

// ── /sos ──────────────────────────────────────
bot.command('sos', async (ctx) => {
  const chatId = ctx.from.id;
  try {
    // Backend ga SOS yuborish
    await fetch(`${process.env.BACKEND_URL || 'http://localhost:3000'}/api/drivers/sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ telegramId: chatId }),
    });
    await ctx.reply(
      '🆘 <b>SOS signal yuborildi!</b>\n\nDispetcher siz bilan tez orada bog\'lanadi.\nTinch bo\'ling, yordam yolida!',
      { parse_mode: 'HTML' }
    );
  } catch {
    await ctx.reply('⚠️ SOS yuborishda xatolik. Dispetcherga to\'g\'ridan to\'g\'ri qo\'ng\'iroq qiling.');
  }
});

// ── /trip ─────────────────────────────────────
bot.command('trip', async (ctx) => {
  const keyboard = new InlineKeyboard()
    .webApp('🗺️ Joriy safarni ko\'rish', `${process.env.DRIVER_MINIAPP_URL}?page=trip`);
  await ctx.reply('Joriy safaringizni ko\'rish:', { reply_markup: keyboard });
});

bot.catch((err) => console.error('Driver bot error:', err.message));

// LEGACY (TASK-022): bu paket ishlatilmaydi. Hozirgi rol botlari — backend/src/bots/gateway.js (npm start).
// Production'da bu bot hech qanday update qabul qilmaydi: backend'dagi /webhook marshruti olib tashlangan
// (SEC-R18-01) va bu export'ni hech kim chaqirmaydi.
if (process.env.NODE_ENV === 'production') {
  module.exports = bot;
} else {
  bot.start({ onStart: () => console.log('🚛 Driver bot ishga tushdi (Long Polling)') });
}
