# TASK-022 — xavfsizlik ko'rigi (security-engineer)

**Ko'rilgan o'zgarish:** `e2566d2..88177a5` (branch `claude/pm-baseline-etidry`)
`35d3fb5` /webhook olib tashlandi · `5684ec3` `.env.example` KARVANDOR_MODE izohda · `81db141` insecure auth/demo vositalari
`KARVANDOR_MODE=demo` talab qiladi · `707f0df` superadmin bootstrap olib tashlandi + `backend/scripts/create-superadmin.js` ·
`f0c8242` o'lik `/api/smart-match` chaqiruvlari · `88177a5` hujjat.
**Asos:** `docs/security/TASK-018-review.md` (SEC-R18-01..05). Asoschi qarori: `/webhook` va legacy superadmin bootstrap olib tashlansin.
**Usul:** `git diff e2566d2..88177a5` ni to'liq o'qidim. Kirish nuqtalarini tekshirdim: `scripts/start.js`, `src/index.js`,
`scripts/dev-pg-server.js`, Dockerfile, docker-compose, npm skriptlari, `bots/*`, `src/bots/gateway.js`. Hamma marshrutlarni
autentifikatsiya bo'yicha ko'rib chiqdim. Scratch klonda (`88177a5`) aniq tekshiruvlar o'tkazdim, keyin klonni o'chirdim.
6 ta tegishli test faylini ishga tushirdim (`webhook`, `auth.legacy`, `createSuperadmin`, `env`, `qa018.start`, `roleApps`):
35/35 o'tdi. To'liq test to'plamini QA ishga tushiradi.

**Verdikt: approve with conditions (shartli tasdiq).** SEC-R18-01..04 yopildi. Bitta yangi **O'rta** topilma bor (SEC-R22-01).
U TASK-022 regressiyasi emas: oldindan bor muammo, lekin superadmin mavzusiga bevosita tegishli. Qolgan topilmalar Past.

---

## 1. Holat jadvali

| ID | Holat | Qisqa asos |
|---|---|---|
| SEC-R18-01 | **Yopildi** | `routes/webhook.js` o'chirilgan, `app.js` da mount yo'q. Ikkala kirish nuqtasi (start.js → `outer.use(app)`, index.js → `app`) bitta `app.js` dan foydalanadi. `/webhook/*` → 404 (scratch demo serverda va testlarda tekshirildi). HTTP orqali Telegram update qabul qiladigan handler qolmagan |
| SEC-R18-02 | **Yopildi** (kod). Hujjatda qoldiq bor → SEC-R22-02 | `.env.example` da `KARVANDOR_MODE` va `NODE_ENV` izohda. `cp .env.example .env` → `npm start` production'da qoladi va JWT yo'qligi sababli to'xtaydi. `npm run demo` ishlaydi. Compose → `${KARVANDOR_MODE:-production}` |
| SEC-R18-03 | **Yopildi**. Past darajali qoldiq: dev-pg-server → SEC-R22-03 | `insecureDevAuthAllowed`/`demoToolsEnabled` = kalit `true` + `NODE_ENV∈{development,test}` + `KARVANDOR_MODE=demo`. Ular ishlatiladigan barcha 3 joy (`middleware/auth.js`, `modules/auth/telegramLogin.js`, `distribution/router.js`) shu funksiyalardan o'tadi |
| SEC-R18-04 | **Yopildi**. Alohida, oldindan bor muammo: SEC-R22-01 | Tarmoq orqali superadmin yaratilmaydi, `SUPERADMIN_TELEGRAM_ID` hech qayerda o'qilmaydi. Operator skripti parametrli, atomar va auditli, takrorni rad etadi, migratsiya qilmaydi |
| SEC-R18-05 | **Ochiq** (asoschi qarorini kutmoqda) | `docs/hakaton.md:4,49` hali jamoat serverida DEMO rejimini tavsiya qiladi |

---

## 2. Tekshiruvlar va dalillar

