# TASK-005 — Xavfsizlik auditi (security-engineer)

> **Sana:** 2026-12-12 · **Branch:** `claude/pm-baseline-etidry` · **HEAD:** `d85f472`
> **Qamrov:** tenant izolyatsiyasi (server va DB), auth, sirlar, D-003 tasdiqlash, Smart Return Matching (R-015), bog'liqliklar.
> Arxitektura va MVP mosligi `docs/audit/TASK-005-architecture.md` da (backend-engineer), bu yerda takrorlanmaydi.
> **Usul:** faqat kodni o'qish (read-only). Jonli Supabase loyihasi va Telegram bilan bog'lanilmadi, haqiqiy kalitlar ishlatilmadi.
> `npm audit` alohida scratch clone'da bajarildi.

## 0. Xulosa

| Daraja | Soni |
|---|---|
| Yuqori | 3 |
| O'rta | 9 |
| Past | 8 |
| **Jami** | **20** |

**Yaxshi tomonlar (dalil bilan):**
- Yangi modullar (`/api/v1/core`, `/distribution`, `/marketplace`, `/driver`) `p_ctx` ni faqat JWT'dan quradi
  (`backend/src/lib/http.js:14`, `modules/distribution/router.js:25`). Postgres funksiyalari kompaniyani `sd_company(p_ctx)` /
  `core_scope()` orqali oladi va FK obyektlar shu kompaniyaga tegishli ekanini tekshiradi
  (`010_core_functions.sql:263-266` — haydovchi, `:381-384` — haydovchi va transport, `009:416` — transport).
- 36 ta jadvalning hammasida RLS yoqilgan. Yagona policy — `service_role`. anon/authenticated hech narsa ko'rmaydi
  (`001:278-299`, `002:21-22`, `003:266-273`, `006:17-19`, `008:226-233`).
- `SECURITY DEFINER` funksiya yo'q (migratsiyalarda 0 ta). `sd_*`, `core_*`, `mp_*`, `drv_*`, `write_audit` va `forbid_mutation`
  funksiyalaridan PUBLIC, anon va authenticated huquqi olib tashlangan (`004:1271-1282`, `005:112-114`, `006:124-130`, `007:80-85`,
  `009:761-772`, `010:440-450`). Buni `test/dbsecurity.test.js` tekshiradi. `update_updated_at` (trigger) bundan mustasno.
- Production qo'riqchisi bor: `NODE_ENV=production` va `ALLOW_INSECURE_DEV_AUTH` yoki `SD_DEMO_TOOLS` birga berilsa,
  server ishga tushmaydi (`lib/env.js:15-18, 36-37`, `scripts/start.js:40-46`). Telegram HMAC `timingSafeEqual` bilan tekshiriladi
  (`middleware/auth.js:29-33`).
- Audit: core, sd va mp o'zgarishlari `write_audit` orqali yoziladi. Tarix jadvallari append-only (`002:25-34`, `003:251-256`, `008:218`).

**Asosiy muammo:** xavfli joylar eski (legacy) Supabase routerlarida (`backend/src/api/routes/*`, `services/smartMatch.js`)
va ishga tushirish standartida (`KARVANDOR_MODE=demo`). Yangi p_ctx qatlami umuman to'g'ri qurilgan.

**Verdikt:** **shartli tasdiq (approve with conditions)**. Haqiqiy mijoz ma'lumoti kiritilishidan oldin SEC-001, SEC-002, SEC-003,
SEC-005 va SEC-006 yopilishi shart. Qolganlari Faza 1 davomida yopiladi.

---

## 1. Endpointlar xaritasi (server qatlami)

`backend/src/app.js:35-55` marshrutlarni ulaydi. `scripts/start.js:110` `/api/auth/telegram` ni yangi login bilan almashtiradi,
`start.js:122` esa butun `app` ni (eski routerlar bilan birga) ulaydi.

