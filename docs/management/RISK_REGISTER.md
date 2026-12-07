# RISK REGISTER — Karvando

> **Sana:** 2026-12-07 · Har bir risk repozitoriyadagi haqiqiy faylga asoslangan
> yoki aniq "tekshirish kerak" deb belgilangan.
> Daraja: Yuqori / O'rta / Past.

| ID | Risk | Dalil | Ta'sir | Daraja | Yumshatish |
|---|---|---|---|---|---|
| R-001 | **Client HTML ichida Supabase URL va publishable kalit qotirib yozilgan** va `/rest/v1` ga to'g'ridan-to'g'ri so'rov yuboriladi | `apps/cargo-miniapp/index.html:691-700` | Agar jadvallarda RLS ochilgan bo'lsa, boshqa kompaniya ma'lumotini o'qish mumkin | Yuqori | Jonli loyihadagi RLS policy'larni tekshirish; miniapp ni backend API orqali ishlashga o'tkazish; kalitni rotatsiya qilish |
| R-002 | **Tenant izolyatsiyasi DB darajasida yo'q** — barcha RLS policy'lar faqat `service_role` uchun | `supabase/migrations/001_initial_schema.sql:290-299` | Bitta xato backend kodi butun tenantlar ma'lumotini oshkor qiladi | Yuqori | `company_id` bo'yicha RLS policy'lar; server tomonda majburiy filtr; integratsiya testlari |
| R-003 | **Transport (vehicles) uchun tasdiqlash maydonlari yo'q** — `verified_by`/`verified_at` faqat `documents` jadvalida | `supabase/migrations/001_initial_schema.sql:78-95` vs `:112-113` | D-003 qaroriga zid: transport tasdiqlanishi shart | Yuqori | `vehicles` ga tasdiqlash holati + audit maydonlari qo'shish |
| R-004 | **Mavjud kodda ommaviy birja elementlari bor** — `freight_listings` ("Yuk birjasi e'lonlari") va `cargo-bot` tashqi yuk beruvchilar uchun | `supabase/migrations/001_initial_schema.sql:205-233`, `bots/cargo-bot/src/index.js:11-25` | D-002 qaroriga zid; yo'nalish aniqlanmasa qayta ishlash qimmat bo'ladi | Yuqori — **asoschi tomonidan qabul qilingan (D-007)** | Hozircha o'zgartirilmaydi. Nazorat: bu komponentlarga yangi funksiya qo'shilmaydi, MVP scope'ga kirmaydi; Faza 1 dan keyin qayta ko'riladi |
| R-005 | **Hech qanday avtomatlashtirilgan test yo'q** (repozitoriyada test fayllari topilmadi) | `backend/`, `bots/` — test papkasi yo'q | Regressiyalar sezilmaydi; "bajarildi" deyishga isbot yo'q | O'rta | MVP yadrosi uchun minimal integratsiya testlari talabi |
| R-006 | **Rol modeli noaniq** — `users.role` da `logcompany` roli dispatcher/director bilan birga turadi | `supabase/migrations/001_initial_schema.sql:34` | Ruxsatlar chalkashishi, xavfsizlik xatosi | O'rta | Rol va ruxsat matritsasini hujjatlashtirish (TASK-006) |
| R-007 | **Yagona ishlab chiqish nuqtasi** — hamma narsa bitta repozitoriya va bitta Railway instance da | `SETUP.md` deploy bo'limi | Ishdan chiqish butun platformani to'xtatadi | O'rta | Monitoring, health check alert, backup siyosati (Faza 3) |
| R-008 | **Smart Match mezoni o'lchanmagan** — timer safar vaqtining 90% ida ishga tushadi, ammo moslashtirish sifati mezoni yo'q | `backend/src/services/smartMatch.js:15-16` | Asosiy farqlovchi imkoniyat natija bermasligi mumkin | O'rta | Muvaffaqiyat mezonlarini spetsifikatsiyalash (TASK-008) |
| R-009 | **Xarajat prognozi juda past** (~$5/oy, free tier) | `SETUP.md` xarajatlar jadvali | Bir nechta mijoz qo'shilganda free tier limitidan oshish va kutilmagan uzilish | Past | Free tier limitlarini va o'sish bosqichini hujjatlashtirish |
| R-010 | **Telegram Mini App ga qattiq bog'liqlik** | `bots/*`, `apps/*` | Telegram siyosati o'zgarsa yoki korporativ mijoz veb panel so'rasa — qayta ishlash | Past | Backend API ni UI dan mustaqil saqlash |
