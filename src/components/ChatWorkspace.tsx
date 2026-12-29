import { useEffect, useRef, useState } from 'react';
import { MODEL_OPTIONS, type ModelId } from '../lib/models';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Coins,
  Copy,
  Check,
  Download,
  ExternalLink,
  GitFork,
  Layers,
  Monitor,
  PanelRightClose,
  PanelRightOpen,
  Share2,
  SlidersHorizontal,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { ToolCallCard, formatLatency, groupToolCalls } from './ToolCallCard';
import type {
  Agent,
  AgentGroup,
  ConnectorItem,
  KnowledgeDoc,
  PluginItem,
  SkillItem,
  TaskThread,
  ToolCall,
} from '../types';
import { HOME_CATEGORY_PROMPTS } from '../data/seed';
import { AgentAvatar } from './AgentAvatar';
import { Composer, type ComposerAttachment } from './Composer';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatWorkspaceProps {
  mode: 'new-task' | 'chat';
  thread: TaskThread | null;
  agents: Agent[];
  groups: AgentGroup[];
  selectedAgentId: string;
  onSelectAgent: (id: string) => void;
  plugins: PluginItem[];
  skills: SkillItem[];
  connectors: ConnectorItem[];
  knowledgeBase: KnowledgeDoc[];
  linkedStore: string;
  onChangeLinkedStore: (storeId: string) => void;
  model: ModelId;
  onChangeModel: (model: ModelId) => void;
  onTogglePlugin: (id: string) => void;
  onToggleSkill: (id: string) => void;
  onManagePlugins: () => void;
  onManageSkills: () => void;
  onOpenKnowledge: () => void;
  onOpenAgents: () => void;
  onOpenDesktopModal: () => void;
  onOpenPlanModal: () => void;
  onSendMessage: (prompt: string, attachments: ComposerAttachment[]) => void;
  onStopStream: () => void;
  isStreaming: boolean;
  streamingText: string;
  streamingAgentName: string;
  streamingReasoning: string[];
  streamingToolCalls: ToolCall[];
  onFeedback: (threadId: string, messageId: string, value: 'up' | 'down') => void;
  onSaveToOutputs: (title: string, content: string, agentName?: string) => void;
  onForkThread: (threadId: string) => void;
  profileCreditsUsed: number;
  profileCreditsLimit: number;
}

const HOME_TABS = Object.keys(HOME_CATEGORY_PROMPTS);

