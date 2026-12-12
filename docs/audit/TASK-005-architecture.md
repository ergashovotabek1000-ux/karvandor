# TASK-005 — Arxitektura auditi (backend-engineer qismi)

> **Sana:** 2026-12-12 · **Muallif:** backend-engineer agenti · **Branch:** `claude/pm-baseline-etidry` (HEAD `d85f472`)
> **Rejim:** faqat o'qish. Kodga hech qanday o'zgartirish kiritilmagan. Commit/push qilinmagan.
> Xavfsizlik chuqur tahlili (RLS, sirlar, auth qattiqlashtirish) **security-engineer** ga tegishli — bu yerda faqat qisqa qayd
> qilinadi va "security-engineer ga" deb belgilanadi.
> Har bir da'vo `fayl:qator` yoki buyruq natijasi bilan. Tekshirib bo'lmaganlari — "tekshirilmadi".

## 0. Test bazasi (toza klon)

Buyruqlar (scratch klonda, asosiy repo tegilmagan):

```
git clone /home/user/karvandor /tmp/claude-0/s/975877895180/scratchpad/audit005 -b claude/pm-baseline-etidry
  → d85f472 docs: TASK-012 completed with QA evidence; close R-012
npm install            → added 233 packages, audited 238; "4 moderate severity vulnerabilities"; exit 0
npm test -w backend    → # tests 69 · # pass 69 · # fail 0 · # skipped 0 · duration_ms 8112; exit 0
```

69 = 35 ta yuqori darajadagi test + 34 ta subtest. Fayllar bo'yicha (top-level + subtest):

| Test fayli | Soni | Nima qamraydi |
|---|---|---|
| `backend/test/core.e2e.test.js` | 1+8 = 9 | `/api/v1/core` — haqiqiy Postgres (PGlite) funksiyalari, rollar, tenant izolyatsiyasi, buyurtma holat mashinasi, audit |
| `backend/test/core.test.js` | 13 | eski `/api/*` routerlar — **soxta Supabase** (`test/helpers/fakeSupabase.js`), 401/403, kompaniya filtri, mass-assignment, eski Telegram auth |
| `backend/test/distribution.e2e.test.js` | 1+16 = 17 | Smart Distribution (muzlatilgan) |
| `backend/test/marketplace.e2e.test.js` | 1+10 = 11 | Marketplace + `/api/v1/driver` + hududiy reklama (muzlatilgan) |
| `backend/test/roleApps.test.js` | 10 | rol botlari ro'yxati, gateway, yangi Telegram kirishi (`telegramLogin.js`) |
| `backend/test/env.test.js` | 6 | env xavfsiz sozlamalari |
| `backend/test/openapi.test.js` | 2 | `/api/v1` marshrutlari ↔ OpenAPI |
| `backend/test/dbsecurity.test.js` | 1 | funksiya huquqlari, RLS yoqilgani, append-only (4 tekshiruv, `scripts/dbChecks.js`) |

`npm audit` dagi 4 ta moderate zaiflik tafsiloti — tekshirilmadi (security-engineer ga).

---

## A. 6 ta biznes qoidasi (PROJECT_CHARTER.md §4)

| # | Qoida | Holat | Qisqa asos |
|---|---|---|---|
| 1 | Ommaviy yuk birjasi EMAS | **Zid** (faol kod yo'lida) | SRM barcha kompaniyalar e'lonlarini o'qiydi |
| 2 | Kompaniya faqat o'z operatsiyasini boshqaradi | **Qisman** | Yangi `core_*` to'g'ri; eski SRM yo'llari kompaniyani tekshirmaydi |
| 3 | Haydovchi va transport tasdiqlangan va kompaniyaga bog'langan | **Qisman** | Tayinlashda tasdiq tekshirilmaydi; `company_id` NULL bo'lishi mumkin |
| 4 | Faqat vakolatli kompaniya o'zinikini tasdiqlaydi | **Qisman** | Tasdiq kompaniya bo'yicha cheklangan, lekin core'da alohida tasdiq oqimi yo'q, haydovchi tasdiqdan keyin sig'imni o'zgartira oladi |
| 5 | To'g'ridan-to'g'ri taqsimot | **Qisman** | Nuqta→nuqta buyurtma bor; "ishlab chiqaruvchi → manzil" modeli yo'q, SD cross-dock talab qiladi |
| 6 | Masshtablanadigan, xavfsiz, tejamkor | **Aniqlanmagan** | O'lchanadigan mezon yo'q; bir nechta masshtab xavfi bor |

Natija: **Mos 0 · Zid 1 · Qisman 4 · Aniqlanmagan 1.**

### A.1 — Ommaviy birja emas → Zid
- `backend/src/services/smartMatch.js:88-93` — `freight_listings` dan `from_city/to_city/status='open'` bo'yicha **`company_id` filtrisiz** o'qiydi (R-015).
- `smartMatch.js:116-130` — topilgan boshqa kompaniya e'lonlari (`id`, `cargo_name`, `price`) shu kompaniyaning `notifications.data` iga yoziladi → boshqa kompaniya ma'lumoti oshkor bo'ladi.
- `smartMatch.js:156-159` — `assignReturnLoad` istalgan kompaniyaning e'lonini `matched` qiladi (`.eq('id', listingId)` dan boshqa filtr yo'q).
- `supabase/migrations/001_initial_schema.sql:205-233` — `freight_listings` "Yuk birjasi e'lonlari" (D-007 bilan saqlangan).
- `apps/admin-miniapp/index.html:1053` — dispetcher menyusida "Yuk birjasi"; `bots/cargo-bot/src/index.js:11-24` va `backend/src/api/routes/webhook.js:109-128` — tashqi yuk beruvchiga "Yuk e'lon qilish".
- `apps/cargo-miniapp/index.html:691-700` — to'g'ridan-to'g'ri Supabase REST (R-001) — security-engineer ga.
- Ijobiy: eski `/api/listings` endi kompaniya bo'yicha cheklangan (`backend/src/api/routes/listings.js:1-10` → `companyCrud.js:22,27-30`).

