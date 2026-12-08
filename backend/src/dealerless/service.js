// Dealerless delivery workflow over a store (memory now, Supabase in phase 2).
const C = require('./constants');
const { buildPlan, addMin } = require('./planner');
const { isEligible, rankCandidates, proposeAssignments } = require('./assign');
const { positionAt } = require('./movement');

class DlError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

const RULE = 'Faqat korxonangiz tasdiqlagan haydovchi va mashinalar taklif qilinadi';

function createDealerlessService({ store, clock, notifier }) {
  const need = (cond, status, code, msg) => { if (!cond) throw new DlError(status, code, msg); };
  const role = (actor, ...roles) => need(actor && roles.includes(actor.role), 403, 'FORBIDDEN', 'Ruxsat yo‘q');
  const found = (table, id) => { const r = store.get(table, id); need(r, 404, 'NOT_FOUND', 'Topilmadi'); return r; };

  const vehicleOf = id => (id ? store.get('vehicles', id) : null);
  const driverOf = v => (v ? store.get('drivers', v.driver_id) : null);
  const driverUser = v => { const d = driverOf(v); return d ? store.get('users', d.user_id) : null; };
  const stopsOf = legId => store.all('leg_stops', s => s.leg_id === legId).sort((a, b) => a.seq - b.seq);
  const activeShipment = s => s.status !== 'completed';

  // Vehicles already held by a non-completed leg (proposed or confirmed).
  function takenVehicles(exceptLegId) {
    const live = new Set(store.all('shipments', activeShipment).map(s => s.id));
    return new Set(store.all('legs', l => live.has(l.shipment_id) && l.vehicle_id && l.status !== 'completed' && l.id !== exceptLegId).map(l => l.vehicle_id));
  }

  function legView(leg) {
    const v = vehicleOf(leg.vehicle_id);
    const du = driverUser(v);
    return { ...leg, stops: stopsOf(leg.id), vehicle: v, driver: du ? { id: du.id, full_name: du.full_name } : null };
  }

  function getShipment(id) {
    const shipment = found('shipments', id);
    return {
      shipment,
      legs: store.all('legs', l => l.shipment_id === id).map(legView),
      handoffs: store.all('handoffs', h => h.shipment_id === id),
      deliveries: store.all('deliveries', d => d.shipment_id === id),
    };
  }

  function createShipment(actor, orderIds) {
    role(actor, 'shipper');
    need(Array.isArray(orderIds) && orderIds.length > 0, 400, 'NO_ORDERS', 'Buyurtma tanlanmagan');
    const orders = orderIds.map(id => found('shop_orders', id));
    need(orders.every(o => o.shipper_company_id === actor.company_id), 403, 'FORBIDDEN', 'Bu buyurtmalar sizniki emas');
    need(orders.every(o => o.status === 'open'), 409, 'ORDER_NOT_OPEN', 'Buyurtma allaqachon jo‘natmaga kiritilgan');

    const company = found('companies', actor.company_id);
    const departAt = addMin(clock.iso(), 30);
    const input = orders.map(o => ({
      id: o.id,
      shop: found('shops', o.shop_id),
      items: store.all('shop_order_items', i => i.order_id === o.id).map(i => ({ product_id: i.product_id, qty: i.qty })),
    }));
    const plan = buildPlan({
      origin: { lat: company.lat, lng: company.lng }, departAt, orders: input,
      transferPoints: store.all('transfer_points'), products: store.all('products'),
    });
    if (!plan.ok) throw new DlError(422, plan.error, `${plan.region} uchun uzatish nuqtasi yo‘q`);

    const vehicles = store.all('vehicles');
    const drivers = store.all('drivers');
    const busy = takenVehicles();
    const free = vehicles.filter(v => !busy.has(v.id));
    const pick = proposeAssignments(plan, free, drivers, { originRegion: company.region });

    const shipment = store.insert('shipments', {
      shipper_company_id: company.id, status: 'planned', depart_at: departAt, totals: plan.totals,
    });
    const lh = store.insert('legs', {
      shipment_id: shipment.id, kind: 'linehaul', vehicle_id: pick.linehaulVehicleId,
      assignment_status: pick.linehaulVehicleId ? 'proposed' : 'unassigned', status: 'planned',
      origin: plan.origin, start_at: departAt, kg: plan.totals.kg, bags: plan.totals.bags,
    });
    const lhStop = {};
    for (const s of plan.linehaul.stops) {
      const tp = found('transfer_points', s.transfer_point_id);
      lhStop[tp.id] = store.insert('leg_stops', { leg_id: lh.id, seq: s.seq, transfer_point_id: tp.id, bags: s.bags, eta: s.eta, depart: s.depart, lat: tp.lat, lng: tp.lng, status: 'pending' });
    }
    const handoffs = [];
    plan.lastmile.forEach((l, i) => {
      const vehicleId = pick.lastmile[i].vehicleId;
      const leg = store.insert('legs', {
        shipment_id: shipment.id, kind: 'lastmile', transfer_point_id: l.transfer_point_id, region: l.region, district: l.district,
        kg: l.kg, bags: l.bags, arrive_by: l.arrive_by, vehicle_id: vehicleId,
        assignment_status: vehicleId ? 'proposed' : 'unassigned', status: 'planned',
        origin: l.hub, start_at: lhStop[l.transfer_point_id].depart, alerted_at: null,
      });
      handoffs.push(store.insert('handoffs', {
        shipment_id: shipment.id, linehaul_leg_id: lh.id, lastmile_leg_id: leg.id, transfer_point_id: l.transfer_point_id,
        bags: l.bags, linehaul_confirmed_at: null, lastmile_confirmed_at: null,
      }));
      for (const s of l.stops) {
        const shop = found('shops', s.shop_id);
        const stop = store.insert('leg_stops', { leg_id: leg.id, seq: s.seq, shop_id: shop.id, order_id: s.order_id, bags: s.bags, eta: s.eta, lat: shop.lat, lng: shop.lng, status: 'pending', delivered_at: null });
        store.insert('deliveries', {
          shipment_id: shipment.id, order_id: s.order_id, shop_id: shop.id, leg_id: leg.id, stop_id: stop.id, status: 'pending',
          items: store.all('shop_order_items', it => it.order_id === s.order_id).map(it => ({ product_id: it.product_id, ordered: it.qty, received: null, damaged: null })),
          photo: null, confirmed_at: null,
        });
      }
    });
    orders.forEach(o => store.update('shop_orders', o.id, { status: 'planned', shipment_id: shipment.id }));
    return getShipment(shipment.id);
  }

  const companyOf = actor => found('companies', actor.company_id);

  function dispatchView(actor, transferPointId) {
    role(actor, 'dispatcher');
    const tp = found('transfer_points', transferPointId);
    const company = companyOf(actor);
    const live = new Set(store.all('shipments', activeShipment).map(s => s.id));
    const mine = l => {
      const v = vehicleOf(l.vehicle_id);
      return v ? v.company_id === company.id : l.region === company.region;
    };
    const taken = takenVehicles();
    const lastmile = store
      .all('legs', l => live.has(l.shipment_id) && l.kind === 'lastmile' && l.transfer_point_id === tp.id && mine(l))
      .map(l => {
        const own = store.all('vehicles', v => v.company_id === company.id && (!taken.has(v.id) || v.id === l.vehicle_id));
        const candidates = rankCandidates({ kg: l.kg, region: l.region, kind: 'small' }, l.origin, own, store.all('drivers'))
          .filter(v => v.id !== l.vehicle_id);
        const handoff = store.all('handoffs', h => h.lastmile_leg_id === l.id)[0];
        return { leg: legView(l), vehicle: vehicleOf(l.vehicle_id), driver: legView(l).driver, candidates, handoff };
      });
    const shipIds = new Set(lastmile.map(x => x.leg.shipment_id));
    const lhStops = store.all('leg_stops', s => s.transfer_point_id === tp.id && store.get('legs', s.leg_id)?.kind === 'linehaul' && live.has(store.get('legs', s.leg_id).shipment_id) && (shipIds.size === 0 || shipIds.has(store.get('legs', s.leg_id).shipment_id)));
    const stop = lhStops[0];
    const inbound = stop ? {
      leg: legView(store.get('legs', stop.leg_id)), stop, eta: stop.eta,
      minutesLeft: Math.round((Date.parse(stop.eta) - clock.now().getTime()) / 60000),
    } : null;
    return { transferPoint: tp, company, inbound, lastmile, handoffs: lastmile.map(x => x.handoff), rule: RULE };
  }

  function ownLeg(actor, legId) {
    role(actor, 'dispatcher');
    const leg = found('legs', legId);
    const v = vehicleOf(leg.vehicle_id);
    const company = companyOf(actor);
    need(v ? v.company_id === company.id : leg.region === company.region, 403, 'FORBIDDEN', 'Bu sizning korxonangiz mashinasi emas');
    return leg;
  }

  function confirmLeg(actor, legId) {
    const leg = ownLeg(actor, legId);
    if (leg.assignment_status === 'confirmed') return legView(leg);
    need(leg.vehicle_id, 409, 'NO_VEHICLE', 'Mashina tanlanmagan');
    const v = vehicleOf(leg.vehicle_id);
    const ok = isEligible({ ...v, status: 'available' }, driverOf(v), { kg: leg.kg, region: leg.region || v.region, kind: v.kind });
    need(ok.ok, 409, ok.reason, 'Mashina tasdiqlab bo‘lmaydi');
    store.update('legs', leg.id, { assignment_status: 'confirmed', confirmed_at: clock.iso() });
    store.update('vehicles', v.id, { status: 'on_trip' });
    return legView(leg);
  }

  function replaceVehicle(actor, legId, vehicleId) {
    const leg = ownLeg(actor, legId);
    need(leg.kind === 'lastmile', 409, 'NOT_LASTMILE', 'Faqat tuman mashinasini almashtirish mumkin');
    const v = found('vehicles', vehicleId);
    need(v.company_id === actor.company_id, 403, 'FORBIDDEN', 'Bu sizning korxonangiz mashinasi emas');
    if (v.id !== leg.vehicle_id) need(!takenVehicles(leg.id).has(v.id), 409, 'TAKEN', 'Mashina boshqa yo‘nalishga biriktirilgan');
    const ok = isEligible(v.id === leg.vehicle_id ? { ...v, status: 'available' } : v, driverOf(v), { kg: leg.kg, region: leg.region, kind: 'small' });
    need(ok.ok, 409, ok.reason, { NOT_APPROVED: 'Mashina yoki haydovchi korxona tomonidan tasdiqlanmagan', TOO_SMALL: 'Sig‘imi yetmaydi', BUSY: 'Mashina band', WRONG_REGION: 'Boshqa hududda' }[ok.reason]);
    if (leg.assignment_status === 'confirmed' && leg.vehicle_id !== v.id) store.update('vehicles', leg.vehicle_id, { status: 'available' });
    store.update('legs', leg.id, { vehicle_id: v.id, assignment_status: 'proposed' });
    return legView(leg);
  }

  function shiftShipment(shipmentId, min) {
    const ms = min * 60000;
    const sh = t => (t ? new Date(Date.parse(t) + ms).toISOString() : t);
    for (const l of store.all('legs', x => x.shipment_id === shipmentId)) {
      store.update('legs', l.id, { start_at: sh(l.start_at), arrive_by: sh(l.arrive_by) });
      for (const s of stopsOf(l.id)) store.update('leg_stops', s.id, { eta: sh(s.eta), depart: sh(s.depart) });
    }
  }

  function startShipment(actor, shipmentId) {
    role(actor, 'shipper');
    const s = found('shipments', shipmentId);
    need(s.shipper_company_id === actor.company_id, 403, 'FORBIDDEN', 'Ruxsat yo‘q');
    if (s.status !== 'planned') return getShipment(s.id);
    const lh = store.all('legs', l => l.shipment_id === s.id && l.kind === 'linehaul')[0];
    need(lh.vehicle_id, 409, 'NO_LINEHAUL_VEHICLE', 'Fura tanlanmagan');
    shiftShipment(s.id, (clock.now().getTime() - Date.parse(s.depart_at)) / 60000);
    store.update('shipments', s.id, { status: 'in_transit', started_at: clock.iso() });
    store.update('legs', lh.id, { departed_at: clock.iso(), status: 'active', assignment_status: 'confirmed' });
    store.update('vehicles', lh.vehicle_id, { status: 'on_trip' });
    return getShipment(s.id);
  }

  // Exposed for part 2 and the demo UI.
  function vehiclePosition(leg) {
    const handoff = store.all('handoffs', h => h.lastmile_leg_id === leg.id)[0];
    const ready = leg.kind === 'linehaul' || Boolean(handoff?.linehaul_confirmed_at && handoff?.lastmile_confirmed_at);
    return positionAt({ ...leg, start_ready: ready }, stopsOf(leg.id), leg.origin, clock.now());
  }

  return {
    store, clock, notifier, need, role, found, legView, stopsOf, vehicleOf, driverOf, driverUser, vehiclePosition,
    getShipment, createShipment, dispatchView, confirmLeg, replaceVehicle, startShipment,
  };
}

module.exports = { createDealerlessService, DlError, RULE };
