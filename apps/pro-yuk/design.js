/* Avtomatik yaratilgan: design/pro/src/R-Yuk-beruvchi.dc.html mantiqi aynan (faqat rasm manzillari almashtirilgan).
   Qo'lda tahrirlamang: jonli ulanish live.js da. Qayta yaratish: node design/pro/build-panels.js */
var LOGOS = {"Karvandor": "/shared/pro/img/karvandor.png", "Navoiy Trans Servis": "/shared/pro/img/navoiy-trans-servis.png", "Karmana Logistik": "/shared/pro/img/karmana-logistik.png", "Buxoro Trans": "/shared/pro/img/buxoro-trans.png", "Navbahor Qurilish": "/shared/pro/img/navbahor-qurilish.png", "Zarafshon Metall": "/shared/pro/img/zarafshon-metall.png", "Konimex Agro": "/shared/pro/img/konimex-agro.png", "Qarshi Yuk Servis": "/shared/pro/img/qarshi-yuk-servis.png", "Samarqand Express": "/shared/pro/img/samarqand-express.png", "Navoiy Tekstil": "/shared/pro/img/navoiy-tekstil.png", "Qizilqum Savdo": "/shared/pro/img/qizilqum-savdo.png"};
function logoOf(n) { return LOGOS[n] || ""; }
var STYLE = "pro";
var LIGHT = {btn: "#F3F6F9", btnLine: "rgba(255,255,255,.85)", edge: "inset 0 0 0 1px rgba(255,255,255,.6)", emb: "drop-shadow(-1px -1px 1px rgba(255,255,255,.95)) drop-shadow(2px 3px 3px rgba(140,154,174,.85))", cta: "#0E7C7B", onCta: "#FFFFFF", hdrInk: "#233042", side: "#E6EAF0", sideInk: "#233042", sideMut: "#556172", sideLine: "#C8D0DB", sideOn: "#E6EAF0", sideBar: "#0E7C7B", navTop: "0 -6px 16px rgba(195,203,214,.6)", page: "#DCE2E9", bg: "#E9EDF2", ink: "#1F2B3A", mut: "#4E5A6B", t: "#0E7C7B", td: "#0B6261", onT: "#FFFFFF", row: "#E0E6ED", warn: "#A23A12",
  up: "10px 10px 24px #BCC5D1, -8px -8px 20px #F7F9FB, inset 0 0 0 1px rgba(255,255,255,.55)", ups: "4px 4px 10px #BFC8D3, -4px -4px 10px #FFFFFF, inset 0 0 0 1px rgba(255,255,255,.8)", in: "inset 3px 3px 7px #C4CCD7, inset -3px -3px 7px #FFFFFF",
  inSm: "inset 2px 2px 5px #C4CCD7, inset -2px -2px 5px #FFFFFF", pbs: "4px 4px 12px rgba(14,124,123,.35), -4px -4px 10px #FFFFFF", glass: "rgba(230,234,240,.94)", overlay: "rgba(35,48,66,.35)",
  mapf: "none", truckf: "none", toastBg: "#233042", toastInk: "#FFFFFF", track: "#C8D0DB", nextB: "#9AA6B6", bar: "#9FB8C9", tg: "#F4F6F9", tgb: "#D5DCE5", link: "#1F6FBF",
  tone: {go: ["#D6ECEB", "#0B6261"], load: ["#E2E6F6", "#38459C"], warn: ["#F7E1D8", "#A23A12"], plan: ["#E3E7EE", "#3D4859"], done: ["#DDEBDF", "#2C6A39"]}};
