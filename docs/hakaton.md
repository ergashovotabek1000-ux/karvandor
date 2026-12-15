# Hakaton: Karvandor MVP'ni serverga qo'yish va ko'rsatish

Maqsad: hakamlar Karvandor'ni **haqiqiy Telegram ichida** telefonda sinab ko'rsin.
Hakaton uchun server **DEMO rejimida** ishlaydi: soxta (DEMO) ma'lumotlar, hakam istalgan rolni tanlab kira oladi.
Haqiqiy ma'lumot kiritilmaydi.

> **Diqqat:** demo rejimini ochiq (jamoat) serverda ishlatish hali **asoschi qarorini kutmoqda** (SEC-R18-05).
> Qaror bo'lmaguncha quyidagi server yo'riqnomasi faqat tayyorgarlik uchun.

## Ko'rsatiladigan qism

| Bot | Ochiladigan ilova | Nima ko'rsatiladi |
| --- | --- | --- |
| Haydovchi boti (`DRIVER_BOT_TOKEN`) | `/haydovchi/` | Vazifalar, QR bilan yuk olish, xarita, do'konga tasdiq kodi bilan topshirish |
| Do'kon boti (`SHOP_BOT_TOKEN`) | `/dokon/` | Ro'yxatdan o'tish, hududiy katalog va reklama, buyurtma, haydovchini kuzatish, qabul |
| Admin boti (`ADMIN_BOT_TOKEN`) | `/admin/` | Rahbar, dispetcher, Smart Distribution, Marketplace (sotuvchi), superadmin hududiy reklama |

Rahbar, dispetcher va superadmin uchun alohida botlar (`DIRECTOR_BOT_TOKEN` va h.k.) ixtiyoriy: ular ham admin panelni o'sha rol bilan ochadi.
Yuk egasi ilovasi hakatonda ko'rsatilmaydi.

## 1. Server (HTTPS shart)

Telegram Mini App faqat `https://` manzilda ochiladi. Ikki yo'l:

**A. VPS (tavsiya):** Ubuntu server, domen (masalan `karvandor.uz`) serverga yo'naltirilgan.

```bash
git clone https://github.com/ergashovotabek1000-ux/karvandor.git && cd karvandor
cp .env.example .env        # keyin .env ni tahrirlang (pastda)
KARVANDOR_MODE=demo docker compose -p karvandor-demo up -d --build   # demo faqat buyruq qatorida; alohida loyiha/volume
```

Demo uchun alohida compose loyiha nomi (`-p karvandor-demo`) ishlating: volume'lar production'nikidan ajraladi.
Demo rejimi production belgisi yoki haqiqiy foydalanuvchisi bor bazada ishga tushmaydi (SEC-R23-01).

