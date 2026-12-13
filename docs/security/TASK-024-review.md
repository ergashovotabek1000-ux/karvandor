# TASK-024 — Xavfsizlik tekshiruvi (security-engineer)

- Ko'rib chiqilgan: `a655fcb..0436472`, branch `claude/pm-baseline-etidry`
  - `eaac036` atomar eskirgan PGlite qulfini egallash, boot'ga bog'liq eskirish, `reset` qulf oladi (SEC-R23-02, SEC-R23-05)
  - `8723395` demo rejimi production bazani rad etadi; seed telegram_id oralig'i belgisi (SEC-R23-01, SEC-R23-03)
  - `0436472` hujjat: PGlite faqat bitta host, demo uchun alohida compose loyiha, testlar 112
- Avvalgi shartlar: `docs/security/TASK-023-review.md` (SEC-R23-01/02/03/05)
- Usul: kodni o'qish + alohida klonda (`scratchpad/sec024b`, `0436472`) haqiqiy `start.js` / skriptlar bilan jonli sinov
  (PGlite, `KARVANDOR_BOTS=off`, tasodifiy JWT_SECRET, haqiqiy formatdagi soxta bot tokeni). Qulf uchun alohida poyga
  skriptlari. Postgres serverini bu sandbox'da ishga tushirib bo'lmadi (`postgres` foydalanuvchisi scratch papkaga
  kira olmaydi) — `DATABASE_URL` yo'li kod bo'yicha tekshirildi (PGlite bilan bir xil `findProductionData` /
  `markProduction`). Jonli Supabase yoki production'ga murojaat qilinmadi. Ishga tushirilgan barcha jarayonlar to'xtatildi.
- Testlar: `task024.*`, `pgliteLock`, `demoData.production`, `devPgServer`, `env` — 33/33 o'tdi. To'liq to'plamni QA yuritadi.

