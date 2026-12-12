# TASK-023 — Xavfsizlik tekshiruvi (security-engineer)

- Ko'rib chiqilgan: `47fe492..d3100d6`, branch `claude/pm-baseline-etidry`
  - `f8e741e` PGlite jarayon qulfi; create-superadmin server ishlab turganda rad etadi (QA-022-01)
  - `be29a4f` production demo seed'li bazada ishga tushmaydi (SEC-R22-01)
  - `3781fbf` hakaton.md: demo buyruq qatorida, `.env` da emas (SEC-R22-02)
  - `b13bf08` dev-pg-server: aniq demo, 127.0.0.1, umumiy 500 (SEC-R22-03)
  - `d3100d6` hujjat (test soni)
- Avvalgi shartlar: `docs/security/TASK-022-review.md` (SEC-R22-01..03, QA-022-01)
- Usul: kodni o'qish + alohida klonda (`scratchpad/sec023`) haqiqiy `start.js` / skriptlar bilan sinov.
  Tashqi Postgres serveri bu muhitda yo'q: Postgres (`DATABASE_URL`) yo'li faqat kod bo'yicha tekshirildi
  (u PGlite bilan bir xil `findDemoData(db)` chaqiruvidan o'tadi).

**Verdikt: approve with conditions (shartli tasdiq).** SEC-R22-01(a), SEC-R22-02, SEC-R22-03, QA-022-01 asosiy yo'llarda
yopildi. Bitta yangi **O'rta** topilma (SEC-R23-01: teskari xavf — demo rejim production bazada), to'rtta **Past** va bitta
**Info** topilma bor.

---

## 1. Avvalgi shartlar holati

| ID | Holat | Dalil |
|----|-------|-------|
| SEC-R22-01 (a) | **Yopildi** (hujjatlangan yo'llar: `npm start`, Docker/Postgres, PGlite). Qoldiq Past → SEC-R23-03, SEC-R23-04 | 2.1-bo'lim |
| SEC-R22-01 (b) | Bloklovchi emas. Arzon o'rnini bosuvchi: SEC-R23-03 (telegram_id oralig'i tekshiruvi) | 2.1-bo'lim oxiri |
| QA-022-01 | **Yopildi** (create-superadmin ishlab turgan server bilan). Qoldiq Past → SEC-R23-02 | 2.2-bo'lim |
| SEC-R22-02 | **Yopildi** | 2.4-bo'lim |
| SEC-R22-03 | **Yopildi** | 2.3-bo'lim |

---

## 2. Tekshiruv tafsilotlari

### 2.1 SEC-R22-01 (a): production demo seed'li bazada ishga tushadimi?

Kod: `backend/scripts/start.js` — `acquirePgliteLock` → `openDatabase` → `if (!DEMO) findDemoData(db)` → **so'ng** `migrate()`.
Tekshiruv migratsiyadan **oldin** ishlaydi (migrate'ning legacy yo'li seed'ni "qo'llangan" deb belgilashi tekshiruvga ta'sir
qilmaydi). So'rovlar faqat o'qiydi, parametrli (`$1`), jadval yo'q bo'lsa (`to_regclass`) xato bermaydi → toza bazada ishlaydi.
Topilsa `db.end()` va `exit 1`; qulf `exit` handler orqali bo'shaydi (sinovda `pglite.lock` qolmadi).

Sinovlar (haqiqiy `start.js`, `KARVANDOR_BOTS=off`, haqiqiy formatdagi soxta bot tokeni, tasodifiy 64 belgili JWT_SECRET):

| # | Holat | Natija |
|---|-------|--------|
| A | `npm run demo` bazasi, so'ng production | **Rad** (exit 1): `seed/marketplace_demo.sql, seed/smart_distribution_demo.sql` + `13 ta demo foydalanuvchi` |
| B | `schema_migrations` dan `seed/%` o'chirilgan (seed qisman/qo'lda qo'llangan holat), foydalanuvchilar qolgan | **Rad**: `13 ta demo foydalanuvchi` (UUID prefiksi bo'yicha) |
| C | Seed foydalanuvchilarining UUID'lari o'zgartirilgan (masalan seed nusxalanib tahrirlangan) + belgi yo'q | **Ishga tushdi (production)**, bazada `telegram_id 900000001..900000099` (shu jumladan superadmin) bor → **SEC-R23-03** |
| D | Demo rejimida API orqali yaratilgan foydalanuvchilar (tasodifiy UUID), so'ng production | Rad: demo rejimi har doim seed'larni qo'llaydi va `seed/%` belgisi qoladi (`localDb.js:68`). Chetlab o'tish uchun `schema_migrations` ni qo'lda tozalash kerak — bu ataylab qilingan harakat |
| E | `setup-local-db.js` (Postgres, `schema_migrations` yozmaydi) | Kod bo'yicha: seed UUID'lari orqali topiladi (B bilan bir xil mantiq) |
| F | Postgres (`DATABASE_URL`) yo'li | Bir xil `findDemoData`; xato matni Docker uchun `docker compose down -v` ni aytadi. Jonli sinov qilinmadi (Postgres serveri yo'q) |
| G | Legacy `backend/src/index.js` | Tekshiruv yo'q. Dockerfile va ildiz `npm start` → `scripts/start.js`, lekin `backend/package.json` dagi `"start": "node src/index.js"` hali bor → **SEC-R23-04** |

