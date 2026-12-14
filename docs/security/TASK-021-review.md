# TASK-021 — Xavfsizlik tekshiruvi (security-engineer)

- Ko'rib chiqilgan: `6668463..e4c6cbc`, branch `claude/pm-baseline-etidry`
  - `9f0edbd` `supabase/migrations/011_core_assign_requires_approval.sql` — `core_order_assign` qayta yozildi:
    haydovchi `drivers.is_pending IS DISTINCT FROM false` → SD409, transport `vehicles.is_approved IS DISTINCT FROM true`
    → SD409; REVOKE/GRANT qayta berildi. Test: `backend/test/task021.assignApproval.e2e.test.js`
  - `e4c6cbc` `docs/hakaton.md` test soni 133
- Biznes qoidasi (asoschi): buyurtmaga faqat korxona tasdiqlagan haydovchi va transport biriktiriladi; korxona faqat
  o'z operatsiyalarini boshqaradi (D-003).
- Usul: 010 va 011 ni qatorma-qator solishtirish; boshqa biriktirish yo'llarini qidirish (legacy `/api/*`, SD/MP,
  boshqa `core_*`); jonli sinov **PGlite** va **haqiqiy Postgres 16** da (scratch papka, faqat unix-socket
  `listen_addresses=''`, `unshare --map-user`). Jonli Supabase yoki production'ga murojaat qilinmadi. Ishga tushirilgan
  Postgres to'xtatildi. Repo'da kod o'zgartirilmadi.
- Testlar: `node --test test/*.test.js` — PGlite'da **133/133**, Postgres 16 da (`TEST_DATABASE_URL`) **133/133** o'tdi.

