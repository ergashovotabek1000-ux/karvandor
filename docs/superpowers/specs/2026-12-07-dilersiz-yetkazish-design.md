# Dilersiz yetkazish (Direct-to-Retail) — MVP dizayni

Sana: 2026-12-07 · Holat: tasdiq kutilmoqda

## 1. Maqsad va sabab

Karvandor — B2B logistika platformasi. Ko'cha yuklarini emas, platformani tanlagan
**ishlab chiqaruvchi kompaniyalarning** (masalan, un zavodi) yuklarini tashiydi. Har
bir mijoz kompaniyaning o'z yuklari va transportlarini boshqaradigan paneli bo'ladi.

Asosiy yangilik — **dilersiz yetkazish**. Klassik modelda zavod yukni dilerning
omboriga tushiradi, diler esa do'konlarga tarqatadi. Karvandorda diler bo'g'ini
olib tashlanadi:

1. Zavod bitta furada bir nechta viloyatga yuk jo'natadi. Misol: Samarqand va Qarshiga
   370 qop un.
2. Fura Samarqanddagi **uzatish nuqtasida** (kross-dok, ombor emas) 150 qopni topshiradi
   va qolganini Qarshiga olib ketadi.
3. Uzatish nuqtasida yuk tumanlar bo'yicha **kichik yuk mashinalariga** taqsimlanadi.
   Mashinalar avtomatik tayinlanadi.
4. Kichik mashinalar yukni belgilangan **do'konlarga** tarqatadi.
5. Do'kon yukni ilova orqali **qabul qilganini tasdiqlaydi**. Kerak bo'lsa, qisman
   qabul qiladi.

Do'konlar zavodga ilova orqali to'g'ridan-to'g'ri buyurtma beradi. Shu sababli fura
jo'nashidan oldin qaysi do'konga necha qop ketishi aniq bo'ladi (oldindan buyurtma
modeli).

Oqim Aviasales'ga o'xshaydi: manzil beriladi, tizim esa "fura → uzatish nuqtasi →
tuman mashinasi → do'kon" bosqichlaridan iborat zanjirni o'zi tuzadi.

## 2. Maqsadlar

- **G1.** Dilersiz oqim boshidan oxirigacha ishlaydi: zavod jo'natma yaratadi, tizim
  bosqichlarni tuzadi, fura yetkazadi, uzatish nuqtasida topshiradi, kichik mashinalar
  tarqatadi, do'konlar tasdiqlaydi.
- **G2.** Har bir rol o'z ekranida faqat o'z ishini ko'radi:
  - **zavod** (mijoz kompaniya) — desktop;
  - **dispecher** (logistika korxonasi) — desktop;
  - **fura haydovchisi** — mobil;
  - **kichik mashina haydovchisi** — mobil;
  - **do'kon** — mobil.
- **G3.** Do'kon yukni olib kelayotgan mashinaning joylashuvini xaritada ko'radi.
- **G4.** Do'kon ilovasining yuqori qismida **hududiy reklama paneli** bo'ladi.
  Reklamalarni ishlab chiqaruvchilar joylashtiradi, hozircha Superadmin boshqaradi.
  Reklama faqat belgilangan hududdagi do'konlarda ko'rinadi.
- **G5.** **Logistika korxonasi qoidasi:** biror logistika (dispecher) korxonasiga
  biriktirilmagan va u tomonidan tasdiqlanmagan mashina yoki haydovchi taklif bera
  olmaydi va tayinlanmaydi.
- **G6.** Butun oqimni ko'rsatadigan **demo video** tez tayyorlanadi.

## 3. Maqsad emas (hozircha)