| Guruh | Auth | Kompaniya doirasi | Rol tekshiruvi (serverda) | Holat |
|---|---|---|---|---|
| `/api/auth` (legacy, `index.js` yo'li) | initData HMAC | — | yo'q; yangi foydalanuvchi avtomatik `dispatcher` bo'ladi | **SEC-004** |
| `/api/auth/telegram` (`start.js` yo'li) | initData HMAC + `roleAllowed` | — | bor | OK (demo rejimi bundan mustasno, **SEC-001**) |
| `/api/companies` | JWT + requireCompany | `id === companyId` | POST superadmin, PATCH director | OK |
| `/api/users` (companyCrud) | JWT + requireCompany | `scoped()` | yozish: director | OK; o'qish keng (**SEC-016**) |
| `/api/drivers` | JWT + requireCompany | `scoped()`/`eq(company_id)` | bor | approve/reject auditsiz (**SEC-009**) |
| `/api/vehicles` (companyCrud) | JWT + requireCompany | `scoped()` | bor | `driver_id` boshqa kompaniyaniki bo'lishi mumkin (**SEC-005**) |
| `/api/orders` | JWT + requireCompany | `scoped()` | bor | `driver_id`/`vehicle_id` tekshirilmaydi (**SEC-005**) |
| `/api/trips`, `/api/listings`, `/api/notifications`, `/api/documents` | JWT + requireCompany | `scoped()` yoki egasini tekshirish | bor | OK |
| **`/api/smart-match`** | faqat JWT | **yo'q** | bor | **SEC-002, SEC-003** |
| `/webhook/:botType` | **ixtiyoriy secret** | — | — | **SEC-007** |
| `/api/v1/core` | JWT | `p_ctx` + `core_scope` | Postgres funksiyalarida | OK |
| `/api/v1/distribution` | JWT + requireCompany | `p_ctx` | Postgres funksiyalarida; demo yo'llari `demoOnly` | OK |
| `/api/v1/marketplace` | JWT (register: initData) | `p_ctx` | Postgres funksiyalarida | OK (tanlab tekshirildi) |
| `/api/v1/driver` | JWT | `p_ctx` | Postgres funksiyalarida | OK |

**Kompaniya doirasi tekshirilmaydigan endpointlar:** `POST /api/smart-match/start-trip`, `/assign` va `/dismiss`.
Bundan tashqari, kompaniya ichida FK orqali IDOR: `POST /api/orders`, `PATCH /api/orders/:id/status`, `POST/PATCH /api/vehicles`.

---

## 2. Topilmalar

### SEC-001 — Standart rejim `demo`: Telegram imzosi tekshirilmaydi, istalgan kishi istalgan rol bilan kiradi · **Yuqori**
- **Dalil:** `backend/scripts/start.js:27`: `KARVANDOR_MODE || 'demo'`. `:36-39` demo rejimida `NODE_ENV=development` va
  `ALLOW_INSECURE_DEV_AUTH=true` majburan qo'yiladi. `docker-compose.yml`: `KARVANDOR_MODE: ${KARVANDOR_MODE:-demo}`. `.env.example:10`:
  `KARVANDOR_MODE=demo`. `Dockerfile` CMD va ildiz `npm start` → `start.js`. `SETUP.md:88-90` Railway uchun faqat `NODE_ENV=production`
  qo'shishni aytadi, lekin `start.js:37` uni `development` ga qayta yozadi. `docs/hakaton.md:49` jamoat domenida `KARVANDOR_MODE=demo` ni
  tavsiya qiladi. `modules/auth/telegramLogin.js:25-26`: demo'da imzo tekshirilmaydi. `apps/shared/api.js:41-42`: soxta initData
  (`hash=demo`). `start.js:102-107`: demo'da CORS har qanday Origin'ni qaytaradi.
- **Ta'sir:** deploy paytida `KARVANDOR_MODE=production` unutilsa (yoki SETUP.md bo'yicha qilinsa), URL'ni bilgan har kim istalgan
  `telegram_id` bilan, jumladan superadmin sifatida kiradi va barcha kompaniyalarni o'qiydi va o'zgartiradi. Xavfsizlik
  "fail-open": standart holat xavfli.
  **DEMO rol tanlash (3be25bb) haqida:** mijozdagi tanlash oynasi faqat ko'rinish. Asosiy narsa server: `config.js` `demo: true`
  qaytarsa, imzo tekshirilmaydi. `KARVANDOR_MODE=production` bilan **yoqib bo'lmaydi** (`start.js:40-46` va `lib/env.js:15`
  qo'riqlaydi). Lekin rejim berilmasa, standart bo'yicha yoqiladi.
- **Tavsiya:** standartni `production` qilish. Demo faqat aniq `KARVANDOR_MODE=demo` va qo'shimcha tasdiq bilan
  (`KARVANDOR_DEMO_ACK=yes`) ishlasin. `PUBLIC_URL` https bo'lsa yoki `HOST` localhost bo'lmasa, demo'da ogohlantirish chiqsin yoki
  ishga tushmasin. `SETUP.md` va `docs/hakaton.md` tuzatilsin. Demo serverga haqiqiy ma'lumot kiritilmasin. `test/env.test.js` ga
  "standart rejim = production" testi qo'shilsin.
- **Egasi:** backend-engineer (kod), project-manager (hujjatlar) · **Hajm:** S

### SEC-002 — Legacy `/api/smart-match`: kompaniya tekshiruvisiz, boshqa tenantga yozadi · **Yuqori**
- **Dalil:** `api/routes/smartMatch.js:5` faqat `requireAuth`, `requireCompany` yo'q. `:10` `startTrip({...req.body, companyId})` —
  `driverId` body'dan keladi. `services/smartMatch.js:45-48` `drivers.update({status:'on_trip', current_trip_id})` faqat
  `.eq('id', driverId)` bilan. `:149-153` boshqa kompaniya haydovchisining timerlarini bekor qiladi. `:156-159`
  `freight_listings.update({status:'matched'})` faqat `.eq('id', listingId)` bilan. `:162-173` boshqa kompaniyaning tripini
  o'zgartiradi. `:176-181` boshqa kompaniya haydovchisiga Telegram xabar yuboradi. `smartMatch.js` (route) `:33-35` `/dismiss`
  `smart_timers` ni faqat `driver_id` bo'yicha yangilaydi. `trips.company_id` NULL bo'lishi mumkin (`001:180`), shuning uchun
  kompaniyasiz foydalanuvchi ham trip yarata oladi.
- **Ta'sir:** istalgan dispetcher (yoki SEC-004 orqali kompaniyasiz "dispatcher") boshqa kompaniyaning e'lonini "matched" qiladi,
  haydovchisini "on_trip" holatiga o'tkazadi, Smart Match ogohlantirishlarini o'chiradi va uning haydovchisiga xabar yuboradi.
  Bu D-001 ga to'g'ridan-to'g'ri zid. Kod Supabase sozlangan yo'lda ishlaydi (`index.js` yoki `start.js` + haqiqiy `SUPABASE_URL`, `start.js:71`).
- **Tavsiya:** hozir `/api/smart-match` ni `app.js:45` dan uzish va `index.js:17-18` dagi `checkSmartTimers` cron'ini o'chirish.
  TASK-017 da SRM ni Postgres funksiyasi sifatida qayta qurish: `p_ctx`, haydovchi, trip va e'lon egasini tekshirish, `write_audit`.
- **Egasi:** backend-engineer · **Hajm:** S (uzish), M (TASK-017 doirasida qayta yozish)

### SEC-003 — SRM barcha kompaniyalarning `freight_listings` ini o'qiydi va natijani bildirishnomaga yozadi (R-015 tasdiqlandi) · **Yuqori**
- **Dalil:** `services/smartMatch.js:88-93`: `freight_listings` `from_city/to_city/status` bo'yicha qidiriladi, `company_id`
  filtri yo'q. `:116-130`: boshqa kompaniya e'lonlarining `id`, `cargo_name` va `price` qiymatlari haydovchi kompaniyasining
  `notifications.data.matches` maydoniga yoziladi. Bu ID'lar keyin SEC-002 dagi `/assign` uchun ishlatilishi mumkin.
- **Ta'sir:** tijorat ma'lumoti (yuk, narx) boshqa tenantga oshkor bo'ladi. D-002 ga zid, chunki ommaviy birjaga tayanadi.
- **Tavsiya (TASK-008/017 uchun talab):** manba = faqat o'z kompaniyasi buyurtmalari va (asoschi qarori bilan) aniq tasdiqlangan
  hamkorlar (`sd_partners` kabi ikki tomonlama rozilik). Hamkor ma'lumotidan faqat minimal maydonlar chiqsin. Tenant izolyatsiyasi
  testi bo'lsin: A kompaniyasi B ning e'lonini ko'rmasligi va o'zgartira olmasligi tekshirilsin.
- **Egasi:** backend-engineer (TASK-017), security-engineer (talab va test) · **Hajm:** M

### SEC-004 — Legacy Telegram login har qanday Telegram foydalanuvchisini `dispatcher` qilib yaratadi · **O'rta**
- **Dalil:** `middleware/auth.js:94-105`: foydalanuvchi topilmasa, u `role: botType==='driver' ? 'driver' : 'dispatcher'` bilan
  yaratiladi. `:83-87`: `is_active` tekshirilmaydi. Bu yo'l `backend/src/index.js` (`npm start -w backend`) orqali ishlaydi.
  `start.js` yo'lida `telegramLogin.js:53-54` ro'yxatda yo'q foydalanuvchiga 404 qaytaradi (to'g'ri).
- **Ta'sir:** admin yoki cargo botini ochgan har bir begona odam `dispatcher` JWT oladi. Ko'p marshrutlarni `requireCompany` to'sadi,
  lekin `/api/smart-match` ochiq (SEC-002). Faolsizlantirilgan xodim legacy yo'l orqali qayta kira oladi.
- **Tavsiya:** legacy `telegramAuth` ni olib tashlash yoki `telegramLoginRoute` ga yo'naltirish (avto-yaratish yo'q, `is_active` va rol tekshiriladi).
- **Egasi:** backend-engineer · **Hajm:** S

