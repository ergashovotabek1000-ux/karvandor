const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../../src/dealerless/store');

test('newId is used for inserts', () => {
  assert.equal(createStore({}, { newId: t => 'X-' + t }).insert('legs', {}).id, 'X-legs');
});

test('changes merges update into same-unit insert', () => {
  const s = createStore({}, { track: true });
  const row = s.insert('legs', { a: 1 });
  s.update('legs', row.id, { a: 2 });
  assert.deepEqual(s.changes(), { inserts: [{ table: 'legs', row: { id: row.id, created_at: row.created_at, a: 2 } }], updates: [] });
});

test('changes merges repeated updates of a loaded row', () => {
  const s = createStore({ legs: [{ id: 'l1', a: 0, b: 0 }] }, { track: true });
  s.update('legs', 'l1', { a: 1 });
  s.update('legs', 'l1', { b: 2 });
  assert.deepEqual(s.changes().updates, [{ table: 'legs', id: 'l1', patch: { a: 1, b: 2 } }]);
});

test('untracked store has no changes()', () => {
  assert.equal(createStore({}).changes, undefined);
});

test('changes output does not alias live rows', () => {
  const s = createStore({}, { track: true });
  const row = s.insert('legs', { a: 1 });
  s.changes().inserts[0].row.a = 99;
  assert.equal(s.get('legs', row.id).a, 1);
});
