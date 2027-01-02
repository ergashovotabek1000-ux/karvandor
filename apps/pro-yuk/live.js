/**
 * Yuk beruvchi paneli — jonli ulanish (/api/v1/core/shipper). Dizayn (design.js, index.html) o'zgarmaydi:
 * dizayn komponentidan meros olib, namuna o'rniga serverdagi so'rovlar, takliflar va buyurtmalarni qo'yadi.
 * E'lon: aniq narx (birinchi qabul qilgan dispetcher) yoki auksion (takliflardan tanlash), barcha hamkorlarga.
 */
/* global Component, KV, KI, TITLES */
var ACT_TEXT = { 'core.order.create': 'Buyurtma ochildi', 'core.order.assign': 'Mashina va haydovchi biriktirildi' };
var ST_TEXT = { loading: 'Yuk ortilmoqda', on_road: "Yuk ortildi, yo'lga chiqdi", delivered: 'Yetkazildi', cancelled: 'Buyurtma bekor qilindi' };
var ROUTE_STEPS = { pending: 0, loading: 0, on_road: 1, delivered: 9 };

function when(iso) { return iso ? KV.ddmm(iso) + ', ' + KV.hhmm(iso) : ''; }
function endsText(iso) {
  if (!iso) return '';
  var d = new Date(iso), today = new Date(), tm = new Date(); tm.setDate(today.getDate() + 1);
  var day = d.toDateString() === today.toDateString() ? 'Bugun' : d.toDateString() === tm.toDateString() ? 'Ertaga' : KV.ddmm(iso);
  return day + ' ' + KV.hhmm(iso);
}
function cap(s) { s = String(s || ''); return s ? s[0].toUpperCase() + s.slice(1) : ''; }

/** Server so'rovi → dizayndagi yozuv */
function shipView(r) {
  var active = (r.offers || []).filter(function (f) { return f.status === 'active'; });
  var acc = r.accepted_offer, ord = r.order;
  var s;
  if (r.status === 'awarded') s = ord && ord.status === 'delivered' ? 'done' : ord && (ord.status === 'loading' || ord.status === 'on_road') ? 'go' : 'ok';
  else if (r.kind === 'auction') s = 'auction';
  else if (active.length) s = 'price';
  else if (r.claimed_by) s = 'taken';
  else s = 'market';
  var offer = acc || (s === 'price' ? active[0] : null);
  var disp = (offer && offer.dispatcher) || r.claimed_dispatcher || null;
  var cur = r.currency || 'UZS';
  var hist = [{ at: r.created_at, e: (r.kind === 'auction' ? "Auksion e'lon qilindi" : "So'rov " + KI.money(r.price, cur) + ' aniq narx bilan yuborildi') + ' (' + (r.targets || []).length + ' ta kompaniya)' }];
  (r.passed || []).forEach(function (p) { hist.push({ at: p.at, e: p.name + ' uzatdi: ' + (p.note || 'narx kelishilmadi') }); });
  (r.offers || []).forEach(function (f) { hist.push({ at: f.created_at, e: f.carrier.name + ' narx taklif qildi: ' + KI.money(f.price_total, cur) }); });
  ((ord && ord.history) || []).forEach(function (h) {
    var e = h.action === 'core.order.status' ? ST_TEXT[h.data && h.data.to] : ACT_TEXT[h.action];
    if (e) hist.push({ at: h.at, e: e });
  });
  hist.sort(function (a, b) { return new Date(a.at) - new Date(b.at); });
  return {
    id: r.request_no, kind: r.kind, fr: r.from_city, to: r.to_city, wh: r.from_address || r.from_city, cargo: r.cargo_name || '',
    w: KV.tons(r.cargo_weight), body: cap(r.car_type_needed) || 'Har qanday', date: KV.ddmm(r.pickup_date), s: s,
    ends: endsText(r.offer_deadline), start: r.kind === 'auction' && r.price ? KI.price(r.price, cur) : '', fixed: r.kind === 'fixed' ? KI.price(r.price, cur) : '',
    bids: active.map(function (f) {
      return { co: f.carrier.name, disp: f.dispatcher ? f.dispatcher.name : '', dispPhone: f.dispatcher ? f.dispatcher.phone || '' : '',
        r: String(f.delivered_orders || 0), price: Number(f.price_total), eta: f.ready_at ? when(f.ready_at) : '', t: KV.hhmm(f.created_at), offerId: f.id };
    }),
    co: offer ? offer.carrier.name : (r.claimed_by ? r.claimed_by.name : ''), disp: disp ? disp.name : '', dispI: disp ? KV.initials(disp.name) : '',
    dispPhone: disp ? disp.phone || '' : '', price: offer ? KI.price(offer.price_total, cur) : '', cur: cur,
    eta: ord && ord.delivery_date ? when(ord.delivery_date) : when(r.pickup_date), plate: ord && ord.vehicle ? ord.vehicle.plate_number : '',
    prog: ord ? ROUTE_STEPS[ord.status] || 0 : 0,
    hist: hist.map(function (h) { return { t: when(h.at), e: h.e }; }),
  };
}

