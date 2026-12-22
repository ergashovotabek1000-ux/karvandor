// Smoke test for the dealerless demo pages: each page renders real data and
// throws no console/page errors. Run: node demo/smoke.js
const path = require('path');
const { chromium } = require('playwright');
const { createDemoApp } = require(path.join(__dirname, '..', 'backend', 'src', 'demo'));

async function main() {
  const demo = createDemoApp();
  const server = demo.app.listen(0);
  await new Promise(r => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const api = async (as, method, p, body) => {
    const r = await fetch(base + '/api/dl' + p, { method, headers: { 'content-type': 'application/json', ...(as ? { 'x-demo-user': as } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${await r.text()}`);
    return r.json();
  };
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));

  const failures = [];
  async function check(url, texts, label = url) {
    await page.goto(base + url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    const body = await page.locator('body').innerText();
    for (const t of texts) if (!body.toLowerCase().includes(t.toLowerCase())) failures.push(`${label}: missing «${t}»`);
    if (errors.length) failures.push(`${label}: errors ${errors.splice(0).join(' | ')}`);
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, label.replace(/\W+/g, '_') + '.png') });
  }

  try {
    await check('/', ['Navoiy Un Kombinati'], 'index');
    await check('/zavod.html?as=u-zavod', ['370 qop'], 'zavod-orders');
    const orders = await api('u-zavod', 'GET', '/shop-orders');
    await api('u-zavod', 'POST', '/shipments', { orderIds: orders.map(o => o.id) });
    await check('/zavod.html?as=u-zavod', ['Samarqand kross-dok', '01 A 112 BA'], 'zavod-plan');
    await check('/dispecher.html?as=u-disp-sam', ['Samarqand kross-dok', '01 A 112 BA'], 'dispecher');
    if (process.argv.includes('--mobile') || require('fs').existsSync(path.join(__dirname, '..', 'apps', 'dealerless', 'fura.html'))) {
      await mobileChecks(api, check);
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) { console.error('SMOKE FAIL\n' + failures.join('\n')); process.exit(1); }
  console.log('SMOKE OK');
}

async function mobileChecks(api, check) {
  const sid = (await api('u-zavod', 'GET', '/shipments'))[0].shipment.id;
  for (const [who, tp] of [['u-disp-sam', 'tp-sam'], ['u-disp-qar', 'tp-qar']]) {
    const v = await api(who, 'GET', `/dispatch/${tp}`);
    for (const x of v.lastmile) await api(who, 'POST', `/legs/${x.leg.id}/confirm`);
  }
  await api('u-zavod', 'POST', `/shipments/${sid}/start`);
  await api(null, 'POST', '/demo/tick', { minutes: 150 });
  await check('/fura.html?as=u-fura', ['150 qop'], 'fura');
  let fura = await api('u-fura', 'GET', '/driver/legs');
  const samSeq = fura[0].stops.find(s => s.transfer_point_id === 'tp-sam').seq;
  for (let k = 0; k < 30 && fura[0].position.atStopSeq !== samSeq; k++) {
    await api(null, 'POST', '/demo/tick', { minutes: 5 });
    fura = await api('u-fura', 'GET', '/driver/legs');
  }
  for (const h of fura[0].stops.find(s => s.transfer_point_id === 'tp-sam').handoffs) {
    await api('u-fura', 'POST', `/handoffs/${h.id}/confirm`);
    await api(h.lastmile.driver.id, 'POST', `/handoffs/${h.id}/confirm`);
  }
  await api(null, 'POST', '/demo/tick', { minutes: 5 });
  await check('/kichik.html?as=u-sanjar', ['Nodira Market'], 'kichik');
  await check('/dokon.html?as=u-shop-nodira', ['Yuk yo‘lda', 'Samarqand viloyati uchun'], 'dokon');
  const s = await api('u-sanjar', 'GET', '/driver/legs');
  const stop = s[0].stops.find(x => x.shop_id === 'shop-nodira');
  await api('u-sanjar', 'POST', `/stops/${stop.id}/delivered`);
  await check(`/dokon-qabul.html?as=u-shop-nodira&d=${stop.delivery.id}`, ['25 qop'], 'dokon-qabul');
  await check('/admin-reklama.html?as=u-admin', ['Navoiy uni — yangi hosil'], 'admin-reklama');
}

main().catch(e => { console.error(e); process.exit(1); });
