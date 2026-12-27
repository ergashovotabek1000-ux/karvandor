/**
 * KARVANDOR — Driver Bot
 * Haydovchilar uchun Telegram Mini App
 */
require('dotenv').config({ path: '../../../.env' });

const { Bot, InlineKeyboard } = require('grammy');
const { startUrl, webAppKeyboard } = require('../../shared/start');

// Bir xil bot: lokal (long polling), serverda bots/server.js yoki backend webhook (/tg/driver).
// Joylashuv backendga: POST ${BACKEND_URL}/api/dl/internal/location (BOT_INTERNAL_SECRET bilan).
function createBot(token = process.env.DRIVER_BOT_TOKEN, {
  fetch = globalThis.fetch,
  backendUrl = process.env.BACKEND_URL || 'http://localhost:3000',
  secret = process.env.BOT_INTERNAL_SECRET,
} = {}) {
  const bot = new Bot(token);

  // ── Joylashuv (oddiy yoki Jonli joylashuv) ───────
  // Mini App yopilsa ham haydovchi joyi kelib turadi: Live Location har
  // yangilanishi edited_message bo'lib keladi va backendga yoziladi.
  const forward = async (ctx, msg, first) => {
    const loc = msg.location;
    const body = { telegram_id: ctx.from.id, lat: loc.latitude, lng: loc.longitude, accuracy: loc.horizontal_accuracy ?? null, live: Boolean(loc.live_period) };
    let status = 0;
    try {
      if (!secret) throw new Error('BOT_INTERNAL_SECRET sozlanmagan');
      const res = await fetch(`${String(backendUrl).replace(/\/+$/, '')}/api/dl/internal/location`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-karvandor-bot-secret': secret },
        body: JSON.stringify(body),
      });
      status = res.status;
    } catch (e) {
      console.error('Driver bot location forward failed:', e.message);
    }
    if (!first) return; // jonli yangilanishlarga javob yozilmaydi
    if (status === 200) {
      await ctx.reply(body.live
        ? '📍 Jonli joylashuv qabul qilindi. Ilova yopiq bo‘lsa ham do‘kon va dispecher mashinangizni ko‘radi.'
        : '📍 Joylashuv qabul qilindi. Doimiy kuzatuv uchun «Jonli joylashuvni ulashish»ni tanlang (📎 → Joylashuv).');
    } else if (status === 403) {
      await ctx.reply('⛔ Hisobingiz bloklangan yoki haydovchi emassiz.');
    } else if (status === 404) {
      await ctx.reply('Siz hali ro‘yxatdan o‘tmagansiz. Korxonangizdan taklif havolasini so‘rang.');
    } else {
      await ctx.reply('⚠️ Joylashuvni hozir saqlab bo‘lmadi. Birozdan keyin yana urinib ko‘ring.');
    }
  };
  bot.on('message:location', ctx => forward(ctx, ctx.message, true));
  bot.on('edited_message:location', ctx => forward(ctx, ctx.editedMessage, false));

  bot.command('joylashuv', ctx => ctx.reply(
    '📍 <b>Jonli joylashuvni yoqish</b>\n\n1. Pastdagi 📎 tugmasini bosing\n2. «Joylashuv»ni tanlang\n3. «Jonli joylashuvni ulashish» → 8 soat\n\nShunda ilova yopiq yoki telefon qulflangan bo‘lsa ham mashinangiz xaritada ko‘rinadi.',
    { parse_mode: 'HTML' },
  ));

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
