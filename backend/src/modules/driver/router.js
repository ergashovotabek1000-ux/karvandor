/**
 * Haydovchi Mini App API — /api/v1/driver
 *  - o'z transporti: ma'lumot va suratlar
 *  - joylashuv (do'kon haydovchini xaritada ko'radi)
 *  - topshiriqlar: Smart Distribution reyslari (QR bilan yuk olish) va marketplace buyurtmalari
 *  - dispetcher uchun yorliqlar (QR) — chop etish sahifasi
 * Reysni yo'lga chiqarish va do'konga topshirish mavjud /api/v1/distribution endpointlarida.
 */
const express = require('express');
const QRCode = require('qrcode');
const { requireAuth } = require('../../middleware/auth');
const { call } = require('../distribution/rpc');
const { bad, ctx, num, text, obj, h } = require('../../lib/http');

const router = express.Router();
router.use(requireAuth);
const ok = (res) => (data) => res.json(data);
const SLOTS = ['front', 'side', 'cargo', 'cabin'];

router.get('/me', h(async (req, res) => {
  ok(res)(await call('drv_profile', { p_ctx: ctx(req) }));
}));
router.put('/vehicle', h(async (req, res) => {
  const b = obj(req.body, 'body');
  const data = {};
  for (const k of ['model', 'year', 'capacity_tons', 'volume_m3', 'body_type']) if (b[k] !== undefined) data[k] = String(b[k] ?? '');
  ok(res)(await call('drv_vehicle_update', { p_ctx: ctx(req), p_data: data }));
}));
router.put('/vehicle/photos/:slot', h(async (req, res) => {
  if (!SLOTS.includes(req.params.slot)) throw bad("Surat joyi noto'g'ri");
  ok(res)(await call('drv_photo_set', { p_ctx: ctx(req), p_slot: req.params.slot,
    p_data_url: text(req.body?.data_url, 'Rasm', { optional: false, max: 700000 }) }));
}));
router.delete('/vehicle/photos/:slot', h(async (req, res) => {
  if (!SLOTS.includes(req.params.slot)) throw bad("Surat joyi noto'g'ri");
  ok(res)(await call('drv_photo_set', { p_ctx: ctx(req), p_slot: req.params.slot, p_data_url: null }));
}));
router.post('/position', h(async (req, res) => {
  const b = req.body || {};
  const acc = num(b.accuracy, 'Aniqlik', { optional: true });
  ok(res)(await call('drv_position_add', { p_ctx: ctx(req), p_lat: num(b.lat, 'lat'), p_lng: num(b.lng, 'lng'),
    p_accuracy: acc === null ? null : Math.min(Math.round(acc), 100000) }));
}));
router.get('/tasks', h(async (req, res) => {
  ok(res)(await call('drv_tasks', { p_ctx: ctx(req) }));
}));
router.post('/runs/:id/scan', h(async (req, res) => {
  ok(res)(await call('drv_run_scan', { p_ctx: ctx(req), p_run_id: req.params.id, p_code: text(req.body?.code, 'Kod', { optional: false, max: 64 }) }));
}));
router.post('/shop-orders/:id/arrive', h(async (req, res) => {
  ok(res)(await call('drv_order_arrive', { p_ctx: ctx(req), p_order_id: req.params.id }));
}));
router.post('/shop-orders/:id/handover', h(async (req, res) => {
  ok(res)(await call('drv_order_handover', { p_ctx: ctx(req), p_order_id: req.params.id, p_code: text(req.body?.code, 'Kod', { optional: false, max: 8 }) }));
}));

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** GET /runs/:id/labels — dispetcher reys yorliqlarini (QR) chop etadi */
router.get('/runs/:id/labels', h(async (req, res) => {
  const d = await call('drv_run_labels', { p_ctx: ctx(req), p_run_id: req.params.id });
  const cards = await Promise.all(d.labels.map(async (l) => `
    <div class="l">${await QRCode.toString(l.code, { type: 'svg', margin: 1, width: 120 })}
      <div><b>${esc(l.seq)}. ${esc(l.shop)}</b><br>${esc(l.address)}<br>${esc(l.qty)} × ${esc(d.product)}<br><code>${esc(l.code)}</code></div></div>`));
  res.type('html').send(`<!doctype html><meta charset="utf-8"><title>${esc(d.run_no)} yorliqlar</title>
<style>body{font-family:system-ui,sans-serif;margin:16px}.l{display:flex;gap:12px;align-items:center;border:1px dashed #999;padding:10px;margin:0 0 10px;break-inside:avoid;width:420px}
svg{width:120px;height:120px}code{font-size:16px}</style>
<h3>Reys ${esc(d.run_no)} · ${esc(d.shipment_no)} · ${esc(d.vehicle)}</h3>${cards.join('')}`);
}));

module.exports = router;
