# RISK REGISTER — Karvandor

> **Sana:** 2026-12-07 · Har bir risk repozitoriyadagi haqiqiy faylga asoslangan
> yoki aniq "tekshirish kerak" deb belgilangan.
> Daraja: Yuqori / O'rta / Past.
>
> **2026-12-12:** R-001…R-010 `main` (`1e9af1a`) asosida yozilgan. Kod bazasi asosi endi
> `etidry` (D-010), shuning uchun ular shu asosda qayta tekshirildi — pastdagi "Qayta tekshiruv" bo'limiga qarang.

| ID | Risk | Dalil | Ta'sir | Daraja | Yumshatish |
|---|---|---|---|---|---|
| R-001 | **Client HTML ichida Supabase URL va publishable kalit qotirib yozilgan** va `/rest/v1` ga to'g'ridan-to'g'ri so'rov yuboriladi | `apps/cargo-miniapp/index.html:691-700` | Agar jadvallarda RLS ochilgan bo'lsa, boshqa kompaniya ma'lumotini o'qish mumkin | Yuqori | Jonli loyihadagi RLS policy'larni tekshirish; miniapp ni backend API orqali ishlashga o'tkazish; kalitni rotatsiya qilish |
| R-002 | **Tenant izolyatsiyasi DB darajasida yo'q** — barcha RLS policy'lar faqat `service_role` uchun | `supabase/migrations/001_initial_schema.sql:290-299` | Bitta xato backend kodi butun tenantlar ma'lumotini oshkor qiladi | Yuqori | `company_id` bo'yicha RLS policy'lar; server tomonda majburiy filtr; integratsiya testlari |
| R-003 | **Transport (vehicles) uchun tasdiqlash maydonlari yo'q** — `verified_by`/`verified_at` faqat `documents` jadvalida | `supabase/migrations/001_initial_schema.sql:78-95` vs `:112-113` | D-003 qaroriga zid: transport tasdiqlanishi shart | Yuqori | `vehicles` ga tasdiqlash holati + audit maydonlari qo'shish |
| R-004 | **Mavjud kodda ommaviy birja elementlari bor** — `freight_listings` ("Yuk birjasi e'lonlari") va `cargo-bot` tashqi yuk beruvchilar uchun | `supabase/migrations/001_initial_schema.sql:205-233`, `bots/cargo-bot/src/index.js:11-25` | D-002 qaroriga zid; yo'nalish aniqlanmasa qayta ishlash qimmat bo'ladi | Yuqori — **asoschi tomonidan qabul qilingan (D-007)** | Hozircha o'zgartirilmaydi. Nazorat: bu komponentlarga yangi funksiya qo'shilmaydi, MVP scope'ga kirmaydi; Faza 1 dan keyin qayta ko'riladi |
| R-005 | **Hech qanday avtomatlashtirilgan test yo'q** (repozitoriyada test fayllari topilmadi) | `backend/`, `bots/` — test papkasi yo'q | Regressiyalar sezilmaydi; "bajarildi" deyishga isbot yo'q | O'rta | MVP yadrosi uchun minimal integratsiya testlari talabi |
| R-006 | **Rol modeli noaniq** — `users.role` da `logcompany` roli dispatcher/director bilan birga turadi | `supabase/migrations/001_initial_schema.sql:34` | Ruxsatlar chalkashishi, xavfsizlik xatosi | O'rta | Rol va ruxsat matritsasini hujjatlashtirish (TASK-006) |
| R-007 | **Yagona ishlab chiqish nuqtasi** — hamma narsa bitta repozitoriya va bitta Railway instance da | `SETUP.md` deploy bo'limi | Ishdan chiqish butun platformani to'xtatadi | O'rta | Monitoring, health check alert, backup siyosati (Faza 3) |
| R-008 | **Smart Match mezoni o'lchanmagan** — timer safar vaqtining 90% ida ishga tushadi, ammo moslashtirish sifati mezoni yo'q | `backend/src/services/smartMatch.js:15-16` | Asosiy farqlovchi imkoniyat natija bermasligi mumkin | O'rta | Muvaffaqiyat mezonlarini spetsifikatsiyalash (TASK-008) |
| R-009 | **Xarajat prognozi juda past** (~$5/oy, free tier) | `SETUP.md` xarajatlar jadvali | Bir nechta mijoz qo'shilganda free tier limitidan oshish va kutilmagan uzilish | Past | Free tier limitlarini va o'sish bosqichini hujjatlashtirish |
| R-010 | **Telegram Mini App ga qattiq bog'liqlik** | `bots/*`, `apps/*` | Telegram siyosati o'zgarsa yoki korporativ mijoz veb panel so'rasa — qayta ishlash | Past | Backend API ni UI dan mustaqil saqlash |

