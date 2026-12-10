# Karvandor: chuqur raqobat tahlili (yuk birjasi + supply chain)

*2026-yil 10-dekabr. Faqat ochiq manbalar. Har bir fakt havolada. Xom jadval: `competitors.csv`.*

## 0. Asosiy javob

Karvandorni faqat **yuk birjasi** sifatida ko'rsak, bo'sh joy deyarli yo'q. O'zbekistonda kamida 7 ta o'xshash xizmat bor, ATI.SU esa O'zbekistonda o'smoqda.

Karvandorni **"kompaniyaning logistika bo'limi"** sifatida ko'rsak, bo'sh joy bor. Bu qatlamlar: B2B panel, dispetcherlik/TMS, elektron hujjatlar, to'lov kafolati. Topilgan mahalliy raqobatchilarning hech biri bu qatlamlarni bitta mahsulotda ochiq taklif qilmaydi. Shuni farq sifatida tanlash kerak.

**Ogohlantirish:** raqobatchilarning saytlarini to'liq o'qimadim. Ularda ichki funksiyalar bo'lishi mumkin. Mahalliy ilovalarning mijoz sharhlarini **umuman topa olmadim** (5-bo'limga qarang).

---

## 1. Supply chain qatlamlari: kim nima qiladi

Supply chain bitta mahsulot emas, bir nechta qatlamdan iborat. Har bir qatlam uchun: Karvandorda hozir nima bor, O'zbekistonda kim bor, dunyoda kim yetakchi.

| # | Qatlam | Karvandorda hozir (kod) | O'zbekiston / MDH raqobatchisi | Dunyo namunasi | Bozor holati |
|---|---|---|---|---|---|
| 1 | **Yuk birjasi** (yuk ↔ mashina) | ✅ `freight_listings`, `orders`, cargo-bot, driver-bot | Yuk Markaz 24, Yuk.uz, 2021uz, LoadMe, YukOn, diip.uz, Biny, ATI.SU, Lardi-Trans | Full Truck Alliance, DAT | 🔴 Juda gavjum |
| 2 | **Yuk jo'natuvchi uchun B2B panel** (logistika bo'limi: buyurtma, holat, xarajat, hisobot) | ✅ cargo-miniapp (xarajat dinamikasi, tranzaksiyalar, STIR) | Ochiq manbalarda topilmadi | Uber Freight (shipper platform), Shipsy ($25 mln+ ARR) | 🟢 Bo'sh |
| 3 | **Dispetcherlik / TMS** (park, reys, haydovchi, hujjat muddati) | ✅ admin-bot, `trips`, `vehicles`, `documents`, `smart_timers` | ATI.SU qisman; mahalliy TMS topilmadi | Fleetx, Shipsy, LogiNext | 🟡 Kam raqobat |
| 4 | **Kuzatuv (visibility)**: mashina qayerda, ETA | ⚠️ Faqat holat tarixi; GPS kodda 2 marta tilga olingan | Topilmadi | project44, FourKites (ikkalasi ham qisqarishlarni boshdan kechirgan) | 🟡 Bo'sh, lekin qimmat |
| 5 | **Elektron hujjatlar** (e-TTN, e-permit, TIR) | ⚠️ `documents` jadvali bor, e-TTN integratsiyasi yo'q | Yuk.uz (TIR Carnet), ATI-Doki (Rossiya) | ATI-Doki | 🟢 **Qonun majburlayapti** |
| 6 | **To'lov va moliya** (to'lov kafolati, haydovchiga tez to'lov, yoqilg'i, kredit) | ❌ Faqat tranzaksiya ro'yxati | Topilmadi | BlackBuck, FTA, Spring Payments, OTR Solutions | 🟢 Bo'sh, eng daromadli qatlam |
| 7 | **Ombor / fulfilment** | ❌ | Uzum (125 ming m² → 500 ming m²), Wildberries ($300 mln+) | Waresix | 🔴 Kapital talab qiladi, gigantlar kirmoqda |

### Har bir qatlam bo'yicha dalillar

