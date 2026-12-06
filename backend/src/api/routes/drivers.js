/**
 * Drivers API
 * GET    /api/drivers              — kompaniya haydovchilari
 * GET    /api/drivers/pending      — tasdiqlash kutayotganlar
 * GET    /api/drivers/:id          — bitta haydovchi
 * POST   /api/drivers              — yangi haydovchi qo'shish
 * PATCH  /api/drivers/:id          — yangilash
 * PATCH  /api/drivers/:id/approve  — tasdiqlash
 * PATCH  /api/drivers/:id/reject   — rad etish
 * PATCH  /api/drivers/:id/status   — holat o'zgartirish
 */
const router  = require('express').Router();
const supabase = require('../../db/supabase');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { requireCompany, scoped } = require('../../lib/tenant');

// Barcha routelar autentifikatsiya va kompaniya talab qiladi
router.use(requireAuth, requireCompany);

// ── Kompaniya haydovchilari ───────────────────
router.get('/', async (req, res) => {
  try {
    let query = supabase
      .from('drivers')
      .select('*, users(full_name, phone, telegram_id), vehicles(*)')
      .order('created_at', { ascending: false });

    // Superadmin hammasini ko'radi, boshqalar faqat o'z kompaniyasini
    if (req.user.role !== 'superadmin') {
      query = query.eq('company_id', req.user.companyId);
    }

    const { data, error } = await query;
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Kutayotgan haydovchilar ───────────────────
router.get('/pending', requireRole('dispatcher','director','logcompany','superadmin'), async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('drivers')
      .select('*, users(full_name, phone, telegram_id)')
      .eq('company_id', req.user.companyId)
      .eq('is_pending', true)
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Bitta haydovchi ───────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const { data, error } = await scoped(supabase
      .from('drivers')
      .select('*, users(*), vehicles(*)')
      .eq('id', req.params.id), req)
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Topilmadi' });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Yangi haydovchi (dispatcher qo'shadi) ─────
router.post('/', requireRole('dispatcher','director','logcompany','superadmin'), async (req, res) => {
  try {
    const { full_name, phone, car_type, car_model, plate_number, telegram_id } = req.body;

    // User yaratish
    const { data: user, error: userErr } = await supabase
      .from('users')
      .insert({
        telegram_id: telegram_id || null,
        full_name,
        phone,
        role: 'driver',
        company_id: req.user.companyId,
      })
      .select().single();
    if (userErr) throw userErr;

    // Driver profil
    const { data: driver, error: driverErr } = await supabase
      .from('drivers')
      .insert({
        user_id: user.id,
        company_id: req.user.companyId,
        car_type,
        car_model,
        plate_number,
        is_pending: false, // dispatcher qo'shganda darhol tasdiqlangan
        status: 'offline',
      })
      .select().single();
    if (driverErr) throw driverErr;

    res.status(201).json(driver);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Tasdiqlash ────────────────────────────────
router.patch('/:id/approve', requireRole('dispatcher','director','logcompany','superadmin'), async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('drivers')
      .update({ is_pending: false, status: 'offline', updated_at: new Date() })
      .eq('id', req.params.id)
      .eq('company_id', req.user.companyId)
      .select().single();
    if (error) throw error;

    // Haydovchiga Telegram xabar yuborish (bot orqali)
    await notifyDriver(data, 'Tabriklaymiz! Sizning arizangiz tasdiqlandi. Endi ishlashni boshlashingiz mumkin. 🎉');

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Rad etish ─────────────────────────────────
router.patch('/:id/reject', requireRole('dispatcher','director','logcompany','superadmin'), async (req, res) => {
  try {
    const { reason } = req.body;

    // Haydovchi user ma'lumotini olish
    const { data: driver } = await scoped(supabase
      .from('drivers')
      .select('*, users(*)')
      .eq('id', req.params.id), req)
      .maybeSingle();
    if (!driver) return res.status(404).json({ error: 'Topilmadi' });

    await notifyDriver(driver, `Afsuski, arizangiz rad etildi. Sabab: ${reason || 'ko\'rsatilmagan'}`);

    // Haydovchini o'chirish
    await supabase.from('drivers').delete().eq('id', req.params.id);
    await supabase.from('users').delete().eq('id', driver.user_id);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Holat o'zgartirish ────────────────────────
router.patch('/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const allowed = ['offline','online','on_trip','returning'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Noto\'g\'ri status' });
    }
    // Haydovchi faqat o'z statusini, dispetcher esa kompaniya haydovchilarini o'zgartiradi
    let q = scoped(supabase.from('drivers').update({ status }).eq('id', req.params.id), req);
    if (req.user.role === 'driver') q = q.eq('user_id', req.user.userId);
    const { data, error } = await q.select().maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Topilmadi' });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Helper: haydovchiga Telegram xabar ───────
async function notifyDriver(driver, text) {
  try {
    const telegramId = driver.users?.telegram_id;
    if (!telegramId) return;
    const token = process.env.DRIVER_BOT_TOKEN;
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: telegramId, text }),
    });
  } catch (e) {
    console.error('Telegram notify error:', e.message);
  }
}

module.exports = router;