- To'lov va nasiya modeli. Keyin muhokama qilinadi, MVP'da to'lov yo'q.
- Real vaqtdagi tirbandlik va murakkab marshrut optimallashtirish (bu C yo'li).
- Ishlab chiqaruvchilarning reklamani o'zi joylashtirishi (self-serve). Hozircha
  Superadmin kiritadi.
- Ombor hisobi. Uzatish nuqtasi ombor emas, yuk u yerda saqlanmaydi.

## 4. Anti-maqsadlar

- Haydovchi tasdiqlanmagan holda yuk olishi. Bu G5 ni buzadi.
- Do'kon tasdig'isiz yetkazish "yakunlandi" deb belgilanishi.
- Fura uzatish nuqtasiga yetganda kichik mashinalarning kutib turmasligi. Ombor yo'q,
  shuning uchun vaqtni moslashtirish majburiy.

## 5. Cheklovlar

- Mavjud stack saqlanadi: Express backend (`backend/`), Supabase (PostgreSQL),
  Telegram botlar va Mini App'lar (`apps/`).
- UI v2 uslubida bo'ladi: `design/v2/` (DM Sans / DM Mono, yashil brend, oq kartalar).
  Referenslardan faqat tuzilma olinadi, ularning ranglari ishlatilmaydi.
- Figma Starter tarifi: MCP chaqiruvlari cheklangan va faqat 3 ta sahifa bor. Shuning
  uchun dizayn HTML maket ko'rinishida tayyorlanadi va Figma'ga paket qilib import
  qilinadi.

## 6. Ko'rib chiqilgan yo'llar

| Yo'l | Mazmuni | Afzalligi | Kamchiligi |
|---|---|---|---|
| A | Faqat bosiladigan prototip | 1–2 kun, ko'rsatish uchun yaxshi | Haqiqiy foydalanuvchi ishlata olmaydi, kodni qaytadan yozish kerak |
| **B (tanlandi)** | Mavjud kod ustida ishlaydigan MVP. Avval ekranlar chiziladi, keyin xuddi shu ekranlar dasturlanadi | Real zavod va do'konlar bilan sinab ko'rish mumkin, kod saqlanib qoladi | Bir necha hafta |
| C | To'liq "aqlli marshrut": xarita API, tirbandlik, optimallashtirish | Eng kuchli | MVP uchun juda og'ir |

Foydalanuvchi B ni tanladi: avval dizayn, keyin ishlaydigan oqim va video.

## 7. Domen modeli (yangi)

Mavjud `orders` va `trips` jadvallari bitta A → B yo'nalishni ifodalaydi. Dilersiz oqim
uchun yangi tushunchalar kerak:

| Tushuncha | Ma'nosi |
|---|---|
| `shippers` | Ishlab chiqaruvchi mijoz kompaniya (zavod). `users.role` ga `shipper` qo'shiladi |
| `shops` | Do'kon: egasi, telefon, manzil, koordinata, viloyat va tuman. `users.role` ga `shop` qo'shiladi |
| `products` | Zavod mahsuloti: nomi, o'lchov birligi (qop), og'irligi |
| `shop_orders` + `shop_order_items` | Do'konning zavodga buyurtmasi |
| `transfer_points` | Viloyatdagi uzatish nuqtasi (kross-dok), koordinatasi bilan |
| `shipments` | Zavod jo'natmasi: bir nechta do'kon buyurtmasini bitta furaga birlashtiradi |
| `legs` | Jo'natmaning bosqichi: `linehaul` (zavod → uzatish nuqtasi, yoki zavod → viloyat) yoki `lastmile` (uzatish nuqtasi → do'konlar). Har bir bosqichga mashina va haydovchi tayinlanadi |
| `leg_stops` | Bosqichdagi to'xtashlar. Tartib raqami, do'kon yoki uzatish nuqtasi, miqdor, rejadagi vaqt (ETA) va holat |
| `handoffs` | Furadan kichik mashinaga yuk topshirish: necha qop, ikki tomon tasdig'i bilan |
| `deliveries` | Do'kon qabuli: buyurtma qilingan, kelgan va shikastlangan miqdor, rasm, tasdiq vaqti |
| `ads` | Hududiy reklama: ishlab chiqaruvchi, rasm, matn, viloyat yoki tumanlar ro'yxati, amal qilish muddati, faollik |
| `vehicle_locations` | Haydovchining oxirgi joylashuvi (Telegram live location orqali) |

Mavjud `drivers` va `vehicles` jadvallariga `approved_by_company_at` qo'shiladi. Agar u
`NULL` bo'lsa, haydovchi taklif bera olmaydi va tayinlanmaydi (G5).

## 8. Bosqichlarni tuzish (MVP qoidasi)

1. Zavod jo'natma yaratadi va unga kiradigan do'kon buyurtmalarini tanlaydi.
2. Buyurtmalar viloyatlar bo'yicha guruhlanadi. Har bir viloyat uchun uzatish nuqtasi
   tanlanadi: viloyatning standart nuqtasi.
3. Linehaul bosqichi tuziladi: zavod → 1-viloyat uzatish nuqtasi → 2-viloyat uzatish
   nuqtasi → …. Viloyatlar zavoddan uzoqlashish tartibida, oddiy masofa bo'yicha
   joylashtiriladi.
4. Har bir uzatish nuqtasida buyurtmalar tumanlar bo'yicha guruhlanadi. Har bir tuman
   guruhi uchun bitta lastmile bosqichi tuziladi. Unda to'xtashlar eng yaqin qo'shni
   qoidasi bilan tartiblanadi.
