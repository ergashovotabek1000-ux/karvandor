# TASK BOARD — Karvando

> **Sana:** 2026-12-07
> Bu yerdagi hech bir task hali bajarilmagan deb belgilanmagan — isbot (fayl, diff, test
> natijasi) bo'lmasa task "Completed" ga o'tmaydi.

## Completed

| ID | Task | Isbot |
|---|---|---|
| TASK-001 | Project Manager agenti va boshqaruv hujjatlari yaratilishi | `.claude/agents/project-manager.md`, `docs/management/*.md` (shu commit) |
| TASK-002 | `freight_listings` / `cargo-bot` taqdiri bo'yicha qaror | D-007 (`DECISION_LOG.md`): hozircha o'zgarishsiz qoldiriladi |

## In progress

Yo'q.

## Blocked

| ID | Task | Nima kutilmoqda |
|---|---|---|
| TASK-003 | Mahsulot nomini yakunlash (Karvando / Karvandor) | Asoschi qarori |
| TASK-004 | Maxsus agentlar ro'yxatini tasdiqlash | Asoschi qarori (`AGENT_REGISTRY.md` taklifi) |

## Pending (tasdiqdan keyin boshlanadi)

| ID | Task | Owner agent | Faza |
|---|---|---|---|
| TASK-005 | Arxitektura auditi: mavjud kod 6 biznes qoidasiga mosligi | backend/architecture agenti | 0 |
| TASK-006 | Tenant izolyatsiyasini loyihalash (RLS + server tekshiruvi) | security agenti | 1 |
| TASK-007 | Haydovchi/transport tasdiqlash oqimini to'liq loyihalash | backend agenti | 1 |
| TASK-008 | Smart Return Matching mezonlarini spetsifikatsiyalash | product/backend agenti | 2 |
| TASK-009 | Sirlar boshqaruvi: client HTML dagi kalitlarni tekshirish va rotatsiya | security agenti | 1 |

### TASK-005 (namuna — to'liq format)

```
TASK-005: Arxitektura auditi
Owner agent: (tasdiqlanmagan)
Objective: Mavjud kodning 6 ta biznes qoidasiga mosligini aniqlash.
Scope: backend/, bots/, apps/, supabase/migrations/. Kod yozilmaydi.
Expected output: docs/management/ARCHITECTURE_AUDIT.md — har bir qoida uchun
  mos / zid / aniqlanmagan + fayl va qator havolalari.
Acceptance criteria:
  - 6 qoidaning har biri uchun aniq xulosa va kamida bitta fayl havolasi bor
  - Har bir ziddiyat uchun tuzatish varianti va taxminiy hajmi ko'rsatilgan
  - Hech qanday ilova kodi o'zgartirilmagan
Dependencies: none
Business-rule check: 1-6
```
