# Dilersiz yetkazish — ishlaydigan demo va video: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The dealerless flow runs end to end in the browser for all five roles and the superadmin, on seeded demo data. The result is a short MP4 with simple captions.

**Architecture:**
- The domain logic lives in pure modules under `backend/src/dealerless/`:
  - geometry;
  - leg planning;
  - automatic assignment;
  - workflow service over a store interface.
- The demo runs on an in-memory store and a simulated clock, served by a standalone `backend/src/demo.js`. That server needs no Supabase, Telegram or `.env`.
- UI pages are plain HTML and vanilla JS in `apps/dealerless/`, styled with `design/v2/kv.css`. They poll the API.
- The Supabase schema is delivered as migration `002_dealerless.sql`. It is proven to apply on PGlite.
- Wiring the service to Supabase, to Telegram auth and to the bots is **phase 2**, a separate plan.

**Tech Stack:** Node ≥18 (container has 22), Express 4 (already a dependency), `node:test`, Playwright (pre-installed, `require('playwright')`), ffmpeg (`/usr/bin/ffmpeg`), `@electric-sql/pglite` (devDependency, migration check only).

**Spec:** `docs/superpowers/specs/2026-12-07-dilersiz-yetkazish-design.md`. The mockups are in `design/v2/dealerless.src.html`, with screenshots in `design/v2/preview/6–11`.

## Global Constraints

- UI copy is Uzbek Latin. Use the ‘ character (U+2018) in o‘, g‘ and ‘ as the mockups do: «Do‘kon», «Pastdarg‘om».
- **Styling:**
  - v2 style only: DM Sans / DM Mono, brand #1F8A3B, white cards. Load `design/v2/kv.css` and the `design/v2/sprite.svg.html` icons.
  - Never use colours from the reference images.
  - Logo per `design/v2/BRAND.md`: the constellation mark `#k` with the «KARVANDOR» wordmark.
- **Dependencies:**
  - no new runtime dependencies;
  - no frontend build step;
  - no external network at runtime: no map tiles and no CDN scripts. The map is our own SVG projection (spec §11 leaves the map library open; this is my call, for offline recording).
- **Out of scope:** payment, traffic optimisation, warehouse stock and self-serve ads (spec §3).
- **G5:** a vehicle or driver whose `approved_by_company_at` is null is never proposed or assigned, and can never be confirmed.
- **Completion:**
  - a delivery is finished only when the **shop** confirms it;
  - a lastmile leg and the shipment finish only when all of their deliveries are confirmed.
- **Timing (spec §8.6):**
  - a lastmile vehicle's `arrive_by` = linehaul ETA at that transfer point − 15 min;
  - the alert to lastmile drivers fires when the linehaul ETA − now ≤ 60 min, once per leg.
- **Video captions (spec §10):**
  - one short caption per step: who does what;
  - no percentages, savings or "classic model" comparisons;
  - only demo numbers.
- **Planning constants** (one module, `backend/src/dealerless/constants.js`):
  - `BAG_KG = 50`, `ROAD_FACTOR = 1.3`;
  - `LINEHAUL_KMH = 55`, `LASTMILE_KMH = 30`;
  - `HANDOFF_MIN = 40`, `SHOP_STOP_MIN = 10`;
  - `ARRIVE_BEFORE_MIN = 15`, `ALERT_BEFORE_MIN = 60`.
- **Times** are stored as UTC ISO strings. They are displayed in `Asia/Tashkent` as `HH:MM`.

## Review Focus

1. **Shop over-accepts or enters negatives:** `received + damaged` > ordered for an item, or any negative number → 400. Nothing is saved (Task 5).
2. **Repeated click:** a second confirm of a delivery, handoff or leg assignment returns the existing state without double-counting. The shipment is not completed twice and no second alert is sent (Tasks 4, 5).
3. **No eligible small truck in a district:** the plan is still created. That leg has `vehicle_id = null` and `assignment_status = 'unassigned'`, and the dispatcher screen shows «Mos mashina yo‘q» (Tasks 3, 4, 8).
4. **Dispatcher from another company, or a bad replacement:**
   - confirming or replacing another company's leg → 403;
   - replacing with an unapproved, busy or too-small vehicle → 409 (Task 4).
5. **Order in a region with no transfer point:** creating the shipment → 422 «<viloyat> uchun uzatish nuqtasi yo‘q». The store is unchanged (Tasks 2, 4).

---

## File map

```
backend/
  package.json                      + "test", "demo" scripts; devDep @electric-sql/pglite
  src/dealerless/constants.js       planning constants (above)
  src/dealerless/geo.js             haversineKm, roadKm, travelMin, lerp point, nearest-neighbour order
  src/dealerless/store.js           createStore(seed) — in-memory tables
  src/dealerless/seed.js            demoSeed() — exact demo data (Task 1)
  src/dealerless/clock.js           createClock(iso) — now(), advance(min)
  src/dealerless/planner.js         buildPlan(...) — linehaul + lastmile legs, stops, ETAs
  src/dealerless/assign.js          isEligible, rankCandidates, proposeAssignments
  src/dealerless/movement.js        positionAt(leg, stops, now)
  src/dealerless/service.js         createDealerlessService({store, clock, notifier}) — all workflow
  src/dealerless/ads.js             adsForShop(ads, shop, now)
  src/dealerless/router.js          createDealerlessRouter(service) — /api/dl/*
  src/demo.js                       standalone demo server (port 4000)
  test/dealerless/*.test.js
apps/dealerless/
  index.html                        role picker
  shared/dl.css  shared/api.js  shared/ui.js  shared/map.js
  zavod.html dispecher.html fura.html kichik.html dokon.html dokon-qabul.html admin-reklama.html
supabase/migrations/002_dealerless.sql
demo/smoke.js  demo/record.js  demo/captions.js
.gitignore                          + demo/out/
```

