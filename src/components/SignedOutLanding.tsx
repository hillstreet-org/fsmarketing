import { useEffect, useRef, useState } from 'react';
import { t, useLocale } from '../lib/i18n';
import { MODEL_OPTIONS, useModelAvailability, type ModelId } from '../lib/models';
import { ArrowUp, ArrowUpRight, Box, ChevronDown, Plus, Puzzle } from 'lucide-react';

const CATEGORY_CHIPS: { en: string; zh: string }[] = [
  { en: 'Source products', zh: '找货源' },
  { en: 'Image editing', zh: '图片处理' },
  { en: 'Document editing', zh: '文档处理' },
  { en: 'Data analysis', zh: '数据分析' },
  { en: 'Product visuals', zh: '商品素材' },
  { en: 'Trend discovery', zh: '趋势发现' },
  { en: 'Marketing visuals', zh: '营销视觉' },
  { en: 'Slides', zh: '幻灯片' },
  { en: 'Compare & decide', zh: '比较决策' },
  { en: 'Inquiry & negotiation', zh: '询盘 & 谈判' },
  { en: 'Everyday admin', zh: '日常事务' },
  { en: 'Product design', zh: '产品设计' },
  { en: 'Product spec images', zh: '商品参数图' },
  { en: 'Product video', zh: '商品视频' },
  { en: 'Logistics', zh: '物流服务' },
  { en: 'Brand design', zh: '品牌设计' },
  { en: 'Company website', zh: '企业官网' },
  { en: 'Product showcase', zh: '产品展示' },
  { en: 'Store decoration', zh: '店铺装修' },
  { en: 'Landing page', zh: '落地页' },
  { en: 'Dashboard', zh: '仪表盘' },
  { en: 'Product testing', zh: '产品测试' },
  { en: 'Blog', zh: '博客' },
  { en: 'Link in bio', zh: '链接聚合页' },
  { en: 'Portfolio', zh: '作品集' },
  { en: 'Media kit', zh: '媒体资料包' },
  { en: 'Finance', zh: '财务' },
  { en: 'HR workflows', zh: 'HR 工作流' },
];

const SOURCING_PROMPTS: { en: string; zh: string }[] = [
  { en: 'Buying on a budget? Search across platforms by order quantity and target price', zh: '想按预算采购？按订购数量和目标价，跨平台找货' },
  { en: 'Need a supplier who can customize? Match suppliers by customization and certification', zh: '想能做定制的供应商？按定制和认证要求匹配商家' },
  { en: 'Need small-batch stock? Quickly find low-MOQ products', zh: '想小批量拿现货？快速找到低起订量商品' },
  { en: 'Upload an image to find the same product fast', zh: '上传图片，快速找同款' },
];

function AccioMark() {
  return (
    <div className="w-11 h-11 rounded-[12px] bg-[rgb(193,225,146)] flex items-center justify-center shadow-sm">
      <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
        <rect x="6" y="7" width="24" height="22" rx="4" fill="#18181B" />
        <path d="M18 12L24.5 24H21.2L19.9 21.3H16.1L14.8 24H11.5L18 12Z" fill="#FAFAFA" />
        <path d="M16.9 19H19.1L18 16.5L16.9 19Z" fill="#18181B" />
      </svg>
    </div>
  );
}

