/**
 * supabase.rpc() o'rniga to'g'ridan-to'g'ri Postgres (pg) orqali chaqirish.
 * Faqat lokal ishlab chiqish (scripts/dev-pg-server.js) va testlar uchun.
 * Natija shakli supabase.rpc() bilan bir xil: { data, error: { code, message } }.
 */
function pgRpc(pool) {
  return async (fn, args = {}) => {
    if (!/^(sd|mp|drv|core)_[a-z_]+$/.test(fn)) throw new Error(`Noma'lum funksiya: ${fn}`);
    const keys = Object.keys(args);
    if (!keys.every((k) => /^p_[a-z_]+$/.test(k))) throw new Error("Noto'g'ri parametr nomi");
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

module.exports = { pgRpc };