### A.2 — Kompaniya faqat o'zinikini → Qisman
Mos qismlar:
- `supabase/migrations/004_smart_distribution_functions.sql:25-30` (`sd_company`) va `010_core_functions.sql:34-42` (`core_scope`) — kompaniya faqat `p_ctx` dan (JWT), `backend/src/lib/http.js:13-14` "p_ctx faqat JWT'dan".
- Testlar: `backend/test/core.e2e.test.js` — boshqa kompaniya dispetcheri buyurtmani ko'rmaydi (404) va boshqa kompaniya haydovchisini biriktira olmaydi (404).
- Eski CRUD: `backend/src/lib/tenant.js:20-23` (`scoped`), `companyCrud.js:22`.

Zid/bo'shliq qismlar:
- `backend/src/api/routes/smartMatch.js:8-16` — `start-trip` `req.body.driverId` ni kompaniyaga tegishliligini tekshirmaydi; `smartMatch.js:14-48` trip yaratadi va `drivers` ni `.eq('id', driverId)` bilan yangilaydi.
- `api/routes/smartMatch.js:18-27` (`assign`) va `:29-40` (`dismiss`) — `driverId`/`listingId` kompaniya filtrisiz. → security-engineer ga.
- `api/routes/orders.js:84-85` — `driver_id`/`vehicle_id` body'dan kompaniya tekshiruvisiz yoziladi.
- DB darajasida RLS faqat `service_role` (`001_initial_schema.sql:290-299`) — security-engineer ga (R-002).
- `companies.is_active` hech qayerda tekshirilmaydi (`lib/tenant.js:14-17`, `sd_company` 004:25-30) — faolsizlantirilgan kompaniya ishlashda davom etadi.

### A.3 — Tasdiqlangan va bog'langan → Qisman
- Mos: `010_core_functions.sql:181-206` — rahbar qo'shgan haydovchi shu kompaniyaga bog'lanadi (`drivers.company_id = c`); `:275-278` transport `company_id = c` bilan yaratiladi.
- Bo'shliq: `core_order_assign` (`010:381-386`) faqat `d.company_id = c AND u.is_active` va `v.company_id = c` ni tekshiradi — **`vehicles.is_approved`, `drivers.is_pending`, `users.is_verified` tekshirilmaydi**. Taqqoslash: SD da `004:231` tasdiqlanmagan transport rad etiladi.
- Eski `/api/vehicles` POST (`api/routes/vehicles.js:4-9`) `is_approved` ni o'rnatmaydi → `003:18` default `false`; bunday transport core orqali bemalol tayinlanadi.
- `001_initial_schema.sql:53` `drivers.company_id` va `:80` `vehicles.company_id` NULL bo'lishi mumkin (NOT NULL yo'q).
- `backend/src/middleware/auth.js:94-111` (eski `telegramAuth`, `src/index.js` rejimida) — noma'lum Telegram foydalanuvchini **avtomatik** `driver`/`dispatcher` roli bilan, kompaniyasiz yaratadi.

### A.4 — Faqat vakolatli kompaniya tasdiqlaydi → Qisman
- Mos: `004:494-511` `sd_approve_vehicle` — `company_id = sd_company(p_ctx)` va audit; `api/routes/drivers.js:113-130` approve `.eq('company_id', req.user.companyId)`.
- Bo'shliq: core'da haydovchi uchun tasdiq bosqichi yo'q — `010:205` darhol `is_pending=false`; transport `010:278` darhol `is_approved=true`. Tasdiq va qo'shish bitta amal; transport tasdiqlash endpointi faqat **muzlatilgan** SD modulida (`modules/distribution/router.js:125-128`).
- `009_driver_marketplace_functions.sql:520-537` — haydovchi tasdiqlangan transportning `capacity_tons`, `volume_m3`, `body_type` ini qayta tasdiqsiz o'zgartiradi (SRM sig'im ma'lumotiga ta'sir qiladi).
- Eski approve/reject audit yozmaydi (`drivers.js:113-155`); reject foydalanuvchini qattiq o'chiradi (`drivers.js:148-149`).
- Kim "vakolatli" — dispetcher ham tasdiqlay oladi (`004:497`, `drivers.js:113`); rol matritsasi yo'q (TASK-006).

