// shared/map.js in a fake browser (jsdom + a stand-in maplibregl): the map is
// created once and survives page redraws; markers move instead of being
// recreated; no WebGL / no MapLibre → the schematic SVG map.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const SHARED = path.join(__dirname, '..', '..', '..', 'apps', 'dealerless', 'shared');
const src = f => fs.readFileSync(path.join(SHARED, f), 'utf8');

function fakeMapLibre(log) {
  class Map {
    constructor(o) { this.o = o; this.handlers = {}; this.sources = {}; log.maps.push(this); setTimeout(() => this.handlers.load?.(), 5); }
    on(ev, fn) { this.handlers[ev] = fn; return this; }
    addControl(c) { log.controls.push(c); }
    addSource(id) { this.sources[id] = { data: null, setData(d) { this.data = d; } }; }
    addLayer(l) { log.layers.push(l.id); }
    getSource(id) { return this.sources[id]; }
    fitBounds(b) { log.fits.push(b); }
    resize() { log.resizes += 1; }
    getContainer() { return this.o.container; }
    remove() {}
  }
  class Marker {
    constructor(o) { this.o = o; log.markers.push(this); }
    setLngLat(ll) { this.ll = ll; return this; }
    addTo() { this.on_ = true; return this; }
    remove() { this.removed = true; }
    on() { return this; }
  }
  class AttributionControl { constructor(o) { this.o = o; } }
  class NavigationControl {}
  return { Map, Marker, AttributionControl, NavigationControl };
}

function browser({ webgl = true, ml = true } = {}) {
  const dom = new JSDOM('<!doctype html><body><div id="app"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const log = { maps: [], markers: [], controls: [], layers: [], fits: [], resizes: 0 };
  w.HTMLCanvasElement.prototype.getContext = () => (webgl ? {} : null);
  if (ml) w.maplibregl = fakeMapLibre(log);
  w.eval('function icon(n) { return `<svg data-i="${n}"></svg>`; } function esc(s) { return String(s ?? ""); }'); // from shared/ui.js
  w.eval(src('map-svg.js'));
  w.eval(src('map.js'));
  // A page redraw: #app is replaced, the map container is a new element with the same id.
  const draw = opts => { w.document.getElementById('app').innerHTML = '<div id="map" style="width:600px;height:300px"></div>'; w.renderMap(w.document.getElementById('map'), opts); };
  return { w, log, draw };
}

const wait = ms => new Promise(r => setTimeout(r, ms));
const view = truck => ({
  points: [
    { kind: 'origin', lat: 40.1, lng: 65.38, label: 'Navoiy' },
    { kind: 'hub', lat: 39.65, lng: 66.96, label: 'Samarqand' },
    { kind: 'truck', id: 'veh-fura', lat: truck.lat, lng: truck.lng, label: '01 A' },
  ],
  lines: [{ pts: [{ lat: 40.1, lng: 65.38 }, { lat: 39.65, lng: 66.96 }], style: 'linehaul' }],
});

test('map is created once, survives redraws, and the truck marker moves in place', async () => {
  const b = browser();
  b.draw(view({ lat: 40.0, lng: 65.6 }));
  await wait(30);
  b.draw(view({ lat: 39.9, lng: 66.0 }));
  b.draw(view({ lat: 39.8, lng: 66.4 }));
  await wait(10);
  assert.equal(b.log.maps.length, 1, 'one MapLibre map');
  const m = b.log.maps[0];
  assert.equal(m.o.style, 'https://tiles.openfreemap.org/styles/liberty');
  assert.ok(b.w.document.getElementById('map').contains(m.o.container), 'live map moved into the redrawn container');
  const trucks = b.log.markers.filter(x => x.o.element.innerHTML.includes('truck'));
  assert.equal(trucks.length, 1, 'truck marker reused');
  assert.equal(JSON.stringify(trucks[0].ll), '[66.4,39.8]', '[lng, lat]');
  assert.equal(b.log.fits.length, 1, 'moving truck does not refit the view');
  assert.equal(JSON.stringify(m.sources['kv-lines'].data.features[0].geometry.coordinates), '[[65.38,40.1],[66.96,39.65]]');
  const attrib = b.log.controls.find(c => c.o && 'customAttribution' in c.o);
  assert.ok(attrib && attrib.o.compact === false && /OpenStreetMap/.test(attrib.o.customAttribution));
});

test('a point that disappears loses its marker', async () => {
  const b = browser();
  b.draw(view({ lat: 40.0, lng: 65.6 }));
  await wait(30);
  const v = view({ lat: 40.0, lng: 65.6 });
  b.draw({ ...v, points: v.points.filter(p => p.kind !== 'truck') });
  const truck = b.log.markers.find(x => x.o.element.innerHTML.includes('truck'));
  assert.equal(truck.removed, true);
});

test('no WebGL → schematic SVG map, no MapLibre map', async () => {
  const b = browser({ webgl: false });
  b.draw(view({ lat: 40.0, lng: 65.6 }));
  await wait(30);
  assert.equal(b.log.maps.length, 0);
  assert.ok(b.w.document.querySelector('#map svg.m'), 'schematic map drawn');
});
