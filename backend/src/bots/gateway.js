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
 *
 * Haydovchi boti jonli joylashuvni ham qabul qiladi: haydovchi chatda "Joylashuv → Jonli joylashuvni ulashish"ni
 * tanlaydi, Telegram har bir yangilanishni edited_message sifatida yuboradi (Mini App yopiq bo'lsa ham, 8 soatgacha
 * yoki haydovchi to'xtatguncha). Har bir nuqta opts.onLocation orqali bazaga yoziladi (backend/scripts/start.js).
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

/** Haydovchi botida joylashuvni ulashish yo'riqnomasi (/joylashuv). */
const LIVE_HELP = "Jonli joylashuvni ulashish (ilova yopiq bo'lsa ham dispetcher mashinangizni xaritada ko'radi):\n\n"
  + "1. Shu chatda 📎 (qisqich) tugmasini bosing.\n2. «Joylashuv» → «Jonli joylashuvni ulashish».\n"
  + "3. Muddatini tanlang: reys davomiyligi yoki «To'xtatgunimcha».\n\nReys tugagach chatdagi «To'xtatish»ni bosing.";

/**
 * Joylashuv xabari (sof funksiya — test qilinadi): Telegram message → { tgId, lat, lng, accuracy, live, first } yoki null.
 * live — jonli joylashuv (live_period bor); first — jonli ulashishning birinchi xabari (edited emas).
 */
function locationOf(m, edited) {
  const loc = m && m.location;
  if (!loc || !m.from || !Number.isSafeInteger(m.from.id)) return null;
  const lat = Number(loc.latitude), lng = Number(loc.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const acc = Number(loc.horizontal_accuracy);
  const live = Number(loc.live_period) > 0;
  return { tgId: m.from.id, lat, lng, accuracy: Number.isFinite(acc) ? Math.round(acc) : null, live, first: !edited };
}

/** Joylashuv qabul qilingandan keyingi javob (faqat birinchi xabarga; jonli yangilanishlarga javob yo'q). */
function locationReply(result, loc) {
  if (!loc.first) return null;
  if (result === 'not_driver') return "Bu joylashuv saqlanmadi: Telegram akkauntingiz Karvandor'da haydovchi sifatida ro'yxatdan o'tmagan. Dispetcheringizga murojaat qiling.";
  if (result === 'error') return "Joylashuvni hozir saqlab bo'lmadi. Birozdan keyin qayta urinib ko'ring.";
  if (loc.live) return "✅ Jonli joylashuv ulandi. Dispetcher va yuk egasi mashinangizni xaritada ko'radi. Reys tugagach chatdagi «To'xtatish»ni bosing.";
  return "📍 Joylashuv saqlandi. Doimiy kuzatuv uchun jonli joylashuvni ulashing:\n\n" + LIVE_HELP;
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
  const wantsLocation = bot.key === 'driver' && typeof bot.onLocation === 'function';
  const allowed = wantsLocation ? ['message', 'edited_message'] : ['message'];
  const updates = await call('getUpdates', { offset, timeout: timeoutSec, allowed_updates: allowed });
  for (const u of updates) {
    offset = u.update_id + 1;
    const m = u.message || u.edited_message;
    if (!m || !m.chat) continue;
    const send = (r) => call('sendMessage', { chat_id: m.chat.id, ...r }).catch((e) => bot.log(`sendMessage: ${e.message}`));
    if (wantsLocation && m.location) {
      const loc = locationOf(m, !u.message);
      if (!loc) continue;
      let result;
      try { result = await bot.onLocation(loc); } catch (e) { bot.log(`joylashuv: ${e.message}`); result = 'error'; }
      const text = locationReply(result, loc);
      if (text) await send({ text });
      continue;
    }
    if (!u.message || typeof m.text !== 'string') continue;
    const cmd = m.text.trim().split(/[\s@]/)[0].toLowerCase();
    if (wantsLocation && cmd === '/joylashuv') { await send({ text: LIVE_HELP }); continue; }
    const r = replyFor(bot.key, m.text, bot.url);
    if (r) {
      if (wantsLocation && cmd === '/start') r.text += "\n\n📍 Reysda jonli joylashuvni ulashing: /joylashuv";
      await send(r);
    }
  }
  return offset;
}

/**
 * Botlarni ishga tushiradi. Qaytaradi: { bots: [{key, url}], stop() }.
 * opts.fetchImpl — test uchun; opts.log — konsol.
 */
function startGateway({ env = process.env, fetchImpl = globalThis.fetch, log = console.log, onLocation = null } = {}) {
  const bots = plannedBots(env);
  let stopped = false;
  for (const b of bots) {
    const title = ROLE_APPS[b.key].title;
    b.log = (msg) => log(`🤖 ${title} boti: ${msg}`);
    if (b.key === 'driver' && onLocation) b.onLocation = onLocation;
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

module.exports = { replyFor, plannedBots, pollOnce, startGateway, locationOf, locationReply, LIVE_HELP };