**Verdikt: approve with conditions (shartli tasdiq).** 011 to'g'ri: 010 dagi hech bir tekshiruv (rol, tenant, holat,
band-lik, audit, qaytariladigan JSON, ruxsatlar, egasi) zaiflashmagan yoki tushib qolmagan; boshqa korxona
haydovchisi/transporti har doim tasdiq tekshiruvidan **oldin** 404 beradi — tasdiq holati oshkor bo'lmaydi;
migratsiya 001–010 qo'llangan bazaga xavfsiz va idempotent (jonli tasdiqlandi). Merge'ni to'smaydi.
Shartlar: **SEC-R21-01** (O'rta — tasdiq faqat biriktirish paytida tekshiriladi, `loading` ga o'tishda qayta
tekshirilmaydi; tasdiq bekor qilingandan keyin ham reys boshlanadi, jonli isbotlangan) va **SEC-R21-02** (Past — poyga,
qulf yo'q) keyingi kichik vazifada; **SEC-R21-03** (legacy `/api/orders` to'liq chetlab o'tadi) TASK-019 da.

---

## 1. 010 va 011 solishtirish (`010_core_functions.sql:374-393` ↔ `011_core_assign_requires_approval.sql:19-48`)

| Jihat | 010 | 011 | Natija |
|-------|-----|-----|--------|
| Imzo | `core_order_assign(jsonb,uuid,uuid,uuid) RETURNS jsonb` | bir xil | Bir xil; Postgres'da bitta overload (`pg_proc` da 1 qator) |
| Rol | `core_require(['director','dispatcher'])` | bir xil (`:22`) | O'zgarmagan |
| Buyurtma tenant | `core_order_of` (`company_id = sd_company(p_ctx)`) → SD404 | bir xil (`:23`) | O'zgarmagan |
| Holat | `pending` emas → SD409 | bir xil (`:25`) | O'zgarmagan |
| Haydovchi tenant + faol | `EXISTS(... d.company_id = c AND u.is_active)` → SD404 | `SELECT dr.* INTO d ... dr.company_id = c AND u.is_active` → SD404 (`:26-27`) | Ekvivalent (`drivers.id` PK, JOIN 1 qator) |
| Haydovchi tasdig'i | yo'q | `is_pending IS DISTINCT FROM false` → SD409 (`:28-30`) | **Yangi**; NULL ham rad (fail-closed) |
| Transport tenant | `company_id = c` → SD404 | bir xil (`:31-32`) | O'zgarmagan |
| Transport tasdig'i | yo'q | `is_approved IS DISTINCT FROM true` → SD409 (`:33-35`) | **Yangi** (ustun `NOT NULL DEFAULT false`, `003:18`) |
| Transport holati / band-lik | SD409 | bir xil (`:36-39`) | O'zgarmagan |
| UPDATE + audit `core.order.assign` | bor | bir xil (`:40-41`) | O'zgarmagan; rad etilganda audit yozilmaydi (test tekshiradi) |
| Qaytish | `core_order_json(p_id)` | bir xil | O'zgarmagan |
| Ruxsat (ACL) | `{postgres=X, service_role=X}` | bir xil | Jonli: oldin/keyin bir xil; `anon`/`authenticated` EXECUTE yo'q |
| Egasi / `SECURITY DEFINER` / `proconfig` / volatility | `postgres` / yo'q / yo'q / `v` | bir xil | Jonli: o'zgarmagan (invoker funksiya, faqat service_role chaqiradi — 010 dagidek) |

**Tartib va oshkor bo'lish:** har bir tasdiq tekshiruvi tegishli tenant tekshiruvidan keyin keladi. Tekshirilgan
kombinatsiyalar:
- begona buyurtma → 404 (`core_order_of`, eng birinchi);
- begona haydovchi (har qanday transport bilan) → 404;
- o'z **tasdiqlanmagan** haydovchisi + begona transport → 409 "Haydovchi tasdiqlanmagan" — bu faqat o'z haydovchisi
  haqida, begona transport haqida hech narsa aytmaydi;
- o'z tasdiqlangan haydovchisi + begona (tasdiqlanmagan) transport → 404 (test `:100-112` da tasdiqlangan);
- faolsiz haydovchi va begona haydovchi ikkalasi ham bir xil 404 matni — farqlab bo'lmaydi.
409 matnidagi `plate_number` faqat o'z korxonasi transportiga tegishli. Oshkor bo'lish yo'q.

## 2. Migratsiya xavfsizligi (Postgres 16, jonli)

Toza bazaga `bootstrap.sql` + 001–010 + seed'lar, keyin 011 ikki marta (ikkinchisi `-1` tranzaksiyada):

| Tekshiruv | Natija |
|-----------|--------|
| `pg_proc`: imzo, egasi, `prosecdef`, `proconfig`, `provolatile`, `proacl` | 011 dan oldin va keyin bir xil; faqat `md5(prosrc)` o'zgardi |
| Ma'lumot (`vehicles`, `drivers`, `orders` qatorlari md5, `audit_logs` soni) | 011 dan oldin/keyin/qayta qo'llashdan keyin bir xil — ma'lumot o'zgarmaydi |
| Qayta qo'llash | xatosiz; natija bir xil (idempotent) |
| `localDb.migrate` (PGlite): 001–010 bazaga faqat 011 qo'llanadi, qayta ishga tushirish `[]` | test `:149-173`, o'tdi |
| To'liq test to'plami Postgres 16 da | 133/133 |

Eslatma (Info, SEC-R21-06): Supabase'da `CREATE OR REPLACE` faqat funksiya egasi (010 ni qo'llagan rol, odatda
`postgres`) tomonidan bajariladi — 011 ham shu rol bilan qo'llansin.

## 3. Chetlab o'tish yo'llari (boshqa biriktirish yo'llari)

