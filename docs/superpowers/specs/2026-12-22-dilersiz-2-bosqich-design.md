# Dilersiz yetkazish — 2-bosqich: haqiqiy baza, Telegram orqali kirish, botlar

Sana: 2026-12-22. Oldingi bosqich: `2026-12-07-dilersiz-yetkazish-design.md` (demo, xotiradagi store).

## Maqsad va sabab

1-bosqichdagi demo jarayoni (zavod → kross-dok → tuman mashinasi → do'kon) haqiqiy odamlar o'z telefonida ishlatadigan tizimga aylanadi. Bu birinchi pilot uchun: haqiqiy zavod, logistika korxonasi, haydovchilar va do'konlar. Mantiq va qoidalar (G5, do'kon tasdiqlagandagina yakun, 60 daqiqalik ogohlantirish) 1-bosqichdagidek qoladi. O'zgaradigani: ma'lumot qayerda saqlanishi, kim qanday kirishi va xabar qanday yetkazilishi.

## Maqsadlar

- Barcha dilersiz yetkazish ma'lumotlari Supabase'da saqlanadi (loyiha `exfyyzapaxpdnainamax`, nomi «biznesbop-ai» → foydalanuvchi uni «karvandor» deb qayta nomlaydi). Jadvallar `public` bo'limida turadi. Eski BiznesBop ma'lumotlari `biznesbop_backup` bo'limiga zaxiralangan, bu ishga tegilmaydi.
- Har bir rol Telegram orqali kiradi: Mini App initData tekshiriladi va JWT beriladi. Demo sarlavhasi (`X-Demo-User`) haqiqiy rejimda ishlamaydi.
- Botlar:
  - **yuk egasi boti** (mavjud cargo-bot): zavod xodimi jo'natma yaratadi;
  - **admin boti** (mavjud): dispecher reyslarni tasdiqlaydi va mashinani almashtiradi, superadmin korxonalar va reklamani boshqaradi;
  - **haydovchi boti** (mavjud): fura va tuman mashinasi haydovchilari reysni ko'radi, «1 soat qoldi» xabari keladi;
  - **do'kon boti** (yangi, 4-bot): do'kon buyurtma beradi, mashinani kuzatadi va yukni qabul qiladi.
- Ro'yxatdan o'tish:
  - superadmin zavod va logistika korxonasini qo'shadi;
  - korxona haydovchini taklif havolasi orqali chaqiradi va o'zi tasdiqlaydi (G5);
  - zavod do'konni taklif havolasi orqali qo'shadi.
- 60 daqiqalik ogohlantirish va mashina joylashuvi haqiqiy vaqt bo'yicha ishlaydi: backendda har daqiqada ishlaydigan rejalashtirgich bor, xabar haydovchi boti orqali yuboriladi.
- Demo (`npm run demo`, video yozuvchi va smoke test) xotiradagi rejimda o'zgarmay ishlashda davom etadi.

## Maqsad emas

- To'lov va nasiya (oldin kelishilgan).
- Yo'l tirbandligini optimallashtirish, ombor qoldig'i, reklamani do'konlarning o'zi joylashi.
- Serverga joylash (deploy). Bu keyingi qadam bo'ladi va foydalanuvchining Railway/Vercel kirish ma'lumotlarini talab qiladi. Bu bosqichda tizim mahalliy kompyuterda Telegram bilan ishlaydigan darajaga yetkaziladi.

## Anti-maqsadlar (texnik jihatdan ishlasa ham muvaffaqiyatsizlik hisoblanadi)

- Korxona tasdiqlamagan haydovchi yoki mashina yuk oladi yoki reysga biriktiriladi.
- Tekshiruvdan o'tmagan Telegram ma'lumoti bilan kimdir boshqa foydalanuvchi nomidan kiradi (hozirgi «dev mode» teshigi yopiladi).
- Bir rol boshqa korxonaning ma'lumotlarini ko'radi yoki o'zgartiradi (G2).
- Haydovchiga ogohlantirish ikki marta keladi yoki umuman kelmaydi.

## Cheklovlar

