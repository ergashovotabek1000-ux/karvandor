/**
 * OpenAPI 3.1 hujjati: /api/v1 va kirish. GET /api/v1/openapi.json orqali beriladi.
 *
 * Maqsad: har qanday ilova (Telegram Mini App, mustaqil sayt, mobil ilova, tashqi tizim) shu hujjat
 * bo'yicha API'ga ulana oladi. Test (backend/test/openapi.test.js) har bir haqiqiy marshrut shu yerda
 * borligini va aksincha ekanini tekshiradi — hujjat koddan orqada qolmaydi.
 *
 * Rollar tekshiruvi serverda (Postgres funksiyalarida) bajariladi. Bu yerdagi rollar ro'yxati faqat qaysi
 * marshrut ochiq (null) va qaysi biri JWT talab qilishini belgilaydi; hujjatga rollar sifatida chiqarilmaydi.
 */
const R = {
  boss: ['director', 'dispatcher'],
  sd: ['director', 'dispatcher', 'logcompany', 'superadmin'],
  driver: ['driver'],
  shop: ['shop_owner'],
  supplier: ['director', 'dispatcher'],
  admin: ['superadmin'],
  cargo: ['cargo_owner'],
  any: ['driver', 'dispatcher', 'director', 'logcompany', 'superadmin', 'shop_owner', 'cargo_owner'],
};

