/** Companies API — foydalanuvchi faqat o'z kompaniyasini ko'radi */
const router   = require('express').Router();
const supabase = require('../../db/supabase');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { requireCompany, isSuperadmin, pick } = require('../../lib/tenant');

const FIELDS = ['name', 'slug', 'logo_url', 'primary_color'];

router.use(requireAuth, requireCompany);

router.get('/', async (req, res, next) => {
  try {
    let q = supabase.from('companies').select('*').order('created_at', { ascending: false });
    if (!isSuperadmin(req)) q = q.eq('id', req.user.companyId);
    const { data, error } = await q;
    if (error) throw error;
    res.json(data);
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!isSuperadmin(req) && req.params.id !== req.user.companyId) {
      return res.status(403).json({ error: "Bu kompaniyaga ruxsatingiz yo'q" });
    }
    const { data, error } = await supabase.from('companies').select('*').eq('id', req.params.id).maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Topilmadi' });
    res.json(data);
  } catch (err) { next(err); }
});

router.post('/', requireRole('superadmin'), async (req, res, next) => {
  try {
    const { data, error } = await supabase.from('companies').insert(pick(req.body, FIELDS)).select().single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) { next(err); }
});

router.patch('/:id', requireRole('director', 'superadmin'), async (req, res, next) => {
  try {
    if (!isSuperadmin(req) && req.params.id !== req.user.companyId) {
      return res.status(403).json({ error: "Bu kompaniyaga ruxsatingiz yo'q" });
    }
    const { data, error } = await supabase.from('companies')
      .update(pick(req.body, FIELDS)).eq('id', req.params.id).select().maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Topilmadi' });
    res.json(data);
  } catch (err) { next(err); }
});

module.exports = router;
