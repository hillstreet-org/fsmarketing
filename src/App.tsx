import { useEffect, useRef, useState } from 'react';
import { Menu } from 'lucide-react';
import { INITIAL_WORKSPACE_STATE } from './data/seed';
import { normalizeModel } from './lib/models';
import { t } from './lib/i18n';
import type {
  Agent,
  ChannelBot,
  ChatMessage,
  ConnectorItem,
  KnowledgeDoc,
  NavSection,
  PluginItem,
  PluginsSubTab,
  TaskOutput,
  TaskThread,
  ToolCall,
  WorkspaceState,
} from './types';
import { Sidebar } from './components/Sidebar';
import { ChatWorkspace } from './components/ChatWorkspace';
import { AgentsView } from './components/AgentsView';
import { PluginsHub } from './components/PluginsHub';
import { KnowledgeView } from './components/KnowledgeView';
import { ChannelsView } from './components/ChannelsView';
import { SourcingView } from './components/SourcingView';
import { DesignView } from './components/DesignView';
import { MessagesView } from './components/MessagesView';
import { TradeToolsView, type TradeToolTab } from './components/TradeToolsView';
import { TutorialsView } from './components/TutorialsView';
import { AgentHubView } from './components/AgentHubView';
import { SignedOutLanding } from './components/SignedOutLanding';
import { LoginModal } from './components/LoginModal';
import { SSOCallback } from './components/SSOCallback';
import { useAuth, useClerk, useUser } from '@clerk/react';
import type { ComposerAttachment } from './components/Composer';
import {
  AccountModal,
  CreateGroupModal,
  CustomizeSidebarModal,
  DesktopModal,
} from './components/WorkspaceModals';
import { SettingsView } from './components/SettingsView';
import { DocsView } from './components/DocsView';

const STORAGE_KEY = 'accio-work-workspace-v1';
const THEME_KEY = 'fsmarketing-theme';

function loadInitialTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

function mergeWorkspaceState(parsed: Partial<WorkspaceState>): WorkspaceState {
  const existingSkills = Array.isArray(parsed.skills) ? parsed.skills : [];
  const existingSkillIds = new Set(existingSkills.map((s) => s.id));
  const missingSkills = INITIAL_WORKSPACE_STATE.skills.filter((s) => !existingSkillIds.has(s.id));
  const savedSkillEnabled = new Map(existingSkills.map((s) => [s.id, s.enabled]));
  const reconciledSkills = INITIAL_WORKSPACE_STATE.skills.map((s) => {
    const saved = savedSkillEnabled.get(s.id);
    return saved === undefined ? s : { ...s, enabled: saved };
  });

  const existingPlugins = Array.isArray(parsed.plugins) ? parsed.plugins : [];
  const existingPluginIds = new Set(existingPlugins.map((p) => p.id));
  const missingPlugins = INITIAL_WORKSPACE_STATE.plugins.filter((p) => !existingPluginIds.has(p.id));

  const savedPinned = Array.isArray(parsed.pinnedMoreItems) ? parsed.pinnedMoreItems : undefined;
  const pinnedMoreItems =
    savedPinned && savedPinned.length > 0
      ? savedPinned
      : INITIAL_WORKSPACE_STATE.pinnedMoreItems;

  return {
    ...INITIAL_WORKSPACE_STATE,
    ...parsed,
    model: normalizeModel(parsed.model),
    skills: reconciledSkills,
    plugins: [...existingPlugins, ...missingPlugins],
    pinnedMoreItems,
    profile: {
      ...INITIAL_WORKSPACE_STATE.profile,
      ...(parsed.profile || {}),
    },
  };
}

function loadLocalWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
      if (parsed && Array.isArray(parsed.agents) && Array.isArray(parsed.plugins)) {
        return mergeWorkspaceState(parsed);
      }
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_WORKSPACE_STATE;
}

