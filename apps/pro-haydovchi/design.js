/* Avtomatik yaratilgan: design/pro/src/R-Haydovchi.dc.html mantiqi aynan (faqat rasm manzillari almashtirilgan).
   Rasm manzillari almashtirilgan, mavzu bloki dizayn tizimiga (theme.js) ko'chirilgan.
   Qo'lda tahrirlamang: jonli ulanish live.js da. Qayta yaratish: node design/pro/build-panels.js */
/* Ranglar, tugma uslublari, logotiplar: dizayn tizimi /shared/pro/theme.js */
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
