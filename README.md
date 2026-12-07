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
│   ├── admin-miniapp/  — Admin panel (rahbar, dispetcher, Smart Distribution, Marketplace, Superadmin reklama)
│   ├── driver-miniapp/ — Haydovchi Mini App (transport, QR yuk olish, xarita, topshirish)
│   ├── shop-miniapp/   — Do'kon Mini App (hududiy katalog va reklama, buyurtma, kuzatish, qabul)
│   └── shared/         — Mini App'lar uchun umumiy uslub va API
├── shared/           — API client kutubxonasi
├── supabase/         — DB migratsiyalar
├── .env.example      — API key'lar namunasi
└── SETUP.md          — Ishga tushirish qo'llanmasi
```

## Tezkor boshlash (bitta buyruq)

Kerak: [Node.js 18+](https://nodejs.org). Baza, Supabase yoki `.env` shart emas.

```bash
npm install      # bir marta
npm start        # ishga tushirish
```

Terminalda chiqqan manzilni oching (`http://localhost:3000`): u yerdan **Admin panel**, **Haydovchi** va **Do'kon** ilovalari ochiladi.
Telefonda — terminaldagi QR kodni skanerlang (telefon va kompyuter bir Wi-Fi'da bo'lsin).
Standart rejim **DEMO**: soxta ma'lumotlar, kirishda demo foydalanuvchi tanlanadi.

Batafsil (noutbuk, telefon, server, Telegram): **[docs/ishga-tushirish.md](docs/ishga-tushirish.md)**.
Eski usul (Supabase + botlar): **SETUP.md**, `npm run start:all`.

## Marketplace, haydovchi va hududiy reklama

[docs/marketplace-haydovchi.md](docs/marketplace-haydovchi.md) — jarayonlar, API, nima sinalgan va nima hali yo'q.

## Smart Distribution

Ishlab chiqaruvchi → cross-docking → do'konlarga taqsimlash moduli: [docs/smart-distribution.md](docs/smart-distribution.md)
(arxitektura, lokal demo, API, testlar).

## Texnologiyalar

- **Backend**: Node.js + Express
- **Botlar**: Grammy.js (Telegram Bot API)
- **Database**: Supabase (PostgreSQL)
- **Mini App**: Telegram WebApp API
- **Deploy**: Railway.app + Vercel
