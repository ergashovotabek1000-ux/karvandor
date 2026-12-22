// Live dealerless app: Telegram-verified login, JWT, and a unit of work over
// the real database (Supabase in production, PGlite in tests). Serves the Mini
// App pages at /dl and the design assets at /kv.
const path = require('path');
const express = require('express');
const { createRealClock } = require('./clock');
const { createRunner } = require('./live');
const { createDealerlessRouter } = require('./router');
const { readToken } = require('./tgauth');
const { createTelegramNotifier, startScheduler } = require('./notify');
const { createRouting } = require('./routing');
const { createRouteRouter } = require('./route-api');

const ROOT = path.join(__dirname, '..', '..', '..');

// Mini App base URL: the same variable the bots use; MINI_APP_URL kept as fallback.
function dealerlessAppUrl(env) {
  return env.DEALERLESS_APP_URL || env.MINI_APP_URL || '';
}

function createLiveApp({ adapter, env = process.env, fetch = globalThis.fetch, schedule = true }) {
  if (env.DEMO_AUTH === '1' && env.DL_STORE === 'supabase') throw new Error('DEMO_AUTH and DL_STORE=supabase cannot be combined');
  if (!env.JWT_SECRET) throw new Error('JWT_SECRET is required for the live dealerless app');

  const clock = createRealClock();
  const notifier = createTelegramNotifier({ token: env.DRIVER_BOT_TOKEN, fetch, miniAppUrl: dealerlessAppUrl(env) });
  const runner = createRunner({ adapter, clock, notifier });

  const resolveActor = (req, store) => {
    const t = readToken(req.get('authorization'), env.JWT_SECRET);
    return t ? store.get('users', t.sub) || null : null;
  };
  const auth = {
    botTokens: { driver: env.DRIVER_BOT_TOKEN, shop: env.SHOP_BOT_TOKEN, admin: env.ADMIN_BOT_TOKEN, cargo: env.CARGO_BOT_TOKEN },
    jwtSecret: env.JWT_SECRET,
    superadminTelegramId: env.SUPERADMIN_TELEGRAM_ID,
  };
  const bots = { driver: env.DRIVER_BOT_USERNAME, shop: env.SHOP_BOT_USERNAME, admin: env.ADMIN_BOT_USERNAME, cargo: env.CARGO_BOT_USERNAME };

  const app = express();
  // VALHALLA_URL / VROOM_URL bo'sh bo'lsa: to'g'ri chiziq va oddiy taqsimlash.
  const routing = createRouting({ valhallaUrl: env.VALHALLA_URL, vroomUrl: env.VROOM_URL, fetch });
  app.use('/api/dl', express.json({ limit: '1mb' }), createDealerlessRouter({ withService: fn => runner.run(fn), resolveActor, auth, bots, internalSecret: env.BOT_INTERNAL_SECRET, routing }));
  app.use('/api/v1', createRouteRouter({ routing, jwtSecret: env.JWT_SECRET }));
  app.use('/dl', express.static(path.join(ROOT, 'apps', 'dealerless')));
  // MapLibre GL JS o'z serverimizdan (CDN'ga bog'liq emas); xarita stili OpenFreeMap'dan.
  app.use('/vendor/maplibre', express.static(path.dirname(require.resolve('maplibre-gl/dist/maplibre-gl.js')), { maxAge: '7d' }));
  app.use('/kv', express.static(path.join(ROOT, 'design', 'v2')));

  const scheduler = schedule ? startScheduler({ runner }) : null;
  return { app, scheduler, runner };
}

module.exports = { createLiveApp, dealerlessAppUrl };