- Backend: Express, Node 22. Bazaga ulanish service key orqali mavjud `@supabase/supabase-js` mijozi bilan bo'ladi (`backend/src/db/supabase.js`). Yangi runtime bog'liqlik qo'shilmaydi (do'kon boti mavjud botlar kabi `grammy` ishlatadi).
- Frontend build bosqichisiz qoladi: `apps/dealerless` sahifalari backend orqali beriladi va Telegram Mini App sifatida ochiladi.
- Mavjud 58 ta test o'zgarmay o'tishi kerak. Bu ularning natijasi o'zgarmasligini anglatadi; asinxron chaqiruvlarga moslash uchun `await` qo'shilishi mumkin.
- Mashinalar jadvalining mavjud ustunlari (`plate_number`, `capacity_tons`, `type`) qayta nomlanmaydi (1-bosqich qarori). Supabase store ularni xizmatning nomlariga (`plate`, `capacity_t`, `kind`) moslaydi.

## Yondashuvlar

1. **Xizmatni asinxron qilish va Supabase store yozish (tanlangan).** Store interfeysi (`all/get/insert/update`) asinxron bo'ladi. Xotiradagi store ham asinxron interfeysga o'tadi, shunda testlar va demo bitta xizmat kodini ishlatadi. `SupabaseStore` PostgREST orqali ishlaydi: `all(table, where)` oddiy tenglik filtrlarini bazaga yuboradi, qolgan shartlar JS'da tekshiriladi. Pilot hajmi uchun yetarli; bitta xizmat kodi saqlanadi va testlar uni qoplaydi.
2. **To'g'ridan-to'g'ri Postgres ulanishi (`pg`) va SQL store.** Tranzaksiyalar bor va PGlite'da sinab ko'rish mumkin. Lekin yangi bog'liqlik va baza paroli kerak bo'ladi, mavjud kod esa supabase-js'da yozilgan.
3. **Mantiqni Postgres funksiyalariga (RPC) ko'chirish.** Atomar va tez ishlaydi, lekin rejalashtiruvchi va qoidalarni SQL'da qayta yozishga to'g'ri keladi va JS testlari yo'qoladi. Pilot uchun juda katta ish.

Tanlov: 1-yondashuv. Foydalanuvchi natija haqida gapirgani uchun qanday qurish menga topshirilgan. Narxi: PostgREST'da ko'p qadamli yozuvlar atomar emas. Buning yumshatilishi: har bir amal qayta chaqirilsa zarar qilmaydi (1-bosqichda shunday qilingan), yakunlovchi yozuv esa oxirida bajariladi.

**Reja yozilayotganda kiritilgan aniqlik (mening qarorim).** Xizmatni to'liq asinxronga qayta yozish o'rniga «ish birligi» ishlatiladi:
- har so'rovda dilersiz jadvallari bazadan xotira store'ga yuklanadi;
- o'zgarmagan sinxron xizmat ishlaydi;
- faqat qo'shilgan yoki o'zgargan qatorlar bazaga qaytarib yoziladi;
- so'rovlar bitta qulf orqali navbat bilan bajariladi (bitta backend nusxasi).

Afzalligi: xizmat kodi va 58 ta test tegilmay qoladi. Narxi: har so'rov hamma jadvallarni o'qiydi. Pilot hajmida (yuzlab qator) bu sezilmaydi, lekin katta hajmda filtrlab yuklashga o'tish kerak bo'ladi. Ikkita backend nusxasi bir vaqtda ishlasa qulf yordam bermaydi, shuning uchun pilotda bitta nusxa ishlaydi.

## Qanday qurilishi (qaror qilinganlar)

- **Baza.** `001` va `002` migratsiyalari bo'sh `public` bo'limiga qo'llanadi. Yangi `003_dealerless_live.sql` quyidagilarni qo'shadi:
  - taklif kodlari jadvali (`invites`: kod, korxona, rol, muddat, ishlatilgan vaqti);
  - `users.telegram_id`ning do'kon va yuk egasi rollariga ham mosligi;
  - xabarlar uchun indekslar.
  RLS yoqilgan qoladi: backend service key bilan ishlaydi, anon kalitga hech qanday ruxsat berilmaydi.
