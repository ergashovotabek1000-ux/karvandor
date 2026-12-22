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
    rpc(fn, args) { ops.push({ table: fn, op: 'rpc', args: [fn, args] }); return Promise.resolve(result(fn, 'rpc')); },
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

const rpcOps = c => c.ops.filter(o => o.op === 'rpc');

test('apply sends the whole change set in one dl_apply call, inserts in TABLES order, updates after', async () => {
  const c = fakeClient();
  await createSupabaseAdapter(c).apply({
    inserts: [{ table: 'legs', row: { id: 'l' } }, { table: 'shipments', row: { id: 's' } }],
    updates: [{ table: 'shop_orders', id: 'o', patch: { status: 'planned' } }],
  });
  assert.deepEqual(c.ops.map(o => o.op), ['rpc']);
  assert.deepEqual(rpcOps(c)[0].args, ['dl_apply', { changes: {
    inserts: [{ table: 'shipments', row: { id: 's' } }, { table: 'legs', row: { id: 'l' } }],
    updates: [{ table: 'shop_orders', id: 'o', patch: { status: 'planned' } }],
  } }]);
});

test('apply defers drivers.vehicle_id into an update (circular FK)', async () => {
  const c = fakeClient();
  await createSupabaseAdapter(c).apply({ inserts: [{ table: 'drivers', row: { id: 'd', vehicle_id: 'v' } }, { table: 'vehicles', row: { id: 'v', driver_id: 'd' } }], updates: [] });
  assert.deepEqual(rpcOps(c)[0].args[1].changes, {
    inserts: [{ table: 'drivers', row: { id: 'd' } }, { table: 'vehicles', row: { id: 'v', driver_id: 'd' } }],
    updates: [{ table: 'drivers', id: 'd', patch: { vehicle_id: 'v' } }],
  });
});

test('apply throws when dl_apply fails; an empty change set makes no call', async () => {
  const c = fakeClient({ failOn: 'dl_apply.rpc' });
  await assert.rejects(createSupabaseAdapter(c).apply({ inserts: [{ table: 'shipments', row: {} }], updates: [] }), /dl_apply: x/);
  const idle = fakeClient();
  await createSupabaseAdapter(idle).apply({ inserts: [], updates: [{ table: 'legs', id: 'l', patch: {} }] });
  assert.equal(idle.ops.length, 0);
});

test('apply against real Postgres: a failing second insert writes nothing (atomic flush)', async () => {
  const { bootMigratedDb } = require('./live-boot');
  const db = await bootMigratedDb();
  const pgClient = { rpc: async (fn, args) => {
    try { await db.query(`SELECT public.${fn}($1)`, [JSON.stringify(args.changes)]); return { data: null, error: null }; }
    catch (e) { return { data: null, error: { message: e.message } }; }
  } };
  const SHIP = '22222222-0000-0000-0000-000000000009';
  await assert.rejects(createSupabaseAdapter(pgClient).apply({ inserts: [
    { table: 'shipments', row: { id: SHIP, shipper_company_id: '11111111-0000-0000-0000-000000000001', status: 'planned' } },
    { table: 'legs', row: { shipment_id: SHIP, kind: 'NOT_A_KIND' } },
  ], updates: [] }), /dl_apply/);
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM shipments`)).rows[0].n, 0);
});

test('dl_apply allows exactly the rowmap TABLES', () => {
  const fs = require('fs'); const path = require('path');
  const sql = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'supabase', 'migrations', '005_dl_apply.sql'), 'utf8');
  const list = sql.match(/allowed CONSTANT text\[\] := ARRAY\[([^\]]*)\]/)[1].match(/'([a-z_]+)'/g).map(x => x.slice(1, -1));
  assert.deepEqual([...list].sort(), [...TABLES].sort());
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
