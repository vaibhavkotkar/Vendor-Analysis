import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  LabelList,
} from 'recharts';
import { Award, Search, ShieldAlert, X, Download } from 'lucide-react';
import { DATA, formatCr, getFilteredVendors, getFilteredDefectReasons, computeFilteredSnapshot } from '../data/dataService';
import type { GlobalFilters, VendorRecord } from '../types/analytics';

interface VendorsPageProps {
  filters: GlobalFilters;
}

export const VendorsPage: React.FC<VendorsPageProps> = ({ filters }) => {
  const [search, setSearch] = useState('');
  const [bandFilter, setBandFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'spendCr' | 'compositeScore' | 'otifPct' | 'ppvCr' | 'incidents'>('spendCr');
  const [selectedVendor, setSelectedVendor] = useState<VendorRecord | null>(null);

  const baseVendors = getFilteredVendors(filters);
  const defectReasons = getFilteredDefectReasons(filters);
  const snap = computeFilteredSnapshot(filters);

  const bandCounts = useMemo(() => {
    const counts = {
      'Preferred Partner': 0,
      'Standard Active': 0,
      'Conditional Watchlist': 0,
      'Auto-Hold & Blacklist Review': 0,
    };
    baseVendors.forEach((v) => {
      if (v.governanceBand in counts) counts[v.governanceBand as keyof typeof counts]++;
    });
    return counts;
  }, [baseVendors]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseVendors
      .filter((v) => {
        if (bandFilter !== 'ALL' && v.governanceBand !== bandFilter) return false;
        if (!q) return true;
        return (
          v.id.toLowerCase().includes(q) ||
          v.name.toLowerCase().includes(q) ||
          v.category.toLowerCase().includes(q) ||
          v.city.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'incidents' || sortBy === 'ppvCr') return b[sortBy] - a[sortBy];
        return b[sortBy] - a[sortBy];
      });
  }, [baseVendors, search, bandFilter, sortBy]);

  const exportScorecard = () => {
    const header = 'Vendor_ID,Vendor_Name,Tier,Category,Region,Status,Spend_Cr,PPV_Cr,OTIF_Pct,Quality,Audit_Score,Composite_Score,Governance_Band\n';
    const body = rows
      .map(
        (v) =>
          `${v.id},"${v.name}",${v.tier},"${v.category}",${v.region},${v.status},${v.spendCr},${v.ppvCr},${v.otifPct},${v.avgQuality},${v.avgAuditScore},${v.compositeScore},"${v.governanceBand}"`,
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vendor_composite_scorecards.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">Dynamic Vendor Scorecard & Reliability</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            BRD Section 3.1 Composite Index = 0.30×OTIF + 0.25×Quality + 0.25×Price Adherence + 0.20×Site Audit Score
          </p>
        </div>
        <button
          onClick={exportScorecard}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-500 text-white hover:bg-sky-600 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" /> Export {rows.length} Scorecards
        </button>
      </div>

      {/* Governance Band Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { band: 'Preferred Partner', range: '85–100 pts', count: bandCounts['Preferred Partner'], color: 'text-emerald-500', border: 'border-emerald-500/30', bg: 'bg-emerald-500/10' },
          { band: 'Standard Active', range: '70–84 pts', count: bandCounts['Standard Active'], color: 'text-sky-500', border: 'border-sky-500/30', bg: 'bg-sky-500/10' },
          { band: 'Conditional Watchlist', range: '55–69 pts', count: bandCounts['Conditional Watchlist'], color: 'text-amber-500', border: 'border-amber-500/30', bg: 'bg-amber-500/10' },
          { band: 'Auto-Hold & Blacklist Review', range: '< 55 pts', count: bandCounts['Auto-Hold & Blacklist Review'], color: 'text-rose-500', border: 'border-rose-500/30', bg: 'bg-rose-500/10' },
        ].map((b) => (
          <button
            key={b.band}
            onClick={() => setBandFilter(bandFilter === b.band ? 'ALL' : b.band)}
            className={`surface-card rounded-2xl p-4 text-left transition hover:-translate-y-0.5 cursor-pointer border ${
              bandFilter === b.band ? b.border : ''
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${b.bg} ${b.color}`}>{b.range}</span>
              <Award className={`h-4 w-4 ${b.color}`} />
            </div>
            <div className="text-2xl font-display font-extrabold font-mono-num">{b.count} Vendors</div>
            <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {b.band}
            </div>
          </button>
        ))}
      </div>

      {/* Defect Root Causes Chart */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display text-base font-bold">Material Rejection & Defect Root Causes (FR-04 / QA Gate)</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Rejected units across {snap.poCount.toLocaleString('en-IN')} filtered POs (Rejection rate: {snap.rejRatePct}%)
            </p>
          </div>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={defectReasons} layout="vertical" margin={{ left: 6, right: 54 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} />
              <YAxis type="category" dataKey="reason" width={160} tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-strong)',
                  borderRadius: 12,
                  color: 'var(--text-primary)',
                  fontSize: 12,
                }}
              />
              <Bar dataKey="rejectedQty" name="Rejected Qty" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                <LabelList dataKey="rejectedQty" position="right" formatter={(v: number) => v.toLocaleString('en-IN')} style={{ fontSize: 11, fontWeight: 700, fill: 'var(--text-primary)' }} />
                {defectReasons.map((_, i) => (
                  <Cell key={i} fill={['#f43f5e', '#f59e0b', '#fb7185', '#38bdf8', '#a78bfa', '#10b981'][i % 6]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Vendor Table */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Vendor ID, name, city, or category..."
              className="w-full pl-9 pr-3 py-2 rounded-xl text-xs border outline-none"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span style={{ color: 'var(--text-muted)' }}>Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-xl px-3 py-2 border outline-none cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="spendCr">Highest Spend</option>
              <option value="compositeScore">Composite Score</option>
              <option value="otifPct">OTIF %</option>
              <option value="ppvCr">Highest PPV Leakage</option>
              <option value="incidents">Most Safety Incidents</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[540px]">
          <table className="w-full text-xs">
            <thead className="sticky top-0 z-10" style={{ backgroundColor: 'var(--bg-card)' }}>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
                <th className="py-2.5 pr-3">Rank</th>
                <th className="py-2.5 pr-3">Vendor</th>
                <th className="py-2.5 pr-3">Tier</th>
                <th className="py-2.5 pr-3">Category</th>
                <th className="py-2.5 pr-3 text-right">Spend</th>
                <th className="py-2.5 pr-3 text-right">PPV</th>
                <th className="py-2.5 pr-3 text-right">OTIF %</th>
                <th className="py-2.5 pr-3 text-right">Quality</th>
                <th className="py-2.5 pr-3 text-right">Audit</th>
                <th className="py-2.5 pr-3 text-right">Composite</th>
                <th className="py-2.5">Status / Band</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 100).map((v) => (
                <tr
                  key={v.id}
                  onClick={() => setSelectedVendor(v)}
                  className="border-b hover:bg-sky-500/10 cursor-pointer transition-colors"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <td className="py-2.5 pr-3 font-mono-num">#{v.rank}</td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold flex items-center gap-1.5">
                      <span>{v.name}</span>
                      {v.msme && <span className="px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-500 text-[10px]">MSME</span>}
                      {v.fr08Alert && (
                        <span title="FR-08 Risk Alert">
                          <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
                        </span>
                      )}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {v.id} • {v.city}, {v.region}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">{v.tier.replace(' Strategic', '').replace(' Preferred', '').replace(' Standard', '').replace(' Ad-hoc', '')}</td>
                  <td className="py-2.5 pr-3 max-w-[160px] truncate">{v.category}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num font-semibold">{formatCr(v.spendCr)}</td>
                  <td className={`py-2.5 pr-3 text-right font-mono-num ${v.ppvCr > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {formatCr(v.ppvCr, true)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono-num">{v.otifPct}%</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num">{v.avgQuality}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num">{v.avgAuditScore}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num font-extrabold">{v.compositeScore}</td>
                  <td className="py-2.5">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        v.compositeScore >= 85
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : v.compositeScore >= 70
                            ? 'bg-sky-500/15 text-sky-500'
                            : v.compositeScore >= 55
                              ? 'bg-amber-500/15 text-amber-500'
                              : 'bg-rose-500/15 text-rose-500'
                      }`}
                    >
                      {v.governanceBand}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 100 && (
            <div className="text-center py-3 text-xs" style={{ color: 'var(--text-muted)' }}>
              Showing top 100 of {rows.length} matching vendors — refine search or export CSV for all rows
            </div>
          )}
        </div>
      </div>

      {/* Vendor Detail Modal */}
      {selectedVendor && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setSelectedVendor(null)}>
          <div
            className="surface-card rounded-3xl max-w-2xl w-full p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono-num text-sky-500 font-bold">
                  {selectedVendor.id} • Rank #{selectedVendor.rank} ({selectedVendor.spendSharePct}% Share)
                </div>
                <h3 className="font-display text-xl font-extrabold">{selectedVendor.name}</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {selectedVendor.tier} • {selectedVendor.category} • {selectedVendor.city}, {selectedVendor.state} ({selectedVendor.region})
                </p>
              </div>
              <button onClick={() => setSelectedVendor(null)} className="p-2 rounded-xl surface-elevated cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Composite Score', val: `${selectedVendor.compositeScore} / 100` },
                { label: 'PO Spend', val: formatCr(selectedVendor.spendCr) },
                { label: 'PPV Leakage', val: formatCr(selectedVendor.ppvCr, true) },
                { label: 'OTIF %', val: `${selectedVendor.otifPct}%` },
                { label: 'Avg Quality', val: `${selectedVendor.avgQuality} / 100` },
                { label: 'Site Audit Score', val: `${selectedVendor.avgAuditScore} / 100` },
                { label: 'Safety Incidents', val: `${selectedVendor.incidents}` },
                { label: 'Outstanding AP', val: formatCr(selectedVendor.outstandingCr) },
              ].map((m) => (
                <div key={m.label} className="surface-elevated rounded-xl p-3">
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{m.label}</div>
                  <div className="font-mono-num font-bold text-sm mt-0.5">{m.val}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg surface-elevated">Status: <strong>{selectedVendor.status}</strong></span>
              <span className="px-2.5 py-1 rounded-lg surface-elevated">Terms: <strong>Net {selectedVendor.paymentTerms}d</strong> (Actual DPO: {selectedVendor.dpo}d)</span>
              <span className="px-2.5 py-1 rounded-lg surface-elevated">ISO 9001: <strong>{selectedVendor.iso9001 ? 'Yes' : 'No'}</strong></span>
              <span className="px-2.5 py-1 rounded-lg surface-elevated">MSME: <strong>{selectedVendor.msme ? 'Yes' : 'No'}</strong></span>
              <span className="px-2.5 py-1 rounded-lg surface-elevated">Retention Held: <strong>{formatCr(selectedVendor.retentionCr)}</strong></span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
