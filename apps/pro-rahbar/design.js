/* Avtomatik yaratilgan: design/pro/src/R-Korxona.dc.html mantiqi aynan (faqat rasm manzillari almashtirilgan).
   Rasm manzillari almashtirilgan, mavzu bloki dizayn tizimiga (theme.js) ko'chirilgan.
   Qo'lda tahrirlamang: jonli ulanish live.js da. Qayta yaratish: node design/pro/build-panels.js */
/* Ranglar, tugma uslublari, logotiplar: dizayn tizimi /shared/pro/theme.js */
var PER = {
  week: {label: "Hafta", rev: "96,2 mln", revN: "+6% o'tgan haftaga", trips: "44", on: "95%", bars: [["Du", 14.1], ["Se", 16.8], ["Ch", 15.2], ["Pa", 18.4], ["Ju", 17.9], ["Sh", 9.6], ["Ya", 4.2]], note: "shu hafta, kunlar bo'yicha"},
  month: {label: "Oy", rev: "412,6 mln", revN: "+12% noyabrga", trips: "186", on: "94%", bars: [["1-hafta", 88.4], ["2-hafta", 97.1], ["3-hafta", 101.5], ["4-hafta", 96.2], ["5-hafta", 29.4]], note: "dekabr, haftalar bo'yicha"},
  year: {label: "Yil", rev: "4,21 mlrd", revN: "+31% 2025 yilga", trips: "2 064", on: "92%", bars: [["Iyl", 318], ["Avg", 341], ["Sen", 356], ["Okt", 372], ["Noy", 368], ["Dek", 412.6]], note: "so'nggi 6 oy"}
};
var TRIPS = [
  {id: "KV-1042", date: "30.12", route: "Navoiy → Toshkent", cargo: "Sement, 18 t", drv: "Aziz Rahimov", t: "go", rev: "7,2 mln", fuel: "1,9 mln"},
  {id: "KV-1043", date: "30.12", route: "Navoiy → Buxoro", cargo: "O'g'it, 12 t", drv: "Sardor Karimov", t: "load", rev: "2,9 mln", fuel: "0,6 mln"},
  {id: "KV-1044", date: "31.12", route: "Zarafshon → Navoiy", cargo: "Metall, 20 t", drv: "Tayinlanmagan", t: "warn", rev: "4,6 mln", fuel: "—"},
  {id: "KV-1045", date: "31.12", route: "Navoiy → Qarshi", cargo: "Oziq-ovqat, 8 t", drv: "Jamshid Tursunov", t: "plan", rev: "3,4 mln", fuel: "—"},
  {id: "KV-1046", date: "29.12", route: "Toshkent → Navoiy", cargo: "G'isht, 15 t", drv: "Bekzod Aliyev", t: "done", rev: "6,8 mln", fuel: "1,8 mln"},
  {id: "KV-1039", date: "28.12", route: "Navoiy → Samarqand", cargo: "Paxta, 10 t", drv: "Dilshod Nazarov", t: "done", rev: "3,1 mln", fuel: "0,7 mln"},
  {id: "KV-1037", date: "27.12", route: "Navoiy → Toshkent", cargo: "Sement, 24 t", drv: "Aziz Rahimov", t: "done", rev: "7,4 mln", fuel: "2,0 mln"}
];
var ST = {go: "Yo'lda", load: "Yuklanmoqda", warn: "Haydovchisiz", plan: "Rejada", done: "Yetkazildi"};
var FLEET0 = [
  {m: "Shacman X3000", photo: "/shared/pro/img/truck-shacman-x3000.jpg", p: "85 A 245 BA", k: "Samosval", cap: 25, load: 18, s: "go", parts: "Sement 18 t", drv: "Aziz Rahimov", where: "Jizzax yaqinida"},
  {m: "Howo Max", photo: "/shared/pro/img/truck-howo-max.jpg", p: "85 B 117 CA", k: "Tent", cap: 20, load: 12, s: "go", parts: "O'g'it 12 t", drv: "Sardor Karimov", where: "Navoiy, 2-ombor"},
  {m: "Isuzu NPR", photo: "/shared/pro/img/truck-isuzu-npr.jpg", p: "85 A 902 DB", k: "Bort", cap: 8, load: 8, s: "go", parts: "Un 5 t · Shakar 3 t", drv: "Jamshid Tursunov", where: "Ertaga Qarshiga"},
  {m: "MAN TGX", photo: "/shared/pro/img/truck-man-tgx.jpg", p: "85 C 330 AA", k: "Refrijerator", cap: 18, load: 0, s: "free", parts: "Bo'sh", drv: "Bekzod Aliyev", where: "Navoiy bazasi"},
  {m: "KAMAZ 54901", photo: "/shared/pro/img/truck-kamaz-54901.jpg", p: "85 D 518 BA", k: "Bort", cap: 15, load: 0, s: "service", parts: "Bo'sh", drv: "Ulug'bek Sobirov", where: "Servis, tormoz tizimi"},
  {m: "Gazel Next", photo: "/shared/pro/img/truck-gazel-next.jpg", p: "85 E 044 CA", k: "Furgon", cap: 2, load: 0, s: "free", parts: "Bo'sh", drv: "Dilshod Nazarov", where: "Karmana"}
];
var FS = {go: ["go", "Yo'lda"], free: ["done", "Bo'sh"], service: ["warn", "Servisda"]};
var DRV0 = [
  {n: "Aziz Rahimov", i: "AR", plate: "85 A 245 BA", phone: "+998 90 555 12 01", trips: 21, r: "4,9", on: true},
  {n: "Bekzod Aliyev", i: "BA", plate: "85 C 330 AA", phone: "+998 90 555 12 02", trips: 19, r: "4,7", on: true},
  {n: "Sardor Karimov", i: "SK", plate: "85 B 117 CA", phone: "+998 90 555 12 03", trips: 18, r: "4,8", on: true},
  {n: "Jamshid Tursunov", i: "JT", plate: "85 A 902 DB", phone: "+998 90 555 12 04", trips: 16, r: "4,8", on: true},
  {n: "Dilshod Nazarov", i: "DN", plate: "85 E 044 CA", phone: "+998 90 555 12 05", trips: 14, r: "4,6", on: true},
  {n: "Ulug'bek Sobirov", i: "US", plate: "85 D 518 BA", phone: "+998 90 555 12 06", trips: 12, r: "4,5", on: false}
];
var PAYS0 = [
  {client: "Navbahor Qurilish", sum: 21.6, note: "3 kun kechikdi, muddati 27.12 edi", late: true},
  {client: "Zarafshon Metall", sum: 18.4, note: "Muddati 02.01", late: false},
  {client: "Konimex Agro", sum: 11.0, note: "Muddati 05.01", late: false},
  {client: "Karmana Uy-joy", sum: 7.3, note: "Muddati 06.01", late: false}
];
var REP = [["Oylik moliyaviy hisobot", "Daromad, xarajat va foyda, dekabr"], ["Reyslar hisoboti", "186 reys, vaqtida yetkazish va kechikishlar"], ["Yoqilg'i hisoboti", "Har mashina bo'yicha sarf va narx"], ["Haydovchilar ish haqi", "Reyslar soni va hisoblangan haq"]];
var PEND0 = [{n: "Malika Yusupova", i: "MY", phone: "+998 90 555 77 31", date: "30.12, 19:40"}, {n: "Jasur Qodirov", i: "JQ", phone: "+998 97 555 20 14", date: "29.12, 11:05"}];
var DISP0 = [{n: "Nodira Qodirova", i: "NQ", phone: "+998 90 555 10 00", today: 3, month: 41, on: true}, {n: "Farrux Aliyev", i: "FA", phone: "+998 90 555 10 02", today: 1, month: 28, on: true}, {n: "Sevara Karimova", i: "SK", phone: "+998 90 555 10 03", today: 0, month: 12, on: true}];
var TITLES = {home: ["Logistika korxonasi", "Navoiy Trans Servis · 28 mashina, 31 haydovchi, 3 dispetcher"], disp: ["Dispetcherlar", "Tasdiqlash va ruxsatlar"], trips: ["Reyslar", "Dekabr 2026"], fleet: ["Park va haydovchilar", "Mashinalar, haydovchilar va yuklanish"], money: ["Moliya va hisobotlar", "To'lovlar, qarzdorlik va hisobotlar"]};
var H = (d, mo, from, to, cargo, t, client, st) => ({d: d, mo: mo, from: from, to: to, cargo: cargo, t: t, client: client, st: st});
var DOCS = (ins, tech, lic, drv) => [["Texnik pasport", "Doimiy", "ok"], ["OSAGO sug'urta", ins[0], ins[1]], ["Texnik ko'rik", tech[0], tech[1]], ["Yuk tashish litsenziyasi", lic, "ok"], ["Ishonchnoma", drv, "ok"]];
var CARX = {
  "85 A 245 BA": {from: "Navoiy", to: "Toshkent", prog: 64, eta: "bugun 16:40", speed: "72 km/soat", upd: "1 daqiqa oldin", where: "Jizzax yaqinida, M39 trassa", tech: "Soz", odo: "186 500",
    st: {month: [142, 7, "6 420"], year: [1680, 81, "74 300"], all: [4120, 203, "186 500"]},
    hist: [H("30", "dek", "Navoiy", "Toshkent", "Sement", 18, "Navbahor Qurilish", "go"), H("27", "dek", "Navoiy", "Toshkent", "Sement", 24, "Navbahor Qurilish", "done"), H("24", "dek", "Zarafshon", "Navoiy", "Metall", 22, "Zarafshon Metall", "done"), H("20", "dek", "Navoiy", "Samarqand", "G'isht", 25, "Samarqand Express", "done"), H("16", "dek", "Navoiy", "Buxoro", "Sement", 20, "Buxoro Trans", "done")],
    docs: DOCS(["20.01.2027 gacha", "soon"], ["14.06.2027 gacha", "ok"], "2028-yil martgacha", "Aziz Rahimov, 31.03.2027 gacha")},
  "85 B 117 CA": {from: "Navoiy", to: "Buxoro", prog: 8, eta: "bugun 19:10", speed: "turibdi, yuklanmoqda", upd: "3 daqiqa oldin", where: "Navoiy, 2-ombor", tech: "Soz", odo: "92 300",
    st: {month: [96, 6, "3 980"], year: [1120, 68, "41 700"], all: [2310, 141, "92 300"]},
    hist: [H("30", "dek", "Navoiy", "Buxoro", "O'g'it", 12, "Konimex Agro", "go"), H("26", "dek", "Navoiy", "Qarshi", "O'g'it", 20, "Qarshi Yuk Servis", "done"), H("22", "dek", "Buxoro", "Navoiy", "Paxta", 14, "Navoiy Tekstil", "done"), H("18", "dek", "Navoiy", "Toshkent", "O'g'it", 20, "Konimex Agro", "done")],
    docs: DOCS(["08.09.2027 gacha", "ok"], ["10.01.2027 gacha", "soon"], "2027-yil dekabrgacha", "Sardor Karimov, 30.06.2027 gacha")},
  "85 A 902 DB": {from: "Navoiy", to: "Qarshi", prog: 0, eta: "ertaga 11:30", speed: "jo'nashga tayyor", upd: "5 daqiqa oldin", where: "Navoiy bazasi, ertaga Qarshiga", tech: "Soz", odo: "64 900",
    st: {month: [48, 8, "2 760"], year: [512, 79, "28 400"], all: [1180, 176, "64 900"]},
    hist: [H("31", "dek", "Navoiy", "Qarshi", "Un, shakar", 8, "Qizilqum Savdo", "plan"), H("28", "dek", "Navoiy", "Karmana", "Oziq-ovqat", 6, "Qizilqum Savdo", "done"), H("25", "dek", "Navoiy", "Buxoro", "Un", 8, "Buxoro Trans", "done")],
    docs: DOCS(["15.05.2027 gacha", "ok"], ["02.04.2027 gacha", "ok"], "2028-yil yanvargacha", "Jamshid Tursunov, 31.12.2027 gacha")},
  "85 C 330 AA": {from: "", to: "", prog: 0, eta: "", speed: "", upd: "10 daqiqa oldin", where: "Navoiy bazasi, 1-qator", tech: "Soz, sovutgich tekshirilgan", odo: "121 400",
    st: {month: [72, 4, "3 100"], year: [910, 52, "48 900"], all: [2640, 148, "121 400"]},
    hist: [H("28", "dek", "Samarqand", "Navoiy", "Meva", 16, "Samarqand Express", "done"), H("23", "dek", "Navoiy", "Toshkent", "Go'sht mahsulotlari", 18, "Qizilqum Savdo", "done"), H("17", "dek", "Navoiy", "Samarqand", "Sut mahsulotlari", 14, "Qizilqum Savdo", "done")],
    docs: DOCS(["27.12.2026 gacha edi", "miss"], ["19.08.2027 gacha", "ok"], "2027-yil oktabrgacha", "Bekzod Aliyev, 30.04.2027 gacha")},
  "85 D 518 BA": {from: "", to: "", prog: 0, eta: "", speed: "", upd: "bugun 09:15", where: "Servis, tormoz tizimi ta'miri", tech: "Ta'mirda, 2 Yanvarda tayyor", odo: "238 700",
    st: {month: [30, 2, "1 240"], year: [780, 49, "39 800"], all: [3900, 241, "238 700"]},
    hist: [H("12", "dek", "Navoiy", "Zarafshon", "Sement", 15, "Zarafshon Metall", "done"), H("06", "dek", "Navoiy", "Toshkent", "G'isht", 15, "Navbahor Qurilish", "done")],
    docs: DOCS(["03.03.2027 gacha", "ok"], ["21.01.2027 gacha", "soon"], "2027-yil iyungacha", "Ulug'bek Sobirov, 31.01.2027 gacha")},
  "85 E 044 CA": {from: "", to: "", prog: 0, eta: "", speed: "", upd: "2 daqiqa oldin", where: "Karmana, mijoz yonida", tech: "Soz", odo: "41 200",
    st: {month: [14, 9, "1 820"], year: [158, 96, "19 600"], all: [330, 204, "41 200"]},
    hist: [H("30", "dek", "Navoiy", "Karmana", "Mebel", 1.5, "Karmana Logistik", "done"), H("29", "dek", "Karmana", "Navoiy", "Maishiy texnika", 2, "Qizilqum Savdo", "done"), H("27", "dek", "Navoiy", "Karmana", "Qurilish mollari", 2, "Navbahor Qurilish", "done")],
    docs: DOCS(["11.11.2027 gacha", "ok"], ["30.05.2027 gacha", "ok"], "2028-yil fevralgacha", "Dilshod Nazarov, 31.03.2027 gacha")}
};
var HST = {go: ["go", "Yo'lda"], plan: ["plan", "Rejada"], done: ["done", "Yetkazildi"]};
var DST = {ok: ["done", "Amalda"], soon: ["load", "Muddati yaqin"], miss: ["warn", "Muddati o'tgan"]};
var fmt = x => (Math.round(x * 10) / 10).toString().replace(".", ",");

