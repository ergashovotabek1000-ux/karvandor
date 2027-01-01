/* Avtomatik yaratilgan: design/pro/src/R-Dispetcher.dc.html mantiqi aynan (faqat rasm manzillari almashtirilgan).
   Rasm manzillari almashtirilgan, mavzu bloki dizayn tizimiga (theme.js) ko'chirilgan.
   Qo'lda tahrirlamang: jonli ulanish live.js da. Qayta yaratish: node design/pro/build-panels.js */
/* Ranglar, tugma uslublari, logotiplar: dizayn tizimi /shared/pro/theme.js */
var ST = {go: "Yo'lda", load: "Yuklanmoqda", warn: "Haydovchi yo'q", plan: "Rejada", done: "Yetkazildi"};
var ORD0 = [
 {id: "KV-1042", fr: "Navoiy", to: "Toshkent", cargo: "Sement", w: "18 t", client: "Navbahor Qurilish", t: "go", drv: "Aziz Rahimov", plate: "85 A 245 BA", eta: "17:40", price: "7 200 000", prog: 58},
 {id: "KV-1043", fr: "Navoiy", to: "Buxoro", cargo: "Mineral o'g'it", w: "12 t", client: "Konimex Agro", t: "load", drv: "Sardor Karimov", plate: "85 B 117 CA", eta: "15:10", price: "2 900 000", prog: 6},
 {id: "KV-1044", fr: "Zarafshon", to: "Navoiy", cargo: "Metall konstruksiya", w: "20 t", client: "Zarafshon Metall", t: "warn", drv: "Tayinlanmagan", plate: "", eta: "", price: "4 600 000", prog: 0},
 {id: "KV-1045", fr: "Navoiy", to: "Qarshi", cargo: "Oziq-ovqat", w: "8 t", client: "Qizilqum Savdo", t: "plan", drv: "Jamshid Tursunov", plate: "85 A 902 DB", eta: "Ertaga 09:00", price: "3 400 000", prog: 0},
 {id: "KV-1046", fr: "Toshkent", to: "Navoiy", cargo: "G'isht", w: "15 t", client: "Karmana Uy-joy", t: "done", drv: "Bekzod Aliyev", plate: "85 C 330 AA", eta: "12:05", price: "6 800 000", prog: 100}
];
var DRV = [
 {n: "Aziz Rahimov", i: "AR", plate: "85 A 245 BA", car: "Shacman, samosval 25 t", r: "4,9", trips: 21, base: "Navoiy"},
 {n: "Sardor Karimov", i: "SK", plate: "85 B 117 CA", car: "Howo, tent 20 t", r: "4,8", trips: 18, base: "Navoiy"},
 {n: "Jamshid Tursunov", i: "JT", plate: "85 A 902 DB", car: "Isuzu, bort 8 t", r: "4,8", trips: 16, base: "Navoiy"},
 {n: "Bekzod Aliyev", i: "BA", plate: "85 C 330 AA", car: "MAN TGX, ref 18 t", r: "4,7", trips: 19, base: "Navoiy, 12:05 dan beri"},
 {n: "Dilshod Nazarov", i: "DN", plate: "85 E 044 CA", car: "Gazel, furgon 2 t", r: "4,6", trips: 14, base: "Karmana"},
 {n: "Ulug'bek Sobirov", i: "US", plate: "85 D 518 BA", car: "KAMAZ, bort 15 t", r: "4,5", trips: 12, base: "Dam olishda", rest: true}
];
var REQ0 = [
 {id: "YS-215", kind: "auction", from: "Navbahor Qurilish", contact: "Shahzod Umarov", phone: "+998 90 555 31 07", fr: "Navoiy", to: "Buxoro", cargo: "G'isht", w: "15 t", body: "Bort", date: "03.01", price: "4 000 000", s: "auction", bids: 2, best: 3900000, ends: "bugun 20:00"},
 {id: "YS-216", kind: "auction", from: "Zarafshon Metall", contact: "Rustam Qosimov", phone: "+998 93 555 26 90", fr: "Zarafshon", to: "Toshkent", cargo: "Metall prokat", w: "20 t", body: "Bort", date: "04.01", price: "9 000 000", s: "bid", bids: 4, best: 8200000, myBid: 8200000, ends: "bugun 19:00"},
 {id: "YS-213", from: "Navbahor Qurilish", contact: "Shahzod Umarov", phone: "+998 90 555 31 07", fr: "Navoiy", to: "Jizzax", cargo: "Sement", w: "22 t", body: "Tent", date: "02.01", price: "4 800 000", s: "open"},
 {id: "YS-212", from: "Navoiy Tekstil", contact: "Gulnora Hamidova", phone: "+998 91 555 44 18", fr: "Navoiy", to: "Samarqand", cargo: "Paxta tolasi", w: "10 t", body: "Tent", date: "31.12", price: "3 100 000", s: "open"},
 {id: "YS-207", from: "Qizilqum Savdo", contact: "Botir Rahimov", phone: "+998 93 555 70 22", fr: "Toshkent", to: "Navoiy", cargo: "Oziq-ovqat", w: "6 t", body: "Refrijerator", date: "31.12", price: "5 200 000", s: "open", fwd: "Karmana Logistik uzatdi: narx kelishilmadi"},
 {id: "YS-209", from: "Konimex Agro", contact: "Akmal Nurmatov", phone: "+998 94 555 08 63", fr: "Navoiy", to: "Buxoro", cargo: "O'g'it", w: "15 t", body: "Samosval", date: "03.01", price: "3 300 000", s: "other", by: "Buxoro Trans"}
];
var KSER = {active: [3, 4, 3, 5, 4, 3, 0], reqs: [5, 3, 6, 4, 7, 2, 0], warn: [0, 1, 2, 0, 1, 1, 0], free: [1, 2, 1, 3, 2, 2, 0]};
var KDAYS = ["Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Bugun"];
var RST = {auction: ["load", "Auksion"], bid: ["plan", "Taklif yuborildi"], won: ["go", "Sizni tanlashdi"], lost: ["plan", "Boshqasi tanlandi"], open: ["warn", "Yangi"], other: ["plan", "Band"], mine: ["go", "Siz qabul qildingiz"], fwd: ["load", "Uzatildi"]};
var sumD = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
var FORM0 = {fr: "Navoiy", to: "Toshkent", cargo: "", w: "", client: "", price: "", drv: "", date: "31.12"};
var TITLES = {orders: ["Buyurtmalar", "Chorshanba, 30-dekabr · bugungi reyslar"], reqs: ["Yuk e'lonlari", "Hamkor korxonalardan kelgan yuklar"], "new": ["Yangi reys", "Yuk, mashina va haydovchini tanlang"], drivers: ["Haydovchilar", "31 kishidan 6 tasi ko'rsatilgan"], map: ["Xarita", "Yo'ldagi mashinalar"]};

