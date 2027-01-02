/**
 * Haydovchi ilovasi (Telegram Mini App) — jonli ulanish. Dizayn (design.js, index.html) o'zgarmaydi.
 * Reys: haydovchiga biriktirilgan buyurtmalar (/api/v1/core/orders). Holat tugmasi serverga yoziladi:
 *   yuklash joyiga yetib keldim → loading, yo'lga chiqdim → on_road, yuk topshirildi → delivered.
 * Aloqa faqat dispetcher bilan (yuk beruvchi bilan emas). Joylashuv ulashish yoqilgan bo'lsa reys davomida
 * har 30 soniyada /api/v1/driver/position ga yuboriladi.
 */
/* global Component, KV, KI, SLIDES */
var MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
var STEP_OF = { pending: 0, loading: 1, on_road: 2, delivered: 4 };

function dayTime(iso) { if (!iso) return ''; var d = new Date(iso); return d.getDate() + ' ' + MON[d.getMonth()] + ', ' + KV.hhmm(iso); }
function tripView(o) {
  return { id: o.order_no, fr: o.from_city, to: o.to_city, frAddr: o.from_address || o.from_city, toAddr: o.to_address || o.to_city,
    cargo: o.cargo_name || '', w: KV.tons(o.cargo_weight), km: '', pay: '—', client: o.customer_company || '',
    dateFr: dayTime(o.pickup_date), dateTo: dayTime(o.delivery_date), date: KV.ddmm(o.pickup_date) };
}

class Live extends Component {
  constructor(props) {
    super(props);
    this._orders = [];
    this.state = Object.assign({}, this.state, { trip: null, step: 0, offers: [], queue: [] });
  }
  componentDidMount() {
    var self = this;
    KV.get('/api/v1/driver/me').then(function (me) {
      var v = me && me.vehicle;
      if (v) SLIDES[0][1] = [v.model, v.plate_number].filter(Boolean).join(' · ') + ". Kunlik ko'rik, hujjatlar va suratlar bir joyda.";
      self.setState({});
    }).catch(function () {});
    this.reload().catch(function (e) { self.flash(e.message); });
    this._poll = setInterval(function () { if (!document.hidden) self.reload().catch(function () {}); }, 20000);
    this._geo = setInterval(function () { self.sendPosition(); }, 30000);
  }
  componentWillUnmount() { super.componentWillUnmount(); clearInterval(this._poll); clearInterval(this._geo); }

  reload() {
    var self = this;
    return KV.get('/api/v1/core/orders?status=active').then(function (orders) {
      var mine = orders.filter(function (o) { return o.status !== 'cancelled' && o.status !== 'delivered'; })
        .sort(function (a, b) { return (STEP_OF[b.status] - STEP_OF[a.status]) || (new Date(a.pickup_date || a.created_at) - new Date(b.pickup_date || b.created_at)); });
      self._orders = mine;
      var s = self.state;
      if (s.step === 4 && s.trip) return; // yakunlandi ekrani: haydovchi "Keyingi reysni ochish" bosguncha
      var cur = mine[0];
      // "Manzilga yetib keldim" (3-qadam) faqat ilovada: serverda hali on_road
      var keep3 = cur && s.trip && s.trip.id === cur.order_no && s.step === 3 && cur.status === 'on_road';
      self.setState({ trip: cur ? tripView(cur) : null, step: cur ? (keep3 ? 3 : STEP_OF[cur.status]) : 0, queue: mine.slice(1).map(tripView) });
    });
  }

  sendPosition() {
    if (!this.state.share || !this.state.trip || typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(function (p) {
      KV.post('/api/v1/driver/position', { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }).catch(function () {});
    }, function () {}, { enableHighAccuracy: true, maximumAge: 20000, timeout: 15000 });
  }

  renderVals() {
    var v = super.renderVals();
    var self = this;
    var cur = this._orders[0];
    var disp = cur && cur.dispatcher;
    var advance = v.nextStep; // dizayndagi qadamni oshirish va xabar
    var status = function (st) { return KV.post('/api/v1/core/orders/' + cur.id + '/status', { status: st }); };
    var next = function () {
      if (!cur) return;
      var step = self.state.step;
      var done = function () { advance(); if (step !== 3) self.reload().catch(function () {}); };
      var fail = function (e) { self.flash(e.message || 'Xatolik'); self.reload().catch(function () {}); };
      if (step === 0) status('loading').then(done, fail);
      else if (step === 1) status('on_road').then(done, fail);
      else if (step === 2) advance();
      else if (step === 3) status('delivered').then(done, fail);
    };
    var finish = function () { self.setState({ step: 0, trip: null }); self.reload().catch(function () {}); };
    v.nextStep = next;
    v.pillAct = function () { if (self.state.step >= 4) finish(); else next(); };
    v.finishTrip = finish;
    v.slA = self.mkSlider('act', function () { if (self.state.step >= 4) finish(); else next(); });
    v.callDisp = function () { if (disp && disp.phone) KV.tel(disp.phone); else self.flash('Dispetcher telefoni kiritilmagan.'); };
    v.msgDisp = v.callDisp;
    v.offers = []; v.noOffers = true;
    v.openNav = function () {
      if (!cur) return;
      var load = self.state.step <= 1;
      var q = encodeURIComponent((load ? (cur.from_address || cur.from_city) : (cur.to_address || cur.to_city)) + ', '
        + KI.countryName((load ? cur.from_country : cur.to_country) || 'UZ', 'en'));
      window.open('https://www.openstreetmap.org/search?query=' + q, '_blank');
    };
    var toggle = v.toggleShare;
    v.toggleShare = function () { toggle(); setTimeout(function () { self.sendPosition(); }, 0); };
    v.closeApp = function () { if (KV.tg && KV.tg.close) KV.tg.close(); };
    // Til tugmasi (o'zbekcha / ruscha) va chet el valyutasidagi narx
    Object.assign(v, KI.langVals());
    v.__post = KI.fix;
    return v;
  }
}

KV.start({ app: 'driver', botType: 'driver', demoTg: 900000013, Design: Component, Live: Live });
