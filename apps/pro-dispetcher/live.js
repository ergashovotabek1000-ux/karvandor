/**
 * Dispetcher paneli — jonli ulanish (/api/v1/core). Dizayn (design.js, index.html) o'zgarmaydi:
 * bu sinf dizayn komponentidan meros oladi, namuna ma'lumot o'rniga serverdagisini qo'yadi
 * va tugmalarni API chaqiruviga ulaydi. Xabarlar (toast) dizayndagi matnlar bilan qoladi.
 */
/* global Component, KV, DRV, TITLES, KSER */
var LIVE_ST = { loading: 'load', on_road: 'go', delivered: 'done' };
var BODY = { tent: 'Tent', bort: 'Bort', ref: 'Refrijerator', refrijerator: 'Refrijerator', samosval: 'Samosval', furgon: 'Furgon', konteyner: 'Konteyner', isotherm: 'Izoterm' };
var WEEK = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
var EMPTY_ORDER = { id: '—', fr: '—', to: '—', cargo: '', w: '', client: '', t: 'plan', drv: 'Reys yo\'q', plate: '', eta: '', price: '', prog: 0 };
var MONTH = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

// Xarita (kv-map-data.js): haydovchi joylashuvi, reys izi va kechikish. TRAILS: order_no → [{lat,lng}]
var TRAILS = {};
function geoOf(o) {
  var active = o.status !== 'delivered' && o.status !== 'cancelled';
  return { uuid: o.id, pos: (o.driver && o.driver.position) || null, trail: TRAILS[o.order_no] || null,
    late: active && !!o.delivery_date && new Date(o.delivery_date).getTime() < Date.now() };
}

function orderView(o) {
  var t = o.status === 'pending' ? (o.driver ? 'plan' : 'warn') : LIVE_ST[o.status];
  var when = o.delivery_date || (t === 'plan' ? o.pickup_date : null);
  return {
    id: o.order_no, fr: o.from_city, to: o.to_city, cargo: o.cargo_name || '', w: KV.tons(o.cargo_weight),
    client: o.customer_company || o.customer_name || 'Mijoz', t: t,
    drv: o.driver ? o.driver.name : 'Tayinlanmagan', plate: o.vehicle ? o.vehicle.plate_number : '',
    eta: when ? KV.ddmm(when) + ', ' + KV.hhmm(when) : '',
    price: o.price ? KV.sum(o.price) : 'Kelishiladi', prog: t === 'done' ? 100 : t === 'go' ? 50 : t === 'load' ? 6 : 0,
    geo: geoOf(o),
  };
}

function endsLabel(iso) {
  if (!iso) return '';
  var d = new Date(iso), now = new Date();
  return (d.toDateString() === now.toDateString() ? 'bugun ' : KV.ddmm(iso) + ' ') + KV.hhmm(iso);
}

function reqView(r) {
  var auction = r.kind === 'auction';
  var s;
  if (r.passed_by_me) s = 'fwd';
  else if (auction) {
    if (r.mine) s = 'won';
    else if (r.awarded_other) s = 'lost';
    else if (r.my_offer && r.my_offer.status === 'active') s = 'bid';
    else s = 'auction';
  } else if (r.mine) s = 'mine';
  else if (r.claimed_by_other || r.awarded_other) s = 'other';
  else s = 'open';
  return {
    id: r.request_no, kind: auction ? 'auction' : 'fixed', from: r.shipper ? r.shipper.name : '',
    contact: r.contact_name || 'Yuk beruvchi', phone: r.contact_phone || '',
    fr: r.from_city, to: r.to_city, cargo: r.cargo_name || '', w: KV.tons(r.cargo_weight),
    body: BODY[String(r.car_type_needed || '').toLowerCase()] || r.car_type_needed || 'Har qanday', date: KV.ddmm(r.pickup_date),
    price: r.price ? KV.sum(r.price) : 'Kelishiladi', s: s, by: r.claimed_by_name || (r.awarded_other ? 'boshqa kompaniya' : ''),
    bids: Number(r.offers_count) || 0, best: Number(r.best_price) || 0,
    myBid: r.my_offer && r.my_offer.status !== 'withdrawn' ? Number(r.my_offer.price_total) : 0, ends: endsLabel(r.offer_deadline),
  };
}

