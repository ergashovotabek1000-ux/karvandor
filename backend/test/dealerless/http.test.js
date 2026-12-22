const test = require('node:test');
const assert = require('node:assert/strict');
const { createDemoApp } = require('../../src/demo');

async function boot() {
  const demo = createDemoApp();
  const server = demo.app.listen(0);
  await new Promise(r => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (as, method, path, body) => {
    const res = await fetch(base + path, {
      method, headers: { 'content-type': 'application/json', ...(as ? { 'x-demo-user': as } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  return { demo, server, call, base };
}

test('happy path through HTTP up to Nodira accepted', async () => {
  const { server, call } = await boot();
  try {
    const me = await call('u-zavod', 'GET', '/api/dl/me');
    assert.equal(me.body.company.name, 'Navoiy Un Kombinati');
    const orders = await call('u-zavod', 'GET', '/api/dl/shop-orders');
    assert.equal(orders.body.length, 14);
    const created = await call('u-zavod', 'POST', '/api/dl/shipments', { orderIds: orders.body.map(o => o.id) });
    assert.equal(created.status, 201);
    assert.equal(created.body.legs.length, 6);
    const sid = created.body.shipment.id;

    for (const [who, tp] of [['u-disp-sam', 'tp-sam'], ['u-disp-qar', 'tp-qar']]) {
      const v = await call(who, 'GET', `/api/dl/dispatch/${tp}`);
      for (const x of v.body.lastmile) assert.equal((await call(who, 'POST', `/api/dl/legs/${x.leg.id}/confirm`)).status, 200);
    }
    assert.equal((await call('u-zavod', 'POST', `/api/dl/shipments/${sid}/start`)).status, 200);

    let state;
    for (let i = 0; i < 100; i++) {
      await call(null, 'POST', '/api/dl/demo/tick', { minutes: 10 });
      state = await call(null, 'GET', '/api/dl/demo/state');
      if (state.body.notifications.length >= 3) break;
    }
    assert.ok(state.body.notifications.length >= 3);

    // Tick until the fura stands at the Samarqand cross-dock before handing off.
    let fura;
    for (let i = 0; i < 100; i++) {
      fura = await call('u-fura', 'GET', '/api/dl/driver/legs');
      const st = fura.body[0].stops.find(s => s.transfer_point_id === 'tp-sam');
      if (fura.body[0].position.atStopSeq === st.seq) break;
      await call(null, 'POST', '/api/dl/demo/tick', { minutes: 5 });
    }
    const samStop = fura.body[0].stops.find(s => s.transfer_point_id === 'tp-sam');
    for (const h of samStop.handoffs) {
      await call('u-fura', 'POST', `/api/dl/handoffs/${h.id}/confirm`);
      const du = h.lastmile.driver.id;
      assert.equal((await call(du, 'POST', `/api/dl/handoffs/${h.id}/confirm`)).status, 200);
    }
    const sanjar = await call('u-sanjar', 'GET', '/api/dl/driver/legs');
    const nodStop = sanjar.body[0].stops.find(s => s.shop_id === 'shop-nodira');
    assert.equal((await call('u-sanjar', 'POST', `/api/dl/stops/${nodStop.id}/delivered`)).status, 200);

    const home = await call('u-shop-nodira', 'GET', '/api/dl/shop/home');
    const d = home.body.incoming[0].delivery;
    const bad = await call('u-shop-nodira', 'POST', `/api/dl/deliveries/${d.id}/confirm`, { items: d.items.map(i => ({ product_id: i.product_id, received: i.ordered + 1, damaged: 0 })) });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error, 'BAD_QTY');
    const ok = await call('u-shop-nodira', 'POST', `/api/dl/deliveries/${d.id}/confirm`, { items: d.items.map(i => ({ product_id: i.product_id, received: i.ordered, damaged: 0 })) });
    assert.equal(ok.status, 200);

    const sh = await call('u-zavod', 'GET', `/api/dl/shipments/${sid}`);
    assert.equal(sh.body.deliveries.find(x => x.shop_id === 'shop-nodira').status, 'accepted');
  } finally { server.close(); }
});

test('no actor → 401; ?as= query works; reset restores seed', async () => {
  const { server, call, base } = await boot();
  try {
    assert.equal((await call(null, 'GET', '/api/dl/me')).status, 401);
    const q = await (await fetch(`${base}/api/dl/me?as=u-disp-sam`)).json();
    assert.equal(q.company.name, 'Samarqand Trans Logistik');
    const orders = await call('u-zavod', 'GET', '/api/dl/shop-orders');
    await call('u-zavod', 'POST', '/api/dl/shipments', { orderIds: orders.body.map(o => o.id) });
    await call(null, 'POST', '/api/dl/demo/reset');
    assert.deepEqual((await call('u-zavod', 'GET', '/api/dl/shipments')).body, []);
    assert.equal((await call('u-zavod', 'POST', '/api/dl/shipments', { orderIds: ['nope'] })).status, 404);
  } finally { server.close(); }
});

test('shop lists its zavod products and places an order over HTTP; shipment read is scoped', async () => {
  const { server, call } = await boot();
  try {
    const products = await call('u-shop-nodira', 'GET', '/api/dl/products');
    assert.deepEqual(products.body.map(p => p.id).sort(), ['prod-birinchi', 'prod-oliy']);
    const placed = await call('u-shop-nodira', 'POST', '/api/dl/shop-orders/mine', { items: [{ product_id: 'prod-oliy', qty: 7 }] });
    assert.equal(placed.status, 201);
    const open = await call('u-zavod', 'GET', '/api/dl/shop-orders');
    assert.ok(open.body.some(o => o.id === placed.body.id && o.items[0].qty === 7));
    assert.equal((await call('u-shop-nodira', 'POST', '/api/dl/shop-orders/mine', { items: [{ product_id: 'prod-oliy', qty: 0 }] })).status, 400);
    const created = await call('u-zavod', 'POST', '/api/dl/shipments', { orderIds: ['ord-nodira'] });
    assert.equal((await call('u-shop-nodira', 'GET', `/api/dl/shipments/${created.body.shipment.id}`)).status, 403);
    assert.equal((await call('u-zavod', 'GET', `/api/dl/shipments/${created.body.shipment.id}`)).status, 200);
  } finally { server.close(); }
});

test('static UI and kv design assets are served', async () => {
  const { server, base } = await boot();
  try {
    assert.equal((await fetch(`${base}/kv/kv.css`)).status, 200);
    assert.equal((await fetch(`${base}/kv/sprite.svg.html`)).status, 200);
  } finally { server.close(); }
});
