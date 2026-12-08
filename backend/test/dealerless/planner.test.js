const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPlan } = require('../../src/dealerless/planner');
const { demoSeed } = require('../../src/dealerless/seed');
const { planInput } = require('./helpers');

const MIN = 60000;
const etaAt = (plan, tp) => plan.linehaul.stops.find(s => s.transfer_point_id === tp).eta;

test('linehaul visits Samarqand then Qarshi with 150 and 220 bags', () => {
  const plan = buildPlan(planInput());
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.linehaul.stops.map(s => s.transfer_point_id), ['tp-sam', 'tp-qar']);
  assert.deepEqual(plan.linehaul.stops.map(s => s.bags), [150, 220]);
});

test('totals are 370 bags and 18500 kg', () => {
  assert.deepEqual(buildPlan(planInput()).totals, { bags: 370, kg: 18500 });
});

test('five lastmile legs; tp-sam districts ordered by kg desc', () => {
  const plan = buildPlan(planInput());
  assert.equal(plan.lastmile.length, 5);
  const sam = plan.lastmile.filter(l => l.transfer_point_id === 'tp-sam');
  assert.deepEqual(sam.map(l => l.district), ['Samarqand sh.', 'Urgut', 'Pastdarg‘om']);
  assert.deepEqual(sam.map(l => l.kg), [3000, 2500, 2000]);
});

test('lastmile arrive_by is 15 minutes before linehaul ETA at its transfer point', () => {
  const plan = buildPlan(planInput());
  for (const l of plan.lastmile) {
    assert.equal(Date.parse(l.arrive_by), Date.parse(etaAt(plan, l.transfer_point_id)) - 15 * MIN);
  }
});

test('lastmile first stop is after linehaul departs the transfer point; stops ascend', () => {
  const plan = buildPlan(planInput());
  for (const l of plan.lastmile) {
    const dep = plan.linehaul.stops.find(s => s.transfer_point_id === l.transfer_point_id).depart;
    assert.ok(Date.parse(l.stops[0].eta) > Date.parse(dep));
    for (let i = 1; i < l.stops.length; i++) assert.ok(Date.parse(l.stops[i].eta) > Date.parse(l.stops[i - 1].eta));
    assert.equal(l.stops.reduce((a, s) => a + s.bags, 0), l.bags);
  }
});

test('linehaul stop depart = eta + 40 min, and first eta after departAt', () => {
  const plan = buildPlan(planInput());
  const [s1] = plan.linehaul.stops;
  assert.equal(Date.parse(s1.depart) - Date.parse(s1.eta), 40 * MIN);
  assert.ok(Date.parse(s1.eta) > Date.parse('2026-12-08T01:00:00Z'));
});

test('order in a region without a transfer point fails with NO_TRANSFER_POINT', () => {
  const seed = demoSeed();
  seed.shops.find(s => s.id === 'shop-nodira').region = 'Buxoro';
  assert.deepEqual(buildPlan(planInput(seed)), { ok: false, error: 'NO_TRANSFER_POINT', region: 'Buxoro' });
});

test('Nodira Market is the first stop of the Samarqand sh. leg (demo story)', () => {
  const plan = buildPlan(planInput());
  const leg = plan.lastmile.find(l => l.district === 'Samarqand sh.');
  assert.equal(leg.stops[0].shop_id, 'shop-nodira');
});
