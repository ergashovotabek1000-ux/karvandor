/**
 * Telegram Webhook endpoint
 * Barcha 3 bot shu yerga update yuboradi
 * URL: POST /webhook/:botType  (admin|driver|cargo)
 */
const crypto = require('crypto');
const router = require('express').Router();

/**
 * X-Telegram-Bot-Api-Secret-Token sarlavhasini tekshirish (SEC-007).
 * Secret sozlanmagan bo'lsa — HAMMA so'rov rad etiladi (fail-closed). Production'da secretsiz server
 * umuman ishga tushmaydi (lib/env.js checkEnv, scripts/start.js).
 * Solishtirish doimiy vaqtda (uzunlik ham oshkor bo'lmasligi uchun sha256 digest'lari solishtiriladi).
 */
function webhookSecretOk(header, expected = process.env.WEBHOOK_SECRET) {
  if (!expected || typeof header !== 'string' || !header) return false;
  const a = crypto.createHash('sha256').update(header).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

// Qaysi bot token kelganligini tekshirish
function getBotToken(botType) {
  const map = {
    admin:  process.env.ADMIN_BOT_TOKEN,
    driver: process.env.DRIVER_BOT_TOKEN,
    cargo:  process.env.CARGO_BOT_TOKEN,
  };
  return map[botType];
}

router.post('/:botType', async (req, res) => {
  const { botType } = req.params;
  const update = req.body;

  if (!['admin','driver','cargo'].includes(botType)) {
    return res.status(400).send('Unknown bot');
  }

  // Webhook secret MAJBURIY (SEC-007): sozlanmagan yoki mos kelmasa — 403
  if (!webhookSecretOk(req.headers['x-telegram-bot-api-secret-token'])) {
    return res.status(403).send('Forbidden');
  }

  // Webhookga darhol 200 qaytarish (Telegram kutmaydi)
  res.sendStatus(200);

  // Update ni bot handleriga yuborish (async, non-blocking)
  try {
    if (botType === 'admin')  await handleAdminUpdate(update);
    if (botType === 'driver') await handleDriverUpdate(update);
    if (botType === 'cargo')  await handleCargoUpdate(update);
  } catch (err) {
    console.error(`${botType} webhook error:`, err.message);
  }
});

// ── Admin Bot Handler ─────────────────────────
async function handleAdminUpdate(update) {
  const msg = update.message;
  if (!msg) return;

  const chatId = msg.chat.id;
  const text   = msg.text || '';

  if (text === '/start') {
    await sendMessage(process.env.ADMIN_BOT_TOKEN, chatId,
      `🏢 Karvandor Admin Paneli\n\nQuyidagi tugmani bosib panelni oching:`,
      {
        inline_keyboard: [[{
          text: '📊 Panelni ochish',
          web_app: { url: process.env.ADMIN_MINIAPP_URL }
        }]]
      }
    );
  }
}

// ── Driver Bot Handler ────────────────────────
async function handleDriverUpdate(update) {
  const msg = update.message;
  if (!msg) return;

  const chatId = msg.chat.id;
  const text   = msg.text || '';

  if (text === '/start') {
    await sendMessage(process.env.DRIVER_BOT_TOKEN, chatId,
      `🚛 Karvandor Haydovchi Ilovasi\n\nQuyidagi tugmani bosib ilovani oching:`,
      {
        inline_keyboard: [[{
          text: '🚛 Ilovani ochish',
          web_app: { url: process.env.DRIVER_MINIAPP_URL }
        }]]
      }
    );
  }

  if (text === '/sos') {
    // SOS signal - kompaniyaga xabar yuborish
    const supabase = require('../../db/supabase');
    const { data: user } = await supabase
      .from('users').select('*, drivers(*)')
      .eq('telegram_id', chatId).single();

    if (user) {
      // Dispetcherlarga xabar
      await supabase.from('notifications').insert({
        company_id: user.company_id,
        target_role: 'dispatcher',
        type: 'sos',
        title: '🆘 SOS Signal!',
        body: `${user.full_name} SOS signal yubordi!`,
        data: { driverId: user.drivers?.[0]?.id, telegramId: chatId },
      });
    }
    await sendMessage(process.env.DRIVER_BOT_TOKEN, chatId, '🆘 SOS signal yuborildi! Dispetcher siz bilan bog\'lanadi.');
  }
}

// ── Cargo Bot Handler ─────────────────────────
async function handleCargoUpdate(update) {
  const msg = update.message;
  if (!msg) return;

  const chatId = msg.chat.id;
  const text   = msg.text || '';

  if (text === '/start') {
    await sendMessage(process.env.CARGO_BOT_TOKEN, chatId,
      `📦 Karvandor — Yuk Beruvchi Platformasi\n\nQuyidagi tugmani bosib ilovani oching:`,
      {
        inline_keyboard: [[{
          text: '📦 Ilovani ochish',
          web_app: { url: process.env.CARGO_MINIAPP_URL }
        }]]
      }
    );
  }
}

// ── Helper: Telegram xabar yuborish ──────────
async function sendMessage(botToken, chatId, text, replyMarkup) {
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        reply_markup: replyMarkup || undefined,
      }),
    });
  } catch (e) {
    console.error('sendMessage error:', e.message);
  }
}

module.exports = router;
module.exports.webhookSecretOk = webhookSecretOk;