var DARK = {btn: "#313843", btnLine: "rgba(255,255,255,.06)", edge: "inset 0 0 0 1px rgba(255,255,255,.04)", emb: "drop-shadow(-1px -1px 1px rgba(255,255,255,.10)) drop-shadow(2px 3px 4px rgba(0,0,0,.7))", cta: "#34B3AD", onCta: "#0D1F1F", hdrInk: "#E6EAF0", side: "#252A31", sideInk: "#E6EAF0", sideMut: "#A7B1BE", sideLine: "#3A424D", sideOn: "#252A31", sideBar: "#34B3AD", navTop: "0 -6px 16px rgba(0,0,0,.35)", page: "#1D2126", bg: "#272C33", ink: "#E8ECF1", mut: "#A9B3C0", t: "#34B3AD", td: "#7BD8D3", onT: "#0D1F1F", row: "#22272D", warn: "#F2956A",
  up: "10px 10px 24px #121417, -8px -8px 20px #2A3038, inset 0 0 0 1px rgba(255,255,255,.04)", ups: "4px 4px 10px #15181C, -3px -3px 8px #39414C, inset 0 0 0 1px rgba(255,255,255,.05)", in: "inset 3px 3px 7px #171A1E, inset -3px -3px 7px #343B45",
  inSm: "inset 2px 2px 5px #171A1E, inset -2px -2px 5px #343B45", pbs: "4px 4px 12px rgba(0,0,0,.45)", glass: "rgba(37,42,49,.94)", overlay: "rgba(0,0,0,.55)",
  mapf: "invert(0.88) hue-rotate(180deg) saturate(0.7)", truckf: "brightness(0.85)", toastBg: "#E6EAF0", toastInk: "#1B2027", track: "#3A424D", nextB: "#6B7583", bar: "#4C6273", tg: "#1E2228", tgb: "#343B45", link: "#6FB2F2",
  tone: {go: ["#173B3A", "#7BD8D3"], load: ["#262C4A", "#B4BDF7"], warn: ["#432818", "#F4A47C"], plan: ["#2F3540", "#C9D0DA"], done: ["#1E3A26", "#93D6A4"]}};
