// apps/dealerless/shared/map.js pure helpers: MapLibre wants [lng, lat].
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const M = require('../../../apps/dealerless/shared/map.js');

test('lines become GeoJSON LineStrings in [lng, lat] order; short or bad lines dropped', () => {
  const g = M.kvLinesGeoJSON([
    { pts: [{ lat: 40.1, lng: 65.4 }, { lat: 39.65, lng: 66.96 }], style: 'linehaul' },
    { pts: [{ lat: 39.6, lng: 66.9 }] },
    { pts: [{ lat: 'x', lng: 1 }, { lat: 1, lng: 2 }] },
  ]);
  assert.equal(g.features.length, 1);
  assert.deepEqual(g.features[0].geometry.coordinates, [[65.4, 40.1], [66.96, 39.65]]);
  assert.equal(g.features[0].properties.style, 'linehaul');
});

test('bounds are [[minLng, minLat], [maxLng, maxLat]]', () => {
  assert.deepEqual(M.kvBounds([{ lat: 40, lng: 65 }, { lat: 39, lng: 67 }]), [[65, 39], [67, 40]]);
  assert.equal(M.kvBounds([]), null);
});

test('a moving truck does not change the fit signature; a new shop does', () => {
  const base = [{ kind: 'hub', lat: 39.6, lng: 66.9 }, { kind: 'truck', lat: 39.7, lng: 66.8 }];
  const moved = [{ kind: 'hub', lat: 39.6, lng: 66.9 }, { kind: 'truck', lat: 39.9, lng: 66.1 }];
  assert.equal(M.kvFitSignature(base), M.kvFitSignature(moved));
  assert.notEqual(M.kvFitSignature(base), M.kvFitSignature([...base, { kind: 'dot', lat: 39.5, lng: 67 }]));
  assert.equal(M.kvMarkerKey({ kind: 'truck', id: 'veh-1', label: '01 A' }, 3), 'truck:veh-1');
});

test('map uses OpenFreeMap liberty, keeps OSM attribution, and no Yandex/Google API anywhere in the apps', () => {
  assert.equal(M.KV_MAP.style, 'https://tiles.openfreemap.org/styles/liberty');
  assert.match(M.KV_MAP.attribution, /OpenStreetMap/);
  const dir = path.join(__dirname, '..', '..', '..', 'apps', 'dealerless');
  const files = [...fs.readdirSync(dir).map(f => path.join(dir, f)), ...fs.readdirSync(path.join(dir, 'shared')).map(f => path.join(dir, 'shared', f))].filter(f => /\.(html|js)$/.test(f));
  for (const f of files) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /api-maps\.yandex|maps\.googleapis/i, f);
  for (const page of ['dokon.html', 'kichik.html', 'zavod.html']) {
    const html = fs.readFileSync(path.join(dir, page), 'utf8');
    assert.ok(html.indexOf('shared/map-svg.js') > 0 && html.indexOf('shared/map-svg.js') < html.indexOf('shared/map.js'), `${page} loads the fallback first`);
  }
});
