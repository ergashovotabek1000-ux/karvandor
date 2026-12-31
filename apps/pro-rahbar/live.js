/**
 * Logistika korxonasi rahbari paneli — jonli ulanish (/api/v1/core). Dizayn (design.js, index.html) o'zgarmaydi.
 * Serverdan: mashinalar, haydovchilar, dispetcherlar (faol / tasdiq kutayotgan), reyslar va ulardan hisoblangan
 * daromad, reyslar soni, park bandligi, har mashina tarixi.
 * Serverda hali yo'q bo'limlar (to'lovlar, mashina hujjatlari, yoqilg'i, tayyor hisobotlar) bo'sh ko'rsatiladi,
 * namuna ma'lumot ishlatilmaydi.
 */
/* global Component, KV, PER, TRIPS, CARX, H, DOCS, TITLES, fmt */
var VST = { on_trip: 'go', available: 'free', maintenance: 'service', inactive: 'service' };
var OST = { pending: 'plan', loading: 'go', on_road: 'go', delivered: 'done' };
var TST = { loading: 'load', on_road: 'go', delivered: 'done' };
var MONS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
var MONL = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
var WD = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];
var KIND = { fura: 'Fura', yuk: 'Yuk mashinasi', termo: 'Refrijerator', tir: 'TIR', van: 'Furgon', container: 'Konteyner' };
/** Dizayndagi kuzov turi → bazadagi transport turi (fura, yuk, termo, tir, van, container) */
function dbType(k, cap) {
  var t = String(k || '').toLowerCase();
  if (t === 'refrijerator') return 'termo';
  if (t === 'furgon') return 'van';
  return t === 'tent' && cap >= 15 ? 'fura' : 'yuk';
}

function mln(sum) { var v = sum / 1e6; return v >= 1000 ? fmt(v / 1000) + ' mlrd' : fmt(v) + ' mln'; }
function tons(o) { return Number(o.cargo_weight) || 0; }
function kindOf(t) { return KIND[String(t || '').toLowerCase()] || t || ''; }

/** Daromad va reyslar: yetkazilgan buyurtmalar narxi bo'yicha (hafta, oy, yil) */
function periods(orders) {
  var done = orders.filter(function (o) { return o.status === 'delivered'; });
  var at = function (o) { return new Date(o.updated_at || o.created_at); };
  var now = new Date();
  var inRange = function (from, to) { return done.filter(function (o) { var d = at(o); return d >= from && d < to; }); };
  var rev = function (list) { return list.reduce(function (a, o) { return a + (Number(o.price) || 0); }, 0); };
  var day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var week = [], wkList = [];
  for (var i = 6; i >= 0; i--) {
    var a = new Date(day0); a.setDate(a.getDate() - i); var b = new Date(a); b.setDate(b.getDate() + 1);
    var l = inRange(a, b); wkList = wkList.concat(l); week.push([WD[a.getDay()], rev(l) / 1e6]);
  }
  var m0 = new Date(now.getFullYear(), now.getMonth(), 1), month = [], mList = [];
  for (var w = 0; w < 5; w++) {
    var wa = new Date(m0); wa.setDate(1 + w * 7); var wb = new Date(m0); wb.setDate(1 + (w + 1) * 7);
    if (wa.getMonth() !== m0.getMonth()) break;
    var ml = inRange(wa, wb); mList = mList.concat(ml); month.push([(w + 1) + '-hafta', rev(ml) / 1e6]);
  }
  var year = [], yList = [];
  for (var k = 5; k >= 0; k--) {
    var ya = new Date(now.getFullYear(), now.getMonth() - k, 1), yb = new Date(now.getFullYear(), now.getMonth() - k + 1, 1);
    var yl = inRange(ya, yb); yList = yList.concat(yl); year.push([MONL[ya.getMonth()], rev(yl) / 1e6]);
  }
  var mk = function (label, list, bars, note) {
    return { label: label, rev: mln(rev(list)), revN: 'yetkazilgan reyslar', trips: String(list.length), on: '—', bars: bars, note: note };
  };
  return { week: mk('Hafta', wkList, week, "so'nggi 7 kun"), month: mk('Oy', mList, month, "shu oy, haftalar bo'yicha"), year: mk('Yil', yList, year, "so'nggi 6 oy") };
}

class Live extends Component {
  constructor(props) {
    super(props);
    this._staff = {}; this._veh = {};
    this.state = Object.assign({}, this.state, { fleet: [], drivers: [], pays: [], paidSum: 0, pend: [], disp: [] });
  }
  componentDidMount() {
    var self = this;
    this.reload().catch(function (e) { self.flash(e.message); });
    this._poll = setInterval(function () { if (!document.hidden) self.reload().catch(function () {}); }, 30000);
  }
  componentWillUnmount() { super.componentWillUnmount(); clearInterval(this._poll); }

