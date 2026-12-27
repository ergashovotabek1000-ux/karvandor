# Karvandor — Logistika Platformasi

Yuk egalari, haydovchilar va logistika kompaniyalarini birlashtiruvchi raqamli platforma.

## Tuzilish

```
karvandor/
├── backend/          — Express API server (Node.js)
├── bots/
│   ├── admin-bot/    — LEGACY: eski Dispatcher / Rahbar / Superadmin boti (ishlatmang)
│   ├── driver-bot/   — LEGACY: eski Haydovchi boti (ishlatmang)
│   └── cargo-bot/    — LEGACY: eski Yuk beruvchi boti (ishlatmang)
│                       hozirgi rol botlari: backend/src/bots/gateway.js (npm start ichida)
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
npm run demo     # lokal sinov (DEMO rejimi)
```

Terminalda chiqqan manzilni oching (`http://localhost:3000`): u yerdan **Admin panel**, **Haydovchi** va **Do'kon** ilovalari ochiladi.
Telefonda — terminaldagi QR kodni skanerlang (telefon va kompyuter bir Wi-Fi'da bo'lsin).
`npm run demo` — **DEMO** rejimi: soxta ma'lumotlar, kirishda demo foydalanuvchi tanlanadi (Telegram imzosi tekshirilmaydi,
haqiqiy ma'lumot kiritmang). `npm start` esa standart bo'yicha **production** rejimida ishga tushadi va `.env` da
`JWT_SECRET` va kamida bitta bot tokenini talab qiladi (`KARVANDOR_MODE` berilmasa ham — xavfsiz standart).

Batafsil (noutbuk, telefon, server, Telegram): **[docs/ishga-tushirish.md](docs/ishga-tushirish.md)**.
Eski usul (Supabase + botlar): **SETUP.md**, `npm run start:all`.

## Hakaton

Serverga qo'yish, botlar, tekshiruv (`npm run check:server`) va hakam uchun ssenariy: [docs/hakaton.md](docs/hakaton.md).

## Ekotizm: har bir rol uchun bot va Mini App

- Rol botlari (superadmin, rahbar, dispetcher, logistika, haydovchi, do'konchi, yuk egasi) bitta jarayonda ishlaydi;
  tokenlar faqat `.env` da. Yo'riqnoma: [docs/botlar.md](docs/botlar.md).
- Barcha ilovalar faqat API orqali ishlaydi. API hujjati (OpenAPI 3.1): `GET /api/v1/openapi.json`.
- Asosiy API (`/api/v1/core`): korxonalar, xodimlar, transport, buyurtmalar.
- Umumiy kod: `apps/shared` (dizayn `ui.css`/`ui.js`, API mijoz `api.js`, platforma adapteri `platform.js`).

## Marketplace, haydovchi va hududiy reklama

[docs/marketplace-haydovchi.md](docs/marketplace-haydovchi.md) — jarayonlar, API, nima sinalgan va nima hali yo'q.

## Smart Distribution

Ishlab chiqaruvchi → cross-docking → do'konlarga taqsimlash moduli: [docs/smart-distribution.md](docs/smart-distribution.md)
(arxitektura, lokal demo, API, testlar).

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
