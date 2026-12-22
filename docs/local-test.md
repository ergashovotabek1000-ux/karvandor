# Karvandor'ni noutbukda sinash (serversiz)

## 1. Tez sinov — Telegramsiz, tayyor demo ma'lumot bilan

```bash
git clone https://github.com/ergashovotabek1000-ux/karvandor.git
cd karvandor
git checkout claude/open-map-gps
npm install
npm run demo
```

Brauzerda: http://localhost:4000 — zavod, dispecher, haydovchi va do'kon
sahifalari, xarita va jo'natma oqimi. Ma'lumot xotirada, Supabase kerak emas.

## 2. Haqiqiy Telegram bilan (noutbuk yoniq turishi kerak)

1. `.env.example` dan `.env` yarating va to'ldiring: bot tokenlari va
   username'lari, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `JWT_SECRET`,
   `SUPERADMIN_TELEGRAM_ID`, `DL_STORE=supabase`, `BOT_INTERNAL_SECRET`.
2. Backend: `npm run start:server` (http://localhost:3000).
3. Telegram Mini App faqat HTTPS ochadi. Bepul tunnel:
   `cloudflared tunnel --url http://localhost:3000`
   (cloudflared'ni Cloudflare saytidan o'rnating). Chiqqan
   `https://….trycloudflare.com` manzilini `.env` dagi
   `DEALERLESS_APP_URL` ga yozing va backendni qayta ishga tushiring.
4. Ikkinchi oynada botlar: `npm run bots`.
5. Telefonda botni oching, `/start` → ilova.

Tunnel manzili har ishga tushganda o'zgaradi: har safar `.env` ni yangilang.

## Valhalla va VROOM (ixtiyoriy)

Noutbukda Docker bo'lsa va 4 GB+ bo'sh RAM bo'lsa: `deploy/routing`
papkasida `docker compose up -d`, keyin `.env`:
`VALHALLA_URL=http://localhost:8002`, `VROOM_URL=http://localhost:3000`
ni boshqa portga o'zgartiring (backend 3000 da ishlaydi), masalan
VROOM'ni 3001 ga. Ularsiz ham tizim to'g'ri chiziq bilan ishlaydi.
