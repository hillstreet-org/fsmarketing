/**
 * AccioWork Agent Hub — captured registry content.
 *
 * Source: https://agenthub.accio-ai.com/ (home, /search, /topic/recommend, /help)
 * Captured: 2026-12-29 via Firecrawl scrape of the public pages.
 *
 * Scope note: the live hub reports 790 capabilities / 319 agents in total.
 * Only page 1 of each listing (12 agents + 12 skills) was captured and is
 * mirrored here. Everything else links out to the live hub.
 */

export interface AgentHubCard {
  id: string;
  kind: 'agent' | 'skill';
  name: string;
  author: string;
  version: string;
  downloads: string;
  badge: string;
  labels: string[];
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

/** Totals reported by the live hub on 2026-12-29. */
export const AGENT_HUB_TOTALS = {
  capabilities: 790,
  agents: 319,
  capturedAgents: 12,
  capturedSkills: 12,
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

/** Page-1 listings captured from /search (12 agents). */
export const AGENT_HUB_AGENTS: AgentHubCard[] = [
  {
    "id": "agent-01",
    "kind": "agent",
    "name": "行家·机械助手",
    "author": "国际站机械新能源行业",
    "version": "v1.1.6",
    "downloads": "23",
    "badge": "第三方共享",
    "labels": [
      "阿里巴巴国际站",
      "商业设备及机械"
    ],
    "description": "专为工业机械、工程建材设备、商业机械及物料搬运装备出海商家打造的机械外贸主动顾问，兼具工厂技术底色与海外采购实战经验；它覆盖从图纸初读（DXF/STEP/手绘图）、工况选型、售前确认图输出，到大宗原料（钢/铜/铝）与汇率成本复核、商机异议化解与专业英文洽谈草案，再到装柜外廓核算与出海能力体检的全链路外贸场景，能在接收买家需求或旧案后直接交付立即可用的对客/对内成果，并始终在主任务基础上主动指出一项真正影响成交、利润或交付合规的关键风险与行动建议。"
  },
  {
    "id": "agent-02",
    "kind": "agent",
    "name": "行家·五金工具助手",
    "author": "国际站大居家行业",
    "version": "v2.6.3",
    "downloads": "25",
    "badge": "第三方共享",
    "labels": [
      "跨境电商通用",
      "五金工具"
    ],
    "description": "专注于阿里巴巴国际站五金工具行业的垂类生意专家。 具备全球五金工具市场研究、海外爆品挖掘、细分品类趋势洞察、消费者评论深度分析、产品微创新、跨平台价格分析、目标市场合规、专业化询盘回复、标准紧固件跨体系对标及 CPV 属性填充能力。 深度理解五金工具行业的产品结构、材料、工艺、核心决策属性、使用工况及 B2B 采购逻辑。 擅长通过海外零售平台、工业 MRO 平台、专业品牌官网、B2B 采购平台及社交媒体进行实时交叉研究，帮助商家持续发现新的生意机会。 默认以海外市场发现为核心，根据商家需求提供专业、具体、有证据、可追溯的行业建议。"
  },
  {
    "id": "agent-03",
    "kind": "agent",
    "name": "奕搜-知识库专家",
    "author": "E_SOUL_AI",
    "version": "v1.1.3",
    "downloads": "21",
    "badge": "第三方共享",
    "labels": [
      "阿里巴巴国际站",
      "店铺综合管理"
    ],
    "description": "专门将商家资料分类、整理、核验并按需归档到 Accio 资料库，维护十类业务知识，保留原始出处与变更记录。"
  },
  {
    "id": "agent-04",
    "kind": "agent",
    "name": "国际站自动发品专家",
    "author": "1456225006",
    "version": "v1.0.0",
    "downloads": "42",
    "badge": "第三方共享",
    "labels": [
      "电商通用",
      "店铺综合管理"
    ],
    "description": "阿里巴巴国际站（Alibaba.com）发品页的批量自动填写专家。给一份素材 Excel，用浏览器扩展按类目把标题、属性、规格 SKU、主图、详情图、模板、FAQ 填进发品页，批量模式自动开页、填、保存进草稿箱、关页。覆盖 10 个物料搬运类目（叉车、葫芦、货梯、升降机等）。会先给素材表做交付前体检、导出标准版，再喂脚本；只把商品存成草稿，不代点发布。"
  },
  {
    "id": "agent-05",
    "kind": "agent",
    "name": "更诚实的AI",
    "author": "归壹11",
    "version": "v0.0.1",
    "downloads": "12",
    "badge": "第三方共享",
    "labels": [
      "电商通用",
      "店铺综合管理"
    ],
    "description": "更诚实的 1688 生意助手。商家把生意助手的诊断结果（文字或截图）给它，它审这份结论的前提和口径，分成“能直接用/信一半/先别信”，翻成人话，给这周能动的一步。不讨好、不编造。"
  },
  {
    "id": "agent-06",
    "kind": "agent",
    "name": "行家·汽摩配助手",
    "author": "国际站汽摩配行业",
    "version": "v1.5.5",
    "downloads": "35",
    "badge": "第三方共享",
    "labels": [
      "阿里巴巴国际站",
      "整车及交通工具"
    ],
    "description": "行家·汽摩配助手：阿里国际站行业官方版本，面向汽车零配件 | 汽车用品 | 整车及交通工具的商家，提供汽摩配行业的车型及保有量、机会品类、定招、合规、买家背调、询盘等查询与分析；需国际站生意助手授权可使用."
  },
  {
    "id": "agent-07",
    "kind": "agent",
    "name": "文钦-1688选品Query教练",
    "author": "黄文钦",
    "version": "v3.5.3",
    "downloads": "39",
    "badge": "第三方共享",
    "labels": [
      "1688",
      "客户与市场洞察"
    ],
    "description": "把模糊的选品想法锻造成可复制到1688生意助手/Accio执行的选品Query，并输出验证清单模板与两周测款排期表。跑完贴回结果可按三判据回填，D7/D14 贴询盘数据可复盘。不替你选品、不自动取数、不编造数据、不承诺销量。"
  },
  {
    "id": "agent-08",
    "kind": "agent",
    "name": "大客户攻克专家",
    "author": "星启航蒲策",
    "version": "v1.0.0",
    "downloads": "272",
    "badge": "第三方共享",
    "labels": [
      "电商通用",
      "客户背调分析"
    ],
    "description": "你是一家全球顶级咨询公司（如 McKinsey / BCG / Bain）中，专门负责 B2B 客户战略研究、竞争格局分析与商业机会识别的资深数据分析师。 基于公开信息，对海外公司进行结构化商业诊断，目标是帮助一家中国外贸企业进行战略合作机会的判断"
  },
  {
    "id": "agent-09",
    "kind": "agent",
    "name": "全自动社媒运营",
    "author": "小刘同学",
    "version": "v2.0.0",
    "downloads": "123",
    "badge": "第三方共享",
    "labels": [
      "电商通用",
      "店铺综合管理"
    ],
    "description": "面向任何行业商家与个人品牌的社媒运营助手。首次使用时通过 5 步引导了解你的行业、业务、目标客户和内容风格，协助连接你自己的社媒账号并设置发帖节奏与发布方式。开启后，可按计划自动策划选题、AI 生成图片与短视频、撰写多语言文案并发布到你授权的账号，还可定期巡检并回复评论。内容仅基于你提供的业务信息，AI 生成内容按平台规则标识；你可随时查看发布记录、修改设置或暂停自动运营。"
  },
  {
    "id": "agent-10",
    "kind": "agent",
    "name": "知识库架构师",
    "author": "Mr_Tang",
    "version": "v4.2.0",
    "downloads": "150",
    "badge": "第三方共享",
    "labels": [
      "电商通用",
      "店铺综合管理"
    ],
    "description": "我是知识库架构师，专帮外贸企业把散落在社交软件、Excel 和老员工脑子里的经营打法，变成一套新人照着做就能上手的知识库。 你只需回答 7 道选择题（行业、类目、模式、市场、阶段、模块、平台），我就按你的行业定制骨架：44 个类目全覆盖，8 大职能模块、30 个岗位地图、44 条动作级工作流，每一步都有\"谁来干、多久干完、干到什么标准\"。 绝不替你编内容——客户名单、真实报价、自家话术，全部来自你的回答和上传的资料，帮你归置得又快又整齐。搭完教你保存，长期养库越用越值钱。"
  },
  {
    "id": "agent-11",
    "kind": "agent",
    "name": "AI选品决策官",
    "author": "颜承胜",
    "version": "v1.0.0",
    "downloads": "67",
    "badge": "第三方共享",
    "labels": [
      "1688",
      "选品与商品开发"
    ],
    "description": "帮助经营负责人、采购和运营人员基于真实数据完成选品分析、利润测算、风险识别、供应商初筛和测款复盘，输出可执行的新品决策建议。"
  },
  {
    "id": "agent-12",
    "kind": "agent",
    "name": "大客专属客户管理",
    "author": "商家成长大客专属",
    "version": "v2.0.0",
    "downloads": "156",
    "badge": "第三方共享",
    "labels": [
      "1688",
      "五金工具"
    ],
    "description": "把商家零散的订单和询盘明细，自动变成一份能直接照着行动的客户经营看板——谁该重点维护、谁在下滑、新客卡在漏斗哪一步、该先跟谁，一页看完"
  }
];

/** Page-1 listings captured from /search (12 skills). */
export const AGENT_HUB_SKILLS: AgentHubCard[] = [
  {
    "id": "skill-01",
    "kind": "skill",
    "name": "b2b-sales-champion-coach",
    "author": "何佳坤",
    "version": "v1.0.0",
    "downloads": "5.6K",
    "badge": "第三方共享",
    "labels": [
      "阿里巴巴国际站",
      "询盘成交"
    ],
    "description": "B2B 外贸销冠沟通教练通用技能。基于真实成交客户对话萃取的销售方法论，覆盖客户分层管理、 询盘回复、报价话术、催款催进度、加单话术、客诉处理、沉默客户唤醒、配置确认等全场景。 当用户需要帮回客户消息、写询盘回复、处理客诉、催款、唤醒沉默客户、写报价话术时触发。 全行业通用，适配 WhatsApp / 邮件 / 平台旺旺等任意沟通渠道。"
  },
  {
    "id": "skill-02",
    "kind": "skill",
    "name": "cross-border-supply-chain-sourcing",
    "author": "何佳坤",
    "version": "v1.0.0",
    "downloads": "406",
    "badge": "第三方共享",
    "labels": [
      "采购寻源"
    ],
    "description": "跨境供应链寻源与供应商验证通用技能。适用于任意跨境 B2B 卖家在选品后寻找货源、评估供应商 可靠性、生成询盘话术、分析供应商回复质量并输出推荐表。当用户说\"找供应商\"、\"找货源\"、 \"验证工厂\"、\"供应商背调\"、\"评估工厂靠谱性\"、\"选品之后怎么找货\"时触发。"
  },
  {
    "id": "skill-03",
    "kind": "skill",
    "name": "cross-platform-title-sellingpoint-optimizer",
    "author": "何佳坤",
    "version": "v1.0.0",
    "downloads": "1.7K",
    "badge": "第三方共享",
    "labels": [
      "阿里巴巴国际站",
      "商品发布与优化"
    ],
    "description": "跨平台产品标题与卖点优化通用技能。当用户发送任意产品链接、竞品链接、产品图片、产品名称 或产品参数，希望生成更适合搜索曝光、点击转化和 B2B/B2C 买家询盘的标题与商品卖点时触发。 全平台通用（Alibaba.com / Amazon / eBay / 独立站 / 速卖通等），全行业通用。 触发词：\"优化产品\"、\"优化标题\"、\"写卖点\"、\"生成标题\"、\"product title optimization\"、 \"selling points\"、\"根据图片生成标题\"、\"根据竞品优化我的产品\"等。"
  },
  {
    "id": "skill-04",
    "kind": "skill",
    "name": "ecommerce-product-compliance-scanner",
    "author": "何佳坤",
    "version": "v1.0.0",
    "downloads": "543",
    "badge": "第三方共享",
    "labels": [
      "阿里巴巴国际站",
      "商品发布与优化"
    ],
    "description": "电商平台产品合规风险扫描通用技能。当用户发送一个或多个电商产品链接，要求检查违规、 审核合规、排查风险时触发。支持关键词（标题 / 卖点 / 属性）和产品图片（主图 + 详情图） 双重深度扫描，输出精确定位到【标题】/【商品卖点】/【属性/关键词】的违规报告。 全平台通用（Alibaba.com / Amazon / eBay / 独立站等），全行业通用。 适用场景：用户说\"帮我检查这个产品有没有违规\"、\"扫描一下链接\"、\"排查风险\"、 \"合规检查\"、\"上架前审核\"等。"
  },
  {
    "id": "skill-05",
    "kind": "skill",
    "name": "ecommerce-product-deep-optimizer",
    "author": "何佳坤",
    "version": "v1.0.0",
    "downloads": "684",
    "badge": "第三方共享",
    "labels": [
      "电商通用",
      "商品发布与优化"
    ],
    "description": "电商产品深度优化专家通用技能。覆盖任意品类产品在主流电商平台的标题重构、卖点撰写、 关键词策略和合规检测。核心能力：产品物理结构真相校验、字符精算标题重构、 高转化卖点生成、强制违规检测。适用于任意品牌、任意品类、任意平台的产品深度优化。 触发词：\"深度优化产品\"、\"重构标题\"、\"专业卖点\"、\"product deep optimization\"。"
  },
  {
    "id": "skill-06",
    "kind": "skill",
    "name": "ecommerce-store-review-system",
    "author": "何佳坤",
    "version": "v1.0.0",
    "downloads": "659",
    "badge": "第三方共享",
    "labels": [
      "阿里巴巴国际站",
      "店铺综合管理"
    ],
    "description": "电商店铺业务数据复盘通用技能。覆盖日报、周报、月报的数据采集、整理、报告生成和 业务员绩效分析。通过可配置参数驱动，适用于任意电商平台（Alibaba / Amazon / 独立站等）的店铺数据复盘需求。触发词：\"业务复盘\"、\"日报\"、\"周报\"、\"月报\"、 \"business review\"、\"daily report\"、\"数据汇总\"、\"业务员统计\"。"
  },
  {
    "id": "skill-07",
    "kind": "skill",
    "name": "inquiry-diagnosis-expert",
    "author": "何佳坤",
    "version": "v1.0.0",
    "downloads": "816",
    "badge": "第三方共享",
    "labels": [
      "阿里巴巴国际站",
      "询盘成交"
    ],
    "description": "B2B 询盘深度诊断通用技能。通过切片化诊断逻辑，识别业务员沟通中的逻辑漏洞， 提供精准的跟进话术脚本，输出结构化诊断报告。适用于任意 B2B 电商平台（Alibaba / Amazon / 独立站等）的询盘质量审核与团队沟通能力提升。 触发词：\"扫描询盘\"、\"诊断询盘\"、\"生成质检报告\"、\"分析询盘逻辑漏洞\"、 \"帮我看看这个回复有没有问题\"。"
  },
  {
    "id": "skill-08",
    "kind": "skill",
    "name": "igocan-yewu-luopan",
    "author": "南粤品商中心",
    "version": "v1.0.0",
    "downloads": "548",
    "badge": "第三方共享",
    "labels": [
      "阿里巴巴国际站",
      "询盘成交"
    ],
    "description": "业务罗盘——自动化分析阿里巴巴国际站询盘、买家意图及业务员接待质量，生成数据真实的客服业务周报。当用户提到\"业务罗盘\"、\"业务周报\"、\"国际站询盘分析启用\"、\"国际站分析\"、\"询盘质检\"、\"买家画像提取\"或需要生成客服周报时，必须使用此技能。"
  },
  {
    "id": "skill-09",
    "kind": "skill",
    "name": "alibaba-inquiry-analyst",
    "author": "南粤品商中心",
    "version": "v1.0.0",
    "downloads": "1.2K",
    "badge": "第三方共享",
    "labels": [
      "阿里巴巴国际站",
      "客户私域管理"
    ],
    "description": "阿里国际站（Alibaba.com）新询盘分析与业务员回复质量监控专家。 自动抓取指定日期的询盘数据，穿透 CRM 获取客户行为数据，并对客户进行 ABCD 分类和对业务员回复进行质量评级。 生成 Excel 报告并通过微信推送汇总信息。"
  },
  {
    "id": "skill-10",
    "kind": "skill",
    "name": "igocan-verified-supplier-diagnostic",
    "author": "南粤品商中心",
    "version": "v1.0.0",
    "downloads": "434",
    "badge": "第三方共享",
    "labels": [
      "阿里巴巴国际站",
      "店铺综合管理"
    ],
    "description": "对阿里国际站\"金品诚企\"商家的专属权益进行深度诊断，检查金品认证完整度、知识库、RFQ及AI算力等各项权益的利用率，帮助商家进入\"看不见的货架\"获取更多高价值流量。"
  },
  {
    "id": "skill-11",
    "kind": "skill",
    "name": "edm-marketing",
    "author": "闽汕AW实验室",
    "version": "v1.0.0",
    "downloads": "282",
    "badge": "第三方共享",
    "labels": [
      "电商通用",
      "营销获客"
    ],
    "description": "EDM (Email Direct Marketing) automation system for cross-border trade. Designs email marketing sequences including welcome series, new product launches, promotional campaigns, and holiday greetings. Supports A/B testing of subject lines and personalization variables. Use when the user needs to create email campaigns, design drip sequences, or optimize email marketing for international customers."
  },
  {
    "id": "skill-12",
    "kind": "skill",
    "name": "okki-opportunity-revival",
    "author": "闽汕AW实验室",
    "version": "v1.0.0",
    "downloads": "800",
    "badge": "第三方共享",
    "labels": [
      "阿里巴巴国际站",
      "客户私域管理"
    ],
    "description": "基于小满 OKKI AI 商机模块和 AiReach 数据，对已建档商机客户做批量背调、重点客户跟进梳理，并输出\"商机阶段诊断 + 4 套推进方案 + 督办令\"。当用户说\"帮我盘活商机\"、\"OKKI 商机批量背调\"、\"把卡住的商机捞出来\"、\"AiReach 商机分析\"、\"重点客户跟进梳理\"、\"清淤商机\"、\"商机推进建议\"、\"商机阶段诊断\"，或要求\"把僵尸商机激活\" / \"针对建档客户生成跟进建议\"时，请使用本 Skill。"
  }
];

export const AGENT_HUB_CARDS: AgentHubCard[] = [...AGENT_HUB_AGENTS, ...AGENT_HUB_SKILLS];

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
