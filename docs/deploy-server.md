# Karvandor'ni serverga qo'yish (backend + 4 bot)

Hozir botlar faqat kompyuteringizda ishlaydi: kompyuter o'chsa, botlar ham
to'xtaydi. Quyidagi yo'l bilan backend va to'rtala bot (admin, haydovchi,
zavod, do'kon) bitta serverda kechayu kunduz ishlaydi.

## Nima kerak

- **VPS** (Ubuntu 22.04/24.04, kamida 1 vCPU, 1 GB RAM). Provayderni siz
  tanlaysiz; server pullik.
- **Domen**, masalan `api.karvandor.uz`. Telegram Mini App faqat HTTPS
  manzilni ochadi, shuning uchun domen shart.
- Supabase kalitlari va bot tokenlari (`.env`).

## 1. Serverni tayyorlash (bir marta)

```bash
sudo apt update && sudo apt install -y git docker.io docker-compose-v2 caddy
sudo usermod -aG docker $USER   # keyin qayta kiring
git clone https://github.com/ergashovotabek1000-ux/karvandor.git
cd karvandor
git checkout claude/open-map-gps   # yoki birlashtirilgan branch
cp .env.example .env && nano .env  # tokenlar, Supabase, JWT_SECRET, DEALERLESS_APP_URL
```

`.env` da albatta:

- `DL_STORE=supabase`, `DEMO_AUTH=` (bo'sh)
- `DEALERLESS_APP_URL=https://api.karvandor.uz` (o'z domeningiz)
- `JWT_SECRET` — uzun tasodifiy satr
- `ADMIN_/DRIVER_/CARGO_/SHOP_BOT_TOKEN` va `..._BOT_USERNAME`
- `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPERADMIN_TELEGRAM_ID`
- `BOT_INTERNAL_SECRET` — uzun tasodifiy satr: haydovchi botiga yuborilgan
  Jonli joylashuv shu kalit bilan backendga yoziladi (bo'sh bo'lsa, o'chiq)

## 2. HTTPS (Caddy)

```bash
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile   # domenni o'zingiznikiga almashtiring
sudo systemctl reload caddy
```

## 3. Ishga tushirish

```bash
docker compose up -d --build
docker compose logs -f bots      # "✅ shop bot ishga tushdi: @..." ko'rinishi kerak
curl https://api.karvandor.uz/health
```

Kompyuteringizdagi botlarni to'xtating: bitta bot bir vaqtda faqat bitta
joyda long polling qila oladi.

Yangilash: `git pull && docker compose up -d --build`.

## Ikki rejim

| Rejim | Qanday | Qachon |
|---|---|---|
| `BOT_MODE=polling` (standart) | `bots` xizmati Telegram'dan o'zi so'raydi | Oddiy, domen botlar uchun shart emas |
| `BOT_MODE=webhook` | Botlar backend ichida, `POST /tg/<bot>`; `npm run bots:webhook` bir marta | Bitta jarayon kerak bo'lsa (masalan PaaS) |

Webhook rejimida `WEBHOOK_SECRET` majburiy (kamida 16 belgi). Polling'ga
qaytish: `npm run bots:polling`.

## Muhim

- Backend faqat **bitta nusxada** ishlashi kerak (har daqiqalik ogohlantirish
  rejalashtirgichi va yozuv navbati jarayon ichida).
- `.env` ni hech qachon gitga qo'shmang.
