# PROJECT CHARTER — Karvandor

> **Holat:** v0.2 · **Sana:** 2026-12-07, yangilandi 2026-12-12 (D-008…D-011)
> Quyidagi har bir band belgilangan: **[TASDIQLANGAN]** — asoschi tasdiqlagan,
> **[TAXMIN]** — hujjat muallifining taxmini, **[TAVSIYA]** — tavsiya, tasdiq kutilmoqda.

## 1. Missiya

[TASDIQLANGAN] Logistika kompaniyalariga o'z yuk tashish operatsiyalarini boshqarish uchun
yopiq, xususiy (private) SaaS muhitini berish.

## 2. Vizyon

[TAVSIYA] Har bir obuna bo'lgan logistika kompaniyasi Karvando ichida o'z parkini,
haydovchilarini, dispetcherlarini va taqsimot operatsiyalarini to'liq boshqaradigan,
qaytish yuklarini avtomatik topib bo'sh yurishni kamaytiradigan platforma.

## 3. Maqsadlar

| # | Maqsad | Holat |
|---|---|---|
| G1 | Har bir kompaniya uchun izolyatsiyalangan boshqaruv muhiti | [TASDIQLANGAN] |
| G2 | Yuk/buyurtma, transport, haydovchi, dispetcher boshqaruvi | [TASDIQLANGAN] |
| G3 | Haydovchi va transportni kompaniya tomonidan tasdiqlash (verification) | [TASDIQLANGAN] |
| G4 | Ishlab chiqaruvchidan to'g'ridan-to'g'ri manzilga taqsimot | [TASDIQLANGAN] |
| G5 | Smart Return Matching (qaytish yukini moslashtirish) | [TASDIQLANGAN] |
| G6 | Masshtablanadigan, xavfsiz va arzon infratuzilma | [TASDIQLANGAN] |
| G7 | Logistika samaradorligi va analitika | [TASDIQLANGAN] |

## 4. Biznes qoidalari (o'zgarmas)

1. Bu **ommaviy yuk birjasi (public freight marketplace) EMAS**.
2. Kompaniyalar faqat o'z operatsiyalarini boshqaradi.
3. Haydovchi va transport tasdiqlangan va kompaniyaga bog'langan bo'lishi shart.
4. Faqat vakolatli kompaniya o'z haydovchi va transportini tasdiqlaydi.
5. To'g'ridan-to'g'ri taqsimot qo'llab-quvvatlanadi.
6. Mahsulot masshtablanadigan, xavfsiz va tejamkor bo'lishi kerak.

## 5. Scope (qamrov)

### Birinchi mijoz [TASDIQLANGAN — D-009]

Logistika (dispetcher) kompaniyasi. MVP uni birinchi kunidan yolg'iz o'zi foyda ko'radigan qilib quriladi.

### Scope ichida [TAVSIYA — D-009 ga moslashtirilgan, tasdiq kutilmoqda]
- Kompaniya (tenant) ro'yxatdan o'tishi va foydalanuvchi rollari
- Buyurtma / yuk hayot tsikli
- Transport va haydovchi reyestri + tasdiqlash oqimi
- Dispetcher ish joyi (safar tayinlash, kuzatish)
- Smart Return Matching [TASDIQLANGAN — D-012] — qaytish yuki manbai ochiq savol, ommaviy pul emas (D-002)
- Asosiy analitika (safar, yuklanish, bo'sh yurish)

### Scope tashqarisida [TAVSIYA — tasdiq kutilmoqda]
- Ommaviy yuk birjasi / ochiq e'lonlar bozori
- Kompaniyalar o'rtasida ochiq savdo yoki auksion
- To'lov protsessingi (MVP dan keyin)
- Mobil native ilovalar (Telegram Mini App yetarli deb hisoblanadi)

### Muzlatilgan [TASDIQLANGAN — D-010]
Kodi `etidry` da bor, o'chirilmaydi, lekin yangi kompaniyada yopiq: zavod/mijoz kuzatish paneli,
Smart Distribution va cross-docking, do'kon katalogi, hududiy reklama, haydovchi marketplace'i.

## 6. Rollar

- **Asoschi (Otabek)** — oxirgi qaror qabul qiluvchi.
- **Project Manager agenti** — reja, task, koordinatsiya, hisobot.
- **Maxsus agentlar** — `AGENT_REGISTRY.md` ga qarang (hozircha yaratilmagan).

## 7. Aniqlanmagan muhim savollar

Ular `WEEKLY_REPORT.md` ning "Asoschidan kutilayotgan qarorlar" bo'limida ham bor:

1. ~~Mahsulot nomi~~ — hal qilindi: **Karvandor** (D-011).
2. Mavjud `freight_listings` jadvali va `cargo-bot` ("yuk beruvchi" uchun) ommaviy birja
   modeliga o'xshaydi — bu "marketplace emas" qoidasiga ziddek. Bu komponentlar
   kompaniya ichidagi ehtiyoj sifatida qoladimi, o'zgartiriladimi yoki olib tashlanadimi?
3. Obuna/pricing modeli (`companies.plan` da `free|pro|enterprise` bor, mazmuni yo'q).
4. MVP uchun maqsadli bozor va birinchi mijozlar soni. (Bozor: Navoiy, keyin O'zbekiston — Master document; birinchi mijoz turi D-009 da hal qilindi, soni hali aniqlanmagan.)
5. ~~SRM MVPga kiradimi~~ — ha (D-012). Yangi savol: qaytish yuki qayerdan olinadi?
