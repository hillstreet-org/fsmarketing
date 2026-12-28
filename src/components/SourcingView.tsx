import { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  Loader2,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/seed';
import type { KnowledgeDoc, PluginItem, SkillItem } from '../types';
import { Composer, type ComposerAttachment } from './Composer';

interface SupplierProfile {
  profileName: string;
  platform: string;
  region: string;
  unitPriceUsd: string;
  moq: string;
  leadTimeDays: string;
  customization: string;
  certifications: string;
  bestFor: string;
}

interface SourcingReport {
  productTitle: string;
  marketSummary: string;
  estimatedRetailPrice: string;
  suppliers: SupplierProfile[];
  verificationChecklist: string[];
  negotiationScript: string;
}

interface SourcingViewProps {
  plugins: PluginItem[];
  skills: SkillItem[];
  knowledgeBase: KnowledgeDoc[];
  thinkingMode: 'Auto' | 'Fast' | 'Deep';
  onChangeThinkingMode: (mode: 'Auto' | 'Fast' | 'Deep') => void;
  onTogglePlugin: (id: string) => void;
  onToggleSkill: (id: string) => void;
  onManagePlugins: () => void;
  onManageSkills: () => void;
  onOpenKnowledge: () => void;
  onSaveToOutputs: (title: string, content: string, agentName?: string) => void;
}

export function SourcingView({
  plugins,
  skills,
  knowledgeBase,
  thinkingMode,
  onChangeThinkingMode,
  onTogglePlugin,
  onToggleSkill,
  onManagePlugins,
  onManageSkills,
  onOpenKnowledge,
  onSaveToOutputs,
}: SourcingViewProps) {
  const [query, setQuery] = useState('');
  const [targetMarket, setTargetMarket] = useState('Philippines & US');
  const [targetPrice, setTargetPrice] = useState('$3.50');
  const [moqPref, setMoqPref] = useState('Low MOQ (50–150 units)');
  const [tab, setTab] = useState<'multi' | 'inquiry' | 'compare'>('multi');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<SourcingReport | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);
  const [savedReport, setSavedReport] = useState(false);

  const runComparison = async (promptText: string) => {
    const q = promptText.trim() || query.trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/sourcing/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          targetMarket,
          targetUnitPrice: targetPrice,
          moqPreference: moqPref,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not generate sourcing comparison.');
        return;
      }
      setReport(data as SourcingReport);
    } catch {
      setError('Network error reaching sourcing service.');
    } finally {
      setLoading(false);
    }
  };

  const handleComposerSubmit = (_attachments: ComposerAttachment[]) => {
    runComparison(query);
  };

  const handleSaveReport = () => {
    if (!report) return;
    const md = `# Sourcing Report: ${report.productTitle}

${report.marketSummary}

- **Estimated Retail Price:** ${report.estimatedRetailPrice}
- **Target Market:** ${targetMarket}

## Representative Supplier Profiles
| Profile | Platform | Region | Unit Price | MOQ | Lead Time | Best For |
| --- | --- | --- | --- | --- | --- | --- |
${report.suppliers
  .map(
    (s) =>
      `| ${s.profileName} | ${s.platform} | ${s.region} | ${s.unitPriceUsd} | ${s.moq} | ${s.leadTimeDays} | ${s.bestFor} |`
  )
  .join('\n')}

## Verification Checklist
${report.verificationChecklist.map((v) => `- ${v}`).join('\n')}

## Negotiation Script
${report.negotiationScript}`;

    onSaveToOutputs(
      `${report.productTitle.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 32)}-rfq.md`,
      md,
      'Accio Sourcing Expert'
    );
    setSavedReport(true);
    setTimeout(() => setSavedReport(false), 1800);
  };

  const templates = [
    {
      title: 'High-Rated Athletic Footwear',
      meta: 'Verified OEM · MOQ 100 · $4.20–$7.50',
      prompt: 'Lightweight breathable knit running shoes for D2C TikTok Shop launch under $7 FOB',
    },
    {
      title: 'Insulated Tumbler Free Matches',
      meta: 'Alibaba + 1688 · MOQ 50 · 3–7 days',
      prompt: 'Stainless steel 32oz matte pastel insulated water bottle with custom laser logo',
    },
    {
      title: 'Canvas Tote OEM Suppliers',
      meta: 'Eco-certified · Custom print · Low MOQ',
      prompt: 'Heavyweight 16oz structured canvas tote bags with inner laptop pocket',
    },
  ];

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#0E0E0F] px-8 py-8">
      <div className="max-w-[920px] mx-auto space-y-7">
        {/* Hero Header matching Screenshot 10 */}
        <div className="flex items-center justify-between gap-6">
          <div className="space-y-2 max-w-[580px]">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#2DD4BF] to-[#0284C7] flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4 text-[#042F2E]" />
              </div>
              <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-white">
                Make global sourcing much easier
              </h1>
              <span className="text-[11px] font-semibold bg-[#00A66C] text-white px-2.5 py-0.5 rounded-full">
                Free
              </span>
            </div>
            <p className="text-[14px] text-[#9CA3AF]">
              AI-powered product discovery, supplier evaluation, and negotiation scripts—all in one place.
            </p>
          </div>

          <img
            src={ASSET_IMAGES.sourcingHero}
            alt="Accio Sourcing Expert"
            referrerPolicy="no-referrer"
            className="hidden sm:block w-[138px] h-[138px] object-contain shrink-0 select-none mix-blend-lighten"
          />
        </div>

        {/* Sourcing Composer */}
        <div className="space-y-3">
          <Composer
            placeholder="Share your sourcing needs, a product image, or a link. Compare options, verify suppliers, and draft negotiation scripts..."
            value={query}
            onChange={setQuery}
            onSubmit={handleComposerSubmit}
            isStreaming={loading}
            plugins={plugins}
            skills={skills}
            knowledgeBase={knowledgeBase}
            onTogglePlugin={onTogglePlugin}
            onToggleSkill={onToggleSkill}
            onManagePlugins={onManagePlugins}
            onManageSkills={onManageSkills}
            onOpenKnowledge={onOpenKnowledge}
            thinkingMode={thinkingMode}
            onChangeThinkingMode={onChangeThinkingMode}
            showFreeTag
            helperText="Benchmark supplier profiles across Alibaba.com, 1688, and Global Sources."
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <input
              value={targetMarket}
              onChange={(e) => setTargetMarket(e.target.value)}
              placeholder="Target market"
              className="h-9 px-3 rounded-xl bg-[#151518] border border-[#28282E] text-[12.5px] text-white focus:outline-none focus:border-[#00A66C]"
            />
            <input
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              placeholder="Target unit price (e.g., $3.50)"
              className="h-9 px-3 rounded-xl bg-[#151518] border border-[#28282E] text-[12.5px] text-white focus:outline-none focus:border-[#00A66C]"
            />
            <select
              value={moqPref}
              onChange={(e) => setMoqPref(e.target.value)}
              className="h-9 px-3 rounded-xl bg-[#151518] border border-[#28282E] text-[12.5px] text-white focus:outline-none focus:border-[#00A66C]"
            >
              <option>Low MOQ (50–150 units)</option>
              <option>Test batch (150–500 units)</option>
              <option>OEM Production (500–2,000 units)</option>
              <option>Bulk Factory (2,000+ units)</option>
            </select>
          </div>
        </div>

        {/* Loading / Error */}
        {loading && (
          <div className="rounded-2xl bg-[#151518] border border-[#26262C] p-6 flex items-center gap-3 text-[13.5px] text-[#34D399]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Benchmarking representative factory profiles and MOQ tiers...</span>
          </div>
        )}

        {error && (
          <div className="rounded-2xl bg-[#241618] border border-[#4B2328] p-4 text-[13.5px] text-[#FCA5A5]">
            {error}
          </div>
        )}

        {/* Structured Sourcing Report */}
        {report && (
          <div className="rounded-2xl bg-[#141417] border border-[#27272E] p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-[19px] font-bold text-white">{report.productTitle}</h2>
                <p className="text-[13.5px] text-[#9CA3AF] mt-1">{report.marketSummary}</p>
                <p className="text-[12.5px] text-[#34D399] mt-1.5 font-medium tabular-nums">
                  Estimated retail band: {report.estimatedRetailPrice}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveReport}
                className="h-9 px-4 rounded-full bg-[#182923] border border-[#254A3A] text-[#34D399] text-[12.5px] font-medium inline-flex items-center gap-1.5 hover:bg-[#20382E]"
              >
                {savedReport ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                <span>{savedReport ? 'Saved to Outputs' : 'Save to Task Outputs'}</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-[#2A2A32] text-[#8E8E98]">
                    <th className="py-2.5 px-3 font-medium">Supplier Profile</th>
                    <th className="py-2.5 px-3 font-medium">Platform</th>
                    <th className="py-2.5 px-3 font-medium">Region</th>
                    <th className="py-2.5 px-3 font-medium">Unit Price</th>
                    <th className="py-2.5 px-3 font-medium">MOQ</th>
                    <th className="py-2.5 px-3 font-medium">Lead Time</th>
                    <th className="py-2.5 px-3 font-medium">Best For</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202025]">
                  {report.suppliers.map((s, idx) => (
                    <tr key={idx} className="hover:bg-[#19191E]">
                      <td className="py-3 px-3 font-medium text-white">{s.profileName}</td>
                      <td className="py-3 px-3 text-[#B4B4BE]">{s.platform}</td>
                      <td className="py-3 px-3 text-[#9CA3AF]">{s.region}</td>
                      <td className="py-3 px-3 text-[#34D399] font-mono tabular-nums">{s.unitPriceUsd}</td>
                      <td className="py-3 px-3 text-[#E4E4E7] font-mono tabular-nums">{s.moq}</td>
                      <td className="py-3 px-3 text-[#9CA3AF] tabular-nums">{s.leadTimeDays}</td>
                      <td className="py-3 px-3 text-[#9CA3AF]">{s.bestFor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="rounded-xl bg-[#18181C] border border-[#26262C] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-[13.5px] font-semibold text-white">
                  <ShieldCheck className="w-4 h-4 text-[#34D399]" />
                  <span>Verification Checklist</span>
                </div>
                <ul className="space-y-1.5 text-[12.5px] text-[#B4B4BE]">
                  {report.verificationChecklist.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl bg-[#18181C] border border-[#26262C] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[13.5px] font-semibold text-white">
                    RFQ Negotiation Script
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(report.negotiationScript).catch(() => {});
                      setCopiedScript(true);
                      setTimeout(() => setCopiedScript(false), 1600);
                    }}
                    className="inline-flex items-center gap-1 text-[12px] text-[#34D399] hover:underline"
                  >
                    {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedScript ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-[12.5px] text-[#B4B4BE] leading-relaxed whitespace-pre-wrap">
                  {report.negotiationScript}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Workflow Tabs matching Screenshot 10 */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center gap-3 flex-wrap">
            {(
              [
                { id: 'multi', label: 'Multi-Platform Sourcing' },
                { id: 'inquiry', label: 'Inquiry & Negotiation' },
                { id: 'compare', label: 'Compare & Decide' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors ${
                  tab === item.id
                    ? 'bg-[#25252B] text-white'
                    : 'text-[#8E8E98] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {templates.map((tpl, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setQuery(tpl.prompt);
                  runComparison(tpl.prompt);
                }}
                className="rounded-2xl bg-[#151518] border border-[#26262C] hover:border-[#00A66C]/70 p-4 text-left flex flex-col justify-between gap-4 transition-colors group"
              >
                <div className="space-y-1.5">
                  <div className="w-8 h-8 rounded-lg bg-[#1E2A24] text-[#34D399] flex items-center justify-center">
                    <Search className="w-4 h-4" />
                  </div>
                  <h3 className="text-[14px] font-semibold text-white group-hover:text-[#34D399] transition-colors">
                    {tpl.title}
                  </h3>
                  <p className="text-[12px] text-[#8E8E98]">{tpl.meta}</p>
                </div>
                <div className="flex items-center justify-between text-[12px] text-[#B4B4BE]">
                  <span>Run benchmark</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
