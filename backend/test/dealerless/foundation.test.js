const test = require('node:test');
const assert = require('node:assert/strict');
const { haversineKm, nearestNeighbourOrder } = require('../../src/dealerless/geo');
const { createStore } = require('../../src/dealerless/store');
const { createClock } = require('../../src/dealerless/clock');
const { demoSeed } = require('../../src/dealerless/seed');

const NAVOIY = { lat: 40.103, lng: 65.374 };

test('haversine Navoiy → Samarqand kross-dok ≈ 139 km', () => {
  const s = demoSeed();
  const tp = s.transfer_points.find(t => t.id === 'tp-sam');
  const d = haversineKm(NAVOIY, tp);
  assert.ok(d > 136 && d < 142, `got ${d}`);
});

test('Qarshi kross-dok is farther than Samarqand from Navoiy', () => {
  const s = demoSeed();
  const sam = s.transfer_points.find(t => t.id === 'tp-sam');
  const qar = s.transfer_points.find(t => t.id === 'tp-qar');
  const dq = haversineKm(NAVOIY, qar);
  assert.ok(dq > 142 && dq < 148, `got ${dq}`);
  assert.ok(dq > haversineKm(NAVOIY, sam));
});

test('nearestNeighbourOrder walks collinear points in order', () => {
  const pts = [{ id: 'c', lat: 0, lng: 3 }, { id: 'a', lat: 0, lng: 1 }, { id: 'b', lat: 0, lng: 2 }];
  assert.deepEqual(nearestNeighbourOrder({ lat: 0, lng: 0 }, pts).map(p => p.id), ['a', 'b', 'c']);
});

test('store insert assigns id; update of missing id throws', () => {
  const st = createStore({ legs: [] });
  const row = st.insert('legs', { kind: 'lastmile' });
  assert.ok(row.id);
  assert.ok(row.created_at);
  assert.equal(st.get('legs', row.id).kind, 'lastmile');
  assert.throws(() => st.update('legs', 'nope', { a: 1 }), /not found/);
});

test('store snapshot is a deep copy', () => {
  const st = createStore({ legs: [{ id: 'x', v: 1 }] });
  const snap = st.snapshot();
  st.update('legs', 'x', { v: 2 });
  assert.equal(snap.legs[0].v, 1);
});

test('clock.advance(90) moves time by 90 minutes', () => {
  const c = createClock('2026-12-08T00:30:00Z');
  c.advance(90);
  assert.equal(c.iso(), '2026-12-08T02:00:00.000Z');
});

test('demo seed totals', () => {
  const s = demoSeed();
  assert.equal(s.shops.length, 14);
  const shopById = Object.fromEntries(s.shops.map(x => [x.id, x]));
  const orderById = Object.fromEntries(s.shop_orders.map(o => [o.id, o]));
  const sum = pred => s.shop_order_items.filter(i => pred(shopById[orderById[i.order_id].shop_id])).reduce((a, i) => a + i.qty, 0);
  assert.equal(sum(() => true), 370);
  assert.equal(sum(sh => sh.region === 'Samarqand'), 150);
  assert.equal(sum(sh => sh.region === 'Qashqadaryo'), 220);
  assert.equal(s.shops.filter(sh => sh.region === 'Samarqand').length, 8);
  const nodiraOrder = s.shop_orders.find(o => o.shop_id === 'shop-nodira');
  const items = s.shop_order_items.filter(i => i.order_id === nodiraOrder.id).map(i => [i.product_id, i.qty]);
  assert.deepEqual(items, [['prod-oliy', 20], ['prod-birinchi', 5]]);
  assert.equal(s.vehicles.find(v => v.id === 'veh-bekzod').approved_by_company_at, null);
});

test('demoSeed returns a fresh object each call', () => {
  const a = demoSeed(); a.shops.pop();
  assert.equal(demoSeed().shops.length, 14);
});
