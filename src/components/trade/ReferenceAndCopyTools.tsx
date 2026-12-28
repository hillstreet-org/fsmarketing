import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import {
  ACCIOWORK_REPOS,
  HS_CODE_DATABASE,
  INCOTERMS_2020,
  SKILL_MD_TEMPLATES,
  type HSCodeEntry,
} from '../../data/tradeData';
import { MarkdownRenderer } from '../MarkdownRenderer';

const cardCls = 'rounded-2xl bg-[#151518] border border-[#26262C] p-5';

export function IncotermsCalculator() {
  const [activeCode, setActiveCode] = useState('FOB');
  const rule = INCOTERMS_2020.find((r) => r.code === activeCode) || INCOTERMS_2020[3];

  const rows: Array<{ label: string; key: keyof typeof rule.obligations }> = [
    { label: 'Export Packaging & Labeling', key: 'packaging' },
    { label: 'Origin Export Clearance', key: 'exportClearance' },
    { label: 'Origin Trucking & Port Handling', key: 'originPort' },
    { label: 'Main Freight (Sea / Air / Rail)', key: 'mainFreight' },
    { label: 'Cargo Insurance', key: 'insurance' },
    { label: 'Import Customs Clearance', key: 'importClearance' },
    { label: 'Import Duty & VAT / GST', key: 'importDutyTax' },
    { label: 'Final Delivery to Warehouse', key: 'finalDelivery' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {INCOTERMS_2020.map((r) => (
          <button
            key={r.code}
            type="button"
            onClick={() => setActiveCode(r.code)}
            className={`px-3 py-1.5 rounded-lg text-[12.5px] font-mono font-semibold transition-colors ${
              r.code === activeCode
                ? 'bg-[#00A66C] text-white'
                : 'bg-[#16161A] border border-[#2B2B32] text-[#B4B4BE] hover:text-white'
            }`}
          >
            {r.code}
          </button>
        ))}
      </div>

      <div className={cardCls}>
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div className="max-w-[640px]">
            <h2 className="text-[18px] font-bold text-white">
              {rule.code} — {rule.name}
            </h2>
            <p className="text-[12px] text-[#34D399] mt-0.5">{rule.mode}</p>
            <p className="text-[13.5px] text-[#B4B4BE] mt-2 leading-relaxed">{rule.summary}</p>
          </div>
          <div className="rounded-xl bg-[#101012] border border-[#28282E] px-4 py-3 text-[12.5px] max-w-[300px]">
            <p className="text-[#8E8E98]">Risk Transfer Point</p>
            <p className="text-white font-medium mt-0.5">{rule.riskTransfer}</p>
          </div>
        </div>

        <div className="mb-5">
          <div className="flex justify-between text-[12px] mb-1.5">
            <span className="text-[#34D399]">Seller Cost Share (~{rule.sellerPct}%)</span>
            <span className="text-[#60A5FA]">Buyer Cost Share (~{100 - rule.sellerPct}%)</span>
          </div>
          <div className="h-2.5 rounded-full overflow-hidden flex bg-[#101012]">
            <div className="bg-[#00A66C] transition-all" style={{ width: `${rule.sellerPct}%` }} />
            <div className="bg-[#3B82F6] transition-all" style={{ width: `${100 - rule.sellerPct}%` }} />
          </div>
        </div>

        <div className="divide-y divide-[#222227] border-t border-[#222227]">
          {rows.map((r) => {
            const owner = rule.obligations[r.key];
            return (
              <div key={r.key} className="py-2.5 flex items-center justify-between text-[13px]">
                <span className="text-[#D4D4D8]">{r.label}</span>
                <span
                  className={`font-semibold ${
                    owner === 'Seller'
                      ? 'text-[#34D399]'
                      : owner === 'Buyer'
                      ? 'text-[#60A5FA]'
                      : 'text-[#A1A1AA]'
                  }`}
                >
                  {owner}
                </span>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-[12.5px] text-[#9CA3AF]">
          <strong className="text-white">Best for:</strong> {rule.bestFor}
        </p>
      </div>
    </div>
  );
}

export function HsCodeLookup({
  onSelectForDuty,
}: {
  onSelectForDuty: (entry: HSCodeEntry, target: 'uk-duty' | 'global-duty') => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  const categories = ['All', ...Array.from(new Set(HS_CODE_DATABASE.map((e) => e.category)))];

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HS_CODE_DATABASE.filter((e) => {
      if (category !== 'All' && e.category !== category) return false;
      if (!q) return true;
      return (
        e.hs6.includes(q) ||
        e.hts10.includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search HS code or product (e.g., joggers, potato, tumbler, 6110)..."
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#151518] border border-[#2C2C33] text-[13px] text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#00A66C]"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-10 px-3 rounded-xl bg-[#151518] border border-[#2C2C33] text-[13px] text-white"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className={`${cardCls} overflow-x-auto p-0`}>
        <table className="w-full text-left border-collapse text-[12.5px]">
          <thead>
            <tr className="border-b border-[#27272E] bg-[#19191E] text-[#8E8E98]">
              <th className="py-3 px-4 font-medium">HS-6 / HTS-10</th>
              <th className="py-3 px-4 font-medium">Description</th>
              <th className="py-3 px-3 font-medium text-right">US MFN</th>
              <th className="py-3 px-3 font-medium text-right">CN 301</th>
              <th className="py-3 px-3 font-medium text-right">UK</th>
              <th className="py-3 px-3 font-medium text-right">EU</th>
              <th className="py-3 px-3 font-medium text-right">PH</th>
              <th className="py-3 px-4 font-medium text-right">Use</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#202026]">
            {matches.map((e) => (
              <tr key={e.hts10} className="hover:bg-[#19191F]">
                <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                  <div className="text-[#34D399] font-semibold">{e.hs6}</div>
                  <div className="text-[11px] text-[#71717A]">{e.hts10}</div>
                </td>
                <td className="py-3 px-4">
                  <div className="text-white font-medium">{e.name}</div>
                  <div className="text-[11.5px] text-[#8E8E98] mt-0.5">{e.notes}</div>
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#E4E4E7]">{e.usDutyPct.toFixed(1)}%</td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#F59E0B]">{e.usSection301Pct.toFixed(1)}%</td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#E4E4E7]">{e.ukDutyPct.toFixed(1)}%</td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#E4E4E7]">{e.euDutyPct.toFixed(1)}%</td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#E4E4E7]">{e.phDutyPct.toFixed(1)}%</td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onSelectForDuty(e, 'global-duty')}
                    className="text-[11.5px] text-[#34D399] hover:underline mr-2.5"
                  >
                    Global
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectForDuty(e, 'uk-duty')}
                    className="text-[11.5px] text-[#60A5FA] hover:underline"
                  >
                    UK
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ProductDescriptionTool({
  onSaveToOutputs,
}: {
  onSaveToOutputs: (title: string, content: string, agentName?: string) => void;
}) {
  const [platform, setPlatform] = useState<'Amazon' | 'Shopify' | 'TikTok Shop' | 'eBay' | 'Etsy'>('TikTok Shop');
  const [title, setTitle] = useState('Quick-Dry Tapered Men Joggers');
  const [features, setFeatures] = useState('4-way stretch breathable poly-spandex, hidden zipper pockets, elastic drawstring waist, sweat-wicking PH-weather fabric');
  const [audience, setAudience] = useState('Commuters, gym-goers & streetwear buyers (18–30)');
  const [keywords, setKeywords] = useState('breathable joggers, lightweight cargo pants, zipper pocket gym joggers');
  const [output, setOutput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const buildLocalListing = (preserveNotice = false) => {
    const bulletList = features
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const kwList = keywords
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const md =
      platform === 'Amazon'
        ? `## Amazon Listing Copy\n\n**SEO Title (${title.length + 46} chars):**\n${title} — ${bulletList.slice(0, 2).join(', ')} for ${audience}\n\n**Bullet Points:**\n${bulletList.map((b, i) => `${i + 1}. **${['BUILT FOR COMFORT', 'ALL-DAY FUNCTION', 'PREMIUM DETAILING', 'MADE TO MOVE', 'EASY CARE'][i % 5]}:** ${b}. Engineered for ${audience}.`).join('\n')}\n\n**Product Description:**\nUpgrade your rotation with the **${title}**. Designed specifically for ${audience}, it combines ${bulletList.join(', ')}.\n\n**Backend Search Terms (≤ 249 bytes):**\n\`${kwList.join(' ')}\``
        : platform === 'TikTok Shop'
        ? `## TikTok Shop Mobile Listing\n\n**Hook Headline:**\n${title} — Finally comfortable all day!\n\n**Scannable Highlights:**\n${bulletList.map((b) => `- ${b}`).join('\n')}\n\n**Why Buyers Love It:**\nBuilt for ${audience}. Pairs cleanly with sneakers, slides, or oversized tees. Tap the yellow basket to check available sizes & colors.\n\n**Search Tags:** ${kwList.map((k) => `#${k.replace(/\s+/g, '')}`).join(' ')}`
        : `## ${platform} Product Description\n\n**SEO Title:**\n${title} | ${kwList[0] || 'Everyday Essential'}\n\n**Hero Summary:**\nMeet the **${title}** — crafted for ${audience}. Every detail balances comfort, durability, and clean everyday styling.\n\n**Key Features:**\n${bulletList.map((b) => `- **${b}**`).join('\n')}\n\n**SEO Meta Description (≤ 155 chars):**\nShop ${title}: ${bulletList.slice(0, 2).join(' & ')}. Designed for ${audience}. Fast dispatch.\n\n**Target Keywords:** ${kwList.join(', ')}`;

    setOutput(md);
    if (!preserveNotice) {
      setAiNotice(null);
    }
  };

  const enhanceWithGemini = async () => {
    setAiLoading(true);
    setAiNotice(null);
    try {
      const res = await fetch('/api/description/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform, title, features, audience, keywords }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiNotice(`${data.error || 'AI service unavailable.'} Generated local SEO template below instead.`);
        buildLocalListing(true);
        return;
      }
      setOutput(data.content || '');
    } catch {
      setAiNotice('Network error — generated local SEO template below instead.');
      buildLocalListing(true);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className={`${cardCls} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold text-white">
              Open Accio Product Description Generator
            </h2>
            <p className="text-[12.5px] text-[#8E8E98]">
              ClawHub skill · Works instantly offline via SEO templates or enhanced with Gemini.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['TikTok Shop', 'Amazon', 'Shopify', 'eBay', 'Etsy'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlatform(p)}
                className={`px-3 py-1 rounded-full text-[12px] font-medium ${
                  platform === p
                    ? 'bg-[#00A66C] text-white'
                    : 'bg-[#101012] border border-[#2C2C33] text-[#A1A1AA] hover:text-white'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-[11.5px] text-[#8E8E98] mb-1">Product title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#101012] border border-[#2C2C33] text-[13px] text-white focus:outline-none focus:border-[#00A66C]" />
          </div>
          <div>
            <label className="block text-[11.5px] text-[#8E8E98] mb-1">Target audience</label>
            <input value={audience} onChange={(e) => setAudience(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#101012] border border-[#2C2C33] text-[13px] text-white focus:outline-none focus:border-[#00A66C]" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11.5px] text-[#8E8E98] mb-1">Key features (comma separated)</label>
            <textarea rows={2} value={features} onChange={(e) => setFeatures(e.target.value)} className="w-full p-3 rounded-lg bg-[#101012] border border-[#2C2C33] text-[13px] text-white focus:outline-none focus:border-[#00A66C]" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11.5px] text-[#8E8E98] mb-1">SEO keywords (comma separated)</label>
            <input value={keywords} onChange={(e) => setKeywords(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#101012] border border-[#2C2C33] text-[13px] text-white focus:outline-none focus:border-[#00A66C]" />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => buildLocalListing(false)}
            className="h-9 px-4 rounded-full bg-white hover:bg-[#E4E4E7] text-[#0E0E0F] text-[13px] font-semibold"
          >
            Generate instantly
          </button>
          <button
            type="button"
            disabled={aiLoading}
            onClick={enhanceWithGemini}
            className="h-9 px-4 rounded-full bg-[#00A66C] hover:bg-[#059669] disabled:opacity-60 text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            {aiLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Enhance with AI</span>
          </button>
        </div>

        {aiNotice && (
          <p className="text-[12px] text-[#F59E0B]">{aiNotice}</p>
        )}
      </div>

      {output && (
        <div className={`${cardCls} space-y-3`}>
          <div className="flex items-center justify-between border-b border-[#24242A] pb-2.5">
            <span className="text-[13.5px] font-semibold text-white">{platform} Listing Output</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(output).catch(() => {});
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="h-8 px-3 rounded-full bg-[#222228] text-[12px] text-white inline-flex items-center gap-1"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onSaveToOutputs(
                    `${platform.toLowerCase().replace(/\s+/g, '-')}-listing.md`,
                    output,
                    'Product Description Generator'
                  )
                }
                className="h-8 px-3 rounded-full bg-[#182923] border border-[#254A3A] text-[12px] text-[#34D399] inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Save
              </button>
            </div>
          </div>
          <MarkdownRenderer content={output} />
        </div>
      )}
    </div>
  );
}

export function ReposAndSkillsHub({
  onJumpToTab,
}: {
  onJumpToTab: (tab: string) => void;
}) {
  const [viewSkill, setViewSkill] = useState<{ name: string; content: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const downloadMd = (name: string, content: string) => {
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}.SKILL.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {ACCIOWORK_REPOS.map((repo) => (
          <div key={repo.id} className={`${cardCls} flex flex-col justify-between gap-3`}>
            <div>
              <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#8E8E98] mb-1.5">
                <span className="text-[#34D399] font-medium">Installed</span>
                <span>{repo.category} · {repo.license}</span>
              </div>
              <h3 className="text-[13.5px] font-semibold text-white break-words">{repo.name}</h3>
              <p className="text-[12px] text-[#9CA3AF] mt-1.5 leading-relaxed">{repo.summary}</p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#222227]">
              {repo.toolTab ? (
                <button
                  type="button"
                  onClick={() => onJumpToTab(repo.toolTab!)}
                  className="text-[12px] font-medium text-[#34D399] hover:underline inline-flex items-center gap-1"
                >
                  Open tool <ArrowRight className="w-3 h-3" />
                </button>
              ) : (
                <span className="text-[11.5px] text-[#71717A]">{repo.mappedSection}</span>
              )}
              <a
                href={repo.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#8E8E98] hover:text-white inline-flex items-center gap-1 text-[11.5px]"
              >
                Source <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        ))}
      </div>

      <div className={cardCls}>
        <h3 className="text-[15px] font-semibold text-white mb-3">
          Installed SKILL.md Playbooks
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {Object.entries(SKILL_MD_TEMPLATES).map(([key, md]) => (
            <div
              key={key}
              className="rounded-xl bg-[#101012] border border-[#26262C] px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileCode2 className="w-4 h-4 text-[#34D399] shrink-0" />
                <span className="text-[12.5px] font-mono text-[#E4E4E7] truncate">{key}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewSkill({ name: key, content: md })}
                  className="text-[12px] text-[#60A5FA] hover:underline"
                >
                  Inspect
                </button>
                <button
                  type="button"
                  onClick={() => downloadMd(key, md)}
                  className="text-[#8E8E98] hover:text-white"
                  title="Download SKILL.md"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {viewSkill && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[660px] max-h-[82vh] flex flex-col rounded-2xl bg-[#18181B] border border-[#2E2E35] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#27272E] flex items-center justify-between">
              <span className="text-[14px] font-mono font-semibold text-white">
                {viewSkill.name}/SKILL.md
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(viewSkill.content).catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="h-7 px-2.5 rounded-md bg-[#26262E] text-[12px] text-white"
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button type="button" onClick={() => setViewSkill(null)} className="text-[#71717A] hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <pre className="p-5 overflow-y-auto text-[12px] font-mono text-[#D4D4D8] whitespace-pre-wrap">
              {viewSkill.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
