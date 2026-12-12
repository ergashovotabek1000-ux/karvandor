# TASK-018 — xavfsizlik ko'rigi (security-engineer)

**Ko'rilgan o'zgarish:** `a0030c8..85a3387` (branch `claude/pm-baseline-etidry`)
`23440e3` SEC-001 · `81c1cb8` SEC-002/003 · `e0d2ba3` SEC-004 · `85a3387` SEC-007
**Asos:** `docs/security/TASK-005-security.md`
**Usul:** `git diff a0030c8 85a3387` ni o'qib chiqdim, kirish nuqtalarini (`start.js`, `src/index.js`, `dev-pg-server.js`, Dockerfile,
docker-compose, `.env.example`, npm skriptlari, botlar) tekshirdim, scratch klonda aniq tekshiruvlar o'tkazdim
(production rejimidagi `start.js` ga HTTP so'rovlar, `webhookSecretOk`, `resolveMode`, `checkEnv`). To'liq test to'plamini
ishga tushirmadim (uni QA bajaradi).

**Verdikt: approve with conditions (shartli tasdiq).** Asl to'rtta topilmaning hujum yo'li yopilgan. Yangi topilmalarning
hammasi **Past**, bittasi ham Yuqori emas. Shartlar quyida, 4-bo'limda.

---

## 1. Holat jadvali

| ID | Holat | Qisqa asos |
|---|---|---|
| SEC-001 | **Yopildi** | Har bir standart yo'l endi production: `npm start`, Docker `CMD`, compose `${KARVANDOR_MODE:-production}`, `.env.example`. Demo faqat `KARVANDOR_MODE=demo` yoki `--demo` bilan yoqiladi. Qoldiq: SEC-R18-02, -03, -05 (Past) |
| SEC-002 | **Yopildi** | Router ulanmagan (`app.js:45`), cron o'chirilgan (`index.js:16`), modul boshqa hech qayerda import qilinmaydi. Production serverda `POST /api/smart-match/assign` → 404 ekanini tekshirdim |
| SEC-003 | **Yopildi (vaqtinchalik chora)** | Kod endi umuman ishga tushmaydi. Manba qoidasi va tenant testlari bo'yicha talab TASK-017 ga o'tadi (R-015 ochiq qoladi) |
| SEC-004 | **Yopildi** | Noma'lum foydalanuvchi yaratilmaydi (403). `is_active=false` bloklanadi. Bootstrap uchun imzo + haqiqiy ID kerak, namunaviy ID rad etiladi. Qoldiq: SEC-R18-04 (Past) |
| SEC-007 | **Yopildi** | Fail-closed, solishtirish doimiy vaqtda (sha256 + `timingSafeEqual`). Ikkala kirish nuqtasi production'da secretsiz ishga tushmaydi. Qoldiq: SEC-R18-01 (Past) |

---

## 2. Savollarga javoblar (dalillar bilan)

### 2.1 SEC-001: demo rejimi aniq so'ralmasdan yoqiladigan yo'l bormi?
- `start.js` → `lib/env.js` `resolveMode`: bo'sh yoki yo'q qiymat production bo'ladi. Noma'lum qiymat (`staging`, `0`) xato bilan
  to'xtaydi. `--demo` bilan `KARVANDOR_MODE=production` birga berilsa ham xato. Tekshirdim: `{KARVANDOR_MODE:'0'}` → error.
- Production rejimida `start.js:48-52` `ALLOW_INSECURE_DEV_AUTH=true` va `SD_DEMO_TOOLS=true` ni rad etib to'xtaydi va
  `NODE_ENV=production` ni majburan qo'yadi. Demo kalitlari faqat `isLocalEnv` bo'lganda ishlaydi (`lib/env.js:15-18`).
- Dockerfile `CMD ["node","backend/scripts/start.js"]` hech qanday argumentsiz. Compose esa `${KARVANDOR_MODE:-production}`.
  Ildizdagi `npm start` → `start.js`, `npm run demo` → `--demo`.
- **Production'da ALLOW_INSECURE_DEV_AUTH / SD_DEMO_TOOLS ni to'g'ridan-to'g'ri yoqib bo'ladimi?** Production deb aniqlangan
  joyda yo'q: `start.js` to'xtaydi, `index.js` ham to'xtaydi (`checkEnv`: `prod && ALLOW_INSECURE_DEV_AUTH` xato). **Lekin** legacy
  `src/index.js` (`npm start -w backend`, `npm run dev`) "production" ni faqat `NODE_ENV` bo'yicha aniqlaydi. `.env.example:67`
  esa `NODE_ENV=development` bilan keladi. Shu `.env` bilan serverda `ALLOW_INSECURE_DEV_AUTH=true` qo'yilsa, imzo tekshirilmaydi.
  Buning uchun `KARVANDOR_MODE` kerak emas, faqat ogohlantirish chiqadi. Bu ham aniq opt-in, lekin bitta kalit bilan → **SEC-R18-03**.
- `dev-pg-server.js` (o'zgarmagan): `NODE_ENV` ni development deb oladi va `SD_DEMO_TOOLS` standart `true`. U `.env` ni o'qimaydi va
  faqat lokal ishlatiladi. Bu TASK-018 ning regressiyasi emas.

### 2.2 SEC-002/003: legacy SRM to'liq ulanmaganmi?
- `grep checkSmartTimers|smartMatch` bo'yicha `services/smartMatch.js` va `routes/smartMatch.js` ni faqat ularning o'zi va test
  tilga oladi. `app.js`, `index.js`, `start.js`, `dev-pg-server.js`, `src/bots/gateway.js` va `bots/*` ularni import qilmaydi.
- Mijozdagi `shared/api-client.js:74-79` hali `/api/smart-match/*` ni chaqiradi. Bu endpoint 404 qaytaradi, ya'ni zararsiz,
  lekin tozalash kerak (backend/frontend).
- `freight_listings` ga boshqa yozuvchi faqat `/api/listings` (`companyCrud`): `requireCompany` + `scoped()`, PATCH/DELETE
  `company_id` bo'yicha cheklangan. Superadmin `company_id` ni body'da bera oladi, bu dizayn bo'yicha. Postgres funksiyalarida
  `freight_listings` ga yozish yo'q (`grep` faqat `001_initial_schema.sql` ni topdi).

### 2.3 SEC-004: noma'lum Telegram foydalanuvchi JWT olishi yoki yaratilishi mumkinmi?
- Legacy `middleware/auth.js:94-119`: foydalanuvchi topilmasa, bootstrap ID ga mos kelmagan har qanday holatda 403 `NOT_REGISTERED`
  qaytadi va insert yo'q. `:121-124`: `is_active === false` → 403.
- Yangi `telegramLogin.js:52-54`: `is_active IS NOT FALSE` bilan qidiradi, yo'q bo'lsa 404, avto-yaratish yo'q, `roleAllowed` bor.
  `start.js` serverida `POST /api/auth/telegram` (shuningdek `/API/AUTH/TELEGRAM`, oxirida `/`, `//`) avval shu yangi
  marshrutga tushadi. Legacy yo'lga yetib kelinsa ham u endi xavfsiz.
- Botlar foydalanuvchi yaratmaydi (`bots/*`, `src/bots/gateway.js` da `insert` yo'q).
- **Dizayn bo'yicha istisno:** `/api/v1/marketplace/register` imzolangan initData bilan noma'lum odamni `shop_owner` qilib yaratadi
  (`009:161-165`, kompaniyasiz, `mp_shop_of(p_ctx)` bilan cheklangan). Bu SEC-004 ni aylanib o'tish emas. Eslatma:
  `SHOP_BOT_TOKEN` berilmasa, admin bot imzosi ham qabul qilinadi (`roleApps.js:49-50`).
- **Bootstrap:**
  - imzo tekshiriladi: `!skipCheck` sharti bor, demo yoki insecure rejimda bootstrap yo'q (test bilan isbotlangan);
  - namunaviy `123456789` va raqam bo'lmagan qiymatlar rad etiladi (`superadminBootstrapId`);
  - musobaqa holati (race) xavfsiz: `users.telegram_id BIGINT UNIQUE` (`001:30`). Bir ID uchun faqat bitta qator yaratiladi,
    ikkinchi parallel insert 500 "Server xatoligi" qaytaradi va hech narsa oshkor qilmaydi;
  - kamchilik: bootstrap bir martalik emas va auditga yozilmaydi → **SEC-R18-04**;
  - timing: ID solishtirish `===` bilan, lekin ID sir emas, imzoning o'zi esa `timingSafeEqual` bilan tekshiriladi. Muammo yo'q.

### 2.4 SEC-007
- `webhook.js:15-20`: secret bo'sh, header satr emas yoki bo'sh bo'lsa `false` qaytadi. Ikkala qiymatning sha256 digesti
  `timingSafeEqual` bilan solishtiriladi: uzunlik teng, uzunlik ham oshkor bo'lmaydi. To'g'ri.
- Ishga tushishda: `start.js` production rejimida `webhookSecretProblem` tekshiriladi. `index.js` da esa `checkEnv`
  (`NODE_ENV=production` bo'lsa xato) ishlaydi. Ikkalasini testlar qamraydi. Production `start.js` serverida secretsiz
  `POST /webhook/driver` → 403 ekanini tekshirdim.
- Qoldiq: kuch tekshiruvi faqat ishga tushishda bor. Ish vaqtida esa har qanday bo'sh bo'lmagan qiymat qabul qilinadi →
  **SEC-R18-01**.

### 2.5 Regressiyalar
- Xato xabarlari: `NOT_REGISTERED` va `INACTIVE` faqat imzoni o'zi tasdiqlagan Telegram egasiga qaytadi. Production'da bu orqali
  foydalanuvchilarni sanab chiqib bo'lmaydi. 500 xatolar umumiy matn qaytaradi.
- Demo bo'yicha maslahatlar ("npm run demo") faqat server konsoliga chiqadi. `config.js` faqat `demo:false/true` beradi, bu avval
  ham shunday edi.
- Testlar: `fakeSupabase` faqat bazani almashtiradi. Imzo, `superadminBootstrapId`, `webhookSecretOk` va `resolveMode` haqiqiy
  kod bilan tekshiriladi. `start.js` va `index.js` testlari haqiqiy jarayon sifatida ishga tushiriladi. Tekshiruvning o'zini
  mock bilan chetlab o'tadigan test topmadim.
- Yangi muammo: `.env.example` dagi `KARVANDOR_MODE=production` va `npm run demo` bir-biriga zid → **SEC-R18-02**.

---

## 3. Topilmalar

### SEC-R18-01 — Ish vaqtida webhook secretining kuchi tekshirilmaydi: ommaga ma'lum namuna qabul qilinadi · **Past**
- **Dalil:** `backend/src/api/routes/webhook.js:15-20` faqat `!expected` ni tekshiradi. Scratch klonda:
  `webhookSecretOk('random_webhook_secret_string','random_webhook_secret_string') → true`, `webhookSecretOk('a','a') → true`.
  `checkEnv({NODE_ENV:'development', ..., WEBHOOK_SECRET:'random_webhook_secret_string'}).errors → []`. Eski `.env` fayllarda shu
  namuna qolgan (avvalgi `.env.example:80`).
- **Ta'sir:** demo `start.js` yoki `NODE_ENV≠production` bilan ishlayotgan `index.js` da (eski namuna `NODE_ENV=development` edi)
  hujumchi namunaviy secret bilan soxta `/sos` yuborishi mumkin. Haqiqiy production yo'li bunga ta'sir qilmaydi.
- **Tavsiya:** `webhookSecretOk` ichida `webhookSecretProblem(env)` null bo'lmasa `false` qaytarish (fail-closed). Yoki
  `/webhook` ni butunlay uzish (6-bo'lim, 3-savol).
- **Egasi:** backend-engineer · **Hajm:** XS

### SEC-R18-02 — `.env.example` dagi `KARVANDOR_MODE=production` `npm run demo` ni buzadi va demoni `.env` ga yozishga undaydi · **Past**
- **Dalil:** `cp .env.example .env && npm run demo` → `❌ --demo va KARVANDOR_MODE=production bir-biriga zid` (scratch klonda
  qaytarildi). Tabiiy "yechim" — `.env` ga `KARVANDOR_MODE=demo` yozish. Docker-compose esa shu `.env` ni ham interpolatsiya
  (`${KARVANDOR_MODE:-production}`), ham `env_file` sifatida o'qiydi.
- **Ta'sir:** shu `.env` serverga ko'chirilsa, `docker compose up` jim turib demo rejimida (imzosiz kirish bilan) ishga tushadi.
  Bu SEC-001 ning aynan o'zi, faqat foydalanish qulayligi orqali qaytgan.
- **Tavsiya:** `.env.example` da qatorni izohga aylantirish (`# KARVANDOR_MODE=production`), chunki standart baribir production.
  Hujjatda demo faqat `npm run demo` orqali, `.env` orqali emas, deb yozish.
- **Egasi:** backend-engineer (fayl), project-manager (hujjat) · **Hajm:** XS

### SEC-R18-03 — Legacy `src/index.js` yo'lida production faqat `NODE_ENV` ga bog'liq, namunadagi standart esa `development` · **Past**
- **Dalil:** `.env.example:67` `NODE_ENV=development`. `lib/env.js:15` va `:46` `prod = NODE_ENV==='production'`.
  `src/index.js:8` faqat `assertSafeEnv` ni chaqiradi. Natijada `NODE_ENV=development` + `ALLOW_INSECURE_DEV_AUTH=true` (yoki
  `SD_DEMO_TOOLS=true`) bilan imzo tekshirilmaydi yoki demo vositalari yoqiladi, `KARVANDOR_MODE` esa kerak bo'lmaydi.
  WEBHOOK, Supabase va bot tokeni xatolari ogohlantirishga aylanadi.
- **Ta'sir:** hozircha bu aniq opt-in talab qiladi. Lekin "bitta kalit" bilan xavfsizlik pasayadi va bu `start.js` qoidasiga
  (demo faqat KARVANDOR_MODE bilan) mos emas.
- **Tavsiya:** `.env.example` da `NODE_ENV` qatorini izohga aylantirish yoki `production` qilish. `insecureDevAuthAllowed` va
  `demoToolsEnabled` qo'shimcha ravishda `KARVANDOR_MODE==='demo'` (start.js qo'yadi) yoki aniq lokal belgi talab qilsin. Uzoq
  muddatda `index.js` legacy yo'lini olib tashlash (SEC-006).
- **Egasi:** backend-engineer · **Hajm:** S

### SEC-R18-04 — Superadmin bootstrap bir martalik emas va auditga yozilmaydi · **Past**
- **Dalil:** `middleware/auth.js:100-112`: shart faqat "shu `telegram_id` bilan qator yo'q". Boshqa superadmin bor-yo'qligi
  tekshirilmaydi, `audit_logs` ga yozuv yo'q. Initdata uch bot tokenidan (admin/driver/cargo) istalgani bilan qabul qilinadi.
- **Ta'sir:** kirishni bekor qilish uchun superadmin qatori o'chirilsa, `SUPERADMIN_TELEGRAM_ID` hali `.env` da bo'lsa, keyingi
  kirishda u qayta yaratiladi. Bu jim turib sodir bo'ladi va izi qolmaydi. (Faolsizlantirilgan qator esa to'g'ri bloklanadi.)
- **Tavsiya:** bootstrap faqat `superadmin` soni 0 bo'lganda ishlasin va yaratilish logga yozilsin. Yaxshiroq yo'l: legacy
  bootstrap'ni olib tashlab, birinchi superadminni operator skripti bilan yaratish (6-bo'lim, 2-savol).
- **Egasi:** backend-engineer · **Hajm:** S

### SEC-R18-05 — Demo rejimini ommaviy tarmoqqa chiqarishdan himoya yo'q (TASK-005 tavsiyasining qolgan qismi) · **Past**
- **Dalil:** demo'da `HOST` standart `0.0.0.0` (`start.js`), CORS istalgan Origin'ni qaytaradi (`start.js` `outer.use`).
  `KARVANDOR_DEMO_ACK` va `PUBLIC_URL`/https tekshiruvi yo'q. `docs/hakaton.md` hali jamoat serverida `KARVANDOR_MODE=demo` ni
  tavsiya qiladi (ogohlantirish bilan).
- **Ta'sir:** demo serverida URL'ni bilgan har kim istalgan demo foydalanuvchi, jumladan superadmin sifatida kirib, barcha
  ma'lumotlarni o'qishi va o'zgartirishi mumkin. Ma'lumot soxta bo'lsa zararsiz, haqiqiy ma'lumot kiritilsa — to'liq sizib chiqadi.
- **Tavsiya:** 6-bo'lim, 1-savolga qarang.
- **Egasi:** backend-engineer, asoschi qarori · **Hajm:** S

---

## 4. Verdikt: **approve with conditions**

TASK-018 ni qabul qilsa bo'ladi. Asl SEC-001/002/003/004/007 hujum yo'llari yopilgan, testlar haqiqiy tekshiruvlarni isbotlaydi.
Shartlar:
1. **Har qanday jamoat deploy'idan oldin:** SEC-R18-01 va SEC-R18-02 (ikkalasi XS hajmda). Agar asoschi `/webhook` ni uzishga
   qaror qilsa, SEC-R18-01 o'z-o'zidan yopiladi.
2. **Faza 1 ichida:** SEC-R18-03, SEC-R18-04 (yoki legacy auth'ni olib tashlash bilan birga, SEC-006).
3. SEC-R18-05 — asoschining demo qaroriga bog'liq.
4. `RISK_REGISTER` taklifi (project-manager uchun): R-017 (standart demo) → "yumshatilgan". R-015 → "vaqtincha yumshatilgan
   (kod uzilgan), TASK-017 da talab ochiq".

---

## 5. Kichik eslatmalar (topilma emas)
- `shared/api-client.js:74-79` — o'lik `/api/smart-match` chaqiruvlarini olib tashlash kerak.
- Legacy `telegramAuth` da hali `roleAllowed` yo'q (masalan, haydovchi admin bot orqali kira oladi). Bu avvaldan bor muammo,
  legacy olib tashlanganda yopiladi.
- `checkSmartTimers` cron'i olib tashlangani uchun `node-cron` faqat bitta cron uchun qoldi (SEC-019 eslatmasi).

---

## 6. Asoschining 4 savoliga xavfsizlik tavsiyasi

1. **Demo'ni ommaviy domenda ochish.** Haqiqiy ma'lumot bilan — **yo'q**. Hakaton yoki namoyish uchun zarur bo'lsa, quyidagi
   shartlar bilan:
   - alohida server va alohida baza, faqat seed ma'lumotlar;
   - haqiqiy bot tokenlari va Supabase kalitlari yo'q;
   - muddati cheklangan (tadbirdan keyin o'chiriladi yoki `npm run reset`);
   - kodda himoya: demo rejimida `PUBLIC_URL` https bo'lsa yoki `HOST` localhost bo'lmasa, `KARVANDOR_DEMO_ACK=yes` bo'lmaguncha
     ishga tushmasin.
   URL'ni bilgan har kim superadmin bo'lishini ochiq tan olish kerak.
2. **Legacy superadmin bootstrap'ni saqlash.** Tavsiya — **olib tashlash** (legacy `/api/auth` bilan birga, SEC-006). Birinchi
   superadmin bir martalik operator skripti yoki SQL orqali yaratilsin va auditga yozilsin. Tarmoq endpointi muhit
   o'zgaruvchisiga qarab avtomatik superadmin yaratmasin. Agar saqlansa — kamida SEC-R18-04 shartlari bajarilsin.
3. **`/webhook` ni butunlay olib tashlash.** **Ha, tavsiya etaman.** Botlar long polling ishlatadi (`src/bots/gateway.js:7`), ya'ni
   bu marshrut keraksiz hujum yuzasi (soxta SOS). Uzilganda `WEBHOOK_SECRET` ni `start.js` va `checkEnv` dan olib tashlash mumkin,
   operatsion yuk kamayadi va SEC-R18-01 yopiladi. Faqat eski `bots/*-bot` paketlari `NODE_ENV=production` da "webhook rejimi"
   deb yozadi. Ular Docker yo'lida ishlatilmaydi, shuning uchun ularni ham legacy sifatida belgilash yoki o'chirish kerak.
4. **Tez boshlash `npm run demo` ga o'zgargani.** **Tasdiqlayman.** Bu to'g'ri xavfsiz standart: `npm start` = production. Shart —
   SEC-R18-02 tuzatilsin (`.env.example` dagi `KARVANDOR_MODE` izohga aylantirilsin), aks holda foydalanuvchilar demoni `.env` ga
   yozib, uni serverga olib o'tadi.
