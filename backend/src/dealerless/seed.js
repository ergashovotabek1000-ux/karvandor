// Exact demo data for the dealerless walkthrough (plan Task 1).
const DEMO_START = '2026-12-08T00:30:00Z'; // 05:30 Tashkent
const APPROVED = '2026-11-20T09:00:00Z';

const DISTRICTS = {
  'Samarqand sh.': { region: 'Samarqand', lat: 39.654, lng: 66.959 },
  Urgut: { region: 'Samarqand', lat: 39.402, lng: 67.243 },
  'Pastdarg‘om': { region: 'Samarqand', lat: 39.716, lng: 66.66 },
  'Qarshi sh.': { region: 'Qashqadaryo', lat: 38.861, lng: 65.789 },
  Koson: { region: 'Qashqadaryo', lat: 39.037, lng: 65.585 },
};

// [id, name, district, items[[product, qty]]]
const SHOPS = [
  ['shop-nodira', 'Nodira Market', 'Samarqand sh.', [['prod-oliy', 20], ['prod-birinchi', 5]]],
  ['shop-barakat', 'Barakat Savdo', 'Samarqand sh.', [['prod-oliy', 15]]],
  ['shop-registon', 'Registon Oziq-ovqat', 'Samarqand sh.', [['prod-oliy', 6], ['prod-birinchi', 4]]],
  ['shop-siyob', 'Siyob Market', 'Samarqand sh.', [['prod-oliy', 10]]],
  ['shop-urgut-baraka', 'Urgut Baraka', 'Urgut', [['prod-oliy', 20], ['prod-birinchi', 10]]],
  ['shop-chorsu', 'Chorsu Mini', 'Urgut', [['prod-oliy', 20]]],
  ['shop-juma', 'Juma Bozor Do‘koni', 'Pastdarg‘om', [['prod-oliy', 25]]],
  ['shop-dahbed', 'Dahbed Savdo', 'Pastdarg‘om', [['prod-oliy', 10], ['prod-birinchi', 5]]],
  ['shop-qarshi-markaz', 'Qarshi Markaz', 'Qarshi sh.', [['prod-oliy', 40], ['prod-birinchi', 10]]],
  ['shop-nasaf', 'Nasaf Savdo', 'Qarshi sh.', [['prod-oliy', 40]]],
  ['shop-odina', 'Odina Market', 'Qarshi sh.', [['prod-oliy', 30]]],
  ['shop-bek', 'Bek Bozor', 'Qarshi sh.', [['prod-oliy', 20]]],
  ['shop-koson-baraka', 'Koson Baraka', 'Koson', [['prod-oliy', 40], ['prod-birinchi', 10]]],
  ['shop-mirishkor', 'Mirishkor Savdo', 'Koson', [['prod-oliy', 30]]],
];

// [id, kind, plate, driver name, capacity_t, company, region, lat, lng, approved]
const VEHICLES = [
  ['veh-fura', 'fura', '40 N 777 AA', 'Jasur Karimov', 20, 'co-navoiy-trans', 'Navoiy', 40.11, 65.38, true],
  ['veh-sanjar', 'small', '01 A 112 BA', 'Sanjar Nazarov', 3.5, 'co-sam-trans', 'Samarqand', 39.665, 66.91, true],
  ['veh-otabek', 'small', '30 K 045 KA', 'Otabek Tursunov', 3, 'co-sam-trans', 'Samarqand', 39.68, 66.95, true],
  ['veh-dilshod', 'small', '30 M 778 MA', 'Dilshod Latipov', 2.5, 'co-sam-trans', 'Samarqand', 39.62, 66.98, true],
  ['veh-bekzod', 'small', '30 B 310 BA', 'Bekzod Aliyev', 5, 'co-sam-trans', 'Samarqand', 39.661, 66.902, false],
  ['veh-kamol', 'small', '30 D 204 DA', 'Kamol Rahimov', 1.5, 'co-sam-trans', 'Samarqand', 39.662, 66.905, true],
  ['veh-akmal', 'small', '70 A 515 AA', 'Akmal Yusupov', 4.5, 'co-qar-trans', 'Qashqadaryo', 38.85, 65.81, true],
  ['veh-isuzu', 'small', '70 C 808 CA', 'Rustam Qodirov', 8, 'co-qar-trans', 'Qashqadaryo', 38.845, 65.805, true],
];

// Small deterministic spread around the district centre (≤ ~3 km).
function spread(i) {
  const a = i * 2.399963; // golden angle
  const r = 0.006 + (i % 4) * 0.005;
  return { dLat: Math.sin(a) * r, dLng: Math.cos(a) * r };
}