export function ChatWorkspace({
  mode,
  thread,
  agents,
  groups,
  selectedAgentId,
  onSelectAgent,
  plugins,
  skills,
  connectors,
  knowledgeBase,
  linkedStore,
  onChangeLinkedStore,
  model,
  onChangeModel,
  onTogglePlugin,
  onToggleSkill,
  onManagePlugins,
  onManageSkills,
  onOpenKnowledge,
  onOpenAgents,
  onOpenDesktopModal,
  onOpenPlanModal,
  onSendMessage,
  onStopStream,
  isStreaming,
  streamingText,
  streamingAgentName,
  streamingReasoning,
  streamingToolCalls,
  onFeedback,
  onSaveToOutputs,
  onForkThread,
  profileCreditsUsed,
  profileCreditsLimit,
}: ChatWorkspaceProps) {
  const [draft, setDraft] = useState('');
  const [activeHomeTab, setActiveHomeTab] = useState(HOME_TABS[0]);
  const [linkMenuOpen, setLinkMenuOpen] = useState(false);
  const [expandedReasoning, setExpandedReasoning] = useState<Record<string, boolean>>({});
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [savedMsgId, setSavedMsgId] = useState<string | null>(null);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [sharedNotice, setSharedNotice] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const selectedAgent =
    agents.find((a) => a.id === (thread?.agentId || selectedAgentId)) || agents[0];
  const activeGroup =
    thread?.mode === 'group' ? groups.find((g) => g.id === thread.groupId) : undefined;

  const connectedStores = connectors.filter(
    (c) => c.category === 'Commerce' && c.status === 'connected'
  );

  const quickSwitcherAgents = agents.slice(0, 4);

  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!isStreaming) {
      setElapsed(0);
      return;
    }
    setElapsed(0);
    const timer = setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [isStreaming]);

  useEffect(() => {
    if (mode === 'chat') {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [mode, thread?.messages.length, streamingText]);

  const handleSubmit = (attachments: ComposerAttachment[]) => {
    const prompt = draft.trim();
    if (!prompt && attachments.length === 0) return;
    setDraft('');
    onSendMessage(prompt, attachments);
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedMsgId(id);
    setTimeout(() => setCopiedMsgId(null), 1600);
  };

  const handleSaveOutput = (id: string, title: string, content: string, agentName?: string) => {
    onSaveToOutputs(title, content, agentName);
    setSavedMsgId(id);
    setTimeout(() => setSavedMsgId(null), 1800);
  };

  const handleExportThread = () => {
    if (!thread) return;
    const md = thread.messages
      .map((m) => `### ${m.role === 'user' ? 'You' : m.agentName || 'Agent'}\n\n${m.content}`)
      .join('\n\n---\n\n');
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${thread.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 40) || 'task'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ======================== HOME / NEW TASK VIEW ========================
  if (mode === 'new-task' || !thread) {
    const creditsRemaining = Math.max(0, profileCreditsLimit - profileCreditsUsed);
    const starterPrompts = HOME_CATEGORY_PROMPTS[activeHomeTab] || [];

    return (
      <div className="flex-1 flex flex-col h-full bg-[#0E0E0F] overflow-y-auto">
        {/* Top utility bar matching Screenshot 2 */}
        <div className="flex items-center justify-end gap-2.5 px-6 pt-4 pb-2 shrink-0">
          <button
            type="button"
            onClick={onOpenDesktopModal}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#19191C] border border-[#2F2F36] hover:border-[#42424C] text-[12.5px] font-medium text-[#E4E4E7] transition-colors whitespace-nowrap shrink-0"
          >
            <Monitor className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span>Get desktop app</span>
          </button>
          <button
            type="button"
            onClick={onOpenPlanModal}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#15241E] border border-[#1E4635] hover:border-[#2B664C] text-[12.5px] transition-colors whitespace-nowrap shrink-0"
          >
            <span className="flex items-center gap-1 font-semibold text-[#E4E4E7] tabular-nums">
              <Coins className="w-3.5 h-3.5 text-[#34D399]" />
              {creditsRemaining}
            </span>
            <span className="h-3.5 w-px bg-[#28543F]" />
            <span className="font-medium text-[#34D399]">Pro for $1 + 50% off</span>
          </button>
        </div>

        {/* Centered workspace canvas */}
        <div className="flex-1 flex flex-col items-center justify-center px-6 pb-8 pt-6">
          <div className="w-full max-w-[760px]">
            {/* Agent Quick-Switcher Strip */}
            <div className="flex items-stretch justify-center gap-3 mb-7 flex-wrap sm:flex-nowrap">
              {quickSwitcherAgents.map((agent) => {
                const isSelected = agent.id === selectedAgent.id;
                const cardTint =
                  agent.id === 'design-expert'
                    ? 'rgb(171, 116, 180)'
                    : agent.avatarType === 'accio-mark'
                    ? 'rgb(193, 225, 146)'
                    : undefined;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => onSelectAgent(agent.id)}
                    className={`relative w-[138px] shrink-0 rounded-2xl p-2.5 flex flex-col items-center text-center transition-all overflow-hidden border ${
                      isSelected
                        ? 'bg-[#E7F7F0] dark:bg-[#171B19] border-[#1EAD6F] dark:border-[#00A66C] shadow-[0_0_0_1px_rgba(30,173,111,0.22)]'
                        : 'bg-[#F4F4F4] dark:bg-[#161619] border-[#E5E7EB] dark:border-[#27272C] hover:border-[#C5C8CE] dark:hover:border-[#3A3A42]'
                    }`}
                  >
                    {agent.badge === 'Free' && (
                      <span className="corner-ribbon bg-[#00A66C] text-white">Free</span>
                    )}
                    {agent.badge === 'Low Cost' && (
                      <span className="corner-ribbon bg-[#10B981] text-[#052E16]">Low Cost</span>
                    )}
                    <div
                      className="w-full h-[68px] rounded-xl overflow-hidden bg-[#ECEEF0] dark:bg-[#222227] mb-2 relative"
                      style={cardTint ? { backgroundColor: cardTint } : undefined}
                    >
                      <AgentAvatar agent={agent} size="card" className="rounded-xl" />
                    </div>
                    <span
                      className={`text-[12.5px] font-semibold leading-snug line-clamp-2 ${
                        isSelected ? 'text-[#158052] dark:text-[#34D399]' : 'text-[#222222] dark:text-[#E4E4E7]'
                      }`}
                    >
                      {agent.name}
                    </span>
                    <span className="mt-1 text-[11px] text-[#71717A]">
                      {isSelected ? 'Standing by' : 'Take over'}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={onOpenAgents}
                className="flex items-center justify-center gap-1 px-2.5 text-[13px] font-medium text-[#52525B] dark:text-[#A1A1AA] hover:text-[#111827] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <span>More</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Central Composer */}
            <Composer
              placeholder={`Ask ${selectedAgent.name}...`}
              value={draft}
              onChange={setDraft}
              onSubmit={handleSubmit}
              isStreaming={isStreaming}
              plugins={plugins}
              skills={skills}
              knowledgeBase={knowledgeBase}
              onTogglePlugin={onTogglePlugin}
              onToggleSkill={onToggleSkill}
              onManagePlugins={onManagePlugins}
              onManageSkills={onManageSkills}
              onOpenKnowledge={onOpenKnowledge}
              model={model}
              onChangeModel={onChangeModel}
              helperText="Use the video editing plugin in Design Expert, or switch agents above."
              footerRight={
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setLinkMenuOpen((p) => !p)}
                    className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF] hover:text-white transition-colors"
                  >
                    <span>Linked:</span>
                    <span className="w-4 h-4 rounded-full bg-[#EA580C] text-[9px] font-bold text-white flex items-center justify-center">
                      a
                    </span>
                    <span className="text-[#E4E4E7] font-medium">
                      {linkedStore === 'none'
                        ? 'none'
                        : connectors.find((c) => c.id === linkedStore)?.name || linkedStore}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-[#71717A]" />
                  </button>
                  {linkMenuOpen && (
                    <div className="absolute right-0 bottom-full mb-2 w-48 rounded-xl bg-[#1A1A1E] border border-[#2E2E35] shadow-2xl p-1.5 z-40">
                      <button
                        type="button"
                        onClick={() => {
                          onChangeLinkedStore('none');
                          setLinkMenuOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-lg text-[12.5px] ${
                          linkedStore === 'none' ? 'bg-[#28282F] text-white' : 'text-[#A1A1AA] hover:bg-[#232329]'
                        }`}
                      >
                        none
                      </button>
                      {(connectedStores.length > 0 ? connectedStores : connectors.filter((c) => c.id === 'alibaba' || c.id === 'shopify' || c.id === '1688')).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            onChangeLinkedStore(c.id);
                            setLinkMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-1.5 rounded-lg text-[12.5px] flex items-center justify-between ${
                            linkedStore === c.id ? 'bg-[#28282F] text-white' : 'text-[#D4D4D8] hover:bg-[#232329]'
                          }`}
                        >
                          <span>{c.name}</span>
                          {c.status === 'connected' && (
                            <span className="text-[10px] text-[#34D399]">Linked</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              }
            />

            {/* Category Tabs + Starter Rows matching Screenshot 2 */}
            <div className="mt-10">
              <div className="flex items-center gap-6 overflow-x-auto border-b border-[#EEEEEE] dark:border-[#222226] pb-2.5">
                {HOME_TABS.map((tab) => {
                  const active = tab === activeHomeTab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveHomeTab(tab)}
                      className={`text-[13.5px] font-medium whitespace-nowrap shrink-0 pb-2.5 -mb-[11px] border-b-2 transition-colors ${
                        active
                          ? 'text-[#111827] dark:text-white border-[#111827] dark:border-white'
                          : 'text-[#6B7280] dark:text-[#8E8E98] border-transparent hover:text-[#111827] dark:hover:text-[#D4D4D8]'
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>

              <div className="divide-y divide-[#EEEEEE] dark:divide-[#1E1E22] mt-1">
                {starterPrompts.map((row, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setDraft(row.prompt);
                      onSendMessage(row.prompt, []);
                    }}
                    className="w-full py-3.5 px-2 flex items-center justify-between gap-4 text-left hover:bg-[#F4F4F4] dark:hover:bg-[#151518] rounded-lg transition-colors group"
                  >
                    <span className="text-[13.5px] text-[#3F3F46] dark:text-[#B4B4BE] group-hover:text-[#111827] dark:group-hover:text-white transition-colors truncate">
                      {row.prompt}
                    </span>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[11.5px] text-[#6B7280] dark:text-[#A1A1AA] font-medium hidden sm:inline whitespace-nowrap">
                        {row.pluginLabel}
                      </span>
                      <ArrowUpRight className="w-4 h-4 text-[#71717A] group-hover:text-[#111827] dark:group-hover:text-white transition-colors" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <footer className="py-3 text-center text-[11.5px] text-[#5F5F68] shrink-0">
          Content generated by AI. Always verify pricing, compliance, and supplier details before committing orders.
        </footer>
      </div>
    );
  }

  // ======================== ACTIVE CONVERSATION VIEW ========================
  const enabledPlugins = plugins.filter((p) => p.installed && p.enabled);
  const enabledSkills = skills.filter((s) => s.enabled);

  const lastRequestId = [...(thread.messages || [])]
    .reverse()
    .find((msg) => msg.requestId)?.requestId;

  return (
    <div className="flex-1 flex h-full bg-[#0E0E0F] min-w-0">
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Conversation Header */}
        <header className="h-[54px] px-5 border-b border-[#222226] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeGroup ? (
              <div className="flex -space-x-2 shrink-0">
                {activeGroup.agentIds.slice(0, 3).map((aid) => {
                  const a = agents.find((x) => x.id === aid);
                  return a ? <AgentAvatar key={aid} agent={a} size="xs" className="ring-2 ring-[#0E0E0F]" /> : null;
                })}
              </div>
            ) : (
              <AgentAvatar agent={selectedAgent} size="sm" />
            )}
            <h1 className="text-[14.5px] font-semibold text-[#F4F4F5] truncate">
              {thread.title}
            </h1>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {lastRequestId && (
              <span
                className="mr-1.5 hidden rounded bg-[#15151A] px-1.5 py-0.5 font-mono text-[10px] text-[#52525B] md:inline"
                title={`Last request · ${lastRequestId}`}
              >
                {lastRequestId}
              </span>
            )}
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(window.location.href).catch(() => {});
                setSharedNotice(true);
                setTimeout(() => setSharedNotice(false), 1600);
              }}
              className="w-8 h-8 rounded-lg hover:bg-[#1E1E23] text-[#9CA3AF] hover:text-white flex items-center justify-center transition-colors"
              title={sharedNotice ? 'Copied link' : 'Share task'}
            >
              {sharedNotice ? <Check className="w-4 h-4 text-[#34D399]" /> : <Share2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleExportThread}
              className="w-8 h-8 rounded-lg hover:bg-[#1E1E23] text-[#9CA3AF] hover:text-white flex items-center justify-center transition-colors"
              title="Export transcript (.md)"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setRightPanelOpen((p) => !p)}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                rightPanelOpen
                  ? 'bg-[#25252B] text-white'
                  : 'hover:bg-[#1E1E23] text-[#9CA3AF] hover:text-white'
              }`}
              title="Toggle context panel"
            >
              {rightPanelOpen ? (
                <PanelRightClose className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Message Stream */}
        <div className="flex-1 overflow-y-auto px-5 py-6">
          <div className="max-w-[780px] mx-auto space-y-6">
            {thread.messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[82%] rounded-2xl bg-[#1F1F24] border border-[#2D2D34] px-4 py-3 text-[14.5px] text-[#F4F4F5] leading-relaxed">
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {msg.attachments.map((att, idx) => (
                            <span
                              key={idx}
                              className="text-[11px] text-[#34D399] font-medium"
                            >
                              Attached: {att.name}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                    </div>
                  </div>
                );
              }

              const msgAgent = agents.find((a) => a.id === msg.agentId) || selectedAgent;
              const isExpanded = Boolean(expandedReasoning[msg.id]);

              return (
                <div key={msg.id} className="space-y-3">
                  {/* Agent header for group replies */}
                  {thread.mode === 'group' && (
                    <div className="flex items-center gap-2">
                      <AgentAvatar agent={msgAgent} size="xs" />
                      <span className="text-[13px] font-semibold text-white">
                        {msg.agentName || msgAgent?.name}
                      </span>
                    </div>
                  )}

                  {/* Collapsible reasoning summary matching Screenshot 1 */}
                  {(msg.durationSec || (msg.reasoningSteps && msg.reasoningSteps.length > 0)) && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedReasoning((prev) => ({
                            ...prev,
                            [msg.id]: !prev[msg.id],
                          }))
                        }
                        className="inline-flex items-center gap-1.5 text-[12.5px] text-[#8E8E98] hover:text-[#D4D4D8] transition-colors"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span className="tabular-nums">
                          Worked for {msg.durationSec || 4}s
                        </span>
                        {msg.toolCalls && msg.toolCalls.length > 0 && (
                          <span className="text-[11.5px] text-[#71717A] tabular-nums">
                            · {msg.toolCalls.length} {msg.toolCalls.length === 1 ? 'tool' : 'tools'} ·{' '}
                            {formatLatency(
                              typeof msg.toolMs === 'number'
                                ? msg.toolMs
                                : msg.toolCalls.reduce((sum, call) => sum + (Number(call.durationMs) || 0), 0),
                            )}
                          </span>
                        )}
                        <ChevronRight
                          className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
                        />
                      </button>
                      {msg.requestId && (
                        <div className="mt-1 font-mono text-[10px] text-[#52525B]" title="Request id for this reply">
                          {msg.requestId}
                        </div>
                      )}

                      {isExpanded && msg.reasoningSteps && (
                        <div className="mt-2 rounded-xl bg-[#151518] border border-[#25252A] p-3 space-y-1.5">
                          {msg.reasoningSteps.map((step, idx) => (
                            <div key={idx} className="text-[12px] text-[#A1A1AA] flex items-start gap-2">
                              <span className="text-[#52525B] font-mono tabular-nums">
                                0{idx + 1}
                              </span>
                              <span>{step}</span>
                            </div>
                          ))}
                          {msg.toolCalls && msg.toolCalls.length > 0 && (
                            <div className="pt-1.5 space-y-1.5">
                              <div className="text-[10.5px] uppercase tracking-wider text-[#52525B]">
                                Tool calls · {msg.toolCalls.length}
                              </div>
                              {groupToolCalls(msg.toolCalls).map((group, gIdx) => (
                                <ToolCallCard key={`${group[0].name}-${gIdx}`} calls={group} />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Main response content */}
                  <div
                    className={
                      msg.error
                        ? 'rounded-xl bg-[#241618] border border-[#4B2328] px-4 py-3 text-[13.5px] text-[#FCA5A5]'
                        : ''
                    }
                  >
                    <MarkdownRenderer content={msg.content} />
                  </div>

                  {/* Grounded web citations */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-[12px]">
                      <span className="text-[#71717A]">Sources:</span>
                      {msg.sources.map((src, sIdx) => (
                        <a
                          key={sIdx}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#34D399] hover:underline"
                        >
                          <span className="max-w-[200px] truncate">
                            {src.title || new URL(src.url).hostname}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Numbered Follow-Up Action Rows (01..04) matching Screenshot 1 */}
                  {msg.followUps && msg.followUps.length > 0 && (
                    <div className="pt-2 divide-y divide-[#25252A] border-t border-b border-[#25252A]">
                      {msg.followUps.map((action, fIdx) => (
                        <button
                          key={fIdx}
                          type="button"
                          onClick={() => onSendMessage(action, [])}
                          className="w-full py-3 flex items-center justify-between gap-4 text-left hover:bg-[#151519] px-1.5 transition-colors group"
                        >
                          <div className="flex items-center gap-4 min-w-0">
                            <span className="text-[12.5px] font-mono text-[#71717A] tabular-nums shrink-0">
                              0{fIdx + 1}
                            </span>
                            <span className="text-[13.5px] text-[#A1A1AA] group-hover:text-white transition-colors truncate">
                              {action}
                            </span>
                          </div>
                          <ArrowUpRight className="w-4 h-4 text-[#71717A] group-hover:text-white shrink-0 transition-colors" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Message action toolbar matching Screenshot 1 */}
                  {!msg.error && (
                    <div className="flex items-center gap-1 pt-0.5 text-[#71717A]">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className="p-1.5 rounded-md hover:bg-[#1D1D22] hover:text-white transition-colors"
                        title="Copy response"
                      >
                        {copiedMsgId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-[#34D399]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onFeedback(thread.id, msg.id, 'up')}
                        className={`p-1.5 rounded-md hover:bg-[#1D1D22] transition-colors ${
                          msg.feedback === 'up' ? 'text-[#34D399]' : 'hover:text-white'
                        }`}
                        title="Helpful"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onFeedback(thread.id, msg.id, 'down')}
                        className={`p-1.5 rounded-md hover:bg-[#1D1D22] transition-colors ${
                          msg.feedback === 'down' ? 'text-[#F87171]' : 'hover:text-white'
                        }`}
                        title="Not helpful"
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleSaveOutput(
                            msg.id,
                            `${thread.title.slice(0, 32).trim().replace(/[^a-z0-9]+/gi, '-')}.md`,
                            msg.content,
                            msg.agentName || selectedAgent.name
                          )
                        }
                        className="p-1.5 rounded-md hover:bg-[#1D1D22] hover:text-white transition-colors"
                        title={savedMsgId === msg.id ? 'Saved to Task Outputs' : 'Save to Task Outputs'}
                      >
                        {savedMsgId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-[#34D399]" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onForkThread(thread.id)}
                        className="p-1.5 rounded-md hover:bg-[#1D1D22] hover:text-white transition-colors"
                        title="Fork conversation"
                      >
                        <GitFork className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Live streaming block */}
            {isStreaming && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-[12.5px] text-[#8E8E98]">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#34D399]" />
                  <span className="tabular-nums">
                    {streamingReasoning.length === 0 ? 'Queued' : `Working\u2026 ${elapsed}s`}
                  </span>
                  <span className="text-[#52525B]">· {streamingAgentName || selectedAgent.name}</span>
                </div>
                {streamingToolCalls.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] uppercase tracking-wider text-[#52525B]">
                      Tool calls · {streamingToolCalls.length}
                    </div>
                    {groupToolCalls(streamingToolCalls).map((group, i) => (
                      <ToolCallCard key={`${group[0].name}-${i}`} calls={group} />
                    ))}
                  </div>
                )}
                {streamingReasoning.length > 0 && (
                  <div className="rounded-xl bg-[#141417] border border-[#242429] p-3 space-y-1">
                    {streamingReasoning.map((step, i) => (
                      <div key={i} className="text-[12px] text-[#8E8E98]">
                        {step}
                      </div>
                    ))}
                  </div>
                )}
                {streamingText ? (
                  <MarkdownRenderer content={streamingText} />
                ) : (
                  <div className="space-y-2 py-2">
                    <div className="h-3.5 w-3/4 rounded bg-[#1E1E22]" />
                    <div className="h-3.5 w-1/2 rounded bg-[#1E1E22]" />
                  </div>
                )}
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>
        </div>

        {/* Sticky Composer */}
        <div className="px-5 pb-4 pt-2 shrink-0">
          <div className="max-w-[780px] mx-auto">
            <Composer
              placeholder={
                activeGroup
                  ? `Message ${activeGroup.name}...`
                  : `Ask ${selectedAgent.name}...`
              }
              value={draft}
              onChange={setDraft}
              onSubmit={handleSubmit}
              onStop={onStopStream}
              isStreaming={isStreaming}
              plugins={plugins}
              skills={skills}
              knowledgeBase={knowledgeBase}
              onTogglePlugin={onTogglePlugin}
              onToggleSkill={onToggleSkill}
              onManagePlugins={onManagePlugins}
              onManageSkills={onManageSkills}
              onOpenKnowledge={onOpenKnowledge}
              model={model}
              onChangeModel={onChangeModel}
              minHeightClass="min-h-[60px]"
              helperText={
                activeGroup
                  ? `Group orchestration active across ${activeGroup.agentIds.length} specialist agents.`
                  : 'Use the video editing plugin in Design Expert.'
              }
            />
          </div>
        </div>
      </div>

      {/* Right Context Drawer */}
      {rightPanelOpen && (
        <aside className="w-[280px] shrink-0 border-l border-[#222226] bg-[#131316] p-4 overflow-y-auto space-y-5">
          <div>
            <h3 className="text-[12.5px] font-semibold text-white mb-2">Active Agent</h3>
            <div className="flex items-center gap-2.5">
              <AgentAvatar agent={selectedAgent} size="md" />
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#E4E4E7] truncate">
                  {selectedAgent.name}
                </p>
                <p className="text-[11.5px] text-[#71717A] truncate">{selectedAgent.category}</p>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-[12.5px] font-semibold text-white mb-2">
              Enabled Plugins ({enabledPlugins.length})
            </h3>
            <div className="space-y-1.5">
              {enabledPlugins.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-[12px] text-[#B4B4BE]"
                >
                  <span className="truncate">{p.name}</span>
                  <button
                    type="button"
                    onClick={() => onTogglePlugin(p.id)}
                    className="text-[11px] text-[#71717A] hover:text-white shrink-0 ml-2"
                  >
                    Disable
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-[12.5px] font-semibold text-white mb-2">
              Active Skills ({enabledSkills.length})
            </h3>
            <div className="space-y-1.5">
              {enabledSkills.length === 0 ? (
                <p className="text-[12px] text-[#71717A]">No skills toggled on.</p>
              ) : (
                enabledSkills.map((s) => (
                  <div key={s.id} className="text-[12px] text-[#B4B4BE] truncate">
                    {s.name}
                  </div>
                ))
              )}
            </div>
          </div>

          <div>
            <h3 className="text-[12.5px] font-semibold text-white mb-2">
              Knowledge Base ({knowledgeBase.filter((k) => k.enabled).length})
            </h3>
            {knowledgeBase.length === 0 ? (
              <button
                type="button"
                onClick={onOpenKnowledge}
                className="text-[12px] text-[#34D399] hover:underline"
              >
                Upload files to Knowledge Base
              </button>
            ) : (
              <div className="space-y-1">
                {knowledgeBase.map((doc) => (
                  <div key={doc.id} className="text-[12px] text-[#B4B4BE] truncate">
                    {doc.name}
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
