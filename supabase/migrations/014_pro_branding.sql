-- ═══════════════════════════════════════════════════════════════
-- 014: Admin paneli (Professional dizayn) uchun
--  * Korxona mijoz paneli sozlamasi: subdomen, brend rangi, kun/tun rejimi, modullar, PNG logotip, tayyorlik.
--  * core_me: korxona brendi (yuk beruvchi paneli shu rangda ochiladi).
--  * core_companies_admin: rahbar ismi, dispetcherlar soni, brend sozlamasi.
--  * core_admin_events: platformadagi so'nggi harakatlar (audit_logs) — umumiy ko'rinish uchun.
-- ═══════════════════════════════════════════════════════════════

ALTER TABLE companies ADD COLUMN IF NOT EXISTS subdomain TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS branding JSONB NOT NULL DEFAULT '{}';
CREATE UNIQUE INDEX IF NOT EXISTS uq_companies_subdomain ON companies (lower(subdomain)) WHERE subdomain IS NOT NULL;

-- Brend sozlamasi JSON ko'rinishida (logotipsiz yoki logotip bilan)
CREATE OR REPLACE FUNCTION core_branding_json(c companies, p_logo BOOLEAN DEFAULT TRUE) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'sub', c.subdomain,
    'brand', COALESCE(c.branding->>'brand', '#1F4E8C'),
    'mode', COALESCE(c.branding->>'mode', 'light'),
    'mods', COALESCE(c.branding->'mods', '[true,true,false,false]'::jsonb),
    'ready', COALESCE((c.branding->>'ready')::BOOLEAN, false),
    'logo', CASE WHEN p_logo THEN COALESCE(c.branding->>'logo', '') ELSE NULL END)
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION core_company_branding_save(p_ctx JSONB, p_id UUID, p_data JSONB) RETURNS JSONB AS $$
DECLARE
  c companies;
  v_sub TEXT := lower(trim(COALESCE(p_data->>'sub', '')));
  v_brand TEXT := trim(COALESCE(p_data->>'brand', ''));
  v_mode TEXT := COALESCE(NULLIF(p_data->>'mode', ''), 'light');
  v_mods JSONB := COALESCE(p_data->'mods', '[true,true,false,false]'::jsonb);
  v_logo TEXT := COALESCE(p_data->>'logo', '');
BEGIN
  PERFORM core_require(p_ctx, ARRAY['superadmin']);
  SELECT * INTO c FROM companies WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN PERFORM sd_err('SD404', 'Korxona topilmadi'); END IF;
  IF v_sub !~ '^[a-z0-9][a-z0-9-]{1,30}$' THEN
    PERFORM sd_err('SD400', 'Subdomen faqat lotin harflari, raqam va chiziqchadan iborat bo''lsin');
  END IF;
  IF EXISTS (SELECT 1 FROM companies WHERE lower(subdomain) = v_sub AND id <> p_id) THEN
    PERFORM sd_err('SD409', 'Bu subdomen band');
  END IF;
  IF v_brand !~ '^#[0-9A-Fa-f]{6}$' THEN PERFORM sd_err('SD400', 'Brend rangi #RRGGBB ko''rinishida bo''lsin'); END IF;
  IF v_mode NOT IN ('light', 'dark') THEN PERFORM sd_err('SD400', 'Rejim: light yoki dark'); END IF;
  IF jsonb_typeof(v_mods) <> 'array' OR jsonb_array_length(v_mods) <> 4
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_mods) e WHERE jsonb_typeof(e) <> 'boolean') THEN
    PERFORM sd_err('SD400', 'Modullar 4 ta true/false qiymat bo''lsin');
  END IF;
  -- Logotip: faqat PNG (data:image/png;base64,...), 1 MB gacha
  IF v_logo <> '' AND (v_logo !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' OR length(v_logo) > 1400000) THEN
    PERFORM sd_err('SD400', 'Logotip PNG formatda va 1 MB dan kichik bo''lsin');
  END IF;
  UPDATE companies SET subdomain = v_sub,
         branding = jsonb_build_object('brand', upper(v_brand), 'mode', v_mode, 'mods', v_mods, 'logo', v_logo, 'ready', true),
         updated_at = NOW()
   WHERE id = p_id RETURNING * INTO c;
  PERFORM write_audit(p_ctx || jsonb_build_object('company_id', p_id), 'core.company.branding', 'company', p_id,
                      jsonb_build_object('sub', v_sub, 'brand', upper(v_brand), 'mode', v_mode, 'mods', v_mods, 'logo', v_logo <> ''));
  RETURN jsonb_build_object('id', c.id, 'name', c.name, 'branding', core_branding_json(c));
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION core_companies_admin(p_ctx JSONB) RETURNS JSONB AS $$
BEGIN
  PERFORM core_require(p_ctx, ARRAY['superadmin']);
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'company_type', c.company_type, 'is_active', c.is_active, 'created_at', c.created_at,
      'users', (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id AND u.is_active),
      'dispatchers', (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id AND u.is_active AND u.role = 'dispatcher'),
      'director', (SELECT u.full_name FROM users u WHERE u.company_id = c.id AND u.role = 'director' AND u.is_active ORDER BY u.created_at LIMIT 1),
      'vehicles', (SELECT COUNT(*) FROM vehicles v WHERE v.company_id = c.id),
      'active_orders', (SELECT COUNT(*) FROM orders o WHERE o.company_id = c.id AND o.status IN ('pending','loading','on_road')),
      'branding', core_branding_json(c))
    ORDER BY c.name) FROM companies c), '[]');
END $$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION core_me(p_ctx JSONB) RETURNS JSONB AS $$
DECLARE u JSONB := core_user_json(sd_user(p_ctx));
BEGIN
  IF u IS NULL THEN PERFORM sd_err('SD404', 'Foydalanuvchi topilmadi'); END IF;
  RETURN u || jsonb_build_object('company', (SELECT jsonb_build_object('id', c.id, 'name', c.name, 'company_type', c.company_type,
                                                                     'branding', core_branding_json(c))
                                              FROM companies c WHERE c.id = (u->>'company_id')::UUID));
END $$ LANGUAGE plpgsql STABLE;

-- So'nggi harakatlar: vaqt, amal, korxona nomi va qisqa ma'lumot (shaxsiy ma'lumotlarsiz)
CREATE OR REPLACE FUNCTION core_admin_events(p_ctx JSONB, p_limit INT DEFAULT 12) RETURNS JSONB AS $$
BEGIN
  PERFORM core_require(p_ctx, ARRAY['superadmin']);
  RETURN COALESCE((SELECT jsonb_agg(e ORDER BY (e->>'at') DESC) FROM (
    SELECT jsonb_build_object('at', a.created_at, 'action', a.action, 'company', c.name,
             'ref', COALESCE(a.data->>'request_no', a.data->>'order_no', a.data->>'sub')) AS e
      FROM audit_logs a LEFT JOIN companies c ON c.id = a.company_id
     WHERE a.action LIKE 'core.%' OR a.action LIKE 'cargo.%'
     ORDER BY a.created_at DESC LIMIT LEAST(GREATEST(p_limit, 1), 50)) t), '[]');
END $$ LANGUAGE plpgsql STABLE;

DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname IN ('core_branding_json', 'core_company_branding_save', 'core_companies_admin', 'core_me', 'core_admin_events')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;
