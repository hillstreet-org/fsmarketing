CREATE INDEX IF NOT EXISTS idx_products_org_created
  ON products (organization_id, created_at DESC, id DESC);
