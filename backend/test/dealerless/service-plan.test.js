const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../../src/dealerless/store');
const { createClock } = require('../../src/dealerless/clock');
const { demoSeed, DEMO_START } = require('../../src/dealerless/seed');
const { createDealerlessService } = require('../../src/dealerless/service');
const { positionAt } = require('../../src/dealerless/movement');
const { lerp } = require('../../src/dealerless/geo');

function setup(mutate) {
  const seed = demoSeed();
  if (mutate) mutate(seed);
  const store = createStore(seed);
  const clock = createClock(DEMO_START);
  const notifier = { messages: [], send(m) { this.messages.push(m); } };
  const svc = createDealerlessService({ store, clock, notifier });
  const u = id => store.get('users', id);
  const allOrders = store.all('shop_orders').map(o => o.id);
  return { store, clock, notifier, svc, u, allOrders };
}

const rejects = (fn, status, code) => assert.throws(fn, e => e.status === status && (!code || e.code === code));

test('createShipment builds 6 legs, 14 deliveries, 5 handoffs', () => {
  const { svc, u, allOrders, store } = setup();
  const r = svc.createShipment(u('u-zavod'), allOrders);
  assert.equal(r.legs.length, 6);
  assert.equal(r.deliveries.length, 14);
  assert.equal(r.handoffs.length, 5);
  const samBags = r.handoffs.filter(h => h.transfer_point_id === 'tp-sam').map(h => h.bags);
  assert.deepEqual(samBags, [60, 50, 40]);
  assert.ok(!r.legs.some(l => l.vehicle_id === 'veh-bekzod'));
  assert.ok(store.all('shop_orders').every(o => o.status === 'planned'));
  assert.equal(r.shipment.status, 'planned');
  const nod = r.deliveries.find(d => d.shop_id === 'shop-nodira');
  assert.deepEqual(nod.items, [
    { product_id: 'prod-oliy', ordered: 20, received: null, damaged: null },
    { product_id: 'prod-birinchi', ordered: 5, received: null, damaged: null },
  ]);
});

test('dispatchView for Samarqand dispatcher lists 3 lastmile legs and inbound 150 bags', () => {
  const { svc, u, allOrders } = setup();
  svc.createShipment(u('u-zavod'), allOrders);
  const v = svc.dispatchView(u('u-disp-sam'), 'tp-sam');
  assert.equal(v.lastmile.length, 3);
  assert.equal(v.inbound.stop.bags, 150);
  assert.ok(v.rule.includes('tasdiqlagan'));
  assert.ok(v.lastmile[0].leg.stops.every(st => st.shop && st.shop.name));
  assert.deepEqual(v.pendingApproval.map(x => x.vehicle.id), ['veh-bekzod']);
  assert.equal(v.pendingApproval[0].driver.full_name, 'Bekzod Aliyev');
  assert.ok(v.lastmile.every(l => l.candidates.every(c => c.company_id === 'co-sam-trans' && c.id !== 'veh-bekzod')));
});

test('confirmLeg twice is idempotent and puts the vehicle on_trip', () => {
  const { svc, u, allOrders, store } = setup();
  const r = svc.createShipment(u('u-zavod'), allOrders);
  const leg = r.legs.find(l => l.vehicle_id === 'veh-sanjar');
  const a = svc.confirmLeg(u('u-disp-sam'), leg.id);
  const b = svc.confirmLeg(u('u-disp-sam'), leg.id);
  assert.equal(a.assignment_status, 'confirmed');
  assert.deepEqual(a, b);
  assert.equal(store.get('vehicles', 'veh-sanjar').status, 'on_trip');
});

test('dispatcher of another company cannot confirm', () => {
  const { svc, u, allOrders } = setup();
  const r = svc.createShipment(u('u-zavod'), allOrders);
  const leg = r.legs.find(l => l.vehicle_id === 'veh-sanjar');
  rejects(() => svc.confirmLeg(u('u-disp-qar'), leg.id), 403);
});

test('replaceVehicle rejects unapproved and too-small trucks, accepts eligible', () => {
  const { svc, u, allOrders } = setup();
  const r = svc.createShipment(u('u-zavod'), allOrders);
  const urgut = r.legs.find(l => l.district === 'Urgut');
  rejects(() => svc.replaceVehicle(u('u-disp-sam'), urgut.id, 'veh-bekzod'), 409, 'NOT_APPROVED');
  rejects(() => svc.replaceVehicle(u('u-disp-sam'), urgut.id, 'veh-kamol'), 409, 'TOO_SMALL');
  rejects(() => svc.replaceVehicle(u('u-disp-sam'), urgut.id, 'veh-akmal'), 403);
  rejects(() => svc.replaceVehicle(u('u-disp-sam'), urgut.id, 'veh-sanjar'), 409, 'TAKEN');
  const pd = r.legs.find(l => l.district === 'Pastdarg‘om');
  svc.replaceVehicle(u('u-disp-sam'), pd.id, 'veh-dilshod'); // own vehicle: allowed
  const leg = svc.replaceVehicle(u('u-disp-sam'), urgut.id, 'veh-otabek');
  assert.equal(leg.assignment_status, 'proposed');
});

