/**
 * Operatsiya agenti uchun Supabase asboblari — FAQAT O'QISH.
 * Hech bir asbob ma'lumotni o'zgartirmaydi.
 */
const { createClient } = require('@supabase/supabase-js');

let supabase = null;
if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) {
  supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false },
  });
}

const ORDER_STATUSES = ['pending', 'loading', 'on_road', 'delivered', 'cancelled'];

const TOOL_DEFINITIONS = [
  {
    name: 'orders_stats',
    description:
      "Oxirgi N kun ichida yaratilgan buyurtmalar soni holat bo'yicha (pending, loading, on_road, delivered, cancelled) va yetkazilgan buyurtmalar daromadi valyuta bo'yicha.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'Necha kunlik davr (1-365).' },
      },
      required: ['days'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_orders',
    description:
      "Eng so'nggi buyurtmalar ro'yxati: yuk, marshrut, narx, holat, sanalar. Holat bo'yicha filtrlash mumkin.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['all', ...ORDER_STATUSES] },
        limit: { type: 'integer', description: 'Nechta buyurtma (1-30).' },
      },
      required: ['status', 'limit'],
      additionalProperties: false,
    },
  },
  {
    name: 'drivers_stats',
    description:
      "Haydovchilar holati: offline/online/on_trip/returning soni, tasdiqlash kutayotganlar soni, o'rtacha reyting.",
    strict: true,
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
  {
    name: 'open_freight_listings',
    description: "Ochiq yuk e'lonlari (status=open): marshrut, yuk, og'irlik, kerakli mashina turi, narx, muddat.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', description: "Nechta e'lon (1-30)." },
      },
      required: ['limit'],
      additionalProperties: false,
    },
  },
  {
    name: 'expiring_documents',
    description:
      "Muddati o'tgan yoki keyingi N kun ichida tugaydigan haydovchi/transport hujjatlari.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'Necha kun oldinga qarash (1-180).' },
      },
      required: ['days'],
      additionalProperties: false,
    },
  },
];

const clamp = (n, min, max) => Math.max(min, Math.min(max, Number.isFinite(n) ? Math.trunc(n) : min));

function countBy(rows, key) {
  return rows.reduce((acc, r) => {
    const k = r[key] ?? 'unknown';
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
}

async function check(query) {
  const { data, error } = await query;
  if (error) throw new Error(`Supabase: ${error.message}`);
  return data || [];
}

const HANDLERS = {
  async orders_stats({ days }) {
    const d = clamp(days, 1, 365);
    const since = new Date(Date.now() - d * 86400000).toISOString();
    const rows = await check(
      supabase.from('orders').select('status, price, currency').gte('created_at', since).limit(10000)
    );
    const revenue = {};
    for (const r of rows) {
      if (r.status === 'delivered' && r.price != null) {
        const cur = r.currency || 'UZS';
        revenue[cur] = (revenue[cur] || 0) + Number(r.price);
      }
    }
    return { period_days: d, total: rows.length, by_status: countBy(rows, 'status'), delivered_revenue: revenue };
  },

  async list_orders({ status, limit }) {
    let q = supabase
      .from('orders')
      .select('cargo_name, cargo_weight, car_type_needed, from_city, to_city, customer_company, price, currency, status, pickup_date, delivery_date, created_at')
      .order('created_at', { ascending: false })
      .limit(clamp(limit, 1, 30));
    if (status && status !== 'all') q = q.eq('status', status);
    return { orders: await check(q) };
  },

  async drivers_stats() {
    const rows = await check(supabase.from('drivers').select('status, is_pending, rating').limit(10000));
    const rated = rows.filter((r) => r.rating != null);
    const avg = rated.length ? rated.reduce((s, r) => s + Number(r.rating), 0) / rated.length : null;
    return {
      total: rows.length,
      by_status: countBy(rows, 'status'),
      pending_approval: rows.filter((r) => r.is_pending).length,
      avg_rating: avg == null ? null : Math.round(avg * 100) / 100,
    };
  },

  async open_freight_listings({ limit }) {
    const rows = await check(
      supabase
        .from('freight_listings')
        .select('from_city, to_city, cargo_name, cargo_weight, car_type_needed, price, currency, expires_at, created_at')
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(clamp(limit, 1, 30))
    );
    return { listings: rows };
  },

  async expiring_documents({ days }) {
    const d = clamp(days, 1, 180);
    const until = new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
    const rows = await check(
      supabase
        .from('documents')
        .select('owner_type, doc_type, expiry_date, status')
        .not('expiry_date', 'is', null)
        .lte('expiry_date', until)
        .order('expiry_date', { ascending: true })
        .limit(100)
    );
    const today = new Date().toISOString().slice(0, 10);
    return {
      window_days: d,
      expired: rows.filter((r) => r.expiry_date < today),
      expiring_soon: rows.filter((r) => r.expiry_date >= today),
    };
  },
};

function isDataAvailable() {
  return supabase !== null;
}

/** Asbobni ishga tushiradi va natijani JSON matn sifatida qaytaradi. */
async function runTool(name, input) {
  const handler = HANDLERS[name];
  if (!handler) return { content: `Noma'lum asbob: ${name}`, isError: true };
  try {
    const result = await handler(input || {});
    return { content: JSON.stringify(result), isError: false };
  } catch (err) {
    return { content: `Xatolik: ${err.message}`, isError: true };
  }
}

module.exports = { TOOL_DEFINITIONS, runTool, isDataAvailable };
