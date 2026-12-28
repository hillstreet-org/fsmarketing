export interface HSCodeEntry {
  hs6: string;
  hts10: string;
  name: string;
  category: string;
  usDutyPct: number;
  usSection301Pct: number;
  ukDutyPct: number;
  euDutyPct: number;
  phDutyPct: number;
  notes: string;
}

export const HS_CODE_DATABASE: HSCodeEntry[] = [
  {
    hs6: '6110.30',
    hts10: '6110.30.3059',
    name: 'Men/Unisex synthetic joggers, knit sweatshirts & pullovers',
    category: 'Apparel',
    usDutyPct: 32.0,
    usSection301Pct: 7.5,
    ukDutyPct: 12.0,
    euDutyPct: 12.0,
    phDutyPct: 15.0,
    notes: 'Verify fiber composition (polyester vs cotton blend) — knit vs woven alters rate.',
  },
  {
    hs6: '6104.63',
    hts10: '6104.63.2006',
    name: 'Women synthetic knit trousers & joggers',
    category: 'Apparel',
    usDutyPct: 28.2,
    usSection301Pct: 7.5,
    ukDutyPct: 12.0,
    euDutyPct: 12.0,
    phDutyPct: 15.0,
    notes: 'Check whether article is trousers, shorts, or athletic leggings.',
  },
  {
    hs6: '6109.10',
    hts10: '6109.10.0012',
    name: 'Cotton T-shirts, singlets & tank tops (knitted)',
    category: 'Apparel',
    usDutyPct: 16.5,
    usSection301Pct: 7.5,
    ukDutyPct: 12.0,
    euDutyPct: 12.0,
    phDutyPct: 15.0,
    notes: 'One of the highest-volume DTC & TikTok Shop apparel classifications.',
  },
  {
    hs6: '6404.11',
    hts10: '6404.11.9020',
    name: 'Athletic & running footwear, textile upper, rubber/plastic sole',
    category: 'Footwear',
    usDutyPct: 20.0,
    usSection301Pct: 7.5,
    ukDutyPct: 16.9,
    euDutyPct: 16.9,
    phDutyPct: 15.0,
    notes: 'FOB unit value thresholds significantly affect US duty tiers on sneakers.',
  },
  {
    hs6: '6402.99',
    hts10: '6402.99.3165',
    name: 'Casual sandals, slides & EVA footwear (rubber/plastic upper)',
    category: 'Footwear',
    usDutyPct: 6.0,
    usSection301Pct: 7.5,
    ukDutyPct: 16.9,
    euDutyPct: 16.9,
    phDutyPct: 15.0,
    notes: 'Check waterproof / protective toe construction before declaring.',
  },
  {
    hs6: '8205.51',
    hts10: '8205.51.3030',
    name: 'Manual kitchen tools, potato cutters & veggie slicers (base metal)',
    category: 'Home & Kitchen',
    usDutyPct: 3.7,
    usSection301Pct: 25.0,
    ukDutyPct: 3.7,
    euDutyPct: 3.7,
    phDutyPct: 10.0,
    notes: 'Food-contact blade parts may require FDA/LFGB documentation.',
  },
  {
    hs6: '9617.00',
    hts10: '9617.00.1000',
    name: 'Stainless steel insulated vacuum flasks & tumblers (≤ 1L)',
    category: 'Home & Kitchen',
    usDutyPct: 7.2,
    usSection301Pct: 7.5,
    ukDutyPct: 2.7,
    euDutyPct: 2.7,
    phDutyPct: 10.0,
    notes: 'Double-wall stainless bottles under 1 liter; check BPA-free lid certs.',
  },
  {
    hs6: '3924.10',
    hts10: '3924.10.4000',
    name: 'Plastic kitchenware, food storage organizers & tableware',
    category: 'Home & Kitchen',
    usDutyPct: 3.4,
    usSection301Pct: 7.5,
    ukDutyPct: 6.5,
    euDutyPct: 6.5,
    phDutyPct: 15.0,
    notes: 'Common household container classification.',
  },
  {
    hs6: '8504.40',
    hts10: '8504.40.8500',
    name: 'USB-C power adapters, GaN chargers & wireless charging pads',
    category: 'Electronics',
    usDutyPct: 0.0,
    usSection301Pct: 25.0,
    ukDutyPct: 0.0,
    euDutyPct: 0.0,
    phDutyPct: 3.0,
    notes: 'Requires FCC / UKCA / CE electrical safety certification.',
  },
  {
    hs6: '8518.30',
    hts10: '8518.30.2000',
    name: 'Wireless Bluetooth earbuds, headphones & headsets',
    category: 'Electronics',
    usDutyPct: 0.0,
    usSection301Pct: 7.5,
    ukDutyPct: 0.0,
    euDutyPct: 0.0,
    phDutyPct: 5.0,
    notes: 'Lithium-ion battery shipments require UN38.3 & MSDS documentation.',
  },
  {
    hs6: '3926.90',
    hts10: '3926.90.9985',
    name: 'Silicone phone cases, MagSafe desk mounts & plastic accessories',
    category: 'Electronics',
    usDutyPct: 5.3,
    usSection301Pct: 7.5,
    ukDutyPct: 6.5,
    euDutyPct: 6.5,
    phDutyPct: 15.0,
    notes: 'General articles of plastics / silicone not elsewhere specified.',
  },
  {
    hs6: '9405.42',
    hts10: '9405.42.8410',
    name: 'LED strip lights, ambient desk lamps & ring lights',
    category: 'Electronics',
    usDutyPct: 3.9,
    usSection301Pct: 25.0,
    ukDutyPct: 2.7,
    euDutyPct: 2.7,
    phDutyPct: 10.0,
    notes: 'Confirm external power supply vs integrated rechargeable cell.',
  },
  {
    hs6: '4202.92',
    hts10: '4202.92.1500',
    name: 'Canvas tote bags, backpacks & cotton travel bags',
    category: 'Bags & Travel',
    usDutyPct: 6.3,
    usSection301Pct: 25.0,
    ukDutyPct: 3.0,
    euDutyPct: 3.0,
    phDutyPct: 15.0,
    notes: 'Man-made fiber outer bags carry higher base US duty (~17.6%).',
  },
  {
    hs6: '4202.31',
    hts10: '4202.31.6000',
    name: 'Leather wallets, card holders & slim pocket organizers',
    category: 'Bags & Travel',
    usDutyPct: 8.0,
    usSection301Pct: 25.0,
    ukDutyPct: 3.0,
    euDutyPct: 3.0,
    phDutyPct: 15.0,
    notes: 'Distinguish genuine leather from PU/synthetic leather.',
  },
  {
    hs6: '3304.99',
    hts10: '3304.99.5000',
    name: 'Skincare serums, moisturizers & beauty care preparations',
    category: 'Beauty & Personal Care',
    usDutyPct: 0.0,
    usSection301Pct: 25.0,
    ukDutyPct: 0.0,
    euDutyPct: 0.0,
    phDutyPct: 7.0,
    notes: 'Check FDA MoCRA (US), CPSR/CPNP (UK/EU), and PH FDA registration.',
  },
  {
    hs6: '9603.29',
    hts10: '9603.29.4090',
    name: 'Makeup brushes, hair detangling combs & grooming brushes',
    category: 'Beauty & Personal Care',
    usDutyPct: 0.2,
    usSection301Pct: 7.5,
    ukDutyPct: 3.7,
    euDutyPct: 3.7,
    phDutyPct: 10.0,
    notes: 'Per-piece specific rate may apply in US HTS depending on unit value.',
  },
  {
    hs6: '9503.00',
    hts10: '9503.00.0073',
    name: 'Toys, plush dolls, puzzles & educational building blocks',
    category: 'Toys & Kids',
    usDutyPct: 0.0,
    usSection301Pct: 0.0,
    ukDutyPct: 4.7,
    euDutyPct: 4.7,
    phDutyPct: 10.0,
    notes: 'Mandatory ASTM F963 / CPSIA (US) or EN71 / UKCA testing.',
  },
  {
    hs6: '9506.91',
    hts10: '9506.91.0030',
    name: 'Fitness resistance bands, yoga blocks & home gym gear',
    category: 'Sports & Outdoors',
    usDutyPct: 4.6,
    usSection301Pct: 7.5,
    ukDutyPct: 2.7,
    euDutyPct: 2.7,
    phDutyPct: 10.0,
    notes: 'General physical exercise articles; dumbbells may carry different sub-code.',
  },
  {
    hs6: '4819.10',
    hts10: '4819.10.0040',
    name: 'Corrugated shipping boxes & custom printed mailer cartons',
    category: 'Packaging',
    usDutyPct: 0.0,
    usSection301Pct: 25.0,
    ukDutyPct: 0.0,
    euDutyPct: 0.0,
    phDutyPct: 10.0,
    notes: 'Applies to standalone imported packaging stock.',
  },
  {
    hs6: '4201.00',
    hts10: '4201.00.6000',
    name: 'Pet harnesses, leashes & nylon collars',
    category: 'Pets',
    usDutyPct: 2.8,
    usSection301Pct: 25.0,
    ukDutyPct: 2.7,
    euDutyPct: 2.7,
    phDutyPct: 10.0,
    notes: 'Includes saddlery and harness gear for dogs and cats.',
  },
];

