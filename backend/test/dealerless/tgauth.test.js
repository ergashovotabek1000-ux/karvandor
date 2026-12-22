const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { verifyInitData, signToken, readToken } = require('../../src/dealerless/tgauth');
const { makeInitData } = require('./tg-helper');

const TOKEN = '123:abc';
const NOW = 1_800_000_000;
const tgUser = { id: 42, first_name: 'Ali', username: 'ali' };

test('valid initData verifies', () => {
  const r = verifyInitData(makeInitData(TOKEN, { user: tgUser, auth_date: NOW - 60, start_param: 'AB12CD34' }), TOKEN, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.user.id, 42);
  assert.equal(r.startParam, 'AB12CD34');
});

test('tampered hash → BAD_HASH', () => {
  const r = verifyInitData(makeInitData(TOKEN, { user: tgUser, auth_date: NOW, hash: 'f'.repeat(64) }), TOKEN, NOW);
  assert.deepEqual(r, { ok: false, reason: 'BAD_HASH' });
  assert.deepEqual(verifyInitData(makeInitData('999:other', { user: tgUser, auth_date: NOW }), TOKEN, NOW), { ok: false, reason: 'BAD_HASH' });
  assert.deepEqual(verifyInitData('', TOKEN, NOW), { ok: false, reason: 'BAD_HASH' });
});

test('auth_date 2 days old → EXPIRED', () => {
  assert.deepEqual(verifyInitData(makeInitData(TOKEN, { user: tgUser, auth_date: NOW - 2 * 86400 }), TOKEN, NOW), { ok: false, reason: 'EXPIRED' });
});

test('missing user → NO_USER', () => {
  assert.deepEqual(verifyInitData(makeInitData(TOKEN, { auth_date: NOW }), TOKEN, NOW), { ok: false, reason: 'NO_USER' });
});

test('token round-trip', () => {
  const t = signToken({ id: 'u1', role: 'driver', company_id: 'c1' }, 's3cret');
  assert.deepEqual((({ sub, role, company_id }) => ({ sub, role, company_id }))(readToken(`Bearer ${t}`, 's3cret')), { sub: 'u1', role: 'driver', company_id: 'c1' });
});

test('readToken rejects a token signed with another secret, or no header', () => {
  const t = signToken({ id: 'u1', role: 'driver', company_id: null }, 'other');
  assert.equal(readToken(`Bearer ${t}`, 's3cret'), null);
  assert.equal(readToken(undefined, 's3cret'), null);
  assert.equal(readToken('Basic abc', 's3cret'), null);
});

test('legacy telegramAuth rejects bad initData without DEMO_AUTH', async () => {
  const dbPath = require.resolve(path.join(__dirname, '..', '..', 'src', 'db', 'supabase'));
  const chain = { select: () => chain, eq: () => chain, single: async () => ({ data: null, error: { code: 'X' } }) };
  require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { from: () => chain } };
  const saved = { ...process.env };
  delete process.env.NODE_ENV; delete process.env.DEMO_AUTH;
  process.env.ADMIN_BOT_TOKEN = TOKEN;
  try {
    const { telegramAuth } = require('../../src/middleware/auth');
    let status = 200;
    const res = { status(s) { status = s; return this; }, json() { return this; } };
    await telegramAuth({ body: { initData: makeInitData(TOKEN, { user: tgUser, hash: 'f'.repeat(64) }), botType: 'admin' } }, res);
    assert.equal(status, 401);
  } finally {
    process.env = saved;
    delete require.cache[dbPath];
  }
});
