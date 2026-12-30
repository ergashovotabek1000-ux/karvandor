# Karvandor'ni noutbukda sinash (serversiz)

## 1. Tez sinov — Telegramsiz, tayyor demo ma'lumot bilan

```bash
git clone https://github.com/ergashovotabek1000-ux/karvandor.git
cd karvandor
git checkout claude/simplify-panels
npm install
npm run demo
```

Brauzerda: http://localhost:4000 — dispetcher (/dispetcher/), yuk beruvchi
(/yuk/) va haydovchi (/haydovchi/) panellari, demo foydalanuvchini tanlab
kirasiz. Ma'lumot o'rnatilgan PGlite bazasida, Supabase kerak emas.

## Valhalla va VROOM (ixtiyoriy)

Noutbukda Docker bo'lsa va 4 GB+ bo'sh RAM bo'lsa: `deploy/routing`
papkasida `docker compose up -d`, keyin `.env`:
`VALHALLA_URL=http://localhost:8002` va `VROOM_URL=http://localhost:3001`.
Ularsiz ham tizim to'g'ri chiziq bilan ishlaydi.