**1. Yuk birjasi: gavjum.**
- LoadMe 400 dan ortiq Telegram guruhidan e'lonlarni yig'adi va komissiya olmaydi ([loadme.uz](https://www.loadme.uz/llms.txt)). YukOn ham Telegram e'lonlarini yig'adi ([yukon.uz](https://yukon.uz/?lang=en)).
- Komissiyasiz agregator bor ekan, oddiy e'lonlarga komissiya qo'yish qiyin bo'ladi.
- ATI.SU: 2025-yil daromadi 2 mlrd rubl ([TAdviser](https://tadviser.com/index.php/Company:ATI.SU,_ATI.SU_(formerly_AutoTransInfo))). 2026 Q1 da O'zbekistonga yuk so'rovlari 72% oshgan ([Transport Corridors](https://www.transportcorridors.com/ati-su-international-freight-from-kazakhstan-falls/)).

**2–3. B2B panel va TMS: Karvandorning eng kuchli joyi.**
- Shipsy faqat yuk jo'natuvchi kompaniyalarga TMS sotadi. 2026-yil mayida $25 mln+ ARR ga yetgan va yiliga ikki baravar o'smoqda ([YourStory](https://yourstory.com/2026/05/logistics-focused-ai-startup-shipsy-crosses-25-million-arr)). Bu model rivojlanayotgan bozorda ishlaydi.
- Fleetx (park boshqaruvi) Series C da ₹113 crore jalb qilgan va IPO ga tayyorlanmoqda ([YourStory](https://yourstory.com/2025/05/gurugram-startup-fleetxio-series-c-funding-indiamart-intermesh-beenext-accelerate-fund)).
- CAREC tadqiqoti: O'zbekistonda "haqiqiy logistika kompaniyalari yo'q, faqat ekspeditorlar bor" ([CAREC](https://www.carecprogram.org/uploads/Paper-Trade-Logistics-Issues-Matrix-Summary.pdf), sanasi ko'rsatilmagan). Ekspeditorlarga ish vositasi kerak.

**4. Kuzatuv: talab bor, lekin alohida mahsulot sifatida xavfli.**
- project44 2023-yilda $2,7 mlrd baholangan. Ishchilarni qisqartirgan va operatsion free cash flow ga faqat 2026-yilda chiqqan ([CB Insights](https://www.cbinsights.com/company/project44), [FreightWaves](https://www.freightwaves.com/news/project44-cuts-workforce-warns-of-changing-freighttech-investor-sentiment)).
- FourKites xodimlarning 15% ini qisqartirgan ([FreightWaves](https://www.freightwaves.com/news/fourkites-confirms-15-cut-in-global-workforce-dismisses-key-exec)).
- **Xulosa:** kuzatuvni alohida sotmang. Haydovchi botidan lokatsiya yuborishni TMS ichidagi funksiya qiling.

**5. Elektron hujjatlar: eng tez "majburiy" talab.**
- O'zbekistonda e-TTN siz avtomobil yoki temir yo'l orqali yuk tashish taqiqlangan ([buxgalter.uz](https://buxgalter.uz/publish/doc/text203198_elektronnye_ttn_v_uzbekistane_v_2024_godu_rukovodstvo_po_oformleniyu_i_vajnye_nyuansy)).
- 2026-yil 1-sentabrdan e-TTN oddiy tijorat tashuvining asosiy hujjatiga aylangan ([kifato.uz](https://kifato.uz/articles/elektronnye-transportnye-nakladnye-etrn)). Bu bitta ikkilamchi manba, rasmiy qaror tekshirilmadi.
- Xalqaro ruxsatnomalar (e-permit) elektronga o'tmoqda: Gruziya bilan allaqachon, Rossiya va Belarus bilan 2026 oxiri yoki 2027 ([Newsline](https://newslineuz.com/article/1257550/), [Interfax](https://www.interfax.ru/business/1111363)).
- Rossiyada ATI.SU ATI-Doki bilan aynan shu qonun talabini daromadga aylantirgan ([TAdviser](https://tadviser.com/index.php/Product:ATI.SU:_ATI-Doki)).
- **Xulosa:** Didox, Faktura.uz kabi operatorlar orqali e-TTN integratsiyasi (ularning roli tekshirilmadi) Karvandorni "bo'lsa yaxshi"dan "majburiy vosita"ga aylantiradi.

**6. To'lov va moliya: dunyoda eng daromadli qatlam.**
- BlackBuck daromadining yadrosi yuk e'lonlari emas, **to'lovlar va telematika**: yo'l to'lovi (FASTag) va yoqilg'i kartasi bo'yicha bank va neft kompaniyalaridan komissiya, avto kredit. 2026-yil iyul–sentabr choragida daromad ₹235 crore (+56%) ([Inc42](https://inc42.com/features/decoding-blackbucks-core-trucking-model-and-its-new-engines/)). Elektron hamyon litsenziyasini ham olgan ([Startuptalky](https://startuptalky.com/news/blackbuck-subsidiary-gears-up-for-digital-payments-with-rbis-ppi-nod/)).
- Full Truck Alliance: 2025-yilda tranzaksiya xizmatlari daromadi +38%, sof foyda $638 mln ([PR Newswire Asia](https://en.prnasia.com/releases/global/full-truck-alliance-co-ltd-announces-fourth-quarter-and-fiscal-year-2025-unaudited-financial-results-525042.shtml)).
- AQShda faktoring (hisob-fakturani oldindan to'lash) va yoqilg'i kartasi birga sotiladi ([Spring Payments](https://magazine.factoring.org/news/spring-payments-surpasses-50-million-in-real-time-fuel-card-funding), [FreightWaves](https://www.freightwaves.com/news/otr-solutions-transforms-access-to-fuel-credit-for-carriers-nationwide)).
- Convoy yopilganda tashuvchilarning puli to'lanmay qolgan ([FreightWaves](https://www.freightwaves.com/news/some-convoy-carriers-say-collapsed-startup-owes-them-thousands-of-dollars)). Haydovchi uchun "to'lov kafolati" kuchli va'da.
- **Xulosa:** bu qatlam bank yoki to'lov tizimi bilan hamkorlikda qilinadi. Karvandor o'zi kredit bermaydi.

**7. Ombor: o'zingiz qurmang.**
- Uzum 125 ming m² omborga ega, 500 ming m² ga yetkazmoqchi. Asoschisining aytishicha, O'zbekistonda uchinchi tomon fulfilment xizmatlari cheklangan ([TechCrunch](https://techcrunch.com/2026/03/10/uzbekistans-uzum-valuation-rises-1-5x-in-seven-months-to-2-3b/)).
- Wildberries Toshkent viloyatida $300 mln+ lik logistika markazi quryapti ([UzDaily](https://www.uzdaily.uz/en/uzbekistan-and-wildberries-sign-investment-agreement/)).
- 2026-yil martida O'zbekistonda 795 ming m² A/B sinf ombor bo'lgan. UzDaily yangi omborlar talabdan tezroq qurilishi mumkinligidan ogohlantiradi ([UzDaily](https://www.uzdaily.uz/en/uzbekistan-needs-up-to-76-million-sq-m-of-warehouses-by-2040/)).
- Indoneziyadagi Waresix ombor + tashish modelida 2026-yilda **avvalgidan pastroq aksiya narxida** $27,4 mln jalb qilgan ([Dealroom](https://dealroom.co/news/142865-waresix-raises-27-4m-from-existing-backers-at-a-lower-share-price/)).
- **Xulosa:** ombor qurish kapital talab qiladi, bozorga esa gigantlar kirmoqda. Agar ombor kerak bo'lsa, mavjud omborlarning bo'sh joyini Karvandor orqali band qilish mumkin (ombor birjasi). Ortiqcha ombor taklifi bunga yordam beradi.

---

## 2. Raqobatchilar jadvali (qanchalik to'g'ridan-to'g'ri raqobatlashishi bo'yicha)

| Nomi | Turi | Qatlam | Narx | O'z shiori |
|---|---|---|---|---|
| [Yuk Markaz 24](https://yukmarkaz24.uz/en/) | To'g'ridan-to'g'ri | Birja | Komissiya, obunasiz (foizi ochiq emas) | "Freight Transportation Platform for Uzbekistan" |
| [Yuk.uz](https://yuk.uz/en) | To'g'ridan-to'g'ri | Birja + TIR | Ochiq emas | "Cargo & Transport Marketplace of Uzbekistan" |
| [LoadMe](https://www.loadme.uz/llms.txt) | To'g'ridan-to'g'ri | Telegram agregator | **Komissiyasiz** | "connects shippers and truck owners directly" |
| [YukOn](https://yukon.uz/?lang=en) | To'g'ridan-to'g'ri | Telegram agregator | Ochiq emas | "Freight and transport listings from Telegram in one place" |
| [2021uz](https://apps.apple.com/ml/app/2021uz/id6830730339) | To'g'ridan-to'g'ri | Birja | Ochiq emas | Haydovchi, dispetcher va logistika firmalari uchun |
| diip.uz | To'g'ridan-to'g'ri | Birja | Ochiq emas | "the easiest way to find cargo and transport in Uzbekistan" |
| [Biny](https://er10.kz/100-startup-stories/biny-co-startup-revolutionizing-freight-transport-and-reviving-the-silk-road/) | To'g'ridan-to'g'ri (QZ→UZ) | Birja | Ochiq emas | — |
| [ATI.SU](https://ati.su/en/) | To'g'ridan-to'g'ri (xalqaro) | Birja + hujjat | Obuna (tekshirilmadi) | "freight exchange. Loads, transport, tenders" |
| [Lardi-Trans](https://lardi-trans.by/en/gruz/) | To'g'ridan-to'g'ri (xalqaro) | Birja + tender + EDO | Obuna (tekshirilmadi) | "largest international logistics platform" |
| Uzum, Wildberries | Bilvosita / tahdid | Ombor, magistral | Ichki | — |
| **Telegram guruhlari + telefon + Excel/1C** | **O'rinbosar** | Hammasi | **Bepul** | — |

**Narx oralig'i:** O'zbekistondagi raqobatchilarning birortasi ham narxini ochiq e'lon qilmaydi. Ma'lum bo'lgani: LoadMe = 0 so'm, Yuk Markaz 24 = komissiya (foizi noma'lum). Haqiqiy narxni bilish uchun ularga mijoz sifatida murojaat qilish kerak. `/founder-pricing` uchun bu bo'shliq.

**Eng katta raqobatchi:** dastur emas, **Telegram guruhlari va telefon**. Ular bepul va hamma o'rganib qolgan. Karvandor ulardan yaxshiroq bo'lishi kerak, boshqa ilovalardan emas.

---

## 3. Joylashuv xaritasi (matn ko'rinishida)

O'qlar: **X = qamrov** (faqat e'lon → to'liq logistika bo'limi), **Y = kim uchun** (alohida haydovchi → kompaniya / B2B).

```
                 B2B / kompaniya
                       ▲
        Shipsy*        │        Uber Freight*
                       │
          ATI.SU ●     │          ★ KARVANDOR (maqsad)
       Lardi-Trans ●   │            (B2B panel + TMS +
                       │             e-TTN + to'lov kafolati)
  ─────────────────────┼──────────────────────────► to'liq
  faqat e'lon          │                              logistika
   LoadMe ●  YukOn ●   │
   Yuk Markaz 24 ●     │      BlackBuck* (haydovchiga
   Yuk.uz ● 2021uz ●   │       to'lov + yoqilg'i)
   Telegram guruhlari ●│
                       ▼
                 alohida haydovchi
   (* = xorijiy namuna, O'zbekistonda yo'q)
```

O'zbekistondagi barcha mahalliy o'yinchilar **pastki chap** burchakda: faqat e'lon, asosan haydovchi uchun. **Yuqori o'ng** burchak bo'sh.

---

## 4. Mijozlar shikoyatlari (bozor muammolari)

Mahalliy ilovalarning sharhlari topilmagani uchun (5-bo'lim), quyida sharhlar emas, **sohaning hujjatlangan og'riqlari** berilgan. Ularning hammasi **kuchsiz dalil** (har biri 1–2 manbadan).

| # | Og'riq | Dalil | Karvandor javobi |
|---|---|---|---|
| 1 | **Haydovchi yetishmaydi** | 18 ta bozor ichida O'zbekistonda haydovchi tanqisligi eng yuqori: 15% (qidiruv natijasida keltirilgan, asl manbasi aniqlanmadi, ehtimol [Emerging Europe](https://emerging-europe.com/the-long-haul/); tekshirish kerak) | Haydovchi uchun eng qulay va pulni kafolatlaydigan platforma bo'lish |
| 2 | **Bo'sh qaytish** | CAREC: "low empty-return" O'zbekiston va Shinjon uchun doimiy muammo ([CAREC](https://www.carecprogram.org/uploads/Paper-Trade-Logistics-Issues-Matrix-Summary.pdf)) | Qaytish yo'nalishiga yuk taklif qilish (birja + TMS birga) |
| 3 | **Chegarada navbatlar va qog'oz hujjatlar** | Qozog'iston–O'zbekiston chegarasida ~990 ta yuk mashinasi navbatda, bir necha kun kutish ([Times of Central Asia](https://timesca.com/central-asia-trade-routes-to-europe-face-growing-restrictions/)) | e-TTN / e-permit / TIR hujjatlarini platformada tayyorlash |
| 4 | **Yuk o'g'irlanishi va ishonch** | Biny asoschilari Qozog'istonda yuk o'g'irlanishini real xavf deydi ([er10.kz](https://er10.kz/100-startup-stories/biny-co-startup-revolutionizing-freight-transport-and-reviving-the-silk-road/)) | Haydovchi va kompaniyani tekshirish (`documents`), reyting |
| 5 | **Tartibsiz Telegram guruhlari** | Ikki startup (LoadMe, YukOn) faqat shu muammoni hal qilish uchun tuzilgan | Tuzilgan buyurtma, takrorlarsiz, holati bilan |
| 6 | **Tashuvchiga pul to'lanmasligi** | Convoy yopilganda tashuvchilar to'lovsiz qolgan ([FreightWaves](https://www.freightwaves.com/news/some-convoy-carriers-say-collapsed-startup-owes-them-thousands-of-dollars)), AQSh misoli | To'lov kafolati / escrow (bank bilan) |

## 5. Mijozlar shikoyatlari: manba topilmadi

Skill qoidasi bo'yicha har bir raqobatchining 1–3 yulduzli sharhlarini o'qish kerak edi. Yuk.uz, Yuk Markaz 24, LoadMe, 2021uz uchun Google Play va boshqa sharh saytlarida **sharh topilmadi**. diip.uz ning App Store sahifasida "baholar yetarli emas" deyilgan. Bu ikki xil ma'noni bildirishi mumkin:
- yoki bu ilovalarda haqiqiy foydalanuvchilar kam (bozorda aniq yetakchi yo'q);
- yoki muhokamalar Telegram'da bo'lib o'tadi (qidiruv tizimlari u yerni ko'rmaydi).

**Tavsiya:** 10–15 ta haydovchi va 5 ta yuk jo'natuvchi kompaniya bilan qisqa intervyu o'tkazing. "Hozir yukni qanday topasiz? Nimadan eng ko'p g'azablanasiz? Qaysi ilovani sinab ko'rib tashlab ketdingiz va nega?" Bu har qanday onlayn sharhdan qimmatliroq.

---

## 6. Bo'sh joy (gap)

Dalillarga asoslangan javob:

> **O'zbekistondagi yuk jo'natuvchi kompaniyalar uchun Telegram ichidagi "logistika bo'limi"**: yuk e'loni, haydovchi va reys nazorati, e-TTN, xarajat hisoboti va to'lov kafolati bitta joyda. Haydovchi uchun esa tez va kafolatlangan to'lov.

Nega aynan shu:
1. Mahalliy raqobatchilarning hammasi **e'lon** qatlamida (1-bo'lim, 3-bo'lim xaritasi).
2. Karvandorda B2B panel va dispetcher boti **allaqachon bor**. Raqobatchilarda bu ochiq manbalarda ko'rinmaydi.
3. e-TTN talabi har bir yuk jo'natuvchini raqamli vositaga **majburlayapti** (5-qatlam).
4. Dunyodagi foydali modellar (BlackBuck, FTA, Shipsy) pulni e'londan emas, **ish jarayoni va to'lovdan** topadi.

**Nima qilmaslik kerak:**
- ❌ Ombor qurish (Uzum va Wildberries yuz millionlab dollar sarflamoqda).
- ❌ Yukni o'z hisobidan sotib olib qayta sotish (Convoy).
- ❌ Kuzatuvni alohida mahsulot qilish (project44, FourKites qiyinchiliklari).
- ❌ Oddiy e'lonlarga komissiya bilan raqobatlashish (LoadMe bepul).

## 7. Tahdid: kim tezroq ko'chira oladi

| Kim | Qanday | Xavf darajasi |
|---|---|---|
| **ATI.SU** | Rossiyada hujjat vositasi (ATI-Doki) allaqachon bor, O'zbekistonda trafigi o'smoqda. O'zbek e-TTN tizimiga moslashsa, xalqaro tashuvchilarni oladi | 🔴 Yuqori |
| **LoadMe / YukOn** | Telegramdagi yuk oqimi ularda. Ustiga B2B panel qo'shishi mumkin | 🟡 O'rta (resurslari noma'lum) |
| **Uzum** | O'z logistikasini tashqi mijozlarga sotishi mumkin (3PL). Hozir ichki foydalanish uchun | 🟡 O'rta, uzoq muddatda |
| **Didox / Faktura.uz** (e-hujjat operatorlari) | e-TTN mijozlari ularda. Birja qo'shsa, tarqatish kanali tayyor | 🟡 Tekshirilmagan, kuzatib borish kerak |
| **Bank yoki to'lov tizimi** (Click, Payme va boshqalar) | Haydovchiga to'lov va yoqilg'i xizmatini birinchi bo'lib chiqarishi mumkin | 🟡 Shuning uchun ular bilan raqobat emas, hamkorlik qiling |

**Himoya:** B2B mijozning ma'lumotlari (reyslar tarixi, haydovchilar, xarajatlar) Karvandorda to'plangan sari, mijoz boshqa platformaga o'tishi qiyinlashadi. Oddiy e'lon platformasida bunday "bog'lanish" yo'q.

---

## 8. Supply chain uchun tavsiya etilgan ketma-ketlik

| Bosqich | Qatlam | Nega shu tartibda |
|---|---|---|
| 1 | B2B panel + TMS ni mustahkamlash (2–3 qatlam) | Kodda bor, raqobat yo'q, pullik obunaga asos |
| 2 | e-TTN integratsiyasi (5) | Qonun talab qiladi, mijoz uchun "majburiy" sabab |
| 3 | Haydovchi botidan lokatsiya va ETA (4) | Arzon, B2B mijoz "yuk qayerda?" savolini beradi |
| 4 | To'lov kafolati, keyin yoqilg'i va faktoring bank bilan (6) | Eng katta daromad, lekin litsenziya va hamkor kerak |
| 5 | Ombor birjasi, ombor qurish emas (7) | Faqat 1–4 ishlagandan keyin |

---

## Tekshirilmagan narsalar (ochiq)

- Raqobatchilarning narxlari va komissiya foizlari: hech biri ochiq emas.
- Didox va Faktura.uz ning e-TTN dagi roli.
- e-TTN ning 2026-yil 1-sentabr muddati: bitta ikkilamchi manba, rasmiy qaror topilmadi.
- Mahalliy ilovalarning foydalanuvchilar soni va sharhlari.
- Yandex Delivery (yuk) va Fargo ning O'zbekistondagi holati: qidiruvda chiqmadi.

**Keyingi qadam:** `/founder-consumer` (shu og'riqlar asosida xaridorlar e'tirozlarini sinash) va `/founder-pricing` (B2B obuna narxi).
