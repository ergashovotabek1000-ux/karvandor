# Dilersiz yetkazish — 2-bosqich Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run the dealerless delivery workflow on the real Supabase database, with Telegram-verified login, invites, approvals, a real-time alert scheduler and four bots, while the in-memory demo keeps working unchanged.

**Architecture:**
- A per-request *unit of work* loads every dealerless table through a DB adapter into the existing memory store.
- The unchanged synchronous service runs on that store.
- Only the inserted and updated rows are written back.
- A process-wide lock serializes requests.
- There are two adapters: Supabase (supabase-js, production) and PGlite (tests). A row mapper translates the service's field names to the existing table columns.

**Tech Stack:** Node 22, Express 4, `node:test`, `@supabase/supabase-js` (existing), `jsonwebtoken` (existing), `grammy` (bots, existing), `@electric-sql/pglite` (devDependency, tests), Supabase MCP for applying migrations.

**Spec:** `docs/superpowers/specs/2026-12-22-dilersiz-2-bosqich-design.md` (phase 1: `docs/superpowers/specs/2026-12-07-dilersiz-yetkazish-design.md`).

## Global Constraints

- **Tests and runtime:**
  - The existing 58 tests and `node demo/smoke.js` keep passing.
  - `npm run demo` and `node demo/record.js` behave exactly as before (memory store, simulated clock, `?as=` / `X-Demo-User`).
  - No new runtime dependencies; no frontend build step.
- **Supabase project `exfyyzapaxpdnainamax`, schema `public`:**
  - Never touch the `biznesbop_backup` schema.
  - RLS stays enabled on every table.
  - Only the service key (backend) reads and writes; the anon key gets no policies.
- **Auth:**
  - Telegram initData is always HMAC-verified and rejected if `auth_date` is older than 24 h.
  - The bypass exists only when `DEMO_AUTH=1`.
  - The server refuses to start when `DEMO_AUTH=1` and `DL_STORE=supabase` are both set.
  - JWT lifetime is 24 h, signed with `JWT_SECRET`.
- **G5:**
  - A driver or vehicle whose `approved_by_company_at` is null is never proposed, assigned or confirmed.
  - A driver who joins by invite starts unapproved.
- **G2:** an actor only reads and writes rows of their own company, or their own shop.
- **Alerts:**
  - The alert fires once per leg when linehaul ETA − now ≤ 60 min.
  - `alerted_at` is persisted, so a restart never re-sends it.
- **Text:**
  - UI and bot copy is Uzbek Latin with ‘ (U+2018) in o‘/g‘, as in the existing pages.
  - Alert text is unchanged from phase 1: `Fura ${tp.name}ga taxminan ${m} daqiqada yetadi. Sizga ${bags} qop. ${HH:MM} gacha yetib boring.`
- **Out of scope:** deploy, payment, traffic optimisation, warehouse stock, self-serve ads.
- **Bots:**

  | Bot | Env var | Roles |
  |---|---|---|
  | cargo | `CARGO_BOT_TOKEN` | `shipper` |
  | admin | `ADMIN_BOT_TOKEN` | `dispatcher`, `superadmin` |
  | driver | `DRIVER_BOT_TOKEN` | `driver` |
  | shop | `SHOP_BOT_TOKEN` (new) | `shop` |

## Review Focus

1. **Two requests arriving together** (two drivers confirm the same handoff within a second): both must succeed, and the stored handoff must have both timestamps (the lock serializes; no lost update). Test in Task 3.
2. **The same invite code used twice, or after expiry** → 409 `INVITE_USED` / `INVITE_EXPIRED`, and no second user is created. Test in Task 5.
3. **A Telegram user with no account opens a Mini App without an invite** → 403 `NOT_REGISTERED`, and no user row is created. The exception is `SUPERADMIN_TELEGRAM_ID`, which gets a superadmin row on first login. Test in Task 5.
4. **A write fails halfway through a flush** (the DB rejects the 2nd insert): the request returns 500, the next request reloads from the DB, and memory state never leaks between requests. Test in Task 3.
5. **A driver whose company has no approved vehicle for them** opens the driver page → an empty leg list with the «Dispecher tasdig‘ini kuting» message, not an error. Test in Task 9.

---

### Task 1: Store id generator and change tracking

**Files:**
- Modify: `backend/src/dealerless/store.js`
- Test: `backend/test/dealerless/store-track.test.js`

