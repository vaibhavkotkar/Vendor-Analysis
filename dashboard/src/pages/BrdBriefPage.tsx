import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Cpu,
  FileText,
  Layers,
  ShieldCheck,
  Target,
  TrendingDown,
  Users,
  ArrowUpRight,
} from 'lucide-react';
import type { NavTab } from '../types/analytics';
import { DATA, formatCr } from '../data/dataService';

interface BrdBriefPageProps {
  onNavigate?: (tab: NavTab) => void;
}

const DIAGNOSTIC_BASELINE = [
  {
    dimension: 'Total PO Spend Volume',
    baseline: '₹1,754.02 Cr',
    rootCause: 'Fragmented ordering across Tier-3 & Tier-4 ad-hoc suppliers',
    target: '80%+ Tier-1/Tier-2 Share',
    tone: 'neutral',
  },
  {
    dimension: 'Net Purchase Price Variance (PPV)',
    baseline: '+₹15.90 Cr Leakage',
    rootCause: 'Spot-rate purchases exceeding contracted BOQ rate cards',
    target: '≤ ₹3.50 Cr (−78%)',
    tone: 'critical',
  },
  {
    dimension: 'Emergency / Maverick Orders',
    baseline: '11.8% of POs',
    rootCause: 'Unplanned site requisitions paying 5%–14% urgency premiums',
    target: '≤ 4.0% of POs',
    tone: 'critical',
  },
  {
    dimension: 'Overall OTIF Delivery Rate',
    baseline: '63.5%',
    rootCause: 'Monsoon transit delays (Jun–Sep) & weak Tier-3/4 SLA enforcement',
    target: '≥ 85.0%',
    tone: 'warn',
  },
  {
    dimension: 'Material Rejection Rate',
    baseline: '0.67% of Delivered Qty',
    rootCause: 'Transit damage, grade/spec mismatches, and missing mill test certs',
    target: '≤ 0.25%',
    tone: 'warn',
  },
  {
    dimension: 'Invoice Discrepancy Rate',
    baseline: '7.0% of Invoices',
    rootCause: 'Rate mismatches vs. PO, GRN quantity gaps, and GST/E-Way errors',
    target: '≤ 1.5%',
    tone: 'warn',
  },
  {
    dimension: 'Outstanding Payables & Retention',
    baseline: '₹132.64 Cr / ₹24.52 Cr',
    rootCause: 'Manual ageing tracking & delayed defect-liability retention releases',
    target: '100% Automated Ageing',
    tone: 'good',
  },
];

const STAKEHOLDERS = [
  {
    role: 'Chief Procurement Officer (CPO)',
    responsibility: 'Category strategy, annual rate contracts, vendor tiering',
    outputs: 'Spend Pareto (80/20), PPV leakage by category, Vendor Scorecard',
  },
  {
    role: 'Chief Financial Officer (CFO)',
    responsibility: 'Working capital, DPO optimization, retention & TDS compliance',
    outputs: 'AP Ageing buckets, MSME overdue alerts, Retention liability ledger',
  },
  {
    role: 'Project Managers (60 Sites)',
    responsibility: 'Site execution continuity, BOQ budget adherence, quality control',
    outputs: 'Project budget burn, open PO transit tracker, material rejection logs',
  },
  {
    role: 'Accounts Payable & Audit Leads',
    responsibility: '3-way invoice matching (PO–GRN–Invoice) & site EHS compliance',
    outputs: 'Discrepancy exception queue, safety incident vs. vendor risk matrix',
  },
];

