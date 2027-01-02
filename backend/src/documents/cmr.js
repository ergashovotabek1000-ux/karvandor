/**
 * CMR yuk xati (xalqaro avtomobil tashuvi, 1956 yilgi CMR konvensiyasi shakli) — PDF.
 *
 * Ma'lumot: core_order_cmr (migration 015) — buyurtma, yuk beruvchi, tashuvchi, haydovchi, mashina,
 * mamlakatlar, Incoterms, hajm, joy soni, ADR klassi. 24 ta raqamli katak standart CMR tartibida.
 * Til: 'ru' (ruscha + inglizcha kichik izoh, MDH yo'nalishlarida odatiy) yoki 'en'.
 * Shrift: DejaVu Sans (kirill va lotin harflari), backend/assets/fonts.
 *
 * Imzo va muhr kataklari (22–24) bo'sh qoladi: ularni jo'natuvchi, tashuvchi va qabul qiluvchi qo'lda qo'yadi.
 */
const path = require('path');
const { countryName } = require('./countries');

const FONTS = path.join(__dirname, '../../assets/fonts');

// Katak nomlari: [ruscha, inglizcha]
const L = {
  title: ['МЕЖДУНАРОДНАЯ ТОВАРНО-ТРАНСПОРТНАЯ НАКЛАДНАЯ', 'INTERNATIONAL CONSIGNMENT NOTE'],
  b1: ['Отправитель (наименование, адрес, страна)', 'Sender (name, address, country)'],
  b2: ['Получатель (наименование, адрес, страна)', 'Consignee (name, address, country)'],
  b3: ['Место разгрузки груза (место, страна)', 'Place of delivery of the goods (place, country)'],
  b4: ['Место и дата погрузки груза (место, страна, дата)', 'Place and date of taking over the goods (place, country, date)'],
  b5: ['Прилагаемые документы', 'Documents attached'],
  b6: ['Знаки и номера', 'Marks and Nos'],
  b7: ['Количество мест', 'Number of packages'],
  b8: ['Род упаковки', 'Method of packing'],
  b9: ['Наименование груза', 'Nature of the goods'],
  b10: ['Статистический номер', 'Statistical number'],
  b11: ['Вес брутто, кг', 'Gross weight, kg'],
  b12: ['Объём, м³', 'Volume, m³'],
  b13: ['Указания отправителя', "Sender's instructions"],
  b14: ['Условия оплаты (Инкотермс 2020)', 'Instructions as to payment (Incoterms 2020)'],
  b15: ['Наложенный платёж', 'Cash on delivery'],
  b16: ['Перевозчик (наименование, адрес, страна)', 'Carrier (name, address, country)'],
  b17: ['Последующие перевозчики', 'Successive carriers'],
  b18: ['Оговорки и замечания перевозчика', "Carrier's reservations and observations"],
  b19: ['Особые согласованные условия', 'Special agreements'],
  b20: ['Подлежит оплате', 'To be paid by'],
  b21: ['Составлена в … дата', 'Established in … on'],
  b22: ['Подпись и штамп отправителя', 'Signature and stamp of the sender'],
  b23: ['Подпись и штамп перевозчика', 'Signature and stamp of the carrier'],
  b24: ['Груз получил: подпись и штамп получателя', 'Goods received: signature and stamp of the consignee'],
  freight: ['Фрахт', 'Freight'],
  rate: ['Курс', 'Exchange rate'],
  vehicle: ['Автомобиль', 'Vehicle'],
  driver: ['Водитель', 'Driver'],
  adr: ['Опасный груз, класс ДОПОГ (ADR)', 'Dangerous goods, ADR class'],
  noAdr: ['Груз неопасный', 'Non-dangerous goods'],
  request: ['Заявка Karvandor', 'Karvandor request'],
  order: ['Заказ', 'Order'],
  footer: ['Заполнено в Karvandor TMS. Подписи и печати ставятся вручную.', 'Filled in by Karvandor TMS. Signatures and stamps are added by hand.'],
};

const MONEY = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

