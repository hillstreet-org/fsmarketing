import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';

const inputCls =
  'w-full h-9 px-3 rounded-lg bg-[#101012] border border-[#2C2C33] text-[13px] text-white font-mono tabular-nums focus:outline-none focus:border-[#00A66C]';
const labelCls = 'block text-[11.5px] text-[#8E8E98] mb-1';
const cardCls = 'rounded-2xl bg-[#151518] border border-[#26262C] p-5';

interface CartonRow {
  id: string;
  label: string;
  length: number;
  width: number;
  height: number;
  weightKg: number;
  qty: number;
}

export function CbmCalculator() {
  const [unit, setUnit] = useState<'cm' | 'in' | 'm'>('cm');
  const [rows, setRows] = useState<CartonRow[]>([
    { id: 'r1', label: 'Joggers Master Carton', length: 60, width: 40, height: 42, weightKg: 14.5, qty: 20 },
  ]);

  const toMeters = (val: number) => {
    if (unit === 'cm') return val / 100;
    if (unit === 'in') return val * 0.0254;
    return val;
  };

  const totals = useMemo(() => {
    let totalCbm = 0;
    let totalWeightKg = 0;
    let totalCartons = 0;
    for (const r of rows) {
      const m3 = toMeters(r.length) * toMeters(r.width) * toMeters(r.height);
      totalCbm += m3 * Math.max(0, r.qty);
      totalWeightKg += r.weightKg * Math.max(0, r.qty);
      totalCartons += Math.max(0, r.qty);
    }
    const airVolKg = totalCbm * 167; // IATA 1:167 (cm / 6000)
    const expressVolKg = totalCbm * 200; // DHL/UPS 1:200 (cm / 5000)
    const seaRevTon = Math.max(totalCbm, totalWeightKg / 1000);
    return {
      totalCbm,
      totalWeightKg,
      totalCartons,
      airChargeKg: Math.max(totalWeightKg, airVolKg),
      airVolKg,
      expressChargeKg: Math.max(totalWeightKg, expressVolKg),
      expressVolKg,
      seaRevTon,
      fill20gp: Math.min(100, (totalCbm / 28) * 100),
      fill40gp: Math.min(100, (totalCbm / 58) * 100),
      fill40hq: Math.min(100, (totalCbm / 68) * 100),
    };
  }, [rows, unit]);

  const updateRow = (id: string, patch: Partial<CartonRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  return (
    <div className="space-y-5">
      <div className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-[16px] font-semibold text-white">CBM & Volumetric Weight Calculator</h2>
            <p className="text-[12.5px] text-[#8E8E98]">
              Calculate multi-carton cubic meters, chargeable weights, and container fill ratios.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex bg-[#101012] border border-[#2C2C33] rounded-lg p-0.5">
              {(['cm', 'in', 'm'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnit(u)}
                  className={`px-2.5 py-1 text-[12px] font-medium rounded-md ${
                    unit === u ? 'bg-[#292931] text-white' : 'text-[#8E8E98] hover:text-white'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                setRows((prev) => [
                  ...prev,
                  {
                    id: `r-${Date.now()}`,
                    label: `Carton ${prev.length + 1}`,
                    length: 50,
                    width: 40,
                    height: 30,
                    weightKg: 10,
                    qty: 10,
                  },
                ])
              }
              className="h-8 px-3 rounded-lg bg-[#00A66C] hover:bg-[#059669] text-white text-[12px] font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add carton
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {rows.map((r) => (
            <div
              key={r.id}
              className="grid grid-cols-2 sm:grid-cols-7 gap-2.5 items-end pb-2.5 border-b border-[#222227] last:border-0"
            >
              <div className="col-span-2 sm:col-span-1">
                <label className={labelCls}>Item</label>
                <input
                  value={r.label}
                  onChange={(e) => updateRow(r.id, { label: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#101012] border border-[#2C2C33] text-[12.5px] text-white focus:outline-none focus:border-[#00A66C]"
                />
              </div>
              <div>
                <label className={labelCls}>L ({unit})</label>
                <input type="number" min={0} step="any" value={r.length} onChange={(e) => updateRow(r.id, { length: Number(e.target.value) })} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>W ({unit})</label>
                <input type="number" min={0} step="any" value={r.width} onChange={(e) => updateRow(r.id, { width: Number(e.target.value) })} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>H ({unit})</label>
                <input type="number" min={0} step="any" value={r.height} onChange={(e) => updateRow(r.id, { height: Number(e.target.value) })} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Wt/ctn (kg)</label>
                <input type="number" min={0} step="any" value={r.weightKg} onChange={(e) => updateRow(r.id, { weightKg: Number(e.target.value) })} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Qty</label>
                <input type="number" min={1} value={r.qty} onChange={(e) => updateRow(r.id, { qty: Number(e.target.value) })} className={inputCls} />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={rows.length === 1}
                  onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}
                  className="h-9 w-9 rounded-lg border border-[#2C2C33] flex items-center justify-center text-[#71717A] hover:text-[#F87171] disabled:opacity-30"
                  aria-label="Remove carton"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className={cardCls}>
          <p className="text-[12px] text-[#8E8E98]">Total Volume</p>
          <p className="text-[22px] font-bold text-[#34D399] font-mono tabular-nums mt-1">
            {totals.totalCbm.toFixed(3)} m³
          </p>
          <p className="text-[11.5px] text-[#71717A] mt-0.5 tabular-nums">
            {(totals.totalCbm * 35.3147).toFixed(1)} ft³ · {totals.totalCartons} cartons
          </p>
        </div>
        <div className={cardCls}>
          <p className="text-[12px] text-[#8E8E98]">Actual Weight</p>
          <p className="text-[22px] font-bold text-white font-mono tabular-nums mt-1">
            {totals.totalWeightKg.toFixed(1)} kg
          </p>
          <p className="text-[11.5px] text-[#71717A] mt-0.5 tabular-nums">
            {(totals.totalWeightKg * 2.20462).toFixed(1)} lb
          </p>
        </div>
        <div className={cardCls}>
          <p className="text-[12px] text-[#8E8E98]">Air Chargeable (1:167)</p>
          <p className="text-[22px] font-bold text-white font-mono tabular-nums mt-1">
            {totals.airChargeKg.toFixed(1)} kg
          </p>
          <p className="text-[11.5px] text-[#71717A] mt-0.5 tabular-nums">
            Volumetric: {totals.airVolKg.toFixed(1)} kg
          </p>
        </div>
        <div className={cardCls}>
          <p className="text-[12px] text-[#8E8E98]">Express Chargeable (1:200)</p>
          <p className="text-[22px] font-bold text-white font-mono tabular-nums mt-1">
            {totals.expressChargeKg.toFixed(1)} kg
          </p>
          <p className="text-[11.5px] text-[#71717A] mt-0.5 tabular-nums">
            Sea LCL W/M: {totals.seaRevTon.toFixed(2)} RT
          </p>
        </div>
      </div>

      <div className={cardCls}>
        <h3 className="text-[14px] font-semibold text-white mb-3">Container Fill Estimate</h3>
        <div className="space-y-3">
          {[
            { name: '20GP Container (~28 m³ usable)', pct: totals.fill20gp },
            { name: '40GP Container (~58 m³ usable)', pct: totals.fill40gp },
            { name: '40HQ Container (~68 m³ usable)', pct: totals.fill40hq },
          ].map((c) => (
            <div key={c.name}>
              <div className="flex justify-between text-[12.5px] mb-1">
                <span className="text-[#D4D4D8]">{c.name}</span>
                <span className="font-mono tabular-nums text-[#34D399]">{c.pct.toFixed(1)}%</span>
              </div>
              <div className="h-2 rounded-full bg-[#242429] overflow-hidden">
                <div className="h-full bg-[#00A66C] rounded-full transition-all" style={{ width: `${c.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function MoqCalculator() {
  const [supplierMoq, setSupplierMoq] = useState(300);
  const [unitCost, setUnitCost] = useState(3.4);
  const [sellingPrice, setSellingPrice] = useState(14.99);
  const [monthlySales, setMonthlySales] = useState(85);
  const [holdingCostPct, setHoldingCostPct] = useState(20);
  const [freightTotal, setFreightTotal] = useState(380);
  const [fixedSetup, setFixedSetup] = useState(120);

  const metrics = useMemo(() => {
    const productSpend = supplierMoq * unitCost;
    const totalCommitment = productSpend + freightTotal + fixedSetup;
    const landedPerUnit = supplierMoq > 0 ? totalCommitment / supplierMoq : 0;
    const monthsCover = monthlySales > 0 ? supplierMoq / monthlySales : 0;
    const annualHolding = productSpend * (holdingCostPct / 100);
    const estHoldingForBatch = annualHolding * (monthsCover / 12);
    const breakEvenUnits = sellingPrice > unitCost ? Math.ceil(totalCommitment / sellingPrice) : supplierMoq;
    const totalRevenue = supplierMoq * sellingPrice;
    const grossProfit = totalRevenue - totalCommitment - estHoldingForBatch;
    const roi = totalCommitment > 0 ? (grossProfit / totalCommitment) * 100 : 0;
    return {
      totalCommitment,
      landedPerUnit,
      monthsCover,
      estHoldingForBatch,
      breakEvenUnits,
      grossProfit,
      roi,
      risk: monthsCover > 6 ? 'High inventory lockup' : monthsCover > 3 ? 'Moderate cover' : 'Healthy velocity',
    };
  }, [supplierMoq, unitCost, sellingPrice, monthlySales, holdingCostPct, freightTotal, fixedSetup]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className={`${cardCls} lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3.5`}>
        <div className="col-span-2 sm:col-span-3">
          <h2 className="text-[16px] font-semibold text-white">MOQ & Cashflow Analyzer</h2>
          <p className="text-[12.5px] text-[#8E8E98]">
            Evaluate whether a factory Minimum Order Quantity fits your cashflow and sales velocity.
          </p>
        </div>
        <div>
          <label className={labelCls}>Supplier MOQ (units)</label>
          <input type="number" min={1} value={supplierMoq} onChange={(e) => setSupplierMoq(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Unit FOB Cost ($)</label>
          <input type="number" min={0} step="0.01" value={unitCost} onChange={(e) => setUnitCost(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Target Retail Price ($)</label>
          <input type="number" min={0} step="0.01" value={sellingPrice} onChange={(e) => setSellingPrice(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Expected Monthly Sales</label>
          <input type="number" min={1} value={monthlySales} onChange={(e) => setMonthlySales(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Batch Freight + Duty ($)</label>
          <input type="number" min={0} value={freightTotal} onChange={(e) => setFreightTotal(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Setup / Mold / Sample ($)</label>
          <input type="number" min={0} value={fixedSetup} onChange={(e) => setFixedSetup(Number(e.target.value))} className={inputCls} />
        </div>
        <div className="col-span-2 sm:col-span-3">
          <label className={labelCls}>Annual Holding Cost (% of inventory value)</label>
          <input type="number" min={0} max={100} value={holdingCostPct} onChange={(e) => setHoldingCostPct(Number(e.target.value))} className={inputCls} />
        </div>
      </div>

      <div className={`${cardCls} space-y-3`}>
        <h3 className="text-[14px] font-semibold text-white">Batch Financial Summary</h3>
        <div className="space-y-2.5 text-[13px]">
          <div className="flex justify-between">
            <span className="text-[#9CA3AF]">Upfront Capital</span>
            <span className="font-mono tabular-nums text-white font-semibold">${metrics.totalCommitment.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CA3AF]">All-In Unit Cost</span>
            <span className="font-mono tabular-nums text-white">${metrics.landedPerUnit.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CA3AF]">Inventory Cover</span>
            <span className="font-mono tabular-nums text-[#34D399]">{metrics.monthsCover.toFixed(1)} mo</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CA3AF]">Est. Holding Cost</span>
            <span className="font-mono tabular-nums text-white">${metrics.estHoldingForBatch.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CA3AF]">Break-Even Units</span>
            <span className="font-mono tabular-nums text-white">{metrics.breakEvenUnits} pcs</span>
          </div>
          <div className="border-t border-[#26262C] pt-2.5 flex justify-between">
            <span className="text-[#9CA3AF]">Projected Batch Profit</span>
            <span className={`font-mono tabular-nums font-bold ${metrics.grossProfit >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
              ${metrics.grossProfit.toFixed(0)} ({metrics.roi.toFixed(0)}% ROI)
            </span>
          </div>
          <p className="text-[12px] text-[#A1A1AA] pt-1">
            Assessment: <strong className="text-white">{metrics.risk}</strong>
          </p>
        </div>
      </div>
    </div>
  );
}

export function ChinaToUkShippingCalculator() {
  const [originPort, setOriginPort] = useState('Shenzhen / Yantian');
  const [destHub, setDestHub] = useState('Felixstowe / London');
  const [weightKg, setWeightKg] = useState(180);
  const [cbm, setCbm] = useState(1.2);
  const [battery, setBattery] = useState(false);

  const estimates = useMemo(() => {
    const seaBillable = Math.max(cbm, weightKg / 1000, 1);
    const railBillable = Math.max(cbm, weightKg / 1000, 1);
    const airChargeKg = Math.max(weightKg, cbm * 167);
    const expChargeKg = Math.max(weightKg, cbm * 200);
    const dgSurcharge = battery ? 65 : 0;

    return [
      {
        mode: 'Sea Freight LCL',
        transit: '32–42 days',
        billable: `${seaBillable.toFixed(2)} CBM`,
        costGbp: seaBillable * 135 + 145 + dgSurcharge,
        bestFor: 'Best cost for bulky cargo > 1.5 CBM',
      },
      {
        mode: 'Sea Freight FCL (20GP)',
        transit: '28–38 days',
        billable: '1 Container',
        costGbp: 2150 + 380 + dgSurcharge,
        bestFor: 'Best unit rate above 14–16 CBM',
      },
      {
        mode: 'China → UK Rail',
        transit: '22–28 days',
        billable: `${railBillable.toFixed(2)} CBM`,
        costGbp: railBillable * 265 + 130 + dgSurcharge,
        bestFor: 'Balance of speed & cost',
      },
      {
        mode: 'Air Freight (DDP Est.)',
        transit: '7–12 days',
        billable: `${airChargeKg.toFixed(0)} kg`,
        costGbp: airChargeKg * 4.4 + 95 + dgSurcharge,
        bestFor: 'Restocks & seasonal urgency',
      },
      {
        mode: 'Express Courier (DHL/UPS)',
        transit: '3–6 days',
        billable: `${expChargeKg.toFixed(0)} kg`,
        costGbp: expChargeKg * 6.9 + dgSurcharge,
        bestFor: 'Samples & urgent lightweight parcels',
      },
    ];
  }, [weightKg, cbm, battery]);

  return (
    <div className="space-y-4">
      <div className={`${cardCls} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-end`}>
        <div>
          <label className={labelCls}>Origin Port (China)</label>
          <select value={originPort} onChange={(e) => setOriginPort(e.target.value)} className={inputCls}>
            <option>Shenzhen / Yantian</option>
            <option>Ningbo-Zhoushan</option>
            <option>Shanghai</option>
            <option>Guangzhou / Nansha</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Destination (UK)</label>
          <select value={destHub} onChange={(e) => setDestHub(e.target.value)} className={inputCls}>
            <option>Felixstowe / London</option>
            <option>Southampton</option>
            <option>London Heathrow (LHR)</option>
            <option>Manchester / Midlands</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Gross Weight (kg)</label>
          <input type="number" min={1} value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Volume (CBM)</label>
          <input type="number" min={0.01} step="0.1" value={cbm} onChange={(e) => setCbm(Number(e.target.value))} className={inputCls} />
        </div>
        <label className="flex items-center gap-2 h-9 px-3 rounded-lg bg-[#101012] border border-[#2C2C33] text-[12.5px] text-[#E4E4E7] cursor-pointer">
          <input type="checkbox" checked={battery} onChange={(e) => setBattery(e.target.checked)} className="accent-[#00A66C]" />
          <span>Lithium battery</span>
        </label>
      </div>

      <div className={`${cardCls} overflow-x-auto`}>
        <p className="text-[12px] text-[#8E8E98] mb-3">
          Estimated indicative rates for <strong className="text-white">{originPort}</strong> → <strong className="text-white">{destHub}</strong> (GBP, excluding UK import duty & VAT).
        </p>
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-[#282830] text-[#8E8E98]">
              <th className="py-2.5 px-3 font-medium">Mode</th>
              <th className="py-2.5 px-3 font-medium">Transit</th>
              <th className="py-2.5 px-3 font-medium">Billable</th>
              <th className="py-2.5 px-3 font-medium text-right">Est. Cost (GBP)</th>
              <th className="py-2.5 px-3 font-medium text-right">Per kg</th>
              <th className="py-2.5 px-3 font-medium">Recommendation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#202026]">
            {estimates.map((row) => (
              <tr key={row.mode} className="hover:bg-[#19191F]">
                <td className="py-3 px-3 font-medium text-white">{row.mode}</td>
                <td className="py-3 px-3 text-[#B4B4BE] tabular-nums">{row.transit}</td>
                <td className="py-3 px-3 font-mono tabular-nums text-[#9CA3AF]">{row.billable}</td>
                <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#34D399]">
                  £{row.costGbp.toFixed(0)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#D4D4D8]">
                  £{(row.costGbp / Math.max(1, weightKg)).toFixed(2)}
                </td>
                <td className="py-3 px-3 text-[#8E8E98]">{row.bestFor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function GlobalShippingEstimator() {
  const [origin, setOrigin] = useState<'CN' | 'VN' | 'IN' | 'TR'>('CN');
  const [dest, setDest] = useState<'US' | 'UK' | 'EU' | 'PH' | 'AU' | 'CA'>('US');
  const [weightKg, setWeightKg] = useState(250);
  const [cbm, setCbm] = useState(1.8);

  const rates = useMemo(() => {
    const destFactor = { US: 1.0, UK: 0.96, EU: 1.02, PH: 0.48, AU: 0.92, CA: 1.05 }[dest];
    const originFactor = { CN: 1.0, VN: 1.06, IN: 1.18, TR: 1.12 }[origin];
    const mult = destFactor * originFactor;
    const seaRt = Math.max(cbm, weightKg / 1000, 1);
    const airKg = Math.max(weightKg, cbm * 167);
    const expKg = Math.max(weightKg, cbm * 200);
    return [
      { mode: 'Sea LCL', days: dest === 'PH' ? '8–14 days' : '26–40 days', usd: seaRt * 145 * mult + 160, unit: `${seaRt.toFixed(2)} RT` },
      { mode: 'Sea FCL (20GP)', days: dest === 'PH' ? '6–10 days' : '22–34 days', usd: 2450 * mult + 320, unit: '28 m³ cap' },
      { mode: 'Air Freight', days: dest === 'PH' ? '3–5 days' : '6–11 days', usd: airKg * 4.8 * mult + 110, unit: `${airKg.toFixed(0)} kg chg` },
      { mode: 'Express Courier', days: '3–6 days', usd: expKg * 7.6 * mult, unit: `${expKg.toFixed(0)} kg chg` },
    ];
  }, [origin, dest, weightKg, cbm]);

  return (
    <div className="space-y-4">
      <div className={`${cardCls} grid grid-cols-2 sm:grid-cols-4 gap-3.5`}>
        <div>
          <label className={labelCls}>Origin Country</label>
          <select value={origin} onChange={(e) => setOrigin(e.target.value as 'CN' | 'VN' | 'IN' | 'TR')} className={inputCls}>
            <option value="CN">China (CN)</option>
            <option value="VN">Vietnam (VN)</option>
            <option value="IN">India (IN)</option>
            <option value="TR">Turkey (TR)</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Destination Market</label>
          <select value={dest} onChange={(e) => setDest(e.target.value as 'US' | 'UK' | 'EU' | 'PH' | 'AU' | 'CA')} className={inputCls}>
            <option value="US">United States (US)</option>
            <option value="UK">United Kingdom (UK)</option>
            <option value="EU">European Union (EU)</option>
            <option value="PH">Philippines (PH)</option>
            <option value="AU">Australia (AU)</option>
            <option value="CA">Canada (CA)</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Weight (kg)</label>
          <input type="number" min={1} value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Volume (CBM)</label>
          <input type="number" min={0.01} step="0.1" value={cbm} onChange={(e) => setCbm(Number(e.target.value))} className={inputCls} />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {rates.map((r) => (
          <div key={r.mode} className={cardCls}>
            <p className="text-[13px] font-semibold text-white">{r.mode}</p>
            <p className="text-[24px] font-bold font-mono tabular-nums text-[#34D399] mt-2">
              ${r.usd.toFixed(0)}
            </p>
            <p className="text-[12px] text-[#9CA3AF] mt-1 tabular-nums">{r.days}</p>
            <p className="text-[11.5px] text-[#71717A] mt-0.5 tabular-nums">
              {r.unit} · ${(r.usd / Math.max(1, weightKg)).toFixed(2)}/kg
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
