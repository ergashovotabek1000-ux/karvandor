/**
 * Marketplace API — /api/v1/marketplace
 *
 *  Do'kon egasi (shop_owner): ro'yxatdan o'tish, hududiga mos katalog/takliflar/reklama, buyurtma, yukni qabul qilish
 *  Sotuvchi (ishlab chiqaruvchi kompaniya rahbari/dispetcheri): buyurtmani qabul qilish, transport biriktirish,
 *    mahsulotlar va yetkazish hududlari
 *  Superadmin: hududiy reklama
 *
 * Ruxsat va biznes qoidalari Postgres funksiyalarida (migrations/009). Bu yerda faqat kiritish shakli.
 */
const express = require('express');
const jwt = require('jsonwebtoken');
const { requireAuth, verifyTelegramInitData } = require('../../middleware/auth');
const { insecureDevAuthAllowed } = require('../../lib/env');
const { call } = require('../distribution/rpc');
const { bad, ctx, uuid, text, obj, arr, idemKey, h } = require('../../lib/http');

const router = express.Router();
const ok = (res, status = 200) => (data) => res.status(status).json(data);

// ── Ochiq: hududlar ro'yxati va ro'yxatdan o'tish ──
router.get('/regions', h(async (req, res) => {
  ok(res)(await call('mp_regions_list', { p_ctx: {} }));
}));

/**
 * POST /register  { initData, shop: { name, owner_name, phone, shop_type, inn, province, district, address, lat, lng } }
 * Telegram imzosi tekshiriladi (SHOP_BOT_TOKEN), so'ng do'kon va shop_owner foydalanuvchi yaratiladi.
 */
router.post('/register', h(async (req, res) => {
  const { initData } = req.body || {};
  const shop = obj(req.body?.shop, 'shop');
  text(initData, 'initData', { optional: false, max: 4096 });
  if (!insecureDevAuthAllowed()) {
    const token = process.env.SHOP_BOT_TOKEN || process.env.ADMIN_BOT_TOKEN;
    if (!token || !verifyTelegramInitData(initData, token)) return res.status(401).json({ error: "initData noto'g'ri" });
    const authDate = Number(new URLSearchParams(initData).get('auth_date'));
    const maxAge = Number(process.env.TELEGRAM_AUTH_MAX_AGE_SEC) || 24 * 3600;
    if (!authDate || Date.now() / 1000 - authDate > maxAge) return res.status(401).json({ error: 'initData eskirgan' });
  }
  let tg;
  try { tg = JSON.parse(new URLSearchParams(initData).get('user') || '{}'); } catch { throw bad('Telegram foydalanuvchisi aniqlanmadi'); }
  if (!Number.isSafeInteger(tg.id)) throw bad('Telegram foydalanuvchisi aniqlanmadi');
  const user = await call('mp_register_shop', {
    p_telegram_id: tg.id, p_username: typeof tg.username === 'string' ? tg.username.slice(0, 64) : null, p_data: shop,
  });
  const token = jwt.sign({ userId: user.id, telegramId: tg.id, role: user.role, companyId: null },
                         process.env.JWT_SECRET, { expiresIn: '24h' });
  res.status(201).json({ token, user });
}));

router.use(requireAuth);

// ── Do'kon egasi ──────────────────────────────
router.get('/shop/home', h(async (req, res) => {
  ok(res)(await call('mp_shop_home', { p_ctx: ctx(req) }));
}));
router.put('/shop/profile', h(async (req, res) => {
  ok(res)(await call('mp_shop_update', { p_ctx: ctx(req), p_data: obj(req.body, 'body') }));
}));
router.get('/shop/orders', h(async (req, res) => {
  ok(res)(await call('mp_shop_orders', { p_ctx: ctx(req) }));
}));
router.get('/shop/orders/:id', h(async (req, res) => {
  ok(res)(await call('mp_shop_order', { p_ctx: ctx(req), p_order_id: req.params.id }));
}));
/** POST /shop/orders  { supplier_id, lines: [{ product_id, qty }], delivery_date?, note? }  (narx serverda hisoblanadi) */
router.post('/shop/orders', h(async (req, res) => {
  const b = req.body || {};
  const date = text(b.delivery_date, 'Yetkazish sanasi', { max: 10 });
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw bad("Yetkazish sanasi YYYY-MM-DD bo'lishi kerak");
  ok(res, 201)(await call('mp_place_order', {
    p_ctx: ctx(req), p_supplier: uuid(b.supplier_id, 'supplier_id'),
    p_lines: arr(b.lines, 'lines', 100).map((l) => ({ product_id: uuid(l?.product_id, 'product_id'), qty: String(l?.qty ?? '') })),
    p_delivery_date: date, p_note: text(b.note, 'Izoh'), p_key: idemKey(req),
  }));
}));
/** POST /shop/orders/:id/receive  { lines: [{ line_id, received_qty, condition?, note? }], note? } */
router.post('/shop/orders/:id/receive', h(async (req, res) => {
  const b = req.body || {};
  ok(res)(await call('mp_shop_receive', {
    p_ctx: ctx(req), p_order_id: req.params.id,
    p_lines: arr(b.lines, 'lines', 100).map((l) => ({
      line_id: uuid(l?.line_id, 'line_id'), received_qty: String(l?.received_qty ?? ''),
      condition: text(l?.condition, 'Holat', { max: 10 }), note: text(l?.note, 'Izoh', { max: 300 }),
    })),
    p_note: text(b.note, 'Izoh'),
  }));
}));
router.post('/shop/orders/:id/cancel', h(async (req, res) => {
  ok(res)(await call('mp_shop_cancel', { p_ctx: ctx(req), p_order_id: req.params.id, p_reason: text(req.body?.reason, 'Sabab', { optional: false }) }));
}));
router.post('/shop/ads/:id/click', h(async (req, res) => {
  ok(res)(await call('mp_ad_click', { p_ctx: ctx(req), p_ad_id: req.params.id }));
}));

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