- **Store tanlovi.** `DL_STORE=supabase` bo'lsa Supabase store ishlaydi, `memory` bo'lsa xotira store (demo va testlar uchun standart).
- **Kirish.**
  - `POST /api/auth/telegram` initData'ni doim tekshiradi. Tekshiruvsiz kirish faqat `DEMO_AUTH=1` aniq yoqilganda mumkin; bu rejim haqiqiy store bilan birga yoqilmaydi (server ishga tushmaydi).
  - `botType` ro'yxatiga `shop` qo'shiladi.
  - Dilersiz router demo resolver o'rniga JWT'dan aktyorni oladi.
- **Rollar va botlar.**

  | Rol | Bot | Sahifa |
  |---|---|---|
  | `shipper` | cargo-bot | `zavod.html` |
  | `dispatcher` | admin-bot | `dispecher.html` |
  | `superadmin` | admin-bot | `admin-reklama.html` va korxonalar |
  | `driver` | driver-bot | `fura.html` yoki `kichik.html` (mashina turiga qarab) |
  | `shop` | shop-bot (yangi) | `dokon.html` |

- **Taklif oqimi.**
  - Bot `/start <kod>` buyrug'ini qabul qiladi va Mini App'ni kod bilan ochadi. Backend kodni tekshirib foydalanuvchini to'g'ri rol va korxonaga bog'laydi.
  - Haydovchi ro'yxatdan o'tgach `approved_by_company_at` bo'sh qoladi. Dispecher «Tasdiq kutayotgan haydovchilar» ro'yxatidan tasdiqlamaguncha G5 uni hech qayerga qo'ymaydi.
- **Rejalashtirgich.** Backend har 60 soniyada `tick(0)` ni haqiqiy soat bilan chaqiradi: joylashuvlar yangilanadi va muddati kelganda ogohlantirish yuboriladi. `notifier` haydovchi botining API'si orqali Telegram xabarini yuboradi; xabarda reysni ochadigan Mini App tugmasi bo'ladi. Ogohlantirish bir marta yuborilishi `alerted_at` orqali bazada saqlanadi, shuning uchun server qayta ishga tushsa ham takrorlanmaydi.
- **Joylashuv.** Haydovchi sahifasi Mini App ochiq turganida telefon joylashuvini `POST /locations` ga yuboradi (Telegram LocationManager, bo'lmasa brauzer geolokatsiyasi). Joylashuv bo'lmasa, rejadan hisoblangan joy ko'rsatiladi (1-bosqichdagi qaror).
- **Frontend.** `shared/api.js` token bilan ishlaydi: Telegram ichida initData'dan token oladi, demo rejimida `?as=` ishlashda davom etadi. Telefon sahifalaridagi demo soati haqiqiy rejimda telefonning o'z vaqtiga almashadi (1-bosqich qarori).
- **1-bosqichdan qolgan kamchiliklar, endi tuzatiladi:**
  - `GET /shipments/:id` faqat egasiga ochiq bo'ladi;
  - topshirishni faqat fura kross-dokka yetganda tasdiqlash mumkin;
  - xabarlar reys bo'yicha filtrlanadi;
  - tuman mashinasi tayinlanmagan bo'lsa jo'natmani boshlashda ogohlantirish chiqadi;
  - yozilgandan keyin qator qayta o'qiladi (Supabase store shuni talab qiladi);
  - `depart_at` yangilanadi.

## Quruvchiga qoldirilgan qarorlar

- Supabase store'dagi ustun moslash jadvalining aniq ko'rinishi.
- Testlar: xotira store'dagi mavjud testlar va PGlite'da migratsiyalar bilan ishlaydigan integratsiya testi (Supabase store'ni PostgREST'siz sinash uchun kichik adapter, yoki supabase-js so'rovlarini qayd qiluvchi soxta mijoz — qaysi biri ishonchliroq bo'lsa).
- Do'kon botining matnlari (uslub mavjud botlardagidek, o'zbek lotin).

## Foydalanuvchidan kerak bo'ladigan narsalar

- Supabase loyihasini «karvandor» deb qayta nomlash (Project Settings → General).
- `.env` uchun: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `JWT_SECRET`, 4 ta bot tokeni (yangi do'kon boti @BotFather'da ochiladi), `SUPERADMIN_TELEGRAM_ID`.
- Pilot uchun birinchi korxonalar: zavod, logistika korxonasi va kross-dok manzillari. Ular superadmin sahifasi orqali kiritiladi.
