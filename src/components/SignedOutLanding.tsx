import { useState } from 'react';
import { ArrowUp, ArrowUpRight, ChevronDown, Plus, Puzzle } from 'lucide-react';

const CATEGORY_CHIPS = [
  '找货源',
  '图片处理',
  '文档处理',
  '数据分析',
  '商品素材',
  '趋势发现',
  '营销视觉',
  '幻灯片',
  '比较决策',
  '询盘 & 谈判',
  '日常事务',
  '产品设计',
  '商品参数图',
  '商品视频',
  '物流服务',
  '品牌设计',
  '企业官网',
  '产品展示',
  '店铺装修',
  '落地页',
  '仪表盘',
  '产品测试',
  '博客',
  '链接聚合页',
  '作品集',
  '媒体资料包',
  '财务',
  'HR 工作流',
];

const SOURCING_PROMPTS = [
  '想按预算采购？按订购数量和目标价，跨平台找货',
  '想能做定制的供应商？按定制和认证要求匹配商家',
  '想小批量拿现货？快速找到低起订量商品',
  '上传图片，快速找同款',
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

export function SignedOutLanding({ onRequireLogin }: { onRequireLogin: () => void }) {
  const [activeChip, setActiveChip] = useState('找货源');
  const [draft, setDraft] = useState('');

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
                    Accio 助手
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="切换专家"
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
                老板，今天从哪里开始做起？
              </h1>
            </div>

            {/* Composer */}
            <div className="rounded-[24px] border border-[#EEEEEE] dark:border-[#2A2A31] bg-white dark:bg-[#17171A] shadow-[0_4px_16px_0_rgba(0,0,0,0.04)] p-3">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onFocus={onRequireLogin}
                rows={2}
                placeholder="Accio Work 可以如何帮助我的生意？"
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
                  插件
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onRequireLogin}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-full text-[13px] text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F4F4F5] dark:hover:bg-[#22222A]"
                  >
                    自动
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="发送"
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
                  key={chip}
                  type="button"
                  onClick={() => {
                    setActiveChip(chip);
                    if (chip !== '找货源') onRequireLogin();
                  }}
                  className={`h-9 shrink-0 px-4 rounded-full text-[13.5px] transition-colors ${
                    activeChip === chip
                      ? 'bg-[#F4F4F5] dark:bg-[#22222A] text-[#111827] dark:text-white'
                      : 'text-[#71717A] dark:text-[#8E8E98] hover:bg-[#F4F4F5] dark:hover:bg-[#22222A] hover:text-[#27272A] dark:hover:text-[#D4D4D8]'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Starter prompts */}
            <div className="mt-3">
              {SOURCING_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={onRequireLogin}
                  className="w-full flex items-center gap-3 py-3 border-b border-[#F1F1F1] dark:border-[#232329] text-left group"
                >
                  <span className="text-[13.5px] text-[#3F3F46] dark:text-[#B4B4BE] group-hover:text-[#111827] dark:group-hover:text-white">
                    {prompt}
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
          内容由 AI 生成，请始终核实回复内容的准确性，可能存在偏差。
        </p>
      </div>
    </div>
  );
}
