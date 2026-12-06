/**
 * Documents API — haydovchi va transport hujjatlari.
 * documents jadvalida company_id yo'q, shuning uchun egasi (driver/vehicle)
 * so'rovchining kompaniyasiga tegishli ekani har safar tekshiriladi.
 */
const router   = require('express').Router();
const supabase = require('../../db/supabase');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { requireCompany, isSuperadmin, pick } = require('../../lib/tenant');

const OWNER_TABLE = { driver: 'drivers', vehicle: 'vehicles' };
const FIELDS = ['doc_type', 'file_url', 'expiry_date', 'status', 'notes'];
const WRITE_ROLES = ['dispatcher', 'director', 'logcompany', 'superadmin'];

router.use(requireAuth, requireCompany);

async function ownerInCompany(req, ownerType, ownerId) {
  const table = OWNER_TABLE[ownerType];
  if (!table || !ownerId) return false;
  let q = supabase.from(table).select('id').eq('id', ownerId);
  if (!isSuperadmin(req)) q = q.eq('company_id', req.user.companyId);
  const { data, error } = await q.maybeSingle();
  if (error) throw error;
  return !!data;
}

// GET /api/documents?owner_type=driver&owner_id=...
router.get('/', async (req, res, next) => {
  try {
    const { owner_type, owner_id } = req.query;
    if (!(await ownerInCompany(req, owner_type, owner_id))) {
      return res.status(404).json({ error: 'Egasi topilmadi' });
    }
    const { data, error } = await supabase.from('documents').select('*')
      .eq('owner_type', owner_type).eq('owner_id', owner_id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data);
  } catch (err) { next(err); }
});

router.post('/', requireRole(...WRITE_ROLES), async (req, res, next) => {
  try {
    const { owner_type, owner_id } = req.body || {};
    if (!(await ownerInCompany(req, owner_type, owner_id))) {
      return res.status(404).json({ error: 'Egasi topilmadi' });
    }
    const { data, error } = await supabase.from('documents')
      .insert({ ...pick(req.body, FIELDS), owner_type, owner_id }).select().single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) { next(err); }
});

router.patch('/:id', requireRole(...WRITE_ROLES), async (req, res, next) => {
  try {
    const { data: doc, error: e1 } = await supabase.from('documents')
      .select('id, owner_type, owner_id').eq('id', req.params.id).maybeSingle();
    if (e1) throw e1;
    if (!doc || !(await ownerInCompany(req, doc.owner_type, doc.owner_id))) {
      return res.status(404).json({ error: 'Topilmadi' });
    }
    const { data, error } = await supabase.from('documents')
      .update(pick(req.body, FIELDS)).eq('id', req.params.id).select().single();
    if (error) throw error;
    res.json(data);
  } catch (err) { next(err); }
});

module.exports = router;
