import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Boxes,
  ChevronDown,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  Search,
  Sparkles,
  Store,
} from 'lucide-react';
import {
  AGENT_HUB_AGENTS_URL,
  AGENT_HUB_AGENT_VS_SKILL,
  AGENT_HUB_ANATOMY,
  AGENT_HUB_DOMAIN_SLUGS,
  AGENT_HUB_DOWNLOAD_URL,
  AGENT_HUB_FEATURED,
  AGENT_HUB_HELP_URL,
  AGENT_HUB_HERO,
  AGENT_HUB_INSTALL_AGENT_STEPS,
  AGENT_HUB_INSTALL_SKILL_STEPS,
  AGENT_HUB_LEGAL,
  AGENT_HUB_LISTING_FILTERS,
  AGENT_HUB_SEARCH_URL,
  AGENT_HUB_SKILLS_URL,
  AGENT_HUB_TAGLINE,
  AGENT_HUB_TOPIC,
  AGENT_HUB_TOPIC_URL,
  AGENT_HUB_TOTALS,
  AGENT_HUB_URL,
  AGENT_HUB_VALUE_PROPS,
  type AgentHubCard,
} from '../data/agentHub';
import { t, useLocale } from '../lib/i18n';

type KindTab = 'all' | 'agent' | 'skill';

/**
 * Display-only English labels for the mirrored Agent Hub copy.
 *
 * The mirrored source strings in `src/data/agentHub.ts` stay verbatim (they are
 * a faithful copy of agenthub.accio-ai.com). This lookup renders them in
 * English when the interface locale is English and falls back to the original
 * value for anything not listed here (card names, authors, descriptions).
 */
