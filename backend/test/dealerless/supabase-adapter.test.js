const test = require('node:test');
const assert = require('node:assert/strict');
const { TABLES } = require('../../src/dealerless/rowmap');
const { createSupabaseAdapter } = require('../../src/dealerless/supabase-adapter');

// Records every call; failOn = 'table.op' makes that call return an error.
function fakeClient({ failOn } = {}) {
  const ops = [];
  const result = (table, op) => (failOn === `${table}.${op}` ? { data: null, error: { message: 'x' } } : { data: [{ id: `${table}-row` }], error: null });
  return {
    ops,
    from(table) {
      return {
        select(cols) { return { range: () => { ops.push({ table, op: 'select', args: [cols] }); return Promise.resolve(result(table, 'select')); } }; },
        insert(rows) { ops.push({ table, op: 'insert', args: [rows] }); return Promise.resolve(result(table, 'insert')); },
        update(patch) {
          return { eq(col, val) { ops.push({ table, op: 'update', args: [patch, col, val] }); return Promise.resolve(result(table, 'update')); } };
        },
      };
    },
  };
}

test('loadAll reads every table', async () => {
  const c = fakeClient();
  const all = await createSupabaseAdapter(c).loadAll();
  assert.deepEqual(c.ops.map(o => o.table), TABLES);
  assert.ok(c.ops.every(o => o.op === 'select' && o.args[0] === '*'));
  assert.deepEqual(all.legs, [{ id: 'legs-row' }]);
});

test('apply orders inserts by TABLES then updates', async () => {
  const c = fakeClient();
  await createSupabaseAdapter(c).apply({
    inserts: [{ table: 'legs', row: { id: 'l' } }, { table: 'shipments', row: { id: 's' } }],
    updates: [{ table: 'shop_orders', id: 'o', patch: { status: 'planned' } }],
  });
  assert.deepEqual(c.ops.map(o => `${o.table}.${o.op}`), ['shipments.insert', 'legs.insert', 'shop_orders.update']);
  assert.deepEqual(c.ops[2].args, [{ status: 'planned' }, 'id', 'o']);
});

test('apply defers drivers.vehicle_id into an update (circular FK)', async () => {
  const c = fakeClient();
  await createSupabaseAdapter(c).apply({ inserts: [{ table: 'drivers', row: { id: 'd', vehicle_id: 'v' } }, { table: 'vehicles', row: { id: 'v', driver_id: 'd' } }], updates: [] });
  assert.deepEqual(c.ops.map(o => `${o.table}.${o.op}`), ['drivers.insert', 'vehicles.insert', 'drivers.update']);
  assert.deepEqual(c.ops[0].args[0], [{ id: 'd' }]);
  assert.deepEqual(c.ops[2].args, [{ vehicle_id: 'v' }, 'id', 'd']);
});

test('apply throws on the first error and stops', async () => {
  const c = fakeClient({ failOn: 'shipments.insert' });
  await assert.rejects(createSupabaseAdapter(c).apply({ inserts: [{ table: 'shipments', row: {} }, { table: 'legs', row: {} }], updates: [] }), /x/);
  assert.ok(!c.ops.some(o => o.table === 'legs'));
});

test('loadAll pages past the 1000-row PostgREST limit', async () => {
  const big = Array.from({ length: 2300 }, (_, i) => ({ id: i }));
  const ranges = [];
  const client = {
    from(table) {
      return {
        select() {
          return {
            range(a, b) {
              if (table === 'notifications') ranges.push([a, b]);
              return Promise.resolve({ data: table === 'notifications' ? big.slice(a, b + 1) : [], error: null });
            },
          };
        },
      };
    },
  };
  const all = await createSupabaseAdapter(client).loadAll();
  assert.equal(all.notifications.length, 2300);
  assert.deepEqual(ranges, [[0, 999], [1000, 1999], [2000, 2999]]);
});

test('loadAll throws when a select fails', async () => {
  await assert.rejects(createSupabaseAdapter(fakeClient({ failOn: 'legs.select' })).loadAll(), /x/);
});