### SEC-005 — Kompaniya ichida FK orqali IDOR: boshqa kompaniyaning haydovchi va transport ID'si qabul qilinadi · **O'rta**
- **Dalil:** `api/routes/orders.js:8-11` (`ORDER_FIELDS` ichida `driver_id`, `vehicle_id`), `:60-68` (POST), `:79-85` (PATCH status) —
  bu ID'lar so'rovchi kompaniyasiga tegishli ekani tekshirilmaydi. `api/routes/vehicles.js:6` (`fields` ichida `driver_id`).
  O'qishda `orders.js:24, :46` `drivers(*, users(full_name, phone))` join qiladi.
- **Ta'sir:** dispetcher o'z buyurtmasiga B kompaniyasi haydovchisini biriktirsa, keyin uning ismi, telefoni va transportini o'qiy oladi.
  B kompaniyasi haydovchisi esa A ning transportiga bog'lanib qoladi. UUID taxmin qilish qiyin, lekin SEC-003 kabi oqishlar bilan birga xavfli.
  Yangi `core_order_assign` (`010:381-384`) va `core_vehicle_save` (`010:263-266`) buni to'g'ri tekshiradi.
- **Tavsiya:** legacy `/api/orders` va `/api/vehicles` ni uzib, `/api/v1/core` ga o'tish. Hozircha qoldirilsa, har bir FK uchun
  `company_id = req.user.companyId` tekshiruvi qo'shilsin.
