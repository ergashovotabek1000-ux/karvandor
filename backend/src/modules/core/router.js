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
const { buildCmrPdf } = require('../../documents/cmr');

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

router.put('/admin/companies/:id/branding', h(async (req, res) => {
  const b = req.body || {};
  ok(res)(await call('core_company_branding_save', { p_ctx: ctx(req), p_id: uuid(req.params.id, 'id'),
    p_data: { sub: b.sub, brand: b.brand, mode: b.mode, mods: b.mods, logo: b.logo } }));
}));
router.get('/admin/events', h(async (req, res) => ok(res)(await call('core_admin_events', { p_ctx: ctx(req), p_limit: 12 }))));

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

// ── Buyurtmalar ──
const ORDER = ['cargo_name', 'cargo_weight', 'car_type_needed', 'from_city', 'to_city', 'from_address', 'to_address',
               'customer_name', 'customer_phone', 'customer_company', 'price', 'pickup_date', 'delivery_date', 'notes'];
// Xalqaro tashuv, 1-bosqich (migration 015): hammasi ixtiyoriy, bo'sh bo'lsa standart (UZ, UZS)
const INTL = ['from_country', 'to_country', 'currency', 'incoterms', 'cargo_volume', 'cargo_places', 'adr_class', 'consignee'];
const ORDER_INTL = [...INTL, 'exchange_rate'];
router.get('/orders', h(async (req, res) => {
  ok(res)(await call('core_orders_list', { p_ctx: ctx(req), p_status: text(req.query.status, 'status', { max: 20 }) }));
}));
router.get('/orders/:id', h(async (req, res) => ok(res)(await call('core_order_get', { p_ctx: ctx(req), p_id: req.params.id }))));
/** POST /orders (Idempotency-Key tavsiya etiladi: qayta yuborilsa bir xil buyurtma qaytadi) */
router.post('/orders', h(async (req, res) => {
  ok(res, 201)(await call('core_order_create_intl', { p_ctx: ctx(req), p_data: pick(req.body, [...ORDER, ...ORDER_INTL]), p_key: idemKey(req) }));
}));
/** PUT /orders/:id/intl { from_country, to_country, currency, incoterms, cargo_volume, cargo_places, adr_class, consignee, exchange_rate } */
router.put('/orders/:id/intl', h(async (req, res) => {
  ok(res)(await call('core_order_intl_save', { p_ctx: ctx(req), p_id: uuid(req.params.id, 'id'), p_data: pick(req.body, ORDER_INTL) }));
}));
/** GET /orders/:id/cmr.pdf?lang=ru|en — CMR yuk xati (PDF), buyurtma ma'lumotidan to'ldiriladi */
router.get('/orders/:id/cmr.pdf', h(async (req, res) => {
  const lang = req.query.lang === 'en' ? 'en' : 'ru';
  const data = await call('core_order_cmr', { p_ctx: ctx(req), p_id: uuid(req.params.id, 'id') });
  const pdf = await buildCmrPdf(data, { lang });
  const name = String(data.cmr_no || 'CMR').replace(/[^A-Za-z0-9_-]/g, '');
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `attachment; filename="${name}.pdf"`);
  res.set('Cache-Control', 'no-store');
  res.send(pdf);
}));