class Component extends DCLogic {
  constructor(props) {
    super(props);
    this.state = {view: "orders", filter: "all", q: "", sel: "KV-1042", mapSel: "KV-1042", assign: false, toast: "", orders: ORD0, reqs: REQ0, f: FORM0, err: "", next: 1047, drafts: {}, bidd: {}, dark: false, approved: true};
  }
  componentDidMount() { this._c = setTimeout(() => { var r = this.state.reqs.find(x => x.id === "YS-213"); if (r && r.s === "open") { this.updR("YS-213", {s: "other", by: "Karmana Logistik"}); this.flash("YS-213 ni Karmana Logistik dispetcheri birinchi bo'lib qabul qildi."); } }, 9000);
    this._w = setTimeout(() => { var r = this.state.reqs.find(x => x.id === "YS-216"); if (r && r.s === "bid") { this.updR("YS-216", {s: "won", price: sumD(r.myBid)}); this.flash("Zarafshon Metall YS-216 bo'yicha sizning taklifingizni tanladi. Mijoz raqami ochildi."); } }, 12000); }
  componentWillUnmount() { clearTimeout(this._t); clearTimeout(this._c); clearTimeout(this._f); clearTimeout(this._w); clearTimeout(this._b); }
  updR(id, ch) { this.setState({reqs: this.state.reqs.map(r => r.id === id ? Object.assign({}, r, ch) : r)}); }
  flash(msg) { this.setState({toast: msg}); clearTimeout(this._t); this._t = setTimeout(() => this.setState({toast: ""}), 2800); }
  upd(id, ch) { this.setState({orders: this.state.orders.map(o => o.id === id ? Object.assign({}, o, ch) : o)}); }
  busy(name) { return this.state.orders.find(o => o.drv === name && o.t !== "done"); }
  renderVals() {
    var s = this.state, self = this;
    theme(s.dark);
    var go = {}, nav = {};
    ["orders", "reqs", "new", "drivers", "map"].forEach(k => { go[k] = () => self.setState({view: k, assign: false}); nav[k] = s.view === k ? NAV_ON : NAV_OFF; });
    var drivers = DRV.map(d => {
      var b = self.busy(d.n);
      var t = d.rest ? "plan" : (b ? b.t : "done");
      var stl = d.rest ? "Dam olishda" : (b ? ST[b.t] + " · " + b.id : "Bo'sh");
      var where = d.rest ? "Ertaga 09:00 dan ishda" : (b ? b.fr + " → " + b.to : d.base);
      var free = !d.rest && !b;
      return Object.assign({}, d, {chip: chipSt(t), stl: stl, where: where, free: free,
        call: () => self.flash(d.n + "ga qo'ng'iroq: +998 90 555 12 34 (namuna)"),
        give: () => self.setState({view: "new", f: Object.assign({}, s.f, {drv: d.n})}),
        assign: () => { self.upd(s.sel, {drv: d.n, plate: d.plate, t: "plan", eta: "Ertaga 09:00"}); self.setState({assign: false}); self.flash(s.sel + " uchun " + d.n + " biriktirildi. Haydovchiga botda xabar ketadi."); }});
    });
    var freeDrivers = drivers.filter(d => d.free);
    var q = s.q.trim().toLowerCase();
    var match = o => !q || (o.id + " " + o.client + " " + o.fr + " " + o.to + " " + o.drv).toLowerCase().indexOf(q) >= 0;
    var inF = (o, f) => f === "all" || (f === "go" ? (o.t === "go" || o.t === "load") : o.t === f);
    var tabsDef = [["all", "Hammasi"], ["go", "Yo'lda"], ["plan", "Rejada"], ["warn", "Haydovchisiz"], ["done", "Yetkazildi"]];
    var tabs = tabsDef.map(([k, l]) => ({label: l, n: s.orders.filter(o => inF(o, k) && match(o)).length, st: s.filter === k ? TAB_ON : TAB_OFF, pick: () => self.setState({filter: k})}));
    var deco = o => Object.assign({}, o, {chip: chipSt(o.t), stl: ST[o.t], st: o.id === s.sel ? SEL_ON : "", mst: o.id === s.mapSel ? SEL_ON : "",
      pick: () => self.setState({sel: o.id, det: self.state.sel === o.id ? !self.state.det : false}), pickMap: () => self.setState({mapSel: o.id}), eta: o.eta || "—", plate: o.plate || "Mashina yo'q"});
    var orders = s.orders.filter(o => inF(o, s.filter) && match(o)).map(deco);
    var selO = s.orders.find(o => o.id === s.sel);
    var sel = selO ? deco(selO) : null;
    var live = s.orders.filter(o => o.t === "go" || o.t === "load" || o.t === "plan").map(deco);
    var mapO = live.find(o => o.id === s.mapSel) || live[0] || deco(s.orders[0]);
    var reqs = s.reqs.map(r => Object.assign({fwd: "", by: "", bids: 0, best: 0, myBid: 0, ends: ""}, r, {logo: logoOf(r.from),
      chip: chipSt(RST[r.s][0]), stl: r.s === "other" ? "Band: " + r.by : RST[r.s][1], hasFwd: !!r.fwd, mine: r.s === "mine" || r.s === "won", locked: ["open", "other", "fwd"].indexOf(r.s) >= 0,
      isAuc: r.kind === "auction", priceLbl: r.kind === "auction" ? (r.s === "won" ? "Kelishilgan narx" : "Boshlang'ich narx") : "Aniq narx", best: sumD(r.best || 0), myBid: sumD(r.myBid || 0),
      won: r.s === "won", canBid: r.s === "auction", bidWait: r.s === "bid", lost: r.s === "lost", canFwd: r.s === "mine",
      bidDraft: s.bidd[r.id] || "", setBid: e => self.setState({bidd: Object.assign({}, self.state.bidd, {[r.id]: e.target.value})}),
      sendBid: () => { var v = parseInt(String(self.state.bidd[r.id] || "").replace(/\D/g, ""), 10) || 0;
        if (!v) { self.flash("Narxni so'mda kiriting."); return; }
        var wasBid = r.s === "bid" || !!r.myBid;
        self.updR(r.id, {s: "bid", myBid: v, bids: (r.bids || 0) + (wasBid ? 0 : 1), best: Math.min(r.best || v, v)});
        self.flash(r.id + ": " + sumD(v) + " so'm taklifingiz " + r.from + "ga yuborildi.");
        clearTimeout(self._b); self._b = setTimeout(() => { var x = self.state.reqs.find(q => q.id === r.id); if (!x || x.s !== "bid") return;
          if (v <= (r.best || v)) { self.updR(r.id, {s: "won", price: sumD(v)}); self.flash(r.from + " sizning taklifingizni tanladi. Mijoz raqami ochildi."); }
          else { self.updR(r.id, {s: "lost"}); self.flash(r.from + " boshqa dispetcher taklifini tanladi."); } }, 6000); },
      editBid: () => self.setState({bidd: Object.assign({}, s.bidd, {[r.id]: String(r.myBid || "")}), reqs: s.reqs.map(x => x.id === r.id ? Object.assign({}, x, {s: "auction"}) : x)}),
      canAccept: r.s === "open", takenOther: r.s === "other" || r.s === "fwd",
      box: r.s === "mine" ? "outline: 2px solid " + CUR.t : (r.s === "other" || r.s === "fwd" ? "opacity: 0.72" : ""),
      lockNote: r.s === "open" ? "Mijoz raqami qabul qilgandan keyin ko'rinadi" : r.s === "other" ? r.by + " dispetcheri birinchi bo'lib qabul qildi" : "Siz uzatdingiz. Boshqa logistika kompaniyalarida faol.",
      draft: s.drafts[r.id] || "", setDraft: e => self.setState({drafts: Object.assign({}, self.state.drafts, {[r.id]: e.target.value})}),
      accept: () => { self.updR(r.id, {s: "mine"}); self.flash(r.id + " sizga biriktirildi. Boshqa dispetcherlarda qabul qilish tugmasi o'chdi."); },
      call: () => self.flash(r.contact + "ga qo'ng'iroq: " + r.phone + " (namuna)"),
      deal: () => { var id = "KV-" + s.next, price = (s.drafts[r.id] || "").trim() || r.price;
        self.setState({next: s.next + 1, reqs: s.reqs.filter(x => x.id !== r.id), sel: id, view: "orders", filter: "all",
          orders: [{id: id, fr: r.fr, to: r.to, cargo: r.cargo, w: r.w, client: r.from, t: "warn", drv: "Tayinlanmagan", plate: "", eta: "", price: price, prog: 0}].concat(s.orders)});
        self.flash(id + " buyurtmasi ochildi, narx " + price + " so'm. Endi haydovchi biriktiring."); },
      forward: () => { self.updR(r.id, {s: "fwd"}); self.flash(r.id + " boshqa logistika kompaniyalari dispetcherlariga uzatildi.");
        clearTimeout(self._f); self._f = setTimeout(() => self.flash(r.id + " ni Buxoro Trans dispetcheri qabul qildi."), 6000); }}));
    var set = {};
    ["fr", "to", "cargo", "w", "client", "price", "drv", "date"].forEach(k => { set[k] = e => self.setState({f: Object.assign({}, self.state.f, {[k]: e.target.value}), err: ""}); });
    var t = TITLES[s.view];
    var kv = {active: s.orders.filter(o => o.t === "go" || o.t === "load").length, reqs: s.reqs.filter(r => r.s === "open" || r.s === "auction").length, warn: s.orders.filter(o => o.t === "warn").length, free: freeDrivers.length};
    self.kpiActive = () => self.setState({view: "orders", filter: "go"}); self.kpiWarn = () => self.setState({view: "orders", filter: "warn"});
    return Object.assign(themeVals(self), {
      go: go, nav: nav, title: t[0], subtitle: t[1], q: s.q, setQ: e => self.setState({q: e.target.value}),
      reqCount: s.reqs.filter(r => r.s === "open" || r.s === "auction" || r.s === "won").length || "", toastOn: !!s.toast, toast: s.toast,
      k: kv, kc: [["active", "Faol reyslar", "yo'lda va yuklanmoqda", self.kpiActive], ["reqs", "Yangi yuk so'rovi", "yuk beruvchilardan", go.reqs], ["warn", "Haydovchisiz", "biriktirish kerak", self.kpiWarn], ["free", "Bo'sh haydovchi", "reys berish mumkin", go.drivers]].map(([key, label, sub, fn]) => {
        var ser = KSER[key].slice(0, 6).concat([kv[key]]), mx = Math.max.apply(null, ser.concat([1])), pk = s.kday && s.kday[key] !== undefined ? s.kday[key] : 6;
        return {label: label, go: fn, val: ser[pk], vst: key === "warn" && ser[pk] > 0 ? "color: " + CUR.warn : "", note: pk === 6 ? sub : KDAYS[pk].toLowerCase(),
          bars: ser.map((v, i) => ({h: 6 + Math.round(v / mx * 30), title: KDAYS[i] + ": " + v, st: "background: " + (i === pk ? CUR.t + "; box-shadow: 0 0 10px " + CUR.t + "99" : CUR.track),
            pick: () => self.setState({kday: Object.assign({}, self.state.kday || {}, {[key]: i})})}))};
      }),
      kpiActive: () => self.setState({view: "orders", filter: "go"}), kpiWarn: () => self.setState({view: "orders", filter: "warn"}),
      isOrders: s.view === "orders", isReqs: s.view === "reqs", isNew: s.view === "new", isDrivers: s.view === "drivers", isMap: s.view === "map",
      tabs: tabs, orders: orders, noOrders: orders.length === 0, hasSel: !!sel, sel: sel || {}, showDet: !!sel && !!s.det, detHint: s.det ? "Yopish uchun yukni yana bosing" : "Ma'lumot uchun yukni yana bosing",
      selWarn: !!sel && sel.t === "warn", selPlan: !!sel && sel.t === "plan", selLoad: !!sel && sel.t === "load", selGo: !!sel && sel.t === "go",
      selActive: !!sel && sel.t !== "done" && sel.t !== "warn", selCancel: !!sel && (sel.t === "warn" || sel.t === "plan"), selDone: !!sel && sel.t === "done",
      openAssign: () => self.setState({assign: true}), closeModal: () => self.setState({assign: false}), assignOpen: s.assign && !!sel,
      startTrip: () => { self.upd(s.sel, {t: "go", prog: 5, eta: "Bugun 19:30"}); self.flash(s.sel + " yo'lga chiqdi. Mijozga kuzatish havolasi ketadi."); },
      deliver: () => { self.upd(s.sel, {t: "done", prog: 100}); self.flash(s.sel + " yetkazildi. Hisob-faktura tayyorlanadi."); },
      msgDriver: () => self.flash(sel.drv + "ga Telegram bot orqali xabar yuborildi (namuna)."),
      cancelOrder: () => { self.setState({orders: s.orders.filter(o => o.id !== s.sel), sel: null}); self.flash(s.sel + " bekor qilindi."); },
      openDoc: () => self.flash(s.sel + " yuk xati (CMR) ochildi (namuna)."),
      reqs: reqs, noReqs: reqs.length === 0,
      approved: s.approved, notApproved: !s.approved, approvedLabel: s.approved ? "Namuna: tasdiqlanmagan dispetcher ko'rinishi" : "Namuna: tasdiqlangan ko'rinishga qaytish",
      toggleApproved: () => self.setState({approved: !s.approved}), remindBoss: () => self.flash("Rustam Ergashevga eslatma yuborildi (namuna)."), checkStatus: () => self.flash("Ariza hali ko'rib chiqilmoqda."), drivers: drivers, freeDrivers: freeDrivers, noFree: freeDrivers.length === 0,
      live: live, mapSel: mapO,
      f: s.f, set: set, formErr: s.err,
      resetForm: () => self.setState({f: FORM0, err: ""}),
      createTrip: () => {
        var f = self.state.f;
        if (!f.cargo.trim() || !f.w.trim()) { self.setState({err: "Yuk turi va og'irligini kiriting."}); return; }
        if (f.fr === f.to) { self.setState({err: "Qayerdan va qayerga bir xil bo'lmasin."}); return; }
        var d = DRV.find(x => x.n === f.drv);
        var id = "KV-" + s.next;
        var o = {id: id, fr: f.fr, to: f.to, cargo: f.cargo.trim(), w: f.w.trim().replace(/\s*t$/, "") + " t", client: f.client.trim() || "Yangi mijoz", t: d ? "plan" : "warn",
          drv: d ? d.n : "Tayinlanmagan", plate: d ? d.plate : "", eta: d ? f.date + ", 09:00" : "", price: f.price.trim() || "Kelishiladi", prog: 0};
        self.setState({orders: [o].concat(s.orders), next: s.next + 1, view: "orders", filter: "all", sel: id, f: FORM0});
        self.flash(id + " reysi yaratildi" + (d ? ", " + d.n + "ga botda xabar ketadi." : ". Haydovchini keyin biriktiring."));
      }
    });
  }
}
