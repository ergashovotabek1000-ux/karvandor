# Karvandor: raqobat tahlili (v2, master hujjat asosida)

*2026-yil 10-dekabr. Faqat ochiq manbalar, har bir fakt havola bilan. Xom jadval: `competitors.csv`.*

> **v1 dan farqi.** v1 Karvandorni yuk birjasi deb tahlil qilgan edi. `karvandorMVP` dagi master hujjat (§19.1, §21) aniq aytadi: Karvandor **ishlab chiqaruvchilar uchun B2B SaaS, Smart Distribution bilan**, yuk birjasi emas. Shuning uchun asosiy raqobatchilar yuk birjalari emas, **distribyutsiya va yetkazish tizimlari**. Yuk birjalari 6-bo'limga ko'chirildi.

---

## 0. Asosiy javob (qisqa)

1. **Eng xavfli raqobatchilar xorijda emas, Toshkentda:** Smartup va Salesdoc. Ikkalasi ham ishlab chiqaruvchi va distribyutorlarga allaqachon buyurtma va distribyutsiya tizimini sotadi. Smartup 600–800 dan ortiq mijozni da'vo qiladi. Salesdoc'da do'konlar ilovasi (iDokon) va Telegram bot bor. Karvandor sotuv qiladigan mijozlar ularni allaqachon ishlatishi mumkin.
2. **Ular nimani qilmaydi (ochiq manbalar bo'yicha):** ko'p bosqichli transport, cross-docking, **tashqi tasdiqlangan logistika kompaniyalarini** muvofiqlashtirish, har bir bosqichda miqdorni nazorat qilish. Ular **"nima sotildi"** ga qaratilgan, Karvandor esa **"yuk qanday yetib bordi"** ga. Bu bo'sh joy. Lekin ularning yetkazish modullari ichini ko'rmadim, buni sinab tekshirish shart.
3. **Eng katta raqobatchi dastur emas:** diler va 1C + Excel + Telegram. Ular bepul yoki allaqachon to'langan, hamma o'rganib qolgan.
4. **Xorijiy saboq:** do'konga to'g'ridan-to'g'ri yetkazishni **o'z inventari bilan** qilgan startaplar (Wasoko-MaxAB, TradeDepot) qiynalib, fintechga burildi. Karvandor inventarsiz SaaS: bu to'g'ri tanlov.
5. **Ichki ziddiyat:** `karvandor` repodagi kod (`freight_listings`, cargo-bot, driver-bot) yuk birjasiga o'xshaydi. Master hujjat esa "yuk birjasi emasmiz" deydi. Cross-docking, do'kon interfeysi va yukni taqsimlash kodda hali yo'q.

---

## 1. Raqobatchilar xaritasi (qanchalik to'g'ridan-to'g'ri raqobatlashishi bo'yicha)

| # | Kim | Turi | Nima qiladi | Karvandor bilan kesishish |
|---|---|---|---|---|
| 1 | **[Smartup](https://loop.smartup24.com/en/)** (Green White Solutions, Toshkent, 2012) | To'g'ridan-to'g'ri, **eng xavfli** | FMCG va farma distribyutorlari uchun SFA va DMS: agent tashriflari, marshrutlar, do'kon ma'lumotlari, aksiyalar tahlili. O'zbekistonda hosting ([Smartup](https://loop.smartup24.com/en/), [Stanbase](https://stanbase.tech/organization/smartup)) | Mijoz bir xil (ishlab chiqaruvchi/distribyutor), do'kon bazasi bir xil. **Farq:** Smartup sotuv va buyurtma, Karvandor transport zanjiri |
| 2 | **[Salesdoc](https://salesdoc.io/en)** (ibox.io, iDokon) | To'g'ridan-to'g'ri, **eng xavfli** | FMCG distribyutsiyasi uchun buyurtma va **yetkazish** boshqaruvi (ibox), do'konlar uchun ilova (iDokon), distribyutor–do'kon Telegram boti; o'zbek va rus tilida ([salesdoc.io](https://salesdoc.io/en), [Google Play](https://play.google.com/store/apps/details?id=one.smpro.sdpro_mobile_pos&hl=en_US)) | **Eng katta kesishish:** do'kon ilovasi va yetkazish bor. Cross-docking va tashqi logistika kompaniyalari bormi, noma'lum |
| 3 | **1C + Excel + Telegram + telefon** | O'rinbosar | Hisob 1C da, reyslar Excel va Telegramda | Master hujjat §2.1 aynan shu muammoni ta'riflaydi |
| 4 | **Dilerlar / distribyutorlar** | O'rinbosar | Zavoddan oladi, o'z omboridan do'konlarga tarqatadi | Karvandor shu bosqichni qisqartiradi. Diler esa **mijoz ham bo'lishi mumkin** (master hujjat: distribyutorlar ham mijoz) |
| 5 | Logistika kompaniyalarining o'z tizimlari | Bilvosita | Har bir logistika firmasi o'z usulida ishlaydi | Karvandor ularni hamkor qilib ulaydi |

**Xorijiy namunalar** (O'zbekistonda yo'q, lekin farqni ko'rsatish va investorlar uchun kerak):

| Kim | Toifa | Holati | Karvandor uchun saboq |
|---|---|---|---|
| [Locus](https://locus.sh/blogs/locus-vs-fareye-vs-onfleet-vs-optimoroute-2026/) | All-mile TMS, orkestratsiya | O'zini "logistics operating system" deydi. Sayt banneri Ingka Group (IKEA) tomonidan sotib olinganini aytadi (tekshirilmadi) | Karvandorning xalqaro analogi. "Orkestratsiya" atamasi investorlarga tanish |
| [FarEye](https://fareye.com/au/en/resources/blogs/fareye-alternatives-competitors) | Last-mile yetkazish | Yirik chakana savdo va e-commerce uchun | Faqat oxirgi milya, ko'p bosqichli zanjir emas |
| [Shipsy](https://yourstory.com/2026/05/logistics-focused-ai-startup-shipsy-crosses-25-million-arr) | Yuk jo'natuvchilar uchun TMS | $25 mln+ ARR, yiliga 2 barobar o'sish (2026-yil may) | Rivojlanayotgan bozorlarda B2B logistika SaaS sotiladi |
| [Wasoko-MaxAB](https://allbusiness.africa/insights/african-b2b-commerce-distribution-platforms), [TradeDepot](https://www.techawkng.com/2026/02/27/africas-b2b-e-commerce-shakeout-funding-pressure-market-realities-and-strategic-pivots/) | Ishlab chiqaruvchi → do'kon, **o'z inventari bilan** | Birlashdi, kengayishni qisqartirdi, kreditlash va to'lovlarga burildi ([Techmoonshot](https://techmoonshot.com/2026/02/24/wasoko-maxab-is-quietly-purging-its-founder-dna-and-betting-everything-on-fintech/)) | **Ogohlantirish:** dilerni almashtirish uchun tovarni o'zingiz sotib olmang. Keyingi daromad qatlami do'konlarga moliya xizmatlari bo'lishi mumkin |
| [Fleetx](https://yourstory.com/2025/05/gurugram-startup-fleetxio-series-c-funding-indiamart-intermesh-beenext-accelerate-fund) | Park boshqaruvi | Series C, IPO ga tayyorlanmoqda | "Logistika kompaniyasi dashboardi" ning analogi |

---

## 2. Funksiyalar taqqoslamasi

✅ = ochiq manbada ko'rinadi; ❓ = noma'lum (tekshirish kerak); ❌ = yo'q; 🛠 = Karvandorda reja yoki ishlab chiqilmoqda.

| Funksiya | Smartup | Salesdoc | 1C+Excel+Telegram | Locus/FarEye | **Karvandor** |
|---|---|---|---|---|---|
| Do'kon buyurtmalari | ✅ (agentlar orqali) | ✅ (iDokon, Telegram bot) | ❌ | ❌ | 🛠 |
| Savdo agentlari, sotuv tahlili | ✅ | ✅ | ❌ | ❌ | ❌ (kerak emas) |
| Yetkazish boshqaruvi | ❓ | ✅ (ibox) | qo'lda | ✅ | 🛠 |
| **Ko'p bosqichli transport** (katta mashina → kichik mashinalar) | ❓ | ❓ | ❌ | qisman | 🛠 **asosiy farq** |
| **Cross-docking** (1–3 soat, miqdor nazorati) | ❓ | ❓ | ❌ | ❓ | 🛠 **asosiy farq** |
| **Tashqi tasdiqlangan logistika kompaniyalari tarmog'i** | ❓ | ❓ | ❌ | ✅ (carrier boshqaruvi) | ✅ kodda bor |
| Do'kon qabulni tasdiqlaydi (POD) | ❓ | ❓ | ❌ | ✅ | 🛠 |
| O'zbek tili, mahalliy hosting | ✅ | ✅ | ✅ | ❌ | ✅ |
| Telegram ichida ishlash | ❓ | ✅ (bot) | ✅ | ❌ | ✅ |

**Bu jadvaldan xulosa:** Karvandorning farqi **"❓" ustunlarida**. Agar Smartup va Salesdoc bu funksiyalarni qilmasa, Karvandorda haqiqiy bo'sh joy bor. Qilsa, farq kichik. **Bu tahlildagi eng muhim tekshirilmagan savol.** Ikkalasiga ham mijoz sifatida demo so'rab tekshirish kerak.

---

## 3. Joylashuv xaritasi

O'qlar: **X = nimaga qaratilgan** (sotuv/buyurtma → jismoniy yetkazish zanjiri), **Y = qamrov** (bitta kompaniya ichida → ko'p kompaniya tarmog'i: zavod + logistika firmalari + do'konlar).

```
               ko'p kompaniya tarmog'i
                         ▲
                         │        ★ KARVANDOR (maqsad)
                         │          zavod + tasdiqlangan logistika
      Salesdoc ●         │          firmalari + do'kon tasdig'i
      (iDokon, bot)      │
                         │     Locus* ●
  ───────────────────────┼─────────────────────────────►
  sotuv / buyurtma       │                 jismoniy yetkazish
      Smartup ●          │     FarEye* ●     zanjiri
                         │     Fleetx* ●
   1C + Excel ●          │
   Telegram guruhlari ●  │   yuk birjalari ● (bitta reys)
                         ▼
               bitta kompaniya ichida
   (* = xorijiy, O'zbekistonda yo'q)
```

**Yuqori o'ng** (ko'p kompaniyali, jismoniy yetkazish zanjiri) O'zbekistonda bo'sh. Lekin Salesdoc unga eng yaqin turibdi.

---

## 4. Mijozlar og'riqlari (dalil bilan)

Smartup va Salesdoc uchun mustaqil sharhlar **topilmadi**. Quyidagilar sohaning hujjatlangan og'riqlari. Ularning hammasi **kuchsiz dalil**, chunki har biri 1–2 manbaga tayanadi.

| Og'riq | Dalil | Karvandor javobi |
|---|---|---|
| Logistikada haqiqiy kompaniyalar yo'q, faqat ekspeditorlar | CAREC tadqiqoti ([CAREC](https://www.carecprogram.org/uploads/Paper-Trade-Logistics-Issues-Matrix-Summary.pdf), sanasiz) | Tasdiqlangan logistika firmalari tarmog'i va ularga dashboard |
| Bo'sh qaytish | Xuddi shu CAREC: "low empty-return" doimiy muammo | Smart Return Matching (reja, §7) |
| Uchinchi tomon fulfilment xizmatlari cheklangan | Uzum asoschisi ([TechCrunch](https://techcrunch.com/2026/03/10/uzbekistans-uzum-valuation-rises-1-5x-in-seven-months-to-2-3b/)) | Viloyatlarda cross-docking: ombor qurmasdan tarqatish |
| Elektron yo'l varaqasi (e-TTN) majburiy | Yo'l varaqasisiz tashish taqiqlangan ([buxgalter.uz](https://buxgalter.uz/publish/doc/text203198_elektronnye_ttn_v_uzbekistane_v_2024_godu_rukovodstvo_po_oformleniyu_i_vajnye_nyuansy)); 2026-yil 1-sentabrdan asosiy hujjat ([kifato.uz](https://kifato.uz/articles/elektronnye-transportnye-nakladnye-etrn), bitta manba) | **Master hujjatda yo'q.** Har bir bosqich uchun yo'l varaqasi kerak, shuning uchun qo'shish kerak |
| Zavod do'konga nima yetganini bilmaydi | Master hujjat §2.2 (asoschi gipotezasi, hali tasdiqlanmagan) | Do'kon tasdig'i, har bosqichda miqdor hisobi |

**Muhim:** asosiy gipoteza ("zavod dilerdan keyin nima bo'lganini ko'rmaydi va bu uni qiynaydi") hali **hech qanday tashqi manba bilan tasdiqlanmagan**. Navoiydagi 5–10 ta zavod bilan suhbat bu tahlildan muhimroq.

---

## 5. Bo'sh joy (gap)

> **O'zbekistondagi ishlab chiqaruvchi uchun zavoddan do'kongacha bo'lgan jismoniy zanjirni boshqarish tizimi.** Unda katta mashina, cross-docking, kichik mashinalar va do'kon tasdig'i bor, ishni esa tasdiqlangan **tashqi** logistika kompaniyalari bajaradi.

Nega:
- Smartup va Salesdoc **sotuv/buyurtma** tomonida kuchli (1-bo'lim).
- Xorijiy orkestratsiya platformalari (Locus, FarEye) O'zbekistonda yo'q va o'zbek tilida emas.
- Yuk birjalari bitta reys uchun ishlaydi, zanjir uchun emas (6-bo'lim).

**Strategik tavsiya: Smartup va Salesdoc bilan raqobatlashmang, ularga ulaning.** Ular buyurtma yaratadi, Karvandor uni jismoniy yetkazadi. Master hujjat §14 da integratsiyalar daromad manbai sifatida keltirilgan. Bu integratsiya tarqatish kanaliga aylanishi mumkin: ularning 600+ mijozi Karvandorning bo'lajak mijozlari.

**Agar ular allaqachon ko'p bosqichli yetkazishni qilsa** (2-bo'limdagi ❓), bo'sh joy torayadi. Unda farq faqat cross-docking va tashqi logistika tarmog'ida qoladi.

---

## 6. Yuk birjalari: "biz emasmiz", lekin muhim

O'zbekistonda 7 dan ortiq yuk birjasi bor: Yuk Markaz 24, Yuk.uz, 2021uz, LoadMe, YukOn, diip.uz, Biny. Bundan tashqari ATI.SU (O'zbekistonga yuk so'rovlari +72%) va Lardi-Trans ishlaydi. Tafsilotlar va havolalar `competitors.csv` da.

Karvandor uchun ularning ahamiyati:
- **Pitch uchun:** "Biz yuk birjasi emasmiz" (deck'dagi `compare` slaydi). Bu to'g'ri, lekin sudyalar asosiy raqobatchi sifatida Smartup/Salesdoc haqida so'rashi mumkin. Slaydga **DMS ustunini** qo'shing.
- **Transport manbasi sifatida:** logistika kompaniyalari mashinani shu birjalardan topadi. Raqobatchi emas, infratuzilma.
- **Kod uchun:** `karvandor` repodagi `freight_listings` va ochiq yuk e'loni oqimi master hujjatning §19.1 qoidasiga zid. Asoschi qaror qilishi kerak: bu modul saqlanadimi?

## 7. Tahdid: kim tezroq ko'chira oladi

| Kim | Qanday | Xavf |
|---|---|---|
| **Salesdoc** | Do'kon ilovasi, yetkazish moduli va Telegram bot allaqachon bor. Cross-docking va logistika firmalarini qo'shish unga eng oson | 🔴 Yuqori |
| **Smartup** | 600–800 mijoz bazasi. Yetkazish modulini qo'shsa, tarqatish kanali tayyor | 🔴 Yuqori |
| **Uzum** | O'z logistikasini (ombor, topshirish punktlari) tashqi mijozlarga sotishi mumkin | 🟡 O'rta, uzoq muddatda |
| **Yirik logistika kompaniyalari** | O'z mijozlariga bepul portal berishi mumkin | 🟡 O'rta |

**Himoya:** (1) logistika kompaniyalari tarmog'i, chunki uni yig'ish vaqt oladi; (2) cross-docking operatsion tajribasi va KPI'lari (master hujjat §18); (3) Smartup/Salesdoc bilan hamkorlik, ular raqobatchi bo'lishidan oldin.

---

## 8. Asoschi uchun tekshirish ro'yxati

1. [ ] Smartup va Salesdoc'dan mijoz sifatida demo so'rash: ko'p bosqichli yetkazish, tashqi logistika firmalari va do'kon tasdig'i bormi? Narxi qancha?
2. [ ] Navoiydagi 5–10 ta ishlab chiqaruvchi bilan suhbat: hozir nimadan foydalanadi (1C? Smartup? Salesdoc?), diler bilan muammo bormi?
3. [ ] Pitch deck `compare` slaydiga "Smartup/Salesdoc (DMS)" ustunini qo'shish.
4. [ ] Master hujjatga e-TTN talabini qo'shish.
5. [ ] `freight_listings` va yuk birjasi oqimini saqlash yoki olib tashlash haqida qaror.

**Keyingi skill:** `/founder-consumer` (Navoiy ishlab chiqaruvchilari paneli) va `/founder-pricing` (Smartup/Salesdoc narxlari ma'lum bo'lgach).
