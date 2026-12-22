// Real GPS: the driver's phone position wins over the planned position, and
// alerts / ETAs follow it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../../src/dealerless/store');
const { createClock } = require('../../src/dealerless/clock');
const { demoSeed, DEMO_START } = require('../../src/dealerless/seed');
const { createDealerlessService } = require('../../src/dealerless/service');

function started() {
  const store = createStore(demoSeed());
  const clock = createClock(DEMO_START);
  const notifier = { messages: [], send(m) { this.messages.push(m); } };
  const svc = createDealerlessService({ store, clock, notifier });
  const u = id => store.get('users', id);
  const r = svc.createShipment(u('u-zavod'), store.all('shop_orders').map(o => o.id));
  for (const l of r.legs.filter(x => x.kind === 'lastmile')) svc.confirmLeg(u(l.region === 'Samarqand' ? 'u-disp-sam' : 'u-disp-qar'), l.id);
  clock.advance(30);
  svc.startShipment(u('u-zavod'), r.shipment.id);
  const sid = r.shipment.id;
  const lh = store.all('legs', l => l.shipment_id === sid && l.kind === 'linehaul')[0];
  const samStop = store.all('leg_stops', s => s.leg_id === lh.id && s.transfer_point_id === 'tp-sam')[0];
  const tp = store.get('transfer_points', 'tp-sam');
  const legOf = vid => store.all('legs', l => l.vehicle_id === vid && l.shipment_id === sid)[0];
  const handoffOf = vid => store.all('handoffs', h => h.lastmile_leg_id === legOf(vid).id)[0];
  const loc = vid => store.all('vehicle_locations', l => l.vehicle_id === vid)[0];
  const minsTo = iso => (Date.parse(iso) - clock.now().getTime()) / 60000;
  return { store, clock, notifier, svc, u, sid, lh, samStop, tp, legOf, handoffOf, loc, minsTo };
}

test('a reported GPS position is not overwritten by the planned position on the next ticks', () => {
  const t = started();
  t.svc.reportLocation(t.u('u-fura'), { lat: 39.95, lng: 65.9 });
  t.svc.tick(1);
  t.svc.tick(1);
  const l = t.loc('veh-fura');
  assert.equal(l.lat, 39.95);
  assert.equal(l.lng, 65.9);
  assert.equal(l.source, 'gps');
});

test('GPS older than 5 minutes gives way to the planned position, marked as plan', () => {
  const t = started();
  t.svc.reportLocation(t.u('u-fura'), { lat: 39.95, lng: 65.9 });
  t.svc.tick(6);
  const l = t.loc('veh-fura');
  assert.equal(l.source, 'plan');
  assert.notEqual(l.lat, 39.95);
});

test('alert follows the real fura: GPS 20 km before the cross-dock fires it early', () => {
  const t = started();
  assert.ok(t.minsTo(t.samStop.eta) > 60, 'planned arrival is still far');
  t.svc.reportLocation(t.u('u-fura'), { lat: t.tp.lat, lng: t.tp.lng - 0.23 }); // ≈ 20 km west
  t.svc.tick(0);
  const to = t.notifier.messages.map(m => m.user_id).sort();
  assert.deepEqual(to, ['u-dilshod', 'u-otabek', 'u-sanjar']);
  const min = Number(/taxminan (\d+) daqiqada/.exec(t.notifier.messages[0].text)[1]);
  assert.ok(min >= 20 && min <= 40, `GPS-based minutes, got ${min}`);
});

test('fura far behind on GPS: no alert at the planned time, and its stop ETA moves later', () => {
  const t = started();
  const plannedEta = t.samStop.eta;
  const origin = t.lh.origin;
  while (t.minsTo(plannedEta) > 55) {
    t.svc.reportLocation(t.u('u-fura'), origin);
    t.svc.tick(5);
  }
  assert.equal(t.notifier.messages.length, 0);
  assert.ok(Date.parse(t.samStop.eta) > Date.parse(plannedEta) + 60 * 60000, 'stop ETA pushed back by the delay');
});

test('shop sees the live GPS position and an ETA computed from it', () => {
  const t = started();
  t.svc.reportLocation(t.u('u-fura'), { lat: t.tp.lat, lng: t.tp.lng });
  t.svc.tick(0);
  for (const v of ['veh-sanjar', 'veh-otabek', 'veh-dilshod']) {
    t.svc.confirmHandoff(t.u('u-fura'), t.handoffOf(v).id);
    t.svc.confirmHandoff(t.u(`u-${v.slice(4)}`), t.handoffOf(v).id);
  }
  const leg = t.legOf('veh-sanjar');
  const first = t.svc.stopsOf(leg.id)[0];
  const shop = t.store.get('shops', first.shop_id);
  t.svc.reportLocation(t.u('u-sanjar'), { lat: shop.lat + 0.01, lng: shop.lng }); // ≈ 1.1 km away
  const home = t.svc.shopHome(t.u(shop.owner_user_id));
  const inc = home.incoming[0];
  assert.equal(inc.location.source, 'gps');
  assert.equal(inc.location.live, true);
  assert.ok(Math.abs(inc.location.lat - (shop.lat + 0.01)) < 1e-9);
  assert.ok(inc.etaMin <= 5, `ETA from GPS, got ${inc.etaMin}`);
});

test('without GPS the shop gets the planned position, marked as not live', () => {
  const t = started();
  const leg = t.legOf('veh-sanjar');
  const first = t.svc.stopsOf(leg.id)[0];
  const shop = t.store.get('shops', first.shop_id);
  const inc = t.svc.shopHome(t.u(shop.owner_user_id)).incoming[0];
  assert.equal(inc.location.source, 'plan');
  assert.equal(inc.location.live, false);
});

test('GPS at the cross-dock lets the fura confirm the handoff before the planned time', () => {
  const t = started();
  assert.ok(t.minsTo(t.samStop.eta) > 30);
  t.svc.reportLocation(t.u('u-fura'), { lat: t.tp.lat + 0.002, lng: t.tp.lng });
  const h = t.svc.confirmHandoff(t.u('u-fura'), t.handoffOf('veh-sanjar').id);
  assert.ok(h.linehaul_confirmed_at);
});
