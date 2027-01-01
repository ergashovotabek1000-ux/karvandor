/**
 * Marketplace API — /api/v1/marketplace
 *
 *  Do'kon ilovasi (shop_owner, /dokon/) 1-yanvar 2027 da Otabek so'rovi bilan olib tashlandi: do'kon endpointlari yo'q.
 *  Sotuvchi (ishlab chiqaruvchi kompaniya rahbari/dispetcheri): buyurtmani qabul qilish, transport biriktirish,
 *    mahsulotlar va yetkazish hududlari
 *  Superadmin: hududiy reklama
 *
 * Ruxsat va biznes qoidalari Postgres funksiyalarida (migrations/009). Bu yerda faqat kiritish shakli.
 */
const express = require('express');
const { requireAuth } = require('../../middleware/auth');
const { call } = require('../distribution/rpc');
const { ctx, uuid, text, obj, h } = require('../../lib/http');

const router = express.Router();
const ok = (res, status = 200) => (data) => res.status(status).json(data);

// ── Ochiq: hududlar ro'yxati va ro'yxatdan o'tish ──
router.get('/regions', h(async (req, res) => {
  ok(res)(await call('mp_regions_list', { p_ctx: {} }));
}));

router.use(requireAuth);

// ── Sotuvchi (ishlab chiqaruvchi kompaniya) ───
router.get('/supplier', h(async (req, res) => {
  ok(res)(await call('mp_supplier_dashboard', { p_ctx: ctx(req) }));
}));
router.post('/supplier/orders/:id/accept', h(async (req, res) => {
  ok(res)(await call('mp_supplier_accept', { p_ctx: ctx(req), p_order_id: req.params.id }));
}));
router.post('/supplier/orders/:id/assign', h(async (req, res) => {
  ok(res)(await call('mp_supplier_assign', { p_ctx: ctx(req), p_order_id: req.params.id, p_vehicle_id: uuid(req.body?.vehicle_id, 'vehicle_id') }));
}));
router.post('/supplier/orders/:id/cancel', h(async (req, res) => {
  ok(res)(await call('mp_supplier_cancel', { p_ctx: ctx(req), p_order_id: req.params.id, p_reason: text(req.body?.reason, 'Sabab', { optional: false }) }));
}));
router.post('/supplier/products', h(async (req, res) => {
  ok(res)(await call('mp_supplier_product_save', { p_ctx: ctx(req), p_data: obj(req.body, 'body') }));
}));
router.put('/supplier/settings', h(async (req, res) => {
  ok(res)(await call('mp_supplier_settings_set', { p_ctx: ctx(req), p_data: obj(req.body, 'body') }));
}));

// ── Superadmin: hududiy reklama ───────────────
router.get('/admin/ads', h(async (req, res) => {
  ok(res)(await call('mp_ads_admin', { p_ctx: ctx(req) }));
}));
router.get('/admin/ads/preview', h(async (req, res) => {
  ok(res)(await call('mp_ads_preview', { p_ctx: ctx(req), p_province: text(req.query.province, 'Viloyat', { optional: false, max: 60 }),
                                        p_district: text(req.query.district, 'Tuman', { optional: false, max: 60 }) }));
}));
router.post('/admin/ads', h(async (req, res) => {
  const data = { ...obj(req.body, 'body') };
  delete data.id;
  ok(res, 201)(await call('mp_ad_save', { p_ctx: ctx(req), p_data: data }));
}));
router.put('/admin/ads/:id', h(async (req, res) => {
  ok(res)(await call('mp_ad_save', { p_ctx: ctx(req), p_data: { ...obj(req.body, 'body'), id: req.params.id } }));
}));
router.post('/admin/ads/:id/status', h(async (req, res) => {
  ok(res)(await call('mp_ad_set_status', { p_ctx: ctx(req), p_ad_id: req.params.id, p_status: text(req.body?.status, 'Holat', { optional: false, max: 10 }) }));
}));
router.delete('/admin/ads/:id', h(async (req, res) => {
  ok(res)(await call('mp_ad_delete', { p_ctx: ctx(req), p_ad_id: req.params.id }));
}));

module.exports = router;
