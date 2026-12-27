const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../../src/dealerless/store');
const { createClock } = require('../../src/dealerless/clock');
const { demoSeed, DEMO_START } = require('../../src/dealerless/seed');
const { createDealerlessService } = require('../../src/dealerless/service');

const rejects = (fn, status, code) => assert.throws(fn, e => e.status === status && (!code || e.code === code));

function started() {
  const store = createStore(demoSeed());
  const clock = createClock(DEMO_START);
  const notifier = { messages: [], send(m) { this.messages.push(m); } };
  const svc = createDealerlessService({ store, clock, notifier });
  const u = id => store.get('users', id);
  const r = svc.createShipment(u('u-zavod'), store.all('shop_orders').map(o => o.id));
  for (const l of r.legs.filter(x => x.kind === 'lastmile')) {
    svc.confirmLeg(u(l.region === 'Samarqand' ? 'u-disp-sam' : 'u-disp-qar'), l.id);
  }
  clock.advance(30);
  svc.startShipment(u('u-zavod'), r.shipment.id);
  const sid = r.shipment.id;
  const lh = store.all('legs', l => l.shipment_id === sid && l.kind === 'linehaul')[0];
  const samStop = store.all('leg_stops', s => s.leg_id === lh.id && s.transfer_point_id === 'tp-sam')[0];
  const legOf = vid => store.all('legs', l => l.vehicle_id === vid)[0];
  const handoffOf = vid => store.all('handoffs', h => h.lastmile_leg_id === legOf(vid).id)[0];
  const deliveryOf = shop => store.all('deliveries', d => d.shop_id === shop)[0];
  const tickUntilAlert = () => { while (Date.parse(samStop.eta) - clock.now().getTime() > 60 * 60000) svc.tick(5); };
  // The fura must be at the cross-dock (or ≤ 15 min away) before a handoff.
  const arriveAt = tp => {
    const stop = store.all('leg_stops', s => s.leg_id === lh.id && s.transfer_point_id === tp)[0];
    const min = (Date.parse(stop.eta) - clock.now().getTime()) / 60000;
    if (min > 0) svc.tick(min);
  };
  const doSamHandoffs = () => arriveAt('tp-sam') || ['veh-sanjar', 'veh-otabek', 'veh-dilshod'].forEach(v => {
    svc.confirmHandoff(u('u-fura'), handoffOf(v).id);
    svc.confirmHandoff(u(`u-${v.slice(4)}`), handoffOf(v).id);
  });
  return { store, clock, notifier, svc, u, sid, lh, samStop, legOf, handoffOf, deliveryOf, tickUntilAlert, doSamHandoffs, arriveAt };
}

test('alerts go to the three Samarqand drivers 60 minutes before the fura arrives, once', () => {
  const t = started();
  t.tickUntilAlert();
  const msgs = t.notifier.messages;
  assert.deepEqual(msgs.map(m => m.user_id).sort(), ['u-dilshod', 'u-otabek', 'u-sanjar']);
  const sanjar = msgs.find(m => m.user_id === 'u-sanjar').text;
  assert.match(sanjar, /^Fura Samarqand kross-dokga taxminan \d+ daqiqada yetadi\. Sizga 60 qop\. \d\d:\d\d gacha yetib boring\.$/);
  assert.ok(msgs.find(m => m.user_id === 'u-otabek').text.includes('Sizga 50 qop'));
  assert.ok(msgs.find(m => m.user_id === 'u-dilshod').text.includes('Sizga 40 qop'));
  t.svc.tick(5);
  assert.equal(t.notifier.messages.length, 3);
});

test('tick records vehicle locations for the moving fura', () => {
  const t = started();
  t.svc.tick(30);
  const loc = t.store.all('vehicle_locations', l => l.vehicle_id === 'veh-fura')[0];
  assert.ok(loc && loc.lng > 65.374 && loc.at === t.clock.iso());
});

test('markDelivered before the handoff is refused', () => {
  const t = started();
  const stop = t.store.get('leg_stops', t.deliveryOf('shop-nodira').stop_id);
  rejects(() => t.svc.markDelivered(t.u('u-sanjar'), stop.id), 409, 'HANDOFF_PENDING');
});