export interface IncotermRule {
  code: string;
  name: string;
  mode: 'Any Mode' | 'Sea & Inland Waterway';
  riskTransfer: string;
  summary: string;
  sellerPct: number; // approximate cost share bar 0-100
  obligations: {
    packaging: 'Seller' | 'Buyer';
    exportClearance: 'Seller' | 'Buyer';
    originPort: 'Seller' | 'Buyer';
    mainFreight: 'Seller' | 'Buyer';
    insurance: 'Seller' | 'Buyer' | 'Optional';
    importClearance: 'Seller' | 'Buyer';
    importDutyTax: 'Seller' | 'Buyer';
    finalDelivery: 'Seller' | 'Buyer';
  };
  bestFor: string;
}

export const INCOTERMS_2020: IncotermRule[] = [
  {
    code: 'EXW',
    name: 'Ex Works',
    mode: 'Any Mode',
    riskTransfer: 'At seller factory / warehouse door',
    summary: 'Buyer handles almost everything including export clearance and pickup from the factory.',
    sellerPct: 10,
    obligations: {
      packaging: 'Seller',
      exportClearance: 'Buyer',
      originPort: 'Buyer',
      mainFreight: 'Buyer',
      insurance: 'Optional',
      importClearance: 'Buyer',
      importDutyTax: 'Buyer',
      finalDelivery: 'Buyer',
    },
    bestFor: 'Experienced importers using a China freight forwarder to consolidate multiple factories.',
  },
  {
    code: 'FCA',
    name: 'Free Carrier',
    mode: 'Any Mode',
    riskTransfer: 'When handed to buyer-nominated carrier',
    summary: 'Seller clears export customs and delivers to the carrier terminal or named place.',
    sellerPct: 25,
    obligations: {
      packaging: 'Seller',
      exportClearance: 'Seller',
      originPort: 'Seller',
      mainFreight: 'Buyer',
      insurance: 'Optional',
      importClearance: 'Buyer',
      importDutyTax: 'Buyer',
      finalDelivery: 'Buyer',
    },
    bestFor: 'Containerized sea & air freight where buyer controls main freight booking.',
  },
  {
    code: 'FAS',
    name: 'Free Alongside Ship',
    mode: 'Sea & Inland Waterway',
    riskTransfer: 'Alongside vessel at named port of shipment',
    summary: 'Seller places goods on the quay beside the ship at origin port and clears export.',
    sellerPct: 28,
    obligations: {
      packaging: 'Seller',
      exportClearance: 'Seller',
      originPort: 'Seller',
      mainFreight: 'Buyer',
      insurance: 'Optional',
      importClearance: 'Buyer',
      importDutyTax: 'Buyer',
      finalDelivery: 'Buyer',
    },
    bestFor: 'Bulk or heavy non-containerized ocean cargo.',
  },
  {
    code: 'FOB',
    name: 'Free On Board',
    mode: 'Sea & Inland Waterway',
    riskTransfer: 'Once goods are loaded on board the vessel',
    summary: 'The classic Alibaba.com benchmark: seller covers factory-to-vessel + export clearance.',
    sellerPct: 35,
    obligations: {
      packaging: 'Seller',
      exportClearance: 'Seller',
      originPort: 'Seller',
      mainFreight: 'Buyer',
      insurance: 'Optional',
      importClearance: 'Buyer',
      importDutyTax: 'Buyer',
      finalDelivery: 'Buyer',
    },
    bestFor: 'Most FCL/LCL ocean buyers comparing supplier quotes cleanly on Alibaba/1688.',
  },
  {
    code: 'CFR',
    name: 'Cost and Freight',
    mode: 'Sea & Inland Waterway',
    riskTransfer: 'On board vessel at origin port (even though seller pays freight)',
    summary: 'Seller pays main ocean freight to destination port, but risk transfers at origin.',
    sellerPct: 55,
    obligations: {
      packaging: 'Seller',
      exportClearance: 'Seller',
      originPort: 'Seller',
      mainFreight: 'Seller',
      insurance: 'Optional',
      importClearance: 'Buyer',
      importDutyTax: 'Buyer',
      finalDelivery: 'Buyer',
    },
    bestFor: 'Buyers who want seller-arranged freight rates while insuring cargo separately.',
  },
  {
    code: 'CIF',
    name: 'Cost, Insurance and Freight',
    mode: 'Sea & Inland Waterway',
    riskTransfer: 'On board vessel at origin port',
    summary: 'Same as CFR plus seller buys minimum marine cargo insurance (Clause C).',
    sellerPct: 60,
    obligations: {
      packaging: 'Seller',
      exportClearance: 'Seller',
      originPort: 'Seller',
      mainFreight: 'Seller',
      insurance: 'Seller',
      importClearance: 'Buyer',
      importDutyTax: 'Buyer',
      finalDelivery: 'Buyer',
    },
    bestFor: 'Standard ocean shipments requiring bundled minimum insurance.',
  },
  {
    code: 'CPT',
    name: 'Carriage Paid To',
    mode: 'Any Mode',
    riskTransfer: 'When handed to first carrier at origin',
    summary: 'Seller pays carriage to destination place; risk transfers at origin handoff.',
    sellerPct: 58,
    obligations: {
      packaging: 'Seller',
      exportClearance: 'Seller',
      originPort: 'Seller',
      mainFreight: 'Seller',
      insurance: 'Optional',
      importClearance: 'Buyer',
      importDutyTax: 'Buyer',
      finalDelivery: 'Buyer',
    },
    bestFor: 'Air freight and multimodal container moves.',
  },
  {
    code: 'CIP',
    name: 'Carriage and Insurance Paid To',
    mode: 'Any Mode',
    riskTransfer: 'When handed to first carrier at origin',
    summary: 'Seller pays carriage plus higher Clause A all-risk insurance.',
    sellerPct: 64,
    obligations: {
      packaging: 'Seller',
      exportClearance: 'Seller',
      originPort: 'Seller',
      mainFreight: 'Seller',
      insurance: 'Seller',
      importClearance: 'Buyer',
      importDutyTax: 'Buyer',
      finalDelivery: 'Buyer',
    },
    bestFor: 'Higher-value air or intermodal shipments needing full-cover insurance.',
  },
  {
    code: 'DAP',
    name: 'Delivered At Place',
    mode: 'Any Mode',
    riskTransfer: 'At named destination ready for unloading',
    summary: 'Seller handles transit to your warehouse door; buyer clears import customs & pays duties.',
    sellerPct: 78,
    obligations: {
      packaging: 'Seller',
      exportClearance: 'Seller',
      originPort: 'Seller',
      mainFreight: 'Seller',
      insurance: 'Optional',
      importClearance: 'Buyer',
      importDutyTax: 'Buyer',
      finalDelivery: 'Seller',
    },
    bestFor: 'VAT-registered importers who prefer handling customs & reclaiming VAT directly.',
  },
  {
    code: 'DPU',
    name: 'Delivered At Place Unloaded',
    mode: 'Any Mode',
    riskTransfer: 'Once unloaded at named destination',
    summary: 'Only Incoterm where the seller is responsible for unloading at destination.',
    sellerPct: 83,
    obligations: {
      packaging: 'Seller',
      exportClearance: 'Seller',
      originPort: 'Seller',
      mainFreight: 'Seller',
      insurance: 'Optional',
      importClearance: 'Buyer',
      importDutyTax: 'Buyer',
      finalDelivery: 'Seller',
    },
    bestFor: 'Heavy machinery or palletized shipments unloaded by the carrier.',
  },
  {
    code: 'DDP',
    name: 'Delivered Duty Paid',
    mode: 'Any Mode',
    riskTransfer: 'At named destination after import clearance & duties',
    summary: 'Door-to-door all-inclusive: seller pays freight, customs clearance, import duty, and taxes.',
    sellerPct: 100,
    obligations: {
      packaging: 'Seller',
      exportClearance: 'Seller',
      originPort: 'Seller',
      mainFreight: 'Seller',
      insurance: 'Optional',
      importClearance: 'Seller',
      importDutyTax: 'Seller',
      finalDelivery: 'Seller',
    },
    bestFor: 'First-time importers, TikTok Shop test orders & Amazon FBA direct prep.',
  },
];

