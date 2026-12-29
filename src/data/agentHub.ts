/**
 * AccioWork Agent Hub — mirrored page content.
 *
 * Source: https://agenthub.accio-ai.com/ (home, /search, /topic/recommend, /help)
 * Captured: 2026-12-29 via Firecrawl scrape of the public pages.
 *
 * Scope note: the full public catalogue is mirrored — 319 agents and 471 skills
 * (790 capabilities, matching the live hub total) captured from the hub's
 * own public listing API across every result page. Card data lives in `agentHubCards.ts`
 * and is loaded lazily so it stays out of the main bundle.
 */

export interface AgentHubCard {
  id: string;
  kind: 'agent' | 'skill';
  name: string;
  author: string;
  version: string;
  /** Pre-formatted download count, e.g. "3.1K". */
  downloads: string;
  downloadsCount: number;
  badge: string;
  labels: string[];
  /** Category group slug for each label, parallel to `labels`. */
  groups: string[];
  namespace: string;
  slug: string;
  updatedAt: string;
  description: string;
}

export const AGENT_HUB_URL = 'https://agenthub.accio-ai.com';
export const AGENT_HUB_SEARCH_URL = 'https://agenthub.accio-ai.com/search';
export const AGENT_HUB_AGENTS_URL =
  'https://agenthub.accio-ai.com/search?q=&sort=relevance&page=0&starredOnly=false&type=AGENT';
export const AGENT_HUB_SKILLS_URL =
  'https://agenthub.accio-ai.com/search?q=&sort=relevance&page=0&starredOnly=false&type=SKILL';
export const AGENT_HUB_TOPIC_URL = 'https://agenthub.accio-ai.com/topic/recommend';
export const AGENT_HUB_HELP_URL = 'https://agenthub.accio-ai.com/help';
export const AGENT_HUB_DOWNLOAD_URL = 'https://www.accio-ai.com/work?src=f_agenthub_web';

export const AGENT_HUB_TAGLINE = '智能体与技能注册中心，为开发者提供高效的智能体与技能管理和分发平台';

export const AGENT_HUB_HERO = {
  headline: '生意能力开放市场',
  subline: '汇聚行业大 V 与官方团队的实战 Agents 与 Skills，开箱即用',
  hotSearches: ['诊断', '背调', '品牌', '商机'],
};

/** Totals reported by the live hub on 2026-12-29; every item is mirrored below. */
export const AGENT_HUB_TOTALS = {
  capabilities: 790,
  agents: 319,
  skills: 471,
  capturedAgents: 319,
  capturedSkills: 471,
  capturedAt: '2026-12-29',
};

export interface AgentHubFeatured {
  id: string;
  name: string;
  downloads: string;
  category: string;
  summary: string;
}

/** "国际站商家精选必装清单" — 推荐必装 tab. */
export const AGENT_HUB_FEATURED: AgentHubFeatured[] = [
  {
    id: 'featured-buyer-check',
    name: '客户背调',
    downloads: '43K 下载',
    category: '电商通用 · 阿里巴巴国际站 · 客户背调分析',
    summary:
      '商业情报猎手，专精客户深度背调。通过多源信息还原客户真实画像，精准判断客户价值与采购意愿，输出可落地的跟进策略与成交话术。',
  },
  {
    id: 'featured-hot-product',
    name: '优爆品打造助手',
    downloads: '20K 下载',
    category: '阿里巴巴国际站 · 选品与商品开发',
    summary:
      '专注把阿里国际站店铺的商品资产盘活、打造更多定招品、跑出更多优爆品：店铺商品结构诊断、单/批量商品打造为优爆品、发定招品、查询国际站商品信息。',
  },
  {
    id: 'featured-trade-assurance',
    name: '信保跟单助手',
    downloads: '5.3K 下载',
    category: '阿里巴巴国际站 · 交易保障与信保',
    summary:
      '小TA — 国际站信保订单跟单助手：从下单、付款、备货、发货到邀评、售后、履约异常，提供全链路主动预警、每日订单日报、异常处理建议与买家沟通话术、平台规则实时解读。',
  },
];

export interface AgentHubValueProp {
  id: string;
  title: string;
  body: string;
  image: string;
  alt: string;
}

export const AGENT_HUB_VALUE_PROPS: AgentHubValueProp[] = [
  {
    id: 'business-native',
    title: '懂生意的能力',
    body: '所有 Agents 与 Skills 都为发品、询盘、选品、运营等生意场景而生，不是通用工具的简单套壳。',
    image: '/agenthub/card1-chat.png',
    alt: 'Agent 对话示例',
  },
  {
    id: 'practitioner-shared',
    title: '行业大 V 亲自分享',
    body: '头部卖家、TP 服务商与资深运营把压箱底的实战打法封装上架，让你直接复用顶尖经验。',
    image: '/agenthub/card2-ranking.png',
    alt: '能力榜单示例',
  },
  {
    id: 'curated-tiers',
    title: '平台分级优选满足各类需求',
    body: '既有丰富的生态共享技能，也有平台为您精选的高质量方案。',
    image: '/agenthub/card3-category.png',
    alt: '分类筛选示例',
  },
];