  reload() {
    var self = this;
    return Promise.all([KV.get('/api/v1/core/me'), KV.get('/api/v1/core/vehicles'), KV.get('/api/v1/core/staff'), KV.get('/api/v1/core/orders')]).then(function (res) {
      var me = res[0], vehicles = res[1], staff = res[2], orders = res[3].filter(function (o) { return o.status !== 'cancelled'; });
      var byVeh = {}, byDrv = {}, byDisp = {};
      orders.forEach(function (o) {
        if (o.vehicle) (byVeh[o.vehicle.plate_number] = byVeh[o.vehicle.plate_number] || []).push(o);
        if (o.driver) (byDrv[o.driver.name] = byDrv[o.driver.name] || []).push(o);
        if (o.dispatcher) (byDisp[o.dispatcher.name] = byDisp[o.dispatcher.name] || []).push(o);
      });
      // Reyslar
      TRIPS.length = 0;
      orders.forEach(function (o) {
        TRIPS.push({ id: o.order_no, date: KV.ddmm(o.pickup_date || o.created_at), route: o.from_city + ' → ' + o.to_city, cargo: (o.cargo_name || '') + (o.cargo_weight ? ', ' + KV.tons(o.cargo_weight) : ''),
          drv: o.driver ? o.driver.name : 'Tayinlanmagan', t: o.status === 'pending' ? (o.driver ? 'plan' : 'warn') : TST[o.status], rev: o.price ? mln(Number(o.price)) : '—', fuel: '—' });
      });
      var per = periods(orders);
      Object.keys(per).forEach(function (k) { PER[k] = per[k]; });
      // Park
      self._veh = {};
      Object.keys(CARX).forEach(function (k) { delete CARX[k]; });
      var now = new Date();
      var inMonth = function (o) { var d = new Date(o.updated_at || o.created_at); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); };
      var inYear = function (o) { return new Date(o.updated_at || o.created_at).getFullYear() === now.getFullYear(); };
      var stat = function (l) { return [Math.round(l.reduce(function (a, o) { return a + tons(o); }, 0)), l.length, '—']; };
      var fleet = vehicles.map(function (v) {
        self._veh[v.plate_number] = v;
        var list = byVeh[v.plate_number] || [];
        var act = list.filter(function (o) { return o.status === 'loading' || o.status === 'on_road'; })[0];
        var done = list.filter(function (o) { return o.status === 'delivered'; });
        CARX[v.plate_number] = {
          from: act ? act.from_city : '', to: act ? act.to_city : '', prog: act ? (act.status === 'on_road' ? 50 : 5) : 0,
          eta: act && act.delivery_date ? KV.ddmm(act.delivery_date) + ' ' + KV.hhmm(act.delivery_date) : '—', speed: '—', upd: '—',
          where: act ? act.from_city + ' → ' + act.to_city : 'Bazada', tech: v.status === 'maintenance' ? 'Servisda' : 'Soz', odo: '—',
          st: { month: stat(done.filter(inMonth)), year: stat(done.filter(inYear)), all: stat(done) },
          hist: list.slice(0, 8).map(function (o) {
            var d = new Date(o.pickup_date || o.created_at);
            return H(String(d.getDate()), MONS[d.getMonth()], o.from_city, o.to_city, o.cargo_name || '', tons(o), o.customer_company || '', OST[o.status] || 'plan');
          }),
          docs: DOCS(['Kiritilmagan', 'soon'], ['Kiritilmagan', 'soon'], 'Kiritilmagan', v.driver_name || '—'),
        };
        return { m: v.model || kindOf(v.type) || 'Mashina', photo: '', p: v.plate_number, k: kindOf(v.type),
          cap: Number(v.capacity_tons) || 1, load: act ? tons(act) : 0, s: VST[v.status] || 'free',
          parts: act ? ((act.cargo_name || '') + ' ' + KV.tons(act.cargo_weight)).trim() : "Bo'sh",
          drv: v.driver_name || 'Tayinlanmagan', where: act ? act.from_city + ' → ' + act.to_city : 'Bazada' };
      });
      // Xodimlar
      self._staff = {};
      staff.forEach(function (u) { self._staff[u.full_name] = u; });
      var drivers = staff.filter(function (u) { return u.role === 'driver'; }).map(function (u) {
        return { n: u.full_name, i: KV.initials(u.full_name), plate: u.driver && u.driver.vehicle ? u.driver.vehicle.plate_number : '', phone: u.phone || "Raqam yo'q",
          trips: (byDrv[u.full_name] || []).filter(function (o) { return o.status === 'delivered'; }).length, r: '—', on: !!u.is_active };
      });
      var disps = staff.filter(function (u) { return u.role === 'dispatcher'; });
      var today = new Date().toDateString();
      var disp = disps.filter(function (u) { return u.is_active; }).map(function (u) {
        var l = byDisp[u.full_name] || [];
        return { n: u.full_name, i: KV.initials(u.full_name), phone: u.phone || '', today: l.filter(function (o) { return new Date(o.created_at).toDateString() === today; }).length, month: l.filter(inMonth).length, on: true };
      });
      var pend = disps.filter(function (u) { return !u.is_active; }).map(function (u) {
        return { n: u.full_name, i: KV.initials(u.full_name), phone: u.phone || '', date: KV.ddmm(u.created_at) + ', ' + KV.hhmm(u.created_at) };
      });
      var co = me && me.company ? me.company.name : '';
      TITLES.home[1] = co + ' · ' + vehicles.length + ' mashina, ' + drivers.length + ' haydovchi, ' + disp.length + ' dispetcher';
      self.setState({ fleet: fleet, drivers: drivers, disp: disp, pend: pend, pays: [], car: self.state.car && self._veh[self.state.car] ? self.state.car : '' });
    });
  }

  act(promise, done) {
    var self = this;
    return promise.then(function (r) { if (done) done(r); return self.reload(); })
      .catch(function (e) { self.flash(e.message || 'Xatolik'); self.reload().catch(function () {}); });
  }
  setActive(name, on, msg) {
    var u = this._staff[name], self = this;
    if (!u) return;
    this.act(KV.post('/api/v1/core/staff/' + u.id + '/active', { is_active: on }), function () { self.flash(msg); });
  }

  renderVals() {
    var v = super.renderVals();
    var self = this, s = this.state;
    // Park bandligi va to'lovlar: haqiqiy sonlar (dizayndagi namuna qo'shimchalarsiz)
    var busy = s.fleet.filter(function (c) { return c.s === 'go'; }).length, total = s.fleet.length;
    var pct = total ? Math.round(busy / total * 100) : 0;
    if (v.kpis && v.kpis[2]) v.kpis[2] = Object.assign({}, v.kpis[2], { value: pct + '%', note: busy + ' / ' + total + ' mashina', badge: pct + '%' });
    if (v.kpis && v.kpis[3]) v.kpis[3] = Object.assign({}, v.kpis[3], { value: '0 mln', note: "to'lovlar hali ulanmagan", badge: '0' });
    v.busyPct = pct;

    v.pend = v.pend.map(function (p) {
      return Object.assign({}, p, {
        ok: function () { self.setActive(p.n, true, p.n + " tasdiqlandi. Endi buyurtmalar va yuk e'lonlarini ko'radi."); },
        no: function () { self.flash(p.n + ' tasdiqlanmadi, panelga kira olmaydi.'); },
      });
    });
    v.disp = v.disp.map(function (d) {
      return Object.assign({}, d, { toggle: function () { self.setActive(d.n, false, d.n + ' bloklandi, panelga kira olmaydi.'); } });
    });
    v.drivers = v.drivers.map(function (d) {
      return Object.assign({}, d, { toggle: function () { self.setActive(d.n, !d.on, d.n + (d.on ? " to'xtatildi." : ' yana faol.')); } });
    });
    v.reports = v.reports.map(function (r) {
      return Object.assign({}, r, { label: 'Tayyorlash', act: function () { self.flash(r.t + ": ma'lumot manbasi hali ulanmagan."); } });
    });
    if (v.cp && v.cp.p) {
      var veh = this._veh[v.cp.p];
      var drv = veh && veh.driver_name ? this._staff[veh.driver_name] : null;
      v.cp = Object.assign({}, v.cp, {
        call: function () { if (drv && drv.phone) KV.tel(drv.phone); else self.flash('Haydovchi telefoni kiritilmagan.'); },
        svc: function () {
          if (!veh) return;
          var to = veh.status === 'maintenance' ? 'available' : 'maintenance';
          self.act(KV.put('/api/v1/core/vehicles/' + veh.id, { status: to }), function () { self.flash(veh.plate_number + (to === 'maintenance' ? ' servisga yuborildi.' : ' servisdan chiqdi.')); });
        },
      });
    }
    v.saveCar = function () {
      var f = self.state.cf;
      if (!f.m.trim() || !f.p.trim()) { self.setState({ cErr: 'Model va davlat raqamini kiriting.' }); return; }
      var plate = f.p.trim().toUpperCase();
      var cap = f.cap ? Number(String(f.cap).replace(',', '.')) || 0 : 0;
      self.act(KV.post('/api/v1/core/vehicles', { model: f.m.trim(), plate_number: plate, type: dbType(f.k, cap), capacity_tons: cap ? String(cap) : undefined }), function () {
        self.setState({ modal: '', cf: { m: '', p: '', k: 'Tent', cap: '' } });
        self.flash(plate + " parkka qo'shildi.");
      });
    };
    v.saveDrv = function () {
      // Haydovchi Telegram orqali kiradi: Telegram ID kerak, tasdiqlangan dizayndagi formada bu maydon yo'q
      self.setState({ modal: '' });
      self.flash("Haydovchini qo'shish uchun uning Telegram ID raqami kerak: hozircha Superadmin orqali qo'shiladi.");
    };
    return v;
  }
}

KV.start({ app: 'director', botType: 'director', demoTg: 900000001, Design: Component, Live: Live,
  who: { name: 'Rustam Ergashev', initials: 'RE', line: 'Logistika korxonasi rahbari · Navoiy Trans Servis', co: 'Navoiy Trans Servis', logo: '/shared/pro/img/navoiy-trans-servis.png', role: 'Logistika korxonasi rahbari' } });