function isLiveReq(r) {
  if (r.status === 'cancelled' || r.status === 'expired') return false;
  // aniq narxda kelishilgan yuk buyurtmalar ro'yxatiga o'tadi (dizayndagidek)
  if (r.kind !== 'auction' && r.mine && r.status === 'awarded') return false;
  return true;
}

class Live extends Component {
  constructor(props) {
    super(props);
    var now = new Date();
    TITLES.orders[1] = WEEK[now.getDay()] + ', ' + now.getDate() + '-' + MONTH[now.getMonth()] + ' · bugungi reyslar';
    DRV.length = 0;
    this._ids = { orders: {}, reqs: {}, drivers: {} };
    this.state = Object.assign({}, this.state, { orders: [], reqs: [], sel: null, mapSel: null });
  }

  componentDidMount() {
    var self = this;
    this.reload().catch(function (e) { self.flash(e.message); });
    this._poll = setInterval(function () { if (!document.hidden) self.reload().catch(function () {}); }, 15000);
  }
  componentWillUnmount() { super.componentWillUnmount(); clearInterval(this._poll); }

  reload() {
    var self = this;
    return Promise.all([
      KV.get('/api/v1/core/orders'),
      KV.get('/api/v1/core/cargo-requests'),
      KV.get('/api/v1/core/staff'),
    ]).then(function (res) {
      var orders = res[0].filter(function (o) { return o.status !== 'cancelled'; });
      var reqs = res[1].filter(isLiveReq);
      var ids = { orders: {}, reqs: {}, drivers: {} };
      orders.forEach(function (o) { ids.orders[o.order_no] = o; });
      reqs.forEach(function (r) { ids.reqs[r.request_no] = r; });
      DRV.length = 0;
      res[2].filter(function (u) { return u.role === 'driver' && u.is_active && u.driver; }).forEach(function (u) {
        var v = u.driver.vehicle;
        ids.drivers[u.full_name] = u;
        DRV.push({ n: u.full_name, i: KV.initials(u.full_name), plate: v ? v.plate_number : '', car: v ? [v.model, v.type].filter(Boolean).join(', ') : 'Mashina biriktirilmagan',
          r: '—', trips: 0, base: (u.driver.position && u.driver.position.city) || '', rest: u.driver.status === 'offline' });
      });
      self._ids = ids;
      var ov = orders.map(orderView);
      self.statsFrom(orders, res[1]);
      var s = self.state;
      self.setState({ orders: ov, reqs: reqs.map(reqView),
        sel: s.sel && ids.orders[s.sel] ? s.sel : (ov[0] ? ov[0].id : null),
        mapSel: s.mapSel && ids.orders[s.mapSel] ? s.mapSel : (ov[0] ? ov[0].id : null) });
    });
  }

  /** Tanlangan reys(lar) izi: GET /orders/:id/track (yuklanmoqda, yo'lda, yetkazilgan; 60 soniyada bir) */
  loadTrails() {
    var self = this, s = this.state, at = this._trailAt = this._trailAt || {};
    [s.sel, s.view === 'map' ? s.mapSel : null].forEach(function (no) {
      var raw = no && self._ids.orders[no];
      if (!raw || !raw.driver || ['loading', 'on_road', 'delivered'].indexOf(raw.status) < 0) return;
      if (at[no] && Date.now() - at[no] < 60000) return;
      at[no] = Date.now();
      KV.get('/api/v1/core/orders/' + raw.id + '/track').then(function (tr) {
        TRAILS[no] = tr.points || [];
        var o = self.state.orders.find(function (x) { return x.id === no; });
        if (o && o.geo) { o.geo.trail = TRAILS[no]; if (tr.position) o.geo.pos = tr.position; }
        self.setState({});
      }).catch(function () { /* iz ixtiyoriy: xarita usiz ham ishlaydi */ });
    });
  }

