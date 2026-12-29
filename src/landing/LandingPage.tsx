const APP_URL = 'https://app.fsmarketing.pro';

const CAPABILITIES = [
  {
    title: 'Sourcing studio',
    body: 'Compare factories side by side, score suppliers on MOQ, lead time and certification, and draft the RFQ.',
    tag: 'Sourcing',
  },
  {
    title: 'Design expert',
    body: 'Turn a product brief into concepts, storyboards and multilingual UGC scripts without leaving the workspace.',
    tag: 'Creative',
  },
  {
    title: 'Trade tools',
    body: 'CBM, container load, landed cost and margin calculators for freight and pricing decisions.',
    tag: 'Operations',
  },
  {
    title: 'Plugins & skills',
    body: 'Install capabilities per workspace, then let each agent call only the tools it actually needs.',
    tag: 'Extensibility',
  },
  {
    title: 'Channels',
    body: 'Telegram, Discord, DingTalk, WeChat and webhook bots routed to the right agent.',
    tag: 'Messaging',
  },
  {
    title: 'Agent Hub',
    body: 'The full AccioWork catalogue mirrored in-app: 790 capabilities across 319 agents and 471 skills.',
    tag: 'Marketplace',
  },
];

const STEPS = [
  { n: '01', title: 'Sign in', body: 'One Clerk account across the platform, API and MCP gateway.' },
  { n: '02', title: 'Pick an agent', body: 'Choose a specialist or spin up a group room for multi-agent work.' },
  { n: '03', title: 'Run the task', body: 'Attach files, link a store, and let the agent execute end to end.' },
];

const SURFACES = [
  { host: 'app.fsmarketing.pro', label: 'Platform workspace' },
  { host: 'api.fsmarketing.pro', label: 'REST API v1' },
  { host: 'mcp.fsmarketing.pro', label: 'MCP gateway' },
  { host: 'docs.fsmarketing.pro', label: 'Documentation' },
  { host: 'status.fsmarketing.pro', label: 'Service status' },
  { host: 'admin.fsmarketing.pro', label: 'Operations console' },
  { host: 'auth.fsmarketing.pro', label: 'Sign-in' },
  { host: 'cdn.fsmarketing.pro', label: 'Public media CDN' },
];

function Mark() {
  return (
    <div className="w-9 h-9 rounded-xl bg-[rgb(193,225,146)] flex items-center justify-center shadow-sm">
      <svg viewBox="0 0 36 36" className="w-6 h-6" fill="none" aria-hidden="true">
        <rect x="6" y="7" width="24" height="22" rx="4" fill="#18181B" />
        <path d="M18 12L24.5 24H21.2L19.9 21.3H16.1L14.8 24H11.5L18 12Z" fill="#FAFAFA" />
        <path d="M16.9 19H19.1L18 16.5L16.9 19Z" fill="#18181B" />
      </svg>
    </div>
  );
}

