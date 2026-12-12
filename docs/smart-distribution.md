# Smart Distribution moduli

Ishlab chiqaruvchi kompaniyadan chiqqan katta yukni bir nechta manzilga taqsimlash,
cross-docking nuqtasida katta transportdan kichik transportlarga o'tkazish va do'konlarga
yetkazishni boshqaradi. Bu ochiq yuk birjasi emas: barcha jo'natmalar ishlab chiqaruvchi
kompaniya va uning tasdiqlangan logistika hamkorlari doirasida.

## Demo senariy

Navoiydagi un zavodi 375 qop un jo'natadi: Samarqand 150 qop, Qarshi 225 qop.
Katta yuk mashinasi (hamkor Navoiy Trans, 20 t) Navoiydan chiqadi. Samarqand cross-dockda
150 qop ikki kichik transportga taqsimlanib, 4 ta do'konga yetkaziladi. Qolgan 225 qop
Qarshiga davom etadi va u yerda ham xuddi shunday taqsimlanadi.

### Lokal ishga tushirish (Supabase'siz, oddiy Postgres bilan)

```bash
npm install
createdb karvandor_demo
DATABASE_URL=postgres://postgres@localhost:5432/karvandor_demo npm run db:setup-local -w backend

# API (faqat auth + Smart Distribution)
KARVANDOR_MODE=demo DATABASE_URL=postgres://postgres@localhost:5432/karvandor_demo \
JWT_SECRET=dev-secret ALLOW_INSECURE_DEV_AUTH=true SD_DEMO_TOOLS=true npm run dev:pg -w backend
# Standart faqat 127.0.0.1 da tinglaydi (boshqa qurilmadan ochish uchun: HOST=0.0.0.0)

# Mini App (boshqa terminalda)
cd apps/admin-miniapp && python3 -m http.server 8080
# Brauzer: http://localhost:8080 -> "Dispecher" -> "Smart Distribution"
```

