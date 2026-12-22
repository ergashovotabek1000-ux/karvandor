// Regression tests for the final whole-branch review findings.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../../src/dealerless/store');
const { createClock } = require('../../src/dealerless/clock');
const { demoSeed, DEMO_START } = require('../../src/dealerless/seed');
const { createDealerlessService } = require('../../src/dealerless/service');

const rejects = (fn, status, code) => assert.throws(fn, e => e.status === status && (!code || e.code === code));

function setup(orderIds = ['ord-nodira', 'ord-barakat']) {
  const store = createStore(demoSeed());
  const clock = createClock(DEMO_START);
  const sent = [];
  const svc = createDealerlessService({ store, clock, notifier: { send: m => sent.push(m) } });
  const u = id => store.get('users', id);
  const r = svc.createShipment(u('u-zavod'), orderIds);
  const lm = store.get('legs', r.legs.find(l => l.kind === 'lastmile').id);
  const handoff = store.all('handoffs', h => h.lastmile_leg_id === lm.id)[0];
  return { store, clock, sent, svc, u, r, lm, handoff };
}

test('a lastmile driver cannot take cargo before the dispatcher confirms the leg', () => {
  const t = setup();
  t.svc.startShipment(t.u('u-zavod'), t.r.shipment.id);
  assert.equal(t.lm.assignment_status, 'proposed');
  assert.deepEqual(t.svc.driverLegs(t.u('u-sanjar')), []);
  rejects(() => t.svc.confirmHandoff(t.u('u-sanjar'), t.handoff.id), 409, 'NOT_CONFIRMED');
});

test('the vehicle cannot be replaced once the cargo was handed off', () => {
  const t = setup();
  t.svc.confirmLeg(t.u('u-disp-sam'), t.lm.id);
  t.svc.startShipment(t.u('u-zavod'), t.r.shipment.id);
  const stop = t.store.all('leg_stops', s => s.leg_id === t.handoff.linehaul_leg_id && s.transfer_point_id === t.handoff.transfer_point_id)[0];
  t.svc.tick((Date.parse(stop.eta) - t.clock.now().getTime()) / 60000);
  t.svc.confirmHandoff(t.u('u-fura'), t.handoff.id);
  t.svc.confirmHandoff(t.u('u-sanjar'), t.handoff.id);
  rejects(() => t.svc.replaceVehicle(t.u('u-disp-sam'), t.lm.id, 'veh-otabek'), 409, 'HANDOFF_DONE');
  assert.equal(t.store.get('legs', t.lm.id).vehicle_id, 'veh-sanjar');
});

test('legs of a completed shipment cannot be confirmed or replaced', () => {
  const t = setup();
  t.store.update('shipments', t.r.shipment.id, { status: 'completed' });
  rejects(() => t.svc.confirmLeg(t.u('u-disp-sam'), t.lm.id), 409, 'SHIPMENT_CLOSED');
  rejects(() => t.svc.replaceVehicle(t.u('u-disp-sam'), t.lm.id, 'veh-otabek'), 409, 'SHIPMENT_CLOSED');
  assert.equal(t.store.get('vehicles', 'veh-sanjar').status, 'available');
});

test('duplicate order ids are refused', () => {
  const t = setup(['ord-nodira']);
  const fresh = createDealerlessService({ store: createStore(demoSeed()), clock: createClock(DEMO_START), notifier: { send() {} } });
  rejects(() => fresh.createShipment(t.u('u-zavod'), ['ord-nodira', 'ord-nodira']), 400, 'DUP_ORDER');
});

test('a replacement driver gets the 60-minute alert', () => {
  const t = setup();
  t.svc.startShipment(t.u('u-zavod'), t.r.shipment.id);
  for (let i = 0; i < 40 && !t.sent.length; i++) t.svc.tick(10);
  assert.deepEqual(t.sent.map(m => m.user_id), ['u-sanjar']);
  t.svc.replaceVehicle(t.u('u-disp-sam'), t.lm.id, 'veh-otabek');
  t.svc.tick(5);
  assert.deepEqual(t.sent.map(m => m.user_id), ['u-sanjar', 'u-otabek']);
});