### A.5 — To'g'ridan-to'g'ri taqsimot → Qisman
- Bor: core buyurtma nuqtadan nuqtaga (`010:341-372`, `from_city`→`to_city`), ya'ni bitta mashina bilan to'g'ridan-to'g'ri yetkazish mumkin.
- Yo'q: "ishlab chiqaruvchi → manzil" alohida modeli. SD har bir manzil uchun cross-dock nuqtasini **majburiy** qiladi (`modules/distribution/router.js:131-139`, `crossdock_location_id: uuid(...)`). "Dilersiz yetkazish" boshqa branchda (`focused-lovelace`, birlashtirilmagan — DECISION_LOG ochiq savol). Faza 2 (M2.2) ga tegishli, MVP uchun bloklovchi emas.

### A.6 — Masshtab, xavfsizlik, tejamkorlik → Aniqlanmagan
O'lchanadigan mezon yo'q. Kuzatilgan xavflar:
- Rasm bazada data URL sifatida, 700 KB gacha (`008_driver_marketplace_schema.sql:26-33`).
- `drv_positions` har 30 soniyada yoziladi (`008:35`), saqlash muddati/tozalash yo'q (`008:36-45`, `009:559-571`).
- `core_orders_list` sahifalashsiz `LIMIT 500` (`010:304-318`, `:317`).
- Har daqiqada ikki cron (`backend/src/index.js:17-24`); `checkSmartTimers` har daqiqada join bilan barcha timerlarni o'qiydi (`smartMatch.js:62-67`).
- Ikki xil ishga tushirish rejimi (E.1 ga qarang) — operatsion murakkablik.
- Ijobiy: biznes qoidalari Postgres funksiyalarida, idempotentlik kalitlari (`010:21,345-348`), append-only tarix (`002_audit_logs.sql:25-36`), env tekshiruvlari (`backend/src/lib/env.js:26-57`).

---

## B. MVP yadrosiga moslik (D-009, ROADMAP M1.1–M1.9)

Umumiy manzara: backendda **ikki parallel API** bor — eski `/api/*` (Supabase klienti, `backend/src/app.js:35-45`) va yangi `/api/v1/core` (Postgres funksiyalari, `app.js:49`, `010_core_functions.sql`). MVP yadrosi uchun to'g'ri asos — **`/api/v1/core`**, lekin unga **hech qanday UI ulanmagan** (`grep "v1/core" apps/` — natija yo'q).

| Milestone | Bor | Yo'q | Hajm |
|---|---|---|---|
| **M1.1 Tenant izolyatsiyasi** | `sd_company`/`core_scope` (004:25, 010:34); `requireCompany` (tenant.js:14); testlar core.e2e (boshqa kompaniya → 404), distribution #14, core.test (eski) | DB RLS faqat service_role (001:290-299) — security-engineer ga; eski `/api/smart-match` filtrsiz (A.2); eski routerlar uchun haqiqiy PG testi yo'q (faqat soxta Supabase) | **S** — eski yo'llarni yopish/ko'chirish bilan birga hal bo'ladi |
| **M1.2 Rollar** | `users.role` CHECK (001:34, 008:14-16); `core_require` (010:26-31); `requireRole` (auth.js:157-164); rahbar rahbar yarata olmaydi (010:170-176) | Rol matritsasi yo'q; `logcompany` noaniq (R-006): `core_vehicle_save` da bor (010:253), `core_order_create` da yo'q (010:344); superadmin `core_vehicles_list` da bor, `core_vehicle_save` da yo'q | **S** — matritsa (TASK-006) + `core_require` ro'yxatlarini moslash |
| **M1.3 Haydovchi va transport reyestri + tasdiq** | Core: xodim/haydovchi qo'shish (010:156-212), faolsizlantirish (010:214-232), transport CRUD (010:243-300), audit (`write_audit`); hujjatlar jadvali (001:101-120) va eski `/api/documents` | Alohida tasdiq oqimi (pending → approved/rejected, kim/qachon) core'da yo'q; tayinlashda tasdiq tekshiruvi yo'q (010:381-386); `documents` da `company_id` yo'q va core'da hujjat API yo'q; haydovchi sig'imni tasdiqsiz o'zgartiradi (009:520-537) | **M** — 2-3 ta yangi `core_*` funksiya + migratsiya + testlar |
| **M1.4 Buyurtma hayot tsikli** | `core_order_status` holat mashinasi pending→loading→on_road→delivered, bekor qilish sababi bilan (010:395-435); idempotent yaratish (010:341-372); haydovchi/transport holati ergashadi (010:421-427); tarix audit orqali (010:331-339); test core.e2e "buyurtma holatlari" | Qatorni qulflash yo'q (`core_order_of` 010:320-329 da `FOR UPDATE` yo'q) → parallel o'tishlarda poyga; haqiqiy vaqtlar (yuklandi/yetkazildi) yozilmaydi; qayta tayinlash/ajratish yo'q; `trips` jadvali core oqimiga bog'lanmagan; **eski `PATCH /api/orders/:id/status` istalgan holatdan istalganga o'tkazadi** (orders.js:77-96) va `pickup_date` ni (rejadagi sana) ustidan yozadi (orders.js:86-87) | **S–M** — lock + vaqt ustunlari + eski yo'lni yopish |
| **M1.5 Dispetcher ish joyi** | Backend: buyurtmalar ro'yxati/tayinlash/holat (core router.js:287-304), xodimlar ro'yxatida haydovchining oxirgi joylashuvi (010:62, `drv_last_position` 009:101) | UI: `apps/admin-miniapp/index.html` dispetcher sahifalari **qotirilgan demo massivlar** (`DRIVERS` :972, `ORDERS` :981, `FREIGHT` :987), API ga ulanmagan; `roleApps.js:29-34` dispetcher ilovasi `ready:false`; reys kuzatish (xarita) real ma'lumotga ulanmagan | **L** — frontend deyarli noldan (backend tayyor) |
| **M1.6 Haydovchi Mini App** | `apps/driver-miniapp/index.html` (429 qator) real API bilan: `/api/v1/driver/me`, `/tasks`, `/position`, transport suratlari; `roleApps.js:41-46` `ready:true` | `drv_tasks` (009:578-592) faqat SD reyslari va do'kon buyurtmalarini qaytaradi — **core buyurtmalari (`orders`) ko'rinmaydi**; Mini App'da core buyurtma holatini (on_road/delivered) o'zgartirish UI yo'q (API bor: 010:406-407); topshirish tasdig'i (imzo/foto/kod) core buyurtma uchun yo'q | **M** — `drv_tasks` ga core buyurtmalar + 2 ta ekran + POD |
| **M1.7 Rahbar dashboardi** | `sd_dashboard` (005) — faqat SD; `core_companies_admin` (010:107-116) — faqat superadmin uchun hisoblagichlar | Kompaniya darajasidagi core dashboard funksiyasi yo'q (reyslar, mashinalar, haydovchilar holati); UI rahbar sahifasi demo ma'lumot (index.html:1023-1031, :1444 `renderContent`); `roleApps.js:23-28` `ready:false` | **M** — 1 ta `core_dashboard` funksiyasi + UI |
| **M1.8 Muzlatilgan modullar yopiq** | Hech narsa (D bo'limiga qarang) | Kompaniya/env darajasida modul bayrog'i yo'q | **M** (D bo'limi) |
| **M1.9 SRM** | Eski `smartMatch.js` (taymer 90%), `trips.estimated_hours`, `drv_positions`, `vehicles.capacity_tons/volume_m3/body_type` | Deyarli hammasi — C bo'limiga qarang | **L** |

