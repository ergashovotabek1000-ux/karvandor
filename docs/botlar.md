# Karvandor botlari: har bir rol uchun bitta bot

Karvandor ekotizmida har bir rolning o'z Telegram boti va o'z Mini App ilovasi bor.
Hamma botlarni **bitta jarayon** (bot gateway) yuritadi: `npm start` ularni avtomatik ishga tushiradi.

> **Xavfsizlik:** bot tokeni — bu botning paroli. Uni hech kimga, hech qanday chatga
> (jumladan Claude'ga ham) yubormang va GitHub'ga commit qilmang. Token faqat serverdagi
> `.env` faylida yoki hosting "secrets" bo'limida turadi. `.env` fayli `.gitignore` da.

## Botlar ro'yxati

| Rol | `.env` o'zgaruvchisi | Taklif etilgan username | Ochiladigan ilova | Holat |
| --- | --- | --- | --- | --- |
| Superadmin | `SUPERADMIN_BOT_TOKEN` | karvandor_admin_bot | `/superadmin/` | Alohida ilova tayyorlanmoqda; hozircha `/admin/` ochiladi |
| Korxona rahbari | `DIRECTOR_BOT_TOKEN` | karvandor_rahbar_bot | `/rahbar/` | Hozircha `/admin/` ochiladi |
| Dispetcher | `DISPATCHER_BOT_TOKEN` | karvandor_dispetcher_bot | `/dispetcher/` | Tayyor: buyurtmalar, biriktirish, xarita |
| Logistika kompaniyasi | `LOGCOMPANY_BOT_TOKEN` | karvandor_logistika_bot | `/logistika/` | Hozircha `/admin/` ochiladi |
| Haydovchi | `DRIVER_BOT_TOKEN` | karvandor_haydovchi_bot | `/haydovchi/` | Tayyor |
| Do'konchi | `SHOP_BOT_TOKEN` | karvandor_dokon_bot | `/dokon/` | Tayyor |
| Yuk egasi | `CARGO_BOT_TOKEN` | karvandor_yuk_bot | `/yuk/` | Tayyorlanmoqda; bot hozircha faqat xabar beradi |

**Haydovchi boti va jonli joylashuv.** Haydovchi bot chatida 📎 → Joylashuv → «Jonli joylashuvni ulashish»ni
tanlasa, har bir yangilanish bazaga yoziladi (ilova yopiq bo'lsa ham) va dispetcher hamda yuk beruvchi xaritasida
mashina haqiqiy joyida ko'rinadi. Faqat Karvandor'da haydovchi sifatida ro'yxatdan o'tgan Telegram akkaunti qabul
qilinadi. Yo'riqnoma: botda `/joylashuv`.

Username'lar taklif: band bo'lsa boshqasini tanlang (oxiri `bot` bilan tugashi shart).
Ro'yxatning yagona manbai: `backend/src/config/roleApps.js`.

## 1. Botlarni yaratish (har bir rol uchun bir marta)

1. Telegram'da **@BotFather** ni oching va `/newbot` yozing.
2. Nomini yozing, masalan `Karvandor Haydovchi`.
3. Username yozing, masalan `karvandor_haydovchi_bot`.
4. BotFather token beradi (`123456789:AA...` ko'rinishida). Uni **faqat** serverdagi `.env` ga yozing:
   ```
   DRIVER_BOT_TOKEN=123456789:AA...
   ```
5. Qolgan rollar uchun ham takrorlang. Hamma 7 tasini birdaniga yaratish shart emas:
   tokeni yo'q bot shunchaki ishga tushmaydi.

## 2. HTTPS manzil

Telegram Mini App faqat `https://` manzilda ochiladi. `.env` ga serveringiz manzilini yozing:

```
PUBLIC_URL=https://karvandor.uz
```

Bot shu manzilga ilova yo'lini qo'shib ochadi (masalan `https://karvandor.uz/haydovchi/`).
Noutbukda sinash uchun vaqtinchalik HTTPS manzil: `cloudflared tunnel --url http://localhost:3000`
(yoki ngrok) — chiqqan `https://...` manzilni `PUBLIC_URL` ga yozing.

## 3. Ishga tushirish

```
KARVANDOR_MODE=production npm start
```

Botlar **long polling** ishlatadi: domen, ochiq port yoki `setWebhook` kerak emas. Serverda `/webhook`
marshruti yo'q (TASK-022, SEC-R18-01) va `WEBHOOK_SECRET` talab qilinmaydi. Agar bot uchun avval webhook
o'rnatilgan bo'lsa, uni o'chiring (`https://api.telegram.org/bot<TOKEN>/deleteWebhook`), aks holda long polling ishlamaydi.

Terminalda har bir bot uchun `@username ishlayapti → https://...` qatori chiqadi.
Botda `/start` bosing: Mini App tugmasi chiqadi; chat pastidagi menyu tugmasi ham ilovani ochadi.

- Botlarni o'chirish: `KARVANDOR_BOTS=off npm start`.
- Eski `bots/admin-bot`, `bots/driver-bot`, `bots/cargo-bot` paketlari **legacy** (ishlatmang): ular
  `NODE_ENV=production` da hech qanday update qabul qilmaydi (avval webhook'ga tayangan, webhook olib tashlangan).
  Ularni gateway bilan bir vaqtda ishga tushirmang: bitta token bilan ikki jarayon ishlasa Telegram xato beradi.

## Kim qaysi botga kira oladi

Kirishda server Telegram imzosini tekshiradi va imzo **qaysi bot tokeni** bilan qo'yilganini aniqlaydi.
So'ng foydalanuvchi roli shu botga mosligini tekshiradi. Masalan, haydovchi rahbar botini ochsa,
"Bu bot faqat Korxona rahbari uchun" xabari chiqadi (`403 ROLE_MISMATCH`).
Foydalanuvchilar va ularning rollari `users` jadvalida (Telegram ID bo'yicha).

## Nima tekshirilgan, nima yo'q

- Tekshirilgan (avtomatik testlar, `backend/test/roleApps.test.js`): token tanlash, HTTPS manzil,
  `/start` javobi va tugma, bir xil tokenni ikki marta ishga tushirmaslik, imzo qaysi botdan kelganini aniqlash,
  rol mos kelmasa rad etish, token logga yozilmasligi. Telegram API soxta javoblar bilan sinaldi.
- Hali tekshirilmagan: haqiqiy Telegram botlari bilan (sinov muhitida telegram.org yopiq).
