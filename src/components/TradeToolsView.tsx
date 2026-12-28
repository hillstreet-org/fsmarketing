import { useState } from 'react';
import { Calculator } from 'lucide-react';
import type { HSCodeEntry } from '../data/tradeData';
import {
  CbmCalculator,
  ChinaToUkShippingCalculator,
  GlobalShippingEstimator,
  MoqCalculator,
} from './trade/CalculatorsLogistics';
import {
  GlobalImportDutyCalculator,
  ProfitMarginCalculator,
  SourcingCostAnalyzer,
  UkImportDutyCalculator,
} from './trade/CalculatorsFinance';
import {
  HsCodeLookup,
  IncotermsCalculator,
  ProductDescriptionTool,
  ReposAndSkillsHub,
} from './trade/ReferenceAndCopyTools';

export type TradeToolTab =
  | 'cbm'
  | 'moq'
  | 'cn-uk'
  | 'uk-duty'
  | 'global-duty'
  | 'shipping'
  | 'incoterms'
  | 'hs-code'
  | 'cost-analyzer'
  | 'margin'
  | 'description'
  | 'repos';

const TABS: Array<{ id: TradeToolTab; label: string }> = [
  { id: 'cbm', label: 'CBM' },
  { id: 'moq', label: 'MOQ' },
  { id: 'cn-uk', label: 'China → UK' },
  { id: 'uk-duty', label: 'UK Duty' },
  { id: 'global-duty', label: 'Global Duty' },
  { id: 'shipping', label: 'Shipping' },
  { id: 'incoterms', label: 'Incoterms 2020' },
  { id: 'hs-code', label: 'HS Lookup' },
  { id: 'cost-analyzer', label: 'Cost Analyzer' },
  { id: 'margin', label: 'Profit Margin' },
  { id: 'description', label: 'Product Copy' },
  { id: 'repos', label: 'Repos & Skills' },
];

export function TradeToolsView({
  initialTab = 'cbm',
  onSaveToOutputs,
}: {
  initialTab?: TradeToolTab;
  onSaveToOutputs: (title: string, content: string, agentName?: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<TradeToolTab>(initialTab);
  const [selectedHs, setSelectedHs] = useState<HSCodeEntry | null>(null);

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#0E0E0F] px-6 lg:px-8 py-6">
      <div className="max-w-[1180px] mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <Calculator className="w-5 h-5 text-[#34D399]" />
              <h1 className="text-[26px] font-bold tracking-tight text-white">
                AccioWork Trade Toolkit
              </h1>
            </div>
            <p className="text-[13.5px] text-[#8E8E98] mt-1">
              All 10 open-source calculators, ClawHub Product Description Generator, HS/HTS Lookup, and SKILL.md playbooks installed ready to run.
            </p>
          </div>
          <span className="text-[12px] text-[#34D399] font-medium tabular-nums shrink-0">
            15 / 15 Modules Ready
          </span>
        </div>

        {/* Single-line scrollable tool tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-[#222227]">
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#172821] border border-[#245340] text-[#34D399]'
                    : 'text-[#9CA3AF] hover:text-white border border-transparent hover:bg-[#19191E]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Active Tool Panel */}
        <div className="pt-1 pb-8">
          {activeTab === 'cbm' && <CbmCalculator />}
          {activeTab === 'moq' && <MoqCalculator />}
          {activeTab === 'cn-uk' && <ChinaToUkShippingCalculator />}
          {activeTab === 'uk-duty' && <UkImportDutyCalculator key={selectedHs?.hts10 || 'uk'} selectedHs={selectedHs} />}
          {activeTab === 'global-duty' && <GlobalImportDutyCalculator key={selectedHs?.hts10 || 'gl'} selectedHs={selectedHs} />}
          {activeTab === 'shipping' && <GlobalShippingEstimator />}
          {activeTab === 'incoterms' && <IncotermsCalculator />}
          {activeTab === 'hs-code' && (
            <HsCodeLookup
              onSelectForDuty={(entry, target) => {
                setSelectedHs(entry);
                setActiveTab(target);
              }}
            />
          )}
          {activeTab === 'cost-analyzer' && <SourcingCostAnalyzer />}
          {activeTab === 'margin' && <ProfitMarginCalculator />}
          {activeTab === 'description' && <ProductDescriptionTool onSaveToOutputs={onSaveToOutputs} />}
          {activeTab === 'repos' && (
            <ReposAndSkillsHub onJumpToTab={(tab) => setActiveTab(tab as TradeToolTab)} />
          )}
        </div>
      </div>
    </div>
  );
}
