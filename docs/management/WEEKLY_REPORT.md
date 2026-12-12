# WEEKLY REPORT — Karvandor

**Hafta:** 2026-12-08 — 2026-12-12 · **Tayyorladi:** project-manager (asosiy sessiya orqali)

## 1. Loyihaning hozirgi holati

**Faza 0 yakunlanmoqda.** Yo'nalish bo'yicha uchta asosiy qaror qabul qilindi (D-008…D-010):
asosiy kod repozitoriyasi — `karvandor`; birinchi pul to'laydigan mijoz — logistika kompaniyasi;
kod asosi — `etidry` branchi, MVPdan tashqari modullar muzlatiladi. Asos va boshqaruv
hujjatlari `claude/pm-baseline-etidry` branchida birlashtirildi; `main` ga hali birlashtirilmagan.

Jonli Supabase, deploy qilingan botlar va real foydalanuvchilar holati **noma'lum** — bu
sessiyadan tekshirib bo'lmaydi.

## 2. Bajarilgan tasklar

| Task | Isbot |
|---|---|
| TASK-003 — nom | D-011: Karvandor |
| TASK-010 — repo, birinchi mijoz, kod asosi | D-008, D-009, D-010 (`DECISION_LOG.md`) |
| TASK-011 — branchlarni solishtirish va testlar | `etidry`: `pg` bilan 69/69, toza o'rnatishda 31/35; `focused-lovelace`: 58/58; `c95hc0` ⊂ `etidry` |
| PM hujjatlarini asosga birlashtirish | `claude/pm-baseline-etidry` (merge `9fcca27` + shu hujjat yangilanishlari) |
| Risklarni yangi asosda qayta tekshirish | `RISK_REGISTER.md` → "Qayta tekshiruv"; `main` dagi 7 ta buzilgan marshrut `etidry` da tuzatilgan |

## 3. Faol tasklar

Yo'q — keyingi tasklar asoschi qarorlari va agent jamoasiga bog'liq.

## 4. To'siqlar (blockers)

1. **Agent jamoasi tasdiqlanmagan** (TASK-004) — implementatsiya tasklarining owner'i yo'q.
2. **SRM uchun qaytish yuki manbai aniqlanmagan** (TASK-008). SRM MVPga kirishi 2026-12-12 da tasdiqlandi (D-012).

## 5. Aniqlangan risklar

- **R-011** (Yuqori) — parallel implementatsiyalar; D-010 bilan yumshatildi, TASK-016 kutilmoqda.
- **R-013** (Yuqori) — yangi foydalanuvchi uchun murakkablik; D-009/D-010 bilan yumshatildi.
- **R-001** (Yuqori, ochiq) — Supabase kaliti client HTML da.
- **R-002** (Yuqori, qisman) — DB RLS hali faqat `service_role`.
- **R-012** (O'rta) — toza o'rnatishda testlar yiqiladi (`pg`).
- **R-014** (O'rta) — asos kod chuqur review qilinmagan.
- **R-015** (Yuqori) — mavjud SRM kodi barcha kompaniyalarning e'lonlaridan filtrsiz qidiradi.
- **R-016** (Yuqori) — Telegram guruhlaridan yuk olish: sifat, qoidalar, bloklanish va huquqiy xavf.

## 6. Asoschidan kutilayotgan qarorlar

1. ~~SRM MVPga kiradimi~~ — ha (D-012); manbalar — o'z buyurtmalari, hamkorlar, Telegram guruhlari/birjalari (D-013). **Yangi:** Telegram manbasi MVPda qo'lda yoki avtomatik?
2. Qaysi maxsus agentlar yaratilsin? (Tavsiya: `backend-engineer`, `security-engineer`, `qa-engineer`.)
3. `claude/pm-baseline-etidry` ni `main` ga birlashtirishga ruxsat (TASK-014).
4. `focused-lovelace` va boshqa branchlar taqdiri (TASK-016).

## 7. Keyingi tavsiya etilgan qadamlar

1. TASK-012 — `pg` bog'liqligini tuzatish (kichik, testlar ishonchli bo'ladi).
2. TASK-005 — `etidry` asosini arxitektura va MVP yadrosiga moslik bo'yicha audit qilish.
3. TASK-014 — asoschi ruxsati bilan `main` ga birlashtirish.
4. TASK-013 — muzlatish yondashuvini taklif qilish va asoschiga tasdiqqa berish.

---

# Arxiv

## WEEKLY REPORT — Karvando (arxiv)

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