// ── Hujjatlar (haydovchi va transport): xalqaro turlar, muddat eslatmasi (migration 015) ──
router.get('/documents/types', h(async (req, res) => ok(res)(await call('core_document_types_list', {}))));
/** GET /documents?expiring=30 — muddati 30 kun ichida tugaydigan yoki o'tgan hujjatlar */
router.get('/documents', h(async (req, res) => {
  let days = null;
  if (req.query.expiring !== undefined) {
    days = Number(req.query.expiring);
    if (!Number.isInteger(days) || days < 0 || days > 365) throw bad('expiring: 0–365 kun');
  }
  ok(res)(await call('core_documents_list', { p_ctx: ctx(req), p_days: days }));
}));
/** POST /documents { owner_type: driver|vehicle, owner_id, doc_type, number, expiry_date: YYYY-MM-DD } */
router.post('/documents', h(async (req, res) => {
  const data = pick(req.body, ['owner_type', 'owner_id', 'doc_type', 'number', 'expiry_date']);
  if (data.owner_id) uuid(data.owner_id, 'owner_id');
  if (data.expiry_date && !/^\d{4}-\d{2}-\d{2}$/.test(data.expiry_date)) throw bad('expiry_date: YYYY-MM-DD');
  ok(res, 201)(await call('core_document_save', { p_ctx: ctx(req), p_data: data }));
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

// ── Yuk beruvchi (cargo_owner): yuk so'rovlari, hamkorlar, takliflarni tanlash (migration 011) ──
const CARGO = ['cargo_name', 'cargo_weight', 'car_type_needed', 'from_city', 'to_city', 'from_address', 'to_address',
               'pickup_date', 'offer_deadline', 'contact_phone', 'notes', 'kind', 'price'];
router.get('/shipper/partners', h(async (req, res) => ok(res)(await call('core_cargo_partners', { p_ctx: ctx(req) }))));
router.get('/shipper/requests', h(async (req, res) => {
  ok(res)(await call('core_cargo_requests', { p_ctx: ctx(req), p_status: text(req.query.status, 'status', { max: 20 }) }));
}));
router.get('/shipper/requests/:id', h(async (req, res) => {
  ok(res)(await call('core_cargo_request_get', { p_ctx: ctx(req), p_id: uuid(req.params.id, 'id') }));
}));
/** POST /shipper/requests { ...CARGO, targets: [company_id] } (Idempotency-Key tavsiya etiladi) */
router.post('/shipper/requests', h(async (req, res) => {
  const b = obj(req.body, 'body');
  if (!Array.isArray(b.targets) || b.targets.length > 50) throw bad("targets: hamkor kompaniyalar ro'yxati kerak");
  const targets = b.targets.map((t) => uuid(t, 'targets'));
  ok(res, 201)(await call('core_cargo_request_create_intl', { p_ctx: ctx(req), p_data: pick(b, [...CARGO, ...INTL]), p_targets: targets, p_key: idemKey(req) }));
}));
router.post('/shipper/requests/:id/cancel', h(async (req, res) => {
  const b = obj(req.body, 'body');
  ok(res)(await call('core_cargo_request_cancel', { p_ctx: ctx(req), p_id: uuid(req.params.id, 'id'),
    p_note: text(b.note, 'Sabab', { max: 500 }) }));
}));
router.post('/shipper/offers/:id/accept', h(async (req, res) => {
  ok(res)(await call('core_cargo_offer_accept', { p_ctx: ctx(req), p_offer: uuid(req.params.id, 'id') }));
}));
router.post('/shipper/offers/:id/reject', h(async (req, res) => {
  const b = obj(req.body || {}, 'body');
  ok(res)(await call('core_cargo_offer_reject', { p_ctx: ctx(req), p_offer: uuid(req.params.id, 'id'), p_note: text(b.note, 'Sabab', { max: 500 }) }));
}));

// ── Logistika kompaniyasi (dispetcher, rahbar): kelgan yuk so'rovlari va narx taklifi ──
const OFFER = ['price_base', 'price_loading', 'price_docs', 'ready_at', 'vehicle_note', 'note'];
router.get('/cargo-requests', h(async (req, res) => ok(res)(await call('core_cargo_inbox', { p_ctx: ctx(req) }))));
router.post('/cargo-requests/:id/offer', h(async (req, res) => {
  ok(res)(await call('core_cargo_offer_save', { p_ctx: ctx(req), p_request: uuid(req.params.id, 'id'), p_data: pick(req.body, OFFER) }));
}));
router.post('/cargo-requests/:id/offer/withdraw', h(async (req, res) => {
  ok(res)(await call('core_cargo_offer_withdraw', { p_ctx: ctx(req), p_request: uuid(req.params.id, 'id') }));
}));
// Aniq narxli e'lon (012): birinchi qabul qilgan oladi → mijoz bilan kelishish yoki boshqa kompaniyalarga uzatish
router.post('/cargo-requests/:id/claim', h(async (req, res) => {
  ok(res)(await call('core_cargo_claim', { p_ctx: ctx(req), p_request: uuid(req.params.id, 'id') }));
}));
router.post('/cargo-requests/:id/pass', h(async (req, res) => {
  const b = obj(req.body || {}, 'body');
  ok(res)(await call('core_cargo_pass', { p_ctx: ctx(req), p_request: uuid(req.params.id, 'id'), p_note: text(b.note, 'Izoh', { max: 500 }) }));
}));
router.post('/cargo-requests/:id/deal', h(async (req, res) => {
  const b = pick(req.body || {}, ['price']);
  ok(res)(await call('core_cargo_deal', { p_ctx: ctx(req), p_request: uuid(req.params.id, 'id'), p_price: b.price || null }));
}));

// ── Yo'l marshruti (Valhalla, OpenStreetMap): xaritalar shahar orasida yo'l bo'ylab chizadi ──
// VALHALLA_URL bo'lmasa yoki javob bermasa: to'g'ri chiziq (source: 'straight'). Ochiq proksi emas: JWT kerak.
const { createRouting } = require('../../routing/routing');
let routing = null;
const routeCache = new Map(); // kalit: nuqtalar; 500 tagacha, 6 soat
function getRouting() {
  if (!routing) routing = createRouting({ valhallaUrl: process.env.VALHALLA_URL });
  return routing;
}
/** POST /route { points: [{lat,lng}, …2–25] } -> { km, min, shape: [{lat,lng}], source: 'valhalla' | 'straight' } */
router.post('/route', h(async (req, res) => {
  const b = obj(req.body, 'body');
  const pts = b.points;
  const okPts = Array.isArray(pts) && pts.length >= 2 && pts.length <= 25
    && pts.every((p) => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))
      && Math.abs(Number(p.lat)) <= 90 && Math.abs(Number(p.lng)) <= 180);
  if (!okPts) throw bad("points: 2–25 ta nuqta kerak: [{lat, lng}]");
  const points = pts.map((p) => ({ lat: Math.round(Number(p.lat) * 1e5) / 1e5, lng: Math.round(Number(p.lng) * 1e5) / 1e5 }));
  const key = JSON.stringify(points);
  const hit = routeCache.get(key);
  if (hit && Date.now() - hit.at < 6 * 3600e3) return ok(res)(hit.data);
  const data = await getRouting().route(points);
  if (data.source === 'valhalla') {
    if (routeCache.size >= 500) routeCache.delete(routeCache.keys().next().value);
    routeCache.set(key, { at: Date.now(), data });
  }
  ok(res)(data);
}));

module.exports = router;
