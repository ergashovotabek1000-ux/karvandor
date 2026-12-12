/**
 * Smart Distribution — to'liq demo senariy (haqiqiy Postgres + HTTP API).
 *
 * Navoiy un zavodi 375 qop -> Samarqand 150 + Qarshi 225, ikkalasida cross-docking.
 * Har bir qadamda ijobiy va salbiy holatlar tekshiriladi: miqdor nazorati,
 * takroriy tasdiqlash, transport sig'imi/tasdig'i, tenant izolyatsiyasi, hamkor ko'rinishi,
 * holat mashinasi, cross-docking kechikishi, tarix va audit log.
 *
 * TEST_DATABASE_URL bo'lmasa o'rnatilgan PGlite ishlatiladi.
 */
const test    = require('node:test');
const assert  = require('node:assert');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');
const { createTestDatabase, pgRpc } = require('./helpers/pgDatabase');
const rpc = require('../src/modules/distribution/rpc');

const SKIP = false; // TEST_DATABASE_URL bo'lmasa o'rnatilgan PGlite ishlatiladi

const M = '22222222-0000-0000-0000-000000000001';   // Navoiy Un Zavodi (ishlab chiqaruvchi)
const T = '11111111-0000-0000-0000-000000000001';   // Navoiy Trans (tasdiqlangan hamkor)
const B = '11111111-0000-0000-0000-000000000002';   // Buxoro Logistik (hamkor emas)
const U = (n) => `aaaaaaaa-0000-0000-0000-0000000000${n}`;
const V = (n) => `cccccccc-0000-0000-0000-00000000000${n}`;
const L = (n) => `eeeeeeee-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`;
const PRODUCT = 'ffffffff-0000-0000-0000-000000000001';

