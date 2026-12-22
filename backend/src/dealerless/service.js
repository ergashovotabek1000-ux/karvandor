// Dealerless delivery workflow over a store (memory now, Supabase in phase 2).
const crypto = require('crypto');
const C = require('./constants');
const { buildPlan, addMin } = require('./planner');
const { isEligible, rankCandidates, proposeAssignments } = require('./assign');
const { positionAt } = require('./movement');
const { roadKm, travelMin, haversineKm } = require('./geo');
const { adsForShop } = require('./ads');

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
  const BLOCKED_MSG = 'Hisobingiz korxona tomonidan bloklangan';
  const role = (actor, ...roles) => {
    need(actor && roles.includes(actor.role), 403, 'FORBIDDEN', 'Ruxsat yo‘q');
    need(actor.is_active !== false, 403, 'BLOCKED', BLOCKED_MSG);
  };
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
    const stops = stopsOf(leg.id).map(st => (st.shop_id ? { ...st, shop: { id: st.shop_id, name: store.get('shops', st.shop_id)?.name } } : st));
    return { ...leg, stops, vehicle: v, driver: du ? { id: du.id, full_name: du.full_name } : null };
  }

  function getShipment(id, actor) {
    const shipment = found('shipments', id);
    if (actor) {
      const legVehicles = store.all('legs', l => l.shipment_id === id).map(l => vehicleOf(l.vehicle_id)).filter(Boolean);
      need(actor.role === 'superadmin'
        || (actor.role === 'shipper' && shipment.shipper_company_id === actor.company_id)
        || (actor.role === 'dispatcher' && legVehicles.some(v => v.company_id === actor.company_id)), 403, 'FORBIDDEN', 'Ruxsat yo‘q');
    }
    return {
      shipment,
      legs: store.all('legs', l => l.shipment_id === id).map(legView),
      handoffs: store.all('handoffs', h => h.shipment_id === id),
      deliveries: store.all('deliveries', d => d.shipment_id === id),
      transferPoints: [...new Set(store.all('legs', l => l.shipment_id === id && l.kind === 'linehaul').flatMap(l => stopsOf(l.id).map(x => x.transfer_point_id)))].map(tp => store.get('transfer_points', tp)),
      locations: store.all('vehicle_locations', l => store.all('legs', x => x.shipment_id === id && x.vehicle_id === l.vehicle_id && x.status !== 'completed').length > 0),
    };
  }

  // What routing.planHints needs before the plan: every point the plan can
  // visit, and per (transfer point, district) the shops and the free,
  // approved small vehicles of that region. null when the input is invalid
  // (createShipment then reports the error).
  function planInputs(actor, orderIds) {
    if (!actor || actor.role !== 'shipper' || !Array.isArray(orderIds) || !orderIds.length) return null;
    const orders = orderIds.map(id => store.get('shop_orders', id));
    if (orders.some(o => !o || o.shipper_company_id !== actor.company_id || o.status !== 'open')) return null;
    const company = store.get('companies', actor.company_id);
    if (!company) return null;
    const kgOf = Object.fromEntries(store.all('products').map(p => [p.id, p.weight_kg ?? C.BAG_KG]));
    const busy = takenVehicles();
    const groups = {};
    const points = [{ lat: company.lat, lng: company.lng }];
    for (const o of orders) {
      const shop = store.get('shops', o.shop_id);
      const tp = store.all('transfer_points', t => t.region === shop?.region)[0];
      if (!shop || !tp) return null;
      const key = `${tp.id}|${shop.district}`;
      const g = groups[key] ||= {
        key, tp: { lat: tp.lat, lng: tp.lng }, shops: [],
        vehicles: store.all('vehicles', v => !busy.has(v.id) && isEligible(v, driverOf(v), { kg: 0, region: tp.region, kind: 'small' }).ok)
          .map(v => ({ id: v.id, capacityKg: v.capacity_t * 1000 })),
      };
      const kg = store.all('shop_order_items', i => i.order_id === o.id).reduce((a, i) => a + i.qty * kgOf[i.product_id], 0);
      g.shops.push({ order_id: o.id, lat: shop.lat, lng: shop.lng, kg });
      if (!points.some(p => p.lat === tp.lat && p.lng === tp.lng)) points.push({ lat: tp.lat, lng: tp.lng });
      points.push({ lat: shop.lat, lng: shop.lng });
    }
    return { points, groups: Object.values(groups) };
  }

  // Road line and real km per leg (routing.route), set after the plan.
  function setLegRoute(legId, { shape, km, source } = {}) {
    const leg = found('legs', legId);
    if (!Array.isArray(shape) || shape.length < 2) return leg;
    return store.update('legs', leg.id, { shape: shape.map(p => ({ lat: +(+p.lat).toFixed(6), lng: +(+p.lng).toFixed(6) })), road_km: Number.isFinite(km) ? km : null, route_source: source || null });
  }

  function createShipment(actor, orderIds, hints = null) {
    role(actor, 'shipper');
    need(Array.isArray(orderIds) && orderIds.length > 0, 400, 'NO_ORDERS', 'Buyurtma tanlanmagan');
    need(new Set(orderIds).size === orderIds.length, 400, 'DUP_ORDER', 'Buyurtma ikki marta tanlangan');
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
    const busyNow = takenVehicles();
    const maxLegKg = {};
    for (const v of store.all('vehicles', x => x.kind === 'small' && !busyNow.has(x.id) && isEligible(x, driverOf(x), { kg: 0, region: x.region, kind: 'small' }).ok)) {
      maxLegKg[v.region] = Math.max(maxLegKg[v.region] || 0, v.capacity_t * 1000);
    }
    const plan = buildPlan({
      origin: { lat: company.lat, lng: company.lng }, departAt, orders: input,
      transferPoints: store.all('transfer_points'), products: store.all('products'),
      travel: hints?.travel || null, groups: hints?.groups || {}, maxLegKg,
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
      minutesLeft: gpsEtaMin(store.get('legs', stop.leg_id), stop) ?? Math.round((Date.parse(stop.eta) - clock.now().getTime()) / 60000),
      location: store.get('legs', stop.leg_id).vehicle_id ? shownLocation(store.get('legs', stop.leg_id)) : null,
    } : null;
    const pendingApproval = store.all('vehicles', v => v.company_id === company.id && (!v.approved_by_company_at || !driverOf(v)?.approved_by_company_at))
      .map(v => ({ vehicle: v, driver: driverUser(v) && { id: driverUser(v).id, full_name: driverUser(v).full_name } }));
    const drivers = store.all('drivers', d => d.company_id === company.id).map(d => {
      const u = store.get('users', d.user_id);
      const v = vehicleOf(d.vehicle_id);
      return { id: d.id, company_id: d.company_id, full_name: u?.full_name || null, plate: v?.plate || null, approved_by_company_at: d.approved_by_company_at || null, blocked_at: d.blocked_at || null };
    });
    return { transferPoint: tp, company, inbound, lastmile, handoffs: lastmile.map(x => x.handoff), pendingApproval, drivers, rule: RULE };
  }

  function ownLeg(actor, legId) {
    role(actor, 'dispatcher');
    const leg = found('legs', legId);
    const v = vehicleOf(leg.vehicle_id);
    const company = companyOf(actor);
    need(v ? v.company_id === company.id : leg.region === company.region, 403, 'FORBIDDEN', 'Bu sizning korxonangiz mashinasi emas');
    return leg;
  }

  const openLeg = leg => {
    need(leg.status !== 'completed' && store.get('shipments', leg.shipment_id).status !== 'completed', 409, 'SHIPMENT_CLOSED', 'Jo‘natma yakunlangan');
    return leg;
  };

  function confirmLeg(actor, legId) {
    const leg = openLeg(ownLeg(actor, legId));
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
    const leg = openLeg(ownLeg(actor, legId));
    need(leg.kind === 'lastmile', 409, 'NOT_LASTMILE', 'Faqat tuman mashinasini almashtirish mumkin');
    need(!handoffDone(store.all('handoffs', h => h.lastmile_leg_id === leg.id)[0]), 409, 'HANDOFF_DONE', 'Yuk allaqachon topshirilgan');
    const v = found('vehicles', vehicleId);
    need(v.company_id === actor.company_id, 403, 'FORBIDDEN', 'Bu sizning korxonangiz mashinasi emas');
    if (v.id !== leg.vehicle_id) need(!takenVehicles(leg.id).has(v.id), 409, 'TAKEN', 'Mashina boshqa yo‘nalishga biriktirilgan');
    const ok = isEligible(v.id === leg.vehicle_id ? { ...v, status: 'available' } : v, driverOf(v), { kg: leg.kg, region: leg.region, kind: 'small' });
    need(ok.ok, 409, ok.reason, { NOT_APPROVED: 'Mashina yoki haydovchi korxona tomonidan tasdiqlanmagan', BLOCKED: 'Haydovchi bloklangan', TOO_SMALL: 'Sig‘imi yetmaydi', BUSY: 'Mashina band', WRONG_REGION: 'Boshqa hududda' }[ok.reason]);
    if (leg.assignment_status === 'confirmed' && leg.vehicle_id !== v.id) store.update('vehicles', leg.vehicle_id, { status: 'available' });
    store.update('legs', leg.id, { vehicle_id: v.id, assignment_status: 'proposed', ...(v.id !== leg.vehicle_id ? { alerted_at: null } : {}) });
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
    if (s.status !== 'planned') return { ...getShipment(s.id), warnings: [] };
    const lh = store.all('legs', l => l.shipment_id === s.id && l.kind === 'linehaul')[0];
    need(lh.vehicle_id, 409, 'NO_LINEHAUL_VEHICLE', 'Fura tanlanmagan');
    shiftShipment(s.id, (clock.now().getTime() - Date.parse(s.depart_at)) / 60000);
    store.update('shipments', s.id, { status: 'in_transit', started_at: clock.iso(), depart_at: clock.iso() });
    store.update('legs', lh.id, { departed_at: clock.iso(), status: 'active', assignment_status: 'confirmed' });
    store.update('vehicles', lh.vehicle_id, { status: 'on_trip' });
    const unassigned = store.all('legs', l => l.shipment_id === s.id && l.kind === 'lastmile' && !l.vehicle_id).length > 0;
    return { ...getShipment(s.id), warnings: unassigned ? ['UNASSIGNED_LASTMILE'] : [] };
  }

  // Exposed for part 2 and the demo UI.
  function vehiclePosition(leg) {
    const handoff = store.all('handoffs', h => h.lastmile_leg_id === leg.id)[0];
    const ready = leg.kind === 'linehaul' || Boolean(handoff?.linehaul_confirmed_at && handoff?.lastmile_confirmed_at);
    return positionAt({ ...leg, start_ready: ready }, stopsOf(leg.id), leg.origin, clock.now());
  }


  // ---------- part 2: execution ----------
  const hhmm = iso => new Intl.DateTimeFormat('uz-UZ', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
  const minsUntil = iso => Math.round((Date.parse(iso) - clock.now().getTime()) / 60000);
  const liveShipmentIds = () => new Set(store.all('shipments', s => s.status === 'in_transit').map(s => s.id));
  const linehaulStopFor = leg => {
    const lh = store.all('legs', l => l.shipment_id === leg.shipment_id && l.kind === 'linehaul')[0];
    return store.all('leg_stops', s => s.leg_id === lh.id && s.transfer_point_id === leg.transfer_point_id)[0];
  };
  const handoffDone = h => Boolean(h && h.linehaul_confirmed_at && h.lastmile_confirmed_at);

  function shiftStops(legId, fromSeq, min) {
    if (min <= 0) return;
    const ms = min * 60000;
    for (const s of stopsOf(legId).filter(x => x.seq >= fromSeq)) {
      store.update('leg_stops', s.id, { eta: new Date(Date.parse(s.eta) + ms).toISOString(), depart: s.depart ? new Date(Date.parse(s.depart) + ms).toISOString() : s.depart });
    }
  }

  // vehicle_locations holds one row per vehicle: the phone's GPS (source
  // 'gps', or 'telegram' for Live Location) or, when no fresh GPS exists,
  // the planned position written by tick (source 'plan').
  function upsertLocation(vehicleId, lat, lng, { source = 'gps', accuracy_m = null } = {}) {
    const row = store.all('vehicle_locations', l => l.vehicle_id === vehicleId)[0];
    const patch = { lat, lng, at: clock.iso(), source, accuracy_m: Number.isFinite(accuracy_m) ? Math.round(accuracy_m) : null };
    if (source !== 'plan') patch.gps_at = clock.iso();
    if (row) store.update('vehicle_locations', row.id, patch);
    else store.insert('vehicle_locations', { vehicle_id: vehicleId, ...patch });
  }

  // The phone's position if it is fresh, else null.
  function freshGps(vehicleId) {
    const row = vehicleId && store.all('vehicle_locations', l => l.vehicle_id === vehicleId)[0];
    if (!row || (row.source || 'gps') === 'plan') return null;
    const age = (clock.now().getTime() - Date.parse(row.at)) / 60000;
    return age <= C.GPS_FRESH_MIN ? row : null;
  }

  // Minutes from the vehicle's fresh GPS to `target`, through the leg's
  // pending stops before it. null without fresh GPS.
  function gpsEtaMin(leg, target) {
    const gps = freshGps(leg.vehicle_id);
    if (!gps || target.status === 'done') return null;
    const lh = leg.kind === 'linehaul';
    const kmh = lh ? C.LINEHAUL_KMH : C.LASTMILE_KMH;
    const dwell = lh ? C.HANDOFF_MIN : C.SHOP_STOP_MIN;
    let at = gps;
    let min = 0;
    for (const s of stopsOf(leg.id).filter(x => x.status !== 'done' && x.seq <= target.seq)) {
      min += travelMin(roadKm(at, s), kmh);
      if (s.id !== target.id) min += dwell;
      at = s;
    }
    return Math.round(min);
  }

  function shownLocation(leg) {
    const gps = freshGps(leg.vehicle_id);
    if (gps) return { lat: gps.lat, lng: gps.lng, at: gps.at, source: gps.source || 'gps', live: true, accuracy_m: gps.accuracy_m ?? null };
    const p = vehiclePosition(leg);
    return { lat: p.lat, lng: p.lng, at: clock.iso(), source: 'plan', live: false };
  }

  // The Mini App sends GPS only while it is open. On a moving leg whose
  // phone went silent, ask the driver (once per silence) to share a
  // Telegram Live Location with the driver bot.
  function nudgeIfGpsLost(leg) {
    if (leg.status !== 'active') return;
    const row = store.all('vehicle_locations', l => l.vehicle_id === leg.vehicle_id)[0];
    if (!row?.gps_at) return; // never sent GPS: nothing was lost
    if ((clock.now().getTime() - Date.parse(row.gps_at)) / 60000 < C.GPS_LOST_MIN) return;
    if (leg.gps_nudged_at && Date.parse(leg.gps_nudged_at) > Date.parse(row.gps_at)) return;
    const du = driverUser(vehicleOf(leg.vehicle_id));
    if (!du) return;
    const text = `Joylashuvingiz ${C.GPS_LOST_MIN} daqiqadan beri kelmayapti (ilova yopilgan bo‘lishi mumkin). Iltimos, shu botga Jonli joylashuv yuboring: 📎 → Joylashuv → «Jonli joylashuvni ulashish» (8 soat).`;
    const msg = { user_id: du.id, text, at: clock.iso(), leg_id: leg.id, type: 'dl_gps' };
    store.insert('notifications', msg);
    notifier.send(du.telegram_id ? { ...msg, telegram_id: du.telegram_id } : msg);
    store.update('legs', leg.id, { gps_nudged_at: clock.iso() });
  }

  function tick(minutes) {
    clock.advance(Number(minutes) || 0);
    const live = liveShipmentIds();
    for (const leg of store.all('legs', l => live.has(l.shipment_id) && l.vehicle_id && l.status !== 'completed')) {
      if (!freshGps(leg.vehicle_id)) {
        const p = vehiclePosition(leg);
        upsertLocation(leg.vehicle_id, p.lat, p.lng, { source: 'plan' });
      } else if (leg.kind === 'linehaul') {
        // A late fura (by GPS) moves its remaining stop ETAs, so the plan,
        // the shops and the dispatcher see the real arrival.
        const next = stopsOf(leg.id).find(s => s.status !== 'done');
        const real = next && gpsEtaMin(leg, next);
        if (next && real !== null && real - minsUntil(next.eta) > C.GPS_DELAY_SHIFT_MIN) shiftStops(leg.id, next.seq, real - minsUntil(next.eta));
      }
      nudgeIfGpsLost(leg);
      if (leg.kind !== 'lastmile' || leg.alerted_at) continue;
      const stop = linehaulStopFor(leg);
      if (stop.status === 'done') continue;
      const lhLeg = store.get('legs', stop.leg_id);
      const real = gpsEtaMin(lhLeg, stop);
      const etaMin = real ?? minsUntil(stop.eta);
      if (etaMin > C.ALERT_BEFORE_MIN) continue;
      const du = driverUser(vehicleOf(leg.vehicle_id));
      const tp = found('transfer_points', leg.transfer_point_id);
      const text = `Fura ${tp.name}ga taxminan ${Math.max(0, etaMin)} daqiqada yetadi. Sizga ${leg.bags} qop. ${hhmm(leg.arrive_by)} gacha yetib boring.`;
      const msg = { user_id: du.id, text, at: clock.iso(), leg_id: leg.id };
      store.insert('notifications', msg);
      notifier.send(du.telegram_id ? { ...msg, telegram_id: du.telegram_id } : msg);
      store.update('legs', leg.id, { alerted_at: clock.iso() });
    }
    return { now: clock.iso() };
  }

  const withNames = d => d && { ...d, items: d.items.map(i => ({ ...i, name: store.get('products', i.product_id)?.name })) };

  const myVehicle = actor => {
    role(actor, 'driver');
    const d = store.all('drivers', x => x.user_id === actor.id)[0];
    need(d, 403, 'FORBIDDEN', 'Haydovchi topilmadi');
    return found('vehicles', d.vehicle_id);
  };

  function driverLegs(actor) {
    role(actor, 'driver');
    const d = store.all('drivers', x => x.user_id === actor.id)[0];
    if (d && !d.vehicle_id) return []; // joined, no vehicle yet: «Dispecher tasdig‘ini kuting»
    const v = myVehicle(actor);
    const live = new Set(store.all('shipments', activeShipment).map(s => s.id));
    return store.all('legs', l => l.vehicle_id === v.id && live.has(l.shipment_id) && l.status !== 'completed' && (l.kind !== 'lastmile' || l.assignment_status === 'confirmed')).map(leg => ({
      ...legView(leg),
      stops: stopsOf(leg.id).map(s => ({
        ...s,
        shop: s.shop_id ? store.get('shops', s.shop_id) : null,
        transfer_point: s.transfer_point_id ? store.get('transfer_points', s.transfer_point_id) : null,
        delivery: s.shop_id ? withNames(store.all('deliveries', d => d.stop_id === s.id)[0]) : null,
        handoffs: s.transfer_point_id ? store.all('handoffs', h => h.linehaul_leg_id === leg.id && h.transfer_point_id === s.transfer_point_id).map(h => ({ ...h, lastmile: legView(store.get('legs', h.lastmile_leg_id)) })) : [],
      })),
      handoff: leg.kind === 'lastmile' ? store.all('handoffs', h => h.lastmile_leg_id === leg.id)[0] : null,
      linehaul: leg.kind === 'lastmile' ? legView(store.all('legs', l => l.shipment_id === leg.shipment_id && l.kind === 'linehaul')[0]) : null,
      transferPoint: leg.transfer_point_id ? store.get('transfer_points', leg.transfer_point_id) : null,
      position: (() => { const loc = shownLocation(leg); return { ...vehiclePosition(leg), lat: loc.lat, lng: loc.lng, source: loc.source, live: loc.live }; })(),
      shipment: store.get('shipments', leg.shipment_id),
      notifications: store.all('notifications', n => n.user_id === actor.id && n.leg_id === leg.id),
    }));
  }

  function confirmHandoff(actor, handoffId) {
    role(actor, 'driver');
    const h = found('handoffs', handoffId);
    const v = myVehicle(actor);
    const lh = store.get('legs', h.linehaul_leg_id);
    const lm = store.get('legs', h.lastmile_leg_id);
    const side = v.id === lh.vehicle_id ? 'linehaul_confirmed_at' : v.id === lm.vehicle_id ? 'lastmile_confirmed_at' : null;
    need(side, 403, 'FORBIDDEN', 'Bu topshirish sizga tegishli emas');
    need(side !== 'lastmile_confirmed_at' || lm.assignment_status === 'confirmed', 409, 'NOT_CONFIRMED', 'Dispecher hali tasdiqlamagan');
    need(store.get('shipments', h.shipment_id).status === 'in_transit', 409, 'NOT_STARTED', 'Jo‘natma hali yo‘lga chiqmagan');
    if (h[side]) return h;
    const lhStop = store.all('leg_stops', x => x.leg_id === lh.id && x.transfer_point_id === h.transfer_point_id)[0];
    const lhGps = freshGps(lh.vehicle_id);
    need(vehiclePosition(lh).atStopSeq === lhStop.seq || clock.now().getTime() >= Date.parse(lhStop.eta) - 15 * 60000
      || (lhGps && haversineKm(lhGps, lhStop) <= C.GPS_AT_STOP_KM),
      409, 'NOT_ARRIVED', 'Fura hali kross-dokka yetib kelmagan');
    store.update('handoffs', h.id, { [side]: clock.iso() });
    if (handoffDone(h)) {
      const late = (clock.now().getTime() - Date.parse(lm.start_at)) / 60000;
      if (late > 0) { shiftStops(lm.id, 1, late); store.update('legs', lm.id, { start_at: clock.iso() }); }
      store.update('legs', lm.id, { status: 'active' });
      const stop = linehaulStopFor(lm);
      const all = store.all('handoffs', x => x.linehaul_leg_id === lh.id && x.transfer_point_id === h.transfer_point_id);
      if (all.every(handoffDone)) {
        const lateLh = (clock.now().getTime() - Date.parse(stop.depart)) / 60000;
        store.update('leg_stops', stop.id, { status: 'done', done_at: clock.iso() });
        if (lateLh > 0) { store.update('leg_stops', stop.id, { depart: clock.iso() }); shiftStops(lh.id, stop.seq + 1, lateLh); }
      }
    }
    return h;
  }

  function markDelivered(actor, stopId) {
    const v = myVehicle(actor);
    const stop = found('leg_stops', stopId);
    const leg = store.get('legs', stop.leg_id);
    need(leg.vehicle_id === v.id && stop.shop_id, 403, 'FORBIDDEN', 'Bu to‘xtash sizga tegishli emas');
    need(handoffDone(store.all('handoffs', h => h.lastmile_leg_id === leg.id)[0]), 409, 'HANDOFF_PENDING', 'Avval furadan yukni qabul qiling');
    const delivery = store.all('deliveries', d => d.stop_id === stop.id)[0];
    if (stop.status === 'done') return delivery;
    const late = (clock.now().getTime() - Date.parse(stop.eta)) / 60000;
    store.update('leg_stops', stop.id, { status: 'done', delivered_at: clock.iso(), ...(late > 0 ? { eta: clock.iso() } : {}) });
    if (late > 0) shiftStops(leg.id, stop.seq + 1, late);
    return store.update('deliveries', delivery.id, { status: 'awaiting_shop', delivered_at: clock.iso() });
  }

  const shopOf = actor => {
    role(actor, 'shop');
    const shop = store.all('shops', s => s.owner_user_id === actor.id)[0];
    need(shop, 403, 'FORBIDDEN', 'Do‘kon topilmadi');
    return shop;
  };

  function shopHome(actor) {
    const shop = shopOf(actor);
    const live = new Set(store.all('shipments', activeShipment).map(s => s.id));
    const productName = id => store.get('products', id)?.name;
    const incoming = store.all('deliveries', d => d.shop_id === shop.id && live.has(d.shipment_id) && d.status !== 'accepted').map(d => {
      const stop = store.get('leg_stops', d.stop_id);
      const leg = store.get('legs', d.leg_id);
      const vehicle = vehicleOf(leg.vehicle_id);
      const du = driverUser(vehicle);
      const location = vehicle ? shownLocation(leg) : null;
      const handoff = store.all('handoffs', h => h.lastmile_leg_id === leg.id)[0];
      const real = vehicle && handoffDone(handoff) ? gpsEtaMin(leg, stop) : null;
      return {
        delivery: { ...d, items: d.items.map(i => ({ ...i, name: productName(i.product_id) })) },
        stop, etaMin: Math.max(0, real ?? minsUntil(stop.eta)), vehicle, driver: du ? { id: du.id, full_name: du.full_name } : null,
        location, transferPoint: store.get('transfer_points', leg.transfer_point_id),
        shipmentStatus: store.get('shipments', d.shipment_id).status,
      };
    });
    const orders = store.all('shop_orders', o => o.shop_id === shop.id).map(o => ({
      ...o, items: store.all('shop_order_items', i => i.order_id === o.id).map(i => ({ ...i, name: productName(i.product_id) })),
    }));
    return { shop, ads: adsForShop(store.all('ads'), shop, clock.now()), incoming, orders };
  }

  function confirmDelivery(actor, deliveryId, body = {}) {
    const shop = shopOf(actor);
    const d = found('deliveries', deliveryId);
    need(d.shop_id === shop.id, 403, 'FORBIDDEN', 'Bu yuk sizning do‘koningizga emas');
    if (d.status === 'accepted') return d;
    need(d.status === 'awaiting_shop', 409, 'NOT_DELIVERED', 'Haydovchi hali yetkazganini belgilamagan');
    const given = Array.isArray(body.items) ? body.items : [];
    const isQty = n => Number.isInteger(n) && n >= 0;
    const items = d.items.map(it => {
      const g = given.find(x => x.product_id === it.product_id);
      need(g && isQty(g.received) && isQty(g.damaged ?? 0) && g.received + (g.damaged ?? 0) <= it.ordered, 400, 'BAD_QTY', 'Miqdor noto‘g‘ri');
      return { ...it, received: g.received, damaged: g.damaged ?? 0 };
    });
    store.update('deliveries', d.id, { items, photo: body.photo || null, confirmed_at: clock.iso(), status: 'accepted' });
    store.update('shop_orders', d.order_id, { status: 'delivered' });

    const leg = store.get('legs', d.leg_id);
    if (store.all('deliveries', x => x.leg_id === leg.id).every(x => x.status === 'accepted')) {
      store.update('legs', leg.id, { status: 'completed', completed_at: clock.iso() });
      store.update('vehicles', leg.vehicle_id, { status: 'available' });
    }
    if (store.all('deliveries', x => x.shipment_id === d.shipment_id).every(x => x.status === 'accepted')) {
      store.update('shipments', d.shipment_id, { status: 'completed', completed_at: clock.iso() });
      for (const l of store.all('legs', x => x.shipment_id === d.shipment_id && x.status !== 'completed')) {
        store.update('legs', l.id, { status: 'completed', completed_at: clock.iso() });
        if (l.vehicle_id) store.update('vehicles', l.vehicle_id, { status: 'available' });
      }
    }
    return d;
  }

  function reportLocation(actor, { lat, lng, accuracy, source } = {}) {
    const v = myVehicle(actor);
    need(Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180, 400, 'BAD_LOCATION', 'Koordinata noto‘g‘ri');
    upsertLocation(v.id, lat, lng, { source: source === 'telegram' ? 'telegram' : 'gps', accuracy_m: Number(accuracy) });
    return store.all('vehicle_locations', l => l.vehicle_id === v.id)[0];
  }

  // Location the driver shared with the driver bot (one-off or Live Location).
  function reportTelegramLocation({ telegram_id, lat, lng, accuracy } = {}) {
    const user = store.all('users', u => telegram_id != null && String(u.telegram_id) === String(telegram_id))[0];
    need(user, 404, 'NOT_REGISTERED', 'Foydalanuvchi topilmadi');
    role(user, 'driver');
    return reportLocation(user, { lat: Number(lat), lng: Number(lng), accuracy, source: 'telegram' });
  }

  function listAds(actor) {
    role(actor, 'superadmin');
    return store.all('ads');
  }

  function createAd(actor, { title, body, image, regions, starts_on, ends_on, company_id } = {}) {
    role(actor, 'superadmin');
    const isDate = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
    need(typeof title === 'string' && title.trim() && Array.isArray(regions) && regions.length && isDate(starts_on) && isDate(ends_on) && starts_on <= ends_on, 400, 'BAD_AD', 'Sarlavha, hudud va sanalar kerak');
    return store.insert('ads', { company_id: company_id || null, title: title.trim(), body: body || '', image: image || null, regions, starts_on, ends_on, active: true });
  }

  // ── Phase 2: Telegram login, invites, approval, superadmin setup ──
  const INVITE_DAYS = 7;
  const num = v => typeof v === 'number' && Number.isFinite(v);
  const text = v => typeof v === 'string' && v.trim().length > 0;

  function newInviteCode() {
    const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    for (;;) {
      const code = Array.from(crypto.randomBytes(8), b => abc[b % abc.length]).join('');
      if (!store.all('invites', i => i.code === code).length) return code;
    }
  }

  function createInvite(actor, { role: inviteRole, shop, company_id } = {}) {
    need(actor, 403, 'FORBIDDEN', 'Ruxsat yo‘q');
    let invite;
    if (actor.role === 'dispatcher' && ['driver', 'dispatcher'].includes(inviteRole)) {
      invite = { role: inviteRole, company_id: actor.company_id };
    } else if (actor.role === 'shipper' && inviteRole === 'shop') {
      need(shop && text(shop.name) && text(shop.region) && text(shop.district) && num(shop.lat) && num(shop.lng), 400, 'BAD_SHOP', 'Do‘kon nomi, hududi, tumani va joylashuvi kerak');
      invite = { role: 'shop', shipper_company_id: actor.company_id,
        shop: { name: shop.name.trim(), region: shop.region, district: shop.district, lat: shop.lat, lng: shop.lng, phone: shop.phone || null } };
    } else if (actor.role === 'superadmin' && ['dispatcher', 'shipper'].includes(inviteRole)) {
      const co = company_id && store.get('companies', company_id);
      need(co && co.kind === (inviteRole === 'shipper' ? 'shipper' : 'logistics'), 400, 'BAD_COMPANY', 'Korxona noto‘g‘ri');
      invite = { role: inviteRole, company_id };
    } else {
      need(false, 403, 'FORBIDDEN', 'Ruxsat yo‘q');
    }
    const expires_at = new Date(clock.now().getTime() + INVITE_DAYS * 86400000).toISOString();
    const row = store.insert('invites', { ...invite, code: newInviteCode(), created_by: actor.id, expires_at, used_at: null, used_by: null });
    return { code: row.code, expires_at };
  }

  const tgName = tg => [tg.first_name, tg.last_name].filter(Boolean).join(' ') || tg.username || `Telegram ${tg.id}`;
  const newUser = (tg, userRole, company_id) => store.insert('users', {
    telegram_id: Number(tg.id), telegram_username: tg.username || null, full_name: tgName(tg), role: userRole, company_id: company_id ?? null,
  });

  function redeemInvite(tg, code) {
    const invite = store.all('invites', i => i.code === String(code || '').trim().toUpperCase())[0];
    need(invite, 404, 'INVITE_NOT_FOUND', 'Taklif kodi topilmadi');
    need(!invite.used_at, 409, 'INVITE_USED', 'Bu taklif kodi ishlatilgan');
    need(Date.parse(invite.expires_at) > clock.now().getTime(), 409, 'INVITE_EXPIRED', 'Taklif kodining muddati tugagan');
    let user;
    if (invite.role === 'shop') {
      user = newUser(tg, 'shop', null);
      store.insert('shops', { ...invite.shop, owner_user_id: user.id, shipper_company_id: invite.shipper_company_id });
    } else {
      user = newUser(tg, invite.role, invite.company_id);
      if (invite.role === 'driver') store.insert('drivers', { user_id: user.id, company_id: invite.company_id, vehicle_id: null, approved_by_company_at: null });
    }
    store.update('invites', invite.id, { used_at: clock.iso(), used_by: user.id });
    return user;
  }

  function loginTelegram(tg, { inviteCode, superadminTelegramId } = {}) {
    need(tg && tg.id, 400, 'NO_USER', 'Telegram foydalanuvchisi yo‘q');
    const existing = store.all('users', u => String(u.telegram_id) === String(tg.id))[0];
    if (existing) {
      need(existing.is_active !== false, 403, 'BLOCKED', BLOCKED_MSG);
      return existing;
    }
    if (inviteCode) return redeemInvite(tg, inviteCode);
    if (superadminTelegramId && String(tg.id) === String(superadminTelegramId)) return newUser(tg, 'superadmin', null);
    need(false, 403, 'NOT_REGISTERED', 'Siz ro‘yxatdan o‘tmagansiz. Korxonangizdan taklif havolasini so‘rang');
  }

  function registerVehicle(actor, { plate, kind, capacity_t, region } = {}) {
    role(actor, 'driver');
    const driver = store.all('drivers', d => d.user_id === actor.id)[0];
    need(driver, 404, 'NOT_FOUND', 'Haydovchi topilmadi');
    need(!driver.vehicle_id, 409, 'ALREADY_HAS_VEHICLE', 'Mashina allaqachon qo‘shilgan');
    need(text(plate) && ['small', 'fura'].includes(kind) && num(capacity_t) && capacity_t > 0, 400, 'BAD_VEHICLE', 'Raqam, turi va sig‘imi kerak');
    const company = store.get('companies', driver.company_id);
    const reg = region || company?.region;
    const tp = store.all('transfer_points', t => t.region === reg && t.is_default !== false)[0];
    const vehicle = store.insert('vehicles', {
      kind, plate: plate.trim(), capacity_t, company_id: driver.company_id, driver_id: driver.id, status: 'available',
      region: reg, lat: tp?.lat ?? company?.lat ?? null, lng: tp?.lng ?? company?.lng ?? null, approved_by_company_at: null,
    });
    store.update('drivers', driver.id, { vehicle_id: vehicle.id });
    return vehicle;
  }

  function approveDriver(actor, driverId) {
    role(actor, 'dispatcher');
    const driver = found('drivers', driverId);
    need(driver.company_id === actor.company_id, 403, 'FORBIDDEN', 'Ruxsat yo‘q');
    need(driver.vehicle_id && store.get('vehicles', driver.vehicle_id), 409, 'NO_VEHICLE', 'Haydovchi hali mashina qo‘shmagan');
    const at = clock.iso();
    store.update('vehicles', driver.vehicle_id, { approved_by_company_at: at });
    return store.update('drivers', driver.id, { approved_by_company_at: at });
  }

  // A driver who left the company: login and every action refused at once
  // (the actor is re-read from the DB on each request), the vehicle is never
  // proposed again, and last-mile legs not yet handed over go back to the
  // dispatcher as unassigned. Legs already under way are reported, not touched.
  function blockDriver(actor, driverId) {
    role(actor, 'dispatcher', 'superadmin');
    const driver = found('drivers', driverId);
    need(actor.role === 'superadmin' || driver.company_id === actor.company_id, 403, 'FORBIDDEN', 'Ruxsat yo‘q');
    const at = clock.iso();
    if (!driver.blocked_at) store.update('drivers', driver.id, { blocked_at: at, blocked_by: actor.id });
    if (driver.user_id && store.get('users', driver.user_id)) store.update('users', driver.user_id, { is_active: false });
    const freedLegs = [];
    const activeLegs = [];
    if (driver.vehicle_id) {
      const live = new Set(store.all('shipments', activeShipment).map(s => s.id));
      for (const leg of store.all('legs', l => l.vehicle_id === driver.vehicle_id && live.has(l.shipment_id) && l.status !== 'completed')) {
        const handoff = store.all('handoffs', h => h.lastmile_leg_id === leg.id)[0];
        if (leg.kind === 'lastmile' && leg.status === 'planned' && !handoffDone(handoff)) {
          store.update('legs', leg.id, { vehicle_id: null, assignment_status: 'unassigned', alerted_at: null });
          freedLegs.push(leg.id);
        } else {
          activeLegs.push(leg.id);
        }
      }
      if (!activeLegs.length && store.get('vehicles', driver.vehicle_id)) store.update('vehicles', driver.vehicle_id, { status: 'available' });
    }
    return { driver: store.get('drivers', driver.id), freedLegs, activeLegs };
  }

  function unblockDriver(actor, driverId) {
    role(actor, 'dispatcher', 'superadmin');
    const driver = found('drivers', driverId);
    need(actor.role === 'superadmin' || driver.company_id === actor.company_id, 403, 'FORBIDDEN', 'Ruxsat yo‘q');
    store.update('drivers', driver.id, { blocked_at: null, blocked_by: null });
    if (driver.user_id && store.get('users', driver.user_id)) store.update('users', driver.user_id, { is_active: true });
    return { driver: store.get('drivers', driver.id) };
  }

  function createCompany(actor, { name, kind, region, lat, lng } = {}) {
    role(actor, 'superadmin');
    need(text(name) && ['logistics', 'shipper'].includes(kind) && text(region), 400, 'BAD_COMPANY', 'Nomi, turi va hududi kerak');
    need(kind !== 'shipper' || (num(lat) && num(lng)), 400, 'BAD_COMPANY', 'Zavod joylashuvi kerak');
    return store.insert('companies', { name: name.trim(), kind, region, lat: num(lat) ? lat : null, lng: num(lng) ? lng : null });
  }

  function createTransferPoint(actor, { name, region, lat, lng } = {}) {
    role(actor, 'superadmin');
    need(text(name) && text(region) && num(lat) && num(lng), 400, 'BAD_TRANSFER_POINT', 'Nomi, hududi va joylashuvi kerak');
    const is_default = !store.all('transfer_points', t => t.region === region && t.is_default !== false).length;
    return store.insert('transfer_points', { name: name.trim(), region, lat, lng, is_default });
  }

  function createShopOrder(actor, { items } = {}) {
    role(actor, 'shop');
    const shop = store.all('shops', s => s.owner_user_id === actor.id)[0];
    need(shop, 404, 'NOT_FOUND', 'Do‘kon topilmadi');
    need(shop.shipper_company_id, 409, 'NO_SHIPPER', 'Do‘kon zavodga bog‘lanmagan');
    need(Array.isArray(items) && items.length > 0 && items.every(i => Number.isInteger(i?.qty) && i.qty >= 1), 400, 'BAD_QTY', 'Miqdor butun son va kamida 1 bo‘lishi kerak');
    for (const i of items) {
      const p = store.get('products', i.product_id);
      need(p && p.company_id === shop.shipper_company_id, 400, 'BAD_PRODUCT', 'Mahsulot topilmadi');
    }
    const order = store.insert('shop_orders', { shop_id: shop.id, shipper_company_id: shop.shipper_company_id, status: 'open' });
    for (const i of items) store.insert('shop_order_items', { order_id: order.id, product_id: i.product_id, qty: i.qty });
    return order;
  }

  return {
    createShopOrder, loginTelegram, blockDriver, unblockDriver, createInvite, redeemInvite, registerVehicle, approveDriver, createCompany, createTransferPoint,
    store, clock, notifier, need, role, found, legView, stopsOf, vehicleOf, driverOf, driverUser, vehiclePosition, freshGps, gpsEtaMin, shownLocation,
    getShipment, createShipment, planInputs, setLegRoute, dispatchView, confirmLeg, replaceVehicle, startShipment,
    tick, driverLegs, confirmHandoff, markDelivered, shopHome, confirmDelivery, reportLocation, reportTelegramLocation, listAds, createAd,
  };
}

module.exports = { createDealerlessService, DlError, RULE };
