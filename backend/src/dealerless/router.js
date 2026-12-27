// HTTP API for dealerless delivery, mounted at /api/dl.
// Every handler runs inside withService(fn): the demo passes its in-memory
// service directly; the live app passes a unit of work (load → run → flush).
const crypto = require('crypto');
const express = require('express');
const { DlError } = require('./service');
const { verifyInitData, signToken } = require('./tgauth');

function createDealerlessRouter({ withService, resolveActor, demo, auth, bots = {}, internalSecret, routing }) {
  const r = express.Router();

  // Wrap a handler: resolve actor inside the unit of work, map DlError to JSON.
  const h = (fn, { open = false, status = 200 } = {}) => async (req, res) => {
    try {
      const out = await withService(async (service, store) => {
        const actor = await resolveActor(req, store);
        if (!actor && !open) throw new DlError(401, 'UNAUTHORIZED', 'Foydalanuvchi aniqlanmadi');
        if (actor && actor.is_active === false) throw new DlError(403, 'BLOCKED', 'Hisobingiz korxona tomonidan bloklangan');
        return fn(actor, req, service, store);
      });
      res.status(status).json(out);
    } catch (e) {
      if (e instanceof DlError) return res.status(e.status).json({ error: e.code, message: e.message });
      console.error(e);
      res.status(500).json({ error: 'SERVER', message: 'Server xatoligi' });
    }
  };

  if (auth) {
    r.post('/auth/telegram', h((a, req, service) => {
      const { initData, botType, inviteCode } = req.body || {};
      const token = auth.botTokens[botType];
      if (!token) throw new DlError(400, 'BAD_BOT', 'Noto‘g‘ri botType');
      const v = verifyInitData(initData, token, auth.nowSec ? auth.nowSec() : Math.floor(Date.now() / 1000));
      if (!v.ok) throw new DlError(401, v.reason, 'Telegram ma’lumotlari tasdiqlanmadi');
      const user = service.loginTelegram(v.user, { inviteCode: inviteCode || v.startParam, superadminTelegramId: auth.superadminTelegramId });
      return { token: signToken(user, auth.jwtSecret), user };
    }, { open: true }));
  }

  r.get('/me', h((a, req, service, store) => {
    const company = a.company_id ? store.get('companies', a.company_id) : null;
    const me = { ...a, company, bots };
    if (a.role === 'driver') {
      const d = store.all('drivers', x => x.user_id === a.id)[0];
      me.vehicle = d?.vehicle_id ? store.get('vehicles', d.vehicle_id) || null : null;
    }
    if (a.role === 'dispatcher') {
      me.transferPoint = store.all('transfer_points', t => t.region === company?.region && t.is_default !== false)[0] || null;
    }
    return me;
  }));
  r.get('/shop-orders', h((a, req, service, store) => {
    service.role(a, 'shipper');
    return store.all('shop_orders', o => o.shipper_company_id === a.company_id).map(o => ({
      ...o,
      shop: store.get('shops', o.shop_id),
      items: store.all('shop_order_items', i => i.order_id === o.id).map(i => ({ ...i, name: store.get('products', i.product_id)?.name })),
    }));
  }));
  r.get('/shipments', h((a, req, service, store) => {
    service.role(a, 'shipper');
    return store.all('shipments', s => s.shipper_company_id === a.company_id)
      .sort((x, y) => (x.created_at < y.created_at ? 1 : -1))
      .map(s => service.getShipment(s.id, a));
  }));
  r.post('/shop-orders/mine', h((a, req, service) => service.createShopOrder(a, req.body), { status: 201 }));
  r.get('/products', h((a, req, service, store) => {
    service.role(a, 'shop');
    const shop = store.all('shops', s => s.owner_user_id === a.id)[0];
    return shop ? store.all('products', p => p.company_id === shop.shipper_company_id) : [];
  }));
  // With routing (Valhalla/VROOM): road minutes and optimised trips go into
  // the plan, then each leg gets its road line. Without it: straight lines.
  r.post('/shipments', h(async (a, req, service) => {
    const orderIds = req.body.orderIds;
    const hints = routing ? await routing.planHints(service.planInputs(a, orderIds)) : null;
    const created = service.createShipment(a, orderIds, hints);
    if (!routing) return created;
    await Promise.all(created.legs.map(async leg => {
      const pts = [leg.origin, ...leg.stops.map(st => ({ lat: st.lat, lng: st.lng }))].filter(p => Number.isFinite(p?.lat));
      if (pts.length < 2) return;
      const r = await routing.route(pts, { costing: leg.kind === 'linehaul' ? 'truck' : 'auto' });
      service.setLegRoute(leg.id, r);
    }));
    return service.getShipment(created.shipment.id);
  }, { status: 201 }));
  r.get('/shipments/:id', h((a, req, service) => service.getShipment(req.params.id, a)));
  r.post('/shipments/:id/start', h((a, req, service) => service.startShipment(a, req.params.id)));
  r.get('/dispatch/:tp', h((a, req, service) => service.dispatchView(a, req.params.tp)));
  r.post('/legs/:id/confirm', h((a, req, service) => service.confirmLeg(a, req.params.id)));
  r.post('/legs/:id/replace', h((a, req, service) => service.replaceVehicle(a, req.params.id, req.body.vehicleId)));
  r.get('/driver/legs', h((a, req, service) => service.driverLegs(a)));
  r.post('/handoffs/:id/confirm', h((a, req, service) => service.confirmHandoff(a, req.params.id)));
  r.post('/stops/:id/delivered', h((a, req, service) => service.markDelivered(a, req.params.id)));
  r.get('/shop/home', h((a, req, service) => service.shopHome(a)));
  r.post('/deliveries/:id/confirm', h((a, req, service) => service.confirmDelivery(a, req.params.id, req.body)));
  r.post('/locations', h((a, req, service) => service.reportLocation(a, { ...req.body, source: 'gps' })));

  // Driver bot → backend: Telegram (Live) Location. Exists only with a secret.
  if (internalSecret) {
    const want = Buffer.from(String(internalSecret));
    const okSecret = req => {
      const got = Buffer.from(String(req.get('x-karvandor-bot-secret') || ''));
      return got.length === want.length && crypto.timingSafeEqual(got, want);
    };
    r.post('/internal/location', (req, res, next) => (okSecret(req) ? next() : res.status(401).json({ error: 'UNAUTHORIZED' })),
      h((a, req, service) => {
        const { telegram_id, lat, lng, accuracy } = req.body || {};
        return service.reportTelegramLocation({ telegram_id, lat, lng, accuracy });
      }, { open: true }));
  }
  r.get('/ads', h((a, req, service) => service.listAds(a)));
  r.post('/ads', h((a, req, service) => service.createAd(a, req.body), { status: 201 }));

  // Phase 2: onboarding and superadmin setup.
  r.post('/invites', h((a, req, service) => service.createInvite(a, req.body), { status: 201 }));
  r.post('/vehicles', h((a, req, service) => service.registerVehicle(a, req.body), { status: 201 }));
  r.post('/drivers/:id/approve', h((a, req, service) => service.approveDriver(a, req.params.id)));
  r.post('/drivers/:id/block', h((a, req, service) => service.blockDriver(a, req.params.id)));
  r.post('/drivers/:id/unblock', h((a, req, service) => service.unblockDriver(a, req.params.id)));
  r.get('/companies', h((a, req, service, store) => {
    service.role(a, 'superadmin');
    return { companies: store.all('companies'), transferPoints: store.all('transfer_points') };
  }));
  r.post('/companies', h((a, req, service) => service.createCompany(a, req.body), { status: 201 }));
  r.post('/transfer-points', h((a, req, service) => service.createTransferPoint(a, req.body), { status: 201 }));

  if (demo) {
    r.get('/demo/state', h((a, req, service, store) => ({
      now: service.clock.iso(),
      notifications: store.all('notifications'),
      users: store.all('users').map(u => ({ id: u.id, full_name: u.full_name, role: u.role })),
    }), { open: true }));
    r.post('/demo/tick', h((a, req, service) => service.tick(req.body.minutes), { open: true }));
    r.post('/demo/reset', h(() => { demo.reset(); return { ok: true }; }, { open: true }));
  }
  return r;
}

module.exports = { createDealerlessRouter };
