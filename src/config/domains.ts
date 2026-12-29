/**
 * FSMarketing Domain & Cloudflare Configuration (v1.0.0)
 * Canonical hostname & resource registry for FSMarketing only.
 */
export const SITE_CONFIG = {
  standard: 'fsmarketing-standard',
  standardVersion: '1.0.0',
  brandName: 'FS Marketing',
  projectSlug: 'fsmarketing',
  domain: 'fsmarketing.pro',
  organization: 'hillstreet-org',
  cloudflareProject: 'fsmarketing-app',
  githubRepo: 'https://github.com/hillstreet-org/fsmarketing',

  // Standard hostnames (no redundant /api prefix on api.fsmarketing.pro)
  rootDomain: 'https://fsmarketing.pro',
  wwwUrl: 'https://www.fsmarketing.pro',
  appUrl: import.meta.env.VITE_APP_URL || 'https://app.fsmarketing.pro',
  adminUrl: 'https://admin.fsmarketing.pro',
  apiUrl: import.meta.env.VITE_API_URL || 'https://api.fsmarketing.pro',
  apiBaseUrl: `${import.meta.env.VITE_API_URL || 'https://api.fsmarketing.pro'}/v1`,
  apiHealthUrl: `${import.meta.env.VITE_API_URL || 'https://api.fsmarketing.pro'}/health`,
  apiDocsUrl: `${import.meta.env.VITE_API_URL || 'https://api.fsmarketing.pro'}/docs`,
  apiOpenApiUrl: `${import.meta.env.VITE_API_URL || 'https://api.fsmarketing.pro'}/openapi.json`,
  mcpUrl: import.meta.env.VITE_MCP_URL || 'https://mcp.fsmarketing.pro/mcp',
  mcpHealthUrl: 'https://mcp.fsmarketing.pro/health',
  hooksUrl: import.meta.env.VITE_HOOKS_URL || 'https://hooks.fsmarketing.pro',
  hooksInboundUrl: `${import.meta.env.VITE_HOOKS_URL || 'https://hooks.fsmarketing.pro'}/v1/inbound`,
  docsUrl: 'https://docs.fsmarketing.pro',
  statusUrl: 'https://status.fsmarketing.pro',
  cdnUrl: 'https://cdn.fsmarketing.pro',
  authUrl: 'https://auth.fsmarketing.pro',
  oauthUrl: 'https://oauth.fsmarketing.pro',

  // HillStreet lowercase kebab-case resource naming convention
  resources: {
    webWorker: 'fsmarketing-web',
    apiWorker: 'fsmarketing-api',
    mcpWorker: 'fsmarketing-mcp',
    hooksWorker: 'fsmarketing-hooks',
    gatewayWorker: 'fsmarketing-gateway',
    pagesProject: 'fsmarketing-app',
    database: 'fsmarketing-db',
    mediaBucket: 'fsmarketing-media',
    queue: 'fsmarketing-jobs',
    workflow: 'fsmarketing-video-workflow',
    backup: 'fsmarketing-master-backups-os',
  },

  // Reference links
  agentHubUrl: 'https://agenthub.accio-ai.com',

  // Reference links
  officialTutorialsUrl: 'https://www.accio.com/work/tutorial',
  officialYouTubeUrl: 'https://www.youtube.com/@Accio_official',
  officialSkillsDocUrl: 'https://www.accio.com/work/doc?slug=help-skills',
} as const;
