/**
 * Haydovchi botidan kelgan joylashuvni bazaga yozish (Telegram jonli joylashuvi).
 *
 * Telegram foydalanuvchisi users.telegram_id bo'yicha topiladi; faqat faol haydovchi (role = 'driver')
 * joylashuvi saqlanadi. Yozish Mini App bilan bir xil Postgres funksiyasi orqali: drv_position_add
 * (koordinata tekshiruvi va 10 soniyalik cheklov o'sha yerda).
 *
 * Natija: 'saved' | 'skipped' (10 soniyadan tez kelgan) | 'not_driver'.
 */
function makeDriverLocationSaver({ db, call }) {
  return async function saveDriverLocation(loc) {
    const { rows } = await db.query(
      "SELECT id, company_id FROM users WHERE telegram_id = $1 AND role = 'driver' AND is_active IS NOT FALSE", [loc.tgId]);
    const u = rows[0];
    if (!u) return 'not_driver';
    let out;
    try {
      out = await call('drv_position_add', {
        p_ctx: { user_id: u.id, company_id: u.company_id, role: 'driver' },
        p_lat: loc.lat, p_lng: loc.lng,
        p_accuracy: loc.accuracy == null ? null : Math.min(Math.max(loc.accuracy, 0), 100000),
      });
    } catch (e) {
      if (e.status === 404 || e.status === 403) return 'not_driver'; // haydovchi profili yo'q
      throw e;
    }
    return out && out.saved ? 'saved' : 'skipped';
  };
}

module.exports = { makeDriverLocationSaver };
