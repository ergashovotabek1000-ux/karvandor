/**
 * Testlar uchun soxta Supabase klienti.
 * Har bir query zanjirini (from/select/eq/...) yozib oladi va
 * oldindan berilgan natijani qaytaradi. Shu orqali har bir so'rovga
 * company_id filtri qo'shilganini tekshiramiz.
 */
function createFakeSupabase() {
  const calls = [];
  let responder = () => ({ data: [], error: null });

  function builder(table) {
    const q = { table, ops: [] };
    calls.push(q);
    const proxy = new Proxy({}, {
      get(_t, prop) {
        if (prop === 'then') {
          const result = Promise.resolve(responder(q));
          return result.then.bind(result);
        }
        return (...args) => { q.ops.push([prop, ...args]); return proxy; };
      },
    });
    return proxy;
  }

  return {
    calls,
    respond(fn) { responder = fn; },
    reset() { calls.length = 0; responder = () => ({ data: [], error: null }); },
    client: {
      from: (table) => builder(table),
      rpc: (fn, args) => { const b = builder(`rpc:${fn}`); calls[calls.length - 1].args = args; return b; },
    },
  };
}

/** Express ilovasini soxta Supabase bilan yuklaydi. */
function loadAppWithFake() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret-test-secret';
  process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'http://localhost:54321';
  process.env.SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || 'test-service-key';
  const fake = createFakeSupabase();
  const path = require.resolve('../../src/db/supabase');
  require.cache[path] = { id: path, filename: path, loaded: true, exports: fake.client };
  const app = require('../../src/app');
  return { app, fake };
}

function tokenFor(payload) {
  const jwt = require('jsonwebtoken');
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });
}

module.exports = { createFakeSupabase, loadAppWithFake, tokenFor };