export interface AccioRepoItem {
  id: string;
  name: string;
  repoUrl: string;
  category: 'Calculator' | 'Skill' | 'Hub & Docs';
  license: string;
  summary: string;
  mappedSection: string;
  toolTab?: string;
}

export const ACCIOWORK_REPOS: AccioRepoItem[] = [
  {
    id: 'agent-skills',
    name: 'AccioWork/agent-skills',
    repoUrl: 'https://github.com/AccioWork/agent-skills',
    category: 'Skill',
    license: 'MIT-0',
    summary: 'Official open-source AI agent skills suite (Tariff/HS, Sourcing, Product Selection, Market Insight, Shopify Dropshipping, Listing Copy, Review Intelligence, SEO, Marketing).',
    mappedSection: 'Plugins > Skills',
  },
  {
    id: 'free-b2b-sourcing-skill',
    name: 'AccioWork/free-b2b-sourcing-skill',
    repoUrl: 'https://github.com/AccioWork/free-b2b-sourcing-skill',
    category: 'Skill',
    license: 'MIT-0',
    summary: 'Free B2B supplier discovery skill for MOQ, price bands, trust signals, and RFQ comparison without paid scraper APIs.',
    mappedSection: 'Plugins > Skills & Sourcing',
  },
  {
    id: 'open-accio-product-description',
    name: 'simoncai519/open-accio-product-description-generator',
    repoUrl: 'https://clawhub.ai/simoncai519/skills/open-accio-product-description-generator',
    category: 'Skill',
    license: 'ClawHub',
    summary: 'SEO-optimized product description & listing generator adapted for Amazon, Shopify, TikTok Shop, eBay, and Etsy.',
    mappedSection: 'Trade Tools > Product Copy',
    toolTab: 'description',
  },
  {
    id: 'cbm-calculator',
    name: 'AccioWork/cbm-calculator',
    repoUrl: 'https://github.com/AccioWork/cbm-calculator',
    category: 'Calculator',
    license: 'MIT-0',
    summary: 'Multi-carton cubic meter (CBM), volumetric weight, chargeable weight, and 20GP/40GP/40HQ container fill calculator.',
    mappedSection: 'Trade Tools > CBM',
    toolTab: 'cbm',
  },
  {
    id: 'moq-calculator',
    name: 'AccioWork/moq-calculator',
    repoUrl: 'https://github.com/AccioWork/moq-calculator',
    category: 'Calculator',
    license: 'MIT-0',
    summary: 'Minimum Order Quantity cashflow, holding cost, months of cover, break-even unit, and reorder-risk analyzer.',
    mappedSection: 'Trade Tools > MOQ',
    toolTab: 'moq',
  },
  {
    id: 'china-to-uk-shipping-calculator',
    name: 'AccioWork/china-to-uk-shipping-calculator',
    repoUrl: 'https://github.com/AccioWork/china-to-uk-shipping-calculator',
    category: 'Calculator',
    license: 'MIT-0',
    summary: 'Dedicated China → UK freight estimator comparing Sea LCL/FCL, Rail, Air Freight, and Express Courier rates.',
    mappedSection: 'Trade Tools > China → UK',
    toolTab: 'cn-uk',
  },
  {
    id: 'uk-import-duty-calculator',
    name: 'AccioWork/uk-import-duty-calculator',
    repoUrl: 'https://github.com/AccioWork/uk-import-duty-calculator',
    category: 'Calculator',
    license: 'MIT-0',
    summary: 'UK HMRC Customs Duty + 20% Import VAT + £135 threshold landed cost estimator in GBP.',
    mappedSection: 'Trade Tools > UK Duty',
    toolTab: 'uk-duty',
  },
  {
    id: 'import-duty-calculator',
    name: 'AccioWork/import-duty-calculator',
    repoUrl: 'https://github.com/AccioWork/import-duty-calculator',
    category: 'Calculator',
    license: 'MIT-0',
    summary: 'Multi-country import duty, Section 301, MPF/HMF, VAT/GST, and de minimis threshold calculator (US, UK, EU, PH, CA, AU).',
    mappedSection: 'Trade Tools > Global Duty',
    toolTab: 'global-duty',
  },
  {
    id: 'shipping-cost-estimator',
    name: 'AccioWork/shipping-cost-estimator',
    repoUrl: 'https://github.com/AccioWork/shipping-cost-estimator',
    category: 'Calculator',
    license: 'MIT-0',
    summary: 'Global route freight estimator comparing Sea LCL, Sea FCL, Air, and Express with transit time and $/kg.',
    mappedSection: 'Trade Tools > Shipping',
    toolTab: 'shipping',
  },
  {
    id: 'incoterms-calculator',
    name: 'AccioWork/incoterms-calculator',
    repoUrl: 'https://github.com/AccioWork/incoterms-calculator',
    category: 'Calculator',
    license: 'MIT-0',
    summary: 'Interactive Incoterms 2020 matrix covering all 11 rules (EXW through DDP), risk transfer points, and buyer/seller obligations.',
    mappedSection: 'Trade Tools > Incoterms',
    toolTab: 'incoterms',
  },
  {
    id: 'hs-code-lookup',
    name: 'AccioWork/hs-code-lookup',
    repoUrl: 'https://github.com/AccioWork/hs-code-lookup',
    category: 'Calculator',
    license: 'MIT-0',
    summary: 'Searchable 6-digit HS / 10-digit HTS product classification catalog with US, UK, EU, and PH tariff rates.',
    mappedSection: 'Trade Tools > HS Lookup',
    toolTab: 'hs-code',
  },
  {
    id: 'sourcing-cost-analyzer',
    name: 'AccioWork/sourcing-cost-analyzer',
    repoUrl: 'https://github.com/AccioWork/sourcing-cost-analyzer',
    category: 'Calculator',
    license: 'MIT-0',
    summary: 'True landed-cost waterfall combining FOB, sample amortization, QC inspection, freight, duties, broker, and domestic delivery.',
    mappedSection: 'Trade Tools > Cost Analyzer',
    toolTab: 'cost-analyzer',
  },
  {
    id: 'profit-margin-calculator',
    name: 'AccioWork/profit-margin-calculator',
    repoUrl: 'https://github.com/AccioWork/profit-margin-calculator',
    category: 'Calculator',
    license: 'MIT-0',
    summary: 'Marketplace profit margin, markup, affiliate commission, ad CPA, return rate, break-even ROAS & target price calculator.',
    mappedSection: 'Trade Tools > Margin',
    toolTab: 'margin',
  },
  {
    id: 'acciowork-github-io',
    name: 'AccioWork/acciowork.github.io',
    repoUrl: 'https://github.com/AccioWork/acciowork.github.io',
    category: 'Hub & Docs',
    license: 'MIT-0',
    summary: 'Public tool hub index connecting all AccioWork calculators, docs, and open-source trade utilities.',
    mappedSection: 'Trade Tools > Repos & Skills',
  },
  {
    id: 'acciowork-dot-github',
    name: 'AccioWork/.github',
    repoUrl: 'https://github.com/AccioWork/.github',
    category: 'Hub & Docs',
    license: 'MIT-0',
    summary: 'Organization profile README, community standards, and repository templates for the AccioWork open-source ecosystem.',
    mappedSection: 'docs/architecture.md',
  },
];

