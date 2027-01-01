/**
 * Karvandor xaritasi — mapcn.dev "Logistics Network" blokining Professional panellarga ko'chirilgan nusxasi.
 *
 * Manba: https://www.mapcn.dev/blocks/logistics-network (github.com/AnmolSaini16/mapcn, MIT litsenziya,
 * © 2025 Anmoldeep Singh). Asl blok React + MapLibre GL; panellarimiz React emas (dc-runtime shablonlari),
 * shuning uchun o'sha komponentlar shu yerda oddiy JavaScript'da qayta yozilgan, ko'rinishi va xatti-harakati bir xil:
 *   Map         → MapLibre GL xaritasi (tekis Merkator, O'zbekiston chegarasida ochiladi)
 *   MapArc      → reys yoylari: kvadratik Bezye egri chizig'i (buildArcCoordinates, egrilik 0.3, 64 nuqta),
 *                 holat rangida, kenglik 2, shaffoflik 0.65
 *   MapMarker   → hab nuqtalari: ko'k doira, oq chegara, soya; MarkerTooltip — ustiga kelganda shahar va reyslar soni
 *   MapControls → kattalashtirish/kichraytirish (dizayndagi +/− tugmalari shu xaritani boshqaradi)
 * Qo'shimchalar (dizayn bo'yicha): tanlangan reys nurli chiziq va oqim animatsiyasi, mashina belgisi (jonli GPS),
 * bosib o'tilgan yo'l izi (Telegram jonli joylashuvi / Mini App nuqtalari).
 * Yetkazishni kuzatish (yuk beruvchi): mapcn.dev "Delivery Tracker" bloki g'oyasi — yo'l bosib o'tilgan va qolgan
 * qismga bo'linadi (RouteProgress), mashina belgisi ustida "... qoldi" yozuvi, yuklash va topshirish nuqtalari.
 * Yo'l yoy bilan chiziladi (Otabek qarori: yo'l marshruti emas, yoy qoladi).
 *
 * Ranglar loyiha palitrasida (theme.js: c.mapBg, c.mapLand, c.mapWater, c.mapRoad, c.mapBorder, c.mapTxt, c.t);
 * kun/tun almashganda xarita ham qayta bo'yaladi. Plitkalar: OpenFreeMap (OpenStreetMap ma'lumoti, kalitsiz, bepul).
 * Yandex/Google ishlatilmaydi.
 *
 * Ulanish: shablonda <div data-kv-map="disp-sel" data-dc-keep> (build-panels.js SVG sxemani shunga almashtiradi),
 * ma'lumot — KVMapData[id](vals, comp) (kv-map-data.js). Har chizishdan keyin DC.afterRender orqali yangilanadi.
 */