5. **Avtomatik tayinlash:** har bir lastmile bosqichi uchun quyidagi shartlarning
   barchasiga mos mashina tanlanadi:
   - `status = available`;
   - `approved_by_company_at` qiymati bor;
   - shu tuman yoki viloyatda turadi;
   - sig'imi tumanning jami og'irligiga yetadi.

   Mos mashinalar orasidan uzatish nuqtasiga eng yaqini olinadi. Mashinaning
   logistika korxonasi dispecheri tayinlashni bir bosish bilan tasdiqlaydi yoki boshqa
   mashinaga almashtiradi.
6. Vaqtni moslashtirish: lastmile mashinasi uzatish nuqtasiga furaning ETA vaqtidan
   kamida 15 daqiqa oldin yetib kelishi kerak. Fura uzatish nuqtasiga 60 daqiqa qolganda
   kichik mashina haydovchilariga Telegram xabar yuboriladi.

Viloyat va tumanlarning standart uzatish nuqtalari oldindan kiritilgan ma'lumotlar
(seed) bo'ladi.

## 9. Ekranlar (dizayn bosqichi)

`design/v2/dealerless.src.html` faylida, v2 uslubida (rasmlari `design/v2/preview/6–11`):

1. **Zavod — Yangi jo'natma (desktop).** Do'kon buyurtmalari viloyat va tuman bo'yicha
   ko'rsatiladi. Tizim tuzgan bosqichlar zanjiri Aviasales uslubidagi vaqt chizig'ida
   chiqadi: 🚛 fura → 🔁 uzatish nuqtasi → 🚐 kichik mashinalar → 🏪 do'konlar.
   Yonida xarita bo'ladi.
2. **Dispecher — Uzatish nuqtasi (desktop).** Kelayotgan fura va uning ETA vaqti,
   tumanlar bo'yicha avtomatik tayinlangan kichik mashinalar ("Tasdiqlash" va
   "Almashtirish" tugmalari bilan), topshirish holati.
3. **Fura haydovchisi — Qatnov (mobil).** To'xtashlar ro'yxati. Uzatish nuqtasida
   "150 qopni topshirish" tugmasi bo'ladi: topshirish har bir kichik mashina bo'yicha
   tasdiqlanadi.
4. **Kichik mashina haydovchisi — Tarqatish marshruti (mobil).** Xarita, navbatdagi
   do'kon, qop soni, "Yetkazdim" tugmasi.
5. **Do'kon — Bosh sahifa (mobil).** Qidiruv, hududiy reklama paneli, kategoriyalar,
   jonli xaritali "Yuk yo'lda" kartasi, mahsulotlar.
6. **Do'kon — Yukni qabul qilish (mobil).** Mahsulotlar ro'yxati: buyurtma qilingan va
   kelgan miqdor (stepper), shikastlanganini rasm bilan belgilash, "Qabul qildim"
   tugmasi.

## 10. Demo video

Ishlaydigan oqim Playwright bilan yoziladi va har bir rol ekrani ketma-ket ko'rsatiladi.
Demo ma'lumot: Navoiy un kombinati, 370 qop. Samarqandga 150 qop: Samarqand shahri,
Urgut va Pastdarg'om, 8 ta do'kon. Qarshiga 220 qop. Natijada sarlavhali MP4 yoki WebM
fayl olinadi.

Videodagi tushuntirish qoidasi (foydalanuvchi talabi): dilersiz yetkazish **sodda va
bo'rttirmasdan** tushuntiriladi. Har bir qadam uchun bitta qisqa izoh yoziladi: kim nima
qiladi. Taxminiy foiz va tejash raqamlari, shuningdek "klassik model bilan" taqqoslash
ishlatilmaydi. Faqat demo ma'lumotdagi aniq raqamlar ko'rsatiladi: qop soni, do'konlar,
vaqtlar.

## 11. Builder ixtiyoriga qoldirilganlar

- Jadvallarning aniq ustunlari va indekslari, Supabase RLS siyosatlari.
- API marshrutlarining nomlanishi.
- Xarita kutubxonasi (Leaflet + OpenStreetMap tavsiya etiladi, bepul) va masofa
  hisoblash (haversine).

## 12. Mening qarorlarim (foydalanuvchi tekshirsin)

- Qisman qabul (shikastlangan yoki kam kelgan qop) MVP'ga kiritildi: foydalanuvchi buni
  qabul qildi.
- Uzatish nuqtasi kross-dok sifatida qaraladi: yuk furadan to'g'ridan-to'g'ri kichik
  mashinaga o'tadi.
- Kichik mashinani tayinlashni avtomatik tizim taklif qiladi, lekin dispecher bir bosish
  bilan tasdiqlaydi. Sabab: G5 qoidasiga ko'ra mas'uliyat logistika korxonasida.
- MVP'da to'lov yo'q.
