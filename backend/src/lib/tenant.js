/**
 * Tenant (kompaniya) izolyatsiyasi yordamchilari.
 *
 * Backend Supabase'ga SERVICE_KEY bilan ulanadi va RLS'ni chetlab o'tadi.
 * Shuning uchun har bir so'rov company_id bo'yicha shu yerda filtrlanadi.
 * Superadmin barcha kompaniyalarni ko'radi.
 */

function isSuperadmin(req) {
  return req.user?.role === 'superadmin';
}

/** Kompaniyaga bog'lanmagan foydalanuvchini to'xtatadi (superadmin bundan mustasno). */
function requireCompany(req, res, next) {
  if (isSuperadmin(req) || req.user?.companyId) return next();
  return res.status(403).json({ error: 'Foydalanuvchi kompaniyaga biriktirilmagan' });
}

/** Supabase query'ga company filtrini qo'shadi. */
function scoped(query, req, column = 'company_id') {
  if (isSuperadmin(req)) return query;
  return query.eq(column, req.user.companyId);
}

/** Body'dan faqat ruxsat etilgan maydonlarni oladi (mass assignment himoyasi). */
function pick(body, fields) {
  const out = {};
  for (const f of fields) {
    if (body && Object.prototype.hasOwnProperty.call(body, f)) out[f] = body[f];
  }
  return out;
}

module.exports = { isSuperadmin, requireCompany, scoped, pick };