Telegram'dan tashqarida panel yuqorisida demo foydalanuvchini tanlash mumkin
(zavod rahbari, dispetcher, hamkor, hamkor bo'lmagan kompaniya, 5 ta haydovchi).
`ALLOW_INSECURE_DEV_AUTH=true` faqat lokal demo uchun; production'da Telegram imzosi har doim tekshiriladi.

### Ekranlar (dispetcher / zavod rahbari)

- **Umumiy ko'rinish** — 7 ta ko'rsatkich (faol jo'natmalar, yo'ldagi transport, cross-docking,
  kutilayotgan topshirish, yetkazilmoqda, yetkazildi, kechikish) va har biri uchun ish jadvali.
  "Yuklandi", "Topshirildi", "Qabul qilindi" tugmalari shu yerning o'zida ishlaydi.
- **Jo'natma → Pasport** — marshrut sxemasi (Navoiy → Samarqand 150 → Qarshi 225), 7 savolga javob
  (qayerdan, qayerga/qancha, katta transport, cross-dock, kichik transportlar, do'konlar, topshirildi/qoldiq),
  yuk balansi (har bir qop hozir qayerda) va katta transport kartasi.
- **Cross-docking** — kelish, qabul (sifatli/shikast/yetishmadi), qayta yuklash, kichik transportlar,
  1–3 soatlik maqsadga nisbatan taymer va kechikish ogohlantirishi.
- **Mahalliy yetkazish** — har bir kichik transport, do'konlar navbati, har do'kon holati va qabulni tasdiqlash.
- **Timeline** — yo'nalishlar bo'yicha bosqichlar jadvali, xronologiya, topshirish dalolatlari va audit log.
- Har bir jo'natmada **"Keyingi qadam"** qatori navbatdagi amalni bitta tugma bilan ko'rsatadi.

**Demo rejimi.** Brauzerda (Telegram'dan tashqarida) yuqorida `DEMO` belgili panel chiqadi: demo foydalanuvchini
tanlash va "375 qoplik demo jo'natmani tayyorlash" tugmasi. Tugma oddiy API amallari orqali jo'natma, 8 ta do'kon
buyurtmasi, katta transport, reja va 4 ta kichik transport reysini yaratadi. Bunday jo'natma `DEMO` deb belgilanadi.
Telegram ichida demo panel ko'rinmaydi.

### Demo bazani qayta tiklash (namoyish oldidan)

```bash
DATABASE_URL=postgres://postgres@localhost:5432/karvandor_demo npm run db:reset-local -w backend -- --yes
```

Bazadagi barcha ma'lumot o'chadi va seed qayta yuklanadi (faqat lokal baza, production'da ishlamaydi).
Demo jo'natma yarim yo'lda qolsa, transportlar band bo'ladi va yangi demo yaratilmaydi — shunda bazani tiklang.

### Demo vositalari (faqat lokal)

`dev-pg-server` da `KARVANDOR_MODE=demo` va `SD_DEMO_TOOLS=true` ni aniq bering
(server ularni o'zi qo'ymaydi, TASK-023 / SEC-R22-03); `npm run demo` da `SD_DEMO_TOOLS` berilmagan bo'lsa yoqiladi.
`KARVANDOR_MODE=demo` siz o'chiq (SEC-R18-03); production'da endpointlar 404.
- **Faol demo jo'natmalarni yopish** — yarim yo'lda qolgan DEMO jo'natmalar bekor qilinadi, transportlar bo'shaydi
  (bazani tiklash shart emas). Yangi demo yaratilganda oldingi faol demo avtomatik yopiladi.
- **Simulyatsiya: vaqtni surish** — DEMO jo'natmaning ochiq cross-docking taymerini oldinga suradi, kechikish
  ogohlantirishini sahnada ko'rsatish uchun. Audit'ga «simulyatsiya» deb yoziladi.
- Cross-docking maqsadli vaqti va ogohlantirish chegarasi: «Cross-docking nazorati» → «Sozlamalar» (rahbar).

Batafsil: [hackathon-hardening.md](hackathon-hardening.md) (o'zgarishlar, Telegram auth test rejasi, haydovchi/do'kon rejasi).

### Demo foydalanuvchilar (faqat lokal, `ALLOW_INSECURE_DEV_AUTH=true`)

Parol yo'q: Mini App yuqorisidagi `DEMO` panelidan tanlanadi (Telegram ID seed'da).

| Rol (Mini App'da) | Foydalanuvchi | Telegram ID | Nimani ko'radi |
|---|---|---|---|
| Dispetcher | Malika Karimova — Navoiy Un Zavodi | 900000002 | Barcha ekranlar, barcha amallar |
| Rahbar | Dilshod Rahimov — Navoiy Un Zavodi | 900000001 | Dispetcher bilan bir xil ekranlar (hamkorni tasdiqlash hozircha faqat API orqali) |
| Logistika kompaniyasi | Sardor Aliyev — Navoiy Trans (hamkor) | 900000003 | Faqat o'z transportlari topshiriqlari |
| Logistika kompaniyasi | Bobur Toshev — Buxoro Logistik (hamkor emas) | 900000004 | Hech narsa (izolyatsiya namoyishi) |
| Haydovchi | Akmal Yusupov — 85 A 123 BC (fura) | 900000011 | Line-haul topshirig'i |
| Haydovchi | Jasur Nazarov — 30 B 456 CD (Samarqand) | 900000012 | O'z reysi va do'konlari |

### Tavsiya etilgan namoyish ketma-ketligi (~7 daqiqa)

1. Bazani tiklang, serverlarni ishga tushiring, Dispetcher → Smart Distribution (bo'sh dashboard).
2. "375 qoplik demo jo'natmani tayyorlash" → Pasport: 7 savolga javob, marshrut, yuk balansi (hammasi zavodda).
3. "Keyingi qadam": Zavodda yuklandi → Yo'lga chiqdi. Umumiy ko'rinishga qayting: transport yo'lda.
4. Samarqand: keldi → tushirish → qabul (150) → 2 ta kichik transportga topshirish → yo'lga chiqdi. Cross-docking tabida taymer.
5. Mahalliy yetkazish: bitta do'konni to'liq, bittasini qisman (izoh bilan) tasdiqlang. Yuk balansida farq ko'rinadi.
6. Qarshi (225) alohida kuzatilishini ko'rsating: o'z cross-dock sessiyasi, taymeri va reyslari. Kechikishni ko'rsatish uchun
   Cross-docking tabida «Simulyatsiya: vaqtni surish» (masalan 130 daqiqa) — sariq, so'ng qizil ogohlantirish chiqadi.
7. Rol almashtiring: hamkor (Sardor) faqat o'z topshiriqlarini, Buxoro Logistik hech narsani ko'rmaydi; haydovchi "Yetib keldim".
8. Timeline: bosqichlar, topshirish dalolatlari va audit log (kim, qachon).

### Supabase bilan

1. `supabase/migrations/002_*` … `007_*` fayllarini tartib bilan qo'llang.
2. Demo kerak bo'lsa `supabase/seed/smart_distribution_demo.sql` ni ishga tushiring.
3. Backend: `npm run dev:backend` (`/api/v1/distribution` avtomatik ulanadi).

### Testlar

```bash
npm test -w backend                                   # yadro testlari (DB'siz)
TEST_DATABASE_URL=postgres://postgres@localhost:5432/postgres npm test -w backend
```

Ikkinchi buyruq vaqtinchalik baza yaratib, butun demo senariyni HTTP API orqali o'tkazadi
va har qadamda salbiy holatlarni ham tekshiradi (26 test).

## Arxitektura qarorlari

| Qaror | Sabab |
|---|---|
| Mavjud Express + Supabase saqlandi, yangi framework yo'q | Talab: loyihani qayta yozmaslik |
| Biznes qoidalari Postgres funksiyalarida (`004_*`), Express faqat yupqa qatlam | Har amal bitta tranzaksiya: miqdor, holat, tarix va audit birga yoziladi yoki birga bekor bo'ladi |
| Har amal jo'natma qatorini `FOR UPDATE` bilan qulflaydi | Bir vaqtda ikki marta tasdiqlash imkonsiz (testda parallel so'rovlar bilan tekshirilgan) |
| `company_id`, `user_id`, rol faqat JWT'dan (`p_ctx`) | Body orqali boshqa kompaniya ma'lumotiga kirib bo'lmaydi |
| Funksiyalar faqat `service_role` uchun, anon/authenticated'dan `EXECUTE` olib tashlangan | Publishable kalit bilan `/rpc` orqali chaqirib bo'lmaydi |
| Topshirishlar (`sd_transfers`), holatlar (`sd_status_events`), `audit_logs` faqat qo'shiladi | Tarixni o'zgartirib yoki o'chirib bo'lmaydi |
| Miqdorlar butun son, CHECK cheklovlari bilan | Noto'g'ri miqdor DB darajasida ham to'xtatiladi |
| Kuzatuv miqdor darajasida (qop), QR/palet emas | Demo uchun yetarli; QR bilan quti/palet kuzatuvi keyingi bosqich |
| UI mavjud admin Mini App ichida, alohida `distribution.js`/`distribution.css` | Mavjud shell, tokenlar va komponentlar qayta ishlatildi |

## Ma'lumotlar modeli

- `sd_partners` — ishlab chiqaruvchi tasdiqlagan logistika kompaniyalari
- `sd_products`, `sd_locations` (zavod, cross-dock, do'kon)
- `sd_shipments` — jo'natma (mahsulot, umumiy miqdor, katta transport)
- `sd_destinations` — yakuniy manzillar, har birida o'z holati va cross-dock nuqtasi
- `sd_store_orders` — oldindan shakllantirilgan do'kon buyurtmalari
- `sd_crossdock_sessions` — kelish, qabul (sifatli / shikastlangan / yetishmagan), taqsimlash, vaqt
- `sd_delivery_runs` — kichik transport reysi va yetkazish navbati
- `sd_transfers` — har bir topshirish-qabul qilish (zavod → fura → cross-dock → kichik transport → do'kon)
- `sd_status_events`, `audit_logs` — tarix
- `companies.company_type`, `vehicles.is_approved` — mavjud jadvallarga qo'shimcha

## Holat mashinasi

```
Created → Planned → Dispatched → In Transit → Arrived at Cross-Dock → Unloading
        → Transferred → Out for Delivery → Delivered
+ Delayed (ishni to'xtatmaydi, keyingi amal avtomatik davom ettiradi)
+ Exception (ishni to'xtatadi, "Davom ettirish" bilan avvalgi holatga qaytadi)
+ Cancelled (faqat cross-dockka yetib kelguncha)
```

Holat har bir yo'nalishda (Samarqand, Qarshi) alohida yuritiladi. Jo'natma holati eng orqada
qolgan yo'nalishdan avtomatik hisoblanadi.

## Qoidalar va himoya

- Manzillar yig'indisi umumiy miqdordan kam/ko'p bo'lsa — ogohlantirish; rejani tasdiqlab bo'lmaydi.
- Har manzilda do'kon buyurtmalari yig'indisi manzil miqdoriga teng bo'lishi shart.
- Transport: tasdiqlangan, o'z kompaniyasi yoki tasdiqlangan hamkorniki, haydovchisi bor,
  sig'imi yetarli (miqdor × birlik og'irligi), boshqa faol topshiriqda band emas.
- Zavodda yuklangan miqdor umumiy miqdorga teng bo'lishi shart.
- Cross-dockda qabul: sifatli + shikastlangan ≤ kutilgan; farq "yetishmadi" deb yoziladi.
- Kichik transportga topshirish reys buyurtmalari yig'indisiga teng va cross-dock qoldig'idan oshmasligi kerak;
  qoldiq avtomatik hisoblanadi. Kamomad bo'lsa, dispetcher buyurtmani sabab bilan kamaytiradi.
- Do'kon qabul qildi: 0..buyurtma miqdori; kam bo'lsa izoh majburiy (qisman / yetkazilmadi).
- Takroriy tasdiqlash 409 qaytaradi (holat tekshiruvi + noyob `idempotency_key`).
- Cross-docking maqsadi 1–3 soat; oshsa dispetcherga bir marta bildirishnoma (cron har daqiqada).
- Hamkor faqat o'ziga biriktirilgan line-haul va reyslarni ko'radi (`/partner/tasks`), jo'natmaning
  to'liq ma'lumotini emas. Haydovchi faqat o'z topshiriqlarini (`/driver/tasks`).

## API (`/api/v1/distribution`)

| Metod | Yo'l | Kim |
|---|---|---|
| GET | `/master-data` | rahbar, dispetcher |
| POST | `/products`, `/locations` | rahbar, dispetcher |
| POST | `/partners` | rahbar |
| POST | `/vehicles/:id/approval` | transport egasi |
| GET/POST | `/shipments` | rahbar, dispetcher |
| GET | `/shipments/:id`, `/shipments/:id/audit` | rahbar, dispetcher |
| PUT | `/shipments/:id/destinations` | rahbar, dispetcher |
| PUT | `/destinations/:id/store-orders` | rahbar, dispetcher |
| PATCH | `/store-orders/:id` (kamaytirish) | rahbar, dispetcher |
| POST | `/shipments/:id/linehaul`, `/plan`, `/dispatch` | rahbar, dispetcher |
| POST | `/shipments/:id/depart` | dispetcher, hamkor, fura haydovchisi |
| POST | `/shipments/:id/status` (delayed, exception, cancelled, resume) | rahbar, dispetcher |
| POST | `/destinations/:id/arrive` | dispetcher, hamkor, fura haydovchisi |
| POST | `/destinations/:id/unloading`, `/verify`, `/runs` | rahbar, dispetcher |
| POST/DELETE | `/runs/:id/load`, `/runs/:id` | rahbar, dispetcher |
| POST | `/runs/:id/depart`, `/store-orders/:id/deliver` | dispetcher, reys hamkori, reys haydovchisi |
| GET | `/crossdock/board`, `/partner/tasks`, `/driver/tasks` | tegishli rol |

Tasdiqlash amallarida ixtiyoriy `Idempotency-Key` sarlavhasi qo'llab-quvvatlanadi.

## Bu bosqichda qilinmagan (alohida tasdiq kerak)

- QR yorliqlar, quti/palet darajasida kuzatuv, foto/imzo bilan proof of delivery
- Do'kon egasi ilovasi va qayta buyurtma
- Marshrutni avtomatik optimallashtirish, real vaqt GPS
- Alohida haydovchi Telegram Mini App (hozir haydovchi ko'rinishi admin Mini App ichida)
- Hamkorlik so'rovini hamkor tomonidan qabul qilish oqimi (hozir ishlab chiqaruvchi rahbari tasdiqlaydi)