**(b) kerakmi?** (a) production'ni hujjatlangan yo'llarda to'xtatadi. Qolgan xavf: tekshiruvdan o'tib ketadigan seed (C), legacy
kirish nuqtasi (G) va Supabase'da qo'lda qo'llangan seed. Bularni seed ID'larini o'zgartirishdan arzonroq yo'l yopadi:
`findDemoData` ga uchinchi belgi — `users.telegram_id BETWEEN 900000000 AND 900000999` (SEC-R23-03, XS). Shundan keyin (b)
(seed ID'larini haqiqiy Telegram oralig'idan chiqarish, masalan manfiy ID — Telegram foydalanuvchi ID'lari doim musbat) faqat
chuqur himoya: frontend demo tanlagichi (`apps/admin-miniapp/*.js`, `driver-miniapp`, `shop-miniapp`) va testlar bilan birga
**alohida Past vazifa** sifatida, bloklovchi emas.

### 2.2 `pgliteLock.js`

- **Atomar yaratish:** `openSync(file, 'wx', 0o600)` = `O_CREAT|O_EXCL` — bir vaqtda ikki yangi start bittasini oladi. Mavjud
  (shu jumladan osilgan) symlink'da ham `EEXIST` beradi, symlink orqali yozmaydi. `rmSync` symlink'ning o'zini o'chiradi.
  `readLock` symlink orqali o'qishi mumkin, lekin faqat JSON.parse — ma'lumot chiqmaydi. Data papkasiga yozish huquqi bo'lgan
  hujumchi baribir bazaning o'zini o'zgartira oladi → symlink xavfi amaliy emas.
- **Ishlab turgan server + create-superadmin:** sinovda `❌ Baza papkasi band: Karvandor serveri ..., pid 12113` (exit 1), ikkinchi
  `npm run demo` ham rad etildi. SIGINT'dan keyin qulf fayli o'chdi.
- **Crash'dan keyin qolgan qulf:** shu hostda o'lik pid → eskirgan deb olinadi (test bor). Docker'da node PID 1 bo'lgani uchun
  qayta ishga tushgan konteyner o'z eski qulfini "o'ziniki" deb taniydi — to'g'ri.
- **Muammo 1 — eskirgan qulfni olib tashlashda TOCTOU:** `inspectLock` → `rmSync` → qayta `openSync` ketma-ketligi atomar emas.
  A eskirgan qulfni o'chirib yangisini yaratadi, B (eski holatni ko'rgan) A ning **yangi** qulfini o'chirib o'zinikini yaratadi.
  Sinov: o'lik pid'li qulf + 6 ta parallel jarayon → 30 raunddan **1 tasida 2 ta egasi**. → SEC-R23-02.
