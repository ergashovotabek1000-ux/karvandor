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
  await page.route(/fonts\.(googleapis|gstatic)\.com|telegram\.org/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));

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
    await liveChecks(browser, failures);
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

// Live mode: the real app (Telegram login, JWT, runner) over PGlite, opened as
// a Telegram Mini App with a fake window.Telegram.WebApp and signed initData.
async function liveChecks(browser, failures) {
  const B = path.join(__dirname, '..', 'backend');
  const { bootLiveDb } = require(path.join(B, 'test', 'dealerless', 'live-boot'));
  const { makeInitData } = require(path.join(B, 'test', 'dealerless', 'tg-helper'));
  const { createLiveApp } = require(path.join(B, 'src', 'dealerless', 'app'));
  const { adapter, ids, telegramIdOf } = await bootLiveDb();
  const env = {
    DL_STORE: 'supabase', JWT_SECRET: 'smoke', DRIVER_BOT_TOKEN: '1:driver', SHOP_BOT_TOKEN: '2:shop', ADMIN_BOT_TOKEN: '3:admin', CARGO_BOT_TOKEN: '4:cargo',
    DRIVER_BOT_USERNAME: 'kv_driver_bot', SHOP_BOT_USERNAME: 'kv_dokon_bot', ADMIN_BOT_USERNAME: 'kv_admin_bot', CARGO_BOT_USERNAME: 'kv_cargo_bot',
  };
  const tokens = { driver: env.DRIVER_BOT_TOKEN, admin: env.ADMIN_BOT_TOKEN, cargo: env.CARGO_BOT_TOKEN, shop: env.SHOP_BOT_TOKEN };
  const { app } = createLiveApp({ adapter, env, fetch: async () => ({ ok: true }), schedule: false });
  const server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (token, p, body) => {
    const r = await fetch(base + '/api/dl' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) });
    if (!r.ok) throw new Error(`live POST ${p} → ${r.status} ${await r.text()}`);
    return r.json();
  };
  const login = (bot, tgUser, inviteCode) => post(null, '/auth/telegram', { initData: makeInitData(tokens[bot], { user: tgUser }), botType: bot, inviteCode });

  async function open(bot, tgUser, url, texts, label, { urlLike } = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com|telegram\.org/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await ctx.addInitScript(d => { window.Telegram = { WebApp: { initData: d, initDataUnsafe: {}, ready() {}, expand() {}, close() {} } }; }, makeInitData(tokens[bot], { user: tgUser }));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && !/status of 403/.test(m.text())) errors.push(m.text()); });
    try {
      await page.goto(base + url, { waitUntil: 'networkidle' });
      if (urlLike) await page.waitForURL(urlLike, { timeout: 5000 }).catch(() => failures.push(`${label}: no redirect to ${urlLike}, at ${page.url()}`));
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);
      const body = await page.locator('body').innerText();
      for (const t of texts) if (!body.toLowerCase().includes(t.toLowerCase())) failures.push(`${label}: missing «${t}»`);
      const demoLinks = await page.$$eval('a[href]', as => as.map(a => a.getAttribute('href')).filter(h => /[?&]as=/.test(h)));
      if (demoLinks.length) failures.push(`${label}: demo ?as= links in live mode: ${demoLinks.join(', ')}`);
      if (errors.length) failures.push(`${label}: errors ${errors.join(' | ')}`);
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'live_' + label.replace(/\W+/g, '_') + '.png') });
    } finally { await ctx.close(); }
  }

  try {
    const disp = { id: telegramIdOf('u-disp-sam'), first_name: 'Malika' };
    await open('admin', disp, '/dl/index.html?bot=admin', ['Tasdiq kutayotgan haydovchilar', 'Haydovchi taklif qilish'], 'live-dispecher', { urlLike: /dispecher\.html/ });

    const dispToken = (await login('admin', disp)).token;
    const inv1 = await post(dispToken, '/invites', { role: 'driver' });
    const d1 = await login('driver', { id: 7001, first_name: 'Yangi' }, inv1.code);
    await open('driver', { id: 7001, first_name: 'Yangi' }, '/dl/index.html?bot=driver', ['Mashinangizni qo‘shing'], 'live-royxat', { urlLike: /royxat\.html/ });
    const veh = await post(d1.token, '/vehicles', { plate: '30 Y 001 YA', kind: 'small', capacity_t: 4 });
    await post(dispToken, `/drivers/${veh.driver_id}/approve`);
    await open('driver', { id: 7001, first_name: 'Yangi' }, '/dl/index.html?bot=driver', ['Dispecher tasdig‘ini kuting'], 'live-kichik-empty', { urlLike: /kichik\.html/ });

    await open('cargo', { id: telegramIdOf('u-zavod'), first_name: 'Bahodir' }, '/dl/index.html?bot=cargo', ['Do‘kon qo‘shish'], 'live-zavod', { urlLike: /zavod\.html/ });
    await open('shop', { id: telegramIdOf('u-shop-nodira'), first_name: 'Nodira' }, '/dl/index.html?bot=shop', ['Buyurtma berish'], 'live-dokon', { urlLike: /dokon\.html/ });
    await open('admin', { id: 55555, first_name: 'Begona' }, '/dl/index.html?bot=admin', ['Taklif havolasi orqali kiring'], 'live-not-registered');
    void ids;
  } finally { server.close(); }
}

main().catch(e => { console.error(e); process.exit(1); });
