import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  ChevronRight,
  ChevronUp,
  HelpCircle,
  Info,
  LayoutGrid,
  Library,
  LogIn,
  LogOut,
  MessageSquare,
  Monitor,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PlaySquare,
  Plus,
  Puzzle,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  SquarePen,
  Sun,
  Trash2,
  GitBranch,
  Headphones,
  Calculator,
  Store,
  MoreHorizontal,
  Pin,
  Share2,
  Pencil,
} from 'lucide-react';
import type { Agent, AgentGroup, NavSection, TaskThread } from '../types';
import { AgentAvatar } from './AgentAvatar';
import { setLocale, t, useLocale } from '../lib/i18n';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  agents: Agent[];
  groups: AgentGroup[];
  threads: TaskThread[];
  activeThreadId: string | null;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onOpenAgentChat: (agentId: string) => void;
  onOpenCreateGroup: () => void;
  onRenameGroup?: (id: string, name: string) => void;
  onDeleteGroup?: (id: string) => void;
  onPinGroup?: (id: string) => void;
  onShareGroup?: (id: string) => void;
  pinnedMoreItems: Array<'design' | 'sourcing' | 'knowledge' | 'channels' | 'trade-tools' | 'tutorials' | 'agenthub' | 'docs'>;
  onOpenCustomizeSidebar: () => void;
  onOpenDesktopModal: () => void;
  onOpenAccountModal: (tab: 'plan' | 'settings' | 'about' | 'help' | 'tutorials' | 'preferences') => void;
  onOpenAuthModal: () => void;
  signedIn: boolean;
  authReady: boolean;
  onOpenLogin: () => void;
  onSignOut: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  profile: {
    name: string;
    email: string;
    plan: 'Free' | 'Pro';
    creditsUsed: number;
    creditsLimit: number;
  };
}