| Yo'l | Tenant | Transport tasdig'i | Haydovchi tasdig'i | Izoh |
|------|--------|--------------------|--------------------|------|
| `POST /api/v1/core/orders/:id/assign` → `core_order_assign` (011) | ✅ | ✅ | ✅ | Ko'rib chiqilgan o'zgarish |
| `core_order_status` `pending → loading` (`010:396-425`) | ✅ | ❌ qayta tekshirmaydi | ❌ | SEC-R21-01 |
| Legacy `POST /api/orders` (`backend/src/api/routes/orders.js:58-73`, `ORDER_FIELDS:9-11` da `driver_id`,`vehicle_id`) | ❌ (SEC-005) | ❌ | ❌ | SEC-R21-03, TASK-019 |
| Legacy `PATCH /api/orders/:id/status` (`orders.js:77-99`) — `driver_id`/`vehicle_id` ni istalgan holatda yozadi | ❌ (SEC-005) | ❌ | ❌ | SEC-R21-03, TASK-019 |
| SD `sd_check_vehicle` (`004:220-240`, chaqiruvlar `:676`, `:892`) — `shipments`/reyslarga | ✅ (+ hamkor) | ✅ (`:231`) | ❌ `v.driver_id` faqat NULL emasligi (`:237`) | SEC-R21-04 |
| MP `mp_supplier_assign` (`009:414-424`) — `mp_orders` ga | ✅ | ✅ (`:418`) | ❌ `v.driver_id` faqat NULL emasligi (`:419`) | SEC-R21-04 |
| `core_vehicle_save` `driver_id` (`010:263-271`) — tasdiqlanmagan haydovchini transportga bog'laydi (SD/MP uchun manba) | ✅ | — | ❌ | SEC-R21-04 |
| Legacy `PUT /api/vehicles` (`api/routes/vehicles.js:6`, `driver_id`) | ❌ (SEC-005) | — | ❌ | TASK-019 |
| To'g'ridan-to'g'ri `UPDATE orders` | — | — | — | Faqat service_role / migratsiya egasi; `anon`/`authenticated` uchun RLS (TASK-006). Backend'da boshqa `UPDATE orders SET driver_id` yo'q |

---

## 4. Topilmalar

### SEC-R21-01 — Tasdiq faqat biriktirishda tekshiriladi: bekor qilingan tasdiq bilan reys boshlanadi · **O'rta**
- **Dalil:** `supabase/migrations/010_core_functions.sql:409-415` — `pending → loading` o'tishida faqat "biriktirilganmi"
  va "band emasmi" tekshiriladi; `is_approved`/`is_pending` qayta tekshirilmaydi. Jonli (Postgres 16): V04 biriktirildi →
  `sd_approve_vehicle(false)` (V04 `is_approved=false`) → `core_order_status(..., 'loading')` **muvaffaqiyatli**, audit
  `core.order.create, core.order.assign, core.order.status`; transport `on_trip` ga o'tdi.
- **Ta'sir:** korxona transport/haydovchi tasdig'ini bekor qilsa ham, oldin biriktirilgan `pending` buyurtmalar shu
  transport/haydovchi bilan yo'lga chiqadi. Biznes qoidasi 3 qisman chetlab o'tiladi (korxona ichida; tenantlararo emas).