"Kompaniya hisobi": kompaniyani faqat superadmin yaratadi (`010:118-144`, `core_require ... superadmin`); o'zi ro'yxatdan o'tish Faza 3 (M3.4) — MVP uchun yetarli.

---

## C. Smart Return Matching tayyorligi (D-012, D-013, D-014)

D-014 talabi: dispetcherga **qaysi mashina, qayerda, qachon bo'shaydi, qaysi yo'nalishga, qancha va qanday yuk sig'adi** ni ko'rsatish; moslash faqat o'z buyurtmalari va kelishilgan hamkorlar bilan.

### C.1 Mavjud ma'lumot

| Kerakli ma'lumot | Bor manba | Holat |
|---|---|---|
| Qaysi mashina | `orders.vehicle_id`, `orders.driver_id` (001:129-130), `core_order_assign` (010:374-393) | **Bor** |
| Qayerda bo'shaydi | `orders.to_city`, `to_address` — erkin matn (001:137-140); `drv_positions` lat/lng (008:36-45), `drv_last_position` (009:101) | **Qisman** — shahar normallashtirilmagan (lug'at yo'q; `mp_regions` 008:61 faqat marketplace uchun), manzil koordinatasi yo'q |
| Qachon bo'shaydi | `orders.delivery_date` — ixtiyoriy reja sanasi (001:155, 010:352-353); `trips.estimated_hours` (001:183) | **Yetarli emas** — core oqimi `trips` yaratmaydi (faqat eski `smartMatch.startTrip`, `smartMatch.js:14-34`), ETA/masofa hisobi yo'q; haqiqiy yuklash/yetkazish vaqti faqat `audit_logs` da (010:431-433) |
| Yo'nalish | `orders.from_city` (qaytish = teskari yo'nalish, `smartMatch.js:91-92` evristikasi) | **Qisman** — kompaniya/mashina "uy bazasi" ustuni yo'q (`companies` 001:12-23, `vehicles` 001:78-92) |
| Bo'sh sig'im | `vehicles.capacity_tons` (001:86), `volume_m3` (008:18); `orders.cargo_weight` (001:134) | **Qisman** — buyurtmada hajm yo'q; qisman yuklash modellashtirilmagan; haydovchi sig'imni tasdiqsiz o'zgartiradi (009:520-537) |
| Kuzov turi | `vehicles.type` CHECK (fura, yuk, termo, tir, van, container) (001:83-84); `vehicles.body_type` erkin matn (008:19); `orders.car_type_needed` erkin matn (001:136) | **Qisman** — ikki ustma-ust maydon, buyurtma talabi transport turiga validatsiya qilinmaydi (`010:363` faqat matn uzunligi) |
| Hamkorlar | `sd_partners` (003:21-32), `sd_is_partner` (004:68-71), `sd_set_partner` (004:472-492) | **Qisman** — muzlatilgan SD modulida; bir tomonlama (ishlab chiqaruvchi → tashuvchi); tashuvchi↔tashuvchi kelishuvi va qaysi ma'lumot ulashilishi (faqat "qaytish ehtiyoji") modellashtirilmagan |
| Natija o'lchovi (bo'sh qaytish ulushi) | — | **Yo'q** (R-008) |

