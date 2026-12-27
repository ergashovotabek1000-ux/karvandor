// Pre-pilot security: blocking a driver who left, and migration 006.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createStore } = require('../../src/dealerless/store');
const { createClock } = require('../../src/dealerless/clock');
const { demoSeed, DEMO_START } = require('../../src/dealerless/seed');
const { createDealerlessService } = require('../../src/dealerless/service');
const { bootMigratedDb } = require('./live-boot');

const rejects = (fn, status, code) => assert.throws(fn, e => e.status === status && (!code || e.code === code), `expected ${status} ${code}`);

function setup() {
  const store = createStore(demoSeed());
  const clock = createClock(DEMO_START);
  const svc = createDealerlessService({ store, clock, notifier: { send() {} } });
  const u = id => store.get('users', id);
  return { store, clock, svc, u };
}
const allOrders = t => t.store.all('shop_orders').map(o => o.id);

test('dispatcher blocks own driver: user inactive, vehicle never proposed', () => {
  const t = setup();
  const r = t.svc.blockDriver(t.u('u-disp-sam'), 'drv-sanjar');
  assert.equal(r.driver.blocked_at, t.clock.iso());
  assert.equal(t.u('u-sanjar').is_active, false);
  const sh = t.svc.createShipment(t.u('u-zavod'), allOrders(t));
  assert.ok(!sh.legs.some(l => l.vehicle_id === 'veh-sanjar'));
});

test('blocked driver cannot act and cannot log in again', () => {
  const t = setup();
  t.svc.blockDriver(t.u('u-disp-sam'), 'drv-sanjar');
  rejects(() => t.svc.driverLegs(t.u('u-sanjar')), 403, 'BLOCKED');
  rejects(() => t.svc.reportLocation(t.u('u-sanjar'), { lat: 39.6, lng: 66.9 }), 403, 'BLOCKED');
  t.store.update('users', 'u-sanjar', { telegram_id: 7777 });
  rejects(() => t.svc.loginTelegram({ id: 7777, first_name: 'S' }), 403, 'BLOCKED');
});

test('blocking frees a proposed last-mile leg; unblock restores access', () => {
  const t = setup();
  const sh = t.svc.createShipment(t.u('u-zavod'), allOrders(t));
  const leg = sh.legs.find(l => l.vehicle_id === 'veh-sanjar');
  assert.ok(leg, 'sanjar is proposed in the plan');
  const r = t.svc.blockDriver(t.u('u-disp-sam'), 'drv-sanjar');
  assert.deepEqual(r.freedLegs, [leg.id]);
  const after = t.store.get('legs', leg.id);
  assert.equal(after.vehicle_id, null);
  assert.equal(after.assignment_status, 'unassigned');
  assert.equal(t.store.get('vehicles', 'veh-sanjar').status, 'available');

  t.svc.unblockDriver(t.u('u-disp-sam'), 'drv-sanjar');
  assert.equal(t.u('u-sanjar').is_active, true);
  assert.equal(t.store.get('drivers', 'drv-sanjar').blocked_at, null);
  assert.deepEqual(t.svc.driverLegs(t.u('u-sanjar')), []);
});

test('only the driver\'s own company dispatcher can block; others get 403', () => {
  const t = setup();
  const other = t.store.all('users', u => u.role === 'dispatcher' && u.company_id !== 'co-sam-trans')[0];
  if (other) rejects(() => t.svc.blockDriver(other, 'drv-sanjar'), 403, 'FORBIDDEN');
  rejects(() => t.svc.blockDriver(t.u('u-zavod'), 'drv-sanjar'), 403, 'FORBIDDEN');
  rejects(() => t.svc.blockDriver(t.u('u-sanjar'), 'drv-sanjar'), 403);
});

test('dispatchView lists the company drivers with their blocked state', () => {
  const t = setup();
  t.svc.blockDriver(t.u('u-disp-sam'), 'drv-sanjar');
  const tp = t.store.all('transfer_points', x => x.region === 'Samarqand')[0];
  const v = t.svc.dispatchView(t.u('u-disp-sam'), tp.id);
  const row = v.drivers.find(d => d.id === 'drv-sanjar');
  assert.ok(row && row.blocked_at);
  assert.ok(v.drivers.every(d => d.company_id === 'co-sam-trans'));
});

test('migration 006 enables RLS on every biznesbop_backup table and adds drivers.blocked_at', async () => {
  const db = await bootMigratedDb();
  await db.exec(`CREATE SCHEMA biznesbop_backup; CREATE TABLE biznesbop_backup.api_keys(id int); CREATE TABLE biznesbop_backup.orders(id int);`);
  await db.exec(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'supabase', 'migrations', '006_security_hardening.sql'), 'utf8'));
  const { rows } = await db.query(`select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='biznesbop_backup' and c.relkind='r'`);
  assert.equal(rows.length, 2);
  assert.ok(rows.every(r => r.relrowsecurity));
  const col = await db.query(`select 1 from information_schema.columns where table_name='drivers' and column_name='blocked_at'`);
  assert.equal(col.rows.length, 1);
});
