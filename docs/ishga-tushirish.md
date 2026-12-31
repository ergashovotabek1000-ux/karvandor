# Karvandor'ni ishga tushirish

Lokal sinov uchun bitta buyruq: `npm run demo`. U o'zi bazani yaratadi, jadvallarni qo'llaydi, demo ma'lumotlarni
yuklaydi va barcha ilovalarni bitta manzilda beradi.

> **Rejim (SEC-001).** `npm start` standart bo'yicha **production** rejimida ishga tushadi (`KARVANDOR_MODE`
> berilmasa ham). Demo rejimi (Telegram imzosi tekshirilmaydi) faqat aniq yoqiladi: `npm run demo` yoki
> `KARVANDOR_MODE=demo`. Production sozlanmagan bo'lsa (`JWT_SECRET`, bot tokeni) server
> xato bilan to'xtaydi va nima yetishmasligini yozadi.

| Manzil | Ilova |
|---|---|
| `/` | Qaysi ilovani ochishni tanlash |
| `/admin/` | Admin panel: rahbar, dispetcher, Smart Distribution, **Marketplace**, Superadmin **Hududiy reklama** |
| `/haydovchi/` | Haydovchi Mini App |
| `/dokon/` | Do'kon Mini App |

## 1. Noutbukda (Windows, macOS, Linux)

1. [Node.js](https://nodejs.org) o'rnating (18 yoki yangiroq, "LTS").
2. Loyiha papkasida terminal oching va:
   ```bash
   npm install
   npm run demo
   ```
3. Brauzerda `http://localhost:3000` ni oching.

Ma'lumotlar `data/` papkasida saqlanadi (o'rnatilgan PGlite bazasi — alohida Postgres kerak emas).
Demo holatiga qaytarish: `npm run reset` (so'ng yana `npm run demo`). Boshqa port: `PORT=3001 npm run demo`
(Windows PowerShell: `$env:PORT=3001; npm run demo`).

## 2. Telefonda

* **Eng oson:** noutbukda `npm run demo` qiling, telefon va noutbuk bitta Wi-Fi'da bo'lsin, terminaldagi QR kodni
  telefon kamerasi bilan skanerlang (yoki `http://192.168.x.x:3000` manzilini yozing).
  Windows'da birinchi marta "Firewall" so'rasa — "Allow" bosing.
* **Cheklov:** oddiy `http://` manzilda brauzer telefon GPS'i va kamerasiga ruxsat bermaydi. Shuning uchun:
  haydovchi joylashuvi o'rniga demo tugma bor ("do'kon tomon 300 m yurish"), QR o'rniga kodni qo'lda kiritish.
  To'liq ishlashi uchun HTTPS kerak (pastdagi 4-bo'lim).

## 3. Serverda (VPS, Docker)

```bash
git clone <repo> && cd karvandor
docker compose up -d --build
```

Bu Postgres va ilovani ishga tushiradi: `http://SERVER_IP:3000`. Ma'lumotlar Docker volume'da saqlanadi.
Docker'siz: Node.js o'rnating va `DATABASE_URL=postgres://... npm start` (pm2 yoki systemd bilan).

Standart rejim — **production**: `.env` faylida quyidagilar bo'lmasa, server ishga tushmaydi:

```
KARVANDOR_MODE=production
JWT_SECRET=<kamida 32 belgili tasodifiy satr>
ADMIN_BOT_TOKEN=...   DRIVER_BOT_TOKEN=...   SHOP_BOT_TOKEN=...
YANDEX_MAPS_API_KEY=...   # ixtiyoriy, faqat do'kon joyini tanlash uchun
```

production rejimida demo kirish o'chadi va Telegram imzosi majburiy tekshiriladi.
Serverda faqat sinov (demo) kerak bo'lsa — buyruq qatorida aniq yoqing: `KARVANDOR_MODE=demo docker compose up -d`.
`KARVANDOR_MODE=demo` ni `.env` ga yozmang (SEC-R18-02): `.env` boshqa serverga ko'chirilsa, u jim turib demo rejimida
ishga tushadi. `.env.example` da bu qator ataylab izohda — lokal demo uchun `cp .env.example .env && npm run demo` yetarli.
Demo serverga haqiqiy ma'lumot kiritmang.