const FR_SUMMARY = [
  { id: 'FR-01', name: 'Rate Card Control', priority: 'Critical', brief: 'Block PO release if Actual vs Contract/Benchmark unit price exceeds +2% without escalation.' },
  { id: 'FR-02', name: 'Emergency Gatekeeper', priority: 'Critical', brief: 'Mandate root-cause & Procurement Head sign-off on emergency POs; flag sites >5%/month.' },
  { id: 'FR-03', name: 'Dynamic Vendor Scorecard', priority: 'High', brief: 'Monthly 0–100 weighted index (30% OTIF, 25% Quality, 25% Price, 20% Audit) driving tiering.' },
  { id: 'FR-04', name: 'Automated 3-Way Match', priority: 'Critical', brief: 'Validate invoices against Accepted_Qty and Actual_Unit_Price_INR before payment scheduling.' },
  { id: 'FR-05', name: 'MSME Compliance Tracker', priority: 'High', brief: 'Flag unpaid MSME invoices approaching 30 days to enforce ≤45-day statutory settlement.' },
  { id: 'FR-06', name: 'Retention & Milestone Ledger', priority: 'Medium', brief: 'Track 5% Retention_Held_INR across RA milestones, linking release to DLP audit sign-off.' },
  { id: 'FR-07', name: 'Monsoon Buffer Planner', priority: 'High', brief: 'Auto-add +3 to +5 lead-time days (Jun 1–Sep 30) for Aggregates, Sand, Cement & Earthwork.' },
  { id: 'FR-08', name: 'EHS & Quality Risk Alert', priority: 'Critical', brief: 'Auto-suspend POs if Vendor_Status = Blacklisted, Safety_Incidents ≥ 2/quarter, or Audit < 65.' },
];

const NFR_LIST = [
  {
    code: 'NFR-01',
    title: 'Data Latency & Refresh',
    detail: 'Transactional PO, GRN, and invoice feeds must synchronize into the analytical warehouse every 4 hours during site operating windows (07:00–21:00 IST).',
  },
  {
    code: 'NFR-02',
    title: 'Referential Integrity & Audit Trail',
    detail: 'Zero orphan keys permitted across Vendor_ID, Project_ID, Item_ID, and PO_ID; every price override or approval bypass must log user ID, timestamp, and justification.',
  },
  {
    code: 'NFR-03',
    title: 'Role-Based Access Control',
    detail: 'Site Project Managers view data restricted to their assigned Project_ID; CPO, CFO, and Corporate Audit retain enterprise-wide cross-project visibility.',
  },
];

