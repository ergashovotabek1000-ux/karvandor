// The dealerless Mini App URL a bot's /start button opens.
// `/start AB12CD34` (an invite deep link t.me/<bot>?start=AB12CD34) passes the
// code on as ?startapp=, which the app sends with the Telegram login.
const CODE = /^[A-Z0-9]{8}$/;

function startUrl(match, appUrl, botType) {
  const base = `${String(appUrl || '').replace(/\/+$/, '')}/dl/index.html?bot=${botType}`;
  const code = String(match || '').trim();
  return CODE.test(code) ? `${base}&startapp=${code}` : base;
}

// reply_markup for /start: one web_app button per row; a button whose URL env
// var is unset is left out (Telegram rejects a message with an empty URL).
function webAppKeyboard(buttons) {
  return { inline_keyboard: buttons.filter(([, url]) => url).map(([text, url]) => [{ text, web_app: { url } }]) };
}

module.exports = { startUrl, webAppKeyboard };
