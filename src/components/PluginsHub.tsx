import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bot,
  Check,
  ChevronDown,
  FolderOpen,
  LineChart,
  MoreHorizontal,
  Palette,
  Ship,
  ShoppingBag,
  Workflow,
  Zap,
  ExternalLink,
  FileText,
  Filter,
  MessageSquare,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Unplug,
  Upload,
  X,
} from 'lucide-react';
import type {
  ConnectorItem,
  PluginItem,
  PluginsSubTab,
  SkillItem,
} from '../types';

interface PluginsHubProps {
  subTab: PluginsSubTab;
  onChangeSubTab: (tab: PluginsSubTab) => void;
  plugins: PluginItem[];
  skills: SkillItem[];
  connectors: ConnectorItem[];
  onTogglePlugin: (id: string) => void;
  onAddPlugin: (plugin: Omit<PluginItem, 'id' | 'installed' | 'enabled'>) => void;
  onCompletePluginAuth: (id: string) => void;
  onChatWithPlugin: (plugin: PluginItem) => void;
  onToggleSkill: (id: string) => void;
  onAddSkill?: (skill: Omit<SkillItem, 'id' | 'enabled'>) => void;
  onDeleteSkill?: (id: string) => void;
  onUpdateConnector: (id: string, patch: Partial<ConnectorItem>) => void;
  onInstallPlugin?: (id: string) => void;
  onUpdateSkill?: (id: string) => void;
}

