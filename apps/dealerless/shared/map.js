// KARVANDOR xaritasi: MapLibre GL JS + OpenFreeMap (Yandex/Google API'siz).
// renderMap(el, { points:[{lat,lng,kind,label,sub,id,done}], lines:[{pts:[{lat,lng}], style}], pad })
// - Bir sahifadagi har bir xarita (el.id bo'yicha) bir marta yaratiladi; sahifa
//   har 2 soniyada qayta chizilganda ham xarita qayta yaratilmaydi: faqat
//   markerlar va chiziqlar yangilanadi.
// - MapLibre/tile yuklanmasa yoki WebGL bo'lmasa: sxematik SVG xarita (map-svg.js).
// - Koordinatalar MapLibre'ga [lng, lat] tartibida beriladi.
// - OpenStreetMap atributsiyasi doim ko'rinadi.
// pickLocation(el, { lat, lng }, onPick) — bosib nuqta tanlash (do'kon joyi va h.k.).

const KV_MAP = {
  style: 'https://tiles.openfreemap.org/styles/liberty',
  // Avval o'z serverimizdan (/vendor/maplibre), bo'lmasa unpkg.
  js: ['/vendor/maplibre/maplibre-gl.js', 'https://unpkg.com/maplibre-gl@5/dist/maplibre-gl.js'],
  css: ['/vendor/maplibre/maplibre-gl.css', 'https://unpkg.com/maplibre-gl@5/dist/maplibre-gl.css'],
  attribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>',
  center: [65.38, 40.1], // Navoiy [lng, lat]
  loadTimeoutMs: 10000,
};

// ── Pure helpers (also used by backend tests) ──
const kvLngLat = p => [Number(p.lng), Number(p.lat)];
const kvValid = p => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng));

function kvLinesGeoJSON(lines = []) {
  return {
    type: 'FeatureCollection',
    features: lines
      .map(l => ({ style: l.style || 'lastmile', pts: (l.pts || []).filter(kvValid) }))
      .filter(l => l.pts.length >= 2)
      .map(l => ({ type: 'Feature', properties: { style: l.style }, geometry: { type: 'LineString', coordinates: l.pts.map(kvLngLat) } })),
  };
}

// Stable key per marker so a moving truck keeps its marker.
function kvMarkerKey(p, i) {
  return `${p.kind || 'shop'}:${p.id || p.label || i}`;
}