**Interfaces:**
- Produces: `createStore(seed, { newId?: (table) => string, track?: boolean })`. Without options the behaviour is identical to today.
- Produces: `store.changes(): { inserts: Array<{ table, row }>, updates: Array<{ table, id, patch }> }`.
  - Only when `track` is set.
  - An update to a row inserted in the same unit merges into that insert, not into `updates`.
  - Several updates to one existing row merge into one patch.
  - Rows keep insertion order.

- [ ] **Step 1: Write failing tests**
  - `newId is used for inserts`: `createStore({}, { newId: t => 'X-' + t }).insert('legs', {}).id === 'X-legs'`.
  - `changes merges update into same-unit insert`:
    - insert `legs` `{a:1}`, then update it `{a:2}`;
    - `changes()` deep-equals `{ inserts: [{ table:'legs', row: {id, created_at, a:2} }], updates: [] }`.
  - `changes merges repeated updates of a loaded row`:
    - seed `{legs:[{id:'l1',a:0,b:0}]}`, update `{a:1}` then `{b:2}`;
    - `updates` deep-equals `[{ table:'legs', id:'l1', patch:{a:1,b:2} }]`.
  - `untracked store has no changes()`: `createStore({}).changes === undefined`.
- [ ] **Step 2:** `cd backend && node --test test/dealerless/store-track.test.js`. Expected: 4 failures.
- [ ] **Step 3:** Implement in `store.js`. The `changes()` output must not alias live rows (return clones).
- [ ] **Step 4:** `cd backend && npm test`. Expected: all pass (58 + 4).
- [ ] **Step 5:** Commit `feat(dealerless): store id generator and change tracking`.

### Task 2: Row mapper and migration 003

**Files:**
- Create: `backend/src/dealerless/rowmap.js`
- Create: `supabase/migrations/003_dealerless_live.sql`
- Modify: `backend/test/dealerless/migration.test.js` (also apply 003)
- Test: `backend/test/dealerless/rowmap.test.js`

**Interfaces:**
- Produces: `TABLES: string[]`. These are the 18 table names of `demoSeed()` plus `invites`, in FK-safe insert order:
  - `companies`, `users`, `drivers`, `vehicles`, `products`, `transfer_points`, `shops`, `shop_orders`, `shop_order_items`, `shipments`, `legs`, `leg_stops`, `handoffs`, `deliveries`, `ads`, `vehicle_locations`, `notifications`, `invites`.
  - Note: `drivers.vehicle_id` ↔ `vehicles.driver_id` is circular. Insert `drivers` without `vehicle_id`, then set it in the update pass (see Task 3).
- Produces: `toDb(table, row) => object` and `fromDb(table, row) => object`.
  - **vehicles:**
    - `plate` ↔ `plate_number`;
    - `capacity_t` ↔ `capacity_tons` (Number);
    - `type` is written as `kind === 'fura' ? 'fura' : 'yuk'` and dropped on read.
  - **notifications:**
    - `user_id` ↔ `target_user_id`;
    - `text` ↔ `body`;
    - `at` ↔ `created_at`;
    - on write add `type: 'dl_alert'` and `title: 'Fura yaqinlashmoqda'`;
    - `leg_id` stays as is.
  - **fromDb, every table:**
    - `Date` → ISO string;
    - NUMERIC strings → Number for `kg`, `capacity_tons`, `weight_kg`, `rating`;
    - `DATE` columns (`ads.starts_on/ends_on`) → `YYYY-MM-DD`.
  - **toDb, every table:** keys whose value is `undefined` are dropped.

- [ ] **Step 1: Write failing tests** in `rowmap.test.js`:
  - `vehicle round-trip`: `fromDb('vehicles', toDb('vehicles', v))` deep-equals `v` for `v = {id:'a', kind:'small', plate:'01 A 112 BA', capacity_t:3, status:'available'}`. Also `toDb(...).type === 'yuk'` and `toDb(...).plate_number === '01 A 112 BA'`.
  - `notification mapping`: `toDb('notifications', {user_id:'u', text:'t', at:'2026-12-08T03:00:00.000Z', leg_id:'l'})` deep-equals `{target_user_id:'u', body:'t', created_at:'2026-12-08T03:00:00.000Z', leg_id:'l', type:'dl_alert', title:'Fura yaqinlashmoqda'}`. `fromDb` maps it back without `type`/`title`.
  - `fromDb normalizes`:
    - `fromDb('legs', {kg:'150.00', start_at:new Date('2026-12-08T03:00:00Z')})` deep-equals `{kg:150, start_at:'2026-12-08T03:00:00.000Z'}`;
    - `fromDb('ads', {starts_on: new Date('2026-12-01T00:00:00Z')}).starts_on === '2026-12-01'`.