/** Formadagi "02.01" → keyingi shu sana (o'tgan bo'lsa kelasi yil), 18:00 */
function dateFromDdmm(ddmm) {
  var p = String(ddmm).split('.'), now = new Date();
  var d = new Date(now.getFullYear(), Number(p[1]) - 1, Number(p[0]), 18, 0, 0);
  if (d.getTime() < now.getTime() - 86400e3) d.setFullYear(d.getFullYear() + 1);
  return d;
}
/** "Bugun 20:00" / "Ertaga 10:00" → vaqt (o'tib ketgan bo'lsa 2 soatdan keyin) */
function deadlineFrom(text) {
  var m = /(Bugun|Ertaga)\s+(\d{1,2}):(\d{2})/.exec(text || ''), d = new Date();
  if (!m) return new Date(Date.now() + 4 * 3600e3);
  if (m[1] === 'Ertaga') d.setDate(d.getDate() + 1);
  d.setHours(Number(m[2]), Number(m[3]), 0, 0);
  if (d.getTime() <= Date.now()) d = new Date(Date.now() + 2 * 3600e3);
  return d;
}

class Live extends Component {
  constructor(props) {
    super(props);
    this._ids = {};
    this._partners = [];
    this.state = Object.assign({}, this.state, { reqs: [], sel: null, track: null });
  }
  componentDidMount() {
    var self = this;
    KV.get('/api/v1/core/me').then(function (me) {
      if (me && me.company) TITLES.reqs[1] = me.company.name;
      self.setState({});
    }).catch(function () {});
    this.reload().catch(function (e) { self.flash(e.message); });
    this._poll = setInterval(function () { if (!document.hidden) self.reload().catch(function () {}); }, 15000);
  }
  componentWillUnmount() { super.componentWillUnmount(); clearInterval(this._poll); }

  reload() {
    var self = this;
    return Promise.all([KV.get('/api/v1/core/shipper/requests'), KV.get('/api/v1/core/shipper/partners')]).then(function (res) {
      var list = res[0].filter(function (r) { return r.status !== 'cancelled' && r.status !== 'expired'; });
      self._partners = res[1].filter(function (p) { return p.status === 'approved'; });
      var ids = {};
      list.forEach(function (r) { ids[r.request_no] = r; });
      self._ids = ids;
      var view = list.map(shipView);
      var s = self.state;
      var live = view.filter(function (r) { return r.s === 'go'; });
      self.setState({ reqs: view, sel: s.sel && ids[s.sel] ? s.sel : (view[0] ? view[0].id : null),
        track: s.track && ids[s.track] ? s.track : (live[0] ? live[0].id : null) });
    });
  }

  act(promise, done) {
    var self = this;
    return promise.then(function (r) { if (done) done(r); return self.reload(); })
      .catch(function (e) { self.flash(e.message || 'Xatolik'); self.reload().catch(function () {}); });
  }

