/**
 * Smart Distribution — admin Mini App ichidagi ekranlar.
 *
 * Backend: /api/v1/distribution (barcha hisob-kitob va tekshiruvlar serverda).
 * Bu fayl faqat ko'rsatadi va amallarni yuboradi. Mavjud shell'dan foydalanadi:
 * toast(), ic(), closeMod(), .card, .badge, .btn, .finput, .nm-tbl, .modal.
 *
 * Rollar:
 *   director / dispatcher -> jo'natmalarni boshqarish (ishlab chiqaruvchi)
 *   logcompany            -> logistika hamkori: faqat biriktirilgan topshiriqlar
 *   driver                -> haydovchi: o'z topshiriqlari
 */
(function () {
  'use strict';

  const BASE = (window.KARVANDOR_API_URL || localStorage.getItem('kv_api_url') || 'http://localhost:3000').replace(/\/$/, '');
  const API = BASE + '/api/v1/distribution';

  // Telegram'dan tashqarida (brauzerda) demo foydalanuvchilar. Backend'da
  // ALLOW_INSECURE_DEV_AUTH=true bo'lgandagina ishlaydi (seed: supabase/seed/smart_distribution_demo.sql).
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

  const STATUS = {
    created: ['Yaratildi', 'bm'], planned: ['Rejalashtirildi', 'bb'], dispatched: ['Jo\'natildi', 'bb'],
    in_transit: ['Yo\'lda', 'bb'], arrived_at_crossdock: ['Cross-dockga keldi', 'bo'], unloading: ['Tushirilmoqda', 'bo'],
    transferred: ['Taqsimlandi', 'bb'], out_for_delivery: ['Yetkazilmoqda', 'bb'], delivered: ['Yetkazildi', 'bg'],
    delayed: ['Kechikmoqda', 'bo'], exception: ['Muammo (Exception)', 'br'], cancelled: ['Bekor qilindi', 'br'],
  };
  const FLOW = ['created', 'planned', 'dispatched', 'in_transit', 'arrived_at_crossdock', 'unloading', 'transferred', 'out_for_delivery', 'delivered'];
  const RUN_STATUS = { planned: ['Rejada', 'bm'], loaded: ['Yuklandi', 'bb'], out_for_delivery: ['Yo\'lda', 'bb'], completed: ['Tugadi', 'bg'], cancelled: ['Bekor', 'br'] };
  const ORDER_STATUS = { pending: ['Reysga biriktirilmagan', 'bo'], assigned: ['Reysga biriktirildi', 'bm'], loaded: ['Yuklandi', 'bb'],
    delivered: ['Qabul qilindi', 'bg'], partial: ['Qisman qabul', 'bo'], failed: ['Yetkazilmadi', 'br'], cancelled: ['Bekor', 'br'] };
  const TRANSFER_KIND = { plant_loading: 'Zavodda yuklash', crossdock_receipt: 'Cross-dockda qabul', crossdock_to_vehicle: 'Kichik transportga topshirish', shop_delivery: 'Do\'konga topshirish' };
  // Demo senariy uchun oldindan to'ldiriladigan qiymatlar (Navoiy -> Samarqand -> Qarshi)
  const DEMO_QTY = { Samarqand: 150, Qarshi: 225 };
  const DEMO_SEQ = { Samarqand: 1, Qarshi: 2 };
  const CONDITION = { good: 'Yaxshi', minor_damage: 'Qisman shikast', damaged: 'Shikastlangan' };

  const state = { tokens: {}, demo: {}, view: { mode: 'list', id: null }, master: null, cache: null };

  // ── Yordamchilar ─────────────────────────────
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // onclick="..." atributiga xavfsiz JS qiymat (HTML va JS escape)
  const js = (v) => esc(JSON.stringify(v ?? ''));
  const badge = (map, s) => { const [l, c] = map[s] || [s, 'bm']; return `<span class="badge ${c}">${esc(l)}</span>`; };
  const fmtTime = (t) => (t ? new Date(t).toLocaleString('uz-UZ', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
  const mins = (m) => `${Math.floor(m / 60)} soat ${m % 60} daq`;
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
  const currentRole = () => (typeof role !== 'undefined' ? role : 'dispatcher'); // index.html'dagi global

  // ── Auth ─────────────────────────────────────
  async function login(r) {
    const tg = window.Telegram?.WebApp;
    let initData = tg?.initData;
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
    if (res.status === 401) { delete state.tokens[r]; }
    if (!res.ok) throw new Error(data.error || `Xato (${res.status})`);
    return data;
  }

  // ── Modal forma ──────────────────────────────
  function ensureModal() {
    if (document.getElementById('sdModal')) return;
    const el = document.createElement('div');
    el.className = 'modal-bg';
    el.id = 'sdModal';
    el.innerHTML = `<div class="modal fadein" style="max-width:440px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
        <h3 id="sdModalTitle" style="font-size:14px;font-weight:800;color:var(--primary)"></h3>
        <button onclick="closeMod('sdModal')" style="border:none;background:transparent;cursor:pointer">${ic('x', 18)}</button>
      </div>
      <form id="sdModalForm" autocomplete="off"></form></div>`;
    document.body.appendChild(el);
  }

  /**
   * fields: [{ name, label, type: number|text|select|textarea|checks|info, value, options:[{value,label}], min, max, required, hint }]
   */
  function openForm({ title, fields, submit, danger = false, onSubmit }) {
    ensureModal();
    const key = uid(); // bitta oyna = bitta Idempotency-Key (ikki marta bosilsa ham bitta amal)
    document.getElementById('sdModalTitle').textContent = title;
    const form = document.getElementById('sdModalForm');
    form.innerHTML = fields.map((f) => {
      if (f.type === 'info') return `<div class="sd-muted" style="margin-bottom:10px">${f.html}</div>`;
      const lbl = `<label class="flabel">${esc(f.label)}${f.required ? ' *' : ''}</label>`;
      const hint = f.hint ? `<div class="sd-muted" style="margin-top:4px">${f.hint}</div>` : '';
      if (f.type === 'select') {
        return `<div class="ffield">${lbl}<select class="finput" name="${f.name}">${f.options.map((o) =>
          `<option value="${esc(o.value)}"${o.value === f.value ? ' selected' : ''}${o.disabled ? ' disabled' : ''}>${esc(o.label)}</option>`).join('')}</select>${hint}</div>`;
      }
      if (f.type === 'checks') {
        return `<div class="ffield">${lbl}${f.options.map((o) =>
          `<label class="sd-check"><input type="checkbox" name="${f.name}" value="${esc(o.value)}"> ${esc(o.label)}</label>`).join('') || '<div class="sd-muted">Tanlash uchun buyurtma yo\'q</div>'}${hint}</div>`;
      }
      if (f.type === 'textarea') {
        return `<div class="ffield">${lbl}<textarea class="finput" name="${f.name}" rows="2">${esc(f.value || '')}</textarea>${hint}</div>`;
      }
      return `<div class="ffield">${lbl}<input class="finput" name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}"
        ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''} ${f.type === 'number' ? 'step="1" inputmode="numeric"' : ''}>${hint}</div>`;
    }).join('') + `<div class="sd-err" id="sdModalErr"></div>
      <div style="display:flex;gap:7px;margin-top:6px">
        <button type="button" class="btn btn-p btn-w" style="flex:1" onclick="closeMod('sdModal')">Bekor</button>
        <button type="submit" class="btn ${danger ? 'btn-d' : 'btn-a'} btn-w" style="flex:1" id="sdModalOk">${esc(submit)}</button>
      </div>`;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const err = document.getElementById('sdModalErr');
      const ok = document.getElementById('sdModalOk');
      const values = {};
      for (const f of fields) {
        if (!f.name) continue;
        if (f.type === 'checks') {
          // Belgilangan tartibni saqlaymiz (yetkazish navbati)
          values[f.name] = (form._order || []).filter((v) => form.querySelector(`input[name="${f.name}"][value="${v}"]`)?.checked);
          continue;
        }
        const raw = form.elements[f.name].value.trim();
        if (f.required && raw === '') { err.textContent = `${f.label} kiritilishi shart`; err.style.display = 'block'; return; }
        values[f.name] = f.type === 'number' ? (raw === '' ? null : Number(raw)) : raw;
      }
      ok.disabled = true; ok.textContent = 'Yuborilmoqda...';
      try {
        await onSubmit(values, key);
        closeMod('sdModal');
      } catch (ex) {
        err.textContent = ex.message; err.style.display = 'block';
      } finally {
        ok.disabled = false; ok.textContent = submit;
      }
    };
    // checkbox tanlash tartibini kuzatish
    form._order = [];
    form.querySelectorAll('input[type=checkbox]').forEach((cb) => cb.addEventListener('change', () => {
      form._order = form._order.filter((v) => v !== cb.value);
      if (cb.checked) form._order.push(cb.value);
    }));
    document.getElementById('sdModal').classList.add('open');
  }

  async function act(fn, okMsg) {
    try {
      const res = await fn();
      if (okMsg) toast(okMsg, 'success');
      (res?.warnings || []).forEach((w) => toast(w, 'warn'));
      return res;
    } catch (e) {
      toast(e.message, 'danger');
      throw e;
    }
  }

  // ── Umumiy bo'laklar ─────────────────────────
  function demoBar(r) {
    if (window.Telegram?.WebApp?.initData) return '';
    const users = DEMO_USERS[r] || [];
    return `<div class="sd-demo">Demo foydalanuvchi:
      <select class="finput" onchange="SD.setDemo('${r}', this.value)">${users.map((u) =>
        `<option value="${u.tg}"${state.demo[r] === u.tg ? ' selected' : ''}>${esc(u.name)}</option>`).join('')}</select>
      <span>API: <span class="sd-mono">${esc(BASE)}</span></span></div>`;
  }

  function steps(status, prev) {
    const eff = status === 'delayed' || status === 'exception' ? prev : status;
    const idx = FLOW.indexOf(eff);
    return `<div class="sd-steps">${FLOW.map((s, i) =>
      `<div class="sd-step ${i < idx || status === 'delivered' ? 'done' : i === idx ? 'cur' : ''}"><i></i>${esc(STATUS[s][0])}</div>`).join('')}</div>`;
  }

  function vehicleLine(v) {
    if (!v) return '<span class="sd-muted">Biriktirilmagan</span>';
    const d = v.driver ? `${esc(v.driver.full_name)} · ${esc(v.driver.phone || '')}` : 'haydovchi yo\'q';
    return `<strong class="sd-mono">${esc(v.plate_number)}</strong> ${esc(v.model || '')} · ${v.capacity_kg ?? '?'} kg ·
      <span class="sd-muted">${esc(v.company_name || '')}</span><br><span class="sd-muted">Haydovchi: ${d}</span>`;
  }

  const vehicleOptions = (neededKg) => (state.master?.vehicles || []).map((v) => ({
    value: v.id,
    label: `${v.plate_number} · ${v.capacity_kg} kg · ${v.driver ? v.driver.full_name : 'haydovchisiz'} · ${v.own ? 'o\'z' : v.company_name}${neededKg && v.capacity_kg < neededKg ? ' — sig\'im yetmaydi' : ''}`,
    disabled: neededKg && v.capacity_kg < neededKg,
  }));

  // ═════════════════════════════════════════════
  // ISHLAB CHIQARUVCHI: jo'natmalar ro'yxati
  // ═════════════════════════════════════════════
  async function renderManager(el, r) {
    el.innerHTML = demoBar(r) + '<div class="sd-empty">Yuklanmoqda...</div>';
    try {
      state.master = state.master || (await api('GET', '/master-data'));
      if (state.view.mode === 'detail') return await renderDetail(el, r);
      const [list, board] = await Promise.all([api('GET', '/shipments'), api('GET', '/crossdock/board')]);
      const active = list.filter((s) => !['delivered', 'cancelled'].includes(s.status));
      const overdue = board.filter((b) => b.is_overdue);
      el.innerHTML = demoBar(r) + `
        <div class="sh"><div class="sh-title">Smart Distribution</div>
          <button class="btn btn-p btn-sm" onclick="SD.reload()">Yangilash</button>
          <button class="btn btn-a btn-sm" onclick="SD.newShipment()">+ Yangi jo'natma</button></div>
        <div class="stats-grid">
          <div class="stat"><div class="stat-val">${active.length}</div><div class="stat-lbl">Faol jo'natma</div></div>
          <div class="stat"><div class="stat-val">${board.length}</div><div class="stat-lbl">Cross-dockda</div></div>
          <div class="stat"><div class="stat-val" style="color:${overdue.length ? 'var(--danger)' : 'var(--primary)'}">${overdue.length}</div><div class="stat-lbl">Kechikkan cross-dock</div></div>
          <div class="stat"><div class="stat-val">${list.filter((s) => s.status === 'delivered').length}</div><div class="stat-lbl">Yetkazilgan</div></div>
        </div>
        ${board.length ? `<div class="card"><div class="sh"><div class="sh-title">Cross-docking jarayonlari</div><span class="sh-sub">Maqsad: 1–3 soat</span></div>
          ${board.map((b) => `<div class="sd-item" style="margin-bottom:6px;cursor:pointer" onclick="SD.open('${b.shipment_id}')">
            <div class="sd-row"><strong class="grow">${esc(b.shipment_no)} · ${esc(b.city)} (${esc(b.crossdock)})</strong>${badge(STATUS, b.status === 'distributing' ? 'unloading' : b.status === 'arrived' ? 'arrived_at_crossdock' : 'unloading')}</div>
            <div class="sd-row sd-muted">Kutilgan ${b.expected_qty} · qabul ${b.received_qty ?? '—'} · topshirildi ${b.transferred_qty} · qoldiq ${b.remaining_qty}
              <span class="sd-timer ${b.is_overdue ? 'late' : ''}" style="margin-left:auto">${mins(b.elapsed_minutes)} / ${b.target_minutes} daq</span></div>
            ${b.is_overdue ? `<div class="sd-warn bad">⚠ Cross-docking maqsadli vaqtdan oshdi — dispetcher aralashuvi kerak</div>` : ''}
          </div>`).join('')}</div>` : ''}
        <div class="card"><div class="sh"><div class="sh-title">Jo'natmalar</div></div>
          ${list.length ? `<table class="nm-tbl"><thead><tr><th>Raqam</th><th>Mahsulot</th><th>Manzillar</th><th>Holat</th></tr></thead><tbody>
            ${list.map((s) => `<tr onclick="SD.open('${s.id}')">
              <td><strong class="sd-mono" style="font-size:11px">${esc(s.shipment_no)}</strong><br><span class="sd-muted">${fmtTime(s.created_at)}</span></td>
              <td>${esc(s.product_name)}<br><span class="sd-muted">${s.total_qty} ${esc(s.unit)} · ${esc(s.origin_city)}dan</span></td>
              <td>${(s.destinations || []).map((d) => `${esc(d.city)}: <strong>${d.planned_qty}</strong>`).join('<br>') || '—'}
                ${s.is_balanced ? '' : '<br><span class="badge bo">Miqdor mos emas</span>'}</td>
              <td>${badge(STATUS, s.status)}${s.has_overdue_crossdock ? '<br><span class="badge br">Cross-dock kechikmoqda</span>' : ''}</td></tr>`).join('')}
          </tbody></table>` : '<div class="sd-empty">Hali jo\'natma yo\'q. «+ Yangi jo\'natma» tugmasini bosing.</div>'}
        </div>`;
    } catch (e) {
      el.innerHTML = demoBar(r) + `<div class="card"><div class="sd-warn bad">⚠ ${esc(e.message)}</div>
        <div class="sd-muted">Backend ishlayotganini (${esc(BASE)}) va lokal demo uchun ALLOW_INSECURE_DEV_AUTH=true ekanini tekshiring.</div>
        <div class="sd-actions"><button class="btn btn-p btn-sm" onclick="SD.reload()">Qayta urinish</button></div></div>`;
    }
  }

  function newShipment() {
    const m = state.master;
    const plants = m.locations.filter((l) => l.type === 'plant');
    const docks = m.locations.filter((l) => l.type === 'cross_dock');
    openForm({
      title: 'Yangi jo\'natma',
      submit: 'Yaratish',
      fields: [
        { name: 'product_id', label: 'Mahsulot', type: 'select', options: m.products.map((p) => ({ value: p.id, label: `${p.name} (${p.unit}, ${Number(p.unit_weight_kg)} kg)` })) },
        { name: 'origin_location_id', label: 'Jo\'natish joyi', type: 'select', options: plants.map((l) => ({ value: l.id, label: `${l.name} — ${l.city}` })) },
        { name: 'total_qty', label: 'Umumiy miqdor', type: 'number', min: 1, required: true, value: 375 },
        { type: 'info', html: 'Yakuniy manzillar (cross-docking nuqtasi va miqdor). Bo\'sh qoldirilgan manzil hisobga olinmaydi. Yig\'indi umumiy miqdorga teng bo\'lishi kerak — server tekshiradi va ogohlantiradi.' },
        ...docks.slice(0, 5).flatMap((d, i) => [
          { name: `qty_${i}`, label: `${d.city} (${d.name}) — miqdor`, type: 'number', min: 0, value: DEMO_QTY[d.city] ?? '' },
          { name: `seq_${i}`, label: `${d.city} — marshrutdagi tartib`, type: 'number', min: 1, value: DEMO_SEQ[d.city] ?? i + 1 },
        ]),
      ],
      onSubmit: async (v) => {
        const destinations = docks.slice(0, 5).map((d, i) => ({ city: d.city, crossdock_location_id: d.id, planned_qty: v[`qty_${i}`], seq: v[`seq_${i}`] }))
          .filter((d) => d.planned_qty > 0).sort((a, b) => a.seq - b.seq).map(({ seq, ...rest }) => rest);
        const res = await api('POST', '/shipments', { product_id: v.product_id, origin_location_id: v.origin_location_id, total_qty: v.total_qty, destinations });
        toast(`${res.shipment.shipment_no} yaratildi`, 'success');
        (res.allocation.warnings || []).slice(0, 3).forEach((w) => toast(w, 'warn'));
        state.view = { mode: 'detail', id: res.shipment.id };
        reload();
      },
    });
  }

  // ═════════════════════════════════════════════
  // ISHLAB CHIQARUVCHI: jo'natma tafsilotlari
  // ═════════════════════════════════════════════
  async function renderDetail(el, r) {
    const d = await api('GET', `/shipments/${state.view.id}`);
    state.cache = d;
    const s = d.shipment;
    const a = d.allocation;
    const unit = s.product?.unit || 'qop';
    const editable = s.status === 'created';
    const canStatus = !['delivered', 'cancelled'].includes(s.status);

    el.innerHTML = demoBar(r) + `
      <div class="sh"><button class="btn btn-p btn-sm" onclick="SD.back()">← Ro'yxat</button>
        <div class="sh-title">${esc(s.shipment_no)} ${badge(STATUS, s.status)}</div>
        <button class="btn btn-p btn-sm" onclick="SD.reload()">Yangilash</button></div>
      ${s.status_reason ? `<div class="sd-warn ${s.status === 'exception' ? 'bad' : ''}">Sabab: ${esc(s.status_reason)}</div>` : ''}

      <div class="card">
        ${steps(s.status, d.destinations.find((x) => x.status === s.status)?.previous_status || s.status)}
        <div class="sd-kv">
          <div><span>Mahsulot</span><b style="font-size:12px;font-family:var(--ff)">${esc(s.product?.name)}</b></div>
          <div><span>Umumiy</span><b>${s.total_qty} ${esc(unit)}</b></div>
          <div><span>Og'irlik</span><b>${Number(s.total_weight_kg).toLocaleString('ru')} kg</b></div>
          <div><span>Jo'natish</span><b style="font-size:12px;font-family:var(--ff)">${esc(s.origin?.name)}</b></div>
        </div>
        ${canStatus ? `<div class="sd-actions">
          <button class="btn btn-o btn-sm" onclick="SD.statusAction('delayed')">Kechikish</button>
          <button class="btn btn-d btn-sm" onclick="SD.statusAction('exception')">Muammo</button>
          ${['delayed', 'exception'].includes(s.status) || d.destinations.some((x) => ['delayed', 'exception'].includes(x.status))
            ? '<button class="btn btn-p btn-sm" onclick="SD.statusAction(\'resume\')">Davom ettirish</button>' : ''}
          <button class="btn btn-d btn-sm" onclick="SD.statusAction('cancelled')">Bekor qilish</button></div>` : ''}
      </div>

      <div class="card">
        <div class="sh"><div class="sh-title">Yukni taqsimlash (Load Allocation)</div>${editable
          ? (a.is_balanced ? '<span class="badge bg">Mos ✓</span>' : '<span class="badge bo">Mos emas</span>')
          : '<span class="badge bg">Reja tasdiqlangan ✓</span>'}</div>
        <div class="sd-kv">
          <div><span>Umumiy yuk</span><b>${a.total_qty}</b></div>
          <div><span>Manzillarga ajratilgan</span><b>${a.allocated_qty}</b></div>
          <div><span>Ajratilmagan qoldiq</span><b style="color:${a.remaining_qty ? 'var(--danger)' : 'var(--accent)'}">${a.remaining_qty}</b></div>
        </div>
        ${a.destinations.map((x) => {
          const pct = Math.min(100, Math.round((x.store_allocated_qty / x.planned_qty) * 100));
          return `<div style="margin-top:8px"><div class="sd-row"><strong class="grow">${esc(x.city)}</strong>
            <span class="sd-muted">do'konlarga ${x.store_allocated_qty} / ${x.planned_qty} ${esc(unit)}</span></div>
            <div class="prog-track"><div class="prog-fill ${x.store_allocated_qty > x.planned_qty ? 'red' : pct < 100 ? 'warn' : ''}" style="width:${pct}%"></div></div></div>`;
        }).join('')}
        ${editable
          ? (a.warnings.map((w) => `<div class="sd-warn">⚠ ${esc(w)}</div>`).join('') || '<div class="sd-warn ok">✓ Barcha miqdorlar umumiy yukka teng</div>')
          : a.warnings.map((w) => `<div class="sd-muted">Kamomad tuzatishidan keyin: ${esc(w)}</div>`).join('')}
        ${editable ? `<div class="sd-actions"><button class="btn btn-p btn-sm" onclick="SD.editDestinations()">Manzillarni tahrirlash</button></div>` : ''}
      </div>

      <div class="card">
        <div class="sh"><div class="sh-title">Katta transport (line-haul)</div></div>
        <div style="font-size:12px">${vehicleLine(s.vehicle)}</div>
        <div class="sd-actions">
          ${['created', 'planned'].includes(s.status) ? `<button class="btn btn-p btn-sm" onclick="SD.assignLinehaul()">${s.vehicle ? 'Almashtirish' : 'Transport tanlash'}</button>` : ''}
          ${s.status === 'created' ? `<button class="btn btn-a btn-sm" onclick="SD.plan()">Rejani tasdiqlash</button>` : ''}
          ${!s.dispatched_at && (s.status === 'planned' || (s.status === 'delayed' && d.destinations.every((x) => x.previous_status === 'planned')))
            ? `<button class="btn btn-a btn-sm" onclick="SD.dispatch()">Zavodda yuklandi</button>` : ''}
          ${s.dispatched_at && !s.departed_at ? `<button class="btn btn-a btn-sm" onclick="SD.depart()">Yo'lga chiqdi</button>` : ''}
        </div>
        ${s.dispatched_at ? `<div class="sd-muted" style="margin-top:6px">Yuklandi: ${s.loaded_qty} ${esc(unit)} · ${fmtTime(s.dispatched_at)}${s.departed_at ? ` · yo'lga chiqdi ${fmtTime(s.departed_at)}` : ''}</div>` : ''}
      </div>

      ${d.destinations.map((x) => destinationCard(x, s, unit)).join('')}

      <div class="card">
        <div class="sh"><div class="sh-title">Topshirish-qabul qilish tarixi</div></div>
        ${d.transfers.length ? d.transfers.map((t) => `<div class="sd-hist"><strong>${esc(TRANSFER_KIND[t.kind] || t.kind)}</strong> · ${t.qty} ${esc(unit)}
          · ${esc(t.from_party || '')} → ${esc(t.to_party || '')}<br>${fmtTime(t.confirmed_at)} · tasdiqladi: ${esc(t.confirmed_by_name || t.confirmed_role || '')}
          ${t.data?.damaged_qty ? ` · shikast: ${t.data.damaged_qty}` : ''}${t.data?.missing_qty ? ` · yetishmadi: ${t.data.missing_qty}` : ''}${t.note ? ` · ${esc(t.note)}` : ''}</div>`).join('')
          : '<div class="sd-muted">Hali topshirish yo\'q</div>'}
      </div>
      <div class="card">
        <div class="sh"><div class="sh-title">Holatlar va audit log</div><button class="btn btn-p btn-sm" onclick="SD.audit()">Audit log</button></div>
        ${d.events.slice(-15).reverse().map((e) => `<div class="sd-hist">${fmtTime(e.created_at)} · ${esc({ shipment: 'Jo\'natma', destination: 'Yo\'nalish', run: 'Reys', store_order: 'Do\'kon' }[e.entity])}:
          ${esc(e.from_status ? (STATUS[e.from_status]?.[0] || RUN_STATUS[e.from_status]?.[0] || ORDER_STATUS[e.from_status]?.[0] || e.from_status) + ' → ' : '')}<strong>${esc(STATUS[e.to_status]?.[0] || RUN_STATUS[e.to_status]?.[0] || ORDER_STATUS[e.to_status]?.[0] || e.to_status)}</strong>${e.reason ? ` · ${esc(e.reason)}` : ''}</div>`).join('')}
        <div id="sdAudit"></div>
      </div>`;
  }

  function destinationCard(x, s, unit) {
    const sess = x.session;
    const eff = x.status === 'delayed' ? x.previous_status : x.status;
    const late = sess && sess.is_overdue && !sess.completed_at;
    const pending = x.store_orders.filter((o) => o.status === 'pending');
    const canRun = ['planned', 'dispatched', 'in_transit', 'arrived_at_crossdock', 'unloading'].includes(eff) && pending.length;
    return `<div class="card sd-dest ${late ? 'late' : ''}">
      <div class="sh"><div class="sh-title">${x.seq}. ${esc(x.city)} — ${x.planned_qty} ${esc(unit)}</div>${badge(STATUS, x.status)}</div>
      <div class="sd-muted">Cross-docking: ${esc(x.crossdock?.name)} · ${esc(x.crossdock?.address || '')}</div>
      ${x.status_reason ? `<div class="sd-warn">Sabab: ${esc(x.status_reason)}</div>` : ''}

      ${sess ? `<div class="sd-item" style="margin-top:8px">
        <div class="sd-row"><strong class="grow">Cross-docking</strong>
          <span class="sd-timer ${late ? 'late' : ''}">${mins(sess.elapsed_minutes)} / maqsad ${sess.target_minutes} daq</span></div>
        <div class="sd-kv">
          <div><span>Kutilgan</span><b>${sess.expected_qty}</b></div>
          <div><span>Qabul (sifatli)</span><b>${sess.received_qty ?? '—'}</b></div>
          <div><span>Shikast / yo'q</span><b>${sess.damaged_qty ?? '—'} / ${sess.missing_qty ?? '—'}</b></div>
          <div><span>Topshirildi</span><b>${sess.transferred_qty}</b></div>
          <div><span>Qoldiq</span><b style="color:${sess.remaining_qty ? 'var(--gold)' : 'var(--accent)'}">${sess.remaining_qty}</b></div>
        </div>
        ${sess.condition ? `<div class="sd-muted">Yuk holati: ${esc(CONDITION[sess.condition])}${sess.condition_note ? ` · ${esc(sess.condition_note)}` : ''}</div>` : ''}
        ${late ? '<div class="sd-warn bad">⚠ Cross-docking 1–3 soatlik maqsaddan kechikmoqda</div>' : ''}
      </div>` : ''}

      <div class="sd-actions">
        ${eff === 'in_transit' && !sess ? `<button class="btn btn-a btn-sm" onclick="SD.arrive('${x.id}')">Cross-dockga keldi</button>` : ''}
        ${sess && sess.status === 'arrived' && x.status !== 'exception' ? `<button class="btn btn-a btn-sm" onclick="SD.unloading('${x.id}')">Tushirishni boshlash</button>` : ''}
        ${sess && sess.status === 'unloading' && x.status !== 'exception' ? `<button class="btn btn-a btn-sm" onclick="SD.verify('${x.id}', ${sess.expected_qty})">Qabulni tekshirish</button>` : ''}
        ${s.status === 'created' ? `<button class="btn btn-p btn-sm" onclick="SD.editStoreOrders('${x.id}')">Do'kon buyurtmalari</button>` : ''}
        ${canRun ? `<button class="btn btn-p btn-sm" onclick="SD.newRun('${x.id}')">+ Kichik transport (reys)</button>` : ''}
      </div>

      <div class="sd-list">${x.store_orders.map((o) => `<div class="sd-item"><div class="sd-row">
          <span class="grow"><strong>${o.run_seq ? `${o.run_seq}. ` : ''}${esc(o.shop?.name)}</strong> <span class="sd-muted">${esc(o.shop?.address || '')}</span></span>
          <span class="sd-mono">${o.delivered_qty}/${o.qty}</span> ${badge(ORDER_STATUS, o.status)}</div>
          ${o.received_by_name ? `<div class="sd-muted">Qabul qildi: ${esc(o.received_by_name)} · ${fmtTime(o.delivered_at)}</div>` : ''}
          ${o.note ? `<div class="sd-muted">Izoh: ${esc(o.note)}</div>` : ''}
          ${['pending', 'assigned'].includes(o.status) && s.status !== 'created' ? `<div class="sd-actions"><button class="btn btn-o btn-sm" onclick="SD.adjustOrder('${o.id}', ${o.qty})">Miqdorni kamaytirish</button></div>` : ''}
          ${o.status === 'loaded' && x.runs.find((rr) => rr.id === o.delivery_run_id)?.status === 'out_for_delivery'
            ? `<div class="sd-actions"><button class="btn btn-a btn-sm" onclick="SD.deliver('${o.id}', ${o.qty}, ${js(o.shop?.name)})">Do'kon qabul qildi</button></div>` : ''}
        </div>`).join('') || '<div class="sd-muted">Do\'kon buyurtmalari kiritilmagan</div>'}</div>

      ${x.runs.length ? `<div class="sh" style="margin-top:12px;margin-bottom:4px"><div class="sh-title" style="font-size:12px">Mahalliy reyslar</div></div>
        <div class="sd-list">${x.runs.map((rr) => `<div class="sd-item">
          <div class="sd-row"><strong class="grow">Reys ${rr.run_no} · ${rr.planned_qty} ${esc(unit)}</strong>${badge(RUN_STATUS, rr.status)}</div>
          <div style="font-size:11px;margin-top:3px">${vehicleLine(rr.vehicle)}</div>
          <div class="sd-muted">Yuklandi: ${rr.loaded_qty ?? '—'} · yetkazildi: ${rr.delivered_qty}</div>
          <div class="sd-actions">
            ${rr.status === 'planned' && sess?.verified_at ? `<button class="btn btn-a btn-sm" onclick="SD.loadRun('${rr.id}', ${rr.planned_qty}, ${js(rr.vehicle?.plate_number)})">Transportga topshirildi</button>` : ''}
            ${rr.status === 'loaded' ? `<button class="btn btn-a btn-sm" onclick="SD.runDepart('${rr.id}')">Yo'lga chiqdi</button>` : ''}
            ${rr.status === 'planned' ? `<button class="btn btn-d btn-sm" onclick="SD.cancelRun('${rr.id}')">Bekor qilish</button>` : ''}
          </div></div>`).join('')}</div>` : ''}
    </div>`;
  }

  // ── Ishlab chiqaruvchi amallari ──────────────
  const sid = () => state.view.id;
  const dest = (id) => state.cache.destinations.find((x) => x.id === id);

  function editDestinations() {
    const docks = state.master.locations.filter((l) => l.type === 'cross_dock');
    const cur = state.cache.destinations;
    openForm({
      title: 'Yakuniy manzillar', submit: 'Saqlash',
      fields: [{ type: 'info', html: `Umumiy yuk: <strong>${state.cache.shipment.total_qty}</strong>. Bo'sh yoki 0 — manzil olib tashlanadi.` },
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

  function editStoreOrders(destId) {
    const x = dest(destId);
    const shops = state.master.locations.filter((l) => l.type === 'shop' && l.city === x.city);
    openForm({
      title: `${x.city}: do'kon buyurtmalari`, submit: 'Saqlash',
      fields: [{ type: 'info', html: `Yo'nalish miqdori: <strong>${x.planned_qty}</strong>. Yig'indi shunga teng bo'lishi kerak.` },
        ...shops.map((sh, i) => ({ name: `s${i}`, label: `${sh.name}`, type: 'number', min: 0,
          value: x.store_orders.find((o) => o.shop_location_id === sh.id)?.qty ?? '' }))],
      onSubmit: async (v) => {
        const orders = shops.map((sh, i) => ({ shop_location_id: sh.id, qty: v[`s${i}`] })).filter((o) => o.qty > 0);
        const res = await api('PUT', `/destinations/${destId}/store-orders`, { orders });
        (res.warnings || []).forEach((w) => toast(w, 'warn'));
        if (!res.warnings?.length) toast('Barcha miqdorlar mos ✓', 'success');
        reload();
      },
    });
  }

  function assignLinehaul() {
    const kg = Number(state.cache.shipment.total_weight_kg);
    openForm({
      title: 'Katta transportni biriktirish', submit: 'Biriktirish',
      fields: [{ type: 'info', html: `Kerakli sig'im: <strong>${kg.toLocaleString('ru')} kg</strong>. Faqat tasdiqlangan transportlar (o'zingizniki yoki tasdiqlangan hamkorniki).` },
        { name: 'vehicle_id', label: 'Transport', type: 'select', options: vehicleOptions(kg) }],
      onSubmit: async (v) => { await api('POST', `/shipments/${sid()}/linehaul`, v); toast('Transport biriktirildi', 'success'); reload(); },
    });
  }

  async function plan() { await act(() => api('POST', `/shipments/${sid()}/plan`), 'Reja tasdiqlandi'); reload(); }

  function dispatch() {
    const s = state.cache.shipment;
    openForm({
      title: 'Zavodda yuklashni tasdiqlash', submit: 'Tasdiqlash',
      fields: [{ type: 'info', html: `${esc(s.origin?.name)} → ${esc(s.vehicle?.plate_number)}. Yuklangan miqdor umumiy miqdorga (<strong>${s.total_qty}</strong>) teng bo'lishi kerak.` },
        { name: 'loaded_qty', label: 'Yuklangan miqdor', type: 'number', min: 1, required: true, value: s.total_qty }],
      onSubmit: async (v, key) => { await api('POST', `/shipments/${sid()}/dispatch`, v, { idem: key }); toast('Yuklash tasdiqlandi', 'success'); reload(); },
    });
  }

  async function depart() { await act(() => api('POST', `/shipments/${sid()}/depart`), 'Transport yo\'lga chiqdi'); reload(); }

  function statusAction(action) {
    const titles = { delayed: 'Kechikish (Delayed)', exception: 'Muammo (Exception)', cancelled: 'Bekor qilish', resume: 'Davom ettirish' };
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

  function arrive(destId) {
    openForm({
      title: `${dest(destId).city}: transport keldi`, submit: 'Qayd etish',
      fields: [{ name: 'target_minutes', label: 'Maqsadli cross-docking vaqti (daqiqa)', type: 'number', min: 60, max: 180, value: 180, hint: 'Maqsad: 1–3 soat. Oshib ketsa dispetcherga ogohlantirish yuboriladi.' }],
      onSubmit: async (v) => { await api('POST', `/destinations/${destId}/arrive`, v); toast('Kelish qayd etildi', 'success'); reload(); },
    });
  }

  async function unloading(destId) { await act(() => api('POST', `/destinations/${destId}/unloading`), 'Tushirish boshlandi'); reload(); }

  function verify(destId, expected) {
    openForm({
      title: `${dest(destId).city}: qabul qilingan yukni tekshirish`, submit: 'Tasdiqlash',
      fields: [{ type: 'info', html: `Kutilgan: <strong>${expected}</strong>. Sifatli + shikastlangan kutilgandan oshmasligi kerak; farq «yetishmadi» deb hisoblanadi.` },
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

  function newRun(destId) {
    const x = dest(destId);
    const unitKg = Number(state.cache.shipment.product?.unit_weight_kg || 0);
    const pending = x.store_orders.filter((o) => o.status === 'pending');
    openForm({
      title: `${x.city}: kichik transport reysi`, submit: 'Reys yaratish',
      fields: [
        { name: 'vehicle_id', label: 'Kichik transport', type: 'select', options: vehicleOptions(0) },
        { name: 'store_order_ids', label: 'Do\'konlar (belgilash tartibi = yetkazish navbati)', type: 'checks',
          options: pending.map((o) => ({ value: o.id, label: `${o.shop?.name} — ${o.qty} (${(o.qty * unitKg).toLocaleString('ru')} kg)` })),
          hint: 'Sig\'im server tomonida tekshiriladi.' }],
      onSubmit: async (v) => {
        if (!v.store_order_ids.length) throw new Error('Kamida bitta do\'konni belgilang');
        await api('POST', `/destinations/${destId}/runs`, v); toast('Reys yaratildi', 'success'); reload();
      },
    });
  }

  async function cancelRun(runId) { await act(() => api('DELETE', `/runs/${runId}`), 'Reys bekor qilindi'); reload(); }

  function loadRun(runId, qty, plate) {
    openForm({
      title: `Topshirish: cross-dock → ${plate}`, submit: 'Topshirildi',
      fields: [{ type: 'info', html: `Reys buyurtmalari yig'indisi: <strong>${qty}</strong>. Qoldiq avtomatik hisoblanadi.` },
        { name: 'qty', label: 'Topshirilgan miqdor', type: 'number', min: 1, required: true, value: qty }],
      onSubmit: async (v, key) => {
        const res = await api('POST', `/runs/${runId}/load`, v, { idem: key });
        toast(`Topshirildi. Cross-dockda qoldi: ${res.crossdock_remaining_qty}`, 'success');
        (res.warnings || []).forEach((w) => toast(w, 'warn')); reload();
      },
    });
  }

  async function runDepart(runId) { await act(() => api('POST', `/runs/${runId}/depart`), 'Reys yo\'lga chiqdi'); reload(); }

  function deliver(orderId, qty, shop) {
    openForm({
      title: `${shop}: qabulni tasdiqlash`, submit: 'Tasdiqlash',
      fields: [{ type: 'info', html: `Buyurtma: <strong>${qty}</strong>. Kam bo'lsa izoh yozing.` },
        { name: 'delivered_qty', label: 'Qabul qilingan miqdor', type: 'number', min: 0, max: qty, required: true, value: qty },
        { name: 'received_by', label: 'Qabul qilgan shaxs', type: 'text' },
        { name: 'note', label: 'Izoh', type: 'textarea' }],
      onSubmit: async (v, key) => {
        const res = await api('POST', `/store-orders/${orderId}/deliver`, v, { idem: key });
        toast(res.status === 'delivered' ? 'Do\'kon qabul qildi ✓' : 'Qisman/yetkazilmadi deb qayd etildi', res.status === 'delivered' ? 'success' : 'warn');
        (res.warnings || []).forEach((w) => toast(w, 'warn')); reload();
      },
    });
  }

  function adjustOrder(orderId, qty) {
    openForm({
      title: 'Do\'kon buyurtmasini kamaytirish', submit: 'Saqlash', danger: true,
      fields: [{ type: 'info', html: `Kamomad bo'lsa ishlatiladi. Hozirgi: <strong>${qty}</strong>. 0 — buyurtma bekor.` },
        { name: 'qty', label: 'Yangi miqdor', type: 'number', min: 0, max: qty - 1, required: true, value: Math.max(qty - 1, 0) },
        { name: 'reason', label: 'Sabab', type: 'textarea', required: true }],
      onSubmit: async (v) => { await api('PATCH', `/store-orders/${orderId}`, v); toast('Buyurtma o\'zgartirildi', 'success'); reload(); },
    });
  }

  async function audit() {
    const list = await act(() => api('GET', `/shipments/${sid()}/audit`));
    document.getElementById('sdAudit').innerHTML = `<div class="sh" style="margin-top:12px"><div class="sh-title" style="font-size:12px">Audit log</div></div>` +
      list.map((a) => `<div class="sd-hist">${fmtTime(a.created_at)} · <strong>${esc(a.action)}</strong> · ${esc(a.actor_name || a.actor_role || '')}</div>`).join('');
  }

  // ═════════════════════════════════════════════
  // HAMKOR va HAYDOVCHI: faqat biriktirilgan topshiriqlar
  // ═════════════════════════════════════════════
  async function renderTasks(el, r) {
    el.innerHTML = demoBar(r) + '<div class="sd-empty">Yuklanmoqda...</div>';
    try {
      const t = await api('GET', r === 'driver' ? '/driver/tasks' : '/partner/tasks');
      const title = r === 'driver' ? 'Mening topshiriqlarim' : 'Biriktirilgan topshiriqlar';
      el.innerHTML = demoBar(r) + `<div class="sh"><div class="sh-title">${title}</div><button class="btn btn-p btn-sm" onclick="SD.reload()">Yangilash</button></div>
        <div class="sd-muted" style="margin-bottom:10px">Faqat sizga (yoki kompaniyangizga) ruxsat berilgan topshiriqlar ko'rsatiladi.</div>
        ${t.linehaul.map((x) => `<div class="card"><div class="sh"><div class="sh-title">${esc(x.shipment_no)} · Line-haul</div>${badge(STATUS, x.status)}</div>
          <div class="sd-muted">${esc(x.owner_company)} · ${esc(x.product)} · ${x.total_qty} ${esc(x.unit)}</div>
          <div style="font-size:12px;margin:6px 0">${vehicleLine(x.vehicle)}</div>
          <div class="sd-hist">Yuklash: <strong>${esc(x.origin.name)}</strong> · ${esc(x.origin.address || '')}</div>
          ${(x.stops || []).map((st) => `<div class="sd-hist">${st.seq}. <strong>${esc(st.city)}</strong> — ${esc(st.crossdock)} · ${st.qty} ${esc(x.unit)} ${badge(STATUS, st.status)}
            ${st.status === 'in_transit' ? `<button class="btn btn-a btn-sm" style="margin-left:6px" onclick="SD.taskArrive('${st.destination_id}')">Yetib keldim</button>` : ''}</div>`).join('')}
          ${x.status === 'dispatched' ? `<div class="sd-actions"><button class="btn btn-a btn-sm" onclick="SD.taskDepart('${x.shipment_id}')">Yo'lga chiqdim</button></div>` : ''}
        </div>`).join('')}
        ${t.local.map((x) => `<div class="card"><div class="sh"><div class="sh-title">${esc(x.shipment_no)} · ${esc(x.city)} · Reys ${x.run_no}</div>${badge(RUN_STATUS, x.status)}</div>
          <div class="sd-muted">${esc(x.owner_company)} · ${esc(x.product)} · ${x.planned_qty} ${esc(x.unit)} · olish: ${esc(x.pickup.name)}</div>
          <div style="font-size:12px;margin:6px 0">${vehicleLine(x.vehicle)}</div>
          <div class="sd-list">${x.stops.map((st) => `<div class="sd-item"><div class="sd-row">
            <span class="grow"><strong>${st.seq}. ${esc(st.shop_name)}</strong><br><span class="sd-muted">${esc(st.address || '')} · ${esc(st.contact_name || '')} ${esc(st.contact_phone || '')}</span></span>
            <span class="sd-mono">${st.delivered_qty}/${st.qty}</span> ${badge(ORDER_STATUS, st.status)}</div>
            ${st.status === 'loaded' && x.status === 'out_for_delivery' ? `<div class="sd-actions"><button class="btn btn-a btn-sm" onclick="SD.deliver('${st.store_order_id}', ${st.qty}, ${js(st.shop_name)})">Do'kon qabul qildi</button></div>` : ''}
          </div>`).join('')}</div>
          ${x.status === 'loaded' ? `<div class="sd-actions"><button class="btn btn-a btn-sm" onclick="SD.runDepart('${x.run_id}')">Yo'lga chiqdim</button></div>` : ''}
        </div>`).join('')}
        ${!t.linehaul.length && !t.local.length ? '<div class="card"><div class="sd-empty">Sizga biriktirilgan faol topshiriq yo\'q</div></div>' : ''}`;
    } catch (e) {
      el.innerHTML = demoBar(r) + `<div class="card"><div class="sd-warn bad">⚠ ${esc(e.message)}</div></div>`;
    }
  }

  async function taskDepart(id) { await act(() => api('POST', `/shipments/${id}/depart`), 'Yo\'lga chiqish qayd etildi'); reload(); }
  async function taskArrive(destId) { await act(() => api('POST', `/destinations/${destId}/arrive`, {}), 'Yetib kelish qayd etildi'); reload(); }

  // ═════════════════════════════════════════════
  // Kirish nuqtalari
  // ═════════════════════════════════════════════
  const PAGES = {
    'director-distribution': renderManager,
    'dispatcher-distribution': renderManager,
    'logcompany-sdtasks': renderTasks,
    'driver-sdtasks': renderTasks,
  };

  function reload() {
    const pid = typeof page !== 'undefined' ? page : null;
    const fn = PAGES[pid];
    if (!fn) return;
    const el = document.getElementById(`sd-${pid}`);
    if (el) fn(el, pid.split('-')[0]);
  }

  window.SD = {
    onPage(pid) { if (PAGES[pid]) reload(); },
    reload,
    open(id) { state.view = { mode: 'detail', id }; reload(); },
    back() { state.view = { mode: 'list', id: null }; reload(); },
    setDemo(r, tg) { state.demo[r] = Number(tg); delete state.tokens[r]; state.master = null; state.view = { mode: 'list', id: null }; reload(); },
    newShipment, editDestinations, editStoreOrders, assignLinehaul, plan, dispatch, depart, statusAction,
    arrive, unloading, verify, newRun, cancelRun, loadRun, runDepart, deliver, adjustOrder, audit,
    taskDepart, taskArrive,
  };
})();
