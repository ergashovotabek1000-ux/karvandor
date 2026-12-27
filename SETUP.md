# Karvandor — Ishga tushirish qo'llanmasi

## Tezkor boshlash (15 daqiqa)

### 1-qadam: Telegram Botlarni yaratish

@BotFather ga quyidagi botlarni yozing:

```
/newbot
Karvandor Admin
karvandor_admin_bot

/newbot  
Karvandor Haydovchi
karvandor_driver_bot

/newbot
Karvandor Yuk
karvandor_cargo_bot
```

Kelgan 3 ta token ni yozib oling.

---

### 2-qadam: Supabase loyiha

1. **supabase.com** ga o'ting → "New Project" bosing
2. Loyiha nomi: `karvandor`, parol o'ylab toping, region: `EU West`
3. Project Settings → API ga o'ting:
   - `URL` ni nusxa oling
   - `anon public` kalitni nusxa oling  
   - `service_role secret` kalitni nusxa oling
4. SQL Editor ga o'ting → `supabase/migrations/001_initial_schema.sql` faylini yapishtirib ishga tushiring

---

### 3-qadam: .env fayl

```bash
cp .env.example .env
# .env faylini redaktorda oching va tokenlarni to'ldiring
nano .env
```

**Muhim qatorlar:**
```env
ADMIN_BOT_TOKEN=...       # 1-qadamdagi token
DRIVER_BOT_TOKEN=...      # 1-qadamdagi token  
CARGO_BOT_TOKEN=...       # 1-qadamdagi token
SUPABASE_URL=...           # 2-qadamdagi URL
SUPABASE_ANON_KEY=...      # 2-qadamdagi anon key
SUPABASE_SERVICE_KEY=...   # 2-qadamdagi service_role key
JWT_SECRET=uzun_random_matn_bu_yerga   # o'zingiz o'ylab toping
```

Noma'lum Telegram foydalanuvchi avtomatik yaratilmaydi (403): xodimlarni rahbar qo'shadi. Birinchi superadmin
`.env` orqali emas, operator skripti bilan yaratiladi (pastdagi "Birinchi superadmin" bo'limi).
`SUPERADMIN_TELEGRAM_ID` endi o'qilmaydi (TASK-022, SEC-R18-04).

---

### 4-qadam: Local ishlab chiqish

```bash
# Bog'liqliklarni o'rnatish
npm install

# Faqat Backend
npm run dev:backend

# Faqat Admin bot
npm run dev:admin

# Hamma narsani birga (4 ta terminal)
npm run dev
```

**Tekshirish:**
```
http://localhost:3000/health  → {"status":"ok"} bo'lishi kerak
```

---

### 5-qadam: Deploy (Production)

#### Backend + Botlar → Railway.app

1. **railway.app** → New Project → Deploy from GitHub
2. Environment variables ga `.env` dagi barcha qiymatlarni kiriting
3. `NODE_ENV=production` ni qo'shing (`npm start` / Docker yo'lida `KARVANDOR_MODE` berilmasa ham production;
   demo faqat aniq `KARVANDOR_MODE=demo` bilan yoqiladi — SEC-001)
4. Deploy bo'lgandan keyin URL ni nusxa oling (masalan: `https://karvandor-prod.up.railway.app`)
5. Baza: `DATABASE_URL` (Postgres) bering. **O'rnatilgan PGlite (`DATABASE_URL`'siz) faqat bitta host va bitta jarayon
   uchun** (SEC-R23-02): bir nechta replika/konteyner, umumiy Docker volume yoki tarmoq diski (NFS) bitta `data/`
   papkani ochsa, qulf (`data/pglite.lock`) boshqa hostdagi jarayon tirikligini tekshira olmaydi va yozilgan ma'lumot
   jim yo'qolishi mumkin. Docker / hosting = faqat Postgres (`docker-compose.yml` standart shunday).

#### Mini Applar → Vercel

```bash
# Admin mini app
cd apps/admin-miniapp
vercel --prod
# URL: https://karvandor-admin.vercel.app
```

Admin, Driver, Cargo uchun ham takrorlang.

#### Telegram webhook — ishlatilmaydi (TASK-022)

