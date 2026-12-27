// Standalone demo server for dealerless delivery: in-memory data, simulated
// clock, no Supabase/Telegram needed. Run: npm run demo  → http://localhost:4000
const path = require('path');
const express = require('express');
const { createStore } = require('./dealerless/store');
const { createClock } = require('./dealerless/clock');
const { demoSeed, DEMO_START } = require('./dealerless/seed');
const { createDealerlessService } = require('./dealerless/service');
const { createDealerlessRouter } = require('./dealerless/router');

const ROOT = path.join(__dirname, '..', '..');

function createDemoApp() {
  let service;
  const notifier = { messages: [], send(m) { this.messages.push(m); } };
  const fresh = () => {
    notifier.messages.length = 0;
    service = createDealerlessService({ store: createStore(demoSeed()), clock: createClock(DEMO_START), notifier });
  };
  fresh();

  // Delegate to the current service so reset() swaps everything at once.
  const proxy = new Proxy({}, { get: (_, k) => service[k] });
  const demo = { reset: fresh };
  const resolveActor = (req, store) => {
    const id = req.get('x-demo-user') || req.query.as;
    return id ? store.get('users', id) || null : null;
  };
  const withService = fn => fn(proxy, service.store);

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/dl', createDealerlessRouter({ withService, resolveActor, demo }));
  app.use('/kv', express.static(path.join(ROOT, 'design', 'v2')));
  app.use('/vendor/maplibre', express.static(path.dirname(require.resolve('maplibre-gl/dist/maplibre-gl.js')), { maxAge: '7d' }));
  app.use('/', express.static(path.join(ROOT, 'apps', 'dealerless')));
  return { app, get service() { return service; }, reset: fresh };
}

if (require.main === module) {
  const port = process.env.PORT || 4000;
  createDemoApp().app.listen(port, () => console.log(`Karvandor dilersiz demo — http://localhost:${port}`));
}

module.exports = { createDemoApp };
