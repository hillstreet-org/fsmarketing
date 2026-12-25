CREATE TABLE IF NOT EXISTS agent_tokens (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  label TEXT NOT NULL,
  token_digest TEXT NOT NULL UNIQUE,
  scopes_json TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_agent_tokens_org_created
  ON agent_tokens (organization_id, created_at DESC);

INSERT OR IGNORE INTO schema_migrations (version, applied_at)
VALUES ('0003_agent_tokens', unixepoch());