  renderVals() {
    var v = super.renderVals();
    var self = this, s = this.state, ids = this._ids;
    var raw = s.sel ? ids[s.sel] : null;
    var cur = s.reqs.find(function (x) { return x.id === s.sel; });
    var activeOffer = raw && (raw.offers || []).filter(function (f) { return f.status === 'active'; })[0];
    var targets = function (id) { return ids[id] ? (ids[id].targets || []).length : self._partners.length; };

    // Dizayndagi "6 ta hamkor" matni: haqiqiy hamkorlar soni
    v.reqs = v.reqs.map(function (r) { return Object.assign({}, r, { marketNote: String(r.marketNote).replace('6 ta', targets(r.id) + ' ta') }); });
    if (v.hasSel) v.sel = Object.assign({}, v.sel, { marketNote: String(v.sel.marketNote).replace('6 ta', targets(s.sel) + ' ta') });

    v.bids = v.bids.map(function (b) {
      var full = cur && cur.bids.find(function (x) { return x.co === b.co; });
      return Object.assign({}, b, {
        pick: function () {
          if (!full) return;
          self.act(KV.post('/api/v1/core/shipper/offers/' + full.offerId + '/accept'), function () {
            self.flash(b.co + " tanlandi. Dispetcherga tanlangani va sizning telefoningiz ko'rindi.");
          });
        },
      });
    });
    v.approvePrice = function () {
      if (!activeOffer) return;
      self.act(KV.post('/api/v1/core/shipper/offers/' + activeOffer.id + '/accept'), function () { self.flash(s.sel + ' narxi tasdiqlandi. Dispetcher mashina biriktiradi.'); });
    };
    v.rejectPrice = function () {
      if (!activeOffer) return;
      self.act(KV.post('/api/v1/core/shipper/offers/' + activeOffer.id + '/reject', { note: 'Narx rad etildi' }), function () {
        self.flash(s.sel + ' boshqa logistika kompaniyalarining dispetcherlariga uzatildi.');
      });
    };
    v.cancelSel = function () {
      if (!raw) return;
      var no = s.sel;
      self.act(KV.post('/api/v1/core/shipper/requests/' + raw.id + '/cancel', { note: 'Yuk beruvchi bekor qildi' }), function () {
        self.setState({ sel: null });
        self.flash(no + ' bekor qilindi, dispetcherga xabar boradi.');
      });
    };
    // ── Xalqaro reys (migration 015) va til tugmasi ──
    Object.assign(v, KI.langVals());
    v.__post = KI.fix;
    var F = Object.assign({ fromCountry: 'UZ', toCountry: 'UZ', toCityIntl: '', currency: 'UZS', incoterms: '', volume: '', places: '', adr: '', consignee: '' }, s.f);
    v.f = F;
    v.intlOn = true;
    v.intl = KI.options();
    v.intlAbroad = F.toCountry !== 'UZ';
    ['fromCountry', 'toCountry', 'toCityIntl', 'currency', 'incoterms', 'volume', 'places', 'adr', 'consignee'].forEach(function (k) {
      v.set[k] = function (e) { var p = {}; p[k] = e.target.value; self.setState({ f: Object.assign({}, self.state.f, p), err: '' }); };
    });
    if (F.currency !== 'UZS') {
      v.__text = (v.__text || []).concat([["Narx, so'm", 'Narx, ' + F.currency, true], ["Boshlang'ich narx, so'm (ixtiyoriy)", "Boshlang'ich narx, " + F.currency + ' (ixtiyoriy)', true]]);
    }
    if (v.hasSel && raw) {
      v.sel = Object.assign({}, v.sel, { intl: KI.isIntl(raw), intlRoute: KI.route(raw), intlUnits: KI.units(raw) });
    }
    if (v.bids && raw) v.bids = v.bids.map(function (b) { var full = cur && cur.bids.find(function (x) { return x.co === b.co; }); return full ? Object.assign({}, b, { price: KI.price(full.price, raw.currency) }) : b; });

    v.callDisp = function () { if (v.sel && v.sel.dispPhone) KV.tel(v.sel.dispPhone); else self.flash("Dispetcher telefoni hali yo'q."); };
    v.callTrackDisp = function () { if (v.tr && v.tr.dispPhone) KV.tel(v.tr.dispPhone); else self.flash("Dispetcher telefoni hali yo'q."); };

    v.submit = function () {
      var f = self.state.f;
      if (!f.cargo.trim() || !f.w.trim()) { self.setState({ err: "Yuk turi va og'irligini kiriting." }); return; }
      if (f.kind === 'fixed' && !KV.num(f.budget)) { self.setState({ err: "Aniq narxli e'lon uchun narxni kiriting." }); return; }
      if (!self._partners.length) { self.setState({ err: "Hamkor logistika kompaniyalari yo'q. Admin bilan bog'laning." }); return; }
      var ff = Object.assign({ fromCountry: 'UZ', toCountry: 'UZ', toCityIntl: '', currency: 'UZS', incoterms: '', volume: '', places: '', adr: '', consignee: '' }, f);
      var abroad = ff.toCountry !== 'UZ';
      if (abroad && !ff.toCityIntl.trim()) { self.setState({ err: 'Chet el shahrini kiriting.' }); return; }
      var body = {
        kind: f.kind, price: KV.num(f.budget) ? String(KV.num(f.budget)) : '',
        cargo_name: f.cargo.trim(), cargo_weight: f.w.replace(/[^\d.,]/g, '').replace(',', '.'), car_type_needed: f.body.toLowerCase(),
        from_city: f.wh.split(',')[0].trim(), from_address: f.wh, to_city: f.to, notes: f.note || '',
        pickup_date: dateFromDdmm(f.date).toISOString(), offer_deadline: deadlineFrom(f.ends).toISOString(),
        targets: self._partners.map(function (p) { return p.id; }),
        // xalqaro maydonlar (bo'sh bo'lsa server standartni qo'yadi: UZ, UZS)
        from_country: ff.fromCountry, to_country: ff.toCountry, currency: ff.currency, incoterms: ff.incoterms,
        cargo_volume: String(ff.volume || '').replace(',', '.').replace(/[^\d.]/g, ''), cargo_places: String(ff.places || '').replace(/\D/g, ''),
        adr_class: ff.adr, consignee: ff.consignee.trim(),
      };
      if (abroad) body.to_city = ff.toCityIntl.trim();
      self.act(KV.post('/api/v1/core/shipper/requests', body, KV.uid()), function (r) {
        self.setState({ view: 'reqs', tab: 'all', sel: r.request_no, f: Object.assign({}, self.state.f, { cargo: '', w: '', budget: '', note: '', volume: '', places: '', consignee: '' }) });
        self.flash(f.kind === 'auction' ? r.request_no + ' auksioni boshlandi. Dispetcherlar narx taklif qiladi.' : r.request_no + ' aniq narx bilan dispetcherlarga yuborildi.');
      });
    };
    return v;
  }
}

KV.start({ app: 'shipper', botType: 'cargo', demoTg: 900000031, Design: Component, Live: Live,
  who: { name: 'Shahzod Umarov', initials: 'SU', line: "Logistika bo'limi · Navbahor Qurilish", co: 'Navbahor Qurilish', logo: '/shared/pro/img/navbahor-qurilish.png', role: "Logistika bo'limi" } });
