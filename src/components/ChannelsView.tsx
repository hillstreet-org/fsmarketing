import { useState } from 'react';
import { Bot, CheckCircle2, ChevronRight, Plus, X } from 'lucide-react';
import type { Agent, ChannelBot } from '../types';

interface ChannelsViewProps {
  channels: ChannelBot[];
  agents: Agent[];
  onUpdateChannel: (id: string, patch: Partial<ChannelBot>) => void;
  onAddChannel: (channel: Omit<ChannelBot, 'id' | 'usersCount' | 'groupsCount' | 'requestsCount'>) => void;
}

export function ChannelsView({
  channels,
  agents,
  onUpdateChannel,
  onAddChannel,
}: ChannelsViewProps) {
  const [tab, setTab] = useState<'config' | 'access' | 'account' | 'notify'>('config');
  const [setupBot, setSetupBot] = useState<ChannelBot | null>(null);
  const [botHandle, setBotHandle] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [testResult, setTestResult] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSub, setNewSub] = useState('');

  const openSetup = (ch: ChannelBot) => {
    setSetupBot(ch);
    setBotHandle(ch.botHandle || '');
    setWebhookUrl(ch.webhookUrl || '');
    setTestResult(null);
  };

  const handleSaveAndTest = async () => {
    if (!setupBot) return;
    const assigned = agents.find((a) => a.id === setupBot.agentId)?.name || 'Unassigned';
    try {
      const res = await fetch('/api/channels/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelName: setupBot.name,
          agentName: assigned,
          webhookUrl,
        }),
      });
      const data = await res.json();
      setTestResult(data.message || 'Configuration saved locally.');
    } catch {
      setTestResult('Saved locally. Ready for webhook pairing.');
    }
    onUpdateChannel(setupBot.id, {
      linked: true,
      botHandle: botHandle.trim() || `@${setupBot.name.toLowerCase()}bot`,
      webhookUrl: webhookUrl.trim(),
      requestsCount: setupBot.requestsCount + 1,
    });
  };

  const handleCreateChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddChannel({
      name: newName.trim(),
      subtitle: newSub.trim() || 'Webhook Bot',
      linked: false,
      agentId: '',
      admissionPolicy: 'Pairing Mode',
      webhookUrl: '',
      botHandle: '',
      iconBg: '#10B981',
      iconText: newName.trim().slice(0, 2).toUpperCase(),
    });
    setNewName('');
    setNewSub('');
    setAddOpen(false);
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#0E0E0F] px-8 py-6">
      <div className="max-w-[1160px] mx-auto space-y-6">
        {/* Header matching Screenshot 9 */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight text-white">Channels</h1>
            <p className="text-[13.5px] text-[#8E8E98] mt-1">
              Configure messaging platforms where your AI agents will engage with users. All connection data is stored locally — no cloud required.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="h-9 px-4 rounded-full bg-white hover:bg-[#E4E4E7] text-[#0E0E0F] text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Channel</span>
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex items-center gap-6 border-b border-[#222226] pb-2.5 overflow-x-auto">
          {(
            [
              { id: 'config', label: 'Channel Config' },
              { id: 'access', label: 'Access Management' },
              { id: 'account', label: 'My account' },
              { id: 'notify', label: 'Notification bots' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`text-[13.5px] font-medium pb-2.5 -mb-[11px] border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'text-white border-white'
                  : 'text-[#8E8E98] border-transparent hover:text-[#D4D4D8]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'config' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {channels.map((ch) => (
              <div
                key={ch.id}
                className="rounded-2xl bg-[#151518] border border-[#26262C] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-[12px] font-bold text-white shrink-0"
                      style={{ backgroundColor: ch.iconBg }}
                    >
                      {ch.iconText}
                    </div>
                    <div>
                      <h3 className="text-[15px] font-semibold text-white">{ch.name}</h3>
                      <div className="flex items-center gap-2 text-[12px] text-[#8E8E98]">
                        <span>{ch.subtitle}</span>
                        {ch.guideUrl && (
                          <a
                            href={ch.guideUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#60A5FA] hover:underline"
                          >
                            How to connect?
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[11.5px] font-medium px-2.5 py-0.5 rounded-full ${
                      ch.linked
                        ? 'bg-[#142D22] text-[#34D399]'
                        : 'bg-[#222227] text-[#9CA3AF]'
                    }`}
                  >
                    {ch.linked ? 'Linked' : 'Not Linked'}
                  </span>
                </div>

                {/* Stats Row */}
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { label: 'Users', val: ch.usersCount },
                    { label: 'Groups', val: ch.groupsCount },
                    { label: 'Requests', val: ch.requestsCount },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="rounded-xl bg-[#1B1B20] border border-[#28282F] px-3 py-2 flex items-center justify-between"
                    >
                      <span className="text-[12px] text-[#9CA3AF]">{s.label}</span>
                      <span className="text-[14px] font-semibold text-white font-mono tabular-nums">
                        {s.val}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Agent & Admission selectors */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11.5px] text-[#8E8E98] mb-1">Agent</label>
                    <select
                      value={ch.agentId}
                      onChange={(e) => onUpdateChannel(ch.id, { agentId: e.target.value })}
                      className="w-full h-11 px-3 rounded-xl bg-[#121215] border border-dashed border-[#34343D] text-[12.5px] text-[#E4E4E7] focus:outline-none focus:border-[#00A66C]"
                    >
                      <option value="">Please configure Agent</option>
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11.5px] text-[#8E8E98] mb-1">
                      Admission Policy
                    </label>
                    <select
                      value={ch.admissionPolicy}
                      onChange={(e) =>
                        onUpdateChannel(ch.id, {
                          admissionPolicy: e.target.value as ChannelBot['admissionPolicy'],
                        })
                      }
                      className="w-full h-11 px-3 rounded-xl bg-[#121215] border border-[#2D2D34] text-[12.5px] text-[#E4E4E7] focus:outline-none focus:border-[#00A66C]"
                    >
                      <option value="Pairing Mode">Pairing Mode</option>
                      <option value="Allowlist">Allowlist</option>
                      <option value="Open">Open</option>
                    </select>
                  </div>
                </div>

                {ch.note ? (
                  <div className="rounded-xl bg-[#1A1A1F] border border-[#2B2B32] px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[12px] text-[#9CA3AF]">{ch.note}</span>
                    <button
                      type="button"
                      onClick={() => openSetup(ch)}
                      className="text-[12px] text-[#E4E4E7] hover:text-white shrink-0 inline-flex items-center gap-0.5"
                    >
                      <span>Setup</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openSetup(ch)}
                    className="w-full h-10 rounded-xl bg-[#1C1C21] hover:bg-[#25252C] border border-[#2E2E36] text-[13px] font-medium text-[#E4E4E7] flex items-center justify-center gap-2 transition-colors"
                  >
                    <Bot className="w-4 h-4 text-[#A1A1AA]" />
                    <span>{ch.linked ? 'Manage Bot' : 'Setup Bot'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'access' && (
          <div className="rounded-2xl bg-[#151518] border border-[#26262C] p-6 space-y-3">
            <h2 className="text-[15px] font-semibold text-white">Access Management</h2>
            <p className="text-[13px] text-[#9CA3AF]">
              Pairing Mode requires new external users to enter a one-time workspace approval code before messaging an assigned AI agent. Switch any channel to Allowlist to restrict access to verified team IDs.
            </p>
            <div className="divide-y divide-[#222227] pt-2">
              {channels.map((c) => (
                <div key={c.id} className="py-3 flex items-center justify-between text-[13px]">
                  <span className="text-white font-medium">{c.name}</span>
                  <span className="text-[#9CA3AF]">{c.admissionPolicy}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'account' && (
          <div className="rounded-2xl bg-[#151518] border border-[#26262C] p-6 space-y-2">
            <h2 className="text-[15px] font-semibold text-white">My account</h2>
            <p className="text-[13px] text-[#9CA3AF]">
              Clerk-ready session management hooks are documented in <span className="font-mono text-[#D4D4D8]">.env.example</span> and <span className="font-mono text-[#D4D4D8]">docs/architecture.md</span> for multi-tenant deployments.
            </p>
          </div>
        )}

        {tab === 'notify' && (
          <div className="rounded-2xl bg-[#151518] border border-[#26262C] p-6 space-y-2">
            <h2 className="text-[15px] font-semibold text-white">Notification bots</h2>
            <p className="text-[13px] text-[#9CA3AF]">
              Route Sentry alerts, Linear task transitions, and supplier RFQ updates into Telegram or Discord by assigning a bot webhook inside Channel Config.
            </p>
          </div>
        )}
      </div>

      {/* Setup Bot Modal */}
      {setupBot && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[460px] rounded-2xl bg-[#18181B] border border-[#2E2E35] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-white">
                Setup {setupBot.name} Bot
              </h2>
              <button
                type="button"
                onClick={() => setSetupBot(null)}
                className="text-[#71717A] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[12px] text-[#A1A1AA] mb-1">Bot handle</label>
                <input
                  value={botHandle}
                  onChange={(e) => setBotHandle(e.target.value)}
                  placeholder={`@accio_${setupBot.name.toLowerCase()}_bot`}
                  className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
                />
              </div>
              <div>
                <label className="block text-[12px] text-[#A1A1AA] mb-1">
                  Callback Webhook URL (optional)
                </label>
                <input
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://your-worker.workers.dev/webhooks/bot"
                  className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
                />
              </div>
              {testResult && (
                <div className="rounded-xl bg-[#12261E] border border-[#1E4B39] px-3.5 py-2.5 text-[12.5px] text-[#34D399] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{testResult}</span>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSetupBot(null)}
                className="h-9 px-4 rounded-full bg-[#25252B] text-[#E4E4E7] text-[13px]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSaveAndTest}
                className="h-9 px-5 rounded-full bg-[#00A66C] hover:bg-[#059669] text-white text-[13px] font-semibold"
              >
                Save & verify
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Channel Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[420px] rounded-2xl bg-[#18181B] border border-[#2E2E35] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[17px] font-semibold text-white">Add channel</h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="text-[#71717A] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateChannel} className="space-y-3">
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Slack"
                className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white"
              />
              <input
                value={newSub}
                onChange={(e) => setNewSub(e.target.value)}
                placeholder="Slack Bot"
                className="w-full h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="h-9 px-4 rounded-full bg-[#25252B] text-[#E4E4E7] text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-5 rounded-full bg-[#00A66C] hover:bg-[#059669] text-white text-[13px] font-semibold"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
