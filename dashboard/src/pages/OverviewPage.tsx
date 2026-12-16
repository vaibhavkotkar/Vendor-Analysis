import React, { useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
  LabelList,
  ReferenceLine,
} from 'recharts';
import {
  ArrowUpRight,
  Sparkles,
  TrendingDown,
  ShieldCheck,
  IndianRupee,
  FileText,
  Wallet,
  Lock,
  ShoppingCart,
} from 'lucide-react';
import {
  DATA,
  formatCr,
  formatFilterSummaryParts,
  getFilteredMonthly,
  computeFilteredSnapshot,
  hasActiveFilters,
} from '../data/dataService';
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
  const [trendMode, setTrendMode] = useState<'spend' | 'emerg' | 'otif'>('spend');
  const ct = DATA.controlTotals;
  const monthly = getFilteredMonthly(filters);
  const snap = computeFilteredSnapshot(filters);
  const isFiltered = hasActiveFilters(filters);

  const activeScopeParts = formatFilterSummaryParts(filters);

  const heroCards = [
    {
      label: 'Total PO Spend',
      value: formatCr(snap.poSpendCr),
      sub: `${snap.poCount.toLocaleString('en-IN')} Purchase Orders`,
      icon: ShoppingCart,
      accent: 'text-sky-400',
    },
    {
      label: 'Invoiced Volume',
      value: formatCr(snap.invoicedCr),
      sub: `${snap.invoiceCount.toLocaleString('en-IN')} Vendor Bills`,
      icon: FileText,
      accent: 'text-indigo-400',
    },
    {
      label: 'Open Payables',
      value: formatCr(snap.outstandingCr),
      sub: `${formatCr(snap.paidCr)} Settled`,
      icon: Wallet,
      accent: 'text-amber-400',
    },
    {
      label: 'Retention Held',
      value: formatCr(snap.retentionCr),
      sub: snap.retentionCr === 0 && isFiltered ? '5% DLP on Civil/MEP/HVAC/Facade' : '5% DLP Reserve',
      icon: Lock,
      accent: 'text-emerald-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Command Header */}
      <section className="hero-banner rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-5">
          {/* Top Row: Eyebrow + Title + Action */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide uppercase whitespace-nowrap bg-sky-500/15 text-sky-400 border border-sky-400/25">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  Procurement &amp; Supply Chain Command Center
                </span>
                <span
                  className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-mono-num font-semibold whitespace-nowrap border"
                  style={{
                    backgroundColor: 'var(--hero-tile-bg)',
                    borderColor: 'var(--hero-tile-border)',
                    color: 'var(--hero-muted)',
                  }}
                >
                  {filters.year === 'ALL' ? 'FY 2024–2026' : `FY ${filters.year}`} • {ct.projectCount} Sites • {ct.vendorCount} Vendors
                </span>
              </div>

              <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight leading-snug">
                Construction Vendor Governance &amp; Cash-Flow Intelligence
              </h1>

              <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--hero-muted)' }}>
                {isFiltered ? (
                  <>
                    Viewing active filter slice (<strong style={{ color: 'var(--hero-text)' }}>{activeScopeParts.join(' • ')}</strong>).
                    All KPI scorecards, cash-flow metrics, and charts below are dynamically recalculated.
                  </>
                ) : (
                  <>
                    Enterprise baseline reconciled across{' '}
                    <strong style={{ color: 'var(--hero-text)' }}>{ct.recordsTotal.toLocaleString('en-IN')} records</strong>{' '}
                    ({ct.poCount.toLocaleString('en-IN')} POs, {ct.invoiceCount.toLocaleString('en-IN')} invoices,{' '}
                    {ct.auditCount.toLocaleString('en-IN')} site audits), targeting{' '}
                    <strong className="text-amber-400 font-semibold">₹22.5 Cr – ₹31.0 Cr</strong> in annual savings.
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => onNavigate('analytics')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-600 text-white shadow-sm transition cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" /> Open AI Studio
              </button>
              <button
                onClick={() => onNavigate('brd')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer"
                style={{
                  backgroundColor: 'var(--hero-tile-bg)',
                  borderColor: 'var(--hero-tile-border)',
                  color: 'var(--hero-text)',
                }}
              >
                BRD Governance <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Symmetrical 4-Card Primary Telemetry Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {heroCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-xl px-4 py-3.5 border flex items-start justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--hero-tile-bg)',
                    borderColor: 'var(--hero-tile-border)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--hero-muted)' }}>
                      {card.label}
                    </div>
                    <div className="text-xl sm:text-2xl font-display font-extrabold font-mono-num tracking-tight mt-1">
                      {card.value}
                    </div>
                    <div className="text-[11px] mt-1 truncate" style={{ color: 'var(--hero-muted)' }}>
                      {card.sub}
                    </div>
                  </div>
                  <div
                    className="p-2 rounded-lg border shrink-0"
                    style={{
                      backgroundColor: 'rgba(148,163,184,0.08)',
                      borderColor: 'var(--hero-tile-border)',
                    }}
                  >
                    <Icon className={`h-4 w-4 ${card.accent}`} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Active Slice Diagnostic Strip (No redundant spend/PO duplication) */}
      {isFiltered && (
        <div className="surface-card rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs border-l-4 border-l-sky-500">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-sky-500 uppercase tracking-wider text-[11px]">Active Slice:</span>
            {activeScopeParts.map((part) => (
              <span key={part} className="px-2.5 py-0.5 rounded-md surface-elevated font-semibold text-[11px]">
                {part}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono-num text-xs">
            <span>
              PPV:{' '}
              <strong className={snap.ppvCr > 0 ? 'text-rose-500' : 'text-emerald-500'}>
                {formatCr(snap.ppvCr, true)}
              </strong>
            </span>
            <span>
              OTIF: <strong className={snap.otifPct >= 85 ? 'text-emerald-500' : 'text-amber-500'}>{snap.otifPct}%</strong>
            </span>
            <span>
              Emergency POs: <strong>{snap.emergPct}%</strong>
            </span>
          </div>
        </div>
      )}

      {/* Primary Charts Row: Ultra-Simple Line Chart + Bar Chart */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Clean Single-Line Chart */}
        <div className="surface-card rounded-2xl p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-sky-500 mb-0.5">Simple Line Chart</div>
              <h2 className="font-display text-base font-bold">
                {trendMode === 'spend'
                  ? 'Monthly Total Spend (₹ Cr)'
                  : trendMode === 'emerg'
                    ? 'Monthly Urgent / Emergency Spend (₹ Cr)'
                    : 'On-Time Delivery Rate (%)'}
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {trendMode === 'spend'
                  ? 'Total purchase order value each month across 2024–2026'
                  : trendMode === 'emerg'
                    ? 'Unplanned urgent orders paying higher prices each month'
                    : 'Higher is better • Dips during Jun–Sep monsoon rains (Goal: 85%)'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex p-0.5 rounded-lg border text-[11px]" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}>
                <button
                  onClick={() => setTrendMode('spend')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${trendMode === 'spend' ? 'bg-sky-500 text-white' : 'opacity-75'}`}
                >
                  Total Spend
                </button>
                <button
                  onClick={() => setTrendMode('emerg')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${trendMode === 'emerg' ? 'bg-amber-500 text-white' : 'opacity-75'}`}
                >
                  Urgent Spend
                </button>
                <button
                  onClick={() => setTrendMode('otif')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${trendMode === 'otif' ? 'bg-emerald-500 text-white' : 'opacity-75'}`}
                >
                  On-Time %
                </button>
              </div>
              <button
                onClick={() => onNavigate('spend')}
                className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg surface-elevated hover:border-sky-500/40 cursor-pointer"
              >
                Details <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis dataKey="ym" tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} minTickGap={28} />
                <YAxis
                  tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                  domain={trendMode === 'otif' ? [40, 95] : ['auto', 'auto']}
                  unit={trendMode === 'otif' ? '%' : ' Cr'}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 10,
                    color: 'var(--text-primary)',
                    fontSize: 12,
                  }}
                />
                {trendMode === 'otif' && (
                  <ReferenceLine y={85} stroke="#10b981" strokeDasharray="4 4" label={{ value: 'Goal: 85%', position: 'insideTopRight', fill: '#10b981', fontSize: 10 }} />
                )}
                {trendMode === 'spend' && (
                  <Line type="monotone" dataKey="spendCr" name="Monthly Spend (₹ Cr)" stroke="#0ea5e9" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                )}
                {trendMode === 'emerg' && (
                  <Line type="monotone" dataKey="emergSpendCr" name="Urgent Spend (₹ Cr)" stroke="#f59e0b" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                )}
                {trendMode === 'otif' && (
                  <Line type="monotone" dataKey="otifPct" name="On-Time Delivery %" stroke="#10b981" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Clean Tier OTIF Bar Chart */}
        <div className="surface-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-amber-500 mb-0.5">Simple Bar Chart</div>
            <h2 className="font-display text-base font-bold">On-Time Delivery by Vendor Tier</h2>
            <p className="text-xs mb-4" style={{ color: 'var(--text-muted)' }}>
              Tier-1 suppliers deliver on time much more often than Tier-4
            </p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={snap.tiers} layout="vertical" margin={{ left: 4, right: 44 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} unit="%" />
                  <YAxis
                    type="category"
                    dataKey="tier"
                    width={64}
                    tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                    tickFormatter={(v: string) => v.split(' ')[0]}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: 10,
                      color: 'var(--text-primary)',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="otifPct" name="On-Time %" barSize={24} radius={[0, 6, 6, 0]} isAnimationActive={false}>
                    <LabelList dataKey="otifPct" position="right" formatter={(v: number) => `${v}%`} style={{ fontSize: 11, fontWeight: 700, fill: 'var(--text-primary)' }} />
                    {snap.tiers.map((_, idx) => (
                      <Cell key={idx} fill={['#10b981', '#0ea5e9', '#f59e0b', '#f43f5e'][idx % 4]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t grid grid-cols-2 gap-2.5 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="surface-elevated rounded-xl p-3">
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Top 20% Pareto Share</div>
              <div className="font-bold font-mono-num text-sm mt-0.5">{ct.top20SpendSharePct}% of Spend</div>
            </div>
            <div className="surface-elevated rounded-xl p-3">
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Savings Target</div>
              <div className="font-bold font-mono-num text-sm text-emerald-500 mt-0.5">₹22.5 – ₹31.0 Cr</div>
            </div>
          </div>
        </div>
      </section>

      {/* Regional Performance Matrix (Simple Matrix Visual) */}
      <section className="surface-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-indigo-500 mb-0.5">Matrix View</div>
            <h2 className="font-display text-base font-bold">Region × Procurement Performance Matrix</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Side-by-side baseline comparison across North, South, East, and West construction hubs
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th className="py-2 pr-3 font-semibold">Region</th>
                <th className="py-2 px-3 font-semibold">PO Count</th>
                <th className="py-2 px-3 font-semibold">PO Spend</th>
                <th className="py-2 px-3 font-semibold">Net PPV</th>
                <th className="py-2 px-3 font-semibold">OTIF %</th>
                <th className="py-2 px-3 font-semibold">Monsoon Delay</th>
                <th className="py-2 px-3 font-semibold">Open Payables</th>
                <th className="py-2 pl-3 font-semibold">Retention Held</th>
              </tr>
            </thead>
            <tbody>
              {(filters.region === 'ALL'
                ? DATA.regions
                : DATA.regions.filter((r) => r.region === filters.region)
              ).map((reg) => (
                <tr key={reg.region} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                  <td className="py-2.5 pr-3 font-bold">{reg.region} Region</td>
                  <td className="py-2.5 px-3 font-mono-num">{reg.poCount.toLocaleString('en-IN')}</td>
                  <td className="py-2.5 px-3 font-mono-num font-bold text-sky-500">{formatCr(reg.spendCr)}</td>
                  <td className="py-2.5 px-3 font-mono-num">
                    <span className={`px-2 py-0.5 rounded-md font-bold ${reg.ppvCr > 3.5 ? 'bg-rose-500/15 text-rose-500' : 'bg-amber-500/15 text-amber-500'}`}>
                      {formatCr(reg.ppvCr, true)}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono-num">
                    <span className={`px-2 py-0.5 rounded-md font-bold ${reg.otifPct >= 65 ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}`}>
                      {reg.otifPct}%
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono-num">{reg.monsoonAvgDelay} Days</td>
                  <td className="py-2.5 px-3 font-mono-num">{formatCr(reg.outstandingCr)}</td>
                  <td className="py-2.5 pl-3 font-mono-num">{formatCr(reg.retentionCr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 16 BRD KPIs Grouped by 4 Balanced Scorecard Pillars */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-sky-500 mb-0.5">Balanced Scorecard</div>
            <h2 className="font-display text-lg font-bold">Enterprise Business KPI Framework (16 Core BRD Metrics)</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Benchmarked against BRD-PROC-2026-01 12-month operational targets • Hover info icon for exact formula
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
              <div className="flex items-center gap-2 border-b pb-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <span className="h-2 w-2 rounded-full bg-sky-500" />
                <h3 className="font-display text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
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