### C.2 Mavjud SRM kodi — nima o'zgarishi kerak
`backend/src/services/smartMatch.js` va `backend/src/api/routes/smartMatch.js` **qayta yozilishi** kerak (tuzatish emas):
1. `smartMatch.js:88-93` — barcha kompaniyalar `freight_listings` dan qidirish (R-015, D-002/D-014 ga zid) → o'z `orders` (status `pending`, teskari yo'nalish, sig'im/kuzov mos) + kelishilgan hamkorlarning ulashilgan ehtiyojlari.
2. `smartMatch.js:116-130` — boshqa kompaniya e'lonlari narxi bilan notification'ga yoziladi → olib tashlash.
3. `smartMatch.js:147-185` `assignReturnLoad` — `freight_listings` ni yangilaydi; core'da qaytish buyurtmasini `core_order_assign` orqali tayinlash kerak.
4. `smartMatch.js:14-52` `startTrip` — `estimatedHours` body'dan, kompaniya tekshiruvisiz; core buyurtmaning `loading`/`on_road` o'tishiga bog'lanishi kerak.
5. Uslub: biznes qoidasi Express/JS da va Supabase klienti orqali — loyiha qoidasiga zid ("qoidalar Postgres funksiyalarida", `.claude/agents/backend-engineer.md`). Yangi `srm_*` funksiyalari `p_ctx` bilan.
6. **Cron faqat `backend/src/index.js:17-18` da**; Docker/`npm start` yo'li (`backend/scripts/start.js`, `Dockerfile` CMD) uni ishga tushirmaydi (start.js:124-126 da faqat SD cron) → hozirgi SRM Docker rejimida umuman ishlamaydi. Bundan tashqari start.js rejimida eski Supabase routerlar soxta URL ga ulanadi (start.js:70-72).
7. Testlar: `smartMatch` uchun **0 ta test** (`grep -l "smart-match\|smartMatch" backend/test/*.js` — faqat 401 ro'yxatida emas, umuman yo'q).

**Hajm: L.** Kerak: (a) migratsiya — buyurtmaga reja/haqiqiy vaqtlar, kuzov talabi enum, shahar lug'ati yoki normallashtirish, "qaytish ehtiyoji" ko'rinishi; (b) `srm_return_needs(p_ctx)` va `srm_suggestions(p_ctx, vehicle)` funksiyalari; (c) hamkor kelishuvi modeli (asoschi qarori kerak: SD `sd_partners` ni qayta ishlatish yoki yangi jadval); (d) boshqa kompaniya ko'rmasligi testi; (e) o'lchov.

---

## D. Muzlatilgan modullar (D-010) — qayerga ulangan va qanday yopish mumkin

### D.1 Ulanish nuqtalari
| Modul | Backend | Fon jarayon | UI / bot |
|---|---|---|---|
| Smart Distribution + cross-docking | `app.js:46` `/api/v1/distribution`; `modules/distribution/router.js` (34 marshrut) | `src/index.js:20-24`, `scripts/start.js:124-126` (`sd_flag_crossdock_delays`) | Admin NAV `apps/admin-miniapp/index.html:1032,1049` (distribution), `:1068,1081` (sdtasks); `admin-miniapp/distribution.js:1131-1135`; haydovchi `driver-miniapp/index.html:146-182,254,276` (SD reyslari) |
| Do'kon katalogi / shop-miniapp | `app.js:47` `/api/v1/marketplace` (`modules/marketplace/router.js:22-110`, ochiq `/register` :30) | — | `scripts/start.js:120` `/dokon`; `apps/index.html:24`; `roleApps.js:47-54` `shop` (`ready:true, register:true`); haydovchi `driver-miniapp/index.html:328,344` (shop-orders) |
| Hududiy reklama | `marketplace/router.js:87,112-130` | — | Admin NAV `index.html:1098`; `admin-miniapp/marketplace.js:16` |
| Haydovchi marketplace'i | `app.js:48` `/api/v1/driver` (`router.js:256-261` shop-orders), `drv_tasks` 009:578-592 | — | `driver-miniapp/index.html` |
| Ishlab chiqaruvchi paneli | `companies.company_type` (003:14-15); marketplace `/supplier/*` (`marketplace/router.js:92-108`); SD menejer = ishlab chiqaruvchi | — | Admin NAV director "Smart Distribution"/"Marketplace" (index.html:1032-1033) |
| (D-007) Yuk birjasi / cargo | `app.js:42` `/api/listings`, `app.js:45` `/api/smart-match`, `webhook.js:109-128` | `src/index.js:17-18` | `index.html:1053` "Yuk birjasi"; `bots/cargo-bot/`; `roleApps.js:55-60`; `apps/cargo-miniapp/` |

**Muhim bog'liqlik:** core funksiyalari muzlatilgan modul yordamchilariga tayanadi — `sd_err`, `sd_company`, `sd_user` (004:20-35) va `mp_text` (009:13). Demak 004/009 migratsiyalari va ularning testlari **o'chirilmasligi va o'tib turishi** shart; yopish faqat marshrut/UI/funksiya chaqiruvi darajasida bo'lishi kerak. `openapi.test.js` har bir `/api/v1` marshruti hujjatda bo'lishini talab qiladi — shartli ulashda testni moslash kerak bo'ladi.

