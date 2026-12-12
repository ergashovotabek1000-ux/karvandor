/**
 * ⛔ UZILGAN (TASK-018, SEC-002 / SEC-003, R-015) — QAYTA ULAMANG!
 * Bu legacy Smart Return Matching kodi kompaniya chegarasini tekshirmaydi: barcha kompaniyalarning
 * `freight_listings` ini o'qiydi, boshqa kompaniya e'lonlari/narxini bildirishnomaga yozadi va boshqa
 * kompaniyaning haydovchi, e'lon va triplarini o'zgartiradi (cross-tenant access).
 * Shu sababli `/api/smart-match` routeri (app.js) va `checkSmartTimers` cron'i (index.js) uzildi.
 * Fayl faqat D-012..D-014 bo'yicha qayta yozish uchun ma'lumotnoma sifatida qoldirilgan; shu holicha
 * hech qayerga mount qilinmasin va schedule qilinmasin. Test: backend/test/smartMatch.disconnected.test.js
 */
/**
 * Smart Match Service
 *
 * Haydovchi 90% yo'lni bosib o'tganda:
 * 1. Haydovchiga Telegram xabar yuboradi
 * 2. Dispatcher panelidagi kartochkani sariq qiladi (Supabase Realtime orqali)
 * 3. Mos qaytish yuklarini ko'rsatadi
 */
const supabase = require('../db/supabase');

/**
 * Safar boshlanishi - Smart Match timer yaratish
 */
async function startTrip({ driverId, companyId, fromCity, toCity, estimatedHours, orderId }) {
  // 90% dan keyin alert
  const alertAfterMs = estimatedHours * 0.9 * 60 * 60 * 1000;
  const alertAt = new Date(Date.now() + alertAfterMs);

  // Trip yaratish
  const { data: trip, error: tripErr } = await supabase
    .from('trips')
    .insert({
      driver_id: driverId,
      company_id: companyId,
      order_id: orderId || null,
      from_city: fromCity,
      to_city: toCity,
      started_at: new Date(),
      estimated_hours: estimatedHours,
      status: 'active',
      smart_alert_at: alertAt,
    })
    .select().single();
  if (tripErr) throw tripErr;

  // Smart timer yaratish
  await supabase.from('smart_timers').insert({
    trip_id: trip.id,
    driver_id: driverId,
    company_id: companyId,
    alert_at: alertAt,
  });

  // Haydovchi statusini yangilash
  await supabase
    .from('drivers')
    .update({ status: 'on_trip', current_trip_id: trip.id })
    .eq('id', driverId);

  console.log(`🚛 Safar boshlandi: ${fromCity} → ${toCity}, alert: ${alertAt.toLocaleString()}`);
  return trip;
}

/**
 * Cron job: har daqiqada muddati kelgan timerlarni tekshiradi
 */
async function checkSmartTimers() {
  try {
    const now = new Date();

    // Vaqti kelgan, harakatsiz timerlar
    const { data: timers, error } = await supabase
      .from('smart_timers')
      .select('*, drivers(*, users(telegram_id, full_name), companies(name)), trips(*)')
      .lte('alert_at', now.toISOString())
      .eq('alert_fired', false)
      .eq('dismissed', false);

    if (error || !timers?.length) return;

    for (const timer of timers) {
      await fireSmartMatchAlert(timer);
    }
  } catch (err) {
    console.error('checkSmartTimers error:', err.message);
  }
}

/**
 * Smart Match alert yuborish
 */