export function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-[#111827] dark:bg-[#0B0C0E] dark:text-[#F4F4F5] antialiased">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-[#EEEEEE]/80 dark:border-[#1C1C22]/80 bg-white/85 dark:bg-[#0B0C0E]/85 backdrop-blur">
        <div className="mx-auto max-w-[1120px] px-5 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-2.5">
            <Mark />
            <span className="text-[16px] font-semibold tracking-tight">FS Marketing</span>
          </a>
          <nav className="hidden md:flex items-center gap-6 text-[13.5px] text-[#52525B] dark:text-[#A1A1AA]">
            <a href="#capabilities" className="hover:text-[#111827] dark:hover:text-white">Capabilities</a>
            <a href="#workflow" className="hover:text-[#111827] dark:hover:text-white">How it works</a>
            <a href="#platform" className="hover:text-[#111827] dark:hover:text-white">Platform</a>
            <a href="https://docs.fsmarketing.pro" className="hover:text-[#111827] dark:hover:text-white">Docs</a>
          </nav>
          <div className="flex items-center gap-2">
            <a
              href={APP_URL}
              className="h-9 px-3.5 rounded-full text-[13px] text-[#27272A] dark:text-[#E4E4E7] border border-[#E5E7EB] dark:border-[#2F2F36] hover:border-[#1EAD6F]/60 inline-flex items-center"
            >
              Sign in
            </a>
            <a
              href={APP_URL}
              className="h-9 px-4 rounded-full text-[13px] font-medium bg-[#1EAD6F] hover:bg-[#199A62] text-white inline-flex items-center"
            >
              Open app
            </a>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(60%_60%_at_50%_0%,rgba(30,173,111,0.14),transparent_70%)] dark:bg-[radial-gradient(60%_60%_at_50%_0%,rgba(30,173,111,0.18),transparent_70%)]" />
        <div className="mx-auto max-w-[1120px] px-5 lg:px-8 pt-20 pb-16 lg:pt-28 lg:pb-24 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] dark:border-[#2F2F36] bg-white/80 dark:bg-[#15161A] px-3 py-1 text-[12px] text-[#52525B] dark:text-[#A1A1AA]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1EAD6F]" />
            Accio Work workspace · global trade edition
          </span>
          <h1 className="mt-6 text-[36px] sm:text-[52px] lg:text-[60px] leading-[1.05] font-semibold tracking-tight">
            The AI agent team that
            <br className="hidden sm:block" /> runs your business.
          </h1>
          <p className="mx-auto mt-5 max-w-[640px] text-[15.5px] leading-7 text-[#52525B] dark:text-[#A1A1AA]">
            Sourcing, design, trade calculators, channels and a 790-capability marketplace — one workspace,
            one sign-in, built for teams that ship product across borders.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href={APP_URL}
              className="h-12 px-6 rounded-full bg-[#1EAD6F] hover:bg-[#199A62] text-white text-[14.5px] font-medium inline-flex items-center gap-2"
            >
              Open the platform
              <span aria-hidden="true">→</span>
            </a>
            <a
              href="https://docs.fsmarketing.pro"
              className="h-12 px-6 rounded-full border border-[#E5E7EB] dark:border-[#2F2F36] text-[14.5px] inline-flex items-center gap-2 hover:border-[#1EAD6F]/60"
            >
              Read the docs
            </a>
          </div>
          <p className="mt-3 text-[12.5px] text-[#9CA3AF]">Sign-in is handled by Clerk — one account for the app, API and MCP.</p>

          <dl className="mx-auto mt-14 grid max-w-[720px] grid-cols-3 gap-3">
            {[
              ['790', 'capabilities'],
              ['319', 'agents'],
              ['471', 'skills'],
            ].map(([value, label]) => (
              <div
                key={label}
                className="rounded-2xl border border-[#E5E7EB] dark:border-[#22222A] bg-white/70 dark:bg-[#121317] px-4 py-5"
              >
                <dt className="text-[28px] font-semibold tracking-tight">{value}</dt>
                <dd className="mt-1 text-[12.5px] text-[#71717A] dark:text-[#8E8E98]">{label} in the Agent Hub mirror</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Capabilities */}
      <section id="capabilities" className="mx-auto max-w-[1120px] px-5 lg:px-8 py-16 lg:py-24">
        <div className="max-w-[640px]">
          <h2 className="text-[28px] sm:text-[34px] font-semibold tracking-tight">Everything the workspace runs on</h2>
          <p className="mt-3 text-[15px] leading-7 text-[#52525B] dark:text-[#A1A1AA]">
            Each module is a first-class view in the platform, backed by the same agent runtime and the same account.
          </p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((item) => (
            <article
              key={item.title}
              className="rounded-2xl border border-[#E5E7EB] dark:border-[#22222A] bg-white dark:bg-[#121317] p-5 hover:border-[#1EAD6F]/50 transition-colors"
            >
              <span className="text-[11.5px] uppercase tracking-[0.08em] text-[#1EAD6F]">{item.tag}</span>
              <h3 className="mt-2 text-[17px] font-semibold">{item.title}</h3>
              <p className="mt-2 text-[13.5px] leading-6 text-[#52525B] dark:text-[#A1A1AA]">{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="border-y border-[#EEEEEE] dark:border-[#1C1C22] bg-[#FAFAFA] dark:bg-[#0E0F12]">
        <div className="mx-auto max-w-[1120px] px-5 lg:px-8 py-16 lg:py-24">
          <h2 className="text-[28px] sm:text-[34px] font-semibold tracking-tight">From sign-in to shipped task</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map((step) => (
              <div key={step.n} className="flex gap-4">
                <span className="font-mono text-[13px] text-[#1EAD6F] pt-1">{step.n}</span>
                <div>
                  <h3 className="text-[17px] font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-6 text-[#52525B] dark:text-[#A1A1AA]">{step.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Platform surfaces */}
      <section id="platform" className="mx-auto max-w-[1120px] px-5 lg:px-8 py-16 lg:py-24">
        <div className="flex flex-col lg:flex-row gap-10">
          <div className="lg:w-[42%]">
            <h2 className="text-[28px] sm:text-[34px] font-semibold tracking-tight">One platform, one domain</h2>
            <p className="mt-3 text-[15px] leading-7 text-[#52525B] dark:text-[#A1A1AA]">
              The public site lives at <code className="font-mono text-[13.5px]">fsmarketing.pro</code>. The
              workspace and every service surface sit on their own hostnames, so the app stays the app and the
              site stays the site.
            </p>
          </div>
          <ul className="flex-1 grid sm:grid-cols-2 gap-2.5">
            {SURFACES.map((surface) => (
              <li key={surface.host}>
                <a
                  href={`https://${surface.host}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] dark:border-[#22222A] bg-white dark:bg-[#121317] px-4 py-3 hover:border-[#1EAD6F]/50"
                >
                  <span className="font-mono text-[12.5px]">{surface.host}</span>
                  <span className="text-[12px] text-[#71717A] dark:text-[#8E8E98] whitespace-nowrap">{surface.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-[1120px] px-5 lg:px-8 pb-20">
        <div className="rounded-3xl border border-[#E5E7EB] dark:border-[#22222A] bg-gradient-to-br from-[#F0F7F3] via-white to-[#F5F3FF] dark:from-[#12201A] dark:via-[#121317] dark:to-[#15151F] px-6 py-12 text-center">
          <h2 className="text-[26px] sm:text-[32px] font-semibold tracking-tight">Start with your first task</h2>
          <p className="mx-auto mt-3 max-w-[520px] text-[14.5px] leading-7 text-[#52525B] dark:text-[#A1A1AA]">
            Sign in with your Clerk account and the workspace opens with your agents, plugins and channels.
          </p>
          <a
            href={APP_URL}
            className="mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-[#111827] dark:bg-white text-white dark:text-[#111827] px-6 text-[14.5px] font-medium"
          >
            Open app.fsmarketing.pro
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#EEEEEE] dark:border-[#1C1C22]">
        <div className="mx-auto max-w-[1120px] px-5 lg:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[12.5px] text-[#71717A] dark:text-[#8E8E98]">
          <div className="flex items-center gap-2.5">
            <Mark />
            <span>FS Marketing · HillStreet standard domain architecture</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a href={APP_URL} className="hover:text-[#111827] dark:hover:text-white">Platform</a>
            <a href="https://docs.fsmarketing.pro" className="hover:text-[#111827] dark:hover:text-white">Docs</a>
            <a href="https://status.fsmarketing.pro" className="hover:text-[#111827] dark:hover:text-white">Status</a>
            <a href="https://api.fsmarketing.pro/docs" className="hover:text-[#111827] dark:hover:text-white">API</a>
            <a href="https://admin.fsmarketing.pro" className="hover:text-[#111827] dark:hover:text-white">Admin</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
