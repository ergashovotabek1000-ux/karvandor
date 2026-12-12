# WEEKLY REPORT — Karvando

**Hafta:** 2026-12-01 — 2026-12-07 · **Tayyorladi:** project-manager agenti

## 1. Loyihaning hozirgi holati

Repozitoriyada ishlaydigan prototip kodi mavjud: Node.js/Express backend (12 route fayli),
3 ta Telegram bot (admin, driver, cargo), 2 ta HTML Mini App, Supabase uchun bitta
migratsiya (10 jadval). Jami 8 commit, oxirgisi — cargo Mini App ni Supabase ga ulash.

Boshqaruv jihatidan loyiha **Faza 0** da: bugungi kungacha hech qanday loyiha boshqaruv
hujjati, agent ta'rifi yoki test mavjud emas edi. Kodning qanchasi real ishlaydi —
tekshirilmagan (jonli Supabase loyihasi va botlar bu sessiyadan ko'rinmaydi).

## 2. Bajarilgan tasklar

| Task | Isbot |
|---|---|
| TASK-001 — Project Manager agenti va boshqaruv hujjatlari | `.claude/agents/project-manager.md`, `docs/management/` ichidagi 7 hujjat |
| Repozitoriya auditi (dastlabki) | Topilmalar `RISK_REGISTER.md` da fayl va qator havolalari bilan |
| TASK-002 — birja elementlari bo'yicha qaror | D-007, `DECISION_LOG.md` |

## 3. Faol tasklar

Yo'q — keyingi tasklar asoschi qarorlariga bog'langan.

## 4. To'siqlar (blockers)

1. **Nom nomuvofiqligi.** Topshiriqda "Karvando", repozitoriya va kodda "Karvandor".
2. **Agent jamoasi tasdiqlanmagan.** `AGENT_REGISTRY.md` dagi 7 agent taklif holatida.

## 5. Aniqlangan risklar

Yuqori darajali 4 ta (to'liq ro'yxat `RISK_REGISTER.md` da):

- **R-001** — Supabase URL va publishable kalit client HTML ichida qotirib yozilgan
  (`apps/cargo-miniapp/index.html:691-700`).
- **R-002** — Tenant izolyatsiyasi DB darajasida yo'q; barcha RLS policy'lar faqat
  `service_role` uchun.
- **R-003** — `vehicles` jadvalida tasdiqlash (verification) maydonlari yo'q, bu
  tasdiqlangan biznes qoidasiga zid.
- **R-004** — Kodda ommaviy birja elementlari saqlanib turgani — asoschi tomonidan
  **qabul qilingan risk** (D-007): hozircha o'zgartirilmaydi, Faza 1 dan keyin qayta ko'riladi.

## 6. Asoschidan kutilayotgan qarorlar

1. Mahsulot nomi: **Karvando** yoki **Karvandor**?
2. `AGENT_REGISTRY.md` dagi taklif qilingan agentlardan qaysilari yaratilsin? (Tavsiya:
   `security-engineer`, `database-engineer`, `backend-engineer` — birinchi uchligi.)
3. Taklif qilingan **ROADMAP** (Faza 0-3) tasdiqlanadimi?
4. Jonli Supabase loyihasidagi RLS holatini tekshirish uchun ruxsat/ma'lumot berilsinmi
   (R-001 va R-002 ni yopish uchun kerak)?

## 7. Keyingi tavsiya etilgan qadamlar

1. Jonli Supabase RLS holatini tekshirish → R-001/R-002 ni yopish (xavfsizlik ustuvor).
2. Birinchi uchta maxsus agentni yaratish (TASK-004).
3. Arxitektura auditini ishga tushirish (TASK-005) — natijasi Faza 1 rejasini aniqlaydi.
4. Faza 1 ni boshlashdan oldin minimal test talabini o'rnatish (R-005).