---

### Task 1: Foundation — constants, geo, store, clock, demo seed

**Files:**
- Create:
  - `backend/src/dealerless/{constants,geo,store,clock,seed}.js`
  - `backend/test/dealerless/foundation.test.js`
- Modify:
  - `backend/package.json`: add `"test": "node --test test/"` and `"demo": "node src/demo.js"`
  - `.gitignore`: add `demo/out/`

**Interfaces (Produces):**
- **`geo.js`:**
  - `haversineKm(a:{lat,lng}, b:{lat,lng}) → number`
  - `roadKm(a,b) = haversineKm·ROAD_FACTOR`
  - `travelMin(km, kmh) → number`
  - `lerp(a, b, t) → {lat,lng}`
  - `nearestNeighbourOrder(start, points:[{id,lat,lng}]) → points[]`
- **`store.js`:** `createStore(seed)` → object with:
  - `all(table, pred?) → row[]`
  - `get(table, id) → row|undefined`
  - `insert(table, row) → row`: assigns `id = `${table}-${n}`` if missing, plus `created_at`
  - `update(table, id, patch) → row`: throws `Error('not found')` if missing
  - `snapshot() → deep copy of all tables`
  - Tables are exactly the spec §7 names, plus `users`, `companies`, `vehicles`, `drivers`, `notifications`.
- **`clock.js`:** `createClock(iso)` → `{ now(): Date, iso(): string, advance(min): void, set(iso): void }`.
- **`seed.js`:** `demoSeed()` → fresh object of tables. Use readable ids (`shop-nodira`, `veh-sanjar`, `u-disp-sam`…). Demo clock start is `DEMO_START = '2026-12-08T00:30:00Z'` (05:30 Tashkent).

**Seed content (exact):**

Companies:
- `co-navoiy-un`: «Navoiy Un Kombinati», kind `shipper`, location 40.103, 65.374
- `co-sam-trans`: «Samarqand Trans Logistik», kind `logistics`
- `co-qar-trans`: «Qarshi Trans Servis», kind `logistics`
- `co-navoiy-trans`: «Navoiy Trans», kind `logistics`

Products (unit `qop`, `weight_kg` 50): `prod-oliy` «Un · Oliy nav», `prod-birinchi` «Un · Birinchi nav».

Transfer points:
- `tp-sam`: «Samarqand kross-dok», region `Samarqand`, 39.660, 66.900
- `tp-qar`: «Qarshi kross-dok», region `Qashqadaryo`, 38.840, 65.800

Shops: 14 in total, each with one open `shop_order` to `co-navoiy-un` and an owner user (role `shop`). Shop coordinates are within about 3 km of these district centres:

| District | Centre |
|---|---|
| Samarqand sh. | 39.654, 66.959 |
| Urgut | 39.402, 67.243 |
| Pastdarg‘om | 39.716, 66.660 |
| Qarshi sh. | 38.861, 65.789 |
| Koson | 39.037, 65.585 |

Bags per shop:

| Region | District | Shops (bags) | Total |
|---|---|---|---|
| Samarqand | Samarqand sh. | Nodira Market 25 (20 oliy + 5 birinchi), Barakat Savdo 15, Registon Oziq-ovqat 10, Siyob Market 10 | 60 |
| Samarqand | Urgut | Urgut Baraka 30, Chorsu Mini 20 | 50 |
| Samarqand | Pastdarg‘om | Juma Bozor Do‘koni 25, Dahbed Savdo 15 | 40 |
| Qashqadaryo | Qarshi sh. | Qarshi Markaz 50, Nasaf Savdo 40, Odina Market 30, Bek Bozor 20 | 140 |
| Qashqadaryo | Koson | Koson Baraka 50, Mirishkor Savdo 30 | 80 |

Vehicles: each has a driver (role `driver`) and a company. The `approved_by_company_at` value is set unless marked NULL.

| id | kind | plate | driver | t | company | at | note |
|---|---|---|---|---|---|---|---|
| veh-fura | fura | 40 N 777 AA | Jasur Karimov | 20 | co-navoiy-trans | 40.110, 65.380 | |
| veh-sanjar | small | 01 A 112 BA | Sanjar Nazarov | 3.5 | co-sam-trans | 39.665, 66.910 | |
| veh-otabek | small | 30 K 045 KA | Otabek Tursunov | 3 | co-sam-trans | 39.680, 66.950 | |
| veh-dilshod | small | 30 M 778 MA | Dilshod Latipov | 2.5 | co-sam-trans | 39.620, 66.980 | |
| veh-bekzod | small | 30 B 310 BA | Bekzod Aliyev | 5 | co-sam-trans | 39.661, 66.902 | **NULL** (G5 demo) |
| veh-kamol | small | 30 D 204 DA | Kamol Rahimov | 1.5 | co-sam-trans | 39.662, 66.905 | too small |
| veh-akmal | small | 70 A 515 AA | Akmal Yusupov | 4.5 | co-qar-trans | 38.850, 65.810 | |
| veh-isuzu | small | 70 C 808 CA | Rustam Qodirov | 8 | co-qar-trans | 38.845, 65.805 | |

