/* Karvandor Mini App: API va kirish.
   - Telegram ichida: Telegram.WebApp.initData orqali (server imzoni tekshiradi)
   - Brauzerda DEMO rejimida: demo foydalanuvchini tanlash (server imzoni tekshirmaydi)
   API manzili /config.js dan (shu server). */
(function(){
const CFG = window.KARVANDOR_CONFIG || { apiBase: '', demo: false };
const TG = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData ? window.Telegram.WebApp : null;
const A = window.Api = { cfg: CFG, tg: TG, user: null };

let opts = {};
const tokenKey = () => `karvandor-${opts.app}-token`;

class ApiError extends Error { constructor(status, msg, data){ super(msg); this.status = status; this.data = data; } }
A.ApiError = ApiError;

A.req = async (method, path, body, { idem } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  const t = localStorage.getItem(tokenKey());
  if (t) headers.Authorization = `Bearer ${t}`;
  if (idem) headers['Idempotency-Key'] = idem;
  let res;
  try {
    res = await fetch(CFG.apiBase + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    throw new ApiError(0, "Server bilan aloqa yo'q. Internetni tekshiring.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/api/auth')) {
    localStorage.removeItem(tokenKey());
    setTimeout(() => location.reload(), 800);
  }
  if (!res.ok) throw new ApiError(res.status, data.error || `Xatolik (${res.status})`, data);
  return data;
};
A.get = (p) => A.req('GET', p);
A.post = (p, b, o) => A.req('POST', p, b ?? {}, o);
A.put = (p, b) => A.req('PUT', p, b ?? {});
A.del = (p) => A.req('DELETE', p);

const fakeInitData = (tgId, name) =>
  `user=${encodeURIComponent(JSON.stringify({ id: tgId, first_name: name || 'Demo' }))}&auth_date=${Math.floor(Date.now() / 1000)}&hash=demo`;
A.initData = () => (TG ? TG.initData : null);
A.demoInitData = fakeInitData;

async function loginWith(initData) {
  const r = await A.post('/api/auth/telegram', { initData, botType: opts.botType });
  localStorage.setItem(tokenKey(), r.token);
  A.user = r.user;
  return r.user;
}

/** Demo foydalanuvchi tanlash oynasi */
function picker() {
  return new Promise((resolve) => {
    const el = document.getElementById('login');
    el.innerHTML = `<div class="h1" style="margin-bottom:4px">${UI.esc(opts.title || 'Kirish')}</div>
      <div class="muted" style="font-size:12.5px;margin-bottom:6px">Brauzerda DEMO rejimi: kim sifatida kirishni tanlang.</div>
      <div style="margin:0 0 16px"><span class="demo-tag">DEMO · soxta ma'lumotlar</span></div>
      ${opts.demoUsers.map((u, i) => `<button class="who" data-i="${i}"><span class="ic">${UI.icon(u.icon || 'user')}</span>
        <span class="grow"><b>${UI.esc(u.name)}</b><span>${UI.esc(u.sub || '')}</span></span>${UI.icon('chev')}</button>`).join('')}
      ${opts.extraLogin || ''}
      <div class="hint" style="margin-top:14px">Telegram ichida ochilganda kirish avtomatik bo'ladi.</div>`;
    el.classList.add('on');
    el.querySelectorAll('.who').forEach((b) => b.addEventListener('click', () => {
      const u = opts.demoUsers[+b.dataset.i];
      el.classList.remove('on');
      resolve(u);
    }));
    if (opts.onPickerReady) opts.onPickerReady(el, resolve);
  });
}

/**
 * Kirish. Natija: { user } yoki { notRegistered: true, initData } (ro'yxatdan o'tmagan foydalanuvchi).
 * o: { app, botType, title, demoUsers: [{tg, name, sub, icon}], allowRegister }
 */
A.login = async (o) => {
  opts = o;
  if (TG) {
    document.body.classList.add('tg');
    TG.ready(); TG.expand();
  } else if (window.innerWidth <= 520) {
    document.body.classList.add('tg');
  }
  const saved = localStorage.getItem(tokenKey());
  if (saved) {
    try {
      const p = JSON.parse(atob(saved.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (p.exp * 1000 > Date.now() + 60000) { A.user = { id: p.userId, role: p.role, company_id: p.companyId }; return { user: A.user }; }
    } catch { /* eskirgan token */ }
    localStorage.removeItem(tokenKey());
  }
  for (;;) {
    // DEMO rejimida Telegram ichida ham demo foydalanuvchi tanlanadi (hakam istalgan rolni sinab ko'ra oladi);
    // production'da faqat Telegram imzosi bilan
    let initData = CFG.demo ? null : A.initData();
    if (!initData) {
      if (!CFG.demo) {
        const el = document.getElementById('login');
        el.innerHTML = `<div class="h1">Telegram orqali oching</div><div class="muted" style="margin-top:8px">Bu ilova Telegram Mini App sifatida ishlaydi. Botdagi tugma orqali oching.</div>`;
        el.classList.add('on');
        return new Promise(() => {});
      }
      const u = await picker();
      if (u.register) return { notRegistered: true, initData: fakeInitData(u.tg, u.name) };
      initData = fakeInitData(u.tg, u.name);
    }
    try {
      return { user: await loginWith(initData) };
    } catch (e) {
      if (e.status === 404 && o.allowRegister) return { notRegistered: true, initData };
      UI.toast(e.message);
      if (TG && !CFG.demo) {
        const el = document.getElementById('login');
        el.innerHTML = `<div class="h1">Kirib bo'lmadi</div><div class="err-box" style="margin-top:12px">${UI.esc(e.message)}</div>`;
        el.classList.add('on');
        return new Promise(() => {});
      }
    }
  }
};
A.setToken = (t, user) => { localStorage.setItem(tokenKey(), t); A.user = user; };
A.logout = () => { localStorage.removeItem(tokenKey()); location.reload(); };

/** QR skanerlash: Telegram'da showScanQrPopup, aks holda null (qo'lda kiritish) */
// platform.js ulangan bo'lsa o'sha ishlatiladi (bitta adapter), aks holda avvalgi Telegram kodi
A.canScan = () => (window.Platform ? window.Platform.canScan() : !!(TG && TG.showScanQrPopup && TG.isVersionAtLeast && TG.isVersionAtLeast('6.4')));
A.scanQr = (text, onCode) => {
  if (window.Platform) return window.Platform.scanQr(text, onCode);
  if (!A.canScan()) return false;
  TG.showScanQrPopup({ text }, (code) => { onCode(code); return true; });
  return true;
};
A.uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
})();
