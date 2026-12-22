const test = require('node:test');
const assert = require('node:assert/strict');
const { TABLES, toDb, fromDb } = require('../../src/dealerless/rowmap');

test('TABLES lists every dealerless table in FK-safe order', () => {
  assert.deepEqual(TABLES, ['companies', 'users', 'drivers', 'vehicles', 'products', 'transfer_points', 'shops', 'shop_orders', 'shop_order_items', 'shipments', 'legs', 'leg_stops', 'handoffs', 'deliveries', 'ads', 'vehicle_locations', 'notifications', 'invites']);
});

test('vehicle round-trip', () => {
  const v = { id: 'a', kind: 'small', plate: '01 A 112 BA', capacity_t: 3, status: 'available' };
  const db = toDb('vehicles', v);
  assert.equal(db.type, 'yuk');
  assert.equal(db.plate_number, '01 A 112 BA');
  assert.equal(db.capacity_tons, 3);
  assert.equal(toDb('vehicles', { ...v, kind: 'fura' }).type, 'fura');
  assert.deepEqual(fromDb('vehicles', { ...db, capacity_tons: '3.00' }), v);
});

test('notification mapping', () => {
  const n = { user_id: 'u', text: 't', at: '2026-12-08T03:00:00.000Z', leg_id: 'l' };
  const db = toDb('notifications', n);
  assert.deepEqual(db, { target_user_id: 'u', body: 't', created_at: '2026-12-08T03:00:00.000Z', leg_id: 'l', type: 'dl_alert', title: 'Fura yaqinlashmoqda' });
  assert.deepEqual(fromDb('notifications', db), n);
});

test('fromDb normalizes dates and numerics; toDb drops undefined', () => {
  assert.deepEqual(fromDb('legs', { kg: '150.00', start_at: new Date('2026-12-08T03:00:00Z') }), { kg: 150, start_at: '2026-12-08T03:00:00.000Z' });
  assert.equal(fromDb('ads', { starts_on: new Date('2026-12-01T00:00:00Z') }).starts_on, '2026-12-01');
  assert.deepEqual(toDb('legs', { a: 1, b: undefined }), { a: 1 });
});
