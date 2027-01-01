/* Avtomatik yaratilgan: design/pro/src/R-Yuk-beruvchi.dc.html mantiqi aynan (faqat rasm manzillari almashtirilgan).
   Rasm manzillari almashtirilgan, mavzu bloki dizayn tizimiga (theme.js) ko'chirilgan.
   Qo'lda tahrirlamang: jonli ulanish live.js da. Qayta yaratish: node design/pro/build-panels.js */
/* Ranglar, tugma uslublari, logotiplar: dizayn tizimi /shared/pro/theme.js */
var RS = {auction: ["load", "Auksion"], market: ["load", "Dispetcher kutilmoqda"], taken: ["plan", "Dispetcher ko'rmoqda"], price: ["warn", "Narx taklifi bor"], ok: ["plan", "Tasdiqlandi"], go: ["go", "Yo'lda"], done: ["done", "Yetkazildi"]};
var NTS = {co: "Navoiy Trans Servis", disp: "Nodira Qodirova", dispI: "NQ", dispPhone: "+998 90 555 10 00"};
var KRM = {co: "Karmana Logistik", disp: "Sanjar Tursunov", dispI: "ST", dispPhone: "+998 90 555 62 40"};
var BXT = {co: "Buxoro Trans", disp: "Dilnoza Rajabova", dispI: "DR", dispPhone: "+998 90 555 83 11"};
var REQ0 = [
  {id: "YS-215", kind: "auction", fr: "Navoiy", to: "Buxoro", wh: "Navoiy, 2-zavod", cargo: "G'isht", w: "15 t", body: "Bort", date: "03.01", s: "auction", ends: "Bugun 20:00", start: "4 000 000",
   bids: [{co: KRM.co, disp: KRM.disp, dispPhone: KRM.dispPhone, r: "4,7", price: 3900000, eta: "03.01, 12:00", t: "18:12"}, {co: BXT.co, disp: BXT.disp, dispPhone: BXT.dispPhone, r: "4,6", price: 4150000, eta: "03.01, 10:00", t: "18:20"}],
   hist: [{t: "31.12, 17:40", e: "Auksion e'lon qilindi, boshlang'ich narx 4 000 000 so'm"}, {t: "31.12, 18:12", e: "Karmana Logistik taklif yubordi"}, {t: "31.12, 18:20", e: "Buxoro Trans taklif yubordi"}]},
  {id: "YS-213", fr: "Navoiy", to: "Jizzax", wh: "Navoiy, 2-zavod", cargo: "Sement M400", w: "22 t", body: "Tent", date: "02.01", s: "market", hist: [{t: "30.12, 19:52", e: "So'rov 6 ta kompaniya dispetcherlariga yuborildi"}]},
  {id: "YS-211", fr: "Navoiy", to: "Toshkent", wh: "Navoiy, 2-zavod", cargo: "Sement M500", w: "20 t", body: "Tent", date: "02.01", s: "price", co: NTS.co, disp: NTS.disp, dispI: NTS.dispI, dispPhone: NTS.dispPhone, price: "7 400 000", eta: "02.01, 18:00",
   hist: [{t: "30.12, 18:30", e: "So'rov yuborildi"}, {t: "30.12, 18:34", e: "Navoiy Trans Servis dispetcheri qabul qildi"}, {t: "30.12, 18:51", e: "Narx taklif qilindi: 7 400 000 so'm"}]},
  {id: "YS-205", fr: "Navoiy", to: "Toshkent", wh: "Navoiy, markaziy ombor", cargo: "Sement M400", w: "18 t", body: "Tent", date: "30.12", s: "go", co: NTS.co, disp: NTS.disp, dispI: NTS.dispI, dispPhone: NTS.dispPhone, price: "7 200 000", eta: "Bugun 21:15", plate: "85 A 245 BA", prog: 3,
   hist: [{t: "29.12, 16:10", e: "So'rov yuborildi"}, {t: "29.12, 16:12", e: "Navoiy Trans Servis qabul qildi"}, {t: "29.12, 16:40", e: "Narx tasdiqlandi: 7 200 000 so'm"}, {t: "30.12, 08:20", e: "Yuk ortildi, yo'lga chiqdi"}]},
  {id: "YS-199", fr: "Navoiy", to: "Samarqand", wh: "Navoiy, 2-zavod", cargo: "Sement M400", w: "16 t", body: "Tent", date: "27.12", s: "done", co: NTS.co, disp: NTS.disp, dispI: NTS.dispI, dispPhone: NTS.dispPhone, price: "5 600 000", eta: "27.12, 15:20", plate: "85 C 330 AA",
   hist: [{t: "26.12, 10:00", e: "So'rov yuborildi"}, {t: "27.12, 15:20", e: "Yetkazildi, yuk xati imzolandi"}]}
];
var ROUTE = {Toshkent: ["Samarqand", "Jizzax", "Guliston"], Buxoro: ["Qiziltepa"], Samarqand: ["Ziyovuddin"], Jizzax: ["Samarqand"], Qarshi: ["Kitob"]};
var FORM0 = {kind: "fixed", ends: "Bugun 20:00", wh: "Navoiy, 2-zavod", to: "Toshkent", cargo: "", w: "", body: "Tent", date: "02.01", budget: "", note: ""};
var TITLES = {reqs: ["Yuk so'rovlari", "Navbahor Qurilish AJ · Navoiy, 2-zavod"], "new": ["Yangi yuk", "Hamkor logistika kompaniyalariga so'rov"], track: ["Kuzatish", "Yo'ldagi yuklaringiz"]};
var sum = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
var num = v => parseInt(String(v || "").replace(/\D/g, ""), 10) || 0;
var now = () => "31.12, " + ["20:04", "20:05", "20:06", "20:07", "20:08"][Math.floor(Math.random() * 5)];

