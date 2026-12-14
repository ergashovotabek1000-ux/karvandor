/**
 * FAQAT TEST uchun preload (`node -r <bu fayl> scripts/dev-pg-server.js`): haqiqiy Postgres serverisiz
 * dev-pg-server'ning haqiqiy kirish nuqtasini sinash uchun `pg.Pool` ni o'rnatilgan PGlite bazasi bilan almashtiradi.
 * Baza papkasi: TEST_PGLITE_POOL_DIR (berilmasa hech narsa o'zgarmaydi). Production kodida ishlatilmaydi.
 */
const dir = process.env.TEST_PGLITE_POOL_DIR;
if (dir) {
  const pg = require('pg');
  const { openDatabase } = require('../../src/db/localDb');
  pg.Pool = class PglitePool {
    constructor() { this.db = openDatabase({ url: '', dataDir: dir }); }
    async query(sql, params) { return (await this.db).query(sql, params); }
    async end() { return (await this.db).end(); }
  };
}
