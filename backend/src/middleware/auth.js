/**
 * Auth Middleware
 *
 * Telegram Mini App ochilganda initData yuboradi.
 * Biz shu initData ni tekshirib JWT token beramiz.
 * Keyingi requestlarda JWT token ishlatiladi.
 */
const crypto = require('crypto');
const { insecureDevAuthAllowed, superadminBootstrapId } = require('../lib/env');
const jwt    = require('jsonwebtoken');
const supabase = require('../db/supabase');

/**
 * Telegram WebApp initData ni tekshirish
 * Docs: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
function verifyTelegramInitData(initData, botToken) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  params.delete('hash');

  // Parametrlarni alifbo tartibida saralash
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  // HMAC-SHA256 hisoblash
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  if (!hash || hash.length !== computedHash.length) return false;
  return crypto.timingSafeEqual(Buffer.from(computedHash), Buffer.from(hash));
}

/**
 * POST /api/auth/telegram
 * Body: { initData, botType: 'admin'|'driver'|'cargo' }
 * Response: { token, user }
 */
async function telegramAuth(req, res) {
  try {
    const { initData, botType } = req.body;

    if (!initData || !botType) {
      return res.status(400).json({ error: 'initData va botType kerak' });
    }

    // Bot tokenini tanlash
    const botTokenMap = {
      admin:  process.env.ADMIN_BOT_TOKEN,
      driver: process.env.DRIVER_BOT_TOKEN,
      cargo:  process.env.CARGO_BOT_TOKEN,
    };
    const botToken = botTokenMap[botType];
    if (!botToken) return res.status(400).json({ error: 'Noto\'g\'ri botType' });

    // Imzo har doim tekshiriladi. Faqat lokal demoda: ALLOW_INSECURE_DEV_AUTH=true VA
    // NODE_ENV aniq development/test bo'lsa o'tkazib yuboriladi (src/lib/env.js).
    const skipCheck = insecureDevAuthAllowed();
    if (skipCheck) {
      console.log('⚠️  Dev mode: Telegram imzo tekshiruvi o\'tkazib yuborildi (ALLOW_INSECURE_DEV_AUTH)');
    } else {
      const isValid = verifyTelegramInitData(initData, botToken);
      if (!isValid) return res.status(401).json({ error: 'initData noto\'g\'ri' });
      // Eski (ushlab qolingan) initData bilan qayta kirishning oldini olish
      const authDate = Number(new URLSearchParams(initData).get('auth_date'));
      const maxAge = Number(process.env.TELEGRAM_AUTH_MAX_AGE_SEC) || 24 * 3600;
      if (!authDate || Date.now() / 1000 - authDate > maxAge) {
        return res.status(401).json({ error: 'initData eskirgan, Mini App\'ni qayta oching' });
      }
    }

    // initData dan user ma'lumotlarini olish
    const params = new URLSearchParams(initData);
    const telegramUser = JSON.parse(params.get('user') || '{}');

    if (!telegramUser.id) {
      return res.status(400).json({ error: 'Telegram user topilmadi' });
    }

    // Bazadan userni topish. Noma'lum foydalanuvchi AVTOMATIK YARATILMAYDI (TASK-018, SEC-004):
    // xodimni rahbar qo'shadi (/api/v1/core/staff), haydovchini o'z kompaniyasi (D-003).
    let { data: user, error } = await supabase
      .from('users')
      .select('*, companies(*)')
      .eq('telegram_id', telegramUser.id)
      .single();

    if (error && error.code !== 'PGRST116') {
      throw error;
    }

    if (!user) {
      // Yagona istisno — birinchi superadminni yaratish (bootstrap). Faqat:
      //  * Telegram imzosi HAQIQATAN tekshirilgan bo'lsa (demo/insecure rejimda emas),
      //  * SUPERADMIN_TELEGRAM_ID haqiqiy raqamli ID bo'lsa (namunaviy 123456789 emas),
      //  * va shu ID ga to'liq teng bo'lsa. Kompaniyasiz superadmin yaratiladi.
      const bootstrapId = superadminBootstrapId();
      if (!skipCheck && bootstrapId && String(telegramUser.id) === bootstrapId) {
        const { data: newUser, error: createError } = await supabase
          .from('users')
          .insert({
            telegram_id: telegramUser.id,
            telegram_username: telegramUser.username,
            full_name: `${telegramUser.first_name || ''} ${telegramUser.last_name || ''}`.trim(),
            role: 'superadmin',
          })
          .select('*, companies(*)')
          .single();
        if (createError) throw createError;
        user = newUser;
      } else {
        return res.status(403).json({
          code: 'NOT_REGISTERED',
          error: "Siz tizimda ro'yxatdan o'tmagansiz. Kompaniyangiz rahbari sizni xodim sifatida qo'shishi kerak.",
        });
      }
    }

    // Faolsizlantirilgan xodim legacy yo'l orqali ham kira olmaydi
    if (user.is_active === false) {
      return res.status(403).json({ code: 'INACTIVE', error: 'Hisobingiz faolsizlantirilgan' });
    }

    // JWT token yaratish (24 soat amal qiladi)
    const token = jwt.sign(
      {
        userId: user.id,
        telegramId: telegramUser.id,
        role: user.role,
        companyId: user.company_id,
      },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({ token, user });

  } catch (err) {
    console.error('Auth error:', err);
    res.status(500).json({ error: 'Server xatoligi' });
  }
}

/**
 * JWT token tekshiruvchi middleware
 * Route'larni himoyalash uchun ishlatiladi
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token kerak' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = payload; // keyingi middleware/route uchun
    next();
  } catch {
    return res.status(401).json({ error: 'Token noto\'g\'ri yoki muddati o\'tgan' });
  }
}

/**
 * Rol tekshiruvchi middleware factory
 * requireRole('director', 'superadmin') — faqat director va superadmin
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ error: 'Ruxsat yo\'q' });
    }
    next();
  };
}

/**
 * Kompaniya tekshiruvchi middleware
 * Foydalanuvchi faqat o'z kompaniyasini ko'ra oladi
 */
function sameCompany(req, res, next) {
  const { companyId } = req.params;
  if (req.user.role === 'superadmin') return next(); // superadmin hammani ko'radi
  if (req.user.companyId !== companyId) {
    return res.status(403).json({ error: 'Bu kompaniyaga ruxsatingiz yo\'q' });
  }
  next();
}

module.exports = { telegramAuth, requireAuth, requireRole, sameCompany, verifyTelegramInitData };