Users with other roles: `u-zavod` (shipper, co-navoiy-un), `u-disp-sam`, `u-disp-qar`, `u-admin` (superadmin).

One active ad, `ad-1`:
- from `co-navoiy-un`, regions `['Samarqand']`;
- title «Navoiy uni — yangi hosil»;
- valid 2026-12-01..2026-12-31.

One expired ad, `ad-old`: Samarqand, valid until 2026-11-30.

- [ ] **Step 1:** Run `cd backend && npm install`. Expected: it installs without errors.
- [ ] **Step 2: Write the failing tests** in `foundation.test.js`:
  - `haversineKm` Navoiy→tp-sam is between 136 and 142;
  - `haversineKm` Navoiy→tp-qar is between 142 and 148, and is greater than the Samarqand distance;
  - `nearestNeighbourOrder` on three collinear points returns them in order;
  - `store.insert` assigns an id, and `update` on a missing id throws;
  - `clock.advance(90)` moves `iso()` by 90 min.
  - **Seed totals:**
    - 14 shops;
    - the sum of all order items is 370;
    - the Samarqand region sum is 150, across 8 shops;
    - Qashqadaryo is 220;
    - Nodira has items `[{prod-oliy,20},{prod-birinchi,5}]`;
    - `veh-bekzod.approved_by_company_at === null`.
- [ ] **Step 3:** Run `cd backend && npm test`. Expected: FAIL (modules missing).
- [ ] **Step 4:** Implement the five modules.
- [ ] **Step 5:** Run `npm test`. Expected: PASS.
- [ ] **Step 6:** Commit: `feat(dealerless): constants, geo, in-memory store, clock and demo seed`.

### Task 2: Planner — linehaul and lastmile legs with ETAs

**Files:** Create `backend/src/dealerless/planner.js` and `backend/test/dealerless/planner.test.js`.

**Interfaces:**
- **Consumes:** Task 1 geo and constants.
- **Produces:** `buildPlan({ origin:{lat,lng}, departAt:ISO, orders:[{id, shop, items:[{product_id, qty}]}], transferPoints, products })`. It returns one of:
  - `{ ok:true, linehaul, lastmile:[...], totals:{bags, kg} }`;
  - `{ ok:false, error:'NO_TRANSFER_POINT', region }`.

  `shop` carries `{id, lat, lng, region, district}`.
- **Linehaul:** `{ kind:'linehaul', stops:[{seq, transfer_point_id, eta, depart, bags}] }`.
  - Stops come in `nearestNeighbourOrder` from the origin over the transfer points of the involved regions.
  - `eta(stop) = previous depart + travelMin(roadKm, LINEHAUL_KMH)`.
  - `depart = eta + HANDOFF_MIN`. The first previous-depart is `departAt`.
- **Lastmile:** one per (transfer point, district): `{ kind:'lastmile', transfer_point_id, region, district, kg, bags, arrive_by, stops:[{seq, shop_id, order_id, bags, eta}] }`.
  - Stops come in `nearestNeighbourOrder` from the transfer point.
  - The first stop's eta = linehaul `depart` at that transfer point + `travelMin(roadKm)`. Each next stop = previous eta + `SHOP_STOP_MIN` + travel.
  - `arrive_by = linehaul eta at transfer point − ARRIVE_BEFORE_MIN`.
  - The lastmile array is sorted by `kg` descending within each transfer point (Task 3 relies on this order).

- [ ] **Step 1: Write the failing tests**, using `demoSeed()` and departAt `2026-12-08T01:00:00Z`:
  - the linehaul stop order is `['tp-sam','tp-qar']` with bags `[150, 220]`;
  - `totals.bags === 370` and `totals.kg === 18500`;
  - there are 5 lastmile legs, and the districts at tp-sam are ordered `['Samarqand sh.','Urgut','Pastdarg‘om']` (kg 3000, 2500, 2000);
  - for every lastmile leg, `arrive_by === linehaulEtaAt(tp) − 15 min`;
  - each lastmile leg's first stop eta is after the linehaul `depart` at its transfer point;
  - **Review Focus #5:** an order whose shop region is `'Buxoro'` → `{ok:false, error:'NO_TRANSFER_POINT', region:'Buxoro'}`.
