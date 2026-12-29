import { useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Terminal } from 'lucide-react';
import type { ToolCall } from '../types';

/**
 * One executed tool call, rendered as a structured card inside the reasoning
 * panel: tool name, status, duration, arguments and the (parsed) result body.
 */
export function ToolCallCard({ call }: { call: ToolCall }) {
  const [open, setOpen] = useState(true);

  let pretty = call.result;
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(call.result);
    pretty = JSON.stringify(parsed, null, 2);
  } catch {
    parsed = null;
  }

  const argEntries = Object.entries(call.args || {});
  const summary = summarize(parsed, call.result);
  const duration = call.durationMs >= 1000 ? `${(call.durationMs / 1000).toFixed(1)}s` : `${call.durationMs} ms`;

  return (
    <div
      className={`rounded-lg border ${
        call.ok ? 'border-[#2A2A31] bg-[#101013]' : 'border-[#4B2328] bg-[#1B1214]'
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-2.5 py-2 text-left"
      >
        <Terminal className={`w-3.5 h-3.5 flex-none ${call.ok ? 'text-[#34D399]' : 'text-[#F87171]'}`} />
        <span className="font-mono text-[12px] text-[#E4E4E7]">{call.name}</span>
        {argEntries.length > 0 && (
          <span className="truncate font-mono text-[11px] text-[#71717A]">
            {argEntries.map(([key, value]) => `${key}=${formatArg(value)}`).join(' · ')}
          </span>
        )}
        <span
          className={`ml-auto inline-flex flex-none items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] font-medium ${
            call.ok
              ? 'bg-[#12281F] text-[#34D399]'
              : 'bg-[#3A1B1F] text-[#FCA5A5]'
          }`}
        >
          {call.ok ? <Check className="w-2.5 h-2.5" /> : <AlertTriangle className="w-2.5 h-2.5" />}
          {call.ok ? 'ok' : 'error'}
        </span>
        <span className="flex-none font-mono text-[10.5px] text-[#52525B] tabular-nums">{duration}</span>
        <ChevronDown className={`w-3 h-3 flex-none text-[#52525B] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t border-[#232329] px-2.5 py-2 space-y-1.5">
          {argEntries.length > 0 && (
            <div className="flex items-start gap-1.5">
              <span className="mt-[1px] flex-none text-[10px] uppercase tracking-wider text-[#52525B]">args</span>
              <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-[#A1A1AA]">
                {JSON.stringify(call.args)}
              </code>
            </div>
          )}
          {summary && (
            <div className="text-[11.5px] text-[#D4D4D8]">{summary}</div>
          )}
          <pre className="max-h-44 overflow-auto rounded-md bg-[#0B0B0D] px-2 py-1.5 font-mono text-[11px] leading-relaxed text-[#A1A1AA] whitespace-pre-wrap break-words">
            {pretty}
          </pre>
        </div>
      )}
    </div>
  );
}

function formatArg(value: unknown): string {
  if (typeof value === 'string') return value.length > 40 ? `"${value.slice(0, 37)}…"` : `"${value}"`;
  return JSON.stringify(value);
}

/** Short human summary for shaped payloads: "products: 1 result", "status: ok". */
function summarize(parsed: unknown, raw: string): string {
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
  return raw.trim().split('\n')[0].slice(0, 160);
}
