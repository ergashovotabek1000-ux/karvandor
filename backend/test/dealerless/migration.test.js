const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const MIG = path.join(__dirname, '..', '..', '..', 'supabase', 'migrations');

test('001 + 002 migrations apply on Postgres and enforce dealerless rules', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { uuid_ossp } = await import('@electric-sql/pglite/contrib/uuid_ossp');
  const db = new PGlite({ extensions: { uuid_ossp } });
  await db.exec(`CREATE SCHEMA auth; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ select 'service_role' $$;`);
  await db.exec(fs.readFileSync(path.join(MIG, '001_initial_schema.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(MIG, '002_dealerless.sql'), 'utf8'));

  const co = (await db.query(`INSERT INTO companies (name, kind, region) VALUES ('Samarqand Trans Logistik','logistics','Samarqand') RETURNING id`)).rows[0].id;
  const v = await db.query(
    `INSERT INTO vehicles (company_id, plate_number, type, kind, region, capacity_tons, approved_by_company_at) VALUES ($1,'30 B 310 BA','yuk','small','Samarqand',5,NULL) RETURNING approved_by_company_at`, [co]);
  assert.equal(v.rows[0].approved_by_company_at, null);

  await db.query(`INSERT INTO users (telegram_id, full_name, role) VALUES (1, 'Do‘kon egasi', 'shop')`);
  await db.query(`INSERT INTO users (telegram_id, full_name, role) VALUES (2, 'Zavod', 'shipper')`);

  for (const t of ['shops', 'products', 'shop_orders', 'shop_order_items', 'transfer_points', 'shipments', 'legs', 'leg_stops', 'handoffs', 'deliveries', 'ads', 'vehicle_locations']) {
    const r = await db.query(`SELECT relrowsecurity FROM pg_class WHERE relname = $1`, [t]);
    assert.equal(r.rows[0]?.relrowsecurity, true, `${t} has RLS`);
  }
  await assert.rejects(db.query(`INSERT INTO legs (kind) VALUES ('teleport')`));

  // 003: invites + shops.shipper_company_id
  await db.exec(fs.readFileSync(path.join(MIG, '003_dealerless_live.sql'), 'utf8'));
  const inv = await db.query(`SELECT relrowsecurity FROM pg_class WHERE relname = 'invites'`);
  assert.equal(inv.rows[0]?.relrowsecurity, true, 'invites has RLS');
  await db.query(`INSERT INTO invites (code, role, company_id, expires_at) VALUES ('ABC123','driver',$1,now()+interval '7 days')`, [co]);
  await assert.rejects(db.query(`INSERT INTO invites (code, role, company_id, expires_at) VALUES ('ABC123','driver',$1,now())`, [co]), 'duplicate code');
  await assert.rejects(db.query(`INSERT INTO invites (code, role, expires_at) VALUES ('ZZZ999','superadmin',now())`), 'bad role');
  await db.query(`INSERT INTO shops (name, region, district, lat, lng, shipper_company_id) VALUES ('S','Samarqand','Urgut',39.4,67.2,$1)`, [co]);
});

test('004 pins update_updated_at search_path and the trigger still stamps updated_at', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { uuid_ossp } = await import('@electric-sql/pglite/contrib/uuid_ossp');
  const db = new PGlite({ extensions: { uuid_ossp } });
  await db.exec(`CREATE SCHEMA auth; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ select 'service_role' $$;`);
  for (const f of ['001_initial_schema.sql', '002_dealerless.sql', '003_dealerless_live.sql', '004_function_search_path.sql']) {
    await db.exec(fs.readFileSync(path.join(MIG, f), 'utf8'));
  }
  const { rows } = await db.query(`SELECT proconfig FROM pg_proc WHERE proname = 'update_updated_at'`);
  assert.deepEqual(rows[0].proconfig, ['search_path=""']);
  await db.query(`UPDATE companies SET updated_at = now() - interval '1 day', name = name || '' WHERE slug = 'navoiy-trans'`);
  const { rows: [c] } = await db.query(`SELECT updated_at > now() - interval '1 minute' AS fresh FROM companies WHERE slug = 'navoiy-trans'`);
  assert.equal(c.fresh, true);
});

const { bootMigratedDb: bootAll } = require('./live-boot');

const CO = '11111111-0000-0000-0000-000000000001';
const SHIP = '22222222-0000-0000-0000-000000000001';
const LEG = '33333333-0000-0000-0000-000000000001';

test('005 dl_apply writes inserts and updates, typed (jsonb, text[], timestamps)', async () => {
  const db = await bootAll();
  await db.query(`SELECT public.dl_apply($1)`, [JSON.stringify({
    inserts: [
      { table: 'shipments', row: { id: SHIP, shipper_company_id: CO, status: 'planned', totals: { bags: 3, kg: 150 }, created_at: '2026-12-22T08:00:00.000Z' } },
      { table: 'legs', row: { id: LEG, shipment_id: SHIP, kind: 'linehaul', bags: 3, origin: { lat: 40.1, lng: 65.3 } } },
      { table: 'ads', row: { title: 'Un', regions: ['Samarqand', 'Buxoro'], starts_on: '2026-12-01', ends_on: '2026-12-31' } },
    ],
    updates: [{ table: 'legs', id: LEG, patch: { status: 'active', departed_at: '2026-12-22T09:00:00.000Z' } }],
  })]);
  const { rows: [leg] } = await db.query(`SELECT status, origin, departed_at, created_at IS NOT NULL AS has_default FROM legs WHERE id = $1`, [LEG]);
  assert.equal(leg.status, 'active');
  assert.deepEqual(leg.origin, { lat: 40.1, lng: 65.3 });
  assert.equal(new Date(leg.departed_at).toISOString(), '2026-12-22T09:00:00.000Z');
  assert.equal(leg.has_default, true, 'omitted columns keep their defaults');
  const { rows: [ad] } = await db.query(`SELECT regions FROM ads`);
  assert.deepEqual(ad.regions, ['Samarqand', 'Buxoro']);
});

test('005 dl_apply is atomic: a failing second insert leaves nothing written', async () => {
  const db = await bootAll();
  assert.equal((await db.query(`SELECT to_regprocedure('public.dl_apply(jsonb)') IS NOT NULL AS e`)).rows[0].e, true);
  await assert.rejects(db.query(`SELECT public.dl_apply($1)`, [JSON.stringify({
    inserts: [
      { table: 'shipments', row: { id: SHIP, shipper_company_id: CO, status: 'planned' } },
      { table: 'legs', row: { id: LEG, shipment_id: SHIP, kind: 'NOT_A_KIND' } },
    ],
    updates: [],
  })]));
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM shipments`)).rows[0].n, 0);
});

test('005 dl_apply refuses tables outside the dealerless set', async () => {
  const db = await bootAll();
  await assert.rejects(db.query(`SELECT public.dl_apply($1)`, [JSON.stringify({ inserts: [{ table: 'documents', row: { owner_type: 'driver', owner_id: CO, doc_type: 'x' } }], updates: [] })]), /not allowed/);
});

test('005 dl_apply is executable by service_role only', async () => {
  const db = await bootAll();
  const { rows } = await db.query(`SELECT r AS role, has_function_privilege(r, 'public.dl_apply(jsonb)', 'EXECUTE') AS ok FROM unnest(ARRAY['anon','authenticated','service_role']) r`);
  assert.deepEqual(Object.fromEntries(rows.map(x => [x.role, x.ok])), { anon: false, authenticated: false, service_role: true });
});
