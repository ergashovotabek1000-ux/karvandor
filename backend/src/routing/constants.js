// Marshrut hisobi uchun doimiylar (yo'l koeffitsienti, tezliklar). Panellar /api/v1/core/route orqali ishlatadi.
module.exports = {
  BAG_KG: 50,
  ROAD_FACTOR: 1.3,
  LINEHAUL_KMH: 55,
  LASTMILE_KMH: 30,
  HANDOFF_MIN: 40,
  SHOP_STOP_MIN: 10,
  ARRIVE_BEFORE_MIN: 15,
  ALERT_BEFORE_MIN: 60,
  GPS_FRESH_MIN: 5,        // phone position newer than this beats the plan
  GPS_DELAY_SHIFT_MIN: 10, // GPS ETA this much later than plan moves the stop ETAs
  GPS_AT_STOP_KM: 2,       // GPS this close to a cross-dock counts as arrived
  GPS_LOST_MIN: 10,        // no GPS this long on an active leg → ask for Telegram Live Location
};