class Component extends DCLogic {
  constructor(props) {
    super(props);
    this.state = {view: "reqs", tab: "all", sel: "YS-215", reqs: REQ0, f: FORM0, err: "", next: 214, track: "YS-205", toast: "", dark: false};
    this._tm = [];
  }
  componentDidMount() { this.flow("YS-213", KRM, "5 000 000", "03.01, 12:00", 6000); this.bidAt("YS-215", Object.assign({r: "4,8", price: 3850000, eta: "03.01, 11:00"}, NTS), 7000); }
  bidAt(id, b, delay) {
    this._tm.push(setTimeout(() => { var r = this.state.reqs.find(x => x.id === id); if (!r || r.s !== "auction") return;
      var bid = {co: b.co, disp: b.disp, dispPhone: b.dispPhone, r: b.r, price: b.price, eta: b.eta, t: now().split(", ")[1]};
      this.upd(id, x => ({bids: (x.bids || []).concat([bid]), hist: this.addH(x, b.co + " taklif yubordi: " + sum(b.price) + " so'm")})); this.flash(id + ": " + b.co + " " + sum(b.price) + " so'm taklif qildi."); }, delay));
  }
  componentWillUnmount() { clearTimeout(this._t); this._tm.forEach(clearTimeout); }
  flash(m) { this.setState({toast: m}); clearTimeout(this._t); this._t = setTimeout(() => this.setState({toast: ""}), 3000); }
  upd(id, ch) { this.setState({reqs: this.state.reqs.map(r => r.id === id ? Object.assign({}, r, typeof ch === "function" ? ch(r) : ch) : r)}); }
  addH(r, e) { return r.hist.concat([{t: now(), e: e}]); }
  flow(id, who, price, eta, delay) {
    this._tm.push(setTimeout(() => { var r = this.state.reqs.find(x => x.id === id); if (!r || r.s !== "market") return;
      this.upd(id, x => Object.assign({s: "taken", hist: this.addH(x, who.co + " dispetcheri birinchi bo'lib qabul qildi")}, who)); this.flash(id + ": " + who.co + " dispetcheri qabul qildi va siz bilan bog'lanadi."); }, delay));
    this._tm.push(setTimeout(() => { var r = this.state.reqs.find(x => x.id === id); if (!r || r.s !== "taken") return;
      this.upd(id, x => ({s: "price", price: price, eta: eta, hist: this.addH(x, "Narx taklif qilindi: " + price + " so'm")})); this.flash(id + " uchun narx taklifi keldi: " + price + " so'm."); }, delay + 5000));
  }
  renderVals() {
    var s = this.state, self = this;
    theme(s.dark, this.props.brand || "#1F4E8C");
    var go = {}, nav = {};
    ["reqs", "new", "track"].forEach(k => { go[k] = () => self.setState({view: k}); nav[k] = s.view === k ? NAV_ON : NAV_OFF; });
    var act = r => r.s === "auction" || r.s === "market" || r.s === "taken" || r.s === "price" || r.s === "ok";
    var inT = (r, k) => k === "all" || (k === "open" ? act(r) : k === "go" ? r.s === "go" : r.s === k);
    var tabs = [["all", "Hammasi"], ["open", "Kelishilmoqda"], ["go", "Yo'lda"], ["done", "Yakunlangan"]].map(([k, l]) => ({label: l, n: s.reqs.filter(r => inT(r, k)).length, st: s.tab === k ? TAB_ON : TAB_OFF, pick: () => self.setState({tab: k})}));
    var deco = r => Object.assign({co: "", disp: "", dispI: "", dispPhone: "", price: "", eta: "", plate: ""}, r, {coLogo: logoOf(r.co),chip: chipSt(RS[r.s][0]), stl: r.s === "auction" ? "Auksion · " + (r.bids || []).length + " taklif" : RS[r.s][1], st: r.id === s.sel ? SEL_ON : "", pick: () => self.setState({sel: r.id}),
      isAuc: r.s === "auction", aucNote: "Tugaydi: " + (r.ends || "") + (r.start ? " · boshlang'ich narx " + r.start + " so'm" : ""),
      marketNote: r.kind === "fixed" && r.fixed ? "So'rov 6 ta hamkor kompaniya dispetcherlariga " + r.fixed + " so'm aniq narx bilan yuborildi. Birinchi qabul qilgan dispetcher shu narxda oladi." : "So'rov 6 ta hamkor logistika kompaniyasining dispetcherlariga yuborildi. Birinchi qabul qilgan dispetcher siz bilan bog'lanadi.",
      isMarket: r.s === "market", hasDisp: !!r.disp && r.s !== "market", isPrice: r.s === "price", hasCar: !!r.plate, canTrack: r.s === "go", canCancel: act(r), isDone: r.s === "done"});
    var reqs = s.reqs.filter(r => inT(r, s.tab)).map(deco);
    var selR = s.reqs.find(r => r.id === s.sel), sel = selR ? deco(selR) : null;
    var hist = sel ? sel.hist.slice().reverse().map((h, i, a) => ({t: h.t, e: h.e, line: i === a.length - 1 ? "background: transparent" : "background: " + CUR.track})) : [];
    var bids = [];
    if (selR && selR.s === "auction") {
      var bs = (selR.bids || []).slice().sort((a, b) => a.price - b.price);
      bids = bs.map((b, i) => Object.assign({}, b, {logo: logoOf(b.co), price: sum(b.price), best: i === 0, chip: chipSt("done"), box: i === 0 ? "box-shadow: inset 0 0 0 1.5px " + CUR.t : "",
        pick: () => { var id = selR.id;
          self.upd(id, x => ({s: "ok", co: b.co, disp: b.disp, dispI: "", dispPhone: b.dispPhone, price: sum(b.price), eta: b.eta, hist: self.addH(x, "Auksion yakunlandi: " + b.co + " tanlandi, " + sum(b.price) + " so'm")}));
          self.flash(b.co + " tanlandi. Dispetcherga tanlangani va sizning telefoningiz ko'rindi.");
          self._tm.push(setTimeout(() => { self.upd(id, x => ({s: "go", plate: "85 B 117 CA", prog: 0, hist: self.addH(x, "Mashina biriktirildi va yuk ortildi")})); self.flash(id + " yo'lga chiqdi. Kuzatish bo'limida ko'rinadi."); }, 6000)); }}));
    }
    var liveR = s.reqs.filter(r => r.s === "go");
    var trR = liveR.find(r => r.id === s.track) || liveR[0];
    var tr = trR ? deco(trR) : {};
    var stops = [];
    if (trR) {
      var names = [trR.fr].concat(ROUTE[trR.to] || []).concat([trR.to]), cur = Math.min(trR.prog || 0, names.length - 1);
      stops = names.map((n, i) => ({n: n, t: i < cur ? "O'tildi" : i === cur ? (i === 0 ? "Yuk ortildi" : "Hozir shu yerda") : (i === names.length - 1 ? "ETA " + trR.eta : "Keyingi nuqta"),
        dot: i < cur ? DONE : i === cur ? NOW : NEXT, line: i === names.length - 1 ? "background: transparent" : (i < cur ? DONE : "background: " + CUR.track)}));
    }
    // Yetkazishni kuzatish (mapcn Delivery Tracker): qolgan vaqt va km xarita bilan bir xil hisoblanadi (kv-map-data.js KVTrack)
    var trk = {price: "—", loaded: "—", left: "—", km: ""};
    if (trR) {
      var ti = typeof window !== "undefined" && window.KVTrack ? window.KVTrack(trR, stops.length) : null;
      var ld = (trR.hist || []).filter(h => /ortildi|yo'lga chiqdi/i.test(h.e)).pop();
      trk = {price: trR.price ? trR.price + " so'm" : "—", loaded: ld ? ld.t : "Hali ortilmagan", left: ti ? ti.left : (trR.eta || "—"), km: ti ? ti.leftKm + " km" : ""};
    }
    var set = {};
    ["wh", "to", "cargo", "w", "body", "date", "budget", "note", "ends"].forEach(k => { set[k] = e => self.setState({f: Object.assign({}, self.state.f, {[k]: e.target.value}), err: ""}); });
    var t = TITLES[s.view];
    return Object.assign(themeVals(self), {
      go: go, nav: nav, title: t[0], subtitle: t[1], toastOn: !!s.toast, toast: s.toast,
      actCount: s.reqs.filter(r => r.s === "price" || (r.s === "auction" && (r.bids || []).length)).length || "", activeN: s.reqs.filter(r => act(r) || r.s === "go").length,
      isReqs: s.view === "reqs", isNew: s.view === "new", isTrack: s.view === "track",
      tabs: tabs, reqs: reqs, noReqs: reqs.length === 0, hasSel: !!sel, sel: sel || {}, hist: hist,
      bids: bids, noBids: !!selR && selR.s === "auction" && bids.length === 0,
      isFixed: s.f.kind === "fixed", isAuc: s.f.kind === "auction", submitLabel: s.f.kind === "auction" ? "Auksionni boshlash" : "Dispetcherlarga yuborish",
      kinds: [["fixed", "Aniq narx", "Narxni o'zingiz belgilaysiz. Birinchi qabul qilgan dispetcher shu narxda oladi."], ["auction", "Auksion", "Dispetcherlar narx taklif qiladi, siz eng mosini tanlaysiz."]].map(([k, t, d]) => ({t: t, d: d, on: s.f.kind === k ? "true" : "false",
        st: s.f.kind === k ? "box-shadow: inset 0 0 0 1.5px " + CUR.t : "box-shadow: " + CUR.in, dot: s.f.kind === k ? "border: 6px solid " + CUR.t : "border: 2px solid " + CUR.nextB,
        pick: () => self.setState({f: Object.assign({}, self.state.f, {kind: k}), err: ""})})),
      callDisp: () => self.flash((sel ? sel.disp : "Dispetcher") + "ga qo'ng'iroq: " + (sel ? sel.dispPhone : "") + " (namuna)"),
      approvePrice: () => { var id = sel.id; self.upd(id, x => ({s: "ok", hist: self.addH(x, "Narx tasdiqlandi: " + x.price + " so'm")})); self.flash(id + " narxi tasdiqlandi. Dispetcher mashina biriktiradi.");
        self._tm.push(setTimeout(() => { self.upd(id, x => ({s: "go", plate: "85 C 330 AA", prog: 0, hist: self.addH(x, "Mashina biriktirildi va yuk ortildi")})); self.flash(id + " yo'lga chiqdi. Kuzatish bo'limida ko'rinadi."); }, 5000)); },
      rejectPrice: () => { var id = sel.id, was = sel.co;
        self.upd(id, x => ({s: "market", co: "", disp: "", dispI: "", dispPhone: "", price: "", hist: self.addH(x, was + " narxi rad etildi, so'rov boshqa logistika kompaniyalariga uzatildi")}));
        self.flash(id + " boshqa logistika kompaniyalarining dispetcherlariga uzatildi."); self.flow(id, was === BXT.co ? KRM : BXT, "7 150 000", "02.01, 20:00", 5000); },
      trackSel: () => self.setState({view: "track", track: s.sel}),
      cancelSel: () => { self.setState({reqs: s.reqs.filter(r => r.id !== s.sel), sel: null}); self.flash(s.sel + " bekor qilindi, dispetcherga xabar boradi."); },
      docSel: () => self.flash(s.sel + " yuk xati va hisob-faktura ochildi (namuna)."),
      repeatSel: () => self.setState({view: "new", f: Object.assign({}, FORM0, {wh: sel.wh, to: sel.to, cargo: sel.cargo, w: sel.w.replace(" t", ""), body: sel.body})}),
      f: s.f, set: set, formErr: s.err, resetForm: () => self.setState({f: FORM0, err: ""}),
      submit: () => {
        var f = self.state.f;
        if (!f.cargo.trim() || !f.w.trim()) { self.setState({err: "Yuk turi va og'irligini kiriting."}); return; }
        if (f.kind === "fixed" && !num(f.budget)) { self.setState({err: "Aniq narxli e'lon uchun narxni kiriting."}); return; }
        var id = "YS-" + s.next, base = {id: id, kind: f.kind, fr: f.wh.split(",")[0], to: f.to, wh: f.wh, cargo: f.cargo.trim(), w: f.w.trim().replace(/\s*t$/, "") + " t", body: f.body, date: f.date};
        if (f.kind === "auction") {
          var st = num(f.budget), r = Object.assign(base, {s: "auction", ends: f.ends, start: st ? sum(st) : "", bids: [], hist: [{t: now(), e: "Auksion e'lon qilindi" + (st ? ", boshlang'ich narx " + sum(st) + " so'm" : "")}]});
          self.setState({reqs: [r].concat(s.reqs), next: s.next + 1, view: "reqs", tab: "all", sel: id, f: FORM0});
          self.flash(id + " auksioni boshlandi. Dispetcherlar narx taklif qiladi.");
          var b0 = st || 6000000;
          self.bidAt(id, Object.assign({r: "4,6", price: Math.round(b0 * 0.97 / 10000) * 10000, eta: f.date + ", 16:00"}, BXT), 3000);
          self.bidAt(id, Object.assign({r: "4,8", price: Math.round(b0 * 0.94 / 10000) * 10000, eta: f.date + ", 14:00"}, NTS), 6000);
          self.bidAt(id, Object.assign({r: "4,7", price: Math.round(b0 * 0.99 / 10000) * 10000, eta: f.date + ", 12:00"}, KRM), 9000);
        } else {
          var fx = sum(num(f.budget)), r2 = Object.assign(base, {s: "market", fixed: fx, hist: [{t: now(), e: "So'rov " + fx + " so'm aniq narx bilan 6 ta kompaniya dispetcherlariga yuborildi"}]});
          self.setState({reqs: [r2].concat(s.reqs), next: s.next + 1, view: "reqs", tab: "all", sel: id, f: FORM0});
          self.flash(id + " aniq narx bilan dispetcherlarga yuborildi.");
          self._tm.push(setTimeout(() => { var x0 = self.state.reqs.find(x => x.id === id); if (!x0 || x0.s !== "market") return;
            self.upd(id, x => Object.assign({s: "ok", price: fx, eta: f.date + ", 17:00", hist: self.addH(x, NTS.co + " dispetcheri " + fx + " so'mga birinchi bo'lib qabul qildi")}, NTS));
            self.flash(id + ": " + NTS.co + " dispetcheri sizning narxingizda qabul qildi."); }, 4000));
        }
      },
      hasLive: !!trR, noLive: !trR, live: liveR.map(r => ({id: r.id, fr: r.fr, to: r.to, tst: trR && r.id === trR.id ? TAB_ON : TAB_OFF, pick: () => self.setState({track: r.id})})),
      tr: tr, stops: stops, trk: trk, showStops: !!s.stopsOpen, stopsLbl: s.stopsOpen ? "Yo'l tarixini yopish" : "Yo'l tarixi",
      toggleStops: () => self.setState({stopsOpen: !self.state.stopsOpen}),
      callTrackDisp: () => self.flash((tr.disp || "Dispetcher") + "ga qo'ng'iroq: " + (tr.dispPhone || "") + " (namuna)"),
      shareLink: () => self.flash("Kuzatish havolasi qabul qiluvchi omborga yuborildi (namuna).")
    });
  }
}
