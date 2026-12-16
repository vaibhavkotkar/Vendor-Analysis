import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LabelList,
} from 'recharts';
import { Clock, FileWarning, Landmark, ShieldCheck } from 'lucide-react';
import {
  DATA,
  formatCr,
  formatLakhsOrCr,
  computeFilteredSnapshot,
  getFilteredAgeingBuckets,
  getFilteredDiscrepancyReasons,
  matchesDateStr,
} from '../data/dataService';
import type { GlobalFilters } from '../types/analytics';

interface FinancePageProps {
  filters: GlobalFilters;
}

export const FinancePage: React.FC<FinancePageProps> = ({ filters }) => {
  const snap = computeFilteredSnapshot(filters);
  const openBuckets = getFilteredAgeingBuckets(filters);
  const discrepancyReasons = getFilteredDiscrepancyReasons(filters);
  const filteredExceptions = DATA.exceptions.invoiceExceptions.filter((inv) => {
    if (!matchesDateStr(inv.invoiceDate, filters)) return false;
    if (filters.region !== 'ALL' && inv.region !== filters.region) return false;
    if (filters.category !== 'ALL' && inv.category !== filters.category) return false;
    if (filters.tier !== 'ALL' && inv.vendorTier !== filters.tier) return false;
    return true;
  });

  const penaltyDays = (snap.avgDaysWithDiscrepancy - snap.avgDaysWithoutDiscrepancy).toFixed(1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">Accounts Payable, Cash Flow & MSME Compliance</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            FR-04 Automated 3-Way Match, FR-05 Statutory 45-Day MSME Tracker & FR-06 5% Retention Ledger ({snap.invoiceCount.toLocaleString('en-IN')} Invoices)
          </p>
        </div>
      </div>

      {/* Top Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
            <span>Open Accounts Payable</span>
            <Landmark className="h-4 w-4 text-amber-500" />
          </div>
          <div className="text-2xl font-display font-extrabold font-mono-num">{formatCr(snap.outstandingCr)}</div>
          <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            Out of {formatCr(snap.invoicedCr)} invoiced ({formatCr(snap.paidCr)} paid)
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
            <span>5% Retention Held (DLP)</span>
            <ShieldCheck className="h-4 w-4 text-sky-500" />
          </div>
          <div className="text-2xl font-display font-extrabold font-mono-num">{formatCr(snap.retentionCr)}</div>
          <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            TDS Deducted: {formatCr(snap.tdsCr)}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
            <span>MSME Overdue Exposure</span>
            <Clock className="h-4 w-4 text-rose-500" />
          </div>
          <div className="text-2xl font-display font-extrabold font-mono-num text-rose-500">{formatCr(snap.msmeOverdueCr)}</div>
          <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            {snap.msmeOverdueCount.toLocaleString('en-IN')} overdue MSME invoices (&gt;45d statutory risk)
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
            <span>Discrepancy Turnaround Penalty</span>
            <FileWarning className="h-4 w-4 text-amber-500" />
          </div>
          <div className="text-2xl font-display font-extrabold font-mono-num">
            {snap.avgDaysWithDiscrepancy}d <span className="text-sm font-normal opacity-70">vs {snap.avgDaysWithoutDiscrepancy}d</span>
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            +{penaltyDays} extra days when invoice has discrepancy
          </div>
        </div>
      </div>

      {/* Ageing Buckets & Discrepancy Reasons */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="surface-card rounded-2xl p-5">
          <h2 className="font-display text-base font-bold">AP Ageing Buckets (Open Payables & MSME Share)</h2>
          <p className="text-xs mb-4" style={{ color: 'var(--text-muted)' }}>
            Filtered unpaid balances across Not Due and 1–90+ Days Overdue buckets
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={openBuckets} margin={{ top: 18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="bucket"
                  tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                  tickFormatter={(v: string) => v.replace(' Days Overdue', 'd Late')}
                />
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
                <Legend />
                <Bar dataKey="outstandingCr" name="Total Open (₹ Cr)" fill="#38bdf8" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  <LabelList dataKey="outstandingCr" position="top" formatter={(v: number) => `₹${v}`} style={{ fontSize: 10, fontWeight: 700, fill: 'var(--text-primary)' }} />
                </Bar>
                <Bar dataKey="msmeOutstandingCr" name="MSME Open (₹ Cr)" fill="#f43f5e" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  <LabelList dataKey="msmeOutstandingCr" position="top" formatter={(v: number) => `₹${v}`} style={{ fontSize: 10, fontWeight: 700, fill: '#f43f5e' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <h2 className="font-display text-base font-bold">3-Way Match Discrepancy Breakdown (FR-04)</h2>
          <p className="text-xs mb-4" style={{ color: 'var(--text-muted)' }}>
            {snap.kpis[10]?.display} of filtered invoices flagged — root causes blocking automated settlement
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={discrepancyReasons} layout="vertical" margin={{ left: 6, right: 44 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} />
                <YAxis type="category" dataKey="reason" width={145} tick={{ fontSize: 11, fill: 'var(--chart-tick)' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 12,
                    color: 'var(--text-primary)',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" name="Flagged Invoices" fill="#f59e0b" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                  <LabelList dataKey="count" position="right" style={{ fontSize: 11, fontWeight: 700, fill: 'var(--text-primary)' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 3-Way Match & MSME Priority Exception Queue */}
      <div className="surface-card rounded-2xl p-5">
        <h2 className="font-display text-base font-bold mb-1">
          Priority AP Exception & MSME Escalation Queue ({filteredExceptions.length})
        </h2>
        <p className="text-xs mb-4" style={{ color: 'var(--text-muted)' }}>
          Top unpaid invoices matching active filters with 3-way match discrepancies or MSME statutory overdue risk
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th className="py-2.5 pr-3">Invoice ID</th>
                <th className="py-2.5 pr-3">Vendor</th>
                <th className="py-2.5 pr-3">Project</th>
                <th className="py-2.5 pr-3">Due Date</th>
                <th className="py-2.5 pr-3 text-right">Outstanding</th>
                <th className="py-2.5 pr-3 text-right">Overdue</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5">Discrepancy Reason</th>
              </tr>
            </thead>
            <tbody>
              {filteredExceptions.slice(0, 20).map((inv) => (
                <tr key={inv.invoiceId} className="border-b hover:bg-sky-500/5" style={{ borderColor: 'var(--border-subtle)' }}>
                  <td className="py-2.5 pr-3 font-mono-num font-semibold text-sky-500">{inv.invoiceId}</td>
                  <td className="py-2.5 pr-3">
                    <span className="font-medium">{inv.vendorName}</span>
                    {inv.msme && <span className="ml-1.5 px-1.5 py-0.2 rounded bg-rose-500/15 text-rose-500 text-[10px] font-bold">MSME</span>}
                  </td>
                  <td className="py-2.5 pr-3 font-mono-num">{inv.projectId}</td>
                  <td className="py-2.5 pr-3 font-mono-num">{inv.dueDate}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num font-semibold">{formatLakhsOrCr(inv.outstandingINR)}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num text-rose-500 font-bold">{inv.overdueDays}d</td>
                  <td className="py-2.5 pr-3">{inv.status}</td>
                  <td className="py-2.5">{inv.reason === 'None' ? 'MSME Statutory Ageing' : inv.reason}</td>
                </tr>
              ))}
              {filteredExceptions.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                    No invoice exceptions match the current filter slice.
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
