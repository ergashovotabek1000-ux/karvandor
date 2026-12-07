# AGENT REGISTRY — Karvando

> **Sana:** 2026-12-07
> Hozircha **faqat bitta agent mavjud**. Qolganlari **[TAVSIYA]** — asoschi tasdig'idan
> keyin yaratiladi. Hech bir agent o'z chegarasidan tashqariga chiqmaydi va
> bitta task faqat bitta agentga tegishli bo'ladi.

## Mavjud agentlar

### project-manager
- **Fayl:** `.claude/agents/project-manager.md`
- **Rol:** Chief Project Manager va AI jamoa koordinatori — mavjud prototipni (Express backend, grammY botlar, Mini App'lar, Supabase) boshqaradi
- **Javobgarligi:** strategiya, MVP scope, roadmap, tasklar, koordinatsiya, deliverable
  review, progress tracking, risklar, hujjatlar, hisobot
- **Chegarasi:** ilova kodini yozmaydi; mahsulot bo'yicha muhim qarorni asoschisiz
  qabul qilmaydi; scope ni tasdiqsiz kengaytirmaydi

## Taklif qilinayotgan agentlar [TAVSIYA]

| Agent | Javobgarligi | Chegarasi |
|---|---|---|
| `backend-engineer` | Express API, biznes logikasi, Supabase integratsiyasi | DB sxemasini o'zi o'zgartirmaydi — `database-engineer` bilan kelishadi; mahsulot qarorini qabul qilmaydi |
| `database-engineer` | PostgreSQL sxemasi, migratsiyalar, indekslar, RLS | Ilova logikasini yozmaydi; ishlab chiqarish DB siga migratsiyani tasdiqsiz qo'llamaydi |
| `security-engineer` | Auth, tenant izolyatsiyasi, sirlar, audit log, RLS review | Funksional feature yozmaydi; faqat xavfsizlik talablari va review |
| `frontend-engineer` | Telegram Mini App va panel UI | Backend endpoint'larini o'zi o'zgartirmaydi |
| `qa-engineer` | Test strategiyasi, integratsiya testlari, acceptance tekshiruvi | Mahsulot kodini tuzatmaydi — hisobot beradi |
| `devops-engineer` | Deploy, monitoring, backup, xarajat nazorati | Biznes logikasiga tegmaydi |
| `product-analyst` | Analitika ko'rsatkichlari, Smart Return Matching mezonlari | Kod yozmaydi |

### Dublikat ishni oldini olish qoidalari

1. Bitta task — bitta owner agent. `TASK_BOARD.md` da owner ko'rsatilmasa, task boshlanmaydi.
2. Sxema o'zgarishi faqat `database-engineer` orqali; backend agenti so'rov qo'yadi.
3. Xavfsizlik bo'yicha yakuniy so'z `security-engineer` da, lekin qarorni asoschi tasdiqlaydi.
4. Ikki agentga kerak bo'lgan ish Project Manager tomonidan ikkita alohida, chegarasi
   aniq taskka bo'linadi.
