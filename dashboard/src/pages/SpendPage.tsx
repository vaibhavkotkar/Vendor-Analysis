import React, { useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  LabelList,
  ReferenceLine,
} from 'recharts';
import { AlertOctagon, Download, Flame, Layers } from 'lucide-react';
import {
  DATA,
  formatCr,
  formatLakhsOrCr,
  computeFilteredSnapshot,
  getFilteredParetoVendors,
  getFilteredApprovalLevels,
  getFilteredVendors,
  hasActiveFilters,
  matchesDateStr,
} from '../data/dataService';
import type { GlobalFilters } from '../types/analytics';

const SHORT_CAT: Record<string, string> = {
  'Steel & TMT Bars': 'Steel & TMT',
  'Cement & Ready-Mix Concrete': 'Cement & RMC',
  'Aggregates, Sand & Bricks': 'Aggregates & Sand',
  'Electrical & Plumbing (MEP)': 'MEP (Elec/Plumb)',
  'Civil & Earthwork Subcontractor': 'Civil & Earthwork',
  'HVAC & Fire Fighting': 'HVAC & Fire',
  'Aluminum, Glass & Facade': 'Aluminum & Facade',
  'Equipment Rental & Formwork': 'Equipment Rental',
  'Paint, Waterproofing & Finishing': 'Paint & Finishing',
  'Tiles, Marble & Flooring': 'Tiles & Flooring',
  'Wood, Carpentry & Doors': 'Wood & Doors',
  'Structural Steel Fabrication': 'Structural Steel',
};

interface SpendPageProps {
  filters: GlobalFilters;
}