### 2.1 SEC-R18-01: /webhook
- `git show 35d3fb5`: `backend/src/api/routes/webhook.js` (161 qator) o'chirilgan. `app.js:55-56` da faqat izoh qolgan.
- `grep -rniE "webhook|handleUpdate|webhookCallback|setWebhook"` (node_modules'siz) natijasi: `bots/*/src/index.js` (faqat izohlar
  va `module.exports = bot`, uni hech kim import qilmaydi), `src/bots/gateway.js:7` (izoh: long polling), `app.js` va `start.js`
  (izohlar) va testlar. Express marshruti yoki `handleUpdate` yo'q.
- `src/index.js` ham, `start.js` ham bitta `app.js` dan foydalanadi. `dev-pg-server.js` ham `outer.use(app)` qiladi. Demak `/webhook`
  uch kirish nuqtasining hammasida yo'q.
- Scratch klondagi demo server: `POST /webhook/driver` → **404**. Production uchun `qa018.start.test.js` buni haqiqiy start.js
  jarayonida tekshiradi: admin/driver/cargo + secret header + `/sos` body → 404.
- **Autentifikatsiyasiz POST bilan bazaga yozish qoldimi?** Har bir router'ni ko'rdim. `companies, documents, drivers, notifications,
  orders` → `router.use(requireAuth, requireCompany)`. `listings, trips` → `companyCrud` (requireCompany + scoped).
  `distribution` → `requireAuth, requireCompany`. `core, driver` → `requireAuth`. Autentifikatsiyasiz qolgan yo'llar faqat:
  (1) `POST /api/auth/telegram`: imzo tekshiriladi, insert yo'q;
  (2) `POST /api/v1/marketplace/register`: SHOP bot imzosi bilan `shop_owner` yaratadi, bu dizayn bo'yicha (TASK-018 dagidek).
  Boshqa autentifikatsiyasiz yozish yo'li topilmadi.

### 2.2 SEC-R18-02: .env.example → production standart
- Scratch klon: `cp .env.example .env`, keyin `env -i … node backend/scripts/start.js` →
  `ℹ️ KARVANDOR_MODE berilmagan: production rejimi …` va `❌ production rejimida JWT_SECRET (kamida 32 belgi) kerak`
  (to'xtadi, demo'ga tushmadi).
- Xuddi shu `.env` bilan `start.js --demo` (= `npm run demo`) → `/health` 200, `/config.js` `"demo":true`, demo initData bilan
  login 200. Ziddiyat xatosi yo'q.
- `.env` dagi faol qatorlar: `ALLOW_INSECURE_DEV_AUTH=false`, `SD_DEMO_TOOLS=false`. `KARVANDOR_MODE` va `NODE_ENV` yo'q.
- docker-compose: `environment.KARVANDOR_MODE: ${KARVANDOR_MODE:-production}` `env_file` dan ustun turadi. Bo'sh `.env` bo'lsa
  production bo'ladi. Compose jim turib demo'ga o'tadigan yagona yo'l: kimdir `.env` ga `KARVANDOR_MODE=demo` yozgan bo'lsa.
  Kodda bu yo'l yopilgan, lekin `docs/hakaton.md:49` aynan shunday qilishni buyuradi → **SEC-R22-02**.

### 2.3 SEC-R18-03: insecure auth / demo vositalari
- `lib/env.js:17-24`: `isDemoMode` (trim + lowercase) va har ikkala funksiyada uchinchi shart. Scratch tekshiruvi:
  `{NODE_ENV:development, ALLOW_INSECURE:true}` → false. `+KARVANDOR_MODE=demo` → true. `NODE_ENV=production`+demo → false va
  `checkEnv` xato beradi. `NODE_ENV` yo'q + demo → false.
- `start.js:46` `process.env.KARVANDOR_MODE = MODE` (demo/production). Production'da `NODE_ENV=production` majburan qo'yiladi va
  `ALLOW_INSECURE_DEV_AUTH`/`SD_DEMO_TOOLS=true` bo'lsa jarayon to'xtaydi (`start.js:51-56`).
