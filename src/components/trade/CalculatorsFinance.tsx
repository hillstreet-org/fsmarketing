import { useMemo, useState } from 'react';
import type { HSCodeEntry } from '../../data/tradeData';

const inputCls =
  'w-full h-9 px-3 rounded-lg bg-[#101012] border border-[#2C2C33] text-[13px] text-white font-mono tabular-nums focus:outline-none focus:border-[#00A66C]';
const labelCls = 'block text-[11.5px] text-[#8E8E98] mb-1';
const cardCls = 'rounded-2xl bg-[#151518] border border-[#26262C] p-5';

export function UkImportDutyCalculator({ selectedHs }: { selectedHs?: HSCodeEntry | null }) {
  const [goodsValueGbp, setGoodsValueGbp] = useState(1200);
  const [freightGbp, setFreightGbp] = useState(260);
  const [insuranceGbp, setInsuranceGbp] = useState(25);
  const [dutyRatePct, setDutyRatePct] = useState(selectedHs?.ukDutyPct ?? 12.0);
  const [clearanceFeeGbp, setClearanceFeeGbp] = useState(55);
  const [units, setUnits] = useState(200);

  const calc = useMemo(() => {
    const cifGbp = goodsValueGbp + freightGbp + insuranceGbp;
    const isLowValue = goodsValueGbp <= 135;
    const dutyGbp = isLowValue ? 0 : cifGbp * (dutyRatePct / 100);
    const vatBase = cifGbp + dutyGbp;
    const vatGbp = vatBase * 0.2;
    const totalLanded = cifGbp + dutyGbp + vatGbp + clearanceFeeGbp;
    return {
      cifGbp,
      isLowValue,
      dutyGbp,
      vatGbp,
      totalLanded,
      perUnit: units > 0 ? totalLanded / units : 0,
    };
  }, [goodsValueGbp, freightGbp, insuranceGbp, dutyRatePct, clearanceFeeGbp, units]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className={`${cardCls} lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3.5`}>
        <div className="col-span-2 sm:col-span-3">
          <h2 className="text-[16px] font-semibold text-white">UK HMRC Import Duty & VAT Calculator</h2>
          <p className="text-[12.5px] text-[#8E8E98]">
            {selectedHs
              ? `Using HS ${selectedHs.hs6} (${selectedHs.name}) — editable below.`
              : 'Computes CIF customs value, import duty, £135 threshold rule, and 20% UK VAT.'}
          </p>
        </div>
        <div>
          <label className={labelCls}>Goods Value (£)</label>
          <input type="number" min={0} value={goodsValueGbp} onChange={(e) => setGoodsValueGbp(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Freight to UK (£)</label>
          <input type="number" min={0} value={freightGbp} onChange={(e) => setFreightGbp(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Insurance (£)</label>
          <input type="number" min={0} value={insuranceGbp} onChange={(e) => setInsuranceGbp(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>UK Duty Rate (%)</label>
          <input type="number" min={0} step="0.1" value={dutyRatePct} onChange={(e) => setDutyRatePct(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Clearance / Broker (£)</label>
          <input type="number" min={0} value={clearanceFeeGbp} onChange={(e) => setClearanceFeeGbp(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Total Units</label>
          <input type="number" min={1} value={units} onChange={(e) => setUnits(Number(e.target.value))} className={inputCls} />
        </div>
      </div>

      <div className={`${cardCls} space-y-2.5 text-[13px]`}>
        <h3 className="text-[14px] font-semibold text-white">HMRC Breakdown (GBP)</h3>
        <div className="flex justify-between">
          <span className="text-[#9CA3AF]">CIF Customs Value</span>
          <span className="font-mono tabular-nums text-white">£{calc.cifGbp.toFixed(2)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#9CA3AF]">Customs Duty ({calc.isLowValue ? '£135 exempt' : `${dutyRatePct}%`})</span>
          <span className="font-mono tabular-nums text-white">£{calc.dutyGbp.toFixed(2)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#9CA3AF]">UK Import VAT (20%)</span>
          <span className="font-mono tabular-nums text-white">£{calc.vatGbp.toFixed(2)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#9CA3AF]">Clearance Fee</span>
          <span className="font-mono tabular-nums text-white">£{clearanceFeeGbp.toFixed(2)}</span>
        </div>
        <div className="border-t border-[#26262C] pt-2.5 flex justify-between items-baseline">
          <span className="text-[#E4E4E7] font-medium">Total Landed</span>
          <span className="text-[20px] font-bold font-mono tabular-nums text-[#34D399]">
            £{calc.totalLanded.toFixed(2)}
          </span>
        </div>
        <p className="text-[12px] text-[#8E8E98] tabular-nums">
          Landed unit cost: <strong className="text-white">£{calc.perUnit.toFixed(2)} / unit</strong>
        </p>
      </div>
    </div>
  );
}

export function GlobalImportDutyCalculator({ selectedHs }: { selectedHs?: HSCodeEntry | null }) {
  const [country, setCountry] = useState<'US' | 'UK' | 'EU' | 'PH' | 'CA' | 'AU'>('US');
  const [fobUsd, setFobUsd] = useState(1500);
  const [freightUsd, setFreightUsd] = useState(320);
  const [dutyPct, setDutyPct] = useState(selectedHs ? selectedHs.usDutyPct : 16.5);
  const [extraTariffPct, setExtraTariffPct] = useState(selectedHs ? selectedHs.usSection301Pct : 7.5);
  const [units, setUnits] = useState(250);

  const cfg = {
    US: { taxName: 'Sales Tax (varies)', taxPct: 0, basis: 'FOB', feeLabel: 'MPF + HMF (est.)', deMinimis: '$800 (subject to CN rule changes)' },
    UK: { taxName: 'UK VAT', taxPct: 20, basis: 'CIF', feeLabel: 'Broker Fee', deMinimis: '£135 duty exempt' },
    EU: { taxName: 'EU VAT (avg)', taxPct: 21, basis: 'CIF', feeLabel: 'EORI / Clearance', deMinimis: '€150 IOSS duty threshold' },
    PH: { taxName: 'PH VAT (BOC)', taxPct: 12, basis: 'CIF', feeLabel: 'BOC Brokerage', deMinimis: '₱10,000 (~$175) de minimis' },
    CA: { taxName: 'GST / HST (avg)', taxPct: 13, basis: 'FOB', feeLabel: 'CBSA Fee', deMinimis: 'CAD $20 duty / $40 tax' },
    AU: { taxName: 'Australia GST', taxPct: 10, basis: 'CIF', feeLabel: 'Clearance Fee', deMinimis: 'AUD $1,000 duty exempt' },
  }[country];

  const calc = useMemo(() => {
    const customsBase = cfg.basis === 'CIF' ? fobUsd + freightUsd : fobUsd;
    const baseDuty = customsBase * (dutyPct / 100);
    const extraDuty = country === 'US' ? customsBase * (extraTariffPct / 100) : 0;
    const fees = country === 'US' ? Math.max(32.71, fobUsd * 0.003464) + fobUsd * 0.00125 : 48;
    const taxBase = customsBase + baseDuty + extraDuty;
    const tax = taxBase * (cfg.taxPct / 100);
    const total = fobUsd + freightUsd + baseDuty + extraDuty + fees + tax;
    return { customsBase, baseDuty, extraDuty, fees, tax, total, perUnit: units > 0 ? total / units : 0 };
  }, [country, fobUsd, freightUsd, dutyPct, extraTariffPct, units, cfg.basis, cfg.taxPct]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className={`${cardCls} lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3.5`}>
        <div className="col-span-2 sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold text-white">Global Import Duty & Landed Tax</h2>
            <p className="text-[12px] text-[#8E8E98]">De minimis note: {cfg.deMinimis}</p>
          </div>
          <select
            value={country}
            onChange={(e) => {
              const next = e.target.value as typeof country;
              setCountry(next);
              if (selectedHs) {
                setDutyPct(
                  next === 'US'
                    ? selectedHs.usDutyPct
                    : next === 'UK'
                    ? selectedHs.ukDutyPct
                    : next === 'EU'
                    ? selectedHs.euDutyPct
                    : next === 'PH'
                    ? selectedHs.phDutyPct
                    : 5
                );
              }
            }}
            className="h-9 px-3 rounded-lg bg-[#101012] border border-[#2C2C33] text-[13px] text-white"
          >
            <option value="US">United States (US)</option>
            <option value="UK">United Kingdom (UK)</option>
            <option value="EU">European Union (EU)</option>
            <option value="PH">Philippines (PH)</option>
            <option value="CA">Canada (CA)</option>
            <option value="AU">Australia (AU)</option>
          </select>
        </div>

        <div>
          <label className={labelCls}>Goods Value / FOB ($)</label>
          <input type="number" min={0} value={fobUsd} onChange={(e) => setFobUsd(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Freight + Insurance ($)</label>
          <input type="number" min={0} value={freightUsd} onChange={(e) => setFreightUsd(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Base Duty (%)</label>
          <input type="number" min={0} step="0.1" value={dutyPct} onChange={(e) => setDutyPct(Number(e.target.value))} className={inputCls} />
        </div>
        {country === 'US' && (
          <div>
            <label className={labelCls}>CN Section 301 (%)</label>
            <input type="number" min={0} step="0.5" value={extraTariffPct} onChange={(e) => setExtraTariffPct(Number(e.target.value))} className={inputCls} />
          </div>
        )}
        <div>
          <label className={labelCls}>Units</label>
          <input type="number" min={1} value={units} onChange={(e) => setUnits(Number(e.target.value))} className={inputCls} />
        </div>
      </div>

      <div className={`${cardCls} space-y-2.5 text-[13px]`}>
        <h3 className="text-[14px] font-semibold text-white">{country} Landed Summary</h3>
        <div className="flex justify-between">
          <span className="text-[#9CA3AF]">Customs Basis ({cfg.basis})</span>
          <span className="font-mono tabular-nums text-white">${calc.customsBase.toFixed(2)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#9CA3AF]">Base Duty ({dutyPct}%)</span>
          <span className="font-mono tabular-nums text-white">${calc.baseDuty.toFixed(2)}</span>
        </div>
        {country === 'US' && (
          <div className="flex justify-between">
            <span className="text-[#9CA3AF]">Section 301 ({extraTariffPct}%)</span>
            <span className="font-mono tabular-nums text-white">${calc.extraDuty.toFixed(2)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-[#9CA3AF]">{cfg.taxName}</span>
          <span className="font-mono tabular-nums text-white">${calc.tax.toFixed(2)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#9CA3AF]">{cfg.feeLabel}</span>
          <span className="font-mono tabular-nums text-white">${calc.fees.toFixed(2)}</span>
        </div>
        <div className="border-t border-[#26262C] pt-2.5 flex justify-between items-baseline">
          <span className="text-white font-medium">Total Landed</span>
          <span className="text-[20px] font-bold font-mono tabular-nums text-[#34D399]">
            ${calc.total.toFixed(2)}
          </span>
        </div>
        <p className="text-[12px] text-[#8E8E98] tabular-nums">
          All-in unit cost: <strong className="text-white">${calc.perUnit.toFixed(2)} / unit</strong>
        </p>
      </div>
    </div>
  );
}

export function SourcingCostAnalyzer() {
  const [units, setUnits] = useState(500);
  const [fobUnit, setFobUnit] = useState(3.2);
  const [sampleCost, setSampleCost] = useState(65);
  const [qcInspection, setQcInspection] = useState(199);
  const [packagingUnit, setPackagingUnit] = useState(0.35);
  const [inlandFreight, setInlandFreight] = useState(110);
  const [mainFreight, setMainFreight] = useState(540);
  const [dutyTaxTotal, setDutyTaxTotal] = useState(340);
  const [lastMileFee, setLastMileFee] = useState(125);

  const res = useMemo(() => {
    const product = units * fobUnit;
    const packaging = units * packagingUnit;
    const logistics = inlandFreight + mainFreight + lastMileFee;
    const compliance = sampleCost + qcInspection + dutyTaxTotal;
    const grandTotal = product + packaging + logistics + compliance;
    const perUnit = units > 0 ? grandTotal / units : 0;
    const pct = (v: number) => (grandTotal > 0 ? (v / grandTotal) * 100 : 0);
    return {
      product,
      packaging,
      logistics,
      compliance,
      grandTotal,
      perUnit,
      upliftPct: fobUnit > 0 ? ((perUnit - fobUnit) / fobUnit) * 100 : 0,
      shares: [
        { label: 'Factory FOB', val: product, pct: pct(product), color: '#10B981' },
        { label: 'Packaging', val: packaging, pct: pct(packaging), color: '#38BDF8' },
        { label: 'Freight & Last Mile', val: logistics, pct: pct(logistics), color: '#A855F7' },
        { label: 'QC / Samples / Duty', val: compliance, pct: pct(compliance), color: '#F59E0B' },
      ],
    };
  }, [units, fobUnit, sampleCost, qcInspection, packagingUnit, inlandFreight, mainFreight, dutyTaxTotal, lastMileFee]);

  return (
    <div className="space-y-4">
      <div className={`${cardCls} grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3`}>
        <div><label className={labelCls}>Order Qty</label><input type="number" min={1} value={units} onChange={(e) => setUnits(Number(e.target.value))} className={inputCls} /></div>
        <div><label className={labelCls}>FOB / Unit ($)</label><input type="number" min={0} step="0.01" value={fobUnit} onChange={(e) => setFobUnit(Number(e.target.value))} className={inputCls} /></div>
        <div><label className={labelCls}>Custom Pkg / Unit ($)</label><input type="number" min={0} step="0.01" value={packagingUnit} onChange={(e) => setPackagingUnit(Number(e.target.value))} className={inputCls} /></div>
        <div><label className={labelCls}>Sample Cost ($)</label><input type="number" min={0} value={sampleCost} onChange={(e) => setSampleCost(Number(e.target.value))} className={inputCls} /></div>
        <div><label className={labelCls}>QC Inspection ($)</label><input type="number" min={0} value={qcInspection} onChange={(e) => setQcInspection(Number(e.target.value))} className={inputCls} /></div>
        <div><label className={labelCls}>Inland China ($)</label><input type="number" min={0} value={inlandFreight} onChange={(e) => setInlandFreight(Number(e.target.value))} className={inputCls} /></div>
        <div><label className={labelCls}>Main Freight ($)</label><input type="number" min={0} value={mainFreight} onChange={(e) => setMainFreight(Number(e.target.value))} className={inputCls} /></div>
        <div><label className={labelCls}>Duties & Taxes ($)</label><input type="number" min={0} value={dutyTaxTotal} onChange={(e) => setDutyTaxTotal(Number(e.target.value))} className={inputCls} /></div>
        <div><label className={labelCls}>Domestic Delivery ($)</label><input type="number" min={0} value={lastMileFee} onChange={(e) => setLastMileFee(Number(e.target.value))} className={inputCls} /></div>
      </div>

      <div className={cardCls}>
        <div className="flex flex-wrap items-baseline justify-between gap-4 mb-4">
          <div>
            <p className="text-[12px] text-[#8E8E98]">True Landed Unit Cost</p>
            <p className="text-[28px] font-bold font-mono tabular-nums text-[#34D399]">
              ${res.perUnit.toFixed(2)} <span className="text-[13px] font-normal text-[#9CA3AF]">(+{res.upliftPct.toFixed(1)}% over FOB)</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-[12px] text-[#8E8E98]">Total Batch Spend</p>
            <p className="text-[20px] font-semibold font-mono tabular-nums text-white">${res.grandTotal.toFixed(2)}</p>
          </div>
        </div>

        <div className="h-3.5 rounded-full overflow-hidden flex gap-0.5 mb-4 bg-[#101012]">
          {res.shares.map((s) => (
            <div key={s.label} style={{ width: `${s.pct}%`, backgroundColor: s.color }} title={`${s.label}: ${s.pct.toFixed(1)}%`} />
          ))}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[12.5px]">
          {res.shares.map((s) => (
            <div key={s.label} className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[#9CA3AF]">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: s.color }} />
                <span>{s.label}</span>
              </div>
              <p className="font-mono tabular-nums text-white font-semibold">
                ${s.val.toFixed(0)} <span className="text-[#71717A] font-normal">({s.pct.toFixed(1)}%)</span>
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ProfitMarginCalculator() {
  const [channel, setChannel] = useState('TikTok Shop');
  const [sellPrice, setSellPrice] = useState(24.99);
  const [landedCost, setLandedCost] = useState(5.85);
  const [platformFeePct, setPlatformFeePct] = useState(8);
  const [fulfillmentFee, setFulfillmentFee] = useState(3.2);
  const [affiliatePct, setAffiliatePct] = useState(12);
  const [adCostPerOrder, setAdCostPerOrder] = useState(2.5);
  const [returnRatePct, setReturnRatePct] = useState(4);

  const applyPreset = (name: string) => {
    setChannel(name);
    if (name === 'TikTok Shop') { setPlatformFeePct(8); setAffiliatePct(12); setFulfillmentFee(3.2); setAdCostPerOrder(2.5); }
    else if (name === 'Amazon FBA') { setPlatformFeePct(15); setAffiliatePct(0); setFulfillmentFee(4.8); setAdCostPerOrder(4.2); }
    else if (name === 'Shopify DTC') { setPlatformFeePct(2.9); setAffiliatePct(0); setFulfillmentFee(4.1); setAdCostPerOrder(6.0); }
    else if (name === 'eBay') { setPlatformFeePct(13.25); setAffiliatePct(0); setFulfillmentFee(4.2); setAdCostPerOrder(1.5); }
  };

  const m = useMemo(() => {
    const platformFee = sellPrice * (platformFeePct / 100);
    const affiliateFee = sellPrice * (affiliatePct / 100);
    const returnReserve = sellPrice * (returnRatePct / 100);
    const totalCost = landedCost + platformFee + fulfillmentFee + affiliateFee + adCostPerOrder + returnReserve;
    const netProfit = sellPrice - totalCost;
    const netMarginPct = sellPrice > 0 ? (netProfit / sellPrice) * 100 : 0;
    const markupPct = landedCost > 0 ? ((sellPrice - landedCost) / landedCost) * 100 : 0;
    const fixedVarBeforeAd = landedCost + fulfillmentFee + sellPrice * ((platformFeePct + affiliatePct + returnRatePct) / 100);
    const contribBeforeAd = sellPrice - fixedVarBeforeAd;
    const breakEvenRoas = contribBeforeAd > 0 ? sellPrice / contribBeforeAd : 0;
    const breakEvenPrice =
      1 - (platformFeePct + affiliatePct + returnRatePct) / 100 > 0
        ? (landedCost + fulfillmentFee + adCostPerOrder) / (1 - (platformFeePct + affiliatePct + returnRatePct) / 100)
        : 0;
    return { platformFee, affiliateFee, returnReserve, totalCost, netProfit, netMarginPct, markupPct, breakEvenRoas, breakEvenPrice };
  }, [sellPrice, landedCost, platformFeePct, fulfillmentFee, affiliatePct, adCostPerOrder, returnRatePct]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {['TikTok Shop', 'Amazon FBA', 'Shopify DTC', 'eBay'].map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => applyPreset(p)}
            className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors ${
              channel === p ? 'bg-[#00A66C] text-white' : 'bg-[#18181C] border border-[#2C2C34] text-[#B4B4BE] hover:text-white'
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className={`${cardCls} lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3.5`}>
          <div><label className={labelCls}>Selling Price ($)</label><input type="number" min={0} step="0.01" value={sellPrice} onChange={(e) => setSellPrice(Number(e.target.value))} className={inputCls} /></div>
          <div><label className={labelCls}>Landed Cost ($)</label><input type="number" min={0} step="0.01" value={landedCost} onChange={(e) => setLandedCost(Number(e.target.value))} className={inputCls} /></div>
          <div><label className={labelCls}>Platform Fee (%)</label><input type="number" min={0} step="0.1" value={platformFeePct} onChange={(e) => setPlatformFeePct(Number(e.target.value))} className={inputCls} /></div>
          <div><label className={labelCls}>Fulfillment / Ship ($)</label><input type="number" min={0} step="0.01" value={fulfillmentFee} onChange={(e) => setFulfillmentFee(Number(e.target.value))} className={inputCls} /></div>
          <div><label className={labelCls}>Affiliate Comm. (%)</label><input type="number" min={0} step="0.5" value={affiliatePct} onChange={(e) => setAffiliatePct(Number(e.target.value))} className={inputCls} /></div>
          <div><label className={labelCls}>Ad CPA / Order ($)</label><input type="number" min={0} step="0.1" value={adCostPerOrder} onChange={(e) => setAdCostPerOrder(Number(e.target.value))} className={inputCls} /></div>
          <div><label className={labelCls}>Return Reserve (%)</label><input type="number" min={0} step="0.5" value={returnRatePct} onChange={(e) => setReturnRatePct(Number(e.target.value))} className={inputCls} /></div>
        </div>

        <div className={`${cardCls} space-y-2.5 text-[13px]`}>
          <h3 className="text-[14px] font-semibold text-white">{channel} Unit Economics</h3>
          <div className="flex justify-between">
            <span className="text-[#9CA3AF]">Net Profit / Unit</span>
            <span className={`font-mono tabular-nums font-bold text-[18px] ${m.netProfit >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
              ${m.netProfit.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CA3AF]">Net Margin</span>
            <span className="font-mono tabular-nums text-white">{m.netMarginPct.toFixed(1)}%</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CA3AF]">Markup over Landed</span>
            <span className="font-mono tabular-nums text-white">{m.markupPct.toFixed(0)}%</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CA3AF]">Break-Even Price</span>
            <span className="font-mono tabular-nums text-white">${m.breakEvenPrice.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CA3AF]">Break-Even ROAS</span>
            <span className="font-mono tabular-nums text-[#34D399]">{m.breakEvenRoas > 0 ? `${m.breakEvenRoas.toFixed(2)}×` : '—'}</span>
          </div>
          <div className="border-t border-[#26262C] pt-2 text-[11.5px] text-[#71717A] tabular-nums">
            Fees: ${m.platformFee.toFixed(2)} platform · ${m.affiliateFee.toFixed(2)} aff · ${m.returnReserve.toFixed(2)} returns
          </div>
        </div>
      </div>
    </div>
  );
}
