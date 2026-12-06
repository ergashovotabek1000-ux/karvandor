/**
 * Smart Distribution DB qatlami.
 *
 * Barcha biznes qoidalari Postgres funksiyalarida (supabase/migrations/004_*).
 * Backend ularni supabase.rpc() orqali chaqiradi. Testlarda shu funksiya
 * to'g'ridan-to'g'ri Postgres'ga ulangan implementatsiya bilan almashtiriladi.
 */
let impl = async (fn, args) => {
  const supabase = require('../../db/supabase');
  return supabase.rpc(fn, args);
};

/** SQLSTATE -> HTTP status */
const CODE_TO_STATUS = { SD400: 400, SD403: 403, SD404: 404, SD409: 409 };

class DistributionError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function call(fn, args) {
  const { data, error } = await impl(fn, args);
  if (error) {
    const status = CODE_TO_STATUS[error.code];
    if (status) throw new DistributionError(status, error.message, error.code);
    const err = new Error(error.message || 'DB xatoligi');
    err.status = 500;
    throw err;
  }
  return data;
}

function setImplementation(fn) { impl = fn; }

module.exports = { call, setImplementation, DistributionError };