### D.2 Yopish variantlari (TASK-013 uchun, amalga oshirilmagan)

**Variant 1 — Server darajasidagi modul ro'yxati (env).** `KARVANDOR_MODULES=core,driver,srm` kabi o'zgaruvchi; `app.js` faqat yoqilgan routerlarni ulaydi, `start.js` `/dokon` ni bermaydi va SD cron'ni ishga tushirmaydi, `/config.js` orqali UI ga ro'yxat beriladi, admin NAV va haydovchi ilovasi shunga qarab filtrlaydi, `roleApps` da `shop`/`cargo` o'chiriladi.
- Afzallik: oddiy, migratsiyasiz, API ham haqiqatan yopiladi (faqat UI emas). Muzlatilgan testlar modulni majburan yoqib ishlayveradi.
- Kamchilik: butun server uchun bitta sozlama — kompaniyaga qarab farqlab bo'lmaydi (masalan, SD demo mijozi uchun yoqish).
- Hajm: **S**.

**Variant 2 — Kompaniya darajasidagi bayroqlar (DB).** `companies.modules TEXT[]` (yoki `company_modules` jadvali), default `{core,srm}`; Postgres yordamchisi `core_require_module(p_ctx,'distribution')` `sd_*`/`mp_*` kirish funksiyalariga qo'shiladi yoki Express middleware `requireModule()` routerlarga; `core_me` modullar ro'yxatini qaytaradi, UI NAV shundan quriladi.
- Afzallik: aniq D-010 talabi ("yangi kompaniyada yopiq"), kompaniya bo'yicha qaytariladigan, qoida DB da (loyiha uslubi), superadmin yoqishi audit bilan.
- Kamchilik: migratsiya + ko'p funksiyaga tegish (yoki faqat router darajasida — unda DB himoyasi yo'q); marketplace `shop_owner` foydalanuvchilarida `company_id` yo'q (`marketplace/router.js:40` `companyId: null`) — ular uchun alohida qoida kerak.
- Hajm: **M**.

**Variant 3 — Gibrid (tavsiya).** Hech bir MVP kompaniyasiga kerak bo'lmagan qismlar (do'kon ilovasi, ochiq `/register`, reklama, cargo bot, `/api/listings`, eski `/api/smart-match`) — Variant 1 bilan server darajasida o'chiriladi; SD/cross-docking va ishlab chiqaruvchi paneli — Variant 2 bilan kompaniya bayrog'i orqali (faqat asoschi yoqadi).
- Afzallik: tez natija (MVP xavfsiz holatga darhol keladi) + kelajakda Faza 2 uchun moslashuvchanlik.
- Kamchilik: ikki mexanizm; hujjatlash kerak.
- Hajm: **M** (S + S/M).

---

## E. Arxitektura salomatligi

### E.1 Ikki ishga tushirish rejimi (eng katta tuzilma muammosi)
- `backend/src/index.js` (`npm start -w backend`): eski `telegramAuth` (auth.js:41-131, noma'lum foydalanuvchini avtomatik yaratadi), Supabase klienti, SRM cron.
- `backend/scripts/start.js` (root `npm start`, **`Dockerfile` CMD**): PGlite/Postgres, `/api/auth/telegram` ni `telegramLoginRoute` bilan almashtiradi (start.js:110, ro'yxatdan o'tmaganga 404, rol-bot mosligi), SRM cron yo'q, va eski Supabase routerlar uchun soxta `SUPABASE_URL=http://localhost:54321` qo'yadi (start.js:70-72: "bu rejimda ular ishlatilmaydi").
- Natija: Docker rejimida eski `/api/*` (orders, drivers, vehicles, documents, notifications, smart-match, listings, users, trips, companies, `auth/me`) **ishlamaydi**, lekin `app.js:35-45` da ulangan va `core.test.js` da (soxta Supabase bilan) "o'tadi". Agar `.env` da haqiqiy `SUPABASE_URL` bo'lsa — eski routerlar Supabase'ga, core esa lokal Postgres'ga yozadi (ikki xil baza). Bu holat tekshirilmadi (jonli muhit yo'q).

### E.2 Ikki parallel API uslubi
| Jihat | Eski `backend/src/api/routes/*` | Yangi `backend/src/modules/*` |
|---|---|---|
| Ma'lumotga kirish | `@supabase/supabase-js` service key (`db/supabase.js:1-19`) | `rpc.call()` → Postgres funksiyasi (`modules/distribution/rpc.js:23-33`, `pgRpc.js`) |
| Biznes qoidasi | Express ichida (masalan `orders.js:77-96`) | Postgres funksiyasida, `p_ctx` bilan |
| Audit | Yo'q | `write_audit` har o'zgarishda |
| Holat o'tishlari | Tekshirilmaydi (`orders.js:80` faqat ro'yxat) | Holat mashinasi (010:400-407, 004:89-100) |
| Xatolar | `res.status(500).json({ error: err.message })` (masalan `drivers.js:37,53,69,...`) — ichki xabar chiqadi (security-engineer ga) | `next(err)` + markaziy handler (`app.js:69-74`) |
| UI iste'molchisi | Hech biri (faqat ishlatilmaydigan `shared/api-client.js`) | admin `distribution.js`, `marketplace.js`, `driver-miniapp`, `shop-miniapp` |

