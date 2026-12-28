import { useState } from 'react';
import { ArrowUpRight, MessageSquare, Search, Trash2 } from 'lucide-react';
import type { Agent, AgentGroup, TaskThread } from '../types';
import { AgentAvatar } from './AgentAvatar';

interface MessagesViewProps {
  threads: TaskThread[];
  agents: Agent[];
  groups: AgentGroup[];
  onOpenThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onStartNewTask: () => void;
}

export function MessagesView({
  threads,
  agents,
  groups,
  onOpenThread,
  onDeleteThread,
  onStartNewTask,
}: MessagesViewProps) {
  const [filter, setFilter] = useState<'all' | 'agent' | 'group'>('all');
  const [search, setSearch] = useState('');

  const filtered = threads.filter((t) => {
    if (filter !== 'all' && t.mode !== filter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        t.title.toLowerCase().includes(q) ||
        t.messages.some((m) => m.content.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#0E0E0F] px-8 py-6">
      <div className="max-w-[980px] mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight text-white">Messages</h1>
            <p className="text-[13.5px] text-[#8E8E98] mt-1">
              Review all agent task threads and multi-agent group conversations in one unified inbox.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartNewTask}
            className="h-9 px-4 rounded-full bg-white hover:bg-[#E4E4E7] text-[#0E0E0F] text-[13px] font-semibold whitespace-nowrap shrink-0"
          >
            New conversation
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-[#161619] p-1 rounded-xl border border-[#28282E]">
            {(['all', 'agent', 'group'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3.5 py-1 rounded-lg text-[12.5px] font-medium capitalize transition-colors ${
                  filter === tab ? 'bg-[#292930] text-white' : 'text-[#8E8E98] hover:text-white'
                }`}
              >
                {tab === 'all' ? 'All threads' : `${tab}s`}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search messages"
              className="w-[240px] h-9 pl-9 pr-3 rounded-full bg-[#161619] border border-[#2B2B31] text-[13px] text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#4B4B55]"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#242429] bg-[#141417] py-16 text-center">
            <MessageSquare className="w-8 h-8 text-[#52525B] mx-auto mb-2.5" />
            <p className="text-[14px] text-[#9CA3AF]">No conversations match your filter.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#202026] rounded-2xl border border-[#26262C] bg-[#141417] overflow-hidden">
            {filtered.map((thread) => {
              const agent = agents.find((a) => a.id === thread.agentId);
              const group = groups.find((g) => g.id === thread.groupId);
              const lastMsg = thread.messages[thread.messages.length - 1];
              return (
                <div
                  key={thread.id}
                  onClick={() => onOpenThread(thread.id)}
                  className="p-4 hover:bg-[#19191E] flex items-center justify-between gap-4 cursor-pointer transition-colors group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <AgentAvatar agent={agent} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-[14px] font-semibold text-white truncate">
                          {thread.title}
                        </h3>
                        <span className="text-[11.5px] text-[#71717A] shrink-0">
                          · {group ? group.name : agent?.name || 'Agent'}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[#9CA3AF] truncate mt-0.5 max-w-[600px]">
                        {lastMsg?.content.replace(/[#*`]/g, '').slice(0, 140) || 'Empty thread'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11.5px] text-[#71717A] tabular-nums">
                      {new Date(thread.updatedAt).toLocaleDateString()}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteThread(thread.id);
                      }}
                      className="p-1.5 rounded-lg text-[#71717A] hover:text-[#F87171] hover:bg-[#24242A]"
                      title="Delete thread"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <ArrowUpRight className="w-4 h-4 text-[#71717A] group-hover:text-white" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
