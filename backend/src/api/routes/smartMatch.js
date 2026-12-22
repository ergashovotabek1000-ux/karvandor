const router = require('express').Router();
const { requireAuth, requireRole } = require('../../middleware/auth');
const { startTrip, assignReturnLoad } = require('../../services/smartMatch');

router.use(requireAuth);

// POST /api/smart-match/start-trip
router.post('/start-trip', requireRole('dispatcher','director','superadmin'), async (req, res) => {
  try {
    const trip = await startTrip({ ...req.body, companyId: req.user.companyId });
    res.json(trip);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/smart-match/assign
router.post('/assign', requireRole('dispatcher','director','superadmin'), async (req, res) => {
  try {
    const { driverId, listingId } = req.body;
    const result = await assignReturnLoad(driverId, listingId, req.user.userId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/smart-match/dismiss
router.post('/dismiss', requireRole('dispatcher','director','superadmin'), async (req, res) => {
  try {
    const supabase = require('../../db/supabase');
    const { driverId } = req.body;
    await supabase.from('smart_timers')
      .update({ dismissed: true })
      .eq('driver_id', driverId).eq('dismissed', false);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
