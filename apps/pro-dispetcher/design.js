/* Avtomatik yaratilgan: design/pro/src/R-Dispetcher.dc.html mantiqi aynan (faqat rasm manzillari almashtirilgan).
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
      pick: () => self.setState({sel: o.id}), pickMap: () => self.setState({mapSel: o.id}), eta: o.eta || "—", plate: o.plate || "Mashina yo'q"});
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
      tabs: tabs, orders: orders, noOrders: orders.length === 0, hasSel: !!sel, sel: sel || {},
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
