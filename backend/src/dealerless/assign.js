// Automatic vehicle assignment. G5: a vehicle or driver not approved by its
// logistics company is never eligible.
const { haversineKm } = require('./geo');

function isEligible(vehicle, driver, { kg, region, kind }) {
  if (!vehicle?.approved_by_company_at || !driver?.approved_by_company_at) return { ok: false, reason: 'NOT_APPROVED' };
  if (driver.blocked_at) return { ok: false, reason: 'BLOCKED' };
  if (vehicle.kind !== kind) return { ok: false, reason: 'WRONG_KIND' };
  if (vehicle.region !== region) return { ok: false, reason: 'WRONG_REGION' };
  if (vehicle.status !== 'available') return { ok: false, reason: 'BUSY' };
  if (vehicle.capacity_t * 1000 < kg) return { ok: false, reason: 'TOO_SMALL' };
  return { ok: true };
}

function rankCandidates(leg, near, vehicles, drivers, takenIds = new Set()) {
  const driverOf = v => drivers.find(d => d.id === v.driver_id);
  return vehicles
    .filter(v => !takenIds.has(v.id) && isEligible(v, driverOf(v), leg).ok)
    .sort((a, b) => haversineKm(a, near) - haversineKm(b, near));
}

function proposeAssignments(plan, vehicles, drivers, { originRegion }) {
  const fura = rankCandidates({ kg: plan.totals.kg, region: originRegion, kind: 'fura' }, plan.origin, vehicles, drivers)[0];
  const taken = new Set(fura ? [fura.id] : []);
  const lastmile = plan.lastmile.map((leg, legIndex) => {
    const best = rankCandidates({ kg: leg.kg, region: leg.region, kind: 'small' }, leg.hub, vehicles, drivers, taken)[0];
    if (best) taken.add(best.id);
    return { legIndex, vehicleId: best ? best.id : null };
  });
  return { linehaulVehicleId: fura ? fura.id : null, lastmile };
}

module.exports = { isEligible, rankCandidates, proposeAssignments };
