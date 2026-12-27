// The pre-dealerless /api/* routers (old Mini Apps). In the dealerless live mode
// (DL_STORE=supabase) they are not mounted: /api/auth/telegram registers any
// Telegram user, bypassing invites, and /api/drivers/:id/reject has no company
// filter. Routers are required only when mounted.
const LEGACY_ROUTES = [
  ['/api/auth', './api/routes/auth'],
  ['/api/companies', './api/routes/companies'],
  ['/api/users', './api/routes/users'],
  ['/api/drivers', './api/routes/drivers'],
  ['/api/vehicles', './api/routes/vehicles'],
  ['/api/orders', './api/routes/orders'],
  ['/api/trips', './api/routes/trips'],
  ['/api/listings', './api/routes/listings'],
  ['/api/documents', './api/routes/documents'],
  ['/api/notifications', './api/routes/notifications'],
  ['/api/smart-match', './api/routes/smartMatch'],
];

function mountLegacyRoutes(app, env) {
  if (env.DL_STORE === 'supabase') return false;
  for (const [prefix, mod] of LEGACY_ROUTES) app.use(prefix, require(mod));
  return true;
}

module.exports = { mountLegacyRoutes, LEGACY_ROUTES };
