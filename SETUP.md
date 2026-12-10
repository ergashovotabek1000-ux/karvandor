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

## AI agentlar boti (team-bot)

Startap jamoasi uchun Telegramdagi AI agentlar. Har bir agent — alohida rol:

| Buyruq | Agent | Nima qiladi |
|---|---|---|
| `/strategiya` | Bosh maslahatchi | Ustuvorliklar, biznes model, investorlar |
| `/marketing` | Marketing | Postlar, reklama matnlari, kontent-reja |
| `/sotuv` | Sotuv | Skriptlar, tijorat taklifi, e'tirozlar |
| `/cto` | Texnik direktor | Arxitektura, kod, xavfsizlik, deploy |
| `/operatsiya` | Operatsiya | Supabase'dan jonli hisobot (faqat o'qiydi) |

### Sozlash

1. @BotFather → `/newbot` → masalan `karvandor_team_bot`. Tokenni `.env` ga `TEAM_BOT_TOKEN=` qilib yozing.
2. **platform.claude.com** → API Keys → kalit yarating → `.env` ga `ANTHROPIC_API_KEY=` qilib yozing.
3. Jamoa a'zolarining Telegram ID larini `TEAM_BOT_ALLOWED_IDS=` ga vergul bilan yozing
   (ID ni bilmasangiz: botga `/start` yozing — bot sizga ID ni ko'rsatadi).
4. `/operatsiya` jonli ma'lumot berishi uchun `SUPABASE_URL` va `SUPABASE_SERVICE_KEY` to'ldirilgan bo'lishi kerak.

### Ishga tushirish

```bash
npm install
npm run dev:team
```

Botga `/start` yozing, agentni tanlang va savol bering. Tez so'rash: `/marketing haydovchilar uchun Telegram post yoz`.
`/yangi` — suhbatni tozalash. Agent almashtirilganda suhbat ham yangidan boshlanadi.

**Eslatma:** suhbat tarixi server xotirasida saqlanadi — bot qayta ishga tushsa, tozalanadi.
Railway'da `bots/team-bot` ni alohida servis (worker) sifatida `npm start` bilan ishga tushiring — webhook kerak emas.
Yangi agent qo'shish: `bots/team-bot/src/agents.js` ga yangi rol qo'shing.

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