- [ ] **Step 2:** Run → 3 failures. Implement `rowmap.js`. Run → pass.
- [ ] **Step 3: Migration test (failing first).** Extend `migration.test.js` to also apply `003_dealerless_live.sql` and assert:
  - `invites` exists with RLS;
  - `INSERT INTO invites (code, role, company_id, expires_at) VALUES ('ABC123','driver',co,now()+interval '7 days')` succeeds;
  - a duplicate `code` is rejected;
  - `role` outside `('driver','dispatcher','shipper','shop')` is rejected.

  Run → fails (no file).
- [ ] **Step 4:** Write `003_dealerless_live.sql`:
  - `invites`: `id uuid pk default uuid_generate_v4()`, `code text unique not null`, `role text not null check (role in (...))`, `company_id uuid references companies`, `shipper_company_id uuid references companies` (shop invites: which zavod), `shop jsonb` (prefilled shop name/region/district/lat/lng for shop invites), `created_by uuid references users`, `expires_at timestamptz not null`, `used_at timestamptz`, `used_by uuid references users`, `created_at timestamptz default now()`;
  - `shops.shipper_company_id uuid references companies` (the zavod the shop orders from; see Task 6);
  - RLS enabled, plus the `service_all` policy like 002;
  - `users.telegram_id` stays NOT NULL (real users always have one).

  Any extra column the Task 3 flow test reveals as missing is added here, in Task 3, with a ledger ruling.
- [ ] **Step 5:** `cd backend && npm test`. Expected: all pass. Commit `feat(dealerless): row mapper and migration 003 (invites)`.

### Task 3: Unit-of-work runner and the PGlite adapter

**Files:**
- Create: `backend/src/dealerless/live.js`
- Create: `backend/test/dealerless/pglite-adapter.js` (test helper, not shipped)
- Create: `backend/test/dealerless/uuid-seed.js` (test helper)
- Test: `backend/test/dealerless/live-flow.test.js`

**Interfaces:**
- Consumes: `createStore(seed, {newId, track})` (Task 1); `TABLES`, `toDb`, `fromDb` (Task 2); `createDealerlessService` (phase 1).
- Produces: adapter contract `{ loadAll(): Promise<Record<table, row[]>>, apply(changes): Promise<void> }`. Rows are in DB shape; `apply` receives DB-shaped changes.
- Produces: `createRunner({ adapter, clock, notifier }) => { run(fn: (service, store) => any): Promise<any> }`.
  - `run`:
    1. takes the lock (a promise chain);
    2. calls `loadAll()`, maps with `fromDb`, and builds `createStore(rows, { newId: () => crypto.randomUUID(), track: true })`;
    3. creates a service and calls `fn`;
    4. maps `changes()` with `toDb` and calls `adapter.apply`;
    5. returns `fn`'s result (or rethrows its error).
  - It never writes when `fn` throws.
  - Notifier messages are buffered and only sent after `apply` succeeds.
- Produces (test helper): `createPgliteAdapter(db)`.
  - `apply` runs in one transaction: inserts in `TABLES` order, with `drivers.vehicle_id` deferred into the update pass; then updates `UPDATE … SET … WHERE id=$1`. JSON columns are passed as JSON.
- Produces (test helper): `uuidSeed(seed) => seed`. Every string id in the seed, and every field value equal to one of those ids, is replaced by a deterministic UUID (sha1 of the id, formatted 8-4-4-4-12). Users get `telegram_id: 1000 + index`. It also returns `ids: Record<oldId, uuid>`.

- [ ] **Step 1: Write failing tests** in `live-flow.test.js`. Each test boots PGlite with 001+002+003 and inserts `uuidSeed(demoSeed())` through `adapter.apply({inserts: …})`.
  - `full flow persists through the runner`: with `clock = createClock(DEMO_START)`, replay the phase-1 `started()` + handoff + delivery path of `service-run.test.js` through `runner.run(...)`, one call per action. Then a fresh `loadAll()` shows:
    - shipment `status:'completed'` once every delivery is confirmed;
    - Nodira delivery `status:'accepted'`;
    - every lastmile leg `alerted_at` not null.
  - `alert is not re-sent after restart`:
    - tick until the 3 alerts are sent;
    - create a **new** runner on the same db and tick 5 more minutes;
    - the notifier received exactly 3 messages in total.
  - `concurrent handoff confirmations both land` (Review Focus 1): `Promise.all` of the fura's and Sanjar's `confirmHandoff` via two `run` calls; reloaded handoff has both timestamps.
  - `failed flush writes nothing and next run reloads` (Review Focus 4):
    - wrap the adapter so `apply` throws on its first call;
    - `run(createShipment)` rejects and the DB has 0 shipments;
    - the next `run(createShipment)` succeeds and the DB has 1.
  - `notifier is not called when flush fails`: same wrapper as above with a tick that alerts → 0 messages.
