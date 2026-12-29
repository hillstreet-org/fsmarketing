import { useMemo, useState } from 'react';
import {
  BarChart3,
  Bot,
  Code2,
  Feather,
  Search,
  ShoppingBag,
  Sparkles,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { Agent, PluginItem, SkillItem } from '../types';

type Step = 'start' | 'identity' | 'plugins' | 'skills';

interface Template {
  id: string;
  name: string;
  blurb: string;
  icon: typeof Bot;
  role: string;
  category: Agent['category'];
  prompt: string;
}

const TEMPLATES: Template[] = [
  {
    id: 'blank',
    name: 'Blank Agent',
    blurb: 'Build a custom agent from scratch.',
    icon: Bot,
    role: 'Custom agent',
    category: 'Custom',
    prompt: 'You are a helpful custom agent working inside FS Marketing.',
  },
  {
    id: 'daily',
    name: 'Daily Assistant',
    blurb: 'Your everyday AI assistant for daily tasks.',
    icon: Feather,
    role: 'Daily assistant',
    category: 'Custom',
    prompt: 'You are a daily assistant that plans, drafts and tracks everyday work.',
  },
  {
    id: 'coder',
    name: 'Coder',
    blurb: 'A coding-focused agent for software development.',
    icon: Code2,
    role: 'Software engineer',
    category: 'Custom',
    prompt:
      'You are a code-focused agent for software development: writing, debugging, refactoring and reviewing code.',
  },
  {
    id: 'ecom',
    name: 'E-commerce Expert',
    blurb: 'Product research, listings and store operations.',
    icon: ShoppingBag,
    role: 'E-commerce operator',
    category: 'E-Commerce',
    prompt: 'You are an e-commerce expert covering product research, listings and store operations.',
  },
  {
    id: 'finance',
    name: 'Financial Expert',
    blurb: 'Financial analysis and reporting.',
    icon: BarChart3,
    role: 'Financial analyst',
    category: 'Research',
    prompt: 'You are a financial analyst producing margin, cash-flow and reporting analysis.',
  },
  {
    id: 'pm',
    name: 'Product Manager',
    blurb: 'Roadmaps, requirements and prioritisation.',
    icon: Sparkles,
    role: 'Product manager',
    category: 'Research',
    prompt: 'You are a product manager writing roadmaps, requirements and prioritisation notes.',
  },
];

const AVATARS = ['A', 'S', 'M', 'K', 'R'];
const MODELS = ['Auto', 'Standard', 'Professional', 'Ultimate'];

export function CreateAgentWizard({
  open,
  plugins,
  skills,
  onClose,
  onCreate,
}: {
  open: boolean;
  plugins: PluginItem[];
  skills: SkillItem[];
  onClose: () => void;
  onCreate: (agent: Omit<Agent, 'id' | 'verified' | 'installed' | 'featured'>) => void;
}) {
  const [step, setStep] = useState<Step>('start');
  const [template, setTemplate] = useState<Template>(TEMPLATES[0]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [avatar, setAvatar] = useState('A');
  const [model, setModel] = useState('Auto');
  const [kbEnabled, setKbEnabled] = useState(true);
  const [pluginIds, setPluginIds] = useState<string[]>(['sourcing-toolkit', 'documents']);
  const [skillIds, setSkillIds] = useState<string[]>([]);
  const [query, setQuery] = useState('');

  const visiblePlugins = useMemo(() => plugins.slice(0, 8), [plugins]);
  const visibleSkills = useMemo(() => {
    const q = query.toLowerCase().trim();
    const list = q
      ? skills.filter((s) => s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q))
      : skills;
    return list.slice(0, 8);
  }, [skills, query]);

  if (!open) return null;

  const reset = () => {
    setStep('start');
    setTemplate(TEMPLATES[0]);
    setName('');
    setDescription('');
    setAvatar('A');
    setModel('Auto');
    setKbEnabled(true);
    setPluginIds(['sourcing-toolkit', 'documents']);
    setSkillIds([]);
    setQuery('');
  };

  const close = () => {
    reset();
    onClose();
  };

  const finish = () => {
    const agentName = name.trim() || template.name;
    onCreate({
      name: agentName,
      handle: `@${agentName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      role: template.role,
      description: description.trim() || template.blurb,
      category: template.category,
      badge: 'New',
      accentColor: '#10B981',
      avatarType: 'initials',
      systemPrompt: template.prompt,
      defaultPlugins: pluginIds,
    });
    close();
  };

  const stepTitle: Record<Step, string> = {
    start: 'Choose a Starting Point',
    identity: 'Identity & Model',
    plugins: 'Plugins',
    skills: 'Skills',
  };

  const stepIndex: Record<Step, number> = { start: 1, identity: 2, plugins: 3, skills: 4 };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-[620px] rounded-2xl bg-[#18181B] border border-[#2E2E35] shadow-2xl">
        <div className="flex items-start justify-between px-5 pt-4 pb-3">
          <div>
            <p className="text-[11.5px] text-[#71717A]">
              Create Agent · Step {stepIndex[step]} of 4
            </p>
            <h2 className="text-[17px] font-semibold text-white mt-0.5">{stepTitle[step]}</h2>
          </div>
          <button type="button" onClick={close} className="text-[#71717A] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pb-4 max-h-[70vh] overflow-y-auto">
          {step === 'start' && (
            <>
              <p className="text-[12.5px] text-[#8E8E98] mb-3">
                Select a template to get started quickly, or build your agent from scratch.
              </p>
              <div className="grid grid-cols-3 gap-3">
                {TEMPLATES.map((t) => {
                  const Icon = t.icon;
                  const active = template.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTemplate(t)}
                      className={`text-left rounded-xl border px-3.5 py-3 transition-colors ${
                        active
                          ? 'border-[#10B981] bg-[#12211C]'
                          : 'border-[#26262C] bg-[#151517] hover:border-[#3A3A44]'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-[#A1A1AA]" />
                      <p className="mt-2 text-[13px] font-semibold text-white">{t.name}</p>
                      <p className="text-[11.5px] text-[#8E8E98] leading-snug mt-0.5">{t.blurb}</p>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 'identity' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[12px] text-[#A1A1AA] mb-1">
                  Name <span className="text-[#EF4444]">*</span>
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Agent name"
                  className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="block text-[12px] text-[#A1A1AA] mb-1">
                  Description <span className="text-[#EF4444]">*</span>
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What should this agent handle?"
                  className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="block text-[12px] text-[#A1A1AA] mb-2">Avatar</label>
                <div className="flex items-center gap-2">
                  {AVATARS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setAvatar(a)}
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-[12.5px] font-semibold border ${
                        avatar === a
                          ? 'bg-[#10B981] text-white border-[#10B981]'
                          : 'bg-[#22222A] text-[#D4D4D8] border-[#2E2E35]'
                      }`}
                    >
                      {a}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="ml-1 inline-flex items-center gap-1.5 text-[12px] text-[#A1A1AA] hover:text-white"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload custom image
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[12px] text-[#A1A1AA] mb-1">Model</label>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#10B981]"
                >
                  {MODELS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {step === 'plugins' && (
            <div className="space-y-3">
              <p className="text-[12.5px] text-[#8E8E98]">
                Link your plugins to this Agent. The Agent uses these shared Plugin tools across all its
                conversations.
              </p>
              <div className="flex items-center justify-between rounded-xl border border-[#232329] bg-[#151517] px-3.5 py-3">
                <div>
                  <p className="text-[13px] font-medium text-white">Knowledge Base Search</p>
                  <p className="text-[11.5px] text-[#8E8E98]">
                    Search your workspace knowledge base when answering.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setKbEnabled((v) => !v)}
                  aria-label="Toggle Knowledge Base Search"
                  className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                    kbEnabled ? 'bg-[#10B981]' : 'bg-[#34343B]'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                      kbEnabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-2">
                {visiblePlugins.map((p) => {
                  const on = pluginIds.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      className="flex items-center gap-3 rounded-xl border border-[#232329] bg-[#151517] px-3.5 py-2.5"
                    >
                      <div
                        className="w-7 h-7 rounded-md flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                        style={{ backgroundColor: p.iconBg }}
                      >
                        {p.iconLabel}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-medium text-white truncate">{p.name}</p>
                        <p className="text-[11px] text-[#8E8E98] truncate">{p.description}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Toggle ${p.name}`}
                        onClick={() =>
                          setPluginIds((prev) =>
                            prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                          )
                        }
                        className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                          on ? 'bg-[#10B981]' : 'bg-[#34343B]'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                            on ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 'skills' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search skills"
                  className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#111113] border border-[#2D2D34] text-[13px] text-white focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <div className="space-y-2">
                {visibleSkills.map((s) => {
                  const on = skillIds.includes(s.id);
                  return (
                    <div
                      key={s.id}
                      className="flex items-center gap-3 rounded-xl border border-[#232329] bg-[#151517] px-3.5 py-2.5"
                    >
                      <User className="w-4 h-4 text-[#71717A] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-medium text-white truncate">{s.name}</p>
                        <p className="text-[11px] text-[#8E8E98] truncate">{s.description}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Toggle ${s.name}`}
                        onClick={() =>
                          setSkillIds((prev) =>
                            prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                          )
                        }
                        className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                          on ? 'bg-[#10B981]' : 'bg-[#34343B]'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                            on ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-[#232329]">
          {step === 'start' ? (
            <span />
          ) : (
            <button
              type="button"
              onClick={() =>
                setStep(
                  step === 'identity' ? 'start' : step === 'plugins' ? 'identity' : 'plugins'
                )
              }
              className="text-[13px] text-[#A1A1AA] hover:text-white"
            >
              Back
            </button>
          )}
          {step === 'start' && (
            <button
              type="button"
              onClick={() => setStep('identity')}
              className="h-9 px-5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white text-[13px] font-semibold"
            >
              Next: Identity →
            </button>
          )}
          {step === 'identity' && (
            <button
              type="button"
              disabled={!name.trim()}
              onClick={() => setStep('plugins')}
              className="h-9 px-5 rounded-full bg-[#10B981] hover:bg-[#059669] disabled:opacity-40 text-white text-[13px] font-semibold"
            >
              Next: Plugins →
            </button>
          )}
          {step === 'plugins' && (
            <button
              type="button"
              onClick={() => setStep('skills')}
              className="h-9 px-5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white text-[13px] font-semibold"
            >
              Next: Skills →
            </button>
          )}
          {step === 'skills' && (
            <button
              type="button"
              onClick={finish}
              className="h-9 px-5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white text-[13px] font-semibold"
            >
              Create agent
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
