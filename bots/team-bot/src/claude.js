/**
 * Claude API bilan suhbat: bitta foydalanuvchi xabari -> agent javobi.
 * Operatsiya agenti uchun asboblar (tool use) siklini ham boshqaradi.
 */
const Anthropic = require('@anthropic-ai/sdk');
const { TOOL_DEFINITIONS, runTool, isDataAvailable } = require('./tools');

const client = new Anthropic(); // ANTHROPIC_API_KEY ni muhitdan o'qiydi

const MODEL = process.env.TEAM_BOT_MODEL || 'claude-opus-5-5';
const EFFORT = process.env.TEAM_BOT_EFFORT || 'medium'; // low | medium | high | xhigh | max
const MAX_TOOL_ROUNDS = 8;

/**
 * @param {object} agent           agents.js dagi agent
 * @param {Array}  messages        suhbat tarixi (shu funksiya ichida to'ldiriladi)
 * @returns {Promise<string>}      Telegramga yuboriladigan matn
 */
async function askAgent(agent, messages) {
  const useTools = agent.usesData && isDataAvailable();
  let system = agent.system;
  if (agent.usesData && !useTools) {
    system += "\n\nDiqqat: hozir ma'lumotlar bazasi ulanmagan (SUPABASE_URL / SUPABASE_SERVICE_KEY yo'q). Jonli raqamlarni bera olmasligingizni ayting.";
  }

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system,
      messages,
      ...(useTools ? { tools: TOOL_DEFINITIONS } : {}),
      output_config: { effort: EFFORT },
      cache_control: { type: 'ephemeral' },
      // Xavfsizlik filtri rad etsa, so'rov avtomatik boshqa modelda qayta ishlanadi
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });

    // To'liq content ni saqlaymiz (thinking/fallback bloklari ham kerak)
    messages.push({ role: 'assistant', content: response.content });

    if (response.stop_reason === 'refusal') {
      return "Kechirasiz, bu so'rovga javob bera olmayman. Savolni boshqacha shakllantirib ko'ring.";
    }

    if (response.stop_reason === 'tool_use') {
      const toolUses = response.content.filter((b) => b.type === 'tool_use');
      const results = await Promise.all(
        toolUses.map(async (tu) => {
          const { content, isError } = await runTool(tu.name, tu.input);
          return { type: 'tool_result', tool_use_id: tu.id, content, is_error: isError };
        })
      );
      messages.push({ role: 'user', content: results });
      continue;
    }

    const text = response.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('\n')
      .trim();

    if (response.stop_reason === 'max_tokens') {
      return (text || '') + '\n\n(Javob juda uzun bo\'lib, kesildi. "davom et" deb yozing.)';
    }
    return text || '(Bo\'sh javob)';
  }

  return "Ma'lumot yig'ish juda ko'p qadam talab qildi. Savolni aniqroq qilib bering.";
}

module.exports = { askAgent, MODEL };
