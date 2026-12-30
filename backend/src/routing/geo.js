const { ROAD_FACTOR } = require('./constants');

const R = 6371;
const rad = d => (d * Math.PI) / 180;

function haversineKm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const roadKm = (a, b) => haversineKm(a, b) * ROAD_FACTOR;
const travelMin = (km, kmh) => (km / kmh) * 60;
const lerp = (a, b, t) => ({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t });

// Greedy nearest-neighbour ordering starting from `start`.
function nearestNeighbourOrder(start, points) {
  const left = [...points];
  const out = [];
  let cur = start;
  while (left.length) {
    let best = 0;
    for (let i = 1; i < left.length; i++) {
      if (haversineKm(cur, left[i]) < haversineKm(cur, left[best])) best = i;
    }
    cur = left.splice(best, 1)[0];
    out.push(cur);
  }
  return out;
}

module.exports = { haversineKm, roadKm, travelMin, lerp, nearestNeighbourOrder };
