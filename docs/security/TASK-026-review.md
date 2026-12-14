# TASK-026 — Xavfsizlik tekshiruvi (security-engineer)

- Ko'rib chiqilgan: `27e5e94..a128ba2`, branch `claude/pm-baseline-etidry`
  - `ab3535b` create-superadmin demo bazani va seed Telegram ID oralig'ini rad etadi (SEC-R24-01, QA-024-01)
  - `904e9f9` dev-pg-server tinglashdan oldin production bazani rad etadi (SEC-R24-02)
  - `bd97b81` `boot_id` yo'q bo'lsa "oldingi boot" monoton `uptimeAtStart` bo'yicha (SEC-R24-03)
  - `16b7b53` `npm run reset` production PGlite bazani `--i-understand-production` siz o'chirmaydi
  - `a128ba2` `.gitignore data-*/` (QA-024-03), hujjat ogohlantirishlari (SEC-R24-04), testlar 122
- Avvalgi shartlar: `docs/security/TASK-024-review.md` (SEC-R24-01..05)
- Usul: kodni o'qish + alohida klonda (`scratchpad/sec026`, `a128ba2`) haqiqiy `start.js` / skriptlar bilan jonli sinov
  (PGlite, `KARVANDOR_BOTS=off`, tasodifiy JWT_SECRET, haqiqiy formatdagi soxta bot tokenlari). Bu safar **haqiqiy
  Postgres 16** ham sinaldi: scratch papkada, faqat unix-socket (`listen_addresses=''`), user namespace orqali
  (`unshare --map-user`) — `DATABASE_URL` yo'llari (start.js, create-superadmin, dev-pg-server, reset-local-db) jonli
  tekshirildi. Jonli Supabase yoki production'ga murojaat qilinmadi. Ishga tushirilgan barcha jarayonlar (server,
  dev-pg-server, Postgres) to'xtatildi.
- Testlar: toza klonda `node --test test/*.test.js` — **122/122 o'tdi**.

**Verdikt: approve (tasdiq).** SEC-R24-01, SEC-R24-02, SEC-R24-03, QA-024-03 va SEC-R24-04 (hujjat) yopildi; `npm run
reset` production himoyasi jonli ishlaydi. Chetlab o'tish urinishlarining hech biri oddiy operator xatosi bilan
muvaffaqiyatli bo'lmadi. Yangi topilmalar: to'rtta **Info** (bloklovchi yoki Past/O'rta/Yuqori topilma yo'q). Avvalgi
TASK-018/022/023/024 kafolatlari zaiflashmagan, sir oshkor bo'lishi yo'q.

---

## 1. Avvalgi shartlar holati