- [ ] **Step 2:** `node --test test/dealerless/live-flow.test.js`. Expected: failures (module missing).
- [ ] **Step 3:** Implement `live.js`, `pglite-adapter.js` and `uuid-seed.js`. When the flow test fails on a missing or mismatched column, add it to `003_dealerless_live.sql` and ledger a ruling. Never rename existing columns.
- [ ] **Step 4:** `cd backend && npm test`. Expected: all pass.
- [ ] **Step 5:** Commit `feat(dealerless): unit-of-work runner over a DB adapter`.

### Task 4: Supabase adapter

**Files:**
- Create: `backend/src/dealerless/supabase-adapter.js`
- Test: `backend/test/dealerless/supabase-adapter.test.js`

**Interfaces:**
- Consumes: `TABLES` (Task 2); the adapter contract (Task 3).
- Produces: `createSupabaseAdapter(client)`.
  - `loadAll` = `client.from(t).select('*')` for every table in `TABLES`, in parallel; any `error` throws.
  - `apply`:
    - inserts grouped per table in `TABLES` order via `.insert(rows)`;
    - then each update via `.update(patch).eq('id', id)`;
    - the first `error` throws.
  - The client is injected; `backend/src/db/supabase.js` stays the production source.

- [ ] **Step 1: Write failing tests.** Use a fake client that records `{table, op, args}` and returns `{data, error}`:
  - `loadAll reads every table`: called tables equal `TABLES`, and the result maps each to the fake rows.
  - `apply orders inserts by TABLES then updates`: for changes with inserts `[legs, shipments]` and one update `shop_orders`, the recorded ops are `shipments.insert`, `legs.insert`, `shop_orders.update(eq id)`.
  - `apply throws on the first error and stops`: the fake returns `{error:{message:'x'}}` on `shipments.insert` → rejects, and no `legs` op is recorded.
- [ ] **Step 2:** Run → 3 failures. Implement. Run → pass.
- [ ] **Step 3:** Commit `feat(dealerless): Supabase adapter`.

### Task 5: Telegram login, invites and driver approval

**Files:**
- Create: `backend/src/dealerless/tgauth.js`
- Modify: `backend/src/dealerless/service.js` (add `loginTelegram`, `createInvite`, `redeemInvite`, `registerVehicle`, `approveDriver`, `createCompany`, `createTransferPoint`)
- Modify: `backend/src/middleware/auth.js` (dev bypass only when `DEMO_AUTH=1`)
- Test: `backend/test/dealerless/tgauth.test.js`, `backend/test/dealerless/invites.test.js`

**Interfaces:**
- Produces, in `tgauth.js`:
  - `verifyInitData(initData: string, botToken: string, nowSec: number) => { ok: true, user, startParam } | { ok: false, reason: 'BAD_HASH'|'EXPIRED'|'NO_USER' }`. HMAC as in `middleware/auth.js`; compare with `crypto.timingSafeEqual`; reject `auth_date` older than 86400 s.
  - `signToken(user, secret) => string`, with payload `{ sub: user.id, role, company_id }` and `expiresIn: '24h'`.
  - `readToken(header, secret) => { sub, role, company_id } | null`.
