// Offline SVG map (schematic): equirectangular projection fitted to the points.
// The fallback of map.js when MapLibre or the tiles cannot load.
// renderSchematicMap(el, { points:[{lat,lng,kind,label,sub,id}], lines:[{pts:[{lat,lng}], style}] })
function renderSchematicMap(el, { points = [], lines = [], pad = 0.12 } = {}) {
  const all = [...points, ...lines.flatMap(l => l.pts)].filter(p => Number.isFinite(p?.lat));
  if (!all.length) { el.innerHTML = ''; return; }
  const W = el.clientWidth || 600, H = el.clientHeight || 260;
  const midLat = all.reduce((a, p) => a + p.lat, 0) / all.length;
  const kx = Math.cos((midLat * Math.PI) / 180);
  const xs = all.map(p => p.lng * kx), ys = all.map(p => p.lat);
  let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const spanX = Math.max(x1 - x0, 0.02), spanY = Math.max(y1 - y0, 0.02);
  const scale = Math.min((W * (1 - 2 * pad)) / spanX, (H * (1 - 2 * pad)) / spanY);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const proj = p => [W / 2 + (p.lng * kx - cx) * scale, H / 2 - (p.lat - cy) * scale];

  const path = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${proj(p).map(n => n.toFixed(1)).join(' ')}`).join('');
  const lineSvg = lines.map(l => {
    const st = l.style === 'linehaul' ? 'stroke="#0F172A" stroke-width="4"' : l.style === 'done' ? 'stroke="#94A3B8" stroke-width="2.5" stroke-dasharray="5 5"' : 'stroke="#1F8A3B" stroke-width="2.5" stroke-dasharray="5 5"';
    return `<path d="${path(l.pts)}" ${st} fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join('');

  const labels = points.map(p => {
    const [x, y] = proj(p);
    const pos = `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px`;
    const sub = p.sub ? ` <small>${esc(p.sub)}</small>` : '';
    if (p.kind === 'origin') return `<span class="city origin" style="${pos}"><i>${icon('wheat')}</i>${esc(p.label)}${sub}</span>`;
    if (p.kind === 'hub') return `<span class="city hub" style="${pos}"><i>${icon('hub')}</i>${esc(p.label)}${sub}</span>`;
    if (p.kind === 'truck') return `<span class="city truck" data-id="${esc(p.id || '')}" style="${pos}"><i>${icon('truck')}</i>${esc(p.label)}${sub}</span>`;
    if (p.kind === 'num') return `<span class="city num${p.done ? ' done' : ''}" style="${pos}"><i>${esc(p.label)}</i>${esc(p.sub || '')}</span>`;
    if (p.kind === 'dot') return `<span class="city dot" style="${pos}" title="${esc(p.label)}"><i></i></span>`;
    return `<span class="city sm" style="${pos}"><i>${icon('store')}</i>${esc(p.label)}${sub}</span>`;
  }).join('');

  el.innerHTML = `<div class="mapbox"><svg class="m" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <rect width="${W}" height="${H}" fill="#F2F5F2"/>
    <path d="M-20 ${H * 0.22} C${W * 0.12} ${H * 0.14} ${W * 0.22} ${H * 0.32} ${W * 0.34} ${H * 0.25} S${W * 0.56} ${H * 0.07} ${W * 0.7} ${H * 0.21} S${W * 0.9} ${H * 0.14} ${W + 20} ${H * 0.25}" stroke="#E4EAE4" stroke-width="44" fill="none"/>
    <path d="M-20 ${H * 0.82} C${W * 0.16} ${H * 0.75} ${W * 0.26} ${H * 0.9} ${W * 0.42} ${H * 0.79} S${W * 0.7} ${H * 0.93} ${W + 20} ${H * 0.75}" stroke="#E4EAE4" stroke-width="54" fill="none"/>
    <path d="M0 ${H * 0.5} L${W} ${H * 0.43} M${W * 0.26} 0 L${W * 0.24} ${H} M${W * 0.62} 0 L${W * 0.66} ${H}" stroke="#fff" stroke-width="6"/>
    ${lineSvg}</svg>${labels}</div>`;

  // Nudge overlapping labels downward so names stay readable.
  const placed = [];
  el.querySelectorAll('.city:not(.dot)').forEach(lab => {
    for (let k = 0; k < 8; k++) {
      const r = lab.getBoundingClientRect();
      const hit = placed.find(p => r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top);
      if (!hit) break;
      lab.style.top = `${parseFloat(lab.style.top) + (hit.bottom - r.top) + 3}px`;
    }
    placed.push(lab.getBoundingClientRect());
  });
}