- [ ] **Step 2:** Run `npm test`. Expected: the planner tests FAIL.
- [ ] **Step 3:** Implement `buildPlan`. It is pure: no store and no clock.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(dealerless): multi-leg planner with ETAs`.

### Task 3: Automatic assignment (G5)

**Files:** Create `backend/src/dealerless/assign.js` and `backend/test/dealerless/assign.test.js`.

**Interfaces (Produces):**
- **`isEligible(vehicle, driver, {kg, region, kind})` → `{ok:true}` or `{ok:false, reason}`.** Possible reasons:
  - `'NOT_APPROVED'`: the vehicle or driver has a null `approved_by_company_at`;
  - `'BUSY'`: status ≠ `available`;
  - `'TOO_SMALL'`: `capacity_t·1000 < kg`;
  - `'WRONG_REGION'`;
  - `'WRONG_KIND'`.
- **`rankCandidates(leg, near:{lat,lng}, vehicles, drivers, takenIds:Set)`:** returns the eligible vehicles not in `takenIds`, sorted by `haversineKm` to `near`.
- **`proposeAssignments(plan, vehicles, drivers, {originRegion})`** → `{ linehaulVehicleId|null, lastmile:[{legIndex, vehicleId|null}] }`:
  - The linehaul gets the nearest eligible `fura` in `originRegion` for `totals.kg`.
  - Lastmile legs are processed in plan order. A taken vehicle is not reused.

- [ ] **Step 1: Write the failing tests** on the demo seed plan:
  - the proposal maps Samarqand sh.→`veh-sanjar`, Urgut→`veh-otabek`, Pastdarg‘om→`veh-dilshod`, Qarshi sh.→`veh-isuzu`, Koson→`veh-akmal`, and linehaul→`veh-fura`;
  - `veh-bekzod` is never proposed even though it is the nearest (`isEligible` → `NOT_APPROVED`);
  - `veh-kamol` → `TOO_SMALL` for 2000 kg;
  - **Review Focus #3:** with all `co-sam-trans` vehicles set to `on_trip`, the three Samarqand legs get `vehicleId:null` and the Qashqadaryo legs are still assigned.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the three functions.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(dealerless): auto-assignment honouring company approval`.

### Task 4: Service part 1 — shipment creation and dispatcher decisions

**Files:**
- Create:
  - `backend/src/dealerless/service.js`
  - `backend/src/dealerless/movement.js`
  - `backend/test/dealerless/service-plan.test.js`

**Interfaces (Produces).** `createDealerlessService({store, clock, notifier})`. Every method takes `actor` (a `users` row) first. On failure it throws `DlError(status, code, message)`, exported from `service.js`.

- **`createShipment(actor, orderIds)`:** shipper only, and only its own orders, which must be `open`. It calls `buildPlan` and `proposeAssignments`, then inserts:
  - `shipments`: status `planned`;
  - `legs`: `assignment_status` is `'proposed'` if a vehicle was found, else `'unassigned'`;
  - `leg_stops`;
  - one `handoffs` row per lastmile leg: `{linehaul_leg_id, lastmile_leg_id, transfer_point_id, bags, linehaul_confirmed_at:null, lastmile_confirmed_at:null}`;
  - one `deliveries` row per order: `{status:'pending', items:[{product_id, ordered, received:null, damaged:null}]}`.

  The orders become `planned`. It returns `getShipment(id)`. A NO_TRANSFER_POINT result → 422 with message `` `${region} uchun uzatish nuqtasi yo‘q` ``, and nothing is inserted.
- **`getShipment(id)`** → `{shipment, legs:[{...leg, stops, vehicle, driver}], handoffs, deliveries}`.
- **`dispatchView(actor, transferPointId)`:** dispatcher only. Returns:
  - `{inbound:{leg, stop, eta, minutesLeft}, lastmile:[{leg, vehicle, driver, candidates}], handoffs, rule}`;
  - only legs whose vehicle belongs to the actor's company, or legs that are `unassigned` in a region the actor's company serves (the region of its vehicles);
  - `rule` is the text «Faqat korxonangiz tasdiqlagan haydovchi va mashinalar taklif qilinadi».
- **`confirmLeg(actor, legId)`:**
  - leg's vehicle company ≠ actor's company → 403;
  - otherwise `assignment_status:'confirmed'` and vehicle `status:'on_trip'`;
  - repeating it is a no-op that returns the same leg.
- **`replaceVehicle(actor, legId, vehicleId)`:**
  - the new vehicle must be in the actor's company (else 403) and pass `isEligible` (else 409 with the reason);
  - the leg becomes `proposed` with the new vehicle.
- **`startShipment(actor, shipmentId)`:**
  - shipper only;
  - requires the linehaul to have a vehicle (else 409 `NO_LINEHAUL_VEHICLE`);
  - sets the shipment to `in_transit` and the linehaul `departed_at = clock.iso()`;
  - recomputes all stop ETAs from now, keeping the offsets from `buildPlan`.
- **`movement.js`:** `positionAt(leg, stops, origin, now)` → `{lat, lng, atStopSeq|null}`.
  - Before departure it returns the origin.
  - Between two stops it interpolates by time between the previous `depart`/eta and the next `eta`.
  - The vehicle never passes a stop whose required action is not done. A linehaul stop needs all of its handoffs; a lastmile stop needs the driver's `delivered`. In that case it is held at that stop.

