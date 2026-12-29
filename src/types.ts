import type { ModelId } from './lib/models';

export type NavSection =
  | 'new-task'
  | 'chat'
  | 'agents'
  | 'plugins'
  | 'messages'
  | 'design'
  | 'sourcing'
  | 'knowledge'
  | 'channels'
  | 'trade-tools'
  | 'tutorials'
  | 'agenthub'
  | 'docs';

export type PluginsSubTab = 'plugins' | 'skills' | 'connectors';

export interface Agent {
  id: string;
  name: string;
  handle: string;
  role: string;
  description: string;
  category: 'Sourcing' | 'E-Commerce' | 'Creative' | 'Research' | 'Custom';
  badge?: 'Free' | 'Low Cost' | 'New';
  verified: boolean;
  avatar?: string;
  avatarType?: 'image' | 'accio-mark' | 'scout-svg' | 'initials';
  accentColor: string;
  systemPrompt: string;
  installed: boolean;
  featured: boolean;
  defaultPlugins: string[];
}

export interface AgentGroup {
  id: string;
  name: string;
  description: string;
  agentIds: string[];
  createdAt: string;
}

export interface PluginItem {
  id: string;
  name: string;
  author: string;
  description: string;
  category: string;
  installed: boolean;
  enabled: boolean;
  authRequired?: boolean;
  authConnected?: boolean;
  iconBg: string;
  iconLabel: string;
  hasChatShortcut?: boolean;
}

export interface SkillItem {
  id: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  updateAvailable?: boolean;
}

export interface ConnectorItem {
  id: string;
  name: string;
  pluginTag?: string;
  description: string;
  category: 'Commerce' | 'Social Ops' | 'Workspace & DevOps';
  status: 'connected' | 'not_connected' | 'checking';
  accountLabel?: string;
  endpointUrl?: string;
  iconBg: string;
  iconText: string;
}

export interface KnowledgeDoc {
  id: string;
  name: string;
  type: 'Document' | 'Markdown' | 'Spreadsheet' | 'Brief' | 'Note';
  sizeBytes: number;
  content: string;
  updatedAt: string;
  enabled: boolean;
}

export interface TaskOutput {
  id: string;
  name: string;
  type: 'Document' | 'Table' | 'Script' | 'Report' | 'Brief';
  sizeBytes: number;
  content: string;
  modifiedAt: string;
  sourceTaskId?: string;
  agentName?: string;
}

export interface ChannelBot {
  id: string;
  name: string;
  subtitle: string;
  linked: boolean;
  usersCount: number;
  groupsCount: number;
  requestsCount: number;
  agentId: string;
  admissionPolicy: 'Pairing Mode' | 'Allowlist' | 'Open';
  webhookUrl: string;
  botHandle: string;
  note?: string;
  guideUrl?: string;
  iconBg: string;
  iconText: string;
}

export interface ChatSource {
  url: string;
  title?: string;
}

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  pending?: boolean;
  requestId?: string;
  durationMs: number;
  result: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  agentId?: string;
  agentName?: string;
  createdAt: string;
  durationSec?: number;
  reasoningSteps?: string[];
  toolCalls?: ToolCall[];
  requestId?: string;
  durationMs?: number;
  toolMs?: number;
  followUps?: string[];
  sources?: ChatSource[];
  feedback?: 'up' | 'down' | null;
  attachments?: Array<{ name: string; size: number; mimeType: string }>;
  error?: boolean;
}

export interface TaskThread {
  id: string;
  title: string;
  mode: 'agent' | 'group';
  agentId?: string;
  groupId?: string;
  messages: ChatMessage[];
  updatedAt: string;
  linkedStore: string;
}

export interface WorkspaceState {
  profile: {
    name: string;
    email: string;
    plan: 'Free' | 'Pro';
    creditsUsed: number;
    creditsLimit: number;
    desktopBannerDismissed: boolean;
  };
  agents: Agent[];
  groups: AgentGroup[];
  plugins: PluginItem[];
  skills: SkillItem[];
  connectors: ConnectorItem[];
  knowledgeBase: KnowledgeDoc[];
  knowledgeEnabledForAll: boolean;
  taskOutputs: TaskOutput[];
  channels: ChannelBot[];
  threads: TaskThread[];
  pinnedMoreItems: Array<'design' | 'sourcing' | 'knowledge' | 'channels' | 'trade-tools' | 'tutorials' | 'agenthub' | 'docs'>;
  selectedAgentId: string;
  linkedStore: string;
  model: ModelId;
}
