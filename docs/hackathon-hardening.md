# Smart Distribution — hackathon oldidan barqarorlashtirish

Bu hujjatda uchta narsa bor: nima o'zgargani, Telegram autentifikatsiyasini qanday tekshirish kerakligi va haydovchi hamda do'kon egasi uchun integratsiya rejasi. Rejadagi ishlar hali **yozilmagan**: ular alohida tasdiqdan keyin boshlanadi.

## 1. O'zgarishlar

| Soha | Nima o'zgardi | Qanday tekshirilgan |
|---|---|---|
| Xavfsizlik | `ALLOW_INSECURE_DEV_AUTH` va `SD_DEMO_TOOLS` faqat `NODE_ENV=development` yoki `test` **va** aniq `KARVANDOR_MODE=demo` bo'lganda ishlaydi (TASK-022, SEC-R18-03; `npm run demo` uni o'zi qo'yadi, `dev:pg` da aniq berish shart — TASK-023, SEC-R22-03). Bitta kalit yetarli emas. | `test/env.test.js` |
| Xavfsizlik | Server production'da ishga tushmaydi, agar: insecure auth yoki demo vositalari yoqilgan bo'lsa, `JWT_SECRET` zaif bo'lsa yoki Supabase va bot sozlamalari namunaviy qiymatda qolgan bo'lsa. | `test/env.test.js` (`src/index.js` alohida jarayonda ishga tushirib ko'riladi) |
| Xavfsizlik | Telegram `initData` 24 soatdan eski bo'lsa rad etiladi. Bu ushlab qolingan ma'lumot bilan qayta kirishning oldini oladi. Muddat `TELEGRAM_AUTH_MAX_AGE_SEC` bilan sozlanadi. | `test/core.test.js` |
| Baza | Barcha `sd_*` funksiyalari anon va authenticated rollar uchun yopiq. RLS yoqilgan, tarix jadvallari append-only. | `test/dbsecurity.test.js`, `npm run check:env` |
| Cross-docking | Har bir kompaniyaning o'z sozlamasi bor: maqsadli vaqt 60–180 daqiqa, ogohlantirish chegarasi maqsaddan kichik. Kelish paytidagi qiymatlar sessiyada saqlanadi. Holatlar: me'yorda, sariq ogohlantirish, qizil kechikish. Sozlamani faqat rahbar o'zgartiradi, o'zgarish audit'ga yoziladi. Migratsiya 006. | e2e test 15, brauzer |
| Demo | "Faol demo jo'natmalarni yopish" tugmasi faqat DEMO belgili jo'natmalarga ta'sir qiladi va transportlarni bo'shatadi. Qayta demo yaratilganda oldingisi avtomatik yopiladi. "Simulyatsiya: vaqtni surish" kechikishni sahnada ko'rsatish uchun. Ikkalasi audit'ga yoziladi va production'da 404 qaytaradi. Migratsiya 007. | e2e test 16, brauzer |
| UI | "Yangilash" tugmasi ma'lumotnomani (transport, joylar) ham yangilaydi. Transport yoki do'kon tanlanadigan oyna ochilishidan oldin 1 daqiqadan eski ro'yxat qayta yuklanadi. Demo tugmasi ikki marta bosilsa ham demo bitta yaratiladi. | brauzer |

### Deploy oldidan tekshiruv

```bash
# .env bo'yicha; DATABASE_URL berilsa baza ham tekshiriladi (migratsiyalar, RLS, funksiya huquqlari)
NODE_ENV=production DATABASE_URL=<Supabase connection string> npm run check:env -w backend
```

Skript lokal Postgres'da tekshirilgan. **Haqiqiy Supabase loyihasida hali ishga tushirilmagan.** Supabase'da birinchi marta ishga tushirganda natijani alohida tekshirish kerak.

## 2. Telegram Mini App autentifikatsiyasini tekshirish rejasi

Bu bosqich hali bajarilmagan: unga haqiqiy bot tokenlari va HTTPS manzil kerak.

1. **Tayyorgarlik.**
   - @BotFather'da test botlarini yarating (admin va haydovchi).
   - Staging `.env` faylini to'ldiring: `NODE_ENV=production`, `ALLOW_INSECURE_DEV_AUTH=false`, `SD_DEMO_TOOLS=false`, haqiqiy tokenlar va kuchli `JWT_SECRET`.
   - `npm run check:env` buyrug'i xatosiz o'tishi kerak.
2. **Mini App manzili.**
   - Mini App'ni HTTPS'ga joylang (Vercel yoki ngrok).
   - Botda menyu tugmasi yoki `web_app` tugmasi shu manzilga ochilsin.
   - Mini App `KARVANDOR_API_URL` orqali backend'ga ulanadi.
3. **Ijobiy holat.** Seed'dagi Telegram ID o'rniga haqiqiy foydalanuvchining ID'si `users.telegram_id` ga yoziladi. U kompaniya va rolga bog'langan bo'lishi kerak. Mini App ochilganda kirish muvaffaqiyatli bo'lishi va DEMO paneli ko'rinmasligi kerak.
4. **Salbiy holatlar.** Har biri qo'lda va `curl` bilan tekshiriladi:
   - `hash` o'zgartirilgan `initData` → 401.
   - Admin bot `initData` si `botType=driver` bilan yuborilsa → 401, chunki boshqa token bilan imzolangan.
   - 24 soatdan eski `initData` → 401.
   - Kompaniyasiz foydalanuvchi → Smart Distribution 403 qaytaradi.
   - Haydovchi dispetcher endpointlarini chaqirsa → 403.
   - Begona kompaniya foydalanuvchisi → 404.
5. **Rollar.**
   - Rahbar, dispetcher, hamkor va haydovchi bilan 375 qop senariysini haqiqiy telefonda o'tkazing (iOS va Android Telegram).
   - Safari/WebView'da tekshirilmagan narsalar shu bosqichda ko'riladi: modal, raqam kiritish, gorizontal jadval.
6. **Ma'lum cheklov.** Admin botga birinchi kirgan noma'lum foydalanuvchi kompaniyasiz "dispatcher" bo'lib yaratiladi. U hech narsa ko'rmaydi (403), lekin bazada yozuv paydo bo'ladi. Buni taklif yoki tasdiq oqimiga o'tkazish tavsiya etiladi.

## 3. Haydovchi va do'kon egasi: integratsiya rejasi (kod yozilmagan)

Asosiy tamoyil: mavjud arxitektura saqlanadi.

- Biznes qoidalari Postgres'dagi `sd_*` funksiyalarida qoladi. Express faqat yupqa qatlam (`/api/v1/distribution`).
- Kirish Telegram orqali, JWT ichida `role` va `companyId` bor.
- Har bir amal `p_ctx` bilan tekshiriladi va audit'ga yoziladi.

### 3.1 Haydovchi

**Hozir bor:**
- `GET /driver/tasks` faqat haydovchi o'zi biriktirilgan transport topshiriqlarini qaytaradi.
- Haydovchi "Yo'lga chiqdim", "Yetib keldim" (line-haul) va "Do'kon qabul qildi" amallarini bajara oladi.
- Begona reys so'ralsa 404 qaytadi (e2e test 8).
- Ekran admin Mini App ichida.

**Qo'shiladigan narsalar:**

| # | Ish | Qayerda | Test |
|---|---|---|---|
| H1 | Yukni qabul qilganini haydovchi ham tasdiqlaydi: zavodda va cross-dock'da u miqdorni o'zi kiritadi. Dispetcher kiritgan miqdor bilan farq bo'lsa ogohlantirish chiqadi. | Yangi `sd_transfer_acks` jadvali (append-only, `transfer_id`, `role`, `qty`, `note`). Funksiyalar: `sd_ack_transfer`, `sd_driver_tasks` kengaytiriladi. | Faqat o'z transferini tasdiqlaydi. Takroriy tasdiq 409. Farq bo'lsa audit va ogohlantirish. |
| H2 | Alohida haydovchi Mini App. U mavjud `renderTasks` ko'rinishini qayta ishlatadi: `distribution.js` ning haydovchi qismi alohida sahifaga ulanadi. Driver bot'dagi `web_app` tugmasi shu sahifani ochadi. | `apps/driver-miniapp` (statik HTML, mavjud tokenlar) | Brauzer: faqat o'z topshiriqlari. 390 px ekran. |
| H3 | "Yetib keldim" bosilganda sessiya taymeri ishga tushadi. Bu hozir ham shunday ishlaydi, faqat haydovchi ekranida taymer ko'rsatiladi. | UI | Brauzer |

### 3.2 Do'kon egasi

**Hozir bor:**
- Do'kon `sd_locations` (type `shop`) yozuvi sifatida mavjud.
- Qabulni dispetcher yoki haydovchi tasdiqlaydi.
- Kam qabul qilinsa izoh majburiy. Takroriy tasdiq 409 qaytaradi.

**Qo'shiladigan narsalar:**

| # | Ish | Qayerda | Test |
|---|---|---|---|
| D1 | `shop` roli va do'konga a'zolik: foydalanuvchi bir yoki bir nechta do'kon joyiga bog'lanadi. Uni ishlab chiqaruvchi dispetcheri taklif qiladi. | Yangi `sd_location_members` jadvali (`location_id`, `user_id`, `status`), `sd_invite_shop_user` funksiyasi | Begona do'kon ma'lumotiga yetib bo'lmaydi: 404. |
| D2 | `GET /shop/orders`: do'kon o'z buyurtmalarini, yetkazish holatini, transport raqamini va taxminiy navbatini ko'radi. | `sd_shop_orders(p_ctx)` faqat a'zo bo'lgan joylar bo'yicha | Ikki do'kon bir-birining buyurtmasini ko'rmaydi. Haydovchi telefoni ko'rinadi, boshqa ma'lumot ko'rinmaydi. |
| D3 | Do'kon miqdorni tasdiqlaydi yoki kamomadni izoh bilan qayd etadi. Bu mavjud `POST /store-orders/:id/deliver` ning ruxsatini `shop` roliga kengaytiradi. Ikki bosqichli variant ham bor: haydovchi "topshirdim" deydi, do'kon "qabul qildim" yoki "farq bor" deydi. Farq bo'lsa holat `disputed` bo'ladi va dispetcherga xabar boradi. | `sd_confirm_store_delivery` ga rol tekshiruvi; `disputed` holati uchun alohida migratsiya | To'liq, qisman va nizo holatlari. Takroriy tasdiq 409. Audit. |
| D4 | Do'kon ilovasi. Kirish Telegram orqali (alohida bot yoki cargo bot). Qayta buyurtma — keyingi bosqich, hozir kiritilmaydi. | `apps/shop-miniapp` | Brauzer va qurilmada. |

**Tartib va baho:** H1 → D1 → D2 → D3 → H2 → D4.
- Har bir qadam alohida migratsiya va testlar bilan chiqadi.
- Taxminan 7–9 ish kuni.
- Bu baho kodga asoslangan taxmin, hali tasdiqlanmagan.
