import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { BrainCircuit, Calculator, TrendingUp, AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { DATA, formatCr, getFilteredVendors, computeFilteredSnapshot } from '../data/dataService';
import type { GlobalFilters } from '../types/analytics';

interface AdvancedAnalyticsPageProps {
  filters: GlobalFilters;
}

export const AdvancedAnalyticsPage: React.FC<AdvancedAnalyticsPageProps> = ({ filters }) => {
  const snap = computeFilteredSnapshot(filters);
  // 1. ML Delivery Delay Predictor State (syncs with global filter when set)
  const [mlTier, setMlTier] = useState(filters.tier !== 'ALL' ? filters.tier : 'Tier-3 Standard');
  const [mlCategory, setMlCategory] = useState(filters.category !== 'ALL' ? filters.category : 'Cement & Ready-Mix Concrete');
  const [mlMonsoon, setMlMonsoon] = useState(true);
  const [mlEmergency, setMlEmergency] = useState(false);

  useEffect(() => {
    if (filters.tier !== 'ALL') setMlTier(filters.tier);
    if (filters.category !== 'ALL') setMlCategory(filters.category);
  }, [filters.tier, filters.category]);

  const mlPrediction = useMemo(() => {
    const key = `${mlTier}|${mlMonsoon ? 'M' : 'N'}|${mlEmergency ? 'E' : 'P'}|${mlCategory}`;
    const exact = DATA.mlMatrix[key];
    // Fallback if sparse combination
    const catStats = DATA.categories.find((c) => c.category === mlCategory);
    const tierStats = DATA.tiers.find((t) => t.tier === mlTier);

    const delayProb = exact
      ? exact.delayProbPct
      : Math.min(92, Math.max(12, Math.round((100 - (tierStats?.otifPct ?? 63)) + (mlMonsoon ? 14 : 0) + (mlEmergency ? 11 : 0))));
    const expDelayDays = exact
      ? exact.avgDelayDays
      : Number(((mlMonsoon ? (catStats?.monsoonAvgDelay ?? 8) : (catStats?.nonMonsoonAvgDelay ?? 5)) + (mlEmergency ? 1.8 : 0)).toFixed(1));
    const sampleSize = exact?.total ?? 0;

    // Recommend top Tier-1/2 backup vendors in this category
    const backups = DATA.vendors
      .filter((v) => v.category === mlCategory && (v.tier === 'Tier-1 Strategic' || v.tier === 'Tier-2 Preferred') && v.status === 'Active')
      .sort((a, b) => b.compositeScore - a.compositeScore)
      .slice(0, 3);

    return { delayProb, expDelayDays, sampleSize, backups };
  }, [mlTier, mlCategory, mlMonsoon, mlEmergency]);

  // 2. What-If Savings Simulator State
  const [emergReductionPct, setEmergReductionPct] = useState(65);
  const [tailConsolidationPct, setTailConsolidationPct] = useState(50);
  const [ppvCapEffectivenessPct, setPpvCapEffectivenessPct] = useState(75);
  const [dynamicDiscountPct, setDynamicDiscountPct] = useState(30);

  const simResults = useMemo(() => {
    const total3YrSpend = snap.poSpendCr || DATA.controlTotals.poSpendCr;
    const annualSpend = total3YrSpend / 3;
    const annualPpv = Math.max(0, snap.ppvCr) / 3;
    const annualEmergSpend = annualSpend * (snap.emergPct / 100);
    const tier34AnnualSpend = annualSpend * 0.213;

    // 1. Emergency PO premium reduction (~9% avg premium eliminated)
    const emergSavings = annualEmergSpend * (emergReductionPct / 100) * 0.095 + annualPpv * (ppvCapEffectivenessPct / 100) * 0.72;
    // 2. Tail consolidation volume rebate (3.25% avg discount on shifted Tier-3/4 spend)
    const tailSavings = tier34AnnualSpend * (tailConsolidationPct / 100) * 0.0325;
    // 3. QA gate & 3-way match rework/working capital gain
    const qaAndApSavings = (ppvCapEffectivenessPct / 100) * 3.1;
    // 4. Dynamic discounting treasury yield (1.75% rebate on Tier-2/3 early settled invoices)
    const dynDiscountGain = annualSpend * 0.35 * (dynamicDiscountPct / 100) * 0.0175;

    const totalAnnualSavings = emergSavings + tailSavings + qaAndApSavings + dynDiscountGain;
    const projectedOtif = Math.min(92, 63.5 + (tailConsolidationPct * 0.16) + (emergReductionPct * 0.12));

    return {
      emergSavings: Number(emergSavings.toFixed(2)),
      tailSavings: Number(tailSavings.toFixed(2)),
      qaAndApSavings: Number(qaAndApSavings.toFixed(2)),
      dynDiscountGain: Number(dynDiscountGain.toFixed(2)),
      totalAnnualSavings: Number(totalAnnualSavings.toFixed(2)),
      threeYearSavings: Number((totalAnnualSavings * 3).toFixed(2)),
      projectedOtif: Number(projectedOtif.toFixed(1)),
    };
  }, [emergReductionPct, tailConsolidationPct, ppvCapEffectivenessPct, dynamicDiscountPct]);

  // 3. Commodity Price Inflation Explorer
  const [selectedCat, setSelectedCat] = useState(filters.category);
  useEffect(() => {
    setSelectedCat(filters.category);
  }, [filters.category]);

  const inflationItems = useMemo(() => {
    return DATA.materials
      .filter((m) => (selectedCat === 'ALL' ? true : m.category === selectedCat))
      .slice(0, 25);
  }, [selectedCat]);

  const filteredPriceCategories = useMemo(() => {
    if (filters.category !== 'ALL') return DATA.categories.filter((c) => c.category === filters.category);
    return DATA.categories.slice(0, 7);
  }, [filters.category]);

  const scatterVendors = useMemo(() => {
    return getFilteredVendors(filters).map((v) => ({
      name: v.name,
      id: v.id,
      spendCr: v.spendCr,
      compositeScore: v.compositeScore,
      otifPct: v.otifPct,
      tier: v.tier,
    }));
  }, [filters]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-500 uppercase tracking-wider mb-1">
            <Sparkles className="h-3.5 w-3.5" /> BRD Section 5.2 • Predictive & Prescriptive Engine
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">Advanced Analytics & AI Simulation Studio</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Empirical ML delivery-delay risk scoring, What-If savings optimizer, 2027 commodity price forecasting, and vendor risk clustering
          </p>
        </div>
      </div>

      {/* Tool 1 & 2: ML Delay Risk Scorer + What-If Savings Simulator */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* ML Predictive Delivery Delay Scorer */}
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-sky-500/15 text-sky-500">
                <BrainCircuit className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold">Predictive Delivery Delay Risk Scorer</h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Trained empirically on 35,000 PO history (Tier × Category × Monsoon × Emergency)
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>Vendor Tier</label>
              <select
                value={mlTier}
                onChange={(e) => setMlTier(e.target.value)}
                className="w-full rounded-xl px-3 py-2 border outline-none cursor-pointer"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                {DATA.tiers.map((t) => (
                  <option key={t.tier} value={t.tier}>{t.tier}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>BOQ Category</label>
              <select
                value={mlCategory}
                onChange={(e) => setMlCategory(e.target.value)}
                className="w-full rounded-xl px-3 py-2 border outline-none cursor-pointer"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                {DATA.categories.map((c) => (
                  <option key={c.category} value={c.category}>{c.category}</option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 surface-elevated rounded-xl px-3 py-2.5 cursor-pointer">
              <input type="checkbox" checked={mlMonsoon} onChange={(e) => setMlMonsoon(e.target.checked)} className="accent-sky-500" />
              <span className="font-medium">Monsoon Window (Jun–Sep)</span>
            </label>
            <label className="flex items-center gap-2 surface-elevated rounded-xl px-3 py-2.5 cursor-pointer">
              <input type="checkbox" checked={mlEmergency} onChange={(e) => setMlEmergency(e.target.checked)} className="accent-amber-500" />
              <span className="font-medium">Emergency / Maverick PO</span>
            </label>
          </div>

          {/* Prediction Result Card */}
          <div className="surface-elevated rounded-2xl p-4 border" style={{ borderColor: 'var(--border-strong)' }}>
            <div className="grid grid-cols-3 gap-3 text-center mb-3">
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Delay Probability</div>
                <div className={`text-2xl font-display font-extrabold font-mono-num ${mlPrediction.delayProb >= 55 ? 'text-rose-500' : mlPrediction.delayProb >= 35 ? 'text-amber-500' : 'text-emerald-500'}`}>
                  {mlPrediction.delayProb}%
                </div>
              </div>
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Expected Slip</div>
                <div className="text-2xl font-display font-extrabold font-mono-num">{mlPrediction.expDelayDays}d</div>
              </div>
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Risk Signal</div>
                <div className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-500">
                  {mlPrediction.delayProb >= 55 ? <AlertTriangle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  {mlPrediction.delayProb >= 55 ? 'HIGH RISK' : mlPrediction.delayProb >= 35 ? 'MODERATE' : 'LOW RISK'}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="font-semibold mb-1.5">Recommended Backup Tier-1/2 Suppliers ({mlCategory}):</div>
              <div className="space-y-1.5">
                {mlPrediction.backups.map((b) => (
                  <div key={b.id} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: 'var(--bg-card)' }}>
                    <span className="font-medium">{b.name} ({b.region})</span>
                    <span className="font-mono-num text-emerald-500 font-bold">Score {b.compositeScore} • OTIF {b.otifPct}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Interactive What-If Cost Optimization Simulator */}
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-500">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold">What-If Cost Savings & Working Capital Simulator</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Adjust procurement governance levers to model annualized INR Cr savings
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            {[
              { label: 'Emergency / Maverick PO Reduction', val: emergReductionPct, set: setEmergReductionPct, color: 'accent-sky-500' },
              { label: 'Tail-Spend Consolidation (Tier-3/4 → Tier-1/2)', val: tailConsolidationPct, set: setTailConsolidationPct, color: 'accent-emerald-500' },
              { label: 'Rate-Card Lock & 3-Way Match Enforcement', val: ppvCapEffectivenessPct, set: setPpvCapEffectivenessPct, color: 'accent-amber-500' },
              { label: 'Dynamic Discounting Adoption (Day-10 Early Pay)', val: dynamicDiscountPct, set: setDynamicDiscountPct, color: 'accent-violet-500' },
            ].map((s) => (
              <div key={s.label} className="surface-elevated rounded-xl px-3.5 py-2.5">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold">{s.label}</span>
                  <span className="font-mono-num font-bold text-sky-500">{s.val}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={s.val}
                  onChange={(e) => s.set(Number(e.target.value))}
                  className={`w-full cursor-pointer ${s.color}`}
                />
              </div>
            ))}
          </div>

          <div className="rounded-2xl p-4 bg-gradient-to-r from-emerald-500/15 via-sky-500/10 to-amber-500/15 border border-emerald-500/30">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Annual Savings</div>
                <div className="text-2xl font-display font-extrabold font-mono-num text-emerald-500">
                  {formatCr(simResults.totalAnnualSavings)}
                </div>
              </div>
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>3-Year Impact</div>
                <div className="text-2xl font-display font-extrabold font-mono-num text-sky-500">
                  {formatCr(simResults.threeYearSavings)}
                </div>
              </div>
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Projected OTIF</div>
                <div className="text-2xl font-display font-extrabold font-mono-num text-amber-500">
                  {simResults.projectedOtif}%
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tool 3 & 4: Vendor Exposure Scatter Matrix + Commodity Inflation Forecaster */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5">
          <h2 className="font-display text-base font-bold">Vendor Spend Exposure vs Composite Performance Matrix</h2>
          <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
            Bottom-right quadrant (High Spend + Low Score &lt;65) highlights urgent supplier intervention targets
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis type="number" dataKey="spendCr" name="Spend" unit=" Cr" tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} />
                <YAxis type="number" dataKey="compositeScore" name="Composite Score" domain={[40, 95]} tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} />
                <ZAxis type="number" dataKey="otifPct" range={[40, 220]} name="OTIF %" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 12,
                    color: 'var(--text-primary)',
                    fontSize: 12,
                  }}
                />
                <Scatter name="Vendors" data={scatterVendors} fill="#38bdf8" fillOpacity={0.75} isAnimationActive={false} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-base font-bold flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-amber-500" />
                Category Price Index Trajectory (2024 → 2026)
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Actual / Contract unit price ratio indexed to 100</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={filteredPriceCategories}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 10, fill: 'var(--chart-tick)' }}
                  tickFormatter={(v: string) => v.split(' ')[0].replace(',', '')}
                />
                <YAxis domain={[95, 108]} tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 12,
                    color: 'var(--text-primary)',
                    fontSize: 12,
                  }}
                />
                <Legend />
                <Bar dataKey="priceIndex2024" name="2024 Index" fill="#94a3b8" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="priceIndex2025" name="2025 Index" fill="#38bdf8" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="priceIndex2026" name="2026 Index" fill="#f59e0b" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 144 BOQ Commodity Price Forecast Table */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-base font-bold">144 BOQ Commodity Price Trend & 2027E Hedge Forecaster</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Historical unit prices (2024–2026) and forward contract benchmark for 2027</p>
          </div>
          <select
            value={selectedCat}
            onChange={(e) => setSelectedCat(e.target.value)}
            className="rounded-xl px-3 py-1.5 text-xs border outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            <option value="ALL">All Categories (Top 25 by Spend)</option>
            {DATA.categories.map((c) => (
              <option key={c.category} value={c.category}>{c.category}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-xs">
            <thead className="sticky top-0" style={{ backgroundColor: 'var(--bg-card)' }}>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
                <th className="py-2.5 pr-3">Item</th>
                <th className="py-2.5 pr-3">Category</th>
                <th className="py-2.5 pr-3 text-right">Spend</th>
                <th className="py-2.5 pr-3 text-right">2024 Avg</th>
                <th className="py-2.5 pr-3 text-right">2025 Avg</th>
                <th className="py-2.5 pr-3 text-right">2026 Avg</th>
                <th className="py-2.5 pr-3 text-right">2027E Forecast</th>
                <th className="py-2.5 text-right">24→26 %</th>
              </tr>
            </thead>
            <tbody>
              {inflationItems.map((m) => (
                <tr key={m.id} className="border-b hover:bg-sky-500/5" style={{ borderColor: 'var(--border-subtle)' }}>
                  <td className="py-2.5 pr-3 font-semibold">{m.name} <span className="font-mono-num opacity-60">({m.uom})</span></td>
                  <td className="py-2.5 pr-3">{m.category}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num font-semibold">{formatCr(m.spendCr)}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num">₹{m.avg2024.toLocaleString('en-IN')}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num">₹{m.avg2025.toLocaleString('en-IN')}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num">₹{m.avg2026.toLocaleString('en-IN')}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num font-bold text-sky-500">₹{m.forecast2027.toLocaleString('en-IN')}</td>
                  <td className={`py-2.5 text-right font-mono-num font-bold ${m.inflation24to26Pct > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {m.inflation24to26Pct > 0 ? `+${m.inflation24to26Pct}%` : `${m.inflation24to26Pct}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
