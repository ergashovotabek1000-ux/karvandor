const router = require('express').Router();
const { telegramAuth, requireAuth } = require('../../middleware/auth');

// POST /api/auth/telegram — Mini App ochilganda chaqiriladi
router.post('/telegram', telegramAuth);

// GET /api/auth/me — Token bilan hozirgi userni olish
router.get('/me', requireAuth, async (req, res) => {
  const supabase = require('../../db/supabase');
  const { data: user } = await supabase
    .from('users')
    .select('*, companies(*)')
    .eq('id', req.user.userId)
    .single();
  res.json(user);
});

module.exports = router;
