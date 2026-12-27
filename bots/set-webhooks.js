/**
 * KARVANDOR — botlarni webhook rejimiga o'tkazish (BOT_MODE=webhook uchun).
 * Har bir tokeni bor bot uchun Telegram'ga manzil beradi:
 *   ${DEALERLESS_APP_URL}/tg/<bot>   va maxfiy kalit WEBHOOK_SECRET.
 * Ishlatish:  node bots/set-webhooks.js           — o'rnatish
 *             node bots/set-webhooks.js --delete  — long pollingga qaytish
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { enabledBots } = require('./shared/registry');

async function main() {
  const del = process.argv.includes('--delete');
  const base = String(process.env.DEALERLESS_APP_URL || '').replace(/\/+$/, '');
  const secret = process.env.WEBHOOK_SECRET || '';
  if (!del && (!/^https:\/\//.test(base) || secret.length < 16 || !/^[A-Za-z0-9_-]+$/.test(secret))) {
    console.error('DEALERLESS_APP_URL https:// bilan, WEBHOOK_SECRET esa kamida 16 belgi (harf, raqam, _ yoki -) bo\'lishi kerak.');
    process.exit(1);
  }
  for (const { type, token } of enabledBots(process.env)) {
    const method = del ? 'deleteWebhook' : 'setWebhook';
    const body = del ? {} : { url: `${base}/tg/${type}`, secret_token: secret, allowed_updates: ['message', 'edited_message', 'callback_query'] };
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const out = await res.json().catch(() => ({}));
    console.log(`${type}: ${out.ok ? 'OK' : `XATO ${out.description || res.status}`}`);
  }
}

main().catch(e => { console.error(e.message); process.exit(1); });