// [[minLng, minLat], [maxLng, maxLat]] of everything shown, or null.
function kvBounds(points = [], lines = []) {
  const all = [...points, ...lines.flatMap(l => l.pts || [])].filter(kvValid);
  if (!all.length) return null;
  const lngs = all.map(p => Number(p.lng)), lats = all.map(p => Number(p.lat));
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

// Refit the view only when the fixed points change (not when a truck moves).
function kvFitSignature(points = []) {
  return points.filter(p => p.kind !== 'truck' && kvValid(p)).map(p => `${(+p.lat).toFixed(4)},${(+p.lng).toFixed(4)}`).sort().join('|');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { kvLinesGeoJSON, kvMarkerKey, kvBounds, kvFitSignature, kvLngLat, KV_MAP };
}

// ── Browser part ──
if (typeof window !== 'undefined') {
  const esc_ = typeof esc === 'function' ? esc : s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon_ = (n, ...a) => (typeof icon === 'function' ? icon(n, ...a) : '');

  let mlPromise = null;
  function hasWebGL() {
    try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
  }
  function loadMapLibre() {
    if (window.KV_SCHEMATIC_ONLY || !hasWebGL()) return Promise.resolve(null);
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    if (!mlPromise) {
      const tryLoad = i => new Promise(res => {
        if (i >= KV_MAP.js.length) return res(null);
        const css = document.createElement('link');
        css.rel = 'stylesheet'; css.href = KV_MAP.css[i];
        const s = document.createElement('script');
        s.src = KV_MAP.js[i];
        const next = () => { clearTimeout(t); css.remove(); s.remove(); tryLoad(i + 1).then(res); };
        const t = setTimeout(next, KV_MAP.loadTimeoutMs);
        s.onload = () => { clearTimeout(t); window.maplibregl ? res(window.maplibregl) : next(); };
        s.onerror = next;
        document.head.append(css, s);
      });
      mlPromise = tryLoad(0);
    }
    return mlPromise;
  }

  function markerHtml(p) {
    const sub = p.sub ? ` <small>${esc_(p.sub)}</small>` : '';
    if (p.kind === 'origin') return `<span class="city origin"><i>${icon_('wheat')}</i>${esc_(p.label)}${sub}</span>`;
    if (p.kind === 'hub') return `<span class="city hub"><i>${icon_('hub')}</i>${esc_(p.label)}${sub}</span>`;
    if (p.kind === 'truck') return `<span class="city truck${p.live === false ? ' plan' : ''}"><i>${icon_('truck')}</i>${esc_(p.label)}${sub}</span>`;
    if (p.kind === 'num') return `<span class="city num${p.done ? ' done' : ''}"><i>${esc_(p.label)}</i>${esc_(p.sub || '')}</span>`;
    if (p.kind === 'dot' || p.kind === 'pick') return `<span class="city dot" title="${esc_(p.label || '')}"><i></i></span>`;
    return `<span class="city sm"><i>${icon_('store')}</i>${esc_(p.label)}${sub}</span>`;
  }
  const anchorOf = p => (['dot', 'num', 'pick'].includes(p.kind) ? 'center' : 'left');

  const maps = new Map(); // key → { host, map, ml, markers, sig, ready, failed, last }

  function addLineLayers(map) {
    map.addSource('kv-lines', { type: 'geojson', data: kvLinesGeoJSON([]) });
    const layer = (id, style, paint) => map.addLayer({ id, type: 'line', source: 'kv-lines', filter: ['==', ['get', 'style'], style], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint });
    layer('kv-linehaul', 'linehaul', { 'line-color': '#0F172A', 'line-width': 4 });
    layer('kv-lastmile', 'lastmile', { 'line-color': '#1F8A3B', 'line-width': 3, 'line-dasharray': [2, 2] });
    layer('kv-done', 'done', { 'line-color': '#94A3B8', 'line-width': 2.5, 'line-dasharray': [2, 2] });
  }

  function update(entry, { points = [], lines = [], pad = 0.12 } = {}) {
    const { map, ml } = entry;
    entry.last = { points, lines, pad };
    if (!entry.ready) return;
    map.getSource('kv-lines')?.setData(kvLinesGeoJSON(lines));
    const seen = new Set();
    points.filter(kvValid).forEach((p, i) => {
      const key = kvMarkerKey(p, i);
      seen.add(key);
      const html = markerHtml(p);
      let m = entry.markers.get(key);
      if (!m) {
        const el = document.createElement('div');
        el.className = 'kv-mk';
        el.innerHTML = html;
        m = { marker: new ml.Marker({ element: el, anchor: anchorOf(p) }).setLngLat(kvLngLat(p)).addTo(map), html, el };
        entry.markers.set(key, m);
      } else {
        m.marker.setLngLat(kvLngLat(p));
        if (m.html !== html) { m.el.innerHTML = html; m.html = html; }
      }
    });
    for (const [key, m] of entry.markers) if (!seen.has(key)) { m.marker.remove(); entry.markers.delete(key); }
    const sig = kvFitSignature(points);
    if (sig !== entry.sig) {
      entry.sig = sig;
      const b = kvBounds(points, lines);
      if (b) {
        const w = map.getContainer().clientWidth || 600, h = map.getContainer().clientHeight || 260;
        map.fitBounds(b, { padding: Math.max(24, Math.round(Math.min(w, h) * pad)), maxZoom: 14, duration: 0 });
      }
    }
  }

  function create(key, ml, opts) {
    const target = document.getElementById(key);
    if (!target) { maps.delete(key); return; }
    const host = document.createElement('div');
    host.className = 'kv-gl';
    const entry = { host, ml, markers: new Map(), sig: null, ready: false, failed: false, last: opts };
    maps.set(key, entry);
    if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
    target.appendChild(host);
    let map;
    try {
      map = new ml.Map({ container: host, style: KV_MAP.style, center: KV_MAP.center, zoom: 7, attributionControl: false });
    } catch (e) {
      entry.failed = true; host.remove(); return;
    }
    entry.map = map;
    map.addControl(new ml.AttributionControl({ compact: false, customAttribution: KV_MAP.attribution }), 'bottom-right');
    const giveUp = setTimeout(() => {
      if (entry.ready) return;
      entry.failed = true;
      map.remove(); host.remove();
      const el = document.getElementById(key);
      if (el && entry.last) renderSchematicMap(el, entry.last);
    }, KV_MAP.loadTimeoutMs);
    map.on('load', () => {
      clearTimeout(giveUp);
      addLineLayers(map);
      entry.ready = true;
      const el = document.getElementById(key);
      if (el && el !== host.parentNode) { el.innerHTML = ''; el.appendChild(host); }
      else if (el) [...el.children].forEach(c => { if (c !== host) c.remove(); });
      map.resize();
      update(entry, entry.last);
    });
  }

  window.renderMap = function renderMap(el, opts = {}) {
    if (!el) return;
    if (!el.id) el.id = `kvmap-${Math.random().toString(36).slice(2)}`;
    const key = el.id;
    const entry = maps.get(key);
    if (entry && entry.ready && !entry.failed) {
      // The page redrew its HTML: move the live map into the new container.
      if (entry.host.parentNode !== el) {
        el.innerHTML = '';
        if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
        el.appendChild(entry.host);
        entry.map.resize();
      }
      update(entry, opts);
      return;
    }
    renderSchematicMap(el, opts);
    if (entry?.failed) return;
    if (entry) { entry.last = opts; return; } // still loading
    maps.set(key, { loading: true, last: opts });
    loadMapLibre().then(ml => {
      const pending = maps.get(key);
      if (!ml) { maps.set(key, { failed: true }); return; }
      create(key, ml, pending?.last || opts);
    });
  };

  // Click-to-pick on a small map; the number inputs stay as the fallback.
  window.pickLocation = function pickLocation(el, start, onPick) {
    if (!el) return;
    loadMapLibre().then(ml => {
      if (!ml) { el.innerHTML = '<div class="empty">Xarita yuklanmadi: koordinatani qo‘lda kiriting</div>'; return; }
      el.innerHTML = '';
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      const host = document.createElement('div');
      host.className = 'kv-gl';
      el.appendChild(host);
      const has = kvValid(start);
      const map = new ml.Map({ container: host, style: KV_MAP.style, center: has ? kvLngLat(start) : KV_MAP.center, zoom: has ? 14 : 7, attributionControl: false });
      map.addControl(new ml.AttributionControl({ compact: false, customAttribution: KV_MAP.attribution }), 'bottom-right');
      map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
      const dot = document.createElement('div');
      dot.className = 'kv-mk';
      dot.innerHTML = markerHtml({ kind: 'pick' });
      const marker = new ml.Marker({ element: dot, anchor: 'center', draggable: true });
      if (has) marker.setLngLat(kvLngLat(start)).addTo(map);
      const pick = ({ lng, lat }) => onPick?.({ lat: +lat.toFixed(6), lng: +lng.toFixed(6) });
      map.on('click', e => { marker.setLngLat(e.lngLat).addTo(map); pick(e.lngLat); });
      marker.on('dragend', () => pick(marker.getLngLat()));
      el.kvSetPoint = p => { if (kvValid(p)) { marker.setLngLat(kvLngLat(p)).addTo(map); map.easeTo({ center: kvLngLat(p), zoom: Math.max(map.getZoom(), 13) }); } };
    });
  };
}