export const SKILL_MD_TEMPLATES: Record<string, string> = {
  'free-b2b-sourcing-skill': `---
name: free-b2b-sourcing-skill
description: Free B2B product & supplier sourcing skill pulling structured supplier specs, MOQ, price ranges, and verification checkpoints.
license: MIT-0
---

# Free B2B Sourcing Skill

## Workflow
1. Clarify product spec, target FOB price, destination market, and order MOQ.
2. Benchmark 4–6 supplier profiles across Alibaba.com, 1688, and Global Sources.
3. Extract:
   - Supplier region & manufacturing cluster
   - MOQ & tiered unit price curve
   - Lead time (sample vs mass production)
   - Customization (logo, packaging, private label)
   - Key certifications (CE, FCC, UKCA, FDA, LFGB, ISO)
4. Draft a bilingual EN/CN RFQ negotiation script anchored on sample + test order terms.
5. Output a clean markdown comparison table plus top 5 pre-shipment QC checks.`,

  'accio-import-tariff-hs-code-calculator': `---
name: accio-import-tariff-hs-code-calculator
description: AI-powered HS/HTS code lookup, import duty estimation, Section 301 check, and landed tax calculation.
license: MIT-0
---

# Import Tariff & HS Code Calculator Skill

## Workflow
1. Classify product using 6-digit HS code and 10-digit HTS subheading.
2. Check material composition, construction (knit vs woven), and battery presence.
3. Calculate Customs Value (FOB for US; CIF for UK/EU/PH).
4. Compute Base MFN Duty + Section 301 (if CN->US) + Import VAT/GST + MPF/HMF.
5. Flag de minimis rules ($800 US check, £135 UK, €150 EU IOSS, ₱10,000 PH BOC).`,

  'open-accio-product-description-generator': `---
name: open-accio-product-description-generator
description: Generate SEO-optimized product titles, benefit bullets, and platform-adapted descriptions for Amazon, Shopify, TikTok Shop, eBay, and Etsy.
source: https://clawhub.ai/simoncai519/skills/open-accio-product-description-generator
---

# Open Accio Product Description Generator

## Platform Rules
- **Amazon**: Title ≤ 200 chars, 5 benefit-first ALL-CAPS lead bullets, backend search terms ≤ 249 bytes.
- **Shopify**: Story-led hero hook, scannable specs table, trust/shipping FAQ, SEO meta description ≤ 155 chars.
- **TikTok Shop**: Punchy 3-second hook headline, mobile-first short bullets, objection busters, urgency CTA.
- **eBay / Etsy**: Natural long-tail keyword placement, exact material/dimension transparency, gift/use-case tags.`,

  'accio-shopify-dropshipping': `---
name: accio-shopify-dropshipping
description: End-to-end Shopify store launch workflow from winning product validation to listing, pricing tiers, and go-live QA.
license: MIT-0
---

# Shopify Dropshipping Launch Playbook
1. Validate demand & margin (minimum 3× retail-to-landed multiple for paid ads).
2. Import SKU specs, clean imagery briefs, and size/variant matrix.
3. Draft SEO product page + 3 FAQ objections + shipping policy clarity.
4. Set bundle tiers (1-pack, 2-pack save 12%, 3-pack free shipping).
5. Run mobile checkout, pixel, and cart upsell QA checklist.`,

  'accio-review-intelligence': `---
name: accio-review-intelligence
description: Extract pain points, delight hooks, and product-improvement specs from competitor reviews.
license: MIT-0
---

# Review Intelligence Skill
1. Cluster 1–3 star complaints into top 5 recurring failure modes.
2. Convert each failure mode into a factory QC requirement or material upgrade.
3. Extract exact buyer phrasing from 5-star reviews for ad hooks and UGC scripts.`,
};