// [metod, yo'l, teg, qisqa tavsif, rollar]
const ROUTES = [
  ['post', '/api/auth/telegram', 'Kirish', "Telegram Mini App initData bilan kirish → JWT (rol shu botga mos bo'lishi kerak)", null],

  ['get', '/api/v1/core/me', 'Asosiy', 'Joriy foydalanuvchi va korxona', ['any']],
  ['get', '/api/v1/core/admin/companies', 'Asosiy: superadmin', "Korxonalar ro'yxati va ko'rsatkichlari", R.admin],
  ['post', '/api/v1/core/admin/companies', 'Asosiy: superadmin', 'Korxona yaratish', R.admin],
  ['put', '/api/v1/core/admin/companies/{id}', 'Asosiy: superadmin', "Korxonani o'zgartirish yoki faolsizlantirish", R.admin],
  ['put', '/api/v1/core/admin/companies/{id}/branding', 'Asosiy: superadmin', 'Mijoz paneli: subdomen, brend rangi, rejim, modullar, PNG logotip', R.admin],
  ['get', '/api/v1/core/admin/events', 'Asosiy: superadmin', "Platformadagi so'nggi harakatlar", R.admin],
  ['get', '/api/v1/core/staff', 'Asosiy: xodimlar', "Xodimlar ro'yxati (superadmin: ?company_id=)", R.sd],
  ['post', '/api/v1/core/staff', 'Asosiy: xodimlar', "Xodim qo'shish (Telegram ID, rol)", ['director', 'superadmin']],
  ['put', '/api/v1/core/staff/{id}', 'Asosiy: xodimlar', "Xodimni o'zgartirish", ['director', 'superadmin']],
  ['post', '/api/v1/core/staff/{id}/active', 'Asosiy: xodimlar', 'Faollashtirish yoki faolsizlantirish', ['director', 'superadmin']],
  ['get', '/api/v1/core/vehicles', 'Asosiy: transport', "Transport ro'yxati", R.sd],
  ['post', '/api/v1/core/vehicles', 'Asosiy: transport', "Transport qo'shish", R.boss],
  ['put', '/api/v1/core/vehicles/{id}', 'Asosiy: transport', "Transportni o'zgartirish, haydovchi biriktirish", R.boss],
  ['get', '/api/v1/core/orders', 'Asosiy: buyurtmalar', "Buyurtmalar (?status=pending|loading|on_road|delivered|cancelled|active)", [...R.boss, 'driver']],
  ['get', '/api/v1/core/orders/{id}', 'Asosiy: buyurtmalar', 'Buyurtma va uning tarixi', [...R.boss, 'driver']],
  ['post', '/api/v1/core/orders', 'Asosiy: buyurtmalar', 'Buyurtma yaratish (Idempotency-Key)', R.boss],
  ['post', '/api/v1/core/orders/{id}/assign', 'Asosiy: buyurtmalar', 'Haydovchi va transport biriktirish', R.boss],
  ['post', '/api/v1/core/orders/{id}/status', 'Asosiy: buyurtmalar', "Holat: loading → on_road → delivered yoki cancelled (sabab bilan)", [...R.boss, 'driver']],
  ['put', '/api/v1/core/orders/{id}/intl', 'Xalqaro tashuv', "Buyurtmaning xalqaro maydonlari: mamlakat, valyuta, kurs, Incoterms, hajm, joy, ADR, qabul qiluvchi", R.boss],
  ['get', '/api/v1/core/orders/{id}/cmr.pdf', 'Xalqaro tashuv', 'CMR yuk xati, PDF (?lang=ru|en); haydovchi faqat o\'z reysi', [...R.boss, 'driver']],
  ['get', '/api/v1/core/documents/types', 'Xalqaro tashuv', "Hujjat turlari (xalqaro: viza, Green card, CEMT, ruxsatnomalar)", R.any],
  ['get', '/api/v1/core/documents', 'Xalqaro tashuv', "Haydovchi va transport hujjatlari (?expiring=30 — muddati yaqin yoki o'tgan)", [...R.boss, 'driver']],
  ['post', '/api/v1/core/documents', 'Xalqaro tashuv', "Hujjat qo'shish yoki yangilash (raqam, muddat)", R.boss],
  ['get', '/api/v1/core/shipper/partners', 'Yuk beruvchi', 'Hamkor logistika kompaniyalari', R.cargo],
  ['get', '/api/v1/core/shipper/requests', 'Yuk beruvchi', "Yuk so'rovlari, takliflar va buyurtma holati (?status=open|awarded|cancelled|expired)", R.cargo],
  ['post', '/api/v1/core/shipper/requests', 'Yuk beruvchi', "Yuk so'rovini hamkorlarga yuborish (targets, Idempotency-Key)", R.cargo],
  ['get', '/api/v1/core/shipper/requests/{id}', 'Yuk beruvchi', "Yuk so'rovi: takliflar, buyurtma, haydovchi joylashuvi", R.cargo],
  ['post', '/api/v1/core/shipper/requests/{id}/cancel', 'Yuk beruvchi', "Ochiq so'rovni bekor qilish (sabab bilan)", R.cargo],
  ['post', '/api/v1/core/shipper/offers/{id}/accept', 'Yuk beruvchi', 'Taklifni tanlash: logistika kompaniyasida buyurtma yaratiladi', R.cargo],
  ['post', '/api/v1/core/shipper/offers/{id}/reject', 'Yuk beruvchi', "Narx taklifini rad etish: aniq narxli e'londa yuk boshqa hamkorlarga qaytadi", R.cargo],
  ['get', '/api/v1/core/cargo-requests', 'Yuk so\'rovlari (logistika)', "Korxonaga kelgan yuk so'rovlari va o'z taklifi", R.boss],
  ['post', '/api/v1/core/cargo-requests/{id}/offer', 'Yuk so\'rovlari (logistika)', 'Narx taklifini berish yoki yangilash (muddat tugaguncha)', R.boss],
  ['post', '/api/v1/core/cargo-requests/{id}/offer/withdraw', 'Yuk so\'rovlari (logistika)', 'Taklifni qaytarib olish', R.boss],
  ['post', '/api/v1/core/cargo-requests/{id}/claim', 'Yuk so\'rovlari (logistika)', "Aniq narxli e'lonni qabul qilish: birinchi qabul qilgan oladi, mijoz telefoni ochiladi", R.boss],
  ['post', '/api/v1/core/cargo-requests/{id}/pass', 'Yuk so\'rovlari (logistika)', 'Narx kelishilmadi: yukni boshqa hamkor kompaniyalarga uzatish', R.boss],
  ['post', '/api/v1/core/cargo-requests/{id}/deal', 'Yuk so\'rovlari (logistika)', "Aniq narxli e'lon: mijoz bilan kelishildi, buyurtma ochiladi", R.boss],
  ['post', '/api/v1/core/route', 'Xarita', "Yo'l marshruti (Valhalla, OSM): km, daqiqa, chiziq; server bo'lmasa to'g'ri chiziq", R.any],

  ['get', '/api/v1/distribution/dashboard', 'Smart Distribution', "Bosh sahifa ko'rsatkichlari", R.sd],
  ['get', '/api/v1/distribution/settings', 'Smart Distribution', 'Korxona sozlamalari', R.sd],
  ['put', '/api/v1/distribution/settings', 'Smart Distribution', "Sozlamalarni o'zgartirish", ['director']],
  ['post', '/api/v1/distribution/demo/close', 'Smart Distribution', "DEMO: demo jo'natmalarni yopish (faqat demo rejimi)", R.boss],
  ['post', '/api/v1/distribution/demo/shipments/{id}/shift-time', 'Smart Distribution', 'DEMO: vaqtni surish (faqat demo rejimi)', R.boss],
  ['get', '/api/v1/distribution/master-data', 'Smart Distribution', "Mahsulotlar, manzillar, hamkorlar, transport ro'yxati", R.sd],
  ['post', '/api/v1/distribution/products', 'Smart Distribution', "Mahsulot qo'shish", R.boss],
  ['post', '/api/v1/distribution/locations', 'Smart Distribution', "Manzil (ombor, cross-dock, do'kon) qo'shish", R.boss],
  ['post', '/api/v1/distribution/partners', 'Smart Distribution', "Hamkor (logistika kompaniyasi) qo'shish", R.boss],
  ['post', '/api/v1/distribution/vehicles/{id}/approval', 'Smart Distribution', 'Transportni tasdiqlash yoki rad etish', R.boss],
  ['get', '/api/v1/distribution/shipments', 'Smart Distribution', "Jo'natmalar ro'yxati", R.sd],
  ['post', '/api/v1/distribution/shipments', 'Smart Distribution', "Jo'natma yaratish", R.boss],
  ['get', '/api/v1/distribution/shipments/{id}', 'Smart Distribution', "Jo'natma tafsiloti", R.sd],
  ['put', '/api/v1/distribution/shipments/{id}/destinations', 'Smart Distribution', "Jo'natma manzillari", R.boss],
  ['get', '/api/v1/distribution/shipments/{id}/audit', 'Smart Distribution', 'Audit tarixi', R.sd],
  ['put', '/api/v1/distribution/destinations/{id}/store-orders', 'Smart Distribution', "Manzil bo'yicha do'kon buyurtmalari", R.boss],
  ['patch', '/api/v1/distribution/store-orders/{id}', 'Smart Distribution', "Do'kon buyurtmasini o'zgartirish", R.boss],
  ['post', '/api/v1/distribution/shipments/{id}/linehaul', 'Smart Distribution', 'Magistral transportni biriktirish', R.boss],
  ['post', '/api/v1/distribution/shipments/{id}/plan', 'Smart Distribution', 'Rejani tasdiqlash', R.boss],
  ['post', '/api/v1/distribution/shipments/{id}/dispatch', 'Smart Distribution', "Jo'natish", R.boss],
  ['post', '/api/v1/distribution/shipments/{id}/depart', 'Smart Distribution', "Yo'lga chiqdi", R.sd],
  ['post', '/api/v1/distribution/shipments/{id}/status', 'Smart Distribution', "Holatni o'zgartirish", R.sd],
  ['post', '/api/v1/distribution/destinations/{id}/arrive', 'Smart Distribution', 'Cross-dock ga yetib keldi', R.sd],
  ['post', '/api/v1/distribution/destinations/{id}/unloading', 'Smart Distribution', 'Tushirish boshlandi', R.sd],
  ['post', '/api/v1/distribution/destinations/{id}/verify', 'Smart Distribution', 'Miqdorni tekshirish', R.sd],
  ['post', '/api/v1/distribution/destinations/{id}/runs', 'Smart Distribution', 'Kichik transport reysi yaratish', R.sd],
  ['delete', '/api/v1/distribution/runs/{id}', 'Smart Distribution', "Reysni o'chirish (yuklanmagan bo'lsa)", R.sd],
  ['post', '/api/v1/distribution/runs/{id}/load', 'Smart Distribution', 'Reysga yuklash', R.sd],
  ['get', '/api/v1/distribution/crossdock/board', 'Smart Distribution', 'Cross-dock taxtasi', R.sd],
  ['post', '/api/v1/distribution/runs/{id}/depart', 'Smart Distribution', "Reys yo'lga chiqdi", R.sd],
  ['post', '/api/v1/distribution/store-orders/{id}/deliver', 'Smart Distribution', "Do'konga topshirildi", [...R.sd, 'driver']],
  ['get', '/api/v1/distribution/partner/tasks', 'Smart Distribution', 'Logistika kompaniyasi vazifalari', ['logcompany']],
  ['get', '/api/v1/distribution/driver/tasks', 'Smart Distribution', 'Haydovchi vazifalari (Smart Distribution)', R.driver],

  ['get', '/api/v1/marketplace/regions', 'Marketplace', "Viloyat va tumanlar ro'yxati (ochiq)", null],
  ['post', '/api/v1/marketplace/register', 'Marketplace', "Do'kon ro'yxatdan o'tishi (do'kon boti initData bilan)", null],
  ['get', '/api/v1/marketplace/shop/home', 'Marketplace', "Do'kon bosh sahifasi: hududiy katalog va reklama", R.shop],
  ['put', '/api/v1/marketplace/shop/profile', 'Marketplace', "Do'kon ma'lumotlari", R.shop],
  ['get', '/api/v1/marketplace/shop/orders', 'Marketplace', "Do'kon buyurtmalari", R.shop],
  ['get', '/api/v1/marketplace/shop/orders/{id}', 'Marketplace', 'Buyurtma va haydovchi joylashuvi', R.shop],
  ['post', '/api/v1/marketplace/shop/orders', 'Marketplace', 'Buyurtma berish (narx serverda, Idempotency-Key)', R.shop],
  ['post', '/api/v1/marketplace/shop/orders/{id}/receive', 'Marketplace', 'Tovarni qabul qilish (qisman bo\'lsa sabab)', R.shop],
  ['post', '/api/v1/marketplace/shop/orders/{id}/cancel', 'Marketplace', 'Buyurtmani bekor qilish', R.shop],
  ['post', '/api/v1/marketplace/shop/ads/{id}/click', 'Marketplace', 'Reklama bosildi', R.shop],
  ['get', '/api/v1/marketplace/supplier', 'Marketplace', 'Sotuvchi paneli: buyurtmalar, mahsulotlar, sozlamalar', R.supplier],
  ['post', '/api/v1/marketplace/supplier/orders/{id}/accept', 'Marketplace', 'Buyurtmani qabul qilish', R.supplier],
  ['post', '/api/v1/marketplace/supplier/orders/{id}/assign', 'Marketplace', 'Transport va haydovchi biriktirish', R.supplier],
  ['post', '/api/v1/marketplace/supplier/orders/{id}/cancel', 'Marketplace', 'Buyurtmani rad etish', R.supplier],
  ['post', '/api/v1/marketplace/supplier/products', 'Marketplace', "Mahsulot qo'shish yoki o'zgartirish", R.supplier],
  ['put', '/api/v1/marketplace/supplier/settings', 'Marketplace', 'Xizmat hududlari va minimal summa', ['director']],
  ['get', '/api/v1/marketplace/admin/ads', 'Hududiy reklama', "Reklamalar ro'yxati", R.admin],
  ['get', '/api/v1/marketplace/admin/ads/preview', 'Hududiy reklama', "Hudud bo'yicha ko'rinishini tekshirish", R.admin],
  ['post', '/api/v1/marketplace/admin/ads', 'Hududiy reklama', 'Reklama yaratish', R.admin],
  ['put', '/api/v1/marketplace/admin/ads/{id}', 'Hududiy reklama', "Reklamani o'zgartirish", R.admin],
  ['post', '/api/v1/marketplace/admin/ads/{id}/status', 'Hududiy reklama', "Faollashtirish yoki to'xtatish", R.admin],
  ['delete', '/api/v1/marketplace/admin/ads/{id}', 'Hududiy reklama', "Reklamani o'chirish", R.admin],

  ['get', '/api/v1/driver/me', 'Haydovchi', 'Profil va transport', R.driver],
  ['put', '/api/v1/driver/vehicle', 'Haydovchi', "Transport ma'lumotlari", R.driver],
  ['put', '/api/v1/driver/vehicle/photos/{slot}', 'Haydovchi', 'Transport surati yuklash', R.driver],
  ['delete', '/api/v1/driver/vehicle/photos/{slot}', 'Haydovchi', "Suratni o'chirish", R.driver],
  ['post', '/api/v1/driver/position', 'Haydovchi', 'Joylashuv yuborish (10 soniyada bir marta)', R.driver],
  ['get', '/api/v1/driver/tasks', 'Haydovchi', 'Bugungi vazifalar', R.driver],
  ['post', '/api/v1/driver/runs/{id}/scan', 'Haydovchi', 'QR yorliqni skanerlash (yuk olish)', R.driver],
  ['post', '/api/v1/driver/shop-orders/{id}/arrive', 'Haydovchi', "Do'konga yetib keldi", R.driver],
  ['post', '/api/v1/driver/shop-orders/{id}/handover', 'Haydovchi', 'Tasdiq kodi bilan topshirish', R.driver],
  ['get', '/api/v1/driver/runs/{id}/labels', 'Haydovchi', 'QR yorliqlar (chop etish uchun HTML)', [...R.sd]],
];