const EN_TEXT: Record<string, string> = {
  [AGENT_HUB_TAGLINE]: 'The registry for agents and skills — where builders publish, manage and distribute them',
  [AGENT_HUB_HERO.headline]: 'The open marketplace for business capabilities',
  [AGENT_HUB_HERO.subline]: 'Battle-tested Agents and Skills from industry experts and the official team, ready to use',
  '诊断': 'Diagnosis',
  '背调': 'Background checks',
  '品牌': 'Branding',
  '商机': 'Opportunities',
  '电商日常经营': 'Daily e-commerce operations',
  '供应链与生产': 'Supply chain & production',
  '合规经营': 'Compliance',
  '资金与交易': 'Payments & trade',
  '物流与报关': 'Logistics & customs',
  '企业经营与团队': 'Company & team',
  '其他': 'Other',
  '全部': 'All',
  '阿里巴巴国际站': 'Alibaba.com',
  '淘宝天猫': 'Taobao & Tmall',
  '选品与商品开发': 'Product selection & development',
  '客户与市场洞察': 'Customer & market insight',
  '营销获客': 'Marketing & lead generation',
  '询盘成交': 'Inquiry & conversion',
  '交易·物流·合规': 'Trade · logistics · compliance',
  '企业综合经营': 'Company-wide operations',
  '老板': 'Owner',
  '业务': 'Sales',
  '法务': 'Legal',
  '运营主管': 'Operations lead',
  '店铺运营': 'Store operations',
  '设计专家': 'Design Expert',
  '国际站生意助手': 'Alibaba.com Seller Assistant',
  '优爆品打造助手': 'Winning-product builder',
  '客户背调': 'Buyer background check',
  '行业全景分析专家': 'Industry landscape analyst',
  '43K 下载': '43K downloads',
  '20K 下载': '20K downloads',
  '5.3K 下载': '5.3K downloads',
  '电商通用 · 阿里巴巴国际站 · 客户背调分析': 'General e-commerce · Alibaba.com · Buyer background checks',
  '阿里巴巴国际站 · 选品与商品开发': 'Alibaba.com · Product selection & development',
  '阿里巴巴国际站 · 交易保障与信保': 'Alibaba.com · Trade Assurance & order follow-up',
  '商业情报猎手，专精客户深度背调。通过多源信息还原客户真实画像，精准判断客户价值与采购意愿，输出可落地的跟进策略与成交话术。':
    'A business-intelligence hunter specialised in deep buyer background checks. Reconstructs a buyer’s real profile from multiple sources, judges customer value and purchasing intent, and outputs actionable follow-up strategy and closing scripts.',
  '专注把阿里国际站店铺的商品资产盘活、打造更多定招品、跑出更多优爆品：店铺商品结构诊断、单/批量商品打造为优爆品、发定招品、查询国际站商品信息。':
    'Puts an Alibaba.com store’s product assets to work: product-structure diagnosis, turning single or bulk products into winning items, launching custom-made items, and looking up Alibaba.com product information.',
  '小TA — 国际站信保订单跟单助手：从下单、付款、备货、发货到邀评、售后、履约异常，提供全链路主动预警、每日订单日报、异常处理建议与买家沟通话术、平台规则实时解读。':
    'Xiao TA — a Trade Assurance order follow-up assistant for Alibaba.com: from order, payment and stocking through shipping, review invites, after-sales and fulfilment exceptions, it gives proactive alerts across the whole chain, daily order reports, exception-handling advice with buyer talk tracks, and real-time rule explanations.',
  '懂生意的能力': 'Built for real business',
  '所有 Agents 与 Skills 都为发品、询盘、选品、运营等生意场景而生，不是通用工具的简单套壳。':
    'Every Agent and Skill is made for listing, inquiries, product selection and operations — not generic tools in disguise.',
  '行业大 V 亲自分享': 'Shared by top practitioners',
  '头部卖家、TP 服务商与资深运营把压箱底的实战打法封装上架，让你直接复用顶尖经验。':
    'Leading sellers, TP agencies and veteran operators package their proven playbooks so you can reuse them directly.',
  '平台分级优选满足各类需求': 'Tiered curation for every need',
  '既有丰富的生态共享技能，也有平台为您精选的高质量方案。':
    'A rich set of community-shared skills alongside high-quality solutions curated by the platform.',
  'Agent 对话示例': 'Agent conversation example',
  '能力榜单示例': 'Capability ranking example',
  '分类筛选示例': 'Category filter example',
  'SOUL（身份）': 'SOUL (identity)',
  'USER（用户画像）': 'USER (customer profile)',
  'MEMORY（记忆）': 'MEMORY (memory)',
  'Skills（工具箱）': 'Skills (toolbox)',
  '形象比喻': 'Analogy',
  '专业人士（如：外贸业务员）': 'A professional (e.g. a foreign-trade sales rep)',
  '专业能力手册（如：RFQ 报价技巧）': 'A specialist playbook (e.g. RFQ quoting tips)',
  '主要功能': 'Main function',
  '提供身份感、上下文记忆与场景适应性': 'Provides identity, contextual memory and situational adaptability',
  '提供特定任务的高精度执行逻辑（SOP）': 'Provides precise execution logic (SOP) for a specific task',
  '使用逻辑': 'How it is used',
  '你直接与 Agent 对话': 'You talk to the Agent directly',
  'Agent 在后台调用 Skill 完成指令': 'The Agent calls the Skill behind the scenes to carry out instructions',
  '灵活性': 'Flexibility',
  '一个 Agent 可同时掌握多个 Skill': 'One Agent can master several Skills at once',
  '一个 Skill 可被授权给不同 Agent 使用': 'One Skill can be granted to different Agents',
  '浏览广场，找到目标 Agent：在「广场」切换至「Agents 智能体」标签，用平台 / 专业领域筛选或搜索框定位。':
    'Browse the marketplace and find the Agent you want: switch to the “Agents” tab and narrow down with the platform / domain filters or the search box.',
  '进入 Agent 详情页：点击卡片查看完整能力说明与适用场景。':
    'Open the Agent detail page: click a card to see its full capability description and use cases.',
  '安装至 AccioWork：点击详情页右侧「安装该 Agent」，自动唤起 AccioWork 桌面端安装，无需重启即刻生效。':
    'Install to AccioWork: click “Install this Agent” on the right of the detail page. AccioWork desktop opens automatically and the Agent works right away — no restart needed.',
  '开始使用：点击 AccioWork 左侧「智能体」，找到对应 Agent，点击「对话」。':
    'Start using it: open “Agents” on the left of AccioWork, find the Agent and click “Chat”.',
  '浏览广场，找到目标 Skill：在「广场」切换至「Skills 技能」标签，用筛选或搜索定位。':
    'Browse the marketplace and find the Skill you want: switch to the “Skills” tab and use the filters or search.',
  '进入 Skill 详情页：点击卡片查看完整能力说明与适用场景。':
    'Open the Skill detail page: click a card to see its full capability description and use cases.',
  '安装至 AccioWork：点击详情页右侧「安装该 Skill」，自动唤起 AccioWork 桌面端安装。':
    'Install to AccioWork: click “Install this Skill” on the right of the detail page. AccioWork desktop opens automatically to install it.',
  '在对话中调用：在 AccioWork 对话框通过「/」或「＋」按钮选择已安装的 Skill。':
    'Use it in chat: in the AccioWork composer, pick the installed Skill via the “/” or “+” button.',
  [AGENT_HUB_LEGAL.safetyNote]:
    'Agents and skills on the platform are designed, developed and uploaded independently by third-party users. Environments and use cases vary — assess the risks before downloading or using anything, and keep yourself safe.',
};
type CardsModule = typeof import('../data/agentHubCards');

/** Cards rendered per "Load more" step. */
const PAGE_SIZE = 24;

/** Domain filter chips: "all" plus each display label paired with its group slug. */
const DOMAIN_FILTERS: Array<{ slug: string; label: string }> = [
  { slug: 'all', label: '全部领域' },
  ...AGENT_HUB_LISTING_FILTERS.domains.flatMap((label, index) => {
    const slug = AGENT_HUB_DOMAIN_SLUGS[index];
    return slug ? [{ slug, label }] : [];
  }),
];