test('handoffs: both sides confirm; transfer stop becomes done; repeat is a no-op', () => {
  const t = started();
  rejects(() => t.svc.confirmHandoff(t.u('u-akmal'), t.handoffOf('veh-sanjar').id), 403);
  t.doSamHandoffs();
  assert.equal(t.samStop.status, 'done');
  const h = t.handoffOf('veh-sanjar');
  const at = h.linehaul_confirmed_at;
  t.clock.advance(5);
  t.svc.confirmHandoff(t.u('u-fura'), h.id);
  assert.equal(t.handoffOf('veh-sanjar').linehaul_confirmed_at, at);
});

test('Nodira: delivered, shop confirms 19+5, repeat returns same', () => {
  const t = started();
  t.doSamHandoffs();
  const d = t.deliveryOf('shop-nodira');
  t.svc.markDelivered(t.u('u-sanjar'), d.stop_id);
  assert.equal(t.deliveryOf('shop-nodira').status, 'awaiting_shop');
  const items = [{ product_id: 'prod-oliy', received: 19, damaged: 0 }, { product_id: 'prod-birinchi', received: 5, damaged: 0 }];
  const a = t.svc.confirmDelivery(t.u('u-shop-nodira'), d.id, { items });
  assert.equal(a.status, 'accepted');
  assert.equal(a.items[0].received, 19);
  const b = t.svc.confirmDelivery(t.u('u-shop-nodira'), d.id, { items });
  assert.deepEqual(a, b);
});

test('bad quantities are rejected and nothing is saved', () => {
  const t = started();
  t.doSamHandoffs();
  const d = t.deliveryOf('shop-nodira');
  t.svc.markDelivered(t.u('u-sanjar'), d.stop_id);
  rejects(() => t.svc.confirmDelivery(t.u('u-shop-nodira'), d.id, { items: [{ product_id: 'prod-oliy', received: 20, damaged: 1 }, { product_id: 'prod-birinchi', received: 5, damaged: 0 }] }), 400, 'BAD_QTY');
  rejects(() => t.svc.confirmDelivery(t.u('u-shop-nodira'), d.id, { items: [{ product_id: 'prod-oliy', received: -1, damaged: 0 }, { product_id: 'prod-birinchi', received: 5, damaged: 0 }] }), 400, 'BAD_QTY');
  rejects(() => t.svc.confirmDelivery(t.u('u-shop-nodira'), d.id, { items: [{ product_id: 'prod-oliy', received: 2.5, damaged: 0 }, { product_id: 'prod-birinchi', received: 5, damaged: 0 }] }), 400, 'BAD_QTY');
  rejects(() => t.svc.confirmDelivery(t.u('u-shop-nodira'), d.id, { items: [{ product_id: 'prod-oliy', received: 20, damaged: 0 }] }), 400, 'BAD_QTY');
  const now = t.deliveryOf('shop-nodira');
  assert.equal(now.status, 'awaiting_shop');
  assert.equal(now.items[0].received, null);
});

test('confirm before the driver marks delivered → 409; another shop → 403', () => {
  const t = started();
  const d = t.deliveryOf('shop-nodira');
  const items = [{ product_id: 'prod-oliy', received: 20, damaged: 0 }, { product_id: 'prod-birinchi', received: 5, damaged: 0 }];
  rejects(() => t.svc.confirmDelivery(t.u('u-shop-nodira'), d.id, { items }), 409);
  rejects(() => t.svc.confirmDelivery(t.u('u-shop-barakat'), d.id, { items }), 403);
});

test('shopHome shows incoming truck and Samarqand-only active ad', () => {
  const t = started();
  t.doSamHandoffs();
  t.svc.tick(5);
  const h = t.svc.shopHome(t.u('u-shop-nodira'));
  assert.equal(h.incoming.length, 1);
  assert.ok(h.incoming[0].etaMin >= 0);
  assert.equal(h.incoming[0].vehicle.id, 'veh-sanjar');
  assert.ok(h.incoming[0].location && typeof h.incoming[0].location.lat === 'number');
  assert.deepEqual(h.ads.map(a => a.id), ['ad-1']);
  assert.deepEqual(t.svc.shopHome(t.u('u-shop-nasaf')).ads, []);
  rejects(() => t.svc.shopHome(t.u('u-zavod')), 403);
});

