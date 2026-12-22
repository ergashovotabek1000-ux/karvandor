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