- [ ] **Step 1: Write the failing tests:**
  - `createShipment(u-zavod, all 14 order ids)` → 6 legs, 14 deliveries and 5 handoffs (handoff bags at tp-sam are 60, 50 and 40);
  - Bekzod is not assigned;
  - `dispatchView(u-disp-sam,'tp-sam')` lists 3 lastmile legs, and `inbound.stop.bags === 150`;
  - `confirmLeg` twice → the same result, and the vehicle is `on_trip`;
  - **Review Focus #4:**
    - `u-disp-qar` confirming a Samarqand leg → 403;
    - `replaceVehicle(u-disp-sam, leg, 'veh-bekzod')` → 409 `NOT_APPROVED`;
    - replacing with `'veh-kamol'` on the Urgut leg → 409 `TOO_SMALL`;
  - **Review Focus #5:** an order of a shop moved to region `Buxoro` → 422, and `store.snapshot()` is unchanged;
  - a non-shipper calling `createShipment` → 403;
  - `positionAt`: a lastmile vehicle is held at stop 1 while that stop is undelivered, even when the clock is past stop 2's eta;
  - `positionAt` halfway in time between origin depart and stop 1 eta → `lerp(…, 0.5)` within 1e-6.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement `DlError`, the service methods above and `movement.js`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(dealerless): shipment creation and dispatcher confirmation`.

### Task 5: Service part 2 — execution: alerts, handoffs, delivery, shop confirmation, location, ads

**Files:**
- Create:
  - `backend/src/dealerless/ads.js`
  - `backend/test/dealerless/service-run.test.js`
- Modify: `backend/src/dealerless/service.js`

**Interfaces (Produces), all on the service:**
- **`tick(minutes)`:**
  1. Advance the clock.
  2. Update `vehicle_locations` (`{vehicle_id, lat, lng, at}`) for every vehicle on a leg of an `in_transit` shipment, via `positionAt`.
  3. Fire alerts. For each lastmile leg with a vehicle whose linehaul ETA at its transfer point − now ≤ `ALERT_BEFORE_MIN` and whose `alerted_at` is null, call `notifier.send({user_id: driver user, text})` and set `alerted_at`.

  Alert text (exact):

  ```
  Fura ${tpName}ga taxminan ${m} daqiqada yetadi. Sizga ${bags} qop. ${HH:MM} gacha yetib boring.
  ```
- **`driverLegs(actor)`:** the driver's legs with stops, handoffs and the current position.
- **`confirmHandoff(actor, handoffId)`:**
  - the linehaul driver sets `linehaul_confirmed_at`; the lastmile driver of that leg sets `lastmile_confirmed_at`;
  - anyone else → 403;
  - it is idempotent;
  - when both sides are set and every handoff of that linehaul stop is complete, the stop status becomes `done`.
- **`markDelivered(actor, stopId)`:**
  - only the leg's driver may call it;
  - the handoff for the leg must be complete (else 409 `HANDOFF_PENDING`);
  - it sets stop `delivered_at` and the delivery `status:'awaiting_shop'`.
- **`shopHome(actor)`** → `{shop, ads, incoming:[{delivery, stop, etaMin, vehicle, driver, location, transferPoint}], orders}`. `ads` comes from `adsForShop`.
- **`confirmDelivery(actor, deliveryId, {items:[{product_id, received, damaged}], photo?})`:**
  - only the owner of that shop may call it;
  - the delivery must be `awaiting_shop` (else 409; an `accepted` delivery returns its current state);
  - every number must be an integer ≥ 0, and `received + damaged ≤ ordered` (else 400 `BAD_QTY`, with nothing saved);
  - it saves the items, `photo`, `confirmed_at` and `status:'accepted'`;
  - if all deliveries of the leg are accepted, the leg becomes `completed` and the vehicle `available`;
  - if all deliveries of the shipment are accepted, the shipment becomes `completed`, together with the linehaul leg and the fura.
- **`reportLocation(actor, {lat, lng})`:** a driver upserts their vehicle's `vehicle_locations` row (the real Telegram/GPS path).
- **`listAds(actor)` / `createAd(actor, {title, body, image, regions, starts_on, ends_on})`:** superadmin only.
- **`ads.js` → `adsForShop(ads, shop, now)`:** returns the active ads that are within their date range and whose `regions` include `shop.region`.

- [ ] **Step 1: Write the failing tests** (fresh seed → `createShipment` → confirm all 6 legs → `startShipment`):
  - **Alerts:**
    - `tick` until linehaul ETA(tp-sam) − now ≤ 60 → `notifier` holds 3 messages for the Sanjar, Otabek and Dilshod users;
    - the text matches the template, with bags 60/50/40;
    - a further `tick(5)` sends nothing new (Review Focus #2).
  - **Delivery gating:** `markDelivered` before the handoff → 409 `HANDOFF_PENDING`.
  - **Handoffs:** confirming both sides of the 3 tp-sam handoffs → the tp-sam stop is `done`. Repeating a confirm changes nothing.
  - **Nodira:**
    - Sanjar `markDelivered` on the Nodira stop → delivery `awaiting_shop`;
    - the Nodira owner confirms `[{prod-oliy, 19, 0}, {prod-birinchi, 5, 0}]` → `accepted`, and the stored `received` is 19;
    - a second confirm returns the same row (Review Focus #2).
  - **Review Focus #1:** `{prod-oliy, received 20, damaged 1}` → 400 `BAD_QTY`, and the delivery is still `awaiting_shop`. A received value of `-1` → 400.
  - **Wrong shop:** another shop owner confirming Nodira → 403.
  - **Shop home:**
    - `shopHome(Nodira owner)` before delivery lists one incoming item with `etaMin ≥ 0` and Sanjar's vehicle location;
    - its `ads` contains `ad-1` and not `ad-old`;
    - a Qarshi shop's `ads` does not contain `ad-1`.
  - **Completion:** after all 14 deliveries are confirmed, the shipment is `completed` and `veh-fura` is `available`.
  - **Ads:** `createAd` by a non-superadmin → 403.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`. Expected: PASS, including all of Tasks 1–4.
- [ ] **Step 5:** Commit: `feat(dealerless): handoffs, shop confirmation, alerts, live location, regional ads`.

### Task 6: HTTP API and demo server

**Files:**
- Create:
  - `backend/src/dealerless/router.js`
  - `backend/src/demo.js`
  - `backend/test/dealerless/http.test.js`