Takror funksionallik: buyurtmalar (`/api/orders` vs `/api/v1/core/orders`), transport (`/api/vehicles` vs `/api/v1/core/vehicles`), xodimlar (`/api/users`,`/api/drivers` vs `/api/v1/core/staff`), kompaniyalar (`/api/companies` vs `/api/v1/core/admin/companies`), Telegram kirish (`middleware/auth.js:41` vs `modules/auth/telegramLogin.js:46`).

### E.3 `p_ctx` uslubining izchilligi
- `ctx()` ikki joyda: `lib/http.js:14` (`companyId || null`) va `modules/distribution/router.js:25` (null-ga keltirmaydi). Yordamchilar (`bad`, `uuid`, `text`, `idemKey`, `h`) `distribution/router.js:17-59` da `lib/http.js` dan nusxa.
- Umumiy RPC qatlami `modules/distribution/rpc.js` da va `DistributionError` deb nomlangan — core/marketplace/driver ham shundan foydalanadi (core `router.js:10`) — muzlatilgan modulga nomli bog'liqlik.
- SQL qatlamida core `sd_*`/`mp_*` yordamchilariga bog'liq (D.1); xato kodlari `SD400/403/404/409` hamma modulga umumiy.
- Rol tekshiruvi: SD `sd_require_manager` (004:37-43), core `core_require` (010:26-31), marketplace `mp_require_superadmin` (009:83) — uch xil, lekin bir xil g'oya.
- Qulflash: SD `sd_lock_*` (`FOR UPDATE`, 004:163-218) ishlatadi; core buyurtma funksiyalari ishlatmaydi (010:320-329) — nomuvofiq.

