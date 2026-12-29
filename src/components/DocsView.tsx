import { useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';

interface DocEntry {
  title: string;
  summary: string;
}

interface DocGroup {
  group: string;
  entries: DocEntry[];
}

const DOC_GROUPS: DocGroup[] = [
  {
    group: 'Introduction',
    entries: [{ title: 'What is Accio Work', summary: 'Product overview and feature highlights' }],
  },
  {
    group: 'Install & Updates',
    entries: [
      {
        title: 'Download, install and update',
        summary: 'Download, install, update, and extension setup guidance',
      },
    ],
  },
  {
    group: 'Login & Account',
    entries: [
      {
        title: 'Supported login methods',
        summary: 'Supported login methods and common account troubleshooting',
      },
    ],
  },
  {
    group: 'Credits & Limits',
    entries: [
      {
        title: 'Credit rules',
        summary: 'Credit rules, usage limits, reset timing, and cost controls',
      },
    ],
  },
  {
    group: 'Credit Refunds & Tips',
    entries: [
      {
        title: 'Refunds and usage tips',
        summary: 'Credit refund eligibility, review process, and usage optimization tips',
      },
    ],
  },
  {
    group: 'Billing & Subscription',
    entries: [
      { title: 'Plans and billing', summary: 'Subscription, billing, upgrades, and refunds' },
    ],
  },
  {
    group: 'Get Started',
    entries: [
      { title: 'Start a Task', summary: 'Run your first task and connect required work context' },
      { title: 'Agents', summary: 'Understand, configure, and launch agents' },
      { title: 'Plugins', summary: 'Install and use plugins for apps and business workflows' },
      { title: 'Skills', summary: 'Install, manage, and create reusable agent skills' },
      { title: 'Scheduled Tasks', summary: 'Create scheduled and recurring agent tasks' },
      { title: 'IM Channels', summary: 'Connect IM channels and receive task notifications' },
      { title: 'Experts overview', summary: 'Browse and use prebuilt experts for recurring work' },
      { title: 'Design', summary: 'Design, image and video generation in the workspace' },
    ],
  },
  {
    group: 'Use Cases',
    entries: [
      { title: 'General Automation', summary: 'Automate repetitive file, data, and reporting work' },
      {
        title: 'Automated Sourcing',
        summary: 'Automate sourcing, supplier comparison, and negotiation',
      },
      { title: 'Automated Marketing', summary: 'Automate content, SEO, ads, and marketing workflows' },
    ],
  },
  {
    group: 'More to Explore',
    entries: [
      {
        title: 'Accio Sourcing Toolkit',
        summary: 'Automate sourcing tasks with the official Alibaba.com toolkit',
      },
      {
        title: 'Permissions & Security',
        summary: 'Permission controls, security boundaries, and data handling',
      },
      {
        title: 'Agent Core Design',
        summary: 'Core agent design and runtime context model',
      },
      {
        title: 'Agent Self-Evolution',
        summary: 'How agents learn from memory and repeated workflows',
      },
      { title: 'Agent Memory', summary: 'How agent memory is stored, searched, and managed' },
    ],
  },
  {
    group: 'Customer Service',
    entries: [
      { title: 'Submit Feedback', summary: 'Report issues or suggest improvements' },
      { title: 'Release Notes', summary: 'See the latest product changelog' },
    ],
  },
];

export function DocsView() {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_GROUPS;
    return DOC_GROUPS.map((g) => ({
      group: g.group,
      entries: g.entries.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.summary.toLowerCase().includes(q) ||
          g.group.toLowerCase().includes(q),
      ),
    })).filter((g) => g.entries.length > 0);
  }, [query]);

  const total = DOC_GROUPS.reduce((n, g) => n + g.entries.length, 0);
  const shown = groups.reduce((n, g) => n + g.entries.length, 0);

  return (
    <div className="flex-1 h-full overflow-y-auto bg-white dark:bg-[#0E0E0F]">
      <div className="max-w-[880px] mx-auto px-8 py-10">
        <div className="flex items-center gap-2 text-[12.5px] text-[#71717A] mb-2">
          <BookOpen className="w-4 h-4" />
          <span>Help Center · Docs</span>
        </div>
        <h1 className="text-[28px] font-semibold tracking-tight text-[#111827] dark:text-white">
          Accio Work documentation
        </h1>
        <p className="mt-2 text-[14px] text-[#52525B] dark:text-[#A1A1AA]">
          Everything about the workspace, agents, skills and plugins, organised the way the help
          centre organises it.
        </p>

        <div className="mt-6 flex items-center gap-2 h-11 px-4 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2A31] bg-[#FAFAFA] dark:bg-[#16161A]">
          <Search className="w-4 h-4 text-[#71717A]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search documentation"
            className="flex-1 bg-transparent text-[14px] text-[#111827] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none"
          />
          <span className="text-[12px] text-[#71717A] tabular-nums">
            {shown} / {total}
          </span>
        </div>

        <div className="mt-8 space-y-8">
          {groups.map((g) => (
            <section key={g.group}>
              <h2 className="text-[11px] tracking-[0.12em] uppercase text-[#71717A] mb-2">
                {g.group}
              </h2>
              <div className="rounded-2xl border border-[#EEEEEE] dark:border-[#232329] overflow-hidden">
                {g.entries.map((e) => (
                  <article
                    key={e.title}
                    className="px-5 py-4 border-b last:border-b-0 border-[#F1F1F1] dark:border-[#1F1F25]"
                  >
                    <h3 className="text-[14.5px] font-medium text-[#111827] dark:text-white">
                      {e.title}
                    </h3>
                    <p className="mt-1 text-[13px] text-[#52525B] dark:text-[#A1A1AA]">{e.summary}</p>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
