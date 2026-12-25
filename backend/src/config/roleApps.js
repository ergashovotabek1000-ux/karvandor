/**
 * Karvandor ekotizmi: har bir rol uchun bitta Telegram bot + bitta Mini App.
 *
 * Bu ro'yxat yagona manba: bot gateway (qaysi bot qaysi ilovani ochadi), Telegram kirishi
 * (qaysi bot qaysi rollarni kiritadi) va hujjatlar shundan foydalanadi.
 *
 * Bot TOKENLARI kodda ham, chatda ham turmaydi: faqat serverdagi .env (yoki hosting secrets) ichida,
 * `env` maydonida ko'rsatilgan o'zgaruvchi nomi bilan.
 *
 *  path          — ilova shu serverdagi manzili (PUBLIC_URL + path)
 *  ready: false  — alohida ilova hali qurilmagan; bot vaqtincha fallbackPath'ni ochadi
 *                  (fallbackPath yo'q bo'lsa — "tayyorlanmoqda" xabari)
 *  roles         — shu bot orqali kira oladigan foydalanuvchi rollari (users.role)
 *  register      — ro'yxatdan o'tmagan foydalanuvchi o'zi ro'yxatdan o'ta oladi (faqat do'kon)
 */
const ROLE_APPS = {
  superadmin: {
    title: 'Superadmin', env: 'SUPERADMIN_BOT_TOKEN', path: '/superadmin/', fallbackPath: '/admin/', ready: false,
    roles: ['superadmin'],
    button: 'Superadmin panelini ochish',
    welcome: "Karvandor Superadmin paneli: korxonalar, hududiy reklama, audit.",
  },
  director: {
    title: 'Korxona rahbari', env: 'DIRECTOR_BOT_TOKEN', path: '/rahbar/', fallbackPath: '/admin/', ready: false,
    roles: ['director'],
    button: 'Rahbar panelini ochish',
    welcome: "Karvandor Rahbar paneli: ko'rsatkichlar, xodimlar, mashinalar, marketplace sozlamalari.",
  },
  dispatcher: {
    title: 'Dispetcher', env: 'DISPATCHER_BOT_TOKEN', path: '/dispetcher/', fallbackPath: '/admin/', ready: true,
    roles: ['dispatcher'],
    button: 'Dispetcher panelini ochish',
    welcome: "Karvandor Dispetcher paneli: buyurtmalar, reyslar, haydovchiga biriktirish va xarita.",
  },
  logcompany: {
    title: 'Logistika kompaniyasi', env: 'LOGCOMPANY_BOT_TOKEN', path: '/logistika/', fallbackPath: '/admin/', ready: false,
    roles: ['logcompany'],
    button: 'Logistika panelini ochish',
    welcome: "Karvandor Logistika kompaniyasi paneli: park va buyurtmalarga haydovchi biriktirish.",
  },
  driver: {
    title: 'Haydovchi', env: 'DRIVER_BOT_TOKEN', path: '/haydovchi/', ready: true,
    roles: ['driver'],
    button: 'Haydovchi ilovasini ochish',
    welcome: "Karvandor Haydovchi ilovasi: vazifalar, QR bilan yuk olish, xarita, topshirish.",
  },
  shop: {
    title: "Do'konchi", env: 'SHOP_BOT_TOKEN', path: '/dokon/', ready: true, register: true,
    // Orqaga moslik: SHOP_BOT_TOKEN berilmasa do'kon kirishi ADMIN_BOT_TOKEN bilan tekshiriladi (avvalgidek)
    authFallbackEnv: 'ADMIN_BOT_TOKEN',
    roles: ['shop_owner'],
    button: "Do'kon ilovasini ochish",
    welcome: "Karvandor Do'kon ilovasi: hududingizdagi mahsulotlar, buyurtma, yetkazishni kuzatish, qabul qilish.",
  },
  cargo: {
    title: 'Yuk egasi', env: 'CARGO_BOT_TOKEN', path: '/yuk/', fallbackPath: null, ready: true,
    roles: ['cargo_owner'],
    button: 'Yuk beruvchi panelini ochish',
    welcome: "Karvandor Yuk beruvchi paneli: yuk so'rovi, hamkor logistika kompaniyalari takliflari va yukni kuzatish.",
  },
  // Eski umumiy admin bot (bitta ilovada bir nechta rol). Yangi rol ilovalari tayyor bo'lguncha ishlaydi.
  admin: {
    title: 'Admin (umumiy)', env: 'ADMIN_BOT_TOKEN', path: '/admin/', ready: true, legacy: true,
    roles: ['superadmin', 'director', 'dispatcher', 'logcompany'],
    button: 'Admin panelini ochish',
    welcome: "Karvandor Admin paneli (rahbar, dispetcher, superadmin).",
  },
};

const ROLE_TITLES = {
  superadmin: 'Superadmin', director: 'Korxona rahbari', dispatcher: 'Dispetcher', logcompany: 'Logistika kompaniyasi',
  driver: 'Haydovchi', shop_owner: "Do'konchi", cargo_owner: 'Yuk egasi',
};

const TOKEN_RE = /^\d{6,}:[A-Za-z0-9_-]{30,}$/;

/** Ilovaning bot tokeni (.env dan). Namunaviy/bo'sh qiymat — null. */
function botToken(key, env = process.env, { forAuth = false } = {}) {
  const app = ROLE_APPS[key];
  if (!app) return null;
  const v = env[app.env];
  if (v && TOKEN_RE.test(v)) return v;
  if (forAuth && app.authFallbackEnv && TOKEN_RE.test(env[app.authFallbackEnv] || '')) return env[app.authFallbackEnv];
  return null;
}

/** Ilova ochiladigan manzil: <KEY>_MINIAPP_URL bo'lsa o'sha, aks holda PUBLIC_URL + path (yoki fallbackPath). */
function miniAppUrl(key, env = process.env) {
  const app = ROLE_APPS[key];
  if (!app) return null;
  const override = env[`${key.toUpperCase()}_MINIAPP_URL`];
  if (override && /^https:\/\//.test(override)) return override;
  const p = app.ready ? app.path : app.fallbackPath;
  const base = (env.PUBLIC_URL || '').replace(/\/+$/, '');
  if (!p || !/^https:\/\//.test(base)) return null;
  return `${base}${p}?bot=${key}`;
}

const roleAllowed = (key, role) => !!ROLE_APPS[key] && ROLE_APPS[key].roles.includes(role);

module.exports = { ROLE_APPS, ROLE_TITLES, TOKEN_RE, botToken, miniAppUrl, roleAllowed };
