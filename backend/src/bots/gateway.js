/**
 * Bot gateway: bitta jarayon barcha rol botlarini yuritadi (kod nusxalanmaydi).
 *
 * Har bir rol boti (backend/src/config/roleApps.js) uchun:
 *  - token .env dan olinadi (masalan DRIVER_BOT_TOKEN); token yo'q bo'lsa bot o'tkazib yuboriladi;
 *  - /start va /help — salomlashish va Mini App tugmasi; chat menyu tugmasi ham Mini App'ni ochadi;
 *  - yangilanishlar long polling bilan olinadi (webhook, ochiq port yoki domen sozlash shart emas).
 *
 * Telegram Bot API to'g'ridan-to'g'ri fetch bilan chaqiriladi — qo'shimcha kutubxona kerak emas.
 * Mini App manzili HTTPS bo'lishi shart (Telegram talabi): PUBLIC_URL=https://... yoki <KEY>_MINIAPP_URL.
 */
const { ROLE_APPS, botToken, miniAppUrl } = require('../config/roleApps');

const API = 'https://api.telegram.org';

/** /start va /help uchun javob (sof funksiya — test qilinadi). null = javob bermaymiz. */
function replyFor(key, text, url) {
  const app = ROLE_APPS[key];
  const cmd = String(text || '').trim().split(/[\s@]/)[0].toLowerCase();
  if (cmd !== '/start' && cmd !== '/help') return null;
  if (!url) {
    return { text: `${app.welcome}\n\nBu ilova hali tayyorlanmoqda. Tez orada shu yerda ochiladi.` };
  }
  const note = app.ready ? '' : "\n\n(Alohida ilova tayyorlanmoqda; hozircha umumiy admin panel ochiladi.)";
  return {
    text: cmd === '/help'
      ? `/start — ilovani ochish\n/help — yordam\n\nIlova pastdagi tugma yoki menyu tugmasi orqali ochiladi.`
      : `${app.welcome}${note}\n\nOchish uchun tugmani bosing:`,
    reply_markup: { inline_keyboard: [[{ text: app.button, web_app: { url } }]] },
  };
}

/** Qaysi botlar ishga tushadi: token bor va bir xil token ikki marta ishlatilmagan. */
function plannedBots(env = process.env) {
  const seen = new Set();
  const out = [];
  for (const key of Object.keys(ROLE_APPS)) {
    const token = botToken(key, env);
    if (!token || seen.has(token)) continue;
    seen.add(token);
    out.push({ key, token, url: miniAppUrl(key, env) });
  }
  return out;
}

function makeClient(token, fetchImpl) {
  return async (method, body) => {
    const res = await fetchImpl(`${API}/bot${token}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) {
      const err = new Error(data.description || `Telegram ${method}: ${res.status}`);
      err.code = data.error_code || res.status;
      throw err;
    }
    return data.result;
  };
}

/** Bitta getUpdates siklini bajaradi; keyingi offsetni qaytaradi (test uchun alohida). */
async function pollOnce(bot, call, offset, timeoutSec = 25) {
  const updates = await call('getUpdates', { offset, timeout: timeoutSec, allowed_updates: ['message'] });
  for (const u of updates) {
    offset = u.update_id + 1;
    const m = u.message;
    if (!m || !m.chat || typeof m.text !== 'string') continue;
    const r = replyFor(bot.key, m.text, bot.url);
    if (r) await call('sendMessage', { chat_id: m.chat.id, ...r }).catch((e) => bot.log(`sendMessage: ${e.message}`));
  }
  return offset;
}

/**
 * Botlarni ishga tushiradi. Qaytaradi: { bots: [{key, url}], stop() }.
 * opts.fetchImpl — test uchun; opts.log — konsol.
 */
function startGateway({ env = process.env, fetchImpl = globalThis.fetch, log = console.log } = {}) {
  const bots = plannedBots(env);
  let stopped = false;
  for (const b of bots) {
    const title = ROLE_APPS[b.key].title;
    b.log = (msg) => log(`🤖 ${title} boti: ${msg}`);
    const call = makeClient(b.token, fetchImpl);
    (async () => {
      try {
        const me = await call('getMe');
        b.username = me.username;
        if (b.url) {
          await call('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Ochish', web_app: { url: b.url } } });
        }
        b.log(`@${me.username} ishlayapti${b.url ? ` → ${b.url}` : ' (ilova manzili yo\'q: PUBLIC_URL=https://... kerak)'}`);
      } catch (e) {
        b.log(`ulanib bo'lmadi: ${e.message}`);
        return;
      }
      let offset = 0;
      let wait = 1000;
      while (!stopped) {
        try {
          offset = await pollOnce(b, call, offset);
          wait = 1000;
        } catch (e) {
          if (stopped) break;
          if (e.code === 409) b.log("boshqa joyda ham ishlayapti (eski bots/* jarayonini to'xtating)");
          else b.log(`xatolik: ${e.message}`);
          await new Promise((r) => setTimeout(r, wait));
          wait = Math.min(wait * 2, 60000);
        }
      }
    })();
  }
  return { bots: bots.map(({ key, url }) => ({ key, url })), stop: () => { stopped = true; } };
}

module.exports = { replyFor, plannedBots, pollOnce, startGateway };
