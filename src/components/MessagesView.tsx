import { useEffect, useMemo, useRef, useState } from 'react';
import { Languages, MessageSquare, Paperclip, Search, Smile, Trash2 } from 'lucide-react';
import type { Agent, AgentGroup, TaskThread } from '../types';
import { AgentAvatar } from './AgentAvatar';

interface MessagesViewProps {
  threads: TaskThread[];
  agents: Agent[];
  groups: AgentGroup[];
  onOpenThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onStartNewTask: () => void;
  onSendMessage?: (threadId: string, text: string) => void;
}

function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = String(d.getFullYear()).slice(2);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function stamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function previewOf(text: string): string {
  const clean = text.replace(/[#*`>]/g, '').replace(/\s+/g, ' ').trim();
  return clean.length > 70 ? `${clean.slice(0, 70)}…` : clean;
}

export function MessagesView({
  threads,
  agents,
  groups,
  onOpenThread,
  onDeleteThread,
  onStartNewTask,
  onSendMessage,
}: MessagesViewProps) {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const ordered = useMemo(
    () => [...threads].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [threads],
  );

  useEffect(() => {
    if (!activeId && ordered.length) setActiveId(ordered[0].id);
    if (activeId && !ordered.some((t) => t.id === activeId)) setActiveId(ordered[0]?.id ?? null);
  }, [ordered, activeId]);

  const filtered = ordered.filter((t) => {
    if (tab === 'unread' && readIds.has(t.id)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) || t.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  });

  const active = ordered.find((t) => t.id === activeId) ?? null;
  const activeAgent = active ? agents.find((a) => a.id === active.agentId) : undefined;
  const activeGroup = active ? groups.find((g) => g.id === active.groupId) : undefined;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [active?.id, active?.messages.length]);

  const openThread = (id: string) => {
    setActiveId(id);
    setReadIds((prev) => new Set(prev).add(id));
  };

  const send = () => {
    const text = draft.trim();
    if (!text || !active) return;
    if (onSendMessage) {
      onSendMessage(active.id, text);
    } else {
      onOpenThread(active.id);
    }
    setDraft('');
  };

  return (
    <div className="flex-1 h-full flex bg-[#0E0E0F] min-w-0">
      {/* Conversation list */}
      <div className="w-[330px] shrink-0 border-r border-[#1F1F25] flex flex-col min-h-0">
        <div className="px-5 pt-4 pb-3">
          <div className="flex items-center justify-between">
            <h1 className="text-[17px] font-semibold text-white">Messages</h1>
            <button
              type="button"
              onClick={onStartNewTask}
              className="text-[12px] text-[#8E8E98] hover:text-white"
            >
              New
            </button>
          </div>
          <div className="relative mt-3">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations"
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#17171A] border border-[#26262C] text-[12.5px] text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#3A3A44]"
            />
          </div>
          <div className="mt-3 flex items-center gap-5 border-b border-[#1F1F25]">
            {(['all', 'unread'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={`pb-2 text-[12.5px] capitalize border-b-2 -mb-px transition-colors ${
                  tab === item
                    ? 'border-white text-white'
                    : 'border-transparent text-[#8E8E98] hover:text-[#D4D4D8]'
                }`}
              >
                {item === 'all' ? 'All' : 'Unread'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-10 text-center">
              <MessageSquare className="w-6 h-6 text-[#3F3F46] mx-auto mb-2" />
              <p className="text-[12.5px] text-[#71717A]">No conversations yet.</p>
            </div>
          ) : (
            filtered.map((thread) => {
              const agent = agents.find((a) => a.id === thread.agentId);
              const group = groups.find((g) => g.id === thread.groupId);
              const last = thread.messages[thread.messages.length - 1];
              const unread = !readIds.has(thread.id);
              const isActive = thread.id === activeId;
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => openThread(thread.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl flex gap-3 transition-colors ${
                    isActive
                      ? 'bg-[#1B1B1F] border border-[#2C6B52]'
                      : 'border border-transparent hover:bg-[#16161A]'
                  }`}
                >
                  <div className="relative shrink-0">
                    <AgentAvatar agent={agent} size="md" />
                    {unread && thread.messages.length > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-semibold flex items-center justify-center">
                        {thread.messages.length}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-white truncate">{thread.title}</span>
                      <span className="text-[11px] text-[#71717A] tabular-nums shrink-0">
                        {shortDate(thread.updatedAt)}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-[#8E8E98] truncate">
                      {group ? group.name : agent?.name || 'Agent'}
                    </p>
                    <p className="text-[12px] text-[#A1A1AA] truncate">
                      {last?.attachments?.length ? '[File] ' : ''}
                      {last ? previewOf(last.content) : 'Empty thread'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Thread pane */}
      {active ? (
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <div className="px-6 py-4 border-b border-[#1F1F25] flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-white truncate">{active.title}</h2>
              <p className="text-[12px] text-[#8E8E98] truncate">
                {activeGroup ? `${activeGroup.name} · ${activeGroup.agentIds.length} agents` : activeAgent?.name || 'Accio Assistant'}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onOpenThread(active.id)}
                className="h-8 px-3 rounded-lg text-[12px] text-[#D4D4D8] hover:bg-[#1B1B1F]"
              >
                Open in chat
              </button>
              <button
                type="button"
                onClick={() => onDeleteThread(active.id)}
                title="Delete thread"
                className="p-1.5 rounded-lg text-[#71717A] hover:text-[#F87171] hover:bg-[#24242A]"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {active.messages.length === 0 && (
              <p className="text-[13px] text-[#71717A]">No messages in this conversation yet.</p>
            )}
            {active.messages.map((m) => (
              <div key={m.id}>
                {m.role === 'user' ? (
                  <div className="flex justify-end">
                    <div className="max-w-[70%] rounded-2xl bg-[#1F1F24] px-4 py-2.5">
                      {m.attachments?.map((att) => (
                        <div
                          key={att.name}
                          className="mb-2 h-[150px] w-[260px] rounded-xl bg-[#0E0E0F] border border-[#2A2A31] flex items-center justify-center text-[12px] text-[#8E8E98]"
                        >
                          {att.name}
                        </div>
                      ))}
                      <p className="text-[13.5px] text-white whitespace-pre-wrap break-words">{m.content}</p>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <AgentAvatar agent={activeAgent} size="sm" />
                      <span className="text-[12.5px] text-[#A1A1AA]">{m.agentName || activeAgent?.name || 'Accio Assistant'}</span>
                    </div>
                    <p className="text-[13.5px] text-[#D4D4D8] whitespace-pre-wrap break-words">
                      {m.content.replace(/[#*`]/g, '').slice(0, 2000)}
                    </p>
                  </div>
                )}
                <p className={`mt-1.5 text-[11px] text-[#52525B] tabular-nums ${m.role === 'user' ? 'text-right' : ''}`}>
                  {stamp(m.createdAt)}
                </p>
              </div>
            ))}
          </div>

          <div className="px-6 pb-5">
            <div className="rounded-2xl border border-[#2A2A31] bg-[#16161A] p-3">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                rows={1}
                placeholder="Type a message..."
                className="w-full resize-none bg-transparent text-[13.5px] text-white placeholder:text-[#71717A] focus:outline-none px-1 py-1"
              />
              <div className="mt-2 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="Emoji" className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8E8E98] hover:text-white hover:bg-[#22222A]">
                    <Smile className="w-4 h-4" />
                  </button>
                  <button type="button" aria-label="Attach file" className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8E8E98] hover:text-white hover:bg-[#22222A]">
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <button type="button" aria-label="Translation settings" title="Translation settings" className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8E8E98] hover:text-white hover:bg-[#22222A]">
                    <Languages className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={send}
                  disabled={!draft.trim()}
                  className="h-8 px-4 rounded-full bg-[#25252B] disabled:opacity-50 text-[12.5px] text-[#D4D4D8] hover:bg-[#2F2F37]"
                >
                  Send (Enter)
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-[13px] text-[#71717A]">Select a conversation to read it.</p>
        </div>
      )}
    </div>
  );
}
