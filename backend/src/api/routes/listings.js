/** Freight listings API — kompaniyaning o'z e'lonlari (birja keyingi fazada) */
const companyCrud = require('../companyCrud');

module.exports = companyCrud({
  table: 'freight_listings',
  fields: ['from_city', 'to_city', 'cargo_name', 'cargo_weight', 'car_type_needed',
           'price', 'currency', 'contact_phone', 'contact_name', 'status'],
  writeRoles: ['dispatcher', 'director', 'logcompany', 'superadmin'],
  allowDelete: true,
});
