const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../../src/dealerless/store');
const { createClock } = require('../../src/dealerless/clock');
const { demoSeed, DEMO_START } = require('../../src/dealerless/seed');
const { createDealerlessService } = require('../../src/dealerless/service');

const rejects = (fn, status, code) => assert.throws(fn, e => e.status === status && (!code || e.code === code), `expected ${status} ${code}`);

function setup() {
  const store = createStore(demoSeed());
  const clock = createClock(DEMO_START);
  const svc = createDealerlessService({ store, clock, notifier: { send() {} } });
  const u = id => store.get('users', id);
  return { store, clock, svc, u };
}
const tg = (id, first_name = 'Yangi') => ({ id, first_name, last_name: 'Haydovchi', username: `u${id}` });
const allOrders = t => t.store.all('shop_orders').map(o => o.id);
const joinDriver = (t, tgId = 501) => {
  const { code } = t.svc.createInvite(t.u('u-disp-sam'), { role: 'driver' });
  const user = t.svc.loginTelegram(tg(tgId), { inviteCode: code });
  const vehicle = t.svc.registerVehicle(user, { plate: '30 Z 999 ZZ', kind: 'small', capacity_t: 5, region: 'Samarqand' });
  return { code, user, vehicle, driver: t.store.all('drivers', d => d.user_id === user.id)[0] };
};

test('dispatcher invite → driver joins unapproved and is not proposable', () => {
  const t = setup();
  const { code, user, vehicle, driver } = joinDriver(t);
  assert.match(code, /^[A-Z0-9]{8}$/);
  assert.equal(user.role, 'driver');
  assert.equal(user.company_id, 'co-sam-trans');
  assert.equal(driver.approved_by_company_at, null);
  assert.equal(vehicle.approved_by_company_at, null);
  assert.equal(driver.vehicle_id, vehicle.id);
  assert.equal(vehicle.driver_id, driver.id);
  const r = t.svc.createShipment(t.u('u-zavod'), allOrders(t));
  assert.ok(!r.legs.some(l => l.vehicle_id === vehicle.id));
});

test('approveDriver makes the vehicle proposable', () => {
  const t = setup();
  const { vehicle, driver } = joinDriver(t);
  const approved = t.svc.approveDriver(t.u('u-disp-sam'), driver.id);
  assert.equal(approved.approved_by_company_at, t.clock.iso());
  assert.equal(t.store.get('vehicles', vehicle.id).approved_by_company_at, t.clock.iso());
  t.store.update('vehicles', 'veh-sanjar', { status: 'maintenance' });
  const r = t.svc.createShipment(t.u('u-zavod'), allOrders(t));
  const samSh = r.legs.find(l => l.kind === 'lastmile' && l.district === 'Samarqand sh.');
  assert.equal(samSh.vehicle_id, vehicle.id);
});

test('code reuse → INVITE_USED; expired → INVITE_EXPIRED; unknown → INVITE_NOT_FOUND; no user created', () => {
  const t = setup();
  const { code } = joinDriver(t);
  const before = t.store.all('users').length;
  rejects(() => t.svc.loginTelegram(tg(502), { inviteCode: code }), 409, 'INVITE_USED');
  const fresh = t.svc.createInvite(t.u('u-disp-sam'), { role: 'driver' });
  t.clock.advance(8 * 24 * 60);
  rejects(() => t.svc.loginTelegram(tg(503), { inviteCode: fresh.code }), 409, 'INVITE_EXPIRED');
  rejects(() => t.svc.loginTelegram(tg(504), { inviteCode: 'NOPE0000' }), 404, 'INVITE_NOT_FOUND');
  assert.equal(t.store.all('users').length, before);
});

test('unknown Telegram user without invite → NOT_REGISTERED, no user row', () => {
  const t = setup();
  const before = t.store.all('users').length;
  rejects(() => t.svc.loginTelegram(tg(600), {}), 403, 'NOT_REGISTERED');
  assert.equal(t.store.all('users').length, before);
});

test('existing user logs in again without an invite and gets the same row', () => {
  const t = setup();
  const { user } = joinDriver(t, 700);
  assert.equal(t.svc.loginTelegram(tg(700), {}).id, user.id);
});

test('superadmin telegram id gets a superadmin row on first login', () => {
  const t = setup();
  const a = t.svc.loginTelegram(tg(9001, 'Otabek'), { superadminTelegramId: '9001' });
  assert.equal(a.role, 'superadmin');
  assert.equal(a.telegram_id, 9001);
  assert.equal(t.svc.loginTelegram(tg(9001), { superadminTelegramId: '9001' }).id, a.id);
});

