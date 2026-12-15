# DECISION LOG — Karvandor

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
| D-008 | 2026-12-12 | Asosiy kod repozitoriyasi — `ergashovotabek1000-ux/karvandor`. `karvandorMVP` hujjat va kontent (Master document, pitch deck, demo, brend) uchun qoladi | Ikki repoda parallel ish va chalkashlik; ishlaydigan kod shu yerda | Otabek |
| D-009 | 2026-12-12 | Birinchi pul to'laydigan mijoz — **logistika (dispetcher) kompaniyasi**. MVP yadrosi: kompaniya hisobi va rollar, avtopark, haydovchilar (kompaniya qo'shadi va tasdiqlaydi), buyurtma/reyslar, haydovchi Mini App, rahbar dashboardi | Yangi foydalanuvchi uchun murakkablik: Smart Distribution qiymati 4-5 tomon bir vaqtda ulanishini talab qiladi; logistika kompaniyasi esa birinchi kunidan yolg'iz o'zi foyda ko'radi | Otabek |
| D-010 | 2026-12-12 | Kod bazasi asosi — `claude/project-thread-etidry` branchi (`3be25bb`, `c95hc0` ni o'z ichiga oladi). MVPdan tashqari modullar **o'chirilmaydi, muzlatiladi**: zavod/mijoz kuzatish paneli, Smart Distribution va cross-docking, do'kon katalogi, hududiy reklama, haydovchi marketplace'i | Eng to'liq branch; core API, kompaniya izolyatsiyasi, testlar (`pg` qo'shilganda 69/69 o'tdi, 2026-12-12) | Otabek |
| D-012 | 2026-12-12 | **Smart Return Matching MVPga (Faza 1) kiradi** | D-009 dan keyin SRM logistika kompaniyasiga bevosita daromad beradi (bo'sh qaytishni kamaytiradi); D-005 bilan mos | Otabek |
| D-013 | 2026-12-12 | SRM qaytish yukini **uch manbadan** oladi: (1) kompaniyaning o'z buyurtmalari, (2) kelishilgan hamkor kompaniyalar, (3) tashqi Telegram guruhlari va yuk birjalari. Asosiy talab — **qaysi mashina, qayerda, qachon** bo'shashini aniq bilish | Asoschi: bitta kompaniyaning buyurtmalari qaytish yukini topish uchun yetarli emas; qiymat moslashtirish aniqligida | Otabek |
| D-014 | 2026-12-12 | D-013 aniqlashtirildi: **tizim Telegram guruhlari va birjalariga ulanmaydi**, ulardan yuk o'qimaydi. SRM dispetcherga aniq **"qaytish ehtiyoji"** ni ko'rsatadi: qaysi mashina, qachon va qayerda bo'shaydi, qaysi yo'nalishga, qancha va qanday yuk sig'adi. Tashqi guruhlarda dispetcher o'zi qidiradi, yuk egasi bilan bog'lanadi va kelishadi. O'z buyurtmalari va hamkorlar bilan moslash tizim ichida qoladi | Asoschi: guruhga qo'shilish shart emas, dispetcherga aniq ma'lumot yetarli | Otabek |
| D-015 | 2026-12-12 | Uchta maxsus agent yaratiladi: `backend-engineer`, `security-engineer`, `qa-engineer`. `database-engineer` hozircha yo'q — migratsiyalarni backend yozadi, security review qiladi | Ochiq tasklarga ijrochi kerak (TASK-004) | Otabek |
| D-016 | 2026-12-12 | Telegram `/webhook` endpointi va legacy superadmin bootstrap **olib tashlanadi**. Birinchi superadmin operator skripti (`backend/scripts/create-superadmin.js`) orqali, audit bilan yaratiladi. Ommaviy hakaton demosi (SEC-R18-05) — alohida qaror, hali qabul qilinmagan | security-engineer tavsiyasi: botlar long polling ishlatadi, webhook ortiqcha hujum yuzasi; bootstrap auditsiz va qayta tiklanuvchi edi | Otabek |
| D-017 | 2026-12-13 | `claude/pm-baseline-etidry` `main` ga birlashtiriladi (TASK-014). `main` endi etidry asosidagi kod va PM hujjatlari bilan. Ochiq SEC-R23-01 tufayli haqiqiy ma'lumot kiritish TASK-024 gacha taqiqlanadi | PM tavsiyasi edi: avval TASK-024; asoschi merge'ni avval tanladi. Risk past: hali haqiqiy ma'lumot va production deploy yo'q | Otabek |
| D-018 | 2026-12-14 | TASK-024 va TASK-026 `main` ga birlashtiriladi (fast-forward `a655fcb..d5cccd4`). Demo/production xavfsizlik zanjiri (R-020) yopilgani sababli D-017 dagi "haqiqiy ma'lumot kiritish taqiqi" SEC-R23-01 bo'yicha bekor bo'ladi; production'ga chiqishdan oldingi boshqa shartlar (R-001 jonli RLS tekshiruvi, legacy `/api/*` — TASK-019) kuchda | Security TASK-026 shartsiz tasdiq, QA ACCEPT, 124/124 | Otabek |
| D-019 | 2026-12-14 | **Tasdiqlash oqimi (biznes qoidasi 3):** (1) haydovchi va transportni faqat **rahbar (director)** tasdiqlaydi yoki tasdiqni bekor qiladi; dispetcher qo'sha oladi, lekin tasdiqlay olmaydi; (2) dispetcher qo'shgan haydovchi/transport "tasdiq kutilmoqda" holatida yaratiladi va tasdiqlanmaguncha buyurtmaga biriktirilmaydi; rahbar o'zi qo'shgani darhol tasdiqlangan bo'ladi (alohida tasdiq — audit yozuvi bilan); (3) transportga biriktirilgan haydovchidan boshqa haydovchini tanlash MVPda taqiqlanmaydi; (4) `users.is_verified` hozircha o'zgarishsiz qoladi, haydovchi tasdig'i manbai — `drivers.is_pending` | PM tavsiyasi; R-021, SEC-R21-04/05, TASK-021 QA kuzatuvi (dispetcher o'zini o'zi tasdiqlashi) | Otabek |
| D-020 | 2026-12-15 | **D-019 aniqlashtirishlari:** (1) faol reysdagi (`loading`/`on_road`) haydovchi yoki transport tasdig'ini bekor qilish rad etiladi (409); shoshilinch holatda avval buyurtma bekor qilinadi; (2) superadmin qo'shgan haydovchi pending bo'ladi va uni korxona rahbari tasdiqlaydi; (3) dispetcher tasdiqlangan transportning raqami, turi yoki sig'imini o'zgartirsa, transport qayta pending bo'ladi; rahbar o'zgartirsa tasdiq saqlanadi | PM tavsiyasi; security TASK-028 review (SEC-R28-03) va backend savollari | Otabek |
| D-011 | 2026-12-07 | Rasmiy nom — **Karvandor** | `karvandorMVP/docs/MASTER_PROJECT_DOCUMENT.md` boshida qayd etilgan asoschi tasdig'i | Otabek |

## Qaror kutilayotgan masalalar

Quyidagilar hali **qaror emas**:

- Obuna/pricing modeli
- Texnologiya steki: D-010 bilan amalda Node.js/Express + grammY + Supabase (Postgres funksiyalari) saqlanadi, lekin alohida rasmiy qaror sifatida tasdiqlanmagan
- ~~SRM uchun qaytish yuki manbai~~ — hal qilindi (D-013).
- ~~D-002 talqini va Telegram manbasi bosqichi~~ — D-014 bilan keraksiz bo'ldi: tizim tashqi guruhlarga ulanmaydi.
- Dispetcher tashqarida kelishgan qaytish yukini tizimga buyurtma sifatida kiritadimi (reys va hisobot uchun)? — tavsiya: ha, bir bosishda
- Mavjud kod muammosi: Hozirgi kod (`backend/src/services/smartMatch.js:88-93`) barcha kompaniyalarning `freight_listings` e'lonlaridan `company_id` filtrisiz qidiradi — R-015
- `focused-lovelace-8s0zze` (dilersiz yetkazish, dizayn v2) va boshqa branchlar taqdiri
- **Ommaviy hakaton demosi** (SEC-R18-05): ruxsat beriladimi va qaysi shartlar bilan — `docs/security/TASK-022-review.md`
- Muzlatilgan modullar texnik jihatdan qanday o'chiriladi (feature flag, kompaniya sozlamasi yoki marshrutni ulamaslik)

> **D-007 izohi.** Bu kodni saqlash qarori, mahsulot yo'nalishini o'zgartirish qarori
> EMAS. D-002 (ommaviy birja modeli mahsulot yo'nalishi emas) kuchda qoladi. Bu komponentlar
> MVP scope'iga kirmaydi va ularga yangi funksiya qo'shilmaydi. Faza 1 rejasi ular yo'q deb
> hisoblab tuziladi. Qayta ko'rib chiqish: Faza 1 tugagandan keyin yoki birinchi real mijoz
> onboarding'idan oldin — qaysi biri avval kelsa.