**Interfaces:**
- **Consumes:** the Task 4–5 service.
- **Produces:**
  - **`createDealerlessRouter(service, {resolveActor})`:**
    - `resolveActor(req)` → `users` row or null; a null actor → 401;
    - `DlError` → `res.status(e.status).json({error:e.code, message:e.message})`.
  - **`createDemoApp()`** → `{app, service, reset()}` with an in-memory store from `demoSeed()`, `createClock(DEMO_START)` and a memory notifier (`{messages:[], send(m)}`). The demo `resolveActor` reads the `X-Demo-User` header or the `?as=` query.
  - Phase 2 replaces `resolveActor` with the JWT `requireAuth`.

Routes (prefix `/api/dl`):

| Method | Path | Service |
|---|---|---|
| GET | `/me` | actor + company |
| GET | `/shop-orders` | shipper's orders (any status), with shop |
| POST | `/shipments` `{orderIds}` | createShipment |
| GET | `/shipments/:id` | getShipment |
| GET | `/shipments` | shipper's shipments, newest first |
| POST | `/shipments/:id/start` | startShipment |
| GET | `/dispatch/:transferPointId` | dispatchView |
| POST | `/legs/:id/confirm` | confirmLeg |
| POST | `/legs/:id/replace` `{vehicleId}` | replaceVehicle |
| GET | `/driver/legs` | driverLegs |
| POST | `/handoffs/:id/confirm` | confirmHandoff |
| POST | `/stops/:id/delivered` | markDelivered |
| GET | `/shop/home` | shopHome |
| POST | `/deliveries/:id/confirm` | confirmDelivery |
| POST | `/locations` | reportLocation |
| GET/POST | `/ads` | listAds / createAd |
| GET | `/demo/state` | `{now, notifications, users:[{id,full_name,role}]}` |
| POST | `/demo/tick` `{minutes}` | tick |
| POST | `/demo/reset` | reset |

`demo.js` serves:
- the API;
- `apps/dealerless/` at `/`;
- `design/v2/` at `/kv/` (for `kv.css`, `sprite.svg.html` and assets);
- on `PORT || 4000`.

It must not require `db/supabase.js`.

- [ ] **Step 1: Write the failing test** `http.test.js`. Start `createDemoApp().app.listen(0)` and use `fetch` to walk the whole happy path through HTTP:
  1. shipper `POST /shipments` with all `/shop-orders` ids → 201, 6 legs;
  2. both dispatchers confirm their legs, and the shipper confirms nothing else;
  3. `start`;
  4. `tick` until the alerts appear;
  5. handoffs;
  6. Nodira delivered and confirmed;
  7. `GET /shipments/:id` shows Nodira `accepted`.

  Also: no actor → 401, and `POST /deliveries/:id/confirm` with bad quantities → 400 `{error:'BAD_QTY'}`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the router, `createDemoApp` and `demo.js`.
- [ ] **Step 4:** Run `npm test` → PASS. Then run `npm run demo` and `curl -s localhost:4000/api/dl/me?as=u-zavod`. Expected: JSON containing «Navoiy Un Kombinati».
- [ ] **Step 5:** Commit: `feat(dealerless): HTTP API and standalone demo server`.

### Task 7: Supabase migration

**Files:**
- Create:
  - `supabase/migrations/002_dealerless.sql`
  - `backend/test/dealerless/migration.test.js`
- Modify: `backend/package.json` (devDependency `@electric-sql/pglite`)

**Interfaces (Produces):** the tables and columns of the store, with the spec §7 names:
- new tables: `shippers` (as `companies.kind`), `shops`, `products`, `shop_orders`, `shop_order_items`, `transfer_points`, `shipments`, `legs`, `leg_stops`, `handoffs`, `deliveries` (with `items JSONB` holding `[{product_id, ordered, received, damaged}]`), `ads`, `vehicle_locations`;
- `users.role` CHECK extended with `shipper` and `shop`;
- `drivers` and `vehicles` gain `approved_by_company_at TIMESTAMPTZ`;
- the vehicles columns used by the store: `kind` (`fura|small`), `region`, and `lat`/`lng` on `vehicle_locations`;
- RLS enabled, with a `service_all` policy on every new table (same pattern as 001).

The column names must match the store row keys used in Tasks 1–5.

- [ ] **Step 1: Write the failing test.** Create a PGlite instance, then run `CREATE SCHEMA auth; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ select 'service_role' $$;`. Apply `001` and then `002`, and expect no error. Then insert a vehicle with a null `approved_by_company_at` and read it back.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL (file missing).
- [ ] **Step 3:** Write the migration.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(db): dealerless delivery schema migration`.

### Task 8: UI shell plus desktop pages — Zavod and Dispecher

**Files:**
- Create:
  - `apps/dealerless/index.html`
  - `apps/dealerless/shared/{dl.css,api.js,ui.js,map.js}`
  - `apps/dealerless/zavod.html`
  - `apps/dealerless/dispecher.html`
  - `demo/smoke.js`

**Interfaces (Produces):**
- **`api.js`:** `api(path, {method, body})`. It sends `X-Demo-User` taken from `?as=` and throws `{status, error, message}` on non-2xx.
- **`ui.js`:**
  - `injectSprite()`: fetches `/kv/sprite.svg.html`;
  - `fmtTime(iso)`: `HH:MM` in `Asia/Tashkent`;
  - `plate(plateStr)`: the `.plate` badge markup from `kv.css`;
  - `poll(fn, ms=2000)`;
  - `toast(text)`;
  - `sidebar(active)`: the brand block with `#k` and «KARVANDOR», per BRAND.md.