- **Muammo 2 — `trustForeignHost`:** server boshqa host yozgan **tirik** qulfni ham o'chiradi. Sinov (`unshare --uts`,
  hostname `containerA`): A server qulfni ushlab turganda, `vm` hostidagi ikkinchi server **ACQUIRED** — bir papkada ikki yozuvchi
  (aynan qulf oldini olishi kerak bo'lgan holat). Parallel 4 jarayon bilan 10 raunddan 3 tasida 2 ta ega. Bu faqat PGlite +
  umumiy volume (masalan `DATABASE_URL` siz bitta volume'ga ikki konteyner) holatida; standart compose Postgres ishlatadi →
  ta'sir Past. → SEC-R23-02.
- **DoS:** qulfni faqat data papkasiga yozish huquqi borlar qo'yadi (ular bazani ham o'zgartira oladi). Kichik qulaylik
  muammosi: qayta yuklashdan keyin pid boshqa jarayonga tegsa, qulf "tirik" ko'rinadi va xato matnida faylni o'chirish
  maslahati **yo'q** (`verifiable=true` shoxi). `npm run reset` (`reset-data.js`) qulf olmaydi va ishlab turgan server ostidan
  `pglite/` ni o'chiradi. → SEC-R23-05.

### 2.3 dev-pg-server (SEC-R22-03)

- `KARVANDOR_MODE` siz → exit 1; `KARVANDOR_MODE=demo NODE_ENV=production` → exit 1 (sinovda tasdiqlandi).
- Standart `HOST=127.0.0.1` (log: `http://127.0.0.1:3920`). `HOST=0.0.0.0` faqat aniq berilsa.
- Bazaga ulanib bo'lmaganda (`DATABASE_URL=postgres://u:secretpw@127.0.0.1:1/x`) javob `{"error":"Ichki xato"}`, tafsilot
  (`connect ECONNREFUSED 127.0.0.1:1`) faqat logda. Parol logga ham chiqmadi.
- `SD_DEMO_TOOLS` endi standart yoqilmaydi.
- Qoldiq (oldindan bor, TASK-023 ga tegishli emas): `app.js` orqali ulangan legacy routerlar (`api/routes/orders.js:37` va h.k.)
  autentifikatsiyadan o'tgan foydalanuvchiga `err.message` qaytaradi; autentifikatsiyasiz 401. Legacy tozalash (TASK-019/020)
  doirasida. CORS istalgan Origin'ni aks ettiradi (demo uchun ataylab) → SEC-R23-06 (Info).

### 2.4 hakaton.md (SEC-R22-02)

- `.env` blokidan `KARVANDOR_MODE=demo` olib tashlangan; demo faqat buyruq qatorida (`KARVANDOR_MODE=demo docker compose up -d`,
  `npm run demo`); `.env` ga yozmaslik ogohlantirishi bor.
- SEC-R18-05 eslatmasi (jamoat serverida demo — asoschi qarori kutilmoqda) 7-qatorda bor.
- Production'ga o'tishdan oldin `docker compose down -v` ko'rsatmasi qo'shilgan.
- Eslatma: docker compose `${KARVANDOR_MODE}` ni loyihaning `.env` faylidan ham interpolyatsiya qiladi, shuning uchun hujjatdagi
  "`.env` ga yozmang" ogohlantirishi muhim — u mavjud.

### 2.5 Regressiyalar / testlar

- `47fe492..d3100d6` da mavjud testlar o'zgartirilmagan; faqat 3 ta yangi test fayli qo'shilgan
  (`demoData.production.test.js`, `devPgServer.test.js`, `pgliteLock.test.js`). Zaiflashtirish yo'q.
- `create-superadmin.js` o'zgarishi faqat qulf olish (Postgres'da yo'q). Atomar insert + audit o'zgarmagan.
- Production start yo'lining avvalgi tekshiruvlari (`ALLOW_INSECURE_DEV_AUTH`/`SD_DEMO_TOOLS` rad, JWT, bot tokeni) o'zgarmagan.
- To'liq test to'plamini QA parallel ishga tushiradi; men ishga tushirmadim.

---

## 3. Yangi topilmalar

### SEC-R23-01 — Demo rejimi production ma'lumotli bazada ishga tushadi (teskari xavf) · **O'rta**
- **Dalil (qayta ishlab chiqarish):**
  1. `KARVANDOR_DATA_DIR=d4 npm start` (production, toza baza) → ishga tushdi.
  2. `create-superadmin.js --telegram-id 555000111 --name "Real Owner"` → haqiqiy superadmin.
  3. `KARVANDOR_DATA_DIR=d4 npm run demo` → `→ seed/smart_distribution_demo.sql`, `→ seed/marketplace_demo.sql` production
     bazaga yozildi, server `0.0.0.0` da, CORS istalgan Origin.
  4. `POST /api/auth/telegram {"initData":"user={\"id\":555000111}","botType":"superadmin"}` (imzosiz) → **200, JWT
     `role:"superadmin"`** — haqiqiy superadmin sifatida kirildi.
  5. Shundan keyin production ham bu bazada ishga tushmaydi (seed belgisi) — baza "zaharlangan", qo'lda tozalash kerak.
- **Ta'sir:** operator xatosi (`KARVANDOR_MODE=demo docker compose up -d` — hujjatdagi aynan shu buyruq — production
  serverida/volume'ida, yoki noutbukdagi `./data` production nusxasida) → tarmoqdagi istalgan odam istalgan haqiqiy
  foydalanuvchi (superadmin, rahbar) sifatida kiradi va barcha kompaniyalar ma'lumotini o'qiydi/o'zgartiradi; demo
  ma'lumotlar haqiqiy ma'lumotlar bilan aralashadi.
- **Tavsiya:** (1) production birinchi marta ishga tushganda belgi yozsin (masalan `schema_migrations` ga `mode/production`
  yoki `karvandor_meta(mode)`); (2) demo rejimi belgi bor bazani, shuningdek seed prefiksidan (`aaaaaaaa-0000-0000-0000-`)
  tashqari foydalanuvchisi bor bazani rad etsin (xato matni: demo uchun alohida `KARVANDOR_DATA_DIR` / `docker compose -p
  karvandor-demo`). (3) hakaton.md: demo uchun alohida compose loyiha nomi/volume tavsiya etilsin. (4) Test: production →
  create-superadmin → demo = exit 1, seed qo'llanmagan.
- **Kim:** backend-engineer (kod + test), docs.
- **Muddat:** haqiqiy ma'lumot kiritiladigan birinchi production'dan oldin, yoki demo va production bir serverda/volume'da
  bo'lishi mumkin bo'lgan har qanday holatdan oldin.

### SEC-R23-02 — PGlite qulfi: eskirgan qulfni olishda poyga va `trustForeignHost` tirik qulfni o'chiradi · **Past**
- **Dalil:** `backend/src/db/pgliteLock.js:93` (`fs.rmSync(file)` — tekshiruv va o'chirish orasida atomarlik yo'q);
  `:79` (`trustForeignHost && !state.verifiable` → boshqa host qulfi tekshirilmay o'chiriladi). Sinov: o'lik pid'li qulf + 6
  parallel → 1/30 raundda 2 ega; boshqa host qulfi + 4 parallel server → 3/10; `unshare --uts` bilan tirik `containerA` qulfi
  ushlab turilganda ikkinchi server qulfni oldi.
- **Ta'sir:** bir PGlite papkasida ikki yozuvchi → yozilgan ma'lumot jim yo'qoladi (QA-022-01 ning o'zi). Faqat PGlite +
  bir vaqtda start yoki umumiy volume'da ikki konteyner; standart Docker compose Postgres ishlatadi.
- **Tavsiya:** (1) Eskirgan qulfni o'chirib qayta yaratish o'rniga atomar egallash: eski faylni noyob nomga `rename` qilib,
  ko'chirilgan faylning mazmuni tekshirilgan eskirgan egasi bilan bir xilligini tasdiqlash (aks holda qaytarish), yoki
  `proper-lockfile` kabi kutubxona (mkdir + mtime). (2) Boshqa host qulfini "eskirgan" deb olish faqat heartbeat bo'yicha:
  server qulf faylining mtime'ini har N soniyada yangilasin, boshqa host qulfi faqat mtime > 3N bo'lsa eskirgan. (3) Test:
  parallel N jarayon → aynan 1 ega; tirik boshqa host qulfi (yangi mtime) → server rad etadi.
- **Kim:** backend-engineer. **Muddat:** PGlite Docker/umumiy volume bilan ishlatilishidan oldin; yoki hujjatda "Docker =
  faqat Postgres" deb aniq yozilsin.

### SEC-R23-03 — `findDemoData` UUID'i o'zgartirilgan seed foydalanuvchilarini topmaydi · **Past**
- **Dalil:** 2.1-jadval, C holati: seed foydalanuvchilarining `id` lari o'zgartirilgan va `seed/%` belgisi yo'q bazada
  production ishga tushdi, `telegram_id 900000099` superadmin bazada qoldi. `backend/src/db/demoData.js:34` faqat UUID prefiksini
  tekshiradi.
- **Ta'sir:** seed qo'lda (masalan Supabase SQL Editor'da tahrirlab) qo'llangan bazada SEC-R22-01 xavfi qaytadi.
- **Tavsiya:** uchinchi belgi: `SELECT count(*) FROM users WHERE telegram_id BETWEEN 900000000 AND 900000999` (seed'lar
  ishlatadigan oraliq; konstantani seed'lar bilan bir joyda saqlash) + test. XS.
- **Kim:** backend-engineer. **Muddat:** keyingi backend o'zgarishida (SEC-R23-01 bilan birga).

### SEC-R23-04 — `backend/package.json` `start` hali legacy `src/index.js` ga ishora qiladi · **Past**
- **Dalil:** `backend/package.json:5,7` (`"main": "src/index.js"`, `"start": "node src/index.js"`). `cd backend && npm start` yoki
  `npm start -w backend` demo-ma'lumot tekshiruvi va PGlite qulfisiz, Supabase bilan ishga tushadi (`assertSafeEnv` bor).
  Dockerfile va ildiz `npm start` to'g'ri (`scripts/start.js`), shuning uchun hujjatlangan deploy'da yetib bo'lmaydi.
- **Tavsiya:** `backend` `start` ni `node scripts/start.js` ga o'zgartirish yoki legacy kirish nuqtasini olib tashlash
  (TASK-019/020 legacy tozalash bilan).
- **Kim:** backend-engineer.

### SEC-R23-05 — Qulf ergonomikasi: `npm run reset` qulfsiz; pid qayta ishlatilganda tiqilish · **Past**
- **Dalil:** `backend/scripts/reset-data.js:19` `rmSync(pglite)` qulf olmaydi → ishlab turgan server ostidan bazani o'chiradi.
  `pgliteLock.js:84` — `verifiable=true` bo'lganda (pid qayta yuklashdan keyin boshqa jarayonga tegsa) xato matni faylni
  o'chirishni aytmaydi; server ishga tushmaydi.
- **Tavsiya:** `reset-data.js` ham `acquirePgliteLock({ role: 'reset' })` olsin; qulfga tizim boot vaqti
  (`Date.now() - os.uptime()*1000`) yozilsin va boot'dan oldingi qulf eskirgan deb olinsin.
- **Kim:** backend-engineer.

### SEC-R23-06 — Demo serverlar istalgan Origin'ga CORS ochadi (localhost'ga drive-by) · **Info**
- **Dalil:** `start.js` (demo) va `dev-pg-server.js` `Access-Control-Allow-Origin: <Origin>`; demo auth imzosiz.
- **Ta'sir:** dasturchi demo server ishlab turganda zararli saytni ochsa, sayt `localhost` API orqali demo token olib demo
  ma'lumotni o'qiy oladi. Faqat demo ma'lumot; SEC-R23-01 bilan birga bo'lsa jiddiyroq.
- **Tavsiya:** demo CORS'ni `localhost`/LAN Origin'lar ro'yxati bilan cheklash (ixtiyoriy).

---

## 4. Backend savollariga javoblar

**(a) Demo rejimi production ma'lumotli bazani rad etsinmi?** Ha — bu SEC-R23-01 (O'rta), jonli qayta ishlab chiqarildi.
Production belgisi + "seed'dan tashqari foydalanuvchi bor" tekshiruvi tavsiya etiladi.

**(b) SEC-R22-01(b) ni frontend bilan alohida vazifa qilish?** Ha, alohida **Past** vazifa sifatida, bloklovchi emas. Undan oldin
XS SEC-R23-03 (telegram_id oralig'i) qilinsin — u (b) himoya qiladigan qoldiqning ko'p qismini yopadi. (b) uchun manfiy ID'lar
eng toza variant (Telegram foydalanuvchi ID'lari musbat), `telegram_id BIGINT` uni qabul qiladi.

**(c) Eskirgan qulf uchun `--force`?** Umumiy `--force` tavsiya etilmaydi. Agar qo'shilsa: faqat operator skriptlari uchun
(`--force-unlock`), faqat qulf **tekshirib bo'lmaydigan** (boshqa host yoki buzilgan fayl) yoki boot'dan oldingi bo'lsa;
tirik, shu hostdagi pid uchun hech qachon; ishlatilganini stderr'ga va (bazaga ulangandan keyin) `audit_logs` ga yozsin.
Afzalroq yo'l — SEC-R23-02/05 dagi heartbeat va boot-vaqti, shunda `--force` umuman kerak bo'lmaydi; hozirgi "faylni qo'lda
o'chiring" ko'rsatmasi yetarli.

---

## 5. Verdikt

**approve with conditions.**

Shartlar:
1. **Haqiqiy ma'lumotli birinchi production'dan oldin** (yoki demo va production bir server/volume'da bo'lishi mumkin bo'lsa):
   SEC-R23-01 (O'rta).
2. **Keyingi backend o'zgarishida:** SEC-R23-03 (XS).
3. **PGlite Docker/umumiy volume'da ishlatilishidan oldin** yoki "Docker = faqat Postgres" hujjatlashtirilsin: SEC-R23-02.
4. TASK-019/020 legacy tozalash ichida: SEC-R23-04, SEC-R23-05; SEC-R23-06 ixtiyoriy.

RISK_REGISTER uchun taklif (project-manager): R-020 ga SEC-R23-01 (teskari yo'nalish: demo → production baza) qo'shilsin.
