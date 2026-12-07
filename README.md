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

## Smart Distribution

Ishlab chiqaruvchi → cross-docking → do'konlarga taqsimlash moduli: [docs/smart-distribution.md](docs/smart-distribution.md)
(arxitektura, lokal demo, API, testlar).

## Texnologiyalar

- **Backend**: Node.js + Express
- **Botlar**: Grammy.js (Telegram Bot API)
- **Database**: Supabase (PostgreSQL)
- **Mini App**: Telegram WebApp API
- **Deploy**: Railway.app + Vercel
