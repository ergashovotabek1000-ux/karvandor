/**
 * Asosiy API — /api/v1/core
 *  korxona (superadmin), xodimlar, transport, buyurtmalar.
 * Rol ilovalari (rahbar, dispetcher, superadmin, logistika) shu API ustida quriladi.
 * Biznes qoidalari va rollar Postgres funksiyalarida (supabase/migrations/010_core_functions.sql);
 * bu yerda faqat kiritish shakli tekshiriladi va p_ctx JWT'dan olinadi.
 */
const express = require('express');
const { requireAuth } = require('../../middleware/auth');
const { call } = require('../distribution/rpc');
const { bad, ctx, uuid, text, obj, idemKey, h } = require('../../lib/http');

const router = express.Router();
router.use(requireAuth);
const ok = (res, status = 200) => (data) => res.status(status).json(data);

/** Faqat ruxsat etilgan maydonlar (matn sifatida) — qolganlari tashlab yuboriladi */
function pick(body, fields) {
  const b = obj(body, 'body');
  const out = {};
  for (const f of fields) {
    if (b[f] === undefined) continue;
    if (b[f] !== null && !['string', 'number', 'boolean'].includes(typeof b[f])) throw bad(`${f} noto'g'ri`);
    out[f] = b[f] === null ? '' : String(b[f]);
  }
  return out;
}
const companyQ = (req) => (req.query.company_id ? uuid(req.query.company_id, 'company_id') : null);

router.get('/me', h(async (req, res) => ok(res)(await call('core_me', { p_ctx: ctx(req) }))));

// ── Superadmin: korxonalar ──
router.get('/admin/companies', h(async (req, res) => ok(res)(await call('core_companies_admin', { p_ctx: ctx(req) }))));
router.post('/admin/companies', h(async (req, res) => {
  ok(res, 201)(await call('core_company_save', { p_ctx: ctx(req), p_id: null, p_data: pick(req.body, ['name', 'company_type']) }));
}));
router.put('/admin/companies/:id', h(async (req, res) => {
  const data = pick(req.body, ['name', 'company_type', 'is_active']);
  if (data.is_active !== undefined && !['true', 'false'].includes(data.is_active)) throw bad("is_active noto'g'ri");
  ok(res)(await call('core_company_save', { p_ctx: ctx(req), p_id: req.params.id, p_data: data }));
}));

// ── Xodimlar ──
const STAFF = ['telegram_id', 'full_name', 'phone', 'role'];
router.get('/staff', h(async (req, res) => ok(res)(await call('core_staff_list', { p_ctx: ctx(req), p_company: companyQ(req) }))));
router.post('/staff', h(async (req, res) => {
  ok(res, 201)(await call('core_staff_save', { p_ctx: ctx(req), p_id: null, p_data: pick(req.body, STAFF), p_company: companyQ(req) }));
}));
router.put('/staff/:id', h(async (req, res) => {
  ok(res)(await call('core_staff_save', { p_ctx: ctx(req), p_id: req.params.id, p_data: pick(req.body, STAFF), p_company: companyQ(req) }));
}));
router.post('/staff/:id/active', h(async (req, res) => {
  if (typeof req.body?.is_active !== 'boolean') throw bad("is_active true yoki false bo'lishi kerak");
  ok(res)(await call('core_staff_set_active', { p_ctx: ctx(req), p_id: req.params.id, p_active: req.body.is_active, p_company: companyQ(req) }));
}));

// ── Transport ──
const VEHICLE = ['plate_number', 'type', 'model', 'year', 'capacity_tons', 'volume_m3', 'status', 'driver_id'];
router.get('/vehicles', h(async (req, res) => ok(res)(await call('core_vehicles_list', { p_ctx: ctx(req), p_company: companyQ(req) }))));
router.post('/vehicles', h(async (req, res) => {
  const data = pick(req.body, VEHICLE);
  if (data.driver_id) uuid(data.driver_id, 'driver_id');
  ok(res, 201)(await call('core_vehicle_save', { p_ctx: ctx(req), p_id: null, p_data: data }));
}));
router.put('/vehicles/:id', h(async (req, res) => {
  const data = pick(req.body, VEHICLE);
  if (data.driver_id) uuid(data.driver_id, 'driver_id');
  ok(res)(await call('core_vehicle_save', { p_ctx: ctx(req), p_id: req.params.id, p_data: data }));
}));

// ── Tasdiqlash (D-019): faqat rahbar; tasdiqlash yoki bekor qilish ──
const approvedFlag = (req) => {
  if (typeof req.body?.approved !== 'boolean') throw bad("approved true yoki false bo'lishi kerak");
  return req.body.approved;
};
router.post('/drivers/:id/approval', h(async (req, res) => {
  ok(res)(await call('core_driver_approve', { p_ctx: ctx(req), p_driver_id: req.params.id, p_approved: approvedFlag(req) }));
}));
router.post('/vehicles/:id/approval', h(async (req, res) => {
  ok(res)(await call('core_vehicle_approve', { p_ctx: ctx(req), p_vehicle_id: req.params.id, p_approved: approvedFlag(req) }));
}));

// ── Buyurtmalar ──
const ORDER = ['cargo_name', 'cargo_weight', 'car_type_needed', 'from_city', 'to_city', 'from_address', 'to_address',
               'customer_name', 'customer_phone', 'customer_company', 'price', 'pickup_date', 'delivery_date', 'notes'];
router.get('/orders', h(async (req, res) => {
  ok(res)(await call('core_orders_list', { p_ctx: ctx(req), p_status: text(req.query.status, 'status', { max: 20 }) }));
}));
router.get('/orders/:id', h(async (req, res) => ok(res)(await call('core_order_get', { p_ctx: ctx(req), p_id: req.params.id }))));
/** POST /orders (Idempotency-Key tavsiya etiladi: qayta yuborilsa bir xil buyurtma qaytadi) */
router.post('/orders', h(async (req, res) => {
  ok(res, 201)(await call('core_order_create', { p_ctx: ctx(req), p_data: pick(req.body, ORDER), p_key: idemKey(req) }));
}));
router.post('/orders/:id/assign', h(async (req, res) => {
  const b = obj(req.body, 'body');
  ok(res)(await call('core_order_assign', { p_ctx: ctx(req), p_id: req.params.id,
    p_driver: uuid(b.driver_id, 'driver_id'), p_vehicle: uuid(b.vehicle_id, 'vehicle_id') }));
}));
router.post('/orders/:id/status', h(async (req, res) => {
  const b = obj(req.body, 'body');
  ok(res)(await call('core_order_status', { p_ctx: ctx(req), p_id: req.params.id,
    p_status: text(b.status, 'status', { optional: false, max: 20 }), p_note: text(b.note, 'Izoh', { max: 500 }) }));
}));

module.exports = router;