Backend'da `/webhook` marshruti **yo'q** (olib tashlangan, SEC-R18-01) va `WEBHOOK_SECRET` kerak emas.
Rol botlarini `npm start` ichidagi bot gateway (`backend/src/bots/gateway.js`) **long polling** bilan yuritadi:
domen, ochiq port yoki `setWebhook` sozlash shart emas (batafsil: `docs/botlar.md`).
Agar avval `setWebhook` qilingan bo'lsa, uni o'chiring, aks holda long polling ishlamaydi:

```bash
curl "https://api.telegram.org/bot$TOKEN/deleteWebhook"
```

#### Birinchi superadmin (operator skripti)

Server endi hech kimni superadmin qilib avtomatik yaratmaydi (eski `SUPERADMIN_TELEGRAM_ID` bootstrap'i olib
tashlangan, TASK-022 / SEC-R18-04). Birinchi superadminni serverga (shell + `.env`) kirish huquqi bor odam
**bir marta** yaratadi:

```bash
# 1. Telegram ID ni oling: @userinfobot ga /start yozing
# 2. Serverni bir marta ishga tushirib jadvallar yaratilganiga ishonch hosil qiling (npm start), so'ng to'xtating
#    (o'rnatilgan PGlite bazasini bir vaqtda faqat bitta jarayon ochadi)
# 3. Skript (.env dagi DATABASE_URL bo'lsa — o'sha Postgres, bo'lmasa ./data dagi PGlite):
node backend/scripts/create-superadmin.js --telegram-id 987654321 --name "Ism Familiya" --username login
```

- `users` ga kompaniyasiz `superadmin` qo'shiladi va `audit_logs` ga `user.superadmin.create` yozuvi tushadi
  (bitta SQL buyruqda: yoki ikkalasi, yoki hech biri).
- Shu Telegram ID bilan foydalanuvchi bor bo'lsa — hech narsa o'zgarmaydi (xato).
- Faol superadmin allaqachon bor bo'lsa, qo'shimcha superadmin faqat `--additional` bilan yaratiladi.
- Skript migratsiya qilmaydi; jadvallar yo'q bo'lsa xato beradi.
- O'rnatilgan PGlite: server shu papkada ishlab turgan bo'lsa, skript hech narsa yozmasdan rad etadi
  (`Baza papkasi band`, nol bo'lmagan exit; qulf fayli `data/pglite.lock`). Serverni to'xtatib qayta ishga tushiring.
  `DATABASE_URL` (Postgres) bilan server ishlab turganda ham ishlaydi.
- Skript (va production server har ishga tushganda) bazaga production belgisini yozadi (`schema_migrations` da
  `mode/production`): shu bazada demo rejimi (`npm run demo`, `KARVANDOR_MODE=demo`) endi ishga tushmaydi
  (SEC-R23-01). Demo uchun alohida baza: `KARVANDOR_DATA_DIR=./data-demo npm run demo` yoki
  `KARVANDOR_MODE=demo docker compose -p karvandor-demo up -d`.
- Skript DEMO bazani rad etadi (demo seed qo'llangan yoki seed foydalanuvchilari bor — `--additional` bilan ham;
  exit 1, hech narsa yozilmaydi) va demo seed uchun ajratilgan `900000000–900000999` oralig'idagi `--telegram-id` ni
  rad etadi (SEC-R24-01). Haqiqiy superadmin faqat production bazada (alohida papka / alohida Postgres) yaratiladi.
- **Hech qachon demo'ni production bazaga qarshi ishga tushirmang** (`npm run demo`, `KARVANDOR_MODE=demo`,
  `npm run dev:pg -w backend` — ular ham production bazani rad etadi, lekin bu oxirgi himoya): demo bazadagi har bir
  foydalanuvchi Telegram imzosisiz kira oladi. Demo bazaga haqiqiy odamlarni qo'shmang. `schema_migrations` dagi
  `mode/production` belgisini (va `seed/%` qatorlarini) **qo'lda o'zgartirmang/o'chirmang** — bu himoyani o'chiradi
  (SEC-R24-04).
