// Shared UI helpers for the dealerless demo pages (v2 design, design/v2/kv.css).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (id, cls = 'i', style = '') => `<svg class="${cls}"${style ? ` style="${style}"` : ''}><use href="#${id}"/></svg>`;

async function injectSprite() {
  const html = await (await fetch('/kv/sprite.svg.html')).text();
  const holder = document.createElement('div');
  holder.innerHTML = html;
  document.body.prepend(holder);
}

const TZ = 'Asia/Tashkent';
const fmtTime = iso => (iso ? new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)) : '—');
const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
const fmtDay = iso => { const d = new Date(new Date(iso).toLocaleString('en-US', { timeZone: TZ })); return `${d.getDate()}-${MONTHS[d.getMonth()]}`; };
const fmtDur = min => { min = Math.max(0, Math.round(min)); const h = Math.floor(min / 60); return h ? `${h} s ${min % 60} d` : `${min} daq`; };
const minsBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 60000;

function plate(p, size = '') {
  if (!p) return '';
  const [rg, ...rest] = p.split(' ');
  return `<span class="plate ${size}"><span class="rg">${esc(rg)}</span><span class="nm">${esc(rest.join(' '))}</span><span class="uz"><s></s>UZ</span></span>`;
}
const initials = name => String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');

let toastTimer;
function toast(text, kind = '') {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); document.body.appendChild(el); }
  el.className = `toast ${kind}`;
  el.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 3500);
}
const fail = e => toast(e?.message || 'Xatolik yuz berdi', 'err');

// Runs fn now and every `ms`; errors are shown once, not every tick.
function poll(fn, ms = 2000) {
  let last = '';
  const run = () => Promise.resolve(fn()).catch(e => { if (e?.message !== last) { last = e?.message; fail(e); } });
  run();
  return setInterval(run, ms);
}

function sidebar({ active, ws, nav }) {
  return `<aside class="sb">
    <div class="brand"><div class="logo">${icon('k', '')}</div><b>Karvandor</b>${icon('sidebar', 'i collapse')}</div>
    ${ws ? `<div class="ws"><div class="wl">${icon(ws.icon)}</div><div><b>${esc(ws.name)}</b><small>${esc(ws.sub)}</small></div>${icon('chev', 'i c')}</div>` : ''}
    <div class="grp">Asosiy</div>
    ${nav.map(([id, label, ic, badge]) => `<div class="nav${id === active ? ' active' : ''}">${icon(ic)}${esc(label)}${badge ? `<span class="badge">${badge}</span>` : ''}</div>`).join('')}
    <div class="sb-foot" style="margin-top:auto"><a class="nav" href="${HOME}" style="text-decoration:none">${icon('back')}Rollar ro‘yxati</a></div>
  </aside>`;
}

const pill = (text, kind = 'n') => `<span class="pill ${kind}">${esc(text)}</span>`;
const assignPill = leg => ({
  unassigned: pill('Mos mashina yo‘q', 'r'),
  proposed: pill('Taklif', 'w'),
  confirmed: leg.status === 'completed' ? pill('Yakunlandi', 'g') : pill('Tasdiqlandi', 'g'),
}[leg.assignment_status]);

// Demo clock for the phone status bar (real devices use their own time).
async function demoNow() {
  if (!AS) return new Date().toISOString(); // live: the phone's own time
  try { return (await (await fetch('/api/dl/demo/state')).json()).now; } catch { return new Date().toISOString(); }
}
function phoneShell({ cls = '', time, title, sub, body, extra = '' }) {
  return `<div class="phone ${cls}">
    <div class="sbar"><span>${fmtTime(time)}</span><span class="ind">●●● <span class="bat"><i></i></span></span></div>
    ${title ? `<div class="m-head"><a class="cbtn" href="${HOME}">${icon('back')}</a><div class="m-title">${esc(title)}<small>${esc(sub || '')}</small></div><span class="cbtn">${icon('more')}</span></div>` : ''}
    ${extra}<div class="flow">${body}</div><div class="home-ind"></div></div>`;
}
function haversineKm(a, b) {
  const r = d => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
const roadKm = (a, b) => haversineKm(a, b) * 1.3;

// Live mode: report the driver's real position every 30 s while the page is
// open (the server trusts GPS newer than 5 minutes over the plan).
// Telegram's LocationManager when available, else the browser geolocation.
function startLocationReports() {
  if (!LIVE) return;
  const send = (lat, lng, accuracy) => api('/locations', { method: 'POST', body: { lat, lng, accuracy } }).catch(() => {});
  const once = () => {
    const lm = TG.LocationManager;
    if (lm && typeof lm.init === 'function') {
      const get = () => lm.getLocation(loc => { if (loc) send(loc.latitude, loc.longitude, loc.horizontal_accuracy); });
      return lm.isInited ? get() : lm.init(get);
    }
    navigator.geolocation?.getCurrentPosition(p => send(p.coords.latitude, p.coords.longitude, p.coords.accuracy), () => {}, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
  };
  once();
  setInterval(once, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) once(); });
}

// A floating form panel outside the polled #app: opening it does not lose input on redraw.
function floatPanel({ id, label, iconName = 'plus', title, body, onReady }) {
  const btn = document.createElement('button');
  btn.className = 'btn primary fab-btn'; btn.id = `${id}-open`;
  btn.innerHTML = `${icon(iconName)}${esc(label)}`;
  const panel = document.createElement('div');
  panel.className = 'fab-panel'; panel.id = id; panel.hidden = true;
  panel.innerHTML = `<div class="card-h"><h2>${esc(title)}</h2><button class="btn" data-close>✕</button></div><div class="form">${body}</div>`;
  document.body.append(btn, panel);
  btn.onclick = () => { panel.hidden = false; btn.hidden = true; };
  panel.querySelector('[data-close]').onclick = () => { panel.hidden = true; btn.hidden = false; };
  onReady?.(panel);
  return panel;
}
