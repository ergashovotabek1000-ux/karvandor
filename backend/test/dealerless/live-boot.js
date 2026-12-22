// Test helper: a fresh PGlite database with migrations 001–003 and the demo
// seed (UUID ids, telegram_id 1000 + index). Used by demo/smoke.js live mode.
const fs = require('fs');
const path = require('path');
const { demoSeed } = require('../../src/dealerless/seed');
const { TABLES, toDb } = require('../../src/dealerless/rowmap');
const { createPgliteAdapter } = require('./pglite-adapter');
const { uuidSeed } = require('./uuid-seed');

const MIG = path.join(__dirname, '..', '..', '..', 'supabase', 'migrations');

async function bootLiveDb() {
  const { PGlite } = await import('@electric-sql/pglite');
  const { uuid_ossp } = await import('@electric-sql/pglite/contrib/uuid_ossp');
  const db = new PGlite({ extensions: { uuid_ossp } });
  await db.exec(`CREATE SCHEMA auth; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ select 'service_role' $$;`);
  for (const f of ['001_initial_schema.sql', '002_dealerless.sql', '003_dealerless_live.sql']) await db.exec(fs.readFileSync(path.join(MIG, f), 'utf8'));
  const { seed, ids } = uuidSeed(demoSeed());
  const adapter = createPgliteAdapter(db);
  await adapter.apply({ inserts: TABLES.flatMap(t => (seed[t] || []).map(row => ({ table: t, row: toDb(t, row) }))), updates: [] });
  return { db, adapter, seed, ids, telegramIdOf: key => seed.users.find(u => u.id === ids[key]).telegram_id };
}

module.exports = { bootLiveDb };