if (STYLE === "pro") {
LIGHT = {stage: "#E9ECF1", glow: "0 0 0 1.5px rgba(31,122,242,.55), 0 0 40px rgba(31,122,242,.18)", side: "#FFFFFF", sideMut: "#6B7480", sideRing: "#DDE3EA", navTop: "0 -1px 0 #E3E8EF", hdrInk: "#14171C",
  page: "#E9ECF1", bg: "#FFFFFF", btn: "#F1F4F8", row: "#F5F7FA", ink: "#14171C", mut: "#5F6875", t: "#1F7AF2", td: "#155FC2", onT: "#FFFFFF", warn: "#C2410C", cta: "#16A34A", onCta: "#FFFFFF", ctas: "0 6px 18px rgba(22,163,74,.35)",
  emb: "drop-shadow(0 1px 0 #FFFFFF) drop-shadow(0 2px 4px rgba(20,30,50,.25))",
  up: "0 0 0 1px #DFE4EB, 0 12px 28px rgba(20,30,50,.08)", ups: "0 0 0 1px #E1E6ED", in: "inset 0 0 0 1px #DDE3EA", inSm: "inset 0 0 0 1.5px #C9D1DB", pbs: "0 6px 18px rgba(31,122,242,.35)",
  glass: "rgba(255,255,255,.94)", overlay: "rgba(20,23,28,.4)", mapf: "invert(0.92) hue-rotate(180deg) saturate(0.7) brightness(1.05)", truckf: "none", toastBg: "#14171C", toastInk: "#FFFFFF",
  mapBg: "#EEF0F3", mapLand: "#FAFAF8", mapBorder: "#B9C1CC", mapRoad: "#E4E7EB", mapWater: "#CFDCE6", mapTxt: "#4B5563", mapHalo: "#FAFAF8",
  track: "#E1E6ED", nextB: "#A3ADBA", bar: "#1F7AF2", tg: "#FFFFFF", tgb: "#E3E8EF", link: "#1F7AF2",
  tone: {go: ["#E1EEFF", "#155FC2"], load: ["#FFF4D6", "#8A5A00"], warn: ["#FFE6DE", "#B4380F"], plan: ["#EEF1F5", "#3E4652"], done: ["#DDF6E6", "#15803D"]}};
DARK = {stage: "#34383F", glow: "0 0 0 1.5px rgba(47,140,255,.8), 0 0 50px rgba(47,140,255,.35)", side: "#1F2227", sideMut: "#8E96A3", sideRing: "rgba(255,255,255,.12)", navTop: "0 -1px 0 rgba(255,255,255,.06)", hdrInk: "#F1F3F6",
  page: "#34383F", bg: "#1F2227", btn: "#2E3239", row: "#272A30", ink: "#F1F3F6", mut: "#8E96A3", t: "#2F8CFF", td: "#7DB8FF", onT: "#FFFFFF", warn: "#FF8A6B", cta: "#22C55E", onCta: "#04210F", ctas: "0 0 0 3px rgba(34,197,94,.16), 0 6px 20px rgba(34,197,94,.45)",
  emb: "drop-shadow(0 1px 0 rgba(255,255,255,.14)) drop-shadow(0 3px 6px rgba(0,0,0,.65))",
  up: "0 0 0 1px rgba(255,255,255,.05), 0 14px 34px rgba(0,0,0,.35)", ups: "0 0 0 1px rgba(255,255,255,.07)", in: "inset 0 0 0 1px rgba(255,255,255,.07)", inSm: "inset 0 0 0 1.5px rgba(255,255,255,.16)", pbs: "0 0 0 3px rgba(47,140,255,.18), 0 6px 22px rgba(47,140,255,.55)",
  glass: "rgba(28,30,35,.9)", overlay: "rgba(0,0,0,.6)", mapf: "none", truckf: "brightness(0.9)", toastBg: "#F1F3F6", toastInk: "#15171B",
  mapBg: "#16181C", mapLand: "#202328", mapBorder: "rgba(255,255,255,.22)", mapRoad: "#2B2F36", mapWater: "#1A2735", mapTxt: "#A7AFBA", mapHalo: "#16181C",
  track: "#33373E", nextB: "#5B626D", bar: "#2F8CFF", tg: "#202328", tgb: "#2B2F35", link: "#5AA7FF",
  tone: {go: ["#14304F", "#7DB8FF"], load: ["#3A2E12", "#F5C451"], warn: ["#3D1D16", "#FF9B80"], plan: ["#2B2F35", "#C7CDD6"], done: ["#123322", "#5EE08F"]}};
}
var CUR = LIGHT, NAV_ON, NAV_OFF, TAB_ON, TAB_OFF, SEL_ON, SEL_OFF, PBTN, BTN, DONE, NOW, NEXT, TONE;
function mix(hex, to, k) { var a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16); var r = [16, 8, 0].map(s => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k)); return "#" + r.map(x => x.toString(16).padStart(2, "0")).join(""); }
function theme(dark, brand) {
  if (STYLE === "pro") dark = !dark;
  CUR = Object.assign({}, dark ? DARK : LIGHT);
  if (brand) { CUR.t = dark ? mix(brand, "#FFFFFF", 0.38) : brand; CUR.td = dark ? mix(brand, "#FFFFFF", 0.55) : mix(brand, "#000000", 0.18); CUR.onT = dark ? "#10151C" : "#FFFFFF"; }
  CUR.sel = STYLE === "modern" ? mix(CUR.t, CUR.bg, dark ? 0.8 : 0.9) : CUR.bg;
  TONE = CUR.tone;
  if (STYLE === "pro") {
    if (brand) CUR.pbs = "0 0 0 3px " + CUR.t + "2E, 0 6px 22px " + CUR.t + "80";
    CUR.sel = mix(CUR.t, CUR.bg, dark ? 0.82 : 0.9);
    NAV_ON = "color: #FFFFFF; background: " + CUR.t + "; box-shadow: 0 0 0 4px " + CUR.t + "33, 0 0 24px " + CUR.t + "A6"; NAV_OFF = "color: " + CUR.sideMut + "; background: transparent; box-shadow: inset 0 0 0 1.5px " + CUR.sideRing;
    TAB_ON = "color: #FFFFFF; background: " + CUR.t + "; box-shadow: 0 4px 14px " + CUR.t + "59"; TAB_OFF = "color: " + CUR.mut + "; background: " + CUR.btn + "; box-shadow: " + CUR.ups;
    SEL_ON = "background: " + CUR.sel + "; box-shadow: inset 3px 0 0 " + CUR.t; SEL_OFF = "box-shadow: none";
    PBTN = "height: 40px; padding: 0 18px; border: 0; border-radius: 14px; background: " + CUR.t + "; color: " + CUR.onT + "; font-weight: 600; font-size: 14px; box-shadow: " + CUR.pbs;
    BTN = "height: 40px; padding: 0 18px; border: 0; border-radius: 14px; background: " + CUR.btn + "; color: " + CUR.ink + "; font-weight: 500; font-size: 14px; box-shadow: " + CUR.ups;
    DONE = "background: " + CUR.t + "; box-shadow: 0 0 10px " + CUR.t + "99"; NOW = "background: " + CUR.bg + "; border: 3px solid " + CUR.t; NEXT = "background: " + CUR.bg + "; border: 2px solid " + CUR.nextB;
    return CUR;
  }
  if (STYLE === "modern") {
    if (brand) { CUR.side = mix(brand, "#000000", dark ? 0.72 : 0.55); CUR.sideBar = mix(brand, "#FFFFFF", 0.55); CUR.tg = dark ? mix(brand, "#000000", 0.4) : brand; CUR.tgb = mix(brand, "#000000", 0.25); }
    NAV_ON = "color: #FFFFFF; font-weight: 600; background: " + CUR.sideOn + "; box-shadow: inset 3px 0 0 " + CUR.sideBar; NAV_OFF = "color: " + CUR.sideMut + "; font-weight: 500";
    TAB_ON = "color: " + CUR.onT + "; background: " + CUR.t + "; box-shadow: none"; TAB_OFF = "color: " + CUR.mut + "; background: transparent; box-shadow: " + CUR.ups;
    SEL_ON = "box-shadow: inset 3px 0 0 " + CUR.t + ", 0 0 0 1px " + mix(CUR.t, CUR.bg, 0.6) + "; background: " + CUR.sel; SEL_OFF = "box-shadow: " + CUR.ups;
    PBTN = "height: 40px; padding: 0 16px; border: 0; border-radius: 10px; background: " + CUR.t + "; color: " + CUR.onT + "; font-weight: 600; font-size: 14px; box-shadow: " + CUR.pbs;
    BTN = "height: 40px; padding: 0 16px; border: 0; border-radius: 10px; background: " + CUR.bg + "; color: " + CUR.ink + "; font-weight: 600; font-size: 14px; box-shadow: " + CUR.ups;
    DONE = "background: " + CUR.t; NOW = "background: " + CUR.bg + "; border: 3px solid " + CUR.t; NEXT = "background: " + CUR.bg + "; border: 2px solid " + CUR.nextB;
    return CUR;
  }
  NAV_ON = "color: " + CUR.td + "; font-weight: 700; background: " + CUR.row + "; box-shadow: " + CUR.in; NAV_OFF = "color: " + CUR.mut + "; font-weight: 600";
  TAB_ON = "color: " + CUR.td + "; background: " + CUR.row + "; box-shadow: " + CUR.in; TAB_OFF = "color: " + CUR.ink + "; background: " + CUR.btn + "; box-shadow: " + CUR.ups;
  SEL_ON = "box-shadow: " + CUR.in + "; outline: 2px solid " + CUR.t; SEL_OFF = "box-shadow: " + CUR.ups;
  PBTN = "height: 40px; padding: 0 16px; border: 0; border-radius: 12px; background: " + CUR.t + "; color: " + CUR.onT + "; font-weight: 700; font-size: 14px; box-shadow: " + CUR.pbs;
  BTN = "height: 40px; padding: 0 16px; border: 0; border-radius: 12px; background: " + CUR.btn + "; color: " + CUR.ink + "; font-weight: 700; font-size: 14px; box-shadow: " + CUR.ups;
  DONE = "background: " + CUR.t; NOW = "background: " + CUR.bg + "; border: 3px solid " + CUR.t; NEXT = "background: " + CUR.bg + "; border: 2px solid " + CUR.nextB;
  return CUR;
}
function chipSt(t) { return "background: " + TONE[t][0] + "; color: " + TONE[t][1]; }
function themeVals(self) {
  var d = STYLE === "pro" ? !self.state.dark : !!self.state.dark;
  var z = self.state.mz || 1;
  return {c: CUR, dark: d, light: !d, themeLabel: d ? "Kunduzgi rejim" : "Tungi rejim", toggleTheme: () => self.setState({dark: !self.state.dark}),
    mapZoom: "transform: scale(" + z + "); transform-origin: 50% 50%; transform-box: view-box; transition: transform .3s ease",
    zoomIn: () => self.setState({mz: Math.min(2.4, Math.round(((self.state.mz || 1) + 0.35) * 100) / 100)}),
    zoomOut: () => self.setState({mz: Math.max(1, Math.round(((self.state.mz || 1) - 0.35) * 100) / 100)})};
}
theme(false);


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
      tr: tr, stops: stops,
      callTrackDisp: () => self.flash((tr.disp || "Dispetcher") + "ga qo'ng'iroq: " + (tr.dispPhone || "") + " (namuna)"),
      shareLink: () => self.flash("Kuzatish havolasi qabul qiluvchi omborga yuborildi (namuna).")
    });
  }
}
