/** Users API — kompaniya xodimlari (rolni faqat rahbar o'zgartiradi) */
const companyCrud = require('../companyCrud');

module.exports = companyCrud({
  table: 'users',
  select: 'id, telegram_id, telegram_username, full_name, phone, role, company_id, is_active, is_verified, created_at',
  fields: ['full_name', 'phone', 'is_active'],
  writeRoles: ['director', 'superadmin'],
});
