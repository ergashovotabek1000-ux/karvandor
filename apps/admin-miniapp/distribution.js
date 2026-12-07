/**
 * Smart Distribution — admin Mini App ichidagi operatsion ekranlar.
 *
 * Backend: /api/v1/distribution (barcha hisob-kitob, tekshiruv va audit serverda).
 * Bu fayl faqat ko'rsatadi va amallarni yuboradi. Mavjud shell'dan foydalanadi:
 * toast(), closeMod(), .modal-bg/.modal, .finput/.flabel/.ffield, global `role` va `page`.
 * Uslublar: distribution.css (.sd ichida, boshqa sahifalarga ta'sir qilmaydi).
 *
 * Ekranlar (ishlab chiqaruvchi: director / dispatcher):
 *   Umumiy ko'rinish (dashboard) · Jo'natmalar · Cross-docking nazorati
 *   Jo'natma: Pasport · Cross-docking · Mahalliy yetkazish · Timeline
 * Hamkor (logcompany) va haydovchi (driver): faqat o'zlariga biriktirilgan topshiriqlar.
 */
(function () {
  'use strict';

  // npm start bilan bir serverdan berilganda (/config.js bor) API shu manzilda
  const BASE = (window.KARVANDOR_API_URL || localStorage.getItem('kv_api_url') ||
    (window.KARVANDOR_CONFIG ? location.origin : 'http://localhost:3000')).replace(/\/$/, '');
  const API = BASE + '/api/v1/distribution';

  // ── Demo rejimi ─────────────────────────────────────────────
  // Telegram'dan tashqarida (brauzerda) demo foydalanuvchilar bilan kiriladi.
  // Backend'da ALLOW_INSECURE_DEV_AUTH=true bo'lgandagina ishlaydi
  // (seed: supabase/seed/smart_distribution_demo.sql). Telegram ichida demo panel ko'rinmaydi.
  const DEMO_USERS = {
    director:   [{ tg: 900000001, name: 'Dilshod Rahimov — Navoiy Un Zavodi rahbari' }],
    dispatcher: [{ tg: 900000002, name: 'Malika Karimova — Navoiy Un Zavodi dispetcheri' }],
    logcompany: [{ tg: 900000003, name: 'Sardor Aliyev — Navoiy Trans (tasdiqlangan hamkor)' },
                 { tg: 900000004, name: 'Bobur Toshev — Buxoro Logistik (hamkor emas)' }],
    driver:     [{ tg: 900000011, name: 'Akmal Yusupov — 85 A 123 BC (fura)' },
                 { tg: 900000012, name: 'Jasur Nazarov — 30 B 456 CD (Samarqand)' },
                 { tg: 900000013, name: 'Otabek Sobirov — 30 C 789 DE (Samarqand, hamkor)' },
                 { tg: 900000014, name: 'Rustam Qodirov — 70 D 111 EF (Qarshi)' },
                 { tg: 900000015, name: 'Sherzod Ergashev — 70 E 222 FG (Qarshi)' }],
  };
  const DEMO_NOTE = 'DEMO: Navoiy → Samarqand 150 / Qarshi 225';
  // 375 qoplik demo senariy: yo'nalishlar, do'kon buyurtmalari va kichik transport reyslari
  const DEMO_PLAN = {
    linehaul: '85 A 123 BC',
    destinations: [
      { city: 'Samarqand', qty: 150, runs: [
        { plate: '30 B 456 CD', shops: [["Bog'ishamol market", 45], ['Dagbit savdo', 30]] },
        { plate: '30 C 789 DE', shops: [['Registon oziq-ovqat', 40], ["Siyob bozori do'koni", 35]] }] },
      { city: 'Qarshi', qty: 225, runs: [
        { plate: '70 D 111 EF', shops: [['Nasaf savdo markazi', 60], ['Qarshi markaziy bozor', 50]] },
        { plate: '70 E 222 FG', shops: [['Kasbi oziq-ovqat', 65], ['Shayxali market', 50]] }] },
    ],
  };

  // ── Holatlar: rang faqat ma'no uchun (ok = yashil, warn = sariq, bad = qizil) ──
  const STATUS = {
    created: ['Yaratildi', 'idle'], planned: ['Rejalashtirildi', ''], dispatched: ['Jo\'natildi', ''],
    in_transit: ['Yo\'lda', ''], arrived_at_crossdock: ['Cross-dockga keldi', ''], unloading: ['Tushirilmoqda', ''],
    transferred: ['Taqsimlandi', ''], out_for_delivery: ['Yetkazilmoqda', ''], delivered: ['Yetkazildi', 'ok'],
    delayed: ['Kechikmoqda', 'warn'], exception: ['Muammo', 'bad'], cancelled: ['Bekor qilindi', 'bad'],
  };
  const FLOW = ['created', 'planned', 'dispatched', 'in_transit', 'arrived_at_crossdock', 'unloading', 'transferred', 'out_for_delivery', 'delivered'];
  const RUN_STATUS = { planned: ['Yuklashga navbatda', 'idle'], loaded: ['Yuklandi', ''], out_for_delivery: ['Yo\'lda', ''], completed: ['Yakunlandi', 'ok'], cancelled: ['Bekor', 'bad'] };
  const ORDER_STATUS = { pending: ['Reys belgilanmagan', 'warn'], assigned: ['Reysga biriktirildi', 'idle'], loaded: ['Transportda', ''],
    delivered: ['Qabul qilindi', 'ok'], partial: ['Qisman qabul', 'warn'], failed: ['Yetkazilmadi', 'bad'], cancelled: ['Bekor', 'bad'] };
  const SESSION_STATUS = { arrived: ['Keldi, tushirish kutilmoqda', ''], unloading: ['Tushirilmoqda', ''], distributing: ['Kichik transportga yuklanmoqda', ''], completed: ['Yakunlandi', 'ok'] };
  const TRANSFER_KIND = { plant_loading: 'Zavodda yuklash', crossdock_receipt: 'Cross-dockda qabul', crossdock_to_vehicle: 'Kichik transportga topshirish', shop_delivery: 'Do\'konga topshirish' };
  const ENTITY = { shipment: 'Jo\'natma', destination: 'Yo\'nalish', run: 'Reys', store_order: 'Do\'kon' };
  const CONDITION = { good: 'Yaxshi', minor_damage: 'Qisman shikast', damaged: 'Shikastlangan' };
  const MILESTONES = [
    ['created', 'Yaratildi'], ['planned', 'Rejalashtirildi'], ['dispatched', 'Jo\'natildi'], ['arrived', 'Cross-dockga keldi'],
    ['crossdock', 'Cross-docking'], ['transferred', 'Taqsimlandi'], ['delivered', 'Yetkazildi'],
  ];

  const state = { tokens: {}, demo: {}, view: { mode: 'dash', id: null, tab: 'overview' }, master: null, cache: null, busy: false };

  // ── Yordamchilar ────────────────────────────────────────────
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const js = (v) => esc(JSON.stringify(v ?? '')); // onclick="..." uchun xavfsiz qiymat
  const st = (map, s, extra = '') => { const [l, c] = map[s] || [s || '—', 'idle']; return `<span class="sd-st ${c}">${esc(l)}${extra}</span>`; };
  const n = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('ru-RU'));
  const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  const pad = (x) => String(x).padStart(2, '0');
  const fmtTime = (t) => { if (!t) return '—'; const d = new Date(t); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fmtClock = (t) => { if (!t) return '—'; const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const dur = (m) => { m = Math.max(0, Math.round(m)); return m >= 60 ? `${Math.floor(m / 60)} s ${pad(m % 60)} daq` : `${m} daq`; };
  const minsBetween = (a, b) => (new Date(b || Date.now()) - new Date(a)) / 60000;
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
  const currentRole = () => (typeof role !== 'undefined' ? role : 'dispatcher'); // index.html'dagi global
  const plate = (v) => (v ? `<span class="sd-plate">${esc(v.plate_number || v)}</span>` : '<span class="sd-dim">biriktirilmagan</span>');
  const isDemo = (notes) => typeof notes === 'string' && notes.startsWith('DEMO');
  const demoTag = (notes) => (isDemo(notes) ? ' <span class="sd-st idle" title="Demo ma\'lumot">DEMO</span>' : '');
  // Bekor qilingan jo'natmada yo'nalishlar ham bekor bo'ladi: ularni yashirmaymiz
  const liveDests = (d) => (d.shipment.status === 'cancelled' ? d.destinations : d.destinations.filter((x) => x.status !== 'cancelled'));
  // Haqiqiy Telegram kirishi (production). DEMO rejimida Telegram ichida ham demo paneli ko'rinadi
  const inTelegram = () => Boolean(window.Telegram?.WebApp?.initData) && !window.KARVANDOR_CONFIG?.demo;
  const TRUCK = '<svg class="truck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 6h13v10H1z"/><path d="M14 9h4l4 4v3h-8z"/><circle cx="5.5" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/></svg>';

  // ── Auth va API ─────────────────────────────────────────────
  async function login(r) {
    // DEMO rejimida (server sozlamasi) Telegram ichida ham demo foydalanuvchi: rol almashtirgich ishlaydi
    let initData = window.KARVANDOR_CONFIG?.demo ? null : window.Telegram?.WebApp?.initData;
    if (!initData) {
      const users = DEMO_USERS[r] || DEMO_USERS.dispatcher;
      const u = users.find((x) => x.tg === state.demo[r]) || users[0];
      state.demo[r] = u.tg;
      initData = `user=${encodeURIComponent(JSON.stringify({ id: u.tg, first_name: u.name }))}&auth_date=${Math.floor(Date.now() / 1000)}&hash=demo`;
    }
    const res = await fetch(`${BASE}/api/auth/telegram`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initData, botType: r === 'driver' ? 'driver' : 'admin' }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Kirish xatosi (${res.status})`);
    state.tokens[r] = body.token;
    return body.token;
  }

  async function api(method, path, body, { idem } = {}) {
    const r = currentRole();
    const token = state.tokens[r] || (await login(r));
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    if (idem) headers['Idempotency-Key'] = idem;
    const res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) delete state.tokens[r];
    if (!res.ok) throw new Error(data.error || `Xato (${res.status})`);
    return data;
  }

  // ── Ma'lumotnoma (transport, joylar, mahsulotlar) ────────────
  // Sahifa ochilganda bir marta yuklanadi; «Yangilash» bosilganda yoki transport/do'kon
  // tanlanadigan oyna ochilishidan oldin (1 daqiqadan eski bo'lsa) qayta yuklanadi.
  // Xato bo'lsa eski ro'yxat saqlanadi — sahifa buzilmaydi.
  const MASTER_FORM_TTL = 60 * 1000;
  async function loadMaster(maxAge = Infinity) {
    if (state.master && state.masterAt && Date.now() - state.masterAt < maxAge) return state.master;
    try {
      [state.master, state.settings] = await Promise.all([api('GET', '/master-data'),
        api('GET', '/settings').catch(() => state.settings || null)]);
      state.masterAt = Date.now();
    } catch (e) {
      if (!state.master) throw e;
      toast(`Ma'lumotnoma yangilanmadi: ${e.message}`, 'warn');
    }
    return state.master;
  }

  // ── Modal forma ─────────────────────────────────────────────
  function ensureModal() {
    if (document.getElementById('sdModal')) return;
    const el = document.createElement('div');
    el.className = 'modal-bg sd';
    el.id = 'sdModal';
    el.innerHTML = `<div class="modal fadein">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;gap:10px">
        <h3 id="sdModalTitle" style="font-size:15px;font-weight:700;color:var(--sd-ink)"></h3>
        <button type="button" class="sd-btn sm" onclick="closeMod('sdModal')" aria-label="Yopish">✕</button>
      </div>
      <form id="sdModalForm" autocomplete="off"></form></div>`;
    document.body.appendChild(el);
  }

  /** fields: [{ name, label, type: number|text|select|textarea|checks|info, value, options, min, max, required, hint }] */
  function openForm({ title, fields, submit, danger = false, onSubmit }) {
    ensureModal();
    const key = uid(); // bitta oyna = bitta Idempotency-Key: ikki marta bosilsa ham amal bir marta bajariladi
    document.getElementById('sdModalTitle').textContent = title;
    const form = document.getElementById('sdModalForm');
    form.innerHTML = fields.map((f) => {
      if (f.type === 'info') return `<div class="sd-info">${f.html}</div>`;
      const lbl = `<label class="flabel">${esc(f.label)}${f.required ? ' *' : ''}</label>`;
      const hint = f.hint ? `<div class="sd-dim" style="margin-top:4px">${f.hint}</div>` : '';
      if (f.type === 'select') {
        return `<div class="ffield">${lbl}<select class="finput" name="${f.name}">${f.options.map((o) =>
          `<option value="${esc(o.value)}"${o.value === f.value ? ' selected' : ''}${o.disabled ? ' disabled' : ''}>${esc(o.label)}</option>`).join('')}</select>${hint}</div>`;
      }
      if (f.type === 'checks') {
        return `<div class="ffield">${lbl}${f.options.map((o) =>
          `<label class="sd-check"><input type="checkbox" name="${f.name}" value="${esc(o.value)}"> ${esc(o.label)}</label>`).join('') || '<div class="sd-dim">Tanlash uchun buyurtma yo\'q</div>'}${hint}</div>`;
      }
      if (f.type === 'textarea') return `<div class="ffield">${lbl}<textarea class="finput" name="${f.name}" rows="2">${esc(f.value || '')}</textarea>${hint}</div>`;
      return `<div class="ffield">${lbl}<input class="finput" name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}"
        ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''} ${f.type === 'number' ? 'step="1" inputmode="numeric"' : ''}>${hint}</div>`;
    }).join('') + `<div class="sd-err" id="sdModalErr"></div>
      <div style="display:flex;gap:8px;margin-top:10px;justify-content:flex-end">
        <button type="button" class="sd-btn" onclick="closeMod('sdModal')">Bekor</button>
        <button type="submit" class="sd-btn ${danger ? 'danger' : 'primary'}" id="sdModalOk">${esc(submit)}</button>
      </div>`;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const err = document.getElementById('sdModalErr');
      const ok = document.getElementById('sdModalOk');
      const values = {};
      for (const f of fields) {
        if (!f.name) continue;
        if (f.type === 'checks') {
          // belgilash tartibi saqlanadi (yetkazish navbati)
          values[f.name] = (form._order || []).filter((v) => form.querySelector(`input[name="${f.name}"][value="${v}"]`)?.checked);
          continue;
        }
        const raw = form.elements[f.name].value.trim();
        if (f.required && raw === '') { err.textContent = `${f.label} kiritilishi shart`; err.style.display = 'block'; return; }
        values[f.name] = f.type === 'number' ? (raw === '' ? null : Number(raw)) : raw;
      }
      ok.disabled = true; ok.textContent = 'Yuborilmoqda…';
      try {
        await onSubmit(values, key);
        closeMod('sdModal');
      } catch (ex) {
        err.textContent = ex.message; err.style.display = 'block';
      } finally {
        ok.disabled = false; ok.textContent = submit;
      }
    };
    form._order = [];
    form.querySelectorAll('input[type=checkbox]').forEach((cb) => cb.addEventListener('change', () => {
      form._order = form._order.filter((v) => v !== cb.value);
      if (cb.checked) form._order.push(cb.value);
    }));
    document.getElementById('sdModal').classList.add('open');
  }

  // To'g'ridan-to'g'ri amallar (modal'siz) ikki marta bosilsa ikkinchisi yuborilmaydi
  async function act(fn, okMsg) {
    if (state.busy) return undefined;
    state.busy = true;
    try {
      const res = await fn();
      if (okMsg) toast(okMsg, 'success');
      (res?.warnings || []).forEach((w) => toast(w, 'warn'));
      return res;
    } catch (e) {
      toast(e.message, 'danger');
      return undefined;
    } finally {
      state.busy = false;
    }
  }

  // ── Umumiy bo'laklar ────────────────────────────────────────
  function demoBar(r) {
    if (inTelegram()) return '';
    const users = DEMO_USERS[r] || [];
    const manager = r === 'director' || r === 'dispatcher';
    return `<div class="sd-demo"><span class="tag">DEMO</span>
      <span>Test ma'lumotlari · foydalanuvchi:</span>
      <select class="finput" onchange="SD.setDemo('${r}', this.value)" aria-label="Demo foydalanuvchi">${users.map((u) =>
        `<option value="${u.tg}"${state.demo[r] === u.tg ? ' selected' : ''}>${esc(u.name)}</option>`).join('')}</select>
      <span class="sd-spacer"></span>
      ${manager && state.settings?.demo_tools ? '<button class="sd-btn sm" onclick="SD.closeDemo()">Faol demo jo\'natmalarni yopish</button>' : ''}
      ${manager ? '<button class="sd-btn sm" onclick="SD.createDemo()">375 qoplik demo jo\'natmani tayyorlash</button>' : ''}
      <span class="sd-dim sd-mono">${esc(BASE)}</span></div>`;
  }

  const panel = (title, body, { meta = '', actions = '', flush = false, id = '' } = {}) =>
    `<section class="sd-panel"${id ? ` id="${id}"` : ''}><div class="sd-ph"><h3>${title}</h3>${meta ? `<span class="meta">${meta}</span>` : ''}${actions}</div>
      <div class="sd-pb${flush ? ' flush' : ''}">${body}</div></section>`;
  const empty = (text) => `<div class="sd-empty">${text}</div>`;
  const table = (head, rows, emptyText) => (rows.length
    ? `<div class="sd-scroll"><table class="sd-table"><thead><tr>${head.map((h) => (h.startsWith('#') ? `<th class="num">${h.slice(1)}</th>` : `<th>${h}</th>`)).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    : empty(emptyText));

  const warnOf = (x) => x.warn_minutes ?? Math.floor((x.target_minutes * 2) / 3); // eski sessiyalar uchun
  const hm = (m) => (m % 60 ? dur(m) : `${m / 60} soat`);
  function timer(minutes, target, done, warn) {
    const scale = Math.max(240, target + 60);
    const pct = Math.min(100, (minutes / scale) * 100);
    const cls = minutes > target ? 'bad' : minutes > warn ? 'warn' : '';
    return `<div class="sd-timer">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:5px">
        <span class="now">${dur(minutes)}</span>
        <span class="sd-dim">${done ? 'jami davomiylik' : 'kelganidan beri'} · ogohlantirish ${hm(warn)} · maqsad ${hm(target)}</span></div>
      <div class="bar"><div class="zone" style="left:${(60 / scale) * 100}%;width:${((target - 60) / scale) * 100}%"></div><div class="fill ${cls}" style="width:${pct}%"></div>
        <div class="mark" title="ogohlantirish" style="left:${(warn / scale) * 100}%"></div></div>
      <div class="ticks"><span>0</span><span>1 s</span><span>2 s</span><span>3 s</span><span>${Math.round(scale / 60)} s</span></div></div>`;
  }

  const vehicleOptions = (neededKg) => (state.master?.vehicles || []).map((v) => ({
    value: v.id,
    label: `${v.plate_number} · ${n(v.capacity_kg)} kg · ${v.driver ? v.driver.full_name : 'haydovchisiz'} · ${v.own ? 'o\'z transport' : v.company_name}${neededKg && v.capacity_kg < neededKg ? ' — sig\'im yetmaydi' : ''}`,
    disabled: neededKg && v.capacity_kg < neededKg,
  }));

  // ═══════════════════════════════════════════════════════════
  // ISHLAB CHIQARUVCHI
  // ═══════════════════════════════════════════════════════════
  async function renderManager(el, r, silent, useCache) {
    if (!silent || !el.innerHTML) el.innerHTML = `<div class="sd">${demoBar(r)}${empty('Yuklanmoqda…')}</div>`;
    try {
      await loadMaster();
      let body;
      if (state.view.mode === 'detail') body = await detailView(useCache);
      else {
        const dash = await api('GET', '/dashboard');
        state.dash = dash;
        body = managerHeader(dash) + (state.view.mode === 'list' ? shipmentsView(dash) : state.view.mode === 'docks' ? docksView(dash) : dashboardView(dash));
      }
      el.innerHTML = `<div class="sd">${demoBar(r)}${body}</div>`;
    } catch (e) {
      el.innerHTML = `<div class="sd">${demoBar(r)}${panel('Ma\'lumotni yuklab bo\'lmadi', `<div class="sd-note bad">${esc(e.message)}</div>
        <div class="sd-dim" style="margin-bottom:10px">Backend ishlayotganini (${esc(BASE)}) tekshiring. Lokal demo uchun backend'da ALLOW_INSECURE_DEV_AUTH=true bo'lishi kerak.</div>
        <div class="sd-actions"><button class="sd-btn" onclick="SD.reload()">Qayta urinish</button>
        ${state.view.mode === 'detail' ? '<button class="sd-btn" onclick="SD.go(\'dash\')">Umumiy ko\'rinishga qaytish</button>' : ''}</div>`)}</div>`;
    }
  }

  function managerHeader(dash) {
    const k = dash.kpis;
    const tab = (mode, label, count) => `<button class="sd-tab${state.view.mode === mode ? ' on' : ''}" onclick="SD.go('${mode}')">${label}${count !== undefined ? `<span class="n">${count}</span>` : ''}</button>`;
    return `<div class="sd-head"><div><h2>Smart Distribution</h2>
        <div class="sd-sub">Zavod → katta transport → cross-dock → kichik transport → do'kon</div></div>
        <span class="sd-spacer"></span>
        <div class="sd-actions"><button class="sd-btn" onclick="SD.reload()">Yangilash</button>
        <button class="sd-btn primary" onclick="SD.newShipment()">+ Yangi jo'natma</button></div></div>
      <nav class="sd-tabs">${tab('dash', 'Umumiy ko\'rinish')}${tab('list', 'Jo\'natmalar', dash.shipments.length)}${tab('docks', 'Cross-docking nazorati', k.crossdock_operations)}</nav>`;
  }

  // ── 1. Dashboard ────────────────────────────────────────────
  function dashboardView(dash) {
    const k = dash.kpis;
    const kpi = (label, value, foot, target, bad) =>
      `<button class="sd-kpi${bad ? ' bad' : ''}" onclick="SD.jump('${target}')"><div class="l">${label}</div><div class="v">${n(value)}</div><div class="f">${foot}</div></button>`;
    const kpis = `<div class="sd-kpis">
      ${kpi('Faol jo\'natmalar', k.active_shipments, `${n(k.active_qty)} birlik yuk`, 'sdShipments')}
      ${kpi('Yo\'ldagi transport', k.vehicles_on_route, 'katta va kichik', 'sdOnRoute')}
      ${kpi('Cross-docking', k.crossdock_operations, 'jarayonda', 'sdDocks')}
      ${kpi('Kutilayotgan topshirish', k.pending_transfers, 'yuklash / qayta yuklash', 'sdPending')}
      ${kpi('Yetkazilmoqda', k.deliveries_in_progress, `${n(k.deliveries_in_progress_qty)} birlik transportda`, 'sdProgress')}
      ${kpi('Yetkazildi', k.completed_deliveries, `${n(k.completed_qty)} birlik qabul qilindi`, 'sdShipments')}
      ${kpi('Kechikish va muammo', k.delayed_operations, k.delayed_operations ? 'aralashuv kerak' : 'hammasi me\'yorda', 'sdDelayed', k.delayed_operations > 0)}
    </div>`;

    const delayed = dash.delayed.length ? panel('Kechikish va muammolar', table(['Jo\'natma', 'Yo\'nalish', 'Turi', 'Sabab', 'Boshlangan', ''],
      dash.delayed.map((x) => `<tr class="click" onclick="SD.open('${x.shipment_id}','${x.kind === 'crossdock_overdue' ? 'crossdock' : 'overview'}')">
        <td class="sd-mono sd-b">${esc(x.shipment_no)}</td><td>${esc(x.city)}</td>
        <td>${x.kind === 'crossdock_overdue' ? '<span class="sd-st bad">Cross-docking maqsaddan oshdi</span>' : st(STATUS, x.kind)}</td>
        <td>${esc(x.reason || '—')}</td><td class="sd-n">${fmtTime(x.since)}</td><td class="num"><span class="sd-btn sm">Ochish</span></td></tr>`), ''),
      { id: 'sdDelayed', flush: true }) : '';

    const onRoute = panel('Yo\'ldagi transport', table(['Transport', 'Turi', 'Marshrut', 'Keyingi to\'xtash', '#Yuk', 'Chiqqan'],
      dash.vehicles_on_route.map((x) => `<tr class="click" onclick="SD.open('${x.shipment_id}','${x.kind === 'linehaul' ? 'overview' : 'delivery'}')">
        <td>${plate(x.vehicle)}<div class="sd-dim">${esc(x.vehicle?.driver?.full_name || '')}</div></td>
        <td>${x.kind === 'linehaul' ? 'Katta (line-haul)' : `Kichik · reys ${x.run_no}`}</td>
        <td>${esc(x.route)}<div class="sd-dim sd-mono">${esc(x.shipment_no)}</div></td>
        <td class="sd-b">${esc(x.next_stop || '—')}</td><td class="num">${n(x.qty)}</td><td class="sd-n">${fmtClock(x.since)}</td></tr>`),
      'Hozir yo\'lda transport yo\'q'), { id: 'sdOnRoute', flush: true, meta: `${dash.vehicles_on_route.length} ta` });

    const docks = panel('Cross-docking jarayonlari', docksTable(dash.crossdock), { id: 'sdDocks', flush: true, meta: settingsMeta() });

    const pending = panel('Kutilayotgan topshirishlar', table(['Topshirish', 'Transport', '#Miqdor', ''],
      dash.pending_transfers.map((x) => `<tr>
        <td><div class="sd-b">${x.kind === 'plant_loading' ? 'Zavodda yuklash' : `Cross-dock → reys ${x.run_no}`}</div>
          <div class="sd-dim">${esc(x.location || '')} · <span class="sd-mono">${esc(x.shipment_no)}</span></div></td>
        <td>${plate(x.vehicle)}</td><td class="num">${n(x.qty)}</td>
        <td class="num">${x.kind === 'plant_loading'
          ? `<button class="sd-btn sm primary" onclick="SD.quick('dispatch', ${js(x.shipment_id)})">Yuklandi</button>`
          : x.ready ? `<button class="sd-btn sm primary" onclick="SD.quick('load', ${js(x.shipment_id)}, ${js(x.run_id)})">Topshirildi</button>`
            : '<span class="sd-dim">hubda qabul kutilmoqda</span>'}</td></tr>`),
      'Kutilayotgan topshirish yo\'q'), { id: 'sdPending', flush: true });

    const progress = panel('Yetkazilmoqda', table(['Do\'kon', 'Transport', '#Miqdor', ''],
      dash.deliveries_in_progress.map((x) => `<tr>
        <td><div class="sd-b">${x.seq}. ${esc(x.shop)}</div><div class="sd-dim">${esc(x.city)} · <span class="sd-mono">${esc(x.shipment_no)}</span></div></td>
        <td>${plate(x.plate)}<div class="sd-dim">reys ${x.run_no}</div></td><td class="num">${n(x.qty)}</td>
        <td class="num">${x.run_status === 'out_for_delivery'
          ? `<button class="sd-btn sm primary" onclick="SD.deliver(${js(x.store_order_id)}, ${x.qty}, ${js(x.shop)})">Qabul qilindi</button>`
          : '<span class="sd-dim">transport chiqmagan</span>'}</td></tr>`),
      'Hozir transportda yetkazilayotgan buyurtma yo\'q'), { id: 'sdProgress', flush: true });

    const ships = panel('So\'nggi jo\'natmalar', shipmentsTable(dash.shipments.slice(0, 8)), { id: 'sdShipments', flush: true,
      actions: dash.shipments.length > 8 ? '<button class="sd-btn sm" onclick="SD.go(\'list\')">Barchasi</button>' : '' });

    return kpis + delayed + `<div class="sd-grid"><div>${onRoute}${docks}</div><div>${pending}${progress}</div></div>` + ships;
  }

  const settingsMeta = () => {
    const c = state.settings;
    return c ? `maqsad ${hm(c.crossdock_target_minutes)} · ogohlantirish ${hm(c.crossdock_warn_minutes)}` : 'maqsad: 1–3 soat';
  };

  /** Cross-docking sozlamasi: hamma ko'radi, faqat rahbar saqlay oladi (server tekshiradi). */
  function settingsForm() {
    const c = state.settings || { crossdock_target_minutes: 180, crossdock_warn_minutes: 120 };
    const director = currentRole() === 'director';
    openForm({
      title: 'Cross-docking sozlamalari', submit: director ? 'Saqlash' : 'Yopish',
      fields: [
        { type: 'info', html: `Maqsadli vaqt 1–3 soat (60–180 daqiqa). Ogohlantirish chegarasidan o'tgan jarayon sariq, maqsaddan oshgani qizil bo'ladi va dispetcherga xabar yuboriladi.
          Yangi qiymat keyingi kelishlardan boshlab qo'llanadi.${director ? '' : '<br><b>Faqat kompaniya rahbari o\'zgartira oladi.</b>'}` },
        { name: 'crossdock_target_minutes', label: 'Maqsadli vaqt (daqiqa)', type: 'number', min: 60, max: 180, value: c.crossdock_target_minutes, required: true },
        { name: 'crossdock_warn_minutes', label: 'Ogohlantirish chegarasi (daqiqa)', type: 'number', min: 15, value: c.crossdock_warn_minutes, required: true },
      ],
      onSubmit: async (v) => {
        if (!director) return;
        state.settings = await api('PUT', '/settings', v);
        toast('Sozlamalar saqlandi', 'success');
        reload();
      },
    });
  }

  function docksTable(list) {
    return table(['Jo\'natma / hub', 'Holat', '#Kutilgan', '#Qabul', '#Topshirildi', '#Qoldiq', 'Vaqt'],
      list.map((b) => `<tr class="click" onclick="SD.open('${b.shipment_id}','crossdock')">
        <td><div class="sd-b">${esc(b.city)}</div><div class="sd-dim">${esc(b.crossdock)} · <span class="sd-mono">${esc(b.shipment_no)}</span></div></td>
        <td>${st(SESSION_STATUS, b.status)}</td>
        <td class="num">${n(b.expected_qty)}</td><td class="num">${n(b.received_qty)}</td><td class="num">${n(b.transferred_qty)}</td><td class="num sd-b">${n(b.remaining_qty)}</td>
        <td style="min-width:120px"><span class="sd-n" style="${b.is_overdue ? 'color:var(--sd-bad);font-weight:700' : b.is_warning ? 'color:var(--sd-warn);font-weight:700' : ''}">${dur(b.elapsed_minutes)}</span>
          <span class="sd-dim"> / ${hm(b.target_minutes)}</span>
          <div class="sd-prog" style="margin-top:4px"><i style="width:${Math.min(100, (b.elapsed_minutes / b.target_minutes) * 100)}%;${b.is_overdue ? 'background:var(--sd-bad)' : b.is_warning ? 'background:var(--sd-warn)' : ''}"></i></div></td></tr>`),
      'Hozir cross-docking jarayoni yo\'q');
  }

  function shipmentsTable(list) {
    return table(['Raqam', 'Yo\'nalish va miqdor', 'Mahsulot', 'Katta transport', 'Yetkazildi', 'Holat'],
      list.map((s) => {
        const pct = s.total_qty ? Math.round((s.delivered_qty / s.total_qty) * 100) : 0;
        return `<tr class="click" onclick="SD.open('${s.id}')">
        <td><span class="sd-mono sd-b">${esc(s.shipment_no)}</span>${demoTag(s.notes)}<div class="sd-dim">${fmtTime(s.created_at)}</div></td>
        <td>${esc(s.origin_city)} → ${(s.destinations || []).map((d) => `${esc(d.city)} <span class="sd-n">${d.planned_qty}</span>`).join(' · ') || '—'}</td>
        <td>${esc(s.product_name)}<div class="sd-dim">${n(s.total_qty)} ${esc(s.unit)}</div></td>
        <td>${plate(s.vehicle)}</td>
        <td style="min-width:110px"><div class="sd-n" style="font-size:11.5px">${n(s.delivered_qty)} / ${n(s.total_qty)}</div>
          <div class="sd-prog" style="margin-top:4px"><i class="${pct === 100 ? 'ok' : ''}" style="width:${pct}%"></i></div></td>
        <td>${st(STATUS, s.status)}${s.has_overdue_crossdock ? '<div style="margin-top:4px"><span class="sd-st bad">Cross-dock kechikmoqda</span></div>' : ''}</td></tr>`;
      }),
      `Hali jo'natma yo'q. <div class="sd-actions" style="justify-content:center;margin-top:10px">
        <button class="sd-btn primary" onclick="SD.newShipment()">+ Yangi jo'natma</button>
        ${inTelegram() ? '' : '<button class="sd-btn" onclick="SD.createDemo()">375 qoplik demo jo\'natma</button>'}</div>`);
  }

  function shipmentsView(dash) { return panel('Jo\'natmalar', shipmentsTable(dash.shipments), { flush: true, meta: 'so\'nggi 20 ta' }); }

  function docksView(dash) {
    const over = dash.crossdock.filter((b) => b.is_overdue);
    const near = dash.crossdock.filter((b) => b.is_warning);
    return (over.length ? `<div class="sd-note bad">${over.length} ta cross-docking jarayoni maqsadli vaqtdan oshdi. Dispetcher aralashuvi kerak.</div>` : '')
      + (near.length ? `<div class="sd-note warn">${near.length} ta jarayon ogohlantirish chegarasidan o'tdi — maqsadli vaqt yaqinlashmoqda.</div>` : '')
      + panel('Faol cross-docking jarayonlari', docksTable(dash.crossdock), { flush: true, meta: `${settingsMeta()} · qatorni bosing — boshqaruv ochiladi`,
        actions: '<button class="sd-btn sm" onclick="SD.settings()">Sozlamalar</button>' })
      + panel('Cross-dockka yaqinlashayotgan transport', table(['Transport', 'Marshrut', 'Keyingi hub', '#Yuk'],
        dash.vehicles_on_route.filter((x) => x.kind === 'linehaul').map((x) => `<tr class="click" onclick="SD.open('${x.shipment_id}','crossdock')">
          <td>${plate(x.vehicle)}</td><td>${esc(x.route)}</td><td class="sd-b">${esc(x.next_stop)}</td><td class="num">${n(x.qty)}</td></tr>`),
        'Yo\'lda katta transport yo\'q'), { flush: true });
  }

  // ── 2–5. Jo'natma ───────────────────────────────────────────
  async function detailView(useCache) {
    const d = useCache && state.cache?.shipment?.id === state.view.id ? state.cache : await api('GET', `/shipments/${state.view.id}`);
    state.cache = d;
    const s = d.shipment;
    const unit = s.product?.unit || 'qop';
    const route = [s.origin?.city, ...liveDests(d).map((x) => x.city)].join(' → ');
    const anyHeld = ['delayed', 'exception'].includes(s.status) || d.destinations.some((x) => ['delayed', 'exception'].includes(x.status));
    const active = !['delivered', 'cancelled'].includes(s.status);
    const tab = (t, label) => `<button class="sd-tab${state.view.tab === t ? ' on' : ''}" onclick="SD.tab('${t}')">${label}</button>`;
    const views = { overview: overviewTab, crossdock: crossdockTab, delivery: deliveryTab, timeline: timelineTab };

    return `<div style="margin-bottom:8px"><button class="sd-btn link" onclick="SD.go('dash')">← Smart Distribution</button></div>
      <div class="sd-head"><div>
          <h2>${esc(s.shipment_no)} · ${esc(s.product?.name)} ${st(STATUS, s.status)}${demoTag(s.notes)}</h2>
          <div class="sd-sub">${esc(route)} · ${n(s.total_qty)} ${esc(unit)} · ${n(s.total_weight_kg)} kg · yaratildi ${fmtTime(s.created_at)}</div></div>
        <span class="sd-spacer"></span>
        <div class="sd-actions">
          <button class="sd-btn" onclick="SD.reload()">Yangilash</button>
          ${active ? `<button class="sd-btn warn" onclick="SD.statusAction('delayed')">Kechikish</button>
            <button class="sd-btn danger" onclick="SD.statusAction('exception')">Muammo</button>
            ${anyHeld ? '<button class="sd-btn" onclick="SD.statusAction(\'resume\')">Davom ettirish</button>' : ''}
            <button class="sd-btn danger" onclick="SD.statusAction('cancelled')">Bekor qilish</button>` : ''}
        </div></div>
      ${s.status_reason ? `<div class="sd-note ${s.status === 'exception' ? 'bad' : 'warn'}">Sabab: ${esc(s.status_reason)}</div>` : ''}
      ${nextStep(d)}
      <nav class="sd-tabs">${tab('overview', 'Pasport')}${tab('crossdock', 'Cross-docking')}${tab('delivery', 'Mahalliy yetkazish')}${tab('timeline', 'Timeline')}</nav>
      ${(views[state.view.tab] || overviewTab)(d, unit)}`;
  }

  /** Keyingi operatsion qadam: dispetcher nima qilishi kerakligini bitta qatorda ko'rsatadi. */
  function nextStep(d) {
    const s = d.shipment;
    const box = (text, btn = '') => `<div class="sd-panel" style="margin-bottom:14px"><div class="sd-ph" style="border:none">
      <span class="sd-dim" style="text-transform:uppercase;font-weight:700;letter-spacing:.45px;font-size:10.5px">Keyingi qadam</span>
      <span style="flex:1;font-size:13px">${text}</span>${btn}</div></div>`;
    if (s.status === 'cancelled') return '';
    if (s.status === 'delivered') return box('Jo\'natma yakunlandi: barcha do\'konlar qabulni tasdiqlagan.');
    if (s.status === 'created') {
      if (!d.allocation.is_balanced) return box('Manzillar va do\'kon buyurtmalari umumiy miqdorga teng bo\'lishi kerak.', '<button class="sd-btn primary" onclick="SD.tab(\'delivery\')">Buyurtmalarni moslash</button>');
      if (!s.vehicle) return box('Katta transportni biriktiring.', '<button class="sd-btn primary" onclick="SD.assignLinehaul()">Transport tanlash</button>');
      return box('Reja tayyor: transport biriktirilgan, miqdorlar mos.', '<button class="sd-btn primary" onclick="SD.plan()">Rejani tasdiqlash</button>');
    }
    if (!s.dispatched_at) return box(`${esc(s.origin?.name)}: ${n(s.total_qty)} birlikni ${esc(s.vehicle?.plate_number)} ga yuklashni tasdiqlang.`, '<button class="sd-btn primary" onclick="SD.dispatch()">Zavodda yuklandi</button>');
    if (!s.departed_at) return box(`${esc(s.vehicle?.plate_number)} yuklangan, yo'lga chiqishi kutilmoqda.`, '<button class="sd-btn primary" onclick="SD.depart()">Yo\'lga chiqdi</button>');
    for (const x of d.destinations) {
      if (x.status === 'cancelled' || x.status === 'delivered') continue;
      const sess = x.session;
      if (!sess) return box(`${esc(s.vehicle?.plate_number)} ${esc(x.city)} cross-dockiga yo'lda (${n(x.planned_qty)} birlik).`, `<button class="sd-btn primary" onclick="SD.arrive('${x.id}')">${esc(x.city)}: keldi</button>`);
      if (sess.status === 'arrived') return box(`${esc(x.city)}: transport keldi, tushirishni boshlang.`, `<button class="sd-btn primary" onclick="SD.unloading('${x.id}')">Tushirishni boshlash</button>`);
      if (sess.status === 'unloading') return box(`${esc(x.city)}: tushirilgan yukni sanab, qabulni tasdiqlang.`, `<button class="sd-btn primary" onclick="SD.verify('${x.id}', ${sess.expected_qty})">Qabulni tekshirish</button>`);
      const pend = x.store_orders.filter((o) => o.status === 'pending');
      if (pend.length) return box(`${esc(x.city)}: ${pend.length} ta do'kon buyurtmasi kichik transportga biriktirilmagan.`, `<button class="sd-btn primary" onclick="SD.newRun('${x.id}')">Reys yaratish</button>`);
      const toLoad = x.runs.find((r) => r.status === 'planned');
      if (toLoad) return box(`${esc(x.city)}: ${esc(toLoad.vehicle?.plate_number)} ga ${n(toLoad.planned_qty)} birlik topshirilishi kerak.`, `<button class="sd-btn primary" onclick="SD.loadRun('${toLoad.id}', ${toLoad.planned_qty}, ${js(toLoad.vehicle?.plate_number)})">Topshirildi</button>`);
      const toGo = x.runs.find((r) => r.status === 'loaded');
      if (toGo) return box(`${esc(x.city)}: ${esc(toGo.vehicle?.plate_number)} yuklandi, yo'lga chiqishi kerak.`, `<button class="sd-btn primary" onclick="SD.runDepart('${toGo.id}')">Yo'lga chiqdi</button>`);
    }
    const open = d.destinations.flatMap((x) => x.store_orders).filter((o) => o.status === 'loaded').length;
    if (open) return box(`${open} ta do'kon qabulni tasdiqlashi kutilmoqda.`, '<button class="sd-btn primary" onclick="SD.tab(\'delivery\')">Mahalliy yetkazish</button>');
    return '';
  }

  /** Yuk balansi: har bir birlik hozir qayerda ekanini hisoblaydi (server ma'lumotidan). */
  function balance(d) {
    const s = d.shipment;
    const total = s.total_qty;
    const b = { delivered: 0, vehicle: 0, dock: 0, linehaul: 0, plant: 0, loss: 0 };
    for (const x of d.destinations) {
      if (x.status === 'cancelled') continue;
      b.delivered += sum(x.store_orders, (o) => o.delivered_qty);
      for (const r of x.runs) {
        const runDelivered = sum(x.store_orders.filter((o) => o.delivery_run_id === r.id), (o) => o.delivered_qty);
        if (['loaded', 'out_for_delivery'].includes(r.status)) b.vehicle += (r.loaded_qty || 0) - runDelivered;
        if (r.status === 'completed') b.loss += Math.max(0, (r.loaded_qty || 0) - runDelivered);
      }
      const sess = x.session;
      if (sess) {
        b.dock += Math.max(0, (sess.received_qty ?? sess.expected_qty) - sess.transferred_qty);
        b.loss += (sess.damaged_qty || 0) + (sess.missing_qty || 0);
      } else if (s.dispatched_at) b.linehaul += x.planned_qty;
    }
    if (!s.dispatched_at) b.plant = total;
    const other = total - Object.values(b).reduce((a, v) => a + v, 0);
    return { total, ...b, other: Math.max(0, other), remaining: total - b.delivered };
  }

  function overviewTab(d, unit) {
    const s = d.shipment;
    const dests = liveDests(d);
    const runs = dests.flatMap((x) => x.runs.filter((r) => r.status !== 'cancelled'));
    const shops = dests.flatMap((x) => x.store_orders.filter((o) => o.status !== 'cancelled'));
    const bal = balance(d);

    // Marshrut sxemasi
    const nextIdx = dests.findIndex((x) => !x.session);
    let route = `<div class="sd-node done"><div class="dot"></div><div class="t">${esc(s.origin?.city)}</div>
      <div class="s">${esc(s.origin?.name)}</div><div class="q">${n(s.total_qty)}</div>
      <div class="s">${s.dispatched_at ? `yuklandi ${fmtClock(s.dispatched_at)}` : 'yuklanmagan'}</div></div>`;
    dests.forEach((x, i) => {
      const reached = Boolean(x.session);
      const moving = s.departed_at && i === nextIdx;
      const passed = reached || (s.departed_at && i < nextIdx);
      route += `<div class="sd-seg ${passed ? 'done' : moving ? 'active' : ''}">${moving ? TRUCK : ''}${i === 0 ? `<span class="lbl">${esc(s.vehicle?.plate_number || '')}</span>` : ''}</div>
        <div class="sd-node ${reached ? 'done' : moving ? 'cur' : ''}"><div class="dot"></div>
          <div class="t">${esc(x.city)}</div><div class="s">${esc(x.crossdock?.name)}</div>
          <div class="q">${n(x.planned_qty)} <span class="sd-dim">${esc(unit)}</span></div>
          <div class="s">${x.store_orders.length} do'kon · ${x.runs.filter((r) => r.status !== 'cancelled').length} kichik transport</div>
          ${st(STATUS, x.status)}</div>`;
    });

    const passport = `<div class="sd-kv">
      <div><div class="k">1 · Qayerdan</div><div class="v">${esc(s.origin?.name)}<small>${esc(s.origin?.address || '')}</small></div></div>
      <div><div class="k">2 · Qayerga, qancha</div><div class="v">${dests.map((x) => `${esc(x.city)} — <b class="sd-n">${n(x.planned_qty)}</b>`).join('<br>')}</div></div>
      <div><div class="k">3 · Katta transport</div><div class="v">${plate(s.vehicle)}<small>${esc(s.vehicle?.driver?.full_name || '')}${s.vehicle ? ` · ${esc(s.vehicle.company_name || '')}` : ''}</small></div></div>
      <div><div class="k">4 · Cross-docking</div><div class="v">${dests.map((x) => esc(x.crossdock?.name)).join('<br>')}</div></div>
      <div><div class="k">5 · Kichik transport</div><div class="v">${runs.length ? runs.map((r) => plate(r.vehicle)).join(' ') : '<span class="sd-dim">hali biriktirilmagan</span>'}</div></div>
      <div><div class="k">6 · Do'konlar</div><div class="v">${shops.length} ta<small>${dests.map((x) => `${esc(x.city)}: ${x.store_orders.length}`).join(' · ')}</small></div></div>
      <div><div class="k">7 · Topshirildi / qoldiq</div><div class="v"><b class="sd-n">${n(bal.delivered)}</b> / <b class="sd-n">${n(bal.remaining)}</b> <small>do'konlarga topshirilgan / qolgan</small></div></div>
    </div>`;

    // Yuk balansi
    const parts = [
      ['delivered', 'Do\'konlarga topshirildi'], ['vehicle', 'Kichik transportda'], ['dock', 'Cross-dock omborida'],
      ['linehaul', 'Katta transportda'], ['plant', 'Zavodda (yuklanmagan)'], ['loss', 'Shikast / yetishmovchilik'], ['other', 'Hisobdan chiqqan (kamomad)'],
    ].filter(([k]) => bal[k] > 0 || k === 'delivered');
    const balancePanel = panel('Yuk balansi', `<div class="sd-total">
        <div>Jami<b>${n(bal.total)}</b></div><div>Topshirildi<b>${n(bal.delivered)}</b></div><div>Qoldiq<b>${n(bal.remaining)}</b></div></div>
      <div class="sd-stack">${parts.map(([k]) => `<i class="c-${k === 'other' ? 'short' : k}" style="width:${(bal[k] / bal.total) * 100}%"></i>`).join('')}</div>
      <div class="sd-legend">${parts.map(([k, l]) => `<div><i class="c-${k === 'other' ? 'short' : k}"></i>${l}<b>${n(bal[k])}</b></div>`).join('')}</div>`,
      { meta: esc(unit) });

    // Katta transport
    const v = s.vehicle;
    const loadPct = v ? Math.round((Number(s.total_weight_kg) / v.capacity_kg) * 100) : 0;
    const lhStatus = !v ? 'Biriktirilmagan' : !s.dispatched_at ? 'Zavodda yuklash kutilmoqda' : !s.departed_at ? 'Yuklandi, chiqish kutilmoqda'
      : nextIdx >= 0 ? `Yo'lda → ${dests[nextIdx].city}` : 'Barcha hublarga yetib keldi';
    const linehaul = panel('Katta transport (line-haul)', v ? `<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
        <span class="sd-plate" style="font-size:14px;padding:3px 9px">${esc(v.plate_number)}</span>
        <span class="sd-dim">${esc(v.model || '')} · ${esc(v.type || '')}</span></div>
      <div class="sd-nums">
        <div><div class="k">Holat</div><div style="font-size:12.5px;font-weight:600;margin-top:3px">${esc(lhStatus)}</div></div>
        <div><div class="k">Yuk / sig'im</div><div class="v">${loadPct}%</div><div class="sd-dim">${n(s.total_weight_kg)} / ${n(v.capacity_kg)} kg</div></div>
        <div><div class="k">Yuklangan</div><div class="v">${n(s.loaded_qty)}</div><div class="sd-dim">${fmtTime(s.dispatched_at)}</div></div>
        <div><div class="k">Chiqdi</div><div class="v">${fmtClock(s.departed_at)}</div></div></div>
      <div style="margin-top:10px;font-size:12.5px">Haydovchi: <b>${esc(v.driver?.full_name || '—')}</b> <span class="sd-dim">${esc(v.driver?.phone || '')}</span><br>
        Tashuvchi: <b>${esc(v.company_name || '')}</b></div>
      <div class="sd-actions" style="margin-top:12px">
        ${['created', 'planned'].includes(s.status) ? '<button class="sd-btn" onclick="SD.assignLinehaul()">Almashtirish</button>' : ''}</div>`
      : `${empty('Katta transport biriktirilmagan')}<div class="sd-actions" style="justify-content:center"><button class="sd-btn primary" onclick="SD.assignLinehaul()">Transport tanlash</button></div>`);

    // Yo'nalishlar bo'yicha taqsimot
    const a = d.allocation;
    const allocRows = a.destinations.map((x) => {
      const dd = d.destinations.find((y) => y.id === x.destination_id) || {};
      const delivered = sum(dd.store_orders || [], (o) => o.delivered_qty);
      return `<tr><td><div class="sd-b">${dd.seq}. ${esc(x.city)}</div><div class="sd-dim">${esc(dd.crossdock?.name || '')}</div></td>
        <td class="num">${n(x.planned_qty)}</td>
        <td class="num">${n(x.store_allocated_qty)}${x.is_balanced ? '' : ' <span class="sd-st warn">mos emas</span>'}</td>
        <td class="num">${(dd.runs || []).filter((r) => r.status !== 'cancelled').length}</td>
        <td class="num">${n(delivered)}</td><td>${st(STATUS, dd.status)}</td>
        <td class="num">${s.status === 'created' ? `<button class="sd-btn sm" onclick="SD.editStoreOrders('${x.destination_id}')">Do'konlar</button>` : ''}</td></tr>`;
    });
    const alloc = panel('Yo\'nalishlar bo\'yicha taqsimot', table(['Yo\'nalish', '#Reja', '#Do\'konlarga', '#Transport', '#Yetkazildi', 'Holat', ''], allocRows, 'Yo\'nalish kiritilmagan')
      + (s.status === 'created' ? `<div class="sd-pb">${a.warnings.map((w) => `<div class="sd-note warn">${esc(w)}</div>`).join('') || '<div class="sd-note ok">Barcha miqdorlar umumiy yukka teng.</div>'}</div>` : ''),
      { flush: true, meta: `ajratilgan ${n(a.allocated_qty)} / ${n(a.total_qty)}`,
        actions: s.status === 'created' ? '<button class="sd-btn sm" onclick="SD.editDestinations()">Manzillarni tahrirlash</button>' : '' });

    return panel('Yuk yo\'nalishi', `<div class="sd-route">${route}</div>`, { flush: true, meta: `${n(s.total_qty)} ${esc(unit)} · ${esc(s.product?.name)}` })
      + `<div class="sd-grid"><div>${panel('Jo\'natma pasporti', passport, { flush: true })}${alloc}</div><div>${balancePanel}${linehaul}</div></div>`;
  }

  function crossdockTab(d, unit) {
    const s = d.shipment;
    return liveDests(d).map((x) => {
      const sess = x.session;
      const eff = x.status === 'delayed' ? x.previous_status : x.status;
      const runs = x.runs.filter((r) => r.status !== 'cancelled');
      const reloading = sum(runs.filter((r) => r.status === 'planned'), (r) => r.planned_qty);
      const pend = x.store_orders.filter((o) => o.status === 'pending');
      const done = Boolean(sess?.completed_at);
      const elapsed = sess ? (done ? minsBetween(sess.arrived_at, sess.completed_at) : sess.elapsed_minutes) : 0;
      const late = sess && !done && sess.is_overdue;

      const arrival = !sess
        ? `<div class="sd-note">${s.departed_at ? `Katta transport ${plate(s.vehicle)} yo'lda — ${esc(x.city)} hubiga ${n(x.planned_qty)} birlik olib kelmoqda.`
          : s.dispatched_at ? 'Transport zavodda yuklangan, yo\'lga chiqmagan.' : 'Transport hali zavoddan jo\'natilmagan.'}</div>`
        : `<div class="sd-kv" style="border:none;margin:-4px -16px 8px">
            <div><div class="k">Katta transport</div><div class="v">${plate(s.vehicle)}<small>keldi ${fmtTime(sess.arrived_at)}</small></div></div>
            <div><div class="k">Tushirish</div><div class="v">${sess.unloading_at ? fmtClock(sess.unloading_at) : '—'}<small>${sess.verified_at ? `qabul tasdiqlandi ${fmtClock(sess.verified_at)}` : 'qabul tasdiqlanmagan'}</small></div></div>
            <div><div class="k">Yuk holati</div><div class="v">${sess.condition ? esc(CONDITION[sess.condition]) : '—'}<small>${esc(sess.condition_note || '')}</small></div></div></div>`;

      const nums = sess ? `<div class="sd-nums" style="margin-bottom:12px">
          <div><div class="k">Kutilgan</div><div class="v">${n(sess.expected_qty)}</div></div>
          <div><div class="k">Qabul (sifatli)</div><div class="v">${n(sess.received_qty)}</div></div>
          <div><div class="k">Shikast</div><div class="v" style="${sess.damaged_qty ? 'color:var(--sd-bad)' : ''}">${n(sess.damaged_qty)}</div></div>
          <div><div class="k">Yetishmadi</div><div class="v" style="${sess.missing_qty ? 'color:var(--sd-bad)' : ''}">${n(sess.missing_qty)}</div></div>
          <div><div class="k">Qayta yuklashda</div><div class="v">${n(reloading)}</div></div>
          <div><div class="k">Topshirildi</div><div class="v">${n(sess.transferred_qty)}</div></div>
          <div><div class="k">Hubda qoldiq</div><div class="v">${n(sess.remaining_qty)}</div></div></div>` : '';

      const runRows = runs.map((r) => `<tr>
        <td class="sd-n">${r.run_no}</td><td>${plate(r.vehicle)}<div class="sd-dim">${n(r.vehicle?.capacity_kg)} kg</div></td>
        <td>${esc(r.vehicle?.driver?.full_name || '—')}<div class="sd-dim">${esc(r.vehicle?.company_name || '')}</div></td>
        <td class="num">${x.store_orders.filter((o) => o.delivery_run_id === r.id).length}</td>
        <td class="num">${n(r.planned_qty)}</td><td class="num">${n(r.loaded_qty)}</td><td>${st(RUN_STATUS, r.status)}</td>
        <td class="num"><div class="sd-actions" style="justify-content:flex-end">
          ${r.status === 'planned' && sess?.verified_at ? `<button class="sd-btn sm primary" onclick="SD.loadRun('${r.id}', ${r.planned_qty}, ${js(r.vehicle?.plate_number)})">Topshirildi</button>` : ''}
          ${r.status === 'loaded' ? `<button class="sd-btn sm primary" onclick="SD.runDepart('${r.id}')">Yo'lga chiqdi</button>` : ''}
          ${['planned', 'loaded'].includes(r.status) ? `<button class="sd-btn sm" onclick="SD.labels('${r.id}')" title="Haydovchi yuk olishda skanerlaydi">QR yorliqlar</button>` : ''}
          ${r.status === 'planned' ? `<button class="sd-btn sm danger" onclick="SD.cancelRun('${r.id}')">Bekor</button>` : ''}</div></td></tr>`);

      const actions = `<div class="sd-actions">
        ${eff === 'in_transit' && !sess ? `<button class="sd-btn primary" onclick="SD.arrive('${x.id}')">Transport keldi</button>` : ''}
        ${sess && sess.status === 'arrived' && x.status !== 'exception' ? `<button class="sd-btn primary" onclick="SD.unloading('${x.id}')">Tushirishni boshlash</button>` : ''}
        ${sess && sess.status === 'unloading' && x.status !== 'exception' ? `<button class="sd-btn primary" onclick="SD.verify('${x.id}', ${sess.expected_qty})">Qabulni tekshirish</button>` : ''}
        ${pend.length && ['planned', 'dispatched', 'in_transit', 'arrived_at_crossdock', 'unloading'].includes(eff) ? `<button class="sd-btn" onclick="SD.newRun('${x.id}')">+ Kichik transport</button>` : ''}
        ${sess && !done && state.settings?.demo_tools && isDemo(s.notes) ? '<button class="sd-btn" title="Faqat demo: taymerni oldinga suradi" onclick="SD.shiftTime()">Simulyatsiya: vaqtni surish</button>' : ''}</div>`;

      return panel(`${x.seq}. ${esc(x.city)} · ${esc(x.crossdock?.name)}`, `
        <div class="sd-grid" style="gap:18px"><div>
          ${arrival}${nums}
          ${sess && !done && !late && elapsed > warnOf(sess) ? `<div class="sd-note warn">Ogohlantirish: cross-docking ${dur(elapsed)} davom etmoqda, maqsadgacha ${dur(sess.target_minutes - elapsed)} qoldi.</div>` : ''}
          ${late ? `<div class="sd-note bad">Cross-docking ${dur(elapsed)} davom etmoqda — ${Math.round(sess.target_minutes / 60)} soatlik maqsaddan oshdi. Sababini aniqlang va kichik transportlarni tezlashtiring.</div>` : ''}
          ${pend.length && sess ? `<div class="sd-note warn">${pend.length} ta do'kon buyurtmasi (${n(sum(pend, (o) => o.qty))} birlik) hali kichik transportga biriktirilmagan.</div>` : ''}
        </div><div>
          <div class="k sd-dim" style="text-transform:uppercase;font-weight:700;letter-spacing:.45px;font-size:10.5px;margin-bottom:8px">Jarayon vaqti</div>
          ${sess ? timer(elapsed, sess.target_minutes, done, warnOf(sess)) : `<div class="sd-dim">Taymer transport kelganda boshlanadi. ${settingsMeta()}.</div>`}
          <div style="margin-top:12px">${actions}</div>
        </div></div>
        <div style="margin:14px -16px -14px;border-top:1px solid var(--sd-line2)">
          ${table(['Reys', 'Kichik transport', 'Haydovchi', '#Do\'kon', '#Ajratilgan', '#Yuklangan', 'Holat', ''], runRows, 'Kichik transport reyslari hali yaratilmagan')}</div>`,
        { meta: sess ? st(SESSION_STATUS, sess.status) : st(STATUS, x.status) });
    }).join('') || empty('Yo\'nalish yo\'q');
  }

  function deliveryTab(d, unit) {
    const s = d.shipment;
    return liveDests(d).map((x) => {
      const runs = x.runs.filter((r) => r.status !== 'cancelled');
      const loose = x.store_orders.filter((o) => !o.delivery_run_id || !runs.some((r) => r.id === o.delivery_run_id));
      const stopRow = (o, run) => {
        const isDone = ['delivered', 'partial', 'failed'].includes(o.status);
        return `<li class="${isDone ? 'done' : ''}"><span class="no">${o.run_seq || '·'}</span>
          <div><div class="nm">${esc(o.shop?.name)}</div><div class="sd-dim">${esc(o.shop?.address || '')} · ${esc(o.shop?.contact_name || '')} ${esc(o.shop?.contact_phone || '')}</div>
            ${o.received_by_name ? `<div class="sd-dim">Qabul qildi: <b>${esc(o.received_by_name)}</b> · ${fmtTime(o.delivered_at)}</div>` : ''}
            ${o.note ? `<div class="sd-dim">Izoh: ${esc(o.note)}</div>` : ''}</div>
          <div class="rt"><div class="sd-n sd-b">${n(o.delivered_qty)} / ${n(o.qty)}</div><div style="margin-top:4px">${st(ORDER_STATUS, o.status)}</div>
            <div class="sd-actions" style="justify-content:flex-end;margin-top:6px">
            ${o.status === 'loaded' && run?.status === 'out_for_delivery' ? `<button class="sd-btn sm primary" onclick="SD.deliver('${o.id}', ${o.qty}, ${js(o.shop?.name)})">Qabulni tasdiqlash</button>` : ''}
            ${['pending', 'assigned'].includes(o.status) && s.status !== 'created' ? `<button class="sd-btn sm" onclick="SD.adjustOrder('${o.id}', ${o.qty})">Miqdorni kamaytirish</button>` : ''}</div></div></li>`;
      };
      const runPanels = runs.map((r) => {
        const orders = x.store_orders.filter((o) => o.delivery_run_id === r.id).sort((a, b) => (a.run_seq || 0) - (b.run_seq || 0));
        const delivered = sum(orders, (o) => o.delivered_qty);
        const pct = r.planned_qty ? Math.round((delivered / r.planned_qty) * 100) : 0;
        return `<section class="sd-panel"><div class="sd-ph">${plate(r.vehicle)}
          <h3>${esc(r.vehicle?.driver?.full_name || 'haydovchisiz')} <span class="sd-dim" style="font-weight:500">${esc(r.vehicle?.driver?.phone || '')} · reys ${r.run_no}</span></h3>
          <span class="sd-n sd-dim">${n(delivered)}/${n(r.planned_qty)}</span>
          <div class="sd-prog" style="width:80px"><i class="${pct === 100 ? 'ok' : ''}" style="width:${pct}%"></i></div>${st(RUN_STATUS, r.status)}
          ${r.status === 'loaded' ? `<button class="sd-btn sm primary" onclick="SD.runDepart('${r.id}')">Yo'lga chiqdi</button>` : ''}</div>
          <ul class="sd-stops">${orders.map((o) => stopRow(o, r)).join('')}</ul></section>`;
      }).join('');
      const loosePanel = loose.length ? panel(runs.length ? 'Reysga biriktirilmagan buyurtmalar' : 'Do\'kon buyurtmalari', `<ul class="sd-stops">${loose.map((o) => stopRow(o, null)).join('')}</ul>`,
        { flush: true, meta: `${n(sum(loose, (o) => o.qty))} ${esc(unit)}`,
          actions: s.status === 'created' ? `<button class="sd-btn sm" onclick="SD.editStoreOrders('${x.id}')">Tahrirlash</button>`
            : loose.some((o) => o.status === 'pending') ? `<button class="sd-btn sm primary" onclick="SD.newRun('${x.id}')">Reys yaratish</button>` : '' })
        : (!x.store_orders.length ? panel('Do\'kon buyurtmalari', empty('Buyurtmalar kiritilmagan'), { actions: s.status === 'created' ? `<button class="sd-btn sm primary" onclick="SD.editStoreOrders('${x.id}')">Kiritish</button>` : '' }) : '');
      const delivered = sum(x.store_orders, (o) => o.delivered_qty);
      return `<div class="sd-head" style="margin:6px 0 10px"><div><h2 style="font-size:15px">${x.seq}. ${esc(x.city)}</h2>
          <div class="sd-sub">${runs.length} ta kichik transport · ${x.store_orders.length} ta do'kon · topshirildi ${n(delivered)} / ${n(x.planned_qty)} ${esc(unit)}</div></div>
          <span class="sd-spacer"></span>${st(STATUS, x.status)}</div>${runPanels}${loosePanel}`;
    }).join('') || empty('Yo\'nalish yo\'q');
  }

  function timelineTab(d, unit) {
    const s = d.shipment;
    const evFor = (destId, to) => d.events.find((e) => e.entity === 'destination' && e.destination_id === destId && e.to_status === to)?.created_at;
    const dests = liveDests(d);
    const matrix = dests.map((x) => {
      const t = {
        created: s.created_at,
        planned: evFor(x.id, 'planned'),
        dispatched: evFor(x.id, 'dispatched') || s.dispatched_at,
        arrived: x.session?.arrived_at,
        crossdock: x.session?.unloading_at,
        transferred: evFor(x.id, 'transferred') || x.session?.completed_at,
        delivered: x.delivered_at || evFor(x.id, 'delivered'),
      };
      const firstOpen = MILESTONES.findIndex(([k]) => !t[k]);
      return `<tr><td><div class="sd-b">${x.seq}. ${esc(x.city)}</div><div class="sd-dim">${n(x.planned_qty)} ${esc(unit)}</div></td>
        ${MILESTONES.map(([k], i) => `<td><span class="sd-mark ${t[k] ? 'done' : i === firstOpen && s.status !== 'cancelled' ? 'cur' : ''}">${t[k] ? fmtTime(t[k]) : '—'}</span></td>`).join('')}</tr>`;
    });

    const label = (e) => STATUS[e]?.[0] || RUN_STATUS[e]?.[0] || ORDER_STATUS[e]?.[0] || e;
    const destCity = (id) => d.destinations.find((x) => x.id === id)?.city;
    const log = [
      ...d.events.map((e) => ({ t: e.created_at, kind: ['exception', 'cancelled', 'failed'].includes(e.to_status) ? 'bad' : e.to_status === 'delayed' ? 'warn' : e.to_status === 'delivered' ? 'ok' : '',
        html: `${esc(ENTITY[e.entity] || e.entity)}${e.destination_id ? ` · ${esc(destCity(e.destination_id))}` : ''}: ${e.from_status ? `${esc(label(e.from_status))} → ` : ''}<b>${esc(label(e.to_status))}</b>${e.reason ? ` · ${esc(e.reason)}` : ''}` })),
      ...d.transfers.map((x) => ({ t: x.confirmed_at, kind: 'tr',
        html: `<b>${esc(TRANSFER_KIND[x.kind] || x.kind)}</b> · ${n(x.qty)} ${esc(unit)} · ${esc(x.from_party || '')} → ${esc(x.to_party || '')}` })),
    ].sort((a, b) => new Date(a.t) - new Date(b.t));

    const handovers = table(['Vaqt', 'Topshirish', 'Kimdan → kimga', '#Miqdor', 'Farq', 'Tasdiqladi'],
      d.transfers.map((x) => `<tr><td class="sd-n">${fmtTime(x.confirmed_at)}</td><td>${esc(TRANSFER_KIND[x.kind] || x.kind)}</td>
        <td>${esc(x.from_party || '')} → ${esc(x.to_party || '')}</td><td class="num">${n(x.qty)}</td>
        <td>${x.data?.damaged_qty ? `<span class="sd-st bad">shikast ${x.data.damaged_qty}</span> ` : ''}${x.data?.missing_qty ? `<span class="sd-st bad">yo'q ${x.data.missing_qty}</span>` : ''}${x.note ? `<span class="sd-dim">${esc(x.note)}</span>` : ''}</td>
        <td>${esc(x.confirmed_by_name || x.confirmed_role || '')}</td></tr>`), 'Hali topshirish qayd etilmagan');

    return panel('Bosqichlar', table(['Yo\'nalish', ...MILESTONES.map(([, l]) => l)], matrix, 'Yo\'nalish yo\'q').replace('sd-table', 'sd-table sd-matrix'), { flush: true })
      + panel('Topshirish-qabul dalolatlari', handovers, { flush: true, meta: `${d.transfers.length} ta · o'zgartirib bo'lmaydi` })
      + `<div class="sd-grid even"><div>${panel('Xronologiya', `<ul class="sd-log">${log.map((x) => `<li><span class="t">${fmtTime(x.t)}</span><span class="d ${x.kind}"></span><span>${x.html}</span></li>`).join('')}</ul>`,
          { flush: true, meta: '● holat · ■ topshirish' })}</div>
        <div>${panel('Audit log', '<div id="sdAudit">' + empty('Kim, qachon, qaysi amalni bajargani — o\'zgartirib bo\'lmaydigan yozuvlar.') + '</div>',
            { flush: true, actions: '<button class="sd-btn sm" onclick="SD.audit()">Yuklash</button>' })}</div></div>`;
  }

  // ── Ishlab chiqaruvchi amallari ─────────────────────────────
  const sid = () => state.view.id;
  const dest = (id) => state.cache.destinations.find((x) => x.id === id);

  async function newShipment() {
    if (!(await loadMaster(MASTER_FORM_TTL))) return;
    const m = state.master;
    if (!m) return;
    const plants = m.locations.filter((l) => l.type === 'plant');
    const docks = m.locations.filter((l) => l.type === 'cross_dock');
    openForm({
      title: 'Yangi jo\'natma', submit: 'Yaratish',
      fields: [
        { name: 'product_id', label: 'Mahsulot', type: 'select', options: m.products.map((p) => ({ value: p.id, label: `${p.name} (${p.unit}, ${Number(p.unit_weight_kg)} kg)` })) },
        { name: 'origin_location_id', label: 'Jo\'natish joyi', type: 'select', options: plants.map((l) => ({ value: l.id, label: `${l.name} — ${l.city}` })) },
        { name: 'total_qty', label: 'Umumiy miqdor', type: 'number', min: 1, required: true },
        { type: 'info', html: 'Yakuniy manzillar: cross-docking nuqtasi, miqdor va marshrutdagi tartib. Bo\'sh qoldirilgan manzil hisobga olinmaydi. Yig\'indi umumiy miqdorga teng bo\'lishi kerak — server tekshiradi.' },
        ...docks.slice(0, 5).flatMap((dk, i) => [
          { name: `qty_${i}`, label: `${dk.city} (${dk.name}) — miqdor`, type: 'number', min: 0 },
          { name: `seq_${i}`, label: `${dk.city} — marshrutdagi tartib`, type: 'number', min: 1, value: i + 1 },
        ]),
      ],
      onSubmit: async (v) => {
        const destinations = docks.slice(0, 5).map((dk, i) => ({ city: dk.city, crossdock_location_id: dk.id, planned_qty: v[`qty_${i}`], seq: v[`seq_${i}`] }))
          .filter((x) => x.planned_qty > 0).sort((a, b) => a.seq - b.seq).map(({ seq, ...rest }) => rest);
        const res = await api('POST', '/shipments', { product_id: v.product_id, origin_location_id: v.origin_location_id, total_qty: v.total_qty, destinations });
        toast(`${res.shipment.shipment_no} yaratildi`, 'success');
        (res.allocation.warnings || []).slice(0, 3).forEach((w) => toast(w, 'warn'));
        state.view = { mode: 'detail', id: res.shipment.id, tab: 'overview' };
        reload();
      },
    });
  }

  /** Demo: 375 qoplik jo'natmani API orqali (oddiy foydalanuvchi bosadigan amallar bilan) tayyorlaydi. */
  async function createDemo() {
    if (state.demoRunning) return;
    if (!(await loadMaster(MASTER_FORM_TTL))) return;
    const m = state.master;
    if (!m) return;
    const loc = (type, pred) => m.locations.find((l) => l.type === type && pred(l));
    const veh = (p) => m.vehicles.find((v) => v.plate_number === p);
    const product = m.products.find((p) => /un/i.test(p.name)) || m.products[0];
    const plant = loc('plant', (l) => l.city === 'Navoiy');
    const missing = [];
    if (!product) missing.push('mahsulot');
    if (!plant) missing.push('Navoiy zavodi');
    DEMO_PLAN.destinations.forEach((dd) => {
      if (!loc('cross_dock', (l) => l.city === dd.city)) missing.push(`${dd.city} cross-dock`);
      dd.runs.forEach((r) => { if (!veh(r.plate)) missing.push(r.plate); r.shops.forEach(([nm]) => { if (!loc('shop', (l) => l.name === nm)) missing.push(nm); }); });
    });
    if (!veh(DEMO_PLAN.linehaul)) missing.push(DEMO_PLAN.linehaul);
    if (missing.length) { toast(`Demo ma'lumotlari topilmadi: ${missing.slice(0, 3).join(', ')}`, 'danger'); return; }

    // Oldingi faol demo jo'natmalar transportlarni band qiladi: demo vositalari yoqiq bo'lsa avval yopamiz
    const tools = Boolean(state.settings?.demo_tools);
    let activeDemos = [];
    if (tools) {
      try {
        activeDemos = (await api('GET', '/shipments')).filter((x) => isDemo(x.notes) && !['delivered', 'cancelled'].includes(x.status));
      } catch (e) { toast(e.message, 'danger'); return; }
    }

    openForm({
      title: 'Demo jo\'natmani tayyorlash', submit: 'Tayyorlash',
      fields: [{ type: 'info', html: `Test ma'lumotlari bilan quyidagilar yaratiladi (jo'natma <b>DEMO</b> deb belgilanadi):
        <ul style="margin:8px 0 0 16px;line-height:1.7">
          <li>${esc(plant.name)} → <b>375</b> qop ${esc(product.name)}</li>
          <li>Samarqand <b>150</b> (4 do'kon) va Qarshi <b>225</b> (4 do'kon)</li>
          <li>Katta transport <b>${DEMO_PLAN.linehaul}</b>, reja tasdiqlanadi</li>
          <li>4 ta kichik transport reysi: ${DEMO_PLAN.destinations.flatMap((x) => x.runs.map((r) => r.plate)).join(', ')}</li></ul>
        <div style="margin-top:8px">Keyingi bosqichlar (zavodda yuklash, cross-docking, do'konga topshirish) tugmalar orqali qo'lda bajariladi.</div>
        ${activeDemos.length ? `<div class="sd-note warn" style="margin-top:10px">${activeDemos.length} ta faol demo jo'natma (${activeDemos.map((x) => esc(x.shipment_no)).join(', ')}) avval yopiladi — ular transportlarni band qilib turibdi.</div>` : ''}` }],
      // Ikki marta bosilsa ham demo bir marta yaratiladi
      onSubmit: async () => {
        if (state.demoRunning) return;
        state.demoRunning = true;
        try { await runDemo(); } finally { state.demoRunning = false; }
      },
    });

    async function runDemo() {
        if (activeDemos.length) await api('POST', '/demo/close', { reason: 'Yangi demo boshlandi' });
        const created = await api('POST', '/shipments', {
          product_id: product.id, origin_location_id: plant.id, total_qty: 375, notes: DEMO_NOTE,
          destinations: DEMO_PLAN.destinations.map((x) => ({ city: x.city, crossdock_location_id: loc('cross_dock', (l) => l.city === x.city).id, planned_qty: x.qty })),
        });
        const id = created.shipment.id;
        try {
          await buildDemo(id);
        } catch (e) {
          // Yarim tayyor demo qolmasin: jo'natmani sababi bilan bekor qilamiz (audit'da qoladi)
          await api('POST', `/shipments/${id}/status`, { action: 'cancelled', reason: `Demo tayyorlanmadi: ${e.message}` }).catch(() => {});
          reload();
          throw new Error(`${e.message}. Demo jo'natma bekor qilindi. ${tools ? '«Faol demo jo\'natmalarni yopish» tugmasini bosing yoki' : 'Avvalgi demo jo\'natmani yakunlang yoki'} demo bazani qayta tiklang (docs/smart-distribution.md).`);
        }
        toast(`${created.shipment.shipment_no}: demo jo'natma tayyor`, 'success');
        state.view = { mode: 'detail', id, tab: 'overview' };
        reload();
    }

    async function buildDemo(id) {
        let detail = await api('GET', `/shipments/${id}`);
        for (const dd of DEMO_PLAN.destinations) {
          const target = detail.destinations.find((x) => x.city === dd.city);
          const orders = dd.runs.flatMap((r) => r.shops.map(([nm, qty]) => ({ shop_location_id: loc('shop', (l) => l.name === nm).id, qty })));
          await api('PUT', `/destinations/${target.id}/store-orders`, { orders });
        }
        await api('POST', `/shipments/${id}/linehaul`, { vehicle_id: veh(DEMO_PLAN.linehaul).id });
        await api('POST', `/shipments/${id}/plan`);
        detail = await api('GET', `/shipments/${id}`);
        for (const dd of DEMO_PLAN.destinations) {
          const target = detail.destinations.find((x) => x.city === dd.city);
          for (const r of dd.runs) {
            const ids = r.shops.map(([nm]) => target.store_orders.find((o) => o.shop?.name === nm).id);
            await api('POST', `/destinations/${target.id}/runs`, { vehicle_id: veh(r.plate).id, store_order_ids: ids });
          }
        }
    }
  }

  async function editDestinations() {
    if (!(await loadMaster(MASTER_FORM_TTL))) return;
    const docks = state.master.locations.filter((l) => l.type === 'cross_dock');
    const cur = state.cache.destinations;
    openForm({
      title: 'Yakuniy manzillar', submit: 'Saqlash',
      fields: [{ type: 'info', html: `Umumiy yuk: <b>${state.cache.shipment.total_qty}</b>. Bo'sh yoki 0 — manzil olib tashlanadi.` },
        ...docks.flatMap((dk, i) => {
          const c = cur.find((x) => x.crossdock_location_id === dk.id);
          return [{ name: `q${i}`, label: `${dk.city} (${dk.name}) — miqdor`, type: 'number', min: 0, value: c?.planned_qty ?? '' },
                  { name: `o${i}`, label: `${dk.city} — marshrutdagi tartib`, type: 'number', min: 1, value: c?.seq ?? i + 1 }];
        })],
      onSubmit: async (v) => {
        const destinations = docks.map((dk, i) => ({ city: dk.city, crossdock_location_id: dk.id, planned_qty: v[`q${i}`], seq: v[`o${i}`] }))
          .filter((x) => x.planned_qty > 0).sort((a, b) => a.seq - b.seq).map(({ seq, ...rest }) => rest);
        const res = await api('PUT', `/shipments/${sid()}/destinations`, { destinations });
        (res.allocation.warnings || []).slice(0, 2).forEach((w) => toast(w, 'warn'));
        reload();
      },
    });
  }

  async function editStoreOrders(destId) {
    if (!(await loadMaster(MASTER_FORM_TTL))) return;
    const x = dest(destId);
    const shops = state.master.locations.filter((l) => l.type === 'shop' && l.city === x.city);
    openForm({
      title: `${x.city}: do'kon buyurtmalari`, submit: 'Saqlash',
      fields: [{ type: 'info', html: `Yo'nalish miqdori: <b>${x.planned_qty}</b>. Yig'indi shunga teng bo'lishi kerak.` },
        ...shops.map((sh, i) => ({ name: `s${i}`, label: sh.name, type: 'number', min: 0,
          value: x.store_orders.find((o) => o.shop_location_id === sh.id)?.qty ?? '' }))],
      onSubmit: async (v) => {
        const orders = shops.map((sh, i) => ({ shop_location_id: sh.id, qty: v[`s${i}`] })).filter((o) => o.qty > 0);
        const res = await api('PUT', `/destinations/${destId}/store-orders`, { orders });
        (res.warnings || []).forEach((w) => toast(w, 'warn'));
        if (!res.warnings?.length) toast('Barcha miqdorlar mos', 'success');
        reload();
      },
    });
  }

  async function assignLinehaul() {
    if (!(await loadMaster(MASTER_FORM_TTL))) return;
    const kg = Number(state.cache.shipment.total_weight_kg);
    openForm({
      title: 'Katta transportni biriktirish', submit: 'Biriktirish',
      fields: [{ type: 'info', html: `Kerakli sig'im: <b>${n(kg)} kg</b>. Faqat tasdiqlangan transportlar (o'zingizniki yoki tasdiqlangan hamkorniki).` },
        { name: 'vehicle_id', label: 'Transport', type: 'select', options: vehicleOptions(kg) }],
      onSubmit: async (v) => { await api('POST', `/shipments/${sid()}/linehaul`, v); toast('Transport biriktirildi', 'success'); reload(); },
    });
  }

  async function plan() { if (await act(() => api('POST', `/shipments/${sid()}/plan`), 'Reja tasdiqlandi')) reload(); }

  function dispatch() {
    const s = state.cache.shipment;
    openForm({
      title: 'Zavodda yuklashni tasdiqlash', submit: 'Tasdiqlash',
      fields: [{ type: 'info', html: `${esc(s.origin?.name)} → ${esc(s.vehicle?.plate_number)}. Yuklangan miqdor umumiy miqdorga (<b>${s.total_qty}</b>) teng bo'lishi kerak.` },
        { name: 'loaded_qty', label: 'Yuklangan miqdor', type: 'number', min: 1, required: true, value: s.total_qty }],
      onSubmit: async (v, key) => { await api('POST', `/shipments/${sid()}/dispatch`, v, { idem: key }); toast('Yuklash tasdiqlandi', 'success'); reload(); },
    });
  }

  async function depart() { if (await act(() => api('POST', `/shipments/${sid()}/depart`), 'Transport yo\'lga chiqdi')) reload(); }

  function statusAction(action) {
    const titles = { delayed: 'Kechikishni qayd etish', exception: 'Muammoni qayd etish', cancelled: 'Jo\'natmani bekor qilish', resume: 'Davom ettirish' };
    const dests = state.cache.destinations.filter((x) => !['delivered', 'cancelled'].includes(x.status));
    openForm({
      title: titles[action], submit: 'Tasdiqlash', danger: action !== 'resume',
      fields: [
        { name: 'destination_id', label: 'Yo\'nalish', type: 'select', options: [{ value: '', label: 'Barcha faol yo\'nalishlar' }, ...dests.map((x) => ({ value: x.id, label: x.city }))] },
        ...(action === 'resume' ? [] : [{ name: 'reason', label: 'Sabab', type: 'textarea', required: true }]),
      ],
      onSubmit: async (v) => {
        await api('POST', `/shipments/${sid()}/status`, { action, reason: v.reason || null, destination_id: v.destination_id || null });
        toast('Holat yangilandi', 'success'); reload();
      },
    });
  }

  async function arrive(destId) {
    const cfg = state.settings || {};
    openForm({
      title: `${dest(destId).city}: transport keldi`, submit: 'Qayd etish',
      fields: [{ name: 'target_minutes', label: 'Maqsadli cross-docking vaqti (daqiqa)', type: 'number', min: 60, max: 180,
        value: cfg.crossdock_target_minutes ?? 180,
        hint: `Kompaniya sozlamasi: maqsad ${hm(cfg.crossdock_target_minutes ?? 180)}, ogohlantirish ${hm(cfg.crossdock_warn_minutes ?? 120)}. Ruxsat etilgan oraliq: 60–180 daqiqa.` }],
      onSubmit: async (v) => { await api('POST', `/destinations/${destId}/arrive`, v); toast('Kelish qayd etildi', 'success'); reload(); },
    });
  }

  async function unloading(destId) { if (await act(() => api('POST', `/destinations/${destId}/unloading`), 'Tushirish boshlandi')) reload(); }

  function verify(destId, expected) {
    openForm({
      title: `${dest(destId).city}: qabul qilingan yukni tekshirish`, submit: 'Tasdiqlash',
      fields: [{ type: 'info', html: `Kutilgan: <b>${expected}</b>. Sifatli + shikastlangan kutilgandan oshmasligi kerak; farq «yetishmadi» deb hisoblanadi.` },
        { name: 'received_qty', label: 'Sifatli qabul qilingan', type: 'number', min: 0, required: true, value: expected },
        { name: 'damaged_qty', label: 'Shikastlangan', type: 'number', min: 0, value: 0 },
        { name: 'condition', label: 'Yuk holati', type: 'select', options: Object.entries(CONDITION).map(([value, label]) => ({ value, label })) },
        { name: 'note', label: 'Izoh', type: 'textarea' }],
      onSubmit: async (v) => {
        const res = await api('POST', `/destinations/${destId}/verify`, v);
        toast('Qabul tasdiqlandi', 'success'); (res.warnings || []).forEach((w) => toast(w, 'warn')); reload();
      },
    });
  }

  async function newRun(destId) {
    if (!(await loadMaster(MASTER_FORM_TTL))) return;
    const x = dest(destId);
    const unitKg = Number(state.cache.shipment.product?.unit_weight_kg || 0);
    const pending = x.store_orders.filter((o) => o.status === 'pending');
    openForm({
      title: `${x.city}: kichik transport reysi`, submit: 'Reys yaratish',
      fields: [
        { name: 'vehicle_id', label: 'Kichik transport', type: 'select', options: vehicleOptions(0) },
        { name: 'store_order_ids', label: 'Do\'konlar (belgilash tartibi = yetkazish navbati)', type: 'checks',
          options: pending.map((o) => ({ value: o.id, label: `${o.shop?.name} — ${o.qty} (${n(o.qty * unitKg)} kg)` })),
          hint: 'Sig\'im server tomonida tekshiriladi.' }],
      onSubmit: async (v) => {
        if (!v.store_order_ids.length) throw new Error('Kamida bitta do\'konni belgilang');
        await api('POST', `/destinations/${destId}/runs`, v); toast('Reys yaratildi', 'success'); reload();
      },
    });
  }

  async function cancelRun(runId) { if (await act(() => api('DELETE', `/runs/${runId}`), 'Reys bekor qilindi')) reload(); }

  // Reys yorliqlari (QR) — chop etish uchun yangi oynada
  async function labels(runId) {
    const w = window.open('', '_blank');
    try {
      const r = currentRole();
      const token = state.tokens[r] || (await login(r));
      const res = await fetch(`${BASE}/api/v1/driver/runs/${runId}/labels`, { headers: { Authorization: `Bearer ${token}` } });
      const html = await res.text();
      if (!res.ok) throw new Error((() => { try { return JSON.parse(html).error; } catch { return `Xato (${res.status})`; } })());
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      if (w) w.location = url; else location.href = url;
    } catch (e) {
      if (w) w.close();
      toast(e.message, 'danger');
    }
  }

  function loadRun(runId, qty, plateNo) {
    openForm({
      title: `Topshirish: cross-dock → ${plateNo}`, submit: 'Topshirildi',
      fields: [{ type: 'info', html: `Reys buyurtmalari yig'indisi: <b>${qty}</b>. Hubdagi qoldiq avtomatik hisoblanadi.` },
        { name: 'qty', label: 'Topshirilgan miqdor', type: 'number', min: 1, required: true, value: qty }],
      onSubmit: async (v, key) => {
        const res = await api('POST', `/runs/${runId}/load`, v, { idem: key });
        toast(`Topshirildi. Hubda qoldi: ${res.crossdock_remaining_qty}`, 'success');
        (res.warnings || []).forEach((w) => toast(w, 'warn')); reload();
      },
    });
  }

  async function runDepart(runId) { if (await act(() => api('POST', `/runs/${runId}/depart`), 'Reys yo\'lga chiqdi')) reload(); }

  function deliver(orderId, qty, shop) {
    openForm({
      title: `${shop}: qabulni tasdiqlash`, submit: 'Tasdiqlash',
      fields: [{ type: 'info', html: `Buyurtma: <b>${qty}</b>. Kam qabul qilinsa izoh yozing — farq avtomatik qayd etiladi.` },
        { name: 'delivered_qty', label: 'Qabul qilingan miqdor', type: 'number', min: 0, max: qty, required: true, value: qty },
        { name: 'received_by', label: 'Qabul qilgan shaxs', type: 'text' },
        { name: 'note', label: 'Izoh', type: 'textarea' }],
      onSubmit: async (v, key) => {
        const res = await api('POST', `/store-orders/${orderId}/deliver`, v, { idem: key });
        toast(res.status === 'delivered' ? 'Do\'kon qabul qildi' : 'Qisman / yetkazilmadi deb qayd etildi', res.status === 'delivered' ? 'success' : 'warn');
        (res.warnings || []).forEach((w) => toast(w, 'warn')); reload();
      },
    });
  }

  function adjustOrder(orderId, qty) {
    openForm({
      title: 'Do\'kon buyurtmasini kamaytirish', submit: 'Saqlash', danger: true,
      fields: [{ type: 'info', html: `Kamomad bo'lsa ishlatiladi. Hozirgi: <b>${qty}</b>. 0 — buyurtma bekor.` },
        { name: 'qty', label: 'Yangi miqdor', type: 'number', min: 0, max: qty - 1, required: true, value: Math.max(qty - 1, 0) },
        { name: 'reason', label: 'Sabab', type: 'textarea', required: true }],
      onSubmit: async (v) => { await api('PATCH', `/store-orders/${orderId}`, v); toast('Buyurtma o\'zgartirildi', 'success'); reload(); },
    });
  }

  async function audit() {
    const list = await act(() => api('GET', `/shipments/${sid()}/audit`));
    if (!list) return;
    document.getElementById('sdAudit').innerHTML = table(['Vaqt', 'Amal', 'Kim'],
      list.map((a) => `<tr><td class="sd-n" style="white-space:nowrap">${fmtTime(a.created_at)}</td><td class="sd-mono" style="font-size:11px">${esc(a.action)}</td><td>${esc(a.actor_name || a.actor_role || '')}</td></tr>`),
      'Audit yozuvi yo\'q');
  }

  /** Dashboard'dagi tezkor tugmalar: kerakli jo'natmani yuklab, o'sha amal oynasini ochadi. */
  async function quick(kind, shipmentId, runId) {
    try {
      state.cache = await api('GET', `/shipments/${shipmentId}`);
      state.view = { ...state.view, id: shipmentId };
      if (kind === 'dispatch') return dispatch();
      const run = state.cache.destinations.flatMap((x) => x.runs).find((r) => r.id === runId);
      if (run) loadRun(run.id, run.planned_qty, run.vehicle?.plate_number);
    } catch (e) { toast(e.message, 'danger'); }
  }

  // ═══════════════════════════════════════════════════════════
  // HAMKOR va HAYDOVCHI: faqat biriktirilgan topshiriqlar
  // ═══════════════════════════════════════════════════════════
  async function renderTasks(el, r, silent) {
    if (!silent || !el.innerHTML) el.innerHTML = `<div class="sd">${demoBar(r)}${empty('Yuklanmoqda…')}</div>`;
    try {
      const t = await api('GET', r === 'driver' ? '/driver/tasks' : '/partner/tasks');
      const title = r === 'driver' ? 'Mening topshiriqlarim' : 'Biriktirilgan topshiriqlar';
      const linehaul = t.linehaul.map((x) => panel(`<span class="sd-mono">${esc(x.shipment_no)}</span> · Katta transport (line-haul)`, `
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px">${plate(x.vehicle)}
          <span class="sd-dim">${esc(x.owner_company)} · ${esc(x.product)} · <b class="sd-n">${n(x.total_qty)}</b> ${esc(x.unit)}</span></div>
        <ul class="sd-stops" style="margin:0 -16px">
          <li class="done"><span class="no">0</span><div><div class="nm">Yuklash: ${esc(x.origin.name)}</div><div class="sd-dim">${esc(x.origin.address || '')}</div></div>
            <div class="rt">${x.status === 'dispatched' ? `<button class="sd-btn sm primary" onclick="SD.taskDepart('${x.shipment_id}')">Yo'lga chiqdim</button>` : ''}</div></li>
          ${(x.stops || []).map((s2) => `<li class="${s2.status !== 'in_transit' && FLOW.indexOf(s2.status) > FLOW.indexOf('in_transit') ? 'done' : ''}"><span class="no">${s2.seq}</span>
            <div><div class="nm">${esc(s2.city)} — ${esc(s2.crossdock)}</div><div class="sd-dim">tushiriladi: <b class="sd-n">${n(s2.qty)}</b> ${esc(x.unit)}</div></div>
            <div class="rt">${st(STATUS, s2.status)}${s2.status === 'in_transit' ? `<div style="margin-top:6px"><button class="sd-btn sm primary" onclick="SD.taskArrive('${s2.destination_id}')">Yetib keldim</button></div>` : ''}</div></li>`).join('')}
        </ul>`, { meta: st(STATUS, x.status) })).join('');
      const local = t.local.map((x) => panel(`<span class="sd-mono">${esc(x.shipment_no)}</span> · ${esc(x.city)} · reys ${x.run_no}`, `
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px">${plate(x.vehicle)}
          <span class="sd-dim">${esc(x.owner_company)} · ${esc(x.product)} · <b class="sd-n">${n(x.planned_qty)}</b> ${esc(x.unit)} · olish: ${esc(x.pickup.name)}</span>
          <span class="sd-spacer" style="flex:1"></span>${x.status === 'loaded' ? `<button class="sd-btn sm primary" onclick="SD.runDepart('${x.run_id}')">Yo'lga chiqdim</button>` : ''}</div>
        <ul class="sd-stops" style="margin:0 -16px -14px">${x.stops.map((s2) => `<li class="${['delivered', 'partial', 'failed'].includes(s2.status) ? 'done' : ''}"><span class="no">${s2.seq}</span>
          <div><div class="nm">${esc(s2.shop_name)}</div><div class="sd-dim">${esc(s2.address || '')} · ${esc(s2.contact_name || '')} ${esc(s2.contact_phone || '')}</div></div>
          <div class="rt"><div class="sd-n sd-b">${n(s2.delivered_qty)} / ${n(s2.qty)}</div><div style="margin-top:4px">${st(ORDER_STATUS, s2.status)}</div>
            ${s2.status === 'loaded' && x.status === 'out_for_delivery' ? `<div style="margin-top:6px"><button class="sd-btn sm primary" onclick="SD.deliver('${s2.store_order_id}', ${s2.qty}, ${js(s2.shop_name)})">Do'kon qabul qildi</button></div>` : ''}</div></li>`).join('')}</ul>`,
        { meta: st(RUN_STATUS, x.status) })).join('');
      el.innerHTML = `<div class="sd">${demoBar(r)}<div class="sd-head"><div><h2>${title}</h2>
          <div class="sd-sub">Faqat sizga yoki kompaniyangizga ruxsat berilgan topshiriqlar ko'rsatiladi.</div></div>
          <span class="sd-spacer"></span><button class="sd-btn" onclick="SD.reload()">Yangilash</button></div>
        ${linehaul}${local}${!t.linehaul.length && !t.local.length ? panel('Topshiriqlar', empty('Sizga biriktirilgan faol topshiriq yo\'q. Yangi topshiriq biriktirilganda shu yerda paydo bo\'ladi.')) : ''}</div>`;
    } catch (e) {
      el.innerHTML = `<div class="sd">${demoBar(r)}${panel('Ma\'lumotni yuklab bo\'lmadi', `<div class="sd-note bad">${esc(e.message)}</div><button class="sd-btn" onclick="SD.reload()">Qayta urinish</button>`)}</div>`;
    }
  }

  async function taskDepart(id) { if (await act(() => api('POST', `/shipments/${id}/depart`), 'Yo\'lga chiqish qayd etildi')) reload(); }
  async function taskArrive(destId) { if (await act(() => api('POST', `/destinations/${destId}/arrive`, {}), 'Yetib kelish qayd etildi')) reload(); }

  // ═══════════════════════════════════════════════════════════
  // Kirish nuqtalari
  // ═══════════════════════════════════════════════════════════
  const PAGES = {
    'director-distribution': renderManager,
    'dispatcher-distribution': renderManager,
    'logcompany-sdtasks': renderTasks,
    'driver-sdtasks': renderTasks,
  };

  function reload(silent) {
    const pid = typeof page !== 'undefined' ? page : null;
    const fn = PAGES[pid];
    if (!fn) return Promise.resolve();
    const el = document.getElementById(`sd-${pid}`);
    return el ? fn(el, pid.split('-')[0], silent === true) : Promise.resolve();
  }

  // Taymerlar va holatlar har daqiqada yangilanadi (oyna ochiq bo'lmasa)
  setInterval(() => {
    const pid = typeof page !== 'undefined' ? page : null;
    if (!PAGES[pid] || document.visibilityState !== 'visible') return;
    if (document.querySelector('.modal-bg.open')) return;
    reload(true);
  }, 60000);

  window.SD = {
    onPage(pid) { if (PAGES[pid]) reload(); },
    reload: () => { state.masterAt = 0; return reload(); }, // «Yangilash» ma'lumotnomani ham yangilaydi
    go(mode) { state.view = { mode, id: null, tab: 'overview' }; reload(); },
    open(id, tab) { state.view = { mode: 'detail', id, tab: tab || 'overview' }; reload(); },
    tab(t) { // tab almashganda qayta so'rov yubormaymiz: ma'lumot keshdan chiziladi
      state.view.tab = t;
      const pid = typeof page !== 'undefined' ? page : null;
      const el = document.getElementById(`sd-${pid}`);
      if (el && PAGES[pid] === renderManager) renderManager(el, pid.split('-')[0], true, true); else reload(true);
    },
    back() { state.view = { mode: 'dash', id: null, tab: 'overview' }; reload(); },
    jump(id) { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    setDemo(r, tg) { state.demo[r] = Number(tg); delete state.tokens[r]; state.master = null; state.view = { mode: 'dash', id: null, tab: 'overview' }; reload(); },
    settings: settingsForm,
    closeDemo() {
      openForm({
        title: 'Faol demo jo\'natmalarni yopish', submit: 'Yopish', danger: true,
        fields: [{ type: 'info', html: 'Faqat <b>DEMO</b> belgili, yakunlanmagan jo\'natmalar bekor qilinadi: reyslar va ochiq cross-docking yopiladi, transportlar bo\'shaydi. Tarix va audit saqlanadi. Boshqa jo\'natmalarga ta\'sir qilmaydi.' }],
        onSubmit: async () => {
          const r = await api('POST', '/demo/close', { reason: 'Demo qo\'lda yopildi' });
          toast(r.closed.length ? `Yopildi: ${r.closed.join(', ')}` : 'Faol demo jo\'natma yo\'q', 'success');
          state.view = { mode: 'dash', id: null, tab: 'overview' };
          reload();
        },
      });
    },
    shiftTime() {
      openForm({
        title: 'Simulyatsiya: cross-docking vaqtini surish', submit: 'Surish',
        fields: [{ type: 'info', html: 'Faqat demo uchun: ochiq cross-docking jarayonlari xuddi shuncha daqiqa oldin boshlangandek hisoblanadi. Audit\'ga «simulyatsiya» deb yoziladi. Production\'da bu tugma yo\'q.' },
          { name: 'minutes', label: 'Necha daqiqa', type: 'number', min: 1, max: 240, value: 60, required: true }],
        onSubmit: async (v) => {
          await api('POST', `/demo/shipments/${sid()}/shift-time`, v);
          toast(`Vaqt ${v.minutes} daqiqaga surildi (simulyatsiya)`, 'warn');
          reload();
        },
      });
    },
    newShipment, createDemo, editDestinations, editStoreOrders, assignLinehaul, plan, dispatch, depart, statusAction,
    arrive, unloading, verify, newRun, cancelRun, loadRun, labels, runDepart, deliver, adjustOrder, audit, quick,
    taskDepart, taskArrive,
  };
})();
