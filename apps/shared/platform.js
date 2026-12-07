/* Karvandor platforma adapteri: bitta interfeys — Telegram Mini App ichida Telegram funksiyalari,
   oddiy brauzerda (keyinchalik mustaqil sayt, PWA yoki mobil ilova) web muqobili.
   Ilova kodi Telegram.WebApp ga to'g'ridan-to'g'ri murojaat qilmaydi, faqat window.Platform orqali.

   Platform.kind            'telegram' | 'web'
   Platform.ready()         ilova yuklandi (Telegram: ready + expand)
   Platform.initData()      Telegram imzoli ma'lumot yoki null
   Platform.haptic(type)    'success' | 'error' | 'warning' | 'light'
   Platform.back(fn|null)   orqaga tugmasi (Telegram BackButton; web: brauzer tarixi)
   Platform.canScan()       QR skaner bormi
   Platform.scanQr(text, onCode)  QR skaner (Telegram); bo'lmasa false
   Platform.locate()        Promise<{lat,lng}> — Telegram LocationManager yoki navigator.geolocation
   Platform.watch(fn)       doimiy joylashuv (faqat brauzer geolocation); to'xtatish funksiyasini qaytaradi
   Platform.openLink(url)   tashqi havola
   Platform.close()         ilovani yopish (web: hech narsa) */
(function(){
const W = window.Telegram && window.Telegram.WebApp;
const TG = W && W.initData ? W : null;
const P = window.Platform = { kind: TG ? 'telegram' : 'web', tg: TG };
const ver = (v) => !!(TG && TG.isVersionAtLeast && TG.isVersionAtLeast(v));

P.ready = () => { if (TG) { TG.ready(); TG.expand(); } };
P.initData = () => (TG ? TG.initData : null);

P.haptic = (type) => {
  const h = TG && TG.HapticFeedback;
  if (h) {
    if (type === 'light') h.impactOccurred('light'); else h.notificationOccurred(type || 'success');
  } else if (navigator.vibrate) {
    navigator.vibrate(type === 'error' ? [60, 40, 60] : 30);
  }
};

let backFn = null;
const onPop = () => { if (backFn) backFn(); };
P.back = (fn) => {
  if (TG && TG.BackButton) {
    if (backFn) TG.BackButton.offClick(backFn);
    backFn = fn || null;
    if (fn) { TG.BackButton.onClick(fn); TG.BackButton.show(); } else TG.BackButton.hide();
    return;
  }
  // web: orqaga tugmasi brauzer tarixiga bog'lanadi
  if (fn && !backFn) { history.pushState({ kv: 1 }, ''); window.addEventListener('popstate', onPop); }
  if (!fn && backFn) window.removeEventListener('popstate', onPop);
  backFn = fn || null;
};

P.canScan = () => !!(TG && TG.showScanQrPopup && ver('6.4'));
P.scanQr = (text, onCode) => {
  if (!P.canScan()) return false;
  TG.showScanQrPopup({ text }, (code) => { onCode(code); return true; });
  return true;
};

P.locate = () => new Promise((resolve, reject) => {
  const lm = TG && TG.LocationManager;
  const browser = () => {
    if (!navigator.geolocation || !window.isSecureContext) return reject(new Error('insecure'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => reject(new Error('denied')), { enableHighAccuracy: true, timeout: 15000 });
  };
  if (lm && ver('8.0')) {
    lm.init(() => {
      if (!lm.isLocationAvailable) return browser();
      lm.getLocation((l) => (l ? resolve({ lat: l.latitude, lng: l.longitude }) : reject(new Error('denied'))));
    });
  } else browser();
});

P.watch = (fn) => {
  if (!navigator.geolocation || !window.isSecureContext) return null;
  const id = navigator.geolocation.watchPosition(
    (p) => fn({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
    () => fn(null), { enableHighAccuracy: true, maximumAge: 10000 });
  return () => navigator.geolocation.clearWatch(id);
};

P.openLink = (url) => { if (TG && TG.openLink) TG.openLink(url); else window.open(url, '_blank', 'noopener'); };
P.close = () => { if (TG) TG.close(); };
})();
