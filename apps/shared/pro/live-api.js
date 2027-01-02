/**
 * Professional panellar uchun API va kirish (dizayn shabloniga tegmaydi).
 *
 * Rejim:
 *   - ?namuna=1                     → dizayndagi namuna ma'lumotlar (taqdimot uchun)
 *   - Telegram ichida (initData)    → Telegram imzosi bilan kirish, jonli ma'lumot
 *   - DEMO server (config.demo)     → panelning demo foydalanuvchisi bilan kirish (?tg=... bilan boshqasi)
 *   - boshqa holat (oddiy brauzer)  → namuna ma'lumotlar + "Telegram orqali oching" eslatmasi
 */
(function (root) {
  'use strict';
  var CFG = root.KARVANDOR_CONFIG || { apiBase: '', demo: false };
  var TG = root.Telegram && root.Telegram.WebApp && root.Telegram.WebApp.initData ? root.Telegram.WebApp : null;
  var qs = new URLSearchParams(root.location ? root.location.search : '');
  var app = 'pro';
  var tokenKey = function () { return 'karvandor-' + app + '-token'; };

  function ApiError(status, msg, data) { this.status = status; this.message = msg; this.data = data; }
  ApiError.prototype = Object.create(Error.prototype);

  var KV = root.KV = { cfg: CFG, tg: TG, user: null, ApiError: ApiError };

  KV.mode = function () {
    if (qs.get('namuna') === '1') return 'namuna';
    if (TG && !CFG.demo) return 'live';
    if (CFG.demo) return 'live';
    return 'namuna';
  };

  KV.req = function (method, path, body, idem) {
    var headers = { 'Content-Type': 'application/json' };
    var t = root.localStorage.getItem(tokenKey());
    if (t) headers.Authorization = 'Bearer ' + t;
    if (idem) headers['Idempotency-Key'] = idem;
    return fetch(CFG.apiBase + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw new ApiError(0, "Server bilan aloqa yo'q. Internetni tekshiring."); })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (res.status === 401 && path.indexOf('/api/auth') !== 0) root.localStorage.removeItem(tokenKey());
          if (!res.ok) throw new ApiError(res.status, data.error || ('Xatolik (' + res.status + ')'), data);
          return data;
        });
      });
  };
  /** Fayl yuklab olish (masalan, CMR PDF): token bilan so'raydi va brauzerda saqlaydi */
  KV.download = function (path, filename) {
    var headers = {};
    var t = root.localStorage.getItem(tokenKey());
    if (t) headers.Authorization = 'Bearer ' + t;
    return fetch(CFG.apiBase + path, { method: 'GET', headers: headers })
      .catch(function () { throw new ApiError(0, "Server bilan aloqa yo'q. Internetni tekshiring."); })
      .then(function (res) {
        if (!res.ok) return res.json().catch(function () { return {}; }).then(function (d) { throw new ApiError(res.status, d.error || ('Xatolik (' + res.status + ')'), d); });
        return res.blob();
      })
      .then(function (blob) {
        var doc = root.document;
        if (!doc || !root.URL || !root.URL.createObjectURL) return blob;
        var url = root.URL.createObjectURL(blob);
        var a = doc.createElement('a');
        a.href = url; a.download = filename || 'karvandor.pdf'; a.rel = 'noopener';
        doc.body.appendChild(a); a.click(); doc.body.removeChild(a);
        setTimeout(function () { root.URL.revokeObjectURL(url); }, 30000);
        return blob;
      });
  };
  KV.get = function (p) { return KV.req('GET', p); };
  KV.post = function (p, b, idem) { return KV.req('POST', p, b == null ? {} : b, idem); };
  KV.put = function (p, b) { return KV.req('PUT', p, b == null ? {} : b); };
  KV.uid = function () { return root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2); };

  function fakeInitData(tgId, name) {
    return 'user=' + encodeURIComponent(JSON.stringify({ id: tgId, first_name: name || 'Demo' })) + '&auth_date=' + Math.floor(Date.now() / 1000) + '&hash=demo';
  }

  /** Kirish: o = { app, botType, demoTg }. Natija: foydalanuvchi yoki null (namuna rejimi). */
  KV.login = function (o) {
    app = o.app;
    if (TG) { try { TG.ready(); TG.expand(); } catch (e) { /* eski Telegram */ } }
    if (KV.mode() === 'namuna') return Promise.resolve(null);
    var saved = root.localStorage.getItem(tokenKey());
    if (saved && !qs.get('tg')) {
      try {
        var p = JSON.parse(atob(saved.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        if (p.exp * 1000 > Date.now() + 60000) { KV.user = { id: p.userId, role: p.role, company_id: p.companyId }; return Promise.resolve(KV.user); }
      } catch (e) { /* eskirgan token */ }
      root.localStorage.removeItem(tokenKey());
    }
    var initData = CFG.demo ? fakeInitData(Number(qs.get('tg')) || o.demoTg, 'Demo') : (TG ? TG.initData : null);
    if (!initData) return Promise.resolve(null);
    return KV.post('/api/auth/telegram', { initData: initData, botType: o.botType }).then(function (r) {
      root.localStorage.setItem(tokenKey(), r.token);
      KV.user = r.user;
      return r.user;
    });
  };

  // ── Formatlash (dizayndagi ko'rinishda) ──
  KV.sum = function (n) { return n == null || n === '' ? '' : String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };
  KV.num = function (s) { var v = parseInt(String(s == null ? '' : s).replace(/\D/g, ''), 10); return isNaN(v) ? 0 : v; };
  KV.tons = function (n) { return n == null ? '' : String(Number(n)).replace('.', ',') + ' t'; };
  KV.initials = function (name) { return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase(); };
  KV.ddmm = function (iso) { if (!iso) return ''; var d = new Date(iso); return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2); };
  KV.hhmm = function (iso) { if (!iso) return ''; var d = new Date(iso); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };
  KV.tel = function (phone) { if (phone && root.location) root.location.href = 'tel:' + String(phone).replace(/[^\d+]/g, ''); };

  var PROTO = "Ishlaydigan prototip, namuna ma'lumotlar. Xabar va qo'ng'iroqlar haqiqatda yuborilmaydi.";
  var KV_LOGO = '/shared/pro/img/karvandor.png';
  /**
   * Dizayndagi o'zgarmas namuna matnlar (foydalanuvchi ismi, lavozimi, korxona, logotip, "prototip" izohi)
   * o'rniga haqiqiy qiymatlar: renderVals().__text uchun juftliklar (dc-runtime).
   * s: { name, initials, line, co, logo } — dizayndagi namuna; role — lavozim matni.
   */
  KV.who = function (s, me, role) {
    if (!me) return [];
    var co = me.company ? me.company.name : '';
    var name = me.full_name || '';
    var br = me.company && me.company.branding;
    var logo = (br && br.ready && br.logo) || (typeof root.logoOf === 'function' && root.logoOf(co)) || KV_LOGO;
    var out = [[PROTO, CFG.demo ? "Sinov serveri: ma'lumotlar sinov uchun." : 'Karvandor TMS']];
    if (s.line) out.push([s.line, co ? role + ' · ' + co : role]);
    if (s.co) out.push([s.co + ' logotipi', (co || 'Karvandor') + ' logotipi']);
    if (s.logo) out.push([s.logo, logo]);
    if (s.name) out.push([s.name, name]);
    if (s.initials) out.push([s.initials, KV.initials(name), true]);
    return out;
  };

  /**
   * Panelni ishga tushiradi. Live — dizayn komponentidan meros olgan sinf (jonli ma'lumot bilan).
   * Namuna rejimida dizayn komponenti o'zi ishlaydi.
   */
  KV.start = function (o) {
    var mode = KV.mode();
    if (mode === 'namuna') {
      var a = root.DC.boot(o.Design, {});
      if (!CFG.demo && qs.get('namuna') !== '1' && a.comp.flash) a.comp.flash("Namuna ma'lumotlar. Ishlash uchun Telegram bot orqali oching.");
      return Promise.resolve(a);
    }
    return KV.login(o).then(function (user) {
      if (!user) return root.DC.boot(o.Design, {});
      return KV.get('/api/v1/core/me').catch(function () { return null; }).then(function (me) {
        KV.me = me;
        // Admin sozlagan mijoz paneli: brend rangi (yuk beruvchi dizayni props.brand ni o'qiydi)
        var br = me && me.company && me.company.branding;
        var a = root.DC.boot(o.Live, br && br.ready ? { user: user, brand: br.brand } : { user: user });
        if (o.who && me) {
          // Sarlavhadagi namuna ism, lavozim, korxona va logotip o'rniga haqiqiysi
          var rv = a.comp.renderVals.bind(a.comp);
          a.comp.renderVals = function () {
            var v = rv() || {};
            v.__text = (v.__text || []).concat(KV.who(o.who, KV.me, o.who.role));
            return v;
          };
          a.render();
        }
        return a;
      });
    }).catch(function (e) {
      var a = root.DC.boot(o.Design, {});
      if (a.comp.flash) a.comp.flash('Kirib bo\'lmadi: ' + e.message);
      return a;
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
