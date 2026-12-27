// Records the dealerless walkthrough video with captions.
// Run: node demo/record.js  → demo/out/karvandor-dilersiz-demo.mp4
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { createDemoApp } = require(path.join(__dirname, '..', 'backend', 'src', 'demo'));
const CAPTIONS = require('./captions');

const OUT = path.join(__dirname, 'out');
const W = 1440, H = 900;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Caption overlay: bottom bar on desktop pages, side panel next to the phone.
const OVERLAY = `(() => {
  const draw = () => {
    const c = JSON.parse(localStorage.getItem('kvCaption') || 'null');
    document.querySelector('#kv-cap')?.remove();
    if (!c || !document.body) return;
    const phone = document.body.classList.contains('phone-stage');
    const el = document.createElement('div');
    el.id = 'kv-cap';
    el.style.cssText = phone
      ? 'position:fixed;left:64px;top:50%;transform:translateY(-50%);width:400px;z-index:99999;'
      : 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);width:min(1040px,86vw);z-index:99999;';
    el.innerHTML = '<div style="display:flex;gap:16px;align-items:' + (phone ? 'flex-start;flex-direction:column' : 'center') + ';background:#fff;border:1px solid #E6E8EC;border-radius:18px;padding:18px 22px;box-shadow:0 18px 48px -12px rgba(15,23,42,.35);font-family:DM Sans,system-ui,sans-serif">'
      + '<span style="flex-shrink:0;font-family:DM Mono,monospace;font-size:14px;font-weight:500;color:#166534;background:#EAF6ED;border:1px solid #BFE3C8;border-radius:9px;padding:5px 10px">' + c.n + ' / ' + c.total + '</span>'
      + '<span style="font-size:' + (phone ? 24 : 22) + 'px;line-height:1.35;font-weight:600;color:#0F172A;letter-spacing:-.01em">' + c.text + '</span></div>';
    document.body.appendChild(el);
  };
  window.addEventListener('DOMContentLoaded', draw);
  window.addEventListener('storage', draw);
  window.__kvCap = draw;
})();`;

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const demo = createDemoApp();
  const server = demo.app.listen(0);
  await new Promise(r => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const api = async (as, method, p, body) => {
    const r = await fetch(base + '/api/dl' + p, { method, headers: { 'content-type': 'application/json', ...(as ? { 'x-demo-user': as } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${await r.text()}`);
    return r.json();
  };
  const tick = minutes => api(null, 'POST', '/demo/tick', { minutes });

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: OUT, size: { width: W, height: H } } });
  await context.addInitScript(OVERLAY);
  // Pages load Telegram's Mini App SDK; in the demo it is not needed (and may be unreachable).
  await context.route(/telegram\.org/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));

  const go = async url => { await page.goto(base + url, { waitUntil: 'networkidle' }); await sleep(600); };
  const caption = async n => {
    await page.evaluate(([n, total, text]) => { localStorage.setItem('kvCaption', JSON.stringify({ n, total, text })); window.__kvCap(); }, [n, CAPTIONS.length, CAPTIONS[n - 1]]);
  };
  const click = async (sel, wait = 1400) => { await page.locator(sel).first().click(); await sleep(wait); };

  try {
    // 1. Orders
    await go('/zavod.html?as=u-zavod');
    await caption(1);
    await sleep(5500);

    // 2. Shipment + automatic route
    await caption(2);
    await sleep(1500);
    await click('#create', 5500);

    // 3. Dispatcher sees automatic assignment
    await caption(3);
    await go('/dispecher.html?as=u-disp-sam&tp=tp-sam');
    await sleep(5500);

    // 4. Dispatcher confirms; Qarshi dispatcher confirms in background; factory starts
    await caption(4);
    for (let i = 0; i < 3; i++) await click('[data-confirm]', 1300);
    const q = await api('u-disp-qar', 'GET', '/dispatch/tp-qar');
    for (const x of q.lastmile) await api('u-disp-qar', 'POST', `/legs/${x.leg.id}/confirm`);
    await caption(4);
    await go('/zavod.html?as=u-zavod');
    await sleep(1200);
    await click('#start', 2500);

    // 5. Fura on the road; alert one hour before Samarqand
    await caption(5);
    for (let i = 0; i < 6; i++) { await tick(10); await sleep(500); }
    for (let k = 0; k < 40; k++) {
      const s = await api(null, 'GET', '/demo/state');
      if (s.notifications.length >= 3) break;
      await tick(5);
    }
    await sleep(1200);
    await caption(5);
    await go('/kichik.html?as=u-sanjar');
    await sleep(5500);

    // 6. Handoff at the Samarqand cross-dock
    const fura = await api('u-fura', 'GET', '/driver/legs');
    const samStop = fura[0].stops.find(s => s.transfer_point_id === 'tp-sam');
    for (let k = 0; k < 30; k++) {
      const legs = await api('u-fura', 'GET', '/driver/legs');
      if (legs[0].position.atStopSeq === samStop.seq) break;
      await tick(5);
    }
    await caption(6);
    await go('/fura.html?as=u-fura');
    await sleep(2500);
    for (let i = 0; i < 3; i++) await click('[data-h]', 1300);
    for (const h of samStop.handoffs.filter(h => h.lastmile.driver.id !== 'u-sanjar')) await api(h.lastmile.driver.id, 'POST', `/handoffs/${h.id}/confirm`);
    await caption(6);
    await go('/kichik.html?as=u-sanjar');
    await sleep(1500);
    await click('#take', 3000);

    // 7. Small truck drives to the first shop
    await caption(7);
    const sanjar = await api('u-sanjar', 'GET', '/driver/legs');
    const nodStop = sanjar[0].stops.find(s => s.shop_id === 'shop-nodira');
    const half = Math.max(2, Math.round((Date.parse(nodStop.eta) - Date.parse((await api(null, 'GET', '/demo/state')).now)) / 60000 / 2));
    for (let i = 0; i < 6; i++) { await tick(Math.ceil(half / 6)); await sleep(800); }

    // 8. Shop sees the truck and its regional ad
    await caption(8);
    await go('/dokon.html?as=u-shop-nodira');
    for (let i = 0; i < 5; i++) { await tick(Math.ceil(half / 5)); await sleep(1100); }
    for (let k = 0; k < 20; k++) {
      const legs = await api('u-sanjar', 'GET', '/driver/legs');
      if (legs[0].position.atStopSeq === nodStop.seq) break;
      await tick(2);
    }
    await sleep(1500);

    // 9. Delivered; shop counts and accepts (1 bag short)
    await caption(9);
    await go('/kichik.html?as=u-sanjar');
    await sleep(1500);
    await click('[data-stop]', 2000);
    await caption(9);
    await go('/dokon.html?as=u-shop-nodira');
    await sleep(2000);
    await click('a.big-btn', 1500);
    await caption(9);
    await sleep(1500);
    await click('[data-f="received"][data-d="-1"]', 2200);
    await click('#ok', 3500);

    // 10. Everyone else confirms; shipment completes
    let furaNow = await api('u-fura', 'GET', '/driver/legs');
    const qarSeq = furaNow[0].stops.find(s => s.transfer_point_id === 'tp-qar').seq;
    for (let k = 0; k < 60 && furaNow[0].position.atStopSeq !== qarSeq; k++) {
      await tick(5);
      furaNow = await api('u-fura', 'GET', '/driver/legs');
    }
    for (const st of furaNow[0].stops) for (const h of st.handoffs) {
      if (!h.linehaul_confirmed_at) await api('u-fura', 'POST', `/handoffs/${h.id}/confirm`);
      if (!h.lastmile_confirmed_at) await api(h.lastmile.driver.id, 'POST', `/handoffs/${h.id}/confirm`);
    }
    const sh = (await api('u-zavod', 'GET', '/shipments'))[0];
    for (const leg of sh.legs.filter(l => l.kind === 'lastmile')) {
      for (const st of leg.stops) {
        const d = sh.deliveries.find(x => x.stop_id === st.id);
        if (d.status === 'accepted') continue;
        if (st.status !== 'done') await api(leg.driver.id, 'POST', `/stops/${st.id}/delivered`);
        await api(`u-${d.shop_id}`, 'POST', `/deliveries/${d.id}/confirm`, { items: d.items.map(i => ({ product_id: i.product_id, received: i.ordered, damaged: 0 })) });
      }
      await tick(20);
    }
    await caption(10);
    await go('/zavod.html?as=u-zavod');
    await sleep(6500);
  } finally {
    const video = page.video();
    await context.close();
    await browser.close();
    server.close();
    const webm = await video.path();
    const mp4 = path.join(OUT, 'karvandor-dilersiz-demo.mp4');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
    fs.rmSync(webm);
    console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
    console.log(mp4);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
