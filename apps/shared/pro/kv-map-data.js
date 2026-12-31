/**
 * Panel xaritalari uchun ma'lumot: shablon qiymatlari (renderVals) → kv-map.js sahnasi.
 *
 * Har bir xarita konteyneri id'si (build-panels.js beradi) shu yerda bitta funksiyaga ega. Funksiyalar dizayn
 * (namuna) va jonli rejimda bir xil ishlaydi: ikkalasida ham buyurtma ko'rinishi { id, fr, to, t, prog, drv, plate }.
 * Jonli rejimda live.js har buyurtmaga `geo` qo'shadi:
 *   geo.pos   — haydovchining oxirgi joylashuvi { lat, lng, at } (Mini App yoki Telegram jonli joylashuvi)
 *   geo.trail — reys izi [{ lat, lng }] (GET /orders/:id/track)
 *   geo.late  — kechikmoqda (yetkazish vaqti o'tgan, yetkazilmagan)
 *   geo.me    — haydovchi ilovasida: telefonning o'z joylashuvi
 * Namuna rejimida (geo yo'q) mashina reys foiziga qarab yo'l ustida ko'rsatiladi, xuddi dizayndagidek.
 */
(function (root) {
  'use strict';
  var GREEN = '#22C55E', AMBER = '#F59E0B'; // dizayndagi "Rejada" va "Kechikmoqda" ranglari
  var STALE_MIN = 30;

  function place(name) { return root.KVPlaces ? root.KVPlaces.find(name) : null; }
  function xy(name) { var p = place(name); return p ? [p.lng, p.lat] : null; }
  function ll(p) { return p && isFinite(p.lat) && isFinite(p.lng) && p.lat !== null ? [Number(p.lng), Number(p.lat)] : null; }
  function ago(iso) {
    if (!iso) return '';
    var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'hozirgina';
    if (m < 60) return m + ' daq oldin';
    var h = Math.round(m / 60);
    return h < 24 ? h + ' soat oldin' : Math.round(h / 24) + ' kun oldin';
  }
  function color(o, c) {
    if (o.geo && o.geo.late) return AMBER;
    return o.t === 'plan' ? GREEN : o.t === 'warn' ? AMBER : c.t;
  }
  var ST = { go: "Yo'lda", load: 'Yuklanmoqda', plan: 'Rejada', warn: "Haydovchi yo'q", done: 'Yetkazildi' };

  function route(o, c, sel) {
    var from = xy(o.fr), to = xy(o.to);
    if (!from || !to || (from[0] === to[0] && from[1] === to[1])) return null;
    return { id: o.id, from: from, to: to, color: sel ? c.t : color(o, c), sel: !!sel,
      title: o.fr + ' → ' + o.to + ' · ' + (o.geo && o.geo.late ? 'Kechikmoqda' : ST[o.t] || '') };
  }
  /** Mashina: jonli GPS bo'lsa haqiqiy joyida; namuna rejimida reys foiziga qarab yoy ustida */
  function truck(o, c, r) {
    var sub = [o.plate, o.drv].filter(Boolean).join(' · ');
    if (o.t !== 'go' && o.t !== 'load') return null;
    if (o.geo) {
      var p = ll(o.geo.pos);
      if (!p) return null;
      var age = o.geo.pos.at ? (Date.now() - new Date(o.geo.pos.at).getTime()) / 60000 : 0;
      return { lng: p[0], lat: p[1], stale: age > STALE_MIN, color: color(o, c),
        title: o.id + ' · ' + o.fr + ' → ' + o.to, sub: (sub ? sub + ' · ' : '') + 'GPS ' + ago(o.geo.pos.at) };
    }
    if (!r) return null;
    var q = root.KVMap.pointOnArc(r.from, r.to, 0.3, (o.prog || 0) / 100);
    return { lng: q[0], lat: q[1], color: c.t, title: 'Mashina · ' + o.fr + ' → ' + o.to, sub: sub };
  }
  function trail(o) { return o && o.geo && o.geo.trail ? o.geo.trail.map(ll).filter(Boolean) : []; }
  /** Hab nuqtalari: reyslardagi shaharlar, reyslar soni bilan; eng ko'p reysli 5 tasi nomi bilan */
  function hubs(orders) {
    var by = {};
    orders.forEach(function (o) {
      [o.fr, o.to].forEach(function (n) {
        var p = place(n);
        if (!p) return;
        (by[p.name] = by[p.name] || { name: p.name, lng: p.lng, lat: p.lat, count: 0 }).count++;
      });
    });
    var list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.count - a.count; });
    var max = list.length ? list[0].count : 0;
    return list.map(function (h, i) {
      return { name: h.name, lng: h.lng, lat: h.lat, primary: h.count >= Math.max(2, max / 2) || i < 3, label: i < 5, sub: h.count + ' ta reys' };
    });
  }
  function scene(orders, selId, c, opts) {
    var routes = [], trucks = [], selO = null, selR = null;
    orders.forEach(function (o) {
      var isSel = o.id === selId;
      var r = route(o, c, isSel);
      if (isSel) { selO = o; selR = r; }
      if (r) routes.push(r);
      if (isSel || opts.allTrucks) { var tk = truck(o, c, r); if (tk) trucks.push(tk); }
    });
    var tr = trail(selO);
    var focus = null;
    if (opts.focusSel && selR) {
      focus = [selR.from, selR.to].concat(tr);
      trucks.forEach(function (t) { focus.push([t.lng, t.lat]); });
    }
    return { routes: routes, trucks: trucks, trail: tr, hubs: hubs(orders), focus: focus, maxZoom: opts.maxZoom || 8, fitKey: opts.fitKey };
  }
  function idKey(list) { return list.map(function (o) { return o.id; }).sort().join(','); }

  function driver(v, comp, near) {
    var t = v.trip, c = v.c, step = comp && comp.state ? comp.state.step || 0 : 0;
    if (!t || !t.id) return null;
    var r = route(Object.assign({}, t, { t: 'go' }), c, true);
    var hubsL = [];
    var pf = place(t.fr), pt = place(t.to);
    if (pf) hubsL.push({ name: pf.name, lng: pf.lng, lat: pf.lat, primary: true, label: true, sub: 'Yuklash joyi' });
    if (pt && pt !== pf) hubsL.push({ name: pt.name, lng: pt.lng, lat: pt.lat, primary: true, label: true, sub: 'Topshirish joyi' });
    var me = t.geo ? ll(t.geo.me) : null;
    var trucks = [];
    if (!t.geo && r) {
      // Namuna: bosqichga qarab (0–1: yuklash joyida, 2: yo'lda, 3–4: manzilda)
      var k = step >= 3 ? 1 : step === 2 ? 0.45 : 0;
      var q = root.KVMap.pointOnArc(r.from, r.to, 0.3, k);
      trucks.push({ lng: q[0], lat: q[1], color: c.t, title: 'Siz · ' + t.fr + ' → ' + t.to, sub: t.cargo || '' });
    }
    var tr = trail(t);
    return { routes: r ? [r] : [], hubs: hubsL, trucks: trucks, trail: tr,
      me: me ? { lng: me[0], lat: me[1], sub: t.geo.meAt ? 'GPS ' + ago(t.geo.meAt) : '' } : null,
      focus: near && me ? [me] : null, maxZoom: near && me ? 12 : 9, fitKey: (near ? 'loc:' : 'trip:') + t.id + (me ? ':me' : ''), mobile: true };
  }

  root.KVMapData = {
    // Dispetcher · Buyurtmalar: tanlangan buyurtma xaritasi (qolgan reyslar xira, tanlangani nurli, mashina va iz)
    'disp-sel': function (v) {
      if (!v.hasSel || !v.sel || !v.sel.id) return null;
      var list = (v.orders || []).filter(function (o) { return o.t !== 'done' || o.id === v.sel.id; });
      if (!list.some(function (o) { return o.id === v.sel.id; })) list = list.concat([v.sel]);
      return scene(list, v.sel.id, v.c, { focusSel: true, fitKey: 'sel:' + v.sel.id });
    },
    // Dispetcher · Xarita: korxonaning barcha faol reyslari va yo'ldagi mashinalar (logistics-network)
    'disp-net': function (v) {
      var list = v.live || [];
      return scene(list, v.mapSel && v.mapSel.id, v.c, { allTrucks: true, fitKey: 'net:' + idKey(list) });
    },
    // Yuk beruvchi · Kuzatish: tanlangan yuk nurli, boshqa yo'ldagi yuklar xira
    'yuk-track': function (v) {
      var tr = v.tr;
      if (!tr || !tr.id) return null;
      var o = Object.assign({}, tr, { t: 'go' });
      var stops = (v.stops || []).length;
      // Namuna: bosqichga qarab foiz (dizayndagi "Hozir shu yerda" nuqtasi)
      if (!o.geo && stops > 1) o.prog = Math.round(Math.min(tr.prog || 0, stops - 1) / (stops - 1) * 100);
      var list = (v.live || []).map(function (l) { return l.id === tr.id ? o : { id: l.id, fr: l.fr, to: l.to, t: 'go', geo: l.geo }; });
      if (!list.some(function (x) { return x.id === tr.id; })) list.push(o);
      return scene(list, tr.id, v.c, { focusSel: true, fitKey: 'yuk:' + tr.id });
    },
    // Haydovchi · Reys kartasi: joriy reys yo'li va mashina (telefonning o'z joylashuvi)
    'drv-trip': function (v, comp) { return driver(v, comp, false); },
    // Haydovchi · Joylashuv: o'z joyi yaqinroq ko'rinadi
    'drv-loc': function (v, comp) { return driver(v, comp, true); },
  };
  root.KVMapData.__test = { route: route, truck: truck, hubs: hubs, scene: scene };
})(typeof window !== 'undefined' ? window : globalThis);
