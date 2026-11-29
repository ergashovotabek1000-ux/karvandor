/**
 * Supabase client — backend uchun SERVICE_KEY ishlatadi
 * Bu fayl faqat backend ichida ishlatiladi, frontendga chiqmaydi!
 */
const { createClient } = require('@supabase/supabase-js');

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) {
  throw new Error('SUPABASE_URL va SUPABASE_SERVICE_KEY .env faylida bo\'lishi kerak!');
}

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY,
  {
    auth: { persistSession: false },
  }
);

module.exports = supabase;