test('unassigned legs are visible to the region dispatcher', () => {
  const { svc, u, allOrders } = setup(seed => seed.vehicles.filter(v => v.company_id === 'co-sam-trans').forEach(v => { v.status = 'on_trip'; }));
  const r = svc.createShipment(u('u-zavod'), allOrders);
  const un = r.legs.filter(l => l.assignment_status === 'unassigned');
  assert.equal(un.length, 3);
  assert.equal(svc.dispatchView(u('u-disp-sam'), 'tp-sam').lastmile.length, 3);
});

test('region without transfer point → 422 and the store is unchanged', () => {
  const { svc, u, allOrders, store } = setup(seed => { seed.shops.find(s => s.id === 'shop-nodira').region = 'Buxoro'; });
  const before = store.snapshot();
  assert.throws(() => svc.createShipment(u('u-zavod'), allOrders), e => e.status === 422 && e.message === 'Buxoro uchun uzatish nuqtasi yo‘q');
  assert.deepEqual(store.snapshot(), before);
});

test('only the owning shipper can create a shipment from open orders', () => {
  const { svc, u, allOrders } = setup();
  rejects(() => svc.createShipment(u('u-disp-sam'), allOrders), 403);
  rejects(() => svc.createShipment(u('u-zavod'), []), 400);
  svc.createShipment(u('u-zavod'), allOrders.slice(0, 2));
  rejects(() => svc.createShipment(u('u-zavod'), allOrders.slice(0, 1)), 409, 'ORDER_NOT_OPEN');
});

test('startShipment requires shipper and shifts ETAs to now', () => {
  const { svc, u, allOrders, clock } = setup();
  const r = svc.createShipment(u('u-zavod'), allOrders);
  rejects(() => svc.startShipment(u('u-disp-sam'), r.shipment.id), 403);
  const eta0 = r.legs.find(l => l.kind === 'linehaul').stops[0].eta;
  const depart0 = r.shipment.depart_at;
  clock.advance(60);
  const s = svc.startShipment(u('u-zavod'), r.shipment.id);
  assert.equal(s.shipment.status, 'in_transit');
  const lh = s.legs.find(l => l.kind === 'linehaul');
  assert.equal(lh.departed_at, clock.iso());
  const shift = Date.parse(lh.stops[0].eta) - Date.parse(eta0);
  assert.equal(shift, Date.parse(clock.iso()) - Date.parse(depart0));
  assert.equal(shift, 30 * 60000);
});

test('startShipment without a linehaul vehicle → 409', () => {
  const { svc, u, allOrders } = setup(seed => { seed.vehicles.find(v => v.id === 'veh-fura').status = 'maintenance'; });
  const r = svc.createShipment(u('u-zavod'), allOrders);
  rejects(() => svc.startShipment(u('u-zavod'), r.shipment.id), 409, 'NO_LINEHAUL_VEHICLE');
});

// movement
const O = { lat: 0, lng: 0 };
const mkLeg = () => ({ kind: 'lastmile', start_at: '2026-12-08T00:00:00Z', start_ready: true });
const mkStops = () => [
  { seq: 1, lat: 0, lng: 1, eta: '2026-12-08T01:00:00Z', depart: '2026-12-08T01:10:00Z', status: 'pending' },
  { seq: 2, lat: 0, lng: 2, eta: '2026-12-08T02:00:00Z', depart: '2026-12-08T02:10:00Z', status: 'pending' },
];

test('positionAt interpolates halfway between origin and stop 1', () => {
  const p = positionAt(mkLeg(), mkStops(), O, new Date('2026-12-08T00:30:00Z'));
  const exp = lerp(O, { lat: 0, lng: 1 }, 0.5);
  assert.ok(Math.abs(p.lng - exp.lng) < 1e-6 && Math.abs(p.lat - exp.lat) < 1e-6);
  assert.equal(p.atStopSeq, null);
});

test('positionAt holds at an undone stop even past the next eta', () => {
  const p = positionAt(mkLeg(), mkStops(), O, new Date('2026-12-08T03:00:00Z'));
  assert.deepEqual([p.lat, p.lng, p.atStopSeq], [0, 1, 1]);
});

test('positionAt stays at origin before start or when not ready', () => {
  assert.deepEqual(positionAt(mkLeg(), mkStops(), O, new Date('2026-12-07T23:00:00Z')), { lat: 0, lng: 0, atStopSeq: null });
  const p = positionAt({ ...mkLeg(), start_ready: false }, mkStops(), O, new Date('2026-12-08T03:00:00Z'));
  assert.deepEqual(p, { lat: 0, lng: 0, atStopSeq: null });
});

test('positionAt moves on after a done stop', () => {
  const st = mkStops(); st[0].status = 'done';
  const p = positionAt(mkLeg(), st, O, new Date('2026-12-08T01:35:00Z'));
  assert.ok(p.lng > 1 && p.lng < 2);
});
