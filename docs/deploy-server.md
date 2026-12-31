# Karvandor'ni serverga qo'yish (backend, panellar va rol botlari)

Quyidagi yo'l bilan backend, uchala panel (dispetcher, yuk beruvchi,
haydovchi) va rol botlari bitta serverda kechayu kunduz ishlaydi. Rol botlari
backend ichida long polling bilan ishlaydi (backend/src/bots/gateway.js).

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
git checkout claude/simplify-panels   # yoki birlashtirilgan branch
cp .env.example .env && nano .env  # tokenlar, Supabase, JWT_SECRET, PUBLIC_URL
```

`.env` da albatta:

- `PUBLIC_URL=https://api.karvandor.uz` (o'z domeningiz)
- `JWT_SECRET` — uzun tasodifiy satr
- `DISPATCHER_BOT_TOKEN`, `DRIVER_BOT_TOKEN`, `CARGO_BOT_TOKEN`
- `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (yoki `DATABASE_URL`)

## 2. HTTPS (Caddy)

```bash
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile   # domenni o'zingiznikiga almashtiring
sudo systemctl reload caddy
```

## 3. Ishga tushirish

```bash
docker compose up -d --build
docker compose logs -f app       # rol botlari ishga tushgani ko'rinishi kerak
curl https://api.karvandor.uz/health
```

Kompyuteringizdagi botlarni to'xtating: bitta bot bir vaqtda faqat bitta
joyda long polling qila oladi.

Yangilash: `git pull && docker compose up -d --build`.

## Muhim

- Backend faqat **bitta nusxada** ishlashi kerak (har daqiqalik ogohlantirish
  rejalashtirgichi va yozuv navbati jarayon ichida).
- `.env` ni hech qachon gitga qo'shmang.
