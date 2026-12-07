# Marketplace, haydovchi ilovasi va hududiy reklama

Otabek tasdiqlagan prototiplar (`prototypes/`) asosida asosiy loyihaga qo'shildi. Dizayn — eski Karvandor neumorfizmi.
Mavjud yondashuv saqlangan: biznes qoidalari Postgres funksiyalarida (`supabase/migrations/009_*`), Express faqat
JWT'dan `p_ctx` ni to'ldiradi; har bir amal `audit_logs` ga yoziladi; yangi jadvallarda RLS yoqilgan.

## Jarayonlar

**Do'kon** (`/dokon/`, rol `shop_owner`)
1. Ro'yxatdan o'tish: do'kon ma'lumoti → viloyat/tuman → xaritada joy (Telegram imzosi tekshiriladi).
2. Asosiy sahifa: tepada **hududiy reklama**; faqat shu hududga yetkazadigan sotuvchilar, ularning katalogi va takliflari.
3. Savat → har bir sotuvchiga alohida buyurtma. Narx va jami summa serverda hisoblanadi; minimal summa tekshiriladi.
   To'lov tizimda yo'q.
4. Kuzatish: haydovchining so'nggi joylashuvi xaritada, qolgan masofa, holat tarixi.
5. Qabul: har bir pozitsiya bo'yicha miqdor va holat (yaxshi/kam/shikast); farq bo'lsa sabab majburiy →
   `received` / `partial` / `rejected`. So'ng 4 xonali kodni haydovchiga aytadi.

**Sotuvchi** (admin panel → *Marketplace*, rahbar yoki dispetcher)
buyurtmani qabul qilish → transport biriktirish (o'z kompaniyasi, tasdiqlangan, haydovchili) → buyurtma "Yo'lda";
bekor qilish (sabab bilan); mahsulotlar; yetkazish hududlari, kunlar, minimal summa.

**Haydovchi** (`/haydovchi/`)
* Transportim: 4 ta surat (old, yon, kuzov, kabina; telefonda kichraytirilib yuklanadi), model, yil, sig'im, hajm.
  Davlat raqami va tasdiq holatini faqat dispetcher o'zgartiradi.
* Yuk olish (Smart Distribution reyslari): olinadigan do'kon yuklari ro'yxati, QR skaner (Telegram `showScanQrPopup`,
  Telegram tashqarisida kodni qo'lda kiritish), boshqa reys yorlig'i rad etiladi. Yorliqlarni dispetcher
  Smart Distribution → reys → **QR yorliqlar** tugmasi bilan chop etadi.
* Xarita: do'konlar ketma-ketligi (eng yaqindan), "Yetib keldim", "Topshirdim" (do'kon kodi bilan).
* Joylashuv har 15 soniyada yuboriladi (HTTPS/Telegram ichida).

**Superadmin** (admin panel → *Hududiy reklama*)
banner (sarlavha, matn, tugma, fon, rasm), reklama beruvchi, muddat, holat, hududlar (butun viloyat yoki tumanlar),
qamrov (do'konlar soni), ko'rish/bosish, "Do'kon nima ko'radi" ko'rinishi.

## API

| | |
|---|---|
| `GET /api/v1/marketplace/regions`, `POST .../register` | ochiq (register — Telegram initData) |
| `/api/v1/marketplace/shop/*` | home, profile, orders, orders/:id, receive, cancel, ads/:id/click |
| `/api/v1/marketplace/supplier/*` | dashboard, orders/:id/accept·assign·cancel, products, settings |
| `/api/v1/marketplace/admin/ads*` | superadmin: ro'yxat, yaratish, tahrirlash, holat, o'chirish, preview |
| `/api/v1/driver/*` | me, vehicle, vehicle/photos/:slot, position, tasks, runs/:id/scan, shop-orders/:id/arrive·handover, runs/:id/labels |

## Nima sinalgan / nima sinalmagan

Sinalgan (avtomatik testlar, `npm test -w backend`, 48/48): hudud filtri (katalog va reklama), server narxi,
minimal summa, idempotentlik, tenant izolyatsiyasi (boshqa sotuvchi/do'kon/haydovchi 404), rollar (403),
holat o'tishlari (409), qisman qabul va sabab, kod bilan topshirish, ro'yxatdan o'tish, reklama muddati/holati,
surat turi tekshiruvi, QR yorliqlar va skaner (begona/takroriy yorliq, boshqa haydovchi reysi, yo'lga chiqqandan keyin), audit. Testlar o'rnatilgan PGlite'da ham, oddiy Postgres 16'da ham o'tdi.
Brauzerda (Chromium) ko'rildi: do'kon, haydovchi, admin Marketplace va reklama sahifalari.

**Hali sinalmagan:** Telegram ichida (initData, QR skaner, GPS), Yandex Maps haqiqiy kalit bilan, Safari/iOS,
Supabase'da migratsiya 008–009, Docker obrazi (bu muhitda Docker yo'q), Windows/macOS'da `npm start`
(Linux'da sinaldi).

**Ataylab qilinmagan (MVP):** to'lov, push-bildirishnomalar (Telegram bot xabarlari), marshrutni yo'l bo'yicha
optimallash (hozir — eng yaqin do'kon tartibi), qaytarish/qayta yetkazish jarayoni, sotuvchining o'z reklamasini joylashi.
