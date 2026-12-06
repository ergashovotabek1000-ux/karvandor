/**
 * Smart Distribution API — /api/v1/distribution
 *
 * Har bir so'rov: JWT -> kompaniya -> kiritilgan ma'lumotni tekshirish -> Postgres funksiyasi.
 * company_id, user_id va rol faqat JWT'dan olinadi (p_ctx), body'dan emas.
 * Takroriy yuborishdan himoya: "Idempotency-Key" sarlavhasi (ixtiyoriy) + DB'dagi
 * noyob kalitlar va holat tekshiruvlari.
 */
const express = require('express');
const { requireAuth } = require('../../middleware/auth');
const { requireCompany } = require('../../lib/tenant');
const { call } = require('./rpc');
const { demoToolsEnabled } = require('../../lib/env');

const router = express.Router();
router.use(requireAuth, requireCompany);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function bad(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

const ctx = (req) => ({ company_id: req.user.companyId, user_id: req.user.userId, role: req.user.role });

function uuid(value, field) {
  if (typeof value !== 'string' || !UUID_RE.test(value)) throw bad(`${field} noto'g'ri`);
  return value;
}
function int(value, field, { min = 0, optional = false } = {}) {
  if ((value === undefined || value === null || value === '') && optional) return null;
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(n) || n < min) throw bad(`${field} ${min} yoki undan katta butun son bo'lishi kerak`);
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
function idemKey(req) {
  const key = req.get('Idempotency-Key');
  if (!key) return null;
  if (key.length > 100) throw bad("Idempotency-Key juda uzun");
  return key;
}

/** async handler + param tekshiruvi */
const h = (fn) => (req, res, next) => {
  for (const [k, v] of Object.entries(req.params)) {
    if (!UUID_RE.test(v)) return next(bad(`${k} noto'g'ri`));
  }
  Promise.resolve(fn(req, res)).catch(next);
};
const send = (res, status = 200) => (data) => res.status(status).json(data);

// ── Operatsion dashboard ──────────────────────
router.get('/dashboard', h(async (req, res) => {
  send(res)(await call('sd_dashboard', { p_ctx: ctx(req) }));
}));

// ── Ma'lumotnomalar ───────────────────────────
// Kompaniya sozlamalari: cross-docking maqsadli vaqti va ogohlantirish chegarasi
router.get('/settings', h(async (req, res) => {
  const st = await call('sd_settings_get', { p_ctx: ctx(req) });
  send(res)({ ...st, demo_tools: demoToolsEnabled() });
}));
router.put('/settings', h(async (req, res) => {
  const b = req.body || {};
  send(res)(await call('sd_settings_set', { p_ctx: ctx(req), p_data: {
    crossdock_target_minutes: int(b.crossdock_target_minutes, 'crossdock_target_minutes', { min: 1, optional: true }),
    crossdock_warn_minutes: int(b.crossdock_warn_minutes, 'crossdock_warn_minutes', { min: 1, optional: true }),
  } }));
}));

// ── Demo vositalari: faqat lokal demo (SD_DEMO_TOOLS=true + NODE_ENV development/test) ──
// Production'da bu yo'llar mavjud emasdek 404 qaytaradi.
const demoOnly = (req, res, next) => (demoToolsEnabled() ? next() : res.status(404).json({ error: 'Topilmadi' }));
router.post('/demo/close', demoOnly, h(async (req, res) => {
  send(res)(await call('sd_demo_close', { p_ctx: ctx(req), p_reason: text(req.body?.reason, 'reason', { max: 200 }) }));
}));
router.post('/demo/shipments/:id/shift-time', demoOnly, h(async (req, res) => {
  send(res)(await call('sd_demo_shift_time', {
    p_ctx: ctx(req), p_shipment_id: req.params.id, p_minutes: int(req.body?.minutes, 'minutes', { min: 1 }),
  }));
}));

router.get('/master-data', h(async (req, res) => {
  send(res)(await call('sd_master_data', { p_ctx: ctx(req) }));
}));

router.post('/products', h(async (req, res) => {
  const b = req.body || {};
  const data = { name: text(b.name, 'name', { optional: false, max: 120 }),
                 unit: text(b.unit, 'unit', { max: 20 }), unit_weight_kg: b.unit_weight_kg };
  send(res, 201)(await call('sd_create_product', { p_ctx: ctx(req), p_data: data }));
}));

router.post('/locations', h(async (req, res) => {
  const b = req.body || {};
  const data = {
    type: text(b.type, 'type', { optional: false, max: 20 }),
    name: text(b.name, 'name', { optional: false, max: 160 }),
    city: text(b.city, 'city', { optional: false, max: 80 }),
    address: text(b.address, 'address'), contact_name: text(b.contact_name, 'contact_name', { max: 120 }),
    contact_phone: text(b.contact_phone, 'contact_phone', { max: 40 }),
    lat: b.lat ?? null, lng: b.lng ?? null,
  };
  send(res, 201)(await call('sd_create_location', { p_ctx: ctx(req), p_data: data }));
}));

router.post('/partners', h(async (req, res) => {
  const b = req.body || {};
  send(res)(await call('sd_set_partner', {
    p_ctx: ctx(req), p_partner_company_id: uuid(b.partner_company_id, 'partner_company_id'),
    p_status: text(b.status, 'status', { optional: false, max: 20 }),
  }));
}));

router.post('/vehicles/:id/approval', h(async (req, res) => {
  if (typeof req.body?.approved !== 'boolean') throw bad('approved true yoki false bo\'lishi kerak');
  send(res)(await call('sd_approve_vehicle', { p_ctx: ctx(req), p_vehicle_id: req.params.id, p_approved: req.body.approved }));
}));

// ── 1. Shipment Management ────────────────────
function destinations(list) {
  if (!Array.isArray(list)) throw bad("destinations massiv bo'lishi kerak");
  if (list.length > 20) throw bad("Manzillar soni 20 tadan oshmasligi kerak");
  return list.map((d, i) => ({
    city: text(d?.city, `${i + 1}-manzil shahri`, { max: 80 }),
    crossdock_location_id: uuid(d?.crossdock_location_id, `${i + 1}-manzil cross-docking nuqtasi`),
    planned_qty: int(d?.planned_qty, `${i + 1}-manzil miqdori`, { min: 1 }),
  }));
}

router.get('/shipments', h(async (req, res) => {
  const limit = int(req.query.limit, 'limit', { min: 1, optional: true }) || 50;
  send(res)(await call('sd_list_shipments', { p_ctx: ctx(req), p_limit: limit }));
}));

router.post('/shipments', h(async (req, res) => {
  const b = req.body || {};
  const data = {
    product_id: uuid(b.product_id, 'product_id'),
    origin_location_id: uuid(b.origin_location_id, 'origin_location_id'),
    total_qty: int(b.total_qty, 'Umumiy miqdor', { min: 1 }),
    planned_departure_at: text(b.planned_departure_at, 'planned_departure_at', { max: 40 }),
    notes: text(b.notes, 'notes', { max: 1000 }),
  };
  if (b.destinations !== undefined) data.destinations = destinations(b.destinations);
  send(res, 201)(await call('sd_create_shipment', { p_ctx: ctx(req), p_data: data }));
}));

router.get('/shipments/:id', h(async (req, res) => {
  send(res)(await call('sd_get_shipment', { p_ctx: ctx(req), p_shipment_id: req.params.id }));
}));

router.put('/shipments/:id/destinations', h(async (req, res) => {
  send(res)(await call('sd_set_destinations', {
    p_ctx: ctx(req), p_shipment_id: req.params.id, p_dests: destinations(req.body?.destinations),
  }));
}));

router.get('/shipments/:id/audit', h(async (req, res) => {
  send(res)(await call('sd_audit_list', { p_ctx: ctx(req), p_entity_id: req.params.id, p_limit: 200 }));
}));

// ── 2. Load Allocation ────────────────────────
router.put('/destinations/:id/store-orders', h(async (req, res) => {
  const list = req.body?.orders;
  if (!Array.isArray(list)) throw bad("orders massiv bo'lishi kerak");
  if (list.length > 500) throw bad("Buyurtmalar soni juda ko'p");
  const orders = list.map((o, i) => ({
    shop_location_id: uuid(o?.shop_location_id, `${i + 1}-do'kon`),
    qty: int(o?.qty, `${i + 1}-do'kon miqdori`, { min: 1 }),
    note: text(o?.note, 'note'),
  }));
  send(res)(await call('sd_set_store_orders', { p_ctx: ctx(req), p_destination_id: req.params.id, p_orders: orders }));
}));

router.patch('/store-orders/:id', h(async (req, res) => {
  send(res)(await call('sd_adjust_store_order', {
    p_ctx: ctx(req), p_order_id: req.params.id,
    p_new_qty: int(req.body?.qty, 'qty', { min: 0 }),
    p_reason: text(req.body?.reason, 'reason', { optional: false }),
  }));
}));

// ── 3. Vehicle Assignment ─────────────────────
router.post('/shipments/:id/linehaul', h(async (req, res) => {
  send(res)(await call('sd_assign_linehaul', {
    p_ctx: ctx(req), p_shipment_id: req.params.id, p_vehicle_id: uuid(req.body?.vehicle_id, 'vehicle_id'),
  }));
}));

router.post('/shipments/:id/plan', h(async (req, res) => {
  send(res)(await call('sd_plan_shipment', { p_ctx: ctx(req), p_shipment_id: req.params.id }));
}));

router.post('/shipments/:id/dispatch', h(async (req, res) => {
  send(res)(await call('sd_dispatch_shipment', {
    p_ctx: ctx(req), p_shipment_id: req.params.id,
    p_loaded_qty: int(req.body?.loaded_qty, 'loaded_qty', { min: 1 }), p_key: idemKey(req),
  }));
}));

router.post('/shipments/:id/depart', h(async (req, res) => {
  send(res)(await call('sd_depart_shipment', { p_ctx: ctx(req), p_shipment_id: req.params.id }));
}));

// ── 6. Delivery Tracking (Delayed / Exception / Cancelled / Resume) ──
router.post('/shipments/:id/status', h(async (req, res) => {
  const b = req.body || {};
  send(res)(await call('sd_set_status', {
    p_ctx: ctx(req), p_shipment_id: req.params.id,
    p_destination_id: b.destination_id ? uuid(b.destination_id, 'destination_id') : null,
    p_action: text(b.action, 'action', { optional: false, max: 20 }),
    p_reason: text(b.reason, 'reason'),
  }));
}));

// ── 4. Cross-Docking ──────────────────────────
router.post('/destinations/:id/arrive', h(async (req, res) => {
  send(res)(await call('sd_crossdock_arrive', {
    p_ctx: ctx(req), p_destination_id: req.params.id,
    // berilmasa kompaniya sozlamasi ishlatiladi; oraliq (60–180) bazada tekshiriladi
    p_target_minutes: int(req.body?.target_minutes, 'target_minutes', { min: 1, optional: true }),
  }));
}));

router.post('/destinations/:id/unloading', h(async (req, res) => {
  send(res)(await call('sd_crossdock_start_unloading', { p_ctx: ctx(req), p_destination_id: req.params.id }));
}));

router.post('/destinations/:id/verify', h(async (req, res) => {
  const b = req.body || {};
  send(res)(await call('sd_crossdock_verify', {
    p_ctx: ctx(req), p_destination_id: req.params.id,
    p_received_qty: int(b.received_qty, 'received_qty'),
    p_damaged_qty: int(b.damaged_qty ?? 0, 'damaged_qty'),
    p_condition: text(b.condition, 'condition', { optional: false, max: 20 }),
    p_note: text(b.note, 'note'),
  }));
}));

router.post('/destinations/:id/runs', h(async (req, res) => {
  const ids = req.body?.store_order_ids;
  if (!Array.isArray(ids) || !ids.length) throw bad("Kamida bitta do'kon buyurtmasini tanlang");
  send(res, 201)(await call('sd_create_delivery_run', {
    p_ctx: ctx(req), p_destination_id: req.params.id,
    p_vehicle_id: uuid(req.body?.vehicle_id, 'vehicle_id'),
    p_order_ids: ids.map((id, i) => uuid(id, `${i + 1}-buyurtma`)),
  }));
}));

router.delete('/runs/:id', h(async (req, res) => {
  send(res)(await call('sd_cancel_delivery_run', { p_ctx: ctx(req), p_run_id: req.params.id }));
}));

router.post('/runs/:id/load', h(async (req, res) => {
  send(res)(await call('sd_load_run', {
    p_ctx: ctx(req), p_run_id: req.params.id, p_qty: int(req.body?.qty, 'qty', { min: 1 }), p_key: idemKey(req),
  }));
}));

router.get('/crossdock/board', h(async (req, res) => {
  send(res)(await call('sd_crossdock_board', { p_ctx: ctx(req) }));
}));

// ── 5. Local Delivery ─────────────────────────
router.post('/runs/:id/depart', h(async (req, res) => {
  send(res)(await call('sd_run_depart', { p_ctx: ctx(req), p_run_id: req.params.id }));
}));

router.post('/store-orders/:id/deliver', h(async (req, res) => {
  const b = req.body || {};
  send(res)(await call('sd_confirm_store_delivery', {
    p_ctx: ctx(req), p_order_id: req.params.id,
    p_delivered_qty: int(b.delivered_qty, 'delivered_qty'),
    p_received_by: text(b.received_by, 'received_by', { max: 120 }),
    p_note: text(b.note, 'note'), p_key: idemKey(req),
  }));
}));

// ── Hamkor va haydovchi topshiriqlari ─────────
router.get('/partner/tasks', h(async (req, res) => {
  send(res)(await call('sd_partner_tasks', { p_ctx: ctx(req) }));
}));

router.get('/driver/tasks', h(async (req, res) => {
  send(res)(await call('sd_driver_tasks', { p_ctx: ctx(req) }));
}));

module.exports = router;
