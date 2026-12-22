/**
 * KARVANDOR — Admin Bot
 * Dispatcher, Kompaniya Rahbari, Superadmin uchun
 *
 * Grammy.js: https://grammy.dev
 */
require('dotenv').config({ path: '../../../.env' });

const { Bot, InlineKeyboard } = require('grammy');
const { startUrl, webAppKeyboard } = require('../../shared/start');

const bot = new Bot(process.env.ADMIN_BOT_TOKEN);

// ── /start ────────────────────────────────────
bot.command('start', async (ctx) => {
  const user = ctx.from;
  const firstName = user.first_name || 'Foydalanuvchi';

  // Dilersiz yetkazish: dispecher va superadmin; taklif kodi /start orqali keladi.
  const keyboard = webAppKeyboard([
    ['📊 Admin Panelini ochish', process.env.ADMIN_MINIAPP_URL],
    ['🧭 Dispecher', process.env.DEALERLESS_APP_URL && startUrl(ctx.match, process.env.DEALERLESS_APP_URL, 'admin')],
  ]);

  await ctx.reply(
    `👋 Salom, ${firstName}!\n\n` +
    `🏢 <b>Karvandor Admin Paneli</b>\n\n` +
    `Bu bot orqali siz:\n` +
    `• Buyurtmalarni boshqarishingiz\n` +
    `• Haydovchilarni nazorat qilishingiz\n` +
    `• Smart Match alertlarini olishingiz mumkin\n\n` +
    `Panelni ochish uchun quyidagi tugmani bosing:`,
    {
      parse_mode: 'HTML',
      reply_markup: keyboard,
    }
  );
});

// ── /help ─────────────────────────────────────
bot.command('help', async (ctx) => {
  await ctx.reply(
    `📋 <b>Buyruqlar:</b>\n\n` +
    `/start — Panelni ochish\n` +
    `/status — Tizim holati\n` +
    `/help — Yordam`,
    { parse_mode: 'HTML' }
  );
});

// ── /status ───────────────────────────────────
bot.command('status', async (ctx) => {
  try {
    const res = await fetch(`${process.env.BACKEND_URL || 'http://localhost:3000'}/health`);
    const data = await res.json();
    await ctx.reply(`✅ Tizim ishlayapti\nVaqt: ${new Date(data.time).toLocaleString('uz-UZ')}`);
  } catch {
    await ctx.reply('⚠️ Backend bilan bog\'lanib bo\'lmadi');
  }
});

// ── Xatoliklar ────────────────────────────────
bot.catch((err) => {
  console.error('Admin bot error:', err.message);
});

// ── Ishga tushirish ───────────────────────────
// Development: Long polling (server kerak emas)
// Production: Webhook (Express serverda)

if (process.env.NODE_ENV === 'production') {
  // Webhook Express serveri orqali ishlaydi (backend/src/routes/webhook.js)
  console.log('🤖 Admin bot — Webhook rejimida');
  // Bot ni export qilamiz, webhook handler chaqiradi
  module.exports = bot;
} else {
  // Local development uchun Long Polling
  bot.start({ onStart: () => console.log('🤖 Admin bot ishga tushdi (Long Polling)') });
}
