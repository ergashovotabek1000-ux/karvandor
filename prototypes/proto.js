/* Karvandor prototiplari uchun umumiy yordamchi kod.
   Hech qanday server yo'q: barcha ma'lumot DEMO, brauzer xotirasida (localStorage).
   Reklamalar Superadmin prototipida yaratiladi va do'kon prototipida hudud bo'yicha ko'rinadi. */
(function(){
const P = window.Proto = {};

/* ── Ikonkalar (chiziqli, 24x24) ── */
const I = {
  home:'<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  tag:'<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  cart:'<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 12.4a1.5 1.5 0 0 0 1.5 1.1h8.8a1.5 1.5 0 0 0 1.5-1.1L21 7H6"/>',
  box:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  bell:'<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  pin:'<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  map:'<path d="m9 4-6 2v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  truck:'<path d="M2 6h11v10H2zM13 9h4l4 4v3h-8z"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  qr:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  back:'<path d="m15 18-6-6 6-6"/>',
  chev:'<path d="m9 18 6-6-6-6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  phone:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  chat:'<path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z"/>',
  camera:'<path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  check:'<path d="m5 12 5 5 9-10"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  nav:'<path d="M3 11 21 3l-8 18-2-8z"/>',
  fuel:'<path d="M3 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M3 21h11M6 8h5"/><path d="M14 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  route:'<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h8"/>',
  doc:'<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  store:'<path d="M3 9 4.5 4h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6"/>',
  megaphone:'<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/>',
  chart:'<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M16 4a3.5 3.5 0 0 1 0 7M22 20c0-3-2-5-5-5.4"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  edit:'<path d="M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/>',
  trash:'<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  warn:'<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
  flash:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  keyboard:'<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
};
P.icon = (n, cls='') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${I[n]||''}</svg>`;
P.hydrateIcons = (root=document) => root.querySelectorAll('[data-i]').forEach(el => { el.innerHTML = P.icon(el.dataset.i) + el.innerHTML; });

/* ── Hududlar (viloyat → tuman/shahar) ── */
P.REGIONS = {
  'Navoiy viloyati':['Navoiy shahri','Karmana tumani','Qiziltepa tumani','Xatirchi tumani','Navbahor tumani','Nurota tumani','Konimex tumani','Zarafshon shahri','Uchquduq tumani','Tomdi tumani'],
  'Buxoro viloyati':['Buxoro shahri','Kogon shahri','G\'ijduvon tumani','Vobkent tumani'],
  'Samarqand viloyati':['Samarqand shahri','Kattaqo\'rg\'on shahri','Urgut tumani','Pastdarg\'om tumani'],
};
P.regionLabel = r => r.district ? `${r.district}` : `${r.province} (butun viloyat)`;

/* ── Reklamalar ombori (Superadmin ↔ Do'kon) ── */
const ADS_KEY = 'login-proto-ads-v1';
const DEFAULT_ADS = [
  {id:'AD-0007', advertiser:'Navoiy Un Zavodi', title:'Oliy nav un — 50 kg qop', text:'Yangi narx: 1–31 dekabr. 20 qopdan buyurtmada yetkazish bepul.', cta:'Takliflarni ko\'rish', supplier:'Navoiy Un Zavodi', regions:[{province:'Navoiy viloyati',district:''}], start:'2026-12-01', end:'2026-12-31', status:'active', img:'', tone:'graphite', views:1840, clicks:96},
  {id:'AD-0008', advertiser:'Zarafshon Sut', title:'Sut va qatiq — har kuni yangi', text:'Ertalab 08:00 gacha buyurtma — shu kuni yetkaziladi.', cta:'Katalogga o\'tish', supplier:'Zarafshon Sut', regions:[{province:'Navoiy viloyati',district:'Navoiy shahri'},{province:'Navoiy viloyati',district:'Karmana tumani'}], start:'2026-12-05', end:'2026-12-20', status:'active', img:'', tone:'stone', views:920, clicks:41},
  {id:'AD-0009', advertiser:'Kogon Yog\' Kombinati', title:'Paxta yog\'i 5 L', text:'Buxoro viloyati do\'konlari uchun maxsus narx.', cta:'Ko\'rish', supplier:'Kogon Yog\' Kombinati', regions:[{province:'Buxoro viloyati',district:''}], start:'2026-12-01', end:'2026-12-25', status:'active', img:'', tone:'slate', views:610, clicks:22},
  {id:'AD-0010', advertiser:'Qiziltepa Non', title:'Yangi: suxari va pechene', text:'Qiziltepa tumani do\'konlari uchun sinov partiyasi.', cta:'Ko\'rish', supplier:'Qiziltepa Non', regions:[{province:'Navoiy viloyati',district:'Qiziltepa tumani'}], start:'2026-12-10', end:'2026-12-30', status:'scheduled', img:'', tone:'stone', views:0, clicks:0},
];
P.getAds = () => { try { const a = JSON.parse(localStorage.getItem(ADS_KEY)); if (Array.isArray(a)) return a; } catch(e){} return JSON.parse(JSON.stringify(DEFAULT_ADS)); };
P.saveAds = ads => localStorage.setItem(ADS_KEY, JSON.stringify(ads));
P.resetAds = () => localStorage.removeItem(ADS_KEY);
P.adMatches = (ad, shop) => ad.regions.some(r => r.province === shop.province && (!r.district || r.district === shop.district));
P.adsForShop = shop => P.getAds().filter(a => a.status === 'active' && P.adMatches(a, shop));
P.TONES = {graphite:['#1e3a4a','#f2f6f8','#a8c8d8'], stone:['#e8ecef','#1e3a4a','#627080'], slate:['#2a7d5f','#ffffff','#c9e6da']};

/* ── Xarita placeholder (Yandex Maps o'rni) ──
   viewBox 0..360 x 0..H. Ko'chalar deterministik chiziladi. */
P.mapSVG = (opts={}) => {
  const W = 360, H = opts.h || 220;
  const roads = [], blocks = [];
  let seed = opts.seed || 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 7; i++) { const y = 18 + i * (H / 6.4) + rnd() * 10; roads.push(`<path d="M-10 ${y} C 120 ${y + (rnd()*30-15)}, 240 ${y + (rnd()*30-15)}, 370 ${y + (rnd()*20-10)}" />`); }
  for (let i = 0; i < 8; i++) { const x = 10 + i * 50 + rnd() * 14; roads.push(`<path d="M${x} -10 L ${x + (rnd()*40-20)} ${H + 10}" />`); }
  for (let i = 0; i < 14; i++) blocks.push(`<rect x="${rnd()*W}" y="${rnd()*H}" width="${18+rnd()*34}" height="${12+rnd()*24}" rx="3"/>`);
  const route = opts.route || [];
  const routeD = route.length ? 'M' + route.map(p => p.join(' ')).join(' L ') : '';
  const done = opts.doneRoute || [];
  const doneD = done.length > 1 ? 'M' + done.map(p => p.join(' ')).join(' L ') : '';
  const stops = (opts.stops || []).map((s, i) => {
    const fill = s.state === 'done' ? 'var(--accent)' : s.state === 'cur' ? 'var(--primary)' : '#f2f4f6';
    const tx = s.state === 'done' || s.state === 'cur' ? '#fff' : 'var(--ink)';
    const shape = s.kind === 'hub'
      ? `<rect x="${s.x-11}" y="${s.y-11}" width="22" height="22" rx="5" fill="${fill}" stroke="var(--graphite)" stroke-width="1.5"/>`
      : `<circle cx="${s.x}" cy="${s.y}" r="11" fill="${fill}" stroke="var(--graphite)" stroke-width="1.5"/>`;
    return `<g>${shape}<text x="${s.x}" y="${s.y+3.5}" text-anchor="middle" class="pin-no" fill="${tx}">${s.label ?? i+1}</text></g>`;
  }).join('');
  const me = opts.me ? `<g class="me"><circle cx="${opts.me[0]}" cy="${opts.me[1]}" r="16" fill="rgba(38,45,51,.12)"/><circle cx="${opts.me[0]}" cy="${opts.me[1]}" r="7" fill="var(--graphite)" stroke="#fff" stroke-width="2.5"/></g>` : '';
  const shop = opts.shop ? `<g><path d="M${opts.shop[0]} ${opts.shop[1]} l-9 -14 a10.5 10.5 0 1 1 18 0z" fill="var(--bad)" stroke="#fff" stroke-width="1.5"/><circle cx="${opts.shop[0]}" cy="${opts.shop[1]-19}" r="3.5" fill="#fff"/></g>` : '';
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
    <rect width="${W}" height="${H}" fill="#e2e6e9"/>
    <path d="M-10 ${H*0.82} C 90 ${H*0.7}, 200 ${H*0.95}, 370 ${H*0.78}" stroke="#cfd6dc" stroke-width="16" fill="none"/>
    <g fill="#d6dce1">${blocks.join('')}</g>
    <g stroke="#f4f6f7" stroke-width="5" fill="none" stroke-linecap="round">${roads.join('')}</g>
    ${routeD ? `<path d="${routeD}" stroke="var(--graphite)" stroke-width="3.5" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${opts.dashed?'6 5':'0'}"/>` : ''}
    ${doneD ? `<path d="${doneD}" stroke="var(--ok)" stroke-width="3.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    ${stops}${shop}${me}
  </svg>`;
};

/* ── Sparkline ── */
P.spark = (vals, opts={}) => {
  const w = 140, h = 34, max = Math.max(...vals), min = Math.min(...vals);
  const pts = vals.map((v, i) => [i * (w / (vals.length - 1)), h - 3 - ((v - min) / (max - min || 1)) * (h - 8)]);
  if (opts.bars) return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${vals.map((v,i)=>{const bh=4+((v-min)/(max-min||1))*(h-8);return `<rect x="${i*(w/vals.length)+1}" y="${h-bh}" width="${w/vals.length-3}" height="${bh}" rx="1.5" fill="${i===vals.length-1?'var(--accent)':'#c5cdd4'}"/>`}).join('')}</svg>`;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path d="M${pts.map(p=>p.join(' ')).join(' L ')}" fill="none" stroke="var(--accent)" stroke-width="1.8"/><circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="2.5" fill="var(--accent)"/></svg>`;
};

/* ── Toast ── */
P.toast = (msg) => {
  const t = document.getElementById('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on');
  clearTimeout(P._tt); P._tt = setTimeout(() => t.classList.remove('on'), 2200);
};
P.fmt = n => n.toLocaleString('ru-RU').replace(/,/g, ' ');
P.som = n => P.fmt(n) + ' so\'m';
P.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
P.now = () => new Date().toTimeString().slice(0,5);
})();