const KPI_FRAMEWORK: {
  id: number;
  pillar: 'Spend & Cost' | 'Vendor & Supply' | 'AP & Cash Flow' | 'Risk & Governance';
  name: string;
  formula: string;
  baseline: string;
  target: string;
  cadence: string;
}[] = [
  { id: 1, pillar: 'Spend & Cost', name: 'Purchase Price Variance (PPV)', formula: 'SUM((Actual_Unit_Price - Contract_Unit_Price) * Ordered_Qty)', baseline: '+₹15.90 Cr', target: '≤ +₹3.50 Cr', cadence: 'Weekly' },
  { id: 2, pillar: 'Spend & Cost', name: 'Contract Compliance Rate', formula: 'SUM(PO_Total WHERE Price_Variance ≤ 0) / SUM(PO_Total)', baseline: '54.2%', target: '≥ 88.0%', cadence: 'Monthly' },
  { id: 3, pillar: 'Spend & Cost', name: 'Maverick / Emergency Spend %', formula: "SUM(PO_Total WHERE Is_Emergency_Order='Yes') / SUM(PO_Total)", baseline: '11.8%', target: '≤ 4.0%', cadence: 'Weekly' },
  { id: 4, pillar: 'Spend & Cost', name: 'Strategic Tier Consolidation', formula: "SUM(PO_Total WHERE Tier IN ('Tier-1','Tier-2')) / SUM(PO_Total)", baseline: '68.4%', target: '≥ 82.0%', cadence: 'Quarterly' },
  { id: 5, pillar: 'Vendor & Supply', name: 'On-Time In-Full (OTIF %)', formula: "COUNT(PO_ID WHERE OTIF_Flag='Yes') / COUNT(OTIF_Flag != 'N/A')", baseline: '63.5%', target: '≥ 85.0%', cadence: 'Weekly' },
  { id: 6, pillar: 'Vendor & Supply', name: 'Average Delivery Delay Days', formula: 'AVG(Delivery_Delay_Days WHERE Delivery_Delay_Days > 0)', baseline: '6.8 Days', target: '≤ 2.5 Days', cadence: 'Weekly' },
  { id: 7, pillar: 'Vendor & Supply', name: 'Material Rejection Rate %', formula: 'SUM(Rejected_Qty) / SUM(Delivered_Qty)', baseline: '0.67%', target: '≤ 0.25%', cadence: 'Monthly' },
  { id: 8, pillar: 'Vendor & Supply', name: 'First-Pass Quality Score', formula: 'AVG(Quality_Score) across closed & partially fulfilled POs', baseline: '81.4 / 100', target: '≥ 90.0 / 100', cadence: 'Monthly' },
  { id: 9, pillar: 'AP & Cash Flow', name: 'Days Payable Outstanding (DPO)', formula: 'AVG(Days_To_Pay) weighted by Paid_Amount_INR', baseline: '46.2 Days', target: '42–48 Days', cadence: 'Monthly' },
  { id: 10, pillar: 'AP & Cash Flow', name: 'Overdue AP Ratio %', formula: 'SUM(Outstanding WHERE Overdue_Days > 0) / SUM(Outstanding)', baseline: '38.4%', target: '≤ 12.0%', cadence: 'Weekly' },
  { id: 11, pillar: 'AP & Cash Flow', name: 'Invoice Discrepancy Rate', formula: "COUNT(Invoice_ID WHERE Discrepancy_Flag='Yes') / COUNT(*)", baseline: '7.0%', target: '≤ 1.5%', cadence: 'Weekly' },
  { id: 12, pillar: 'AP & Cash Flow', name: 'MSME On-Time Payment %', formula: 'COUNT(MSME Invoices Paid ≤ 45d) / COUNT(Total MSME Invoices)', baseline: '74.5%', target: '100.0%', cadence: 'Weekly' },
  { id: 13, pillar: 'AP & Cash Flow', name: 'Retention Reserve Ratio', formula: 'SUM(Retention_Held_INR) / SUM(Invoice_Base_Amount_INR)', baseline: '1.76%', target: 'Audit-Matched', cadence: 'Quarterly' },
  { id: 14, pillar: 'Risk & Governance', name: 'Site Audit Pass Rate %', formula: "COUNT(Audit_Outcome='Pass - Preferred') / COUNT(Audits)", baseline: '58.9%', target: '≥ 80.0%', cadence: 'Monthly' },
  { id: 15, pillar: 'Risk & Governance', name: 'Safety Incident Frequency', formula: 'SUM(Safety_Incidents_Reported) per 100 Vendor Site Audits', baseline: '11.2 / 100', target: '≤ 2.0 / 100', cadence: 'Monthly' },
  { id: 16, pillar: 'Risk & Governance', name: 'Project Budget Burn Ratio', formula: 'SUM(PO_Total_Amount_INR) / SUM(Contract_Budget_INR)', baseline: 'Tracked/Site', target: '≤ 95% Planned', cadence: 'Monthly' },
];

const COST_SAVING_LEVERS = [
  {
    title: '1. Rate-Card Locking & Emergency PO Curbs',
    diagnosis: '11.8% emergency POs pay 5%–14% urgency premiums, driving +₹15.90 Cr unfavorable PPV.',
    action: '14-day rolling site requisitions + quarterly locked rate cards for TMT Steel, Cement & RMC with Tier-1 mills.',
    impact: '₹10.5 Cr – ₹13.0 Cr Savings',
  },
  {
    title: '2. Vendor Rationalization (Tail-Spend Consolidation)',
    diagnosis: 'Tier-3/Tier-4 vendors show lower OTIF, higher defects, and +1.0% to +3.5% higher unit pricing.',
    action: 'Consolidate fragmented tail spend across 12 categories into top 60 Tier-1/Tier-2 suppliers with 2.5%–4% volume rebates.',
    impact: '₹7.0 Cr – ₹9.5 Cr Savings',
  },
  {
    title: '3. Monsoon Supply-Chain Pre-Positioning',
    diagnosis: 'Jun–Sep delivery delay probability rises +14 pp, stalling RCC concreting and earthwork milestones.',
    action: 'Pre-stock non-perishable aggregates, steel & MEP conduits in May; dual-source nearby RMC plants in Q2/Q3.',
    impact: '35%–45% Drop in Monsoon Delays',
  },
  {
    title: '4. Pre-Dispatch QA & Mill Test Cert (MTC) Gate',
    diagnosis: '0.67% material rejections stem from transit damage, grade mismatches, and missing MTCs causing rework.',
    action: 'Mandate digital MTC & third-party cube/tensile test upload prior to gate-entry GRN creation; enforce defect back-charges.',
    impact: '₹2.5 Cr – ₹3.5 Cr Rework Avoided',
  },
  {
    title: '5. Automated 3-Way Match & MSME Fast-Track',
    diagnosis: '7.0% invoice discrepancies stretch payment cycles by +15 to +40 days and risk MSME 45-day compliance penalties.',
    action: 'Deploy OCR + ERP 3-way match on GRN posting + automated weekly payment run for verified MSME invoices (≤30 days).',
    impact: '₹2.5 Cr – ₹5.0 Cr Working Capital Gain',
  },
];

