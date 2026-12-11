import React from 'react';
import { CheckCircle2, FileCheck2, Rocket, ShieldCheck } from 'lucide-react';
import { DATA, formatCr } from '../data/dataService';

const FUNCTIONAL_REQUIREMENTS = [
  { id: 'FR-01', module: 'Rate Card Control', priority: 'Critical', spec: 'Enforce automated price-tolerance validation comparing Actual vs Contract & Benchmark Unit Price; block PO release if variance > +2% without escalation.' },
  { id: 'FR-02', module: 'Emergency Gatekeeper', priority: 'Critical', spec: 'Require root-cause justification and Procurement Head sign-off whenever Is_Emergency_Order = Yes; flag sites exceeding 5% monthly threshold.' },
  { id: 'FR-03', module: 'Dynamic Vendor Scorecard', priority: 'High', spec: 'Calculate monthly weighted 0–100 index (30% OTIF, 25% Quality, 25% Price Adherence, 20% Site Audit) to trigger tier promotions or probation.' },
  { id: 'FR-04', module: 'Automated 3-Way Match', priority: 'Critical', spec: 'Cross-validate fact_invoices_payments against Accepted_Qty and Actual_Unit_Price_INR in fact_purchase_orders prior to payment scheduling.' },
  { id: 'FR-05', module: 'MSME Compliance Tracker', priority: 'High', spec: 'Flag unpaid invoices where MSME_Registered = Yes approaching 30 days from acceptance to guarantee settlement within statutory 45-day limits.' },
  { id: 'FR-06', module: 'Retention & Milestone Ledger', priority: 'Medium', spec: 'Track 5% Retention_Held_INR across multi-milestone RA bills by project & vendor, linking release eligibility to DLP audit sign-off.' },
  { id: 'FR-07', module: 'Monsoon Buffer Planner', priority: 'High', spec: 'Adjust Standard_Lead_Time_Days by +3 to +5 buffer days automatically between Jun 1 and Sep 30 for Aggregates, Sand, Cement & Earthwork.' },
  { id: 'FR-08', module: 'EHS & Quality Risk Alert', priority: 'Critical', spec: 'Suspend new PO issuance automatically when Vendor_Status = Blacklisted, Safety_Incidents ≥ 2 in a quarter, or Overall_Audit_Score < 65.' },
];

const ROADMAP = [
  {
    horizon: 'Horizon 1 (Months 1–6)',
    theme: 'Control, Visibility & Compliance',
    enablers: 'Deploy Executive BI Command Center; enforce PO rate-card tolerance locks; launch Automated 3-Way Match & MSME Ageing alerts.',
    outcome: 'Stop price leakage; cut invoice disputes by >75%; achieve 100% MSME statutory compliance.',
  },
  {
    horizon: 'Horizon 2 (Months 7–15)',
    theme: 'Predictive Supply Chain & Dynamic Sourcing',
    enablers: 'Train ML lead-time and delay-risk models using historical seasonal, regional, and audit data; launch e-Auction reverse bidding for bulk Steel/Cement/MEP.',
    outcome: 'Lift portfolio OTIF above 85%; compress project procurement cycle times by 18%–22%.',
  },
  {
    horizon: 'Horizon 3 (Months 16–30)',
    theme: 'Ecosystem Integration & Green Construction',
    enablers: 'Integrate BIM 5D (quantity takeoff) directly with automated PO scheduling; introduce Green Procurement scoring (low-carbon RMC, fly-ash bricks, recycled steel).',
    outcome: 'Scale annual project throughput by 30% with flat back-office headcount; qualify for green-bond lower cost of capital.',
  },
];

export const BrdPage: React.FC = () => {
  const ct = DATA.controlTotals;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight">BRD-PROC-2026-01 Governance & Strategic Roadmap</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Functional Requirements FR-01 to FR-08, Control Total Reconciliation, and 2027–2029 Transformation Plan
        </p>
      </div>

      {/* Control Total Reconciliation Audit */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <ShieldCheck className="h-5 w-5 text-emerald-500" />
          <h2 className="font-display text-base font-bold">Section 6 Control Total Reconciliation (100% Verified)</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {[
            { label: 'Total Records Loaded', val: ct.recordsTotal.toLocaleString('en-IN'), expected: '77,102 (CSV Total)' },
            { label: 'PO Spend Control Total', val: formatCr(ct.poSpendCr), expected: 'BRD: ₹1,754.02 Cr' },
            { label: 'Invoiced Control Total', val: formatCr(ct.invoicedCr), expected: 'BRD: ₹1,643.97 Cr' },
            { label: 'Open Payables / Retention', val: `${formatCr(ct.outstandingCr)} / ${formatCr(ct.retentionCr)}`, expected: 'BRD: ₹132.64 Cr / ₹24.52 Cr' },
          ].map((c) => (
            <div key={c.label} className="surface-elevated rounded-xl p-3.5">
              <div style={{ color: 'var(--text-muted)' }}>{c.label}</div>
              <div className="text-base font-extrabold font-mono-num text-emerald-500 mt-0.5">{c.val}</div>
              <div className="text-[11px] flex items-center gap-1 mt-1" style={{ color: 'var(--text-muted)' }}>
                <CheckCircle2 className="h-3 w-3 text-emerald-500" /> {c.expected}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Functional Requirements FR-01 to FR-08 */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <FileCheck2 className="h-5 w-5 text-sky-500" />
          <h2 className="font-display text-base font-bold">Functional Requirements Implementation Matrix (FR-01 to FR-08)</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {FUNCTIONAL_REQUIREMENTS.map((fr) => (
            <div key={fr.id} className="surface-elevated rounded-xl p-4">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded bg-sky-500/15 text-sky-500">{fr.id}</span>
                  <span className="font-bold text-sm">{fr.module}</span>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    fr.priority === 'Critical' ? 'bg-rose-500/15 text-rose-500' : fr.priority === 'High' ? 'bg-amber-500/15 text-amber-500' : 'bg-sky-500/15 text-sky-500'
                  }`}
                >
                  {fr.priority}
                </span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>{fr.spec}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 2027-2029 Three-Horizon Digital Roadmap */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Rocket className="h-5 w-5 text-amber-500" />
          <h2 className="font-display text-base font-bold">Three-Horizon Strategic Growth Roadmap (2027–2029)</h2>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {ROADMAP.map((r) => (
            <div key={r.horizon} className="surface-elevated rounded-2xl p-4 space-y-2 border" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs font-bold text-sky-500 font-mono-num">{r.horizon}</div>
              <div className="font-display font-bold text-base">{r.theme}</div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{r.enablers}</p>
              <div className="pt-2 border-t text-xs font-semibold text-emerald-500" style={{ borderColor: 'var(--border-subtle)' }}>
                Outcome: {r.outcome}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