async function fireSmartMatchAlert(timer) {
  const driver = timer.drivers;
  const trip   = timer.trips;
  if (!driver || !trip) return;

  // Mos qaytish yuklarini qidirish
  const { data: matches } = await supabase
    .from('freight_listings')
    .select('*')
    .eq('from_city', trip.to_city)
    .eq('to_city', trip.from_city)
    .eq('status', 'open');

  const matchCount = matches?.length || 0;
  const driverName = driver.users?.full_name || 'Haydovchi';
  const telegramId = driver.users?.telegram_id;

  // 1. Timerni fired deb belgilash
  await supabase
    .from('smart_timers')
    .update({ alert_fired: true })
    .eq('id', timer.id);

  // 2. Trip ni yangilash
  await supabase
    .from('trips')
    .update({ smart_alert_fired: true })
    .eq('id', trip.id);

  // 3. Dispatcher notification yaratish (Supabase Realtime orqali panelga boradi)
  const notifText = matchCount > 0
    ? `🟡 ${driverName} — ${trip.from_city}→${trip.to_city} 90% bosib o'tdi. ${matchCount} ta mos qaytish yuki mavjud!`
    : `🟡 ${driverName} — ${trip.from_city}→${trip.to_city} 90% bosib o'tdi. Qaytish yuki qidiring.`;

  await supabase.from('notifications').insert({
    company_id: driver.company_id,
    target_role: 'dispatcher',
    type: 'smart_match',
    title: 'Smart Match Alert',
    body: notifText,
    data: {
      driverId: driver.id,
      tripId: trip.id,
      fromCity: trip.from_city,
      toCity: trip.to_city,
      matchCount,
      matches: matches?.map(m => ({ id: m.id, cargo: m.cargo_name, price: m.price })) || [],
    },
  });

  // 4. Haydovchiga Telegram xabar
  if (telegramId) {
    const tgMessage = matchCount > 0
      ? `🟡 Diqqat! Siz ${trip.to_city} ga yaqinlashdingiz.\n\n${matchCount} ta qaytish yuki topildi: ${trip.to_city} → ${trip.from_city}\n\nDispetcher siz bilan bog'lanadi.`
      : `🟡 Diqqat! Siz ${trip.to_city} ga yaqinlashdingiz.\n\nQaytish yuki qidirmoqda... Dispetcher siz bilan bog'lanadi.`;

    await sendTelegramMessage(process.env.DRIVER_BOT_TOKEN, telegramId, tgMessage);
  }

  console.log(`⚡ Smart Match fired: ${driverName} (${trip.from_city}→${trip.to_city}), matches: ${matchCount}`);
}

/**
 * Dispatcher qaytish yukini biriktiradi
 */
async function assignReturnLoad(driverId, listingId, dispatcherId) {
  // Timerlarni dismiss qilish
  await supabase
    .from('smart_timers')
    .update({ dismissed: true })
    .eq('driver_id', driverId)
    .eq('dismissed', false);

  // E'lonni matched qilish
  await supabase
    .from('freight_listings')
    .update({ status: 'matched', matched_driver_id: driverId, matched_at: new Date() })
    .eq('id', listingId);

  // Aktiv tripni yangilash
  const { data: driver } = await supabase
    .from('drivers')
    .select('current_trip_id, users(telegram_id, full_name)')
    .eq('id', driverId)
    .single();

  if (driver?.current_trip_id) {
    await supabase
      .from('trips')
      .update({ smart_dismissed: true, return_load_id: listingId })
      .eq('id', driver.current_trip_id);
  }

  // Haydovchiga xabar
  if (driver?.users?.telegram_id) {
    await sendTelegramMessage(
      process.env.DRIVER_BOT_TOKEN,
      driver.users.telegram_id,
      `✅ Qaytish yuki biriktirildi! Yetib borgandan so'ng dispatcher ko'rsatmasi bo'yicha harakat qiling.`
    );
  }

  return { success: true };
}

/**
 * Telegram xabar yuborish helper
 */
async function sendTelegramMessage(botToken, chatId, text) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
    });
    if (!res.ok) {
      const err = await res.json();
      console.error('TG sendMessage error:', err);
    }
  } catch (e) {
    console.error('sendTelegramMessage error:', e.message);
  }
}

module.exports = { startTrip, checkSmartTimers, fireSmartMatchAlert, assignReturnLoad };
