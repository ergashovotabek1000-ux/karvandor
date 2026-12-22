// Real-mode side effects: Telegram alerts and the alert scheduler.

// Sends an alert to the driver's Telegram chat with a button that opens the
// driver Mini App. Failures are logged, never thrown: an alert must not fail
// the request or the tick that produced it.
function createTelegramNotifier({ token, fetch = globalThis.fetch, miniAppUrl }) {
  return {
    async send(msg) {
      if (!msg || !msg.telegram_id || !token) return;
      const body = {
        chat_id: msg.telegram_id,
        text: msg.text,
        reply_markup: { inline_keyboard: [[{ text: 'Reysni ochish', web_app: { url: `${miniAppUrl}/dl/kichik.html?bot=driver` } }]] },
      };
      try {
        const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
        });
        if (!res.ok) console.error('telegram sendMessage failed', res.status, await res.text?.().catch(() => ''));
      } catch (e) {
        console.error('telegram sendMessage error', e.message);
      }
    },
  };
}

// Advances real time once a minute: tick(0) moves vehicles to "now" and fires
// due alerts. A failed run is logged; the next interval runs regardless.
function startScheduler({ runner, intervalMs = 60000, setInterval = global.setInterval, clearInterval = global.clearInterval }) {
  const handle = setInterval(() => runner.run(s => s.tick(0)).catch(e => console.error('scheduler tick failed', e.message)), intervalMs);
  return { stop: () => clearInterval(handle) };
}

module.exports = { createTelegramNotifier, startScheduler };