class Component extends DCLogic {
  constructor(props) {
    super(props);
    this.state = {photos: {}, sub: "cars", car: "", ctab: "now", cper: "month", xdocs: {}, view: "home", period: "month", tf: "all", ff: "all", fleet: FLEET0, drivers: DRV0, pays: PAYS0, paidNames: [], paidSum: 354.3, rep: {}, pend: PEND0, disp: DISP0, dark: false, modal: "", cf: {m: "", p: "", k: "Tent", cap: ""}, df: {n: "", phone: "", plate: ""}, cErr: "", dErr: "", toast: ""};
  }
  componentWillUnmount() { clearTimeout(this._t); (this._r || []).forEach(clearTimeout); }
  flash(m) { this.setState({toast: m}); clearTimeout(this._t); this._t = setTimeout(() => this.setState({toast: ""}), 2800); }
  renderVals() {
    var s = this.state, self = this, P = PER[s.period];
    theme(s.dark);
    var go = {}, nav = {};
    ["home", "disp", "trips", "fleet", "money"].forEach(k => { go[k] = () => self.setState({view: k, modal: "", car: ""}); nav[k] = s.view === k ? NAV_ON : NAV_OFF; });
    go.drivers = () => self.setState({view: "fleet", sub: "drv", modal: "", car: ""}); go.reports = () => self.setState({view: "money", modal: "", car: ""});
    var stopE = e => { if (e && e.stopPropagation) e.stopPropagation(); };
    var openCar = (p, tab) => self.setState({car: p, ctab: tab || "now", cper: "month"});
    var iniOf = n => String(n || "").trim().split(/\s+/).map(w => (w[0] || "").toUpperCase()).slice(0, 2).join("") || "—";
    var busy = s.fleet.filter(c => c.s === "go").length, total = s.fleet.length + 22;
    var busyPct = Math.round((busy + 16) / total * 100);
    var due = s.pays.reduce((a, p) => a + p.sum, 0), late = s.pays.filter(p => p.late).reduce((a, p) => a + p.sum, 0);
    var kpis = [
      {label: "Daromad", value: P.rev, note: P.revN, badge: P.revN.split(" ")[0], ring: "background: conic-gradient(#0E7C7B 82%, " + CUR.track + " 0)", go: () => self.setState({view: "money"})},
      {label: "Reyslar", value: P.trips, note: "vaqtida " + P.on, badge: P.on, ring: "background: conic-gradient(#0E7C7B " + parseInt(P.on) + "%, " + CUR.track + " 0)", go: () => self.setState({view: "trips"})},
      {label: "Park bandligi", value: busyPct + "%", note: (busy + 16) + " / " + total + " mashina", badge: busyPct + "%", ring: "background: conic-gradient(#4B5BC4 " + busyPct + "%, " + CUR.track + " 0)", go: () => self.setState({view: "fleet"})},
      {label: "Kutilayotgan to'lov", value: fmt(due) + " mln", note: s.pays.filter(p => p.late).length + " ta kechikkan", badge: String(s.pays.length), ring: "background: conic-gradient(#C2551E 25%, " + CUR.track + " 0)", go: () => self.setState({view: "money"})}
    ];
    var mx = Math.max.apply(null, P.bars.map(b => b[1]));
    var bars = P.bars.map((b, i) => ({l: b[0], v: fmt(b[1]), st: "height: " + Math.round(b[1] / mx * 100) + "%; background: " + (i === P.bars.length - 1 ? CUR.t : CUR.bar)}));
    var periods = ["week", "month", "year"].map(k => ({label: PER[k].label, st: s.period === k ? TAB_ON : TAB_OFF, pick: () => self.setState({period: k})}));
    var tIn = (t, f) => f === "all" || (f === "go" ? (t.t === "go" || t.t === "load") : f === "plan" ? (t.t === "plan" || t.t === "warn") : t.t === f);
    var tripTabs = [["all", "Hammasi"], ["go", "Yo'lda"], ["plan", "Rejada"], ["done", "Yetkazilgan"]].map(([k, l]) => ({label: l, n: TRIPS.filter(t => tIn(t, k)).length, st: s.tf === k ? TAB_ON : TAB_OFF, pick: () => self.setState({tf: k})}));
    var trips = TRIPS.filter(t => tIn(t, s.tf)).map(t => Object.assign({}, t, {chip: chipSt(t.t), stl: ST[t.t]}));
    var fleetTabs = [["all", "Hammasi"], ["go", "Yo'lda"], ["free", "Bo'sh"], ["service", "Servisda"]].map(([k, l]) => ({label: l, n: s.fleet.filter(c => k === "all" || c.s === k).length, st: s.ff === k ? TAB_ON : TAB_OFF, pick: () => self.setState({ff: k})}));
    var setCar = (p, ch) => self.setState({fleet: self.state.fleet.map(c => c.p === p ? Object.assign({}, c, ch) : c)});
    var photoOf = c => s.photos[c.p] || c.photo || "";
    var docsOf = c => { var x = CARX[c.p]; return (x ? x.docs : [["Texnik pasport", "Yuklanmagan", "miss"]]).concat(s.xdocs[c.p] || []); };
    var fleet = s.fleet.filter(c => s.ff === "all" || c.s === s.ff).map(c => Object.assign({}, c, {
      chip: chipSt(FS[c.s][0]), stl: FS[c.s][1], pct: Math.round(c.load / c.cap * 100), load: fmt(c.load),
      reg: c.p.split(" ")[0], num: c.p.split(" ").slice(1).join(" "), ini: iniOf(c.drv),
      photo: photoOf(c), hasPhoto: !!photoOf(c), noPhoto: !photoOf(c),
      docWarn: docsOf(c).some(d => d[2] !== "ok"),
      open: e => { stopE(e); openCar(c.p, "now"); }, locate: e => { stopE(e); openCar(c.p, "now"); }, docs: e => { stopE(e); openCar(c.p, "docs"); }}));
    var setDrv = (n, ch) => self.setState({drivers: self.state.drivers.map(d => d.n === n ? Object.assign({}, d, ch) : d)});
    var drivers = s.drivers.map(d => Object.assign({}, d, {openCar: () => { if (s.fleet.some(c => c.p === d.plate)) openCar(d.plate, "now"); else self.flash(d.n + "ga hali mashina biriktirilmagan."); }, pct: Math.round(d.trips / 21 * 100), chip: chipSt(d.on ? "go" : "plan"), stl: d.on ? "Faol" : "Ta'tilda",
      toggleLabel: d.on ? "Ta'tilga chiqarish" : "Faollashtirish", toggle: () => { setDrv(d.n, {on: !d.on}); self.flash(d.n + (d.on ? " ta'tilga chiqarildi." : " yana faol.")); }}));
    var pays = s.pays.map(p => Object.assign({}, p, {sum: fmt(p.sum), dst: p.late ? "color: " + CUR.warn + "; font-weight: 700" : "color: " + CUR.mut,
      remind: () => self.flash(p.client + "ga to'lov eslatmasi yuborildi (namuna)."),
      paid: () => { self.setState({pays: self.state.pays.filter(x => x.client !== p.client), paidNames: self.state.paidNames.concat([p.client]), paidSum: self.state.paidSum + p.sum}); self.flash(p.client + " to'lovi qabul qilindi."); }}));
    var reports = REP.map(([t, d], i) => {
      var st = s.rep[i];
      return {t: t, d: d, label: st === "ready" ? "Ochish" : st === "work" ? "Tayyorlanmoqda..." : "Tayyorlash", bst: st === "ready" ? PBTN : BTN,
        act: () => { if (st === "ready") self.flash(t + " ochildi (namuna)."); else if (!st) { self.setState({rep: Object.assign({}, self.state.rep, {[i]: "work"})});
          self._r = (self._r || []).concat([setTimeout(() => { self.setState({rep: Object.assign({}, self.state.rep, {[i]: "ready"})}); self.flash(t + " tayyor."); }, 1500)]); } }};
    });
    var cset = {}, dset = {};
    ["m", "p", "k", "cap"].forEach(k => { cset[k] = e => self.setState({cf: Object.assign({}, self.state.cf, {[k]: e.target.value}), cErr: ""}); });
    ["n", "phone", "plate"].forEach(k => { dset[k] = e => self.setState({df: Object.assign({}, self.state.df, {[k]: e.target.value}), dErr: ""}); });
    var pend = s.pend.map(p => Object.assign({}, p, {
      ok: () => { self.setState({pend: self.state.pend.filter(x => x.n !== p.n), disp: self.state.disp.concat([{n: p.n, i: p.i, phone: p.phone, today: 0, month: 0, on: true}])}); self.flash(p.n + " tasdiqlandi. Endi buyurtmalar va yuk e'lonlarini ko'radi."); },
      no: () => { self.setState({pend: self.state.pend.filter(x => x.n !== p.n)}); self.flash(p.n + " arizasi rad etildi."); }}));
    var disp = s.disp.map(d => Object.assign({}, d, {chip: chipSt(d.on ? "go" : "warn"), stl: d.on ? "Faol" : "Bloklangan", toggleLabel: d.on ? "Bloklash" : "Faollashtirish",
      toggle: () => { self.setState({disp: self.state.disp.map(x => x.n === d.n ? Object.assign({}, x, {on: !x.on}) : x)}); self.flash(d.n + (d.on ? " bloklandi, panelga kira olmaydi." : " yana faol.")); }}));
    var cpv = {}, cTabs = [], cPers = [], cStats = [], cHist = [], cDocs = [];
    var carSel = s.car ? s.fleet.filter(c => c.p === s.car)[0] : null, car = carSel || s.fleet[0];
    if (car) {
      var x = CARX[car.p] || {from: "", to: "", prog: 0, eta: "", speed: "", upd: "hozirgina qo'shilgan", where: car.where, tech: "Ko'rikdan o'tkazilmagan", odo: "0", st: {month: [0, 0, "0"], year: [0, 0, "0"], all: [0, 0, "0"]}, hist: []};
      var dr = s.drivers.filter(d => d.n === car.drv)[0];
      var o0 = FLEET0.filter(c => c.p === car.p)[0], same = !o0 || (o0.s === car.s && o0.where === car.where);
      var moving = car.s === "go" && !!x.from;
      var ph = photoOf(car);
      cpv = Object.assign({}, car, x, {chip: chipSt(FS[car.s][0]), stl: FS[car.s][1], load: fmt(car.load), where: same ? x.where : car.where, tech: same ? x.tech : (car.s === "service" ? "Servisda, ko'rikda" : "Soz, ta'mirdan chiqdi"), ini: iniOf(car.drv), phone: dr ? dr.phone : "Raqam yo'q",
        photo: ph, hasPhoto: !!ph, noPhoto: !ph, photoLabel: ph ? "Suratni almashtirish" : "Surat yuklash", moving: moving,
        upload: e => { var f = e.target.files && e.target.files[0]; if (!f) return; if (f.size > 3 * 1024 * 1024) { self.flash("Surat 3 MB dan katta."); return; }
          var rd = new FileReader(); rd.onload = () => { self.setState({photos: Object.assign({}, self.state.photos, {[car.p]: rd.result})}); self.flash(car.p + " uchun " + car.m + " surati qo'yildi."); }; rd.readAsDataURL(f); },
        addDoc: e => { var f = e.target.files && e.target.files[0]; if (!f) return; var cur = self.state.xdocs[car.p] || [];
          self.setState({xdocs: Object.assign({}, self.state.xdocs, {[car.p]: cur.concat([[f.name.replace(/\.[^.]+$/, ""), "Bugun yuklandi", "ok"]])})}); self.flash(f.name + " " + car.p + " hujjatlariga qo'shildi."); },
        call: () => self.flash(car.drv + "ga qo'ng'iroq qilinmoqda (namuna)."),
        svcLabel: car.s === "service" ? "Servisdan qaytdi" : "Servisga yuborish",
        svc: () => { if (car.s === "service") { setCar(car.p, {s: "free", where: "Navoiy bazasi"}); self.flash(car.p + " servisdan qaytdi, reysga tayyor."); }
          else if (car.s === "go") { self.flash(car.p + " hozir yo'lda. Reys tugagach servisga yuborish mumkin."); }
          else { setCar(car.p, {s: "service", where: "Servisda"}); self.flash(car.p + " servisga yuborildi."); } },
        assign: () => { if (car.s !== "free") { self.flash(car.p + " hozir " + FS[car.s][1].toLowerCase() + ", yangi reysga bo'sh mashina kerak."); return; } self.setState({car: "", view: "trips", tf: "plan"}); self.flash(car.p + " uchun rejadagi reyslar ochildi. Reysni tanlang (namuna)."); }});
      cTabs = [["now", "Hozir"], ["trips", "Reyslar"], ["docs", "Hujjatlar"]].map(([k, l]) => ({label: l, on: s.ctab === k ? "true" : "false", st: s.ctab === k ? TAB_ON : TAB_OFF, pick: () => self.setState({ctab: k})}));
      cPers = [["month", "Dekabr"], ["year", "2026-yil"], ["all", "Jami"]].map(([k, l]) => ({label: l, st: s.cper === k ? TAB_ON : TAB_OFF, pick: () => self.setState({cper: k})}));
      var sv = x.st[s.cper];
      cStats = [{l: "Tashilgan yuk", v: sv[0].toLocaleString("ru-RU").replace(/\u00a0/g, " ") + " t"}, {l: "Reyslar", v: String(sv[1])}, {l: "Yurgan yo'li", v: sv[2] + " km"}];
      cHist = x.hist.map(h => Object.assign({}, h, {t: fmt(h.t), chip: chipSt(HST[h.st][0]), stl: HST[h.st][1]}));
      cDocs = docsOf(car).map(d => ({n: d[0], until: d[1], chip: chipSt(DST[d[2]][0]), stl: DST[d[2]][1], ust: d[2] === "ok" ? "color: " + CUR.mut : "color: " + CUR.warn + "; font-weight: 600",
        actLabel: d[2] === "ok" ? "Ko'rish" : "Yangilash",
        act: () => self.flash(d[2] === "ok" ? d[0] + " ochildi (namuna)." : d[0] + ": yangilash uchun eslatma haydovchi va hisobchiga yuborildi (namuna).")}));
    }
    var t = TITLES[s.view];
    return Object.assign(themeVals(self), {
      isDisp: s.view === "disp", pend: pend, noPend: pend.length === 0, disp: disp, pendN: pend.length, pendCount: pend.length || "",
      invite: () => self.flash("Taklif havolasi tayyor: dispetcher Telegram bot orqali ariza yuboradi (namuna)."),
      go: go, nav: nav, title: t[0], subtitle: t[1], toastOn: !!s.toast, toast: s.toast, dueCount: s.pays.length || "",
      showPeriod: s.view === "home", periods: periods, kpis: kpis, bars: bars, chartNote: P.note,
      lateCount: s.pays.filter(p => p.late).length, serviceCount: s.fleet.filter(c => c.s === "service").length, busyPct: busyPct,
      goService: () => self.setState({view: "fleet", sub: "cars", ff: "service"}),
      isHome: s.view === "home", isTrips: s.view === "trips", isFleet: s.view === "fleet", isMoney: s.view === "money",
      subCars: s.sub === "cars", subDrv: s.sub === "drv",
      subTabs: [["cars", "Mashinalar", s.fleet.length], ["drv", "Haydovchilar", s.drivers.length]].map(([k, l, n]) => ({label: l, n: n, on: s.sub === k ? "true" : "false", st: s.sub === k ? TAB_ON : TAB_OFF, pick: () => self.setState({sub: k})})),
      carPanel: !!carSel, cp: cpv, cTabs: cTabs, cTabNow: s.ctab === "now", cTabTrips: s.ctab === "trips", cTabDocs: s.ctab === "docs", cPers: cPers, cStats: cStats, cHist: cHist, cNoHist: cHist.length === 0, cDocs: cDocs,
      closeCar: () => self.setState({car: ""}),
      tripTabs: tripTabs, trips: trips, fleetTabs: fleetTabs, fleet: fleet, fleetAll: s.fleet, drivers: drivers,
      m: {paid: fmt(s.paidSum), due: fmt(due), late: fmt(late)}, pays: pays, noPays: pays.length === 0, hasPaid: s.paidNames.length > 0, paidNames: s.paidNames.join(", "),
      reports: reports,
      addCar: () => self.setState({modal: "car"}), addDrv: () => self.setState({modal: "drv"}), closeModal: () => self.setState({modal: ""}),
      carOpen: s.modal === "car", drvOpen: s.modal === "drv", cf: s.cf, df: s.df, cset: cset, dset: dset, cErr: s.cErr, dErr: s.dErr,
      saveCar: () => { var f = self.state.cf, cap = parseFloat(String(f.cap).replace(",", "."));
        if (!f.m.trim() || !f.p.trim() || !(cap > 0)) { self.setState({cErr: "Model, raqam va sig'imni kiriting."}); return; }
        self.setState({fleet: self.state.fleet.concat([{m: f.m.trim(), p: f.p.trim().toUpperCase(), k: f.k, cap: cap, load: 0, s: "free", parts: "Bo'sh", drv: "Haydovchi yo'q", where: "Navoiy bazasi"}]),
          modal: "", cf: {m: "", p: "", k: "Tent", cap: ""}, view: "fleet", sub: "cars", ff: "all"}); self.flash(f.p.trim().toUpperCase() + " parkka qo'shildi."); },
      saveDrv: () => { var f = self.state.df;
        if (f.n.trim().split(/\s+/).length < 2 || f.phone.replace(/\D/g, "").length < 9) { self.setState({dErr: "Ism-familiya va telefonni to'liq kiriting."}); return; }
        var ini = f.n.trim().split(/\s+/).map(w => w[0].toUpperCase()).slice(0, 2).join("");
        self.setState({drivers: self.state.drivers.concat([{n: f.n.trim(), i: ini, plate: f.plate || "Mashina yo'q", phone: f.phone.trim(), trips: 0, r: "yangi", on: true}]), modal: "", df: {n: "", phone: "", plate: ""}, view: "fleet", sub: "drv"});
        self.flash(f.n.trim() + " qo'shildi, botga ulanish havolasi yuborildi (namuna)."); }
    });
  }
}