HTTPS uchun Caddy (sertifikatni o'zi oladi):

```bash
sudo apt install -y caddy
echo 'karvandor.uz {
  reverse_proxy localhost:3000
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl restart caddy
```

**B. Noutbuk + tunnel (zaxira yo'l):** `npm install && npm run demo`, keyin boshqa terminalda
`cloudflared tunnel --url http://localhost:3000`. Chiqqan `https://....trycloudflare.com` manzil vaqtinchalik:
noutbuk o'chsa yoki tunnel qayta ishga tushsa, manzil o'zgaradi (PUBLIC_URL ni yangilash kerak).

## 2. Botlar (Otabek o'zi qiladi, tokenlar hech kimga yuborilmaydi)

@BotFather → `/newbot` → 3 ta bot: haydovchi, do'kon, admin. Tokenlarni **faqat** serverdagi `.env` ga yozing:

```
PUBLIC_URL=https://karvandor.uz
DRIVER_BOT_TOKEN=...
SHOP_BOT_TOKEN=...
ADMIN_BOT_TOKEN=...
YANDEX_MAPS_API_KEY=...     # ixtiyoriy
```

`KARVANDOR_MODE=demo` ni `.env` ga **yozmang** (SEC-R18-02, SEC-R22-02): `.env` boshqa serverga ko'chirilsa yoki keyin
production uchun ishlatilsa, server jim turib demo rejimida ishga tushadi (`.env.example` dagi izohga qarang).
Demo'ni har safar buyruq qatorida yoqing: `KARVANDOR_MODE=demo docker compose -p karvandor-demo up -d` (noutbukda: `npm run demo`).
Buyruqsiz `docker compose up -d` production rejimida ishga tushadi. Demo serverga haqiqiy mijoz ma'lumotini
kiritmang: demo rejimida Telegram imzosi tekshirilmaydi. Loglarda har bot uchun
`@username ishlayapti → https://...` chiqishi kerak: `docker compose logs app | grep boti`.
Batafsil: [botlar.md](botlar.md).

## 3. Tekshiruv

```bash
npm run check:server -- https://karvandor.uz
```

Hammasi `✓` bo'lishi kerak (sahifalar, API, har bir rol demo kirishi). So'ng telefonda har bir botda `/start` → tugma → ilova ochiladi.

## 4. Demo oldidan ma'lumotlarni tozalash

Sinov paytida o'zgargan ma'lumotlarni boshlang'ich DEMO holatiga qaytarish:

- Noutbukda: `npm run reset` (so'ng `npm run demo`).
  (`npm run reset` production bazani — belgi yoki haqiqiy foydalanuvchi bor papkani — o'chirmaydi; demo uchun alohida
  papka: `KARVANDOR_DATA_DIR=./data-demo npm run demo`.)
- Docker'da: `docker compose -p karvandor-demo down -v && KARVANDOR_MODE=demo docker compose -p karvandor-demo up -d` (demo bazasi o'chiriladi va demo ma'lumot qayta yuklanadi).

Demo bazaga haqiqiy odamlarni qo'shmang: demo bazadagi har bir foydalanuvchi Telegram imzosisiz kira oladi (SEC-R24-04).
Demo'ni hech qachon production bazaga qarshi ishga tushirmang va `schema_migrations` dagi `mode/production` belgisini
qo'lda o'zgartirmang.

Hakatondan keyin shu serverni production'ga o'tkazishdan oldin demo'ni to'xtatib, uning volume'ini o'chiring
(`docker compose -p karvandor-demo down -v`); production oddiy `docker compose up -d` bilan o'z volume'ida ishlaydi.
Demo `-p`'siz ishga tushirilgan bo'lsa — `docker compose down -v`. Production server demo ma'lumotli bazada ishga tushmaydi (SEC-R22-01), chunki demo foydalanuvchilar (masalan superadmin
`900000099`) haqiqiy Telegram akkauntiga mos kelishi mumkin.

## 5. Hakam uchun ssenariy (8–10 daqiqa)

1. **Superadmin — hududiy reklama** (admin boti → Superadmin → Hududiy reklama): Navoiy shahri uchun reklama yaratish,
   "Qaysi do'kon ko'radi" bilan tekshirish.
2. **Do'kon** (do'kon boti → "Oila market"): yuqorida shu reklama; katalogda faqat Navoiy'ga yetkazadigan sotuvchilar;
   buyurtma berish (narx serverda hisoblanadi, minimal summa tekshiriladi).
3. **Sotuvchi** (admin boti → Rahbar yoki Dispetcher → Marketplace): yangi buyurtmani qabul qilish, transport va haydovchi biriktirish.
4. **Haydovchi** (haydovchi boti → Jasur): vazifa, xarita, "yetib keldim"; do'kon ilovasida haydovchi joylashuvi ko'rinadi.
5. **Topshirish:** haydovchi do'kon aytgan tasdiq kodini kiritadi (B-000001 uchun **4827**); do'kon qabul qiladi,
   kam kelsa sababini yozadi.
6. **Smart Distribution** (admin boti → Dispetcher → Smart Distribution): zavod → cross-dock → kichik transportlar → do'konlar;
   "QR yorliqlar" → haydovchi ilovasida QR skaner bilan yuk olish.
7. **Xavfsizlik va arxitektura (og'zaki):** har bir korxona ma'lumoti ajratilgan, rollar serverda tekshiriladi,
   har bir amal audit jurnaliga yoziladi, barcha ilovalar bitta ochiq API orqali ishlaydi (`/api/v1/openapi.json`).

## Nima sinalgan, nima yo'q (7-dekabr holati)

- Sinalgan: avtomatik testlar 151 ta (15-dekabr, TASK-028: `npm test -w backend`, o'rnatilgan PGlite bazasi — 150 o'tdi,
  1 ta faqat haqiqiy Postgres uchun bo'lgan poyga testi o'tkazib yuboriladi; Postgres 16 da to'liq to'plam 151/151), `check:server` lokal serverda,
  brauzerda Telegram'ning soxta muhiti bilan (DEMO kirish, rol tanlash).
- Sinalmagan: haqiqiy Telegram ichida (8-dekabr rejada), haqiqiy Yandex xarita kaliti, iPhone/Safari,
  Docker obrazi (sinov muhitida Docker yo'q), Supabase'da migratsiyalar.