### E.4 O'lik yoki yarim o'lik kod
- `shared/api-client.js` — hech qayerda import qilinmaydi (`grep -rn "api-client"` faqat o'zini topadi); eski `/api/*` ga murojaat qiladi.
- `middleware/auth.js:170-177` `sameCompany` — ishlatilmaydi.
- `bots/driver-bot/src/index.js:39` — mavjud bo'lmagan `/api/drivers/sos` ga POST (backendda `sos` yo'q).
- Uchta bot mexanizmi: `bots/*` (grammY, workspace'lar, `package.json:5-9`), `backend/src/api/routes/webhook.js` (admin/driver/cargo), `backend/src/bots/gateway.js` (rol botlari, start.js:141-146). Faqat gateway testlangan.
- `apps/admin-miniapp/index.html:972-1001` — core sahifalar demo massivlarda; `apps/cargo-miniapp/` — Supabase'ga to'g'ridan-to'g'ri.
- `prototypes/` — statik prototiplar (ishlatilmaydi deb taxmin; tekshirilmadi).
- Eski `/api/*` routerlar Docker rejimida ishlamaydi (E.1).

### E.5 Test qamrovi (soha bo'yicha)
| Soha | Testlar | Holat |
|---|---|---|
| Core API `/api/v1/core` | core.e2e (9) haqiqiy PG | Yaxshi; poyga (parallel) testlari yo'q |
| Eski `/api/*` | core.test (13), soxta Supabase | Faqat shakl; `drivers` approve/reject/status, `orders` contact-log, `notifications` read, `documents` PATCH — testsiz |
| SRM (`smartMatch.js`, `/api/smart-match`) | **0** | Testsiz |
| `webhook.js` | **0** | Testsiz |
| `bots/*` (grammY) | **0**, `test` skripti yo'q (`bots/driver-bot/package.json`) | Testsiz |
| Gateway, rol ilovalari, yangi kirish | roleApps (10) | Yaxshi |
| Smart Distribution | 17 | Yaxshi (muzlatilgan) |
| Marketplace + `/api/v1/driver` | 11 | Yaxshi (muzlatilgan); core buyurtmalar bilan haydovchi oqimi testsiz |
| Migratsiya xavfsizligi | dbsecurity (1, 4 tekshiruv) | `core_*` jadvallar (`orders`, `vehicles`, ...) ro'yxatda yo'q (`scripts/dbChecks.js:9-10`) |
| Frontend (`apps/*`) | **0** | Testsiz |
| `scripts/start.js` (Docker yo'li) | env.test faqat production'da to'xtashini tekshiradi | Eski routerlar ishlamasligi aniqlanmaydi |

---

## Ziddiyatlar — ustuvorlik bo'yicha

| # | Ziddiyat | Dalil | Tuzatish varianti | Hajm |
|---|---|---|---|---|
| 1 | SRM boshqa kompaniyalar e'lonlarini o'qiydi va ularni notification'ga yozadi (D-002, D-014, qoida 1-2) | `smartMatch.js:88-93,116-130,156-159` | Darhol: `/api/smart-match` va SRM cron'ni o'chirish (D Variant 1); keyin `srm_*` Postgres funksiyalari bilan qayta yozish (TASK-017) | S (o'chirish) / L (qayta yozish) |
| 2 | Eski `/api/smart-match` marshrutlari kompaniya tekshiruvisiz yozadi (start-trip, assign, dismiss) | `api/routes/smartMatch.js:8-40`; `smartMatch.js:45-48` | Marshrutni ulamaslik (#1 bilan birga). security-engineer ga | S |
| 3 | Ikki parallel buyurtma API: eski yo'l holat mashinasi va auditni chetlab o'tadi | `orders.js:77-96` vs `010:395-435` | Eski `/api/orders`, `/api/vehicles`, `/api/drivers`, `/api/users`, `/api/companies` ni o'chirish yoki faqat o'qishga qoldirish; `shared/api-client.js` ni olib tashlash | S–M |
| 4 | Ikki ishga tushirish rejimi; Docker yo'lida eski routerlar soxta Supabase'ga ulangan, SRM cron yo'q | `start.js:70-72,110,124-126`; `index.js:17-24`; `Dockerfile` CMD | Bitta yo'lni rasmiy qilish (`start.js` + Postgres funksiyalari); `index.js` ni unga moslash yoki olib tashlash; asoschi/devops qarori | M |
| 5 | Tayinlashda tasdiq tekshirilmaydi (qoida 3) | `010:381-386`; `vehicles.js:4-9` (is_approved=false bilan yaratadi) | `core_order_assign` ga `v.is_approved AND NOT d.is_pending` qo'shish + test | S |
| 6 | Core'da alohida tasdiq oqimi yo'q; transport tasdig'i faqat muzlatilgan SD'da; haydovchi tasdiqdan keyin sig'imni o'zgartiradi (qoida 4) | `010:205,278`; `distribution/router.js:125-128`; `009:520-537` | `core_driver_approve`, `core_vehicle_approve` (audit, kim/qachon); sig'im o'zgarsa `is_approved=false` yoki faqat dispetcher o'zgartiradi | M |
| 7 | Dispetcher va rahbar UI demo ma'lumotda, core API ga ulanmagan (M1.5, M1.7) | `admin-miniapp/index.html:972-1001,1444`; `roleApps.js:23-34` `ready:false` | Dispetcher va rahbar sahifalarini `/api/v1/core` ga ulash; `core_dashboard` funksiyasi | L (UI) + S (funksiya) |
| 8 | Haydovchi Mini App core buyurtmalarni ko'rmaydi (M1.6) | `009:578-592`; `driver-miniapp/index.html:135` | `drv_tasks` ga `orders` qo'shish yoki alohida `core_driver_orders`; holat va topshirish ekrani | M |
| 9 | Muzlatilgan modullar yangi kompaniyaga ochiq (D-010) | `app.js:42-48`; `index.html:1032-1053,1068,1081,1098`; `roleApps.js:47-60`; `start.js:120` | D.2 Variant 3 (gibrid) — TASK-013 | M |
| 10 | SRM uchun "qachon/qayerda bo'shaydi" ma'lumoti yetarli emas (vaqtlar, shahar normallashtirish, kuzov enum, bo'sh sig'im, hamkor modeli) | C.1 jadvali | TASK-008 spetsifikatsiyasi → migratsiya (vaqt ustunlari, kuzov talabi, shahar lug'ati), hamkor modeli bo'yicha asoschi qarori | M (ma'lumot) |
| 11 | Core buyurtma funksiyalarida qatorni qulflash yo'q (parallel holat o'tishi/tayinlash poygasi) | `010:320-329` (FOR UPDATE yo'q) vs `004:163-218` | `core_order_of(..., p_lock)` bilan `FOR UPDATE`; parallel test | S |
| 12 | Core muzlatilgan modul yordamchilariga bog'liq (`sd_*`, `mp_text`, `DistributionError`) | `010:29,38,173`; core `router.js:10` | Umumiy yordamchilarni `core_err/core_company/core_text` ga ko'chirish (yangi migratsiya, eski nomlar alias), `rpc.js` ni `lib/` ga | S–M |
| 13 | Rol matritsasi noaniq (`logcompany`, superadmin ro'yxatlari nomuvofiq) | `010:253` vs `010:344`; `001:34` | TASK-006 matritsasi, keyin `core_require` ro'yxatlarini moslash | S |
| 14 | O'lik kod va uchta bot mexanizmi | `shared/api-client.js`; `auth.js:170`; `bots/driver-bot/src/index.js:39`; `webhook.js`; `bots/*` | Gateway'ni yagona qilish, `bots/*` va `webhook.js` ni muzlatish/olib tashlash (asoschi tasdig'i bilan) | S |
| 15 | Masshtab xavflari: rasm bazada, joylashuv jadvali cheklanmagan, `LIMIT 500` | `008:26-45`; `010:317` | Joylashuv saqlash muddati (masalan 30 kun) + sahifalash; rasmni obyekt saqlashga (Faza 3) | S–M |
| 16 | `companies.is_active` tekshirilmaydi | `lib/tenant.js:14-17`; `004:25-30` | `sd_company`/`core_scope` da faol kompaniya tekshiruvi (security-engineer bilan) | S |

**Tekshirilmadi:** jonli Supabase loyihasidagi haqiqiy sxema va RLS; `npm audit` tafsilotlari; `prototypes/` va `apps/cargo-miniapp` ning to'liq xatti-harakati; frontendning brauzerda ishlashi; `bots/*` ishga tushishi.
