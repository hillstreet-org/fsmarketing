import { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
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
}: PluginsHubProps) {
  const [pluginView, setPluginView] = useState<'my' | 'marketplace'>('my');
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

  const filteredSkills = skills.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q)
    );
  });

  const skillCategories: SkillItem['category'][] = [
    'Sourcing',
    'Research & Selection',
    'Creative & Content',
    'Engineering & Ops',
  ];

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
                  className={`px-4 py-1.5 rounded-full text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#172821] border border-[#245340] text-[#34D399]'
                      : 'text-[#9CA3AF] hover:text-white border border-transparent'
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
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#222226] pb-2.5">
              <div className="flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => setPluginView('my')}
                  className={`text-[14px] font-medium pb-2.5 -mb-[11px] border-b-2 transition-colors ${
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
                  className={`text-[14px] font-medium pb-2.5 -mb-[11px] border-b-2 transition-colors ${
                    pluginView === 'marketplace'
                      ? 'text-white border-white'
                      : 'text-[#8E8E98] border-transparent hover:text-[#D4D4D8]'
                  }`}
                >
                  Marketplace
                </button>
              </div>

              <div className="relative">
                <select
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value)}
                  className="appearance-none bg-transparent pr-6 pl-2 py-1 text-[13px] text-[#B4B4BE] hover:text-white focus:outline-none cursor-pointer"
                >
                  {sources.map((src) => (
                    <option key={src} value={src} className="bg-[#18181B] text-white">
                      {src === 'All' ? 'Sources' : src}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#71717A] absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <p className="text-[12.5px] text-[#8E8E98]">
              {pluginView === 'my'
                ? 'Showing installed plugins available to your agents.'
                : 'Browse all workspace plugins and toggle them on in your composer.'}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPlugins.map((plugin) => (
                <div
                  key={plugin.id}
                  className="rounded-2xl bg-[#151518] border border-[#26262C] hover:border-[#393942] p-5 flex flex-col justify-between gap-4 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-[12px] font-bold text-white border border-white/10 shrink-0"
                        style={{ backgroundColor: plugin.iconBg }}
                      >
                        {plugin.iconLabel}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[14.5px] font-semibold text-white truncate">
                          {plugin.name}
                        </h3>
                        <p className="text-[12px] text-[#8E8E98] truncate">
                          {plugin.author} · {plugin.enabled ? 'Enabled' : 'Disabled'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {plugin.authRequired && !plugin.authConnected ? (
                        <button
                          type="button"
                          onClick={() => onCompletePluginAuth(plugin.id)}
                          className="px-3 py-1 rounded-full bg-[#2B1F11] border border-[#B45309] text-[#F59E0B] text-[11.5px] font-medium hover:bg-[#3A2814] transition-colors whitespace-nowrap"
                        >
                          Auth incomplete
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onTogglePlugin(plugin.id)}
                            className={`w-9 h-5 rounded-full p-0.5 transition-colors ${
                              plugin.enabled ? 'bg-[#10B981]' : 'bg-[#34343B]'
                            }`}
                            aria-label={`Toggle ${plugin.name}`}
                          >
                            <span
                              className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                                plugin.enabled ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onChatWithPlugin(plugin)}
                            className="w-8 h-8 rounded-full hover:bg-[#24242A] text-[#A1A1AA] hover:text-white flex items-center justify-center transition-colors"
                            title={`Use ${plugin.name} in task`}
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <p className="text-[13px] text-[#9CA3AF] leading-relaxed line-clamp-2">
                    {plugin.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ======================== SKILLS TAB ======================== */}
        {subTab === 'skills' && (
          <div className="space-y-6">
            <div className="rounded-xl bg-[#141418] border border-[#25252C] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
              <span className="text-[#B4B4BE]">
                Type <code className="font-mono text-[#34D399] bg-[#172821] px-1.5 py-0.5 rounded">/</code> in any task composer to invoke a skill on the spot. Keep only role-relevant skills enabled to avoid clutter.
              </span>
              <a
                href="https://www.accio.com/work/doc?slug=help-skills"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#60A5FA] hover:underline inline-flex items-center gap-1 shrink-0"
              >
                <span>Skills Guide</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="flex items-center justify-between text-[13px] text-[#8E8E98]">
              <span className="inline-flex items-center gap-2">
                <Filter className="w-3.5 h-3.5" />
                <span>
                  {skills.filter((s) => s.enabled).length} of {skills.length} skills active in composer
                </span>
              </span>
              <SlidersHorizontal className="w-4 h-4 text-[#71717A]" />
            </div>

            {skillCategories.map((cat) => {
              const items = filteredSkills.filter((s) => s.category === cat);
              if (items.length === 0) return null;
              return (
                <section key={cat} className="space-y-3">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-[15px] font-semibold text-white">{cat}</h2>
                    <span className="text-[12px] text-[#8E8E98] tabular-nums">
                      {items.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {items.map((skill) => (
                      <div
                        key={skill.id}
                        className={`rounded-2xl border p-4 flex items-center justify-between gap-4 transition-colors ${
                          skill.enabled
                            ? 'bg-[#151E1A] border-[#254A3A]'
                            : 'bg-[#151518] border-[#26262C] hover:border-[#393942]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-[#202026] border border-[#303038] flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4 text-[#A1A1AA]" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-[13.5px] font-semibold text-white truncate">
                              {skill.name}
                            </h3>
                            <p className="text-[12px] text-[#9CA3AF] truncate mt-0.5">
                              {skill.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {onDeleteSkill && skill.id.startsWith('sk-local-') && (
                            <button
                              type="button"
                              onClick={() => onDeleteSkill(skill.id)}
                              className="w-8 h-8 rounded-full hover:bg-[#2A1C1C] text-[#71717A] hover:text-[#F87171] flex items-center justify-center transition-colors"
                              aria-label={`Uninstall ${skill.name}`}
                              title="Uninstall local skill"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onToggleSkill(skill.id)}
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                              skill.enabled
                                ? 'bg-[#00A66C] text-white'
                                : 'hover:bg-[#24242A] text-[#A1A1AA] hover:text-white'
                            }`}
                            aria-label={skill.enabled ? `Disable ${skill.name}` : `Enable ${skill.name}`}
                          >
                            {skill.enabled ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <Plus className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {/* ======================== CONNECTORS TAB ======================== */}
        {subTab === 'connectors' && (
          <div className="space-y-4">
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