export default function App() {
  const [state, setState] = useState<WorkspaceState>(loadLocalWorkspace);
  const [hydrated, setHydrated] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>(() => {
    if (typeof window === 'undefined') return 'new-task';
    const path = window.location.pathname;
    if (path.startsWith('/help')) return 'docs';
    const known: NavSection[] = [
      'agents',
      'plugins',
      'messages',
      'design',
      'sourcing',
      'knowledge',
      'channels',
      'trade-tools',
      'tutorials',
      'agenthub',
      'docs',
    ];
    const fromPath = path.replace(/^\/+/, '').split('/')[0] as NavSection;
    if (known.includes(fromPath)) return fromPath;
    const view = new URLSearchParams(window.location.search).get('view') as NavSection | null;
    if (view && known.includes(view)) return view;
    return 'new-task';
  });
  const [pluginsSubTab, setPluginsSubTab] = useState<PluginsSubTab>('plugins');
  const [tradeToolTab, setTradeToolTab] = useState<TradeToolTab>('cbm');
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Theme & Modals
  const [theme, setTheme] = useState<'dark' | 'light'>(loadInitialTheme);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [customizeSidebarOpen, setCustomizeSidebarOpen] = useState(false);
  const [desktopModalOpen, setDesktopModalOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const { isSignedIn, isLoaded: authLoaded, getToken } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const signedIn = Boolean(isSignedIn);

  // Mirror the Clerk profile onto the workspace profile once signed in.
  useEffect(() => {
    if (!user) return;
    const email = user.primaryEmailAddress?.emailAddress || '';
    const name =
      user.fullName || user.username || (email ? email.split('@')[0] : '') || 'Member';
    setState((prev) =>
      prev.profile.name === name && prev.profile.email === email
        ? prev
        : { ...prev, profile: { ...prev.profile, name, email } }
    );
  }, [user]);

  // Complete the OAuth redirect handshake before rendering the workspace.
  const [oauthCallback, setOauthCallback] = useState(
    () => typeof window !== 'undefined' && window.location.pathname === '/sso-callback'
  );
  useEffect(() => {
    if (!oauthCallback) return;
    const timer = window.setTimeout(() => setOauthCallback(false), 15000);
    return () => window.clearTimeout(timer);
  }, [oauthCallback]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountTab, setAccountTab] = useState<
    'plan' | 'settings' | 'about' | 'help' | 'tutorials' | 'preferences' | null
  >(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Streaming state
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingAgentName, setStreamingAgentName] = useState('');
  const [streamingReasoning, setStreamingReasoning] = useState<string[]>([]);
  const [streamingToolCalls, setStreamingToolCalls] = useState<ToolCall[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  // Lightweight toast
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2400);
  };

  // Hydrate from server persistence if present
  useEffect(() => {
    let active = true;
    fetch('/api/workspace')
      .then((res) => res.json())
      .then((json) => {
        if (active && json?.exists && json?.data && Array.isArray(json.data.agents)) {
          setState(mergeWorkspaceState(json.data as Partial<WorkspaceState>));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Persist to localStorage & server JSON
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
    if (!hydrated) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      fetch('/api/workspace', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
      }).catch(() => {});
    }, 600);
  }, [state, hydrated]);

  const activeThread = state.threads.find((t) => t.id === activeThreadId) || null;

  const stopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setStreamingText('');
    setStreamingReasoning([]);
  };

  const appendMessage = (threadId: string, message: ChatMessage) => {
    setState((prev) => ({
      ...prev,
      threads: prev.threads.map((t) =>
        t.id === threadId
          ? { ...t, messages: [...t.messages, message], updatedAt: new Date().toISOString() }
          : t
      ),
    }));
  };

  const sendMessage = async (prompt: string, attachments: ComposerAttachment[]) => {
    const trimmed = prompt.trim();
    if (!trimmed && attachments.length === 0) return;

    let targetThreadId = activeSection === 'chat' ? activeThreadId : null;
    let targetThread = state.threads.find((t) => t.id === targetThreadId) || null;

    if (!targetThread) {
      const selectedAgent =
        state.agents.find((a) => a.id === state.selectedAgentId) || state.agents[0];
      targetThreadId = `thread-${Date.now()}`;
      targetThread = {
        id: targetThreadId,
        title: (trimmed || attachments[0]?.name || 'New task').slice(0, 48),
        mode: 'agent',
        agentId: selectedAgent.id,
        linkedStore: state.linkedStore,
        messages: [],
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        threads: [targetThread!, ...prev.threads],
      }));
      setActiveThreadId(targetThreadId);
      setActiveSection('chat');
    }

    const userMsg: ChatMessage = {
      id: `m-${Date.now()}-u`,
      role: 'user',
      content: trimmed || `Analyze attached file(s): ${attachments.map((a) => a.name).join(', ')}`,
      createdAt: new Date().toISOString(),
      attachments: attachments.map((a) => ({
        name: a.name,
        size: a.size,
        mimeType: a.mimeType,
      })),
    };

    const priorHistory = targetThread.messages.map((m) => ({
      role: m.role,
      content: m.content,
      agentName: m.agentName,
    }));

    appendMessage(targetThreadId!, userMsg);
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        creditsUsed: prev.profile.creditsUsed + 1,
      },
    }));

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);
    setStreamingText('');
    setStreamingReasoning([]);

    try {
      // Multi-agent Group orchestration
      if (targetThread.mode === 'group' && targetThread.groupId) {
        const grp = state.groups.find((g) => g.id === targetThread!.groupId);
        const grpAgents = (grp?.agentIds || [])
          .map((aid) => state.agents.find((a) => a.id === aid))
          .filter(Boolean) as Agent[];

        const groupToken = await getToken().catch(() => null);
        const res = await fetch('/api/group/stream', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(groupToken ? { Authorization: `Bearer ${groupToken}` } : {}),
          },
          signal: controller.signal,
          body: JSON.stringify({
            message: userMsg.content,
            groupName: grp?.name || 'Agent Group',
            agents: grpAgents,
            history: priorHistory,
          }),
        });

        const reader = res.body?.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (reader) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split('\n\n');
          buffer = events.pop() || '';
          for (const rawEvent of events) {
            const eventMatch = rawEvent.match(/^event:\s*(.+)$/m);
            const dataMatch = rawEvent.match(/^data:\s*(.+)$/m);
            if (!eventMatch || !dataMatch) continue;
            const eventType = eventMatch[1].trim();
            const payload = JSON.parse(dataMatch[1]);
            if (eventType === 'agent_start') {
              setStreamingAgentName(payload.agentName);
            } else if (eventType === 'agent_done') {
              appendMessage(targetThreadId!, {
                id: `m-${Date.now()}-${payload.agentId}`,
                role: 'assistant',
                agentId: payload.agentId,
                agentName: payload.agentName,
                content: payload.output || payload.text || '',
                durationSec: payload.durationSec,
                durationMs: payload.durationMs,
                requestId: payload.requestId,
                reasoningSteps: payload.reasoningSteps,
                toolCalls: payload.toolCalls || [],
                createdAt: new Date().toISOString(),
              });
            } else if (eventType === 'error') {
              appendMessage(targetThreadId!, {
                id: `m-${Date.now()}-err`,
                role: 'assistant',
                content: payload.message,
                error: true,
                createdAt: new Date().toISOString(),
              });
            }
          }
        }
        return;
      }

      // Single-agent SSE streaming
      const agent =
        state.agents.find((a) => a.id === targetThread!.agentId) || state.agents[0];
      setStreamingAgentName(agent.name);

      // Clerk session JWT lets the agent's MCP tools reach the signed-in workspace data.
      const sessionToken = await getToken().catch(() => null);
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
        },
        signal: controller.signal,
        body: JSON.stringify({
          message: userMsg.content,
          history: priorHistory,
          agent,
          enabledPlugins: state.plugins
            .filter((p) => p.installed && p.enabled)
            .map((p) => p.name),
          activeSkills: state.skills.filter((s) => s.enabled).map((s) => s.name),
          kbDocs: state.knowledgeEnabledForAll
            ? state.knowledgeBase.filter((d) => d.enabled)
            : [],
          attachments,
          linkedStore: state.linkedStore,
          model: state.model,
        }),
      });

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (reader) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const rawEvent of events) {
          const eventMatch = rawEvent.match(/^event:\s*(.+)$/m);
          const dataMatch = rawEvent.match(/^data:\s*(.+)$/m);
          if (!eventMatch || !dataMatch) continue;
          const eventType = eventMatch[1].trim();
          const payload = JSON.parse(dataMatch[1]);

          if (eventType === 'reasoning' || eventType === 'tool_start') {
            setStreamingReasoning(payload.steps || []);
            setStreamingToolCalls(payload.toolCalls || []);
          } else if (eventType === 'delta') {
            setStreamingText(payload.text || '');
          } else if (eventType === 'done') {
            appendMessage(targetThreadId!, {
              id: `m-${Date.now()}-a`,
              role: 'assistant',
              agentId: agent.id,
              agentName: agent.name,
              content: payload.text || '',
              followUps: payload.followUps || [],
              sources: payload.sources || [],
              durationSec: payload.durationSec,
              durationMs: payload.durationMs,
              toolMs: payload.toolMs,
              requestId: payload.requestId,
              reasoningSteps: payload.reasoningSteps,
              toolCalls: payload.toolCalls || [],
              createdAt: new Date().toISOString(),
            });
          } else if (eventType === 'error') {
            appendMessage(targetThreadId!, {
              id: `m-${Date.now()}-err`,
              role: 'assistant',
              agentId: agent.id,
              agentName: agent.name,
              content: payload.message || 'Unable to reach AI service.',
              reasoningSteps: payload.reasoningSteps,
              toolCalls: payload.toolCalls || [],
              requestId: payload.requestId,
              error: true,
              createdAt: new Date().toISOString(),
            });
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        appendMessage(targetThreadId!, {
          id: `m-${Date.now()}-err`,
          role: 'assistant',
          content: 'Connection interrupted while streaming response. Please try again.',
          error: true,
          createdAt: new Date().toISOString(),
        });
      }
    } finally {
      setIsStreaming(false);
      setStreamingText('');
      setStreamingReasoning([]);
      setStreamingToolCalls([]);
      abortRef.current = null;
    }
  };

  // Handlers
  const togglePlugin = (id: string) => {
    setState((prev) => ({
      ...prev,
      plugins: prev.plugins.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p)),
    }));
  };

  const toggleSkill = (id: string) => {
    setState((prev) => ({
      ...prev,
      skills: prev.skills.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
    }));
  };

  const saveToOutputs = (title: string, content: string, agentName?: string) => {
    const newOut: TaskOutput = {
      id: `out-${Date.now()}`,
      name: title,
      type: /script/i.test(title) ? 'Script' : /rfq|sourcing/i.test(title) ? 'Report' : 'Document',
      sizeBytes: new Blob([content]).size,
      content,
      modifiedAt: new Date().toISOString(),
      agentName,
    };
    setState((prev) => ({
      ...prev,
      taskOutputs: [newOut, ...prev.taskOutputs],
    }));
    showToast(`Saved "${title}" to Task Outputs`);
  };

  const handleOpenAgentChat = (agentId: string) => {
    setState((prev) => ({ ...prev, selectedAgentId: agentId }));
    setActiveThreadId(null);
    setActiveSection('new-task');
    setMobileMenuOpen(false);
  };

  const handleCreateGroup = (name: string, description: string, agentIds: string[]) => {
    const groupId = `grp-${Date.now()}`;
    const threadId = `thread-grp-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      groups: [
        { id: groupId, name, description, agentIds, createdAt: new Date().toISOString() },
        ...prev.groups,
      ],
      threads: [
        {
          id: threadId,
          title: name,
          mode: 'group',
          groupId,
          linkedStore: prev.linkedStore,
          updatedAt: new Date().toISOString(),
          messages: [
            {
              id: `m-${Date.now()}-intro`,
              role: 'assistant',
              agentId: agentIds[0],
              agentName: name,
              content: `Group room **${name}** is ready with **${agentIds.length} agents**. Send a prompt below and each specialist will respond in turn.`,
              createdAt: new Date().toISOString(),
            },
          ],
        },
        ...prev.threads,
      ],
    }));
    setActiveThreadId(threadId);
    setActiveSection('chat');
    showToast(`Created group "${name}"`);
  };

  const sidebarProps = {
    activeSection,
    onSelectSection: (section: NavSection) => {
      if (section === 'new-task') setActiveThreadId(null);
      setActiveSection(section);
      setMobileMenuOpen(false);
    },
    collapsed: sidebarCollapsed,
    onToggleCollapse: () => setSidebarCollapsed((c) => !c),
    agents: state.agents,
    groups: state.groups,
    threads: state.threads,
    activeThreadId,
    onSelectThread: (threadId: string) => {
      setActiveThreadId(threadId);
      setActiveSection('chat');
      setMobileMenuOpen(false);
    },
    onDeleteThread: (threadId: string) => {
      setState((prev) => ({
        ...prev,
        threads: prev.threads.filter((t) => t.id !== threadId),
      }));
      if (activeThreadId === threadId) {
        setActiveThreadId(null);
        setActiveSection('new-task');
      }
    },
    onOpenAgentChat: handleOpenAgentChat,
    onOpenCreateGroup: () => setCreateGroupOpen(true),
    onRenameGroup: (id: string, name: string) => {
      setState((prev) => ({
        ...prev,
        groups: prev.groups.map((g) => (g.id === id ? { ...g, name } : g)),
      }));
      showToast('Group renamed');
    },
    onDeleteGroup: (id: string) => {
      setState((prev) => ({ ...prev, groups: prev.groups.filter((g) => g.id !== id) }));
      showToast('Group deleted');
    },
    onPinGroup: (id: string) => {
      setState((prev) => {
        const target = prev.groups.find((g) => g.id === id);
        if (!target) return prev;
        return { ...prev, groups: [target, ...prev.groups.filter((g) => g.id !== id)] };
      });
      showToast('Group pinned to top');
    },
    onShareGroup: (id: string) => {
      const url = `${window.location.origin}/?group=${encodeURIComponent(id)}`;
      navigator.clipboard?.writeText(url).catch(() => {});
      showToast('Session link copied');
    },
    pinnedMoreItems: state.pinnedMoreItems,
    onOpenCustomizeSidebar: () => setCustomizeSidebarOpen(true),
    onOpenDesktopModal: () => setDesktopModalOpen(true),
    onOpenAccountModal: (tab: typeof accountTab) => {
      if (tab === 'settings') {
        setAccountTab(null);
        setSettingsOpen(true);
        return;
      }
      setAccountTab(tab);
    },
    onOpenAuthModal: () => setLoginOpen(true),
    signedIn,
    authReady: authLoaded,
    onOpenLogin: () => setLoginOpen(true),
    onSignOut: () => {
      void signOut({ redirectUrl: '/' });
    },
    theme,
    onToggleTheme: () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark')),
    profile: state.profile,
  };

  if (oauthCallback) {
    return <SSOCallback />;
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-white text-[#222222] dark:bg-[#0E0E0F] dark:text-[#F4F4F5]">
      {/* Desktop Sidebar */}
      <div className="hidden md:flex h-full">
        <Sidebar {...sidebarProps} />
      </div>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="h-full shadow-2xl">
            <Sidebar {...sidebarProps} collapsed={false} onToggleCollapse={() => setMobileMenuOpen(false)} />
          </div>
          <div className="flex-1 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Mobile top header */}
        <div className="md:hidden h-12 px-4 border-b border-[#EEEEEE] dark:border-[#222226] bg-[#F4F4F4] dark:bg-[#141416] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="p-1.5 rounded-lg text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#E4E4E7] dark:hover:bg-[#222227]"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-[15px] text-[#111827] dark:text-white">FS Marketing</span>
          <span className="w-8" />
        </div>

        {activeSection === 'new-task' && !signedIn && (
          <SignedOutLanding
            onRequireLogin={() => setLoginOpen(true)}
            model={state.model}
            onChangeModel={(model) => setState((prev) => ({ ...prev, model }))}
          />
        )}

        {(activeSection === 'new-task' || activeSection === 'chat') &&
          (activeSection === 'chat' || signedIn) && (
          <ChatWorkspace
            mode={activeSection}
            thread={activeThread}
            agents={state.agents}
            groups={state.groups}
            selectedAgentId={state.selectedAgentId}
            onSelectAgent={(id) => setState((prev) => ({ ...prev, selectedAgentId: id }))}
            plugins={state.plugins}
            skills={state.skills}
            connectors={state.connectors}
            knowledgeBase={state.knowledgeBase}
            linkedStore={state.linkedStore}
            onChangeLinkedStore={(linkedStore) => setState((prev) => ({ ...prev, linkedStore }))}
            model={state.model}
            onChangeModel={(model) => setState((prev) => ({ ...prev, model }))}
            onTogglePlugin={togglePlugin}
            onToggleSkill={toggleSkill}
            onManagePlugins={() => {
              setPluginsSubTab('plugins');
              setActiveSection('plugins');
            }}
            onManageSkills={() => {
              setPluginsSubTab('skills');
              setActiveSection('plugins');
            }}
            onOpenKnowledge={() => setActiveSection('knowledge')}
            onOpenAgents={() => setActiveSection('agents')}
            onOpenDesktopModal={() => setDesktopModalOpen(true)}
            onOpenPlanModal={() => setAccountTab('plan')}
            onSendMessage={sendMessage}
            onStopStream={stopStream}
            isStreaming={isStreaming}
            streamingText={streamingText}
            streamingAgentName={streamingAgentName}
            streamingReasoning={streamingReasoning}
            streamingToolCalls={streamingToolCalls}
            onFeedback={(threadId, messageId, value) => {
              setState((prev) => ({
                ...prev,
                threads: prev.threads.map((t) =>
                  t.id === threadId
                    ? {
                        ...t,
                        messages: t.messages.map((m) =>
                          m.id === messageId
                            ? { ...m, feedback: m.feedback === value ? null : value }
                            : m
                        ),
                      }
                    : t
                ),
              }));
            }}
            onSaveToOutputs={saveToOutputs}
            onForkThread={(threadId) => {
              const source = state.threads.find((t) => t.id === threadId);
              if (!source) return;
              const copy: TaskThread = {
                ...source,
                id: `thread-fork-${Date.now()}`,
                title: `${source.title.slice(0, 38)} (fork)`,
                updatedAt: new Date().toISOString(),
              };
              setState((prev) => ({ ...prev, threads: [copy, ...prev.threads] }));
              setActiveThreadId(copy.id);
              showToast('Forked conversation');
            }}
            profileCreditsUsed={state.profile.creditsUsed}
            profileCreditsLimit={state.profile.creditsLimit}
          />
        )}

        {activeSection === 'agents' && (
          <AgentsView
            agents={state.agents}
            groups={state.groups}
            onChatWithAgent={handleOpenAgentChat}
            onCreateAgent={(payload) => {
              const newAgent: Agent = {
                ...payload,
                id: `agent-${Date.now()}`,
                verified: false,
                installed: true,
                featured: false,
              };
              setState((prev) => ({ ...prev, agents: [newAgent, ...prev.agents] }));
              showToast(`Created agent "${newAgent.name}"`);
            }}
            onToggleInstallAgent={(agentId) => {
              setState((prev) => ({
                ...prev,
                agents: prev.agents.map((a) =>
                  a.id === agentId ? { ...a, installed: !a.installed } : a
                ),
              }));
            }}
            onOpenCreateGroup={() => setCreateGroupOpen(true)}
            onOpenDesign={() => setActiveSection('design')}
            plugins={state.plugins}
            skills={state.skills}
          />
        )}

        {activeSection === 'plugins' && (
          <PluginsHub
            subTab={pluginsSubTab}
            onChangeSubTab={setPluginsSubTab}
            plugins={state.plugins}
            skills={state.skills}
            connectors={state.connectors}
            onTogglePlugin={togglePlugin}
            onUpdateSkill={(id) => {
              setState((prev) => ({
                ...prev,
                skills: prev.skills.map((sk) =>
                  sk.id === id ? { ...sk, updateAvailable: false } : sk
                ),
              }));
              showToast('Skill updated');
            }}
            onInstallPlugin={(id) => {
              setState((prev) => ({
                ...prev,
                plugins: prev.plugins.map((p) =>
                  p.id === id ? { ...p, installed: true, enabled: true } : p
                ),
              }));
            }}
            onAddPlugin={(payload) => {
              const plugin: PluginItem = {
                ...payload,
                id: `plg-${Date.now()}`,
                installed: true,
                enabled: true,
              };
              setState((prev) => ({ ...prev, plugins: [plugin, ...prev.plugins] }));
              showToast(`Installed "${plugin.name}"`);
            }}
            onCompletePluginAuth={(id) => {
              setState((prev) => ({
                ...prev,
                plugins: prev.plugins.map((p) =>
                  p.id === id ? { ...p, authConnected: true, enabled: true } : p
                ),
              }));
              showToast('Plugin authorization updated');
            }}
            onChatWithPlugin={(plugin) => {
              setActiveThreadId(null);
              setActiveSection('new-task');
              showToast(`Ready to run with ${plugin.name}`);
            }}
            onToggleSkill={toggleSkill}
            onAddSkill={(payload) => {
              const skill = {
                ...payload,
                id: `sk-local-${Date.now()}`,
                enabled: true,
              };
              setState((prev) => ({ ...prev, skills: [skill, ...prev.skills] }));
              showToast(`Installed local skill "${skill.name}"`);
            }}
            onDeleteSkill={(id) => {
              setState((prev) => ({
                ...prev,
                skills: prev.skills.filter((s) => s.id !== id),
              }));
              showToast('Local skill uninstalled');
            }}
            onUpdateConnector={(id: string, patch: Partial<ConnectorItem>) => {
              setState((prev) => ({
                ...prev,
                connectors: prev.connectors.map((c) => (c.id === id ? { ...c, ...patch } : c)),
              }));
              showToast(
                patch.status === 'connected' ? 'Connector linked' : 'Connector disconnected'
              );
            }}
          />
        )}

        {activeSection === 'knowledge' && (
          <KnowledgeView
            knowledgeBase={state.knowledgeBase}
            taskOutputs={state.taskOutputs}
            enabledForAll={state.knowledgeEnabledForAll}
            onToggleEnabledForAll={() =>
              setState((prev) => ({
                ...prev,
                knowledgeEnabledForAll: !prev.knowledgeEnabledForAll,
              }))
            }
            onAddKnowledgeDoc={(doc: Omit<KnowledgeDoc, 'id' | 'updatedAt'>) => {
              setState((prev) => ({
                ...prev,
                knowledgeBase: [
                  { ...doc, id: `kb-${Date.now()}`, updatedAt: new Date().toISOString() },
                  ...prev.knowledgeBase,
                ],
              }));
              showToast(`Added "${doc.name}" to Knowledge Base`);
            }}
            onDeleteKnowledgeDoc={(id) =>
              setState((prev) => ({
                ...prev,
                knowledgeBase: prev.knowledgeBase.filter((d) => d.id !== id),
              }))
            }
            onPromoteOutputToKB={(out) => {
              setState((prev) => ({
                ...prev,
                knowledgeBase: [
                  {
                    id: `kb-${Date.now()}`,
                    name: out.name,
                    type: 'Document',
                    sizeBytes: out.sizeBytes,
                    content: out.content,
                    updatedAt: new Date().toISOString(),
                    enabled: true,
                  },
                  ...prev.knowledgeBase,
                ],
              }));
              showToast(`Uploaded "${out.name}" to Knowledge Base`);
            }}
            onDeleteOutput={(id) =>
              setState((prev) => ({
                ...prev,
                taskOutputs: prev.taskOutputs.filter((o) => o.id !== id),
              }))
            }
          />
        )}

        {activeSection === 'channels' && (
          <ChannelsView
            channels={state.channels}
            agents={state.agents}
            onUpdateChannel={(id: string, patch: Partial<ChannelBot>) => {
              setState((prev) => ({
                ...prev,
                channels: prev.channels.map((c) => (c.id === id ? { ...c, ...patch } : c)),
              }));
            }}
            onAddChannel={(payload) => {
              setState((prev) => ({
                ...prev,
                channels: [
                  ...prev.channels,
                  {
                    ...payload,
                    id: `ch-${Date.now()}`,
                    usersCount: 0,
                    groupsCount: 0,
                    requestsCount: 0,
                  },
                ],
              }));
              showToast(`Added ${payload.name} channel`);
            }}
          />
        )}

        {activeSection === 'sourcing' && (
          <SourcingView
            plugins={state.plugins}
            skills={state.skills}
            knowledgeBase={state.knowledgeBase}
            model={state.model}
            onChangeModel={(model) => setState((prev) => ({ ...prev, model }))}
            onTogglePlugin={togglePlugin}
            onToggleSkill={toggleSkill}
            onManagePlugins={() => {
              setPluginsSubTab('plugins');
              setActiveSection('plugins');
            }}
            onManageSkills={() => {
              setPluginsSubTab('skills');
              setActiveSection('plugins');
            }}
            onOpenKnowledge={() => setActiveSection('knowledge')}
            onSaveToOutputs={saveToOutputs}
          />
        )}

        {activeSection === 'design' && <DesignView onSaveToOutputs={saveToOutputs} />}

        {activeSection === 'trade-tools' && (
          <TradeToolsView
            key={tradeToolTab}
            initialTab={tradeToolTab}
            onSaveToOutputs={saveToOutputs}
          />
        )}

        {activeSection === 'tutorials' && (
          <TutorialsView
            onLaunchTutorial={(mod) => {
              if (mod.target === 'trade-tools' && mod.targetTab) {
                setTradeToolTab(mod.targetTab as TradeToolTab);
              }
              setActiveSection(mod.target);
            }}
          />
        )}

        {activeSection === 'agenthub' && <AgentHubView />}

        {activeSection === 'docs' && <DocsView />}

        {activeSection === 'messages' && (
          <MessagesView
            threads={state.threads}
            agents={state.agents}
            groups={state.groups}
            onOpenThread={(threadId) => {
              setActiveThreadId(threadId);
              setActiveSection('chat');
            }}
            onDeleteThread={(threadId) => {
              setState((prev) => ({
                ...prev,
                threads: prev.threads.filter((t) => t.id !== threadId),
              }));
            }}
            onStartNewTask={() => {
              setActiveThreadId(null);
              setActiveSection('new-task');
            }}
            onSendMessage={(threadId, text) => {
              setState((prev) => ({
                ...prev,
                threads: prev.threads.map((t) =>
                  t.id === threadId
                    ? {
                        ...t,
                        updatedAt: new Date().toISOString(),
                        messages: [
                          ...t.messages,
                          {
                            id: `m-${Date.now()}`,
                            role: 'user' as const,
                            content: text,
                            createdAt: new Date().toISOString(),
                          },
                        ],
                      }
                    : t,
                ),
              }));
            }}
          />
        )}
      </div>

      {/* Modals */}
      <CreateGroupModal
        open={createGroupOpen}
        agents={state.agents}
        onClose={() => setCreateGroupOpen(false)}
        onCreate={handleCreateGroup}
      />

      <CustomizeSidebarModal
        open={customizeSidebarOpen}
        pinned={state.pinnedMoreItems}
        onToggle={(id) =>
          setState((prev) => ({
            ...prev,
            pinnedMoreItems: prev.pinnedMoreItems.includes(id)
              ? prev.pinnedMoreItems.filter((x) => x !== id)
              : [...prev.pinnedMoreItems, id],
          }))
        }
        onReorder={(order) => setState((prev) => ({ ...prev, pinnedMoreItems: order }))}
        onRestore={() =>
          setState((prev) => ({
            ...prev,
            pinnedMoreItems: ['knowledge', 'channels', 'docs', 'agenthub'] as typeof prev.pinnedMoreItems,
          }))
        }
        onClose={() => setCustomizeSidebarOpen(false)}
      />

      <DesktopModal open={desktopModalOpen} onClose={() => setDesktopModalOpen(false)} />

      {settingsOpen && (
        <SettingsView
          profile={state.profile}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onUpdateProfile={(patch) =>
            setState((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }))
          }
          onOpenAuthModal={() => {
            setSettingsOpen(false);
            setLoginOpen(true);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      <AccountModal
        tab={accountTab}
        profile={state.profile}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onOpenAuthModal={() => {
          setAccountTab(null);
          setLoginOpen(true);
        }}
        onUpdateProfile={(patch) =>
          setState((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }))
        }
        onResetWorkspace={() => {
          localStorage.removeItem(STORAGE_KEY);
          setState(INITIAL_WORKSPACE_STATE);
          setActiveThreadId(null);
          setActiveSection('new-task');
          showToast('Workspace reset to defaults');
        }}
        onClose={() => setAccountTab(null)}
      />

      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSignedIn={(name, email, methodLabel) => {
          setState((prev) => ({
            ...prev,
            profile: {
              ...prev.profile,
              name,
              email: email || prev.profile.email,
            },
          }));
          setLoginOpen(false);
          showToast(t(`Signed in (${methodLabel || 'Clerk'})`, `已登录（${methodLabel || 'Clerk'}）`));
        }}
      />

      {/* Subtle Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-[#1D2421] border border-[#2B5242] px-4 py-2.5 text-[13px] text-[#E4E4E7] shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