- **Egasi:** backend-engineer · **Hajm:** S

### SEC-006 — Ikki parallel ma'lumot qatlami: legacy Supabase routerlari production serverda ham ulangan · **O'rta**
- **Dalil:** `app.js:35-46` legacy routerlarni ulaydi. `start.js:122` ularni production rejimida ham beradi. `start.js:71-72` `.env` da
  haqiqiy `SUPABASE_URL` va `SUPABASE_SERVICE_KEY` bo'lsa, legacy marshrutlar jonli Supabase bilan ishlaydi. Bir JWT ikkala qatlamda amal qiladi.
- **Ta'sir:** hujum yuzasi ikki baravar. Xavfsizlik modeli turlicha: legacy'da `scoped()` qo'lda qo'yiladi, core'da `p_ctx`.
  SEC-002, SEC-005, SEC-007, SEC-009 va SEC-014 ning hammasi legacy qatlamda.
- **Tavsiya:** MVP uchun kerak bo'lmagan legacy marshrutlarni uzish yoki `LEGACY_API=on` bayrog'i ortiga qo'yish (standart: off).
  Qaysi biri kerakligini backend-engineer auditi aniqlaydi.
- **Egasi:** backend-engineer · **Hajm:** S–M

### SEC-007 — Telegram webhook secret majburiy emas · **O'rta**
- **Dalil:** `api/routes/webhook.js:28`: secret faqat `WEBHOOK_SECRET` berilgan bo'lsa tekshiriladi. `lib/env.js` `checkEnv` uni talab
  qilmaydi. `.env.example:80` qiymati hammaga ma'lum namuna (`random_webhook_secret_string`). `webhook.js:86-104`: `/sos` `chat.id`
  bo'yicha foydalanuvchini topib, uning kompaniyasiga SOS bildirishnomasi yozadi. Bot gateway long polling ishlatadi
  (`bots/gateway.js:7`), ya'ni webhook marshruti kerak emas.
- **Ta'sir:** istalgan kishi soxta update yuborib, istalgan haydovchi nomidan soxta SOS chiqaradi va bot nomidan xabar jo'natadi.
- **Tavsiya:** `/webhook` ni uzish (long polling ishlatilmoqda) yoki productionda secretni majburiy qilish (≥32 belgi, namuna emas)
  va solishtirishni `timingSafeEqual` bilan qilish.
- **Egasi:** backend-engineer · **Hajm:** S

