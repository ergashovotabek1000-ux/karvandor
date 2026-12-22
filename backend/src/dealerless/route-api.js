// POST /api/v1/route  { points: [{lat,lng}, …], costing? }
// → { km, min, shape: [{lat,lng}], source: 'valhalla' | 'straight' }
// Road line, real km and travel time from our own Valhalla (OSM). Needs the
// backend's JWT (any logged-in user), so it is not an open routing proxy.
const express = require('express');
const { readToken } = require('./tgauth');

const COSTINGS = new Set(['truck', 'auto', 'bicycle', 'pedestrian']);

function createRouteRouter({ routing, jwtSecret }) {
  const r = express.Router();
  r.post('/route', express.json({ limit: '64kb' }), async (req, res) => {
    if (!readToken(req.get('authorization'), jwtSecret)) return res.status(401).json({ error: 'UNAUTHORIZED' });
    const { points, costing } = req.body || {};
    const ok = Array.isArray(points) && points.length >= 2 && points.length <= 25
      && points.every(p => Number.isFinite(p?.lat) && Number.isFinite(p?.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180);
    if (!ok) return res.status(400).json({ error: 'BAD_POINTS', message: '2–25 ta nuqta kerak: [{lat, lng}]' });
    try {
      res.json(await routing.route(points, COSTINGS.has(costing) ? { costing } : {}));
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'SERVER' });
    }
  });
  return r;
}

module.exports = { createRouteRouter };