- **Tavsiya:** `core_order_status` da `p_status = 'loading'` uchun o'sha ikki tekshiruvni qo'shish (`vehicles.is_approved
  IS DISTINCT FROM true` / `drivers.is_pending IS DISTINCT FROM false` → SD409, 011 matni bilan; qatorlarni `FOR SHARE`
  bilan o'qish). Tasdiq bekor qilinganda `pending` buyurtmalardan biriktirishni avtomatik olib tashlash shart emas —
  shu tekshiruv yetarli va audit izini buzmaydi. Test: tasdiqni bekor qilib `loading` → 409, buyurtma va transport
  holati o'zgarmaydi.
- **Kim:** backend-engineer → qa. **Muddat:** keyingi kichik vazifa (TASK-021 davomi), MVP pilotidan oldin.

### SEC-R21-02 — Poyga: tasdiq bir vaqtda bekor qilinsa biriktirish o'tadi (qulf yo'q) · **Past**
- **Dalil:** `011:26, :31` — haydovchi/transport qatorlari qulfsiz o'qiladi (READ COMMITTED). Jonli: B sessiya
  `sd_approve_vehicle(false)` ni ochiq tranzaksiyada ushlab turdi → A `core_order_assign` 0.03 s da muvaffaqiyatli
  (eski tasdiqlangan versiyani ko'rdi) → B commit → buyurtmada `is_approved=false` transport.
- **Ta'sir:** millisekundlik oyna, faqat o'z korxonasi ichida, ikkala amal ham vakolatli xodimdan. SEC-R21-01 tuzatilsa,
  bunday buyurtma `loading` da to'xtaydi — amaliy xavf past.
- **Tavsiya:** `011:26` ga `FOR SHARE OF dr`, `011:31` ga `FOR SHARE`. Scratch bazada (repo'ga emas) tekshirildi: A ~2 s
  kutdi, B commit qilgach yangi versiyani o'qib **SD409** qaytardi, buyurtma o'zgarmadi. Yangi migratsiya (012) sifatida,
  SEC-R21-01 bilan birga; PGlite'da ham sinash.
- **Kim:** backend-engineer. **Muddat:** SEC-R21-01 bilan birga.

### SEC-R21-03 — Legacy `/api/orders` biriktirishni to'liq chetlab o'tadi (tasdiq ham, tenant ham yo'q) · **O'rta**
- **Dalil:** `backend/src/api/routes/orders.js:9-11` (`ORDER_FIELDS` da `driver_id`, `vehicle_id`), `:58-73` (POST),
  `:77-99` (PATCH status: `driver_id`/`vehicle_id` har qanday holatda yoziladi, `pending` sharti ham yo'q);
  `backend/src/app.js:40` da ulangan. Bu SEC-005 (TASK-005) ning davomi — endi tasdiq qoidasini ham chetlab o'tadi.
- **Ta'sir:** legacy JWT bilan dispetcher tasdiqlanmagan (va boshqa korxonaning) haydovchi/transportini biriktira oladi.
  Faqat Supabase rejimida ishlaydi (legacy routerlar Supabase klientidan foydalanadi).
- **Tavsiya:** TASK-019 da legacy `/api/orders`, `/api/vehicles`, `/api/drivers` ni uzish (yoki bayroq ortiga). Uzilguncha
  qoldirilsa — `driver_id`/`vehicle_id` ni `ORDER_FIELDS` dan olib tashlash va PATCH da ularni qabul qilmaslik.
- **Kim:** backend-engineer (TASK-019) → security. **Muddat:** TASK-019 bilan.

### SEC-R21-04 — SD va MP yo'llari haydovchi tasdig'ini tekshirmaydi · **Past**
- **Dalil:** `004_smart_distribution_functions.sql:237` va `009_driver_marketplace_functions.sql:419` faqat
  `v.driver_id IS NULL` ni tekshiradi; `drivers.is_pending`/`users.is_active` yo'q. Haydovchi transportga
  `core_vehicle_save` (`010:263-271`, faqat korxona + faol) orqali tasdiqsiz bog'lanadi.
- **Ta'sir:** korxona dispetcheri tasdiqlanmagan (bot orqali ro'yxatdan o'tgan) haydovchini transportga bog'lasa, u
  SD reyslari va MP yetkazishlarida ishlaydi. Faqat korxona ichida; transport tasdig'i ikkala yo'lda bor. Modullar muzlatilgan.
- **Tavsiya:** asoschi qarori: (a) `core_vehicle_save` da `driver_id` uchun `is_pending = false` talab qilish (bitta joy,
  SD va MP ni ham yopadi) yoki (b) `sd_check_vehicle`/`mp_supplier_assign` ga haydovchi tekshiruvi. (a) tavsiya etiladi.
- **Kim:** backend-engineer. **Muddat:** SD/MP muzlatishdan chiqqanda yoki SEC-R21-01 bilan.

### SEC-R21-05 — Core'da haydovchini tasdiqlash/tasdiqni bekor qilish yo'li yo'q · **Info**
- **Dalil:** `drivers.is_pending` ni `false` qiladigan yagona yo'l — legacy `PATCH /api/drivers/:id/approve`
  (`backend/src/api/routes/drivers.js:113-130`); `010` da `is_pending` faqat yangi xodim uchun `false` bilan yoziladi
  (`:205`); bekor qilish yo'li umuman yo'q. Default `true` (`001:65`).
- **Ta'sir:** TASK-019 legacy'ni uzsa, bot orqali ro'yxatdan o'tgan haydovchilarni core'da tasdiqlab bo'lmaydi; tasdiqni
  bekor qilish ham yo'q (SEC-R21-01 ning haydovchi qismi amalda faqat bevosita SQL bilan sodir bo'ladi).
- **Tavsiya:** TASK-019 rejasiga `core_driver_approve(p_ctx, p_driver, p_approved)` (director/dispatcher, `company_id = c`,
  audit `core.driver.approve/unapprove`, faqat service_role grant) qo'shish.
- **Kim:** backend-engineer / project-manager (TASK-019 doirasi). **Muddat:** TASK-019.

### SEC-R21-06 — Operatsion eslatma: 011 ni funksiya egasi qo'llasin · **Info**
- **Dalil:** 011 `CREATE OR REPLACE` + REVOKE/GRANT; egasi, `SECURITY DEFINER` yo'qligi, `search_path` 010 dagidek
  (jonli tasdiqlandi). Supabase'da boshqa rol bilan qo'llansa "must be owner" xatosi bo'ladi (xavfsiz tomonga).
- **Tavsiya:** Supabase'da 010 ni qo'llagan rol (`postgres`, SQL editor / `supabase db push`) bilan qo'llash. Kod
  o'zgarishi shart emas.
- **Kim:** devops / founder (deploy). **Muddat:** 011 deploy qilinganda.

---

## 5. Backend savollariga javoblar

**(1) `users.is_verified` ishlatilmaydi — OK?** Ha. `is_verified` hech qayerda ruxsat qarori uchun o'qilmaydi
(faqat seed'lar, `010:184`, `009:162` da yoziladi, legacy `users.js:6` da ko'rsatiladi); legacy tasdiqlash oqimi faqat
`is_pending` ni o'zgartiradi. Uni qo'shish tasdiqlangan haydovchilarni rad etardi. Haydovchi tasdig'ining yagona manbai —
`drivers.is_pending`; buni TASK-019/SEC-R21-05 da hujjatlashtirish kifoya. Kelajakda `is_verified` boshqa ma'noda
(masalan, telefon/KYC) ishlatilsa, alohida qaror kerak.

**(2) Faolsiz haydovchi uchun 409 o'rniga 404 — OK?** Ha, xavfsizlik nuqtai nazaridan 404 afzal: faolsiz o'z
haydovchisi va boshqa korxona haydovchisi bir xil javob beradi — tenantlararo mavjudlik oshkor bo'lmaydi. 409 ga
o'zgartirish faqat `company_id = c` tekshiruvidan **keyin** bo'lsa xavfsiz bo'lardi, lekin foyda faqat UX. Hozirgi 404
saqlansin (010 bilan muvofiq, test `:89-98` qotiradi).

---

## 6. Verdikt

**approve with conditions.**

011 o'z maqsadini bajaradi, 010 kafolatlarini to'liq saqlaydi, tasdiq holatini boshqa korxonaga oshkor qilmaydi,
mavjud bazaga xavfsiz va idempotent qo'llanadi; testlar PGlite va Postgres 16 da 133/133. Shartlar:
1. **SEC-R21-01 + SEC-R21-02** — `loading` ga o'tishda tasdiqni qayta tekshirish va `FOR SHARE` (yangi migratsiya 012),
   keyingi kichik vazifada, pilotdan oldin.
2. **SEC-R21-03, SEC-R21-05** — TASK-019 doirasida (legacy uzish + core'da haydovchi tasdiqlash).
3. SEC-R21-04 — asoschi qarori bilan; SEC-R21-06 — deploy eslatmasi.

RISK_REGISTER uchun taklif (project-manager): audit ziddiyat №5 / biznes qoidasi 3 "core biriktirishda yopildi
(TASK-021)", qoldiq: holat o'tishida qayta tekshiruv (SEC-R21-01/02), legacy chetlab o'tish (SEC-R21-03 = SEC-005),
SD/MP haydovchi tasdig'i (SEC-R21-04).
