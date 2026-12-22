// HTTP API for dealerless delivery, mounted at /api/dl.
const express = require('express');
const { DlError } = require('./service');

function createDealerlessRouter(service, { resolveActor, demo } = {}) {
  const r = express.Router();
  // Read the store lazily: the demo swaps the whole service on reset.
  const store = new Proxy({}, { get: (_, k) => service.store[k].bind(service.store) });

  // Wrap a handler: resolve actor, map DlError to JSON.
  const h = (fn, { open = false, status = 200 } = {}) => (req, res) => {
    try {
      const actor = resolveActor(req);
      if (!actor && !open) return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Foydalanuvchi aniqlanmadi' });
      res.status(status).json(fn(actor, req));
    } catch (e) {
      if (e instanceof DlError) return res.status(e.status).json({ error: e.code, message: e.message });
      console.error(e);
      res.status(500).json({ error: 'SERVER', message: 'Server xatoligi' });
    }
  };

  r.get('/me', h(a => ({ ...a, company: a.company_id ? store.get('companies', a.company_id) : null })));
  r.get('/shop-orders', h(a => {
    service.role(a, 'shipper');
    return store.all('shop_orders', o => o.shipper_company_id === a.company_id).map(o => ({
      ...o,
      shop: store.get('shops', o.shop_id),
      items: store.all('shop_order_items', i => i.order_id === o.id).map(i => ({ ...i, name: store.get('products', i.product_id)?.name })),
    }));
  }));
  r.get('/shipments', h(a => {
    service.role(a, 'shipper');
    return store.all('shipments', s => s.shipper_company_id === a.company_id)
      .sort((x, y) => (x.created_at < y.created_at ? 1 : -1))
      .map(s => service.getShipment(s.id, a));
  }));
  r.post('/shop-orders/mine', h((a, req) => service.createShopOrder(a, req.body), { status: 201 }));
  r.get('/products', h(a => {
    service.role(a, 'shop');
    const shop = store.all('shops', s => s.owner_user_id === a.id)[0];
    return shop ? store.all('products', p => p.company_id === shop.shipper_company_id) : [];
  }));
  r.post('/shipments', h((a, req) => service.createShipment(a, req.body.orderIds), { status: 201 }));
  r.get('/shipments/:id', h((a, req) => service.getShipment(req.params.id, a)));
  r.post('/shipments/:id/start', h((a, req) => service.startShipment(a, req.params.id)));
  r.get('/dispatch/:tp', h((a, req) => service.dispatchView(a, req.params.tp)));
  r.post('/legs/:id/confirm', h((a, req) => service.confirmLeg(a, req.params.id)));
  r.post('/legs/:id/replace', h((a, req) => service.replaceVehicle(a, req.params.id, req.body.vehicleId)));
  r.get('/driver/legs', h(a => service.driverLegs(a)));
  r.post('/handoffs/:id/confirm', h((a, req) => service.confirmHandoff(a, req.params.id)));
  r.post('/stops/:id/delivered', h((a, req) => service.markDelivered(a, req.params.id)));
  r.get('/shop/home', h(a => service.shopHome(a)));
  r.post('/deliveries/:id/confirm', h((a, req) => service.confirmDelivery(a, req.params.id, req.body)));
  r.post('/locations', h((a, req) => service.reportLocation(a, req.body)));
  r.get('/ads', h(a => service.listAds(a)));
  r.post('/ads', h((a, req) => service.createAd(a, req.body), { status: 201 }));

  if (demo) {
    r.get('/demo/state', h(() => ({
      now: service.clock.iso(),
      notifications: store.all('notifications'),
      users: store.all('users').map(u => ({ id: u.id, full_name: u.full_name, role: u.role })),
    }), { open: true }));
    r.post('/demo/tick', h((a, req) => service.tick(req.body.minutes), { open: true }));
    r.post('/demo/reset', h(() => { demo.reset(); return { ok: true }; }, { open: true }));
  }
  return r;
}

module.exports = { createDealerlessRouter };
