/**
 * Haqiqiy Postgres'da test bazasi yaratadi: bootstrap + migratsiyalar + demo seed.
 * TEST_DATABASE_URL berilmasa, DB testlari o'tkazib yuboriladi.
 * Masalan: TEST_DATABASE_URL=postgres://postgres@localhost:5432/postgres npm test
 */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { ROOT, SQL_FILES } = require('../../scripts/sqlFiles');
const { pgRpc } = require('../../src/modules/distribution/pgRpc');

async function createTestDatabase() {
  const adminUrl = process.env.TEST_DATABASE_URL;
  if (!adminUrl) return null;
  const admin = new Pool({ connectionString: adminUrl, max: 1 });
  const name = `karvandor_test_${process.pid}_${Date.now()}`;
  await admin.query(`CREATE DATABASE ${name}`);
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString(), max: 10 });
  for (const f of SQL_FILES) {
    await pool.query(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  }
  async function cleanup() {
    await pool.end();
    await admin.query(`DROP DATABASE IF EXISTS ${name}`);
    await admin.end();
  }
  return { pool, cleanup };
}

module.exports = { createTestDatabase, pgRpc };
