import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Cell,
} from 'recharts';
import { ArrowUpRight, Sparkles, TrendingDown, ShieldCheck, IndianRupee } from 'lucide-react';
import { DATA, formatCr, getFilteredMonthly, computeFilteredSnapshot } from '../data/dataService';
import type { GlobalFilters, NavTab } from '../types/analytics';
import { KpiCard } from '../components/KpiCard';

interface OverviewPageProps {
  filters: GlobalFilters;
  onNavigate: (tab: NavTab) => void;
}

const PILLARS: ('Spend & Cost' | 'Vendor & Supply' | 'AP & Cash Flow' | 'Risk & Governance')[] = [
  'Spend & Cost',
  'Vendor & Supply',
  'AP & Cash Flow',
  'Risk & Governance',
];

export const OverviewPage: React.FC<OverviewPageProps> = ({ filters, onNavigate }) => {
  const ct = DATA.controlTotals;
  const monthly = getFilteredMonthly(filters);
  const snap = computeFilteredSnapshot(filters);

  return (
    <div className="space-y-6">
      {/* Hero Executive Banner */}
      <section className="hero-banner rounded-3xl p-6 sm:p-7 relative overflow-hidden">
        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-sky-500/20 text-sky-300 border border-sky-400/30 mb-3">
              <ShieldCheck className="h-3.5 w-3.5" />
              Enterprise Procurement & Supply Chain Command Center (2024–2026)
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mb-2">
              Construction Vendor Governance & Cash-Flow Intelligence
            </h1>
            <p className="text-sm leading-relaxed opacity-85">
              Real-time analytical telemetry reconciled across{' '}
              <strong className="font-semibold">{ct.recordsTotal.toLocaleString('en-IN')} records</strong>{' '}
              ({ct.poCount.toLocaleString('en-IN')} POs, {ct.invoiceCount.toLocaleString('en-IN')} Invoices,{' '}
              {ct.auditCount.toLocaleString('en-IN')} Site Audits) spanning {ct.projectCount} projects and{' '}
              {ct.vendorCount} vendors. Unlocking{' '}
              <strong className="text-amber-400 font-semibold">₹22.5 Cr – ₹31.0 Cr</strong> in annual savings.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            {[
              { label: 'Total PO Spend', value: formatCr(snap.poSpendCr), sub: `${snap.poCount.toLocaleString('en-IN')} POs` },
              { label: 'Invoiced Volume', value: formatCr(snap.invoicedCr), sub: `${snap.invoiceCount.toLocaleString('en-IN')} Bills` },
              { label: 'Open Payables', value: formatCr(snap.outstandingCr), sub: 'Working Capital' },
              { label: 'Retention Held', value: formatCr(snap.retentionCr), sub: '5% DLP Reserve' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl p-3.5 border backdrop-blur-sm"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  borderColor: 'rgba(148,163,184,0.22)',
                }}
              >
                <div className="text-[11px] opacity-75 mb-1">{stat.label}</div>
                <div className="text-lg sm:text-xl font-display font-extrabold font-mono-num">{stat.value}</div>
                <div className="text-[11px] opacity-70 mt-0.5">{stat.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Active Slice Context Banner if filters active */}
      {(filters.region !== 'ALL' || filters.category !== 'ALL' || filters.tier !== 'ALL' || filters.year !== 'ALL') && (
        <div className="surface-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs border border-sky-500/30">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-sky-500">Live Filtered Slice Active:</span>
            <span>POs: <strong className="font-mono-num">{snap.poCount.toLocaleString('en-IN')}</strong></span>
            <span>Spend: <strong className="font-mono-num">{formatCr(snap.poSpendCr)}</strong></span>
            <span>PPV: <strong className="font-mono-num">{formatCr(snap.ppvCr, true)}</strong></span>
            <span>OTIF: <strong className="font-mono-num">{snap.otifPct}%</strong></span>
          </div>
          <span style={{ color: 'var(--text-muted)' }}>All 16 KPIs & charts below recalculated dynamically</span>
        </div>
      )}

      {/* Primary Charts Row */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* 36-Month Spend & OTIF / PPV Trajectory */}
        <div className="surface-card rounded-2xl p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-bold">Monthly PO Spend (₹ Cr) vs OTIF Delivery %</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                36-month operational trend • Notice Jun–Sep monsoon OTIF dips across 2024–2026
              </p>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-sky-500/15 text-sky-500 hover:bg-sky-500/25 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" /> Open Predictive Studio
            </button>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis dataKey="ym" tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} minTickGap={24} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} unit=" Cr" />
                <YAxis yAxisId="right" orientation="right" domain={[40, 95]} tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 12,
                    color: 'var(--text-primary)',
                    fontSize: 12,
                  }}
                />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="spendCr"
                  name="PO Spend (₹ Cr)"
                  fill="rgba(56, 189, 248, 0.2)"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Bar yAxisId="left" dataKey="emergSpendCr" name="Emergency Spend (₹ Cr)" fill="#f59e0b" radius={[3, 3, 0, 0]} barSize={10} isAnimationActive={false} />
                <Line yAxisId="right" type="monotone" dataKey="otifPct" name="OTIF %" stroke="#10b981" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Tier Reliability vs Spend Share */}
        <div className="surface-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-bold">Vendor Tier Performance Gap</h2>
            <p className="text-xs mb-4" style={{ color: 'var(--text-muted)' }}>
              Tier-1 Strategic vs Tier-4 Ad-hoc OTIF & Price Premium
            </p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={snap.tiers} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} unit="%" />
                  <YAxis
                    type="category"
                    dataKey="tier"
                    width={110}
                    tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                    tickFormatter={(v: string) => v.replace(' Strategic', '').replace(' Preferred', '').replace(' Standard', '').replace(' Ad-hoc', '')}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: 12,
                      color: 'var(--text-primary)',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="otifPct" name="OTIF %" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                    {snap.tiers.map((_, idx) => (
                      <Cell key={idx} fill={['#10b981', '#38bdf8', '#f59e0b', '#f43f5e'][idx % 4]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t grid grid-cols-2 gap-2 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="surface-elevated rounded-xl p-2.5">
              <div style={{ color: 'var(--text-muted)' }}>Top 20% Vendors</div>
              <div className="font-bold font-mono-num text-sm">{ct.top20SpendSharePct}% of Spend</div>
            </div>
            <div className="surface-elevated rounded-xl p-2.5">
              <div style={{ color: 'var(--text-muted)' }}>Annual Savings Target</div>
              <div className="font-bold font-mono-num text-sm text-emerald-500">₹22.5 – ₹31.0 Cr</div>
            </div>
          </div>
        </div>
      </section>

      {/* 16 BRD KPIs Grouped by 4 Balanced Scorecard Pillars */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold">Enterprise Business KPI Framework (16 Core BRD Metrics)</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Computed directly from the 6-table Star Schema & benchmarked against BRD-PROC-2026-01 12-month targets
            </p>
          </div>
          <button
            onClick={() => onNavigate('brd')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-500 hover:underline cursor-pointer"
          >
            View FR-01 to FR-08 Matrix <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {PILLARS.map((pillar) => {
          const items = snap.kpis.filter((k) => k.pillar === pillar);
          return (
            <div key={pillar} className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-sky-500" />
                <h3 className="font-display text-sm font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  {pillar} Pillar ({items.length} KPIs)
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {items.map((kpi) => (
                  <KpiCard key={kpi.id} kpi={kpi} />
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {/* Quick Actionable Savings Levers Strip */}
      <section className="surface-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <IndianRupee className="h-4 w-4 text-emerald-500" />
            <h2 className="font-display text-base font-bold">High-Impact Cost Optimization Levers</h2>
          </div>
          <button
            onClick={() => onNavigate('analytics')}
            className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 cursor-pointer"
          >
            <TrendingDown className="h-3.5 w-3.5" /> Simulate Savings in AI Studio
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { title: '1. Rate-Card Locking', impact: '₹10.5 – ₹13.0 Cr', desc: '14-day look-ahead & lock TMT/Cement/RMC quarterly rate cards' },
            { title: '2. Tail Consolidation', impact: '₹7.0 – ₹9.5 Cr', desc: 'Shift Tier-3/4 tail spend into top 60 Tier-1/2 suppliers' },
            { title: '3. Monsoon Pre-Stock', impact: '35%–45% Delay Drop', desc: 'Pre-position aggregates & steel in May before Jun–Sep rains' },
            { title: '4. Pre-Dispatch QA Gate', impact: '₹2.5 – ₹3.5 Cr', desc: 'Mandate digital Mill Test Certs prior to GRN gate entry' },
            { title: '5. 3-Way Match & MSME', impact: '₹2.5 – ₹5.0 Cr', desc: 'Auto-validate GRN/rate/GST & fast-track MSME ≤30d runs' },
          ].map((lever) => (
            <div key={lever.title} className="surface-elevated rounded-xl p-3.5">
              <div className="text-xs font-bold mb-1">{lever.title}</div>
              <div className="text-sm font-extrabold font-mono-num text-emerald-500 mb-1.5">{lever.impact}</div>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {lever.desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
