# DECISION LOG — Karvando

> Faqat **asoschi tasdiqlagan** qarorlar shu yerga yoziladi.
> Taxmin va tavsiyalar bu yerda emas — `PROJECT_CHARTER.md` va `ROADMAP.md` da.

| # | Sana | Qaror | Asos | Kim tasdiqladi |
|---|---|---|---|---|
| D-001 | 2026-12-07 | Karvando B2B logistika SaaS: har bir kompaniya o'z yopiq boshqaruv muhitiga ega | Vazifa topshirig'ida asoschi tomonidan belgilangan | Otabek |
| D-002 | 2026-12-07 | Ommaviy yuk birjasi modeli mahsulot yo'nalishi emas | Vazifa topshirig'i | Otabek |
| D-003 | 2026-12-07 | Haydovchi va transport tasdiqlangan va kompaniyaga bog'langan bo'lishi shart; tasdiqlashni faqat vakolatli kompaniya bajaradi | Vazifa topshirig'i | Otabek |
| D-004 | 2026-12-07 | To'g'ridan-to'g'ri (ishlab chiqaruvchi → manzil) taqsimot qo'llab-quvvatlanadi | Vazifa topshirig'i | Otabek |
| D-005 | 2026-12-07 | Smart Return Matching — asosiy farqlovchi imkoniyat | Vazifa topshirig'i | Otabek |
| D-006 | 2026-12-07 | Project Manager agenti ilova kodini yozmaydi, faqat boshqaradi | Vazifa topshirig'i | Otabek |
| D-007 | 2026-12-07 | `freight_listings` va `cargo-bot` hozircha o'zgarishsiz qoldiriladi; ziddiyat ochiq risk sifatida kuzatiladi | Asoschi qarori: hozircha boshqa ustuvorliklar bor | Otabek |

## Qaror kutilayotgan masalalar

Quyidagilar hali **qaror emas**:

- Mahsulot nomi: Karvando yoki Karvandor
- Obuna/pricing modeli
- Texnologiya stekini saqlash yoki o'zgartirish (hozirgi: Node.js/Express + grammY + Supabase)

> **D-007 izohi.** Bu kodni saqlash qarori, mahsulot yo'nalishini o'zgartirish qarori
> EMAS. D-002 (ommaviy birja modeli mahsulot yo'nalishi emas) kuchda qoladi. Bu komponentlar
> MVP scope'iga kirmaydi va ularga yangi funksiya qo'shilmaydi. Faza 1 rejasi ular yo'q deb
> hisoblab tuziladi. Qayta ko'rib chiqish: Faza 1 tugagandan keyin yoki birinchi real mijoz
> onboarding'idan oldin — qaysi biri avval kelsa.