(function (root) {
  'use strict';
  var doc = root.document;
  if (!doc) return;

  var STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
  var LIB = [['/vendor/maplibre/maplibre-gl.js', '/vendor/maplibre/maplibre-gl.css'],
    ['https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl.js', 'https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl.css']];
  var UZ_BOUNDS = [[55.9, 37.1], [73.2, 45.6]];
  var HUB = '#3B82F6'; // mapcn: bg-blue-500

  // ── mapcn MapArc: kvadratik Bezye (lng/lat fazosida) ──
  function buildArcCoordinates(from, to, curvature, samples) {
    var x0 = from[0], y0 = from[1], xTo = to[0], y2 = to[1];
    var rawDx = xTo - x0;
    var x2 = rawDx > 180 ? xTo - 360 : rawDx < -180 ? xTo + 360 : xTo;
    var dx = x2 - x0, dy = y2 - y0, distance = Math.hypot(dx, dy);
    if (distance === 0 || curvature === 0) return [from, [x2, y2]];
    var mx = (x0 + x2) / 2, my = (y0 + y2) / 2, nx = -dy / distance, ny = dx / distance, off = distance * curvature;
    var cx = mx + nx * off, cy = my + ny * off, pts = [], seg = Math.max(2, Math.floor(samples));
    for (var i = 0; i <= seg; i++) {
      var t = i / seg, inv = 1 - t;
      pts.push([inv * inv * x0 + 2 * inv * t * cx + t * t * x2, inv * inv * y0 + 2 * inv * t * cy + t * t * y2]);
    }
    return pts;
  }
  /** Yoy ustidagi nuqta (0..1) — namuna rejimida mashina reys foiziga qarab turadi */
  function pointOnArc(from, to, curvature, t) {
    var pts = buildArcCoordinates(from, to, curvature, 64);
    return pts[Math.max(0, Math.min(pts.length - 1, Math.round(t * (pts.length - 1))))];
  }

  // ── MapLibre'ni yuklash (o'z serverimizdan, bo'lmasa unpkg) ──
  var libPromise = null;
  function loadLib() {
    if (root.maplibregl) return Promise.resolve(root.maplibregl);
    if (libPromise) return libPromise;
    function one(i) {
      return new Promise(function (res) {
        if (i >= LIB.length) return res(null);
        var css = doc.createElement('link'); css.rel = 'stylesheet'; css.href = LIB[i][1]; doc.head.appendChild(css);
        var s = doc.createElement('script'); s.src = LIB[i][0];
        s.onload = function () { if (root.maplibregl) res(root.maplibregl); else { css.remove(); one(i + 1).then(res); } };
        s.onerror = function () { css.remove(); s.remove(); one(i + 1).then(res); };
        doc.head.appendChild(s);
      });
    }
    libPromise = one(0).then(function (ml) { if (!ml) libPromise = null; return ml; });
    return libPromise;
  }

  // ── Asos uslub (OpenFreeMap Positron) → loyiha palitrasiga bo'yash ──
  var basePromise = null;
  function loadBase() {
    if (!basePromise) {
      basePromise = fetch(STYLE_URL).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .catch(function () { basePromise = null; return null; });
    }
    return basePromise;
  }
  var HIDE_SYMBOL = { poi: 1, aerodrome_label: 1, transportation_name: 1, housenumber: 1, mountain_peak: 1, park: 1 };
  function recolor(base, c) {
    if (!base) {
      return { version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': c.mapBg } }] };
    }
    var st = JSON.parse(JSON.stringify(base));
    st.layers = st.layers.filter(function (l) {
      var sl = l['source-layer'] || '';
      if (sl === 'building' || sl === 'aeroway' || sl === 'housenumber') return false;
      if (l.type === 'symbol' && HIDE_SYMBOL[sl]) return false;
      if (l.type === 'fill-extrusion' || l.type === 'hillshade' || l.type === 'raster') return false;
      return true;
    }).map(function (l) {
      var sl = l['source-layer'] || '', p = l.paint = l.paint || {};
      if (l.type === 'background') p['background-color'] = c.mapBg;
      else if (l.type === 'fill') {
        delete p['fill-pattern']; delete p['fill-outline-color'];
        if (sl === 'water') { p['fill-color'] = c.mapWater; p['fill-opacity'] = 1; }
        else { p['fill-color'] = c.mapLand; p['fill-opacity'] = 0.45; }
      } else if (l.type === 'line') {
        delete p['line-pattern'];
        if (sl === 'waterway') p['line-color'] = c.mapWater;
        else if (sl === 'boundary') p['line-color'] = c.mapBorder;
        else if (sl === 'transportation') p['line-color'] = /casing/.test(l.id) ? c.mapBg : c.mapRoad;
        else p['line-color'] = c.mapRoad;
      } else if (l.type === 'symbol') {
        p['text-color'] = c.mapTxt; p['text-halo-color'] = c.mapHalo; p['text-halo-width'] = 1.2;
        if (l.layout) { delete l.layout['icon-image']; }
      }
      return l;
    });
    return st;
  }

  // ── Bir martalik CSS (mapcn marker va tooltip ko'rinishi) ──
  function css() {
    if (doc.getElementById('kvm-css')) return;
    var s = doc.createElement('style'); s.id = 'kvm-css';
    s.textContent = [
      '.kvm{position:absolute;inset:0}.kvm .maplibregl-canvas{outline:none}',
      '.kvm-hub{position:relative;width:12px;height:12px;border-radius:50%;background:' + HUB + ';border:2px solid #fff;box-sizing:border-box;box-shadow:0 2px 6px rgba(0,0,0,.35);cursor:default}',
      '.kvm-hub.kvm-sm{width:10px;height:10px}',
      '.kvm-lbl{position:absolute;left:14px;top:-9px;white-space:nowrap;font:500 11px Poppins,system-ui,sans-serif;paint-order:stroke;pointer-events:none}',
      '.kvm-tip{position:absolute;bottom:calc(100% + 10px);left:50%;transform:translateX(-50%);white-space:nowrap;padding:6px 10px;border-radius:10px;font:12px/1.35 Poppins,system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .12s ease;z-index:5}',
      '.kvm-tip b{font-weight:500;display:block}.kvm-tip span{opacity:.72}',
      '.kvm-pin:hover .kvm-tip{opacity:1}',
      '.kvm-truck{position:relative;width:24px;height:24px;border-radius:50%;border:2.5px solid #fff;box-sizing:border-box;display:grid;place-items:center;box-shadow:0 3px 10px rgba(0,0,0,.4)}',
      '.kvm-truck::before{content:"";position:absolute;inset:-7px;border-radius:50%;background:inherit;opacity:.35;animation:kvm-pulse 2s ease-out infinite;z-index:-1}',
      '.kvm-truck.kvm-stale{filter:grayscale(.85)}.kvm-truck.kvm-stale::before{animation:none;opacity:0}',
      '.kvm-end{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;box-shadow:0 3px 10px rgba(0,0,0,.35)}',
      '.kvm-dt{position:relative;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;box-shadow:0 4px 12px rgba(0,0,0,.35)}',
      '.kvm-bub{position:absolute;bottom:calc(100% + 10px);left:50%;transform:translateX(-50%);white-space:nowrap;padding:4px 9px;border-radius:8px;font:500 12px Poppins,system-ui,sans-serif}',
      '.kvm-bub::after{content:"";position:absolute;top:100%;left:50%;width:8px;height:8px;background:inherit;transform:translate(-50%,-50%) rotate(45deg)}',
      '.kvm-me{width:16px;height:16px;border-radius:50%;border:3px solid #fff;box-sizing:border-box;box-shadow:0 0 0 6px rgba(47,140,255,.25)}',
      '@keyframes kvm-pulse{0%{transform:scale(.6);opacity:.5}100%{transform:scale(1.6);opacity:0}}'
    ].join('\n');
    doc.head.appendChild(s);
  }
  var STORE_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l1-5h16l1 5M4 9v11h16V9M9 20v-6h6v6"/></svg>';
  var FLAG_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 22V4M4 4h13l-2 4 2 4H4"/></svg>';
  var END_GREEN = '#22C55E'; // dizayndagi "Rejada" rangi (yuklash joyi)
  var TRUCK_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 3h15v13H1zM16 8h4l3 3v5h-7V8zM5.5 21a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM18.5 21a2.5 2.5 0 100-5 2.5 2.5 0 000 5z"/></svg>';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }
  function tip(c, title, sub) {
    return '<div class="kvm-tip" style="background:' + c.bg + ';color:' + c.ink + ';box-shadow:' + c.up + '"><b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>';
  }

  // ── mapcn oqim animatsiyasi (tanlangan reys chizig'i bo'ylab) ──
  var DASH = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0],
    [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]];
  var animStep = -1, animOn = false;
  function animate(ts) {
    var any = false, step = Math.floor((ts || 0) / 60) % DASH.length;
    Object.keys(maps).forEach(function (id) {
      var m = maps[id];
      if (!m.ready || !m.hasSel) return;
      any = true;
      if (step !== animStep && m.map.getLayer('kv-flow') && !doc.hidden) m.map.setPaintProperty('kv-flow', 'line-dasharray', DASH[step]);
    });
    animStep = step;
    if (any) root.requestAnimationFrame(animate); else animOn = false;
  }
  function kick() { if (!animOn) { animOn = true; root.requestAnimationFrame(animate); } }

  // ── Bitta xarita nusxasi ──
  var maps = {};
  var EMPTY = { type: 'FeatureCollection', features: [] };
  function line(coords, props) { return { type: 'Feature', properties: props || {}, geometry: { type: 'LineString', coordinates: coords } }; }

  function Inst(el, id) {
    this.el = el; this.id = id; this.map = null; this.ready = false; this.scene = null; this.c = null; this.styleKey = '';
    this.markers = []; this.fitKey = null; this.hasSel = false; this.failed = false;
  }
  Inst.prototype.start = function (c) {
    var self = this;
    css();
    self.el.classList.add('kvm');
    var ml;
    loadLib().then(function (lib) { ml = lib; return ml ? loadBase() : null; }).then(function (base) {
      if (!ml || !self.el.isConnected) { self.failed = !ml; return; }
      self.base = base;
      self.c = c; self.styleKey = c.mapBg + c.t;
      var sc = self.scene || {};
      try {
        self.map = new ml.Map({ container: self.el, style: recolor(self.base, c), bounds: UZ_BOUNDS, fitBoundsOptions: { padding: 24 },
          attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false,
          cooperativeGestures: !!sc.mobile, scrollZoom: true, renderWorldCopies: false, maxZoom: 16, minZoom: 3 });
      } catch (e) { self.failed = true; return; }
      self.map.touchZoomRotate && self.map.touchZoomRotate.disableRotation();
      self.map.on('style.load', function () { self.layers(); self.ready = true; self.draw(true); });
    });
  };
  Inst.prototype.layers = function () {
    var m = this.map, c = this.c;
    if (!m.getSource('kv-routes')) m.addSource('kv-routes', { type: 'geojson', data: EMPTY });
    if (!m.getSource('kv-sel')) m.addSource('kv-sel', { type: 'geojson', data: EMPTY });
    if (!m.getSource('kv-trail')) m.addSource('kv-trail', { type: 'geojson', data: EMPTY });
    if (!m.getSource('kv-left')) m.addSource('kv-left', { type: 'geojson', data: EMPTY });
    if (!m.getSource('kv-done')) m.addSource('kv-done', { type: 'geojson', data: EMPTY });
    var lay = { 'line-join': 'round', 'line-cap': 'round' };
    if (!m.getLayer('kv-routes')) m.addLayer({ id: 'kv-routes', type: 'line', source: 'kv-routes', layout: lay,
      paint: { 'line-color': ['get', 'color'], 'line-width': 2, 'line-opacity': 0.65 } });
    if (!m.getLayer('kv-sel-glow')) m.addLayer({ id: 'kv-sel-glow', type: 'line', source: 'kv-sel', layout: lay,
      paint: { 'line-color': ['get', 'color'], 'line-width': 9, 'line-opacity': 0.18 } });
    if (!m.getLayer('kv-sel')) m.addLayer({ id: 'kv-sel', type: 'line', source: 'kv-sel', layout: lay,
      paint: { 'line-color': ['get', 'color'], 'line-width': 3 } });
    if (!m.getLayer('kv-trail')) m.addLayer({ id: 'kv-trail', type: 'line', source: 'kv-trail', layout: lay,
      paint: { 'line-color': c.t, 'line-width': 3.5, 'line-opacity': 0.95 } });
    // Yetkazishni kuzatish: qolgan yo'l (xira) va bosib o'tilgan yo'l (asosiy rang, qalin)
    if (!m.getLayer('kv-left')) m.addLayer({ id: 'kv-left', type: 'line', source: 'kv-left', layout: lay,
      paint: { 'line-color': c.mut, 'line-width': 5.2, 'line-opacity': 0.5 } });
    if (!m.getLayer('kv-done')) m.addLayer({ id: 'kv-done', type: 'line', source: 'kv-done', layout: lay,
      paint: { 'line-color': c.t, 'line-width': 6, 'line-opacity': 0.95 } });
    if (!m.getLayer('kv-flow')) m.addLayer({ id: 'kv-flow', type: 'line', source: 'kv-sel', layout: { 'line-cap': 'butt' },
      paint: { 'line-color': '#FFFFFF', 'line-opacity': 0.8, 'line-width': 1.6, 'line-dasharray': DASH[0] } });
  };
  /** Sahna: { routes:[{id,from,to,color,title,sub,sel}], hubs:[{name,lng,lat,count,primary}], trucks:[{lng,lat,title,sub,stale}],
      trail:[[lng,lat]], me:{lng,lat}, fitKey, mobile, maxZoom } */
  Inst.prototype.set = function (scene, c) {
    this.scene = scene || { routes: [], hubs: [], trucks: [] };
    if (!this.map) { if (!this.started) { this.started = true; this.start(c); } return; }
    var key = c.mapBg + c.t;
    if (key !== this.styleKey) {
      // Kun/tun: asos uslub qayta bo'yaladi, o'z qatlamlarimiz 'style.load' da qayta qo'shiladi
      this.styleKey = key; this.c = c; this.ready = false;
      this.map.setStyle(recolor(this.base, c));
      return;
    }
    this.c = c;
    if (this.ready) this.draw(false);
  };
  Inst.prototype.draw = function (first) {
    var m = this.map, s = this.scene || {}, c = this.c, ml = root.maplibregl, self = this;
    var routes = s.routes || [], sel = routes.filter(function (r) { return r.sel; });
    var arc = function (r) { return line(buildArcCoordinates(r.from, r.to, 0.3, 64), { color: r.color || c.t, title: r.title || '' }); };
    m.getSource('kv-routes').setData({ type: 'FeatureCollection', features: routes.filter(function (r) { return !r.sel; }).map(arc) });
    m.getSource('kv-sel').setData({ type: 'FeatureCollection', features: sel.map(arc) });
    m.getSource('kv-trail').setData(s.trail && s.trail.length > 1 ? { type: 'FeatureCollection', features: [line(s.trail)] } : EMPTY);
    if (m.getLayer('kv-trail')) m.setPaintProperty('kv-trail', 'line-color', c.t);
    var tk = s.tracker;
    if (tk) {
      var pts = buildArcCoordinates(tk.from, tk.to, 0.3, 128), cut = Math.max(0, Math.min(pts.length - 1, Math.round((tk.frac || 0) * (pts.length - 1))));
      m.getSource('kv-done').setData(cut > 0 ? { type: 'FeatureCollection', features: [line(pts.slice(0, cut + 1))] } : EMPTY);
      m.getSource('kv-left').setData(cut < pts.length - 1 ? { type: 'FeatureCollection', features: [line(pts.slice(cut))] } : EMPTY);
      if (m.getLayer('kv-done')) m.setPaintProperty('kv-done', 'line-color', c.t);
      if (m.getLayer('kv-left')) m.setPaintProperty('kv-left', 'line-color', c.mut);
    } else {
      m.getSource('kv-done').setData(EMPTY); m.getSource('kv-left').setData(EMPTY);
    }
    this.hasSel = sel.length > 0;
    if (this.hasSel) kick();

    // Markerlar: belgisi (kalit) o'zgarmasa qayta yaratilmaydi — tooltip ochiq turgan bo'lsa yopilib ketmasin
    var mk = JSON.stringify([s.hubs, s.trucks, s.me, tk, c.bg, c.t]);
    if (mk !== this.mkKey) {
      this.mkKey = mk;
      this.markers.forEach(function (x) { x.remove(); });
      this.markers = [];
      (s.hubs || []).forEach(function (h) {
        var el = doc.createElement('div');
        el.className = 'kvm-pin';
        el.innerHTML = '<div class="kvm-hub' + (h.primary ? '' : ' kvm-sm') + '"></div>' +
          (h.label ? '<div class="kvm-lbl" style="color:' + c.mapTxt + ';-webkit-text-stroke:3px ' + c.mapHalo + '">' + esc(h.name) + '</div>' +
            '<div class="kvm-lbl" style="color:' + c.mapTxt + '">' + esc(h.name) + '</div>' : '') +
          tip(c, h.name, h.sub);
        self.markers.push(new ml.Marker({ element: el }).setLngLat([h.lng, h.lat]).addTo(m));
      });
      (s.trucks || []).forEach(function (t) {
        var el = doc.createElement('div');
        el.className = 'kvm-pin';
        el.innerHTML = '<div class="kvm-truck' + (t.stale ? ' kvm-stale' : '') + '" style="background:' + (t.color || c.t) + '">' + TRUCK_SVG + '</div>' + tip(c, t.title, t.sub);
        self.markers.push(new ml.Marker({ element: el }).setLngLat([t.lng, t.lat]).addTo(m));
      });
      if (tk) {
        var end = function (p, bg, svg, title, sub) {
          var el = doc.createElement('div');
          el.className = 'kvm-pin';
          el.innerHTML = '<div class="kvm-end" style="background:' + bg + '">' + svg + '</div>' + tip(c, title, sub);
          self.markers.push(new ml.Marker({ element: el }).setLngLat(p).addTo(m));
        };
        end(tk.from, END_GREEN, STORE_SVG, tk.fromName || 'Yuklash joyi', 'Yuklash joyi');
        end(tk.to, c.warn, FLAG_SVG, tk.toName || 'Manzil', 'Topshirish joyi');
        var at = tk.pos || pointOnArc(tk.from, tk.to, 0.3, tk.frac || 0);
        var dt = doc.createElement('div');
        dt.innerHTML = '<div class="kvm-dt" style="background:' + c.t + '">' + TRUCK_SVG.replace(/width="12" height="12"/, 'width="16" height="16"') +
          (tk.label ? '<div class="kvm-bub" style="background:' + c.bg + ';color:' + c.ink + ';box-shadow:' + c.up + '">' + esc(tk.label) + '</div>' : '') + '</div>';
        self.markers.push(new ml.Marker({ element: dt }).setLngLat(at).addTo(m));
      }
      if (s.me) {
        var me = doc.createElement('div');
        me.className = 'kvm-pin';
        me.innerHTML = '<div class="kvm-me" style="background:' + c.t + '"></div>' + tip(c, 'Siz shu yerdasiz', s.me.sub || '');
        self.markers.push(new ml.Marker({ element: me }).setLngLat([s.me.lng, s.me.lat]).addTo(m));
      }
    }

    // Ko'rinish: ma'lumot to'plami o'zgargandagina moslanadi (foydalanuvchi surgan/kattalashtirgan joy saqlanadi)
    var fk = s.fitKey || '';
    if (first || fk !== this.fitKey) {
      this.fitKey = fk;
      var b = new ml.LngLatBounds(), n = 0;
      var add = function (p) { if (p) { b.extend(p); n++; } };
      (s.focus || []).forEach(add);
      if (!n) {
        routes.forEach(function (r) { add(r.from); add(r.to); });
        (s.trucks || []).forEach(function (t) { add([t.lng, t.lat]); });
        if (s.tracker) { add(s.tracker.from); add(s.tracker.to); }
        (s.trail || []).forEach(add);
        if (s.me) add([s.me.lng, s.me.lat]);
      }
      if (n >= 2) m.fitBounds(b, { padding: { top: 56, bottom: 56, left: 48, right: 64 }, maxZoom: s.maxZoom || 8, duration: first ? 0 : 600 });
      else if (n === 1) m.easeTo({ center: b.getCenter(), zoom: s.maxZoom || 9, duration: first ? 0 : 600 });
      else m.fitBounds(UZ_BOUNDS, { padding: 24, duration: first ? 0 : 600 });
    }
  };
  Inst.prototype.zoom = function (d) { if (this.map) this.map.zoomTo(this.map.getZoom() + d, { duration: 300 }); };
  Inst.prototype.remove = function () { try { if (this.map) this.map.remove(); } catch (e) { /* allaqachon o'chgan */ } this.markers = []; };

  // ── dc-runtime ulanishi: har chizishdan keyin sahifadagi xarita konteynerlarini yangilash ──
  function sync(host, vals, comp) {
    var c = vals && vals.c;
    if (!c) return;
    Object.keys(maps).forEach(function (k) { if (!maps[k].el.isConnected) { maps[k].remove(); delete maps[k]; } });
    var els = host.querySelectorAll('[data-kv-map]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], id = el.getAttribute('data-kv-map');
      var inst = maps[id];
      if (!inst || inst.el !== el) { if (inst) inst.remove(); inst = maps[id] = new Inst(el, id); }
      var fn = root.KVMapData && root.KVMapData[id];
      var scene = null;
      try { scene = fn ? fn(vals, comp) : null; } catch (e) { console.error('KVMap ' + id + ':', e); }
      inst.set(scene, c);
    }
  }
  function zoom(d) { Object.keys(maps).forEach(function (k) { if (maps[k].el.isConnected) maps[k].zoom(d); }); }

  // Dizayndagi +/− tugmalari SVG'ni kattalashtirardi (state.mz) — endi haqiqiy xaritani kattalashtiradi
  if (typeof root.themeVals === 'function') {
    var orig = root.themeVals;
    root.themeVals = function (self) {
      var v = orig(self);
      v.mapZoom = '';
      v.zoomIn = function () { zoom(1); };
      v.zoomOut = function () { zoom(-1); };
      return v;
    };
  }
  if (root.DC && root.DC.afterRender) root.DC.afterRender(sync);

  root.KVMap = { sync: sync, zoom: zoom, buildArcCoordinates: buildArcCoordinates, pointOnArc: pointOnArc, recolor: recolor, _maps: maps };
})(typeof window !== 'undefined' ? window : globalThis);
