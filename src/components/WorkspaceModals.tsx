import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Code2,
  Globe,
  Mail,
  Monitor,
  Moon,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import type { Agent, WorkspaceState } from '../types';
import { AgentAvatar } from './AgentAvatar';

export function CreateGroupModal({
  open,
  agents,
  onClose,
  onCreate,
}: {
  open: boolean;
  agents: Agent[];
  onClose: () => void;
  onCreate: (name: string, description: string, agentIds: string[]) => void;
}) {
  const [step, setStep] = useState<'template' | 'form'>('template');
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) {
      setStep('template');
      setName('');
      setSelected([]);
      setQuery('');
    }
  }, [open]);

  if (!open) return null;

  const templates: { title: string; desc: string; pick: number }[] = [
    { title: 'Custom group chat', desc: 'Start a blank group and invite the agents you need.', pick: 0 },
    { title: 'Alibaba.com Business Operations', desc: 'Explore business opportunities, analyze store performance, and improve product promotion and strategy.', pick: 3 },
    { title: 'Product Sourcing and Listing', desc: 'Get end-to-end product sourcing, supplier selection, and listing optimization support.', pick: 3 },
    { title: '1688 Store Operations', desc: 'Analyze store performance, improve product listings, and handle buyer inquiries and after-sales follow-ups.', pick: 3 },
    { title: 'Lead Qualification and Customer Development', desc: 'Identify and qualify high-intent buyers, design outreach plans, and develop customer relationships.', pick: 3 },
    { title: 'Shopify Store Operations', desc: 'From setting up your store to optimizing marketing, this group helps you manage your store end to end.', pick: 3 },
    { title: 'Inquiry Replies and Follow-up', desc: 'Identify buyer needs, draft product and pricing replies, and manage inquiry follow-up.', pick: 3 },
    { title: 'Amazon Product Analysis', desc: 'Analyze competitors, demand trends, and listing performance to optimize your Amazon business.', pick: 3 },
    { title: 'B2B Export Website Design and Optimization', desc: 'Plan and optimize your B2B export website for better presentation and inquiry conversion.', pick: 3 },
    { title: 'Alibaba.com Ad Performance and Optimization', desc: 'Analyze ad performance, diagnose underperforming campaigns, and improve ROI.', pick: 3 },
  ];

  const startTemplate = (t: { title: string; pick: number }) => {
    setName(t.title === 'Custom group chat' ? '' : t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40));
    setSelected(t.pick > 0 ? agents.slice(0, t.pick).map((a) => a.id) : []);
    setStep('form');
  };

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 10 ? prev : [...prev, id]));
  };

  const filtered = agents.filter((a) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return a.name.toLowerCase().includes(q) || (a.category || '').toLowerCase().includes(q);
  });

  if (step === 'template') {
    return (
      <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
        <div className="w-full max-w-[760px] max-h-[86vh] overflow-y-auto rounded-2xl bg-[#18181B] border border-[#2E2E35] p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-[17px] font-semibold text-white">Select a group template</h2>
              <p className="mt-1 text-[12.5px] text-[#8E8E98]">
                Before the task, please select your agent group. We have also prepared some group templates for you.
              </p>
            </div>
            <button type="button" onClick={onClose} className="text-[#71717A] hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {templates.map((t) => (
              <div
                key={t.title}
                className="rounded-2xl border border-[#2A2A31] bg-[#141417] p-4 flex flex-col gap-2"
              >
                <div className="flex items-center gap-1.5">
                  {t.pick > 0 ? (
                    agents.slice(0, 3).map((a) => <AgentAvatar key={a.id} agent={a} size="sm" />)
                  ) : (
                    <span className="w-7 h-7 rounded-full border border-dashed border-[#3F3F46] flex items-center justify-center text-[#8E8E98]">+</span>
                  )}
                </div>
                <h3 className="text-[13px] font-semibold text-white leading-snug">{t.title}</h3>
                <p className="text-[11.5px] text-[#8E8E98] leading-relaxed flex-1">{t.desc}</p>
                <button
                  type="button"
                  onClick={() => startTemplate(t)}
                  className="mt-1 h-8 rounded-full bg-[#123024] hover:bg-[#174034] text-[#34D399] text-[12px] font-medium"
                >
                  Start group task
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-[720px] rounded-2xl bg-[#18181B] border border-[#2E2E35]">
        <div className="flex items-start justify-between gap-4 px-6 pt-5">
          <div>
            <button
              type="button"
              onClick={() => setStep('template')}
              className="text-[12px] text-[#8E8E98] hover:text-white"
            >
              ← Back
            </button>
            <h2 className="mt-2 text-[17px] font-semibold text-white">Create group</h2>
            <p className="mt-1 text-[12.5px] text-[#8E8E98]">
              Set a group name and add at least one agent. After creation, use @ to talk to any member directly.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-[#71717A] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || selected.length === 0) return;
            onCreate(name.trim(), '', selected);
            onClose();
          }}
        >
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 px-6">
            <div className="rounded-xl border border-[#2A2A31] bg-[#141417] p-3">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search"
                className="w-full h-9 px-3 rounded-lg bg-[#1D1D21] border border-[#2D2D34] text-[12.5px] text-white placeholder:text-[#71717A] focus:outline-none"
              />
              <p className="mt-3 text-[10.5px] tracking-[0.12em] text-[#71717A]">
                ALL AGENTS ({agents.length})
              </p>
              <div className="mt-2 max-h-[260px] overflow-y-auto space-y-1 pr-1">
                {filtered.map((a) => {
                  const isOn = selected.includes(a.id);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => toggle(a.id)}
                      className={`w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-left transition-colors ${
                        isOn ? 'bg-[#1B2A22]' : 'hover:bg-[#1D1D21]'
                      }`}
                    >
                      <AgentAvatar agent={a} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-medium text-white truncate">{a.name}</p>
                        <p className="text-[11px] text-[#8E8E98] truncate">{a.category}</p>
                      </div>
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          isOn ? 'bg-[#00A66C] border-[#00A66C]' : 'border-[#3F3F46]'
                        }`}
                      >
                        {isOn && <Check className="w-3 h-3 text-white" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[#2A2A31] bg-[#141417] p-3">
              <p className="text-[10.5px] tracking-[0.12em] text-[#71717A]">
                SELECTED MEMBERS ({selected.length}/10)
              </p>
              {selected.length === 0 ? (
                <p className="mt-4 text-[12.5px] text-[#8E8E98]">Add at least one agent above.</p>
              ) : (
                <div className="mt-2 max-h-[260px] overflow-y-auto space-y-1 pr-1">
                  {agents
                    .filter((a) => selected.includes(a.id))
                    .map((a) => (
                      <div key={a.id} className="flex items-center gap-2.5 px-2 py-2 rounded-lg bg-[#1D1D21]">
                        <AgentAvatar agent={a} size="sm" />
                        <span className="text-[12.5px] text-white truncate flex-1">{a.name}</span>
                        <button
                          type="button"
                          onClick={() => toggle(a.id)}
                          aria-label={`Remove ${a.name}`}
                          className="text-[#71717A] hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          <div className="px-6 pb-5 pt-4">
            <label className="block text-[11px] text-[#A1A1AA] mb-1.5">
              Group name <span className="text-[#F87171]">*</span>
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. growth-group"
              className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#00A66C]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-full bg-[#25252B] text-[#E4E4E7] text-[13px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!name.trim() || selected.length === 0}
                className="h-9 px-5 rounded-full bg-[#00A66C] hover:bg-[#059669] disabled:opacity-50 text-white text-[13px] font-semibold"
              >
                Create group
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CustomizeSidebarModal({
  open,
  pinned,
  onToggle,
  onReorder,
  onRestore,
  onClose,
}: {
  open: boolean;
  pinned: Array<'design' | 'sourcing' | 'knowledge' | 'channels' | 'trade-tools' | 'tutorials' | 'agenthub' | 'docs'>;
  onToggle: (id: 'design' | 'sourcing' | 'knowledge' | 'channels' | 'trade-tools' | 'tutorials' | 'agenthub') => void;
  onReorder?: (order: Array<'design' | 'sourcing' | 'knowledge' | 'channels' | 'trade-tools' | 'tutorials' | 'agenthub' | 'docs'>) => void;
  onRestore?: () => void;
  onClose: () => void;
}) {
  type Id = 'design' | 'sourcing' | 'knowledge' | 'channels' | 'trade-tools' | 'tutorials' | 'agenthub';
  const [dragId, setDragId] = useState<Id | null>(null);

  if (!open) return null;

  const groups: Array<{ label?: string; items: Array<{ id: Id; label: string }> }> = [
    {
      items: [
        { id: 'trade-tools', label: 'Trade Tools' },
        { id: 'design', label: 'Design' },
        { id: 'sourcing', label: 'Sourcing' },
      ],
    },
    {
      label: 'More',
      items: [
        { id: 'knowledge', label: 'Knowledge Base' },
        { id: 'channels', label: 'Channels' },
        { id: 'tutorials', label: 'Tutorials' },
        { id: 'agenthub', label: 'Agent Hub' },
      ],
    },
  ];

  const move = (id: Id, targetId: Id) => {
    const next = [...pinned];
    const from = next.indexOf(id);
    const to = next.indexOf(targetId as never);
    if (from < 0 || to < 0) return;
    next.splice(from, 1);
    next.splice(to, 0, id);
    onReorder?.(next);
  };

  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div
        className="absolute left-[248px] top-[64px] w-[232px] rounded-2xl bg-[#1C1C1F] border border-[#2E2E35] shadow-2xl p-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="px-1.5 pb-1.5 text-[11px] text-[#7A7A85]">Drag the handles to move items</p>

        {groups.map((group, gi) => (
          <div key={gi} className="space-y-1">
            {group.label && (
              <p className="px-1.5 pt-2 pb-1 text-[11px] text-[#7A7A85]">{group.label}</p>
            )}
            {group.items.map((item) => {
              const on = pinned.includes(item.id);
              return (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDragId(item.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragId && dragId !== item.id) move(dragId, item.id);
                    setDragId(null);
                  }}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                    on ? 'bg-[#232327] border-[#2E2E35]' : 'bg-[#151517] border-[#232329] opacity-70'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-sm border border-[#4B4B55] shrink-0" />
                  <span className="flex-1 min-w-0 text-[12.5px] text-[#D4D4D8] truncate">
                    {item.label}
                  </span>
                  <button
                    type="button"
                    aria-label={`Toggle ${item.label}`}
                    onClick={() => onToggle(item.id)}
                    className={`w-7 h-4 rounded-full p-0.5 transition-colors shrink-0 ${
                      on ? 'bg-[#00A66C]' : 'bg-[#34343C]'
                    }`}
                  >
                    <span
                      className={`block w-3 h-3 rounded-full bg-white transition-transform ${
                        on ? 'translate-x-3' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <span
                    aria-hidden="true"
                    className="text-[#5B5B66] text-[11px] leading-none cursor-grab select-none shrink-0"
                  >
                    ⋮⋮
                  </span>
                </div>
              );
            })}
          </div>
        ))}

        <div className="mt-2 pt-2 border-t border-[#26262C]">
          <button
            type="button"
            onClick={() => {
              onRestore?.();
              onClose();
            }}
            className="w-full text-left px-2 py-2 text-[12px] text-[#A1A1AA] hover:text-white rounded-lg hover:bg-[#232327]"
          >
            Restore default layout
          </button>
        </div>
      </div>
    </div>
  );
}

