const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPlan } = require('../../src/dealerless/planner');
const { isEligible, proposeAssignments } = require('../../src/dealerless/assign');
const { demoSeed } = require('../../src/dealerless/seed');
const { planInput } = require('./helpers');

function propose(seed = demoSeed()) {
  const plan = buildPlan(planInput(seed));
  const p = proposeAssignments(plan, seed.vehicles, seed.drivers, { originRegion: 'Navoiy' });
  const byDistrict = Object.fromEntries(p.lastmile.map(a => [plan.lastmile[a.legIndex].district, a.vehicleId]));
  return { p, byDistrict };
}

test('demo proposal maps each district to the expected truck', () => {
  const { p, byDistrict } = propose();
  assert.equal(p.linehaulVehicleId, 'veh-fura');
  assert.deepEqual(byDistrict, {
    'Samarqand sh.': 'veh-sanjar', Urgut: 'veh-otabek', 'Pastdarg‘om': 'veh-dilshod',
    'Qarshi sh.': 'veh-isuzu', Koson: 'veh-akmal',
  });
});

test('unapproved Bekzod is nearest but never proposed', () => {
  const seed = demoSeed();
  const { byDistrict } = propose(seed);
  assert.ok(!Object.values(byDistrict).includes('veh-bekzod'));
  const v = seed.vehicles.find(x => x.id === 'veh-bekzod');
  const d = seed.drivers.find(x => x.id === v.driver_id);
  assert.deepEqual(isEligible(v, d, { kg: 2000, region: 'Samarqand', kind: 'small' }), { ok: false, reason: 'NOT_APPROVED' });
});

test('unapproved driver on an approved vehicle is not eligible', () => {
  const seed = demoSeed();
  const v = seed.vehicles.find(x => x.id === 'veh-sanjar');
  const d = { ...seed.drivers.find(x => x.id === v.driver_id), approved_by_company_at: null };
  assert.equal(isEligible(v, d, { kg: 100, region: 'Samarqand', kind: 'small' }).reason, 'NOT_APPROVED');
});

test('Kamol is too small for 2000 kg', () => {
  const seed = demoSeed();
  const v = seed.vehicles.find(x => x.id === 'veh-kamol');
  const d = seed.drivers.find(x => x.id === v.driver_id);
  assert.deepEqual(isEligible(v, d, { kg: 2000, region: 'Samarqand', kind: 'small' }), { ok: false, reason: 'TOO_SMALL' });
});

test('busy, wrong region and wrong kind are rejected', () => {
  const seed = demoSeed();
  const v = seed.vehicles.find(x => x.id === 'veh-otabek');
  const d = seed.drivers.find(x => x.id === v.driver_id);
  assert.equal(isEligible({ ...v, status: 'on_trip' }, d, { kg: 100, region: 'Samarqand', kind: 'small' }).reason, 'BUSY');
  assert.equal(isEligible(v, d, { kg: 100, region: 'Qashqadaryo', kind: 'small' }).reason, 'WRONG_REGION');
  assert.equal(isEligible(v, d, { kg: 100, region: 'Samarqand', kind: 'fura' }).reason, 'WRONG_KIND');
  assert.deepEqual(isEligible(v, d, { kg: 100, region: 'Samarqand', kind: 'small' }), { ok: true });
});

test('when all Samarqand trucks are busy, those legs stay unassigned', () => {
  const seed = demoSeed();
  seed.vehicles.filter(v => v.company_id === 'co-sam-trans').forEach(v => { v.status = 'on_trip'; });
  const { byDistrict } = propose(seed);
  assert.equal(byDistrict['Samarqand sh.'], null);
  assert.equal(byDistrict.Urgut, null);
  assert.equal(byDistrict['Pastdarg‘om'], null);
  assert.equal(byDistrict['Qarshi sh.'], 'veh-isuzu');
  assert.equal(byDistrict.Koson, 'veh-akmal');
});
