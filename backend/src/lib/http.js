/**
 * Yangi API modullari (marketplace, driver) uchun umumiy kiritish tekshiruvlari.
 * Biznes qoidalari Postgres funksiyalarida; bu yerda faqat shakl va turlar tekshiriladi.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function bad(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

/** p_ctx faqat JWT'dan (body'dan emas) */
const ctx = (req) => ({ company_id: req.user.companyId || null, user_id: req.user.userId, role: req.user.role });

function uuid(value, field) {
  if (typeof value !== 'string' || !UUID_RE.test(value)) throw bad(`${field} noto'g'ri`);
  return value;
}
function num(value, field, { optional = false } = {}) {
  if ((value === undefined || value === null || value === '') && optional) return null;
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) throw bad(`${field} son bo'lishi kerak`);
  return n;
}
function text(value, field, { optional = true, max = 500 } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return null;
    throw bad(`${field} kiritilishi shart`);
  }
  if (typeof value !== 'string' || value.length > max) throw bad(`${field} noto'g'ri`);
  return value;
}
function obj(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad(`${field} obyekt bo'lishi kerak`);
  return value;
}
function arr(value, field, max = 200) {
  if (!Array.isArray(value) || value.length > max) throw bad(`${field} ro'yxat bo'lishi kerak`);
  return value;
}
function idemKey(req) {
  const key = req.get('Idempotency-Key');
  if (!key) return null;
  if (key.length > 100) throw bad('Idempotency-Key juda uzun');
  return key;
}

/** async handler + URL parametrlari UUID ekanini tekshirish */
const h = (fn) => (req, res, next) => {
  for (const [k, v] of Object.entries(req.params)) {
    if (k !== 'slot' && !UUID_RE.test(v)) return next(bad(`${k} noto'g'ri`));
  }
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = { UUID_RE, bad, ctx, uuid, num, text, obj, arr, idemKey, h };