function demoSeed() {
  const companies = [
    { id: 'co-navoiy-un', name: 'Navoiy Un Kombinati', kind: 'shipper', region: 'Navoiy', lat: 40.103, lng: 65.374 },
    { id: 'co-sam-trans', name: 'Samarqand Trans Logistik', kind: 'logistics', region: 'Samarqand' },
    { id: 'co-qar-trans', name: 'Qarshi Trans Servis', kind: 'logistics', region: 'Qashqadaryo' },
    { id: 'co-navoiy-trans', name: 'Navoiy Trans', kind: 'logistics', region: 'Navoiy' },
  ];
  const users = [
    { id: 'u-zavod', full_name: 'Bahodir Saidov', role: 'shipper', company_id: 'co-navoiy-un' },
    { id: 'u-disp-sam', full_name: 'Malika Ergasheva', role: 'dispatcher', company_id: 'co-sam-trans' },
    { id: 'u-disp-qar', full_name: 'Shuhrat Hamroyev', role: 'dispatcher', company_id: 'co-qar-trans' },
    { id: 'u-admin', full_name: 'Superadmin', role: 'superadmin', company_id: null },
  ];
  const products = [
    { id: 'prod-oliy', name: 'Un · Oliy nav', unit: 'qop', weight_kg: 50, company_id: 'co-navoiy-un' },
    { id: 'prod-birinchi', name: 'Un · Birinchi nav', unit: 'qop', weight_kg: 50, company_id: 'co-navoiy-un' },
  ];
  const transfer_points = [
    { id: 'tp-sam', name: 'Samarqand kross-dok', region: 'Samarqand', lat: 39.66, lng: 66.9 },
    { id: 'tp-qar', name: 'Qarshi kross-dok', region: 'Qashqadaryo', lat: 38.84, lng: 65.8 },
  ];

  const shops = [], shop_orders = [], shop_order_items = [];
  SHOPS.forEach(([id, name, district, items], i) => {
    const d = DISTRICTS[district];
    // Nodira Market sits on the west side of the city, nearest the cross-dock,
    // so it is the first stop in the demo story.
    const { dLat, dLng } = id === 'shop-nodira' ? { dLat: 0.003, dLng: -0.027 } : spread(i);
    const owner = `u-${id}`;
    users.push({ id: owner, full_name: `${name} egasi`, role: 'shop', company_id: null });
    shops.push({ id, name, owner_user_id: owner, shipper_company_id: 'co-navoiy-un', region: d.region, district, lat: +(d.lat + dLat).toFixed(5), lng: +(d.lng + dLng).toFixed(5), phone: `+998 90 ${100 + i} ${10 + i} ${20 + i}` });
    const orderId = `ord-${id.replace('shop-', '')}`;
    shop_orders.push({ id: orderId, shop_id: id, shipper_company_id: 'co-navoiy-un', status: 'open', created_at: '2026-12-07T10:00:00Z' });
    items.forEach(([product_id, qty], k) => shop_order_items.push({ id: `${orderId}-${k + 1}`, order_id: orderId, product_id, qty }));
  });

  const vehicles = [], drivers = [];
  VEHICLES.forEach(([id, kind, plate, name, cap, company, region, lat, lng, ok]) => {
    const uid = `u-${id.replace('veh-', '')}`;
    const did = `drv-${id.replace('veh-', '')}`;
    const approved = ok ? APPROVED : null;
    users.push({ id: uid, full_name: name, role: 'driver', company_id: company });
    drivers.push({ id: did, user_id: uid, company_id: company, vehicle_id: id, approved_by_company_at: approved });
    vehicles.push({ id, kind, plate, capacity_t: cap, company_id: company, driver_id: did, status: 'available', region, lat, lng, approved_by_company_at: approved });
  });

  const ads = [
    { id: 'ad-1', company_id: 'co-navoiy-un', title: 'Navoiy uni — yangi hosil', body: 'Oliy nav un, 50 kg qop. Buyurtma ilova orqali.', image: null, regions: ['Samarqand'], starts_on: '2026-12-01', ends_on: '2026-12-31', active: true },
    { id: 'ad-old', company_id: 'co-navoiy-un', title: 'Kuzgi chegirma', body: 'Muddati tugagan.', image: null, regions: ['Samarqand'], starts_on: '2026-10-01', ends_on: '2026-11-30', active: true },
  ];

  return {
    companies, users, products, transfer_points, shops, shop_orders, shop_order_items, vehicles, drivers, ads,
    shipments: [], legs: [], leg_stops: [], handoffs: [], deliveries: [], vehicle_locations: [], notifications: [],
  };
}

module.exports = { demoSeed, DEMO_START };
