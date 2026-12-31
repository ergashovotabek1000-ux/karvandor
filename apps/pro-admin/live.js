/**
 * Karvandor admin paneli — jonli ulanish (/api/v1/core/admin). Dizayn (design.js, index.html) o'zgarmaydi.
 * Korxona mijozlar: ishlab chiqaruvchi korxonalar va ularning panel sozlamasi (subdomen, rang, rejim,
 * modullar, PNG logotip) bazada saqlanadi. Logistika kompaniyalari: faollashtirish / to'xtatish.
 * Umumiy ko'rinish: platformadagi so'nggi harakatlar. Ulanish arizalari uchun serverda hali bo'lim yo'q.
 */
/* global Component, KV, TITLES, logoOf */
var MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
var EVT = {
  'core.company.branding': function (e) { return e.company + ' paneli sozlandi' + (e.ref ? ' (' + e.ref + '.karvandor.uz)' : ''); },
  'core.company.create': function (e) { return e.company + ' platformaga qo\'shildi'; },
  'core.company.update': function (e) { return e.company + ' ma\'lumotlari o\'zgardi'; },
  'core.staff.active': function (e) { return e.company + ' xodim ruxsatini o\'zgartirdi'; },
  'core.order.create': function (e) { return e.company + ' yangi buyurtma ochdi'; },
  'core.order.assign': function (e) { return e.company + ' buyurtmaga haydovchi biriktirdi'; },
  'core.order.status': function (e) { return e.company + ' buyurtma holatini yangiladi'; },
  'cargo.request.create': function (e) { return e.company + ' yuk e\'lonini yubordi'; },
  'cargo.request.claim': function (e) { return e.company + ' yuk e\'lonini qabul qildi'; },
  'cargo.request.pass': function (e) { return e.company + ' yukni boshqa kompaniyalarga uzatdi'; },
  'cargo.request.deal': function (e) { return e.company + ' mijoz bilan narx kelishdi'; },
  'cargo.request.cancel': function (e) { return e.company + ' yuk e\'lonini bekor qildi'; },
  'cargo.offer.save': function (e) { return e.company + ' narx taklif qildi'; },
  'cargo.offer.accept': function (e) { return e.company + ' narx taklifini tasdiqladi'; },
  'cargo.offer.reject': function (e) { return e.company + ' narx taklifini rad etdi'; },
};
function evText(e) {
  var x = Object.assign({}, e, { company: e.company || 'Karvandor' });
  return (EVT[e.action] ? EVT[e.action](x) : x.company + ': ' + e.action) + (e.ref && e.action.indexOf('cargo.') === 0 ? ' · ' + e.ref : '');
}
function evTime(iso) {
  var d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? KV.hhmm(iso) : KV.ddmm(iso);
}
var isDraft = function (c) { return typeof c.id === 'number'; };

class Live extends Component {
  constructor(props) {
    super(props);
    this._co = {};
    this.state = Object.assign({}, this.state, { clients: [], apps: [], logs: [], sel: null, events: [], nextId: 1 });
  }
  componentDidMount() {
    var self = this;
    var d = new Date();
    TITLES.overview[1] = 'Bugun, ' + d.getDate() + '-' + MONTHS[d.getMonth()];
    this.reload().catch(function (e) { self.flash(e.message); });
  }

  /** Hali saqlanmagan qoralamalar (yangi korxonalar) qayta yuklashda yo'qolmaydi */
  reload() {
    var self = this;
    return Promise.all([KV.get('/api/v1/core/admin/companies'), KV.get('/api/v1/core/admin/events').catch(function () { return []; })]).then(function (r) {
      var list = r[0], events = r[1];
      self._co = {};
      list.forEach(function (c) { self._co[c.id] = c; });
      var clients = list.filter(function (c) { return c.company_type === 'manufacturer'; }).map(function (c) {
        var b = c.branding || {};
        return { id: c.id, name: c.name, sub: b.sub || '', brand: b.brand || '#1F4E8C', logo: b.logo || logoOf(c.name), mode: b.mode || 'light',
          ready: !!b.ready, mods: Array.isArray(b.mods) && b.mods.length === 4 ? b.mods : [true, true, false, false] };
      });
      clients = clients.concat(self.state.clients.filter(isDraft));
      var logs = list.filter(function (c) { return c.company_type !== 'manufacturer'; }).map(function (c) {
        return { id: c.id, n: c.name, city: c.active_orders + ' faol reys', cars: c.vehicles, disp: c.dispatchers, boss: c.director || 'tayinlanmagan', on: !!c.is_active };
      });
      var sel = self.state.sel;
      if (!clients.some(function (c) { return c.id === sel; })) sel = clients.length ? clients[0].id : null;
      self.setState({ clients: clients, logs: logs, apps: [], sel: sel,
        events: events.map(function (e) { return { t: evTime(e.at), e: evText(e) }; }) });
    });
  }