export interface AgentHubTopicFilters {
  platforms: string[];
  scenarios: string[];
  roles: string[];
  examples: string[];
}

/** "AGENT HUB · 专题推荐" — 数字员工推荐覆盖 24 个工作流. */
export const AGENT_HUB_TOPIC: AgentHubTopicFilters = {
  platforms: ['全部', '阿里巴巴国际站', '1688', '淘宝天猫'],
  scenarios: ['选品与商品开发', '客户与市场洞察', '营销获客', '询盘成交', '交易·物流·合规', '企业综合经营'],
  roles: ['老板', '业务', '法务', '运营主管', '店铺运营'],
  examples: ['设计专家', '国际站生意助手', '优爆品打造助手', '客户背调', '行业全景分析专家'],
};

export const AGENT_HUB_LISTING_FILTERS = {
  sortTabs: ['按照下载量', '最新发布', '按相关度'],
  platforms: ['阿里巴巴国际站', '1688', '淘宝天猫'],
  domains: ['电商日常经营', '供应链与生产', '合规经营', '资金与交易', '物流与报关', '企业经营与团队', '其他'],
};

/** Domain group slugs, in the same order as `AGENT_HUB_LISTING_FILTERS.domains`. */
export const AGENT_HUB_DOMAIN_SLUGS = [
  'ecommerce-ops',
  'supply-chain',
  'compliance',
  'funds-trade',
  'logistics-customs',
  'enterprise-team',
  'others',
];

export interface AgentHubComparisonRow {
  dimension: string;
  agent: string;
  skill: string;
}

export const AGENT_HUB_AGENT_VS_SKILL: AgentHubComparisonRow[] = [
  {
    dimension: '形象比喻',
    agent: '专业人士（如：外贸业务员）',
    skill: '专业能力手册（如：RFQ 报价技巧）',
  },
  {
    dimension: '主要功能',
    agent: '提供身份感、上下文记忆与场景适应性',
    skill: '提供特定任务的高精度执行逻辑（SOP）',
  },
  {
    dimension: '使用逻辑',
    agent: '你直接与 Agent 对话',
    skill: 'Agent 在后台调用 Skill 完成指令',
  },
  {
    dimension: '灵活性',
    agent: '一个 Agent 可同时掌握多个 Skill',
    skill: '一个 Skill 可被授权给不同 Agent 使用',
  },
];

export const AGENT_HUB_ANATOMY = ['SOUL（身份）', 'USER（用户画像）', 'MEMORY（记忆）', 'Skills（工具箱）'];

export const AGENT_HUB_INSTALL_AGENT_STEPS = [
  '浏览广场，找到目标 Agent：在「广场」切换至「Agents 智能体」标签，用平台 / 专业领域筛选或搜索框定位。',
  '进入 Agent 详情页：点击卡片查看完整能力说明与适用场景。',
  '安装至 AccioWork：点击详情页右侧「安装该 Agent」，自动唤起 AccioWork 桌面端安装，无需重启即刻生效。',
  '开始使用：点击 AccioWork 左侧「智能体」，找到对应 Agent，点击「对话」。',
];

export const AGENT_HUB_INSTALL_SKILL_STEPS = [
  '浏览广场，找到目标 Skill：在「广场」切换至「Skills 技能」标签，用筛选或搜索定位。',
  '进入 Skill 详情页：点击卡片查看完整能力说明与适用场景。',
  '安装至 AccioWork：点击详情页右侧「安装该 Skill」，自动唤起 AccioWork 桌面端安装。',
  '在对话中调用：在 AccioWork 对话框通过「/」或「＋」按钮选择已安装的 Skill。',
];

export const AGENT_HUB_LEGAL = {
  termsUrl:
    'https://cdn.contract.alibaba.com/terms/common_platform_service/20260625104313210/20260625104313210.html',
  privacyUrl:
    'https://cdn.contract.alibaba.com/terms/common_platform_service/20260625105202781/20260625105202781.html',
  icp: '浙ICP备2024067534号-9',
  infringementEmail: 'customer@acciowork.alibaba.com',
  safetyNote:
    '平台上的各类 agents（智能体）、skills（技能）为第三方用户自主设计、独立开发并上传，不同用户的开发环境与使用场景可能存在差异，下载、使用时请注意识别风险，保护自身安全。',
};
