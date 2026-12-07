/**
 * Kompaniya doirasidagi oddiy CRUD router yaratuvchi.
 * Avvalgi 7 ta placeholder router (TABLE = '${route}') shu bilan almashtirildi.
 *
 * Har bir so'rov: JWT -> kompaniya filtri -> ruxsat etilgan maydonlar.
 */
const express  = require('express');
const supabase = require('../db/supabase');
const { requireAuth, requireRole } = require('../middleware/auth');
const { requireCompany, scoped, pick, isSuperadmin } = require('../lib/tenant');

function companyCrud({
  table,
  select = '*',
  fields = [],              // POST/PATCH da qabul qilinadigan maydonlar
  writeRoles = null,        // null => yozish yo'q (faqat o'qish)
  allowDelete = false,
  tenantColumn = 'company_id',
  orderBy = 'created_at',
}) {
  const router = express.Router();
  router.use(requireAuth, requireCompany);

  router.get('/', async (req, res, next) => {
    try {
      const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
      const { data, error } = await scoped(
        supabase.from(table).select(select).order(orderBy, { ascending: false }).limit(limit),
        req, tenantColumn,
      );
      if (error) throw error;
      res.json(data);
    } catch (err) { next(err); }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const { data, error } = await scoped(
        supabase.from(table).select(select).eq('id', req.params.id),
        req, tenantColumn,
      ).maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'Topilmadi' });
      res.json(data);
    } catch (err) { next(err); }
  });

  if (writeRoles) {
    router.post('/', requireRole(...writeRoles), async (req, res, next) => {
      try {
        const row = pick(req.body, fields);
        row[tenantColumn] = isSuperadmin(req) && req.body?.[tenantColumn]
          ? req.body[tenantColumn]
          : req.user.companyId;
        const { data, error } = await supabase.from(table).insert(row).select(select).single();
        if (error) throw error;
        res.status(201).json(data);
      } catch (err) { next(err); }
    });

    router.patch('/:id', requireRole(...writeRoles), async (req, res, next) => {
      try {
        const updates = pick(req.body, fields);
        if (!Object.keys(updates).length) return res.status(400).json({ error: "O'zgartiriladigan maydon yo'q" });
        const { data, error } = await scoped(
          supabase.from(table).update(updates).eq('id', req.params.id),
          req, tenantColumn,
        ).select(select).maybeSingle();
        if (error) throw error;
        if (!data) return res.status(404).json({ error: 'Topilmadi' });
        res.json(data);
      } catch (err) { next(err); }
    });

    if (allowDelete) {
      router.delete('/:id', requireRole(...writeRoles), async (req, res, next) => {
        try {
          const { data, error } = await scoped(
            supabase.from(table).delete().eq('id', req.params.id),
            req, tenantColumn,
          ).select('id').maybeSingle();
          if (error) throw error;
          if (!data) return res.status(404).json({ error: 'Topilmadi' });
          res.json({ success: true });
        } catch (err) { next(err); }
      });
    }
  }

  return router;
}

module.exports = companyCrud;