- Produces, service functions (synchronous, store-based like the rest):
  - `loginTelegram(tg: {id, first_name, last_name, username}, { inviteCode, superadminTelegramId }) => user`:
    - finds the user by `telegram_id`;
    - otherwise redeems `inviteCode`;
    - otherwise creates a `superadmin` row if `String(tg.id) === superadminTelegramId`;
    - otherwise throws 403 `NOT_REGISTERED`.
  - `createInvite(actor, { role, shop?, company_id? }) => { code, expires_at }`:
    - a dispatcher may create `driver` and `dispatcher` invites for their own company;
    - a shipper may create `shop` invites, with `shop: {name, region, district, lat, lng, phone}` required;
    - a superadmin may create `dispatcher` and `shipper` invites with an explicit `company_id`;
    - the code is 8 chars `[A-Z0-9]`; it expires in 7 days.
  - `redeemInvite(tg, code) => user`:
    - unknown code → 404 `INVITE_NOT_FOUND`; used → 409 `INVITE_USED`; expired → 409 `INVITE_EXPIRED`;
    - **driver:** creates the user and a `drivers` row with `approved_by_company_at: null`; the vehicle is added by `registerVehicle`;
    - **shop:** creates the user and a `shops` row from `invite.shop` with `owner_user_id` and `shipper_company_id` from the invite;
    - **dispatcher/shipper:** creates the user with the invite's company;
    - sets `used_at` and `used_by`.
  - `registerVehicle(actor, { plate, kind, capacity_t, region }) => vehicle`:
    - driver only, once;
    - links `drivers.vehicle_id` and `vehicles.driver_id`;
    - `approved_by_company_at: null`, `status: 'available'`.
  - `approveDriver(actor, driverId) => driver`:
    - dispatcher of the same company only;
    - sets `approved_by_company_at` on both the driver and its vehicle to `clock.iso()`;
    - a driver with no vehicle → 409 `NO_VEHICLE`.
  - `createCompany(actor, { name, kind, region, lat, lng })` and `createTransferPoint(actor, { name, region, lat, lng })`: superadmin only.

- [ ] **Step 1: Write failing tests:**
  - `tgauth.test.js`:
    - `valid initData verifies`: build initData with a known token via the same HMAC; check `ok:true`, `user.id`, and `startParam` taken from `start_param`;
    - `tampered hash → BAD_HASH`;
    - `auth_date 2 days old → EXPIRED`;
    - `token round-trip`;
    - `readToken rejects a token signed with another secret`.
  - `invites.test.js` (memory store from `demoSeed()`):
    - `dispatcher invite → driver joins unapproved and is not proposable`. Redeem the code, `registerVehicle` with kind `small` and 5 t in Samarqand, then `createShipment` for all orders → the new vehicle id is in no leg.
    - `approveDriver makes the vehicle proposable`. After approval, mark `veh-sanjar` `maintenance` and create the shipment → the new vehicle is proposed for the Samarqand sh. leg.
    - `code reuse → INVITE_USED; expired → INVITE_EXPIRED; no user created` (Review Focus 2). Count users before and after.
    - `unknown Telegram user without invite → NOT_REGISTERED, no user row` (Review Focus 3).
    - `superadmin telegram id gets a superadmin row on first login`.
    - `shipper creates a shop invite; redeeming creates the shop with owner`.
    - `dispatcher cannot approve another company's driver → 403`.
- [ ] **Step 2:** Run both files → failures. Implement. Run → pass.
- [ ] **Step 3:** In `middleware/auth.js`, replace `process.env.NODE_ENV !== 'production'` in the bypass condition with `process.env.DEMO_AUTH === '1'`. Add a test in `tgauth.test.js`, `legacy telegramAuth rejects bad initData without DEMO_AUTH`:
  - stub `../db/supabase` via `require.cache` before requiring the middleware;
  - expect status 401 for a bad hash with `NODE_ENV` unset.

  Watch it fail before the change.
- [ ] **Step 4:** `npm test` → all pass. Commit `feat(dealerless): Telegram login, invites, driver approval; close dev auth bypass`.

### Task 6: Phase-1 deferred minors

**Files:**
- Modify: `backend/src/dealerless/service.js`, `backend/src/dealerless/router.js`
- Test: `backend/test/dealerless/minors.test.js`

**Interfaces:**
- Produces: `getShipment(id, actor?)`:
  - when `actor` is given, it must be the shipper of that shipment, or a dispatcher whose company owns a leg vehicle of it, or a superadmin; otherwise 403 `FORBIDDEN`;
  - the router passes the actor.