export function DesktopModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-[480px] rounded-2xl bg-[#18181B] border border-[#2E2E35] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Monitor className="w-5 h-5 text-[#34D399]" />
            <h2 className="text-[17px] font-semibold text-white">Accio Work Desktop & Self-Host</h2>
          </div>
          <button type="button" onClick={onClose} className="text-[#71717A] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-[13.5px] text-[#B4B4BE] leading-relaxed">
          Run this workspace locally via Docker or deploy to Cloudflare Pages / Google Cloud Run using the included repository templates:
        </p>
        <div className="rounded-xl bg-[#111113] border border-[#26262C] p-3.5 font-mono text-[12px] text-[#D4D4D8] space-y-1.5">
          <div>docker build -t fsmarketing-app .</div>
          <div>docker run -p 3000:3000 -e GEMINI_API_KEY=... fsmarketing-app</div>
        </div>
        <div className="rounded-xl bg-[#111113] border border-[#26262C] p-3.5 text-[12px] space-y-1.5">
          <div className="flex justify-between gap-2">
            <span className="text-[#8E8E98]">Root</span>
            <span className="font-mono text-[#E4E4E7]">fsmarketing.pro</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#8E8E98]">Web App</span>
            <span className="font-mono text-[#34D399]">app.fsmarketing.pro</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#8E8E98]">API Origin</span>
            <span className="font-mono text-[#E4E4E7]">api.fsmarketing.pro</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#8E8E98]">MCP Endpoint</span>
            <span className="font-mono text-[#60A5FA]">mcp.fsmarketing.pro/mcp</span>
          </div>
        </div>
        <ul className="space-y-1.5 text-[12.5px] text-[#9CA3AF]">
          <li className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
            <span>Dockerfile + .github/workflows/deploy.yml included</span>
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
            <span>wrangler.toml + wrangler.worker.toml ready for Cloudflare</span>
          </li>
        </ul>
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-5 rounded-full bg-[#00A66C] hover:bg-[#059669] text-white text-[13px] font-semibold"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

export function AccountModal({
  tab,
  profile,
  theme,
  onToggleTheme,
  onOpenAuthModal,
  onUpdateProfile,
  onResetWorkspace,
  onClose,
}: {
  tab: 'plan' | 'settings' | 'about' | 'help' | 'tutorials' | 'preferences' | null;
  profile: WorkspaceState['profile'];
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenAuthModal: () => void;
  onUpdateProfile: (patch: Partial<WorkspaceState['profile']>) => void;
  onResetWorkspace: () => void;
  onClose: () => void;
}) {
  const [blueprint, setBlueprint] = useState<Record<string, unknown> | null>(null);
  const [nameDraft, setNameDraft] = useState(profile.name);

  useEffect(() => {
    setNameDraft(profile.name);
  }, [profile.name]);

  useEffect(() => {
    if (tab === 'about') {
      fetch('/api/rea/blueprint')
        .then((r) => r.json())
        .then(setBlueprint)
        .catch(() => setBlueprint(null));
    }
  }, [tab]);

  if (!tab) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-[540px] max-h-[84vh] flex flex-col rounded-2xl bg-white dark:bg-[#18181B] border border-[#E5E7EB] dark:border-[#2E2E35] overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-[#EEEEEE] dark:border-[#27272E] flex items-center justify-between">
          <h2 className="text-[17px] font-semibold text-[#111827] dark:text-white capitalize">
            {tab === 'about' ? 'About Accio Work & REA Blueprint' : tab === 'plan' ? 'Workspace Plan' : tab}
          </h2>
          <button type="button" onClick={onClose} className="text-[#71717A] hover:text-[#111827] dark:hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-[13.5px] text-[#3F3F46] dark:text-[#B4B4BE]">
          {tab === 'plan' && (
            <>
              <div className="rounded-xl bg-[#141417] border border-[#27272E] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-white font-semibold">{profile.plan} Workspace</span>
                  <span className="text-[#34D399] font-mono tabular-nums">
                    {profile.creditsUsed} / {profile.creditsLimit} runs
                  </span>
                </div>
                <p className="text-[12.5px] text-[#8E8E98]">
                  Live AI agent runs are powered directly through the configured server backend. Deploy on Cloudflare free tier or Cloud Run.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#141417] border border-[#27272E] p-4 space-y-1.5">
                  <h3 className="text-white font-semibold">Free</h3>
                  <p className="text-[12px] text-[#8E8E98]">Local & self-hosted workspace with unlimited agents, skills, and KB notes.</p>
                </div>
                <div className="rounded-xl bg-[#15241E] border border-[#23543E] p-4 space-y-1.5">
                  <h3 className="text-[#34D399] font-semibold">Pro Stack</h3>
                  <p className="text-[12px] text-[#A7F3D0]">Adds Clerk multi-tenant auth, Sentry alerts, Linear sync, and Cloud Run scaling.</p>
                </div>
              </div>
            </>
          )}

          {(tab === 'settings' || tab === 'preferences') && (
            <div className="space-y-4">
              {/* Appearance theme toggle */}
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F4F4F4] dark:bg-[#141417] border border-[#E5E7EB] dark:border-[#27272E] px-4 py-3">
                <div>
                  <p className="text-[#111827] dark:text-white font-medium">Appearance</p>
                  <p className="text-[12px] text-[#52525B] dark:text-[#8E8E98]">
                    Switch between Accio Work Light (#FFFFFF / #F4F4F4) and Dark Obsidian.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="h-9 px-3.5 rounded-full bg-white dark:bg-[#222228] border border-[#E5E7EB] dark:border-[#34343D] text-[12.5px] font-medium text-[#111827] dark:text-white inline-flex items-center gap-1.5 shrink-0 hover:border-[#1EAD6F]"
                >
                  {theme === 'dark' ? (
                    <>
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                      <span>Light</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-3.5 h-3.5 text-[#1EAD6F]" />
                      <span>Dark</span>
                    </>
                  )}
                </button>
              </div>

              <div>
                <label className="block text-[12px] text-[#52525B] dark:text-[#8E8E98] mb-1">Workspace name</label>
                <div className="flex gap-2">
                  <input
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="flex-1 h-10 px-3 rounded-xl bg-[#F9FAFB] dark:bg-[#111113] border border-[#E5E7EB] dark:border-[#2D2D34] text-[#111827] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateProfile({ name: nameDraft.trim() || profile.name })}
                    className="h-10 px-4 rounded-xl bg-[#00A66C] hover:bg-[#059669] text-white font-semibold"
                  >
                    Save
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-[#EEEEEE] dark:border-[#26262C] flex items-center justify-between gap-3">
                <div>
                  <p className="text-[#111827] dark:text-white font-medium">Account & SSO session</p>
                  <p className="text-[12px] text-[#52525B] dark:text-[#8E8E98]">
                    Signed in as {profile.email}. Switch or sign in with Phone, Email, WeChat, or SSO.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="h-9 px-3.5 rounded-full bg-black dark:bg-white text-white dark:text-[#0E0E0F] text-[12.5px] font-semibold shrink-0"
                >
                  Sign in / Register
                </button>
              </div>

              <div className="pt-3 border-t border-[#EEEEEE] dark:border-[#26262C] flex items-center justify-between">
                <div>
                  <p className="text-[#111827] dark:text-white font-medium">Reset demo workspace</p>
                  <p className="text-[12px] text-[#52525B] dark:text-[#8E8E98]">Restore default agents, plugins, skills, and sample tasks.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onResetWorkspace();
                    onClose();
                  }}
                  className="h-9 px-3.5 rounded-full bg-[#FEF2F2] dark:bg-[#2A191B] border border-[#FECACA] dark:border-[#5B262B] text-[#DC2626] dark:text-[#FCA5A5] text-[12.5px]"
                >
                  Reset
                </button>
              </div>
            </div>
          )}

          {tab === 'about' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-white font-medium">
                <Code2 className="w-4 h-4 text-[#34D399]" />
                <span>Architecture Manifest (morluto/rea-style evidence JSON)</span>
              </div>
              <pre className="rounded-xl bg-[#101012] border border-[#26262C] p-3.5 overflow-x-auto text-[11.5px] font-mono text-[#D4D4D8] max-h-[300px]">
                {blueprint ? JSON.stringify(blueprint, null, 2) : 'Loading manifest...'}
              </pre>
            </div>
          )}

          {tab === 'tutorials' && (
            <div className="space-y-2.5">
              <div className="rounded-xl bg-[#141417] border border-[#27272E] p-3.5">
                <p className="text-white font-medium">1. Switch & customize specialist agents</p>
                <p className="text-[12.5px] text-[#8E8E98] mt-0.5">Use the quick-switcher strip on New task or create custom agents inside the Agents marketplace.</p>
              </div>
              <div className="rounded-xl bg-[#141417] border border-[#27272E] p-3.5">
                <p className="text-white font-medium">2. Attach plugins, skills & KB docs via +</p>
                <p className="text-[12.5px] text-[#8E8E98] mt-0.5">Open the cascading + menu in the composer to toggle tools, inject skills, or upload product images.</p>
              </div>
              <div className="rounded-xl bg-[#141417] border border-[#27272E] p-3.5">
                <p className="text-white font-medium">3. Save deliverables to Task Outputs & KB</p>
                <p className="text-[12.5px] text-[#8E8E98] mt-0.5">Promote generated scripts and supplier reports into your Knowledge Base for every future run.</p>
              </div>
            </div>
          )}

          {tab === 'help' && (
            <div className="space-y-2">
              <p>
                Full architecture and free-tier deployment guides for GitHub, Docker Hub, Cloudflare, Cloud Run, Clerk, Linear, Sentry, Notion, and GitBook are saved in{' '}
                <span className="font-mono text-white">docs/architecture.md</span>.
              </p>
              <p className="text-[#8E8E98]">
                If an AI task reports a missing API key, attach your key inside your host environment or AI Studio <strong className="text-white">Settings &gt; Secrets</strong> panel.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AuthModal({
  open,
  profile,
  onAuthenticate,
  onClose,
}: {
  open: boolean;
  profile: WorkspaceState['profile'];
  onAuthenticate: (patch: Partial<WorkspaceState['profile']>, methodLabel: string) => void;
  onClose: () => void;
}) {
  const [method, setMethod] = useState<'phone' | 'email' | 'wechat'>('phone');
  const [countryCode, setCountryCode] = useState('+63');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [email, setEmail] = useState(profile.email || '');
  const [displayName, setDisplayName] = useState(profile.name || '');
  const [agreed, setAgreed] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  const requireTerms = () => {
    if (!agreed) {
      setNotice('Please agree to the Terms of Service and Privacy Policy first.');
      return false;
    }
    return true;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireTerms()) return;
    if (method === 'phone') {
      if (!phone.trim()) {
        setNotice('Enter a mobile number to continue.');
        return;
      }
      onAuthenticate(
        {
          name: displayName.trim() || `${countryCode} ${phone.trim()}`,
          email: profile.email,
        },
        'Phone'
      );
      return;
    }
    if (method === 'email') {
      const cleaned = email.trim();
      if (!cleaned.includes('@')) {
        setNotice('Enter a valid email address.');
        return;
      }
      const derivedName = displayName.trim() || cleaned.split('@')[0];
      onAuthenticate({ name: derivedName, email: cleaned }, 'Email');
    }
  };

  const handleSso = (provider: 'Alibaba' | '1688' | 'Google') => {
    if (!requireTerms()) return;
    onAuthenticate(
      {
        name: displayName.trim() || profile.name,
        email:
          email.trim() && email.includes('@')
            ? email.trim()
            : `${provider.toLowerCase()}-user@fsmarketing.pro`,
      },
      provider
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="relative w-full max-w-[780px] rounded-[24px] bg-white dark:bg-[#18181B] border border-[#EEEEEE] dark:border-[#2E2E35] shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-[0.95fr_1.05fr]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute right-4 top-4 z-10 w-8 h-8 rounded-full bg-[#F4F4F4] dark:bg-[#24242A] hover:bg-[#E5E7EB] dark:hover:bg-[#32323A] text-[#52525B] dark:text-[#A1A1AA] flex items-center justify-center transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Left brand showcase panel */}
        <div className="hidden md:flex flex-col justify-between p-7 bg-gradient-to-br from-[#EAF8F2] via-[#F4FAF6] to-[#FFFFFF] dark:from-[#12241C] dark:via-[#141A18] dark:to-[#18181B] border-r border-[#E5E7EB] dark:border-[#27272E]">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[rgb(193,225,146)] flex items-center justify-center shadow-sm">
                <svg viewBox="0 0 36 36" className="w-6 h-6" fill="none">
                  <rect x="6" y="7" width="24" height="22" rx="4" fill="#18181B" />
                  <path d="M18 12L24.5 24H21.2L19.9 21.3H16.1L14.8 24H11.5L18 12Z" fill="#FAFAFA" />
                  <path d="M16.9 19H19.1L18 16.5L16.9 19Z" fill="#18181B" />
                </svg>
              </div>
              <div>
                <p className="text-[16px] font-bold tracking-tight text-[#111827] dark:text-white leading-none">
                  Accio Work
                </p>
                <p className="text-[11px] font-medium text-[#158052] dark:text-[#34D399] mt-0.5">
                  FS Marketing Edition
                </p>
              </div>
            </div>

            <div className="pt-3 space-y-2">
              <h2 className="text-[22px] font-semibold leading-snug text-[#111827] dark:text-white">
                Your autonomous AI business team.
              </h2>
              <p className="text-[13px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                Sign in to unlock daily workspace runs across Sourcing, Design, Trade Calculators, Plugins, and MCP automation.
              </p>
            </div>

            <ul className="space-y-2.5 pt-2 text-[12.5px] text-[#27272A] dark:text-[#D4D4D8]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1EAD6F] shrink-0" />
                <span>Specialist agents & multi-agent group pods</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1EAD6F] shrink-0" />
                <span>15 cloned AccioWork trade & sourcing skills</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1EAD6F] shrink-0" />
                <span>Live MCP JSON-RPC & Cloudflare Pages ready</span>
              </li>
            </ul>
          </div>

          <div className="pt-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/80 dark:bg-[#1E2B25] border border-[#D4EADF] dark:border-[#294A3B] text-[11.5px] font-mono text-[#158052] dark:text-[#34D399]">
              <Globe className="w-3.5 h-3.5" />
              <span>app.fsmarketing.pro</span>
            </div>
          </div>
        </div>

        {/* Right sign-in / register panel */}
        <div className="p-7 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="pr-8">
              <h3 className="text-[20px] font-semibold text-[#111827] dark:text-white">
                Sign in / Register
              </h3>
              <p className="text-[12.5px] text-[#52525B] dark:text-[#8E8E98] mt-1">
                Sign in to claim free daily workspace runs
              </p>
            </div>

            {/* Method Tabs: Phone | Email | WeChat */}
            <div className="grid grid-cols-3 p-1 rounded-full bg-[#F4F4F4] dark:bg-[#222227] border border-[#EEEEEE] dark:border-[#2E2E35]">
              {(
                [
                  { id: 'phone', label: 'Phone', icon: Smartphone },
                  { id: 'email', label: 'Email', icon: Mail },
                  { id: 'wechat', label: 'WeChat', icon: QrCode },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMethod(id);
                    setNotice(null);
                  }}
                  className={`h-8 rounded-full text-[12.5px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    method === id
                      ? 'bg-white dark:bg-[#32323A] text-[#111827] dark:text-white shadow-xs'
                      : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111827] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {method === 'phone' && (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="flex gap-2">
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    aria-label="Country code"
                    className="h-10 px-2.5 rounded-xl bg-[#F9FAFB] dark:bg-[#111113] border border-[#E5E7EB] dark:border-[#2D2D34] text-[13px] text-[#111827] dark:text-white shrink-0"
                  >
                    <option value="+63">+63</option>
                    <option value="+1">+1</option>
                    <option value="+86">+86</option>
                    <option value="+44">+44</option>
                    <option value="+65">+65</option>
                  </select>
                  <input
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setNotice(null);
                    }}
                    placeholder="Mobile number"
                    className="flex-1 h-10 px-3 rounded-xl bg-[#F9FAFB] dark:bg-[#111113] border border-[#E5E7EB] dark:border-[#2D2D34] text-[13.5px] text-[#111827] dark:text-white focus:outline-none focus:border-[#1EAD6F]"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="Verification code"
                    className="flex-1 h-10 px-3 rounded-xl bg-[#F9FAFB] dark:bg-[#111113] border border-[#E5E7EB] dark:border-[#2D2D34] text-[13.5px] text-[#111827] dark:text-white focus:outline-none focus:border-[#1EAD6F]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setNotice(
                        'SMS OTP activates when CLERK_PUBLISHABLE_KEY is configured in production. Click Continue below to update your local session.'
                      )
                    }
                    className="h-10 px-3.5 rounded-xl bg-[#F4F4F4] dark:bg-[#222228] border border-[#E5E7EB] dark:border-[#34343D] text-[12.5px] font-medium text-[#111827] dark:text-white hover:border-[#1EAD6F] whitespace-nowrap"
                  >
                    Send code
                  </button>
                </div>
                <button
                  type="submit"
                  className="w-full h-10 rounded-full bg-black dark:bg-white hover:opacity-90 text-white dark:text-[#0E0E0F] text-[13.5px] font-semibold transition-opacity"
                >
                  Continue
                </button>
              </form>
            )}

            {method === 'email' && (
              <form onSubmit={handleSubmit} className="space-y-3">
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Display name (optional)"
                  className="w-full h-10 px-3 rounded-xl bg-[#F9FAFB] dark:bg-[#111113] border border-[#E5E7EB] dark:border-[#2D2D34] text-[13.5px] text-[#111827] dark:text-white focus:outline-none focus:border-[#1EAD6F]"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setNotice(null);
                  }}
                  placeholder="you@fsmarketing.pro"
                  className="w-full h-10 px-3 rounded-xl bg-[#F9FAFB] dark:bg-[#111113] border border-[#E5E7EB] dark:border-[#2D2D34] text-[13.5px] text-[#111827] dark:text-white focus:outline-none focus:border-[#1EAD6F]"
                />
                <button
                  type="submit"
                  className="w-full h-10 rounded-full bg-black dark:bg-white hover:opacity-90 text-white dark:text-[#0E0E0F] text-[13.5px] font-semibold transition-opacity"
                >
                  Sign in / Register
                </button>
              </form>
            )}

            {method === 'wechat' && (
              <div className="rounded-2xl bg-[#F4F4F4] dark:bg-[#121215] border border-[#E5E7EB] dark:border-[#27272E] p-5 flex flex-col items-center text-center gap-2.5">
                <div className="w-28 h-28 rounded-xl bg-white dark:bg-[#1C1C21] border border-[#E5E7EB] dark:border-[#30303A] flex items-center justify-center">
                  <QrCode className="w-16 h-16 text-[#1EAD6F]" />
                </div>
                <p className="text-[12.5px] font-medium text-[#111827] dark:text-white">
                  Scan with WeChat to link workspace
                </p>
                <p className="text-[11.5px] text-[#52525B] dark:text-[#8E8E98] max-w-[260px]">
                  Live WeChat QR OAuth binds automatically when production OAuth / Clerk credentials are set.
                </p>
              </div>
            )}

            {notice && (
              <div className="rounded-xl bg-[#FEF3C7] dark:bg-[#292214] border border-[#FDE68A] dark:border-[#52431E] px-3 py-2 text-[12px] text-[#92400E] dark:text-[#FCD34D]">
                {notice}
              </div>
            )}

            {/* SSO Divider */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center gap-2.5 text-[11.5px] text-[#71717A]">
                <span className="flex-1 h-px bg-[#EEEEEE] dark:bg-[#27272E]" />
                <span>Or continue with</span>
                <span className="flex-1 h-px bg-[#EEEEEE] dark:bg-[#27272E]" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { name: 'Alibaba', dot: '#EA580C' },
                    { name: '1688', dot: '#F97316' },
                    { name: 'Google', dot: '#2563EB' },
                  ] as const
                ).map((sso) => (
                  <button
                    key={sso.name}
                    type="button"
                    onClick={() => handleSso(sso.name)}
                    className="h-9 rounded-full bg-[#F4F4F4] dark:bg-[#222227] border border-[#E5E7EB] dark:border-[#303038] hover:border-[#1EAD6F] text-[12.5px] font-medium text-[#111827] dark:text-white flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: sso.dot }}
                    />
                    <span>{sso.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Terms & honest local-session disclosure */}
          <div className="space-y-2 pt-2 border-t border-[#EEEEEE] dark:border-[#26262C]">
            <label className="flex items-start gap-2 text-[11.5px] text-[#52525B] dark:text-[#8E8E98] cursor-pointer">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => {
                  setAgreed(e.target.checked);
                  setNotice(null);
                }}
                className="mt-0.5 accent-[#1EAD6F]"
              />
              <span>
                I agree to the <span className="underline">Terms of Service</span> and{' '}
                <span className="underline">Privacy Policy</span>.
              </span>
            </label>
            <div className="flex items-start gap-1.5 text-[11px] text-[#71717A] leading-snug">
              <ShieldCheck className="w-3.5 h-3.5 text-[#1EAD6F] shrink-0 mt-0.5" />
              <span>
                Local session mode updates your workspace profile now. Live OAuth / Clerk SSO activates when{' '}
                <code className="font-mono text-[10.5px]">CLERK_PUBLISHABLE_KEY</code> is configured.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
