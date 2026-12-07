/** Lokal Postgres uchun SQL fayllar tartibi: Supabase shim -> migratsiyalar -> demo seed */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../../supabase');
const SQL_FILES = [
  'tests/bootstrap.sql',
  ...fs.readdirSync(path.join(ROOT, 'migrations')).filter((f) => f.endsWith('.sql')).sort().map((f) => `migrations/${f}`),
  'seed/smart_distribution_demo.sql',
];

module.exports = { ROOT, SQL_FILES };
