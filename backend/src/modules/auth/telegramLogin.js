/**
 * Telegram Mini App orqali kirish (rolga qarab).
 *
 * 1. initData qaysi bot tokeni bilan imzolanganini aniqlaymiz (har bir rol boti o'z tokeniga ega).
 *    Imzo qaysi botdan kelganini isbotlaydi — mijoz yuborgan botType faqat maslahat (qaysi tokenni birinchi sinash).
 * 2. Foydalanuvchini users jadvalidan topamiz.
 * 3. Foydalanuvchi roli shu bot uchun ruxsat etilganmi — tekshiramiz (masalan, haydovchi rahbar botiga kira olmaydi).
 *
 * DEMO rejimida (ALLOW_INSECURE_DEV_AUTH) imzo tekshirilmaydi; rol tekshiruvi botType bo'yicha baribir ishlaydi.
 */
const jwt = require('jsonwebtoken');
const { verifyTelegramInitData } = require('../../middleware/auth');
const { insecureDevAuthAllowed } = require('../../lib/env');
const { ROLE_APPS, ROLE_TITLES, botToken, roleAllowed } = require('../../config/roleApps');

/**
 * initData'ni tekshiradi. Natija: { ok: true, app, tg } yoki { ok: false, status, error, code? }.
 * opts.hint — mijoz aytgan botType; opts.only — faqat shu ilovalar (masalan ['shop'] ro'yxatdan o'tish uchun).
 */
function verifyInitData(initData, { hint, only, env = process.env } = {}) {
  if (typeof initData !== 'string' || !initData || initData.length > 4096) return { ok: false, status: 400, error: 'initData kerak' };
  const keys = Object.keys(ROLE_APPS).filter((k) => !only || only.includes(k));
  if (hint && ROLE_APPS[hint]) keys.sort((a, b) => (b === hint) - (a === hint));
  let app;
  if (insecureDevAuthAllowed(env)) {
    app = hint && keys.includes(hint) ? hint : keys[0];
  } else {
    app = keys.find((k) => {
      const t = botToken(k, env, { forAuth: true });
      return t && verifyTelegramInitData(initData, t);
    });
    if (!app) return { ok: false, status: 401, error: "initData noto'g'ri" };
    const authDate = Number(new URLSearchParams(initData).get('auth_date'));
    const maxAge = Number(env.TELEGRAM_AUTH_MAX_AGE_SEC) || 24 * 3600;
    if (!authDate || Date.now() / 1000 - authDate > maxAge) {
      return { ok: false, status: 401, error: "initData eskirgan, Mini App'ni qayta oching" };
    }
  }
  let tg;
  try { tg = JSON.parse(new URLSearchParams(initData).get('user') || '{}'); } catch { tg = {}; }
  if (!Number.isSafeInteger(tg.id)) return { ok: false, status: 400, error: 'Telegram foydalanuvchisi aniqlanmadi' };
  return { ok: true, app, tg };
}

/** POST /api/auth/telegram  { initData, botType? } → { token, user, app } */
function telegramLoginRoute(db) {
  return async (req, res) => {
    try {
      const { initData, botType } = req.body || {};
      const v = verifyInitData(initData, { hint: typeof botType === 'string' ? botType : undefined });
      if (!v.ok) return res.status(v.status).json({ error: v.error });
      const { rows } = await db.query(
        'SELECT id, role, company_id, full_name FROM users WHERE telegram_id = $1 AND is_active IS NOT FALSE', [v.tg.id]);
      if (!rows[0]) return res.status(404).json({ error: 'Foydalanuvchi topilmadi', code: 'NOT_REGISTERED', app: v.app });
      const u = rows[0];
      if (!roleAllowed(v.app, u.role)) {
        const allowed = ROLE_APPS[v.app].roles.map((r) => ROLE_TITLES[r] || r).join(', ');
        return res.status(403).json({
          code: 'ROLE_MISMATCH', app: v.app, role: u.role,
          error: `Bu bot faqat ${allowed} uchun. Sizning rolingiz: ${ROLE_TITLES[u.role] || u.role}. O'z rolingiz botini oching.`,
        });
      }
      const token = jwt.sign({ userId: u.id, telegramId: v.tg.id, role: u.role, companyId: u.company_id, app: v.app },
                             process.env.JWT_SECRET, { expiresIn: '24h' });
      res.json({ token, user: u, app: v.app });
    } catch (e) {
      console.error('Auth:', e.message);
      res.status(500).json({ error: 'Server xatoligi' });
    }
  };
}

module.exports = { verifyInitData, telegramLoginRoute };