function relativeTime(iso: string): string {
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return `${Math.round(diffHr / 24)}d`;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  agents,
  groups,
  threads,
  activeThreadId,
  onSelectThread,
  onDeleteThread,
  onOpenAgentChat,
  onOpenCreateGroup,
  onRenameGroup,
  onDeleteGroup,
  onPinGroup,
  onShareGroup,
  pinnedMoreItems,
  onOpenCustomizeSidebar,
  onOpenDesktopModal,
  onOpenAccountModal,
  onOpenAuthModal,
  signedIn,
  authReady,
  onSignOut,
  onOpenLogin,
  theme,
  onToggleTheme,
  profile,
}: SidebarProps) {
  const [groupMenuId, setGroupMenuId] = useState<string | null>(null);
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const locale = useLocale();
  const [sidebarMode, setSidebarMode] = useState<'agent' | 'group'>('agent');
  const [moreOpen, setMoreOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [prefOpen, setPrefOpen] = useState(false);
  const [prefSub, setPrefSub] = useState<'language' | 'currency' | null>(null);
  const [currency, setCurrency] = useState<string>(() => {
    try {
      return localStorage.getItem('fsmarketing.currency') || 'USD';
    } catch {
      return 'USD';
    }
  });
  const pickCurrency = (code: string) => {
    setCurrency(code);
    try {
      localStorage.setItem('fsmarketing.currency', code);
    } catch {
      /* storage unavailable */
    }
  };
  const moreRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const moreItems: Array<{
    id: 'design' | 'sourcing' | 'knowledge' | 'channels' | 'trade-tools' | 'tutorials' | 'agenthub' | 'docs';
    label: string;
    icon: typeof Palette;
  }> = [
    { id: 'trade-tools', label: 'Trade Tools', icon: Calculator },
    { id: 'design', label: 'Design', icon: Palette },
    { id: 'sourcing', label: 'Sourcing', icon: ShoppingCart },
    { id: 'knowledge', label: 'Knowledge Base', icon: Library },
    { id: 'channels', label: 'Channels', icon: GitBranch },
    { id: 'tutorials', label: 'Tutorials', icon: PlaySquare },
    { id: 'agenthub', label: 'Agent Hub', icon: Store },
    { id: 'docs', label: 'Docs', icon: BookOpen },
  ];

  // Group agent threads under their owning agent
  const agentThreads = threads.filter((t) => t.mode === 'agent');
  const groupedByAgent = agents
    .map((agent) => ({
      agent,
      items: agentThreads.filter((t) => t.agentId === agent.id),
    }))
    .filter((entry) => entry.items.length > 0);

  const creditPct = Math.min(100, Math.round((profile.creditsUsed / Math.max(1, profile.creditsLimit)) * 100));

  if (collapsed) {
    return (
      <aside className="w-[60px] shrink-0 bg-[#141416] border-r border-[#232327] flex flex-col items-center py-3.5 justify-between select-none">
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="w-9 h-9 rounded-lg hover:bg-[#222226] flex items-center justify-center text-[#A1A1AA] hover:text-white transition-colors"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('new-task')}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
              activeSection === 'new-task' ? 'bg-[#26262B] text-white' : 'text-[#A1A1AA] hover:bg-[#222226]'
            }`}
            title="New task"
          >
            <SquarePen className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('agents')}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
              activeSection === 'agents' ? 'bg-[#26262B] text-white' : 'text-[#A1A1AA] hover:bg-[#222226]'
            }`}
            title="Agents"
          >
            <Bot className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('plugins')}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
              activeSection === 'plugins' ? 'bg-[#26262B] text-white' : 'text-[#A1A1AA] hover:bg-[#222226]'
            }`}
            title="Plugins"
          >
            <Puzzle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('messages')}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
              activeSection === 'messages' ? 'bg-[#26262B] text-white' : 'text-[#A1A1AA] hover:bg-[#222226]'
            }`}
            title="Messages"
          >
            <MessageSquare className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('sourcing')}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
              activeSection === 'sourcing' ? 'bg-[#26262B] text-white' : 'text-[#A1A1AA] hover:bg-[#222226]'
            }`}
            title="Sourcing"
          >
            <ShoppingCart className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenAccountModal('plan')}
          className="w-8 h-8 rounded-full bg-[#00A66C] text-white font-semibold text-xs flex items-center justify-center"
          title={profile.name}
        >
          {profile.name[0]?.toUpperCase() || 'C'}
        </button>
      </aside>
    );
  }

  return (
    <aside className="w-[248px] shrink-0 bg-[#F4F4F4] dark:bg-[#141416] border-r border-[#EEEEEE] dark:border-[#232327] flex flex-col justify-between h-full select-none">
      {/* Top Brand + Nav */}
      <div className="flex flex-col min-h-0 flex-1">
        <div className="px-4 pt-4 pb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onSelectSection('new-task')}
            className="text-[18px] font-bold tracking-tight text-[#111827] dark:text-white whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            FS Marketing
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onOpenAccountModal('help')}
              className="w-7 h-7 rounded-lg hover:bg-[#222226] text-[#8E8E98] hover:text-white flex items-center justify-center transition-colors"
              aria-label="Help center"
            >
              <Headphones className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              className="w-7 h-7 rounded-lg hover:bg-[#222226] text-[#8E8E98] hover:text-white flex items-center justify-center transition-colors"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Primary nav items */}
        <nav className="px-2.5 space-y-0.5">
          <button
            type="button"
            onClick={() => onSelectSection('new-task')}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap ${
              activeSection === 'new-task'
                ? 'bg-[#E6E6E8] dark:bg-[#25252A] text-[#111827] dark:text-white'
                : 'text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#EAEAEF] dark:hover:bg-[#1E1E22] hover:text-[#111827] dark:hover:text-white'
            }`}
          >
            <SquarePen className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
            <span>New task</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('agents')}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap ${
              activeSection === 'agents'
                ? 'bg-[#E6E6E8] dark:bg-[#25252A] text-[#111827] dark:text-white'
                : 'text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#EAEAEF] dark:hover:bg-[#1E1E22] hover:text-[#111827] dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Bot className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
              <span>Agents</span>
            </span>
            <span className="text-[11px] font-semibold text-[#158052] dark:text-[#34D399]">New</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('plugins')}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap ${
              activeSection === 'plugins'
                ? 'bg-[#E6E6E8] dark:bg-[#25252A] text-[#111827] dark:text-white'
                : 'text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#EAEAEF] dark:hover:bg-[#1E1E22] hover:text-[#111827] dark:hover:text-white'
            }`}
          >
            <Puzzle className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
            <span>Plugins</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('messages')}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap ${
              activeSection === 'messages'
                ? 'bg-[#E6E6E8] dark:bg-[#25252A] text-[#111827] dark:text-white'
                : 'text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#EAEAEF] dark:hover:bg-[#1E1E22] hover:text-[#111827] dark:hover:text-white'
            }`}
          >
            <MessageSquare className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
            <span>Messages</span>
          </button>

          {/* Pinned items from Customize sidebar */}
          {pinnedMoreItems.map((itemId) => {
            const meta = moreItems.find((m) => m.id === itemId);
            if (!meta) return null;
            const Icon = meta.icon;
            return (
              <button
                key={itemId}
                type="button"
                onClick={() => onSelectSection(itemId)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                  activeSection === itemId
                    ? 'bg-[#E6E6E8] dark:bg-[#25252A] text-[#111827] dark:text-white'
                    : 'text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#EAEAEF] dark:hover:bg-[#1E1E22] hover:text-[#111827] dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
                <span>{meta.label}</span>
              </button>
            );
          })}

          {/* More popover */}
          <div className="relative" ref={moreRef}>
            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                ['design', 'sourcing', 'knowledge', 'channels', 'trade-tools', 'tutorials', 'agenthub', 'docs'].includes(activeSection) &&
                !pinnedMoreItems.includes(activeSection as 'design' | 'sourcing' | 'knowledge' | 'channels' | 'trade-tools' | 'tutorials' | 'agenthub' | 'docs')
                  ? 'bg-[#E6E6E8] dark:bg-[#25252A] text-[#111827] dark:text-white'
                  : 'text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#EAEAEF] dark:hover:bg-[#1E1E22] hover:text-[#111827] dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
              <span>More</span>
              <span className="text-[11px] text-[#71717A] truncate font-normal">
                Design, Sourcing, Knowledg...
              </span>
            </button>

            {moreOpen && (
              <div className="absolute left-full top-0 ml-2 w-[210px] rounded-xl bg-[#1C1C20] border border-[#2F2F36] shadow-2xl p-1.5 z-50">
                {moreItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectSection(item.id);
                        setMoreOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-colors ${
                        activeSection === item.id
                          ? 'bg-[#2A2A31] text-white'
                          : 'text-[#E4E4E7] hover:bg-[#26262C]'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-[#A1A1AA]" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <div className="my-1 border-t border-[#2A2A31]" />
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenCustomizeSidebar();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[#D4D4D8] hover:bg-[#26262C] transition-colors"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[#A1A1AA]" />
                  <span>Customize sidebar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenAccountModal('settings');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[#D4D4D8] hover:bg-[#26262C] transition-colors"
                >
                  <Settings className="w-4 h-4 text-[#A1A1AA]" />
                  <span>Settings</span>
                </button>
              </div>
            )}
          </div>
        </nav>

        {/* Agent | Group Segmented Switch */}
        {signedIn && (
        <div className="px-3 pt-4 pb-2 flex items-center gap-2">
          <div className="flex-1 flex items-center bg-[#E7E7EA] dark:bg-[#1E1E22] p-0.5 rounded-lg border border-[#DCDCE0] dark:border-[#2A2A30]">
            <button
              type="button"
              onClick={() => setSidebarMode('agent')}
              className={`flex-1 py-1 text-[12px] font-medium rounded-md transition-colors ${
                sidebarMode === 'agent'
                  ? 'bg-white dark:bg-[#2D2D34] text-[#111827] dark:text-white shadow-xs'
                  : 'text-[#52525B] dark:text-[#8E8E98] hover:text-[#111827] dark:hover:text-[#D4D4D8]'
              }`}
            >
              Agent
            </button>
            <button
              type="button"
              onClick={() => setSidebarMode('group')}
              className={`flex-1 py-1 text-[12px] font-medium rounded-md transition-colors ${
                sidebarMode === 'group'
                  ? 'bg-white dark:bg-[#2D2D34] text-[#111827] dark:text-white shadow-xs'
                  : 'text-[#52525B] dark:text-[#8E8E98] hover:text-[#111827] dark:hover:text-[#D4D4D8]'
              }`}
            >
              Group
            </button>
          </div>
          <button
            type="button"
            onClick={sidebarMode === 'group' ? onOpenCreateGroup : () => onSelectSection('agents')}
            className="w-7 h-7 rounded-lg hover:bg-[#222226] text-[#8E8E98] hover:text-white flex items-center justify-center transition-colors shrink-0"
            title={sidebarMode === 'group' ? 'Create group' : 'Manage agents'}
          >
            {sidebarMode === 'group' ? (
              <Plus className="w-4 h-4" />
            ) : (
              <SlidersHorizontal className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
        )}

        {/* Agent Tasks or Group List */}
        {!signedIn && (
          <div className="flex-1 px-3 pt-4">
            <button
              type="button"
              onClick={onOpenLogin}
              className="w-full flex items-center gap-2 px-2 py-2 rounded-lg text-[13px] text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F4F4F4] dark:hover:bg-[#1E1E22] transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{t('Start your first task', '开始你的第一个任务')}</span>
            </button>
          </div>
        )}

        {signedIn && (
        <div className="flex-1 overflow-y-auto px-2.5 pb-2 space-y-2">
          {sidebarMode === 'agent' ? (
            groupedByAgent.length === 0 ? (
              <div className="px-2.5 py-6 text-center text-[12px] text-[#71717A]">
                No tasks yet. Start a conversation from New task.
              </div>
            ) : (
              groupedByAgent.map(({ agent, items }) => (
                <div key={agent.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => onOpenAgentChat(agent.id)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#1E1E22] transition-colors text-left"
                  >
                    <AgentAvatar agent={agent} size="xs" />
                    <span className="text-[12.5px] font-semibold text-[#E4E4E7] truncate">
                      {agent.name}
                    </span>
                  </button>
                  {items.map((thread) => {
                    const isActive = activeSection === 'chat' && activeThreadId === thread.id;
                    return (
                      <div
                        key={thread.id}
                        className={`group flex items-center justify-between gap-1 pl-7 pr-2 py-1.5 rounded-lg cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-[#27272D] text-white'
                            : 'text-[#A1A1AA] hover:bg-[#1D1D21] hover:text-[#E4E4E7]'
                        }`}
                        onClick={() => onSelectThread(thread.id)}
                      >
                        <span className="text-[12.5px] truncate">{thread.title}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[11px] text-[#71717A] tabular-nums group-hover:hidden">
                            {relativeTime(thread.updatedAt)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteThread(thread.id);
                            }}
                            className="hidden group-hover:flex p-0.5 text-[#71717A] hover:text-[#F87171]"
                            aria-label="Delete task"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))
            )
          ) : (
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={onOpenCreateGroup}
                className="w-full py-2.5 rounded-xl border border-dashed border-[#34343C] hover:border-[#4B4B55] text-[12.5px] font-medium text-[#D4D4D8] hover:text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create group</span>
              </button>

              {groups.map((grp) => {
                const grpThread = threads.find((t) => t.mode === 'group' && t.groupId === grp.id);
                const isActive = activeSection === 'chat' && grpThread && activeThreadId === grpThread.id;
                const members = grp.agentIds
                  .map((id) => agents.find((a) => a.id === id))
                  .filter(Boolean)
                  .slice(0, 2) as Agent[];
                return (
                  <div key={grp.id} className="relative group/grp">
                    <div
                      className={`flex items-center gap-1 rounded-lg transition-colors ${
                        isActive ? 'bg-[#27272D]' : 'hover:bg-[#1E1E22]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (grpThread) {
                            onSelectThread(grpThread.id);
                          } else {
                            onSelectSection('agents');
                          }
                        }}
                        className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 text-left"
                      >
                        <span className="flex -space-x-1.5 shrink-0">
                          {members.map((m) => (
                            <span
                              key={m.id}
                              className="w-4 h-4 rounded-full ring-1 ring-[#141416] flex items-center justify-center text-[8px] font-bold text-white"
                              style={{ backgroundColor: m.accentColor || '#10B981' }}
                            >
                              {m.name.slice(0, 1).toUpperCase()}
                            </span>
                          ))}
                        </span>
                        {renamingGroupId === grp.id ? (
                          <input
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            onBlur={() => {
                              if (renameValue.trim()) onRenameGroup?.(grp.id, renameValue.trim());
                              setRenamingGroupId(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                if (renameValue.trim()) onRenameGroup?.(grp.id, renameValue.trim());
                                setRenamingGroupId(null);
                              }
                              if (e.key === 'Escape') setRenamingGroupId(null);
                            }}
                            className="min-w-0 flex-1 bg-[#111113] border border-[#3A3A44] rounded px-1.5 py-0.5 text-[12px] text-white focus:outline-none"
                          />
                        ) : (
                          <span className="min-w-0 flex-1">
                            <span className={`block text-[12.5px] font-medium truncate ${
                              isActive ? 'text-white' : 'text-[#D4D4D8]'
                            }`}>
                              {grp.name}
                            </span>
                            <span className="block text-[11px] text-[#71717A] tabular-nums">
                              {grp.agentIds.length} agents
                            </span>
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={`Group options for ${grp.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setGroupMenuId((prev) => (prev === grp.id ? null : grp.id));
                        }}
                        className="w-7 h-7 mr-1 rounded-md flex items-center justify-center text-[#8E8E98] hover:text-white hover:bg-[#2A2A31] opacity-0 group-hover/grp:opacity-100 focus:opacity-100"
                      >
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {groupMenuId === grp.id && (
                      <div className="absolute right-1 top-9 z-40 w-[168px] rounded-xl bg-[#1D1D21] border border-[#2E2E35] shadow-2xl py-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onPinGroup?.(grp.id);
                            setGroupMenuId(null);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-[12.5px] text-[#D4D4D8] hover:bg-[#26262C]"
                        >
                          <Pin className="w-3.5 h-3.5" />
                          Pin
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onShareGroup?.(grp.id);
                            setGroupMenuId(null);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-[12.5px] text-[#D4D4D8] hover:bg-[#26262C]"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          Share session
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingGroupId(grp.id);
                            setRenameValue(grp.name);
                            setGroupMenuId(null);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-[12.5px] text-[#D4D4D8] hover:bg-[#26262C]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteGroup?.(grp.id);
                            setGroupMenuId(null);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-[12.5px] text-[#F87171] hover:bg-[#2A1A1A]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        )}
      </div>

      {/* Bottom Desktop Card + Account Bar */}
      <div className="px-3 pb-3 pt-2 space-y-2.5">
        <button
          type="button"
          onClick={() => setLocale(locale === 'en' ? 'zh' : 'en')}
          className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[12px] text-[#71717A] hover:bg-[#1E1E22] hover:text-[#D4D4D8] transition-colors"
          title={t('Switch interface language', '切换界面语言')}
        >
          <span className="flex items-center gap-1.5">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
            </svg>
            <span>{t('Interface language', '界面语言')}</span>
          </span>
          <span className="font-medium text-[#A1A1AA]">{locale === 'en' ? 'English' : '中文'}</span>
        </button>
        <button
          type="button"
          onClick={onOpenDesktopModal}
          className="w-full rounded-xl bg-[#181B1A] border border-[#24322B] hover:border-[#314A3E] px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#E4E4E7]">
              <Monitor className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
              <span className="truncate">Get desktop app</span>
            </div>
            <p className="text-[11px] text-[#71717A] mt-0.5 leading-snug">
              Get more work done on your local computer
            </p>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
        </button>

        {/* Account footer with popover menu */}
        {!signedIn && (
          <div className="px-3 pb-3">
            <p className="mb-2 text-[12px] text-[#71717A] dark:text-[#8E8E98]">{t('Sign in to get your daily free credits', '登录即可获得每日免费额度')}</p>
            <button
              type="button"
              onClick={onOpenLogin}
              disabled={!authReady}
              className="w-full h-10 rounded-full bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[13.5px] font-medium hover:opacity-90 disabled:opacity-60 transition-opacity"
            >
              {t('Sign in / Sign up', '登录 / 注册')}
            </button>
          </div>
        )}
        {signedIn && (
        <div className="relative" ref={accountRef}>
          {accountOpen && (
            <div className="absolute bottom-full left-0 mb-2 w-[264px] rounded-2xl bg-white dark:bg-[#18181B] border border-[#E5E7EB] dark:border-[#2E2E34] shadow-2xl p-2 z-50">
              {/* Plan meter */}
              <div className="rounded-xl bg-[#F4F4F4] dark:bg-[#202025] border border-[#E5E7EB] dark:border-[#2C2C33] p-3 mb-1.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13px] font-semibold text-[#111827] dark:text-white">{profile.plan}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      onOpenAccountModal('plan');
                    }}
                    className="text-[11px] font-medium text-[#27272A] dark:text-[#D4D4D8] bg-white dark:bg-[#2B2B32] hover:bg-[#E5E7EB] dark:hover:bg-[#35353E] px-2 py-0.5 rounded-md border border-[#E5E7EB] dark:border-transparent transition-colors"
                  >
                    View details
                  </button>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E5E7EB] dark:bg-[#303038] overflow-hidden mb-1.5">
                  <div
                    className="h-full bg-[#1EAD6F] dark:bg-[#10B981] rounded-full transition-all"
                    style={{ width: `${Math.max(4, creditPct)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#52525B] dark:text-[#9CA3AF] tabular-nums">
                  <span>
                    {profile.creditsUsed} / {profile.creditsLimit} Runs ({creditPct}%)
                  </span>
                  <ChevronRight className="w-3 h-3" />
                </div>
              </div>

              {/* Light / Dark theme toggle */}
              <button
                type="button"
                onClick={onToggleTheme}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] text-[#27272A] dark:text-[#E4E4E7] hover:bg-[#F4F4F4] dark:hover:bg-[#24242A]"
              >
                <span className="flex items-center gap-2.5">
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#1EAD6F]" />
                  )}
                  <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
                </span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#ECEEF0] dark:bg-[#2A2A32] text-[#52525B] dark:text-[#A1A1AA]">
                  {theme === 'dark' ? 'Dark' : 'Light'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrefOpen((prev) => !prev);
                  setPrefSub(null);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] text-[#27272A] dark:text-[#E4E4E7] hover:bg-[#F4F4F4] dark:hover:bg-[#24242A]"
              >
                <span className="flex items-center gap-2.5">
                  <SlidersHorizontal className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA]" />
                  Preference
                </span>
                <ChevronRight className={`w-3.5 h-3.5 text-[#71717A] transition-transform ${prefOpen ? 'rotate-90' : ''}`} />
              </button>
              {prefOpen && (
                <div className="pl-6 pr-1 pb-1 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setPrefSub(prefSub === 'language' ? null : 'language')}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#F4F4F4] dark:hover:bg-[#24242A]"
                  >
                    <span>Language</span>
                    <span className="text-[11px] text-[#71717A]">{locale === 'zh' ? '简体中文' : 'English'}</span>
                  </button>
                  {prefSub === 'language' && (
                    <div className="rounded-lg border border-[#E5E7EB] dark:border-[#2E2E34] p-1 space-y-0.5">
                      {([
                        { code: 'en', label: 'English' },
                        { code: 'zh', label: '简体中文' },
                      ] as const).map((item) => (
                        <button
                          key={item.code}
                          type="button"
                          onClick={() => setLocale(item.code)}
                          className={`w-full text-left px-2 py-1.5 rounded-md text-[12.5px] ${
                            locale === item.code
                              ? 'bg-[#E6F6EE] dark:bg-[#1D2A24] text-[#158052] dark:text-[#34D399] font-medium'
                              : 'text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#F4F4F4] dark:hover:bg-[#24242A]'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setPrefSub(prefSub === 'currency' ? null : 'currency')}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#F4F4F4] dark:hover:bg-[#24242A]"
                  >
                    <span>Currency</span>
                    <span className="text-[11px] text-[#71717A]">{currency}</span>
                  </button>
                  {prefSub === 'currency' && (
                    <div className="rounded-lg border border-[#E5E7EB] dark:border-[#2E2E34] p-1 space-y-0.5 max-h-[180px] overflow-y-auto">
                      {[
                        ['USD', 'US Dollar'],
                        ['CNY', 'Chinese Yuan'],
                        ['EUR', 'Euro'],
                        ['JPY', 'Japanese Yen'],
                        ['KRW', 'Korean Won'],
                        ['INR', 'Indian Rupee'],
                        ['CHF', 'Swiss Franc'],
                        ['CAD', 'Canadian Dollar'],
                      ].map(([code, label]) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => pickCurrency(code)}
                          className={`w-full text-left px-2 py-1.5 rounded-md text-[12px] ${
                            currency === code
                              ? 'bg-[#E6F6EE] dark:bg-[#1D2A24] text-[#158052] dark:text-[#34D399] font-medium'
                              : 'text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#F4F4F4] dark:hover:bg-[#24242A]'
                          }`}
                        >
                          {code} - {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setAccountOpen(false);
                  onSelectSection('tutorials');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[#27272A] dark:text-[#E4E4E7] hover:bg-[#F4F4F4] dark:hover:bg-[#24242A]"
              >
                <PlaySquare className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA]" />
                <span>Video Tutorials</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccountOpen(false);
                  onOpenDesktopModal();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[#27272A] dark:text-[#E4E4E7] hover:bg-[#F4F4F4] dark:hover:bg-[#24242A]"
              >
                <Monitor className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA]" />
                <span>Get desktop app</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccountOpen(false);
                  onOpenAccountModal('help');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[#27272A] dark:text-[#E4E4E7] hover:bg-[#F4F4F4] dark:hover:bg-[#24242A]"
              >
                <HelpCircle className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA]" />
                <span>Help Center</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccountOpen(false);
                  onOpenAccountModal('settings');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[#27272A] dark:text-[#E4E4E7] hover:bg-[#F4F4F4] dark:hover:bg-[#24242A]"
              >
                <Settings className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA]" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccountOpen(false);
                  onOpenAccountModal('about');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[#27272A] dark:text-[#E4E4E7] hover:bg-[#F4F4F4] dark:hover:bg-[#24242A]"
              >
                <Info className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA]" />
                <span>About FS Marketing</span>
              </button>
              <div className="my-1 border-t border-[#EEEEEE] dark:border-[#2A2A31]" />
              <button
                type="button"
                onClick={() => {
                  setAccountOpen(false);
                  onOpenAuthModal();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[#158052] dark:text-[#34D399] hover:bg-[#E7F7F0] dark:hover:bg-[#192822]"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in / Register</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccountOpen(false);
                  onSignOut();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[#DC2626] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#24242A]"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </div>
          )}

          <div
            onClick={() => setAccountOpen((prev) => !prev)}
            className="flex items-center justify-between gap-2 px-1 py-1 rounded-xl hover:bg-[#1E1E22] cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-full bg-[#00A66C] text-white font-semibold text-xs flex items-center justify-center shrink-0">
                {profile.name[0]?.toUpperCase() || 'C'}
              </div>
              <span className="text-[13px] font-medium text-[#E4E4E7] truncate">
                {profile.name}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenAccountModal('plan');
                }}
                className="px-2.5 py-1 rounded-full bg-[#00A66C] hover:bg-[#059669] text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
              >
                Upgrade
              </button>
              <ChevronUp className={`w-3.5 h-3.5 text-[#71717A] transition-transform ${accountOpen ? 'rotate-180' : ''}`} />
            </div>
          </div>
        </div>
        )}
      </div>
    </aside>
  );
}
