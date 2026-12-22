// With DL_STORE=supabase the pre-phase-2 /api/* routers stay unmounted: their
// /api/auth/telegram registers any Telegram user (bypassing invites) and
// /api/drivers/:id/reject has no company filter.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { mountLegacyRoutes, LEGACY_ROUTES } = require('../../src/legacy-routes');

test('live mode mounts no legacy /api routers', async () => {
  const app = express();
  assert.equal(mountLegacyRoutes(app, { DL_STORE: 'supabase' }), false);
  app.use((req, res) => res.status(404).end());
  const server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    assert.equal((await fetch(`${base}/api/auth/telegram`, { method: 'POST' })).status, 404);
    assert.equal((await fetch(`${base}/api/drivers/x/reject`, { method: 'PATCH' })).status, 404);
  } finally { server.close(); }
});

test('the legacy list still names auth and drivers, so legacy mode keeps them', () => {
  assert.ok(LEGACY_ROUTES.some(([p]) => p === '/api/auth'));
  assert.ok(LEGACY_ROUTES.some(([p]) => p === '/api/drivers'));
});