- **`map.js`:** `renderMap(el, {points:[{lat,lng,kind:'origin'|'hub'|'shop'|'truck',label}], lines:[[pt,pt,…]]})`. It draws an SVG with an equirectangular projection fitted to the bounds plus a 10% pad, and uses the mockup map styling.
- **`dl.css`:** the page CSS copied from the `<style>` block of `design/v2/dealerless.src.html`.
  - Remove the `.vs .compare` / `.old` "classic model" bits.
  - Add `.phone-stage`, a 390×844 centred frame on a #E9ECEF background, used by the mobile pages.
- **`index.html`:** cards for the 6 roles, each with an `?as=` link: u-zavod, u-disp-sam, the fura driver, the Sanjar user, the Nodira owner and u-admin.

**`zavod.html`** (mockup S1, `preview/6-zavod-jonatma.png`):
- Left side: open orders grouped by region and district, with checkboxes, all checked by default.
- Load bar: kg / 20 t.
- «Jo‘natma yaratish» → `POST /shipments`.
- Once created:
  - a timeline from the real leg data: fura → each transfer point (time, bags), with lastmile cards (district, plate, driver, bags, `assignment_status`) and the end time;
  - a map (origin, hubs, shops, current truck positions);
  - a «Yo‘lga chiqarish» button → `start`.
- When opened, it shows the latest shipment if one exists.

**`dispecher.html`** (S2, `preview/7`):
- Transfer point from `?tp=` (default `tp-sam`).
- Inbound fura card with plate, ETA and a minutes-left countdown.
- Table of lastmile legs: district, plate, driver, capacity bar, bags, `arrive_by`, and a status pill:
  - «Taklif» with «Tasdiqlash» and «Almashtirish» buttons; «Almashtirish» opens a select of candidates;
  - «Tasdiqlandi»;
  - «Mos mashina yo‘q» (Review Focus #3).
- The rule note.
- Handoff status per leg.
- Errors from the API show as a toast with `message`.

- [ ] **Step 1: Write `demo/smoke.js`** (Playwright, run with `node demo/smoke.js`). It starts `createDemoApp` on a free port, opens each page with its `?as=` and fails on any console error or page error. It asserts that this text is present:
  - `index.html`: «Navoiy Un Kombinati»;
  - `zavod.html`: «370 qop»;
  - `dispecher.html`, after a shipment is created via the API in the script: «Samarqand kross-dok» and the plate «01 A 112 BA».
- [ ] **Step 2:** Run `node demo/smoke.js`. Expected: FAIL (pages missing).
- [ ] **Step 3:** Implement the shared files and the two pages.
- [ ] **Step 4:** Run `node demo/smoke.js` → PASS. Screenshot both pages at 1440×900 to the scratchpad and compare them by eye with `preview/6` and `preview/7`: same structure and v2 style, real data.
- [ ] **Step 5:** Commit: `feat(dealerless-ui): shipper and dispatcher pages`.

### Task 9: Mobile pages — fura, kichik mashina, do‘kon, do‘kon qabul, admin reklama

**Files:**
- Create: `apps/dealerless/{fura,kichik,dokon,dokon-qabul,admin-reklama}.html`
- Modify: `demo/smoke.js`

The mobile pages render inside `.phone-stage`. Mockups: `preview/8`–`11`.

- **`fura.html`** (S3):
  - progress in km;
  - the current stop card, listing its handoffs (plate, driver, bags) with a «Topshirdim» button per handoff → `confirmHandoff`, or «✓ Topshirildi»;
  - next stop.

  The mockup's «QR kodni skanerlash» button is shown disabled with the caption «tez kunda» (my call: QR is not in the spec's MVP flow).
- **`kichik.html`** (S4):
  - full map with numbered shop pins and the truck position;
  - the handoff card first: «Fura … dan N qopni oldim» → `confirmHandoff`;
  - then the bottom sheet for the next undelivered stop: shop, bags per product, «Yetkazdim» → `markDelivered`;
  - after that the stop shows «Do‘kon tasdig‘i kutilmoqda» until the shop confirms.
- **`dokon.html`** (S5):
  - search box (static);
  - the ad banner from `shopHome.ads[0]`, labelled «Reklama · ${region} viloyati uchun»; hidden when there are no ads;
  - categories (static);
  - «Yuk yo‘lda · N daqiqada» live card with a mini-map of the truck and shop, plus plate and driver;
  - the order's products.
  - When the delivery is `awaiting_shop`, a «Yukni qabul qilish» button links to `dokon-qabul.html?d=<id>`.
- **`dokon-qabul.html`** (S6):
  - per product: ordered, a received stepper (0..ordered) and a damaged stepper;
  - a hint «N qop kam» when received + damaged < ordered;
  - optional photo (file input → dataURL);
  - a summary;
  - a «${received} qopni qabul qildim» button → `confirmDelivery`. On success it returns to `dokon.html` with a success toast.
  - The steppers clamp so that received + damaged ≤ ordered.
- **`admin-reklama.html`** (desktop, superadmin): a list of ads with region and dates, and a form (title, text, image URL, region multi-select of the seeded regions, dates) → `createAd`.

