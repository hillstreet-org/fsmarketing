import { useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Copy, Loader2, Terminal } from 'lucide-react';
import type { ToolCall } from '../types';

/** Group consecutive/same-name calls so repeated use of one tool stays one card. */
export function groupToolCalls(calls: ToolCall[]): ToolCall[][] {
  const order: string[] = [];
  const byName = new Map<string, ToolCall[]>();
  for (const call of calls) {
    if (!byName.has(call.name)) {
      byName.set(call.name, []);
      order.push(call.name);
    }
    byName.get(call.name)!.push(call);
  }
  return order.map((name) => byName.get(name)!);
}

export function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 ms';
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)} ms`;
}

/**
 * Executed tool call(s) for one tool, rendered as a structured card inside the
 * reasoning panel: name, count, status, duration, request id, arguments and the
 * parsed result body. When the same tool ran several times, one card carries
 * the count and lists every call.
 */
export function ToolCallCard({ calls }: { calls: ToolCall[] }) {
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  if (!calls.length) return null;

  const first = calls[0];
  const count = calls.length;
  const pending = calls.some((call) => call.pending);
  const allOk = !pending && calls.every((call) => call.ok);
  const totalMs = calls.reduce((sum, call) => sum + (Number(call.durationMs) || 0), 0);
  const requestId = calls.find((call) => call.requestId)?.requestId || '';

  const argEntries = Object.entries(first.args || {});

  const copyPayload = () => {
    const bundle = count === 1 ? { requestId, ...first, result: safeParse(first.result) } : { requestId, name: first.name, count, calls: calls.map((call) => ({ requestId: call.requestId, args: call.args, ok: call.ok, durationMs: call.durationMs, result: safeParse(call.result) })) };
    navigator.clipboard?.writeText(JSON.stringify(bundle, null, 2)).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div
      className={`rounded-lg border ${
        pending
          ? 'border-[#3B3218] bg-[#14110A]'
          : allOk
            ? 'border-[#2A2A31] bg-[#101013]'
            : 'border-[#4B2328] bg-[#1B1214]'
      }`}
    >
      <div className="flex w-full items-center gap-2 px-2.5 py-2">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          {pending ? (
            <Loader2 className="w-3.5 h-3.5 flex-none animate-spin text-[#FBBF24]" />
          ) : (
            <Terminal className={`w-3.5 h-3.5 flex-none ${allOk ? 'text-[#34D399]' : 'text-[#F87171]'}`} />
          )}
          <span className="font-mono text-[12px] text-[#E4E4E7]">{first.name}</span>
          {count > 1 && (
            <span className="flex-none rounded-full bg-[#1F1F25] px-1.5 py-0.5 font-mono text-[10.5px] text-[#A1A1AA]">
              ×{count}
            </span>
          )}
          {count === 1 && argEntries.length > 0 && (
            <span className="truncate font-mono text-[11px] text-[#71717A]">
              {argEntries.map(([key, value]) => `${key}=${formatArg(value)}`).join(' · ')}
            </span>
          )}
          {count > 1 && groupedArgsPreview(calls) && (
            <span className="truncate font-mono text-[11px] text-[#71717A]">
              {groupedArgsPreview(calls)}
              {count > 3 ? ' …' : ''}
            </span>
          )}
        </button>

        <span
          className={`inline-flex flex-none items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] font-medium ${
            pending ? 'bg-[#2C2412] text-[#FBBF24]' : allOk ? 'bg-[#12281F] text-[#34D399]' : 'bg-[#3A1B1F] text-[#FCA5A5]'
          }`}
        >
          {pending ? (
            <Loader2 className="w-2.5 h-2.5 animate-spin" />
          ) : allOk ? (
            <Check className="w-2.5 h-2.5" />
          ) : (
            <AlertTriangle className="w-2.5 h-2.5" />
          )}
          {pending ? 'running' : allOk ? 'ok' : 'error'}
        </span>
        {!pending && (
          <span className="flex-none font-mono text-[10.5px] text-[#52525B] tabular-nums" title={`Total tool time ${totalMs} ms`}>
            {formatLatency(totalMs)}
          </span>
        )}
        {requestId && (
          <span
            className="hidden flex-none rounded bg-[#15151A] px-1.5 py-0.5 font-mono text-[10px] text-[#52525B] md:inline"
            title={requestId}
          >
            {requestId}
          </span>
        )}
        {!pending && (
        <button
          type="button"
          onClick={copyPayload}
          aria-label={copied ? 'Copied' : 'Copy tool result'}
          title={copied ? 'Copied' : 'Copy tool result'}
          className="flex-none rounded p-1 text-[#52525B] hover:bg-[#1C1C22] hover:text-[#D4D4D8]"
        >
          {copied ? <Check className="w-3 h-3 text-[#34D399]" /> : <Copy className="w-3 h-3" />}
        </button>
        )}
        <button type="button" onClick={() => setOpen((v) => !v)} aria-label="Toggle tool result" className="flex-none p-1 text-[#52525B] hover:text-[#D4D4D8]">
          <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && (
        <div className="border-t border-[#232329] px-2.5 py-2 space-y-2">
          {calls.map((call, idx) => (
            <div key={idx} className={count > 1 && idx > 0 ? 'border-t border-[#1F1F25] pt-2 space-y-1.5' : 'space-y-1.5'}>
              {count > 1 && (
                <div className="flex items-center gap-2 text-[10.5px] text-[#52525B]">
                  <span className="font-mono tabular-nums">#{idx + 1}</span>
                  <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#A1A1AA]">{JSON.stringify(call.args || {})}</code>
                  <span className={`flex-none ${call.ok ? 'text-[#34D399]' : 'text-[#F87171]'}`}>{call.ok ? 'ok' : 'error'}</span>
                  <span className="flex-none font-mono tabular-nums">{formatLatency(call.durationMs)}</span>
                </div>
              )}
              {count === 1 && argEntries.length > 0 && (
                <div className="flex items-start gap-1.5">
                  <span className="mt-[1px] flex-none text-[10px] uppercase tracking-wider text-[#52525B]">args</span>
                  <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-[#A1A1AA]">{JSON.stringify(call.args)}</code>
                </div>
              )}
              {call.pending ? (
                <div className="text-[11.5px] text-[#A1A1AA]">Waiting for the tool to return…</div>
              ) : (
                <>
                  {summarize(call) && <div className="text-[11.5px] text-[#D4D4D8]">{summarize(call)}</div>}
                  <pre className="max-h-44 overflow-auto rounded-md bg-[#0B0B0D] px-2 py-1.5 font-mono text-[11px] leading-relaxed text-[#A1A1AA] whitespace-pre-wrap break-words">
                    {prettyResult(call.result)}
                  </pre>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function prettyResult(text: string): string {
  const parsed = safeParse(text);
  return typeof parsed === 'string' ? parsed : JSON.stringify(parsed, null, 2);
}

/** Args across a grouped card; calls without arguments are skipped. */
function groupedArgsPreview(calls: ToolCall[]): string {
  return calls
    .map((call) => {
      const entries = Object.entries(call.args || {});
      return entries.length ? entries.map(([key, value]) => `${key}=${formatArg(value)}`).join(', ') : '';
    })
    .filter(Boolean)
    .slice(0, 3)
    .join(' · ');
}

function formatArg(value: unknown): string {
  if (typeof value === 'string') return value.length > 40 ? `"${value.slice(0, 37)}…"` : `"${value}"`;
  return JSON.stringify(value);
}

/** Short human summary for shaped payloads: "products: 1 item", "status: ok". */
function summarize(call: ToolCall): string {
  const parsed = safeParse(call.result);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const bits: string[] = [];
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(value)) bits.push(`${key}: ${value.length} ${value.length === 1 ? 'item' : 'items'}`);
      else if (value && typeof value === 'object') {
        const nested = value as Record<string, unknown>;
        const countKey = ['count', 'total'].find((k) => typeof nested[k] === 'number');
        if (countKey) bits.push(`${key}: ${nested[countKey]} total`);
        else if (typeof nested.id === 'string') bits.push(`${key}: ${nested.id}`);
      } else if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        bits.push(`${key}: ${String(value)}`);
      }
    }
    return bits.slice(0, 4).join(' · ');
  }
  if (Array.isArray(parsed)) return `${parsed.length} ${parsed.length === 1 ? 'item' : 'items'}`;
  return String(parsed).trim().split('\n')[0].slice(0, 160);
}