- Legacy `src/index.js`: `env.test.js:80-90` haqiqiy jarayonda tekshiradi: `KARVANDOR_MODE` siz 401, demo bilan imzo o'tkaziladi.
- **dev-pg-server.js** (`KARVANDOR_MODE` ni o'zi `demo` qilib qo'yadi):
  - Deploy konfiguratsiyasidan unga yo'l yo'q. Dockerfile `CMD ["node","backend/scripts/start.js"]`, root `npm start` → start.js.
    Railway (SETUP.md 5-qadam) Dockerfile yoki `npm start` ni ishlatadi. Uni faqat `backend/package.json` `dev:pg` ishga tushiradi,
    root skriptlarda u yo'q. Docker obrazida fayl bor, lekin uni ishga tushirish uchun CMD ni aniq o'zgartirish kerak.
  - Himoya: `NODE_ENV=production` → exit 1. `KARVANDOR_MODE=production` (yoki demo'dan boshqa qiymat) → exit 1 (scratch'da
    ikkalasi tekshirildi). `.env` ni o'qimaydi (dotenv yo'q).
  - Imzosiz kirish uchun hali ham aniq `ALLOW_INSECURE_DEV_AUTH=true` kerak. Lekin `SD_DEMO_TOOLS` hech qanday kalitsiz yoqiq,
    server barcha interfeyslarda tinglaydi (`outer.listen(PORT)`), 500 javobida esa `e.message` qaytariladi → **SEC-R22-03** (Past).
- **Testlardagi `NODE_ENV=test` + `KARVANDOR_MODE=demo`** ish vaqtiga o'tmaydi. Qiymatlar test ichida `process.env` ga yoziladi va
  `t.after`/`finally` da tiklanadi (`marketplace.e2e:151-152`, `distribution.e2e:600-605`, `roleApps:168-178`, `auth.legacy` `withEnv`).
  Spawn qilingan testlar o'z `env` obyektini beradi. Repo, Dockerfile va compose'da `NODE_ENV=test` yoki `KARVANDOR_MODE=demo`
  standart sifatida yo'q.

### 2.4 SEC-R18-04: superadmin
- `middleware/auth.js:94-101`: foydalanuvchi topilmasa har doim 403 `NOT_REGISTERED` qaytadi. `insert` umuman yo'q. Test buni
  manba darajasida ham tekshiradi: `auth.legacy.test.js` `doesNotMatch(/SUPERADMIN_TELEGRAM_ID|superadminBootstrapId|insert\(/)`.
  `telegramLogin.js` da avto-yaratish yo'q. `grep superadmin … insert|values|create` (src, scripts, supabase, bots) faqat
  `create-superadmin.js` ni topdi. `core_staff` superadmin rolini bermaydi (`010:170`). **Lekin** demo seed'da superadmin bor
  (`supabase/seed/marketplace_demo.sql:16`) → **SEC-R22-01**.
- `create-superadmin.js`:
  - Validatsiya: `^[1-9]\d{4,14}$`, namunaviy `123456789` rad etiladi, `--name` bo'sh bo'lmasligi kerak, noma'lum argument → exit 2.
  - SQL: hammasi parametrli (`$1..$7`, `::bigint/::text/::boolean`). Satr ulanmaydi. `ACTION`/`SOURCE` konstanta. Injeksiya yo'q.
  - Atomarlik: bitta `WITH ins … aud …` buyrug'i (bitta statement = bitta tranzaksiya). `ON CONFLICT (telegram_id) DO NOTHING`
    bo'lsa, `aud` ham yozilmaydi, skript esa xato beradi. Test: user + audit ikkalasi tekshirilgan.
  - Takror: shu ID mavjud bo'lsa xato, faol superadmin bor bo'lsa `--additional` talab qilinadi. Kichik eslatma: "soni 0"
    tekshiruvi bilan insert orasida TOCTOU bor. Ikki operator bir vaqtda turli ID bilan ishlatsa, ikkita "birinchi" superadmin
    paydo bo'lishi mumkin. Bu faqat operator darajasida, ahamiyatsiz.
  - Migratsiya: `openDatabase` (`localDb.js:82-84`) faqat ulanadi, `migrate` chaqirilmaydi. Skript faqat `to_regclass` bilan
    jadvallarni tekshiradi. Live Postgres'ga ham xavfsiz ulanadi.
  - Sirlar: faqat `users.id`/`audit_logs.id` chiqariladi. `DATABASE_URL` va tokenlar chop etilmaydi. Mavjud foydalanuvchining roli
    xato matnida chiqadi, lekin bu faqat shell egasiga ko'rinadi.
