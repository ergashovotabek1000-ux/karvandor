// Test helper: build Telegram Mini App initData signed the way Telegram does.
const crypto = require('crypto');

function makeInitData(botToken, { user, auth_date = Math.floor(Date.now() / 1000), start_param, hash } = {}) {
  const p = new URLSearchParams();
  p.set('auth_date', String(auth_date));
  if (user) p.set('user', JSON.stringify(user));
  if (start_param) p.set('start_param', start_param);
  const dcs = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  p.set('hash', hash || crypto.createHmac('sha256', secret).update(dcs).digest('hex'));
  return p.toString();
}

module.exports = { makeInitData };