  act(promise, done) {
    var self = this;
    return promise.then(function (r) { if (done) done(r); return self.reload(); })
      .catch(function (e) { self.setState({ err: e.message || 'Xatolik' }); });
  }

  renderVals() {
    var s = this.state, self = this;
    if (!s.clients.length) {
      // Dizayn kamida bitta mijoz bor deb hisoblaydi: bo'sh platformada vaqtincha qoralama ko'rsatiladi
      this.state = Object.assign({}, s, { clients: [{ id: 0, name: 'Yangi korxona', sub: 'yangi', brand: '#3B3F8F', logo: '', mode: 'light', ready: false, mods: [true, true, false, false] }], sel: 0 });
    }
    var v = super.renderVals();
    var cur = this.state.clients.filter(function (c) { return c.id === self.state.sel; })[0];
    this.state = s;

    v.publish = function () {
      if (!cur) return;
      if (!cur.name.trim()) { self.setState({ err: 'Korxona nomini kiriting.' }); return; }
      if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(cur.sub)) { self.setState({ err: "Subdomen faqat lotin harflari, raqam va chiziqchadan iborat bo'lsin." }); return; }
      if (s.clients.some(function (c) { return c.id !== cur.id && c.sub === cur.sub; })) { self.setState({ err: 'Bu subdomen band.' }); return; }
      var body = { sub: cur.sub, brand: cur.brand, mode: cur.mode, mods: cur.mods, logo: /^data:image\/png;base64,/.test(cur.logo || '') ? cur.logo : '' };
      var saveCompany;
      if (isDraft(cur)) {
        saveCompany = KV.post('/api/v1/core/admin/companies', { name: cur.name.trim(), company_type: 'manufacturer' });
      } else if (self._co[cur.id] && self._co[cur.id].name !== cur.name.trim()) {
        saveCompany = KV.put('/api/v1/core/admin/companies/' + cur.id, { name: cur.name.trim() });
      } else {
        saveCompany = Promise.resolve({ id: cur.id });
      }
      self.act(saveCompany.then(function (co) {
        if (isDraft(cur)) self.state = Object.assign({}, self.state, { clients: self.state.clients.filter(function (c) { return c.id !== cur.id; }), sel: co.id });
        return KV.put('/api/v1/core/admin/companies/' + co.id + '/branding', body);
      }), function () {
        self.setState({ err: '' });
        self.flash(cur.sub + ".karvandor.uz paneli tayyor. Rang va logotip korxona panelida qo'llanadi.");
      });
    };
    v.invite = function () {
      if (!cur) return;
      self.flash(cur.name + ' uchun kirish manzili: ' + cur.sub + ".karvandor.uz. Taklifni yuborish hali ulanmagan, manzilni rahbarga o'zingiz yuboring.");
    };
    v.logs = v.logs.map(function (l) {
      var raw = s.logs.filter(function (x) { return x.n === l.n; })[0];
      return Object.assign({}, l, {
        toggle: function () {
          if (!raw) return;
          self.act(KV.put('/api/v1/core/admin/companies/' + raw.id, { is_active: raw.on ? 'false' : 'true' }), function () {
            self.flash(l.n + (raw.on ? " to'xtatildi, dispetcherlari e'lonlarni ko'rmaydi." : ' yana faol.'));
          });
        },
      });
    });
    v.events = s.events;
    v.pendCount = '';
    return v;
  }
}

KV.start({ app: 'superadmin', botType: 'superadmin', demoTg: 900000099, Design: Component, Live: Live, who: { role: 'Platforma admini' } });
