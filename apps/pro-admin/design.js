/* Avtomatik yaratilgan: design/pro/src/R-Admin.dc.html mantiqi aynan (faqat rasm manzillari almashtirilgan).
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


var SW = ["#1F4E8C", "#7A2E2E", "#1E5B3A", "#3B3F8F", "#8A5A00", "#0E7C7B"];
var CL0 = [
  {id: 1, name: "Navbahor Qurilish", sub: "navbahor", brand: "#1F4E8C", logo: logoOf("Navbahor Qurilish"), mode: "light", ready: true, mods: [true, true, true, false]},
  {id: 2, name: "Zarafshon Metall", sub: "zmetall", brand: "#7A2E2E", logo: logoOf("Zarafshon Metall"), mode: "dark", ready: true, mods: [true, true, true, true]},
  {id: 3, name: "Konimex Agro", sub: "konimex", brand: "#1E5B3A", logo: logoOf("Konimex Agro"), mode: "light", ready: false, mods: [true, true, false, false]}
];
var MODS = ["Yuk so'rovlari", "Kuzatish", "Hisob-faktura va yuk xati", "1C bilan integratsiya"];
var APPS0 = [{n: "Qarshi Yuk Servis", city: "Qarshi", cars: 14, inn: "305 118 442", date: "30.12", docs: "litsenziya, guvohnoma"}, {n: "Samarqand Express", city: "Samarqand", cars: 22, inn: "307 554 019", date: "29.12", docs: "litsenziya, guvohnoma, sug'urta"}];
var LOG0 = [{n: "Navoiy Trans Servis", city: "Navoiy", cars: 28, disp: 3, boss: "Rustam Ergashev", on: true}, {n: "Karmana Logistik", city: "Karmana", cars: 17, disp: 2, boss: "Anvar Sodiqov", on: true}, {n: "Buxoro Trans", city: "Buxoro", cars: 21, disp: 4, boss: "Shoxrux Ismoilov", on: true}];
var EV = [{t: "19:58", e: "Navbahor Qurilish YS-213 yuk e'lonini yubordi"}, {t: "19:41", e: "Navoiy Trans Servis rahbari yangi dispetcher arizasini oldi"}, {t: "18:51", e: "YS-211 uchun narx taklif qilindi"}, {t: "17:10", e: "Zarafshon Metall paneli tungi rejimga o'tkazildi"}];
var TITLES = {clients: ["Korxona mijozlar", "Har bir mijoz uchun logotip, rang va modullar"], logist: ["Logistika kompaniyalari", "Platformaga ulanish va nazorat"], overview: ["Umumiy ko'rinish", "Bugun, 30-dekabr"]};
function ini(n) { return n.trim().split(/\s+/).map(w => w[0] ? w[0].toUpperCase() : "").slice(0, 2).join("") || "?"; }

class Component extends DCLogic {
  constructor(props) {
    super(props);
    this.state = {view: "clients", clients: CL0, sel: 1, apps: APPS0, logs: LOG0, err: "", toast: "", dark: false, nextId: 4};
  }
  componentWillUnmount() { clearTimeout(this._t); }
  flash(m) { this.setState({toast: m}); clearTimeout(this._t); this._t = setTimeout(() => this.setState({toast: ""}), 3000); }
  updC(ch) { var id = this.state.sel; this.setState({clients: this.state.clients.map(c => c.id === id ? Object.assign({}, c, ch, {ready: false}) : c), err: ""}); }
  renderVals() {
    var s = this.state, self = this;
    theme(s.dark);
    var go = {}, nav = {};
    ["clients", "logist", "overview"].forEach(k => { go[k] = () => self.setState({view: k}); nav[k] = s.view === k ? NAV_ON : NAV_OFF; });
    var clients = s.clients.map(c => Object.assign({}, c, {ini: ini(c.name), hasLogo: !!c.logo, noLogo: !c.logo, mark: "background: " + c.brand + "; color: #FFFFFF", chip: chipSt(c.ready ? "go" : "load"), stl: c.ready ? "Tayyor" : "Qoralama",
      st: c.id === s.sel ? SEL_ON : "", pick: () => self.setState({sel: c.id, err: ""})}));
    var cur = Object.assign({}, clients.find(c => c.id === s.sel) || clients[0]);
    var P = cur.mode === "dark" ? DARK : LIGHT;
    var bt = cur.mode === "dark" ? mix(cur.brand, "#FFFFFF", 0.38) : cur.brand;
    var onT = cur.mode === "dark" ? "#10151C" : "#FFFFFF";
    var pv = {frame: "background: " + P.bg + "; box-shadow: " + CUR.up, side: "background: " + P.bg + "; box-shadow: " + P.ups, ink: "color: " + P.ink, mut: "color: " + P.mut,
      navOn: "color: " + (cur.mode === "dark" ? mix(cur.brand, "#FFFFFF", 0.55) : cur.brand) + "; box-shadow: " + P.in, tile: "background: " + P.bg + "; box-shadow: " + P.ups,
      row: "background: " + P.row + "; color: " + P.ink, chip: "background: " + P.tone.plan[0] + "; color: " + P.tone.plan[1], btn: "background: " + bt + "; color: " + onT};
    cur.mlSt = cur.mode === "light" ? TAB_ON : TAB_OFF; cur.mdSt = cur.mode === "dark" ? TAB_ON : TAB_OFF; cur.modeL = cur.mode === "dark" ? "tungi" : "kunduzgi";
    var mods = MODS.map((n, i) => ({n: n, on: cur.mods[i] ? "true" : "false", knob: cur.mods[i] ? "left: 22px; background: " + CUR.t : "left: 4px; background: " + CUR.nextB,
      toggle: () => self.updC({mods: cur.mods.map((x, j) => j === i ? !x : x)})}));
    var swatches = SW.map(v => ({v: v, st: "background: " + v + "; box-shadow: " + (v.toLowerCase() === cur.brand.toLowerCase() ? "0 0 0 3px " + CUR.ink : CUR.ups), pick: () => self.updC({brand: v})}));
    var apps = s.apps.map(a => Object.assign({}, a, {logo: logoOf(a.n),
      ok: () => { self.setState({apps: self.state.apps.filter(x => x.n !== a.n), logs: self.state.logs.concat([{n: a.n, city: a.city, cars: a.cars, disp: 0, boss: "taklif yuborildi", on: true}])}); self.flash(a.n + " tasdiqlandi. Rahbariga panelga kirish havolasi yuborildi (namuna)."); },
      no: () => { self.setState({apps: self.state.apps.filter(x => x.n !== a.n)}); self.flash(a.n + " arizasi rad etildi."); }}));
    var logs = s.logs.map(l => Object.assign({}, l, {logo: logoOf(l.n),chip: chipSt(l.on ? "go" : "warn"), stl: l.on ? "Faol" : "To'xtatilgan", toggleLabel: l.on ? "To'xtatish" : "Faollashtirish",
      toggle: () => { self.setState({logs: self.state.logs.map(x => x.n === l.n ? Object.assign({}, x, {on: !x.on}) : x)}); self.flash(l.n + (l.on ? " to'xtatildi, dispetcherlari e'lonlarni ko'rmaydi." : " yana faol.")); }}));
    var t = TITLES[s.view];
    return Object.assign(themeVals(self), {
      go: go, nav: nav, title: t[0], subtitle: t[1], toastOn: !!s.toast, toast: s.toast, pendCount: s.apps.length || "",
      isClients: s.view === "clients", isLogist: s.view === "logist", isOverview: s.view === "overview",
      clients: clients, cur: cur, pv: pv, mods: mods, swatches: swatches, err: s.err,
      setName: e => self.updC({name: e.target.value}), setSub: e => self.updC({sub: e.target.value.toLowerCase()}), setBrand: e => self.updC({brand: e.target.value}),
      modeLight: () => self.updC({mode: "light"}), modeDark: () => self.updC({mode: "dark"}),
      uploadLogo: e => { var f = e.target.files && e.target.files[0]; if (!f) return;
        if (f.type && f.type !== "image/png") { self.setState({err: "Logotipni PNG formatda yuklang."}); return; }
        if (f.size > 1024 * 1024) { self.setState({err: "Logotip 1 MB dan katta. Kichikroq fayl tanlang."}); return; }
        var rd = new FileReader(); rd.onload = () => { self.updC({logo: rd.result}); self.flash("Logotip qo'shildi. Panelni tayyorlash tugmasini bosing."); }; rd.readAsDataURL(f); },
      removeLogo: () => self.updC({logo: ""}),
      addClient: () => { var id = s.nextId; self.setState({clients: s.clients.concat([{id: id, name: "Yangi korxona", sub: "yangi" + id, brand: "#3B3F8F", logo: "", mode: "light", ready: false, mods: [true, true, false, false]}]), sel: id, nextId: id + 1}); },
      publish: () => { if (!cur.name.trim()) { self.setState({err: "Korxona nomini kiriting."}); return; }
        if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(cur.sub)) { self.setState({err: "Subdomen faqat lotin harflari, raqam va chiziqchadan iborat bo'lsin."}); return; }
        if (s.clients.some(c => c.id !== cur.id && c.sub === cur.sub)) { self.setState({err: "Bu subdomen band."}); return; }
        self.setState({clients: s.clients.map(c => c.id === cur.id ? Object.assign({}, c, {ready: true}) : c), err: ""}); self.flash(cur.sub + ".karvandor.uz paneli tayyor (namuna)."); },
      invite: () => self.flash(cur.name + " adminiga " + cur.sub + ".karvandor.uz ga kirish taklifi yuborildi (namuna)."),
      apps: apps, noApps: apps.length === 0, logs: logs,
      ov: {clients: s.clients.length, logs: s.logs.filter(l => l.on).length}, events: EV
    });
  }
}