const ML_USE_CASES = [
  {
    title: 'Predictive Delivery Delay Scoring',
    detail: 'Gradient-boosted classification on fact_purchase_orders (Vendor_Tier, Category, Region, PO_Date month, Is_Emergency_Order, 90d delay rate) to flag high-risk POs at creation.',
  },
  {
    title: 'Commodity Price Forecasting & Hedging',
    detail: 'Historical unit-price inflation modeling across 144 BOQ items (2024–2026) vs steel/cement indices to time bulk forward contracts ahead of Q1/Q4 peaks.',
  },
  {
    title: 'Vendor Default & Safety Risk Early-Warning',
    detail: 'Combines declining Safety_Compliance_Score in site audits with rising Rejected_Qty and overdue payables to detect distressed subcontractors early.',
  },
  {
    title: 'Dynamic Discounting Program',
    detail: 'Optional Day-10 early settlement (vs 45–60d terms) for Tier-2/Tier-3 suppliers in exchange for 1.5%–2.0% invoice rebates on surplus treasury cash.',
  },
];

const ROADMAP_BRIEF = [
  { horizon: 'Horizon 1 (Months 1–6)', theme: 'Control, Visibility & Compliance', outcome: 'Stop price leakage; cut invoice disputes >75%; 100% MSME compliance.' },
  { horizon: 'Horizon 2 (Months 7–15)', theme: 'Predictive Supply Chain & Dynamic Sourcing', outcome: 'Lift portfolio OTIF >85%; compress procurement cycle times by 18%–22%.' },
  { horizon: 'Horizon 3 (Months 16–30)', theme: 'Ecosystem Integration & Green Construction', outcome: 'BIM 5D + Green Procurement; scale project throughput +30% with flat headcount.' },
];

