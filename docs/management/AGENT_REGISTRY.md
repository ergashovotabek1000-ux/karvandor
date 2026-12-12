# AGENT REGISTRY — Karvandor

> **Sana:** 2026-12-07, yangilandi 2026-12-12 (D-015)
> **4 ta agent mavjud.** Qolganlari **[TAVSIYA]** — asoschi tasdig'idan keyin yaratiladi. Hech bir agent o'z chegarasidan tashqariga chiqmaydi va
> bitta task faqat bitta agentga tegishli bo'ladi.

## Mavjud agentlar

### project-manager
- **Fayl:** `.claude/agents/project-manager.md`
- **Rol:** Chief Project Manager va AI jamoa koordinatori — mavjud prototipni (Express backend, grammY botlar, Mini App'lar, Supabase) boshqaradi
- **Javobgarligi:** strategiya, MVP scope, roadmap, tasklar, koordinatsiya, deliverable
  review, progress tracking, risklar, hujjatlar, hisobot
- **Chegarasi:** ilova kodini yozmaydi; mahsulot bo'yicha muhim qarorni asoschisiz
  qabul qilmaydi; scope ni tasdiqsiz kengaytirmaydi

### backend-engineer
- **Fayl:** `.claude/agents/backend-engineer.md`
- **Javobgarligi:** tasdiqlangan backend tasklari — API, Postgres funksiyalari (`p_ctx`), migratsiyalar, backend testlari
- **Chegarasi:** mahsulot qarori qabul qilmaydi; `apps/` ga faqat task scope'ida tegadi; sirlar, `.env`, production va `main` ga tegmaydi. `database-engineer` yo'qligi sababli migratsiyani o'zi yozadi, lekin har bir migratsiya va ruxsat o'zgarishi `security-engineer` review'idan o'tadi

### security-engineer
- **Fayl:** `.claude/agents/security-engineer.md`
- **Javobgarligi:** migratsiya, auth, rol va ma'lumotga kirish o'zgarishlarini review qilish; tenant izolyatsiyasi (server + RLS), sirlar, audit; xavfsizlik talablari va topilmalar
- **Chegarasi:** feature yozmaydi; faqat xavfsizlik testlari (`backend/test/`) va `docs/security/` ga yozadi; jonli Supabase/production'da asoschi ruxsatisiz hech narsa ishga tushirmaydi

### qa-engineer
- **Fayl:** `.claude/agents/qa-engineer.md`
- **Javobgarligi:** acceptance criteria tekshiruvi, test to'plamini yuritish va kengaytirish, MVP yadrosi oqimlarini rollar bo'yicha sinash, izolyatsiya testlari
- **Chegarasi:** faqat test va test helperlarini yozadi; mahsulot kodini tuzatmaydi; testni o'chirib yoki yumshatib "yashil" qilmaydi

### Ish oqimi
`project-manager` task beradi → `backend-engineer` bajaradi → `security-engineer` review (migratsiya/ruxsat bo'lsa) → `qa-engineer` qabul qiladi → `project-manager` isbot bilan "Completed" ga o'tkazadi.

## Taklif qilinayotgan agentlar [TAVSIYA]

| Agent | Javobgarligi | Chegarasi |
|---|---|---|
| `database-engineer` | PostgreSQL sxemasi, migratsiyalar, indekslar, RLS | Ilova logikasini yozmaydi; ishlab chiqarish DB siga migratsiyani tasdiqsiz qo'llamaydi |
| `frontend-engineer` | Telegram Mini App va panel UI | Backend endpoint'larini o'zi o'zgartirmaydi |
| `devops-engineer` | Deploy, monitoring, backup, xarajat nazorati | Biznes logikasiga tegmaydi |
| `product-analyst` | Analitika ko'rsatkichlari, Smart Return Matching mezonlari | Kod yozmaydi |

### Dublikat ishni oldini olish qoidalari

1. Bitta task — bitta owner agent. `TASK_BOARD.md` da owner ko'rsatilmasa, task boshlanmaydi.
2. Sxema o'zgarishi: `database-engineer` yaratilguncha `backend-engineer` yozadi, `security-engineer` review qiladi.
3. Xavfsizlik bo'yicha yakuniy so'z `security-engineer` da, lekin qarorni asoschi tasdiqlaydi.
4. Ikki agentga kerak bo'lgan ish Project Manager tomonidan ikkita alohida, chegarasi
   aniq taskka bo'linadi.
