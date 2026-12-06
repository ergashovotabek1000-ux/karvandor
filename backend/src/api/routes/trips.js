/** Trips API — safarlar tarixi (faqat o'qish; yozish smart-match servisi orqali) */
const companyCrud = require('../companyCrud');

module.exports = companyCrud({ table: 'trips', orderBy: 'started_at' });
