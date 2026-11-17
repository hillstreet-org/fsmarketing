-- Open Affiliate / InsForge initial schema. Additive; project-owned public schema only.
-- The existing product catalog is left unchanged; new application tables use oa_ prefixes.
-- All app tables are private to the server-side project administrator until user auth
-- and corresponding owner-specific RLS policies have been implemented and tested.
CREATE TABLE IF NOT EXISTS public.jobs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL,
  created INTEGER NOT NULL,
  error TEXT,
  outputs TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS public.studio_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS public.api_tokens (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  token_digest TEXT NOT NULL,
  scopes TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE TABLE IF NOT EXISTS public.mcp_integrations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unverified',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS public.oa_products (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  canonical_url TEXT,
  description TEXT,
  currency TEXT,
  price NUMERIC(12,2),
  verified_claims JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.oa_assets (
  id TEXT PRIMARY KEY,
  product_id TEXT REFERENCES public.oa_products(id) ON DELETE SET NULL,
  storage_key TEXT NOT NULL UNIQUE,
  media_type TEXT NOT NULL,
  rights_source TEXT NOT NULL,
  license_notes TEXT,
  checksum_sha256 TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.oa_video_projects (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  product_id TEXT REFERENCES public.oa_products(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  state TEXT NOT NULL DEFAULT 'draft',
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.oa_render_outputs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES public.oa_video_projects(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  object_key TEXT,
  sha256 TEXT,
  width INTEGER,
  height INTEGER,
  duration_seconds NUMERIC(9,2),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(project_id, version)
);
CREATE TABLE IF NOT EXISTS public.oa_approval_events (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES public.oa_video_projects(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL,
  decision TEXT NOT NULL CHECK(decision IN ('approved','rejected','changes_requested')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.oa_publication_jobs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES public.oa_video_projects(id),
  destination TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'awaiting_approval',
  platform_post_id TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ,
  error_message TEXT
);
CREATE INDEX IF NOT EXISTS oa_api_tokens_expiry ON public.api_tokens(expires_at);
CREATE INDEX IF NOT EXISTS oa_products_owner ON public.oa_products(owner_id);
CREATE INDEX IF NOT EXISTS oa_assets_product ON public.oa_assets(product_id);
CREATE INDEX IF NOT EXISTS oa_video_projects_owner ON public.oa_video_projects(owner_id);
CREATE INDEX IF NOT EXISTS oa_video_projects_product ON public.oa_video_projects(product_id);
CREATE INDEX IF NOT EXISTS oa_render_outputs_project ON public.oa_render_outputs(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS oa_publication_jobs_status ON public.oa_publication_jobs(status);

ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.studio_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcp_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oa_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oa_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oa_video_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oa_render_outputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oa_approval_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oa_publication_jobs ENABLE ROW LEVEL SECURITY;
-- No client role can read or write private application data by default.
REVOKE ALL ON TABLE
  public.jobs, public.studio_settings, public.api_tokens,
  public.mcp_integrations, public.oa_products, public.oa_assets,
  public.oa_video_projects, public.oa_render_outputs,
  public.oa_approval_events, public.oa_publication_jobs
FROM PUBLIC, anon, authenticated;
