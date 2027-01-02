/**
 * Karvandor DC runtime — "Professional" dizayn shablonlarini o'zgartirmasdan brauzerda chizadi.
 *
 * Dizayn fayllari (design/pro/R-*.dc.html) ikki qismdan iborat:
 *   1) shablon: oddiy HTML + {{yo'l}} bog'lamalar, <sc-if value>, <sc-for list as>, onClick/onChange/... hodisalar;
 *   2) mantiq: `class Component extends DCLogic` — state, setState, renderVals() (shablon uchun qiymatlar).
 *
 * Bu fayl shu ikkalasini bog'laydi: shablonni bir marta tahlil qiladi, har setState'dan keyin
 * renderVals() natijasi bilan virtual daraxt quradi va haqiqiy DOM'ni faqat farqlari bo'yicha yangilaydi
 * (fokus, kursor va surilayotgan tugma saqlanadi). Tashqi kutubxona kerak emas.
 *
 * Node'da (testlar) ham ishlaydi: module.exports orqali parse/build/mount funksiyalari beriladi.
 */
(function (root) {
  'use strict';

  var VOID = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, source: 1, track: 1, wbr: 1 };
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00A0', middot: '\u00B7', rarr: '\u2192', larr: '\u2190', mdash: '\u2014', ndash: '\u2013', hellip: '\u2026', times: '\u00D7', laquo: '\u00AB', raquo: '\u00BB' };

  function decode(s) {
    if (s.indexOf('&') < 0) return s;
    return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (m, e) {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      var v = ENT[e.toLowerCase()];
      return v === undefined ? m : v;
    });
  }

  // ── 1. Shablonni tahlil qilish (o'z tokenizerimiz: <sc-for> jadval/select ichida ham joyida qoladi) ──
  function parse(html) {
    var rootNode = { tag: '#root', attrs: [], kids: [] };
    var stack = [rootNode];
    var i = 0, n = html.length;
    function top() { return stack[stack.length - 1]; }
    while (i < n) {
      if (html.startsWith('<!--', i)) { var ce = html.indexOf('-->', i + 4); i = ce < 0 ? n : ce + 3; continue; }
      if (html[i] === '<' && html[i + 1] === '/') {
        var end = html.indexOf('>', i);
        var name = html.slice(i + 2, end).trim().toLowerCase();
        for (var k = stack.length - 1; k > 0; k--) { if (stack[k].tag.toLowerCase() === name) { stack.length = k; break; } }
        i = end + 1; continue;
      }
      if (html[i] === '<' && /[a-zA-Z!]/.test(html[i + 1] || '')) {
        if (html[i + 1] === '!') { i = html.indexOf('>', i) + 1; continue; } // <!doctype>
        var j = i + 1;
        while (j < n && /[^\s/>]/.test(html[j])) j++;
        var tag = html.slice(i + 1, j);
        var attrs = [];
        for (;;) {
          while (j < n && /\s/.test(html[j])) j++;
          if (j >= n || html[j] === '>' || (html[j] === '/' && html[j + 1] === '>')) break;
          var a0 = j;
          while (j < n && /[^\s=>]/.test(html[j]) && !(html[j] === '/' && html[j + 1] === '>')) j++;
          var an = html.slice(a0, j), av = '';
          while (j < n && /\s/.test(html[j])) j++;
          if (html[j] === '=') {
            j++;
            while (j < n && /\s/.test(html[j])) j++;
            var q = html[j];
            if (q === '"' || q === "'") { var qe = html.indexOf(q, j + 1); av = html.slice(j + 1, qe); j = qe + 1; }
            else { var v0 = j; while (j < n && /[^\s>]/.test(html[j])) j++; av = html.slice(v0, j); }
          }
          if (an) attrs.push([an, decode(av)]);
        }
        var selfClose = html[j] === '/';
        var gt = html.indexOf('>', j);
        var node = { tag: tag, attrs: attrs, kids: [] };
        top().kids.push(node);
        i = gt + 1;
        var low = tag.toLowerCase();
        if (low === 'style' || low === 'script') {
          var close = html.toLowerCase().indexOf('</' + low, i);
          node.kids.push({ text: html.slice(i, close) });
          i = html.indexOf('>', close) + 1;
          continue;
        }
        if (!selfClose && !VOID[low]) stack.push(node);
        continue;
      }
      var t = html.indexOf('<', i + 1);
      if (t < 0) t = n;
      top().kids.push({ text: decode(html.slice(i, t)) });
      i = t;
    }
    return rootNode;
  }

  // ── 2. Bog'lamalarni hisoblash ──
  var ONE = /^\{\{\s*([^{}]+?)\s*\}\}$/;
  function lookup(expr, scope) {
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    var parts = expr.split('.');
    var cur = scope;
    while (cur && !Object.prototype.hasOwnProperty.call(cur.v, parts[0]) && cur.up) cur = cur.up;
    var val = cur ? cur.v[parts[0]] : undefined;
    for (var p = 1; p < parts.length; p++) { if (val == null) return undefined; val = val[parts[p]]; }
    return val;
  }
  function interp(str, scope) {
    var m = ONE.exec(str);
    if (m) return lookup(m[1], scope);
    if (str.indexOf('{{') < 0) return str;
    return str.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, function (_, e) { var v = lookup(e, scope); return v == null || v === false ? '' : String(v); });
  }
  function truthy(v) { return Array.isArray(v) ? v.length > 0 : !!v; }

  var EVENT = { onclick: 'click', onkeydown: 'keydown', onkeyup: 'keyup', oninput: 'input', onsubmit: 'submit', onfocus: 'focus', onblur: 'blur',
    onpointerdown: 'pointerdown', onpointermove: 'pointermove', onpointerup: 'pointerup', onpointercancel: 'pointercancel',
    onmouseenter: 'mouseenter', onmouseleave: 'mouseleave', ondragover: 'dragover', ondrop: 'drop' };
  var TEXTY = { text: 1, search: 1, email: 1, tel: 1, url: 1, password: 1, number: 1, '': 1 };

  // Jonli rejim: renderVals().__text = [[namunaMatn, haqiqiyMatn], ...] — shablondagi o'zgarmas
  // (bog'lanmagan) matn va atributlardagi namuna qiymatlarni almashtiradi. Dizayn rejimida bo'sh.
  var TMAP = null;
  function sub(s) {
    if (!TMAP || typeof s !== 'string') return s;
    for (var i = 0; i < TMAP.length; i++) {
      var f = TMAP[i][0], t = TMAP[i][1];
      if (!f) continue;
      if (TMAP[i][2]) { if (s.trim() === f) s = s.replace(f, t); } // [f, t, true]: faqat butun matn mos kelsa
      else if (s.indexOf(f) >= 0) s = s.split(f).join(t);
    }
    return s;
  }

  // Ko'p tillilik (apps/shared/pro/intl.js): root.DC_TRANSLATE berilgan va faol bo'lsa, matn tugunlari va
  // placeholder/aria-label/title/alt atributlari shu funksiyadan o'tadi. <option> ichidagi matn o'zgarmaydi
  // (qiymati serverga boradi). O'zbekcha (asl) tilda I18N = null, chizish avvalgidek.
  var I18N = null;
  // Jonli rejim: renderVals().__post(matn) — bog'lamali matn yig'ilgandan keyin (masalan, valyuta belgisi: intl.js KI.fix)
  var POST = null;
  var I18N_ATTR = { placeholder: 1, 'aria-label': 1, title: 1, alt: 1 };

  function attrOf(node, name) { for (var a = 0; a < node.attrs.length; a++) if (node.attrs[a][0] === name) return node.attrs[a][1]; return null; }

  // Shablon + qiymatlar → virtual tugunlar ro'yxati
  function build(node, scope, svg, noT) {
    var out = [];
    for (var k = 0; k < node.kids.length; k++) {
      var c = node.kids[k];
      if (c.text !== undefined) {
        var tv = TMAP && c.text.indexOf('{{') < 0 ? sub(c.text) : interp(c.text, scope);
        if (POST && typeof tv === 'string' && c.text.indexOf('{{') >= 0) tv = POST(tv);
        if (tv !== '' && tv != null && tv !== false) out.push(I18N && !noT ? I18N(String(tv)) : String(tv));
        continue;
      }
      var low = c.tag.toLowerCase();
      if (low === 'sc-if') {
        if (truthy(interp(attrOf(c, 'value') || '', scope))) out.push.apply(out, build(c, scope, svg, noT));
        continue;
      }
      if (low === 'sc-for') {
        var list = interp(attrOf(c, 'list') || '', scope);
        var as = attrOf(c, 'as') || 'item';
        if (Array.isArray(list)) {
          for (var li = 0; li < list.length; li++) {
            var loc = {}; loc[as] = list[li];
            out.push.apply(out, build(c, { v: loc, up: scope }, svg, noT));
          }
        }
        continue;
      }
      var isSvg = svg || low === 'svg';
      var v = { t: isSvg ? c.tag : low, svg: isSvg, a: {}, p: {}, e: {}, c: null };
      var type = (attrOf(c, 'type') || '').toLowerCase();
      for (var ai = 0; ai < c.attrs.length; ai++) {
        var an = c.attrs[ai][0], raw = c.attrs[ai][1], lowA = an.toLowerCase();
        if (lowA.indexOf('hint-placeholder') === 0) continue;
        if (lowA.slice(0, 2) === 'on' && raw.indexOf('{{') >= 0) {
          var fn = interp(raw, scope);
          if (typeof fn !== 'function') continue;
          var evt = EVENT[lowA];
          if (lowA === 'onchange') evt = (low === 'textarea' || (low === 'input' && TEXTY[type])) ? 'input' : 'change';
          if (evt) v.e[evt] = fn;
          continue;
        }
        var val = TMAP && lowA !== 'style' && raw.indexOf('{{') < 0 ? sub(raw) : interp(raw, scope);
        if (lowA === 'value' && (low === 'input' || low === 'select' || low === 'textarea')) { v.p.value = val == null ? '' : String(val); continue; }
        if (lowA === 'checked' || lowA === 'disabled' || lowA === 'selected' || lowA === 'readonly' || lowA === 'required') {
          if (val === false || val == null || val === 'false') { if (lowA === 'checked') v.p.checked = false; continue; }
          v.a[lowA] = ''; if (lowA === 'checked') v.p.checked = true; continue;
        }
        if (val === false || val == null) continue;
        if (I18N && I18N_ATTR[lowA]) val = I18N(String(val));
        v.a[isSvg ? an : lowA] = String(val);
      }
      if (low === 'style' || low === 'script') v.c = c.kids.length ? [c.kids[0].text] : [];
      else v.c = build(c, scope, isSvg && low !== 'foreignobject', noT || low === 'option');
      out.push(v);
    }
    return out;
  }

  // ── 3. DOM'ni yangilash (indeks bo'yicha solishtirish) ──
  function create(v, doc) {
    if (typeof v === 'string') return doc.createTextNode(v);
    var el = v.svg ? doc.createElementNS(SVG_NS, v.t) : doc.createElement(v.t);
    el.__v = { t: v.t, a: {}, p: {}, e: {} };
    update(el, v, doc);
    return el;
  }
  function listener(ev) { var h = ev.currentTarget.__v && ev.currentTarget.__v.e[ev.type]; if (h) h(ev); }
  function update(el, v, doc) {
    var o = el.__v;
    for (var a in o.a) if (!(a in v.a)) el.removeAttribute(a);
    for (var b in v.a) if (o.a[b] !== v.a[b]) el.setAttribute(b, v.a[b]);
    for (var e in v.e) if (!o.e[e]) el.addEventListener(e, listener);
    for (var e2 in o.e) if (!v.e[e2]) el.removeEventListener(e2, listener);
    patch(el, v.c, doc);
    if ('value' in v.p && el.value !== v.p.value) el.value = v.p.value;
    if ('checked' in v.p && el.checked !== v.p.checked) el.checked = v.p.checked;
    el.__v = v;
  }
  function same(node, v) {
    if (typeof v === 'string') return node.nodeType === 3;
    return node.nodeType === 1 && node.__v && node.__v.t === v.t;
  }
  function patch(parent, list, doc) {
    var kids = parent.childNodes;
    for (var i = 0; i < list.length; i++) {
      var v = list[i], node = kids[i];
      if (!node) { parent.appendChild(create(v, doc)); continue; }
      if (!same(node, v)) { parent.replaceChild(create(v, doc), node); continue; }
      if (typeof v === 'string') { if (node.nodeValue !== v) node.nodeValue = v; }
      else update(node, v, doc);
    }
    while (kids.length > list.length) parent.removeChild(parent.lastChild);
  }

  // ── 4. Komponent bazasi (dizayn fayllaridagi `extends DCLogic`) ──
  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(patchObj, cb) {
      var p = typeof patchObj === 'function' ? patchObj(this.state, this.props) : patchObj;
      this.state = Object.assign({}, this.state, p);
      if (this.__schedule) this.__schedule(cb);
    }
    componentDidMount() {}
    componentWillUnmount() {}
    renderVals() { return {}; }
  }

  /**
   * Shablonni `host` ichiga chizadi. `<helmet>` ichidagi link/style <head>'ga ko'chiriladi.
   * Qaytaradi: { comp, render, destroy }.
   */
  function mount(host, templateText, Comp, props) {
    var doc = host.ownerDocument;
    var tree = parse(templateText);
    var xdc = tree.kids.filter(function (k) { return k.tag && k.tag.toLowerCase() === 'x-dc'; })[0] || tree;
    var body = { tag: '#body', attrs: [], kids: [] };
    xdc.kids.forEach(function (k) {
      if (k.tag && k.tag.toLowerCase() === 'helmet') {
        var head = doc.head || doc.getElementsByTagName('head')[0];
        build(k, { v: {} }).forEach(function (v) { if (typeof v !== 'string') head.appendChild(create(v, doc)); });
      } else body.kids.push(k);
    });
    var comp = new Comp(props || {});
    var queued = false, cbs = [], dead = false;
    function render() {
      queued = false;
      if (dead) return;
      var vals = comp.renderVals() || {};
      TMAP = Array.isArray(vals.__text) && vals.__text.length ? vals.__text : null;
      var tr = root.DC_TRANSLATE;
      I18N = typeof tr === 'function' && (!tr.active || tr.active()) ? tr : null;
      POST = typeof vals.__post === 'function' ? vals.__post : null;
      try { patch(host, build(body, { v: vals }), doc); } finally { TMAP = null; I18N = null; POST = null; }
      var list = cbs; cbs = [];
      list.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
    }
    comp.__schedule = function (cb) {
      if (cb) cbs.push(cb);
      if (queued) return;
      queued = true;
      Promise.resolve().then(render);
    };
    render();
    comp.componentDidMount();
    return {
      comp: comp,
      render: render,
      destroy: function () { dead = true; comp.componentWillUnmount(); while (host.firstChild) host.removeChild(host.firstChild); },
    };
  }

  /** Sahifadagi standart joylashuv: <div id="app"> va <script type="text/x-dc-template" id="dc-template">. */
  function boot(Comp, props) {
    var doc = root.document;
    var app = mount(doc.getElementById('app'), doc.getElementById('dc-template').textContent, Comp, props);
    root.__dcApp = app;
    return app;
  }

  var api = { parse: parse, build: build, interp: interp, lookup: lookup, patch: patch, create: create, mount: mount, boot: boot, DCLogic: DCLogic };
  root.DC = api;
  root.DCLogic = DCLogic;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
