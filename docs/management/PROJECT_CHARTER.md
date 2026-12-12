# PROJECT CHARTER — Karvando

> **Holat:** boshlang'ich versiya (v0.1) · **Sana:** 2026-12-07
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

### Scope ichida [TAVSIYA — tasdiq kutilmoqda]
- Kompaniya (tenant) ro'yxatdan o'tishi va foydalanuvchi rollari
- Buyurtma / yuk hayot tsikli
- Transport va haydovchi reyestri + tasdiqlash oqimi
- Dispetcher ish joyi (safar tayinlash, kuzatish)
- Smart Return Matching
- Asosiy analitika (safar, yuklanish, bo'sh yurish)

### Scope tashqarisida [TAVSIYA — tasdiq kutilmoqda]
- Ommaviy yuk birjasi / ochiq e'lonlar bozori
- Kompaniyalar o'rtasida ochiq savdo yoki auksion
- To'lov protsessingi (MVP dan keyin)
- Mobil native ilovalar (Telegram Mini App yetarli deb hisoblanadi)

## 6. Rollar

- **Asoschi (Otabek)** — oxirgi qaror qabul qiluvchi.
- **Project Manager agenti** — reja, task, koordinatsiya, hisobot.
- **Maxsus agentlar** — `AGENT_REGISTRY.md` ga qarang (hozircha yaratilmagan).

## 7. Aniqlanmagan muhim savollar

Ular `WEEKLY_REPORT.md` ning "Asoschidan kutilayotgan qarorlar" bo'limida ham bor:

1. Mahsulot nomi **Karvando** (vazifa matni) yoki **Karvandor** (repozitoriya) — qaysi biri?
2. Mavjud `freight_listings` jadvali va `cargo-bot` ("yuk beruvchi" uchun) ommaviy birja
   modeliga o'xshaydi — bu "marketplace emas" qoidasiga ziddek. Bu komponentlar
   kompaniya ichidagi ehtiyoj sifatida qoladimi, o'zgartiriladimi yoki olib tashlanadimi?
3. Obuna/pricing modeli (`companies.plan` da `free|pro|enterprise` bor, mazmuni yo'q).
4. MVP uchun maqsadli bozor va birinchi mijozlar soni.
