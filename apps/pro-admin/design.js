/* Avtomatik yaratilgan: design/pro/src/R-Admin.dc.html mantiqi aynan (faqat rasm manzillari almashtirilgan).
   Rasm manzillari almashtirilgan, mavzu bloki dizayn tizimiga (theme.js) ko'chirilgan.
   Qo'lda tahrirlamang: jonli ulanish live.js da. Qayta yaratish: node design/pro/build-panels.js */
/* Ranglar, tugma uslublari, logotiplar: dizayn tizimi /shared/pro/theme.js */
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
