// Shared test helpers: turn the demo seed into buildPlan inputs.
const { demoSeed } = require('../../src/dealerless/seed');

function planInput(seed = demoSeed(), departAt = '2026-12-08T01:00:00Z') {
  const shopById = Object.fromEntries(seed.shops.map(s => [s.id, s]));
  const orders = seed.shop_orders.map(o => ({
    id: o.id,
    shop: shopById[o.shop_id],
    items: seed.shop_order_items.filter(i => i.order_id === o.id).map(i => ({ product_id: i.product_id, qty: i.qty })),
  }));
  const origin = seed.companies.find(c => c.id === 'co-navoiy-un');
  return { origin: { lat: origin.lat, lng: origin.lng }, departAt, orders, transferPoints: seed.transfer_points, products: seed.products };
}

module.exports = { planInput };
