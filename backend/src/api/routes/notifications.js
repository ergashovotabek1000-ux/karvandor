/** Notifications API — kompaniya bildirishnomalari */
const router   = require('express').Router();
const supabase = require('../../db/supabase');
const { requireAuth } = require('../../middleware/auth');
const { requireCompany, scoped } = require('../../lib/tenant');

router.use(requireAuth, requireCompany);

// Foydalanuvchiga yoki uning roliga (yoki hammaga) tegishli bildirishnomalar
router.get('/', async (req, res, next) => {
  try {
    const { data, error } = await scoped(
      supabase.from('notifications').select('*')
        .or(`target_user_id.eq.${req.user.userId},target_role.eq.${req.user.role},and(target_user_id.is.null,target_role.is.null)`)
        .order('created_at', { ascending: false })
        .limit(100),
      req,
    );
    if (error) throw error;
    res.json(data);
  } catch (err) { next(err); }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    const { data, error } = await scoped(
      supabase.from('notifications').update({ is_read: true }).eq('id', req.params.id),
      req,
    ).select().maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Topilmadi' });
    res.json(data);
  } catch (err) { next(err); }
});

module.exports = router;
