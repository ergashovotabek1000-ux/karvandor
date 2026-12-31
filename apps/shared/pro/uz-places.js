/**
 * O'zbekiston shaharlari: xarita uchun taxminiy markaz koordinatalari (OpenStreetMap asosida).
 *
 * Buyurtma va yuk so'rovlarida hozircha faqat shahar nomi bor (koordinata yo'q). Xarita reysni shu ro'yxat
 * bo'yicha shahar markazidan shahar markaziga chizadi; haydovchi GPS'i bo'lsa mashina haqiqiy joyida turadi.
 * Nom topilmasa (yangi tuman, xato yozilgan nom) reys xaritada ko'rinmaydi — ro'yxatga qo'shing.
 * (Eski admin Mini App'dagi apps/shared/ui.js P.CITY ro'yxati qisqa va pro panellarda yuklanmaydi.)
 *
 *   KVPlaces.find('Navoiy')      → { name: 'Navoiy', lat: 40.1039, lng: 65.3739 } | null
 *   KVPlaces.find("Farg'ona sh.") → Farg'ona (apostrof, katta-kichik harf, "sh./tumani" qo'shimchalari farqsiz)
 */
(function (root) {
  'use strict';
  // [nom, kenglik (lat), uzunlik (lng), muqobil yozilishlar…]
  var LIST = [
    ['Toshkent', 41.2995, 69.2401, 'tashkent', 'ташкент', 'тошкент'],
    ['Samarqand', 39.6542, 66.9597, 'samarkand', 'самарканд'],
    ['Buxoro', 39.7747, 64.4286, 'bukhara', 'buhara', 'бухара'],
    ['Navoiy', 40.1039, 65.3739, 'navoi', 'навои', 'навоий'],
    ['Qarshi', 38.8606, 65.7891, 'karshi', 'карши'],
    ['Termiz', 37.2242, 67.2783, 'termez', 'термез'],
    ['Jizzax', 40.1158, 67.8422, 'jizzakh', 'djizak', 'джизак'],
    ['Guliston', 40.4897, 68.7842, 'gulistan', 'гулистан'],
    ['Nukus', 42.4531, 59.6103, 'нукус'],
    ['Urganch', 41.5500, 60.6333, 'urgench', 'ургенч'],
    ['Xiva', 41.3783, 60.3639, 'khiva', 'хива'],
    ['Andijon', 40.7821, 72.3442, 'andijan', 'андижан'],
    ["Farg'ona", 40.3864, 71.7843, 'fergana', 'фергана'],
    ['Namangan', 40.9983, 71.6726, 'наманган'],
    ["Qo'qon", 40.5286, 70.9425, 'kokand', 'коканд'],
    ["Marg'ilon", 40.4711, 71.7247, 'margilan', 'маргилан'],
    ['Chirchiq', 41.4689, 69.5822, 'chirchik', 'чирчик'],
    ['Olmaliq', 40.8447, 69.5983, 'almalyk', 'алмалык'],
    ['Angren', 41.0167, 70.1436, 'ангрен'],
    ['Bekobod', 40.2208, 69.2697, 'bekabad', 'бекабад'],
    ['Zarafshon', 41.5747, 64.2033, 'zarafshan', 'зарафшан'],
    ['Uchquduq', 42.1567, 63.5550, 'uchkuduk', 'учкудук'],
    ['Karmana', 40.1436, 65.3611, 'кармана'],
    ['Nurota', 40.5614, 65.6886, 'nurata', 'нурата'],
    ['Konimex', 40.2800, 65.1500, 'kanimekh', 'канимех'],
    ['Qiziltepa', 40.0333, 64.8500, 'kyzyltepa', 'кызылтепа'],
    ['Yangirabod', 40.0333, 65.9667, 'xatirchi', 'khatyrchi', 'хатырчи'],
    ["Kattaqo'rg'on", 39.8989, 66.2561, 'kattakurgan', 'каттакурган'],
    ['Urgut', 39.4022, 67.2431, 'ургут'],
    ['Shahrisabz', 39.0578, 66.8342, 'shakhrisabz', 'шахрисабз'],
    ['Kitob', 39.1236, 66.8831, 'kitab', 'китаб'],
    ["G'uzor", 38.6208, 66.2481, 'guzar', 'гузар'],
    ['Muborak', 39.2553, 65.1528, 'mubarek', 'мубарек'],
    ['Denov', 38.2722, 67.8986, 'denau', 'денау'],
    ['Kogon', 39.7228, 64.5517, 'kagan', 'каган'],
    ["G'ijduvon", 40.1003, 64.6825, 'gijduvan', 'гиждуван'],
    ["Qorako'l", 39.5267, 63.8536, 'karakul', 'каракуль'],
    ['Olot', 39.4167, 63.8000, 'alat', 'алат'],
    ['Yangiyer', 40.2750, 68.8225, 'янгиер'],
    ['Sirdaryo', 40.8436, 68.6614, 'syrdarya', 'сырдарья'],
    ['Xonqa', 41.4733, 60.7822, 'khanka', 'ханка'],
    ["To'rtko'l", 41.5500, 61.0167, 'turtkul', 'турткуль'],
    ['Beruniy', 41.6911, 60.7525, 'beruni', 'беруни'],
    ["Qo'ng'irot", 43.0714, 58.9000, 'kungrad', 'кунград'],
    ["Mo'ynoq", 43.7683, 59.0214, 'muynak', 'муйнак'],
    ['Asaka', 40.6417, 72.2394, 'асака'],
    ['Chust', 41.0003, 71.2378, 'чуст'],
    ['Quvasoy', 40.2972, 71.9800, 'kuvasay', 'кувасай'],
    ["Yangiyo'l", 41.1122, 69.0475, 'yangiyul', 'янгиюль'],
    ['Nurafshon', 41.0453, 69.3483, 'toytepa', 'тойтепа'],
  ];

  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[ʻʼ'‘’`´]/g, '')
      .replace(/(^|\s)(sh|shahri|shahar|tumani|tuman|viloyati|vil|г|город|обл)\.?(?=\s|$)/g, ' ')
      .replace(/[^a-zа-яё0-9 ]/gi, ' ').replace(/\s+/g, ' ').trim();
  }

  var INDEX = {};
  LIST.forEach(function (r) {
    var p = { name: r[0], lat: r[1], lng: r[2] };
    INDEX[norm(r[0])] = p;
    for (var i = 3; i < r.length; i++) INDEX[norm(r[i])] = p;
  });

  /** Shahar nomi (yoki "Navoiy, 2-zavod" kabi manzil) → { name, lat, lng } | null */
  function find(text) {
    var n = norm(text);
    if (!n) return null;
    if (INDEX[n]) return INDEX[n];
    var words = n.split(' ');
    for (var k = Math.min(3, words.length); k >= 1; k--) {
      for (var i = 0; i + k <= words.length; i++) {
        var hit = INDEX[words.slice(i, i + k).join(' ')];
        if (hit) return hit;
      }
    }
    return null;
  }

  var api = { find: find, norm: norm, list: function () { return LIST.map(function (r) { return { name: r[0], lat: r[1], lng: r[2] }; }); } };
  root.KVPlaces = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
