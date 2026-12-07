/**
 * Marketplace (sotuvchi) va Hududiy reklama (Superadmin) — admin panel sahifalari.
 *
 * Backend: /api/v1/marketplace (ruxsat, holat o'tishlari va audit serverda).
 *  - director / dispatcher → «Marketplace»: do'kon buyurtmalari (qabul, transport biriktirish, bekor qilish),
 *    mahsulotlar, yetkazish hududlari va shartlari
 *  - superadmin → «Hududiy reklama»: bannerlar, hududlar, muddat, holat, do'kon ko'rinishi (preview)
 * Uslublar: distribution.css (.sd-*) + marketplace.css (.mp-*). Mavjud shell: toast(), closeMod(), global role/page.
 */
(function () {
  'use strict';
  const BASE = (window.KARVANDOR_API_URL || localStorage.getItem('kv_api_url') ||
    (window.KARVANDOR_CONFIG ? location.origin : 'http://localhost:3000')).replace(/\/$/, '');
  const API = BASE + '/api/v1/marketplace';
  const DEMO_USERS = { director: 900000001, dispatcher: 900000002, superadmin: 900000099 };
  const PAGES = { 'director-marketplace': 'supplier', 'dispatcher-marketplace': 'supplier', 'superadmin-ads': 'ads' };

  const ORDER_ST = { new: ['Yangi', 'warn'], accepted: ['Qabul qilindi', 'idle'], out_for_delivery: ["Yo'lda", ''], arrived: ['Yetib keldi', ''],
    received: ['Qabul qilindi (do\'kon)', 'ok'], partial: ['Qisman qabul', 'warn'], rejected: ['Rad etildi', 'bad'], cancelled: ['Bekor', 'bad'] };
  const AD_ST = { live: ['Faol', 'ok'], scheduled: ['Rejada', 'idle'], paused: ["To'xtatilgan", 'warn'], ended: ['Tugagan', 'idle'] };
  const CATS = { un: 'Un va don', yog: "Yog'lar", sut: 'Sut mahsulotlari', shakar: 'Shakar, tuz', choy: 'Choy, qahva', non: 'Non, pechene', boshqa: 'Boshqa' };
  const TONES = { primary: ['#1e3a4a', '#f2f6f8'], light: ['#e8ecef', '#1e3a4a'], accent: ['#2a7d5f', '#ffffff'] };

  const state = { tokens: {}, tab: 'orders', data: null, ads: null, preview: null, previewRegion: null };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n = (v) => Number(v || 0).toLocaleString('ru-RU');
  const st = (map, s) => { const [l, c] = map[s] || [s, 'idle']; return `<span class="sd-st ${c}">${esc(l)}</span>`; };
  const pad = (x) => String(x).padStart(2, '0');
  const fmt = (t) => { if (!t) return '—'; const d = new Date(t); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const ago = (t) => { const m = Math.round((Date.now() - new Date(t)) / 60000); return m < 1 ? 'hozirgina' : m < 60 ? `${m} daq oldin` : `${Math.round(m / 60)} soat oldin`; };
  const currentRole = () => (typeof role !== 'undefined' ? role : 'dispatcher');
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

  async function login(r) {
    // DEMO rejimida (server sozlamasi) Telegram ichida ham demo foydalanuvchi: rol almashtirgich ishlaydi
    let initData = window.KARVANDOR_CONFIG?.demo ? null : window.Telegram?.WebApp?.initData;
    if (!initData) {
      const tg = DEMO_USERS[r] || DEMO_USERS.dispatcher;
      initData = `user=${encodeURIComponent(JSON.stringify({ id: tg, first_name: 'Demo' }))}&auth_date=${Math.floor(Date.now() / 1000)}&hash=demo`;
    }
    const res = await fetch(`${BASE}/api/auth/telegram`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initData, botType: 'admin' }) });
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
  const el = () => document.getElementById(`mp-${typeof page !== 'undefined' ? page : ''}`);

  // ── Modal (mavjud .modal-bg uslubida) ──
  function modal(title, html, onSubmit, submit = 'Saqlash', wide = false) {
    let m = document.getElementById('mpModal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal-bg sd'; m.id = 'mpModal';
      document.body.appendChild(m);
    }
    m.innerHTML = `<div class="modal fadein" style="${wide ? 'max-width:560px' : ''}">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;gap:10px">
        <h3 style="font-size:15px;font-weight:700;color:var(--sd-ink)">${esc(title)}</h3>
        <button type="button" class="sd-btn sm" onclick="closeMod('mpModal')">✕</button></div>
      <form id="mpForm" autocomplete="off" style="max-height:70vh;overflow-y:auto">${html}
        <div class="sd-err" id="mpErr"></div>
        <div style="display:flex;gap:8px;margin-top:12px;justify-content:flex-end">
          <button type="button" class="sd-btn" onclick="closeMod('mpModal')">Bekor</button>
          <button type="submit" class="sd-btn primary" id="mpOk">${esc(submit)}</button></div></form></div>`;
    const form = m.querySelector('form');
    form.onsubmit = async (e) => {
      e.preventDefault();
      const ok = document.getElementById('mpOk'), err = document.getElementById('mpErr');
      ok.disabled = true;
      try { await onSubmit(form); closeMod('mpModal'); }
      catch (ex) { err.textContent = ex.message; err.style.display = 'block'; }
      finally { ok.disabled = false; }
    };
    m.classList.add('open');
    return form;
  }
  const field = (label, input, hint = '') => `<div class="ffield"><label class="flabel">${esc(label)}</label>${input}${hint ? `<div class="sd-dim" style="margin-top:4px">${hint}</div>` : ''}</div>`;

  // Hudud tanlash daraxti: viloyat (butun) yoki alohida tumanlar
  function regionTree(regions, selected, name) {
    const has = (p, d) => selected.some((z) => z.province === p && (z.district || null) === (d || null));
    return `<div class="mp-regtree">${Object.entries(regions).map(([p, ds]) => `<div class="mp-prov">
      <label class="sd-check"><input type="checkbox" name="${name}" value="${esc(p)}|" ${has(p, null) ? 'checked' : ''}
        onchange="this.closest('.mp-prov').querySelectorAll('.mp-ds input').forEach(i=>{i.disabled=this.checked;if(this.checked)i.checked=false})"> <b>${esc(p)}</b> <span class="sd-dim">— butun viloyat</span></label>
      <div class="mp-ds">${ds.map((d) => `<label class="sd-check"><input type="checkbox" name="${name}" value="${esc(p)}|${esc(d)}" ${has(p, d) ? 'checked' : ''} ${has(p, null) ? 'disabled' : ''}> ${esc(d)}</label>`).join('')}</div></div>`).join('')}</div>`;
  }
  const readRegions = (form, name) => [...form.querySelectorAll(`input[name="${name}"]:checked`)].map((i) => {
    const [province, district] = i.value.split('|'); return { province, district: district || null };
  });
  const regionText = (zs) => zs.map((z) => z.district || `${z.province} (butun)`).join(', ') || '—';

  async function reload() {
    const pid = typeof page !== 'undefined' ? page : '';
    const box = el(); if (!box) return;
    if (!box.innerHTML) box.innerHTML = '<div class="sd"><div class="sd-empty">Yuklanmoqda…</div></div>';
    try {
      if (PAGES[pid] === 'supplier') { state.data = await api('GET', '/supplier'); renderSupplier(box); }
      else { state.ads = await api('GET', '/admin/ads'); if (state.previewRegion) await loadPreview(); renderAds(box); }
    } catch (e) {
      box.innerHTML = `<div class="sd"><div class="sd-panel"><div class="sd-pb"><b>Ma'lumot yuklanmadi:</b> ${esc(e.message)}
        <div class="sd-dim" style="margin-top:8px">Server ishlayotganini tekshiring (${esc(BASE)}).</div>
        <button class="sd-btn" style="margin-top:10px" onclick="MP.reload()">Qayta urinish</button></div></div></div>`;
    }
  }

  // ════════ Sotuvchi: Marketplace ════════
  function renderSupplier(box) {
    const d = state.data, orders = d.orders, open = orders.filter((o) => ['new', 'accepted', 'out_for_delivery', 'arrived'].includes(o.status));
    const tabs = [['orders', 'Buyurtmalar', open.length], ['products', 'Mahsulotlar', d.products.length], ['zones', 'Hududlar va shartlar', d.zones.length]];
    let body = '';
    if (state.tab === 'orders') {
      body = `<div class="sd-panel"><div class="sd-pb flush sd-scroll"><table class="sd-table"><thead><tr>
        <th>Buyurtma</th><th>Do'kon</th><th>Hudud</th><th class="num">Summa</th><th>Yetkazish</th><th>Holat</th><th>Transport</th><th></th></tr></thead><tbody>
        ${orders.map((o) => `<tr>
          <td><a class="sd-btn link" onclick="MP.order('${o.id}')"><span class="sd-mono">${esc(o.order_no)}</span></a><div class="sd-dim">${fmt(o.created_at)}</div></td>
          <td>${esc(o.shop.name)}<div class="sd-dim">${esc(o.shop.phone || '')}</div></td>
          <td>${esc(o.shop.district)}</td><td class="num">${n(o.total_sum)}</td><td>${esc(o.delivery_date || '—')}</td>
          <td>${st(ORDER_ST, o.status)}${o.handed_over_at ? '<div class="sd-dim">topshirildi</div>' : ''}</td>
          <td>${o.vehicle ? `<span class="sd-plate">${esc(o.vehicle.plate_number)}</span><div class="sd-dim">${esc(o.driver?.name || '')}</div>` : '<span class="sd-dim">—</span>'}
            ${o.position ? `<div class="sd-dim">📍 ${ago(o.position.recorded_at)}</div>` : ''}</td>
          <td class="num"><div class="sd-actions" style="justify-content:flex-end">
            ${o.status === 'new' ? `<button class="sd-btn sm" onclick="MP.accept('${o.id}')">Qabul qilish</button>` : ''}
            ${['new', 'accepted'].includes(o.status) ? `<button class="sd-btn sm primary" onclick="MP.assign('${o.id}')">Transport</button>
              <button class="sd-btn sm danger" onclick="MP.cancel('${o.id}')">Bekor</button>` : ''}</div></td></tr>`).join('')
        || '<tr><td colspan="8" class="sd-dim">Hali buyurtma yo\'q. Do\'konlar Do\'kon Mini App orqali buyurtma beradi.</td></tr>'}
        </tbody></table></div></div>`;
    } else if (state.tab === 'products') {
      body = `<div class="sd-panel"><div class="sd-ph"><h3>Katalog</h3><button class="sd-btn sm primary" onclick="MP.product()">+ Mahsulot</button></div>
        <div class="sd-pb flush sd-scroll"><table class="sd-table"><thead><tr><th>Nomi</th><th>Qadoq</th><th>Kategoriya</th><th class="num">Narx</th><th class="num">Eski narx</th><th>Holat</th><th></th></tr></thead><tbody>
        ${d.products.map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.pack)}</td><td>${esc(CATS[p.category] || p.category)}</td>
          <td class="num">${n(p.price)}</td><td class="num">${p.old_price ? n(p.old_price) : '—'}</td>
          <td>${p.is_active ? '<span class="sd-st ok">Sotuvda</span>' : '<span class="sd-st idle">Yashirin</span>'}</td>
          <td class="num"><button class="sd-btn sm" onclick="MP.product('${p.id}')">Tahrirlash</button></td></tr>`).join('')
        || '<tr><td colspan="7" class="sd-dim">Mahsulot yo\'q</td></tr>'}</tbody></table></div></div>`;
    } else {
      const p = d.profile || {};
      body = `<div class="sd-panel"><div class="sd-ph"><h3>Yetkazish shartlari va hududlari</h3><button class="sd-btn sm primary" onclick="MP.zones()">O'zgartirish</button></div>
        <div class="sd-pb"><div class="sd-kv">
          <div><span class="sd-dim">Yetkazish kunlari</span><div>${esc(p.delivery_days || '—')}</div></div>
          <div><span class="sd-dim">Minimal buyurtma</span><div>${n(p.min_order_sum)} so'm</div></div>
          <div><span class="sd-dim">Hududlar</span><div>${esc(regionText(d.zones))}</div></div></div>
          <div class="sd-dim" style="margin-top:10px">Faqat shu hududlardagi do'konlar katalogingizni, takliflaringizni va reklamangizni ko'radi.</div></div></div>`;
    }
    box.innerHTML = `<div class="sd">
      <div class="sd-head"><div><h2>Marketplace</h2><div class="sd-sub">Do'konlardan kelgan buyurtmalar · ${open.length} ta ochiq</div></div><div class="sd-spacer"></div>
        <button class="sd-btn" onclick="MP.reload()">Yangilash</button></div>
      <div class="sd-tabs">${tabs.map(([k, l, c]) => `<button class="sd-tab ${state.tab === k ? 'on' : ''}" onclick="MP.tab('${k}')">${l}<span class="n">${c}</span></button>`).join('')}</div>
      ${body}</div>`;
  }
  function orderView(id) {
    const o = state.data.orders.find((x) => x.id === id);
    modal(`${o.order_no} · ${o.shop.name}`, `
      <div class="sd-dim" style="margin-bottom:8px">${esc(o.shop.address || '')}, ${esc(o.shop.district)} · ${esc(o.shop.phone || '')}</div>
      <table class="sd-table"><thead><tr><th>Mahsulot</th><th class="num">Buyurtma</th><th class="num">Qabul</th><th>Holat</th></tr></thead><tbody>
      ${o.lines.map((l) => `<tr><td>${esc(l.name)}<div class="sd-dim">${esc(l.pack)} · ${n(l.price)}</div></td><td class="num">${l.qty}</td>
        <td class="num">${l.received_qty ?? '—'}</td><td>${l.condition ? esc({ ok: 'Yaxshi', short: 'Kam', damaged: 'Shikast' }[l.condition]) : ''}</td></tr>`).join('')}</tbody></table>
      <div style="margin-top:10px">${o.events.map((e) => `<div class="sd-dim">${fmt(e.at)} · ${esc((ORDER_ST[e.to] || [e.to])[0])}${e.reason ? ` — ${esc(e.reason)}` : ''}</div>`).join('')}</div>`,
    async () => {}, 'Yopish');
  }
  async function accept(id) {
    try { await api('POST', `/supplier/orders/${id}/accept`); toast('Buyurtma qabul qilindi', 'success'); reload(); } catch (e) { toast(e.message, 'danger'); }
  }
  function assign(id) {
    const vs = state.data.vehicles;
    modal('Transport biriktirish', field('Transport va haydovchi', `<select class="finput" name="v">${vs.map((v) =>
      `<option value="${v.id}">${esc(v.plate_number)} · ${esc(v.model || '')} · ${esc(v.driver)}</option>`).join('')}</select>`,
      "Biriktirilgach buyurtma «Yo'lda» bo'ladi va haydovchi ilovasida ko'rinadi; do'kon haydovchini xaritada kuzatadi."),
    async (f) => { await api('POST', `/supplier/orders/${id}/assign`, { vehicle_id: f.elements.v.value }); toast("Transport biriktirildi, buyurtma yo'lda", 'success'); reload(); },
    'Biriktirish');
  }
  function cancel(id) {
    modal('Buyurtmani bekor qilish', field('Sabab', '<textarea class="finput" name="r" rows="2" required></textarea>'),
      async (f) => { await api('POST', `/supplier/orders/${id}/cancel`, { reason: f.elements.r.value.trim() }); toast('Bekor qilindi', 'success'); reload(); }, 'Bekor qilish');
  }
  function product(id) {
    const p = id ? state.data.products.find((x) => x.id === id) : { is_active: true, category: 'un' };
    modal(id ? 'Mahsulotni tahrirlash' : 'Yangi mahsulot', `
      ${field('Nomi', `<input class="finput" name="name" value="${esc(p.name || '')}" maxlength="120" required>`)}
      ${field('Qadoq', `<input class="finput" name="pack" value="${esc(p.pack || '')}" maxlength="60" placeholder="50 kg qop" required>`)}
      ${field('Kategoriya', `<select class="finput" name="category">${Object.entries(CATS).map(([k, l]) => `<option value="${k}" ${p.category === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      <div style="display:flex;gap:10px">${field("Narx, so'm", `<input class="finput" name="price" type="number" min="1" value="${p.price || ''}" required>`)}
      ${field('Eski narx (chegirma)', `<input class="finput" name="old_price" type="number" min="1" value="${p.old_price || ''}">`)}</div>
      <label class="sd-check"><input type="checkbox" name="is_active" ${p.is_active ? 'checked' : ''}> Sotuvda (do'konlarga ko'rinadi)</label>`,
    async (f) => {
      const v = (k) => f.elements[k].value.trim();
      await api('POST', '/supplier/products', { id: id || null, name: v('name'), pack: v('pack'), category: v('category'), price: v('price'),
        old_price: v('old_price') || null, is_active: f.elements.is_active.checked });
      toast('Saqlandi', 'success'); reload();
    });
  }
  function zones() {
    const d = state.data, p = d.profile || {};
    modal('Yetkazish hududlari va shartlari', `
      <div style="display:flex;gap:10px">${field('Yetkazish kunlari', `<input class="finput" name="days" value="${esc(p.delivery_days || 'Har kuni')}" maxlength="60">`)}
      ${field("Minimal buyurtma, so'm", `<input class="finput" name="min" type="number" min="0" value="${p.min_order_sum || 0}">`)}</div>
      ${field('Qaysi hududlarga yetkazasiz', regionTree(d.regions, d.zones, 'z'))}`,
    async (f) => {
      await api('PUT', '/supplier/settings', { delivery_days: f.elements.days.value.trim(), min_order_sum: f.elements.min.value, zones: readRegions(f, 'z') });
      toast('Saqlandi', 'success'); reload();
    }, 'Saqlash', true);
  }

  // ════════ Superadmin: hududiy reklama ════════
  async function loadPreview() {
    const [p, d] = state.previewRegion;
    state.preview = await api('GET', `/admin/ads/preview?province=${encodeURIComponent(p)}&district=${encodeURIComponent(d)}`);
  }
  function adCard(a) {
    const [bg, fg] = TONES[a.tone] || TONES.primary;
    return `<div class="mp-ad" style="background:${bg};color:${fg}"><span class="mp-lbl">REKLAMA</span><div style="flex:1;min-width:0">
      <div class="mp-adv">${esc(a.advertiser)}</div><div class="mp-ttl">${esc(a.title)}</div><div class="mp-txt">${esc(a.body || '')}</div>
      ${a.cta ? `<span class="mp-cta">${esc(a.cta)}</span>` : ''}</div>${a.image_data ? `<img src="${a.image_data}" alt="">` : ''}</div>`;
  }
  function renderAds(box) {
    const d = state.ads, live = d.ads.filter((a) => a.state === 'live');
    const regions = d.regions, [pp, pd] = state.previewRegion || [Object.keys(regions)[0], regions[Object.keys(regions)[0]][0]];
    box.innerHTML = `<div class="sd">
      <div class="sd-head"><div><h2>Hududiy reklama</h2><div class="sd-sub">Ishlab chiqaruvchilar bannerlari · faqat tanlangan hududdagi do'konlar ko'radi</div></div><div class="sd-spacer"></div>
        <button class="sd-btn" onclick="MP.reload()">Yangilash</button><button class="sd-btn primary" onclick="MP.ad()">+ Yangi reklama</button></div>
      <div class="sd-kpis mp-kpis">
        <div class="sd-kpi"><div class="sd-dim">Faol bannerlar</div><b class="sd-mono">${live.length}</b></div>
        <div class="sd-kpi"><div class="sd-dim">Jami bannerlar</div><b class="sd-mono">${d.ads.length}</b></div>
        <div class="sd-kpi"><div class="sd-dim">Ko'rishlar</div><b class="sd-mono">${n(d.ads.reduce((s, a) => s + a.views, 0))}</b></div>
        <div class="sd-kpi"><div class="sd-dim">Bosishlar</div><b class="sd-mono">${n(d.ads.reduce((s, a) => s + a.clicks, 0))}</b></div>
        <div class="sd-kpi"><div class="sd-dim">Ro'yxatdagi do'konlar</div><b class="sd-mono">${d.shops_total}</b></div></div>
      <div class="sd-grid">
        <div class="sd-panel"><div class="sd-ph"><h3>Bannerlar</h3></div><div class="sd-pb flush sd-scroll"><table class="sd-table"><thead><tr>
          <th>Reklama</th><th>Hududlar</th><th>Muddat</th><th class="num">Qamrov</th><th class="num">Ko'r. / bos.</th><th>Holat</th><th></th></tr></thead><tbody>
          ${d.ads.map((a) => `<tr><td><span class="sd-mono sd-dim">${esc(a.ad_no)}</span> <b>${esc(a.title)}</b><div class="sd-dim">${esc(a.advertiser)}</div></td>
            <td style="max-width:200px">${esc(regionText(a.regions))}</td><td class="sd-dim" style="white-space:nowrap">${esc(a.starts_on)}<br>${esc(a.ends_on)}</td>
            <td class="num">${a.reach} do'kon</td><td class="num">${n(a.views)} / ${n(a.clicks)}</td><td>${st(AD_ST, a.state)}</td>
            <td class="num"><div class="sd-actions" style="justify-content:flex-end"><button class="sd-btn sm" onclick="MP.ad('${a.id}')">Tahrirlash</button>
              <button class="sd-btn sm" onclick="MP.adStatus('${a.id}','${a.status === 'active' ? 'paused' : 'active'}')">${a.status === 'active' ? "To'xtatish" : 'Yoqish'}</button>
              <button class="sd-btn sm danger" onclick="MP.adDelete('${a.id}','${esc(a.ad_no)}')">O'chirish</button></div></td></tr>`).join('')
          || '<tr><td colspan="7" class="sd-dim">Reklama yo\'q</td></tr>'}</tbody></table></div></div>
        <div class="sd-panel"><div class="sd-ph"><h3>Do'kon nima ko'radi</h3></div><div class="sd-pb">
          <div style="display:flex;gap:8px;margin-bottom:10px">
            <select class="finput" id="mpPrevP" onchange="MP.previewProv(this.value)">${Object.keys(regions).map((p) => `<option ${p === pp ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
            <select class="finput" id="mpPrevD" onchange="MP.preview()">${regions[pp].map((x) => `<option ${x === pd ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
          <div id="mpPrev">${state.preview ? (state.preview.map(adCard).join('') || '<div class="sd-empty">Bu hududdagi do\'konlarga hozir faol banner ko\'rinmaydi</div>')
            : '<div class="sd-dim">Hududni tanlang</div>'}</div></div></div>
      </div></div>`;
    if (!state.preview) preview();
  }
  async function preview() {
    const p = document.getElementById('mpPrevP')?.value, d = document.getElementById('mpPrevD')?.value;
    if (!p || !d) return;
    state.previewRegion = [p, d];
    try { await loadPreview(); renderAds(el()); } catch (e) { toast(e.message, 'danger'); }
  }
  function previewProv(p) {
    const d = state.ads.regions[p][0];
    state.previewRegion = [p, d]; state.preview = null;
    renderAds(el());
  }
  function ad(id) {
    const d = state.ads;
    const today = new Date().toISOString().slice(0, 10), month = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const a = id ? d.ads.find((x) => x.id === id) : { tone: 'primary', status: 'active', starts_on: today, ends_on: month, regions: [] };
    let img = a.image_data || '';
    const form = modal(id ? `Reklamani tahrirlash · ${a.ad_no}` : 'Yangi reklama', `
      ${field('Reklama beruvchi (ishlab chiqaruvchi)', `<select class="finput" name="adv">${d.advertisers.map((c) => `<option value="${c.id}" ${c.id === a.advertiser_company_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`,
        'Tugma do\'konni shu sotuvchi katalogiga olib boradi')}
      ${field('Sarlavha (40 belgigacha)', `<input class="finput" name="title" maxlength="40" value="${esc(a.title || '')}" required>`)}
      ${field('Matn (110 belgigacha)', `<textarea class="finput" name="body" maxlength="110" rows="2">${esc(a.body || '')}</textarea>`)}
      <div style="display:flex;gap:10px">${field('Tugma matni', `<input class="finput" name="cta" maxlength="22" value="${esc(a.cta || '')}">`)}
      ${field('Fon', `<select class="finput" name="tone">${[['primary', "To'q ko'k"], ['light', 'Och'], ['accent', 'Yashil']].map(([k, l]) => `<option value="${k}" ${a.tone === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}</div>
      ${field('Rasm (ixtiyoriy, 500 KB gacha)', `<input class="finput" type="file" name="img" accept="image/jpeg,image/png,image/webp"><label class="sd-check"><input type="checkbox" name="noimg"> Rasmni olib tashlash</label>`)}
      <div style="display:flex;gap:10px">${field('Boshlanish', `<input class="finput" type="date" name="s" value="${esc(a.starts_on)}" required>`)}
      ${field('Tugash', `<input class="finput" type="date" name="e" value="${esc(a.ends_on)}" required>`)}
      ${field('Holat', `<select class="finput" name="st"><option value="active" ${a.status === 'active' ? 'selected' : ''}>Faol</option><option value="paused" ${a.status === 'paused' ? 'selected' : ''}>To'xtatilgan</option></select>`)}</div>
      ${field("Hududlar (qaysi do'konlar ko'radi)", regionTree(d.regions, a.regions, 'reg'))}
      <div class="sd-dim" id="mpReach"></div>`,
    async (f) => {
      const v = (k) => f.elements[k].value.trim();
      const body = { advertiser_company_id: v('adv'), link_company_id: v('adv'), title: v('title'), body: v('body') || null, cta: v('cta') || null,
        tone: v('tone'), image_data: f.elements.noimg.checked ? null : (img || null), starts_on: v('s'), ends_on: v('e'), status: v('st'), regions: readRegions(f, 'reg') };
      if (id) await api('PUT', `/admin/ads/${id}`, body); else await api('POST', '/admin/ads', body, { idem: uid() });
      toast('Reklama saqlandi', 'success'); state.preview = null; reload();
    }, 'Saqlash', true);
    form.elements.img.onchange = () => {
      const file = form.elements.img.files[0]; if (!file) return;
      if (file.size > 500 * 1024) { toast('Rasm 500 KB dan katta', 'danger'); form.elements.img.value = ''; return; }
      const r = new FileReader(); r.onload = () => { img = r.result; }; r.readAsDataURL(file);
    };
    const reach = () => {
      const regs = readRegions(form, 'reg'); const by = d.shops_by_district || {};
      const cnt = Object.entries(by).reduce((s, [dist, c]) => s + (regs.some((z) => z.district === dist ||
        (!z.district && (d.regions[z.province] || []).includes(dist))) ? c : 0), 0);
      document.getElementById('mpReach').textContent = `Qamrov: ${cnt} ta ro'yxatdagi do'kon`;
    };
    form.addEventListener('change', reach); reach();
  }
  async function adStatus(id, s) {
    try { await api('POST', `/admin/ads/${id}/status`, { status: s }); state.preview = null; reload(); } catch (e) { toast(e.message, 'danger'); }
  }
  function adDelete(id, no) {
    modal(`${no} ni o'chirish`, '<div class="sd-info">Reklama butunlay o\'chiriladi. Amal audit jurnalida qoladi.</div>',
      async () => { await api('DELETE', `/admin/ads/${id}`); toast("O'chirildi", 'success'); state.preview = null; reload(); }, "O'chirish");
  }

  window.MP = {
    onPage(pid) { if (PAGES[pid]) reload(); },
    reload, tab(t) { state.tab = t; renderSupplier(el()); },
    order: orderView, accept, assign, cancel, product, zones, ad, adStatus, adDelete, preview, previewProv,
  };
})();
