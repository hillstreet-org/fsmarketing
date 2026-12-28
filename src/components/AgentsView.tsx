import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { Agent, AgentGroup } from '../types';
import { ASSET_IMAGES } from '../data/seed';
import { AgentAvatar } from './AgentAvatar';

interface AgentsViewProps {
  agents: Agent[];
  groups: AgentGroup[];
  onChatWithAgent: (agentId: string) => void;
  onCreateAgent: (agent: Omit<Agent, 'id' | 'verified' | 'installed' | 'featured'>) => void;
  onToggleInstallAgent: (agentId: string) => void;
  onOpenCreateGroup: () => void;
  onOpenDesign: () => void;
}

export function AgentsView({
  agents,
  groups,
  onChatWithAgent,
  onCreateAgent,
  onToggleInstallAgent,
  onOpenCreateGroup,
  onOpenDesign,
}: AgentsViewProps) {
  const [tab, setTab] = useState<'my' | 'marketplace'>('marketplace');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [promoVisible, setPromoVisible] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newCategory, setNewCategory] = useState<Agent['category']>('Custom');
  const [newDescription, setNewDescription] = useState('');
  const [newPrompt, setNewPrompt] = useState('');

  const categories = ['All', 'Sourcing', 'E-Commerce', 'Creative', 'Research', 'Custom'];

  const filtered = agents.filter((a) => {
    if (tab === 'my' && !a.installed) return false;
    if (category !== 'All' && a.category !== category) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleSubmitAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateAgent({
      name: newName.trim(),
      handle: `@${newName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      role: newRole.trim() || 'Specialist AI employee',
      description:
        newDescription.trim() ||
        'Custom autonomous assistant configured with your workspace playbooks and plugins.',
      category: newCategory,
      badge: 'New',
      accentColor: '#10B981',
      avatarType: 'initials',
      systemPrompt:
        newPrompt.trim() ||
        `You are ${newName.trim()}, a helpful specialist inside Accio Work.`,
      defaultPlugins: ['documents', 'sourcing-toolkit'],
    });
    setNewName('');
    setNewRole('');
    setNewDescription('');
    setNewPrompt('');
    setCreateOpen(false);
    setTab('my');
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#0E0E0F] px-8 py-6">
      <div className="max-w-[1160px] mx-auto space-y-6">
        {/* Header matching Screenshot 3 */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight text-white">Agents</h1>
            <p className="text-[13.5px] text-[#8E8E98] mt-1">
              Manage your personified assistants, create new personalities, and start conversations.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="relative">
              <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search agents"
                className="w-[220px] h-9 pl-9 pr-3 rounded-full bg-[#161619] border border-[#2B2B31] text-[13px] text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#4B4B55]"
              />
            </div>

            <button
              type="button"
              onClick={onOpenCreateGroup}
              className="h-9 px-4 rounded-full bg-[#1A1A1E] border border-[#303037] hover:border-[#4A4A55] text-[13px] font-medium text-[#E4E4E7] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Create group</span>
            </button>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="h-9 px-4 rounded-full bg-white hover:bg-[#E4E4E7] text-[#0E0E0F] text-[13px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create agent</span>
            </button>
          </div>
        </div>

        {/* Dismissible promo banner matching Screenshot 3 */}
        {promoVisible && (
          <div className="relative rounded-2xl bg-gradient-to-r from-[#1A1922] via-[#17171B] to-[#1A1D1B] border border-[#2A2A32] p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <img
                src={ASSET_IMAGES.designExpert}
                alt="Design Expert"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-xl object-cover shrink-0 border border-white/10"
              />
              <div className="min-w-0">
                <h3 className="text-[14.5px] font-semibold text-white">
                  Design Expert — Studio Briefs & UGC Scripts
                </h3>
                <p className="text-[13px] text-[#9CA3AF] mt-0.5 leading-snug">
                  Create product shoot plans, marketing posters, and vertical social storyboards in one place.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 shrink-0 pr-5">
              <button
                type="button"
                onClick={onOpenDesign}
                className="text-[13px] font-medium text-[#E4E4E7] hover:text-white inline-flex items-center gap-1 border-b border-[#52525B] pb-0.5 whitespace-nowrap"
              >
                <span>Create now</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPromoVisible(false)}
              className="absolute top-3 right-3 text-[#71717A] hover:text-white"
              aria-label="Dismiss banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Tabs & Categories filter */}
        <div className="flex items-center justify-between gap-4 border-b border-[#222226] pb-2.5">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setTab('my')}
              className={`text-[14px] font-medium pb-2.5 -mb-[11px] border-b-2 transition-colors ${
                tab === 'my'
                  ? 'text-white border-white'
                  : 'text-[#8E8E98] border-transparent hover:text-[#D4D4D8]'
              }`}
            >
              My agents
            </button>
            <button
              type="button"
              onClick={() => setTab('marketplace')}
              className={`text-[14px] font-medium pb-2.5 -mb-[11px] border-b-2 transition-colors ${
                tab === 'marketplace'
                  ? 'text-white border-white'
                  : 'text-[#8E8E98] border-transparent hover:text-[#D4D4D8]'
              }`}
            >
              Marketplace
            </button>
          </div>

          <div className="relative">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="appearance-none bg-transparent pr-6 pl-2 py-1 text-[13px] text-[#B4B4BE] hover:text-white focus:outline-none cursor-pointer"
              aria-label="Filter by category"
            >
              {categories.map((c) => (
                <option key={c} value={c} className="bg-[#18181B] text-white">
                  {c === 'All' ? 'Categories' : c}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#71717A] absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* Agent Grid */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-white">
              {tab === 'marketplace' ? 'Featured' : `Installed (${filtered.length})`}
            </h2>
            {groups.length > 0 && tab === 'my' && (
              <span className="text-[12px] text-[#71717A] tabular-nums">
                {groups.length} active group{groups.length === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-[#242429] bg-[#141417] py-16 text-center">
              <p className="text-[14px] text-[#9CA3AF]">No agents match your current filter.</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategory('All');
                }}
                className="mt-3 text-[13px] text-[#34D399] hover:underline"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filtered.map((agent) => (
                <div
                  key={agent.id}
                  className="relative rounded-2xl bg-[#151518] border border-[#26262C] hover:border-[#393942] p-5 flex flex-col justify-between transition-colors overflow-hidden"
                >
                  {agent.badge && (
                    <span
                      className={`text-[11px] font-semibold mb-2 inline-block self-start ${
                        agent.badge === 'Free'
                          ? 'text-[#34D399]'
                          : agent.badge === 'Low Cost'
                          ? 'text-[#2DD4BF]'
                          : 'text-[#60A5FA]'
                      }`}
                    >
                      {agent.badge}
                    </span>
                  )}

                  <div className="flex flex-col items-center text-center flex-1">
                    <AgentAvatar
                      agent={agent}
                      size="lg"
                      className="ring-1 ring-white/10 mb-3.5"
                    />
                    <h3 className="text-[14.5px] font-semibold text-white leading-snug">
                      {agent.name}
                    </h3>
                    {agent.verified && (
                      <div className="mt-1 flex items-center gap-1 text-[11.5px] text-[#34D399]">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Accio</span>
                      </div>
                    )}
                    <p className="mt-2.5 text-[12.5px] text-[#9CA3AF] leading-relaxed line-clamp-3">
                      {agent.description}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onChatWithAgent(agent.id)}
                      className="flex-1 h-9 rounded-full bg-[#182923] hover:bg-[#1F3A30] border border-[#234538] text-[#34D399] text-[13px] font-medium flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Chat</span>
                    </button>
                    {agent.category === 'Custom' && (
                      <button
                        type="button"
                        onClick={() => onToggleInstallAgent(agent.id)}
                        className="h-9 px-3 rounded-full bg-[#222228] hover:bg-[#2C2C34] text-[#D4D4D8] text-[12px]"
                      >
                        {agent.installed ? 'Remove' : 'Add'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create Agent Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[480px] rounded-2xl bg-[#18181B] border border-[#2E2E35] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[17px] font-semibold text-white">Create custom agent</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-[#71717A] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitAgent} className="space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-[#A1A1AA] mb-1">
                  Agent name
                </label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Shopify CRO Specialist"
                  className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#A1A1AA] mb-1">
                    Specialty role
                  </label>
                  <input
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    placeholder="Conversion & landing pages"
                    className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#A1A1AA] mb-1">
                    Category
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as Agent['category'])}
                    className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
                  >
                    <option value="Custom">Custom</option>
                    <option value="Sourcing">Sourcing</option>
                    <option value="E-Commerce">E-Commerce</option>
                    <option value="Creative">Creative</option>
                    <option value="Research">Research</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#A1A1AA] mb-1">
                  Description
                </label>
                <input
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="What does this agent handle?"
                  className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#A1A1AA] mb-1">
                  System instructions
                </label>
                <textarea
                  rows={4}
                  value={newPrompt}
                  onChange={(e) => setNewPrompt(e.target.value)}
                  placeholder="Define tone, output structure, and decision rules..."
                  className="w-full p-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-9 px-4 rounded-full bg-[#25252B] text-[#E4E4E7] text-[13px] font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-5 rounded-full bg-[#00A66C] hover:bg-[#059669] text-white text-[13px] font-semibold"
                >
                  Create agent
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