## Yangi risklar (2026-12-12)

| ID | Risk | Dalil | Ta'sir | Daraja | Yumshatish |
|---|---|---|---|---|---|
| R-011 | **Parallel, birlashtirilmagan implementatsiyalar** — bir xil vazifani 3 ta branch turli yo'l bilan qilgan | `etidry` (+16 000 qator), `focused-lovelace` (+7 500), `c95hc0` (`etidry` ichida) | Takroriy ish, konfliktlar, qaysi kod "haqiqiy" ekani noaniq | Yuqori | D-010 bilan bitta asos tanlandi; TASK-016 bilan qolgan branchlar yopiladi; har bir task bitta owner agentga |
| R-012 | **[YOPILDI — TASK-012, `5edf0c6`, QA 69/69]** **Toza o'rnatishda testlar yiqiladi** — `pg` paketi e'lon qilinmagan | `backend/package.json`; 2026-12-12: 31/35 (`Cannot find module 'pg'`), `pg` bilan 69/69 | CI va yangi dasturchi uchun "testlar o'tmaydi" holati, isbot ishonchsiz | O'rta | TASK-012 |
| R-013 | **Yangi foydalanuvchi uchun murakkablik va tarmoq bog'liqligi** — to'liq qiymat 4-5 tomon (zavod, logistika, haydovchi, cross-dock, do'kon) bir vaqtda ulanishini talab qiladi | `design/v2` va `apps/` da 8 ta rol interfeysi; asoschi xavotiri (2026-12-12) | Birinchi mijoz qiymatni ko'rmay ketishi | Yuqori | D-009: MVP faqat logistika kompaniyasi uchun; D-010: qolgan modullar muzlatiladi (TASK-013) |
| R-014 | **Asos kod tez yozilgan va chuqur review qilinmagan** | `etidry`: 24 commit, 2026-12-06…07 | Yashirin sifat va xavfsizlik muammolari | O'rta | TASK-005 (arxitektura auditi) Faza 1 dan oldin |
| R-015 | **SRM ommaviy birja va boshqa kompaniyalar ma'lumotiga tayanadi** — qaytish yuki barcha `freight_listings` dan `company_id` filtrisiz qidiriladi | `backend/src/services/smartMatch.js:88-93`, `:156-158` | D-002 ga zid, tenant ma'lumoti oshkor bo'lishi; D-012 bilan SRM MVPga kirgani uchun endi bevosita Faza 1 xavfi | Yuqori | Manba bo'yicha asoschi qarori → TASK-008 spetsifikatsiya → TASK-017 |
| R-016 | **[YOPILDI — D-014: tizim guruhlarga ulanmaydi]** ~~Tashqi Telegram guruhlari/birjalaridan yuk olish — tuzilmagan matn, takroriy va eskirgan e'lonlar, Telegram va guruh qoidalari (bot guruhni faqat qo'shilganda o'qiy oladi; foydalanuvchi akkaunti orqali kuzatish bloklanish xavfi), shaxsiy ma'lumotlar (telefon raqamlari)~~ | D-013; tashqi manba, hali kod yo'q | Noto'g'ri takliflar dispetcher ishonchini yo'qotadi; akkaunt bloklanishi; huquqiy savollar | Yuqori | Bosqichma-bosqich: avval qo'lda yuborish, keyin ruxsat bilan qo'shilgan guruhlar; ishonch darajasi va dispetcher tasdig'i; huquqiy tekshiruv |

## Qayta tekshiruv — `etidry` asosida (2026-12-12)

| ID | Holat | Dalil |
|---|---|---|
| R-001 | **Ochiq** — URL va publishable kalit hali client HTML da | `apps/cargo-miniapp/index.html:691-692` |
| R-002 | **Qisman yumshatilgan** — server va Postgres funksiyalari darajasida kompaniya tekshiruvi bor (`requireCompany`, `p_ctx`, `test/dbsecurity.test.js`), lekin DB RLS policy'lari hali faqat `service_role` | `backend/src/api/companyCrud.js:22`; `supabase/migrations/001_initial_schema.sql:290-299` |
| R-003 | **Qisman yopilgan** — `vehicles.is_approved` qo'shilgan; tasdiqlovchi va vaqt alohida maydonda emas (audit log orqali tekshirilishi kerak, TASK-007) | `supabase/migrations/003_smart_distribution_schema.sql:18` |
| R-004 | **Ochiq, qabul qilingan (D-007)** — `freight_listings`, `listings` marshruti va `cargo-bot` saqlangan | `backend/src/api/routes/listings.js`, `bots/cargo-bot/` |
| R-005 | **Yopilgan** — testlar bor (R-012 ga qarang) | `backend/test/` |
| R-006 | **Ochiq** — `logcompany` roli hali job rollari bilan bir qatorda | `supabase/migrations/001_initial_schema.sql:35` |
| R-007…R-010 | Qayta tekshirilmagan | — |
| `main` dagi 7 ta buzilgan marshrut (`TABLE = '${route}'`) | **Tuzatilgan** | `backend/src/api/companyCrud.js:3` |

## TASK-005 auditidan keyingi holat (2026-12-12)

Manba: `docs/security/TASK-005-security.md`, `docs/audit/TASK-005-architecture.md`.

| ID | Yangi holat | Daraja | Izoh |
|---|---|---|---|
| R-001 | Ochiq | Yuqori → **O'rta** | Kalit publishable; migratsiyalar anon kirishni to'liq yopadi. Jonli Supabase policy'lari repo'dan farq qilsa kritik — asoschi Dashboard'da ko'rib tekshirishi kerak (SEC-011) |
| R-002 | Qisman yumshatilgan | Yuqori | Anon yopiq, izolyatsiya faqat ilova qatlamida; yangi `p_ctx` qatlami to'g'ri, legacy qatlamda buzilish tasdiqlangan (SEC-002, SEC-005, SEC-006). Ular yopilsa → O'rta |
| R-003 | Qisman yopilgan | O'rta | Transport tasdig'i va auditi bor; legacy haydovchi approve/reject auditsiz, reject o'chiradi (SEC-009); tayinlashda tasdiq tekshirilmaydi (TASK-021) |
| R-006 | Ochiq | O'rta | `logcompany` qatlamlarda turlicha huquqqa ega (SEC-020) |
| R-015 | Tasdiqlandi va kengaydi | Yuqori | Faqat o'qish emas, boshqa kompaniya e'lonini `matched` qiladi va haydovchisi holatini o'zgartiradi (SEC-002, SEC-003). Darhol chora: TASK-018 |

## Yangi risklar (TASK-005)

| ID | Risk | Dalil | Ta'sir | Daraja | Yumshatish |
|---|---|---|---|---|---|
| R-017 | **Standart ishga tushirish rejimi `demo`** — `KARVANDOR_MODE` berilmasa Telegram imzosi tekshirilmaydi, istalgan kishi istalgan rol (superadmin ham) bilan kiradi; `SETUP.md` bo'yicha deploy shu holatga olib keladi | `backend/scripts/start.js:27,36-39`, `.env.example:10`, `docker-compose.yml:31` (SEC-001) | Production'da to'liq ochiq tizim | Yuqori | TASK-018 |
| R-018 | **Ikki parallel API va ikki ishga tushirish yo'li** — legacy `/api/*` (Supabase, auditsiz status o'zgarishi) va `/api/v1/core`; Docker `start.js` ni, SRM cron esa faqat `src/index.js` ni ishlatadi | `backend/scripts/start.js:70-72`, `Dockerfile:16`, `backend/src/api/routes/orders.js:77-96` | Qaysi kod ishlashi noaniq, xavfsizlik bo'shliqlari | Yuqori | TASK-019, TASK-020 |
| R-019 | **MVP UI backendga ulanmagan** — dispetcher va rahbar sahifalari qotirilgan demo ma'lumotda; haydovchi Mini App core buyurtmalarni ko'rmaydi | `apps/admin-miniapp/index.html:972-1001`, `009_driver_marketplace_functions.sql:578-592` | Faza 1 hajmi kutilganidan katta (M1.5 = L) | O'rta | Faza 1 rejasida hisobga olish |