| ID | Holat | Dalil |
|----|-------|-------|
| SEC-R24-01 / QA-024-01 (Past) | **Yopildi** — demo baza (PGlite va Postgres, `--additional` bilan ham) va 900000000–900000999 rad, hech narsa yozilmaydi | 2.1 |
| SEC-R24-02 (Past) | **Yopildi** — production belgisi / haqiqiy foydalanuvchi / tekshirib bo'lmaydigan baza → exit 1, tinglamaydi | 2.2 |
| SEC-R24-03 (Past) | **Yopildi** — devor soati qarorda ishlatilmaydi; eski qulf (uptime yo'q) + tirik pid → rad. Qoldiq Info → SEC-R26-02 | 2.3 |
| SEC-R24-04 (Info) | **Yopildi (hujjat)** — SETUP.md, ishga-tushirish.md, hakaton.md | 2.5 |
| SEC-R24-05 (Info) | Ochiq (ixtiyoriy, o'zgartirilmagan) | — |
| `npm run reset` production himoyasi (yangi) | **Ishlaydi** | 2.4 |
| QA-024-03 | **Yopildi** — `data-demo/`, `data-demo/.jwt-secret` git'da e'tiborsiz | 2.5 |

---

## 2. Tekshiruv tafsilotlari

### 2.1 SEC-R24-01: `create-superadmin` (`backend/scripts/create-superadmin.js:54-60, 71-83`)

Production PGlite baza (`npm start` bir marta), so'ng `--telegram-id` qiymatlari (`--additional` bilan):

| ID | Natija |
|----|--------|
| `899999999`, `900001000` (chegara tashqarisi) | yaratildi ✅ |
| `900000000`, `900000500`, `900000999` (chegaralar) | **rad** (oraliq xatosi, "Nothing was changed") |
| `" 900000500 "` (bo'shliqlar) | **rad** (trim'dan keyin oraliq tekshiruvi) |
| `0900000500`, `-900000500`, `900000500abc`, `9.000005e8`, `1e9`, `0x35A4E900`, 16 xonali | **rad** (regex `^[1-9]\d{4,14}$`) |
| `999999999999999` (15 xona) | yaratildi (bigint, Number aniq — 2^53 dan kichik) |

Shu bazada keyingi `npm start` muvaffaqiyatli ishga tushdi (oraliqdan tashqari superadminlar bazani "demo" qilmaydi —
B9 o'z-o'zini DoS yopildi).

Demo baza (`npm run demo` → to'xtatildi): `--additional` bilan ham, usiz ham **rad**, sabablar ro'yxati bilan. Bazada
tekshirildi: real foydalanuvchi 0, `mode/production` 0, `user.superadmin.create` audit 0 — hech narsa yozilmagan.
`seed/%` belgilari qo'lda o'chirilgan, seed foydalanuvchilar qolgan demo baza → baribir **rad** (UUID belgisi).

Postgres (jonli): demo bazada `dev-pg-server` ishlab turganda `DATABASE_URL=<demo> create-superadmin --additional` →
**rad**, demo bazaga haqiqiy foydalanuvchi tushmadi (TASK-024 dagi Postgres/Docker oynasi yopildi). Production
Postgres'da `900000099` → rad, `555000111` → yaratildi.

Tekshiruv tartibi to'g'ri: kirish validatsiyasi → jadvallar → `findDemoData` → mavjud ID → superadmin soni → atomar
insert + audit → `markProduction`. Atomar insert/audit va `ON CONFLICT` o'zgarmagan.

### 2.2 SEC-R24-02: `dev-pg-server.js` (`backend/scripts/dev-pg-server.js:89-111`)

`assertDemoAllowed(pool)` `outer.listen` va cross-docking `setInterval` dan **oldin**; xato bo'lsa `pool.end()` + exit 1.
Jonli (haqiqiy Postgres, `KARVANDOR_MODE=demo ALLOW_INSECURE_DEV_AUTH=true`):

| Baza / muhit | Natija |
|--------------|--------|
| Production (`start.js` yozgan `mode/production`) | exit 1, tinglamadi, "production belgisi" |
| Haqiqiy foydalanuvchi, belgisiz | exit 1, "1 ta haqiqiy foydalanuvchi" |
| `NODE_ENV=production` | exit 1 (rejim tekshiruvi, o'zgarmagan) |
| `KARVANDOR_MODE=' Demo '` + production baza | rejimdan o'tadi, production tekshiruvida exit 1 |
| Ulanib bo'lmaydi (`postgres://u:<parol>@127.0.0.1:1/x`) | exit 1, faqat `ECONNREFUSED`; parol/URL chiqmadi (grep 0) |
| Mavjud bo'lmagan baza (parolli URL) | exit 1, faqat `3D000`; parol/baza nomi chiqmadi |
| `search_path` birinchi sxemada `users` (telegram_id ustunisiz, Supabase `auth.users` ga o'xshash) | exit 1 (`42703`) — fail-closed |
| `search_path=evil,public`, `evil.schema_migrations('seed/x.sql')` (production bazada DDL kerak) | **ishga tushdi**, `555000111` imzosiz superadmin JWT → SEC-R26-01 (Info) |
| Demo baza (`start.js --demo`) | ishga tushdi; `900000099` imzosiz login 200 (kutilgan) |

Xato branch'i `e.code || e.message` chiqaradi: pg ulanish xatolarida doim `code` bor; `message` faqat code bo'lmagan
holatda va faqat lokal konsolga. Tekshiruv faqat startda (keyin qo'shilgan haqiqiy foydalanuvchi — TASK-024 dagi B3,
dizayn bo'yicha; `create-superadmin` endi buni to'sadi).

### 2.3 SEC-R24-03: qulf (`backend/src/db/pgliteLock.js:67-72, 185`)

- Jonli server qulfi: `pid,host,role,startedAt,bootId,bootTime,uptimeAtStart,nonce` — `uptimeAtStart` yozilmoqda.
- `bootTime` endi qarorda ishlatilmaydi (`BOOT_TOLERANCE_MS` olib tashlangan). Linux'da ikkala tomonda `bootId` bo'lsa —
  faqat `bootId` (o'zgarmagan).
- Buzilgan maydonlar (tirik pid, shu host, `bootId` yo'q; `inspectLock` + `acquirePgliteLock({role:'reset'})`):

| `uptimeAtStart` / maydon | Natija |
|---------------------------|--------|
| `"…"` (string), `-5`, `null`, `[…]`, hozirgi uptime | **rad** (held) |
| `1e308`, `hozirgi + 0.5 s` | olindi (`boot`) → SEC-R26-02 (Info; faylga yozish huquqi kerak / chegaraviy) |
| `bootId` shu boot + `uptimeAtStart=1e9` | **rad** (`bootId` ustun) |
| `bootId: ''` yoki `123` + katta uptime | olindi (fayl buzilgan — yozish huquqi kerak) |
| `pid` string/float | `dead` → olindi (avvalgi xatti-harakat, TASK-024 da ham shunday) |
| Boshqa host / `host` yo'q | rad (operator skripti) |

- Devor soati ±10 daqiqa siljishi (`task026.lock.test.js`) — tirik qulf olinmaydi; TASK-024 B-holati (bootTime −6 daq)
  endi rad. Uptime qayta boshlangan (reboot) — eskirgan, begona tirik jarayonga tegilmaydi.

### 2.4 `npm run reset` (`backend/scripts/reset-data.js:22, 36-49, 62-96`)

Tartib: `DATABASE_URL` → rad (o'zgarmagan) → **qulf** → bazani ochib `findProductionData` → bayroq/tasdiq → o'chirish
→ qulf bo'shatiladi.

| Holat | Natija |
|-------|--------|
| Server ishlab turganda, `--yes --i-understand-production` | rad (qulf), baza joyida |
| Production baza, `--yes` | exit 1, sabablar ro'yxati, baza joyida, qulf qolmadi |
| `npm run reset --i-understand-production --yes` (`--` siz — npm o'zi yutadi) | **rad** |
| `--i-understand-production=yes`, `--I-UNDERSTAND-PRODUCTION`, env (`npm_config_i_understand_production=true`) | **rad** (faqat aniq argument) |
| Bayroq, `--yes` siz, javob `n` | "Bekor qilindi", baza joyida |
| Bayroq, `--yes` siz, stdin yopiq (EOF) | hech narsa o'chirilmadi, lekin **exit 0** → SEC-R26-04 (Info) |
| O'qib bo'lmaydigan baza (soxta `PG_VERSION` + buzilgan conf) | exit 1, "tekshirib bo'lmadi" |
| Bo'sh `pglite/` papka, demo baza (seed belgilari o'chirilgan, seed foydalanuvchilar bor) | bayroqsiz tozalandi |
| Production, `--yes --i-understand-production` | ⚠️ ogohlantirish + tozalandi |

### 2.5 Hujjat / `.gitignore`

`git check-ignore`: `data-demo/pglite/x`, `data-demo/.jwt-secret`, `backend/data-x/a`, `data-/x` — ignored; `datafoo/x`
— yo'q (kutilgan). Hujjatlarda "demo'ni hech qachon production bazaga qarshi ishga tushirmang", "demo bazaga haqiqiy
odamlarni qo'shmang", "`mode/production`/`seed/%` ni qo'lda o'zgartirmang", reset bayrog'i va xatolar jadvali bor —
SEC-R24-04 tavsiyasi to'liq bajarilgan.

### 2.6 O'zgartirilgan mavjud testlar va test yordamchisi

- **`backend/test/devPgServer.test.js`** — assertlar **zaiflashtirilmagan, yangi qoidaga moslashtirilgan**. Eski SEC-R22-03
  testi yopiq portga ulanardi; endi u startda rad etiladi, shuning uchun bo'sh PGlite bazaga (jadvalsiz) yo'naltirildi:
  127.0.0.1 standart, umumiy `{"error":"Ichki xato"}` 500 javobi, SD_DEMO_TOOLS 404, HOST — hammasi saqlangan. Log
  regex'iga `users` qo'shilgan (baza xatosi endi "relation users does not exist") — bu tafsilot faqat server logida
  ekanini hali ham tasdiqlaydi. Ulanib bo'lmaydigan baza holati alohida yangi testga ko'chgan (exit 1 + URL chiqmasligi)
  — qamrov oshgan. Uchta yangi test: production belgisi, haqiqiy foydalanuvchi, demo baza ishlaydi.
- **`backend/test/task024.lock.test.js`** — reset testlari soxta PGlite papkasi bilan ishlaydi (endi "tekshirib
  bo'lmaydigan" = production deb rad), shuning uchun qulf sinovlariga `--i-understand-production` qo'shilgan. Bu to'g'ri:
  qulf production tekshiruvidan OLDIN olinadi (tartib kodda va jonli tasdiqlandi), shuning uchun "server ishlab turganda
  rad" assert'i bayroq bo'lsa ham ma'noli. Birinchi testga qo'shimcha assertlar qo'shilgan (bayroqsiz rad, baza joyida,
  qulf qolmadi). `bootTime −1 soat` testi `uptimeAtStart` bilan yangilangan — bu SEC-R24-03 tuzatishining o'zi; eski
  xatti-harakat (faqat `bootTime` → eskirgan) endi ataylab rad (`task026.lock.test.js` da tirik pid + eski qulf → held).
- **`backend/test/helpers/pgliteAsPgPool.js`** — faqat `node -r <fayl>` bilan va `TEST_PGLITE_POOL_DIR` berilganda
  `pg.Pool` ni almashtiradi. `src/`, `scripts/`, `package.json` da hech qanday murojaat yo'q; `NODE_OPTIONS` ham
  ishlatilmaydi; `node --test test/*.test.js` glob'i `helpers/` ni olmaydi. Production yo'liga faqat `NODE_OPTIONS=-r ...`
  bilan yuklanadi — bu allaqachon ixtiyoriy kod bajarish. Fayl Docker image'ga tushadi (`Dockerfile:10 COPY backend
  backend`, `.dockerignore` `backend/test` ni chiqarmaydi) — inert, lekin gigiena uchun SEC-R26-04.

### 2.7 Sirlar / regressiyalar

- Diff'da haqiqiy sir yo'q; testlardagi tokenlar soxta (`7000000001:AAH` + `a`×32), JWT_SECRET tasodifiy.
- Yangi xato matnlari: Telegram ID (operator kiritgan), sabablar ro'yxati, PGlite papka yo'li, pg xato kodi. DB URL,
  parol, token, qulf mazmuni chiqmaydi (jonli grep bilan tasdiqlandi).
- `start.js`, `demoData.js`, `localDb.js`, `lib/env.js`, `middleware/auth.js` o'zgarmagan: production'da
  `ALLOW_INSECURE_DEV_AUTH`/`SD_DEMO_TOOLS` rad (TASK-018/022), `findDemoData` production'dan oldin (TASK-023),
  demo rejimi production bazani rad (TASK-024), qulf `create-superadmin`/server/`reset` da olinadi — saqlangan.
  To'liq to'plam 122/122.

---

## 3. Yangi topilmalar

### SEC-R26-01 — Demo/production tekshiruvi `search_path` ga bog'liq (sxemasiz jadval nomlari) · **Info**
- **Dalil:** `backend/src/db/demoData.js:39-40` `to_regclass('public.…')` bilan mavjudlikni tekshiradi, lekin
  so'rovlar `:49,53,56,78,86` sxemasiz `schema_migrations` / `users`. Jonli: production Postgres'da
  `CREATE SCHEMA evil; evil.schema_migrations('seed/x.sql')` + `DATABASE_URL=...&options=-c search_path=evil,public` →
  `dev-pg-server` ishga tushdi va `555000111` uchun imzosiz superadmin JWT berdi (`demoDb=true` → foydalanuvchi
  tekshiruvi o'tkazib yuboriladi, login esa `public.users` ni o'qiydi).
- **Ta'sir:** production bazada DDL huquqi + ataylab tuzilgan URL kerak — TASK-024 B2 ("himoyani ataylab o'chirish")
  bilan bir sinf. Supabase'ga o'xshash `auth.users` holati fail-closed (42703). Tasodifiy ishga tushish ehtimoli yo'q.
- **Tavsiya:** `demoData.js` so'rovlarida `public.schema_migrations` / `public.users` ni aniq yozish (XS, mavjud testlar
  o'zgarmaydi). Ixtiyoriy.
- **Kim:** backend-engineer. **Muddat:** keyingi `demoData.js` o'zgarishida.

### SEC-R26-02 — Uptime zaxirasi: toleranssiz solishtirish va platforma monotonligi tekshirilmagan · **Info**
- **Dalil:** `backend/src/db/pgliteLock.js:70` `os.uptime() < owner.uptimeAtStart` (qat'iy, tolerans yo'q). Jonli:
  `uptimeAtStart = hozirgi + 0.5 s` + tirik pid → olindi (`boot`). `os.uptime()` macOS/Windows'dagi manbasi (libuv)
  sandbox'da tekshirib bo'lmadi; Linux'da (`boot_id` bor) bu yo'l ishlatilmaydi.
- **Ta'sir:** faqat macOS/Windows. Agar `os.uptime()` biror platformada soniya chegarasida yoki uyqu/NTP tufayli bir
  lahza kamaysa, tirik qulf "oldingi boot" deb olinishi mumkin (ehtimoli juda past). Teskari tomoni (xavfsiz): server
  boot'dan tez keyin ishga tushgan bo'lsa (kichik `uptimeAtStart`), reboot aniqlanmaydi → pid qayta ishlatilgan bo'lsa
  rad + qo'lda o'chirish (backend savoli (4)).
- **Tavsiya (ixtiyoriy):** kichik tolerans (`os.uptime() + 5 < owner.uptimeAtStart`); macOS'da `sysctl
  kern.bootsessionuuid` ni `bootId` sifatida ishlatish (boot_id ekvivalenti). `1e308` kabi buzilgan qiymatlar faylga
  yozish huquqini talab qiladi — alohida himoya kerak emas.
- **Kim:** backend-engineer. **Muddat:** PGlite macOS/Windows'da odatiy ishlatilishidan oldin.

### SEC-R26-03 — Legacy `dev:pg` demo bazasi seed belgisisiz: yo'l "tiqilib" qolishi va chalkash xato matni · **Info**
- **Dalil:** `backend/scripts/setup-local-db.js` seed'ni qo'llaydi, lekin `schema_migrations`/`seed/%` yozmaydi
  (jonli: `to_regclass('public.schema_migrations')` = NULL). Bunday bazaga seed'dan tashqari bitta foydalanuvchi qo'shilsa
  (jonli: `INSERT … 777000111`) → `dev-pg-server` exit 1 ("1 ta haqiqiy foydalanuvchi"), `db:reset-local --yes` ham
  rad (TASK-024 dan beri) → faqat qo'lda `dropdb`. Xato sarlavhasi `productionDataMessage` dan: "demo rejimi … demo seed
  qo'llanmadi" va `npm run demo` / compose maslahatlari — dev-pg-server uchun noaniq.
- **Ta'sir:** xavfsizlik emas (fail-closed), faqat legacy dev yo'lining qulayligi. dev-pg login foydalanuvchi
  yaratmaydi, shuning uchun faqat qo'lda SQL bilan yuzaga keladi.
- **Tavsiya:** `setup-local-db.js` `schema_migrations` yaratib `seed/<fayl>` yozsin (start.js `migrate({demo:true})` bilan
  bir xil); dev-pg-server o'z sarlavha qatorini chiqarsin (`dev-pg-server: bu baza production …`) va matn tanasini
  qayta ishlatsin. Yoki dev-pg-server'ni legacy tozalash (TASK-019/020) bilan olib tashlash.
- **Kim:** backend-engineer. **Muddat:** legacy tozalash bilan / ixtiyoriy.

### SEC-R26-04 — Operatsion gigiena: reset EOF'da exit 0; test yordamchisi image'da · **Info**
- **Dalil:** `backend/scripts/reset-data.js:50-53` — stdin yopiq bo'lsa `rl.question` hech qachon javob bermaydi,
  jarayon "Bekor qilindi" siz **exit 0** bilan tugaydi (jonli: `</dev/null`, bayroq bilan, baza joyida). `Dockerfile:10`
  `COPY backend backend` — `backend/test/**` (shu jumladan `helpers/pgliteAsPgPool.js`) image'ga tushadi.
- **Ta'sir:** hech narsa o'chirilmaydi (xavfsiz), lekin avtomatlashtirilgan skript "reset muvaffaqiyatli" deb o'ylashi
  mumkin. Yordamchi faqat `-r` bilan ishlaydi — inert.
- **Tavsiya:** `rl.on('close')` da javob bo'lmasa `resolve('')` → "Bekor qilindi" + `exitCode = 1`. `.dockerignore` ga
  `backend/test` qo'shish. Ixtiyoriy.
- **Kim:** backend-engineer / devops. **Muddat:** ixtiyoriy.

---

## 4. Backend savollariga javoblar

**(1) `reset` o'qib bo'lmaydigan bazani bayroqsiz rad etadi — OK?** Ha. Tekshirib bo'lmagan baza production bo'lishi
mumkin; qaytarib bo'lmaydigan o'chirishda xavfsiz tomon to'g'ri. Xato matni sababni va bayroqni aniq aytadi; tipik
holatlar (PGlite versiya almashinuvi, buzilgan papka) uchun bayroq bilan chiqish yo'li bor. Jonli tasdiqlandi.

**(2) `--i-understand-production` nomi va `--yes` bilan prompt o'tkazib yuborilishi — OK?** Ha. Nom aniq va uzun, faqat
aniq argument sifatida qabul qilinadi (`=yes`, katta harf, env, `--` siz npm varianti — hammasi rad, jonli). Ikki aniq
bayroq birga = ongli qaror; o'chirishdan oldin ⚠️ ogohlantirish chiqadi, qulf server ishlab turganda baribir to'sadi.
Interaktiv rejimda (bayroq, `--yes` siz) prompt "DIQQAT: bu PRODUCTION baza" deydi — yaxshi. Avtomatlashtirishda bu
kombinatsiya ishlatilishi kerak, shuning uchun qo'shimcha "nomni yozib tasdiqlash" talab qilish shart emas.

**(3) dev-pg-server `productionDataMessage` matnini qayta ishlatishi — alohida matn kerakmi?** Xavfsizlik nuqtai nazaridan
shart emas (rad qilish to'g'ri, sabablar aniq). Qulaylik uchun dev-pg-server o'z sarlavha qatorini qo'shsin — hozirgi
matn "demo seed qo'llanmadi" va `npm run demo`/compose ni tavsiya qiladi, dev-pg yo'li uchun chalkash (SEC-R26-03, Info).

**(4) Eski qulf (`uptimeAtStart` yo'q) + tirik qayta ishlatilgan pid → qo'lda o'chirish — qabul qilinadimi?** Ha. Bu
xavfsiz tomon (ikki yozuvchi emas, rad), faqat macOS/Windows'dagi TASK-024 formatidagi qulflarga tegishli (Linux
qulflarida `bootId` bor va u hal qiladi), bir martalik o'tish holati. Xato matnida `ps -p <pid>` maslahati va fayl
yo'li bor.

---

## 5. Verdikt

**approve.**

TASK-026 maqsadlari bajarildi va jonli (PGlite + haqiqiy Postgres) tasdiqlandi; mavjud testlar zaiflashtirilmagan,
yangi qoidalarga to'g'ri moslashtirilgan; test yordamchisi production yo'liga ulanmagan; avvalgi kafolatlar saqlangan.
Yangi topilmalar faqat Info (SEC-R26-01..04) — ixtiyoriy, keyingi tegishli o'zgarishda. Ochiq qoladi (avvalgi):
SEC-R24-05 (Info), SEC-R23-04, SEC-R23-06.

RISK_REGISTER uchun taklif (project-manager): R-020 da SEC-R24-01/02/03 "yopildi (TASK-026)" deb belgilansin; qoldiq
sifatida faqat ataylab buzish (SEC-R24-04, SEC-R26-01) va legacy dev-pg yo'li (SEC-R23-04/06, SEC-R26-03) qayd etilsin.