- SETUP.md SQL (Supabase SQL Editor): literal qiymatlardan iborat statik namuna, CTE atomar, `ON CONFLICT` bor. Injeksiya xavfi
  yo'q, chunki operator uni o'zi yozadi. Kamchilik: "birinchi superadmin" tekshiruvi yo'q, ID esa ikki joyda qo'lda almashtiriladi
  → SEC-R22-04 (Past).

### 2.5 Regressiyalar va testlar
- `qa018.start.test.js` (backend tomonidan tahrirlangan) hali ham quyidagilarni isbotlaydi:
  - haqiqiy start.js `KARVANDOR_MODE` siz ishga tushadi: `KARVANDOR_MODE berilmagan: production`, `ishga tushdi (production)`,
    `DEMO rejimi` yo'q, `/config.js` `"demo":false`;
  - demo initData bilan login → **401**, token yo'q;
  - `/api/smart-match/{start-trip,assign,dismiss}` → **404**;
  - `/webhook/{admin,driver,cargo}` (secret header bilan ham) → 404.
  O'zgarish faqat webhook qismida (403/200 → 404) va `WEBHOOK_SECRET` endi talab qilinmasligini isbotlaydi. Zaiflashtirish yo'q.
- `env.test.js`: eski insecure assertlarning hammasi (production, staging, NODE_ENV yo'q, '1') demo bilan saqlangan, ustiga bitta
  kalit yetmasligini tekshiruvchi yangi negativ assertlar qo'shilgan. Olib tashlangan testlar faqat `WEBHOOK_SECRET`/
  `webhookSecretProblem` ga tegishli, ular endi mavjud emas. `roleApps.test.js` ga yangi 401 testi qo'shilgan.
- `auth.legacy.test.js`: bootstrap testi "haqiqiy imzo + SUPERADMIN_TELEGRAM_ID → 403, insert yo'q" ga almashtirilgan (admin va
  driver). Bu kuchliroq.
- Yangi ochilgan narsa topilmadi. Bootstrap'ning olib tashlanishi tarmoqdan ko'rinadigan hujum yuzasini qisqartirdi.
- `shared/api-client.js`: o'lik chaqiruvlar olib tashlangan, xavfsizlik ta'siri yo'q.

---

## 3. Yangi topilmalar

### SEC-R22-01 — Demo seed foydalanuvchilari (shu jumladan superadmin) production'ga o'tganda saqlanib qoladi · **O'rta**
- **Dalil:** `supabase/seed/marketplace_demo.sql:16`: `telegram_id 900000099, role 'superadmin'` (seed'larda 9000000xx
  ko'rinishidagi 16 ta noyob ID bor). `start.js:106` `migrate(db, { demo: DEMO })`. Production rejimida seed qo'llanmaydi, lekin oldin
  qo'llangan seed tozalanmaydi va bunda ogohlantirish ham chiqmaydi.
  Scratch'da qayta hosil qildim: bitta `KARVANDOR_DATA_DIR` avval `--demo` bilan, keyin `KARVANDOR_MODE` siz (production, haqiqiy
  `ADMIN_BOT_TOKEN`) ishga tushirildi. Shu bot tokeni bilan **haqiqiy imzolangan** initData, `id=900000099` →
  `HTTP 200, role: superadmin, full_name: "Superadmin (DEMO)"`.
- **Ta'sir:** hakaton serveri (`docs/hakaton.md`, Docker volume `appdata`/`pgdata`) keyin `down -v` qilinmasdan production'ga
  o'tkazilsa, 900000099 (va boshqa seed ID'lar: rahbar, dispetcher…) Telegram ID'li **haqiqiy** akkaunt egasi botni ochib superadmin
  bo'lib qoladi. Bunday 9 xonali ID'lar haqiqiy foydalanuvchilarga berilgan. Bu operator skriptini va SEC-R18-04 maqsadini aylanib
  o'tadi, audit izi ham qolmaydi. Ehtimoli past, ta'siri yuqori → O'rta. TASK-022 regressiyasi emas.