  /** Oxirgi kunlar ko'rsatkichlari (mini diagramma): buyurtma va so'rovlar yaratilgan kun bo'yicha */
  statsFrom(orders, reqs) {
    var days = [];
    for (var i = 6; i >= 0; i--) { var d = new Date(); d.setDate(d.getDate() - i); days.push(d.toDateString()); }
    var count = function (list, pred) { return days.map(function (day) { return list.filter(function (x) { return new Date(x.created_at).toDateString() === day && pred(x); }).length; }); };
    KSER.active = count(orders, function (o) { return o.status === 'loading' || o.status === 'on_road'; });
    KSER.reqs = count(reqs, function () { return true; });
    KSER.warn = count(orders, function (o) { return !o.driver && o.status === 'pending'; });
    KSER.free = days.map(function () { return 0; });
  }

  act(promise, done) {
    var self = this;
    return promise.then(function (r) { if (done) done(r); return self.reload(); })
      .catch(function (e) { self.flash(e.message || 'Xatolik'); self.reload().catch(function () {}); });
  }

  renderVals() {
    // Dizayn mantiqi kamida bitta buyurtma bor deb hisoblaydi (xarita kartasi). Bo'sh korxonada
    // vaqtincha bo'sh qator beriladi va natijadan olib tashlanadi.
    var empty = this.state.orders.length === 0;
    if (empty) this.state = Object.assign({}, this.state, { orders: [EMPTY_ORDER] });
    var v = super.renderVals();
    if (empty) {
      this.state = Object.assign({}, this.state, { orders: [] });
      v.orders = []; v.noOrders = true; v.live = []; v.hasSel = false; v.sel = {}; v.showDet = false;
      v.tabs = v.tabs.map(function (t) { return Object.assign({}, t, { n: 0 }); });
      ['selWarn', 'selPlan', 'selLoad', 'selGo', 'selActive', 'selCancel', 'selDone'].forEach(function (k) { v[k] = false; });
    }
    var self = this, s = this.state, ids = this._ids;
    var cur = s.sel ? ids.orders[s.sel] : null;
    if (!empty) Promise.resolve().then(function () { self.loadTrails(); });
    var orig = {};
    ['startTrip', 'deliver', 'cancelOrder', 'msgDriver'].forEach(function (k) { orig[k] = v[k]; });
    var st = function (id, status, note) { return KV.post('/api/v1/core/orders/' + id + '/status', note ? { status: status, note: note } : { status: status }); };

    v.startTrip = function () {
      if (!cur) return;
      var p = cur.status === 'pending' ? st(cur.id, 'loading').then(function () { return st(cur.id, 'on_road'); }) : st(cur.id, 'on_road');
      self.act(p, orig.startTrip);
    };
    v.deliver = function () { if (cur) self.act(st(cur.id, 'delivered'), orig.deliver); };
    v.cancelOrder = function () { if (cur) self.act(st(cur.id, 'cancelled', 'Dispetcher bekor qildi'), orig.cancelOrder); };
    v.msgDriver = function () { var d = cur && cur.driver; if (d && d.phone) KV.tel(d.phone); else orig.msgDriver(); };

    v.drivers = v.drivers.map(function (d) {
      var u = ids.drivers[d.n];
      return Object.assign({}, d, {
        call: function () { if (u && u.phone) KV.tel(u.phone); else self.flash(d.n + ': telefon raqami kiritilmagan.'); },
        assign: function () {
          if (!cur || !u) return;
          if (!u.driver.vehicle) { self.flash(d.n + 'ga mashina biriktirilmagan. Rahbar panelida biriktiring.'); return; }
          self.act(KV.post('/api/v1/core/orders/' + cur.id + '/assign', { driver_id: u.driver.id, vehicle_id: u.driver.vehicle.id }), d.assign);
        },
      });
    });
    v.freeDrivers = v.drivers.filter(function (d) { return d.free; });
    v.noFree = v.freeDrivers.length === 0;

    v.createTrip = function () {
      var f = self.state.f;
      if (!f.cargo.trim() || !f.w.trim()) { self.setState({ err: "Yuk turi va og'irligini kiriting." }); return; }
      if (f.fr === f.to) { self.setState({ err: "Qayerdan va qayerga bir xil bo'lmasin." }); return; }
      var u = ids.drivers[f.drv];
      var body = { cargo_name: f.cargo.trim(), cargo_weight: f.w.replace(/[^\d.,]/g, '').replace(',', '.'), from_city: f.fr, to_city: f.to,
        customer_company: f.client.trim(), price: f.price ? String(KV.num(f.price)) : '' };
      var p = KV.post('/api/v1/core/orders', body, KV.uid()).then(function (o) {
        if (u && u.driver.vehicle) return KV.post('/api/v1/core/orders/' + o.id + '/assign', { driver_id: u.driver.id, vehicle_id: u.driver.vehicle.id }).then(function () { return o; });
        return o;
      });
      self.act(p, function (o) {
        self.setState({ view: 'orders', filter: 'all', sel: o.order_no, f: Object.assign({}, self.state.f, { cargo: '', w: '', client: '', price: '', drv: '' }) });
        self.flash(o.order_no + ' reysi yaratildi' + (u ? ', ' + f.drv + 'ga botda xabar ketadi.' : '. Haydovchini keyin biriktiring.'));
      });
    };

    v.reqs = v.reqs.map(function (r) {
      var raw = ids.reqs[r.id];
      if (!raw) return r;
      var base = '/api/v1/core/cargo-requests/' + raw.id;
      return Object.assign({}, r, {
        accept: function () { self.act(KV.post(base + '/claim'), r.accept); },
        forward: function () { self.act(KV.post(base + '/pass', { note: 'Narx kelishilmadi' }), function () { self.flash(r.id + ' boshqa logistika kompaniyalari dispetcherlariga uzatildi.'); }); },
        call: function () { if (raw.contact_phone) KV.tel(raw.contact_phone); },
        sendBid: function () {
          var val = KV.num(self.state.bidd[r.id]);
          if (!val) { self.flash("Narxni so'mda kiriting."); return; }
          self.act(KV.post(base + '/offer', { price_base: String(val) }), function () { self.flash(r.id + ': ' + KV.sum(val) + " so'm taklifingiz " + r.from + 'ga yuborildi.'); });
        },
        deal: function () {
          if (raw.kind === 'auction') {
            var no = raw.order && raw.order.order_no;
            self.reload().then(function () { self.setState({ view: 'orders', filter: 'all', sel: no || self.state.sel }); });
            return;
          }
          var price = KV.num(self.state.drafts[r.id]);
          self.act(KV.post(base + '/deal', price ? { price: String(price) } : {}), function (res) {
            if (res.status !== 'awarded') { self.flash(r.id + ': ' + KV.sum(price) + " so'm narx " + r.from + 'ga tasdiqlash uchun yuborildi.'); return; }
            var no = res.order && res.order.order_no;
            self.setState({ view: 'orders', filter: 'all', sel: no });
            self.flash(no + ' buyurtmasi ochildi, narx ' + KV.sum(price || raw.price) + " so'm. Endi haydovchi biriktiring.");
          });
        },
      });
    });
    return v;
  }
}

KV.start({ app: 'dispatcher', botType: 'dispatcher', demoTg: 900000003, Design: Component, Live: Live,
  who: { name: 'Nodira Qodirova', initials: 'NQ', line: 'Dispetcher · Navoiy Trans Servis', co: 'Navoiy Trans Servis', logo: '/shared/pro/img/navoiy-trans-servis.png', role: 'Dispetcher' } });