- [ ] **Step 1: Extend `demo/smoke.js`** to drive the API to the point where each page has data, then assert:
  - `fura.html` contains «150 qop»;
  - `kichik.html` (as Sanjar) contains «Nodira Market»;
  - `dokon.html` (as the Nodira owner) contains «Yuk yo‘lda» and «Samarqand viloyati uchun»;
  - `dokon-qabul.html` contains «25 qop»;
  - `admin-reklama.html` contains «Navoiy uni — yangi hosil»;
  - no console errors.
- [ ] **Step 2:** Run `node demo/smoke.js`. Expected: FAIL.
- [ ] **Step 3:** Implement the five pages.
- [ ] **Step 4:** Run `node demo/smoke.js` → PASS. Screenshot each page and compare it with its preview.
- [ ] **Step 5:** Commit: `feat(dealerless-ui): driver, shop and ads pages`.

### Task 10: Demo video

**Files:**
- Create: `demo/captions.js`, `demo/record.js`
- Modify: `README.md` (a «Demo» section: `cd backend && npm install && npm run demo`, `node demo/record.js`)

**Interfaces:**
- **Consumes:** `createDemoApp`, the pages and the API.
- **Produces:** `demo/out/karvandor-dilersiz-demo.mp4`.

`record.js`:
- Launch Chromium with `recordVideo` at 1440×900 in one context and page.
- Before each step, inject a caption bar: a fixed bottom bar, white card style, the step number «1/10», and a DM Sans 22px caption.
- Hold each step 4–6 s and use real clicks in the UI for the actions a person does.
- Use the API (`/demo/tick`, the other actors' confirms) only for background parts: the Qashqadaryo deliveries and clock jumps.
- At the end, convert the webm to MP4 with `ffmpeg -y -i in.webm -c:v libx264 -pix_fmt yuv420p -movflags +faststart out.mp4`.

Captions (exact, in this order; `captions.js` exports the array):
1. «Do‘konlar Navoiy Un Kombinatiga ilova orqali buyurtma berdi: 14 do‘kon, 370 qop un.» Shows zavod.html (orders).
2. «Zavod bitta jo‘natma yaratadi. Tizim yo‘lni o‘zi tuzadi: fura → Samarqand → Qarshi.» Click «Jo‘natma yaratish»; the timeline appears.
3. «Har bir tuman uchun kichik mashina avtomatik tanlanadi — faqat logistika korxonasi tasdiqlagan mashinalardan.» Shows dispecher.html.
4. «Dispecher tanlovni bir bosishda tasdiqlaydi.» Click the three «Tasdiqlash» buttons; Qarshi legs are confirmed via the API. Then return to zavod and click «Yo‘lga chiqarish».
5. «Fura Samarqandga yetishiga 1 soat qolganda kichik mashina haydovchilariga xabar boradi.» Tick to the alert. kichik.html shows the alert text (latest message from `/demo/state`, rendered as a notice on the page).
6. «Samarqandda fura 150 qopni uchta kichik mashinaga topshiradi va Qarshiga yo‘l oladi.» fura.html: click «Topshirdim» ×3. The lastmile sides are confirmed in kichik.html for Sanjar by a click, and via the API for the others.
7. «Kichik mashina do‘konlarni navbat bilan aylanadi.» kichik.html; tick so the truck moves.
8. «Do‘kon mashina qayerdaligini xaritada ko‘rib turadi. Reklama faqat Samarqand viloyatidagi do‘konlarga chiqadi.» dokon.html as Nodira.
9. «Do‘kon qoplarni sanab qabul qiladi. 1 qop kam kelsa, shuni belgilaydi.» Sanjar «Yetkazdim», then dokon-qabul: oliy −1 → «24 qopni qabul qildim».
10. «Hamma do‘konlar tasdiqlagach, jo‘natma yakunlanadi.» The remaining deliveries go via the API; zavod.html shows «Yakunlandi».

- [ ] **Step 1:** Write `captions.js`. Check: `node -e "const c=require('./demo/captions.js');if(c.length!==10||c.some(t=>/%|diler|klassik|tejash/i.test(t)))process.exit(1)"` exits 0.
- [ ] **Step 2:** Implement `record.js`.
- [ ] **Step 3:** Run `node demo/record.js`. Expected:
  - the MP4 exists;
  - `ffprobe -v error -show_entries format=duration -of csv=p=0 demo/out/karvandor-dilersiz-demo.mp4` prints 50–120 s.
- [ ] **Step 4:** Extract 10 frames with `ffmpeg -i … -vf fps=1/6 /tmp/claude-0/s/717099855059/scratchpad/frames/%02d.png` and check by eye that:
  - the captions are readable and match the steps;
  - there are no error toasts;
  - the logo is right.
- [ ] **Step 5:** Commit `demo/` and `README.md` (the video stays out of git under `demo/out/` and is sent to the user). Commit message: `feat(demo): recorded dealerless walkthrough video`.

---

## Phase 2 (separate plan, not here)

- A Supabase-backed store for the service, replacing the memory store behind the same method names.
- JWT/Telegram auth in place of `X-Demo-User`.
- Telegram notifier and live location via `driver-bot`.
- Mounting the router in `backend/src/index.js`.
- Mini App packaging.
- Applying the G5 guard to the existing `freight_listings` bidding.
- Fixing the generic routes (`vehicles.js` and others), which use the literal `'${route}'` as the table name.
