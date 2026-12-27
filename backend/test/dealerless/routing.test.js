// Stage 3–4 of the open-map plan: road routes (Valhalla) and trip
// optimisation with vehicle capacity (VROOM), with straight-line fallback.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createRouting, decodePolyline6, greedySplit } = require('../../src/dealerless/routing');
const { buildPlan } = require('../../src/dealerless/planner');
const { createStore } = require('../../src/dealerless/store');
const { createClock } = require('../../src/dealerless/clock');
const { demoSeed, DEMO_START } = require('../../src/dealerless/seed');
const { createDealerlessService } = require('../../src/dealerless/service');
const { createDealerlessRouter } = require('../../src/dealerless/router');
const { createRouteRouter } = require('../../src/dealerless/route-api');
const { planInput } = require('./helpers');

function encodePolyline6(pts) {
  let lastLat = 0, lastLng = 0, out = '';
  const enc = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  for (const [lat, lng] of pts) {
    const a = Math.round(lat * 1e6), b = Math.round(lng * 1e6);
    out += enc(a - lastLat) + enc(b - lastLng);
    lastLat = a; lastLng = b;
  }
  return out;
}

function fakeServers({ valhalla = true, vroom = true } = {}) {
  const calls = [];
  const fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push({ url, body });
    if (url.startsWith('http://valhalla') && !valhalla) throw new Error('down');
    if (url.startsWith('http://vroom') && !vroom) throw new Error('down');
    if (url === 'http://valhalla:8002/sources_to_targets') {
      const n = body.sources.length;
      const rows = body.sources.map((s, i) => body.targets.map((t, j) => ({ from_index: i, to_index: j, distance: i === j ? 0 : 10 * (1 + Math.abs(i - j)), time: i === j ? 0 : 600 * (1 + Math.abs(i - j)) })));
      return { ok: true, json: async () => ({ sources_to_targets: n % 2 ? rows : rows.flat() }) };
    }
    if (url === 'http://valhalla:8002/route') {
      const pts = body.locations.map(l => [l.lat, l.lon]);
      return { ok: true, json: async () => ({ trip: { summary: { length: 123.4, time: 5400 }, legs: [{ shape: encodePolyline6(pts) }] } }) };
    }
    if (url === 'http://vroom:3000/') {
      // Jobs dealt to the vehicles in turn.
      const routes = body.vehicles.map((v, vi) => ({ vehicle: v.id, steps: [{ type: 'start' }, ...body.jobs.filter((j, i) => i % body.vehicles.length === vi).map(j => ({ type: 'job', id: j.id })), { type: 'end' }] }));
      return { ok: true, json: async () => ({ code: 0, routes, unassigned: [] }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return { fetch, calls };
}

test('decodePolyline6 reads Valhalla shapes as {lat, lng}', () => {
  const s = encodePolyline6([[40.1, 65.38], [39.654321, 66.959876]]);
  assert.deepEqual(decodePolyline6(s), [{ lat: 40.1, lng: 65.38 }, { lat: 39.654321, lng: 66.959876 }]);
});

test('route: Valhalla truck route gives real km, minutes and the road line', async () => {
  const f = fakeServers();
  const r = createRouting({ valhallaUrl: 'http://valhalla:8002', fetch: f.fetch });
  const out = await r.route([{ lat: 40.1, lng: 65.38 }, { lat: 39.65, lng: 66.96 }]);
  assert.equal(out.source, 'valhalla');
  assert.equal(out.km, 123.4);
  assert.equal(out.min, 90);
  assert.equal(out.shape.length, 2);
  assert.equal(f.calls[0].body.costing, 'truck');
  assert.deepEqual(f.calls[0].body.locations[0], { lat: 40.1, lon: 65.38 });
});

test('route and matrix fall back to straight lines when Valhalla is down or not configured', async () => {
  for (const r of [createRouting({ valhallaUrl: 'http://valhalla:8002', fetch: fakeServers({ valhalla: false }).fetch }), createRouting({})]) {
    const out = await r.route([{ lat: 40.1, lng: 65.38 }, { lat: 39.65, lng: 66.96 }]);
    assert.equal(out.source, 'straight');
    assert.ok(out.km > 150 && out.km < 250);
    const m = await r.matrix([{ lat: 40.1, lng: 65.38 }, { lat: 39.65, lng: 66.96 }]);
    assert.equal(m.source, 'straight');
    assert.equal(m.km[0][0], 0);
  }
});

test('matrix: Valhalla sources_to_targets, flat or nested rows', async () => {
  const f = fakeServers();
  const r = createRouting({ valhallaUrl: 'http://valhalla:8002', fetch: f.fetch });
  const pts = [{ lat: 40, lng: 65 }, { lat: 39.6, lng: 66.9 }, { lat: 38.8, lng: 65.8 }];
  const m3 = await r.matrix(pts);
  const m2 = await r.matrix(pts.slice(0, 2));
  assert.equal(m3.source, 'valhalla');
  assert.equal(m3.km[0][2], 30);
  assert.equal(m3.min[0][1], 20);
  assert.equal(m2.km[1][0], 20);
});

test('optimize: VROOM gets vehicle capacity and job weights; returns ordered groups', async () => {
  const f = fakeServers();
  const r = createRouting({ vroomUrl: 'http://vroom:3000', fetch: f.fetch });
  const out = await r.optimize({
    depot: { lat: 39.65, lng: 66.96 },
    jobs: [{ id: 'a', lat: 39.6, lng: 66.9, kg: 1500 }, { id: 'b', lat: 39.7, lng: 67.0, kg: 1500 }, { id: 'c', lat: 39.5, lng: 67.1, kg: 1000 }],
    vehicles: [{ id: 'v1', capacityKg: 3000 }, { id: 'v2', capacityKg: 3000 }],
  });
  assert.equal(out.source, 'vroom');
  assert.deepEqual(out.groups, [['a', 'c'], ['b']]);
  const sent = f.calls[0].body;
  assert.deepEqual(sent.vehicles.map(v => v.capacity), [[3000], [3000]]);
  assert.deepEqual(sent.jobs.map(j => j.delivery), [[1500], [1500], [1000]]);
  assert.deepEqual(sent.vehicles[0].start, [66.96, 39.65], '[lon, lat]');
});

test('optimize without VROOM: greedy split that never exceeds the biggest vehicle', async () => {
  const r = createRouting({});
  const kg = { a: 2000, b: 2000, c: 1000 };
  const out = await r.optimize({
    depot: { lat: 39.65, lng: 66.96 },
    jobs: [{ id: 'a', lat: 39.6, lng: 66.9, kg: 2000 }, { id: 'b', lat: 39.61, lng: 66.91, kg: 2000 }, { id: 'c', lat: 39.62, lng: 66.92, kg: 1000 }],
    vehicles: [{ id: 'v1', capacityKg: 3500 }],
  });
  assert.equal(out.source, 'greedy');
  assert.deepEqual(out.groups.flat().sort(), ['a', 'b', 'c']);
  for (const g of out.groups) assert.ok(g.reduce((s, id) => s + kg[id], 0) <= 3500);
  assert.deepEqual(greedySplit([{ id: 'x', kg: 5000 }], 3000), [['x']], 'a single heavy shop keeps its own leg');
});

test('buildPlan uses road minutes when given and splits a district heavier than the biggest vehicle', () => {
  const base = buildPlan(planInput());
  const slow = buildPlan({ ...planInput(), travel: (a, b, kind) => (kind === 'linehaul' ? 500 : 20) });
  const lh = p => p.linehaul.stops[0].eta;
  assert.ok(Date.parse(lh(slow)) > Date.parse(lh(base)), 'road minutes change the ETA');

  const split = buildPlan({ ...planInput(), maxLegKg: { Samarqand: 1500 } });
  const sam = split.lastmile.filter(l => l.region === 'Samarqand');
  assert.ok(sam.length > 3, 'Samarqand districts split by capacity');
  assert.ok(sam.every(l => l.kg <= 1500 || l.stops.length === 1));
  assert.equal(split.totals.bags, base.totals.bags);
});

test('buildPlan follows optimiser groups for a district', () => {
  const input = planInput();
  const urgut = input.orders.filter(o => o.shop.district === 'Urgut').map(o => o.id);
  assert.ok(urgut.length >= 2);
  const plan = buildPlan({ ...input, groups: { 'tp-sam|Urgut': [[urgut[1]], [urgut[0], ...urgut.slice(2)]] } });
  const legs = plan.lastmile.filter(l => l.district === 'Urgut');
  assert.equal(legs.length, 2);
  assert.deepEqual(legs.flatMap(l => l.stops.map(s => s.order_id)).sort(), [...urgut].sort());
  assert.ok(legs.some(l => l.stops.length === 1 && l.stops[0].order_id === urgut[1]));
});

test('POST /shipments with routing: legs get the road line and real km', async () => {
  const store = createStore(demoSeed());
  const clock = createClock(DEMO_START);
  const svc = createDealerlessService({ store, clock, notifier: { send() {} } });
  const f = fakeServers();
  const routing = createRouting({ valhallaUrl: 'http://valhalla:8002', vroomUrl: 'http://vroom:3000', fetch: f.fetch });
  const app = express();
  app.use(express.json());
  app.use('/api/dl', createDealerlessRouter({ withService: fn => fn(svc, store), resolveActor: req => store.get('users', req.get('x-user')), routing }));
  const server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/dl/shipments`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-user': 'u-zavod' },
      body: JSON.stringify({ orderIds: store.all('shop_orders').map(o => o.id) }),
    });
    assert.equal(res.status, 201);
    const sh = await res.json();
    const lh = sh.legs.find(l => l.kind === 'linehaul');
    assert.ok(Array.isArray(lh.shape) && lh.shape.length >= 2, 'road line stored on the leg');
    assert.equal(lh.road_km, 123.4);
    assert.equal(lh.route_source, 'valhalla');
    assert.ok(f.calls.some(c => c.url === 'http://valhalla:8002/sources_to_targets'), 'matrix used for planning');
    assert.ok(f.calls.some(c => c.url === 'http://vroom:3000/'), 'VROOM used for district trips');
  } finally { server.close(); }
});

test('POST /api/v1/route needs a valid token and returns km, minutes and the line', async () => {
  const f = fakeServers();
  const app = express();
  app.use('/api/v1', createRouteRouter({ routing: createRouting({ valhallaUrl: 'http://valhalla:8002', fetch: f.fetch }), jwtSecret: 's3cret' }));
  const server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api/v1/route`;
  try {
    const body = JSON.stringify({ points: [{ lat: 40.1, lng: 65.38 }, { lat: 39.65, lng: 66.96 }] });
    assert.equal((await fetch(base, { method: 'POST', headers: { 'content-type': 'application/json' }, body })).status, 401);
    const token = jwt.sign({ sub: 'u1', role: 'shipper' }, 's3cret');
    const ok = await fetch(base, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body });
    assert.equal(ok.status, 200);
    const out = await ok.json();
    assert.equal(out.km, 123.4);
    assert.equal(out.min, 90);
    assert.equal(out.shape.length, 2);
    const bad = await fetch(base, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ points: [{ lat: 1 }] }) });
    assert.equal(bad.status, 400);
  } finally { server.close(); }
});
