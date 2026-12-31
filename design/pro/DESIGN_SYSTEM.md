# Karvandor dizayn tizimi — Professional uslub

Otabek 31-dekabr 2026 da tasdiqlagan "Professional" dizayn uchun yagona qoidalar. Eski uslublar
(neomorfizm, yashil v2, Modern) olib tashlangan; yangi ekranlar faqat shu tizim bilan quriladi.

## Fayllar

| Fayl | Vazifasi |
|---|---|
| `apps/shared/pro/theme.js` | **Yagona manba**: ranglar (tungi va kunduzgi), soyalar, tugma, menyu, tab, chip uslublari, logotiplar, mijoz brendi |
| `apps/shared/pro/tokens.css` | Shu qiymatlar CSS o'zgaruvchilari sifatida (`--kv-*`), shablonsiz sahifalar uchun. `theme.js` dan avtomatik yaratiladi |
| `apps/shared/dc-runtime.js` | Dizayn shablonlarini (`{{}}`, `sc-if`, `sc-for`, hodisalar) chizadigan dvigatel |
| `design/pro/src/R-*.dc.html` | Dizayn kanvasidan olingan asl panellar (o'zgartirilmaydi) |
| `design/pro/build-panels.js` | Manbadan `apps/pro-*` panellarini va `tokens.css` ni yasaydi; `--check` moslikni tekshiradi |
| `design/brand/` | Rasmiy Karvandor logotipi va brend qoidasi (o'zgarmaydi) |

Panelni o'zgartirish tartibi: dizayn kanvasida o'zgartiriladi → `design/pro/src` ga ko'chiriladi →
`node design/pro/build-panels.js` → `npm test`. Ranglarni o'zgartirish: faqat `theme.js`, keyin build.

## Ranglar

Professional uslubda **tungi rejim standart**, kun/tun tugmasi har panelda. Urg'u — ko'k, tasdiq va
qo'ng'iroq — yashil. Referens rasmlardan faqat g'oya olinadi, ranglar shu palitrada qoladi.

| Token | Tungi | Kunduzgi | Qayerda |
|---|---|---|---|
| `page` | `#34383F` | `#E9ECF1` | Sahifa foni (oyna) |
| `bg` | `#1F2227` | `#FFFFFF` | Karta, alohida oyna, yon menyu |
| `btn` | `#2E3239` | `#F1F4F8` | Oddiy tugma |
| `row` | `#272A30` | `#F5F7FA` | Ro'yxat qatori, kiritish maydoni |
| `ink` / `mut` | `#F1F3F6` / `#8E96A3` | `#14171C` / `#5F6875` | Asosiy / ikkinchi darajali matn |
| `t` / `td` | `#2F8CFF` / `#7DB8FF` | `#1F7AF2` / `#155FC2` | Urg'u (faol menyu, asosiy tugma, havola) |
| `cta` | `#22C55E` | `#16A34A` | Qo'ng'iroq, tasdiqlash |
| `warn` | `#FF8A6B` | `#C2410C` | Ogohlantirish (haydovchisiz, muddati o'tgan) |

Holat chiplari (`chipSt`): `go` yo'lda (ko'k), `load` yuklanmoqda / auksion (sariq), `warn` diqqat
(to'q sariq), `plan` rejada (kulrang), `done` yakunlandi (yashil). To'liq ro'yxat: `tokens.css`.

Mijoz brendi: admin panelida mijoz korxonaga asosiy rang beriladi, `theme(dark, brand)` urg'u ranglarini
undan hisoblaydi (tungi rejimda ochroq). Boshqa ranglar o'zgarmaydi.

## Shrift va o'lchamlar

- Shrift: **Poppins** 400 / 500 / 600.
- Matn: 10 (yorliq, katta harf) · 12 (izoh) · 13 (jadval) · **14 (asosiy)** · 16 · 18 (karta sarlavhasi) · 24 · 28 (sahifa sarlavhasi) · 32.
- Burchaklar: 8 (kichik belgi) · **14 (tugma, maydon)** · 18 (ichki karta) · **24 (oyna, karta, menyu)** · 999 (pill, doira).
- Balandlik: tugma 40, kichik tugma/tab 36, maydon 44, katta tugma va menyu doirasi 48.
- Oraliq: 6 · 8 · 10 · 12 · 14 · 16 · 20 · 24.
- Harakat: 150 ms (hover, rang), `prefers-reduced-motion` da o'chadi.

## Joylashuv

- **Yon menyu**: 96 px ikonka paneli, alohida yumaloq oyna (radius 24), aylantirganda qotib turadi.
  Faol tugma — urg'u rangidagi nurli doira (`NAV_ON`), qolganlari ingichka halqa (`NAV_OFF`).
- **Sarlavha qatori**: sarlavha, qidiruv, tugmalar, ixcham statistika kartalari — aylantirganda qotib turadi.
- **Kartalar va xarita**: har biri alohida yumaloq oyna (`up` soyasi), oyna foni `page`.
- **Haydovchi ilovasi** (Telegram Mini App, 390 px): kirish ekrani (mashina surati + suriladigan
  "Boshlash"), yuk ma'lumotlari, pastki tablar. Suriladigan tugma 50% dan o'tsa oxirigacha boradi.

## Komponentlar (`theme.js`)

| Nomi | Tavsif |
|---|---|
| `PBTN` | Asosiy tugma: urg'u fon, 40 px, radius 14, nur soyasi |
| `BTN` | Oddiy tugma: `btn` fon, ingichka chegara |
| `TAB_ON` / `TAB_OFF` | Filtr tablari |
| `SEL_ON` | Tanlangan qator: och urg'u fon + chapda 3 px chiziq |
| `DONE` / `NOW` / `NEXT` | Reys bosqichlari nuqtalari |
| `chipSt(t)` | Holat chipi |
| `themeVals(self)` | Shablon uchun `c` (ranglar), kun/tun tugmasi, xarita masshtabi |

## Xarita

Dizayndagi xaritalar mapcn.dev "logistics network" uslubida: egri yo'nalish chiziqlari, oq halqali
ko'k nuqtalar, shisha legend, +/- masshtab. Ishlab chiqarishda MapLibre GL + OpenStreetMap
(Yandex va Google'siz), ranglar `map*` tokenlaridan.

## Qoidalar

- Yangi ekran shu tokenlardan tashqari rang, soya yoki o'lcham kiritmaydi.
- Haydovchi va yuk beruvchi to'g'ridan-to'g'ri bog'lanmaydi: aloqa tugmalari faqat dispetcherga.
- Mijoz telefoni dispetcherga faqat yuk unga tegishli bo'lgach ko'rinadi.
- Mashina suratlari litsenziyali bo'lishi kerak; hozirgi suratlar repoga qo'shilmagan (`.gitignore`).

## Jonli rejim va mijoz brendi

- Dizayndagi namuna ism, lavozim, korxona, logotip va "Ishlaydigan prototip" izohi jonli rejimda
  `/api/v1/core/me` dan olinadi: `KV.start({ who })` → `renderVals().__text` (dc-runtime faqat
  bog'lanmagan matnni almashtiradi, dizayn fayli o'zgarmaydi).
- Admin panelida sozlangan mijoz paneli (subdomen, brend rangi, kun/tun, modullar, PNG logotip)
  `companies.branding` da saqlanadi. Tayyor bo'lsa, yuk beruvchi paneli shu rangda (`props.brand` →
  `theme(dark, brand)`) va shu logotip bilan ochiladi.
