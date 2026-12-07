/**
 * OpenAPI hujjati koddagi marshrutlar bilan bir xil bo'lishi kerak (hujjat orqada qolmasin).
 */
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { loadAppWithFake } = require('./helpers/fakeSupabase');
const { ROUTES, buildSpec } = require('../src/openapi/spec');

const MOUNTS = { '/api/v1/distribution': 'distribution', '/api/v1/marketplace': 'marketplace', '/api/v1/driver': 'driver', '/api/v1/core': 'core' };

test("OpenAPI: har bir /api/v1 marshruti hujjatda bor va aksincha", () => {
  loadAppWithFake();
  const actual = new Set(['POST /api/auth/telegram']);
  for (const [pre, m] of Object.entries(MOUNTS)) {
    const r = require(`../src/modules/${m}/router`);
    for (const l of r.stack) {
      if (!l.route) continue;
      for (const meth of Object.keys(l.route.methods)) {
        actual.add(`${meth.toUpperCase()} ${pre}${l.route.path.replace(/:(\w+)/g, '{$1}')}`);
      }
    }
  }
  const documented = new Set(ROUTES.map(([m, p]) => `${m.toUpperCase()} ${p}`));
  assert.deepStrictEqual([...actual].filter((x) => !documented.has(x)), [], 'hujjatda yo\'q marshrutlar');
  assert.deepStrictEqual([...documented].filter((x) => !actual.has(x)), [], 'kodda yo\'q, hujjatda bor');
});

test('OpenAPI: /api/v1/openapi.json beriladi, 3.1, ochiq va yopiq marshrutlar belgilangan', async () => {
  const { app } = loadAppWithFake();
  const res = await request(app).get('/api/v1/openapi.json');
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.openapi, '3.1.0');
  assert.deepStrictEqual(res.body.paths['/api/v1/marketplace/regions'].get.security, []);
  assert.deepStrictEqual(res.body.paths['/api/v1/driver/tasks'].get.security, [{ bearer: [] }]);
  assert.strictEqual(res.body.paths['/api/v1/driver/runs/{id}/scan'].post.parameters[0].name, 'id');
  assert.deepStrictEqual(buildSpec(), res.body);
});
