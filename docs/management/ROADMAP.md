# ROADMAP — Karvandor

> **Holat:** taklif (v0.1) · **Sana:** 2026-12-07
> Bu roadmap **[TAVSIYA]** — asoschi tasdiqlamaguncha hech bir faza ishga tushirilmaydi.
> Sanalar yo'q: asoschi ish tempi va resurslarni tasdiqlagandan keyin qo'yiladi.

## Faza 0 — Asoslar va aniqlik (hozir)

**Maqsad:** loyihaning haqiqiy holatini aniqlash va boshqaruv tartibini o'rnatish.

| Milestone | Chiqish mezoni |
|---|---|
| M0.1 Boshqaruv tuzilmasi | `.claude/agents/project-manager.md` + `docs/management/` mavjud |
| M0.2 Biznes aniqligi | Charterdagi 4 ta ochiq savolga asoschi javob bergan |
| M0.3 Arxitektura auditi | Mavjud kod biznes qoidalariga mosligi hujjatlashtirilgan |
| M0.4 Agent jamoasi | Kerakli maxsus agentlar ro'yxati tasdiqlangan |
| M0.5 Yagona kod asosi | ✅ 2026-12-12: asosiy repo, birinchi mijoz va kod asosi tanlandi (D-008, D-009, D-010) |
| M0.6 Asosni barqarorlashtirish | Toza o'rnatishda testlar o'tadi (TASK-012), asos `main` ga birlashtirilgan (TASK-014) |

## Faza 1 — MVP yadrosi

**Maqsad:** bitta logistika kompaniyasi o'z operatsiyasini to'liq yuritishi mumkin bo'lishi.
Bu birinchi pul to'laydigan mijoz (D-009) — u boshqa tomonlar ulanishini kutmasdan foyda ko'rishi kerak.

| Milestone | Chiqish mezoni |
|---|---|
| M1.1 Tenant izolyatsiyasi | Har bir so'rov faqat o'z `company_id` ma'lumotini ko'radi, test bilan isbotlangan |
| M1.2 Rollar va ruxsatlar | driver / dispatcher / director rollari aniq, server tomonda tekshiriladi |
| M1.3 Haydovchi va transport reyestri | Tasdiqlash (verify/approve) oqimi to'liq, audit izi bilan |
| M1.4 Buyurtma hayot tsikli | Yaratish → tayinlash → yo'lda → yetkazilgan holatlari ishlaydi |
| M1.5 Dispetcher ish joyi | Dispetcher safarni tayinlaydi va holatni kuzatadi |
| M1.6 Haydovchi Mini App | Haydovchi vazifani oladi, holatni yangilaydi, topshirishni tasdiqlaydi |
| M1.7 Rahbar dashboardi | Reyslar, mashinalar va haydovchilar holati bitta ekranda |
| M1.9 Smart Return Matching (D-012) | Mashinaning bo'sh oynasi (qayerda, qachon, nima sig'adi) aniq hisoblanadi; dispetcher "qaytish ehtiyoji" ni ko'radi (yo'nalish, vaqt, sig'im, kuzov) va o'z buyurtmalari hamda hamkorlardan izohli takliflar oladi; tashqi guruhlarda o'zi qidiradi (D-014); boshqa kompaniya ma'lumoti ko'rinmaydi (test bilan); mezon va natija o'lchanadi (bo'sh qaytish ulushi) |
| M1.8 Muzlatilgan modullar yopiq | Yangi kompaniya faqat Faza 1 imkoniyatlarini ko'radi (TASK-013) |

## Faza 2 — Farqlovchi imkoniyatlar

| Milestone | Chiqish mezoni |
|---|---|
| M2.0 Zavod/mijoz kuzatish paneli | Logistika kompaniyasi o'z mijozini taklif qiladi, mijoz yukini kuzatadi |
| ~~M2.1 Smart Return Matching~~ | Faza 1 ga ko'chirildi (D-012) → M1.9 |
| M2.4 Smart Distribution va cross-docking | Kodi `etidry` da bor, D-010 bo'yicha muzlatilgan; yoqish asoschi qarori bilan |
| M2.2 To'g'ridan-to'g'ri taqsimot | Ishlab chiqaruvchi → manzil marshruti qo'llab-quvvatlanadi |
| M2.3 Analitika | Bo'sh yurish, yuklanish, o'z vaqtida yetkazish ko'rsatkichlari |

## Faza 3 — SaaS tayyorligi

| Milestone | Chiqish mezoni |
|---|---|
| M3.1 Obuna va plan cheklovlari | `companies.plan` real cheklovlarga bog'langan |
| M3.2 Xavfsizlik qattiqlashtirish | Sirlar rotatsiyasi, RLS, audit log, rate limit |
| M3.3 Operatsion tayyorlik | Monitoring, backup, xarajat nazorati |
| M3.4 Onboarding | Yangi kompaniya o'zi ro'yxatdan o'tib ishlay oladi |

## Faza tartibi qoidasi

Faza 1 tugamaguncha Faza 2 ishlari boshlanmaydi. Scope kengaytirish faqat asoschi
tasdig'i bilan va `DECISION_LOG.md` ga yozilgandan keyin.
