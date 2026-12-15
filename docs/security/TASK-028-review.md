# TASK-028 — Xavfsizlik tekshiruvi (security-engineer)

**Verdikt: approve with conditions (shartli tasdiq).** 012 D-019 ni core qatlamida to'g'ri amalga oshiradi: tasdiqlash va
bekor qilish faqat `director` uchun, boshqa korxona → 404 (tasdiq holati oshkor bo'lmaydi), dispetcher qo'shgani pending,
rahbar qo'shgani tasdiqlangan + audit, dispetcher `is_pending`/`is_approved` ni save funksiyalari orqali o'zgartira olmaydi,
imtiyozni oshirish yo'li topilmadi. SEC-R21-01 (qayta tekshiruv `loading`/`on_road` da) va SEC-R21-02 (qulf) core'da
yopildi, SEC-R21-05 yopildi. 010/011 kafolatlari zaiflashmagan; migratsiya 001–011 bazaga xavfsiz, idempotent, ma'lumot
o'zgarmaydi. Testlar PGlite'da 150/151 (1 skip — poyga testi), **Postgres 16 da 151/151** (poyga testi ishlaydi va o'tadi).
Merge'ni to'smaydi. Shartlar:
1. **SEC-R28-01 (O'rta, regressiya)** — 012 qulf tartibini teskari qildi: `delivered`/`cancelled` (transport → haydovchi)
   va `loading`/`assign` (haydovchi → transport) o'rtasida **deadlock** (Postgres 16 da 200 iteratsiyada 17 ta `40P01`,
   012 gacha 0). Pilotdan oldin tuzatilsin (SEC-R28-04 bilan birga).
2. **SEC-R28-05 (O'rta)** — legacy `/api/drivers` (tasdiqlash, avto-tasdiq, rad etish = o'chirish) D-019 ga to'g'ridan-to'g'ri
   zid; TASK-019 da. SEC-R21-05 yopilgani uchun legacy'ni uzishga endi to'siq yo'q.
3. SEC-R28-02/03/06 — asoschi qarori yoki SD/MP muzlatishdan chiqqanda; SEC-R28-07/08 — Info.

---

- Ko'rib chiqilgan: `62cde81..2da1ecb`, branch `claude/pm-baseline-etidry`
  - `c30ee55` `supabase/migrations/012_core_approval_flow.sql`, `backend/src/modules/core/router.js` (+2 marshrut),
    `backend/src/openapi/spec.js`, `backend/test/task028.approvalFlow.e2e.test.js` (yangi), `backend/test/core.e2e.test.js`
  - `2da1ecb` `docs/hakaton.md` test soni
- Qaror: `docs/management/DECISION_LOG.md` **D-019** (faqat rahbar tasdiqlaydi/bekor qiladi; dispetcher qo'shgani pending;
  rahbar qo'shgani darhol tasdiqlangan + audit; `drivers.is_pending` — manba). Oldingi tekshiruv: `TASK-021-review.md`.
- Usul: 010/011/004 bilan qatorma-qator solishtirish; boshqa yo'llarni qidirish (legacy `/api/*`, SD/MP, bot, mini app);
  jonli sinov **Postgres 16.15** da (scratch papka, faqat unix-socket `listen_addresses=''`, `unshare --map-user`), tugagach
  to'xtatildi. Jonli Supabase/production'ga murojaat qilinmadi. Repo'da kod o'zgartirilmadi.
- Testlar: `node --test test/*.test.js` — PGlite **150 pass / 1 skip / 0 fail**; Postgres 16 (`TEST_DATABASE_URL`)
  **151/151**; `task028` alohida Postgres'da 13/13, `SEC-R21-02` poyga testi o'tkazib yuborilmadi.

## 1. Avtorizatsiya va tenant (D-019 (1), (2))

| Tekshiruv | Natija | Dalil |
|-----------|--------|-------|
| `core_driver_approve` / `core_vehicle_approve` faqat `director` | ✅ dispatcher/logcompany/driver/superadmin → SD403 | `012:55`, `012:75` (`core_require(['director'])`); test `:111-134` (HTTP 403) |
| `sd_approve_vehicle` faqat `director` | ✅ (004 da 4 rol edi) | `012:336-338`; test `:177-183` (HTTP + funksiya) |
| Boshqa korxona → 404, tasdiq holati oshkor emas | ✅ 404 `FOR NO KEY UPDATE` select'ida `company_id = c` bilan, idempotentlik va 409 tekshiruvidan **oldin** | `012:59-60`, `:78-79`; test `:117-126` (matnda "tasdiq" yo'q) |
| `p_approved` NULL / noto'g'ri tur | ✅ SD400; HTTP'da `typeof boolean` → 400 | `012:56`, `router.js:72-75` |
| Noto'g'ri UUID `:id` | ✅ 400 (test `:128`); umumiy holda `22P02` → 500, matn yashiriladi (`app.js:72-74`) | — |
| Audit | ✅ `core.driver.approve/revoke`, `core.vehicle.approve/revoke`, `company_id` va `actor_role` JWT'dan; idempotent qayta so'rov audit yozmaydi; rad etilganda audit yo'q | `012:67-68`, `:85-86`; test `:80-109`, `:129` |
| Dispetcher `core_staff_save` / `core_vehicle_save` orqali tasdiq bayrog'ini o'zgartira olmaydi | ✅ `is_pending`/`is_approved` `p_data` dan umuman o'qilmaydi; tahrirlash bayroqqa tegmaydi | `012:149` (faqat INSERT da `me <> 'director'`), `:181`, `:219-229`; test `:171-175` (HTTP va funksiya) |
| Dispetcher qo'shgan haydovchi/transport pending | ✅ | `012:149`, `:181`, `:211`; test `:138-185` |
| Rahbar qo'shgani tasdiqlangan + alohida audit (`source: create`) | ✅ (tahrirlashda qayta yozilmaydi) | `012:161-164`, `:232-235`; test `:201-218` |
| Superadmin/logcompany qo'shgani pending | ✅ | `012:149` (`me <> 'director'`), `:181` |
| Ruxsatlar | ✅ 8 funksiya: `anon`/`authenticated` EXECUTE yo'q, PUBLIC yo'q, faqat `service_role` | `012:350-367`; jonli `proacl={postgres=X,service_role=X}`; `SET ROLE anon` → "permission denied" |

**Dispetcher imtiyozini oshirish yo'llari (`core_staff_save`, `012:107-144`)** — hammasi yopiq, jonli va kod bo'yicha:
- boshqa rol (director/dispatcher/logcompany) yaratish → SD403 (`:112-117`, `allowed = ['driver']`);
- mavjud xodimni tahrirlash (rol, `telegram_id` almashtirish, faolsiz xodimni o'zgartirish) → SD403 (`:109-111`, `p_id IS NOT NULL`);
- qayta faollashtirish (`core_staff_set_active`) → SD403 (010 `:216`, o'zgarmagan);
- boshqa korxona — `p_company` dispetcher uchun e'tiborsiz (`core_scope` → `sd_company`);
- mavjud `telegram_id` bilan yaratish → SD409 (`:126`), boshqa birovning akkauntini egallash mumkin emas;
- `is_pending: 'false'`, `is_approved: true` kabi qo'shimcha maydonlar router `pick` da tashlanadi (`router.js:44`, `:58`) va
  funksiya darajasida ham o'qilmaydi.

## 2. SEC-R21-01: reysni boshlash/davom ettirish yo'llari

`core_order_status` (`012:291-304`) `loading` va `on_road` da haydovchi `is_pending IS DISTINCT FROM false` va transport
`is_approved IS DISTINCT FROM true` ni `FOR NO KEY UPDATE` bilan qayta tekshiradi; faol reysdagi (`loading`/`on_road`)
haydovchi/transport tasdig'ini bekor qilish → SD409 (`012:63-65`, `:81-83`). Test `:226-277`. **Core yo'lida yopildi.**

| Yo'l | Reysni boshlash/davom ettirishda tasdiq tekshiruvi | Izoh |
|------|----------------------------------------------------|------|
| `POST /api/v1/core/orders/:id/status` → `core_order_status` | ✅ haydovchi + transport (`loading`, `on_road`) | Ko'rib chiqilgan o'zgarish |
| `POST /api/v1/core/orders/:id/assign` → `core_order_assign` | ✅ (011 + `FOR SHARE`) | — |
| Legacy `PATCH /api/orders/:id/status` (`orders.js:77-99`), `POST /api/orders` (`:58-73`, `ORDER_FIELDS:9-11`) | ❌ istalgan holat, istalgan `driver_id`/`vehicle_id`, tenant tekshiruvisiz | SEC-R21-03 → TASK-019 (SEC-R28-05) |
| Legacy `PATCH /api/drivers/:id/status` (`drivers.js:158-175`) | — buyurtmani boshlamaydi, faqat `drivers.status` (`on_trip` ham) | TASK-019 |
| SD: `sd_assign_linehaul`/`sd_create_delivery_run` → `sd_check_vehicle` (`004:220-240`) | transport ✅ (`:231`), haydovchi ❌ | Muzlatilgan (D-010); SEC-R28-02 |
| SD: `sd_dispatch_shipment`, `sd_depart_shipment`, `sd_run_depart`, `sd_set_status` (`004:708-760`, `:992`, `:1084`) | ❌ qayta tekshiruv yo'q | Muzlatilgan; SEC-R28-02 |
| MP: `mp_supplier_assign` (`009:412-425`) — darhol `out_for_delivery` | transport ✅ (`:418`), haydovchi ❌ (`:419` faqat NULL emas) | Muzlatilgan; SEC-R28-02 |
| MP haydovchi: `drv_order_arrive`, `drv_order_handover` (`009:642-668`) | ❌ | Muzlatilgan |
| Driver bot (`bots/driver-bot/src/index.js`) | — faqat `/api/drivers/sos` chaqiradi; holat yozmaydi | — |
| Driver mini app | `/api/v1/driver/*` (SD/MP vazifalari), core buyurtma holati core API orqali | — |
| `/api/trips` (`trips.js`) | — faqat o'qish | — |

Tasdiqni bekor qilish guard'i (`012:63`, `:81`) faqat core `orders` ni hisoblaydi — SD reysi/MP yetkazishdagi transport yoki
haydovchining tasdig'ini bekor qilish 409 bermaydi (SEC-R28-02).

## 3. SEC-R21-02: qulflar va deadlock (Postgres 16, jonli)

| Funksiya | Qulf tartibi |
|----------|--------------|
| `core_order_assign` | haydovchi `FOR SHARE` → transport `FOR SHARE` → `UPDATE orders` (`012:249-264`) |
| `core_order_status` `loading`/`on_road` | haydovchi `FOR NO KEY UPDATE` → transport `FOR NO KEY UPDATE` → `UPDATE orders` (`:291-311`) |
| `core_order_status` `delivered`/`cancelled` (faol reysdan) | `UPDATE orders` → `UPDATE vehicles` → `UPDATE drivers` (`:311-321`) — **transport → haydovchi** |
| `core_driver_approve` / `core_vehicle_approve` | bitta qator `FOR NO KEY UPDATE`, keyin `orders` ni faqat o'qish |
| `core_vehicle_save` (`driver_id` bilan) | haydovchi `FOR SHARE` → `UPDATE vehicles` (`:195-229`) |

- **Tasdiq ↔ biriktirish/boshlash poygasi yopildi:** repo testi (`task028:293-331`) Postgres'da ishladi va o'tdi (biriktirish
  bekor qilish commit'ini kutadi → SD409; teskari: bekor qilish `loading` commit'ini kutadi → SD409). READ COMMITTED da qulf
  kutgandan keyin `orders` bo'yicha `EXISTS` yangi snapshot bilan bajariladi — to'g'ri. Qo'shimcha foyda: bir haydovchi uchun
  ikki buyurtmani bir vaqtda `loading` qilish endi haydovchi qatorida ketma-ketlashadi.
- FK tekshiruvlari (`FOR KEY SHARE`) `FOR SHARE`/`FOR NO KEY UPDATE` bilan to'qnashmaydi; qulfni kuchaytirish (share → update)
  holati yo'q.
- **Deadlock topildi (SEC-R28-01):** `delivered`/`cancelled` transport → haydovchi tartibida yozadi, `loading`/`assign` esa
  haydovchi → transport tartibida qulflaydi. Stress-sinov (bir haydovchi+transport, A `on_road` → `delivered|cancelled`,
  bir vaqtda B `loading` va C `assign`), 200 iteratsiya: **012 bilan `40P01` × 17** (A-end 8, B-loading 8, C-assign 1);
  xuddi shu sinov **012 dan oldin (001–011) — 0**. Ma'lumot buzilmaydi (yakuniy holat `available`/`online`), lekin
  foydalanuvchi 500 "Server xatoligi" oladi.
- `service_role` (Supabase'dagidek jadval GRANT'lari bilan) ostida `FOR SHARE`/`FOR NO KEY UPDATE` ishlaydi (jonli); SD
  funksiyalari allaqachon `FOR UPDATE` ishlatadi — yangi ruxsat talabi yo'q.

## 4. 010/011 → 012 solishtirish

| Funksiya | Rol | Tenant | Audit | Qaytish JSON | Natija |
|----------|-----|--------|-------|--------------|--------|
| `core_order_assign` (`012:242-267` ↔ `011:19-43`) | bir xil | bir xil (`core_order_of`, `company_id = c`) | bir xil | bir xil | Faqat `FOR SHARE OF dr` / `FOR SHARE` qo'shildi |
| `core_order_status` (`012:272-327` ↔ `010:395-425`) | bir xil | bir xil; driver uchun `core_order_of` egalik tekshiruvi saqlangan | bir xil | bir xil | Qayta tekshiruv qo'shildi; tasdiq 409 endi "band" 409 dan oldin (o'z korxonasi — oshkor emas) |
| `core_staff_save` (`012:93-166` ↔ `010:156-212`) | `dispatcher` qo'shildi (faqat create + `driver`) | bir xil | bir xil + `core.driver.approve` (rahbar) | bir xil (+`driver.is_pending`) | `ON CONFLICT DO UPDATE` → `DO NOTHING` + `UPDATE company_id` — ekvivalent; haydovchi `is_pending` endi `me <> 'director'` |
| `core_vehicle_save` (`012:171-237` ↔ `010:243-290`) | bir xil | bir xil | bir xil + `core.vehicle.approve` (rahbar) | bir xil | `is_approved` endi rolga bog'liq; tasdiqlanmagan haydovchini bog'lash → SD409 (SEC-R21-04) |
| `core_user_json` | — | — | — | + `driver.is_pending` (NULL → true, fail-closed) | `STABLE` saqlangan |
| `sd_approve_vehicle` (`012:333-345` ↔ `004:494-506`) | faqat director | bir xil | bir xil | bir xil | Faqat rol cheklandi |

`pg_proc` jonli (001–011 bazada 012 dan oldin/keyin): imzolar, egasi (`postgres`), `prosecdef=f` (SECURITY DEFINER yo'q),
`proconfig` (search_path) bo'sh — o'zgarmagan, `provolatile` o'zgarmagan, `proacl` bir xil (`{postgres=X, service_role=X}`);
yangi ikki funksiya ham shunday. Overload yo'q (har biri 1 qator).

## 5. Migratsiya xavfsizligi

| Tekshiruv (Postgres 16, `bootstrap` + 001–011 + seed'lar, keyin 012 ikki marta `-1` tranzaksiyada) | Natija |
|------|--------|
| Ma'lumot: `drivers`, `vehicles`, `users`, `orders` md5, `audit_logs` soni | 012 dan oldin = keyin = qayta qo'llashdan keyin (ma'lumot o'zgarmaydi, backfill yo'q) |
| Qayta qo'llash | xatosiz, `pg_proc` natijasi bir xil (idempotent) |
| `localDb.migrate` (PGlite): faqat 012 qo'llanadi, qayta → `[]` | test `task028:333-361`, o'tdi |
| Funksiyalar faqat `CREATE OR REPLACE` + REVOKE/GRANT; DDL jadvallarda yo'q | ✅ — onlayn qo'llash xavfsiz (faqat `pg_proc` qatorlari) |

Jonli Supabase (faqat eslatma, ulanilmadi) — SEC-R28-08.

## 6. Topilmalar

### SEC-R28-01 — Qulf tartibi teskari: `delivered/cancelled` ↔ `loading/assign` deadlock · **O'rta** (regressiya)
- **Dalil:** `012:291-303` va `012:249-255` haydovchi → transport tartibida qulflaydi; `012:319-321` (`delivered`/`cancelled`
  faol reysdan) avval `UPDATE vehicles`, keyin `UPDATE drivers`. Jonli Postgres 16, 200 iteratsiya: 17 ta `40P01`
  (012 dan oldin 0). Tranzaksiya to'liq orqaga qaytadi, ma'lumot buzilmaydi.
- **Ta'sir:** haqiqiy senariy — haydovchi oldingi buyurtmani "yetkazildi" qilayotganda dispetcher shu transport/haydovchi
  bilan keyingi buyurtmani "yuklash" qiladi yoki biriktiradi. Bir tomoni 500 oladi (sabab yashirin), qayta urinish kerak.
  Xavfsizlik chetlab o'tilmaydi — mavjudlik/UX.
- **Tavsiya:** `core_order_status` da faol reysdan chiqishda ham avval `drivers` keyin `vehicles` (masalan `:320` va `:321`
  ni almashtirish yoki o'tish turidan qat'i nazar haydovchi → transport `FOR NO KEY UPDATE` ni boshida olish). Barcha
  core funksiyalarida yagona tartib: (buyurtma →) haydovchi → transport. Postgres testi: parallel `delivered` + `loading` +
  `assign` 100+ iteratsiya, `40P01` = 0. Ixtiyoriy: `rpc.js` da `40P01`/`40001` → 409 "qayta urinib ko'ring".
- **Kim:** backend-engineer → qa. **Muddat:** pilotdan oldin, SEC-R28-04 bilan bitta migratsiyada (013).

### SEC-R28-02 — Bekor qilingan haydovchi transportga bog'langan qoladi; SD/MP uni ishlatadi · **Past**
- **Dalil:** `core_driver_approve(false)` (`012:66`) `vehicles.driver_id` ga tegmaydi. Jonli: D15 bekor qilindi →
  `vehicles(V05).driver_id = D15` qoldi → `sd_check_vehicle(M, V05, 1)` muvaffaqiyatli, `driver_id = D15`. `mp_supplier_assign`
  (`009:419`) ham faqat NULL ni tekshiradi. Bekor qilish guard'i (`012:63`, `:81`) faqat core `orders` ni ko'radi — SD
  reysi/MP yetkazishdagi transport/haydovchi tasdig'ini bekor qilish 409 bermaydi va reys davom etadi.
- **Ta'sir:** SEC-R21-04 faqat bog'lash paytida yopilgan; tasdiq keyin bekor qilinsa, SD/MP da haydovchi ishlashda davom
  etadi. Faqat o'z korxonasi ichida; modullar muzlatilgan (D-010).
- **Tavsiya (asoschi qarori):** (a) `core_driver_approve(false)` transportdan ajratsin (`UPDATE vehicles SET driver_id = NULL`,
  audit `core.vehicle.update` `source: revoke`; `on_trip` bo'lsa 409) — bitta joy, SD/MP ni ham yopadi; yoki (b) bog'langan
  bo'lsa 409 "avval transportdan ajrating". SD/MP muzlatishdan chiqqanda `sd_check_vehicle`/`mp_supplier_assign` ga haydovchi
  tekshiruvi va guard'ga SD/MP faol reyslarini qo'shish.
- **Kim:** backend-engineer, asoschi (variant). **Muddat:** SEC-R28-01 bilan yoki SD/MP muzlatishdan chiqqanda.

### SEC-R28-03 — Tasdiq transport identifikatsiyasiga bog'lanmagan: dispetcher tasdiqlangan transportni "almashtira" oladi · **Past**
- **Dalil:** `012:219-229` — dispetcher/logcompany tasdiqlangan transportning `plate_number`, `type`, `capacity_tons` ini
  o'zgartira oladi, `is_approved=true` qoladi. Jonli: dispetcher V04 ni `99 Z 999 ZZ`, `van`, 40 t ga o'zgartirdi →
  `is_approved = t`.
- **Ta'sir:** D-019 (1) ("dispetcher tasdiqlay olmaydi") mohiyatan chetlab o'tiladi: rahbar tasdiqlamagan boshqa jismoniy
  mashina tasdiqlangan yozuv ostida biriktiriladi. Faqat o'z korxonasi; audit `core.vehicle.update` da iz bor.
- **Tavsiya (asoschi qarori, D-019 bu holatni aytmaydi):** director bo'lmagan foydalanuvchi `plate_number` yoki `type` ni
  o'zgartirsa `is_approved = false` (audit `core.vehicle.revoke` `source: edit`; faol reysda bunday tahrir 409) yoki bu
  maydonlarni faqat director o'zgartirsin.
- **Kim:** project-manager → asoschi; backend-engineer. **Muddat:** pilotdan oldin qaror.

### SEC-R28-04 — Buyurtma qatori qulflanmaydi: `assign` ↔ `loading` TOCTOU (012 dan oldin ham bor) · **Past**
- **Dalil:** `core_order_of` (`010:320-329`) qulfsiz o'qiydi; `core_order_assign` (`012:248`, `:264`) `status = 'pending'` ni
  eski snapshot bilan tekshiradi, `UPDATE orders ... WHERE id = p_id` holatni qayta tekshirmaydi. Jonli (012 va 012 dan
  oldingi bazada bir xil): B `loading` ni ochiq tranzaksiyada ushladi → A `assign(D15, V05)` kutdi → B commit → A **muvaffaqiyatli**:
  buyurtma `loading`, lekin `driver_id/vehicle_id = D15/V05`; D14/V04 `on_trip` da qolib ketdi va `cancelled` dan keyin ham
  `on_trip` (`012:320-321` endi yangi juftlikni yangilaydi).
- **Ta'sir:** faol buyurtmada haydovchi/transport almashadi, eski transport/haydovchi abadiy `on_trip` (vehicle_save
  holatini o'zgartira olmaydi). Yangi juftlik tasdiq tekshiruvidan o'tgan — tasdiq chetlab o'tilmaydi; holat yaxlitligi buziladi.
- **Tavsiya:** mutatsiya qiluvchi core funksiyalarda buyurtma qatorini `FOR UPDATE` bilan birinchi bo'lib qulflash (alohida
  `core_order_lock`; `core_order_of` `STABLE` qoladi) yoki `UPDATE ... WHERE id = p_id AND status = 'pending'` + `NOT FOUND`
  → SD409. Tartib: buyurtma → haydovchi → transport (SEC-R28-01 bilan mos).
- **Kim:** backend-engineer → qa. **Muddat:** SEC-R28-01 bilan.

### SEC-R28-05 — Legacy `/api/drivers`, `/api/vehicles`, `/api/orders` D-019 ga zid · **O'rta** (TASK-019)
- **Dalil:**
  - `backend/src/api/routes/drivers.js:113-130` `PATCH /:id/approve` — `dispatcher`, `logcompany`, `superadmin` tasdiqlaydi,
    audit yo'q (D-019 (1) ga zid).
  - `drivers.js:74-110` `POST /` — dispetcher/logcompany yaratgan haydovchi `is_pending: false` (`:100`), audit yo'q,
    `telegram_id` takrorini tekshirmaydi (D-019 (2) ga zid).
  - `drivers.js:133-155` `PATCH /:id/reject` — dispetcher haydovchi va foydalanuvchini **qattiq o'chiradi**, faol reys
    tekshiruvisiz va auditsiz (amalda "bekor qilish" ning director-only va 409 qoidalarini chetlab o'tadi).
  - `vehicles.js:4-9` (`companyCrud`, `driver_id` maydoni) — tasdiqlanmagan haydovchini transportga bog'laydi (SEC-R21-04 ni
    chetlab o'tadi); `is_approved` maydonlar ro'yxatida yo'q — yaratilgani pending (default `false`), bu D-019 ga mos.
  - `orders.js:9-11, 58-73, 77-99` — SEC-R21-03 (o'zgarmagan). Qo'shimcha: legacy boshqa korxona `vehicle_id` yozsa,
    core `loading` 409 matni (`012:301`) o'sha transport raqamini ko'rsatadi — faqat legacy chetlab o'tishdan keyin.
  - Hammasi `app.js:38-40` da shartsiz ulangan; faqat Supabase rejimida ishlaydi, JWT talab qilinadi, korxona ichida.
- **Ta'sir:** Supabase rejimida D-019 ning (1) va (2) bandlari to'liq chetlab o'tiladi; core'dagi barcha kafolatlar (audit,
  409, director-only) legacy yo'lda yo'q.
- **Tavsiya:** TASK-019 da `/api/drivers`, `/api/vehicles`, `/api/orders` ni uzish yoki bayroq ortiga qo'yish. SEC-R21-05
  endi yopiq (`core_driver_approve` bor) — uzish uchun to'siq yo'q; mini app'lar legacy tasdiqlash chaqiruvlaridan
  `POST /api/v1/core/drivers/:id/approval` ga o'tkazilsin. Uzilguncha: `approve`/`reject` ni `requireRole('director')`,
  `POST /` da `is_pending: true`.
- **Kim:** backend-engineer (TASK-019) → security → qa. **Muddat:** TASK-019, pilotdan oldin.

### SEC-R28-06 — SD `sd_approve_vehicle` da faol reys guard'i va idempotentlik yo'q · **Past**
- **Dalil:** `012:333-345` — director core faol reysdagi transportning tasdig'ini SD yo'li orqali bekor qila oladi
  (test `task028:264-273` buni tasdiqlaydi); har chaqiruv audit yozadi; audit nomlari (`sd.vehicle.unapprove`) core
  (`core.vehicle.revoke`) dan farq qiladi.
- **Ta'sir:** `core_vehicle_approve` dagi 409 qoidasi chetlab o'tiladi; reys `loading` da to'xtab qoladi (`on_road` qayta
  tekshiruvi ushlaydi — xavfsiz tomonga), bekor qilish kerak bo'ladi. Audit ikki xil nomda.
- **Tavsiya:** SD muzlatishdan chiqqanda `sd_approve_vehicle` ichida `core_vehicle_approve` ni chaqirib, javobni
  `sd_vehicle_json` shaklida qaytarish (bitta qoida, bitta audit nomi).
- **Kim:** backend-engineer. **Muddat:** SD muzlatishdan chiqqanda.

### SEC-R28-07 — Dispetcher endi kirish huquqli haydovchi akkauntlarini yaratadi; `telegram_id` mavjudligi oshkor · **Info**
- **Dalil:** `012:107`, `:126` — `telegram_id` global unikal tekshiriladi, SD409 "Bu Telegram ID bilan foydalanuvchi bor"
  boshqa korxonalardagi foydalanuvchilar uchun ham qaytadi (oldin faqat director/superadmin). Yaratilgan foydalanuvchi
  `is_active=true`, `is_verified=true` (010 dagidek).
- **Ta'sir:** dispetcher ixtiyoriy Telegram ID platformada bor-yo'qligini bilishi mumkin; pending haydovchi tizimga kira
  oladi, lekin buyurtma/transportga bog'lanmaydi (faqat `drv_profile` da korxona nomi). Rate limit faqat global 300/daq.
- **Tavsiya:** xodim yaratishga foydalanuvchi bo'yicha rate limit; ixtiyoriy — umumiyroq xato matni. Bloklovchi emas.
- **Kim:** backend-engineer. **Muddat:** TASK-027 kabi tozalash bilan.

### SEC-R28-08 — Deploy eslatmasi (Supabase) · **Info**
- 012 ni funksiyalar egasi (010/011 ni qo'llagan rol, odatda `postgres`) qo'llasin (SEC-R21-06 dagidek). Supabase
  `public` sxemasida yangi funksiyalarga `anon`/`authenticated` uchun default EXECUTE beradi — 012 buni aniq REVOKE qiladi
  (`:363-364`); deploy'dan keyin tekshirish: `has_function_privilege('anon'|'authenticated', 'core_driver_approve(jsonb,uuid,boolean)', 'EXECUTE')`
  va `core_vehicle_approve` uchun `false`.
- 012 backfill qilmaydi: 012 dan oldin dispetcher/logcompany qo'shgan transport va legacy orqali avto-tasdiqlangan
  haydovchilar tasdiqlangan qoladi. Rahbar ro'yxatni ko'rib chiqishi kerakmi — asoschi qarori.
- **Kim:** devops/founder (deploy), project-manager (backfill qarori). **Muddat:** 012 deploy qilinganda.

## 7. Backend savollariga javoblar

**(1) Faol reysda bekor qilish rad etiladi (409) yoki ruxsat + reysni tugatish?** 409 to'g'ri. Avtomatik tugatish buyurtma
holatini yashirincha o'zgartiradi va audit izini chalkashtiradi; 409 `core_staff_set_active` va `core_vehicle_save`
(`on_trip`) qoidalariga mos. Shoshilinch to'xtatish uchun ikki aniq, auditli qadam bor: buyurtmani sabab bilan bekor qilish
(director/dispatcher), so'ng tasdiqni bekor qilish. 409 matniga "avval buyurtmani bekor qiling" qo'shilsa UX yaxshilanadi.
Eslatma: SD yo'li bu qoidani chetlab o'tadi (SEC-R28-06), SD/MP reyslari guard'da hisobga olinmaydi (SEC-R28-02).

**(2) Superadmin qo'shgan haydovchi pending (superadmin tasdiqlay olmaydi)?** Ha, to'g'ri (D-003: korxona o'z xodimini
o'zi tasdiqlaydi; superadmin korxonaning operatsion zanjirida emas). Operatsion shart: korxonada director bo'lsin —
superadmin avval director yaratadi. Superadmin hali ham mavjud haydovchining `telegram_id` sini tasdiqni saqlagan holda
o'zgartira oladi — superadmin ishonchli rol, Info.

**(3) Logcompany qo'shgan transport pending?** Ha, to'g'ri — logcompany director emas; D-019 bo'yicha faqat rahbar
qo'shgani darhol tasdiqlangan.

**(4) Dispetcher faqat haydovchi yarata oladi (tahrirlay olmaydi)?** Ha, xavfsizlik nuqtai nazaridan to'g'ri va zarur:
tahrirlash ruxsati `telegram_id` almashtirish (akkauntni boshqa odamga o'tkazish), rolni o'zgartirish va faolsiz
foydalanuvchini qayta ishlatish yo'llarini ochardi. Jonli va testda tekshirildi (§1). Qolgan kichik xavf — SEC-R28-07.

## 8. Legacy yo'llar (vazifa 7)

`PATCH /api/drivers/:id/approve` va `POST /api/drivers` avto-tasdig'i D-019 ga to'g'ridan-to'g'ri zid — **O'rta**
(Supabase rejimi, korxona ichida, auditsiz). `PATCH /api/drivers/:id/reject` (qattiq o'chirish) ham shu toifada. Barchasi
TASK-019 doirasiga tegishli (TASK_BOARD: SEC-005/006, SEC-R21-03, SEC-R21-05). TASK-028 dan talab qilinmaydi;
SEC-R21-05 yopilgani tufayli TASK-019 endi bloklanmagan. Batafsil — SEC-R28-05.

## 9. Oldingi topilmalar holati

| ID | Holat |
|----|-------|
| SEC-R21-01 | **Yopildi** (core: `loading`/`on_road` qayta tekshiruv, faol reysda bekor qilish 409) |
| SEC-R21-02 | **Yopildi** (tasdiq ↔ biriktirish/boshlash); yangi qulf tartibi deadlock keltirdi → SEC-R28-01 |
| SEC-R21-03 | Ochiq → TASK-019 (SEC-R28-05) |
| SEC-R21-04 | Bog'lash paytida **yopildi** (`012:198-201`); bekor qilishdan keyingi qoldiq → SEC-R28-02 |
| SEC-R21-05 | **Yopildi** (`core_driver_approve`, director-only, audit) |
| SEC-R21-06 | 012 ga ham tegishli → SEC-R28-08 |

RISK_REGISTER uchun taklif (project-manager): R-021 / biznes qoidasi 3 — "core'da yopildi (TASK-028)"; qoldiq: legacy
(SEC-R28-05 → TASK-019), SD/MP haydovchi tasdig'i (SEC-R28-02), transport tahririda tasdiq (SEC-R28-03, qaror); yangi
operatsion xavf: core holat o'tishlarida deadlock (SEC-R28-01) va buyurtma TOCTOU (SEC-R28-04) — keyingi kichik vazifa.
