# TASK BOARD — Karvandor

> **Yangilandi:** 2026-12-12 (birinchi versiya: 2026-12-07)
> Isbot (fayl, diff, test natijasi) bo'lmasa task "Completed" ga o'tmaydi.
> Kod bazasi asosi: `claude/project-thread-etidry` (D-010). Barcha fayl havolalari shu asosga tegishli.

## Completed

| ID | Task | Isbot |
|---|---|---|
| TASK-001 | Project Manager agenti va boshqaruv hujjatlari yaratilishi | `.claude/agents/project-manager.md`, `docs/management/*.md` (`d40a137`) |
| TASK-014 | `claude/pm-baseline-etidry` ni `main` ga birlashtirish (asoschi ruxsati, 2026-12-13) | Fast-forward `1e9af1a..007da5c`, to'qnashuvsiz (main'da yangi commit yo'q edi); merge oldidan testlar 101/101; D-017 |
| TASK-002 | `freight_listings` / `cargo-bot` taqdiri bo'yicha qaror | D-007 |
| TASK-003 | Mahsulot nomini yakunlash | D-011: Karvandor |
| TASK-010 | Asosiy repo, birinchi mijoz va kod bazasi asosini tanlash | D-008, D-009, D-010 |
| TASK-004 | Maxsus agentlar ro'yxatini tasdiqlash va yaratish | D-015; `.claude/agents/{backend,security,qa}-engineer.md` |
| TASK-012 | `pg` bog'liqligini e'lon qilish (toza o'rnatishda testlar o'tadi) | `5edf0c6`: `backend/package.json` `dependencies` ga `pg ^8.23.1` (devDependency emas: server `backend/src/db/localDb.js:34` da ishlatadi, Docker `--omit=dev` bilan o'rnatadi). QA (qa-engineer, 2026-12-12): toza klonda oldin 35/31/4 fail → keyin 69/69/0; production o'rnatishda `pg` bor; 3/3 mezon PASS, ACCEPT |
| TASK-005 | Arxitektura va xavfsizlik auditi (`etidry`, `d85f472`) | `docs/audit/TASK-005-architecture.md` (backend-engineer), `docs/security/TASK-005-security.md` (security-engineer, SEC-001…020). Biznes qoidalari: 0 mos, 1 zid, 4 qisman, 1 aniqlanmagan. Testlar 69/69. Kod o'zgarmagan. PM tekshiruvi: SEC-001 (`backend/scripts/start.js:27`), SEC-002 (`backend/src/api/routes/smartMatch.js:5`), `core_order_assign` da `is_approved` tekshiruvi yo'qligi (`010_core_functions.sql:384`), UI'da `/api/v1/core` ishlatilmasligi tasdiqlandi |
| TASK-018 | Shoshilinch xavfsizlik to'plami: SEC-001 (standart rejim production), SEC-002/003 (legacy SRM router va cron uzildi), SEC-004 (legacy login avtomatik yaratmaydi), SEC-007 (webhook secret majburiy) | Commitlar `23440e3`, `81c1cb8`, `e0d2ba3`, `85a3387` (backend-engineer). QA: 69 → 87 test (+ QA testi `65d45de`, jami 88/88, 0 fail), qora quti tekshiruvi 4/4 PASS, ACCEPT. Security review `docs/security/TASK-018-review.md`: 4 ta topilma yopildi, **shartli tasdiq** — shartlar TASK-022 da |
| TASK-022 | TASK-018 shartlari (D-016): `/webhook` olib tashlandi, `.env.example` rejim qatori izohga, insecure auth uchun `KARVANDOR_MODE=demo` sharti, superadmin bootstrap o'rniga operator skripti, o'lik SRM chaqiruvlari, hakaton test soni | Commitlar `35d3fb5`…`88177a5` (backend). QA: 88 → 92 (+QA testi `0c9cbc1`, 93/93), qora quti 4/4 PASS, ACCEPT. Security `docs/security/TASK-022-review.md`: SEC-R18-01…04 yopildi, shartli tasdiq — shartlar TASK-023, TASK-019/020 da |
| TASK-023 | TASK-022 shartlari: QA-022-01 (PGlite qulfi, skript server ishlaganda rad etadi), SEC-R22-01(a) (production demo seed'li bazada ishga tushmaydi), SEC-R22-02 (`hakaton.md`), SEC-R22-03 (`dev-pg-server`) | Commitlar `f8e741e`…`d3100d6` (backend). QA: 93 → 100 (+QA testi `edd3b6a`, 101/101, 4 marta takrorlanganda beqarorlik yo'q), ACCEPT. Security `docs/security/TASK-023-review.md`: 4 ta shart yopildi, shartli tasdiq — shartlar TASK-024 da |
| TASK-024 | TASK-023 shartlari: SEC-R23-01 (demo rejimi production bazani rad etadi), SEC-R23-02 (atomar qulf), SEC-R23-03 (seed telegram_id oralig'i), SEC-R23-05 (reset qulf oladi, boot-aware) | Backend `eaac036`, `8723395`, `0436472`; QA `ab8e37d`. Testlar 101 → 113/113 (QA 12 marta ishga tushirdi; 1 marta muhitga oid beqarorlik — QA-024-02). QA: ACCEPT, 7/7 mezon. Security `docs/security/TASK-024-review.md`: shartli tasdiq, SEC-R23-01 jonli qayta sinovda yopildi, 75 raund poyga sinovida ikki ega 0 |
| TASK-026 | TASK-024 shartlari: SEC-R24-01/QA-024-01 (create-superadmin demo baza va seed ID oralig'ini rad etadi), SEC-R24-02 (dev-pg-server production bazani rad etadi), SEC-R24-03 (monoton uptime), reset production bayrog'i, QA-024-03 (`.gitignore data-*/`), SEC-R24-04 (hujjat) | Backend `ab3535b`…`a128ba2`; QA `928cc4d`. Testlar 113 → 124/124. QA: ACCEPT (8/8 mezon, haqiqiy Postgres 16 bilan ham). Security `docs/security/TASK-026-review.md`: **tasdiq (shartsiz)**, faqat Info topilmalar |
| TASK-021 | Buyurtmaga biriktirishda transport `is_approved` va haydovchi `is_pending=false` tekshiruvi (biznes qoidasi 3) | Backend `9f0edbd` (migratsiya `011_core_assign_requires_approval.sql`), `e4c6cbc`; QA `1ceda1d`. Testlar 124 → 138/138 (Postgres 16 da ham). QA: ACCEPT (jonli server, haqiqiy imzolangan initData, 48/48). Security `docs/security/TASK-021-review.md`: shartli tasdiq — shartlar TASK-028, TASK-019 va asoschi qarorlarida |
| TASK-028 | D-019 tasdiqlash oqimi + TASK-021 shartlari (migratsiya `012_core_approval_flow.sql`): faqat director tasdiqlaydi/bekor qiladi, dispetcher qo'shgani pending, yo'lga chiqishda tasdiq qayta tekshiriladi (SEC-R21-01 yopildi), `FOR SHARE` qulflari (SEC-R21-02), `core_driver_approve` (SEC-R21-05 yopildi) | Backend `c30ee55`, `2da1ecb`; QA `0af01ff`. Testlar 138 → 156 (PGlite 155 + 1 Postgres-only skip; Postgres 16 da 156/156). QA: ACCEPT (jonli server 47/47 Postgres, 5/5 PGlite). Security `docs/security/TASK-028-review.md`: shartli tasdiq — shartlar TASK-029 va TASK-019 da |
| TASK-011 | Implementatsiya branchlarini solishtirish va testlarini ishga tushirish | 2026-12-12: `etidry` toza o'rnatishda 31/35 (4 fayl `pg` yo'qligi sababli yiqiladi), `pg` qo'shilganda 69/69; `focused-lovelace` 58/58; `c95hc0` `etidry` ning ajdodi (`git merge-base --is-ancestor`) |

## In progress

Yo'q.

## Blocked

| ID | Task | Nima kutilmoqda |
|---|---|---|
| TASK-016 | Boshqa branchlar taqdiri (`focused-lovelace`, `gracious-cori`, `exciting-gates`, `zen-thompson`) | Asoschi qarori; tavsiya: `focused-lovelace` dan dizayn v2 va demo videoni saqlash, qolganini birlashtirmaslik |

## Pending (tasdiqdan keyin boshlanadi)

| ID | Task | Owner agent | Faza |
|---|---|---|---|
| TASK-008 | Smart Return Matching spetsifikatsiyasi (D-012…D-014) — to'liq format pastda | project-manager (product-analyst yo'q) + backend-engineer | 1 |
| TASK-006 | Tenant izolyatsiyasini DB darajasida yakunlash (RLS hali faqat `service_role`) | security-engineer | 1 |
| TASK-007 | Haydovchi/transport tasdiqlash oqimini to'liq loyihalash (`vehicles.is_approved` bor, kim/qachon tasdiqlagani audit orqali tekshirilsin) | backend-engineer | 1 |
| TASK-009 | Sirlar boshqaruvi: `apps/cargo-miniapp/index.html:691-692` dagi Supabase URL va kalit | security-engineer (talab) → backend-engineer | 1 |
| TASK-013 | Muzlatilgan modullarni yangi kompaniyada ko'rinmaydigan qilish (D-010) | backend-engineer (frontend agenti yo'q) | 1 |
| TASK-017 | SRM ni qayta yozish (legacy kod TASK-018 da uzildi), `freight_listings` dan ajratish va kompaniya doirasida cheklash (R-015). Eski tavsif: SRM ni `freight_listings` dan ajratish va kompaniya doirasida cheklash (R-015) | backend-engineer + security-engineer | 1 |
| TASK-019 | Legacy `/api/*` Supabase routerlarini uzish yoki bayroq ortiga qo'yish (SEC-005, SEC-006; audit ziddiyat №3); legacy `src/index.js` va `middleware/auth.js` ni olib tashlash imkoniyati; SEC-R22-04 (SETUP.md qo'lda SQL); SEC-R23-04 (`backend/package.json` `start` hali legacy `src/index.js`); SEC-R21-03 (legacy `/api/orders` tasdiq va tenant tekshiruvisiz driver/vehicle yozadi); SEC-R21-05 — **yopildi** (TASK-028: `core_driver_approve` bor, legacy'ni uzishga to'siq yo'q); **SEC-R28-05 (O'rta)** — legacy `/api/drivers` D-019 ga zid: `PATCH /:id/approve` dispetcher/logcompany'ga ruxsat beradi, `POST /` avto-tasdiqlaydi, `PATCH /:id/reject` auditsiz qattiq o'chiradi; legacy `/api/vehicles` `driver_id` ham chetlab o'tadi | backend-engineer → security → qa | 1 |
| TASK-020 | Yagona ishga tushirish yo'li: `start.js` va `src/index.js` ni birlashtirish (audit ziddiyat №4); legacy `bots/*-bot` paketlari va root `dev`/`start:all` skriptlarini olib tashlash (avval `gateway.js` ularning buyruqlarini qamrab olganini tekshirish) | backend-engineer → qa | 1 |
| TASK-029 | TASK-028 shartlari: **SEC-R28-01 (O'rta, 012 regressiyasi, pilotdan oldin)** — qulf tartibi hamma joyda haydovchi → transport (deadlock 17/200); SEC-R28-04 — buyurtma qatorini `FOR UPDATE` (parallel assign faol reysdagi juftlikni almashtiradi); SEC-R28-02 — tasdig'i bekor qilingan haydovchi transportga bog'langan qoladi (SD/MP), faol reys guard'i SD/MP reyslarini hisobga olsin; SEC-R28-06 — `sd_approve_vehicle` faol reys guard'i va idempotentlik; SEC-R28-03 — D-020(3): dispetcher `plate_number`/`type`/sig'im o'zgartirsa transport pending bo'lsin (audit bilan), rahbar o'zgartirsa tasdiq saqlansin; `hakaton.md` test soni 156 | backend-engineer → security → qa | 1 |
| TASK-027 | Ixtiyoriy Info/Past tozalash (bloklovchi emas): SEC-R26-01 (`demoData.js` so'rovlarida `public.` sxemasi), SEC-R26-02 (uptime tolerans ~5 s; macOS `kern.bootsessionuuid`), SEC-R26-03 (legacy `setup-local-db.js` seed belgisi; dev-pg-server o'z xato matni), SEC-R26-04 (`reset` stdin EOF → exit ≠ 0; test helper Docker image'dan chiqarilsin), QA-026-01 (production reset'dan keyin `npm run demo` maslahati o'rniga `npm start`), QA-026-02 (qulf cheklovini hujjatlash), `hakaton.md` test soni 124 | backend-engineer; TASK-019/020 bilan birga qilish mumkin | 3 (Past) |
| TASK-025 | SEC-R22-01(b): demo seed Telegram ID'larini haqiqiy bo'lmaydigan diapazonga (masalan manfiy) ko'chirish — QA-024-01 ning ildiz yechimi ham shu (frontend, `check-server`, testlar, hujjatlar bilan birga) | backend-engineer (frontend qismi bilan) | 2 (Past) |
| TASK-015 | `karvandorMVP` dagi Master document va kontentni bu repoga havola qilish yoki ko'chirish | Project Manager | 0 |

### TASK-012 (to'liq format)

```
TASK-012: Test bog'liqligini tuzatish
Owner agent: backend-engineer · Tekshiradi: qa-engineer
Objective: Toza `npm install` dan keyin `npm test` hamma testlarni o'tkazsin.
Scope: backend/package.json va lockfile. Boshqa kod o'zgarmaydi. (Bajarilganda `dependencies` ga qo'shildi — production ham ishlatadi.)
Expected output: bitta commit, `pg` e'lon qilingan.
Acceptance criteria:
  - Yangi klonda `npm install && npm test -w backend` → 0 fail
  - Test soni 2026-12-12 dagi natijadan (69) kam emas
  - Boshqa fayl o'zgarmagan
Dependencies: none
Business-rule check: 6 (ishonchli, tekshiriladigan mahsulot)
```

### TASK-013 (to'liq format)

```
TASK-013: MVPdan tashqari modullarni muzlatish
Owner agent: backend-engineer · Review: security-engineer · Tekshiradi: qa-engineer
Objective: Yangi logistika kompaniyasi faqat D-009 MVP yadrosini ko'rsin.
Scope: Smart Distribution, cross-docking, do'kon katalogi (shop-miniapp), hududiy reklama,
  haydovchi marketplace'i, zavod kuzatish paneli. Kod O'CHIRILMAYDI.
Expected output: yondashuv taklifi (feature flag / kompaniya sozlamasi / marshrutni
  ulamaslik) → asoschi tasdig'i → implementatsiya.
Acceptance criteria:
  - Yangi kompaniyada muzlatilgan modullarning menyu, ekran va API marshrutlari yopiq
  - Mavjud testlar o'tadi; yopilganini tekshiradigan test bor
  - Modulni qayta yoqish bitta sozlama bilan bo'ladi
Dependencies: TASK-005 ✅ (variantlar: `docs/audit/TASK-005-architecture.md` D bo'limi — tavsiya gibrid)
Business-rule check: 1, 2, 6
```

### TASK-008 (to'liq format)

```
TASK-008: Smart Return Matching spetsifikatsiyasi
Owner agent: project-manager (spetsifikatsiya) + backend-engineer (texnik qism)
Objective: Qaysi mashina, qayerda, qachon bo'shashini aniq bilib, dispetcherga aniq
  "qaytish ehtiyoji" ni ko'rsatish (yo'nalish, vaqt, sig'im, kuzov) va o'z buyurtmalari hamda
  hamkorlar yuklaridan mos takliflar berish. Tashqi Telegram guruhlarida dispetcher o'zi
  qidiradi — tizim ularga ulanmaydi (D-014).
Scope: faqat spetsifikatsiya (docs/specs/SMART_RETURN_MATCHING.md). Kod yozilmaydi.
Expected output — hujjat quyidagilarni aniqlaydi:
  1. Mashina "bo'sh oynasi": qayerda (tushirish manzili + haydovchining oxirgi joylashuvi,
     mavjud `drv_position_add` / migratsiya 008), qachon (ETA + tushirish vaqti, haydovchi
     holat yangilanishlari bilan yangilanadi), nima sig'adi (sig'im t, hajm m³, kuzov turi).
  2. Yuk talablari: olish joyi va radius, tayyor bo'lish vaqt oralig'i, og'irlik/hajm/kuzov,
     manzilning mashina bazasiga yo'nalishi.
  3. Moslash va saralash qoidasi + "nega shu taklif" izohi (Master document 13.3).
  4. Qidiruv qachon boshlanadi (hozirgi "90% vaqt" o'rniga ETA oynasiga asoslangan) va
     qanchalik tez-tez yangilanadi.
  5. Ko'rinish huquqi: hamkor faqat kelishuv doirasida ko'rinadi; kompaniya ma'lumoti
     tashqariga chiqmaydi (D-002).
  6. Dispetcher ekrani "Qaytish yuki kerak": mashinalar ro'yxati bo'shash vaqti bo'yicha,
     har birida yo'nalish, vaqt oynasi, bo'sh sig'im/hajm, kuzov; tashqarida kelishilgan
     yukni bir bosishda buyurtma sifatida kiritish (asoschi tasdig'i kerak).
  7. O'lchov: bo'sh qaytish ulushi, qabul qilingan takliflar ulushi, taklif aniqligi.
Acceptance criteria:
  - 1-7 bandlarning har biri uchun aniq qoida va kamida bitta misol
  - Har bir ma'lumot maydoni uchun manba (mavjud jadval/ustun yoki "yangi kerak")
  - D-002, D-003, tenant izolyatsiyasi bo'yicha tekshiruv bo'limi
  - Asoschi tasdiqlagan
Dependencies: none
Business-rule check: 1, 2, 3, 6
```