export interface TutorialModule {
  id: string;
  step: string;
  title: string;
  duration: string;
  category: 'Quickstart' | 'Sourcing' | 'Trade Tools' | 'Creative & Growth' | 'Automation';
  summary: string;
  checklist: string[];
  actionLabel: string;
  target: 'new-task' | 'sourcing' | 'trade-tools' | 'design' | 'agents' | 'plugins' | 'channels';
  targetTab?: string;
}

export const TUTORIAL_MODULES: TutorialModule[] = [
  {
    id: 'tut-quickstart',
    step: '01',
    title: 'Quickstart: Run Your First Specialist Agent',
    duration: '3 min',
    category: 'Quickstart',
    summary:
      'Switch between specialist agents on New Task, toggle plugins & skills inside the cascading + menu, and save deliverables directly into Task Outputs and your Knowledge Base.',
    checklist: [
      'Select an agent card (UGC Creator Brief Builder, Accio Sourcing Expert, Global Seller Agent, or 1688 Business Assistant).',
      'Click + in the composer to enable Plugins, toggle Skills, or attach reference photos and PDFs/CSV notes.',
      'Use any numbered 01–04 follow-up prompt below a response to chain your next step cleanly.',
    ],
    actionLabel: 'Open New Task',
    target: 'new-task',
  },
  {
    id: 'tut-sourcing',
    step: '02',
    title: 'Free B2B Sourcing & Supplier RFQ Comparison',
    duration: '5 min',
    category: 'Sourcing',
    summary:
      'Use the AccioWork/free-b2b-sourcing-skill workflow to benchmark Alibaba.com, 1688, and Global Sources suppliers, verify certifications, and draft bilingual EN/CN negotiation messages.',
    checklist: [
      'Define target retail market, target unit FOB price, and MOQ comfort level.',
      'Generate a structured 4-supplier profile matrix with MOQ, lead time, and certifications.',
      'Copy the negotiation script or save the sourcing brief to Task Outputs and promote to Knowledge Base.',
    ],
    actionLabel: 'Open Sourcing Studio',
    target: 'sourcing',
  },
  {
    id: 'tut-trade-math',
    step: '03',
    title: 'End-to-End Landed Cost Workflow (CBM → Freight → Duty → Margin)',
    duration: '6 min',
    category: 'Trade Tools',
    summary:
      'Chain all 10 AccioWork open-source trade calculators together before paying a factory deposit so you know exact landed unit cost, import VAT/duties, and net margin.',
    checklist: [
      'Calculate carton CBM & chargeable weight in the CBM Calculator.',
      'Compare China → UK or global Air/Sea/Express quotes in the Shipping Estimator.',
      'Look up your 6-digit HS / 10-digit HTS code, apply duties/VAT, and verify break-even ROAS in Profit Margin.',
    ],
    actionLabel: 'Open Trade Tools',
    target: 'trade-tools',
  },
  {
    id: 'tut-copy',
    step: '04',
    title: 'SEO Product Descriptions & Multilingual UGC Scripts',
    duration: '4 min',
    category: 'Creative & Growth',
    summary:
      'Combine the ClawHub Product Description Generator with Design Expert to ship Amazon/Shopify/TikTok listings plus natural Tagalog or English 9:16 video scripts.',
    checklist: [
      'Enter product features, material specs, audience, and target marketplace platform.',
      'Generate SEO title, 5-bullet benefits, rich description, and backend keywords instantly.',
      'Use Design Expert for 30–45s vertical storyboard hooks and shot lists.',
    ],
    actionLabel: 'Open Product Copy Tool',
    target: 'trade-tools',
    targetTab: 'description',
  },
  {
    id: 'tut-skills',
    step: '05',
    title: 'Install & Inspect Open-Source SKILL.md Playbooks',
    duration: '3 min',
    category: 'Automation',
    summary:
      'Manage all AccioWork/agent-skills playbooks inside Plugins > Skills, inspect raw SKILL.md templates, download them for external agents, or toggle them live in your workspace composer.',
    checklist: [
      'Browse Sourcing, Research & Selection, Creative & Content, and Engineering & Ops skill groups.',
      'Toggle + on any skill to inject its operating rules into every agent conversation.',
      'View or download raw SKILL.md instructions from Trade Tools > Repos & Skills.',
    ],
    actionLabel: 'Browse Repos & Skills',
    target: 'trade-tools',
    targetTab: 'repos',
  },
  {
    id: 'tut-groups-channels',
    step: '06',
    title: 'Multi-Agent Launch Pods & Bot Channels',
    duration: '4 min',
    category: 'Automation',
    summary:
      'Assemble Sourcing, UGC, and Design specialists inside a Group room so each agent builds on teammates’ outputs, then pair Telegram, Discord, DingTalk, or WeChat bots in Channels.',
    checklist: [
      'Switch the sidebar toggle to Group and click + Create group.',
      'Assign 2–3 specialists (e.g., Accio Sourcing Expert + UGC Creator Brief Builder + Design Expert).',
      'Route any configured agent to Telegram, Discord, DingTalk, or custom webhooks in Channels.',
    ],
    actionLabel: 'Open Channels',
    target: 'channels',
  },
];