function dateText(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

/** CMR kataklari uchun matnlar (PDF'siz ham tekshirish mumkin: testlar shu funksiyani ishlatadi) */
function cmrFields(data, lang = 'ru') {
  const d = data || {};
  const cn = (code) => (lang === 'en' ? countryName(code, 'en') : countryName(code, 'ru'));
  const li = (k) => L[k][lang === 'en' ? 1 : 0];
  const lines = (...xs) => xs.filter((x) => x !== null && x !== undefined && String(x).trim() !== '').join('\n');
  const weightKg = d.cargo_weight !== null && d.cargo_weight !== undefined && d.cargo_weight !== '' ? Math.round(Number(d.cargo_weight) * 1000) : null;
  const sender = d.sender || {};
  const currency = d.currency || 'UZS';
  return {
    number: d.cmr_no || '',
    b1: lines(sender.name, sender.address, cn(d.from_country), sender.phone),
    b2: lines(d.consignee || d.customer_company || '', d.to_address, cn(d.to_country)),
    b3: lines([d.to_city, cn(d.to_country)].filter(Boolean).join(', ')),
    b4: lines([d.from_city, cn(d.from_country)].filter(Boolean).join(', '), dateText(d.pickup_date)),
    b5: lines(d.request_no ? `${li('request')}: ${d.request_no}` : '', d.order_no ? `${li('order')}: ${d.order_no}` : ''),
    b6: '',
    b7: d.cargo_places ? String(d.cargo_places) : '',
    b8: '',
    b9: d.cargo_name || '',
    b10: '',
    b11: weightKg ? MONEY(weightKg) : '',
    b12: d.cargo_volume ? String(Number(d.cargo_volume)) : '',
    b13: d.adr_class ? `${li('adr')}: ${d.adr_class}` : li('noAdr'),
    b14: d.incoterms ? `${d.incoterms} ${d.to_city || ''}`.trim() : '',
    b15: '',
    b16: lines(d.carrier && d.carrier.name, cn('UZ'),
      d.vehicle ? `${li('vehicle')}: ${[d.vehicle.plate_number, d.vehicle.model].filter(Boolean).join(', ')}` : '',
      d.driver ? `${li('driver')}: ${[d.driver.name, d.driver.phone].filter(Boolean).join(', ')}` : ''),
    b17: '',
    b18: '',
    b19: lines(d.price ? `${li('freight')}: ${MONEY(d.price)} ${currency}` : '',
      d.exchange_rate && currency !== 'UZS' ? `${li('rate')}: 1 ${currency} = ${d.exchange_rate} UZS` : ''),
    b20: '',
    b21: lines([d.from_city, dateText(d.issued_at || new Date().toISOString())].filter(Boolean).join(', ')),
  };
}

/** PDF Buffer qaytaradi */
function buildCmrPdf(data, { lang = 'ru' } = {}) {
  const PDFDocument = require('pdfkit');
  const f = cmrFields(data, lang);
  const en = lang === 'en';
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `CMR ${f.number}`, Author: 'Karvandor TMS' } });
  doc.registerFont('r', path.join(FONTS, 'DejaVuSans.ttf'));
  doc.registerFont('b', path.join(FONTS, 'DejaVuSans-Bold.ttf'));
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });

  const X = 28, W = 539, Y0 = 28;
  const HALF = W / 2;
  doc.lineWidth(0.7).strokeColor('#1A2230').fillColor('#1A2230');

  /** Raqamli katak: nom (ruscha + inglizcha izoh) va qiymat */
  function box(n, key, x, y, w, h, value, opts = {}) {
    doc.rect(x, y, w, h).stroke();
    doc.font('b').fontSize(8).text(String(n), x + 3, y + 3, { width: 14 });
    const lab = L[key];
    doc.font('r').fontSize(6.2).text(en ? lab[1] : lab[0], x + 16, y + 3.5, { width: w - 20, lineBreak: false, ellipsis: true });
    let top = y + 11;
    if (!en) { doc.fontSize(5.2).fillColor('#5B6472').text(lab[1], x + 16, top, { width: w - 20, lineBreak: false, ellipsis: true }); top += 7; doc.fillColor('#1A2230'); }
    if (value) {
      doc.font(opts.bold ? 'b' : 'r').fontSize(opts.size || 9)
        .text(String(value), x + 6, top + 3, { width: w - 12, height: y + h - top - 5, ellipsis: true });
    }
  }

  // Sarlavha
  let y = Y0;
  const rowA = 74;
  box(1, 'b1', X, y, HALF, rowA, f.b1);
  doc.rect(X + HALF, y, HALF, rowA).stroke();
  doc.font('b').fontSize(30).text('CMR', X + HALF + 12, y + 8, { width: 110 });
  doc.font('b').fontSize(12).text(`№ ${f.number}`, X + HALF + 120, y + 18, { width: HALF - 130, align: 'right' });
  doc.font('r').fontSize(7.2).text(L.title[en ? 1 : 0], X + HALF + 12, y + 46, { width: HALF - 24 });
  if (!en) doc.fontSize(6).fillColor('#5B6472').text(L.title[1], X + HALF + 12, y + 56, { width: HALF - 24 }).fillColor('#1A2230');
  y += rowA;

  box(2, 'b2', X, y, HALF, 74, f.b2);
  box(16, 'b16', X + HALF, y, HALF, 74, f.b16);
  y += 74;
  box(3, 'b3', X, y, HALF, 48, f.b3);
  box(17, 'b17', X + HALF, y, HALF, 48, f.b17);
  y += 48;
  box(4, 'b4', X, y, HALF, 52, f.b4);
  box(18, 'b18', X + HALF, y, HALF, 52, f.b18);
  y += 52;
  box(5, 'b5', X, y, HALF, 44, f.b5);
  box(19, 'b19', X + HALF, y, HALF, 44, f.b19);
  y += 44;

  // Yuk jadvali: 6–12
  const gh = 116;
  const cols = [['b6', 6, 0.12], ['b7', 7, 0.11], ['b8', 8, 0.12], ['b9', 9, 0.27], ['b10', 10, 0.12], ['b11', 11, 0.13], ['b12', 12, 0.13]];
  let cx = X;
  cols.forEach(([key, n, part]) => {
    const w = W * part;
    box(n, key, cx, y, w, gh, f[key], { size: key === 'b9' ? 10 : 9, bold: key === 'b9' });
    cx += w;
  });
  y += gh;

  box(13, 'b13', X, y, HALF, 56, f.b13);
  box(20, 'b20', X + HALF, y, HALF, 56, f.b20);
  y += 56;
  box(14, 'b14', X, y, HALF, 44, f.b14, { bold: true });
  box(15, 'b15', X + HALF, y, HALF, 44, f.b15);
  y += 44;
  box(21, 'b21', X, y, HALF, 40, f.b21);
  doc.rect(X + HALF, y, HALF, 40).stroke();
  y += 40;
  const third = W / 3;
  box(22, 'b22', X, y, third, 96, '');
  box(23, 'b23', X + third, y, third, 96, '');
  box(24, 'b24', X + 2 * third, y, third, 96, '');
  y += 96;

  doc.font('r').fontSize(6.5).fillColor('#5B6472').text(L.footer[en ? 1 : 0], X, y + 8, { width: W, align: 'center' });
  doc.end();
  return done;
}

module.exports = { buildCmrPdf, cmrFields };