- **Tavsiya:** (1) production'da `start.js` `schema_migrations` da `seed/%` yozuvi bo'lsa ishga tushmasin: "demo ma'lumotli baza
  production'da ishlatilmaydi: `npm run reset` / `docker compose down -v`". Muqobil: demo foydalanuvchilarni `is_active=false` qilib,
  buni auditga yozish. (2) Seed ID'larini Telegram bermaydigan diapazonga ko'chirish (masalan `9000000000000xx`, ≥ 2^52), shunda
  haqiqiy akkaunt mos kelmaydi. (3) `docs/hakaton.md` ga "demo'dan production'ga o'tishda volume'ni o'chiring" qatorini qo'shish.
- **Egasi:** backend-engineer (kod), project-manager (hujjat) · **Hajm:** S

### SEC-R22-02 — `docs/hakaton.md:49` hali `KARVANDOR_MODE=demo` ni server `.env` ga yozishni buyuradi · **Past**
- **Dalil:** `docs/hakaton.md:46-57` (`KARVANDOR_MODE=demo # SHART …` `.env` blokida, so'ng `docker compose up -d`). Bu
  `.env.example:13-16`, `docker-compose.yml:33` va `docs/ishga-tushirish.md:61-62` dagi "`.env` ga yozmang (SEC-R18-02)" qoidasiga zid.
- **Ta'sir:** SEC-R18-02 xavfi hujjat orqali qaytadi: o'sha `.env` (tokenlar bilan) boshqa serverga ko'chirilsa yoki keyin
  production uchun ishlatilsa, compose jim turib demo rejimida ishga tushadi.
- **Tavsiya:** hakaton.md da demo'ni buyruq qatorida yoqish (`KARVANDOR_MODE=demo docker compose up -d`) va `.env` blokidan qatorni
  olib tashlash. Uni SEC-R18-05 qarori bilan birga yangilash mumkin.
- **Egasi:** project-manager / backend-engineer · **Hajm:** XS

### SEC-R22-03 — dev-pg-server demo rejimini va demo vositalarini standart yoqadi, barcha interfeyslarda tinglaydi · **Past**
- **Dalil:** `dev-pg-server.js:19-22` (`NODE_ENV||development`, `SD_DEMO_TOOLS||true`, `KARVANDOR_MODE||demo`), `:91`
  `outer.listen(PORT)` (host yo'q, ya'ni `::`), `:78` `res.status(500).json({ error: e.message })`.
- **Ta'sir:** deploy yo'lidan unga yetib bo'lmaydi (2.3). Imzosiz kirish baribir aniq `ALLOW_INSECURE_DEV_AUTH=true` talab qiladi.
  Lekin "ikki kalit" qoidasi bu yerda bitta kalitga tushadi. Demo vositalari (`sd_demo_close`, `shift-time`) esa hech qanday kalitsiz,
  har qanday autentifikatsiyadan o'tgan foydalanuvchiga ochiq.
- **Tavsiya:** `KARVANDOR_MODE=demo` aniq berilmasa to'xtash (standart qo'ymaslik), standart `HOST=127.0.0.1`, 500 da umumiy matn.
- **Egasi:** backend-engineer · **Hajm:** XS

### SEC-R22-04 — SETUP.md dagi qo'lda SQL "birinchi superadmin" tekshiruvisiz · **Past**
- **Dalil:** `SETUP.md:141-154`: ID ikki joyda literal, faol superadmin soni tekshirilmaydi.
- **Ta'sir:** operator xatosi (ID ikki joyda turlicha yozilishi, ortiqcha superadmin). Tarmoq xavfi yo'q.
- **Tavsiya:** asosiy yo'l sifatida skriptni tavsiya qilish (`DATABASE_URL` = Supabase). SQL namunasini `\set`/bitta joyda ID va
  `WHERE NOT EXISTS (SELECT 1 FROM users WHERE role='superadmin' AND is_active)` bilan yozish.
- **Egasi:** backend-engineer · **Hajm:** XS

---

