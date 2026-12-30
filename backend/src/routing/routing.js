// Roads and trip optimisation without Yandex/Google:
//   Valhalla (OSM, O'zbekiston xaritasi) — road km, minutes and the road line;
//   VROOM — which shops go in which small vehicle, and in what order,
//           within each vehicle's capacity.
// Both are optional: without them (or when they fail / time out) the
// planner keeps the straight-line estimate and a greedy capacity split.
const C = require('./constants');
const { roadKm, travelMin, nearestNeighbourOrder } = require('./geo');

const MAX_MATRIX = 50; // Valhalla's default sources_to_targets limit

function decodePolyline6(str) {
  let index = 0, lat = 0, lng = 0;
  const out = [];
  const next = () => {
    let shift = 0, result = 0, byte;
    do { byte = str.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (index < str.length) {
    lat += next();
    lng += next();
    out.push({ lat: lat / 1e6, lng: lng / 1e6 });
  }
  return out;
}

// Ordered jobs [{id, kg}] → groups of ids, each ≤ capKg (a job heavier than
// capKg keeps a group of its own).
function greedySplit(jobs, capKg) {
  const groups = [];
  let cur = [], sum = 0;
  const flush = () => { if (cur.length) groups.push(cur); cur = []; sum = 0; };
  const pending = [...jobs];
  while (pending.length) {
    const j = pending.shift();
    if (j.kg > capKg) { groups.push([j.id]); continue; }
    if (sum + j.kg > capKg) {
      // Fill the current vehicle with a later job that still fits.
      const fit = pending.findIndex(x => sum + x.kg <= capKg);
      if (fit >= 0) { const [x] = pending.splice(fit, 1); pending.unshift(j); cur.push(x.id); sum += x.kg; continue; }
      flush();
    }
    cur.push(j.id);
    sum += j.kg;
  }
  flush();
  return groups;
}

function straightMatrix(points, kmh) {
  const km = points.map(a => points.map(b => (a === b ? 0 : roadKm(a, b))));
  return { source: 'straight', km, min: km.map(row => row.map(k => travelMin(k, kmh))) };
}

function createRouting({ valhallaUrl, vroomUrl, fetch = globalThis.fetch, timeoutMs = 4000, costing = 'truck' } = {}) {
  const base = u => String(u || '').replace(/\/+$/, '');
  const post = async (url, body) => {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ctrl && setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctrl?.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally { if (t) clearTimeout(t); }
  };
  const loc = p => ({ lat: Number(p.lat), lon: Number(p.lng) });
  const warn = (what, e) => console.warn(`routing: ${what} failed, fallback used:`, e.message);

  async function route(points, { costing: c = costing } = {}) {
    if (valhallaUrl && points.length >= 2) {
      try {
        const out = await post(`${base(valhallaUrl)}/route`, { locations: points.map(loc), costing: c, units: 'kilometers', narrative: false });
        const trip = out.trip;
        return {
          source: 'valhalla',
          km: Math.round(trip.summary.length * 10) / 10,
          min: Math.round(trip.summary.time / 60),
          shape: trip.legs.flatMap((l, i) => decodePolyline6(l.shape).slice(i ? 1 : 0)),
        };
      } catch (e) { warn('route', e); }
    }
    let km = 0;
    for (let i = 1; i < points.length; i++) km += roadKm(points[i - 1], points[i]);
    return { source: 'straight', km: Math.round(km * 10) / 10, min: Math.round(travelMin(km, C.LINEHAUL_KMH)), shape: points.map(p => ({ lat: Number(p.lat), lng: Number(p.lng) })) };
  }

  async function matrix(points, { kmh = C.LINEHAUL_KMH } = {}) {
    if (valhallaUrl && points.length >= 2 && points.length <= MAX_MATRIX) {
      try {
        const out = await post(`${base(valhallaUrl)}/sources_to_targets`, { sources: points.map(loc), targets: points.map(loc), costing, units: 'kilometers', verbose: true });
        const cells = (out.sources_to_targets || []).flat();
        const s = straightMatrix(points, kmh);
        const km = s.km.map(r => [...r]);
        const min = s.min.map(r => [...r]);
        // Unroutable pairs keep the straight-line estimate.
        for (const c of cells) {
          if (c.distance == null || c.time == null) continue;
          km[c.from_index][c.to_index] = c.distance;
          min[c.from_index][c.to_index] = c.time / 60;
        }
        return { source: 'valhalla', km, min };
      } catch (e) { warn('matrix', e); }
    }
    return straightMatrix(points, kmh);
  }

  // depot, jobs [{id, lat, lng, kg}], vehicles [{id, capacityKg}], durations?
  // → { groups: [[jobId…] per vehicle trip, in visiting order], unassigned, source }
  async function optimize({ depot, jobs, vehicles, durations } = {}) {
    const cap = Math.max(0, ...vehicles.map(v => v.capacityKg || 0));
    if (vroomUrl && jobs.length && vehicles.length) {
      try {
        const body = {
          vehicles: vehicles.map((v, i) => ({ id: i + 1, profile: 'car', start: [Number(depot.lng), Number(depot.lat)], end: [Number(depot.lng), Number(depot.lat)], capacity: [Math.round(v.capacityKg)] })),
          jobs: jobs.map((j, i) => ({ id: i + 1, location: [Number(j.lng), Number(j.lat)], delivery: [Math.round(j.kg)], service: C.SHOP_STOP_MIN * 60 })),
        };
        if (durations) {
          // durations: (1 + jobs)² seconds from Valhalla, index 0 = depot.
          body.matrices = { car: { durations } };
          body.vehicles.forEach(v => { delete v.start; delete v.end; v.start_index = 0; v.end_index = 0; });
          body.jobs.forEach((j, i) => { delete j.location; j.location_index = i + 1; });
        }
        // Our ids are UUID strings; VROOM wants integers.
        const real = new Map(body.jobs.map((j, i) => [j.id, jobs[i].id]));
        const out = await post(`${base(vroomUrl)}/`, body);
        if (out.code && out.code !== 0) throw new Error(`VROOM code ${out.code}`);
        const groups = (out.routes || []).map(r => r.steps.filter(s => s.type === 'job').map(s => real.get(s.id ?? s.job))).filter(g => g.length);
        const unassigned = (out.unassigned || []).map(u => real.get(u.id));
        // Jobs VROOM could not fit get a trip of their own: no order is dropped.
        for (const id of unassigned) groups.push([id]);
        return { source: 'vroom', groups, unassigned };
      } catch (e) { warn('optimize', e); }
    }
    const ordered = nearestNeighbourOrder(depot, jobs.map(j => ({ ...j, lat: Number(j.lat), lng: Number(j.lng) })));
    return { source: 'greedy', groups: greedySplit(ordered, cap || Infinity), unassigned: [] };
  }

  // Everything the planner can use, computed before the synchronous plan:
  // a road-minutes lookup and optimiser groups per (transfer point, district).
  // inputs = { points: [{lat,lng}], groups: [{ key, tp, shops:[{order_id,lat,lng,kg}], vehicles:[{id,capacityKg}] }] }
  async function planHints(inputs) {
    if (!inputs) return null;
    const { points, groups } = inputs;
    const key = p => `${Number(p.lat).toFixed(5)},${Number(p.lng).toFixed(5)}`;
    const idx = new Map(points.map((p, i) => [key(p), i]));
    const m = await matrix(points);
    const travel = (a, b, kind) => {
      const i = idx.get(key(a)), j = idx.get(key(b));
      if (i == null || j == null) return null;
      const min = m.min[i][j];
      // Valhalla gives truck time; small vehicles keep the planner's speed ratio.
      return kind === 'lastmile' ? (min * C.LINEHAUL_KMH) / C.LASTMILE_KMH : min;
    };
    const out = {};
    let optSource = null;
    for (const g of groups) {
      if (!g.vehicles.length || g.shops.length < 2) continue;
      const totalKg = g.shops.reduce((s, x) => s + x.kg, 0);
      const maxCap = Math.max(...g.vehicles.map(v => v.capacityKg));
      if (!vroomUrl && totalKg <= maxCap) continue; // one vehicle carries it: keep the default order
      const local = [g.tp, ...g.shops];
      const durations = m.source === 'valhalla' ? local.map(a => local.map(b => Math.round((travel(a, b, 'lastmile') ?? 0) * 60))) : null;
      const r = await optimize({ depot: g.tp, jobs: g.shops.map(s => ({ id: s.order_id, lat: s.lat, lng: s.lng, kg: s.kg })), vehicles: g.vehicles, durations });
      out[g.key] = r.groups;
      optSource = r.source;
    }
    return { travel: m.source === 'valhalla' ? travel : null, groups: out, source: { matrix: m.source, optimize: optSource } };
  }

  return { route, matrix, optimize, planHints, enabled: { valhalla: Boolean(valhallaUrl), vroom: Boolean(vroomUrl) } };
}

module.exports = { createRouting, decodePolyline6, greedySplit };