export function SignedOutLanding({
  onRequireLogin,
  model,
  onChangeModel,
}: {
  onRequireLogin: () => void;
  model: ModelId;
  onChangeModel: (model: ModelId) => void;
}) {
  useLocale();
  const [activeChip, setActiveChip] = useState('Source products');
  const [draft, setDraft] = useState('');
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const modelRef = useRef<HTMLDivElement>(null);
  const modelAvailability = useModelAvailability();

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (modelRef.current && !modelRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <div className="flex-1 h-full overflow-y-auto bg-white dark:bg-[#0E0E0F]">
      <div className="min-h-full flex flex-col">
        <div className="flex-1 flex flex-col justify-center px-6 py-10">
          <div className="w-full max-w-[760px] mx-auto">
            {/* Assistant stack + greeting */}
            <div className="flex items-center gap-7 mb-5">
              <div className="relative w-[168px] h-[104px] shrink-0">
                <div className="absolute left-[26px] top-[2px] w-[92px] h-[74px] rounded-2xl bg-[#EFE7DA] dark:bg-[#26221C] rotate-[6deg]" />
                <div className="absolute left-[16px] top-[10px] w-[96px] h-[78px] rounded-2xl bg-[#F6EFE2] dark:bg-[#221F1A] rotate-[3deg] border border-[#E7DFD0] dark:border-[#302B22]" />
                <div className="absolute left-0 top-[14px] w-[108px] rounded-2xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-white dark:bg-[#18181C] shadow-[0_6px_18px_0_rgba(0,0,0,0.06)] px-2 pt-2 pb-1.5">
                  <div className="flex items-center justify-center h-[52px] rounded-xl bg-[#F4F6F0] dark:bg-[#1E211C]">
                    <AccioMark />
                  </div>
                  <p className="mt-1.5 text-center text-[12px] text-[#27272A] dark:text-[#D4D4D8]">
                    {t('Accio Assistant', 'Accio 助手')}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={t('Switch expert', '切换专家')}
                  onClick={onRequireLogin}
                  className="absolute left-[104px] top-[74px] w-7 h-7 rounded-full border border-[#E5E7EB] dark:border-[#2F2F36] bg-white dark:bg-[#1B1B21] shadow-md flex items-center justify-center text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111827] dark:hover:text-white"
                >
                  <svg viewBox="0 0 42 42" className="w-3.5 h-3.5" fill="currentColor">
                    <path d="M35.6644 26.7405C36.4912 25.9137 35.9056 24.4999 34.7363 24.4999L6.12539 24.4999L6.12539 26.9062L32.0958 26.9062L23.6496 35.3523L25.3511 37.0538L35.6644 26.7405Z" />
                    <path d="M6.33627 15.2596C5.50944 16.0864 6.09504 17.5002 7.26435 17.5002L35.8753 17.5002V15.0939L9.9049 15.0939L18.351 6.64777L16.6496 4.94629L6.33627 15.2596Z" />
                  </svg>
                </button>
              </div>
              <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#111827] dark:text-white">
                {t('Boss, what are we starting on today?', '老板，今天从哪里开始做起？')}
              </h1>
            </div>

            {/* Composer */}
            <div className="rounded-[24px] border border-[#EEEEEE] dark:border-[#2A2A31] bg-white dark:bg-[#17171A] shadow-[0_4px_16px_0_rgba(0,0,0,0.04)] p-3">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onFocus={onRequireLogin}
                rows={2}
                placeholder={t('How can FS Marketing help my business?', 'Accio Work 可以如何帮助我的生意？')}
                className="w-full resize-none bg-transparent px-1.5 pt-1.5 text-[14px] leading-6 text-[#111827] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none"
              />
              <div className="mt-1 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-[13px] text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F4F4F5] dark:hover:bg-[#22222A]"
                >
                  <Plus className="w-4 h-4" />
                  <Puzzle className="w-4 h-4" />
                  {t('Plugins', '插件')}
                </button>
                <div className="flex items-center gap-2">
                  <div className="relative" ref={modelRef}>
                    <button
                      type="button"
                      onClick={() => setModelMenuOpen((prev) => !prev)}
                      aria-haspopup="listbox"
                      aria-expanded={modelMenuOpen}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-[13px] text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F4F4F5] dark:hover:bg-[#22222A]"
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>{model}</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    {modelMenuOpen && (
                      <div
                        role="listbox"
                        aria-label={t('AI model', 'AI 模型')}
                        className="absolute bottom-full right-0 mb-2 w-72 max-h-[420px] overflow-y-auto rounded-xl bg-white dark:bg-[#18181B] border border-[#E5E7EB] dark:border-[#2E2E34] shadow-2xl p-1.5 z-50"
                      >
                        <p className="px-3 pt-1.5 pb-1 text-[11px] font-medium uppercase tracking-wide text-[#9CA3AF]">
                          {t('AI model', 'AI 模型')}
                        </p>
                        {MODEL_OPTIONS.map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            role="option"
                            aria-selected={model === option.id}
                            onClick={() => {
                              onChangeModel(option.id);
                              setModelMenuOpen(false);
                            }}
                            className={`w-full flex flex-col items-start px-3 py-2 rounded-lg text-left transition-colors ${
                              model === option.id
                                ? 'bg-[#F4F4F5] dark:bg-[#26262C] text-[#111827] dark:text-white'
                                : 'text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#F4F4F5] dark:hover:bg-[#222227]'
                            }`}
                          >
                            <span className="w-full flex items-center gap-1.5 text-[12.5px] font-medium">
                              <span>{option.label}</span>
                              {option.badge && (
                                <span className="text-[10px] font-normal px-1.5 py-0.5 rounded-full border border-[#D4D4D8] dark:border-[#3F3F46] text-[#71717A] dark:text-[#A1A1AA]">
                                  {option.badge}
                                </span>
                              )}
                              {option.note && (
                                <span className="text-[10px] font-normal px-1.5 py-0.5 rounded-full border border-[#D4D4D8] dark:border-[#3F3F46] text-[#71717A] dark:text-[#A1A1AA]">
                                  {option.note}
                                </span>
                              )}
                              {modelAvailability && modelAvailability[option.id] === false && (
                                <span className="text-[10px] font-normal px-1.5 py-0.5 rounded-full border border-[#D4D4D8] dark:border-[#3F3F46] text-[#71717A] dark:text-[#A1A1AA]">
                                  Not connected
                                </span>
                              )}
                              {option.multiplier && (
                                <span className="ml-auto flex items-center gap-1 text-[11px] font-normal text-[#71717A]">
                                  {option.strike && <span className="line-through">{option.strike}</span>}
                                  <span>{option.multiplier}</span>
                                </span>
                              )}
                            </span>
                            {option.hint && (
                              <span className="text-[11px] text-[#71717A]">{option.hint}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={t('Send', '发送')}
                    onClick={onRequireLogin}
                    className="w-8 h-8 rounded-full bg-[#1EAD6F] hover:bg-[#199A62] text-white flex items-center justify-center"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Category chips */}
            <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {CATEGORY_CHIPS.map((chip) => (
                <button
                  key={chip.en}
                  type="button"
                  onClick={() => {
                    setActiveChip(chip.en);
                    if (chip.en !== 'Source products') onRequireLogin();
                  }}
                  className={`h-9 shrink-0 px-4 rounded-full text-[13.5px] transition-colors ${
                    activeChip === chip.en
                      ? 'bg-[#F4F4F5] dark:bg-[#22222A] text-[#111827] dark:text-white'
                      : 'text-[#71717A] dark:text-[#8E8E98] hover:bg-[#F4F4F5] dark:hover:bg-[#22222A] hover:text-[#27272A] dark:hover:text-[#D4D4D8]'
                  }`}
                >
                  {t(chip.en, chip.zh)}
                </button>
              ))}
            </div>

            {/* Starter prompts */}
            <div className="mt-3">
              {SOURCING_PROMPTS.map((prompt) => (
                <button
                  key={prompt.en}
                  type="button"
                  onClick={onRequireLogin}
                  className="w-full flex items-center gap-3 py-3 border-b border-[#F1F1F1] dark:border-[#232329] text-left group"
                >
                  <span className="text-[13.5px] text-[#3F3F46] dark:text-[#B4B4BE] group-hover:text-[#111827] dark:group-hover:text-white">
                    {t(prompt.en, prompt.zh)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#F4F4F5] dark:bg-[#22222A] text-[12px] text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap shrink-0">
                    <span className="w-4 h-4 rounded-full bg-[#1EAD6F] text-white text-[9px] font-semibold flex items-center justify-center">
                      A
                    </span>
                    Accio Sourcing Expert
                  </span>
                  <ArrowUpRight className="ml-auto w-4 h-4 text-[#A1A1AA] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <p className="pb-5 text-center text-[12px] text-[#9CA3AF] dark:text-[#71717A]">
          {t(
            'Content is AI-generated. Always verify accuracy — mistakes are possible.',
            '内容由 AI 生成，请始终核实回复内容的准确性，可能存在偏差。',
          )}
        </p>
      </div>
    </div>
  );
}