function CardTile({ card, onOpen }: { card: AgentHubCard; onOpen?: (c: AgentHubCard) => void }) {
  const href = `${AGENT_HUB_URL}/space/${encodeURIComponent(card.namespace)}/${encodeURIComponent(card.slug)}`;
  const shownLabels = card.labels.slice(0, 3);
  const extraLabels = card.labels.length - shownLabels.length;
  return (
    <button
      type="button"
      onClick={() => onOpen?.(card)}
      className="group flex flex-col text-left rounded-2xl border border-[#E5E7EB] dark:border-[#2C2C33] bg-white dark:bg-[#18181C] p-4 transition-colors hover:border-[#1EAD6F]/60 dark:hover:border-[#00A66C]/60"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                card.kind === 'agent'
                  ? 'bg-[#E8F5EE] text-[#0F7A4B] dark:bg-[#123322] dark:text-[#4ADE80]'
                  : 'bg-[#EEF2FF] text-[#3B4FB8] dark:bg-[#1B2140] dark:text-[#93A4FF]'
              }`}
            >
              {card.kind === 'agent' ? 'Agent' : 'Skill'}
            </span>
            <span className="text-[10.5px] text-[#71717A] dark:text-[#8E8E98]">{card.version}</span>
          </div>
          <h3 className="mt-1.5 text-[14.5px] font-semibold leading-snug text-[#111827] dark:text-white break-words">
            {card.name}
          </h3>
          <p className="text-[11.5px] text-[#71717A] dark:text-[#8E8E98] mt-0.5 truncate">{card.author}</p>
        </div>
        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#F4F4F5] dark:bg-[#232329] px-2 py-0.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
          <Download className="w-3 h-3" />
          {card.downloads}
        </span>
      </div>

      <p className="mt-2.5 text-[12.5px] leading-5 text-[#52525B] dark:text-[#A1A1AA] line-clamp-4">
        {card.description}
      </p>

      <div className="mt-auto pt-3 flex flex-wrap items-center gap-1.5">
        {shownLabels.map((label) => (
          <span
            key={label}
            className="rounded bg-[#F4F4F5] dark:bg-[#232329] px-1.5 py-0.5 text-[10.5px] text-[#52525B] dark:text-[#A1A1AA]"
          >
            {label}
          </span>
        ))}
        {extraLabels > 0 && (
          <span
            className="rounded bg-[#F4F4F5] dark:bg-[#232329] px-1.5 py-0.5 text-[10.5px] text-[#71717A] dark:text-[#8E8E98]"
            title={card.labels.slice(3).join('、')}
          >
            +{extraLabels}
          </span>
        )}
        <span className="ml-auto text-[10.5px] text-[#9CA3AF] dark:text-[#71717A] whitespace-nowrap">
          {card.badge}
        </span>
      </div>
    </button>
  );
}

function StepList({ steps }: { steps: string[] }) {
  return (
    <ol className="space-y-2">
      {steps.map((step, index) => (
        <li key={step} className="flex gap-2.5 text-[12.5px] leading-5 text-[#52525B] dark:text-[#A1A1AA]">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E8F5EE] dark:bg-[#123322] text-[11px] font-semibold text-[#0F7A4B] dark:text-[#4ADE80]">
            {index + 1}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

export function AgentHubView() {
  const locale = useLocale();
  /** Render a mirrored Chinese label in English when English is active. */
  const loc = (value: string) => (locale === 'en' ? EN_TEXT[value] ?? value : value);
  const domainFilters = DOMAIN_FILTERS.map((item) => ({
    slug: item.slug,
    label: item.slug === 'all' ? t('All domains', '全部领域') : loc(item.label),
  }));
  const [query, setQuery] = useState('');
  const [kindTab, setKindTab] = useState<KindTab>('all');
  const [domain, setDomain] = useState<string>('all');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [installOpen, setInstallOpen] = useState(true);
  const [catalogue, setCatalogue] = useState<CardsModule | null>(null);
  const [catalogueFailed, setCatalogueFailed] = useState(false);
  const [detailCard, setDetailCard] = useState<AgentHubCard | null>(null);
  const [attempt, setAttempt] = useState(0);

  // The full catalogue (790 rows) lives in its own module so it is fetched as a
  // separate chunk instead of bloating the main bundle.
  useEffect(() => {
    let alive = true;
    setCatalogueFailed(false);
    import('../data/agentHubCards')
      .then((mod) => {
        if (alive) setCatalogue(mod);
      })
      .catch(() => {
        if (alive) setCatalogueFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  const cards = catalogue?.AGENT_HUB_CARDS;

  const filtered = useMemo(() => {
    if (!cards) return [];
    const q = query.trim().toLowerCase();
    return cards.filter((card) => {
      if (kindTab !== 'all' && card.kind !== kindTab) return false;
      if (domain !== 'all' && !card.groups.includes(domain)) return false;
      if (!q) return true;
      return (
        card.name.toLowerCase().includes(q) ||
        card.author.toLowerCase().includes(q) ||
        card.description.toLowerCase().includes(q) ||
        card.labels.some((l) => l.toLowerCase().includes(q))
      );
    });
  }, [cards, query, kindTab, domain]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [query, kindTab, domain]);

  const searchHref = `${AGENT_HUB_SEARCH_URL}?q=${encodeURIComponent(query.trim())}&sort=relevance&page=0&starredOnly=false&type=${
    kindTab === 'skill' ? 'SKILL' : 'AGENT'
  }`;

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#FAFAFA] dark:bg-[#0E0E0F] px-5 lg:px-8 py-6">
      <div className="max-w-[1120px] mx-auto space-y-7 pb-12">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <img
              src="/agenthub/brand-logo.png"
              alt="Agent Hub"
              className="w-10 h-10 rounded-xl object-contain bg-white dark:bg-[#18181C] border border-[#E5E7EB] dark:border-[#2C2C33] p-1.5"
            />
            <div>
              <h1 className="text-[26px] font-bold tracking-tight text-[#111827] dark:text-white leading-tight">
                AccioWork Agent Hub
              </h1>
              <p className="text-[13px] text-[#71717A] dark:text-[#8E8E98] mt-0.5">{loc(AGENT_HUB_TAGLINE)}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={AGENT_HUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3.5 rounded-full bg-[#19191D] text-white dark:bg-white dark:text-[#111827] text-[12.5px] inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-90"
            >
              <Store className="w-3.5 h-3.5" />
              {t('Open Agent Hub', '打开 Agent Hub')}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
            <a
              href={AGENT_HUB_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3.5 rounded-full bg-white dark:bg-[#19191D] border border-[#E5E7EB] dark:border-[#2F2F36] text-[12.5px] text-[#27272A] dark:text-[#E4E4E7] inline-flex items-center gap-1.5 whitespace-nowrap hover:border-[#1EAD6F]/60"
            >
              <Download className="w-3.5 h-3.5" />
              {t('Download AccioWork', '下载 AccioWork')}
            </a>
          </div>
        </div>

        {/* Hero + search */}
        <section className="rounded-3xl border border-[#E5E7EB] dark:border-[#2C2C33] bg-gradient-to-br from-[#F0F7F3] via-white to-[#F5F3FF] dark:from-[#12201A] dark:via-[#16161A] dark:to-[#181826] p-6 lg:p-8">
          <div className="flex flex-col lg:flex-row lg:items-center gap-6">
            <div className="flex-1 min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-[#1F1F26] border border-[#E5E7EB] dark:border-[#2F2F36] px-2.5 py-1 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                <Sparkles className="w-3 h-3 text-[#1EAD6F] dark:text-[#00A66C]" />
                {t('Official ecosystem · open capability marketplace', '官方生态 · 能力开放市场')}
              </span>
              <h2 className="mt-3 text-[24px] lg:text-[28px] font-bold tracking-tight text-[#111827] dark:text-white">
                {loc(AGENT_HUB_HERO.headline)}
              </h2>
              <p className="mt-1.5 text-[13.5px] text-[#52525B] dark:text-[#A1A1AA]">{loc(AGENT_HUB_HERO.subline)}</p>

              <div className="mt-5 flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('Search indexed Agents and Skills (name, author, label)', '搜索已收录的 Agents 与 Skills（名称、作者、标签）')}
                    className="w-full h-11 pl-10 pr-3 rounded-xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-white dark:bg-[#18181C] text-[13.5px] text-[#111827] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1EAD6F] dark:focus:border-[#00A66C]"
                  />
                </div>
                <a
                  href={searchHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 px-4 rounded-xl bg-[#1EAD6F] hover:bg-[#199A62] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  {t('Search Agent Hub', '在 Agent Hub 搜索')}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-[#71717A] dark:text-[#8E8E98]">
                <span>{t('Popular searches', '热门搜索')}</span>
                {AGENT_HUB_HERO.hotSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="rounded-full border border-[#E5E7EB] dark:border-[#2F2F36] bg-white dark:bg-[#1B1B21] px-2.5 py-0.5 text-[12px] text-[#27272A] dark:text-[#D4D4D8] hover:border-[#1EAD6F]/60"
                  >
                    {loc(term)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 lg:grid-cols-1 gap-2.5 lg:w-[190px] shrink-0">
              <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-white/80 dark:bg-[#18181C]/80 p-3 text-center">
                <div className="text-[22px] font-bold text-[#111827] dark:text-white">{AGENT_HUB_TOTALS.capabilities}</div>
                <div className="text-[11px] text-[#71717A] dark:text-[#8E8E98]">{t('capabilities (live site)', '个能力（实时站）')}</div>
              </div>
              <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-white/80 dark:bg-[#18181C]/80 p-3 text-center">
                <div className="text-[22px] font-bold text-[#111827] dark:text-white">{AGENT_HUB_TOTALS.agents}</div>
                <div className="text-[11px] text-[#71717A] dark:text-[#8E8E98]">{t('agents (live site)', '个智能体（实时站）')}</div>
              </div>
              <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-white/80 dark:bg-[#18181C]/80 p-3 text-center">
                <div className="text-[22px] font-bold text-[#111827] dark:text-white">{AGENT_HUB_TOTALS.skills}</div>
                <div className="text-[11px] text-[#71717A] dark:text-[#8E8E98]">{t('skills (live site)', '个技能（实时站）')}</div>
              </div>
            </div>
          </div>
        </section>

        {/* Featured install list */}
        <section>
          <div className="flex items-end justify-between gap-3 mb-3">
            <div>
              <h2 className="text-[17px] font-semibold text-[#111827] dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#1EAD6F] dark:text-[#00A66C]" />
                {t('Must-install picks for Alibaba.com sellers', '国际站商家精选必装清单')}
              </h2>
              <p className="text-[12.5px] text-[#71717A] dark:text-[#8E8E98] mt-0.5">
                {t('Agents hand-picked to get to work right away, based on your store stage and plan', '按照您的开店阶段和店铺权益，精选可即刻上岗的智能体')}
              </p>
            </div>
            <a
              href={AGENT_HUB_SEARCH_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[12.5px] text-[#1EAD6F] dark:text-[#34D399] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              {t('View all', '查看全部')}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {AGENT_HUB_FEATURED.map((item) => (
              <a
                key={item.id}
                href={`${AGENT_HUB_SEARCH_URL}?q=${encodeURIComponent(item.name)}&sort=relevance&page=0&starredOnly=false&type=AGENT`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-2xl border border-[#E5E7EB] dark:border-[#2C2C33] bg-white dark:bg-[#18181C] p-4 hover:border-[#1EAD6F]/60 transition-colors flex flex-col"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold text-[#111827] dark:text-white">{loc(item.name)}</h3>
                  <span className="text-[11.5px] text-[#71717A] dark:text-[#8E8E98] whitespace-nowrap">
                    {loc(item.downloads)}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] text-[#1EAD6F] dark:text-[#34D399]">{loc(item.category)}</p>
                <p className="mt-2 text-[12.5px] leading-5 text-[#52525B] dark:text-[#A1A1AA] line-clamp-4">
                  {loc(item.summary)}
                </p>
              </a>
            ))}
          </div>
        </section>

        {/* Listings */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-[17px] font-semibold text-[#111827] dark:text-white flex items-center gap-2">
                <Boxes className="w-4 h-4 text-[#1EAD6F] dark:text-[#00A66C]" />
                {t('Real business capabilities, all in one place', '生意实战能力，一站直取')}
              </h2>
              <p className="text-[12.5px] text-[#71717A] dark:text-[#8E8E98] mt-0.5">
                {t(
                  `Full mirror of the marketplace: ${AGENT_HUB_TOTALS.capturedAgents} agents · ${AGENT_HUB_TOTALS.capturedSkills} skills (${AGENT_HUB_TOTALS.capabilities} capabilities in total)`,
                  `已全量镜像广场 ${AGENT_HUB_TOTALS.capturedAgents} 个智能体 · ${AGENT_HUB_TOTALS.capturedSkills} 个技能（共 ${AGENT_HUB_TOTALS.capabilities} 个能力）`,
                )}
                {catalogue ? t(`; ${filtered.length} match the current filter`, `；当前筛选命中 ${filtered.length} 条`) : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: t('All', '全部') },
                  { id: 'agent', label: t('Agents', 'Agents 智能体') },
                  { id: 'skill', label: t('Skills', 'Skills 技能') },
                ] as Array<{ id: KindTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setKindTab(tab.id)}
                  className={`h-8 px-3 rounded-full text-[12.5px] border whitespace-nowrap transition-colors ${
                    kindTab === tab.id
                      ? 'bg-[#111827] text-white border-[#111827] dark:bg-white dark:text-[#111827] dark:border-white'
                      : 'bg-white dark:bg-[#18181C] border-[#E5E7EB] dark:border-[#2F2F36] text-[#52525B] dark:text-[#A1A1AA] hover:border-[#1EAD6F]/60'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {domainFilters.map((item) => (
              <button
                key={item.slug}
                type="button"
                onClick={() => setDomain(item.slug)}
                className={`rounded-full px-2.5 py-0.5 text-[11.5px] border transition-colors ${
                  domain === item.slug
                    ? 'bg-[#E8F5EE] border-[#1EAD6F]/50 text-[#0F7A4B] dark:bg-[#123322] dark:border-[#00A66C]/50 dark:text-[#4ADE80]'
                    : 'bg-[#F4F4F5] dark:bg-[#1D1D22] border-transparent text-[#71717A] dark:text-[#8E8E98] hover:border-[#1EAD6F]/50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {catalogueFailed ? (
            <div className="rounded-2xl border border-dashed border-[#E5E7EB] dark:border-[#2C2C33] p-8 text-center">
              <p className="text-[13px] text-[#52525B] dark:text-[#A1A1AA]">
                {t('The full catalogue module failed to load — only the embedded featured picks can be browsed for now.', '完整目录模块加载失败，暂时只能浏览已内嵌的精选内容。')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setCatalogue(null);
                  setAttempt((prev) => prev + 1);
                }}
                className="mt-3 h-9 px-3.5 rounded-full bg-white dark:bg-[#19191D] border border-[#E5E7EB] dark:border-[#2F2F36] text-[12.5px] text-[#27272A] dark:text-[#E4E4E7] inline-flex items-center gap-1.5 hover:border-[#1EAD6F]/60"
              >
                {t('Reload catalogue', '重新加载目录')}
              </button>
            </div>
          ) : !catalogue ? (
            <div className="rounded-2xl border border-dashed border-[#E5E7EB] dark:border-[#2C2C33] p-8 flex items-center justify-center gap-2 text-[13px] text-[#71717A] dark:text-[#8E8E98]">
              <Loader2 className="w-4 h-4 animate-spin" />
              {t(`Loading ${AGENT_HUB_TOTALS.capabilities} marketplace entries…`, `正在加载 ${AGENT_HUB_TOTALS.capabilities} 条广场目录…`)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E5E7EB] dark:border-[#2C2C33] p-8 text-center">
              <p className="text-[13px] text-[#52525B] dark:text-[#A1A1AA]">
                {t(`None of the ${AGENT_HUB_TOTALS.capabilities} mirrored entries match “${query}”.`, `已镜像的 ${AGENT_HUB_TOTALS.capabilities} 条记录中没有匹配「${query}」的条目。`)}
              </p>
              <a
                href={searchHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-[#1EAD6F] dark:text-[#34D399] hover:underline"
              >
                {t('Search all of Agent Hub', '在 Agent Hub 全量搜索')}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filtered.slice(0, visible).map((card) => (
                  <CardTile key={card.id} card={card} onOpen={setDetailCard} />
                ))}
              </div>
              <div className="mt-4 flex flex-col items-center gap-2">
                <p className="text-[11.5px] text-[#71717A] dark:text-[#8E8E98]">
                  {t(`Showing ${Math.min(visible, filtered.length)} / ${filtered.length}`, `已展示 ${Math.min(visible, filtered.length)} / ${filtered.length} 条`)}
                </p>
                {visible < filtered.length && (
                  <button
                    type="button"
                    onClick={() => setVisible((prev) => prev + PAGE_SIZE)}
                    className="h-9 px-4 rounded-full bg-white dark:bg-[#19191D] border border-[#E5E7EB] dark:border-[#2F2F36] text-[12.5px] text-[#27272A] dark:text-[#E4E4E7] inline-flex items-center gap-1.5 hover:border-[#1EAD6F]/60"
                  >
                    {t(`Load more (${filtered.length - visible} left)`, `加载更多（还有 ${filtered.length - visible} 条）`)}
                  </button>
                )}
              </div>
            </>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={AGENT_HUB_AGENTS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3.5 rounded-full bg-white dark:bg-[#19191D] border border-[#E5E7EB] dark:border-[#2F2F36] text-[12.5px] text-[#27272A] dark:text-[#E4E4E7] inline-flex items-center gap-1.5 hover:border-[#1EAD6F]/60"
            >
              {t('Browse all agents', '浏览全部智能体')}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
            <a
              href={AGENT_HUB_SKILLS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3.5 rounded-full bg-white dark:bg-[#19191D] border border-[#E5E7EB] dark:border-[#2F2F36] text-[12.5px] text-[#27272A] dark:text-[#E4E4E7] inline-flex items-center gap-1.5 hover:border-[#1EAD6F]/60"
            >
              {t('Browse all skills', '浏览全部技能')}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </section>

        {/* Topic recommendation */}
        <section className="rounded-3xl border border-[#E5E7EB] dark:border-[#2C2C33] bg-white dark:bg-[#18181C] p-5 lg:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-[#1EAD6F] dark:text-[#34D399]">
                {t('AGENT HUB · Featured topics', 'AGENT HUB · 专题推荐')}
              </p>
              <h2 className="mt-1 text-[18px] font-semibold text-[#111827] dark:text-white">
                {t('Not sure which agent to use? Find one by the job you need done.', '不知道用哪个智能体？按你要做的事去找。')}
              </h2>
              <p className="text-[12.5px] text-[#71717A] dark:text-[#8E8E98] mt-0.5">
                {t('Digital-worker picks cover 24 workflows · filter by platform / scenario / role', '数字员工推荐覆盖 24 个工作流 · 按平台 / 场景 / 角色筛选')}
              </p>
            </div>
            <a
              href={AGENT_HUB_TOPIC_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3.5 rounded-full bg-[#19191D] text-white dark:bg-white dark:text-[#111827] text-[12.5px] inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-90 shrink-0"
            >
              {t('Open topic picks', '打开专题推荐')}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { label: t('Platform', '平台'), values: AGENT_HUB_TOPIC.platforms },
              { label: t('Scenario', '场景'), values: AGENT_HUB_TOPIC.scenarios },
              { label: t('Role', '角色'), values: AGENT_HUB_TOPIC.roles },
            ].map((group) => (
              <div key={group.label}>
                <p className="text-[12px] font-medium text-[#111827] dark:text-white mb-1.5">{group.label}</p>
                <div className="flex flex-wrap gap-1.5">
                  {group.values.map((value) => (
                    <span
                      key={value}
                      className="rounded-full border border-[#E5E7EB] dark:border-[#2F2F36] px-2.5 py-0.5 text-[11.5px] text-[#52525B] dark:text-[#A1A1AA]"
                    >
                      {loc(value)}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4">
            <p className="text-[12px] font-medium text-[#111827] dark:text-white mb-1.5">{t('Example picks', '示例推荐')}</p>
            <div className="flex flex-wrap gap-1.5">
              {AGENT_HUB_TOPIC.examples.map((example) => (
                <a
                  key={example}
                  href={`${AGENT_HUB_SEARCH_URL}?q=${encodeURIComponent(example)}&sort=relevance&page=0&starredOnly=false&type=AGENT`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full bg-[#F4F4F5] dark:bg-[#1D1D22] px-2.5 py-0.5 text-[11.5px] text-[#27272A] dark:text-[#D4D4D8] hover:bg-[#E8F5EE] dark:hover:bg-[#123322]"
                >
                  {loc(example)}
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* Value props */}
        <section>
          <h2 className="text-[17px] font-semibold text-[#111827] dark:text-white mb-3">{t('Why this Hub is worth using', '为什么值得用这个 Hub')}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {AGENT_HUB_VALUE_PROPS.map((prop) => (
              <div
                key={prop.id}
                className="rounded-2xl border border-[#E5E7EB] dark:border-[#2C2C33] bg-white dark:bg-[#18181C] overflow-hidden"
              >
                <img src={prop.image} alt={loc(prop.alt)} className="w-full h-[150px] object-cover" loading="lazy" />
                <div className="p-4">
                  <h3 className="text-[14.5px] font-semibold text-[#111827] dark:text-white">{loc(prop.title)}</h3>
                  <p className="mt-1.5 text-[12.5px] leading-5 text-[#52525B] dark:text-[#A1A1AA]">{loc(prop.body)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Agent vs Skill + install */}
        <section className="rounded-3xl border border-[#E5E7EB] dark:border-[#2C2C33] bg-white dark:bg-[#18181C] p-5 lg:p-6">
          <button
            type="button"
            onClick={() => setInstallOpen((prev) => !prev)}
            className="w-full flex items-center justify-between gap-3 text-left"
          >
            <span className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#1EAD6F] dark:text-[#00A66C]" />
              <span className="text-[17px] font-semibold text-[#111827] dark:text-white">
                {t('Agent vs Skill · install guide', 'Agent vs Skill · 安装指南')}
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[#71717A] transition-transform ${installOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {installOpen && (
            <div className="mt-4 space-y-5">
              <p className="text-[12.5px] leading-5 text-[#52525B] dark:text-[#A1A1AA]">
                <strong className="text-[#111827] dark:text-white">Agent</strong>{' '}
                {t(
                  'is a “digital employee” that can complete a whole task on its own; a',
                  '是能独立完成整套任务的「数字员工」，',
                )}{' '}
                <strong className="text-[#111827] dark:text-white">Skill</strong>{' '}
                {t(
                  'is a single capability for doing one thing well. An Agent can call one or more Skills to reach a goal.',
                  '是做好一件事的单项能力。Agent 可以调用一个或多个 Skill 来达成目标。',
                )}
              </p>

              <div className="overflow-x-auto rounded-xl border border-[#E5E7EB] dark:border-[#2F2F36]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F4F4F5] dark:bg-[#1D1D22]">
                      <th className="px-3 py-2 text-[12px] font-semibold text-[#111827] dark:text-white">{t('Dimension', '维度')}</th>
                      <th className="px-3 py-2 text-[12px] font-semibold text-[#111827] dark:text-white">{t('Agent', 'Agent 智能体')}</th>
                      <th className="px-3 py-2 text-[12px] font-semibold text-[#111827] dark:text-white">{t('Skill', 'Skill 技能')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {AGENT_HUB_AGENT_VS_SKILL.map((row) => (
                      <tr key={row.dimension} className="border-t border-[#E5E7EB] dark:border-[#2F2F36]">
                        <td className="px-3 py-2 text-[12px] text-[#71717A] dark:text-[#8E8E98] whitespace-nowrap">
                          {loc(row.dimension)}
                        </td>
                        <td className="px-3 py-2 text-[12.5px] text-[#27272A] dark:text-[#D4D4D8]">{loc(row.agent)}</td>
                        <td className="px-3 py-2 text-[12.5px] text-[#27272A] dark:text-[#D4D4D8]">{loc(row.skill)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#52525B] dark:text-[#A1A1AA]">
                <span>{t('An Agent consists of', 'Agent 由')}</span>
                {AGENT_HUB_ANATOMY.map((part) => (
                  <span
                    key={part}
                    className="rounded-full bg-[#E8F5EE] dark:bg-[#123322] px-2 py-0.5 text-[11.5px] text-[#0F7A4B] dark:text-[#4ADE80]"
                  >
                    {loc(part)}
                  </span>
                ))}
                <span>{t('four parts — once installed, it understands your business like a seasoned employee.', '四部分构成，安装后即可像经验丰富的老员工一样理解你的业务。')}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <h3 className="text-[13.5px] font-semibold text-[#111827] dark:text-white mb-2">{t('Download an Agent', '下载 Agent')}</h3>
                  <StepList steps={AGENT_HUB_INSTALL_AGENT_STEPS.map(loc)} />
                </div>
                <div>
                  <h3 className="text-[13.5px] font-semibold text-[#111827] dark:text-white mb-2">{t('Download a Skill', '下载 Skill')}</h3>
                  <StepList steps={AGENT_HUB_INSTALL_SKILL_STEPS.map(loc)} />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={AGENT_HUB_HELP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-full bg-white dark:bg-[#19191D] border border-[#E5E7EB] dark:border-[#2F2F36] text-[12.5px] text-[#27272A] dark:text-[#E4E4E7] inline-flex items-center gap-1.5 hover:border-[#1EAD6F]/60"
                >
                  {t('Help center', '帮助中心')}
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href={AGENT_HUB_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-full bg-[#1EAD6F] hover:bg-[#199A62] text-white text-[12.5px] inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t('Download AccioWork', '下载 AccioWork')}
                </a>
              </div>
            </div>
          )}
        </section>

        {/* Provenance / legal */}
        <section className="rounded-2xl border border-[#E5E7EB] dark:border-[#2C2C33] bg-white/60 dark:bg-[#151519] p-4">
          <p className="text-[11.5px] leading-5 text-[#71717A] dark:text-[#8E8E98]">
            {t(
              `This page mirrors the public content of ${AGENT_HUB_URL.replace('https://', '')} (captured ${AGENT_HUB_TOTALS.capturedAt}): homepage picks, the full marketplace of ${AGENT_HUB_TOTALS.capturedAgents} agents and ${AGENT_HUB_TOTALS.capturedSkills} skills (${AGENT_HUB_TOTALS.capabilities} capabilities in total), featured-topic filters and the help-center guide. Each card opens the live detail page — install, sign-in, favourites and subscriptions are handled on the live site.`,
              `本页镜像了 ${AGENT_HUB_URL.replace('https://', '')} 的公开内容（采集于 ${AGENT_HUB_TOTALS.capturedAt}）：首页推荐、广场全量 ${AGENT_HUB_TOTALS.capturedAgents} 个智能体与 ${AGENT_HUB_TOTALS.capturedSkills} 个技能（共 ${AGENT_HUB_TOTALS.capabilities} 个能力）、专题推荐筛选项与帮助中心说明。每张卡片跳转实时站详情页，安装、登录、收藏与订阅请在实时站完成。`,
            )}
          </p>
          <p className="mt-1.5 text-[11.5px] leading-5 text-[#71717A] dark:text-[#8E8E98]">
            {t('Safety note: ', '安全提示：')}
            {loc(AGENT_HUB_LEGAL.safetyNote)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-[11.5px] text-[#71717A] dark:text-[#8E8E98]">
            <a
              href={AGENT_HUB_LEGAL.termsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              {t('Terms of use', '使用协议')}
            </a>
            <a
              href={AGENT_HUB_LEGAL.privacyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              {t('Privacy policy', '隐私政策')}
            </a>
            <span>{AGENT_HUB_LEGAL.icp}</span>
            <span>{t('Infringement contact: ', '侵权处理：')}{AGENT_HUB_LEGAL.infringementEmail}</span>
          </div>
        </section>
      </div>
      {detailCard && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={() => setDetailCard(null)}>
          <aside
            className="h-full w-full max-w-[440px] overflow-y-auto bg-white dark:bg-[#141416] border-l border-[#E5E7EB] dark:border-[#2C2C33] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0F7A4B] dark:text-[#4ADE80]">
                  {detailCard.kind === 'agent' ? 'Agent' : 'Skill'}
                </span>
                <h2 className="mt-1 text-[19px] font-semibold text-[#111827] dark:text-white">
                  {detailCard.name}
                </h2>
                <p className="text-[12px] text-[#71717A] dark:text-[#8E8E98] mt-1">
                  {detailCard.author} · {detailCard.version} · {detailCard.downloads} downloads
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailCard(null)}
                aria-label="Close detail"
                className="text-[#71717A] hover:text-[#111827] dark:hover:text-white text-[20px] leading-none"
              >
                ×
              </button>
            </div>

            <p className="mt-4 text-[13.5px] leading-6 text-[#374151] dark:text-[#D4D4D8] whitespace-pre-line">
              {detailCard.description}
            </p>

            {detailCard.labels.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {detailCard.labels.map((label) => (
                  <span
                    key={label}
                    className="rounded bg-[#F4F4F5] dark:bg-[#232329] px-2 py-0.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA]"
                  >
                    {label}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-6 flex flex-col gap-2">
              <a
                href={`${AGENT_HUB_URL}/space/${encodeURIComponent(detailCard.namespace)}/${encodeURIComponent(detailCard.slug)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-[13px] font-semibold flex items-center justify-center"
              >
                Open on Agent Hub
              </a>
              <button
                type="button"
                onClick={() => setDetailCard(null)}
                className="h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2C2C33] text-[13px] text-[#374151] dark:text-[#D4D4D8]"
              >
                Close
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