test('shipper creates a shop invite; redeeming creates the shop with owner', () => {
  const t = setup();
  const shop = { name: 'Yangi Do‘kon', region: 'Samarqand', district: 'Urgut', lat: 39.4, lng: 67.25, phone: '+998 90 000 00 00' };
  const { code } = t.svc.createInvite(t.u('u-zavod'), { role: 'shop', shop });
  const owner = t.svc.loginTelegram(tg(800), { inviteCode: code });
  assert.equal(owner.role, 'shop');
  const row = t.store.all('shops', s => s.owner_user_id === owner.id)[0];
  assert.equal(row.name, 'Yangi Do‘kon');
  assert.equal(row.shipper_company_id, 'co-navoiy-un');
  rejects(() => t.svc.createInvite(t.u('u-zavod'), { role: 'shop', shop: { name: 'x' } }), 400, 'BAD_SHOP');
});

test('role limits on invites', () => {
  const t = setup();
  rejects(() => t.svc.createInvite(t.u('u-zavod'), { role: 'driver' }), 403, 'FORBIDDEN');
  rejects(() => t.svc.createInvite(t.u('u-disp-sam'), { role: 'shop' }), 403, 'FORBIDDEN');
  rejects(() => t.svc.createInvite(t.u('u-sanjar'), { role: 'driver' }), 403, 'FORBIDDEN');
  const adm = t.u('u-admin');
  rejects(() => t.svc.createInvite(adm, { role: 'dispatcher' }), 400, 'BAD_COMPANY');
  rejects(() => t.svc.createInvite(adm, { role: 'dispatcher', company_id: 'co-navoiy-un' }), 400, 'BAD_COMPANY');
  const { code } = t.svc.createInvite(adm, { role: 'shipper', company_id: 'co-navoiy-un' });
  assert.equal(t.svc.loginTelegram(tg(900), { inviteCode: code }).company_id, 'co-navoiy-un');
});

test('dispatcher cannot approve another company\'s driver → 403; no vehicle → NO_VEHICLE', () => {
  const t = setup();
  const { driver } = joinDriver(t);
  rejects(() => t.svc.approveDriver(t.u('u-disp-qar'), driver.id), 403, 'FORBIDDEN');
  const { code } = t.svc.createInvite(t.u('u-disp-sam'), { role: 'driver' });
  const bare = t.svc.loginTelegram(tg(1001), { inviteCode: code });
  const bareDriver = t.store.all('drivers', d => d.user_id === bare.id)[0];
  rejects(() => t.svc.approveDriver(t.u('u-disp-sam'), bareDriver.id), 409, 'NO_VEHICLE');
});

test('registerVehicle validates and runs once', () => {
  const t = setup();
  const { user } = joinDriver(t);
  rejects(() => t.svc.registerVehicle(user, { plate: 'x', kind: 'small', capacity_t: 5 }), 409, 'ALREADY_HAS_VEHICLE');
  const { code } = t.svc.createInvite(t.u('u-disp-sam'), { role: 'driver' });
  const other = t.svc.loginTelegram(tg(1100), { inviteCode: code });
  rejects(() => t.svc.registerVehicle(other, { plate: '', kind: 'small', capacity_t: 5 }), 400, 'BAD_VEHICLE');
  rejects(() => t.svc.registerVehicle(other, { plate: 'A', kind: 'boat', capacity_t: 5 }), 400, 'BAD_VEHICLE');
  rejects(() => t.svc.registerVehicle(other, { plate: 'A', kind: 'small', capacity_t: 0 }), 400, 'BAD_VEHICLE');
  assert.equal(t.svc.registerVehicle(other, { plate: 'A', kind: 'small', capacity_t: 2 }).region, 'Samarqand');
});

test('superadmin creates companies and transfer points; default flag per region', () => {
  const t = setup();
  const adm = t.u('u-admin');
  const co = t.svc.createCompany(adm, { name: 'Buxoro Trans', kind: 'logistics', region: 'Buxoro' });
  assert.equal(co.kind, 'logistics');
  rejects(() => t.svc.createCompany(adm, { name: 'Zavod', kind: 'shipper', region: 'Buxoro' }), 400, 'BAD_COMPANY');
  rejects(() => t.svc.createCompany(t.u('u-zavod'), { name: 'x', kind: 'logistics', region: 'y' }), 403, 'FORBIDDEN');
  const tp1 = t.svc.createTransferPoint(adm, { name: 'Buxoro kross-dok', region: 'Buxoro', lat: 39.77, lng: 64.42 });
  const tp2 = t.svc.createTransferPoint(adm, { name: 'Buxoro 2', region: 'Buxoro', lat: 39.7, lng: 64.4 });
  assert.equal(tp1.is_default, true);
  assert.equal(tp2.is_default, false);
  rejects(() => t.svc.createTransferPoint(adm, { name: 'x', region: 'Buxoro' }), 400, 'BAD_TRANSFER_POINT');
});
