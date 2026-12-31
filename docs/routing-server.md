# Yo'l marshruti va reys optimallashtirish (Valhalla + VROOM)

Karvandor Yandex va Google API'larisiz ishlaydi:

| Qism | Nima qiladi | Qayerda |
|---|---|---|
| **Valhalla** | Yo'l bo'yicha masofa (km), vaqt va yo'l chizig'i | O'z serverimiz, OpenStreetMap O'zbekiston xaritasi |
| **VROOM** | Tuman do'konlarini mashinalarga taqsimlaydi va tartiblaydi, mashina sig'imini hisobga oladi | O'z serverimiz |
| MapLibre + OpenFreeMap | Xarita ko'rinishi | Brauzer |

Ikkalasi ham **ixtiyoriy**. `VALHALLA_URL` va `VROOM_URL` bo'sh bo'lsa,
tizim avvalgidek to'g'ri chiziq (×1.3) bilan hisoblaydi va mashina
sig'imidan oshgan tumanni oddiy usulda bir nechta reysga bo'ladi.
Valhalla yoki VROOM javob bermasa (4 soniya), xuddi shunday zaxira ishlaydi.

## Panellardagi xaritalar

Dispetcher, yuk beruvchi va haydovchi panellari reys chizig'ini `POST /api/v1/core/route` orqali oladi
(kirgan foydalanuvchi uchun, ochiq proksi emas). `VALHALLA_URL` berilgan bo'lsa chiziq yo'l bo'ylab
chiziladi va natija 6 soat serverda saqlanadi; bo'lmasa yoki Valhalla javob bermasa — avvalgidek to'g'ri chiziq.

## Qanday ishlaydi

1. Zavod "Jo'natma yaratish"ni bosadi.
2. Backend Valhalla'dan barcha nuqtalar (zavod, uzatish nuqtalari,
   do'konlar) orasidagi yo'l vaqtini oladi — reja va ETA shunga tayanadi.
3. Har bir tuman uchun VROOM'ga do'konlar (og'irligi bilan) va bo'sh,
   tasdiqlangan kichik mashinalar (sig'imi bilan) beriladi. VROOM qaysi
   do'kon qaysi mashinada va qaysi tartibda borishini qaytaradi.
4. Har bir reysga yo'l chizig'i va real km yoziladi; xaritada to'g'ri
   chiziq o'rniga yo'l ko'rinadi.

Yo'ldagi GPS ETA (har daqiqa) hozircha to'g'ri chiziq bilan hisoblanadi.

API: `POST /api/v1/route` (kirgan foydalanuvchi tokeni bilan)
`{ "points": [{"lat":40.1,"lng":65.38},{"lat":39.65,"lng":66.96}] }` →
`{ "km": …, "min": …, "shape": [{lat,lng}…], "source": "valhalla" }`.

## Serverni ko'tarish

Alohida VPS (kamida 2 vCPU, 4 GB RAM, 20 GB disk). Provayderni siz
tanlaysiz; server pullik.

```bash
git clone https://github.com/ergashovotabek1000-ux/karvandor.git
cd karvandor/deploy/routing
docker compose up -d
docker compose logs -f valhalla   # plitkalar qurilishini kuting
curl -s localhost:8002/status
```

Backend `.env`:

```
VALHALLA_URL=http://<routing-server-ip>:8002
VROOM_URL=http://<routing-server-ip>:3001
```

8002 va 3001 portlarini faqat backend serveri IP'siga oching (firewall),
internetga ochiq qoldirmang.

Xarita ma'lumoti: © OpenStreetMap contributors (ODbL).