test('shipment completes after all 14 shops confirm; fura is free again', () => {
  const t = started();
  t.doSamHandoffs();
  t.arriveAt('tp-qar');
  for (const v of ['veh-isuzu', 'veh-akmal']) {
    t.svc.confirmHandoff(t.u('u-fura'), t.handoffOf(v).id);
    t.svc.confirmHandoff(t.u(v === 'veh-isuzu' ? 'u-isuzu' : 'u-akmal'), t.handoffOf(v).id);
  }
  for (const d of t.store.all('deliveries')) {
    const leg = t.store.get('legs', d.leg_id);
    const driverUser = t.store.get('drivers', t.store.get('vehicles', leg.vehicle_id).driver_id).user_id;
    t.svc.markDelivered(t.u(driverUser), d.stop_id);
    assert.notEqual(t.store.get('shipments', t.sid).status, 'completed');
    t.svc.confirmDelivery(t.u(`u-${d.shop_id}`), d.id, { items: d.items.map(i => ({ product_id: i.product_id, received: i.ordered, damaged: 0 })) });
  }
  assert.equal(t.store.get('shipments', t.sid).status, 'completed');
  assert.equal(t.store.get('vehicles', 'veh-fura').status, 'available');
  assert.equal(t.store.get('vehicles', 'veh-sanjar').status, 'available');
  assert.ok(t.store.all('legs').every(l => l.status === 'completed'));
});

test('driverLegs lists the driver leg with stops and position', () => {
  const t = started();
  const legs = t.svc.driverLegs(t.u('u-sanjar'));
  assert.equal(legs.length, 1);
  assert.equal(legs[0].stops[0].shop.name.length > 0, true);
  assert.ok(legs[0].handoff && legs[0].position);
  const nod = legs[0].stops.find(x => x.shop_id === 'shop-nodira');
  assert.deepEqual(nod.delivery.items.map(i => [i.name, i.ordered]), [['Un · Oliy nav', 20], ['Un · Birinchi nav', 5]]);
});

test('reportLocation upserts the driver vehicle location', () => {
  const t = started();
  t.svc.reportLocation(t.u('u-sanjar'), { lat: 39.7, lng: 66.95 });
  t.svc.reportLocation(t.u('u-sanjar'), { lat: 39.71, lng: 66.95 });
  const rows = t.store.all('vehicle_locations', l => l.vehicle_id === 'veh-sanjar');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].lat, 39.71);
  rejects(() => t.svc.reportLocation(t.u('u-sanjar'), { lat: 'x', lng: 1 }), 400);
});

test('ads: superadmin only', () => {
  const t = started();
  rejects(() => t.svc.createAd(t.u('u-zavod'), { title: 'x', regions: ['Samarqand'], starts_on: '2026-12-01', ends_on: '2026-12-31' }), 403);
  const ad = t.svc.createAd(t.u('u-admin'), { title: 'Yangi', body: 'b', regions: ['Qashqadaryo'], starts_on: '2026-12-01', ends_on: '2026-12-31' });
  assert.equal(ad.active, true);
  assert.ok(t.svc.listAds(t.u('u-admin')).some(a => a.id === ad.id));
  assert.deepEqual(t.svc.shopHome(t.u('u-shop-nasaf')).ads.map(a => a.title), ['Yangi']);
  rejects(() => t.svc.createAd(t.u('u-admin'), { title: '', regions: [] }), 400);
});

test('getShipment includes current vehicle locations for the map', () => {
  const t = started();
  t.svc.tick(30);
  const s = t.svc.getShipment(t.sid);
  assert.ok(s.locations.some(l => l.vehicle_id === 'veh-fura'));
  assert.deepEqual(s.transferPoints.map(t => t.name), ['Samarqand kross-dok', 'Qarshi kross-dok']);
});
