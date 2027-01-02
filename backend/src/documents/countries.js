/**
 * Xalqaro tashuv uchun mamlakatlar (ISO 3166-1 alpha-2): O'zbekistondan asosiy yo'nalishlar.
 * Frontend ro'yxati: apps/shared/pro/intl.js (bir xil kodlar). Ro'yxatda yo'q kod ham qabul qilinadi
 * (bazada faqat ikki harf tekshiriladi), nomi o'rniga kodning o'zi ko'rsatiladi.
 */
const COUNTRIES = {
  UZ: { uz: "O'zbekiston", ru: 'Узбекистан', en: 'Uzbekistan' },
  KZ: { uz: "Qozog'iston", ru: 'Казахстан', en: 'Kazakhstan' },
  KG: { uz: "Qirg'iziston", ru: 'Кыргызстан', en: 'Kyrgyzstan' },
  TJ: { uz: 'Tojikiston', ru: 'Таджикистан', en: 'Tajikistan' },
  TM: { uz: 'Turkmaniston', ru: 'Туркменистан', en: 'Turkmenistan' },
  AF: { uz: "Afg'oniston", ru: 'Афганистан', en: 'Afghanistan' },
  RU: { uz: 'Rossiya', ru: 'Россия', en: 'Russia' },
  BY: { uz: 'Belarus', ru: 'Беларусь', en: 'Belarus' },
  AZ: { uz: 'Ozarbayjon', ru: 'Азербайджан', en: 'Azerbaijan' },
  GE: { uz: 'Gruziya', ru: 'Грузия', en: 'Georgia' },
  TR: { uz: 'Turkiya', ru: 'Турция', en: 'Türkiye' },
  IR: { uz: 'Eron', ru: 'Иран', en: 'Iran' },
  CN: { uz: 'Xitoy', ru: 'Китай', en: 'China' },
  UA: { uz: 'Ukraina', ru: 'Украина', en: 'Ukraine' },
  PL: { uz: 'Polsha', ru: 'Польша', en: 'Poland' },
  LT: { uz: 'Litva', ru: 'Литва', en: 'Lithuania' },
  LV: { uz: 'Latviya', ru: 'Латвия', en: 'Latvia' },
  DE: { uz: 'Germaniya', ru: 'Германия', en: 'Germany' },
};

function countryName(code, lang = 'uz') {
  const c = COUNTRIES[String(code || '').toUpperCase()];
  return c ? c[lang] || c.en : String(code || '');
}

module.exports = { COUNTRIES, countryName };