- Produces: `startShipment` returns `warnings: ['UNASSIGNED_LASTMILE']` when any lastmile leg has no vehicle, and sets `shipments.depart_at` to `clock.iso()`.
- Produces: `confirmHandoff` → 409 `NOT_ARRIVED` unless `vehiclePosition(linehaul).atStopSeq === stop.seq` or `clock.now() >= stop.eta − 15 min`.
- Produces: `driverLegs` `notifications` are filtered by `n.leg_id === leg.id`.
- Produces: every service function that returns a row after `store.update` returns the value of `store.get(table, id)` read after the update.
- Produces (spec goal «do'kon buyurtma beradi», missing in phase 1): `createShopOrder(actor, { items: [{ product_id, qty }] }) => order`.
  - Shop role only.
  - `shipper_company_id` comes from the shop's invite (stored as `shops.shipper_company_id`, a column 003 adds).
  - Every `product_id` must belong to that company, otherwise 400 `BAD_PRODUCT`.
  - `qty` must be an integer ≥ 1, otherwise 400 `BAD_QTY`.
  - Creates `shop_orders` (`status:'open'`) plus `shop_order_items`.
  - Route `POST /shop-orders/mine`; `GET /products` lists the shop's zavod products.

- [ ] **Step 1: Write failing tests** for the deferred minors listed in the spec, plus shop ordering:
  - `shop places an order that the zavod then sees as open`, and `foreign product → BAD_PRODUCT`;
  - shop actor `getShipment` → 403;
  - `startShipment` with an unassigned lastmile leg → `warnings` includes `UNASSIGNED_LASTMILE`, and `depart_at` equals now;
  - handoff confirmed at start time → `NOT_ARRIVED`;
  - a notification from an earlier leg is not in the new leg's `notifications`.

  The "re-read after update" item is covered by Task 3's flow test passing on PGlite.
- [ ] **Step 2:** Run → failures. Implement. Existing tests that confirm handoffs before arrival (`review-fixes.test.js`, `service-run.test.js` helpers) tick the clock to the stop first. Adjust a test's setup only, never its assertions, and ledger each adjustment. Update `demo/record.js` only if its flow breaks. Run `npm test` and `node demo/smoke.js` → pass.
- [ ] **Step 3:** Commit `fix(dealerless): phase-1 deferred minors`.

### Task 7: Telegram notifier and scheduler

**Files:**
- Create: `backend/src/dealerless/notify.js`
- Modify: `backend/src/dealerless/service.js` (alert message also carries `telegram_id` of the driver user)
- Test: `backend/test/dealerless/notify.test.js`

**Interfaces:**
- Produces: `createTelegramNotifier({ token, fetch, miniAppUrl }) => { send(msg) }`.
  - It POSTs `https://api.telegram.org/bot${token}/sendMessage` with `{ chat_id: msg.telegram_id, text: msg.text, reply_markup: { inline_keyboard: [[{ text: 'Reysni ochish', web_app: { url: `${miniAppUrl}/dl/kichik.html` } }]] } }`.
  - Messages without `telegram_id` are skipped.
  - A non-ok response is logged, never thrown.
- Produces: `startScheduler({ runner, intervalMs = 60000, setInterval = global.setInterval }) => { stop() }`. Each interval calls `runner.run(s => s.tick(0))`; errors are logged and the next interval still runs.

- [ ] **Step 1: Write failing tests:**
  - `notifier posts sendMessage with web_app button`: assert the fake fetch URL and the body JSON as above.
  - `notifier skips messages without telegram_id`.
  - `scheduler ticks through the runner and survives an error`:
    - fake `setInterval` captures the callback;
    - the first run rejects, the second resolves;
    - `run` was called twice and no unhandled rejection occurred.
  - `alert message includes telegram_id`: memory service with a seed user given `telegram_id: 777` → the alert message has `telegram_id: 777`.
- [ ] **Step 2:** Run → failures. Implement. Run → pass. Commit `feat(dealerless): Telegram notifier and alert scheduler`.

### Task 8: Live app wiring

**Files:**
- Create: `backend/src/dealerless/app.js`
- Modify: `backend/src/dealerless/router.js` (async handlers through a `withService` function; auth routes)
- Modify: `backend/src/demo.js` (pass `withService: fn => fn(service, service.store)`)
- Modify: `backend/src/index.js` (mount the live dealerless app when `DL_STORE=supabase`)
- Test: `backend/test/dealerless/live-http.test.js`

**Interfaces:**
- Consumes: `createRunner` (Task 3), `createSupabaseAdapter` (Task 4), `tgauth` and the Task 5 service functions, `createTelegramNotifier` and `startScheduler` (Task 7).
- Produces: `createDealerlessRouter({ withService, resolveActor, demo, auth })`.
  - `withService(fn) => Promise`; handlers `await` it.
  - `resolveActor(req, store) => user|null` runs inside `withService`.
  - `auth: { botTokens: Record<botType, token>, jwtSecret, superadminTelegramId, nowSec? }` adds `POST /auth/telegram { initData, botType, inviteCode? }` → `{ token, user }`.
  - The demo passes no `auth`, and the router keeps its current routes.
- Produces: new routes:
  - `POST /invites` → `createInvite`;
  - `POST /vehicles` → `registerVehicle`;
  - `POST /drivers/:id/approve` → `approveDriver`;
  - `POST /companies` → `createCompany`;
  - `POST /transfer-points` → `createTransferPoint`.
  - `GET /me` adds `bots: { driver, shop }`, the usernames from `DRIVER_BOT_USERNAME` and `SHOP_BOT_USERNAME`.
- Produces: `createLiveApp({ adapter, env, fetch }) => { app, scheduler }`.
  - It throws `Error('DEMO_AUTH and DL_STORE=supabase cannot be combined')` when both env vars are set.
  - `resolveActor` reads `Authorization: Bearer` via `readToken` and loads the user from the store.
  - It serves `apps/dealerless` at `/dl` and `design/v2` at `/kv`.
- `index.js` mounts `createLiveApp({ adapter: createSupabaseAdapter(require('./db/supabase')) })` only when `DL_STORE=supabase`.

- [ ] **Step 1: Write failing tests** in `live-http.test.js`. Use the PGlite adapter with the uuid seed, a fake `fetch` for Telegram, and initData built with test bot tokens:
  - `login with an unknown Telegram user → 403 NOT_REGISTERED`;
  - `invite → login → registerVehicle → dispatcher approves → GET /driver/legs is [] with 200` (Review Focus 5, backend half);
  - `request without token → 401`; `dispatcher token for another company's leg → 403`;
  - `createLiveApp refuses DEMO_AUTH with DL_STORE=supabase`.
- [ ] **Step 2:** Run → failures. Implement. Run `npm test` (the existing http test proves the demo router still works) and `node demo/smoke.js` → pass.
- [ ] **Step 3:** Commit `feat(dealerless): live app with Telegram auth over the runner`.

### Task 9: Mini App frontend in Telegram

**Files:**
- Modify: `apps/dealerless/shared/api.js`, `apps/dealerless/shared/ui.js`, `apps/dealerless/index.html`, `apps/dealerless/kichik.html`, `apps/dealerless/fura.html`, `apps/dealerless/dispecher.html`, `apps/dealerless/zavod.html`
- Create: `apps/dealerless/royxat.html` (driver vehicle form, after the invite)
- Test: extend `demo/smoke.js` with a "live mode" section

**Interfaces:**
- `api.js`:
  - In Telegram (`window.Telegram?.WebApp?.initData` non-empty) with no `?as=`, it POSTs `/api/dl/auth/telegram { initData, botType, inviteCode }` once per session and keeps the token in `sessionStorage['kvToken']`.
    - `botType` comes from `?bot=` (each bot's button url carries it, Task 10).
    - `inviteCode` = `start_param` from initData, else `?startapp=`.
  - Requests send `Authorization: Bearer <token>`.
  - `?as=` demo mode is unchanged.
  - `asLink` keeps `?as=` only in demo mode, and `?bot=` in live mode.
- `index.html`:
  - in live mode, calls `/me` and redirects by role: shipper → `zavod.html`, dispatcher → `dispecher.html?tp=<transfer point of the company's region>`, superadmin → `admin-reklama.html`, shop → `dokon.html`;
  - a driver goes to `royxat.html` if they have no vehicle, else to `fura.html` or `kichik.html` by `vehicle.kind`;
  - 403 `NOT_REGISTERED` shows «Taklif havolasi orqali kiring».
- `ui.js`: the phone clock uses `demoNow()` only in demo mode, else `new Date()`.
- `kichik.html` and `fura.html`:
  - in live mode, report location every 60 s while open: `Telegram.WebApp.LocationManager` if available, else `navigator.geolocation` → `POST /locations`;
  - an empty leg list shows «Dispecher tasdig‘ini kuting».
- `dispecher.html`:
  - each «Tasdiq kutayotgan haydovchilar» item gets a «Tasdiqlash» button → `POST /drivers/:id/approve`;
  - an «Haydovchi taklif qilish» button → `POST /invites {role:'driver'}`, and the result shows a `https://t.me/${me.bots.driver}?start=${code}` link.
- `zavod.html`: a «Do‘kon qo‘shish» form (name, district, region, lat, lng, phone) → `POST /invites {role:'shop', shop}`, with a link built from `me.bots.shop`.
- `dokon.html`: a «Buyurtma berish» sheet lists `GET /products` with a qty stepper → `POST /shop-orders/mine`.
- `admin-reklama.html`: a «Korxonalar» section with three forms:
  - create a company → `POST /companies`;
  - add a transfer point → `POST /transfer-points`;
  - invite a dispatcher or shipper for a chosen company → `POST /invites`, with the resulting `t.me` link (admin or cargo bot username from `me.bots`, extended with `admin` and `cargo`).

- [ ] **Step 1: Write the failing smoke checks** in `demo/smoke.js`:
  - boot `createLiveApp` with the PGlite adapter;
  - inject a fake `window.Telegram.WebApp` via `addInitScript`, with initData signed with the test token for the seeded dispatcher's telegram_id;
  - open `/dl/index.html?bot=admin`;
  - assert a redirect to `dispecher.html`, the visible text «Tasdiq kutayotgan haydovchilar», and no `?as=` in any link;
  - open `kichik.html?bot=driver` as a newly invited and approved driver with no leg → «Dispecher tasdig‘ini kuting» (Review Focus 5).

  Run → fails.
- [ ] **Step 2:** Implement. Run `node demo/smoke.js` → `SMOKE OK` (demo and live sections). Run `node demo/record.js` → `no page errors`.
- [ ] **Step 3:** Commit `feat(dealerless-ui): Telegram login, role routing, approvals and invites`.

### Task 10: Bots, migrations applied and env docs

**Files:**
- Create: `bots/shop-bot/package.json`, `bots/shop-bot/src/index.js`
- Create: `bots/shared/start.js`
- Modify: `bots/cargo-bot/src/index.js`, `bots/admin-bot/src/index.js`, `bots/driver-bot/src/index.js`
- Modify: `.env.example`, `SETUP.md`, `README.md`
- Test: `bots/shared/start.test.js` (run with `node --test bots/shared/start.test.js`)

**Interfaces:**
- Produces: `startUrl(match: string, appUrl: string, botType: 'cargo'|'admin'|'driver'|'shop') => string`. It returns `${appUrl}/dl/index.html?bot=${botType}`, with `&startapp=${code}` appended when `match` matches `/^[A-Z0-9]{8}$/`. Each bot's `/start` replies with a `webApp` button to that url. Existing bot buttons for their old Mini Apps stay.
- Shop bot copy, verbatim: `👋 Salom, ${firstName}!\n\n🏪 <b>Karvandor Do‘kon</b>\n\nBuyurtma bering, mashinani xaritada kuzating va yukni qabul qiling.` Button: `🏪 Ilovani ochish`.
- `.env.example` adds `SHOP_BOT_TOKEN`, `DRIVER_BOT_USERNAME`, `SHOP_BOT_USERNAME`, `DEALERLESS_APP_URL`, `DL_STORE=supabase`, `DEMO_AUTH=` (with the comment «faqat mahalliy demo»).

- [ ] **Step 1: Write failing tests:**
  - `code adds startapp`: `startUrl('AB12CD34', 'https://x', 'shop') === 'https://x/dl/index.html?bot=shop&startapp=AB12CD34'`;
  - `non-code is ignored`: `startUrl('hello', 'https://x', 'driver') === 'https://x/dl/index.html?bot=driver'`.

  Run → fails. Implement and wire it into all four bots (the dealerless button labels: cargo `🏭 Jo‘natmalar`, admin `🧭 Dispecher`, driver `🚚 Reyslar`). Run → pass.
- [ ] **Step 2: Apply migrations** to Supabase project `exfyyzapaxpdnainamax` with the Supabase MCP `apply_migration`, in order: `001_initial_schema`, `002_dealerless`, `003_dealerless_live` (the file contents verbatim).
  - Verify with `list_tables` (public): the 001 and 002 tables plus `invites` are present, all with `rls_enabled: true`.
  - Verify with `list_tables` (`biznesbop_backup`): still 9 tables.
  - Run `get_advisors` (security) and fix any finding on the new tables in a `004_*` migration, test-first in `migration.test.js`.
- [ ] **Step 3:** Update `SETUP.md` with a «Dilersiz yetkazish — haqiqiy rejim» section:
  - the env vars;
  - opening the shop bot in @BotFather;
  - `DL_STORE=supabase npm start`;
  - the first superadmin login;
  - creating the zavod, logistics company and transfer points, and inviting dispatchers.

  Add a line to the README «Demo» section that the demo stays offline.
- [ ] **Step 4:** Run `cd backend && npm test`, `node --test bots/shared/start.test.js` and `node demo/smoke.js` → all pass. Commit `feat(bots): shop bot and invite deep links; apply migrations; setup docs`.
