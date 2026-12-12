/**
 * Muhit sozlamalari xavfsizligi.
 *
 * Qoida: xavfsizlikni pasaytiradigan har qanday rejim (Telegram imzosini tekshirmaslik,
 * demo vositalari) faqat NODE_ENV aniq 'development' yoki 'test' bo'lganda ishlaydi.
 * NODE_ENV berilmagan bo'lsa — xavfsiz tomonga: o'chiq.
 * Production'da bunday rejim yoqilgan bo'lsa yoki sirlar zaif bo'lsa, server ishga tushmaydi.
 */
const LOCAL_ENVS = ['development', 'test'];

const isLocalEnv = (env = process.env) => LOCAL_ENVS.includes(env.NODE_ENV);
const isProduction = (env = process.env) => env.NODE_ENV === 'production';

/** Telegram initData imzosini tekshirmaslikka ruxsat (faqat lokal demo). */
const insecureDevAuthAllowed = (env = process.env) => env.ALLOW_INSECURE_DEV_AUTH === 'true' && isLocalEnv(env);

/** Smart Distribution demo vositalari (demo jo'natmalarni yopish, vaqtni surish). */
const demoToolsEnabled = (env = process.env) => env.SD_DEMO_TOOLS === 'true' && isLocalEnv(env);

const PLACEHOLDER = /your_|xxxx|example|changeme|dev-secret/i;

/**
 * Telegram webhook secret (SEC-007). Telegram `secret_token` faqat A-Z a-z 0-9 _ - belgilari, 1–256 belgi.
 * Biz kamida 32 belgi va namunaviy bo'lmagan qiymat talab qilamiz.
 * @returns {string|null} muammo matni yoki null (yaroqli)
 */
function webhookSecretProblem(env = process.env) {
  const s = env.WEBHOOK_SECRET || '';
  if (!s) return 'WEBHOOK_SECRET berilmagan (Telegram webhook himoyasi, masalan: openssl rand -hex 32)';
  if (s.length < 32 || s.length > 256 || !/^[A-Za-z0-9_-]+$/.test(s) || PLACEHOLDER.test(s) || /random_webhook_secret/i.test(s)) {
    return 'WEBHOOK_SECRET zaif (32–256 belgi, faqat A-Z a-z 0-9 _ -, namunaviy qiymat emas)';
  }
  return null;
}

/**
 * @returns {{ errors: string[], warnings: string[] }}
 * errors — production'da ishga tushirishni to'xtatadi.
 */
function checkEnv(env = process.env) {
  const errors = [];
  const warnings = [];
  const prod = isProduction(env);
  const add = (cond, msg) => { if (cond) (prod ? errors : warnings).push(msg); };

  if (!env.NODE_ENV) warnings.push("NODE_ENV berilmagan: xavfsiz rejim (insecure auth va demo vositalari o'chiq)");
  else if (![...LOCAL_ENVS, 'production'].includes(env.NODE_ENV)) warnings.push(`NODE_ENV='${env.NODE_ENV}' noma'lum: xavfsiz rejim`);

  // Bu ikkisi production'da har doim xato
  if (prod && env.ALLOW_INSECURE_DEV_AUTH === 'true') errors.push("Production'da ALLOW_INSECURE_DEV_AUTH=true taqiqlangan");
  if (prod && env.SD_DEMO_TOOLS === 'true') errors.push("Production'da SD_DEMO_TOOLS=true taqiqlangan");
  if (!prod && env.ALLOW_INSECURE_DEV_AUTH === 'true' && !isLocalEnv(env)) {
    warnings.push("ALLOW_INSECURE_DEV_AUTH=true e'tiborsiz qoldirildi: NODE_ENV development/test emas");
  }

  const secret = env.JWT_SECRET || '';
  if (!secret) errors.push('JWT_SECRET berilmagan');
  else add(secret.length < 32 || PLACEHOLDER.test(secret), "JWT_SECRET zaif (kamida 32 belgi, namunaviy qiymat emas)");

  add(!env.SUPABASE_URL || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(env.SUPABASE_URL) || PLACEHOLDER.test(env.SUPABASE_URL),
    "SUPABASE_URL haqiqiy https://<loyiha>.supabase.co manzili emas");
  add(!env.SUPABASE_SERVICE_KEY || env.SUPABASE_SERVICE_KEY.length < 40 || env.SUPABASE_SERVICE_KEY.endsWith('...'),
    'SUPABASE_SERVICE_KEY berilmagan yoki namunaviy');
  const wh = webhookSecretProblem(env);
  add(!!wh, wh);
  for (const k of ['ADMIN_BOT_TOKEN', 'DRIVER_BOT_TOKEN']) {
    add(!/^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(env[k] || '') || (env[k] || '').includes('ABCdefGHI'), `${k} berilmagan yoki namunaviy`);
  }
  return { errors, warnings };
}

/**
 * Legacy Telegram login'da birinchi superadminni yaratish uchun ID (SEC-004/SEC-013).
 * Faqat haqiqiy ko'rinishdagi raqamli Telegram ID qaytariladi; bo'sh, raqam bo'lmagan yoki
 * .env.example dagi namunaviy qiymat (123456789) — null (bootstrap o'chiq).
 */
function superadminBootstrapId(env = process.env) {
  const id = String(env.SUPERADMIN_TELEGRAM_ID || '').trim();
  if (!/^[1-9]\d{4,14}$/.test(id) || id === '123456789') return null;
  return id;
}

/**
 * `npm start` (scripts/start.js) rejimini aniqlaydi (SEC-001).
 * Standart — production: demo (Telegram imzosi tekshirilmaydigan) rejim faqat aniq so'ralganda:
 * KARVANDOR_MODE=demo yoki `--demo` argumenti (`npm run demo`). Bo'sh qiymat = berilmagan.
 * @returns {{ mode?: 'demo'|'production', defaulted?: boolean, error?: string }}
 */
function resolveMode(env = process.env, argv = []) {
  const raw = String(env.KARVANDOR_MODE || '').trim().toLowerCase();
  const flagDemo = argv.includes('--demo');
  if (raw && !['demo', 'production'].includes(raw)) {
    return { error: `KARVANDOR_MODE faqat demo yoki production bo'lishi mumkin (hozir: ${raw})` };
  }
  if (flagDemo && raw === 'production') {
    return { error: '--demo va KARVANDOR_MODE=production bir-biriga zid. Bittasini tanlang.' };
  }
  if (flagDemo) return { mode: 'demo', defaulted: false };
  if (raw) return { mode: raw, defaulted: false };
  return { mode: 'production', defaulted: true };
}

/** Server ishga tushishidan oldin: xatolar bo'lsa to'xtatadi. */
function assertSafeEnv(env = process.env, log = console) {
  const { errors, warnings } = checkEnv(env);
  warnings.forEach((w) => log.warn(`⚠️  ${w}`));
  if (insecureDevAuthAllowed(env)) log.warn("⚠️  ALLOW_INSECURE_DEV_AUTH yoqilgan: Telegram imzosi tekshirilmaydi (faqat lokal demo)");
  if (errors.length) {
    const e = new Error(`Xavfsiz bo'lmagan sozlama:\n- ${errors.join('\n- ')}`);
    e.envErrors = errors;
    throw e;
  }
  return { errors, warnings };
}

module.exports = { webhookSecretProblem, superadminBootstrapId, resolveMode, isLocalEnv, isProduction, insecureDevAuthAllowed, demoToolsEnabled, checkEnv, assertSafeEnv };
