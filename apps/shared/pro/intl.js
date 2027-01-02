/**
 * Karvandor — xalqaro tashuv (1-bosqich) va ko'p tillilik poydevori. Barcha Professional panellarda yuklanadi.
 *
 * 1) KI — xalqaro maydonlar uchun ro'yxatlar va formatlash: mamlakatlar (ISO 3166-1 alpha-2), valyutalar,
 *    Incoterms 2020, ADR klasslari; narx "2 500 USD" / "7 200 000 so'm" ko'rinishida.
 *    Backenddagi ro'yxat: backend/src/documents/countries.js (kodlar bir xil).
 * 2) Til: o'zbekcha (asl) va ruscha. Tanlov brauzerda saqlanadi (localStorage 'karvandor-lang').
 *    Tarjima dc-runtime ichida bajariladi (root.DC_TRANSLATE): shablondagi matnlar, placeholder, aria-label,
 *    title. <option> matnlari tarjima qilinmaydi (ularning qiymati serverga boradi).
 *    Tarjima lug'ati avval haydovchi Mini App va yuk beruvchi paneli uchun (tahlil, 1-bosqich 5-qadam).
 *
 * Dizayn tizimi (theme.js, tokens.css) va ranglar o'zgarmaydi.
 */
(function (root) {
  'use strict';

  var COUNTRIES = [
    ['UZ', "O'zbekiston", 'Узбекистан', 'Uzbekistan'], ['KZ', "Qozog'iston", 'Казахстан', 'Kazakhstan'], ['KG', "Qirg'iziston", 'Кыргызстан', 'Kyrgyzstan'],
    ['TJ', 'Tojikiston', 'Таджикистан', 'Tajikistan'], ['TM', 'Turkmaniston', 'Туркменистан', 'Turkmenistan'], ['AF', "Afg'oniston", 'Афганистан', 'Afghanistan'],
    ['RU', 'Rossiya', 'Россия', 'Russia'], ['BY', 'Belarus', 'Беларусь', 'Belarus'], ['AZ', 'Ozarbayjon', 'Азербайджан', 'Azerbaijan'], ['GE', 'Gruziya', 'Грузия', 'Georgia'],
    ['TR', 'Turkiya', 'Турция', 'Turkey'], ['IR', 'Eron', 'Иран', 'Iran'], ['CN', 'Xitoy', 'Китай', 'China'], ['UA', 'Ukraina', 'Украина', 'Ukraine'],
    ['PL', 'Polsha', 'Польша', 'Poland'], ['LT', 'Litva', 'Литва', 'Lithuania'], ['LV', 'Latviya', 'Латвия', 'Latvia'], ['DE', 'Germaniya', 'Германия', 'Germany'],
  ];
  var CURRENCIES = ['UZS', 'USD', 'EUR', 'RUB', 'CNY', 'KZT', 'TRY'];
  var INCOTERMS = ['EXW', 'FCA', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP', 'FAS', 'FOB', 'CFR', 'CIF'];
  var ADR = ['1', '2', '3', '4.1', '4.2', '4.3', '5.1', '5.2', '6.1', '6.2', '7', '8', '9'];
  var LANG_KEY = 'karvandor-lang';

  var KI = root.KI = { COUNTRIES: COUNTRIES, CURRENCIES: CURRENCIES, INCOTERMS: INCOTERMS, ADR: ADR };

  // ── Til ──
  function store() { try { return root.localStorage; } catch (e) { return null; } }
  KI.lang = function () {
    var q = root.location && root.location.search ? new URLSearchParams(root.location.search).get('lang') : null;
    if (q === 'ru' || q === 'uz') return q;
    var s = store(), v = s && s.getItem(LANG_KEY);
    return v === 'ru' ? 'ru' : 'uz';
  };
  KI.setLang = function (l) {
    var s = store();
    if (s) s.setItem(LANG_KEY, l === 'ru' ? 'ru' : 'uz');
    if (root.location && /[?&]lang=/.test(root.location.search) && root.history && root.history.replaceState) {
      var u = new URL(root.location.href); u.searchParams.delete('lang'); root.history.replaceState(null, '', u.toString());
    }
    if (root.document && root.document.documentElement) root.document.documentElement.lang = KI.lang();
    if (root.__dcApp) root.__dcApp.render();
  };
  /** Shablon uchun: til tugmasi (live.js renderVals ga qo'shadi) */
  KI.langVals = function () {
    var ru = KI.lang() === 'ru';
    return { langOn: true, langCode: ru ? 'UZ' : 'RU', langAria: ru ? 'Перейти на узбекский' : "Rus tiliga o'tish",
      toggleLang: function () { KI.setLang(ru ? 'uz' : 'ru'); } };
  };

  // ── Formatlash ──
  KI.countryName = function (code, lang) {
    code = String(code || '').toUpperCase();
    for (var i = 0; i < COUNTRIES.length; i++) if (COUNTRIES[i][0] === code) { var l = lang || KI.lang(); return COUNTRIES[i][l === 'ru' ? 2 : l === 'en' ? 3 : 1]; }
    return code;
  };
  KI.sum = function (n) { return n == null || n === '' ? '' : String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };
  /** "7 200 000 so'm" yoki "2 500 USD" */
  KI.money = function (n, cur) {
    if (n == null || n === '') return '';
    return KI.sum(n) + ' ' + KI.curLabel(cur);
  };
  /** Shablondagi "{{narx}} so'm" uchun: chet el valyutasida narx "2 500 ¤USD" ko'rinishida beriladi, KI.fix esa
   *  "2 500 ¤USD so'm" ni "2 500 USD" ga aylantiradi (live.js: v.__post = KI.fix). So'mda o'zgarmaydi. */
  KI.price = function (n, cur) {
    if (n == null || n === '') return '';
    return !cur || cur === 'UZS' ? KI.sum(n) : KI.sum(n) + ' \u00A4' + cur;
  };
  KI.fix = function (s) {
    if (typeof s !== 'string' || s.indexOf('\u00A4') < 0) return s;
    return s.replace(/ \u00A4([A-Z]{3}) so'm(lik)?/g, function (m, c, lik) { return ' ' + c + (lik ? 'lik' : ''); }).replace(/ \u00A4([A-Z]{3})/g, ' $1');
  };
  KI.curLabel = function (cur) { return !cur || cur === 'UZS' ? "so'm" : cur; };
  KI.isIntl = function (r) { return !!r && ((r.from_country || 'UZ') !== (r.to_country || 'UZ') || (!!r.currency && r.currency !== 'UZS')); };
  /** "O'zbekiston → Qozog'iston · USD · DAP" (o'zbekcha; ruschaga DC_TRANSLATE o'giradi) */
  KI.route = function (r) {
    if (!r) return '';
    var parts = [KI.countryName(r.from_country || 'UZ', 'uz') + ' → ' + KI.countryName(r.to_country || 'UZ', 'uz')];
    if (r.currency && r.currency !== 'UZS') parts.push(r.currency);
    if (r.incoterms) parts.push(r.incoterms);
    return parts.join(' · ');
  };
  /** "82 m³ · 33 joy · ADR 3" */
  KI.units = function (r) {
    if (!r) return '';
    var p = [];
    if (r.cargo_volume) p.push(String(Number(r.cargo_volume)).replace('.', ',') + ' m³');
    if (r.cargo_places) p.push(r.cargo_places + ' joy');
    p.push(r.adr_class ? 'ADR ' + r.adr_class : 'Xavfsiz yuk');
    return p.join(' · ');
  };

  // ── Forma ro'yxatlari (sc-for uchun: {v, t}); <option> tarjima qilinmaydi, shuning uchun til shu yerda ──
  KI.options = function () {
    var ru = KI.lang() === 'ru';
    return {
      countries: COUNTRIES.map(function (c) { return { v: c[0], t: c[ru ? 2 : 1] + ' (' + c[0] + ')' }; }),
      currencies: CURRENCIES.map(function (c) { return { v: c, t: c === 'UZS' ? (ru ? 'UZS — сум' : "UZS — so'm") : c }; }),
      incoterms: [{ v: '', t: ru ? 'Не выбрано' : 'Tanlanmagan' }].concat(INCOTERMS.map(function (c) { return { v: c, t: c }; })),
      adr: [{ v: '', t: ru ? 'Неопасный груз' : 'Xavfsiz yuk' }].concat(ADR.map(function (c) { return { v: c, t: (ru ? 'Класс ' : 'Klass ') + c }; })),
    };
  };

  // ── Ruscha lug'at (o'zbekcha matn → ruscha). Avval haydovchi va yuk beruvchi panellari. ──
  var RU = {
    // umumiy
    'Menyu': 'Меню', 'Dispetcher': 'Диспетчер', 'Yuk': 'Груз', 'Qayerdan': 'Откуда', 'Qayerga': 'Куда', "Yo'nalish": 'Маршрут',
    'Kunduzgi rejim': 'Дневной режим', 'Tungi rejim': 'Ночной режим', 'Kattalashtirish': 'Увеличить', 'Kichraytirish': 'Уменьшить',
    'Yopish': 'Закрыть', 'Orqaga': 'Назад', "Logistika tarmog'i xaritasi": 'Карта логистической сети', '© OpenStreetMap · sxema': '© OpenStreetMap · схема',
    "Yo'lda": 'В пути', 'Rejada': 'Запланирован', 'Kechikmoqda': 'Задерживается', 'Hab': 'Хаб', 'Yetkazildi': 'Доставлен',
    'Rad etish': 'Отклонить', 'Qabul qilish': 'Принять', "Qo'ng'iroq": 'Позвонить', "Dispetcherga qo'ng'iroq": 'Позвонить диспетчеру',
    'Dispetcherga yozish': 'Написать диспетчеру', 'Xatolik': 'Ошибка', 'Har qanday': 'Любой',
    // yuk beruvchi
    "Yuk so'rovlari": 'Заявки на груз', 'Yangi yuk': 'Новый груз', 'Kuzatish': 'Отслеживание', "Logistika bo'limi": 'Отдел логистики',
    'Dekabrda yuborilgan': 'Отправлено в декабре', 'Vaqtida yetkazildi': 'Доставлено вовремя', 'Hozir faol': 'Сейчас активно',
    'Hamkor logistika': 'Логистические партнёры', "Bu bo'limda so'rov yo'q.": 'В этом разделе заявок нет.',
    'Yuklash joyi': 'Место погрузки', 'Muddat va kuzov': 'Срок и кузов', 'Xalqaro reys': 'Международный рейс', 'Hajm, joy, ADR': 'Объём, места, ADR',
    'Narx takliflari': 'Ценовые предложения', 'Eng arzon': 'Самое дешёвое', 'Tanlash': 'Выбрать',
    'Hali taklif kelmadi. Dispetcherlar narx yuborishi bilan shu yerda chiqadi.': 'Предложений пока нет. Они появятся здесь, как только диспетчеры пришлют цену.',
    "Dispetcher raqamlari tanlaganingizdan keyin ochiladi. Tanlangan dispetcherga sizning telefoningiz ko'rinadi.": 'Номера диспетчеров откроются после выбора. Выбранный диспетчер увидит ваш телефон.',
    "Mas'ul dispetcher": 'Ответственный диспетчер', 'Narxni tasdiqlash': 'Подтвердить цену', 'Rad etish, boshqasiga uzatish': 'Отклонить и передать другим',
    'Mashina:': 'Машина:', '· haydovchi bilan aloqa dispetcher orqali': '· связь с водителем через диспетчера', "So'rovni bekor qilish": 'Отменить заявку',
    'Yuk xati va hisob-faktura': 'Накладная и счёт-фактура', 'Takrorlash': 'Повторить', "Yangi yuk so'rovi": 'Новая заявка на груз',
    "So'rov hamkor logistika kompaniyalarining dispetcherlariga boradi. Haydovchi bilan to'g'ridan-to'g'ri aloqa bo'lmaydi.": 'Заявка уйдёт диспетчерам партнёрских логистических компаний. Прямой связи с водителем нет.',
    "E'lon turi": 'Тип объявления', 'Yuk turi': 'Тип груза', 'Masalan, sement M400': 'Например, цемент М400', "Og'irligi, tonna": 'Вес, тонн',
    'Kuzov turi': 'Тип кузова', 'Yetkazish muddati': 'Срок доставки', "Narx, so'm": 'Цена, сум', "Boshlang'ich narx, so'm (ixtiyoriy)": 'Стартовая цена, сум (необязательно)',
    'Masalan, 5 000 000': 'Например, 5 000 000', 'Auksion tugashi': 'Окончание аукциона', 'Izoh (ixtiyoriy)': 'Комментарий (необязательно)',
    'Masalan, 2-darvoza, 08:00 dan': 'Например, ворота 2, с 08:00', 'Tozalash': 'Очистить',
    "Ixtiyoriy. Chet elga yoki chet eldan yuk bo'lsa to'ldiring: CMR va narx shu ma'lumotdan olinadi.": 'Необязательно. Заполните для груза за рубеж или из-за рубежа: по этим данным формируются CMR и цена.',
    'Yuklash mamlakati': 'Страна погрузки', 'Tushirish mamlakati': 'Страна выгрузки', 'Tushirish shahri': 'Город выгрузки', 'Masalan, Almati': 'Например, Алматы',
    'Valyuta': 'Валюта', 'Incoterms 2020': 'Инкотермс 2020', 'Hajm, m³': 'Объём, м³', 'Masalan, 82': 'Например, 82', 'Joy soni': 'Количество мест',
    'Masalan, 33 palet': 'Например, 33 паллеты', 'ADR klassi (xavfli yuk)': 'Класс ADR (опасный груз)', 'Qabul qiluvchi': 'Получатель',
    'Korxona nomi va manzili': 'Название и адрес компании', 'Taxminiy yetib kelish': 'Ожидаемое прибытие', 'Qabul qiluvchiga havola': 'Ссылка для получателя',
    "Hozir yo'lda yuk yo'q.": 'Сейчас грузов в пути нет.', 'Hammasi': 'Все', 'Kelishilmoqda': 'Согласуется', 'Yakunlangan': 'Завершённые',
    'Auksion': 'Аукцион', 'Aniq narx': 'Фиксированная цена', 'Dispetcher kutilmoqda': 'Ожидает диспетчера', "Dispetcher ko'rmoqda": 'Диспетчер рассматривает',
    'Narx taklifi bor': 'Есть предложение цены', 'Tasdiqlandi': 'Подтверждено', 'Auksionni boshlash': 'Начать аукцион', 'Dispetcherlarga yuborish': 'Отправить диспетчерам',
    "Narxni o'zingiz belgilaysiz. Birinchi qabul qilgan dispetcher shu narxda oladi.": 'Цену задаёте вы. Первый принявший диспетчер берёт груз по этой цене.',
    'Dispetcherlar narx taklif qiladi, siz eng mosini tanlaysiz.': 'Диспетчеры предлагают цену, вы выбираете подходящую.',
    "Hamkor logistika kompaniyalariga so'rov": 'Заявка партнёрским логистическим компаниям', "Yo'ldagi yuklaringiz": 'Ваши грузы в пути',
    "O'tildi": 'Пройдено', 'Hozir shu yerda': 'Сейчас здесь', 'Keyingi nuqta': 'Следующая точка', 'Yuk ortildi': 'Груз загружен',
    "Yuk turi va og'irligini kiriting.": 'Укажите тип и вес груза.', "Aniq narxli e'lon uchun narxni kiriting.": 'Укажите цену для объявления с фиксированной ценой.',
    "Hamkor logistika kompaniyalari yo'q. Admin bilan bog'laning.": 'Нет партнёрских логистических компаний. Свяжитесь с администратором.',
    "Dispetcher telefoni hali yo'q.": 'Телефона диспетчера пока нет.', 'Xavfsiz yuk': 'Неопасный груз', 'Tanlanmagan': 'Не выбрано',
    "Ishlaydigan prototip, namuna ma'lumotlar. Xabar va qo'ng'iroqlar haqiqatda yuborilmaydi.": 'Рабочий прототип, демо-данные. Сообщения и звонки на самом деле не отправляются.',
    "Chet el shahrini kiriting.": 'Укажите город за рубежом.',
    // haydovchi
    'Boshlash': 'Начать', "Boshlash: o'ngga suring": 'Начать: проведите вправо', "Boshlash. O'ngga suring yoki Enter bosing": 'Начать. Проведите вправо или нажмите Enter',
    'Kattaroq xarita': 'Крупнее карта', 'Reys raqami': 'Номер рейса', 'Yuklash vaqti': 'Время погрузки', 'Yetib borish': 'Прибытие',
    "Og'irlik · yo'l": 'Вес · путь', "Haq, so'm": 'Оплата, сум', 'Reys yakunlandi': 'Рейс завершён', "Hozir faol reys yo'q": 'Сейчас нет активного рейса',
    'Quyidagi takliflardan birini qabul qiling.': 'Примите одно из предложений ниже.', 'Yangi takliflar': 'Новые предложения',
    "Yangi taklif yo'q. Dispetcher yuborsa shu yerda chiqadi.": 'Новых предложений нет. Когда диспетчер отправит, они появятся здесь.',
    'Keyingi reyslar': 'Следующие рейсы', 'Jonli joylashuvni ulashish': 'Поделиться геопозицией', 'Marshrut nuqtalari': 'Точки маршрута',
    'Navigatorni ochish': 'Открыть навигатор', 'Muammo bor': 'Есть проблема', 'Probeg': 'Пробег', 'Mashina suratlari': 'Фото машины',
    'Hujjatlar': 'Документы', 'Yuklash': 'Загрузить', "Kunlik ko'rik": 'Ежедневный осмотр', "Ko'rikni yuborish": 'Отправить осмотр',
    'Reys': 'Рейс', 'Joylashuv': 'Геопозиция', 'Mashinam': 'Моя машина', 'Muammo haqida xabar': 'Сообщить о проблеме',
    'Dispetcherga nima deb yozamiz?': 'Что написать диспетчеру?', 'Keyingi reysni ochish': 'Открыть следующий рейс', 'Manzilga yetib keldim': 'Прибыл на место',
    "Yuk ortildi, yo'lga chiqdim": 'Груз загружен, выехал', 'Yuklash joyiga yetib keldim': 'Прибыл на погрузку', 'Yuk topshirildi': 'Груз сдан',
    'Yuklash joyida': 'На погрузке', "Yuklash joyiga yo'lda": 'Еду на погрузку', 'Tushirilmoqda': 'Выгрузка', 'Yakunlandi': 'Завершён',
    'Yetib keldingiz': 'Вы прибыли', 'Yuklash nuqtasi': 'Точка погрузки', 'Tushirish nuqtasi': 'Точка выгрузки', "Reys yo'q": 'Рейса нет',
    'Reysda': 'В рейсе', "Bo'sh": 'Свободен', 'Mashina buzildi': 'Машина сломалась', 'Tirbandlikda turibman': 'Стою в пробке',
    "Yo'l yopiq, aylanib o'taman": 'Дорога закрыта, объезжаю', 'Yuk egasi kechikmoqda': 'Грузовладелец опаздывает',
    "Mashinangiz yo'lga tayyor": 'Ваша машина готова к рейсу', 'Mening mashinam': 'Моя машина', 'Jonli kuzatuv': 'Онлайн-отслеживание',
    'Har qadamda jonli kuzatuv': 'Онлайн-отслеживание на каждом шаге', "Yuk ma'lumotlari": 'Данные о грузе', "Yuk ma'lumotlari ko'z oldingizda": 'Данные о грузе всегда перед глазами',
    "Holatni bir tugma bilan yangilang, dispetcher darhol ko'radi.": 'Обновляйте статус одной кнопкой, диспетчер сразу увидит.',
    'Qayerdan, qayerga, qachon va kimga. Har reys bitta ekranda.': 'Откуда, куда, когда и кому. Каждый рейс на одном экране.',
    'Dispetcher belgilaydi': 'Назначит диспетчер', 'Surat olish': 'Сделать фото', 'Surat yuklandi, tekshirilmoqda': 'Фото загружено, проверяется',
    'Tasdiqlangan': 'Подтверждён', "Muddati o'tgan, yangisini yuklang": 'Срок истёк, загрузите новый', 'Olindi': 'Получено',
    'Joylashuv ulashish yoqildi.': 'Отправка геопозиции включена.', "Joylashuv ulashish o'chirildi.": 'Отправка геопозиции выключена.',
    "Yoqilgan. Dispetcher va yuk egasi ko'radi.": 'Включено. Видят диспетчер и грузовладелец.', "O'chirilgan. Dispetcher joylashuvingizni ko'rmaydi.": 'Выключено. Диспетчер не видит вашу геопозицию.',
    "Kunlik ko'rik dispetcherga yuborildi.": 'Ежедневный осмотр отправлен диспетчеру.', 'Reys yakunlandi. Yuk egasiga topshirilgani haqida xabar ketdi.': 'Рейс завершён. Грузовладельцу отправлено уведомление о сдаче.',
    'Haydovchilik guvohnomasi': 'Водительское удостоверение', 'Texpasport': 'Техпаспорт', "Sug'urta polisi": 'Страховой полис', 'Tashish litsenziyasi': 'Лицензия на перевозку',
    'Shinalar bosimi': 'Давление в шинах', 'Tormoz tizimi': 'Тормозная система', 'Chiroqlar va signal': 'Фары и сигнал', 'Sovutgich harorati': 'Температура рефрижератора',
    'Old tomoni': 'Спереди', 'Orqa tomoni': 'Сзади', 'Chap tomoni': 'Слева', "O'ng tomoni": 'Справа',
    'Mini ilova yopiladi va Telegram chatga qaytasiz.': 'Мини-приложение закроется, вы вернётесь в чат Telegram.',
    'Yuk ortilmoqda': 'Идёт погрузка', 'Buyurtma ochildi': 'Заказ открыт', 'Buyurtma bekor qilindi': 'Заказ отменён', 'Mashina va haydovchi biriktirildi': 'Назначены машина и водитель',
  };
  var CITIES = [['Toshkent', 'Ташкент'], ['Samarqand', 'Самарканд'], ['Buxoro', 'Бухара'], ['Navoiy', 'Навои'], ['Jizzax', 'Джизак'], ['Qarshi', 'Карши'],
    ["Farg'ona", 'Фергана'], ['Andijon', 'Андижан'], ['Namangan', 'Наманган'], ['Termiz', 'Термез'], ['Nukus', 'Нукус'], ['Urganch', 'Ургенч'],
    ['Guliston', 'Гулистан'], ['Zarafshon', 'Зарафшан'], ['Uchquduq', 'Учкудук'], ["Qo'qon", 'Коканд'], ['Karmana', 'Кармана'], ['Qiziltepa', 'Кызылтепа']];
  // Bog'lamali (tarkibli) matnlar: tartib muhim, birinchi mos kelgani ishlatiladi
  var RULES = [
    [/^(.+?) · ([\d\u00A0 ]+) reys · asosiy hab$/, function (m) { return m[1] + ' · ' + m[2] + ' рейсов · главный хаб'; }],
    [/^(.+?) · ([\d\u00A0 ]+) reys · hab$/, function (m) { return m[1] + ' · ' + m[2] + ' рейсов · хаб'; }],
    [/^(.+) · joriy reys$/, function (m) { return m[1] + ' · текущий рейс'; }],
    [/^Mashina · (.+)$/, function (m) { return 'Машина · ' + m[1]; }],
    [/^(.+) · (Yo'lda|Rejada|Kechikmoqda)$/, function (m) { return m[1] + ' · ' + RU[m[2]]; }],
    [/^So'rov varag'i · (.+)$/, function (m) { return 'Карточка заявки · ' + m[1]; }],
    [/^(.+) gacha$/, function (m) { return 'до ' + m[1]; }],
    [/^yetkazish (.+)$/, function (m) { return 'доставка ' + m[1]; }],
    [/^Yetkazish: (.+) · QQS bilan$/, function (m) { return 'Доставка: ' + m[1] + ' · с НДС'; }],
    [/^(.+) · reyting (.+) · (.+)$/, function (m) { return m[1] + ' · рейтинг ' + m[2] + ' · ' + m[3]; }],
    [/^(.+) · mashina (.+)$/, function (m) { return m[1] + ' · машина ' + m[2]; }],
    [/^(\d+) ta so'rov$/, function (m) { return m[1] + ' заяв.'; }],
    [/^(\d+) kompaniya$/, function (m) { return m[1] + ' компаний'; }],
    [/^(\d+) yuk$/, function (m) { return m[1] + ' грузов'; }],
    [/^(.+) narx taklifi$/, function (m) { return 'Предложение цены: ' + m[1]; }],
    [/^Auksion · (\d+) taklif$/, function (m) { return 'Аукцион · ' + m[1] + ' предл.'; }],
    [/^Tugaydi: (.+)$/, function (m) { return 'Завершится: ' + m[1].replace(" · boshlang'ich narx ", ' · стартовая цена '); }],
    [/^(.+) so'm hisobingizga yozildi$/, function (m) { return m[1] + ' сум зачислено на ваш счёт'; }],
    [/^Sizning mashinangiz: (.+)$/, function (m) { return 'Ваша машина: ' + m[1]; }],
    [/^(.+) surati$/, function (m) { return 'Фото: ' + m[1]; }],
    [/^(.+) logotipi$/, function (m) { return 'Логотип: ' + m[1]; }],
    [/^Logistika bo'limi · (.+)$/, function (m) { return 'Отдел логистики · ' + m[1]; }],
    [/^Panel Karvandor platformasida, (.+) uchun sozlangan\.$/, function (m) { return 'Панель на платформе Karvandor, настроена для ' + m[1] + '.'; }],
    [/^Narx, ([A-Z]{3})$/, function (m) { return 'Цена, ' + m[1]; }],
    [/^Boshlang'ich narx, ([A-Z]{3}) \(ixtiyoriy\)$/, function (m) { return 'Стартовая цена, ' + m[1] + ' (необязательно)'; }],
    [/^(.+?) (\d+)$/, function (m) { return RU[m[1]] ? RU[m[1]] + ' ' + m[2] : null; }],
  ];

  function cities(s) {
    for (var i = 0; i < CITIES.length; i++) if (s.indexOf(CITIES[i][0]) >= 0) s = s.split(CITIES[i][0]).join(CITIES[i][1]);
    for (var j = 0; j < COUNTRIES.length; j++) if (s.indexOf(COUNTRIES[j][1]) >= 0) s = s.split(COUNTRIES[j][1]).join(COUNTRIES[j][2]);
    return s;
  }
  function tr(s) {
    var v = RU[s];
    if (v) return v;
    for (var i = 0; i < RULES.length; i++) {
      var m = RULES[i][0].exec(s);
      if (m) { var out = RULES[i][1](m); if (out) return cities(out); }
    }
    // pul birligi, joy soni va shahar/mamlakat nomlari
    return cities(s.replace(/ so'm\b/g, ' сум').replace(/(\d) joy\b/g, '$1 мест').replace(/ · Xavfsiz yuk$/, ' · Неопасный груз'));
  }

  /** O'zbekcha matn → joriy tildagi matn (chetdagi bo'sh joylar saqlanadi) */
  KI.t = function (s) {
    if (typeof s !== 'string' || KI.lang() === 'uz') return s;
    var core = s.trim();
    if (!core || !/[A-Za-z]/.test(core)) return s;
    var out = tr(core);
    return out === core ? s : s.replace(core, out);
  };
  KI.dict = RU;

  // dc-runtime har chizishda shu funksiyani chaqiradi (faqat til o'zbekcha bo'lmaganda)
  root.DC_TRANSLATE = function (s) { return KI.t(s); };
  root.DC_TRANSLATE.active = function () { return KI.lang() !== 'uz'; };
  if (root.document && root.document.documentElement) root.document.documentElement.lang = KI.lang();
})(typeof window !== 'undefined' ? window : globalThis);