## 4. SEC-R18-05 (ochiq, asoschi qarori)
`docs/hakaton.md:4` ("Hakaton uchun server **DEMO rejimida** ishlaydi … hakam istalgan rolni tanlab kira oladi") va `:49` hali jamoat
serverida demo'ni tavsiya qiladi. Demo'da `HOST=0.0.0.0`, CORS istalgan Origin'ga ochiq, `KARVANDOR_DEMO_ACK` yoki https tekshiruvi
yo'q. Agar asoschi jamoat demo'sini tasdiqlasa, shartlar:
1. Faqat soxta ma'lumot. Haqiqiy kompaniya, haydovchi yoki telefon kiritilmaydi. Server hakaton tugagach o'chiriladi yoki reset qilinadi.
2. Demo ishga tushishi uchun aniq tasdiq (`KARVANDOR_DEMO_ACK=1`) talab qilinsin va https `PUBLIC_URL` tekshirilsin. Demo buyruq
   qatorida yoqilsin, `.env` da emas (SEC-R22-02).
3. Demo volume'i hech qachon production uchun qayta ishlatilmasin (SEC-R22-01, `docker compose down -v`).
4. Demo serverda haqiqiy bot tokenlari faqat shu hakaton uchun yaratilgan botlarniki bo'lsin. Keyin ular revoke qilinsin.

---

## 5. Backend savollariga tavsiya
**(a) dev-pg-server aniq `KARVANDOR_MODE=demo` talab qilsinmi?** — **Ha.** Arzon (XS), "demo faqat aniq yoqiladi" qoidasini
hamma kirish nuqtasida bir xil qiladi va SEC-R22-03 ni yopadi. Shu bilan birga `SD_DEMO_TOOLS` standartini olib tashlash yoki uni
faqat aniq demo'da yoqish, `HOST=127.0.0.1` standarti va 500 da umumiy matn. `docs/smart-distribution.md:24` dagi buyruqqa
`KARVANDOR_MODE=demo` qo'shilsin.

**(b) Legacy `bots/*-bot` paketlari va root `dev`/`start:all` skriptlarini TASK-019/020 da olib tashlash kerakmi?** — **Ha, tavsiya
qilaman.** Sabablar:
- `start:all` backend uchun `node src/index.js` ni (legacy auth yo'li, `middleware/auth.js`, Supabase) ishga tushiradi. Bu SEC-006 va
  SEC-R18-03 hujum yuzasini tirik saqlaydi.
- Legacy botlar `NODE_ENV≠production` da long polling bilan gateway bilan bir xil tokenlarni talab qiladi. Bu Telegram ziddiyatiga
  (409) va "qaysi bot javob beryapti" chalkashligiga olib keladi.
- Ular Dockerfile'da `package.json` sifatida nusxalanadi (keraksiz).
- Ularni olib tashlash xavfsizlik bo'yicha faqat foyda beradi. Shart: oldin `gateway.js` legacy botlarning foydali buyruqlarini
  (`/sos`, `/trip` va h.k.) qamrab olganini tekshirish va `README.md:42`, `SETUP.md` 4-qadamni yangilash. Agar TASK-019/020 doirasi
  ruxsat bersa, `src/index.js` + `middleware/auth.js` legacy yo'lini ham bir vaqtda olib tashlash (SEC-006) eng toza yechim.

---

## 6. Verdikt: **approve with conditions**
TASK-022 qabul qilinadi: SEC-R18-01, -02, -03, -04 yopildi. Testlar zaiflashtirilmagan, aksincha kuchaytirilgan. Yangi hujum yo'li ochilmagan.
Shartlar:
1. **Hakaton serveri production'ga o'tkazilishidan yoki demo volume'i qayta ishlatilishidan oldin:** SEC-R22-01 (kamida 1-band:
   production seed'li bazani rad etsin).
2. **Hakaton deploy'idan oldin:** SEC-R22-02 (XS, hujjat).
3. **TASK-019/020 ichida:** SEC-R22-03, SEC-R22-04 va 5(b) bo'yicha legacy tozalash.
4. SEC-R18-05 — asoschi qarori (4-bo'lim shartlari bilan).