function buildSpec() {
  const paths = {};
  for (const [method, p, tag, summary, roles] of ROUTES) {
    const params = [...p.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({ name, in: 'path', required: true, schema: { type: 'string' } }));
    const op = {
      tags: [tag], summary,
      ...(params.length ? { parameters: params } : {}),
      ...(roles ? { security: [{ bearer: [] }] } : { security: [] }),
      ...(['post', 'put', 'patch'].includes(method)
        ? { requestBody: { required: false, content: { 'application/json': { schema: { type: 'object' } } } } } : {}),
      responses: {
        200: { description: 'OK', content: { 'application/json': { schema: { type: 'object' } } } },
        400: { $ref: '#/components/responses/Error' },
        401: { $ref: '#/components/responses/Error' },
        403: { $ref: '#/components/responses/Error' },
        404: { $ref: '#/components/responses/Error' },
        409: { $ref: '#/components/responses/Error' },
      },
    };
    if (p === '/api/auth/telegram') {
      op.requestBody = { required: true, content: { 'application/json': { schema: {
        type: 'object', required: ['initData'],
        properties: { initData: { type: 'string', maxLength: 4096 }, botType: { type: 'string', description: 'Maslahat: qaysi rol boti (driver, shop, director, ...)' } },
      } } } };
      op.responses[200] = { description: 'JWT', content: { 'application/json': { schema: {
        type: 'object', properties: { token: { type: 'string' }, app: { type: 'string' }, user: { type: 'object' } } } } } };
    }
    (paths[p] ||= {})[method] = op;
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'Karvandor API', version: '1.0.0',
      description: "Karvandor ekotizmining yagona API'si. Barcha rol ilovalari (Telegram Mini App yoki mustaqil dastur) faqat shu API orqali ishlaydi. "
        + "Kirish: POST /api/auth/telegram → JWT; so'ng har so'rovda `Authorization: Bearer <token>`. "
        + "Xatoliklar: { error, code? }. Takroriy yaratishdan himoya: Idempotency-Key sarlavhasi (ko'rsatilgan joylarda).",
    },
    servers: [{ url: '/' }],
    components: {
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      responses: { Error: { description: 'Xatolik', content: { 'application/json': { schema: {
        type: 'object', properties: { error: { type: 'string' }, code: { type: 'string' } } } } } } },
    },
    paths,
  };
}

module.exports = { ROUTES, buildSpec };