Demo rejimi production bazada ishga tushmaydi (SEC-R23-01): production server har ishga tushganda va
`create-superadmin.js` bazaga production belgisini yozadi; belgi yoki haqiqiy (demo seed'dan tashqari) foydalanuvchi
bor bazada `npm run demo` / `KARVANDOR_MODE=demo` hech narsa yozmasdan to'xtaydi. Demo va production bitta serverda
bo'lsa, demo'ni alohida compose loyihasida (alohida volume'lar) ishga tushiring:
`KARVANDOR_MODE=demo PORT=3001 docker compose -p karvandor-demo up -d`; noutbukda — alohida papka:
`KARVANDOR_DATA_DIR=./data-demo npm run demo`.

**Demo'ni hech qachon production bazaga qarshi ishga tushirmang** (SEC-R24-04): demo bazadagi har bir foydalanuvchi
Telegram imzosisiz kira oladi, shuning uchun demo bazaga haqiqiy odamlarni qo'shmang (`create-superadmin.js` demo
bazani rad etadi). `schema_migrations` dagi `mode/production` belgisini qo'lda o'chirmang yoki o'zgartirmang — bu
demo'ga qarshi himoyani o'chiradi. `data-demo/` kabi `data-*` papkalar git'da e'tiborsiz qoldiriladi (`.gitignore`).

O'rnatilgan PGlite (`DATABASE_URL`'siz) **faqat bitta host va bitta jarayon** uchun (SEC-R23-02): bir nechta
konteyner yoki umumiy Docker volume / tarmoq diski bitta `data/` papkani ochsa, qulf boshqa hostdagi jarayonni
tekshira olmaydi va ma'lumot jim yo'qolishi mumkin. Docker va serverda faqat Postgres (`DATABASE_URL`) ishlating —
`docker-compose.yml` standart shunday.

Demo'dan production'ga o'tishda bazani albatta tozalang: production server demo ma'lumotli bazada ishga tushmaydi
(SEC-R22-01) — demo foydalanuvchilarning (masalan superadmin `900000099`) Telegram ID'lari haqiqiy akkauntlarga tegishli
bo'lishi mumkin. Docker: `docker compose down -v && docker compose up -d` (hamma ma'lumot o'chadi), noutbuk: `npm run reset`.

`npm run reset` faqat demo (yoki bo'sh) bazani bayroqsiz o'chiradi: production bazada (belgi yoki haqiqiy
foydalanuvchi) hech narsa o'chirmasdan to'xtaydi. Production ma'lumotini ataylab butunlay o'chirish uchun (avval
nusxa oling): `npm run reset -- --i-understand-production`.

## 4. Telegram ichida (Mini App)

Telegram Mini App faqat **HTTPS** manzilni ochadi.

* Sinov uchun noutbukdan: `npm run demo`, keyin boshqa terminalda
  `npx cloudflared tunnel --url http://localhost:3000` — chiqqan `https://....trycloudflare.com` manzilini oling.
* Serverda: domen + HTTPS (masalan Caddy yoki Nginx + Let's Encrypt) ilovaning 3000-portiga.

@BotFather → botingiz → *Bot Settings → Menu Button* (yoki `/newapp`) ga manzilni bering:
`https://<manzil>/haydovchi/` (haydovchi boti), `https://<manzil>/dokon/` (do'kon boti), `https://<manzil>/admin/` (admin boti).
Telegram ichida GPS va QR skaner (Telegram'ning o'z skaneri) ishlaydi.

## Xarita

Dispetcher, yuk beruvchi va haydovchi xaritalari OpenStreetMap asosida: MapLibre GL (o'z serverimizdan,
/vendor/maplibre; zaxira unpkg.com) va OpenFreeMap plitkalari (tiles.openfreemap.org). Kalit kerak emas. Internet yoki kutubxona bo'lmasa — haqiqiy koordinatalar
asosidagi sxematik xarita ("SXEMA" yozuvi bilan). `YANDEX_MAPS_API_KEY` endi faqat do'kon ilovasidagi joy tanlashda
ishlatiladi (ixtiyoriy).

## Muammolar

| Belgi | Yechim |
|---|---|
| `EADDRINUSE` / port band | `PORT=3001 npm start` |
| Telefonda ochilmaydi | Bir Wi-Fi'dami? Firewall 3000-portga ruxsat berdimi? |
| Ma'lumotlar aralashib ketdi | `npm run reset` |
| `production rejimi DEMO ma'lumotli bazada ishga tushmaydi` | Baza demo'dan qolgan: `npm run reset` (Docker: `docker compose down -v`), yoki demo uchun `npm run demo` |
| `demo rejimi PRODUCTION bazada ishga tushmaydi` | Bu production baza: demo uchun alohida papka (`KARVANDOR_DATA_DIR=./data-demo npm run demo`) yoki Docker'da `docker compose -p karvandor-demo` |
| `Bu PRODUCTION baza — npm run reset uni o'chirmaydi` | Bu papkada haqiqiy ma'lumot bor. Demo uchun boshqa papka: `KARVANDOR_DATA_DIR=./data-demo npm run demo`. Ataylab o'chirish: `npm run reset -- --i-understand-production` |
| `bu DEMO baza — haqiqiy superadmin bu yerda yaratilmaydi` | `create-superadmin.js` ni production bazada ishga tushiring (boshqa `KARVANDOR_DATA_DIR` yoki production `DATABASE_URL`) |
| `Baza papkasi band` | Shu `data/` papkasida server ishlab turibdi: avval uni to'xtating (o'rnatilgan baza bitta jarayonga; `npm run reset` ham server ishlab turganda rad etadi). Xatoda ko'rsatilgan pid Karvandor emasligiga ishonch hosil qilsangiz — `data/pglite.lock` ni o'chiring |
| Telegram "ochib bo'lmadi" | Manzil `https://` bilan boshlanadimi? |
