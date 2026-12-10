/**
 * KARVANDOR — Team Bot
 * Startap jamoasi uchun AI agentlar Telegramda:
 *   /strategiya  /marketing  /sotuv  /cto  /operatsiya
 *
 * Faqat ruxsat berilgan Telegram ID lar foydalana oladi
 * (TEAM_BOT_ALLOWED_IDS va SUPERADMIN_TELEGRAM_ID).
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const { Bot } = require('grammy');
const { AGENTS, DEFAULT_AGENT } = require('./agents');

if (!process.env.TEAM_BOT_TOKEN) {
  throw new Error("TEAM_BOT_TOKEN .env faylida bo'lishi kerak (@BotFather dan oling)");
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.warn('⚠️ ANTHROPIC_API_KEY topilmadi — agentlar javob bera olmaydi.');
}

const { askAgent, MODEL } = require('./claude');

const bot = new Bot(process.env.TEAM_BOT_TOKEN);

// ── Ruxsat ────────────────────────────────────
const ALLOWED_IDS = new Set(
  [process.env.SUPERADMIN_TELEGRAM_ID, ...(process.env.TEAM_BOT_ALLOWED_IDS || '').split(',')]
    .map((s) => (s || '').trim())
    .filter(Boolean)
);

bot.use(async (ctx, next) => {
  const id = ctx.from?.id;
  if (id && ALLOWED_IDS.has(String(id))) return next();
  if (ctx.chat?.type === 'private') {
    await ctx.reply(
      `⛔ Bu bot faqat Karvandor jamoasi uchun.\n\nSizning Telegram ID: ${id}\n` +
        `Kirish uchun administrator bu ID ni TEAM_BOT_ALLOWED_IDS ga qo'shishi kerak.`
    );
  }
});

// ── Suhbat holati (xotirada) ──────────────────
// chatId -> { agentKey, messages, busy }
const MAX_HISTORY_MESSAGES = 40;
const sessions = new Map();

function getSession(chatId) {
  if (!sessions.has(chatId)) {
    sessions.set(chatId, { agentKey: DEFAULT_AGENT, messages: [], busy: false });
  }
  return sessions.get(chatId);
}

function agentList() {
  return Object.values(AGENTS)
    .map((a) => `${a.emoji} /${a.command} — ${a.title}\n    ${a.description}`)
    .join('\n');
}

// ── Telegram yordamchilari ────────────────────
const TG_LIMIT = 4000;
function splitText(text) {
  const parts = [];
  let rest = text;
  while (rest.length > TG_LIMIT) {
    let cut = rest.lastIndexOf('\n', TG_LIMIT);
    if (cut < TG_LIMIT / 2) cut = TG_LIMIT;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\n+/, '');
  }
  if (rest) parts.push(rest);
  return parts;
}

async function handleQuestion(ctx, question) {
  const session = getSession(ctx.chat.id);
  if (session.busy) {
    await ctx.reply('⏳ Oldingi savolingizga javob tayyorlanmoqda, biroz kuting.');
    return;
  }

  if (session.messages.length >= MAX_HISTORY_MESSAGES) {
    session.messages = [];
    await ctx.reply('ℹ️ Suhbat juda uzun bo\'ldi — yangi suhbat boshlandi.');
  }

  const agent = AGENTS[session.agentKey];
  const checkpoint = session.messages.length;
  session.messages.push({ role: 'user', content: question });
  session.busy = true;

  const typing = setInterval(() => ctx.replyWithChatAction('typing').catch(() => {}), 4500);
  ctx.replyWithChatAction('typing').catch(() => {});

  try {
    const answer = await askAgent(agent, session.messages);
    for (const part of splitText(`${agent.emoji} ${answer}`)) {
      await ctx.reply(part);
    }
  } catch (err) {
    // Muvaffaqiyatsiz navbatni tarixdan olib tashlaymiz
    session.messages.length = checkpoint;
    console.error('Agent error:', err);
    await ctx.reply('⚠️ Agent javob bera olmadi. Birozdan keyin qayta urinib ko\'ring.');
  } finally {
    clearInterval(typing);
    session.busy = false;
  }
}

// ── Buyruqlar ─────────────────────────────────
bot.command('start', async (ctx) => {
  const name = ctx.from.first_name || 'Jamoa a\'zosi';
  await ctx.reply(
    `👋 Salom, ${name}!\n\n🤖 Karvandor jamoasi AI agentlari:\n\n${agentList()}\n\n` +
      `Agentni tanlang (masalan /marketing) va savolingizni yozing.\n` +
      `Tez so'rash: /sotuv yuk egasiga birinchi xabar yozib ber\n\n` +
      `/yangi — suhbatni tozalash\n/agentlar — ro'yxat\n/holat — joriy agent`
  );
});

bot.command('agentlar', (ctx) => ctx.reply(`🤖 Agentlar:\n\n${agentList()}`));

bot.command('yangi', async (ctx) => {
  const session = getSession(ctx.chat.id);
  session.messages = [];
  await ctx.reply(`🧹 Suhbat tozalandi. Joriy agent: ${AGENTS[session.agentKey].emoji} ${AGENTS[session.agentKey].title}`);
});

bot.command('holat', async (ctx) => {
  const session = getSession(ctx.chat.id);
  const agent = AGENTS[session.agentKey];
  await ctx.reply(
    `Joriy agent: ${agent.emoji} ${agent.title}\nSuhbatdagi xabarlar: ${session.messages.length}\nModel: ${MODEL}`
  );
});

for (const [key, agent] of Object.entries(AGENTS)) {
  bot.command(agent.command, async (ctx) => {
    const session = getSession(ctx.chat.id);
    if (session.busy) {
      await ctx.reply('⏳ Oldingi savolingizga javob tayyorlanmoqda, biroz kuting.');
      return;
    }
    if (session.agentKey !== key) {
      session.agentKey = key;
      session.messages = []; // har bir agentning o'z suhbati
    }
    const question = (ctx.match || '').trim();
    if (question) {
      handleQuestion(ctx, question); // kutmaymiz — boshqa xabarlar to'xtab qolmasin
    } else {
      await ctx.reply(`${agent.emoji} ${agent.title} tayyor.\n${agent.description}\n\nSavolingizni yozing.`);
    }
  });
}

bot.on('message:text', (ctx) => {
  if (ctx.message.text.startsWith('/')) {
    return ctx.reply('Noma\'lum buyruq. /agentlar ni bosing.');
  }
  handleQuestion(ctx, ctx.message.text); // kutmaymiz — boshqa xabarlar to'xtab qolmasin
});

bot.catch((err) => console.error('Team bot error:', err.message));

// ── Ishga tushirish (long polling — local va Railway worker uchun) ──
bot.api
  .setMyCommands([
    ...Object.values(AGENTS).map((a) => ({ command: a.command, description: a.title })),
    { command: 'yangi', description: 'Suhbatni tozalash' },
    { command: 'agentlar', description: 'Agentlar ro\'yxati' },
    { command: 'holat', description: 'Joriy agent' },
  ])
  .catch((e) => console.warn('setMyCommands:', e.message));

bot.start({
  onStart: (me) => console.log(`🤖 Team bot @${me.username} ishga tushdi (agentlar: ${Object.keys(AGENTS).join(', ')})`),
});
