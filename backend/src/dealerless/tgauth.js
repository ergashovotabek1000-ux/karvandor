// Telegram Mini App initData verification and the backend's own JWT.
// https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const MAX_AGE_SEC = 86400;

function verifyInitData(initData, botToken, nowSec = Math.floor(Date.now() / 1000)) {
  const params = new URLSearchParams(initData || '');
  const hash = params.get('hash');
  if (!hash || !botToken) return { ok: false, reason: 'BAD_HASH' };
  params.delete('hash');
  const dcs = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = crypto.createHmac('sha256', secret).update(dcs).digest();
  const given = Buffer.from(hash, 'hex');
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return { ok: false, reason: 'BAD_HASH' };
  const authDate = Number(params.get('auth_date'));
  if (!authDate || nowSec - authDate > MAX_AGE_SEC) return { ok: false, reason: 'EXPIRED' };
  let user = null;
  try { user = JSON.parse(params.get('user') || 'null'); } catch { user = null; }
  if (!user || !user.id) return { ok: false, reason: 'NO_USER' };
  return { ok: true, user, startParam: params.get('start_param') || null };
}

function signToken(user, secret) {
  return jwt.sign({ sub: user.id, role: user.role, company_id: user.company_id ?? null }, secret, { expiresIn: '24h' });
}

function readToken(header, secret) {
  const m = /^Bearer (.+)$/.exec(header || '');
  if (!m) return null;
  try { return jwt.verify(m[1], secret); } catch { return null; }
}

module.exports = { verifyInitData, signToken, readToken, MAX_AGE_SEC };
