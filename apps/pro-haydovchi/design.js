/* Avtomatik yaratilgan: design/pro/src/R-Haydovchi.dc.html mantiqi aynan (faqat rasm manzillari almashtirilgan).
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


var STEPS = [["Yuklash joyiga yo'lda", "Yuklash joyiga yetib keldim", "plan"], ["Yuklash joyida", "Yuk ortildi, yo'lga chiqdim", "load"], ["Yo'lda", "Manzilga yetib keldim", "go"], ["Tushirilmoqda", "Yuk topshirildi", "go"], ["Yakunlandi", "", "done"]];
var TRIP0 = {dateFr: "31 dek, 09:20", dateTo: "31 dek, 19:20", id: "KV-1044", fr: "Zarafshon", to: "Navoiy", frAddr: "Zarafshon Metall, sanoat zonasi", toAddr: "Navoiy, 2-ombor", cargo: "Metall konstruksiya", w: "20 t", km: "214 km", pay: "1 150 000", client: "Zarafshon Metall"};
var OFF0 = [
  {id: "KV-1048", fr: "Navoiy", to: "Jizzax", cargo: "Sement", w: "22 t", date: "02.01, 08:00", km: "276 km", pay: "1 400 000", frAddr: "Navbahor Qurilish ombori", toAddr: "Jizzax, qurilish bozori", client: "Navbahor Qurilish"},
  {id: "KV-1050", fr: "Navoiy", to: "Buxoro", cargo: "O'g'it", w: "15 t", date: "03.01, 07:30", km: "105 km", pay: "650 000", frAddr: "Konimex Agro", toAddr: "Buxoro, Qorako'l yo'li", client: "Konimex Agro"}
];
var DOCS0 = [["Texpasport", "Tasdiqlangan", false], ["Haydovchilik guvohnomasi", "Tasdiqlangan, 2029 gacha", false], ["Sug'urta polisi", "20.01 gacha amal qiladi", false], ["Tashish litsenziyasi", "Muddati o'tgan, yangisini yuklang", true]];
var PH = ["Old tomoni", "Orqa tomoni", "Chap tomoni", "O'ng tomoni"];
var CHK = ["Shinalar bosimi", "Tormoz tizimi", "Chiroqlar va signal", "Sovutgich harorati"];
var ISS = ["Tirbandlikda turibman", "Mashina buzildi", "Yo'l yopiq, aylanib o'taman", "Yuk egasi kechikmoqda"];
var MIDS = {Navoiy: ["Uchquduq yo'li", "Karmana"], Jizzax: ["Samarqand"], Buxoro: ["Qiziltepa"]};

var SLIDES = [["Mashinangiz yo'lga tayyor", "MAN TGX · 85 C 330 AA. Kunlik ko'rik, hujjatlar va suratlar bir joyda."], ["Yuk ma'lumotlari ko'z oldingizda", "Qayerdan, qayerga, qachon va kimga. Har reys bitta ekranda."], ["Har qadamda jonli kuzatuv", "Holatni bir tugma bilan yangilang, dispetcher darhol ko'radi."]];
var CAR_PHOTO = "/shared/pro/img/truck-man-tgx.jpg";
class Component extends DCLogic {
  constructor(props) {
    super(props);
    this.state = {screen: "intro", slide: 0, tab: "trips", trip: TRIP0, step: 0, offers: OFF0, queue: [], share: true, dark: false, docs: DOCS0.map(d => ({n: d[0], note: d[1], needs: d[2], rev: false})), photos: [true, true, false, false], checks: [true, false, false, false], issue: false, toast: ""};
  }
  componentWillUnmount() { clearTimeout(this._t); clearTimeout(this._st); }
  mkSlider(key, action) {
    var self = this, sl = this.state.sl || {}, mine = sl.key === key, p = mine ? sl.pos : 0, drag = mine && sl.drag;
    var tr = drag ? "none" : "left .28s cubic-bezier(.2,.8,.2,1), width .28s cubic-bezier(.2,.8,.2,1), opacity .2s ease";
    var finish = () => { self.setState({sl: {key: key, pos: 1, drag: false}}); clearTimeout(self._st);
      self._st = setTimeout(() => { action(); self.setState({sl: {key: key, pos: 0, drag: true}}); self._st = setTimeout(() => self.setState({sl: {key: key, pos: 0, drag: false}}), 30); }, 300); };
    var grad = "linear-gradient(90deg, " + mix(CUR.t, "#1F2227", 0.92) + " 0%, " + mix(CUR.t, "#1F2227", 0.55) + " 55%, " + CUR.t + " 100%)";
    return {
      knob: "left: calc(8px + (100% - 64px) * " + p + "); transition: " + tr,
      fill: "width: calc(64px + (100% - 64px) * " + p + "); background: " + grad + "; opacity: " + (p > 0 ? 1 : 0) + "; transition: " + tr,
      lbl: "opacity: " + Math.max(0, 1 - p * 1.6).toFixed(2) + "; transition: " + (drag ? "none" : "opacity .2s ease"),
      down: e => { if (!e || typeof e.clientX !== "number") return; var btn = e.currentTarget, track = btn && btn.parentElement;
        self._drag = {key: key, x0: e.clientX, max: Math.max(1, (track ? track.clientWidth : 300) - 64)};
        try { btn.setPointerCapture(e.pointerId); } catch (err) {}
        self.setState({sl: {key: key, pos: 0, drag: true}}); },
      move: e => { var d = self._drag; if (!d || d.key !== key || !e || typeof e.clientX !== "number") return;
        var q = Math.min(1, Math.max(0, (e.clientX - d.x0) / d.max)); self.setState({sl: {key: key, pos: q, drag: true}}); },
      up: () => { var d = self._drag; self._drag = null; if (!d || d.key !== key) return; var q = (self.state.sl || {}).pos || 0;
        if (q >= 0.5) finish(); else self.setState({sl: {key: key, pos: 0, drag: false}}); },
      key: e => { if (e && (e.key === "Enter" || e.key === " " || e.key === "ArrowRight")) { if (e.preventDefault) e.preventDefault(); finish(); } }
    };
  }
  flash(m) { this.setState({toast: m}); clearTimeout(this._t); this._t = setTimeout(() => this.setState({toast: ""}), 2600); }
  renderVals() {
    var s = this.state, self = this;
    theme(s.dark);
    var go = {}, nav = {};
    ["trips", "loc", "car"].forEach(k => { go[k] = () => self.setState({tab: k, issue: false}); nav[k] = s.tab === k ? "color: " + CUR.td + "; font-weight: 800; background: " + CUR.sel + "; box-shadow: " + CUR.in : "color: " + CUR.mut + "; font-weight: 700; box-shadow: " + CUR.ups; });
    var st = STEPS[Math.min(s.step, 4)];
    var steps = STEPS.slice(0, 4).map((p, i) => ({n: p[0], st: i < s.step ? DONE : i === s.step ? "background: " + mix(CUR.t, CUR.bg, 0.45) : "box-shadow: " + CUR.inSm}));
    var t = s.trip;
    var names = t ? [t.fr].concat(MIDS[t.to] || ["Yo'lda"]).concat([t.to]) : [];
    var pos = s.step <= 1 ? 0 : s.step === 2 ? 1 : names.length - 1;
    var stops = names.map((n, i) => ({n: n, t: i < pos ? "O'tildi" : i === pos ? (s.step <= 1 ? "Yuklash nuqtasi" : "Hozir shu yerda") : (i === names.length - 1 ? "Tushirish nuqtasi" : "Keyingi nuqta"),
      dot: i < pos ? DONE : i === pos ? NOW : NEXT, line: i === names.length - 1 ? "background: transparent" : (i < pos ? DONE : "background: " + CUR.track)}));
    var offers = s.offers.map(o => Object.assign({}, o, {payL: o.pay + " so'm",
      accept: () => { if (!self.state.trip) { self.setState({trip: o, step: 0, offers: self.state.offers.filter(x => x.id !== o.id)}); self.flash(o.id + " qabul qilindi va joriy reys bo'ldi."); }
        else { self.setState({queue: self.state.queue.concat([o]), offers: self.state.offers.filter(x => x.id !== o.id)}); self.flash(o.id + " qabul qilindi, dispetcherga xabar ketdi."); } },
      reject: () => { self.setState({offers: self.state.offers.filter(x => x.id !== o.id)}); self.flash(o.id + " rad etildi."); }}));
    var docs = s.docs.map((d, i) => Object.assign({}, d, {nst: d.needs ? "color: " + CUR.warn + "; font-weight: 700" : (d.rev ? "color: " + TONE.load[1] + "; font-weight: 700" : "color: " + CUR.mut),
      upload: () => { self.setState({docs: self.state.docs.map((x, j) => j === i ? Object.assign({}, x, {needs: false, rev: true, note: "Surat yuklandi, tekshirilmoqda"}) : x)}); self.flash(d.n + " surati yuklandi."); }}));
    var photos = PH.map((n, i) => ({n: n, sub: s.photos[i] ? "Olindi" : "Surat olish", st: s.photos[i] ? "box-shadow: " + CUR.in + "; background: " + CUR.sel + "; color: " + CUR.td : "box-shadow: " + CUR.ups,
      take: () => { self.setState({photos: self.state.photos.map((x, j) => j === i ? !x : x)}); if (!s.photos[i]) self.flash(n + " surati olindi."); }}));
    var checks = CHK.map((n, i) => ({n: n, on: s.checks[i] ? "true" : "false", mark: s.checks[i] ? "✓" : "", box: s.checks[i] ? "background: " + CUR.t : "box-shadow: " + CUR.inSm,
      toggle: () => self.setState({checks: self.state.checks.map((x, j) => j === i ? !x : x)})}));
    var ORGN = "color: " + CUR.t + "; font-weight: 600; background: " + mix(CUR.t, CUR.bg, 0.82);
    if (STYLE === "pro") ["trips", "loc", "car"].forEach(k => { nav[k] = s.tab === k ? ORGN : "color: " + CUR.mut + "; font-weight: 500"; });
    var stepsP = STYLE === "pro" ? STEPS.slice(0, 4).map((p, i) => ({n: p[0], st: i < s.step ? "background: " + CUR.t : i === s.step ? "background: " + mix(CUR.t, CUR.bg, 0.5) : "background: " + CUR.track})) : steps;
    var nextFn = () => { var n = s.step + 1; self.setState({step: n}); self.flash(n === 4 ? "Reys yakunlandi. Yuk egasiga topshirilgani haqida xabar ketdi." : "Holat yangilandi: " + STEPS[n][0] + ". Dispetcher ko'radi."); };
    var finFn = () => { var q = self.state.queue; self.setState({trip: q[0] || null, queue: q.slice(1), step: 0}); };
    var t0 = s.trip || {};
    return Object.assign(themeVals(self), {
      isIntro: s.screen === "intro", isApp: s.screen !== "intro",
      slS: self.mkSlider("start", () => self.setState({screen: "app", tab: "trips"})), slA: self.mkSlider("act", () => { if (self.state.step >= 4) finFn(); else nextFn(); }),
      slides: SLIDES.map((x, i) => ({n: i + 1, st: i === s.slide ? "width: 26px; background: " + CUR.t : "width: 6px; background: rgba(255,255,255,.35)", pick: () => self.setState({slide: i})})),
      slideTitle: SLIDES[s.slide][0], slideText: SLIDES[s.slide][1],
      start: () => self.setState({screen: "app", tab: "trips"}), goIntro: () => self.setState({screen: "intro", slide: 0, issue: false}),
      screenTitle: s.tab === "trips" ? "Yuk ma'lumotlari" : s.tab === "loc" ? "Jonli kuzatuv" : "Mening mashinam",
      tripFrDate: t0.dateFr || t0.date || "—", tripToDate: t0.dateTo || "Dispetcher belgilaydi",
      showPill: s.tab === "trips" && !!s.trip, pillLabel: s.step >= 4 ? "Keyingi reysni ochish" : STEPS[Math.min(s.step, 4)][1], pillIcon: "truck",
      pillAct: () => { if (self.state.step >= 4) finFn(); else nextFn(); },
      msgDisp: () => self.flash("Nodira Qodirova bilan chat ochildi (namuna)."),
      go: go, nav: nav, isTrips: s.tab === "trips", isLoc: s.tab === "loc", isCar: s.tab === "car",
      dutyLabel: s.trip ? "Reysda" : "Bo'sh", dutyChip: chipSt(s.trip ? "go" : "done"),
      hasTrip: !!s.trip, noTrip: !s.trip, trip: s.trip || {},
      stepLabel: st[0], stepChip: chipSt(st[2]), steps: stepsP, nextLabel: st[1], notDone: s.step < 4, isDone: s.step >= 4,
      nextStep: nextFn,
      finishTrip: finFn,
      callDisp: () => self.flash("Dispetcher Nodira Qodirova: +998 90 555 10 00 (namuna)"),
      offers: offers, noOffers: offers.length === 0, queue: s.queue, hasQueue: s.queue.length > 0,
      etaText: !s.trip ? "Reys yo'q" : s.step >= 4 ? "Yetib keldingiz" : s.step <= 1 ? "Yuklash: 35 daq" : s.trip.to + ", 19:20",
      share: s.share ? "true" : "false", shareNote: s.share ? "Yoqilgan. Dispetcher va yuk egasi ko'radi." : "O'chirilgan. Dispetcher joylashuvingizni ko'rmaydi.",
      knob: s.share ? "left: 28px; background: " + CUR.t : "left: 4px; background: " + CUR.nextB,
      toggleShare: () => { self.setState({share: !s.share}); self.flash(s.share ? "Joylashuv ulashish o'chirildi." : "Joylashuv ulashish yoqildi."); },
      stops: stops, openNav: () => self.flash("Navigatorda marshrut ochildi (namuna)."),
      openIssue: () => self.setState({issue: true}), closeIssue: () => self.setState({issue: false}), issueOpen: s.issue,
      issues: ISS.map(n => ({n: n, send: () => { self.setState({issue: false}); self.flash("Dispetcherga yuborildi: " + n.toLowerCase() + "."); }})),
      docs: docs, photos: photos, checks: checks, carPhoto: CAR_PHOTO, carHasPhoto: !!CAR_PHOTO, carNoPhoto: !CAR_PHOTO,
      sendCheck: () => { var ok = self.state.checks.filter(Boolean).length; if (ok < CHK.length) { self.flash("Hali " + (CHK.length - ok) + " ta band belgilanmagan."); return; } self.flash("Kunlik ko'rik dispetcherga yuborildi."); },
      closeApp: () => self.flash("Mini ilova yopiladi va Telegram chatga qaytasiz."), menu: () => self.flash("Menyu: sozlamalar, til, yordam."),
      toastOn: !!s.toast, toast: s.toast
    });
  }
}
