-- ============================================================
-- KARVANDOR — Migration 002: Audit log (yadro)
-- Muhim harakatlar tarixi. Faqat qo'shiladi, o'zgartirilmaydi va o'chirilmaydi.
-- ============================================================

CREATE TABLE IF NOT EXISTS audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  company_id  UUID REFERENCES companies(id) ON DELETE CASCADE,
  actor_id    UUID,                         -- users.id (tizim harakati bo'lsa NULL)
  actor_role  TEXT,
  action      TEXT NOT NULL,                -- masalan: 'sd.shipment.create'
  entity      TEXT NOT NULL,                -- masalan: 'sd_shipment'
  entity_id   UUID,
  data        JSONB NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_company_created ON audit_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_entity          ON audit_logs(entity, entity_id);

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_all" ON audit_logs FOR ALL USING (auth.role() = 'service_role');

-- Append-only: tarixni o'zgartirish yoki o'chirish taqiqlanadi
CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION '% jadvali faqat qo''shish uchun (append-only)', TG_TABLE_NAME
    USING ERRCODE = 'SD409';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_append_only
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Audit yozish uchun yagona funksiya.
-- p_ctx: {"company_id": "...", "user_id": "...", "role": "..."} (backend JWT'dan to'ldiradi)
CREATE OR REPLACE FUNCTION write_audit(
  p_ctx JSONB, p_action TEXT, p_entity TEXT, p_entity_id UUID, p_data JSONB DEFAULT '{}'
) RETURNS VOID AS $$
BEGIN
  INSERT INTO audit_logs(company_id, actor_id, actor_role, action, entity, entity_id, data)
  VALUES (
    NULLIF(p_ctx->>'company_id', '')::UUID,
    NULLIF(p_ctx->>'user_id', '')::UUID,
    p_ctx->>'role',
    p_action, p_entity, p_entity_id, COALESCE(p_data, '{}')
  );
END;
$$ LANGUAGE plpgsql;

REVOKE ALL ON FUNCTION write_audit(JSONB, TEXT, TEXT, UUID, JSONB) FROM PUBLIC;
