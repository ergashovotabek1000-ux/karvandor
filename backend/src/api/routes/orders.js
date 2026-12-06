/**
 * Orders API (Buyurtmalar)
 */
const router   = require('express').Router();
const supabase  = require('../../db/supabase');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { requireCompany, scoped, pick } = require('../../lib/tenant');

const ORDER_FIELDS = ['cargo_name', 'cargo_weight', 'car_type_needed', 'from_city', 'to_city',
  'from_address', 'to_address', 'customer_name', 'customer_phone', 'customer_company',
  'price', 'currency', 'notes', 'driver_id', 'vehicle_id'];
const ORDER_STATUSES = ['pending', 'loading', 'on_road', 'delivered', 'cancelled'];

router.use(requireAuth, requireCompany);

// ── Barcha buyurtmalar ────────────────────────
router.get('/', async (req, res) => {
  try {
    const { status } = req.query;
    const page  = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    let query = supabase
      .from('orders')
      .select('*, drivers(*, users(full_name)), vehicles(plate_number, model)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range((page - 1) * limit, page * limit - 1);

    if (req.user.role !== 'superadmin') {
      query = query.eq('company_id', req.user.companyId);
    }
    if (status) query = query.eq('status', status);

    const { data, error, count } = await query;
    if (error) throw error;
    res.json({ data, total: count, page: +page, limit: +limit });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Bitta buyurtma ────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const { data, error } = await scoped(supabase
      .from('orders')
      .select('*, drivers(*, users(full_name, phone)), vehicles(*)')
      .eq('id', req.params.id), req)
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Topilmadi' });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Yangi buyurtma ────────────────────────────
router.post('/', requireRole('dispatcher','director','logcompany','superadmin'), async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('orders')
      .insert({
        ...pick(req.body, ORDER_FIELDS),
        company_id: req.user.companyId,
        dispatcher_id: req.user.userId,
        status: 'pending',
      })
      .select().single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Buyurtma holati yangilash ─────────────────
router.patch('/:id/status', requireRole('dispatcher','director','superadmin'), async (req, res) => {
  try {
    const { status, driver_id, vehicle_id } = req.body;
    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Noto'g'ri status" });
    }
    const updates = { status };
    if (driver_id)  updates.driver_id  = driver_id;
    if (vehicle_id) updates.vehicle_id = vehicle_id;
    if (status === 'on_road') updates.pickup_date = new Date();
    if (status === 'delivered') updates.delivery_date = new Date();

    const { data, error } = await scoped(supabase
      .from('orders')
      .update(updates)
      .eq('id', req.params.id), req)
      .select().maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Topilmadi' });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Contact log qo'shish ──────────────────────
router.post('/:id/contact-log', async (req, res) => {
  try {
    const { text, done = false } = req.body;
    const { data: order } = await scoped(supabase
      .from('orders').select('contact_log, company_id').eq('id', req.params.id), req).maybeSingle();
    if (!order) return res.status(404).json({ error: 'Topilmadi' });

    const newLog = [...(order.contact_log || []), {
      by: req.user.userId,
      role: req.user.role,
      text,
      ts: new Date().toISOString(),
      done,
    }];

    const { data, error } = await supabase
      .from('orders')
      .update({ contact_log: newLog })
      .eq('id', req.params.id)
      .eq('company_id', order.company_id)
      .select().single();
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