### SEC-008 — JWT bekor qilinmaydi: rol, kompaniya va `is_active` 24 soat davomida qayta tekshirilmaydi · **O'rta**
- **Dalil:** `middleware/auth.js:137-151`: faqat imzo va muddat tekshiriladi. `telegramLogin.js:63-64` va `auth.js:114-123`: `expiresIn: '24h'`.
  `lib/http.js:14`: `p_ctx` JWT'dagi rol va `companyId` dan olinadi. `core_staff_set_active` (`010:214-229`) va `companies.is_active`
  so'rov vaqtida tekshirilmaydi.
- **Ta'sir:** ishdan bo'shatilgan dispetcher yoki faolsizlantirilgan kompaniya 24 soatgacha ishlashda davom etadi.
  Rol o'zgarsa, eski huquq saqlanib qoladi.
- **Tavsiya:** `requireAuth` da `users.is_active`, `role`, `company_id` va `companies.is_active` ni tekshirish (qisqa keshda) yoki
  `token_version` ishlatish. TTL ni 1–2 soatga tushirish.
- **Egasi:** backend-engineer · **Hajm:** M

### SEC-009 — D-003: legacy haydovchi approve/reject auditsiz, reject faol haydovchini butunlay o'chiradi · **O'rta**
- **Dalil:** `api/routes/drivers.js:113-130`: approve `is_pending` holatini tekshirmaydi va `audit_logs` ga yozmaydi. `:133-155`: reject
  har qanday (faol bo'lsa ham) haydovchini va uning `users` yozuvini hard-delete qiladi, audit yo'q. `:74-110`: dispetcher qo'shgan
  haydovchi darhol tasdiqlangan (`is_pending:false`), audit yo'q. Kompaniya doirasi to'g'ri: approve `eq(company_id)` bilan, reject
  oldin `scoped()` bilan tekshiriladi. Shuning uchun begona kompaniya tasdiqlay olmaydi.
- **Ta'sir:** kim va qachon tasdiqlaganini isbotlab bo'lmaydi. Xato yoki qasddan reject qilinsa, tarix yo'qoladi
  (010 dagi "hech narsa o'chirilmaydi" tamoyiliga zid).
- **Tavsiya:** haydovchi qo'shish va tasdiqlashni `core_staff_save` yoki yangi `core_driver_approve` (`write_audit` bilan) orqali qilish.
  Reject = faolsizlantirish. Legacy marshrutni uzish.
- **Egasi:** backend-engineer · **Hajm:** S

### SEC-010 — DB darajasida tenant izolyatsiyasi yo'q (R-002 aniqlashtirildi) · **O'rta**
- **Dalil:** barcha policy'lar `USING (auth.role() = 'service_role')`. Backend `service_role` (Supabase) yoki jadval egasi (o'z Postgres/PGlite)
  sifatida ulanadi, shuning uchun RLS umuman qo'llanmaydi. `localDb.js:64-66` productiondagi o'z Postgres'ga ham `supabase/tests/bootstrap.sql`
  ni qo'llaydi: `auth.role()` doimo `'service_role'` qaytaradi (`bootstrap.sql:8`). Funksiyalar `SECURITY INVOKER` va `p_ctx` ga to'liq ishonadi.
- **Ta'sir:** izolyatsiya 100% ilova kodiga bog'liq. Bitta noto'g'ri `p_ctx` yoki filtrsiz so'rov (SEC-002/003/005 bunga misol)
  barcha tenantlarni ochadi. anon/authenticated kalit bilan to'g'ridan-to'g'ri kirish esa **yopiq** (deny-all), bu yaxshi.
- **Tavsiya:** (1) qisqa muddatda legacy qatlamni uzish (SEC-006) va har bir `p_ctx` funksiyasi uchun "A kompaniyasi B ni ko'rmaydi" testlari.
  (2) Chuqur himoya (Faza 1 oxiri yoki Faza 2): ilova uchun alohida, egasi bo'lmagan va `BYPASSRLS` siz DB roli; har bir tranzaksiyada
  `SET LOCAL app.company_id`; `company_id = current_setting('app.company_id')::uuid` policy'lari (hamkorlar uchun alohida). Shim faqat testda qo'llansin.