**Verdikt: approve with conditions (shartli tasdiq).** SEC-R23-01, SEC-R23-02, SEC-R23-03, SEC-R23-05 yopildi —
SEC-R23-01 jonli qayta ishlab chiqarish endi 3-qadamda to'xtaydi va hech narsa seed qilinmaydi. Yangi topilmalar:
uchta **Past** (demo yo'nalishidagi ikkita chetki kirish nuqtasi va boot-vaqt zaxira mantiqi) va ikkita **Info**.
Bloklovchi (Yuqori/O'rta) topilma yo'q.

---

## 1. Avvalgi shartlar holati

| ID | Holat | Dalil |
|----|-------|-------|
| SEC-R23-01 (O'rta) | **Yopildi** (`start.js`, `migrate({demo:true})`, `reset-local-db.js`). Qoldiq Past → SEC-R24-01, SEC-R24-02 | 2.1 |
| SEC-R23-02 (Past) | **Yopildi** (shu host: atomar egallash, poygada 0/75 raund ikki ega). Boshqa host — hujjatlashtirilgan cheklov | 2.2 |
| SEC-R23-03 (Past) | **Yopildi** (`demoData.js` 3-belgi, seed fayllari oralig'i testda) | 2.1, 2.4 |
| SEC-R23-05 (Past) | **Yopildi** (`reset-data.js` qulf oladi; boot_id). Qoldiq Past → SEC-R24-03 | 2.2 |

---

## 2. Tekshiruv tafsilotlari

### 2.1 SEC-R23-01: demo rejimi production bazada

**Jonli qayta ishlab chiqarish (TASK-023 1–4 qadamlari, yangi kod):**

| Qadam | Natija |
|-------|--------|
| 1. `KARVANDOR_DATA_DIR=d4 npm start` (production, toza baza) | Ishga tushdi, migratsiyalar; `schema_migrations` ga `mode/production` yozildi |
| 2. `create-superadmin.js --telegram-id 555000111 --name "Real Owner"` | ✅ yaratildi |
| 3. `npm run demo` (`start.js --demo`) | **exit 1**: `demo rejimi PRODUCTION bazada ishga tushmaydi (SEC-R23-01)` — sabablar: production belgisi + 1 ta haqiqiy foydalanuvchi |
| Baza holati | `schema_migrations`: `mode/production` bor, **`seed/%` yo'q**; `users`: faqat 555000111. Qulf fayli qolmadi |
| 4. Imzosiz login | Server ishga tushmagani uchun mumkin emas |

**Muhit o'zgaruvchilari kombinatsiyalari** (hammasi d4 da): `KARVANDOR_MODE=demo`, `=DEMO`, `=' demo '` +
`NODE_ENV=development`, `KARVANDOR_MODE=demo NODE_ENV=production` → hammasi **rad** (tekshiruv rejimga bog'liq, `NODE_ENV`
ga emas). `--demo` + `KARVANDOR_MODE=production` → ziddiyat xatosi.

**Chetlab o'tish urinishlari:**

| # | Urinish | Natija |
|---|---------|--------|
| B1 | `mode/production` qo'lda o'chirildi | **Rad** — "1 ta haqiqiy foydalanuvchi" (ikkinchi belgi ishlaydi) |
| B2 | Belgi o'chirildi + qo'lda `INSERT schema_migrations('seed/fake.sql')` | Demo ishga tushdi, seed yozildi, `555000111` imzosiz **superadmin JWT (200)**. Ikki ataylab SQL buyrug'i kerak — bu "himoyani o'chirish", operator xatosi emas → SEC-R24-04 (Info) |
| B3 | Toza demo baza → qo'lda SQL bilan haqiqiy superadmin (`555000222`) → demo qayta | Demo ishga tushdi, `555000222` imzosiz **superadmin JWT (200)**. Dizayn bo'yicha (savol (a)) → 4-bo'lim |
| B4 | Demo baza → `create-superadmin --additional` (PGlite) | Superadmin **yaratildi** (rad etilmadi), belgi yozildi → keyingi demo ham, production ham rad etadi: baza "tiqilib" qoladi (xavfsiz tomonga). Postgres/Docker'da esa ishlab turgan demo server ostida — SEC-R24-01 |
| B5 | `migrate(db, {demo:true})` to'g'ridan-to'g'ri | `localDb.js:55` `assertDemoAllowed` — `schema_migrations` yaratilishidan oldin, `PRODUCTION_DATABASE` xatosi (test `task024.demoGuard.test.js:149`) |
| B6 | `reset-local-db.js` (Postgres) | `findProductionData` `DROP SCHEMA` dan oldin, `NODE_ENV`/localhost tekshiruvlaridan keyin (kod: `reset-local-db.js:35-41`) |
| B7 | `DATABASE_URL` yo'li (start.js) | Bir xil `findProductionData` (`start.js:121`); Postgres'da `migrate()` `schema_migrations` yaratadi → production har startda belgi yozadi (`start.js:129`). Kod bo'yicha to'g'ri |
| B8 | `dev-pg-server.js` (demo, imzosiz login, ixtiyoriy `DATABASE_URL`) | **Tekshiruv yo'q** → SEC-R24-02 |
| B9 | `create-superadmin --telegram-id 900000500` (seed oralig'i) production bazada | Yaratildi; keyingi `npm start` o'zini **rad etadi** ("1 ta foydalanuvchi demo seed Telegram ID oralig'ida") → SEC-R24-01 |
| B10 | `setup-local-db.js` | Faqat bo'sh bazada (`companies` yo'q) ishlaydi — production bazaga yozmaydi |

Belgi yozilish tartibi to'g'ri: production'da `findDemoData` → `migrate` → `markProduction`; demo bazada production
avval rad etiladi, shuning uchun demo bazaga production belgisi start.js orqali tushmaydi. `markProduction` crash bilan
yozilmay qolsa ham haqiqiy foydalanuvchilar tekshiruvi qoladi.

### 2.2 PGlite qulfi (SEC-R23-02, SEC-R23-05)

**Poyga sinovlari** (har raundda 8 parallel jarayon, qulfni 0.8 s ushlab turadi; egalar fayl orqali sanaldi):

| Holat | Raund | 2+ ega | 0 ega | Qolgan marker |
|-------|-------|--------|-------|---------------|
| O'lik pid, shu host, shu boot | 30 | **0** | 0 | 0 |
| Boshqa host qulfi (server, `trustForeignHost`) | 30 | **0** | 0 | 0 |
| Bo'sh (0 bayt) qulf fayli (server) | 15 | **0** | 0 | 0 |

(TASK-023 da: o'lik pid 1/30, boshqa host 3/10 raundda 2 ega edi.) `removeStaleLock` (`pgliteLock.js:142-163`) to'g'ri:
marker nomi eskirgan mazmun xeshiga bog'langan, `wx` bilan faqat bittasi oladi; qulf faylini o'chira oladigan yagona
boshqa yo'l — xuddi shu mazmunni ko'rgan va xuddi shu markerni talab qiladigan jarayon; yangi qulflarda `nonce` bor,
shuning uchun eski mazmun qayta paydo bo'lmaydi. `createLockFile` (tmp + `link`) yarim yozilgan qulf oynasini yopadi.

**Chetki holatlar (to'g'ridan-to'g'ri `acquirePgliteLock`):**

| Holat | Natija |
|-------|--------|
| Tirik boshqa host qulfi, server | **Olindi** + ogohlantirish (bitta host cheklovi). Hujjatlashtirilgan (SETUP.md, ishga-tushirish.md) — qabul |
| Tirik boshqa host qulfi, operator skripti | Rad |
| Crash oynasi: eskirgan qulf + o'lik pid'li marker | Darhol rad, xatoda ikkala fayl yo'li (savol (b)) |
| Crash oynasi: marker pid qayta ishlatilgan (tirik) | ~0.4 s kutib rad |
| Crash: qulf o'chirilgan, faqat marker qolgan | Olindi (eski marker o'chirilmay qoladi — kosmetik, SEC-R24-04) |
| Tirik pid, shu `boot_id` | Rad, xatoda `ps -p` maslahati va faylni o'chirish yo'li (SEC-R23-05 ergonomikasi yopildi) |
| Tirik pid, boshqa `boot_id` | Olindi (boot'dan oldingi qulf) — to'g'ri |
| `bootId` yo'q, `bootTime` −4 daq, tirik pid | Rad |
| `bootId` yo'q, `bootTime` −6 daq, tirik pid (soat sakrashi simulyatsiyasi) | **Olindi** → SEC-R24-03 |
| Symlink → `/etc/hostname` (server) | Olindi, faqat symlink o'chirildi, nishon fayl joyida; mazmun chiqarilmadi |
| Symlink → boshqa JSON fayl | Olindi, nishon fayl o'zgarmadi |
| Osilgan symlink | 20 urinishdan keyin rad (DoS — faqat data papkasiga yozish huquqi borlar uchun, ular bazani ham o'zgartira oladi) |

`reset-data.js` endi `acquirePgliteLock({role:'reset'})` oladi va o'chirishdan keyin bo'shatadi (test
`task024.lock.test.js:40` — ishlab turgan server ostida rad, to'xtagach ishlaydi).

### 2.3 Sirlar / regressiyalar

- Yangi xato matnlari faqat pid, host, rol, vaqt, fayl yo'lini ko'rsatadi; DB manzili, tokenlar, qulf mazmuni chiqmaydi.
  Testlardagi tokenlar soxta (`7000000001:AAH` + `a`×32). Diff'da haqiqiy sir yo'q.
- TASK-018/022/023 kafolatlari saqlangan: production `ALLOW_INSECURE_DEV_AUTH`/`SD_DEMO_TOOLS` rad (`start.js` o'zgarmagan
  qismi), `findDemoData` hali production'dan oldin ishlaydi va kuchaytirildi (3-belgi), `create-superadmin` atomar insert +
  audit o'zgarmagan (faqat oxiriga `markProduction`, `create-superadmin.js:88`), qulf hali ham `create-superadmin` va
  serverda olinadi. Mavjud testlar o'zgartirilmagan, ikkita yangi test fayli qo'shilgan.
- Hujjatlar: `docker compose -p karvandor-demo` (alohida volume) tavsiyasi, "Docker = faqat Postgres" va bitta host
  cheklovi aniq yozilgan.

### 2.4 SEC-R23-03

`findDemoData` (`demoData.js:55-58`) UUID seed prefiksida bo'lmagan, lekin `telegram_id` 900000000–900000999 bo'lgan
foydalanuvchilarni topadi; production rad etadi (test `task024.demoGuard.test.js:86`; jonli B9 ham shu belgini ko'rsatdi).
Seed fayllari oraliqdan chiqmasligi testda (`:70`). Oraliq bitta konstanta (`SEED_TELEGRAM_ID_RANGE`).

---

## 3. Yangi topilmalar

### SEC-R24-01 — `create-superadmin` demo bazani va seed Telegram ID oralig'ini rad etmaydi · **Past**
- **Dalil:** `backend/scripts/create-superadmin.js:44-88` — `findDemoData` chaqirilmaydi, ID tekshiruvi faqat
  `/^[1-9]\d{4,14}$/`. Jonli: (B4) demo bazada `--additional` bilan haqiqiy superadmin yaratildi; (B9) production bazada
  `--telegram-id 900000500` qabul qilindi, keyingi `npm start` exit 1.
- **Ta'sir:** Postgres/Docker demo'da (`docker compose -p karvandor-demo exec backend node scripts/create-superadmin.js`)
  qulf yo'q, demo server tekshiruvni faqat startda qiladi → yangi **haqiqiy** superadmin keyingi qayta ishga tushirishgacha
  imzosiz login bilan ochiq (SEC-R23-01 ta'sirining kichik qoldig'i, operator xatosi talab qiladi; kod bo'yicha). PGlite'da
  qulf buni to'sadi, natija faqat "tiqilgan" baza. B9 — o'z-o'zini DoS (production ishga tushmaydi, sababi chalkash).
- **Tavsiya:** `createSuperadmin` boshida `findDemoData(db)` bo'sh bo'lmasa rad etsin ("bu demo baza; production uchun
  alohida baza"); `SEED_TELEGRAM_ID_RANGE` ichidagi ID'larni rad etsin. Ikki test.
- **Kim:** backend-engineer. **Muddat:** haqiqiy ma'lumotli birinchi production'dan oldin (XS).

### SEC-R24-02 — `dev-pg-server.js` imzosiz demo login'ni production tekshiruvisiz ochadi · **Past**
- **Dalil:** `backend/scripts/dev-pg-server.js:24-38,68` — `KARVANDOR_MODE=demo` + `ALLOW_INSECURE_DEV_AUTH=true` bilan
  istalgan `DATABASE_URL` ga ulanadi, `findProductionData` chaqirilmaydi; login `users.telegram_id` bo'yicha istalgan
  foydalanuvchiga JWT beradi; CORS istalgan Origin'ni aks ettiradi (SEC-R23-06). Kod bo'yicha (Postgres sandbox'da yo'q).
- **Ta'sir:** dasturchi `DATABASE_URL` ni production Postgres'ga (port-forward, nusxa) qo'yib dev-pg-server'ni ishga
  tushirsa — haqiqiy superadmin sifatida imzosiz kirish (localhost'da, CORS orqali drive-by ham). Seed yozilmaydi, lekin
  kirish ta'siri SEC-R23-01 bilan bir xil. Uchta aniq bayroq kerak va standart 127.0.0.1 → Past.
- **Tavsiya:** ishga tushishda `findProductionData(pool)` → topilsa `productionDataMessage` bilan exit 1 (start.js bilan
  bir xil); `devPgServer.test.js` ga test. Yoki skriptni legacy tozalash (TASK-019/020) bilan olib tashlash.
- **Kim:** backend-engineer. **Muddat:** keyingi backend o'zgarishida.

### SEC-R24-03 — `boot_id` bo'lmagan tizimda soat sakrashi tirik qulfni "boot'dan oldingi" deb oladi · **Past**
- **Dalil:** `backend/src/db/pgliteLock.js:61-66,79` — `fromPreviousBoot` `pidAlive` dan **oldin** tekshiriladi; `boot_id`
  bo'lmasa `bootTime = Date.now() - os.uptime()*1000` (devor soati) bilan solishtiriladi. Simulyatsiya: tirik pid,
  `bootId` yo'q, `bootTime` 6 daqiqa oldin → **ACQUIRED** (ikki yozuvchi).
- **Ta'sir:** macOS/Windows (Linux'da `/proc/sys/kernel/random/boot_id` doim bor, Docker ham) — server ishlab turganda
  devor soati 5 daqiqadan ko'p oldinga sursa (qo'lda o'zgartirish, NTP katta tuzatish, VM tiklanishi) ikkinchi jarayon
  (`create-superadmin`, `reset`, ikkinchi `npm start`) tirik qulfni oladi → `reset` server ostidan bazani o'chiradi yoki
  yozuvlar jim yo'qoladi. Ehtimoli past, faqat lokal/dev.
- **Tavsiya:** fallback'ni monoton qiling: qulfga `uptimeAtStart = os.uptime()` yozilsin; `bootId` bo'lmaganda "oldingi
  boot" faqat `os.uptime() < owner.uptimeAtStart` bo'lsa (bitta boot ichida uptime faqat o'sadi; soatga bog'liq emas).
  Aks holda — `pidAlive` tekshiruviga tushsin (xavfsiz tomon: rad + qo'lda o'chirish maslahati). Test: tirik pid, soat
  siljigan, `uptimeAtStart` hozirgidan kichik → rad.
- **Kim:** backend-engineer. **Muddat:** PGlite macOS/Windows'da odatiy ishlatilishidan oldin yoki keyingi qulf o'zgarishida.

### SEC-R24-04 — Ataylab buzilgan belgilar va qoldiq marker fayllari · **Info**
- **Dalil:** B2 (belgi o'chirish + soxta `seed/%` qatori → demo production bazada ishlaydi); B3 (demo bazaga SQL bilan
  haqiqiy foydalanuvchi — `demoData.js:82-84` `demoDb` bo'lsa foydalanuvchi tekshiruvi o'tkazib yuboriladi); qulf
  egallangandan keyin eski boshqa marker (`pglite.lock.takeover-*`) o'chirilmay qoladi.
- **Ta'sir:** B2/B3 bazaga to'g'ridan-to'g'ri SQL huquqi va ataylab harakat talab qiladi — kod himoyasi chegarasidan
  tashqarida. Marker — kosmetik.
- **Tavsiya:** hujjatda "demo bazaga haqiqiy odamlarni qo'shmang; demo bazadagi har bir foydalanuvchi imzosiz kira oladi"
  jumlasi (hakaton.md). Ixtiyoriy: qulf olingandan keyin o'lik egali eski markerlarni tozalash.
- **Kim:** docs / backend-engineer (ixtiyoriy).

### SEC-R24-05 — Hard link'siz fayl tizimida bo'sh qulf oynasi qolgan · **Info**
- **Dalil:** `pgliteLock.js:123-133` — `link` `EPERM/ENOTSUP` bersa oddiy `openSync('wx')` + `writeSync`; bu oraliqda bo'sh
  fayl `parse` → `null` → "o'qib bo'lmaydigan" → server (`trustForeignHost`) uni egallaydi.
- **Ta'sir:** faqat hard link'ni qo'llamaydigan FS (ba'zi FUSE/tarmoq/vfat) + bir vaqtda ikki server start. Hujjat bunday
  joylarni (umumiy volume/NFS) taqiqlaydi.
- **Tavsiya:** bo'sh/buzilgan, `mtime` yangi (< 5 s) qulfni "band" deb qayta urinish. Ixtiyoriy.

---

## 4. Backend savollariga javoblar

**(a) Haqiqiy foydalanuvchi tekshiruvi faqat demo bo'lmagan bazada — qabul qilinadimi?** Ha. Demo bazada UI orqali
qo'shilgan xodimni qo'lda SQL bilan qo'shilgan "haqiqiy" odamdan kod ajrata olmaydi; tekshiruvni demo bazaga ham qo'llash
demo'ni buzadi. Asosiy xavf (production bazaga demo) belgi + foydalanuvchi tekshiruvi bilan yopilgan. Qoldiq — operator
haqiqiy odamni demo bazaga qo'shishi: hujjat bilan (SEC-R24-04) va `create-superadmin` ni demo bazada rad etish bilan
(SEC-R24-01) yopiladi.

**(b) Crash'dan keyin qolgan takeover markeri → xavfsiz to'xtash, 2 faylni qo'lda o'chirish — yetarlimi?** Ha. Oyna
mikrosoniyalar (marker yaratish → qayta o'qish → o'chirish), natija rad (ikki yozuvchi emas), xato matnida ikkala fayl yo'li
aniq. Avtomatik tiklash yangi atomarlik muammosini olib keladi — kerak emas. Kichik yaxshilash: markerga ham `bootId`
yozilsa, reboot'dan keyin pid qayta ishlatilgan holatda ham darhol aniq xato beriladi (ixtiyoriy).

**(c) `boot_id` yo'q tizimlarda 5 daqiqalik boot-vaqt zaxirasi — OK?** Pid qayta ishlatilishi uchun maqsad to'g'ri, lekin
devor soatiga bog'liqlik tirik qulfni olish xavfini beradi (SEC-R24-03, Past). Zaxirani kattalashtirish emas, monoton
`uptimeAtStart` tavsiya etiladi. Linux/Docker (asosiy deploy) ta'sirlanmaydi, shuning uchun bloklovchi emas.

**(d) Supabase'da `schema_migrations` bo'lmasligi mumkin → faqat foydalanuvchi tekshiruvi qoladi — qabul qilinadimi?** Ha.
Haqiqiy Supabase bazada haqiqiy foydalanuvchilar bor → `findProductionData` ikkinchi belgisi baribir rad etadi; hali
foydalanuvchisiz Supabase'ga demo seed yozilsa, u demo baza bo'ladi va production'ni `findDemoData` to'sadi. Qoldiq —
legacy `src/index.js` (`middleware/auth.js:60` `insecureDevAuthAllowed`) Supabase bilan uchta aniq bayroq
(`KARVANDOR_MODE=demo`, `NODE_ENV=development`, `ALLOW_INSECURE_DEV_AUTH=true`) qo'yilsa production tekshiruvisiz imzosiz
kirishga ruxsat beradi — bu SEC-R23-04 (legacy kirish nuqtasini olib tashlash, TASK-019/020) doirasida.

---

## 5. Verdikt

**approve with conditions.**

Shartlar:
1. **Haqiqiy ma'lumotli birinchi production'dan oldin:** SEC-R24-01 (XS).
2. **Keyingi backend o'zgarishida:** SEC-R24-02 (XS) yoki dev-pg-server'ni legacy tozalash bilan olib tashlash.
3. **Keyingi qulf o'zgarishida / PGlite macOS-Windows'da odatiy bo'lishidan oldin:** SEC-R24-03.
4. Ixtiyoriy: SEC-R24-04 (hujjat jumlasi), SEC-R24-05. Ochiq qoladi (avvalgi): SEC-R23-04, SEC-R23-06.

RISK_REGISTER uchun taklif (project-manager): R-020 da SEC-R23-01 "yopildi (TASK-024)" deb belgilansin; qoldiq sifatida
SEC-R24-01/02 (demo yo'nalishidagi chetki kirish nuqtalari) qayd etilsin.
