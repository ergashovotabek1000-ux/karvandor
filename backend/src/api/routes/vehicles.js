/** Vehicles API — kompaniya transportlari */
const companyCrud = require('../companyCrud');

module.exports = companyCrud({
  table: 'vehicles',
  fields: ['plate_number', 'type', 'model', 'year', 'capacity_tons', 'status', 'driver_id', 'photo_url'],
  writeRoles: ['dispatcher', 'director', 'logcompany', 'superadmin'],
  allowDelete: true,
});
