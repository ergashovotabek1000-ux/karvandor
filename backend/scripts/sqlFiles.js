/** SQL fayllar tartibi: Supabase shim -> migratsiyalar -> demo seed'lar */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../../supabase');
const MIGRATIONS = fs.readdirSync(path.join(ROOT, 'migrations')).filter((f) => f.endsWith('.sql')).sort().map((f) => `migrations/${f}`);
const SEEDS = ['seed/smart_distribution_demo.sql', 'seed/marketplace_demo.sql', 'seed/shipper_demo.sql', 'seed/tracking_demo.sql'];
const SQL_FILES = ['tests/bootstrap.sql', ...MIGRATIONS, ...SEEDS];

module.exports = { ROOT, MIGRATIONS, SEEDS, SQL_FILES };