- `npm run reset` (o'rnatilgan baza) production bazani (belgi yoki haqiqiy foydalanuvchi) o'chirmaydi — exit 1.
  Production ma'lumotini ataylab butunlay o'chirish kerak bo'lsa (avval nusxa oling):
  `npm run reset -- --i-understand-production`. Demo bazani avvalgidek bayroqsiz tozalaydi.
- Supabase (eski yo'l): `.env` da `DATABASE_URL` ga Supabase Postgres ulanish satrini (Project Settings → Database)
  qo'yib, shu skriptni ishlating. Yoki Supabase SQL Editor'da xuddi shu ishni qo'lda bajaring:

```sql
WITH ins AS (
  INSERT INTO users (telegram_id, telegram_username, full_name, role, company_id, is_active, is_verified)
  VALUES (987654321, 'login', 'Ism Familiya', 'superadmin', NULL, true, true)
  ON CONFLICT (telegram_id) DO NOTHING
  RETURNING id
)
INSERT INTO audit_logs (company_id, actor_id, actor_role, action, entity, entity_id, data)
SELECT NULL, NULL, 'operator', 'user.superadmin.create', 'user', id,
       jsonb_build_object('telegram_id', '987654321', 'source', 'sql-editor')
FROM ins;
```

Superadmin kirishni bekor qilish: `UPDATE users SET is_active = false WHERE telegram_id = ...` (qator o'chirilsa ham
u endi avtomatik qayta yaratilmaydi).

#### Mini App URLlarni .env ga kiriting

```env
ADMIN_MINIAPP_URL=https://karvandor-admin.vercel.app
DRIVER_MINIAPP_URL=https://karvandor-driver.vercel.app
CARGO_MINIAPP_URL=https://karvandor-cargo.vercel.app
```

Railway da redeploy qiling.

---

### 6-qadam: Botlarni sinovdan o'tkazish

1. Admin botga `/start` yozing → "Admin Panelini ochish" tugmasi chiqishi kerak
2. Driver botga `/start` yozing → "Ilovani ochish" tugmasi chiqishi kerak
3. Cargo botga `/start` yozing → "Yuk e'lon qilish" tugmasi chiqishi kerak


---

## Dilersiz yetkazish — haqiqiy rejim

Zavod → kross-dok → kichik mashina → do'kon, haqiqiy Supabase bazasi va Telegram login bilan.

### 1. Muhit o'zgaruvchilari (`.env`)

| O'zgaruvchi | Nima uchun |
|---|---|
| `DL_STORE=supabase` | Haqiqiy rejimni yoqadi |
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | Backend bazaga yozadi (service key faqat serverda) |
| `JWT_SECRET` | Majburiy; bo'lmasa server ishga tushmaydi |
| `SUPERADMIN_TELEGRAM_ID` | Birinchi superadmin (sizning Telegram ID) |
| `ADMIN_BOT_TOKEN`, `DRIVER_BOT_TOKEN`, `CARGO_BOT_TOKEN`, `SHOP_BOT_TOKEN` | Telegram loginni tekshirish va xabar yuborish |
| `*_BOT_USERNAME` | Taklif havolalari `t.me/<bot>?start=KOD` |
| `DEALERLESS_APP_URL` | Backendning HTTPS manzili; Mini App `/dl/` ostida |
| `DEMO_AUTH` | Bo'sh qoldiring (faqat mahalliy demo) |

### 2. Do'kon boti

@BotFather → `/newbot` → masalan «Karvandor Do'kon», `karvandor_dokon_bot`. Tokenni `SHOP_BOT_TOKEN` ga, username'ni `SHOP_BOT_USERNAME` ga yozing. Menu tugmasi kerak bo'lsa: @BotFather → Bot Settings → Menu Button, URL `DEALERLESS_APP_URL/dl/index.html?bot=<turi>` (`driver`, `shop`, `admin` yoki `cargo`). `?bot=` majburiy: ilova login uchun qaysi bot ekanini shundan biladi. `/start` tugmalari buni o'zi qo'shadi.

### 3. Baza

Migratsiyalar `supabase/migrations/001…005` tartibida qo'llanadi (Supabase SQL Editor yoki CLI). Barcha jadvallarda RLS yoqilgan; backend service key bilan ishlaydi va har so'rov o'zgarishlarini `dl_apply` funksiyasi orqali bitta tranzaksiyada yozadi. `DL_STORE=supabase` rejimida eski `/api/*` yo'llari ulanmaydi.

### 4. Ishga tushirish

```bash
cd backend && DL_STORE=supabase npm start
cd bots/shop-bot && npm install && npm start
```

Boshqa botlar ham xuddi shunday (`bots/admin-bot`, `bots/driver-bot`, `bots/cargo-bot`).

### 5. Birinchi sozlash (superadmin)

1. Admin botga `/start` → «🧭 Dispecher» tugmasi. `SUPERADMIN_TELEGRAM_ID` dagi akkaunt avtomatik superadmin bo'ladi.
2. «Korxonalar» → **zavod** (masalan Navoiy un kombinati) va **logistika korxonasi**ni yarating.
3. Har viloyat uchun **uzatish nuqtasi** (kross-dok) qo'shing: nom, viloyat, koordinatalar.
4. Taklif yarating: zavod xodimi uchun (`shipper`), logistika dispecheri uchun (`dispatcher`). Havolani shu odamlarga yuboring.
5. Dispecher o'z panelidan **haydovchilarni** taklif qiladi; haydovchi mashinasini qo'shgach dispecher «Tasdiqlash» ni bosadi — tasdiqlanmagan mashinaga yuk taklif qilinmaydi.
6. Zavod «Do'kon qo'shish» orqali do'konlarga taklif havolasini (do'kon boti) yuboradi; do'kon ilovadan buyurtma beradi.

Taklif kodlari 7 kun amal qiladi va bir marta ishlatiladi.

---

## Papka tuzilishi

```
karvandor/
├── .env.example          ← bu faylni nusxa olib .env qiling
├── package.json          ← root workspace
├── SETUP.md              ← siz o'qiyotgan hujjat
│
├── backend/              ← Express API server
│   ├── package.json
│   └── src/
│       ├── index.js          ← asosiy fayl, server
│       ├── db/
│       │   └── supabase.js   ← DB ulanish
│       ├── middleware/
│       │   └── auth.js       ← Telegram auth + JWT
│       ├── routes/
│       │   ├── auth.js       ← /api/auth/telegram
│       │   ├── drivers.js    ← /api/drivers
│       │   ├── orders.js     ← /api/orders
│       │   ├── smartMatch.js ← UZILGAN (SEC-002/003), mount qilinmaydi
│       │   └── ...
│       └── services/
│           └── smartMatch.js ← UZILGAN (SEC-002/003): cron o'chiq, qayta yoziladi
│
├── bots/
│   ├── admin-bot/        ← LEGACY (eski Dispatcher/Rahbar/Superadmin boti)
│   ├── driver-bot/       ← LEGACY (eski Haydovchi boti)
│   └── cargo-bot/        ← LEGACY (eski Yuk beruvchi boti)
│                           Hozirgi botlar: backend/src/bots/gateway.js (npm start). Eski paketlar
│                           NODE_ENV=production da hech narsa qilmaydi (webhook handler yo'q) — ishlatmang.
│
├── shared/
│   └── api-client.js     ← Frontend API kutubxonasi
│
└── supabase/
    └── migrations/
        └── 001_initial_schema.sql  ← DB jadvallari
```

---

## Xarajatlar (MVP)

| Xizmat | Tarif | Narx |
|--------|-------|------|
| Supabase | Free tier (500MB, 2 loyiha) | Bepul |
| Vercel | Hobby (3 mini app) | Bepul |
| Railway.app | Starter ($5 kredit/oy) | ~$5/oy |
| **Jami** | | **~$5/oy** |

---

## Muammolar va yechimlari

**Bot javob bermayapti?**
```bash
# Webhook o'rnatilmaganini tekshirish (url bo'sh bo'lishi kerak — botlar long polling ishlatadi)
curl "https://api.telegram.org/bot$TOKEN/getWebhookInfo"
```

**CORS xatosi?**
`.env` da Mini App URLlari to'g'ri kiritilganini tekshiring.

**Supabase ulanmayapti?**
`SUPABASE_URL` va `SUPABASE_SERVICE_KEY` to'g'riligini tekshiring.