- **Egasi:** backend-engineer (migratsiya), security-engineer (talab va testlar) · **Hajm:** L (to'liq RLS), S (testlar)

### SEC-011 — Client HTML ichida Supabase URL va publishable kalit, `/rest/v1` ga to'g'ridan-to'g'ri so'rov (R-001) · **O'rta**
- **Dalil:** `apps/cargo-miniapp/index.html:691-692` (URL va `sb_publishable_…` kaliti; bu yerda to'liq ko'rsatilmaydi). `:694-705` `sbFetch`.
  `:715` `orders` ni o'qish, `:737` `orders` ga yozish. Kalit turi publishable (ochiq bo'lishi uchun mo'ljallangan), service key emas.
  Service key faqat `backend/src/db/supabase.js` da ishlatiladi, mijoz kodida topilmadi. `cargo-miniapp` ni `start.js` bermaydi
  (`start.js:117-121`), lekin `SETUP.md:93-100` Vercel'ga deploy qilishni aytadi.
- **Ta'sir:** migratsiyalar bo'yicha anon `orders` ni o'qiy olmaydi va yoza olmaydi (deny-all), ya'ni kod ishlamasligi kerak.
  **Agar jonli loyihada bu sahifa ishlasa, jonli RLS repo'dan farq qiladi. Bu holda topilma kritik bo'ladi** (barcha kompaniyalar buyurtmalari ochiq).
  Jonli loyiha tekshirilmadi (vazifa sharti).
- **Tavsiya:** asoschi Supabase Dashboard → Authentication → Policies va Security Advisor'da `orders` va boshqa jadvallarni faqat
  ko'rib chiqsin (read-only). Kalit va `sbFetch` kodni repo'dan olib tashlash kerak (D-007 komponentni saqlaydi, lekin xavfsizlik
  tuzatishi mahsulot o'zgarishi emas). Publishable kalitni almashtirish ixtiyoriy, jonli RLS ochiq chiqsa esa majburiy.
  Vercel'dagi eski deploy o'chirilsin.
- **Egasi:** asoschi (jonli tekshiruv), backend-engineer (kodni olib tashlash) · **Hajm:** S

### SEC-020 — `logcompany` roli qatlamlar bo'yicha turlicha huquqqa ega (R-006) · **O'rta**
- **Dalil:** legacy'da logcompany haydovchi tasdiqlaydi va buyurtma yaratadi (`drivers.js:42,74,113`, `orders.js:58`). Core'da buyurtma yarata
  olmaydi (`010:344`), lekin transport saqlaydi (`010:253`). SD'da `sd_require_manager` dan chiqarilgan (`004:37-42`), lekin
  `sd_approve_vehicle` ga ruxsat bor (`004:496`). `users.role` CHECK (`001:34-35`).
- **Ta'sir:** bir rol bir joyda ruxsat oladi, boshqa joyda olmaydi. Natijada kutilmagan huquq kengayishi va audit chalkashligi.
- **Tavsiya:** TASK-006 da rol va ruxsat matritsasi (bitta jadval), so'ng hamma qatlam shu matritsaga moslashtirilsin. Matritsa bo'yicha test bo'lsin.
- **Egasi:** project-manager (matritsa qarori), backend-engineer · **Hajm:** M

### SEC-012 — initData amal qilish muddati standart 24 soat · **Past**
- **Dalil:** `middleware/auth.js:68`, `telegramLogin.js:34`, `.env.example:77`.
- **Ta'sir:** ushlab qolingan initData 24 soat davomida login uchun qayta ishlatilishi mumkin.
- **Tavsiya:** standart 3600 s (yoki kamroq). Mini App har ochilganda yangi initData yuboradi.
- **Egasi:** backend-engineer · **Hajm:** S

### SEC-013 — `SUPERADMIN_TELEGRAM_ID` namunaviy qiymati tekshirilmaydi · **Past**
- **Dalil:** `.env.example:96` (`123456789`). `middleware/auth.js:96,104` shu ID ga avtomatik superadmin beradi. `lib/env.js` uni tekshirmaydi.
- **Ta'sir:** `.env.example` o'zgartirilmay nusxalansa, begona Telegram akkaunti (legacy yo'lda) superadmin bo'lib qoladi.
- **Tavsiya:** legacy auth olib tashlansin (SEC-004) yoki `checkEnv` namunaviy qiymatni rad etsin.
- **Egasi:** backend-engineer · **Hajm:** S

### SEC-014 — Legacy marshrutlar 500 xatoda DB xabarini qaytaradi · **Past**
- **Dalil:** `res.status(500).json({ error: err.message })` 16 joyda (`api/routes/drivers.js:37` va boshqalar, `orders.js`, `smartMatch.js`).
  `app.js` dagi umumiy handler buni to'g'ri yashiradi, lekin legacy marshrutlar undan foydalanmaydi.
- **Ta'sir:** sxema, constraint va jadval nomlari oshkor bo'ladi.
- **Tavsiya:** `next(err)` ishlatish yoki marshrutlarni uzish.
- **Egasi:** backend-engineer · **Hajm:** S

### SEC-015 — Rate limit proxy ortida noto'g'ri IP ko'radi; login uchun alohida limit yo'q · **Past**
- **Dalil:** `app.js:32` (`trust proxy` sozlanmagan, Caddy/Railway ortida). `/api/auth/telegram` uchun umumiy limit (300/daq).
- **Ta'sir:** barcha foydalanuvchilar bitta IP hisobida bo'lib, bir-birini bloklaydi (DoS) yoki IP aniqlash noto'g'ri bo'ladi.
- **Tavsiya:** `app.set('trust proxy', 1)` (deploy topologiyasiga qarab) va `/api/auth` uchun qattiqroq limit.
- **Egasi:** backend-engineer · **Hajm:** S

### SEC-016 — Kompaniya ichida minimal huquq buzilgan: haydovchi ham barcha xodimlarning `telegram_id` va telefonini ko'radi · **Past**
- **Dalil:** `api/routes/users.js` (o'qishda rol tekshiruvi yo'q, `select` ichida `telegram_id, phone`), `drivers.js:21-31`.
  `core_staff_list` buni to'g'ri qiladi: faqat director, dispatcher va logcompany (`010:149`).
- **Tavsiya:** legacy o'qishni rahbar va dispetcherga cheklash yoki uzish.
- **Egasi:** backend-engineer · **Hajm:** S

### SEC-017 — Mini App sahifalarida xavfsizlik sarlavhalari yo'q; JWT `localStorage` da · **Past**
- **Dalil:** `start.js:116-121` statik sahifalar `helmet` dan oldin (`outer`) beriladi, ya'ni CSP yo'q. `apps/shared/api.js:47` token `localStorage` da.
- **Ta'sir:** bitta XSS butun sessiyani o'g'irlaydi. XSS topilgani yo'q, bu chuqur himoya haqida.
- **Tavsiya:** `outer` ga `helmet` va Telegram/Yandex uchun mos CSP qo'shish.
- **Egasi:** backend-engineer · **Hajm:** S–M

### SEC-018 — `audit_logs` append-only, lekin TRUNCATE bloklanmagan · **Past**
- **Dalil:** `002:32-34` faqat `BEFORE UPDATE OR DELETE ... FOR EACH ROW`. TRUNCATE va trigger'ni o'chirish (egasi uchun) ochiq.
- **Tavsiya:** `REVOKE TRUNCATE ON audit_logs, sd_transfers, sd_status_events, mp_order_events FROM PUBLIC, service_role` va
  `BEFORE TRUNCATE` statement trigger qo'shish. Ilova roli jadval egasi bo'lmasin (SEC-010).
- **Egasi:** backend-engineer · **Hajm:** S

### SEC-019 — Bog'liqliklar: production'da high/critical yo'q; 2 ta moderate · **Past**
- **Dalil:** scratch clone (`d85f472`), `npm install` → `npm audit --omit=dev --json`: ildiz workspace va `backend` →
  `{"moderate":2,"high":0,"critical":0}`. `bots/*` → 0. Moderate topilmalar: `node-cron@3.0.3` (to'g'ridan-to'g'ri bog'liqlik) →
  `uuid <11.1.1` (GHSA-w5hq-g745-h8pq, buf berilganda chegara tekshiruvi yo'q). Bizning kod `uuid` ni `buf` bilan chaqirmaydi.
  Tuzatish `node-cron@4.x` (major versiya).
- **Tavsiya:** `node-cron` faqat legacy `index.js` cron'larida ishlatiladi. SEC-002 da cron uzilsa, paketni olib tashlash yoki 4.x ga yangilash mumkin.
- **Egasi:** backend-engineer · **Hajm:** S

---

## 3. Maxsus savollarga javoblar

**Auth (3-band).** HMAC to'g'ri (`WebAppData` kaliti, alifbo tartibi, `timingSafeEqual`). `auth_date` tekshiriladi (24 soat, SEC-012).
JWT: HS256, `jsonwebtoken@9` (`none` algoritmini rad etadi). Productionda secret ≥32 belgi va namuna bo'lmasligi kerak
(`lib/env.js:42-44`, `start.js:49-68`). Demo rejimida secret avtomatik yaratilib, `data/.jwt-secret` (0600) da saqlanadi.
`ALLOW_INSECURE_DEV_AUTH` va `SD_DEMO_TOOLS` faqat `NODE_ENV` development/test bo'lganda ishlaydi, `demoOnly` middleware'i esa production'da
404 qaytaradi (`distribution/router.js:83`). DB demo funksiyalari faqat `DEMO` bilan boshlanuvchi jo'natmalarga ta'sir qiladi (`007:23,63`).
**Muammo:** standart rejim demo (SEC-001).

**Sirlar (4-band).** Repo'da haqiqiy bot tokeni yoki service key topilmadi (regex qidiruvi: `[0-9]{8,10}:[A-Za-z0-9_-]{35}`, `eyJhbGci`, `sb_secret`).
Faqat publishable kalit va loyiha URL bor (SEC-011). `.env.example` faqat namunalardan iborat, ammo webhook va superadmin namunalari xavfli
(SEC-007, SEC-013). `YANDEX_MAPS_API_KEY` mijozga `config.js` orqali beriladi. Bu mo'ljallangan, kalitni referer bo'yicha cheklash tavsiya etiladi.
Service key mijozga hech qanday yo'l bilan yetib bormaydi.

**D-003 (5-band).** Transport: `sd_approve_vehicle` faqat o'z kompaniyasida ishlaydi (`004:500-501`) va auditga yoziladi.
`core_vehicle_save` kompaniya qo'shgan transportni `is_approved=true` bilan yaratadi va `core.vehicle.create` ni auditga yozadi.
Legacy `/api/vehicles` `is_approved` ni o'zgartira olmaydi. Haydovchi: core'da `core_staff_save` (audit bor). Legacy approve/reject
faqat o'z kompaniyasida ishlaydi, lekin auditsiz (SEC-009). Begona kompaniya tasdiqlay olmaydi. Auditda kim va qachon: core va sd'da bor, legacy'da yo'q.

**SRM (6-band).** Boshqa kompaniyalar ma'lumotini o'qish tasdiqlandi (SEC-003). Boshqa kompaniya e'lonini "matched" qiluvchi yozuv ham
tasdiqlandi (SEC-002, `smartMatch.js:156-159`).

---

## 4. Risklar holati bo'yicha taklif (RISK_REGISTER egasi — project-manager)

| ID | Hozirgi holat | Taklif | Asos |
|---|---|---|---|
| R-001 | Ochiq, Yuqori | **Ochiq, O'rta, jonli tekshiruv kutilmoqda.** Jonli RLS ochiq chiqsa → Yuqori/Kritik | Kalit publishable, migratsiyalar anon'ni to'liq bloklaydi. Jonli loyiha tekshirilmagan (SEC-011) |
| R-002 | Qisman yumshatilgan, Yuqori | **Qisman yumshatilgan, Yuqori qoladi.** Tavsif yangilansin: "anon kirish yopiq (deny-all RLS, funksiya grantlari olingan); izolyatsiya faqat ilova qatlamida; legacy qatlamda buzilishlar tasdiqlangan (SEC-002/003/005)". SEC-002, SEC-005 va SEC-006 yopilgach → O'rta | SEC-010 |
| R-003 | Qisman yopilgan | **Qisman yopilgan, O'rta.** Transport qismi yopilgan deb hisoblash mumkin (`is_approved` + audit). Haydovchi legacy approve auditsiz | SEC-009 |
| R-006 | Ochiq, O'rta | **Ochiq, O'rta.** Endi aniq dalil bor: logcompany huquqlari 3 qatlamda turlicha | SEC-020 |
| R-015 | Yuqori | **Yuqori, tasdiqlangan va kengaytirilgan.** O'qishdan tashqari, kompaniya tekshiruvisiz *yozish* ham bor (e'lon, haydovchi holati, timerlar, Telegram xabar). Darhol chora: `/api/smart-match` va cron'ni uzish | SEC-002, SEC-003 |

**Yangi risk taklifi (R-017):** "Standart ishga tushirish rejimi demo, imzo tekshirilmaydi" — Yuqori, SEC-001. Yumshatish: standartni production qilish.

---

## 5. Tavsiya etilgan tartib

1. **Darhol (S):** SEC-001 (standart rejim), SEC-002 (smart-match va cron'ni uzish), SEC-007 (webhook'ni uzish), SEC-004 (legacy auth).
2. **Faza 1 boshida (S–M):** SEC-006 va SEC-005 (legacy routerlarni uzish yoki bayroq ortiga qo'yish), SEC-009, SEC-008, SEC-011 (jonli tekshiruv va kodni olib tashlash).
3. **TASK-006/008/017 ichida:** SEC-020 (rol matritsasi), SEC-003 (SRM manba qoidasi va tenant testlari), SEC-010 testlari.
4. **Faza 1 oxiri yoki Faza 2:** SEC-010 to'liq RLS (L), Past darajadagi topilmalar.

security-engineer TASK-017 uchun tenant izolyatsiyasi testlarini `backend/test/` da yozishga tayyor (rol chegarasi ichida).