test('Smart Distribution demo senariy', { skip: SKIP }, async (t) => {
  const db = await createTestDatabase();
  const { app } = loadAppWithFake();
  rpc.setImplementation(pgRpc(db.pool));
  t.after(() => db.cleanup());

  const tok = {
    dispatcher: tokenFor({ userId: U('02'), role: 'dispatcher', companyId: M }),
    director:   tokenFor({ userId: U('01'), role: 'director',   companyId: M }),
    partner:    tokenFor({ userId: U('03'), role: 'dispatcher', companyId: T }),
    outsider:   tokenFor({ userId: U('04'), role: 'dispatcher', companyId: B }),
    truckDriver: tokenFor({ userId: U('11'), role: 'driver', companyId: T }),
    vanDriver:   tokenFor({ userId: U('12'), role: 'driver', companyId: M }),
  };
  const api = (who) => {
    const auth = (r) => r.set('Authorization', `Bearer ${tok[who]}`);
    return {
      get: (p) => auth(request(app).get(`/api/v1/distribution${p}`)),
      post: (p, body = {}) => auth(request(app).post(`/api/v1/distribution${p}`)).send(body),
      put: (p, body = {}) => auth(request(app).put(`/api/v1/distribution${p}`)).send(body),
      patch: (p, body = {}) => auth(request(app).patch(`/api/v1/distribution${p}`)).send(body),
      del: (p) => auth(request(app).delete(`/api/v1/distribution${p}`)),
    };
  };
  const disp = api('dispatcher');
  const expect = (res, status) => {
    assert.strictEqual(res.status, status, `${res.req.method} ${res.req.path} -> ${res.status}: ${JSON.stringify(res.body)}`);
    return res.body;
  };

  let shipment;
  let sam;   // Samarqand yo'nalishi
  let qar;   // Qarshi yo'nalishi
  const refresh = async () => {
    shipment = expect(await disp.get(`/shipments/${shipment.shipment.id}`), 200);
    [sam, qar] = shipment.destinations;
    return shipment;
  };

  await t.test('1. Jo\'natma yaratish va miqdor ogohlantirishlari', async () => {
    // Noto'g'ri miqdor
    expect(await disp.post('/shipments', { product_id: PRODUCT, origin_location_id: L(1), total_qty: 37.5 }), 400);
    expect(await disp.post('/shipments', { product_id: PRODUCT, origin_location_id: L(1), total_qty: -5 }), 400);

    // Yetishmovchilik: 150 + 200 = 350 < 375
    shipment = expect(await disp.post('/shipments', {
      product_id: PRODUCT, origin_location_id: L(1), total_qty: 375,
      destinations: [
        { city: 'Samarqand', crossdock_location_id: L(2), planned_qty: 150 },
        { city: 'Qarshi', crossdock_location_id: L(3), planned_qty: 200 },
      ],
    }), 201);
    assert.match(shipment.shipment.shipment_no, /^SD-\d{6}$/);
    assert.strictEqual(shipment.shipment.status, 'created');
    assert.strictEqual(shipment.allocation.remaining_qty, 25);
    assert.ok(shipment.allocation.warnings.some((w) => w.includes('Yetishmovchilik: 25 qop')));

    // Ortiqcha: 150 + 250 = 400 > 375
    shipment = expect(await disp.put(`/shipments/${shipment.shipment.id}/destinations`, { destinations: [
      { city: 'Samarqand', crossdock_location_id: L(2), planned_qty: 150 },
      { city: 'Qarshi', crossdock_location_id: L(3), planned_qty: 250 },
    ] }), 200);
    assert.ok(shipment.allocation.warnings.some((w) => w.includes('Ortiqcha yuk: manzillarga 25 qop')));

    // To'g'ri: 150 + 225 = 375
    shipment = expect(await disp.put(`/shipments/${shipment.shipment.id}/destinations`, { destinations: [
      { city: 'Samarqand', crossdock_location_id: L(2), planned_qty: 150 },
      { city: 'Qarshi', crossdock_location_id: L(3), planned_qty: 225 },
    ] }), 200);
    assert.strictEqual(shipment.allocation.allocated_qty, 375);
    assert.strictEqual(shipment.allocation.remaining_qty, 0);
    assert.strictEqual(shipment.allocation.is_balanced, false); // do'konlarga hali biriktirilmagan
    [sam, qar] = shipment.destinations;
    assert.strictEqual(sam.city, 'Samarqand');
  });

  await t.test('2. Load Allocation: do\'kon buyurtmalari', async () => {
    // Samarqand: 40 + 35 + 45 + 40 = 160 -> ortiqcha 10
    let alloc = expect(await disp.put(`/destinations/${sam.id}/store-orders`, { orders: [
      { shop_location_id: L(11), qty: 40 }, { shop_location_id: L(12), qty: 35 },
      { shop_location_id: L(13), qty: 45 }, { shop_location_id: L(14), qty: 40 },
    ] }), 200);
    assert.ok(alloc.warnings.some((w) => w.includes('Samarqand: do\'kon buyurtmalari 10 qop ortiqcha')));

    // Bir do'kon ikki marta -> 400; boshqa shahardagi zavod do'kon emas -> 400
    expect(await disp.put(`/destinations/${sam.id}/store-orders`, { orders: [
      { shop_location_id: L(11), qty: 40 }, { shop_location_id: L(11), qty: 10 }] }), 400);
    expect(await disp.put(`/destinations/${sam.id}/store-orders`, { orders: [{ shop_location_id: L(1), qty: 40 }] }), 400);

    alloc = expect(await disp.put(`/destinations/${sam.id}/store-orders`, { orders: [
      { shop_location_id: L(11), qty: 40 }, { shop_location_id: L(12), qty: 35 },
      { shop_location_id: L(13), qty: 45 }, { shop_location_id: L(14), qty: 30 },
    ] }), 200);
    const samAlloc = alloc.destinations.find((d) => d.city === 'Samarqand');
    assert.strictEqual(samAlloc.store_allocated_qty, 150);
    assert.strictEqual(samAlloc.store_remaining_qty, 0);

    alloc = expect(await disp.put(`/destinations/${qar.id}/store-orders`, { orders: [
      { shop_location_id: L(21), qty: 60 }, { shop_location_id: L(22), qty: 50 },
      { shop_location_id: L(23), qty: 65 }, { shop_location_id: L(24), qty: 50 },
    ] }), 200);
    assert.strictEqual(alloc.is_balanced, true);
    assert.deepStrictEqual(alloc.warnings, []);
  });

  await t.test('3. Vehicle Assignment: tasdiq, hamkorlik va sig\'im', async () => {
    const id = shipment.shipment.id;
    // Transportsiz rejani tasdiqlab bo'lmaydi
    let res = expect(await disp.post(`/shipments/${id}/plan`), 400);
    assert.match(res.error, /Katta transport/);
    // Sig'im: 5 t < 18 750 kg
    res = expect(await disp.post(`/shipments/${id}/linehaul`, { vehicle_id: V(2) }), 400);
    assert.match(res.error, /Sig'im yetarli emas: 18750 kg kerak/);
    // Tasdiqlanmagan transport
    res = expect(await disp.post(`/shipments/${id}/linehaul`, { vehicle_id: V(6) }), 400);
    assert.match(res.error, /tasdiqlanmagan/);
    // Hamkor bo'lmagan kompaniya transporti
    expect(await disp.post(`/shipments/${id}/linehaul`, { vehicle_id: V(7) }), 403);
    // Hamkor Navoiy Trans fura - OK
    shipment = expect(await disp.post(`/shipments/${id}/linehaul`, { vehicle_id: V(1) }), 200);
    assert.strictEqual(shipment.shipment.carrier_company_id, T);
    assert.strictEqual(shipment.shipment.vehicle.driver.full_name, 'Akmal Yusupov');
    assert.strictEqual(shipment.shipment.total_weight_kg, 18750);
  });

  await t.test('4. Rejani tasdiqlash va mahalliy reyslar', async () => {
    const id = shipment.shipment.id;
    shipment = expect(await disp.post(`/shipments/${id}/plan`), 200);
    assert.strictEqual(shipment.shipment.status, 'planned');
    expect(await disp.post(`/shipments/${id}/plan`), 409); // takroriy
    // Reja tasdiqlangach buyurtmalarni o'zgartirib bo'lmaydi
    expect(await disp.put(`/destinations/${shipment.destinations[0].id}/store-orders`, { orders: [] }), 409);

    await refresh();
    const so = (dest, shopN) => dest.store_orders.find((o) => o.shop_location_id === L(shopN)).id;
    // Samarqand: 2 reys (o'z van + hamkor transporti)
    expect(await disp.post(`/destinations/${sam.id}/runs`, { vehicle_id: V(2), store_order_ids: [so(sam, 11), so(sam, 12)] }), 201);
    // Shu transport band
    expect(await disp.post(`/destinations/${sam.id}/runs`, { vehicle_id: V(2), store_order_ids: [so(sam, 13)] }), 409);
    // Allaqachon biriktirilgan buyurtma
    expect(await disp.post(`/destinations/${sam.id}/runs`, { vehicle_id: V(3), store_order_ids: [so(sam, 11)] }), 409);
    expect(await disp.post(`/destinations/${sam.id}/runs`, { vehicle_id: V(3), store_order_ids: [so(sam, 13), so(sam, 14)] }), 201);
    // Qarshi: 2 reys
    expect(await disp.post(`/destinations/${qar.id}/runs`, { vehicle_id: V(4), store_order_ids: [so(qar, 21), so(qar, 22)] }), 201);
    expect(await disp.post(`/destinations/${qar.id}/runs`, { vehicle_id: V(5), store_order_ids: [so(qar, 24), so(qar, 23)] }), 201);
    await refresh();
    assert.deepStrictEqual(sam.runs.map((r) => r.planned_qty), [75, 75]);
    assert.deepStrictEqual(qar.runs.map((r) => r.planned_qty), [110, 115]);
    // Yetkazish navbati so'rovdagi tartibda
    const run2 = qar.store_orders.filter((o) => o.delivery_run_id === qar.runs[1].id);
    assert.deepStrictEqual(run2.map((o) => [o.shop.name, o.run_seq]), [['Shayxali market', 1], ['Kasbi oziq-ovqat', 2]]);
  });

  await t.test('5. Zavodda yuklash va yo\'lga chiqish', async () => {
    const id = shipment.shipment.id;
    let res = expect(await disp.post(`/shipments/${id}/dispatch`, { loaded_qty: 370 }), 400);
    assert.match(res.error, /370.*375/);
    // Bir vaqtda ikki marta yuborish: faqat bittasi o'tadi
    const [a, b] = await Promise.all([
      disp.post(`/shipments/${id}/dispatch`, { loaded_qty: 375 }),
      disp.post(`/shipments/${id}/dispatch`, { loaded_qty: 375 }),
    ]);
    assert.deepStrictEqual([a.status, b.status].sort(), [200, 409]);
    // Hamkor emas: topshiriqni ko'rmaydi va o'zgartira olmaydi
    expect(await api('outsider').post(`/shipments/${id}/depart`), 404);
    expect(await api('outsider').get(`/shipments/${id}`), 404);
    // Line-haul haydovchisi yo'lga chiqishni tasdiqlaydi
    expect(await api('truckDriver').post(`/shipments/${id}/depart`), 200);
    expect(await api('truckDriver').post(`/shipments/${id}/depart`), 409);
    await refresh();
    assert.strictEqual(shipment.shipment.status, 'in_transit');

    // Dashboard: fura yo'lda, 4 reys yuklashni kutmoqda (hali cross-dockda qabul yo'q)
    const dash = expect(await disp.get('/dashboard'), 200);
    assert.strictEqual(dash.kpis.active_shipments, 1);
    assert.strictEqual(dash.kpis.vehicles_on_route, 1);
    assert.strictEqual(dash.vehicles_on_route[0].kind, 'linehaul');
    assert.strictEqual(dash.vehicles_on_route[0].route, 'Navoiy → Samarqand → Qarshi');
    assert.strictEqual(dash.vehicles_on_route[0].next_stop, 'Samarqand');
    assert.strictEqual(dash.vehicles_on_route[0].qty, 375);
    assert.strictEqual(dash.kpis.pending_transfers, 4);
    assert.ok(dash.pending_transfers.every((p) => p.kind === 'crossdock_to_vehicle' && p.ready === false));
    expect(await api('vanDriver').get('/dashboard'), 403);
    assert.strictEqual(expect(await api('outsider').get('/dashboard'), 200).kpis.active_shipments, 0);
  });

  await t.test('6. Hamkor faqat o\'ziga biriktirilgan topshiriqlarni ko\'radi', async () => {
    const partnerTasks = expect(await api('partner').get('/partner/tasks'), 200);
    assert.strictEqual(partnerTasks.linehaul.length, 1);
    assert.strictEqual(partnerTasks.linehaul[0].total_qty, 375);
    assert.strictEqual(partnerTasks.local.length, 1);                 // faqat 30 C 789 DE reysi
    assert.strictEqual(partnerTasks.local[0].vehicle.plate_number, '30 C 789 DE');
    assert.strictEqual(partnerTasks.local[0].stops.length, 2);
    // Hamkor jo'natmaning to'liq ma'lumotini (boshqa do'konlar, boshqa reyslar) ko'rmaydi
    expect(await api('partner').get(`/shipments/${shipment.shipment.id}`), 404);
    const outsiderTasks = expect(await api('outsider').get('/partner/tasks'), 200);
    assert.deepStrictEqual(outsiderTasks, { linehaul: [], local: [] });
    assert.deepStrictEqual(expect(await api('outsider').get('/shipments'), 200), []);
  });

  await t.test('7. Samarqand cross-docking: kelish, tekshirish, taqsimlash', async () => {
    expect(await disp.post(`/destinations/${sam.id}/verify`, { received_qty: 150, condition: 'good' }), 409); // kelmasdan
    expect(await disp.post(`/destinations/${sam.id}/arrive`), 200);
    expect(await disp.post(`/destinations/${sam.id}/arrive`), 409);
    await refresh();
    assert.strictEqual(sam.status, 'arrived_at_crossdock');
    assert.strictEqual(qar.status, 'in_transit');            // qolgan 225 qop Qarshiga davom etadi
    assert.strictEqual(shipment.shipment.status, 'in_transit');

    expect(await disp.post(`/destinations/${sam.id}/unloading`), 200);
    let res = expect(await disp.post(`/destinations/${sam.id}/verify`, { received_qty: 151, damaged_qty: 0, condition: 'good' }), 400);
    assert.match(res.error, /Ortiqcha/);
    expect(await disp.post(`/destinations/${sam.id}/verify`, { received_qty: 150, damaged_qty: 0, condition: 'excellent' }), 400);
    res = expect(await disp.post(`/destinations/${sam.id}/verify`, { received_qty: 150, damaged_qty: 0, condition: 'good' }), 200);
    assert.deepStrictEqual(res.warnings, []);
    expect(await disp.post(`/destinations/${sam.id}/verify`, { received_qty: 150, damaged_qty: 0, condition: 'good' }), 409);

    await refresh();
    const [r1, r2] = sam.runs;
    res = expect(await disp.post(`/runs/${r1.id}/load`, { qty: 70 }), 400);
    assert.match(res.error, /75/);
    res = expect(await disp.post(`/runs/${r1.id}/load`, { qty: 75 }), 200);
    assert.strictEqual(res.crossdock_remaining_qty, 75);
    expect(await disp.post(`/runs/${r1.id}/load`, { qty: 75 }), 409);   // takroriy tasdiq
    res = expect(await disp.post(`/runs/${r2.id}/load`, { qty: 75 }), 200);
    assert.strictEqual(res.crossdock_remaining_qty, 0);
    await refresh();
    assert.strictEqual(sam.status, 'transferred');
    assert.strictEqual(sam.session.status, 'completed');
    assert.strictEqual(sam.session.remaining_qty, 0);
    assert.strictEqual(sam.session.is_overdue, false);
  });

  await t.test('8. Samarqand mahalliy yetkazish', async () => {
    const [r1, r2] = sam.runs;
    const stops1 = sam.store_orders.filter((o) => o.delivery_run_id === r1.id);
    const stops2 = sam.store_orders.filter((o) => o.delivery_run_id === r2.id);

    expect(await disp.post(`/store-orders/${stops1[0].id}/deliver`, { delivered_qty: 40, received_by: 'Aziz' }), 409); // yo'lga chiqmagan

    // Haydovchi ilovasi: yorliqlar (QR) va yuk olishda skanerlash
    const drv = (p, body) => request(app).post(`/api/v1/driver${p}`).set('Authorization', `Bearer ${tok.vanDriver}`).send(body);
    const labels = await request(app).get(`/api/v1/driver/runs/${r1.id}/labels`).set('Authorization', `Bearer ${tok.dispatcher}`);
    assert.strictEqual(labels.status, 200, labels.text);
    const codes = [...labels.text.matchAll(/<code>(KV-[0-9A-F]{8})<\/code>/g)].map((m) => m[1]);
    assert.strictEqual(codes.length, stops1.length);
    assert.match(labels.text, /<svg/);
    assert.strictEqual((await request(app).get(`/api/v1/driver/runs/${r1.id}/labels`).set('Authorization', `Bearer ${tok.vanDriver}`)).status, 403);
    let scan = await drv(`/runs/${r1.id}/scan`, { code: codes[0].toLowerCase() });
    assert.strictEqual(scan.status, 200, scan.text);
    assert.strictEqual(scan.body.scanned.length, 1);
    assert.strictEqual((await drv(`/runs/${r1.id}/scan`, { code: codes[0] })).body.scanned.length, 1, 'takroriy skaner');
    assert.strictEqual((await drv(`/runs/${r1.id}/scan`, { code: 'KV-00000000' })).status, 400, 'begona yorliq');
    assert.strictEqual((await drv(`/runs/${r2.id}/scan`, { code: codes[1] })).status, 404, 'boshqa haydovchi reysi');
    const tasks = await request(app).get('/api/v1/driver/tasks').set('Authorization', `Bearer ${tok.vanDriver}`);
    assert.strictEqual(tasks.body.local.find((r) => r.run_id === r1.id).scanned.length, 1);

    expect(await api('vanDriver').post(`/runs/${r1.id}/depart`), 200);           // o'z reysi haydovchisi
    assert.strictEqual((await drv(`/runs/${r1.id}/scan`, { code: codes[1] })).status, 409, "yo'lga chiqqandan keyin skaner yopiq");
    expect(await api('vanDriver').post(`/runs/${r2.id}/depart`), 404);           // boshqa haydovchi reysi
    expect(await api('partner').post(`/runs/${r2.id}/depart`), 200);             // hamkor o'z reysini
    await refresh();
    assert.strictEqual(sam.status, 'out_for_delivery');

    // Ortiqcha miqdor -> 400; to'liq yetkazish -> 200; takroriy -> 409
    expect(await api('vanDriver').post(`/store-orders/${stops1[0].id}/deliver`, { delivered_qty: 41, received_by: 'Aziz' }), 400);
    const [x, y] = await Promise.all([
      api('vanDriver').post(`/store-orders/${stops1[0].id}/deliver`, { delivered_qty: 40, received_by: 'Aziz' }),
      api('vanDriver').post(`/store-orders/${stops1[0].id}/deliver`, { delivered_qty: 40, received_by: 'Aziz' }),
    ]);
    assert.deepStrictEqual([x.status, y.status].sort(), [200, 409]);
    expect(await api('vanDriver').post(`/store-orders/${stops1[1].id}/deliver`, { delivered_qty: 35, received_by: 'Nodira' }), 200);
    // Hamkor faqat o'z reysi do'konlarini tasdiqlaydi
    expect(await api('partner').post(`/store-orders/${stops1[1].id}/deliver`, { delivered_qty: 35, received_by: 'X' }), 404);
    expect(await api('outsider').post(`/store-orders/${stops2[0].id}/deliver`, { delivered_qty: 45, received_by: 'X' }), 404);
    // Navbatni buzib yetkazish ogohlantirish beradi
    let res = expect(await api('partner').post(`/store-orders/${stops2[1].id}/deliver`, { delivered_qty: 30, received_by: 'Lola' }), 200);
    assert.ok(res.warnings[0].includes('navbati'));
    res = expect(await api('partner').post(`/store-orders/${stops2[0].id}/deliver`, { delivered_qty: 45, received_by: 'Farrux' }), 200);
    assert.strictEqual(res.remaining_qty, 0);

    const mid = expect(await disp.get('/dashboard'), 200);
    assert.strictEqual(mid.kpis.vehicles_on_route, 1);                 // reyslar tugadi, fura Qarshiga
    assert.strictEqual(mid.kpis.deliveries_in_progress, 0);
    assert.strictEqual(mid.kpis.completed_deliveries, 4);
    assert.strictEqual(mid.kpis.completed_qty, 150);
    assert.strictEqual(mid.vehicles_on_route.find((v) => v.kind === 'linehaul').qty, 225);

    await refresh();
    assert.strictEqual(sam.status, 'delivered');
    assert.strictEqual(sam.delivered_qty, 150);
    assert.ok(sam.runs.every((r) => r.status === 'completed'));
    assert.strictEqual(shipment.shipment.status, 'in_transit'); // Qarshi hali yo'lda
  });

  await t.test('9. Delayed holati va Qarshi cross-docking (kamomad bilan)', async () => {
    const id = shipment.shipment.id;
    expect(await disp.post(`/shipments/${id}/status`, { action: 'delayed' }), 400); // sababsiz
    expect(await disp.post(`/shipments/${id}/status`, { action: 'delayed', reason: 'Yo\'lda ta\'mir ishlari' }), 200);
    await refresh();
    assert.strictEqual(qar.status, 'delayed');
    assert.strictEqual(shipment.shipment.status, 'delayed');
    // Delivered yo'nalishni bekor qilib bo'lmaydi, Samarqand o'zgarmaydi
    assert.strictEqual(sam.status, 'delivered');

    // Kechikkan bo'lsa ham kelishni qayd etish mumkin (avtomatik davom etadi)
    expect(await disp.post(`/destinations/${qar.id}/arrive`, { target_minutes: 120 }), 200);
    expect(await disp.post(`/destinations/${qar.id}/unloading`), 200);
    let res = expect(await disp.post(`/destinations/${qar.id}/verify`,
      { received_qty: 223, damaged_qty: 2, condition: 'minor_damage', note: '2 qop yirtilgan' }), 200);
    assert.ok(res.warnings.some((w) => w.includes('2 qop shikastlangan')));
    assert.ok(res.warnings.some((w) => w.includes('2 qop yetmaydi')));

    await refresh();
    const [r1, r2] = qar.runs;
    expect(await disp.post(`/runs/${r1.id}/load`, { qty: 110 }), 200);
    res = expect(await disp.post(`/runs/${r2.id}/load`, { qty: 115 }), 400);
    assert.match(res.error, /qolgan 113 qop, kerak 115/);
    // Dispetcher kamomad sababli buyurtmani kamaytiradi (65 -> 63)
    const kasbi = qar.store_orders.find((o) => o.shop_location_id === L(23));
    expect(await disp.patch(`/store-orders/${kasbi.id}`, { qty: 63 }), 400);     // sababsiz
    expect(await disp.patch(`/store-orders/${kasbi.id}`, { qty: 70, reason: 'x' }), 400); // oshirib bo'lmaydi
    expect(await disp.patch(`/store-orders/${kasbi.id}`, { qty: 63, reason: '2 qop shikastlangan' }), 200);
    await refresh();
    assert.strictEqual(qar.runs[1].planned_qty, 113);
    res = expect(await disp.post(`/runs/${r2.id}/load`, { qty: 113 }), 200);
    assert.strictEqual(res.crossdock_remaining_qty, 0);
    await refresh();
    assert.strictEqual(qar.status, 'transferred');
    assert.strictEqual(qar.session.missing_qty, 0);
    assert.strictEqual(qar.session.damaged_qty, 2);
  });

  await t.test('10. Qarshi yetkazish (qisman qabul bilan) va yakun', async () => {
    for (const r of qar.runs) expect(await disp.post(`/runs/${r.id}/depart`), 200);
    for (const o of qar.store_orders) {
      if (o.shop_location_id === L(21)) {
        expect(await disp.post(`/store-orders/${o.id}/deliver`, { delivered_qty: 58, received_by: 'Bekzod' }), 400); // izohsiz
        const res = expect(await disp.post(`/store-orders/${o.id}/deliver`,
          { delivered_qty: 58, received_by: 'Bekzod', note: 'Do\'konda joy yetmadi, 2 qop qaytarildi' }), 200);
        assert.strictEqual(res.status, 'partial');
      } else {
        expect(await disp.post(`/store-orders/${o.id}/deliver`, { delivered_qty: o.qty, received_by: o.shop.contact_name }), 200);
      }
    }
    await refresh();
    assert.strictEqual(qar.status, 'delivered');
    assert.strictEqual(qar.delivered_qty, 221);
    assert.strictEqual(shipment.shipment.status, 'delivered');
    assert.ok(shipment.shipment.delivered_at);
  });

  await t.test('11. Topshirish tarixi, holatlar tarixi va audit log', async () => {
    const kinds = shipment.transfers.reduce((m, x) => ({ ...m, [x.kind]: (m[x.kind] || 0) + 1 }), {});
    assert.deepStrictEqual(kinds, { plant_loading: 1, crossdock_receipt: 2, crossdock_to_vehicle: 4, shop_delivery: 8 });
    assert.ok(shipment.transfers.every((x) => x.confirmed_by && x.confirmed_at));
    const flow = shipment.events.filter((e) => e.entity === 'shipment').map((e) => e.to_status);
    // Jo'natma holati eng orqada qolgan yo'nalishdan hisoblanadi (Samarqand tugagach Qarshi bo'yicha)
    assert.deepStrictEqual(flow, ['created', 'planned', 'dispatched', 'in_transit', 'delayed', 'arrived_at_crossdock',
                                  'unloading', 'transferred', 'out_for_delivery', 'delivered']);
    const qarFlow = shipment.events.filter((e) => e.destination_id === qar.id && e.entity === 'destination').map((e) => e.to_status);
    assert.deepStrictEqual(qarFlow, ['planned', 'dispatched', 'in_transit', 'delayed', 'arrived_at_crossdock',
                                     'unloading', 'transferred', 'out_for_delivery', 'delivered']);

    const audit = expect(await disp.get(`/shipments/${shipment.shipment.id}/audit`), 200);
    const actions = new Set(audit.map((a) => a.action));
    for (const a of ['sd.shipment.create', 'sd.allocation.set_store_orders', 'sd.shipment.assign_linehaul', 'sd.shipment.plan',
                     'sd.shipment.dispatch', 'sd.crossdock.verify', 'sd.run.load', 'sd.store_order.adjust',
                     'sd.store_order.confirm_delivery', 'sd.status.delayed']) {
      assert.ok(actions.has(a), `audit: ${a} yo'q`);
    }
    // Tarixni o'zgartirib bo'lmaydi
    await assert.rejects(db.pool.query('UPDATE sd_transfers SET qty = 0'), /append-only/);
    await assert.rejects(db.pool.query('DELETE FROM audit_logs'), /append-only/);
    // Haydovchi audit logni ko'ra olmaydi
    expect(await api('vanDriver').get(`/shipments/${shipment.shipment.id}/audit`), 403);
  });

  await t.test('12. Cross-docking kechikishi dispetcherga ogohlantiriladi', async () => {
    const s2 = expect(await disp.post('/shipments', {
      product_id: PRODUCT, origin_location_id: L(1), total_qty: 20,
      destinations: [{ crossdock_location_id: L(2), planned_qty: 20 }] }), 201);
    const d = s2.destinations[0];
    expect(await disp.put(`/destinations/${d.id}/store-orders`, { orders: [{ shop_location_id: L(11), qty: 20 }] }), 200);
    expect(await disp.post(`/shipments/${s2.shipment.id}/linehaul`, { vehicle_id: V(2) }), 200);
    expect(await disp.post(`/shipments/${s2.shipment.id}/plan`), 200);
    expect(await disp.post(`/shipments/${s2.shipment.id}/dispatch`, { loaded_qty: 20 }), 200);
    expect(await disp.post(`/shipments/${s2.shipment.id}/depart`), 200);
    expect(await disp.post(`/destinations/${d.id}/arrive`), 200);

    let board = expect(await disp.get('/crossdock/board'), 200);
    assert.strictEqual(board.length, 1);
    assert.strictEqual(board[0].is_overdue, false);
    assert.strictEqual(await rpc.call('sd_flag_crossdock_delays', {}), 0);

    // 3 soat 10 daqiqa oldin kelgan deb hisoblaymiz
    await db.pool.query(`UPDATE sd_crossdock_sessions SET arrived_at = NOW() - INTERVAL '190 minutes' WHERE destination_id = $1`, [d.id]);
    board = expect(await disp.get('/crossdock/board'), 200);
    assert.strictEqual(board[0].is_overdue, true);
    assert.ok(board[0].elapsed_minutes >= 190 && board[0].elapsed_minutes <= 191, `elapsed ${board[0].elapsed_minutes}`);
    const dash = expect(await disp.get('/dashboard'), 200);
    assert.strictEqual(dash.kpis.delayed_operations, 1);
    assert.strictEqual(dash.delayed[0].kind, 'crossdock_overdue');
    assert.strictEqual(dash.kpis.completed_qty, 371);
    assert.strictEqual(await rpc.call('sd_flag_crossdock_delays', {}), 1);
    assert.strictEqual(await rpc.call('sd_flag_crossdock_delays', {}), 0);  // bir marta
    const { rows } = await db.pool.query(`SELECT * FROM notifications WHERE type = 'crossdock_delay'`);
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].company_id, M);
    assert.strictEqual(rows[0].target_role, 'dispatcher');
    const list = expect(await disp.get('/shipments'), 200);
    assert.ok(list.find((s) => s.id === s2.shipment.id).has_overdue_crossdock);

    // Exception -> ish to'xtaydi; resume -> davom etadi; bekor qilish cross-dockdan keyin taqiqlangan
    expect(await disp.post(`/shipments/${s2.shipment.id}/status`, { action: 'exception', reason: 'Yuk hujjatlari mos emas' }), 200);
    expect(await disp.post(`/destinations/${d.id}/unloading`), 409);
    expect(await disp.post(`/shipments/${s2.shipment.id}/status`, { action: 'resume' }), 200);
    expect(await disp.post(`/destinations/${d.id}/unloading`), 200);
    expect(await disp.post(`/shipments/${s2.shipment.id}/status`, { action: 'cancelled', reason: 'test' }), 409);
  });

  await t.test('13. Bekor qilish va kirish huquqlari', async () => {
    const s3 = expect(await disp.post('/shipments', {
      product_id: PRODUCT, origin_location_id: L(1), total_qty: 10,
      destinations: [{ crossdock_location_id: L(3), planned_qty: 10 }] }), 201);
    expect(await disp.post(`/shipments/${s3.shipment.id}/status`, { action: 'cancelled', reason: 'Mijoz bekor qildi' }), 200);
    const got = expect(await disp.get(`/shipments/${s3.shipment.id}`), 200);
    assert.strictEqual(got.shipment.status, 'cancelled');
    expect(await disp.post(`/shipments/${s3.shipment.id}/plan`), 409);

    // Haydovchi jo'natma yarata olmaydi; noto'g'ri UUID 400
    expect(await api('vanDriver').post('/shipments', { product_id: PRODUCT, origin_location_id: L(1), total_qty: 5 }), 403);
    expect(await disp.get('/shipments/not-a-uuid'), 400);
    // Boshqa kompaniya mahsuloti/joyi bilan jo'natma yaratib bo'lmaydi
    expect(await api('outsider').post('/shipments', { product_id: PRODUCT, origin_location_id: L(1), total_qty: 5 }), 400);
    // Hamkorni faqat rahbar tasdiqlaydi
    expect(await disp.post('/partners', { partner_company_id: B, status: 'approved' }), 403);
    expect(await api('director').post('/partners', { partner_company_id: B, status: 'approved' }), 200);
    const md = expect(await disp.get('/master-data'), 200);
    assert.ok(md.vehicles.some((v) => v.plate_number === '80 G 444 HI'));   // endi hamkor transporti ko'rinadi
    assert.ok(!md.vehicles.some((v) => v.plate_number === '01 F 333 GH')); // tasdiqlanmagan ko'rinmaydi
  });

  await t.test('14. Yaxlitlik: yuk balansi, takroriy taqsimlash, sig\'im va kompaniyalar izolyatsiyasi', async () => {
    // Birinchi (yakunlangan) jo'natma bo'yicha yuk hisobi: har bir qop qayerga ketgani yopiladi
    await refresh();
    const tr = shipment.transfers;
    const sumKind = (kind, destId) => tr.filter((x) => x.kind === kind && (!destId || x.destination_id === destId)).reduce((a, x) => a + x.qty, 0);
    assert.strictEqual(sumKind('plant_loading'), 375);
    assert.strictEqual(shipment.destinations.reduce((a, d) => a + d.planned_qty, 0), 375);
    for (const d of shipment.destinations) {
      const sess = d.session;
      // qabul + shikast + yetishmadi = kutilgan (yo'nalish rejasi)
      assert.strictEqual(sumKind('crossdock_receipt', d.id) + sess.damaged_qty + sess.missing_qty, d.planned_qty, d.city);
      assert.strictEqual(sess.received_qty + sess.damaged_qty + sess.missing_qty, sess.expected_qty);
      // hubdan chiqqan = qabul qilingan, qoldiq 0
      assert.strictEqual(sumKind('crossdock_to_vehicle', d.id), sess.received_qty);
      assert.strictEqual(sess.transferred_qty, sess.received_qty);
      assert.strictEqual(sess.remaining_qty, 0);
      // do'konlar qabul qilgani = transferlar = yo'nalish yetkazildi
      const delivered = d.store_orders.reduce((a, o) => a + o.delivered_qty, 0);
      assert.strictEqual(sumKind('shop_delivery', d.id), delivered);
      assert.strictEqual(d.delivered_qty, delivered);
      for (const r of d.runs) {
        const orders = d.store_orders.filter((o) => o.delivery_run_id === r.id);
        assert.ok(r.loaded_qty >= orders.reduce((a, o) => a + o.delivered_qty, 0));
        assert.ok(r.loaded_qty * 50 <= r.vehicle.capacity_kg, `${r.vehicle.plate_number} sig'imdan oshgan`);
        // har bir do'kon tasdig'i kim qabul qilgani va vaqti bilan saqlangan
        for (const o of orders) assert.ok(o.delivered_at && o.received_by_name, o.shop.name);
      }
    }
    assert.strictEqual(sam.delivered_qty + qar.delivered_qty, 371); // 150 + 221 (2 shikast, 2 qaytarildi)
    // bitta do'kon buyurtmasi faqat bir marta topshirilgan
    const shopIds = tr.filter((x) => x.kind === 'shop_delivery').map((x) => x.store_order_id);
    assert.strictEqual(new Set(shopIds).size, shopIds.length);
    const { rows: dup } = await db.pool.query(
      `SELECT store_order_id FROM sd_transfers WHERE kind = 'shop_delivery' GROUP BY store_order_id HAVING COUNT(*) > 1`);
    assert.strictEqual(dup.length, 0);

    // Boshqa kompaniya (Buxoro Logistik) hech bir obyektga yeta olmaydi
    const out = api('outsider');
    const run = sam.runs[0];
    const order = sam.store_orders[0];
    const denied = [
      await out.get(`/shipments/${shipment.shipment.id}/audit`),
      await out.put(`/shipments/${shipment.shipment.id}/destinations`, { destinations: [] }),
      await out.put(`/destinations/${qar.id}/store-orders`, { orders: [] }),
      await out.post(`/destinations/${qar.id}/arrive`),
      await out.post(`/destinations/${qar.id}/unloading`),
      await out.post(`/destinations/${qar.id}/verify`, { received_qty: 1, condition: 'good' }),
      await out.post(`/destinations/${qar.id}/runs`, { vehicle_id: V(7), store_order_ids: [order.id] }),
      await out.post(`/runs/${run.id}/load`, { qty: 1 }),
      await out.post(`/runs/${run.id}/depart`),
      await out.del(`/runs/${run.id}`),
      await out.post(`/store-orders/${order.id}/deliver`, { delivered_qty: 1 }),
      await out.patch(`/store-orders/${order.id}`, { qty: 1, reason: 'x' }),
      await out.post(`/shipments/${shipment.shipment.id}/status`, { action: 'delayed', reason: 'x' }),
    ];
    denied.forEach((res) => assert.ok([403, 404].includes(res.status), `${res.req.method} ${res.req.path} -> ${res.status}`));
    const board = expect(await out.get('/crossdock/board'), 200);
    assert.strictEqual(board.length, 0);
    const outMd = expect(await out.get('/master-data'), 200);
    assert.ok(!outMd.locations.some((l) => l.company_id === M));

    // Sig'im: 150 qop (7 500 kg) 5 t transportga sig'maydi
    const s4 = expect(await disp.post('/shipments', {
      product_id: PRODUCT, origin_location_id: L(1), total_qty: 150,
      destinations: [{ crossdock_location_id: L(2), planned_qty: 150 }] }), 201);
    const d4 = s4.destinations[0];
    const al = expect(await disp.put(`/destinations/${d4.id}/store-orders`, { orders: [{ shop_location_id: L(12), qty: 150 }] }), 200);
    assert.ok(al);
    expect(await disp.post(`/shipments/${s4.shipment.id}/linehaul`, { vehicle_id: V(1) }), 200);
    expect(await disp.post(`/shipments/${s4.shipment.id}/plan`), 200);
    const det = expect(await disp.get(`/shipments/${s4.shipment.id}`), 200);
    const res = expect(await disp.post(`/destinations/${d4.id}/runs`, { vehicle_id: V(4), store_order_ids: [det.destinations[0].store_orders[0].id] }), 400);
    assert.match(res.error, /Sig'im yetarli emas: 7500 kg/);
  });

  await t.test('15. Cross-docking sozlamasi: maqsad 1–3 soat, ogohlantirish chegarasi', async () => {
    const dir = api('director');
    let st = expect(await disp.get('/settings'), 200);
    assert.strictEqual(st.crossdock_target_minutes, 180);
    assert.strictEqual(st.crossdock_warn_minutes, 120);
    expect(await disp.put('/settings', { crossdock_target_minutes: 120 }), 403);               // faqat rahbar
    expect(await api('vanDriver').get('/settings'), 403);
    expect(await dir.put('/settings', { crossdock_target_minutes: 200 }), 400);               // 3 soatdan ko'p
    expect(await dir.put('/settings', { crossdock_target_minutes: 45 }), 400);                // 1 soatdan kam
    expect(await dir.put('/settings', { crossdock_target_minutes: 120, crossdock_warn_minutes: 120 }), 400); // chegara < maqsad
    st = expect(await dir.put('/settings', { crossdock_target_minutes: 120, crossdock_warn_minutes: 90 }), 200);
    assert.strictEqual(st.crossdock_target_minutes, 120);
    // boshqa kompaniya sozlamasi o'zgarmaydi
    assert.strictEqual(expect(await api('outsider').get('/settings'), 200).crossdock_target_minutes, 180);
    const audit = await db.pool.query(`SELECT data FROM audit_logs WHERE action = 'sd.settings.update'`);
    assert.strictEqual(audit.rows.length, 1);
    assert.strictEqual(audit.rows[0].data.new.crossdock_target_minutes, 120);

    // Yangi jo'natma: kelishda maqsad berilmasa sozlama ishlatiladi
    const s5 = expect(await disp.post('/shipments', {
      product_id: PRODUCT, origin_location_id: L(1), total_qty: 10,
      destinations: [{ crossdock_location_id: L(3), planned_qty: 10 }] }), 201);
    const d5 = s5.destinations[0];
    expect(await disp.put(`/destinations/${d5.id}/store-orders`, { orders: [{ shop_location_id: L(24), qty: 10 }] }), 200);
    expect(await disp.post(`/shipments/${s5.shipment.id}/linehaul`, { vehicle_id: V(5) }), 200);
    expect(await disp.post(`/shipments/${s5.shipment.id}/plan`), 200);
    expect(await disp.post(`/shipments/${s5.shipment.id}/dispatch`, { loaded_qty: 10 }), 200);
    expect(await disp.post(`/shipments/${s5.shipment.id}/depart`), 200);
    expect(await disp.post(`/destinations/${d5.id}/arrive`, { target_minutes: 30 }), 400);    // 1 soatdan kam
    expect(await disp.post(`/destinations/${d5.id}/arrive`, { target_minutes: 240 }), 400);   // 3 soatdan ko'p
    const det = expect(await disp.post(`/destinations/${d5.id}/arrive`), 200);
    assert.strictEqual(det.destinations[0].session.target_minutes, 120);
    assert.strictEqual(det.destinations[0].session.warn_minutes, 90);
    const row = (b) => b.find((x) => x.destination_id === d5.id);
    let b = expect(await disp.get('/crossdock/board'), 200);
    assert.deepStrictEqual([row(b).is_warning, row(b).is_overdue], [false, false]);
    const shift = (m) => db.pool.query(`UPDATE sd_crossdock_sessions SET arrived_at = NOW() - make_interval(mins => $2) WHERE destination_id = $1`, [d5.id, m]);
    await shift(95);
    b = expect(await disp.get('/crossdock/board'), 200);
    assert.deepStrictEqual([row(b).is_warning, row(b).is_overdue, row(b).elapsed_minutes], [true, false, 95]);
    await shift(125);
    b = expect(await disp.get('/crossdock/board'), 200);
    assert.deepStrictEqual([row(b).is_warning, row(b).is_overdue], [false, true]);
    // eski sessiya qiymatlari keyingi sozlama o'zgarishidan ta'sirlanmaydi
    expect(await dir.put('/settings', { crossdock_target_minutes: 180, crossdock_warn_minutes: 120 }), 200);
    b = expect(await disp.get('/crossdock/board'), 200);
    assert.strictEqual(row(b).target_minutes, 120);
  });

  await t.test('16. Demo vositalari: faqat yoqilganda, faqat DEMO jo\'natmalar, transportlar bo\'shaydi', async () => {
    delete process.env.SD_DEMO_TOOLS;
    expect(await disp.post('/demo/close'), 404);
    assert.strictEqual(expect(await disp.get('/settings'), 200).demo_tools, false);
    process.env.SD_DEMO_TOOLS = 'true';
    t.after(() => { delete process.env.SD_DEMO_TOOLS; delete process.env.KARVANDOR_MODE; });
    // SEC-R18-03: SD_DEMO_TOOLS=true yetarli emas — KARVANDOR_MODE=demo ham aniq kerak
    delete process.env.KARVANDOR_MODE;
    expect(await disp.post('/demo/close'), 404);
    assert.strictEqual(expect(await disp.get('/settings'), 200).demo_tools, false);
    process.env.KARVANDOR_MODE = 'demo';
    assert.strictEqual(expect(await disp.get('/settings'), 200).demo_tools, true);

    // Yarim yo'lda qolgan demo: cross-dockda turibdi, kichik transport rejada
    const demo = expect(await disp.post('/shipments', {
      product_id: PRODUCT, origin_location_id: L(1), total_qty: 10, notes: 'DEMO: test',
      destinations: [{ crossdock_location_id: L(2), planned_qty: 10 }] }), 201);
    const dd = demo.destinations[0];
    expect(await disp.put(`/destinations/${dd.id}/store-orders`, { orders: [{ shop_location_id: L(13), qty: 10 }] }), 200);
    expect(await disp.post(`/shipments/${demo.shipment.id}/linehaul`, { vehicle_id: V(4) }), 200);
    expect(await disp.post(`/shipments/${demo.shipment.id}/plan`), 200);
    let det = expect(await disp.get(`/shipments/${demo.shipment.id}`), 200);
    expect(await disp.post(`/destinations/${dd.id}/runs`, { vehicle_id: V(3), store_order_ids: [det.destinations[0].store_orders[0].id] }), 201);
    expect(await disp.post(`/shipments/${demo.shipment.id}/dispatch`, { loaded_qty: 10 }), 200);
    expect(await disp.post(`/shipments/${demo.shipment.id}/depart`), 200);
    expect(await disp.post(`/destinations/${dd.id}/arrive`), 200);

    // Vaqtni surish: faqat DEMO, 1–240 daqiqa, faqat o'z kompaniyasi
    const nonDemo = (await db.pool.query(`SELECT id FROM sd_shipments WHERE notes IS NULL AND status NOT IN ('delivered','cancelled') LIMIT 1`)).rows[0].id;
    expect(await disp.post(`/demo/shipments/${nonDemo}/shift-time`, { minutes: 60 }), 403);
    expect(await disp.post(`/demo/shipments/${demo.shipment.id}/shift-time`, { minutes: 500 }), 400);
    expect(await api('outsider').post(`/demo/shipments/${demo.shipment.id}/shift-time`, { minutes: 60 }), 404);
    det = expect(await disp.post(`/demo/shipments/${demo.shipment.id}/shift-time`, { minutes: 100 }), 200);
    assert.ok(det.destinations[0].session.elapsed_minutes >= 100);

    // Yangi jo'natmaga shu transportlar band
    const other = expect(await disp.post('/shipments', {
      product_id: PRODUCT, origin_location_id: L(1), total_qty: 10,
      destinations: [{ crossdock_location_id: L(3), planned_qty: 10 }] }), 201);
    expect(await disp.post(`/shipments/${other.shipment.id}/linehaul`, { vehicle_id: V(3) }), 409);

    // Yopish: haydovchi mumkin emas; boshqa kompaniya demosiga ta'sir qilmaydi
    expect(await api('vanDriver').post('/demo/close'), 403);
    assert.deepStrictEqual(expect(await api('outsider').post('/demo/close'), 200).closed, []);
    const activeBefore = (await db.pool.query(`SELECT id, status FROM sd_shipments WHERE notes IS NULL AND status NOT IN ('delivered','cancelled')`)).rows;
    const res = expect(await disp.post('/demo/close', { reason: 'Hackathon: qayta boshlash' }), 200);
    assert.deepStrictEqual(res.closed, [demo.shipment.shipment_no]);
    det = expect(await disp.get(`/shipments/${demo.shipment.id}`), 200);
    assert.strictEqual(det.shipment.status, 'cancelled');
    assert.ok(det.destinations[0].runs.every((r) => r.status === 'cancelled'));
    assert.ok(det.destinations[0].session.completed_at);
    assert.ok(!expect(await disp.get('/crossdock/board'), 200).some((b) => b.shipment_id === demo.shipment.id));
    // DEMO bo'lmagan jo'natmalar o'zgarmadi
    const activeAfter = (await db.pool.query(`SELECT id, status FROM sd_shipments WHERE notes IS NULL AND status NOT IN ('delivered','cancelled')`)).rows;
    assert.deepStrictEqual(activeAfter, activeBefore);
    // Transportlar bo'shadi
    expect(await disp.post(`/shipments/${other.shipment.id}/linehaul`, { vehicle_id: V(3) }), 200);
    // Takroriy yopish: hech narsa qolmagan
    assert.deepStrictEqual(expect(await disp.post('/demo/close'), 200).closed, []);
    const audit = (await db.pool.query(`SELECT action FROM audit_logs WHERE action LIKE 'sd.demo.%' ORDER BY id`)).rows.map((r) => r.action);
    assert.deepStrictEqual(audit, ['sd.demo.time_shift', 'sd.demo.close']);
  });
});