export const SpendPage: React.FC<SpendPageProps> = ({ filters }) => {
  const [exceptionTab, setExceptionTab] = useState<'ppv' | 'emergency'>('ppv');
  const [paretoMode, setParetoMode] = useState<'line' | 'bar'>('bar');
  const [showAllCats, setShowAllCats] = useState(false);
  const snap = computeFilteredSnapshot(filters);
  const categories = snap.categories;
  const paretoData = getFilteredParetoVendors(filters);
  const approvalLevels = getFilteredApprovalLevels(filters);
  const filteredVendors = getFilteredVendors(filters);
  const top20Cnt = Math.max(1, Math.ceil(filteredVendors.length * 0.2));
  const sliceVendorTotal = filteredVendors.reduce((s, v) => s + v.spendCr, 0) || 1;
  const sliceTop20Share = Math.round(
    (filteredVendors.slice(0, top20Cnt).reduce((s, v) => s + v.spendCr, 0) / sliceVendorTotal) * 1000,
  ) / 10;

  const matchEx = (row: { date: string; year: string; region: string; category: string; vendorTier: string }) => {
    if (!matchesDateStr(row.date, filters)) return false;
    if (filters.region !== 'ALL' && row.region !== filters.region) return false;
    if (filters.category !== 'ALL' && row.category !== filters.category) return false;
    if (filters.tier !== 'ALL' && row.vendorTier !== filters.tier) return false;
    return true;
  };

  const highPpvList = DATA.exceptions.highPpvPOs.filter(matchEx);
  const emergList = DATA.exceptions.emergencyPOs.filter(matchEx);

  const exportCsv = () => {
    const rows =
      exceptionTab === 'ppv'
        ? highPpvList.map((p) => `${p.poId},${p.date},"${p.vendorName}",${p.projectId},"${p.category}",${p.spendINR},${p.ppvINR},${p.isEmergency},${p.approvalLevel}`)
        : emergList.map((p) => `${p.poId},${p.date},"${p.vendorName}",${p.projectId},"${p.category}",${p.spendINR},${p.ppvINR},${p.approvalLevel},${p.buyer}`);
    const header =
      exceptionTab === 'ppv'
        ? 'PO_ID,Date,Vendor,Project,Category,Spend_INR,PPV_INR,Emergency,Approval\n'
        : 'PO_ID,Date,Vendor,Project,Category,Spend_INR,PPV_INR,Approval,Buyer\n';
    const blob = new Blob([header + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exceptionTab === 'ppv' ? 'high_ppv_exceptions.csv' : 'high_value_emergency_pos.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">Spend & Purchase Price Variance (PPV) Intelligence</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Category rate-card leakage, 80/20 vendor Pareto concentration, and FR-01 / FR-02 maverick emergency controls
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-500/15 text-sky-500 border border-sky-500/30">
            Slice Spend: {formatCr(snap.poSpendCr)}
          </span>
          <span className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/15 text-rose-500 border border-rose-500/30">
            Slice PPV Leakage: {formatCr(snap.ppvCr, true)}
          </span>
          <span className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-500 border border-amber-500/30">
            Top 20% Vendors = {hasActiveFilters(filters) ? sliceTop20Share : DATA.controlTotals.top20SpendSharePct}% Spend
          </span>
        </div>
      </div>

      {/* Category Spend & Overpayment Bar Charts (Spacious Top 6 by default) */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
          Showing {showAllCats ? `all ${categories.length}` : `Top ${Math.min(6, categories.length)}`} categories (clean thick bars)
        </span>
        {categories.length > 6 && (
          <button
            onClick={() => setShowAllCats((v) => !v)}
            className="text-xs font-semibold px-3 py-1 rounded-lg surface-elevated border hover:border-sky-500/40 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {showAllCats ? 'Show Top 6 Only' : `Show All ${categories.length} Categories`}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-base font-bold">Total Spend by Material Category (₹ Cr)</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Where the money goes — longer bar means higher spend</p>
            </div>
            <Layers className="h-4 w-4 text-sky-500" />
          </div>
          <div className={showAllCats ? 'h-80' : 'h-64'}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={showAllCats ? categories : categories.slice(0, 6)} layout="vertical" margin={{ left: 6, right: 54 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} unit=" Cr" />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={126}
                  tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                  tickFormatter={(v: string) => SHORT_CAT[v] || v}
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
                <Bar dataKey="spendCr" name="PO Spend (₹ Cr)" fill="#38bdf8" barSize={22} radius={[0, 6, 6, 0]} isAnimationActive={false}>
                  <LabelList dataKey="spendCr" position="right" formatter={(v: number) => `₹${v}`} style={{ fontSize: 11, fontWeight: 700, fill: 'var(--text-primary)' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-base font-bold">Extra Money Overpaid Above Contract (₹ Cr)</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Red bars = highest price overpayment above agreed rates</p>
            </div>
            <Flame className="h-4 w-4 text-rose-500" />
          </div>
          <div className={showAllCats ? 'h-80' : 'h-64'}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[...categories].sort((a, b) => b.ppvCr - a.ppvCr).slice(0, showAllCats ? categories.length : 6)}
                layout="vertical"
                margin={{ left: 6, right: 54 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} unit=" Cr" />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={126}
                  tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                  tickFormatter={(v: string) => SHORT_CAT[v] || v}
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
                <Bar dataKey="ppvCr" name="Overpaid Amount (₹ Cr)" barSize={22} radius={[0, 6, 6, 0]} isAnimationActive={false}>
                  <LabelList dataKey="ppvCr" position="right" formatter={(v: number) => `${v > 0 ? '+' : ''}₹${v}`} style={{ fontSize: 11, fontWeight: 700, fill: 'var(--text-primary)' }} />
                  {[...categories]
                    .sort((a, b) => b.ppvCr - a.ppvCr)
                    .slice(0, showAllCats ? categories.length : 6)
                    .map((entry, idx) => (
                      <Cell key={idx} fill={entry.ppvCr > 1.5 ? '#f43f5e' : entry.ppvCr > 0 ? '#f59e0b' : '#10b981'} />
                    ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Pareto 80/20 Simple Line / Bar Chart + Approval Levels Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="surface-card rounded-2xl p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-base font-bold">Top Vendors Share of Spend ({filteredVendors.length} Vendors)</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Top {top20Cnt} suppliers alone account for {hasActiveFilters(filters) ? sliceTop20Share : DATA.controlTotals.top20SpendSharePct}% of total spend
              </p>
            </div>
            <div className="inline-flex p-0.5 rounded-lg border text-[11px]" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}>
              <button
                onClick={() => setParetoMode('line')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${paretoMode === 'line' ? 'bg-amber-500 text-white' : 'opacity-75'}`}
              >
                Cumulative % Line
              </button>
              <button
                onClick={() => setParetoMode('bar')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${paretoMode === 'bar' ? 'bg-sky-500 text-white' : 'opacity-75'}`}
              >
                Vendor Spend Bar
              </button>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              {paretoMode === 'line' ? (
                <LineChart data={paretoData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis dataKey="rank" tick={{ fontSize: 10, fill: 'var(--chart-tick)' }} interval={3} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} unit="%" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: 12,
                      color: 'var(--text-primary)',
                      fontSize: 12,
                    }}
                  />
                  <ReferenceLine y={80} stroke="#10b981" strokeDasharray="4 4" label={{ value: '80% Target', position: 'insideTopRight', fill: '#10b981', fontSize: 10 }} />
                  <Line type="monotone" dataKey="cumSpendPct" name="Cumulative Spend %" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 2 }} isAnimationActive={false} />
                </LineChart>
              ) : (
                <BarChart data={paretoData.slice(0, 15)} margin={{ top: 18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis dataKey="rank" tick={{ fontSize: 10, fill: 'var(--chart-tick)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} unit=" Cr" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: 12,
                      color: 'var(--text-primary)',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="spendCr" name="Vendor Spend (₹ Cr)" fill="#0284c7" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                    <LabelList dataKey="spendCr" position="top" style={{ fontSize: 9, fontWeight: 700, fill: 'var(--text-primary)' }} />
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold">Approval Level Governance</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Filtered PO Spend & Emergency rate by authority</p>
          </div>
          <div className="space-y-3">
            {approvalLevels.map((lvl) => (
              <div key={lvl.level} className="surface-elevated rounded-xl p-3.5">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-bold">{lvl.level}</span>
                  <span className="font-mono-num text-xs font-bold text-sky-500">{formatCr(lvl.spendCr)}</span>
                </div>
                <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
                  <span>{lvl.poCount.toLocaleString('en-IN')} POs</span>
                  <span>PPV: {formatCr(lvl.ppvCr, true)}</span>
                  <span className={lvl.emergPct > 12 ? 'text-rose-500 font-semibold' : ''}>Emerg: {lvl.emergPct}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Category x Year Spend Matrix */}
      <div className="surface-card rounded-2xl p-5">
        <h2 className="font-display text-base font-bold mb-1">Category × Year Spend Matrix (2024 – 2026)</h2>
        <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
          Annual spend progression across all 12 BOQ procurement categories
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th className="py-2 pr-3 font-semibold">BOQ Category</th>
                <th className="py-2 px-3 font-semibold">2024 Spend</th>
                <th className="py-2 px-3 font-semibold">2025 Spend</th>
                <th className="py-2 px-3 font-semibold">2026 Spend</th>
                <th className="py-2 px-3 font-semibold">3-Yr Total</th>
                <th className="py-2 pl-3 font-semibold">Total PPV</th>
              </tr>
            </thead>
            <tbody>
              {(filters.category === 'ALL'
                ? DATA.categories
                : DATA.categories.filter((x) => x.category === filters.category)
              ).map((c) => {
                const y24 = DATA.yearCategory.find((yc) => yc.year === '2024' && yc.category === c.category)?.spendCr ?? 0;
                const y25 = DATA.yearCategory.find((yc) => yc.year === '2025' && yc.category === c.category)?.spendCr ?? 0;
                const y26 = DATA.yearCategory.find((yc) => yc.year === '2026' && yc.category === c.category)?.spendCr ?? 0;
                return (
                  <tr key={c.category} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="py-2 pr-3 font-semibold">{c.category}</td>
                    <td className="py-2 px-3 font-mono-num">{formatCr(y24)}</td>
                    <td className="py-2 px-3 font-mono-num">{formatCr(y25)}</td>
                    <td className="py-2 px-3 font-mono-num">{formatCr(y26)}</td>
                    <td className="py-2 px-3 font-mono-num font-bold text-sky-500">{formatCr(c.spendCr)}</td>
                    <td className={`py-2 pl-3 font-mono-num font-bold ${c.ppvCr > 1 ? 'text-rose-500' : 'text-amber-500'}`}>
                      {formatCr(c.ppvCr, true)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* High PPV & Emergency PO Exception Queue */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <AlertOctagon className="h-4 w-4 text-rose-500" />
            <h2 className="font-display text-base font-bold">Rate-Card & Emergency Exception Queue (FR-01 / FR-02)</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setExceptionTab('ppv')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                exceptionTab === 'ppv' ? 'bg-sky-500 text-white' : 'surface-elevated'
              }`}
            >
              Top PPV Leakage POs ({highPpvList.length})
            </button>
            <button
              onClick={() => setExceptionTab('emergency')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                exceptionTab === 'emergency' ? 'bg-amber-500 text-white' : 'surface-elevated'
              }`}
            >
              High-Value Emergency POs ({emergList.length})
            </button>
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold surface-elevated hover:opacity-80 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th className="py-2.5 pr-3">PO ID</th>
                <th className="py-2.5 pr-3">Date</th>
                <th className="py-2.5 pr-3">Vendor</th>
                <th className="py-2.5 pr-3">Project</th>
                <th className="py-2.5 pr-3">Category</th>
                <th className="py-2.5 pr-3 text-right">PO Spend</th>
                <th className="py-2.5 pr-3 text-right">PPV Leakage</th>
                <th className="py-2.5 pr-3">Approval</th>
                <th className="py-2.5">Buyer</th>
              </tr>
            </thead>
            <tbody>
              {(exceptionTab === 'ppv' ? highPpvList.slice(0, 20) : emergList.slice(0, 20)).map((row) => (
                <tr key={row.poId} className="border-b hover:bg-sky-500/5" style={{ borderColor: 'var(--border-subtle)' }}>
                  <td className="py-2.5 pr-3 font-mono-num font-semibold text-sky-500">{row.poId}</td>
                  <td className="py-2.5 pr-3 font-mono-num">{row.date}</td>
                  <td className="py-2.5 pr-3 font-medium">{row.vendorName}</td>
                  <td className="py-2.5 pr-3 font-mono-num">{row.projectId}</td>
                  <td className="py-2.5 pr-3">{row.category}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num">{formatLakhsOrCr(row.spendINR)}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num font-bold text-rose-500">+{formatLakhsOrCr(row.ppvINR)}</td>
                  <td className="py-2.5 pr-3">{row.approvalLevel}</td>
                  <td className="py-2.5">{row.buyer}</td>
                </tr>
              ))}
              {(exceptionTab === 'ppv' ? highPpvList : emergList).length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                    No high-value exceptions match the current filter slice.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
