/**
 * Haqiqiy Postgres'da test bazasi yaratadi: bootstrap + migratsiyalar + demo seed.
 * TEST_DATABASE_URL berilmasa, DB testlari o'tkazib yuboriladi.
 * Masalan: TEST_DATABASE_URL=postgres://postgres@localhost:5432/postgres npm test
 */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const ROOT = path.join(__dirname, '../../../supabase');
const FILES = [
  'tests/bootstrap.sql',
  ...fs.readdirSync(path.join(ROOT, 'migrations')).filter((f) => f.endsWith('.sql')).sort().map((f) => `migrations/${f}`),
  'seed/smart_distribution_demo.sql',
];

async function createTestDatabase() {
  const adminUrl = process.env.TEST_DATABASE_URL;
  if (!adminUrl) return null;
  const admin = new Pool({ connectionString: adminUrl, max: 1 });
  const name = `karvandor_test_${process.pid}_${Date.now()}`;
  await admin.query(`CREATE DATABASE ${name}`);
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString(), max: 10 });
  for (const f of FILES) {
    await pool.query(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  }
  async function cleanup() {
    await pool.end();
    await admin.query(`DROP DATABASE IF EXISTS ${name}`);
    await admin.end();
  }
  return { pool, cleanup };
}

/** supabase.rpc() bilan bir xil shartnoma: { data, error: { code, message } } */
function pgRpc(pool) {
  return async (fn, args = {}) => {
    if (!/^sd_[a-z_]+$/.test(fn)) throw new Error(`Noma'lum funksiya: ${fn}`);
    const keys = Object.keys(args);
    const sql = `SELECT ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) AS r`;
    const values = keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
    try {
      const { rows } = await pool.query(sql, values);
      return { data: rows[0].r, error: null };
    } catch (e) {
      return { data: null, error: { code: e.code, message: e.message } };
    }
  };
}

module.exports = { createTestDatabase, pgRpc };