export interface VideoTutorialItem {
  id: string;
  title: string;
  source: string;
  category: 'Quickstart' | 'Agents & Plugins' | 'Sourcing' | 'Marketing & Store';
  duration: string;
  summary: string;
  watchUrl: string;
  target: TutorialModule['target'];
  targetTab?: string;
}

export const VIDEO_TUTORIAL_LIBRARY: VideoTutorialItem[] = [
  {
    id: 'vid-install',
    title: 'Installation & Quick Start Guide for Beginners',
    source: '@Accio_official',
    category: 'Quickstart',
    duration: '4 min',
    summary: 'Workspace navigation, desktop client setup, and initial agent configuration.',
    watchUrl: 'https://www.youtube.com/@Accio_official/search?query=Installation%20Quick%20Start',
    target: 'new-task',
  },
  {
    id: 'vid-first-task',
    title: 'Your First Task in Accio Work',
    source: '@Accio_official',
    category: 'Quickstart',
    duration: '3 min',
    summary: 'Choose Auto/Fast/Deep thinking modes, attach reference files, and launch your first autonomous task.',
    watchUrl: 'https://www.youtube.com/@Accio_official/search?query=Your%20First%20Task',
    target: 'new-task',
  },
  {
    id: 'vid-agent-team',
    title: 'Build Your 24/7 Agent Team in 60s',
    source: '@Accio_official',
    category: 'Agents & Plugins',
    duration: '1 min',
    summary: 'Create custom specialist agents, assign roles, and assemble multi-agent Group rooms.',
    watchUrl: 'https://www.youtube.com/@Accio_official/search?query=Build%20Your%2024%2F7%20Agent%20Team',
    target: 'agents',
  },
  {
    id: 'vid-plugins',
    title: 'Quick Run-Through of Plugins to Boost Automation',
    source: '@Accio_official',
    category: 'Agents & Plugins',
    duration: '3 min',
    summary: 'Equip agents with Plugins, Skills (/ slash command + local SKILL.md), and workspace Connectors.',
    watchUrl: 'https://www.youtube.com/@Accio_official/search?query=Quick%20Run-Through%20of%20Plugins',
    target: 'plugins',
  },
  {
    id: 'vid-sourcing-toolkit',
    title: 'Meet Accio Sourcing Toolkit: Automate Supplier Discovery',
    source: '@Accio_official',
    category: 'Sourcing',
    duration: '5 min',
    summary: 'Refine product briefs, compare supplier MOQs and quotes, run factory checks, and draft bulk outreach.',
    watchUrl: 'https://www.youtube.com/@Accio_official/search?query=Meet%20Accio%20Sourcing%20Toolkit',
    target: 'sourcing',
  },
  {
    id: 'vid-landed-cost',
    title: 'Landed Cost Walkthrough: CBM, Duty, Incoterms & Margin',
    source: 'FS Marketing Lab',
    category: 'Sourcing',
    duration: '6 min',
    summary: 'Use all 10 trade calculators together before paying deposits so unit margins stay protected.',
    watchUrl: 'https://www.accio.com/work/tutorial',
    target: 'trade-tools',
  },
  {
    id: 'vid-channels-setup',
    title: 'Custom Agents, Connectors & Telegram / Discord Channels',
    source: 'Community Guide (Jon Law)',
    category: 'Agents & Plugins',
    duration: '12 min',
    summary: 'End-to-end walkthrough of connecting specialist agents, skills, and messaging channels.',
    watchUrl: 'https://www.youtube.com/results?search_query=Accio+Work+Tutorial+Jon+Law',
    target: 'channels',
  },
  {
    id: 'vid-marketing-store',
    title: 'Product Descriptions, UGC Scripts & Shopify Store SEO',
    source: 'Community Guide (YTRanker / Charlie Chang)',
    category: 'Marketing & Store',
    duration: '10 min',
    summary: 'Combine SEO listing templates, market research, and vertical 9:16 UGC briefs for faster launches.',
    watchUrl: 'https://www.youtube.com/results?search_query=Accio+Work+Tutorial+Shopify+Super+Agents',
    target: 'trade-tools',
    targetTab: 'description',
  },
];

