import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
  LabelList,
} from 'recharts';
import { CloudRain, HardHat, Search, ShieldAlert } from 'lucide-react';
import {
  formatCr,
  getFilteredProjects,
  getFilteredVendors,
  computeFilteredSnapshot,
  getFilteredAuditOutcomes,
} from '../data/dataService';
import type { GlobalFilters } from '../types/analytics';

interface RiskPageProps {
  filters: GlobalFilters;
}

export const RiskPage: React.FC<RiskPageProps> = ({ filters }) => {
  const [search, setSearch] = useState('');
  const snap = computeFilteredSnapshot(filters);
  const auditOutcomes = getFilteredAuditOutcomes(filters);
  const fr08Vendors = getFilteredVendors(filters).filter((v) => v.fr08Alert);

  const projects = getFilteredProjects(filters).filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return p.id.toLowerCase().includes(q) || p.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q) || p.type.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight">Projects, Monsoon Impact & Site EHS Governance</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          {projects.length} matching construction sites, FR-07 Monsoon Buffer Planner (Jun–Sep), and FR-08 EHS Auto-Hold Alerts
        </p>
      </div>

      {/* Monsoon Comparison + Audit Outcomes */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="surface-card rounded-2xl p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <CloudRain className="h-5 w-5 text-sky-500" />
              <div>
                <h2 className="font-display text-base font-bold">Monsoon (Jun–Sep) vs Non-Monsoon Delay Days by Category</h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Delay probability rises from {snap.nonMonsoonDelayProbPct}% to {snap.monsoonDelayProbPct}% during monsoon • Monsoon OTIF: {snap.monsoonOtifPct}%
                </p>
              </div>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={snap.categories.slice(0, 6)} margin={{ top: 18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 10, fill: 'var(--chart-tick)' }}
                  tickFormatter={(v: string) => v.split(' ')[0].replace(',', '')}
                />
                <YAxis tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} unit="d" />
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
                <Bar dataKey="monsoonAvgDelay" name="Monsoon Avg Delay (Days)" fill="#38bdf8" radius={[5, 5, 0, 0]} isAnimationActive={false}>
                  <LabelList dataKey="monsoonAvgDelay" position="top" formatter={(v: number) => `${v}d`} style={{ fontSize: 10, fontWeight: 700, fill: '#38bdf8' }} />
                </Bar>
                <Bar dataKey="nonMonsoonAvgDelay" name="Non-Monsoon Avg Delay (Days)" fill="#94a3b8" radius={[5, 5, 0, 0]} isAnimationActive={false}>
                  <LabelList dataKey="nonMonsoonAvgDelay" position="top" formatter={(v: number) => `${v}d`} style={{ fontSize: 10, fontWeight: 700, fill: 'var(--text-muted)' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <HardHat className="h-4 w-4 text-amber-500" />
              <h2 className="font-display text-base font-bold">Site Audit Outcomes ({snap.auditCount.toLocaleString('en-IN')})</h2>
            </div>
            <p className="text-xs mb-2" style={{ color: 'var(--text-muted)' }}>
              Avg Score: {snap.avgAuditScore}/100 • Total Incidents: {snap.totalIncidents}
            </p>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={auditOutcomes} layout="vertical" margin={{ left: 6, right: 44 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} />
                  <YAxis
                    type="category"
                    dataKey="outcome"
                    width={118}
                    tick={{ fontSize: 10, fill: 'var(--chart-tick)' }}
                    tickFormatter={(v: string) => v.split(' - ')[0]}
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
                  <Bar dataKey="count" name="Audits" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                    <LabelList dataKey="pct" position="right" formatter={(v: number) => `${v}%`} style={{ fontSize: 11, fontWeight: 700, fill: 'var(--text-primary)' }} />
                    {auditOutcomes.map((_, i) => (
                      <Cell key={i} fill={['#10b981', '#f59e0b', '#f43f5e'][i % 3]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="space-y-2 text-xs">
            {auditOutcomes.map((ao, i) => (
              <div key={ao.outcome} className="flex items-center justify-between surface-elevated rounded-xl px-3 py-2">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ['#10b981', '#f59e0b', '#f43f5e'][i % 3] }} />
                  <span className="font-medium">{ao.outcome}</span>
                </span>
                <span className="font-mono-num font-bold">{ao.pct}% ({ao.incidents} inc.)</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* FR-08 Risk Triggered Vendors */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <ShieldAlert className="h-4 w-4 text-rose-500" />
          <h2 className="font-display text-base font-bold">
            FR-08 EHS & Quality Auto-Suspension Watchlist ({fr08Vendors.length} Triggered Vendors in Slice)
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {fr08Vendors.slice(0, 9).map((v) => (
            <div key={v.id} className="surface-elevated rounded-xl p-3.5 border border-rose-500/25">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-xs truncate pr-2">{v.name}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-500 shrink-0">
                  {v.status}
                </span>
              </div>
              <div className="text-[11px] mb-2" style={{ color: 'var(--text-muted)' }}>
                {v.id} • {v.category} • {v.region}
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-num">
                <div>Spend: <strong>{formatCr(v.spendCr)}</strong></div>
                <div>Audit: <strong className="text-rose-500">{v.avgAuditScore}</strong></div>
                <div>Incidents: <strong className="text-rose-500">{v.incidents}</strong></div>
              </div>
            </div>
          ))}
          {fr08Vendors.length === 0 && (
            <div className="col-span-full text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
              No FR-08 risk-triggered vendors in the active filter slice.
            </div>
          )}
        </div>
      </div>

      {/* Projects Portfolio Table */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-base font-bold">Project Portfolio Budget Burn & Supply Health ({projects.length})</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Contract budget vs PO spend, OTIF, PPV, and retention across filtered sites
            </p>
          </div>
          <div className="relative w-64">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search project, city, type..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl text-xs border outline-none"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[460px]">
          <table className="w-full text-xs">
            <thead className="sticky top-0" style={{ backgroundColor: 'var(--bg-card)' }}>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
                <th className="py-2.5 pr-3">Project</th>
                <th className="py-2.5 pr-3">Type / City</th>
                <th className="py-2.5 pr-3">PM</th>
                <th className="py-2.5 pr-3 text-right">Budget</th>
                <th className="py-2.5 pr-3 text-right">PO Spend</th>
                <th className="py-2.5 pr-3 text-right">Burn %</th>
                <th className="py-2.5 pr-3 text-right">OTIF %</th>
                <th className="py-2.5 pr-3 text-right">Audit</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id} className="border-b hover:bg-sky-500/5" style={{ borderColor: 'var(--border-subtle)' }}>
                  <td className="py-2.5 pr-3 font-semibold">{p.name}</td>
                  <td className="py-2.5 pr-3" style={{ color: 'var(--text-muted)' }}>{p.type} • {p.city}</td>
                  <td className="py-2.5 pr-3">{p.manager}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num">{formatCr(p.budgetCr)}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num font-semibold">{formatCr(p.spendCr)}</td>
                  <td className={`py-2.5 pr-3 text-right font-mono-num font-bold ${p.budgetBurnPct > 95 ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {p.budgetBurnPct}%
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono-num">{p.otifPct}%</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num">{p.avgAuditScore}</td>
                  <td className="py-2.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold surface-elevated">
                      {p.status}
                    </span>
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
