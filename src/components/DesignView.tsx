import React, { useRef, useState } from 'react';
import { MODEL_OPTIONS, useModelAvailability, type ModelId } from '../lib/models';
import {
  ArrowLeftRight,
  ArrowUp,
  Box,
  Check,
  ChevronDown,
  Copy,
  Download,
  Loader2,
  Paperclip,
  Plus,
  Puzzle,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/seed';
import { MarkdownRenderer } from './MarkdownRenderer';

interface DesignViewProps {
  onSaveToOutputs: (title: string, content: string, agentName?: string) => void;
}

interface DeckSpecialist {
  id: string;
  name: string;
  bg: string;
  image: string;
  placeholder: string;
  defaultFormat: string;
  lockedModeLabel: string;
}

const DECK_SPECIALISTS: DeckSpecialist[] = [
  {
    id: 'design-expert',
    name: 'Design Expert',
    bg: 'rgb(171, 116, 180)',
    image: ASSET_IMAGES.designExpert,
    placeholder: 'Generate a marketing poster for headphones.',
    defaultFormat: 'Marketing Poster & Ad Carousel Brief',
    lockedModeLabel: 'Design',
  },
  {
    id: 'ugc-creator',
    name: 'UGC Brief Builder',
    bg: 'rgb(96, 152, 112)',
    image: ASSET_IMAGES.ugcCreator,
    placeholder: 'Create a 30s Tagalog TikTok UGC script for quick-dry joggers.',
    defaultFormat: 'TikTok 9:16 UGC Video (30–45s)',
    lockedModeLabel: 'UGC Script',
  },
  {
    id: 'global-seller',
    name: 'Gallery Studio',
    bg: 'rgb(192, 148, 86)',
    image: ASSET_IMAGES.globalSeller,
    placeholder: 'Design a 5-frame Shopify & Amazon product listing gallery.',
    defaultFormat: 'E-Commerce 5-Frame Product Gallery Direction',
    lockedModeLabel: 'Listing Art',
  },
  {
    id: 'sourcing-expert',
    name: 'Packaging Brief',
    bg: 'rgb(88, 140, 178)',
    image: ASSET_IMAGES.sourcingExpert,
    placeholder: 'Draft a retail gift box dieline & factory print spec brief.',
    defaultFormat: 'Marketing Poster & Ad Carousel Brief',
    lockedModeLabel: 'Packaging',
  },
];

interface RefMedia {
  name: string;
  url: string;
}

export function DesignView({ onSaveToOutputs }: DesignViewProps) {
  const [deckIndex, setDeckIndex] = useState(0);
  const [deckExpanded, setDeckExpanded] = useState(false);
  const [product, setProduct] = useState('');
  const [format, setFormat] = useState(DECK_SPECIALISTS[0].defaultFormat);
  const [language, setLanguage] = useState('English (or Tagalog / natural Filipino)');
  const [audience, setAudience] = useState('E-commerce & social shoppers, age 18–34');
  const [goal, setGoal] = useState('Stop-the-scroll clicks & high conversion');
  const [model, setModel] = useState<ModelId>('Auto');
  const modelAvailability = useModelAvailability();
  const [pluginMenuOpen, setPluginMenuOpen] = useState(false);
  const [pluginQuery, setPluginQuery] = useState('');
  const [enabledPlugins, setEnabledPlugins] = useState<string[]>([
    'Accio Sourcing Toolkit',
    'Global Seller Agent',
    'Documents',
    'China E-Commerce Operation Toolkit',
    'Presentations',
    'Spreadsheets',
    'Live Sites',
  ]);
  const DESIGN_PLUGINS = [
    'Accio Sourcing Toolkit',
    'Global Seller Agent',
    'Documents',
    'China E-Commerce Operation Toolkit',
    'Presentations',
    'Spreadsheets',
    'Live Sites',
  ];
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [showBriefOptions, setShowBriefOptions] = useState(false);
  const [refs, setRefs] = useState<RefMedia[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState('');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const active = DECK_SPECIALISTS[deckIndex];

  // Rotate deck order so selected card is front (index 0) and others peek behind
  const orderedDeck = DECK_SPECIALISTS.map(
    (_, offset) => DECK_SPECIALISTS[(deckIndex + offset) % DECK_SPECIALISTS.length]
  );

  const handleCycleDeck = () => {
    const nextIdx = (deckIndex + 1) % DECK_SPECIALISTS.length;
    setDeckIndex(nextIdx);
    setFormat(DECK_SPECIALISTS[nextIdx].defaultFormat);
  };

  const handleSelectCard = (id: string) => {
    const idx = DECK_SPECIALISTS.findIndex((c) => c.id === id);
    if (idx !== -1) {
      setDeckIndex(idx);
      setFormat(DECK_SPECIALISTS[idx].defaultFormat);
      setDeckExpanded(false);
    }
  };

  const handleMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    const next = files.map((file) => ({
      name: file.name,
      url: URL.createObjectURL(file),
    }));
    setRefs((prev) => [...prev, ...next].slice(0, 4));
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const promptText = product.trim() || active.placeholder;
    setLoading(true);
    setError(null);
    try {
      const refNote =
        refs.length > 0 ? ` (Reference images attached: ${refs.map((r) => r.name).join(', ')})` : '';
      const res = await fetch('/api/design/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product: `${promptText}${refNote}`,
          format,
          language,
          audience,
          goal,
          model,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not generate creative brief.');
        return;
      }
      setOutput(data.content || '');
    } catch {
      setError('Network error reaching Design Expert service.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 h-full flex flex-col bg-[#0E0E0F] overflow-hidden relative">
      {/* Main scrollable hero stage matching Accio Work Design view */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-5 sm:px-10">
        <div
          className={`mx-auto flex flex-col ${
            output || error || showBriefOptions
              ? 'pt-10 pb-12'
              : 'min-h-full justify-center pb-16'
          }`}
          style={{ width: 'min(800px, 100%)' }}
        >
          {/* Stacked Agent Card Deck + Greeting */}
          <div className="relative w-full pl-2 sm:pl-5">
            <div className="relative flex items-center" style={{ minHeight: '164px' }}>
              {/* Stacked Cards Hover Zone */}
              <div
                className="relative shrink-0"
                style={{ width: deckExpanded ? '460px' : '172px', height: '166px', marginBottom: '-30px', zIndex: 4 }}
                onMouseEnter={() => setDeckExpanded(true)}
                onMouseLeave={() => setDeckExpanded(false)}
              >
                {orderedDeck.map((card, pos) => {
                  const isFront = pos === 0;
                  const collapsedTransforms = [
                    'translate(0px, 34px) rotate(0deg) scale(1)',
                    'translate(16px, 28px) rotate(5deg) scale(0.95)',
                    'translate(29px, 24px) rotate(10deg) scale(0.9)',
                    'translate(39px, 22px) rotate(14deg) scale(0.85)',
                  ];
                  const expandedX = pos * 110;
                  const transform = deckExpanded
                    ? `translate(${expandedX}px, ${isFront ? 28 : 34}px) rotate(0deg) scale(${isFront ? 1 : 0.96})`
                    : collapsedTransforms[pos] || collapsedTransforms[3];

                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleSelectCard(card.id)}
                      className={`group text-left absolute left-0 top-0 flex flex-col items-center justify-start gap-2 rounded-xl border p-2 transition-all duration-300 ease-out ${
                        isFront
                          ? 'bg-white dark:bg-[#19191E] border-[#E5E7EB] dark:border-[#34343D] shadow-[0_12px_30px_rgba(0,0,0,0.12)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.45)]'
                          : 'bg-[#FAFAFA] dark:bg-[#151519] border-[#EEEEEE] dark:border-[#292930] hover:border-[#1EAD6F]/70 dark:hover:border-[#00A66C]/70 shadow-md dark:shadow-lg'
                      }`}
                      style={{
                        width: '144px',
                        minHeight: '132px',
                        transform,
                        transformOrigin: 'left top',
                        zIndex: 10 - pos,
                        opacity: deckExpanded || pos < 3 ? 1 : 0.6,
                      }}
                    >
                      <div
                        className="relative flex w-full shrink-0 items-center justify-center overflow-hidden rounded-md"
                        style={{ height: '68px', backgroundColor: card.bg }}
                      >
                        <img
                          src={card.image}
                          alt={card.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-top"
                        />
                      </div>
                      <p
                        className={`w-full text-center text-[13.5px] font-medium leading-tight line-clamp-2 ${
                          isFront
                            ? 'text-[#111827] dark:text-white'
                            : 'text-[#52525B] dark:text-[#A1A1AA] group-hover:text-[#111827] dark:group-hover:text-white'
                        }`}
                      >
                        {card.name}
                      </p>
                    </button>
                  );
                })}

                {/* Circular Swap Button */}
                {!deckExpanded && (
                  <button
                    type="button"
                    onClick={handleCycleDeck}
                    title="Switch design specialist"
                    aria-label="Switch design specialist"
                    className="absolute z-20 w-7 h-7 rounded-full bg-[#222228] hover:bg-[#2E2E36] border border-[#383842] text-[#D4D4D8] hover:text-white flex items-center justify-center shadow-lg transition-colors"
                    style={{ left: '131px', top: '124px' }}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Hero Greeting right beside stacked cards */}
              <h1
                className={`hidden sm:block text-[24px] font-semibold tracking-tight text-[#111827] dark:text-white transition-opacity duration-200 pl-8 pb-2 ${
                  deckExpanded ? 'opacity-0 pointer-events-none' : 'opacity-100'
                }`}
              >
                Where should we start today, boss?
              </h1>
            </div>
          </div>

          {/* Signature Rounded-24 Composer with soft emerald bottom aura */}
          <form onSubmit={handleGenerate} className="relative z-20 w-full">
            {/* Soft ambient emerald glow under composer */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-2.5 left-12 right-12 h-8 rounded-full bg-[#1EAD6F]/30 dark:bg-[#00A66C]/25 blur-2xl"
            />

            <div className="relative flex flex-col justify-between overflow-visible rounded-[24px] border border-[#E5E7EB] dark:border-[#2C2C33] bg-white dark:bg-[#18181C] p-3.5 min-h-[164px] shadow-[0_12px_36px_rgba(0,0,0,0.08)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.45)] focus-within:border-[#C5D8CF] dark:focus-within:border-[#3F3F49] transition-colors">
              {/* Top Section: Tilted Reference Media Zone + Textarea */}
              <div className="flex min-h-[88px] w-full items-start gap-3.5">
                {/* Media drop zone (64x84px tilted card matching screenshot) */}
                <div className="shrink-0 relative" style={{ width: '68px', height: '86px' }}>
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={handleMediaUpload}
                  />
                  {refs.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      title="Attach reference product image"
                      className="w-[62px] h-[80px] rounded-xl bg-[#222228] hover:bg-[#2A2A32] border border-[#34343D] hover:border-[#00A66C]/60 flex items-center justify-center text-[#8E8E98] hover:text-[#34D399] transition-all -rotate-6 hover:rotate-0 shadow-md"
                    >
                      <Paperclip className="w-5 h-5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      title="Add or inspect reference images"
                      className="relative w-[64px] h-[82px]"
                    >
                      <img
                        src={refs[0].url}
                        alt={refs[0].name}
                        className="w-[62px] h-[80px] object-cover rounded-xl border border-[#383842] -rotate-3 shadow-md"
                      />
                      {refs.length > 1 && (
                        <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full bg-[#00A66C] text-[10px] font-bold text-white tabular-nums">
                          +{refs.length - 1}
                        </span>
                      )}
                    </button>
                  )}
                </div>

                {/* Main Prompt Input */}
                <div className="min-w-0 flex-1 pt-1">
                  <textarea
                    rows={3}
                    value={product}
                    onChange={(e) => setProduct(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleGenerate();
                      }
                    }}
                    placeholder={active.placeholder}
                    className="w-full resize-none bg-transparent text-[15.5px] leading-6 text-[#111827] dark:text-white placeholder:text-[#9CA3AF] dark:placeholder:text-[#71717A] focus:outline-none min-h-[78px]"
                  />
                  {refs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pb-1">
                      {refs.map((r, i) => (
                        <span
                          key={`${r.name}-${i}`}
                          className="inline-flex items-center gap-1 rounded-md bg-[#222228] px-2 py-0.5 text-[11px] text-[#B4B4BE]"
                        >
                          <span className="max-w-[130px] truncate">{r.name}</span>
                          <button
                            type="button"
                            onClick={() => setRefs((prev) => prev.filter((_, idx) => idx !== i))}
                            className="text-[#71717A] hover:text-white"
                            aria-label={`Remove ${r.name}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Toolbar matching Accio Work Design view */}
              <div className="flex items-center justify-between gap-2 pt-3 min-h-[36px]">
                <div className="flex items-center gap-2 min-w-0">
                  {/* `+` + Plugins pill container */}
                  <div className="flex items-center h-8 rounded-[18px] bg-[#222228] border border-[#2F2F38] p-0.5 gap-0.5">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="w-7 h-7 rounded-full hover:bg-[#2F2F38] flex items-center justify-center text-[#D4D4D8] hover:text-white transition-colors"
                      title="Attach reference photo"
                      aria-label="Attach reference photo"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setPluginMenuOpen((v) => !v);
                          setShowBriefOptions(false);
                        }}
                        className={`h-7 px-2.5 rounded-full flex items-center gap-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                          showBriefOptions || pluginMenuOpen
                            ? 'bg-[#2E2E38] text-white'
                            : 'text-[#D4D4D8] hover:bg-[#2F2F38] hover:text-white'
                        }`}
                      >
                        <Puzzle className="w-3.5 h-3.5 text-[#A1A1AA]" />
                        <span>Plugins</span>
                      </button>

                      {pluginMenuOpen && (
                        <div className="absolute left-0 bottom-full mb-2 w-[300px] rounded-2xl bg-[#18181B] border border-[#2E2E35] shadow-2xl p-3 z-40">
                          <input
                            value={pluginQuery}
                            onChange={(e) => setPluginQuery(e.target.value)}
                            placeholder="Add files or photos"
                            className="w-full h-9 px-3 rounded-lg bg-[#111113] border border-[#2D2D34] text-[13px] text-white placeholder:text-[#71717A] focus:outline-none"
                          />
                          <div className="mt-3 max-h-[240px] overflow-y-auto space-y-1.5">
                            {DESIGN_PLUGINS.filter((p) =>
                              p.toLowerCase().includes(pluginQuery.trim().toLowerCase())
                            ).map((name) => {
                              const on = enabledPlugins.includes(name);
                              return (
                                <div
                                  key={name}
                                  className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-[#222226]"
                                >
                                  <span className="w-6 h-6 rounded-md bg-[#2A2A32] flex items-center justify-center text-[10px] text-[#C4C4CE] shrink-0">
                                    {name.slice(0, 1)}
                                  </span>
                                  <span className="flex-1 min-w-0 text-[12.5px] text-[#D4D4D8] truncate">
                                    {name}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Toggle ${name}`}
                                    onClick={() =>
                                      setEnabledPlugins((prev) =>
                                        prev.includes(name)
                                          ? prev.filter((n) => n !== name)
                                          : [...prev, name]
                                      )
                                    }
                                    className={`w-8 h-[18px] rounded-full p-0.5 transition-colors shrink-0 ${
                                      on ? 'bg-[#10B981]' : 'bg-[#34343B]'
                                    }`}
                                  >
                                    <span
                                      className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                                        on ? 'translate-x-3.5' : 'translate-x-0'
                                      }`}
                                    />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                          <button
                            type="button"
                            className="mt-2 w-full text-left px-2 py-2 text-[12.5px] text-[#A1A1AA] hover:text-white rounded-lg hover:bg-[#222226]"
                          >
                            Manage Plugins
                          </button>
                          <div className="mt-1 border-t border-[#26262C] pt-1">
                            {['Skills', 'Knowledge Base'].map((label) => (
                              <button
                                key={label}
                                type="button"
                                className="w-full flex items-center justify-between px-2 py-2 text-[12.5px] text-[#D4D4D8] hover:bg-[#222226] rounded-lg"
                              >
                                <span>{label}</span>
                                <span className="text-[#5B5B66]">›</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Locked emerald Design mode chip */}
                  <div
                    className="h-8 px-2.5 rounded-[18px] bg-[#152B23] border border-[#214D3D] text-[#34D399] inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap"
                    title="Design mode is always active for this specialist."
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{active.lockedModeLabel}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowBriefOptions((v) => !v)}
                    className="hidden sm:inline-flex h-8 px-2.5 rounded-[18px] text-[12.5px] text-[#8E8E98] hover:text-white hover:bg-[#222228] items-center gap-1 transition-colors"
                    title="Toggle brief settings"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Brief options</span>
                  </button>
                </div>

                {/* Right controls: Auto selector + circular Send button */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setModeMenuOpen((o) => !o)}
                      className="h-8 px-2.5 rounded-lg text-[12.5px] text-[#D4D4D8] hover:bg-[#24242B] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Box className="w-3.5 h-3.5 text-[#8E8E98]" />
                      <span>{model}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-[#71717A]" />
                    </button>
                    {modeMenuOpen && (
                      <div className="absolute right-0 bottom-full mb-2 w-48 rounded-xl bg-[#18181B] border border-[#2E2E35] shadow-2xl p-1 z-30">
                        {MODEL_OPTIONS.map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => {
                              setModel(option.id);
                              setModeMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 text-left px-3 py-1.5 rounded-lg text-[12.5px] ${
                              model === option.id
                                ? 'bg-[#26262E] text-white font-medium'
                                : 'text-[#B4B4BE] hover:bg-[#212127]'
                            }`}
                          >
                            <span>{option.label}</span>
                            <span className="text-[10.5px] text-[#71717A]">
                              {modelAvailability && modelAvailability[option.id] === false ? 'Not connected' : option.multiplier || option.badge || ''}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    aria-label="Generate design brief"
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                      loading
                        ? 'bg-[#00A66C]/70 text-white'
                        : product.trim()
                        ? 'bg-[#00A66C] hover:bg-[#059669] text-white'
                        : 'bg-[#17362A] text-[#34D399]/80 hover:bg-[#1E4737]'
                    }`}
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowUp className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Optional expandable brief settings */}
          {showBriefOptions && (
            <div className="mt-4 rounded-2xl bg-[#141418] border border-[#25252C] p-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11.5px] text-[#8E8E98] mb-1">Deliverable format</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#101012] border border-[#2D2D34] text-[13px] text-white"
                >
                  <option>Marketing Poster & Ad Carousel Brief</option>
                  <option>TikTok 9:16 UGC Video (30–45s)</option>
                  <option>Instagram Reels / Shorts Storyboard (15–30s)</option>
                  <option>E-Commerce 5-Frame Product Gallery Direction</option>
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] text-[#8E8E98] mb-1">Language & voice</label>
                <input
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#101012] border border-[#2D2D34] text-[13px] text-white"
                />
              </div>
              <div>
                <label className="block text-[11.5px] text-[#8E8E98] mb-1">Target audience</label>
                <input
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#101012] border border-[#2D2D34] text-[13px] text-white"
                />
              </div>
              <div>
                <label className="block text-[11.5px] text-[#8E8E98] mb-1">Campaign goal</label>
                <input
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#101012] border border-[#2D2D34] text-[13px] text-white"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-2xl bg-[#241618] border border-[#4B2328] p-4 text-[13px] text-[#FCA5A5]">
              {error}
            </div>
          )}

          {output && (
            <div className="mt-5 rounded-2xl bg-[#141417] border border-[#26262C] p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#242429]">
                <h2 className="text-[15px] font-semibold text-white">
                  {active.name} Deliverable
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(output).catch(() => {});
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1600);
                    }}
                    className="h-8 px-3 rounded-full bg-[#222228] hover:bg-[#2C2C34] text-[12px] text-[#E4E4E7] inline-flex items-center gap-1.5"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-[#34D399]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveToOutputs(
                        `design-brief-${Date.now().toString().slice(-4)}.md`,
                        output,
                        active.name
                      );
                      setSaved(true);
                      setTimeout(() => setSaved(false), 1800);
                    }}
                    className="h-8 px-3 rounded-full bg-[#182923] border border-[#254A3A] text-[12px] text-[#34D399] inline-flex items-center gap-1.5"
                  >
                    {saved ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                    <span>{saved ? 'Saved' : 'Save to Outputs'}</span>
                  </button>
                </div>
              </div>
              <MarkdownRenderer content={output} />
            </div>
          )}
        </div>
      </div>

      {/* Bottom AI disclaimer matching Accio Work */}
      <div className="shrink-0 px-6 py-3">
        <p className="mx-auto w-full max-w-[800px] text-center text-[11.5px] text-[#71717A]">
          Content is AI-generated. Always verify accuracy before publishing.
        </p>
      </div>
    </div>
  );
}
