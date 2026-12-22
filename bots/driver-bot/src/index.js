/**
 * KARVANDOR — Driver Bot
 * Haydovchilar uchun Telegram Mini App
 */
require('dotenv').config({ path: '../../../.env' });

const { Bot, InlineKeyboard } = require('grammy');
const { startUrl, webAppKeyboard } = require('../../shared/start');

// Bir xil bot: lokal (long polling), serverda bots/server.js yoki backend webhook (/tg/driver).
function createBot(token = process.env.DRIVER_BOT_TOKEN) {
  const bot = new Bot(token);

  // ── /start ────────────────────────────────────
  bot.command('start', async (ctx) => {
    const args = ctx.match; // /start <company_invite_code>
    const firstName = ctx.from.first_name || 'Haydovchi';

    // Dilersiz yetkazish: reyslar; korxona taklif kodi /start orqali keladi.
    const keyboard = webAppKeyboard([
      ['🚛 Ilovani ochish', process.env.DRIVER_MINIAPP_URL],
      ['🚚 Reyslar', process.env.DEALERLESS_APP_URL && startUrl(args, process.env.DEALERLESS_APP_URL, 'driver')],
    ]);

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

  return bot;
}

module.exports = { createBot };

if (require.main === module) {
  createBot().start({ onStart: () => console.log('🚛 Driver bot ishga tushdi (Long Polling)') });
}
