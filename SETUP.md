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
SUPERADMIN_TELEGRAM_ID=    # @userinfobot dan olgan ID
```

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
3. `NODE_ENV=production` ni qo'shing
4. Deploy bo'lgandan keyin URL ni nusxa oling (masalan: `https://karvandor-prod.up.railway.app`)

#### Mini Applar → Vercel

```bash
# Admin mini app
cd apps/admin-miniapp
vercel --prod
# URL: https://karvandor-admin.vercel.app
```

Admin, Driver, Cargo uchun ham takrorlang.

#### Webhook sozlash

```bash
# Har 3 bot uchun webhook o'rnatish
export BACKEND=https://karvandor-prod.up.railway.app

curl "https://api.telegram.org/bot$ADMIN_BOT_TOKEN/setWebhook" \
  -d "url=$BACKEND/webhook/admin&secret_token=$WEBHOOK_SECRET"

curl "https://api.telegram.org/bot$DRIVER_BOT_TOKEN/setWebhook" \
  -d "url=$BACKEND/webhook/driver&secret_token=$WEBHOOK_SECRET"

curl "https://api.telegram.org/bot$CARGO_BOT_TOKEN/setWebhook" \
  -d "url=$BACKEND/webhook/cargo&secret_token=$WEBHOOK_SECRET"
```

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
│       │   ├── smartMatch.js ← /api/smart-match
│       │   ├── webhook.js    ← /webhook/:botType
│       │   └── ...
│       └── services/
│           └── smartMatch.js ← Timer logikasi
│
├── bots/
│   ├── admin-bot/        ← Dispatcher/Rahbar/Superadmin boti
│   ├── driver-bot/       ← Haydovchi boti
│   └── cargo-bot/        ← Yuk beruvchi boti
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

**Bot webhook ishlamayapti?**
```bash
# Webhook holatini tekshirish
curl "https://api.telegram.org/bot$TOKEN/getWebhookInfo"
```

**CORS xatosi?**
`.env` da Mini App URLlari to'g'ri kiritilganini tekshiring.

**Supabase ulanmayapti?**
`SUPABASE_URL` va `SUPABASE_SERVICE_KEY` to'g'riligini tekshiring.
