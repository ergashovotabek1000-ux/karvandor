// Phase-1 deferred minors and shop ordering (phase 2, Task 6).
const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../../src/dealerless/store');
const { createClock } = require('../../src/dealerless/clock');
const { demoSeed, DEMO_START } = require('../../src/dealerless/seed');
const { createDealerlessService } = require('../../src/dealerless/service');

const rejects = (fn, status, code) => assert.throws(fn, e => e.status === status && (!code || e.code === code), `expected ${status} ${code}`);

function setup() {
  const seed = demoSeed();
  seed.shops = seed.shops.map(s => ({ ...s, shipper_company_id: 'co-navoiy-un' }));
  const store = createStore(seed);
  const clock = createClock(DEMO_START);
  const svc = createDealerlessService({ store, clock, notifier: { send() {} } });
  const u = id => store.get('users', id);
  const ownerOf = shopId => u(store.get('shops', shopId).owner_user_id);
  return { store, clock, svc, u, ownerOf };
}

function started(t) {
  const r = t.svc.createShipment(t.u('u-zavod'), t.store.all('shop_orders').map(o => o.id));
  for (const l of r.legs.filter(x => x.kind === 'lastmile')) t.svc.confirmLeg(t.u(l.region === 'Samarqand' ? 'u-disp-sam' : 'u-disp-qar'), l.id);
  t.clock.advance(30);
  t.svc.startShipment(t.u('u-zavod'), r.shipment.id);
  return r;
}

test('shop places an order that the zavod then sees as open', () => {
  const t = setup();
  const owner = t.ownerOf('shop-nodira');
  const order = t.svc.createShopOrder(owner, { items: [{ product_id: 'prod-oliy', qty: 12 }, { product_id: 'prod-birinchi', qty: 3 }] });
  assert.equal(order.status, 'open');
  assert.equal(order.shop_id, 'shop-nodira');
  assert.equal(order.shipper_company_id, 'co-navoiy-un');
  const items = t.store.all('shop_order_items', i => i.order_id === order.id);
  assert.deepEqual(items.map(i => [i.product_id, i.qty]), [['prod-oliy', 12], ['prod-birinchi', 3]]);
  assert.ok(t.store.all('shop_orders', o => o.shipper_company_id === 'co-navoiy-un' && o.status === 'open').some(o => o.id === order.id));
});

test('foreign product → BAD_PRODUCT; bad qty → BAD_QTY; non-shop → 403', () => {
  const t = setup();
  t.store.insert('products', { id: 'prod-x', name: 'Boshqa', unit: 'qop', weight_kg: 50, company_id: 'co-sam-trans' });
  const owner = t.ownerOf('shop-nodira');
  rejects(() => t.svc.createShopOrder(owner, { items: [{ product_id: 'prod-x', qty: 1 }] }), 400, 'BAD_PRODUCT');
  rejects(() => t.svc.createShopOrder(owner, { items: [{ product_id: 'nope', qty: 1 }] }), 400, 'BAD_PRODUCT');
  rejects(() => t.svc.createShopOrder(owner, { items: [{ product_id: 'prod-oliy', qty: 0 }] }), 400, 'BAD_QTY');
  rejects(() => t.svc.createShopOrder(owner, { items: [{ product_id: 'prod-oliy', qty: 1.5 }] }), 400, 'BAD_QTY');
  rejects(() => t.svc.createShopOrder(owner, { items: [] }), 400, 'BAD_QTY');
  rejects(() => t.svc.createShopOrder(t.u('u-zavod'), { items: [{ product_id: 'prod-oliy', qty: 1 }] }), 403, 'FORBIDDEN');
});

test('getShipment with an actor: shop → 403, shipper and own dispatcher see it, other shipper → 403', () => {
  const t = setup();
  const r = t.svc.createShipment(t.u('u-zavod'), ['ord-nodira']);
  rejects(() => t.svc.getShipment(r.shipment.id, t.ownerOf('shop-nodira')), 403, 'FORBIDDEN');
  assert.equal(t.svc.getShipment(r.shipment.id, t.u('u-zavod')).shipment.id, r.shipment.id);
  assert.equal(t.svc.getShipment(r.shipment.id, t.u('u-disp-sam')).shipment.id, r.shipment.id);
  rejects(() => t.svc.getShipment(r.shipment.id, t.u('u-disp-qar')), 403, 'FORBIDDEN');
  assert.equal(t.svc.getShipment(r.shipment.id, t.u('u-admin')).shipment.id, r.shipment.id);
  t.store.update('users', 'u-zavod', { company_id: 'co-sam-trans' });
  rejects(() => t.svc.getShipment(r.shipment.id, t.u('u-zavod')), 403, 'FORBIDDEN');
});

test('startShipment with an unassigned lastmile leg warns UNASSIGNED_LASTMILE and sets depart_at to now', () => {
  const t = setup();
  for (const v of t.store.all('vehicles', x => x.region === 'Qashqadaryo')) t.store.update('vehicles', v.id, { status: 'maintenance' });
  const r = t.svc.createShipment(t.u('u-zavod'), t.store.all('shop_orders').map(o => o.id));
  assert.ok(r.legs.some(l => l.kind === 'lastmile' && !l.vehicle_id));
  t.clock.advance(45);
  const s = t.svc.startShipment(t.u('u-zavod'), r.shipment.id);
  assert.deepEqual(s.warnings, ['UNASSIGNED_LASTMILE']);
  assert.equal(t.store.get('shipments', r.shipment.id).depart_at, t.clock.iso());
});

test('startShipment with every leg assigned has no warnings', () => {
  const t = setup();
  const r = t.svc.createShipment(t.u('u-zavod'), ['ord-nodira']);
  assert.deepEqual(t.svc.startShipment(t.u('u-zavod'), r.shipment.id).warnings, []);
});

test('handoff confirmed at start time → NOT_ARRIVED; allowed 15 min before the stop ETA', () => {
  const t = setup();
  const r = started(t);
  const lh = t.store.all('legs', l => l.shipment_id === r.shipment.id && l.kind === 'linehaul')[0];
  const stop = t.store.all('leg_stops', s => s.leg_id === lh.id && s.transfer_point_id === 'tp-sam')[0];
  const h = t.store.all('handoffs', x => x.transfer_point_id === 'tp-sam')[0];
  rejects(() => t.svc.confirmHandoff(t.u('u-fura'), h.id), 409, 'NOT_ARRIVED');
  t.clock.advance((Date.parse(stop.eta) - t.clock.now().getTime()) / 60000 - 15);
  assert.ok(t.svc.confirmHandoff(t.u('u-fura'), h.id).linehaul_confirmed_at);
});

test('a notification from an earlier leg is not in the new leg\'s notifications', () => {
  const t = setup();
  const r = started(t);
  const leg = t.store.all('legs', l => l.shipment_id === r.shipment.id && l.vehicle_id === 'veh-sanjar')[0];
  t.store.insert('notifications', { user_id: 'u-sanjar', leg_id: 'old-leg', text: 'eski', at: t.clock.iso() });
  t.store.insert('notifications', { user_id: 'u-sanjar', leg_id: leg.id, text: 'yangi', at: t.clock.iso() });
  const mine = t.svc.driverLegs(t.u('u-sanjar')).find(l => l.id === leg.id);
  assert.deepEqual(mine.notifications.map(n => n.text), ['yangi']);
});