export function PluginsHub({
  subTab,
  onChangeSubTab,
  plugins,
  skills,
  connectors,
  onTogglePlugin,
  onAddPlugin,
  onCompletePluginAuth,
  onChatWithPlugin,
  onToggleSkill,
  onAddSkill,
  onDeleteSkill,
  onUpdateConnector,
  onInstallPlugin,
  onUpdateSkill,
}: PluginsHubProps) {
  const [pluginView, setPluginView] = useState<'my' | 'marketplace'>('marketplace');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [installing, setInstalling] = useState<PluginItem | null>(null);
  const [installStep, setInstallStep] = useState(0);

  type ComposioApp = { slug: string; name: string; description: string; logo: string; tools: number };
  const [composio, setComposio] = useState<{
    loading: boolean;
    items: ComposioApp[];
    total: number;
    connected: Record<string, string>;
    error: string;
  }>({ loading: false, items: [], total: 0, connected: {}, error: '' });
  const [composioLimit, setComposioLimit] = useState(48);
  const [connectingSlug, setConnectingSlug] = useState<string | null>(null);
  const [skillSelectMode, setSkillSelectMode] = useState(false);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [connectorCat, setConnectorCat] = useState<'All' | ConnectorItem['category']>('All');
  const [addPluginOpen, setAddPluginOpen] = useState(false);
  const [activeConnector, setActiveConnector] = useState<ConnectorItem | null>(null);
  const [accountDraft, setAccountDraft] = useState('');
  const [endpointDraft, setEndpointDraft] = useState('');

  // New plugin form state
  const [pName, setPName] = useState('');
  const [pAuthor, setPAuthor] = useState('@custom');
  const [pDesc, setPDesc] = useState('');
  const [pCat, setPCat] = useState('Productivity');

  // Install Local Skill modal state (per accio.com/work/doc?slug=help-skills)
  const [addSkillOpen, setAddSkillOpen] = useState(false);
  const [sName, setSName] = useState('');
  const [sDesc, setSDesc] = useState('');
  const [sCat, setSCat] = useState<SkillItem['category']>('Sourcing');
  const [sFileHint, setSFileHint] = useState('');
  const skillFileRef = useRef<HTMLInputElement>(null);

  const handleSkillFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text().catch(() => '');
    const nameMatch = text.match(/^name:\s*(.+)$/m);
    const descMatch = text.match(/^description:\s*(.+)$/m);
    setSName((prev) => prev || (nameMatch ? nameMatch[1].trim() : file.name.replace(/\.md$/i, '')));
    setSDesc((prev) => prev || (descMatch ? descMatch[1].trim() : text.slice(0, 140).replace(/\n+/g, ' ').trim()));
    setSFileHint(`Loaded ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`);
    if (skillFileRef.current) skillFileRef.current.value = '';
  };

  const handleCreateSkill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sName.trim() || !onAddSkill) return;
    onAddSkill({
      name: sName.trim(),
      description: sDesc.trim() || 'Custom local SKILL.md instruction package.',
      category: sCat,
    });
    setSName('');
    setSDesc('');
    setSFileHint('');
    setAddSkillOpen(false);
  };

  const filteredPlugins = plugins.filter((p) => {
    if (pluginView === 'my' && !p.installed) return false;
    if (sourceFilter !== 'All' && p.author !== sourceFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pluginCategories = Array.from(new Set(plugins.map((p) => p.category))).filter(
    (c) => c !== 'All'
  );

  const pluginGroups = (() => {
    const map = new Map<string, PluginItem[]>();
    for (const p of filteredPlugins) {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) continue;
      const list = map.get(p.category) || [];
      list.push(p);
      map.set(p.category, list);
    }
    return Array.from(map.entries()).map(([category, items]) => ({ category, items }));
  })();

  const installCbRef = useRef(onInstallPlugin);
  installCbRef.current = onInstallPlugin;
  const installingId = installing?.id ?? null;

  useEffect(() => {
    if (!installingId) return;
    setInstallStep(0);
    const t1 = window.setTimeout(() => setInstallStep(1), 900);
    const t2 = window.setTimeout(() => setInstallStep(2), 2000);
    const t3 = window.setTimeout(() => {
      setInstallStep(3);
      installCbRef.current?.(installingId);
    }, 3100);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [installingId]);

  const composioLoadedRef = useRef(false);
  useEffect(() => {
    if (subTab !== 'connectors' || composioLoadedRef.current) return;
    composioLoadedRef.current = true;
    let active = true;
    setComposio((c) => ({ ...c, loading: true, error: '' }));
    Promise.all([
      fetch('/api/composio/toolkits').then((r) => r.json()).catch(() => ({ items: [] })),
      fetch('/api/composio/connections').then((r) => r.json()).catch(() => ({ items: [] })),
    ])
      .then(([tk, conn]) => {
        if (!active) return;
        const connected: Record<string, string> = {};
        for (const c of conn?.items || []) {
          if (c?.status === 'ACTIVE' && c?.toolkit) connected[c.toolkit] = c.account || 'connected';
        }
        setComposio({
          loading: false,
          items: Array.isArray(tk?.items) ? tk.items : [],
          total: tk?.total || 0,
          connected,
          error: tk?.error || '',
        });
      })
      .catch(() => {
        if (active) setComposio((c) => ({ ...c, loading: false, error: 'unavailable' }));
      });
    return () => {
      active = false;
    };
  }, [subTab]);

  const connectComposio = async (slug: string) => {
    setConnectingSlug(slug);
    try {
      const res = await fetch('/api/composio/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toolkit: slug }),
      });
      const data = await res.json();
      if (data?.redirectUrl) {
        window.open(data.redirectUrl, '_blank', 'noopener,noreferrer');
      }
      setComposio((c) => ({
        ...c,
        error: data?.redirectUrl ? '' : data?.error || 'connect_failed',
      }));
    } catch {
      setComposio((c) => ({ ...c, error: 'connect_failed' }));
    } finally {
      setConnectingSlug(null);
    }
  };

  const filteredSkills = skills.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q)
    );
  });

  const SKILL_CATEGORY_ICON: Record<string, typeof FileText> = {
    Sourcing: ShoppingBag,
    'Research & Selection': LineChart,
    'Product Design': Palette,
    'Documents & Files': FolderOpen,
    'Content & CRM': FileText,
    'SEO & Ads': Zap,
    'Analytics & Finance': BarChart3,
    'Shipping & Tariff': Ship,
    'Agent Tools': Bot,
    Workflows: Workflow,
    Other: MoreHorizontal,
  };

  const skillGroups = (() => {
    const map = new Map<string, SkillItem[]>();
    for (const s of skills) {
      if (!search.trim()) {
        // keep all
      } else {
        const q = search.toLowerCase();
        const hit =
          s.name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q);
        if (!hit) continue;
      }
      const list = map.get(s.category) || [];
      list.push(s);
      map.set(s.category, list);
    }
    const order = Object.keys(SKILL_CATEGORY_ICON);
    return Array.from(map.entries())
      .sort((a, b) => {
        const ai = order.indexOf(a[0]);
        const bi = order.indexOf(b[0]);
        return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
      })
      .map(([category, items]) => ({ category, items }));
  })();

  const filteredConnectors = connectors.filter((c) => {
    if (connectorCat !== 'All' && c.category !== connectorCat) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      (c.pluginTag || '').toLowerCase().includes(q)
    );
  });

  const handleCreatePlugin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    onAddPlugin({
      name: pName.trim(),
      author: pAuthor.trim() || '@custom',
      description: pDesc.trim() || 'Custom workspace plugin integration.',
      category: pCat,
      iconBg: '#10B981',
      iconLabel: pName.trim().slice(0, 2).toUpperCase(),
      hasChatShortcut: true,
    });
    setPName('');
    setPDesc('');
    setAddPluginOpen(false);
  };

  const openConnectorDrawer = (c: ConnectorItem) => {
    setActiveConnector(c);
    setAccountDraft(c.accountLabel || '');
    setEndpointDraft(c.endpointUrl || '');
  };

  const sources = ['All', ...Array.from(new Set(plugins.map((p) => p.author)))];

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#0E0E0F] px-8 py-6">
      <div className="max-w-[1160px] mx-auto space-y-6">
        {/* Top Sub-nav matching Screenshots 4, 5, 6 */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'plugins', label: 'Plugins' },
                { id: 'skills', label: 'Skills' },
                { id: 'connectors', label: 'Connectors' },
              ] as const
            ).map((item) => {
              const active = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onChangeSubTab(item.id);
                    setSearch('');
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#26262B] text-white'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="relative">
              <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${subTab}`}
                className="w-[220px] h-9 pl-9 pr-3 rounded-full bg-[#161619] border border-[#2B2B31] text-[13px] text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#4B4B55]"
              />
            </div>

            {subTab === 'plugins' && (
              <button
                type="button"
                onClick={() => setAddPluginOpen(true)}
                className="h-9 px-4 rounded-full bg-white hover:bg-[#E4E4E7] text-[#0E0E0F] text-[13px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add plugin</span>
              </button>
            )}

            {subTab === 'skills' && onAddSkill && (
              <button
                type="button"
                onClick={() => setAddSkillOpen(true)}
                className="h-9 px-4 rounded-full bg-white hover:bg-[#E4E4E7] text-[#0E0E0F] text-[13px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Install Local Skill</span>
              </button>
            )}
          </div>
        </div>

        {/* ======================== PLUGINS TAB ======================== */}
        {subTab === 'plugins' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4 border-b border-[#1F1F24]">
              <div className="flex items-center gap-7">
                <button
                  type="button"
                  onClick={() => setPluginView('my')}
                  className={`text-[13.5px] font-medium pb-2.5 -mb-px border-b-2 transition-colors ${
                    pluginView === 'my'
                      ? 'text-white border-white'
                      : 'text-[#8E8E98] border-transparent hover:text-[#D4D4D8]'
                  }`}
                >
                  My plugins
                </button>
                <button
                  type="button"
                  onClick={() => setPluginView('marketplace')}
                  className={`text-[13.5px] font-medium pb-2.5 -mb-px border-b-2 transition-colors ${
                    pluginView === 'marketplace'
                      ? 'text-white border-white'
                      : 'text-[#8E8E98] border-transparent hover:text-[#D4D4D8]'
                  }`}
                >
                  Marketplace
                </button>
              </div>

              <div className="flex items-center gap-5 pb-2">
                <div className="relative">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    aria-label="Categories"
                    className="appearance-none bg-transparent pr-6 pl-1 py-1 text-[12.5px] text-[#B4B4BE] hover:text-white focus:outline-none cursor-pointer"
                  >
                    <option value="All" className="bg-[#18181B] text-white">
                      Categories
                    </option>
                    {pluginCategories.map((cat) => (
                      <option key={cat} value={cat} className="bg-[#18181B] text-white">
                        {cat}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#71717A] absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <div className="relative">
                  <select
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value)}
                    aria-label="Sources"
                    className="appearance-none bg-transparent pr-6 pl-1 py-1 text-[12.5px] text-[#B4B4BE] hover:text-white focus:outline-none cursor-pointer"
                  >
                    <option value="All" className="bg-[#18181B] text-white">
                      Sources
                    </option>
                    {sources.map((src) => (
                      <option key={src} value={src} className="bg-[#18181B] text-white">
                        {src}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#71717A] absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            {pluginGroups.length === 0 ? (
              <p className="text-[13px] text-[#71717A] py-10 text-center">No plugins match your search.</p>
            ) : (
              pluginGroups.map((group) => (
                <div key={group.category} className="space-y-3">
                  <h2 className="text-[15px] font-semibold text-white">{group.category}</h2>
                  <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))' }}>
                    {group.items.map((plugin) => (
                      <div
                        key={plugin.id}
                        className="rounded-xl bg-[#151517] border border-[#232329] hover:border-[#34343C] px-4 py-3.5 transition-colors"
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                            style={{ backgroundColor: plugin.iconBg }}
                          >
                            {plugin.iconLabel}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="text-[13.5px] font-semibold text-white truncate leading-5">
                              {plugin.name}
                            </h3>
                            <p className="text-[11.5px] text-[#8E8E98] truncate">{plugin.author}</p>
                          </div>
                          {plugin.installed ? (
                            <button
                              type="button"
                              onClick={() => onChatWithPlugin(plugin)}
                              title={`Use ${plugin.name} in a task`}
                              className="w-7 h-7 rounded-full flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#22222A] transition-colors shrink-0"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setInstalling(plugin)}
                              title={`Install ${plugin.name}`}
                              className="w-7 h-7 rounded-full flex items-center justify-center text-[#D4D4D8] hover:text-white hover:bg-[#22222A] transition-colors shrink-0"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <p className="mt-3 text-[12.5px] text-[#9CA3AF] leading-[1.55] line-clamp-3">
                          {plugin.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}


        {/* ======================== SKILLS TAB ======================== */}
        {subTab === 'skills' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {skillSelectMode ? (
                  <>
                    <span className="text-[12.5px] text-[#8E8E98]">
                      Selected ({selectedSkills.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedSkills(filteredSkills.map((sk) => sk.id))}
                      className="text-[12.5px] text-[#D4D4D8] hover:text-white"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        filteredSkills.forEach((sk) => {
                          if (selectedSkills.includes(sk.id) && sk.enabled) onToggleSkill(sk.id);
                        });
                      }}
                      className="h-8 px-4 rounded-full bg-[#26262B] text-[12.5px] text-[#E4E4E7] hover:bg-[#303038]"
                    >
                      Batch Disable
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSkills([]);
                        setSkillSelectMode(false);
                      }}
                      className="h-8 px-4 rounded-full bg-[#7F1D1D] text-[12.5px] text-[#FECACA] hover:bg-[#991B1B]"
                    >
                      Uninstall Selected
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSkills([]);
                        setSkillSelectMode(false);
                      }}
                      className="text-[12.5px] text-[#D4D4D8] hover:text-white"
                    >
                      Done
                    </button>
                  </>
                ) : (
                  <>
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search skills"
                        className="w-[220px] h-9 pl-9 pr-3 rounded-lg bg-[#161619] border border-[#2B2B31] text-[13px] text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#4B4B55]"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label="Filter skills"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8E8E98] hover:text-white hover:bg-[#1B1B1F]"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
              <button
                type="button"
                aria-label="Skill options"
                onClick={() => {
                  setSkillSelectMode((v) => !v);
                  setSelectedSkills([]);
                }}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8E8E98] hover:text-white hover:bg-[#1B1B1F]"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </div>

            {skillGroups.length === 0 && (
              <p className="text-[13px] text-[#71717A] py-10 text-center">No skills match your search.</p>
            )}

            {skillGroups.map((group) => {
              const Icon = SKILL_CATEGORY_ICON[group.category] || FileText;
              const allSelected =
                group.items.length > 0 &&
                group.items.every((it) => selectedSkills.includes(it.id));
              return (
                <div key={group.category} className="space-y-2.5 pt-2">
                  <div className="flex items-center gap-2.5">
                    {skillSelectMode && (
                      <button
                        type="button"
                        aria-label={`Select ${group.category}`}
                        onClick={() => {
                          setSelectedSkills((prev) => {
                            const ids = group.items.map((it) => it.id);
                            if (allSelected) return prev.filter((id) => !ids.includes(id));
                            return Array.from(new Set([...prev, ...ids]));
                          });
                        }}
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          allSelected
                            ? 'bg-[#34D399] border-[#34D399]'
                            : 'border-[#3F3F46] hover:border-[#6B7280]'
                        }`}
                      >
                        {allSelected && <Check className="w-3 h-3 text-[#0E0E0F]" />}
                      </button>
                    )}
                    <Icon className="w-3.5 h-3.5 text-[#8E8E98]" />
                    <h2 className="text-[13.5px] font-semibold text-white">{group.category}</h2>
                    <span className="min-w-[18px] h-[18px] px-1 rounded-md bg-[#22222A] text-[11px] text-[#A1A1AA] flex items-center justify-center">
                      {group.items.length}
                    </span>
                    {skillSelectMode && (
                      <span className="ml-auto text-[#52525B] text-[14px] leading-none">⋮</span>
                    )}
                  </div>

                  <div className="grid gap-2.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
                    {group.items.map((skill) => {
                      const checked = selectedSkills.includes(skill.id);
                      return (
                        <div
                          key={skill.id}
                          className="rounded-xl bg-[#17171A] border border-[#232329] hover:border-[#34343C] px-3.5 py-3 flex items-center gap-3 transition-colors"
                        >
                          {skillSelectMode && (
                            <button
                              type="button"
                              aria-label={`Select ${skill.name}`}
                              onClick={() =>
                                setSelectedSkills((prev) =>
                                  prev.includes(skill.id)
                                    ? prev.filter((id) => id !== skill.id)
                                    : [...prev, skill.id]
                                )
                              }
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                checked
                                  ? 'bg-[#34D399] border-[#34D399]'
                                  : 'border-[#3F3F46] hover:border-[#6B7280]'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3 text-[#0E0E0F]" />}
                            </button>
                          )}
                          <div className="w-8 h-8 rounded-lg bg-[#22222A] flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4 text-[#A1A1AA]" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <h3 className="text-[13px] font-semibold text-white truncate">
                                {skill.name}
                              </h3>
                              {skill.updateAvailable && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#26262C] text-[#A1A1AA] shrink-0">
                                  Update available
                                </span>
                              )}
                            </div>
                            <p className="text-[11.5px] text-[#8E8E98] truncate">
                              {skill.description}
                            </p>
                          </div>
                          {skill.updateAvailable && (
                            <button
                              type="button"
                              onClick={() => onUpdateSkill?.(skill.id)}
                              className="text-[11.5px] text-[#60A5FA] hover:text-[#93C5FD] shrink-0"
                            >
                              Update
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onToggleSkill(skill.id)}
                            aria-label={`Toggle ${skill.name}`}
                            className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                              skill.enabled ? 'bg-[#10B981]' : 'bg-[#34343B]'
                            }`}
                          >
                            <span
                              className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                                skill.enabled ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <p className="pt-6 pb-2 text-center text-[11.5px] text-[#52525B]">
              If any Skill infringes upon your intellectual property or other legitimate rights, please
              report to us at: feedback@accio.com
            </p>
          </div>
        )}


        {/* ======================== CONNECTORS TAB ======================== */}
        {subTab === 'connectors' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#232329] bg-[#141417] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[14.5px] font-semibold text-white">App connectors</h2>
                  <p className="text-[12px] text-[#8E8E98] mt-0.5">
                    {composio.loading
                      ? 'Loading available apps…'
                      : `${composio.total || composio.items.length} apps available through Composio · ${
                          Object.keys(composio.connected).length
                        } connected`}
                  </p>
                </div>
                {composio.error && (
                  <span className="text-[11.5px] text-[#F59E0B]">{composio.error}</span>
                )}
              </div>

              {composio.items.length > 0 && (
                <>
                  <div className="mt-4 grid gap-2.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
                    {composio.items
                      .filter((t) => {
                        if (!search.trim()) return true;
                        const q = search.toLowerCase();
                        return (
                          t.name.toLowerCase().includes(q) ||
                          t.slug.includes(q) ||
                          (t.description || '').toLowerCase().includes(q)
                        );
                      })
                      .slice(0, composioLimit)
                      .map((t) => {
                        const isConnected = Boolean(composio.connected[t.slug]);
                        return (
                          <div
                            key={t.slug}
                            className="flex items-center gap-3 rounded-xl border border-[#232329] bg-[#17171A] px-3 py-2.5"
                          >
                            {t.logo ? (
                              <img
                                src={t.logo}
                                alt={t.name}
                                className="w-7 h-7 rounded-md bg-[#0E0E0F] object-contain shrink-0"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-md bg-[#26262C] shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-[12.5px] font-medium text-white truncate">{t.name}</p>
                              <p className="text-[11px] text-[#71717A] truncate">
                                {t.tools} tools
                              </p>
                            </div>
                            {isConnected ? (
                              <span className="text-[11.5px] text-[#34D399] shrink-0">Connected</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => connectComposio(t.slug)}
                                disabled={connectingSlug === t.slug}
                                className="text-[11.5px] text-[#60A5FA] hover:text-[#93C5FD] disabled:opacity-50 shrink-0"
                              >
                                {connectingSlug === t.slug ? 'Opening…' : 'Connect'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                  {composioLimit < composio.items.length && (
                    <button
                      type="button"
                      onClick={() => setComposioLimit((n) => n + 48)}
                      className="mt-3 text-[12px] text-[#A1A1AA] hover:text-white"
                    >
                      Show more apps
                    </button>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {(['All', 'Commerce', 'Social Ops', 'Workspace & DevOps'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setConnectorCat(cat)}
                  className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    connectorCat === cat
                      ? 'bg-[#26262C] text-white'
                      : 'text-[#8E8E98] hover:text-[#D4D4D8]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredConnectors.map((c) => {
                const connected = c.status === 'connected';
                return (
                  <div
                    key={c.id}
                    className="rounded-2xl bg-[#151518] border border-[#26262C] hover:border-[#393942] p-5 flex items-start gap-4 transition-colors"
                  >
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center font-bold text-[13px] shrink-0 border border-white/10"
                      style={{
                        backgroundColor: c.iconBg,
                        color: c.iconBg === '#FFFFFF' ? '#DC2626' : '#FFFFFF',
                      }}
                    >
                      {c.iconText}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <h3 className="text-[14.5px] font-semibold text-white truncate">
                            {c.name}
                          </h3>
                          {c.pluginTag && (
                            <span className="text-[11px] text-[#8E8E98] truncate hidden sm:inline">
                              · {c.pluginTag}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11.5px] font-medium shrink-0 ${
                            connected ? 'text-[#34D399]' : 'text-[#8E8E98]'
                          }`}
                        >
                          {connected ? 'Connected' : 'Not Connected'}
                        </span>
                      </div>

                      <p className="text-[12.5px] text-[#9CA3AF] mt-1 line-clamp-2 leading-relaxed">
                        {c.description}
                      </p>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-mono text-[#71717A] truncate">
                          {connected ? c.accountLabel || 'connected' : ''}
                        </span>
                        {connected ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateConnector(c.id, { status: 'not_connected', accountLabel: undefined })
                            }
                            className="inline-flex items-center gap-1.5 text-[12px] text-[#A1A1AA] hover:text-[#F87171] transition-colors whitespace-nowrap"
                          >
                            <Unplug className="w-3.5 h-3.5" />
                            <span>Disconnect</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openConnectorDrawer(c)}
                            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#60A5FA] hover:text-[#93C5FD] transition-colors whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Connect</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Install plugin modal */}
      {installing && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[520px] rounded-2xl bg-[#1A1A1D] border border-[#2E2E35] px-6 py-6">
            <div className="flex items-start gap-3.5">
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                style={{ backgroundColor: installing.iconBg }}
              >
                {installing.iconLabel}
              </div>
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold text-white">Install {installing.name}</h2>
                <p className="mt-1 text-[12.5px] text-[#9CA3AF] leading-[1.6]">
                  {installing.description}
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-xl bg-[#141416] border border-[#232329] px-4 py-3 space-y-2.5">
              <div className="flex items-center gap-2 text-[13px]">
                {installStep > 0 ? (
                  <Check className="w-3.5 h-3.5 text-[#34D399]" />
                ) : (
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-[#3F3F46] border-t-[#60A5FA] animate-spin" />
                )}
                <span className="text-[#D4D4D8]">Initialize resources</span>
              </div>

              {installStep >= 1 && (
                <div className="pl-1.5 border-l border-[#26262C] ml-1.5 space-y-1.5">
                  <div className="flex items-center gap-2 text-[12.5px] pl-2">
                    {installStep > 1 ? (
                      <Check className="w-3 h-3 text-[#34D399]" />
                    ) : (
                      <span className="w-3 h-3 rounded-full border-2 border-[#3F3F46] border-t-[#60A5FA] animate-spin" />
                    )}
                    <span className="text-[#B4B4BE]">
                      {installing.authRequired ? 'Authorize accounts' : 'Install CLI tools'}
                    </span>
                  </div>
                  <div className="ml-6 rounded-lg border border-[#26262C] bg-[#111113] px-3 py-2 space-y-1">
                    {(installing.authRequired
                      ? [installing.name, 'Accio MCP Setup']
                      : ['Accio Computer Use', 'Accio MCP Setup']
                    ).map((label) => (
                      <p key={label} className="text-[11.5px] text-[#71717A]">
                        {label}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {installStep >= 2 && (
                <div className="flex items-center gap-2 text-[12.5px]">
                  {installStep > 2 ? (
                    <Check className="w-3.5 h-3.5 text-[#34D399]" />
                  ) : (
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-[#3F3F46] border-t-[#60A5FA] animate-spin" />
                  )}
                  <span className="text-[#B4B4BE]">Load executable tools</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setInstalling(null)}
              className="mt-4 w-full h-10 rounded-xl border border-[#2E2E35] hover:border-[#3F3F46] text-[13px] text-[#D4D4D8] hover:text-white transition-colors"
            >
              {installStep >= 3 ? 'Done' : 'Cancel Install'}
            </button>
          </div>
        </div>
      )}

      {/* Add Plugin Modal */}
      {addPluginOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[440px] rounded-2xl bg-[#18181B] border border-[#2E2E35] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[17px] font-semibold text-white">Add plugin</h2>
              <button
                type="button"
                onClick={() => setAddPluginOpen(false)}
                className="text-[#71717A] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePlugin} className="space-y-3.5">
              <input
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="Plugin name"
                className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={pAuthor}
                  onChange={(e) => setPAuthor(e.target.value)}
                  placeholder="@author"
                  className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
                />
                <select
                  value={pCat}
                  onChange={(e) => setPCat(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
                >
                  <option>Productivity</option>
                  <option>Sourcing</option>
                  <option>Engineering</option>
                  <option>Marketing</option>
                  <option>Data</option>
                </select>
              </div>
              <textarea
                rows={3}
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                placeholder="Describe what capabilities this plugin provides to agents..."
                className="w-full p-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddPluginOpen(false)}
                  className="h-9 px-4 rounded-full bg-[#25252B] text-[#E4E4E7] text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-5 rounded-full bg-[#00A66C] hover:bg-[#059669] text-white text-[13px] font-semibold"
                >
                  Install plugin
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Connector Config Modal */}
      {activeConnector && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[440px] rounded-2xl bg-[#18181B] border border-[#2E2E35] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-white">
                Connect {activeConnector.name}
              </h2>
              <button
                type="button"
                onClick={() => setActiveConnector(null)}
                className="text-[#71717A] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[13px] text-[#9CA3AF]">{activeConnector.description}</p>
            <div className="space-y-3">
              <div>
                <label className="block text-[12px] text-[#A1A1AA] mb-1">
                  Account handle / org / repo
                </label>
                <input
                  value={accountDraft}
                  onChange={(e) => setAccountDraft(e.target.value)}
                  placeholder={`e.g., hillstreet-${activeConnector.id}`}
                  className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
                />
              </div>
              <div>
                <label className="block text-[12px] text-[#A1A1AA] mb-1">
                  Workspace URL or Webhook endpoint (optional)
                </label>
                <input
                  value={endpointDraft}
                  onChange={(e) => setEndpointDraft(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
                />
              </div>
              <p className="text-[11.5px] text-[#71717A]">
                Production secrets and OAuth tokens are configured via environment variables in your host (Cloudflare, Docker, or Cloud Run) rather than stored in the browser.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveConnector(null)}
                className="h-9 px-4 rounded-full bg-[#25252B] text-[#E4E4E7] text-[13px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateConnector(activeConnector.id, {
                    status: 'connected',
                    accountLabel: accountDraft.trim() || `${activeConnector.id}-workspace`,
                    endpointUrl: endpointDraft.trim() || undefined,
                  });
                  setActiveConnector(null);
                }}
                className="h-9 px-5 rounded-full bg-[#00A66C] hover:bg-[#059669] text-white text-[13px] font-semibold"
              >
                Link connector
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Install Local Skill Modal */}
      {addSkillOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[460px] rounded-2xl bg-[#18181B] border border-[#2E2E35] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[17px] font-semibold text-white">Install Local Skill</h2>
              <button
                type="button"
                onClick={() => setAddSkillOpen(false)}
                className="text-[#71717A] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSkill} className="space-y-3.5">
              <div>
                <input
                  ref={skillFileRef}
                  type="file"
                  accept=".md,.txt,.json"
                  className="hidden"
                  onChange={handleSkillFileUpload}
                />
                <button
                  type="button"
                  onClick={() => skillFileRef.current?.click()}
                  className="w-full h-11 rounded-xl border border-dashed border-[#383842] hover:border-[#00A66C] bg-[#111113] text-[12.5px] text-[#B4B4BE] hover:text-white flex items-center justify-center gap-2 transition-colors"
                >
                  <Upload className="w-4 h-4 text-[#34D399]" />
                  <span>{sFileHint || 'Upload SKILL.md package file (optional)'}</span>
                </button>
              </div>
              <input
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                placeholder="Skill name (e.g., my-supplier-vetting)"
                className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
              />
              <select
                value={sCat}
                onChange={(e) => setSCat(e.target.value as SkillItem['category'])}
                className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
              >
                <option value="Sourcing">Sourcing</option>
                <option value="Research & Selection">Research & Selection</option>
                <option value="Creative & Content">Creative & Content</option>
                <option value="Engineering & Ops">Engineering & Ops</option>
              </select>
              <textarea
                rows={3}
                value={sDesc}
                onChange={(e) => setSDesc(e.target.value)}
                placeholder="Instruction summary describing when agents should invoke this skill..."
                className="w-full p-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddSkillOpen(false)}
                  className="h-9 px-4 rounded-full bg-[#25252B] text-[#E4E4E7] text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-5 rounded-full bg-[#00A66C] hover:bg-[#059669] text-white text-[13px] font-semibold"
                >
                  Install skill
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
