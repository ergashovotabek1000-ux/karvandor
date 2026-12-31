/**
 * Yo'l marshruti (/api/v1/core/route): Valhalla javobi chiziqqa aylanadi, Valhalla xato bersa — to'g'ri chiziq,
 * JWT talab qilinadi, noto'g'ri nuqtalar rad etiladi. Valhalla o'rnida lokal soxta HTTP server.
 */
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const request = require('supertest');
const { loadAppWithFake, tokenFor } = require('./helpers/fakeSupabase');

function encode6(points) {
  let out = '', plat = 0, plng = 0;
  const enc = (v) => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  for (const [lat, lng] of points) {
    const a = Math.round(lat * 1e6), b = Math.round(lng * 1e6);
    out += enc(a - plat) + enc(b - plng); plat = a; plng = b;
  }
  return out;
}

test("Yo'l marshruti: Valhalla, zaxira va himoya", async (t) => {
  let calls = 0;
  const fake = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      calls++;
      const j = JSON.parse(body);
      if (j.locations[0].lat > 41) { res.writeHead(500); return res.end('x'); } // Toshkent: server xatosi
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ trip: { summary: { length: 271.4, time: 13500 },
        legs: [{ shape: encode6([[40.0844, 65.3792], [39.9, 65.9], [39.6542, 66.9597]]) }] } }));
    });
  });
  await new Promise((r) => fake.listen(0, r));
  t.after(() => fake.close());
  process.env.VALHALLA_URL = `http://127.0.0.1:${fake.address().port}`;
  const { app } = loadAppWithFake();
  const tok = tokenFor({ userId: 'aaaaaaaa-0000-0000-0000-000000000031', role: 'cargo_owner', companyId: '22222222-0000-0000-0000-000000000001' });
  const post = (body, auth = true) => { const r = request(app).post('/api/v1/core/route'); return (auth ? r.set('Authorization', `Bearer ${tok}`) : r).send(body); };
  const NAV = { lat: 40.0844, lng: 65.3792 }, SAM = { lat: 39.6542, lng: 66.9597 }, TOSH = { lat: 41.2995, lng: 69.2401 };

  await t.test('JWT kerak, nuqtalar tekshiriladi', async () => {
    assert.strictEqual((await post({ points: [NAV, SAM] }, false)).status, 401);
    assert.strictEqual((await post({ points: [NAV] })).status, 400);
    assert.strictEqual((await post({ points: [NAV, { lat: 'x', lng: 1 }] })).status, 400);
    assert.strictEqual((await post({ points: [NAV, { lat: 95, lng: 1 }] })).status, 400);
    assert.strictEqual(calls, 0);
  });

  await t.test("Valhalla javobi: km, daqiqa va yo'l chizig'i; takroriy so'rov keshdan", async () => {
    const r = await post({ points: [NAV, SAM] });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.source, 'valhalla');
    assert.strictEqual(r.body.km, 271.4);
    assert.strictEqual(r.body.min, 225);
    assert.strictEqual(r.body.shape.length, 3);
    assert.ok(Math.abs(r.body.shape[1].lat - 39.9) < 1e-6);
    const again = await post({ points: [NAV, SAM] });
    assert.deepStrictEqual(again.body, r.body);
    assert.strictEqual(calls, 1, "ikkinchi so'rov Valhalla'ga bormaydi");
  });

  await t.test("Valhalla xato bersa: to'g'ri chiziq", async () => {
    const r = await post({ points: [TOSH, NAV] });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.source, 'straight');
    assert.strictEqual(r.body.shape.length, 2);
    assert.ok(r.body.km > 300);
  });
});
