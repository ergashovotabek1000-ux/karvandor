const router   = require('express').Router();
const supabase  = require('../../db/supabase');
const { requireAuth } = require('../../middleware/auth');
router.use(requireAuth);

const TABLE = '${route}';
router.get('/', async (req, res) => {
  const { data, error } = await supabase.from(TABLE).select('*').order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});
router.get('/:id', async (req, res) => {
  const { data, error } = await supabase.from(TABLE).select('*').eq('id', req.params.id).single();
  if (error) return res.status(404).json({ error: 'Topilmadi' });
  res.json(data);
});
router.post('/', async (req, res) => {
  const { data, error } = await supabase.from(TABLE).insert(req.body).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(data);
});
router.patch('/:id', async (req, res) => {
  const { data, error } = await supabase.from(TABLE).update(req.body).eq('id', req.params.id).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});
router.delete('/:id', async (req, res) => {
  const { error } = await supabase.from(TABLE).delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ success: true });
});
module.exports = router;