export const BrdBriefPage: React.FC<BrdBriefPageProps> = ({ onNavigate }) => {
  const ct = DATA.controlTotals;
  const [pillarFilter, setPillarFilter] = useState<'ALL' | 'Spend & Cost' | 'Vendor & Supply' | 'AP & Cash Flow' | 'Risk & Governance'>('ALL');

  const filteredKpis = useMemo(
    () => (pillarFilter === 'ALL' ? KPI_FRAMEWORK : KPI_FRAMEWORK.filter((k) => k.pillar === pillarFilter)),
    [pillarFilter],
  );

  return (
    <div className="space-y-6">
      {/* Header & Document Control Banner */}
      <div className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-500 mb-2">
              <BookOpen className="h-3.5 w-3.5" />
              Enterprise Procurement & Supply Chain Transformation • Executive Brief
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              Business Requirements Document (BRD) Brief
            </h1>
            <p className="text-xs mt-1 max-w-3xl leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Complete structured brief of{' '}
              <span className="font-semibold">Construction Vendor & Procurement Analytics BRD & KPI Framework.pdf</span>{' '}
              (Sections 1–6): diagnostic baseline, stakeholder governance, FR-01–08 & NFR-01–03, 16 KPIs, ₹22.5–31.0 Cr saving levers, and 2027–2029 AI roadmap.
            </p>
          </div>
          {onNavigate && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => onNavigate('brd')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer border transition hover:opacity-90"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                FR-01–08 & Roadmap <ArrowUpRight className="h-3.5 w-3.5 text-sky-500" />
              </button>
              <button
                onClick={() => onNavigate('data')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer border transition hover:opacity-90"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                6-Table Data Details <ArrowUpRight className="h-3.5 w-3.5 text-emerald-500" />
              </button>
            </div>
          )}
        </div>

        {/* Document Control Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          {[
            { k: 'Document ID', v: 'BRD-PROC-2026-01' },
            { k: 'Data Baseline', v: `Jan 2024–Dec 2026 (${ct.recordsTotal.toLocaleString('en-IN')})` },
            { k: 'Portfolio Scope', v: `${ct.projectCount} Projects / ${ct.vendorCount} Vendors` },
            { k: 'Spend Baseline', v: `${formatCr(ct.poSpendCr)} PO Value` },
            { k: 'Target Audience', v: 'CPO, CFO, Project Controls & BI' },
            { k: 'Status', v: 'Approved for Implementation' },
          ].map((meta) => (
            <div key={meta.k} className="surface-elevated rounded-xl p-3">
              <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
                {meta.k}
              </div>
              <div className="font-bold mt-0.5 text-xs">{meta.v}</div>
            </div>
          ))}
        </div>

        {/* Core Business Opportunity Callout */}
        <div
          className="rounded-xl p-4 border"
          style={{
            borderColor: 'rgba(245, 158, 11, 0.35)',
            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12), rgba(14, 165, 233, 0.08))',
          }}
        >
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-500 mb-1">
            <Target className="h-4 w-4" /> Core Business Opportunity
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Eliminating maverick emergency price premiums (<span className="font-semibold">11.8% of POs</span>), tightening vendor On-Time In-Full (<span className="font-semibold">63.5% → ≥85%</span>), and automating 3-way invoice discrepancy checks can unlock{' '}
            <span className="font-extrabold text-amber-500">₹22.5 Cr to ₹31.0 Cr in direct annual cost savings</span>{' '}
            while accelerating working-capital visibility across <span className="font-semibold">{formatCr(ct.outstandingCr)}</span> in open payables and{' '}
            <span className="font-semibold">{formatCr(ct.retentionCr)}</span> in retention reserves.
          </p>
        </div>
      </div>

      {/* Section 1: Diagnostic Baseline */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <FileText className="h-5 w-5 text-sky-500" />
          <h2 className="font-display text-base font-bold">Section 1 — Executive Summary & 7-Dimension Diagnostic Baseline</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th className="py-2.5 pr-3 font-semibold">Diagnostic Dimension</th>
                <th className="py-2.5 px-3 font-semibold">Current Baseline</th>
                <th className="py-2.5 px-3 font-semibold">Observed Operational Root Cause</th>
                <th className="py-2.5 pl-3 font-semibold">Target State (12 Months)</th>
              </tr>
            </thead>
            <tbody>
              {DIAGNOSTIC_BASELINE.map((row) => (
                <tr key={row.dimension} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                  <td className="py-2.5 pr-3 font-semibold">{row.dimension}</td>
                  <td className="py-2.5 px-3 font-mono-num font-bold whitespace-nowrap">
                    <span
                      className={
                        row.tone === 'critical'
                          ? 'text-rose-500'
                          : row.tone === 'warn'
                          ? 'text-amber-500'
                          : row.tone === 'good'
                          ? 'text-emerald-500'
                          : 'text-sky-500'
                      }
                    >
                      {row.baseline}
                    </span>
                  </td>
                  <td className="py-2.5 px-3" style={{ color: 'var(--text-muted)' }}>
                    {row.rootCause}
                  </td>
                  <td className="py-2.5 pl-3 font-semibold text-emerald-500 whitespace-nowrap">{row.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Objectives, Stakeholders, FR & NFR */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 2.1 & 2.2 Stakeholders */}
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-indigo-500" />
            <h2 className="font-display text-base font-bold">Section 2.1–2.2 — Scope & Stakeholder Personas</h2>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Built atop the 6-table Star Schema (<span className="font-mono-num">dim_vendors</span>,{' '}
            <span className="font-mono-num">dim_projects</span>, <span className="font-mono-num">dim_materials_services</span>,{' '}
            <span className="font-mono-num">fact_purchase_orders</span>, <span className="font-mono-num">fact_invoices_payments</span>,{' '}
            <span className="font-mono-num">fact_vendor_site_audits</span>) to standardize vendor evaluation, stop spend leakage, enforce MSME compliance, and surface predictive site-delay alerts.
          </p>
          <div className="space-y-2.5">
            {STAKEHOLDERS.map((s) => (
              <div key={s.role} className="surface-elevated rounded-xl p-3 text-xs">
                <div className="font-bold text-sky-500">{s.role}</div>
                <div className="mt-1">
                  <span className="font-semibold">Focus:</span>{' '}
                  <span style={{ color: 'var(--text-secondary)' }}>{s.responsibility}</span>
                </div>
                <div className="mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  <span className="font-semibold">Outputs:</span> {s.outputs}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2.3 & 2.4 FR-01..FR-08 Brief & NFR */}
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-emerald-500" />
            <h2 className="font-display text-base font-bold">Section 2.3–2.4 — Functional & Governance Controls</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {FR_SUMMARY.map((fr) => (
              <div key={fr.id} className="surface-elevated rounded-xl p-2.5 text-xs">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="font-mono-num font-bold text-sky-500">{fr.id}: {fr.name}</span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      fr.priority === 'Critical' ? 'bg-rose-500/15 text-rose-500' : fr.priority === 'High' ? 'bg-amber-500/15 text-amber-500' : 'bg-sky-500/15 text-sky-500'
                    }`}
                  >
                    {fr.priority}
                  </span>
                </div>
                <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                  {fr.brief}
                </p>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Non-Functional & Data Governance Requirements
            </div>
            {NFR_LIST.map((nfr) => (
              <div key={nfr.code} className="text-xs leading-relaxed">
                <span className="font-mono-num font-bold text-emerald-500">{nfr.code} ({nfr.title}):</span>{' '}
                <span style={{ color: 'var(--text-secondary)' }}>{nfr.detail}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Section 3: 16 Core KPIs & Scorecard Formula */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-amber-500" />
            <h2 className="font-display text-base font-bold">Section 3 — 16 Core Business KPIs & Vendor Scorecard Formula</h2>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {(['ALL', 'Spend & Cost', 'Vendor & Supply', 'AP & Cash Flow', 'Risk & Governance'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPillarFilter(p)}
                className="px-2.5 py-1 rounded-lg font-semibold cursor-pointer border transition"
                style={{
                  backgroundColor: pillarFilter === p ? 'var(--accent-primary)' : 'var(--bg-input)',
                  color: pillarFilter === p ? '#ffffff' : 'var(--text-secondary)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Scorecard Formula Box */}
        <div className="surface-elevated rounded-xl p-4 space-y-2">
          <div className="text-xs font-bold text-sky-500">Section 3.1 — Composite Vendor Performance Index (0–100 Scale)</div>
          <div className="font-mono-num text-xs p-2.5 rounded-lg border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}>
            Vendor_Score = (0.30 × OTIF_Rate_Pct) + (0.25 × Avg_Quality_Score) + (0.25 × Price_Adherence_Score) + (0.20 × Avg_Overall_Audit_Score)
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] pt-1">
            <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-500 font-semibold">85–100: Preferred Partner (Frame contracts)</div>
            <div className="px-2.5 py-1.5 rounded-lg bg-sky-500/10 text-sky-500 font-semibold">70–84: Standard Active</div>
            <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 text-amber-500 font-semibold">55–69: Conditional Watchlist (CAP)</div>
            <div className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 font-semibold">&lt;55: Auto-Hold & Blacklist Review</div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th className="py-2 pr-2">#</th>
                <th className="py-2 px-2">Pillar</th>
                <th className="py-2 px-2">KPI Name</th>
                <th className="py-2 px-2">Exact Formula / Data Calculation</th>
                <th className="py-2 px-2">BRD Baseline</th>
                <th className="py-2 px-2">Target</th>
                <th className="py-2 pl-2">Cadence</th>
              </tr>
            </thead>
            <tbody>
              {filteredKpis.map((k) => (
                <tr key={k.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                  <td className="py-2 pr-2 font-mono-num font-bold">{k.id}</td>
                  <td className="py-2 px-2 whitespace-nowrap text-[11px]" style={{ color: 'var(--text-muted)' }}>{k.pillar}</td>
                  <td className="py-2 px-2 font-semibold whitespace-nowrap">{k.name}</td>
                  <td className="py-2 px-2 font-mono-num text-[11px]" style={{ color: 'var(--text-secondary)' }}>{k.formula}</td>
                  <td className="py-2 px-2 font-mono-num whitespace-nowrap">{k.baseline}</td>
                  <td className="py-2 px-2 font-mono-num font-bold text-emerald-500 whitespace-nowrap">{k.target}</td>
                  <td className="py-2 pl-2 whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>{k.cadence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 4: 5 Cost-Saving Levers */}
      <div className="surface-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <TrendingDown className="h-5 w-5 text-emerald-500" />
            <h2 className="font-display text-base font-bold">Section 4 — 5 Actionable Cost-Saving & Efficiency Levers</h2>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-500">
            Total Annual Opportunity: ₹22.5 Cr – ₹31.0 Cr
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {COST_SAVING_LEVERS.map((lever) => (
            <div key={lever.title} className="surface-elevated rounded-xl p-4 flex flex-col justify-between gap-2.5 text-xs">
              <div className="space-y-1.5">
                <div className="font-bold text-sm">{lever.title}</div>
                <p style={{ color: 'var(--text-muted)' }}>
                  <span className="font-semibold">Diagnosis:</span> {lever.diagnosis}
                </p>
                <p style={{ color: 'var(--text-secondary)' }}>
                  <span className="font-semibold">Action:</span> {lever.action}
                </p>
              </div>
              <div className="pt-2 border-t font-bold text-emerald-500" style={{ borderColor: 'var(--border-subtle)' }}>
                Estimated Impact: {lever.impact}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Section 5 & 6: Growth Roadmap, ML Use Cases & Implementation Governance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-sky-500" />
            <h2 className="font-display text-base font-bold">Section 5.2 — 4 Advanced Analytics & ML Use Cases</h2>
          </div>
          <div className="space-y-2.5">
            {ML_USE_CASES.map((uc) => (
              <div key={uc.title} className="surface-elevated rounded-xl p-3 text-xs">
                <div className="font-bold text-sky-500">{uc.title}</div>
                <p className="mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {uc.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-amber-500" />
            <h2 className="font-display text-base font-bold">Section 5.1 & 6 — Growth Horizons & Steering Governance</h2>
          </div>
          <div className="space-y-2">
            {ROADMAP_BRIEF.map((r) => (
              <div key={r.horizon} className="surface-elevated rounded-xl p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num font-bold text-sky-500">{r.horizon}</span>
                  <span className="font-semibold">{r.theme}</span>
                </div>
                <div className="mt-1 text-emerald-500 font-medium">{r.outcome}</div>
              </div>
            ))}
          </div>
          <div className="surface-elevated rounded-xl p-3.5 text-xs space-y-1.5 border" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-1.5 font-bold text-emerald-500">
              <ShieldCheck className="h-4 w-4" /> Section 6 — Implementation Governance & Phase-Gate Sign-Off
            </div>
            <p className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Governed by a cross-functional <span className="font-semibold">Procurement Transformation Steering Committee</span> chaired by the{' '}
              <span className="font-semibold">CFO & CPO</span> meeting bi-weekly during Horizon 1. Enterprise rollout across all 60 project sites requires 100% reconciliation against control totals:
            </p>
            <div className="flex flex-wrap gap-3 pt-1 font-mono-num font-bold text-emerald-500">
              <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> PO Spend: {formatCr(ct.poSpendCr)}</span>
              <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Invoiced: {formatCr(ct.invoicedCr)}</span>
              <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Open Payables: {formatCr(ct.outstandingCr)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
