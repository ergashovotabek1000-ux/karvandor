# Karvandor — Logistika Platformasi

Yuk egalari, haydovchilar va logistika kompaniyalarini birlashtiruvchi raqamli platforma.

## Tuzilish

```
karvandor/
├── backend/          — Express API server (Node.js)
├── bots/
│   ├── admin-bot/    — Dispatcher / Rahbar / Superadmin boti
│   ├── driver-bot/   — Haydovchi boti
│   └── cargo-bot/    — Yuk beruvchi boti
├── apps/
│   └── admin-miniapp/ — Telegram Mini App (HTML prototip)
├── shared/           — API client kutubxonasi
├── supabase/         — DB migratsiyalar
├── .env.example      — API key'lar namunasi
└── SETUP.md          — Ishga tushirish qo'llanmasi
```

## Tezkor boshlash

```bash
cp .env.example .env
# .env ni to'ldiring (Telegram token, Supabase key)
npm install
npm run dev:backend
```

Batafsil: **SETUP.md**

## Demo: dilersiz yetkazish

Ma'lumotlar bazasisiz (xotirada) ishlaydigan demo: zavod → kross-dok → kichik mashina → do'kon.

```bash
cd backend && npm install && npm run demo
```

Brauzerda: http://localhost:4000 — rolni tanlang (zavod, dispecher, fura, kichik mashina, do'kon, admin).

Video yozib olish (Playwright + ffmpeg kerak):

```bash
node demo/record.js
```

Natija: `demo/out/karvandor-dilersiz-demo.mp4`. Tekshiruv: `node demo/smoke.js`, testlar: `cd backend && npm test`.

Demo internetsiz va bazasiz ishlaydi (`?as=` bilan rol tanlanadi). Haqiqiy rejim (Supabase + Telegram login): `SETUP.md` → «Dilersiz yetkazish — haqiqiy rejim».

## Texnologiyalar

- **Backend**: Node.js + Express
- **Botlar**: Grammy.js (Telegram Bot API)
- **Database**: Supabase (PostgreSQL)
- **Mini App**: Telegram WebApp API
- **Deploy**: Railway.app + Vercel