## TASK-018 dan keyingi holat (2026-12-12)

| ID | Yangi holat | Dalil |
|---|---|---|
| R-017 | **Yumshatildi** — standart rejim production; demo faqat `KARVANDOR_MODE=demo` / `--demo` bilan. Qoldiq: SEC-R18-02, SEC-R18-03, SEC-R18-05 (TASK-022, asoschi qarori) | `backend/src/lib/env.js` `resolveMode()`; `docs/security/TASK-018-review.md` |
| R-015 | **Vaqtincha yumshatildi** — legacy SRM router va cron uzildi, kod ishga tushmaydi. Talab TASK-017 (qayta yozish) da ochiq | `backend/src/app.js:45`, `backend/src/index.js:16` |
| R-002 | Qisman yumshatilgan, Yuqori qoladi — SEC-002 yopildi; SEC-005, SEC-006 (legacy routerlar) TASK-019 da | — |

## TASK-022 dan keyingi holat (2026-12-12)

| ID | Risk / holat | Dalil | Daraja | Yumshatish |
|---|---|---|---|---|
| R-017 | Yana yumshatildi — insecure auth endi `KARVANDOR_MODE=demo` ni talab qiladi; `.env.example` standarti production. Qoldiq: SEC-R18-05 (asoschi qarori) | `docs/security/TASK-022-review.md` | O'rta | — |
| R-020 | **Yangi: demo seed foydalanuvchilari production bazasida qoladi** — bitta data papkasi avval demo, keyin production rejimida ishga tushsa, seed superadmin `900000099` haqiqiy imzo bilan superadmin JWT oladi | SEC-R22-01 (scratch'da qayta hosil qilingan) | O'rta | TASK-023; hakaton volume'ini production'da ishlatmaslik |

## TASK-023 dan keyingi holat (2026-12-12)

| ID | Holat | Dalil | Daraja |
|---|---|---|---|
| R-020 | **Bir yo'nalishda yopildi:** production demo seed'li bazada ishga tushmaydi (SEC-R22-01a). **Teskari yo'nalish ochiq (SEC-R23-01):** production bazada `npm run demo` ishga tushirilsa, seed yoziladi va imzosiz initData bilan haqiqiy superadmin JWT olinadi (jonli tasdiqlangan). Qoldiq: seed UUID'lari o'zgartirilgan baza (SEC-R23-03) | `docs/security/TASK-023-review.md` | O'rta → TASK-024 |

## TASK-024 dan keyingi holat (2026-12-13)

| ID | Holat | Dalil | Daraja |
|---|---|---|---|
| R-020 | **SEC-R23-01 yopildi:** demo rejimi production belgisi yoki haqiqiy foydalanuvchisi bor bazani rad etadi (jonli qayta sinov 3-qadamda to'xtaydi). Qoldiq Past: `create-superadmin` demo bazada ishlaydi va seed oralig'idagi ID'ni qabul qiladi (SEC-R24-01 / QA-024-01), `dev-pg-server` tekshiruvsiz (SEC-R24-02). Ataylab SQL bilan belgi buzilishi — Info (SEC-R24-04) | `docs/security/TASK-024-review.md` | Past → TASK-026 |

## TASK-026 dan keyingi holat (2026-12-14)

| ID | Holat | Dalil | Daraja |
|---|---|---|---|
| R-020 | **Yopildi (amalda):** SEC-R23-01 (TASK-024), SEC-R24-01/02/03 (TASK-026) yopildi; demo ↔ production ikki yo'nalishda, create-superadmin, dev-pg-server va reset himoyalangan. Qoldiq faqat Info: ataylab SQL/`search_path` manipulyatsiyasi (SEC-R24-04, SEC-R26-01) | `docs/security/TASK-026-review.md` | Info → TASK-027 (ixtiyoriy) |

## TASK-021 dan keyingi holat (2026-12-14)

| ID | Holat | Dalil | Daraja |
|---|---|---|---|
| R-021 | **Yangi: tasdiqlash oqimi yo'q.** Core haydovchi va transportni darhol tasdiqlangan holda yaratadi (`010:205,278`); dispetcher transportni o'zi tasdiqlay oladi (`sd_approve_vehicle`); haydovchini tasdiqlashning yagona yo'li legacy `PATCH /api/drivers/:id/approve`. Biznes qoidasi 3 ("faqat vakolatli korxona tasdiqlaydi") amalda to'liq bajarilmaydi | `docs/security/TASK-021-review.md` (SEC-R21-04/05); TASK-021 QA kuzatuvi | O'rta → asoschi qarori |
| R-022 | **Yangi: tasdiq bekor qilingandan keyin buyurtma yo'lga chiqadi** (SEC-R21-01, jonli tasdiqlangan) | `010:409-415` | O'rta → TASK-028 |
| R-021 | **Qaror qabul qilindi (D-019)**, amalga oshirish TASK-028 da | D-019 | O'rta → TASK-028 |

## TASK-028 dan keyingi holat (2026-12-15)

| ID | Holat | Dalil | Daraja |
|---|---|---|---|
| R-021 | **Core qatlamida yopildi** (D-019 amalga oshirildi). Qoldiq: legacy `/api/drivers` D-019 ni chetlab o'tadi (SEC-R28-05) | `docs/security/TASK-028-review.md` | O'rta → TASK-019 |
| R-022 | **Core qatlamida yopildi:** yo'lga chiqishda tasdiq qayta tekshiriladi. Qoldiq: SD/MP muzlatilgan modullar (SEC-R28-02/06) | ↑ | Past → TASK-029 |
| R-023 | **Yangi: 012 qulf tartibi deadlock keltiradi** (200 iteratsiyada 17 ta `40P01` → foydalanuvchiga 500) | SEC-R28-01 | O'rta → TASK-029 |

