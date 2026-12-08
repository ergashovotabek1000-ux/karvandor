// Builds the multi-leg plan: one linehaul (factory → transfer points) and
// one lastmile leg per (transfer point, district). Pure: no store, no clock.
const C = require('./constants');
const { roadKm, travelMin, nearestNeighbourOrder } = require('./geo');

const addMin = (iso, min) => new Date(Date.parse(iso) + Math.round(min) * 60000).toISOString();

function buildPlan({ origin, departAt, orders, transferPoints, products }) {
  const kgOf = Object.fromEntries(products.map(p => [p.id, p.weight_kg ?? C.BAG_KG]));
  const sized = orders.map(o => ({
    ...o,
    bags: o.items.reduce((a, i) => a + i.qty, 0),
    kg: o.items.reduce((a, i) => a + i.qty * kgOf[i.product_id], 0),
  }));

  // One transfer point per region (the region's default).
  const tpByRegion = {};
  for (const o of sized) {
    const tp = transferPoints.find(t => t.region === o.shop.region);
    if (!tp) return { ok: false, error: 'NO_TRANSFER_POINT', region: o.shop.region };
    tpByRegion[o.shop.region] = tp;
  }

  // Linehaul: visit the involved transfer points, nearest first.
  const tps = nearestNeighbourOrder(origin, Object.values(tpByRegion));
  let prev = origin;
  let prevDepart = departAt;
  const lhStops = tps.map((tp, i) => {
    const eta = addMin(prevDepart, travelMin(roadKm(prev, tp), C.LINEHAUL_KMH));
    const depart = addMin(eta, C.HANDOFF_MIN);
    const bags = sized.filter(o => o.shop.region === tp.region).reduce((a, o) => a + o.bags, 0);
    prev = tp;
    prevDepart = depart;
    return { seq: i + 1, transfer_point_id: tp.id, eta, depart, bags };
  });

  // Lastmile: per transfer point, one leg per district, heaviest first.
  const lastmile = [];
  for (const stop of lhStops) {
    const tp = tps.find(t => t.id === stop.transfer_point_id);
    const byDistrict = {};
    for (const o of sized.filter(o => o.shop.region === tp.region)) (byDistrict[o.shop.district] ||= []).push(o);
    const legs = Object.entries(byDistrict).map(([district, list]) => {
      const ordered = nearestNeighbourOrder(tp, list.map(o => ({ ...o, lat: o.shop.lat, lng: o.shop.lng })));
      let at = tp;
      let t = stop.depart;
      const stops = ordered.map((o, i) => {
        t = addMin(t, (i ? C.SHOP_STOP_MIN : 0) + travelMin(roadKm(at, o), C.LASTMILE_KMH));
        at = o;
        return { seq: i + 1, shop_id: o.shop.id, order_id: o.id, bags: o.bags, eta: t };
      });
      return {
        kind: 'lastmile',
        transfer_point_id: tp.id,
        region: tp.region,
        district,
        hub: { lat: tp.lat, lng: tp.lng },
        kg: list.reduce((a, o) => a + o.kg, 0),
        bags: list.reduce((a, o) => a + o.bags, 0),
        arrive_by: addMin(stop.eta, -C.ARRIVE_BEFORE_MIN),
        stops,
      };
    });
    legs.sort((a, b) => b.kg - a.kg);
    lastmile.push(...legs);
  }

  return {
    ok: true,
    origin,
    linehaul: { kind: 'linehaul', stops: lhStops },
    lastmile,
    totals: { bags: sized.reduce((a, o) => a + o.bags, 0), kg: sized.reduce((a, o) => a + o.kg, 0) },
  };
}

module.exports = { buildPlan, addMin };
