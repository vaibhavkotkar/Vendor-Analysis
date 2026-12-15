import React, { useMemo, useState } from 'react';
import {
  Database,
  Table2,
  KeyRound,
  Link2,
  Search,
  Layers,
  CalendarRange,
  IndianRupee,
  FileSpreadsheet,
  CheckCircle2,
} from 'lucide-react';
import { DATA, formatCr } from '../data/dataService';

interface ColumnMeta {
  name: string;
  type: 'String' | 'Number' | 'Date' | 'Flag';
  role: 'PK' | 'FK' | 'Metric' | 'Attribute' | 'Date';
  sample: string;
  description: string;
}

interface TableMeta {
  id: string;
  filename: string;
  kind: 'Dimension' | 'Fact';
  rows: number;
  grain: string;
  primaryKey: string;
  foreignKeys: string[];
  summary: string;
  columns: ColumnMeta[];
}

const TABLES_META: TableMeta[] = [
  {
    id: 'dim_vendors',
    filename: 'dim_vendors.csv',
    kind: 'Dimension',
    rows: 250,
    grain: '1 row per Registered Construction Vendor / Subcontractor',
    primaryKey: 'Vendor_ID',
    foreignKeys: [],
    summary:
      'Master supplier registry covering Strategic Tier-1 to Ad-hoc Tier-4 vendors, GSTIN, contractual payment terms, ISO 9001 certification, MSME status, risk rating, and annual supply capacity.',
    columns: [
      { name: 'Vendor_ID', type: 'String', role: 'PK', sample: 'VND-0001', description: 'Unique supplier identifier (VND-0001 to VND-0250)' },
      { name: 'Vendor_Name', type: 'String', role: 'Attribute', sample: 'Deccan Logistics & Rentals', description: 'Registered legal/trading name of vendor' },
      { name: 'Primary_Category', type: 'String', role: 'Attribute', sample: 'HVAC & Fire Fighting', description: 'Primary BOQ material or subcontracting specialty' },
      { name: 'Vendor_Tier', type: 'String', role: 'Attribute', sample: 'Tier-1 Strategic', description: 'Tier-1 Strategic, Tier-2 Preferred, Tier-3 Standard, or Tier-4 Ad-hoc' },
      { name: 'City / State / Region', type: 'String', role: 'Attribute', sample: 'Jaipur, Rajasthan (North)', description: 'Supplier headquarters geography across North, South, East, West' },
      { name: 'GSTIN', type: 'String', role: 'Attribute', sample: '08FINCK4733V1Z1', description: '15-character Indian Goods & Services Tax Identification Number' },
      { name: 'Payment_Terms_Days', type: 'Number', role: 'Attribute', sample: '45', description: 'Contractual credit period in days (e.g., 30 / 45 / 60 days)' },
      { name: 'ISO_9001_Certified', type: 'Flag', role: 'Attribute', sample: 'Yes', description: 'Whether vendor holds valid ISO 9001 quality management certification' },
      { name: 'MSME_Registered', type: 'Flag', role: 'Attribute', sample: 'Yes', description: 'Registered under MSME Act (subject to statutory 45-day payment limit)' },
      { name: 'Onboarding_Date', type: 'Date', role: 'Date', sample: '2024-04-15', description: 'Date vendor was approved and onboarded into procurement ERP' },
      { name: 'Risk_Rating', type: 'String', role: 'Attribute', sample: 'Low', description: 'Baseline financial & delivery risk tier (Low / Medium / High)' },
      { name: 'Vendor_Status', type: 'String', role: 'Attribute', sample: 'Active', description: 'Current procurement status: Active, On Hold, or Blacklisted' },
      { name: 'Annual_Capacity_INR_Cr', type: 'Number', role: 'Metric', sample: '109.49', description: 'Estimated annual supply capacity in INR Crores' },
    ],
  },
  {
    id: 'dim_projects',
    filename: 'dim_projects.csv',
    kind: 'Dimension',
    rows: 60,
    grain: '1 row per Construction Project Site',
    primaryKey: 'Project_ID',
    foreignKeys: [],
    summary:
      'Portfolio of 60 construction projects (Residential, Commercial IT Park, Industrial, Highway & Flyover, Hospital, Township) with contract budgets, project managers, timelines, and status.',
    columns: [
      { name: 'Project_ID', type: 'String', role: 'PK', sample: 'PRJ-001', description: 'Unique construction site identifier (PRJ-001 to PRJ-060)' },
      { name: 'Project_Name', type: 'String', role: 'Attribute', sample: 'Kolkata Highway Phase-3 (PRJ-001)', description: 'Project display name and phase code' },
      { name: 'Project_Type', type: 'String', role: 'Attribute', sample: 'Highway & Flyover', description: 'Asset class: Highway, Commercial IT Park, Residential, Hospital, Industrial, Township' },
      { name: 'Site_City / Site_State / Region', type: 'String', role: 'Attribute', sample: 'Kolkata, West Bengal (East)', description: 'Physical construction site city, state, and operating region' },
      { name: 'Project_Manager', type: 'String', role: 'Attribute', sample: 'Deepak Chavan', description: 'Assigned site Project Manager accountable for execution & budgets' },
      { name: 'Contract_Budget_INR', type: 'Number', role: 'Metric', sample: '1008200000.0', description: 'Total approved construction contract budget in Indian Rupees' },
      { name: 'Start_Date', type: 'Date', role: 'Date', sample: '2023-09-08', description: 'Project mobilization start date' },
      { name: 'Planned_End_Date', type: 'Date', role: 'Date', sample: '2025-08-24', description: 'Scheduled project completion date' },
      { name: 'Project_Status', type: 'String', role: 'Attribute', sample: 'Completed', description: 'Execution lifecycle state (In Progress / Completed / Delayed)' },
    ],
  },
  {
    id: 'dim_materials_services',
    filename: 'dim_materials_services.csv',
    kind: 'Dimension',
    rows: 144,
    grain: '1 row per Standardized BOQ Material or Subcontract Item',
    primaryKey: 'Item_ID',
    foreignKeys: [],
    summary:
      'Catalog of 144 construction Bill of Quantities (BOQ) items spanning 12 categories with unit of measure, benchmark standard price, applicable GST slab, and standard delivery lead time.',
    columns: [
      { name: 'Item_ID', type: 'String', role: 'PK', sample: 'ITM-0001', description: 'Unique BOQ item identifier (ITM-0001 to ITM-0144)' },
      { name: 'Item_Name', type: 'String', role: 'Attribute', sample: 'TMT Bar Fe500D 8mm', description: 'Technical description of material or engineering service' },
      { name: 'Category', type: 'String', role: 'Attribute', sample: 'Steel & TMT Bars', description: 'One of 12 standardized construction procurement categories' },
      { name: 'Unit_Of_Measure', type: 'String', role: 'Attribute', sample: 'MT', description: 'Billing unit (MT, Cum, Bag, Sqft, Nos, Day, Lot, etc.)' },
      { name: 'Benchmark_Unit_Price_INR', type: 'Number', role: 'Metric', sample: '58500.0', description: 'Enterprise baseline benchmark unit rate in INR' },
      { name: 'GST_Rate_Pct', type: 'Number', role: 'Attribute', sample: '18', description: 'Applicable Indian GST tax slab (5%, 12%, 18%, or 28%)' },
      { name: 'Standard_Lead_Time_Days', type: 'Number', role: 'Attribute', sample: '5', description: 'Expected standard dispatch & delivery lead time in days' },
    ],
  },
  {
    id: 'fact_purchase_orders',
    filename: 'fact_purchase_orders.csv',
    kind: 'Fact',
    rows: 35000,
    grain: '1 row per Purchase Order (PO)',
    primaryKey: 'PO_ID',
    foreignKeys: ['Project_ID → dim_projects', 'Vendor_ID → dim_vendors', 'Item_ID → dim_materials_services'],
    summary:
      'Transactional PO table (₹1,754.02 Cr total value) capturing ordered/delivered/rejected/accepted quantities, contract vs actual pricing, PPV, GST, OTIF, delivery delays, quality inspection scores, and emergency flags.',
    columns: [
      { name: 'PO_ID', type: 'String', role: 'PK', sample: 'PO-2024-000001', description: 'Unique Purchase Order number' },
      { name: 'PO_Date', type: 'Date', role: 'Date', sample: '2024-01-01', description: 'PO creation/release date (Jan 2024 – Dec 2026)' },
      { name: 'Project_ID / Vendor_ID / Item_ID', type: 'String', role: 'FK', sample: 'PRJ-027 / VND-0153 / ITM-0104', description: 'Foreign keys linking to Project, Vendor, and BOQ Material dimensions' },
      { name: 'Category', type: 'String', role: 'Attribute', sample: 'Paint, Waterproofing & Finishing', description: 'BOQ procurement category for the PO line' },
      { name: 'Ordered / Delivered / Rejected / Accepted_Qty', type: 'Number', role: 'Metric', sample: '34 / 34 / 2 / 32', description: 'Physical fulfillment & GRN inspection quantities' },
      { name: 'Contract_Unit_Price_INR / Actual_Unit_Price_INR', type: 'Number', role: 'Metric', sample: '716.06 / 733.89', description: 'Contracted rate-card unit price vs actual billed PO unit price' },
      { name: 'Price_Variance_INR', type: 'Number', role: 'Metric', sample: '606.22', description: 'Purchase Price Variance: (Actual − Contract Price) × Ordered Qty' },
      { name: 'PO_Base_Amount_INR / GST_Amount_INR / PO_Total_Amount_INR', type: 'Number', role: 'Metric', sample: '24952.26 / 4491.41 / 29443.67', description: 'Taxable base, GST, and gross PO value in INR' },
      { name: 'Expected_Delivery_Date / Actual_Delivery_Date', type: 'Date', role: 'Date', sample: '2024-01-09 / 2024-01-20', description: 'Promised SLA date vs actual site GRN receipt date' },
      { name: 'Delivery_Delay_Days / Delivery_Status', type: 'Number', role: 'Metric', sample: '11.0 (Major Delay >5d)', description: 'Calendar variance in days; positive = late delivery' },
      { name: 'OTIF_Flag', type: 'Flag', role: 'Metric', sample: 'No', description: 'On-Time In-Full flag (Yes / No / N/A for cancelled/open orders)' },
      { name: 'Quality_Score / Defect_Reason', type: 'Number', role: 'Metric', sample: '35.5 / Poor Workmanship', description: '0–100 site inspection quality score and defect cause if rejected' },
      { name: 'PO_Status', type: 'String', role: 'Attribute', sample: 'Partially Fulfilled', description: 'Closed - Fulfilled, Partially Fulfilled, Open - In Transit, or Cancelled' },
      { name: 'Is_Emergency_Order', type: 'Flag', role: 'Attribute', sample: 'No', description: 'Flags maverick/urgent spot orders incurring price premiums' },
      { name: 'Approval_Level / Buyer_Name', type: 'String', role: 'Attribute', sample: 'Site Manager / Nikhil Pawar', description: 'Sign-off authority and purchasing buyer name' },
    ],
  },
  {
    id: 'fact_invoices_payments',
    filename: 'fact_invoices_payments.csv',
    kind: 'Fact',
    rows: 37148,
    grain: '1 row per Vendor Invoice / Milestone RA Bill',
    primaryKey: 'Invoice_ID',
    foreignKeys: ['PO_ID → fact_purchase_orders', 'Vendor_ID → dim_vendors', 'Project_ID → dim_projects'],
    summary:
      'Accounts Payable & cash-flow ledger (₹1,643.97 Cr invoiced, ₹132.64 Cr open payables, ₹24.52 Cr 5% retention) tracking TDS, net payable, settlement turnaround (DPO), ageing buckets, and 3-way match discrepancies.',
    columns: [
      { name: 'Invoice_ID', type: 'String', role: 'PK', sample: 'INV-2024-000001', description: 'Unique supplier tax invoice / RA bill identifier' },
      { name: 'PO_ID / Vendor_ID / Project_ID', type: 'String', role: 'FK', sample: 'PO-2024-000001 / VND-0153 / PRJ-027', description: 'Foreign keys linking bill to Purchase Order, Vendor, and Site' },
      { name: 'Milestone_No', type: 'Number', role: 'Attribute', sample: '1', description: 'Billing milestone sequence number for RA/stage bills' },
      { name: 'Invoice_Date / Due_Date / Payment_Date', type: 'Date', role: 'Date', sample: '2024-01-30 / 2024-03-30 / 2024-03-29', description: 'Bill submission, contractual due date, and actual payment settlement date' },
      { name: 'Invoice_Base_Amount_INR / GST_Amount_INR / Invoice_Gross_Amount_INR', type: 'Number', role: 'Metric', sample: '23484.48 / 4227.21 / 27711.69', description: 'Base, GST, and gross billed invoice amounts' },
      { name: 'Retention_Held_INR / TDS_Deducted_INR', type: 'Number', role: 'Metric', sample: '0.0 / 23.48', description: '5% DLP retention held (Civil/MEP/HVAC/Facade) and TDS tax withheld' },
      { name: 'Net_Payable_INR / Paid_Amount_INR / Outstanding_Amount_INR', type: 'Number', role: 'Metric', sample: '27688.21 / 27688.21 / 0.0', description: 'Net payable after deductions, settled amount, and unpaid open balance' },
      { name: 'Payment_Status / Payment_Mode', type: 'String', role: 'Attribute', sample: 'Paid / NEFT', description: 'Paid, Partially Paid, Overdue, Disputed, or Pending - Within Terms' },
      { name: 'Days_To_Pay / Overdue_Days / Ageing_Bucket', type: 'Number', role: 'Metric', sample: '59.0 / 0 / Settled', description: 'Turnaround days (DPO), overdue duration, and standard ageing bucket' },
      { name: 'Invoice_Discrepancy_Flag / Discrepancy_Reason', type: 'Flag', role: 'Attribute', sample: 'No / None', description: '3-way match exception flag and cause (Rate, GRN Qty, GST, E-Way Bill)' },
    ],
  },
  {
    id: 'fact_vendor_site_audits',
    filename: 'fact_vendor_site_audits.csv',
    kind: 'Fact',
    rows: 4500,
    grain: '1 row per Site Safety & Quality Compliance Audit',
    primaryKey: 'Audit_ID',
    foreignKeys: ['Vendor_ID → dim_vendors', 'Project_ID → dim_projects'],
    summary:
      'Field EHS & quality audit evaluations across 60 sites scoring Safety, Quality Control, Responsiveness, Documentation compliance, reported safety incidents, and audit pass/fail outcomes.',
    columns: [
      { name: 'Audit_ID', type: 'String', role: 'PK', sample: 'AUD-00001', description: 'Unique site audit record identifier' },
      { name: 'Audit_Date', type: 'Date', role: 'Date', sample: '2024-01-01', description: 'Date site compliance inspection was conducted' },
      { name: 'Vendor_ID / Project_ID', type: 'String', role: 'FK', sample: 'VND-0018 / PRJ-058', description: 'Supplier and site evaluated during the audit' },
      { name: 'Safety_Compliance_Score', type: 'Number', role: 'Metric', sample: '77.7', description: '0–100 site PPE, scaffolding & EHS adherence score' },
      { name: 'Quality_Control_Score', type: 'Number', role: 'Metric', sample: '92.7', description: '0–100 workmanship, testing & material storage quality score' },
      { name: 'Responsiveness_Score', type: 'Number', role: 'Metric', sample: '87.1', description: '0–100 site coordination and issue resolution speed score' },
      { name: 'Documentation_Compliance_Score', type: 'Number', role: 'Metric', sample: '79.8', description: '0–100 statutory labor, MTC & test-log documentation score' },
      { name: 'Overall_Audit_Score', type: 'Number', role: 'Metric', sample: '84.5', description: 'Weighted 0–100 composite site audit score (<65 triggers FR-08 alert)' },
      { name: 'Safety_Incidents_Reported', type: 'Number', role: 'Metric', sample: '0', description: 'Count of safety incidents / near-misses recorded during period' },
      { name: 'Audit_Outcome', type: 'String', role: 'Attribute', sample: 'Pass - Preferred', description: 'Pass - Preferred, Conditional Pass - Action Plan, or Fail - Warning Issued' },
    ],
  },
];

const ANALYTICAL_DOMAINS = [
  {
    code: 'A',
    title: 'Spend & Cost Optimization',
    points: [
      'Total Procurement Spend vs Project Contract Budgets (Budget Utilization %)',
      'Purchase Price Variance (PPV) = (Actual_Unit_Price − Contract_Unit_Price) × Ordered_Qty',
      'Maverick / Emergency Spend % and urgency premium vs planned orders',
      'Vendor Concentration Risk (Pareto 80/20: Top 20% vendors driving spend)',
      'Commodity inflation trends (2024 vs 2025 vs 2026) for Steel, Cement & Aggregates',
    ],
  },
  {
    code: 'B',
    title: 'Vendor Performance & Supply Chain Reliability',
    points: [
      'OTIF % (On-Time In-Full Delivery Rate) by Vendor Tier, Category & Region',
      'Average Delivery Delay Days comparing Monsoon (Jun–Sep) vs Non-Monsoon seasons',
      'Material Rejection Rate % = SUM(Rejected_Qty) / SUM(Delivered_Qty) & defect causes',
      'Composite Vendor Scorecard combining OTIF, Quality, PPV & Site Audit Scores',
    ],
  },
  {
    code: 'C',
    title: 'Accounts Payable, Cash Flow & Compliance',
    points: [
      'AP Ageing Buckets (Not Due, 1–30, 31–60, 61–90, 90+ Days Overdue)',
      'Days Payable Outstanding (DPO) vs Contractual Payment Terms',
      '5% Retention Money Held on Civil/MEP/HVAC/Facade bills by Project & Vendor',
      'Invoice Discrepancy Rate & turnaround penalty (+days added by discrepancies)',
      'MSME statutory payment compliance tracking invoices past 45 days',
    ],
  },
  {
    code: 'D',
    title: 'Risk & Governance',
    points: [
      'High-Risk / Underperforming vendors with elevated spend exposure (FR-08)',
      'Correlation between Site Safety Audit Scores & Incidents vs Material Rejection Rates',
      'Approval Level distribution (Site Manager, Procurement Head, VP / Director) & emergency POs',
    ],
  },
];

export const DataDetailsPage: React.FC = () => {
  const [selectedTableId, setSelectedTableId] = useState<string>('fact_purchase_orders');
  const [colSearch, setColSearch] = useState('');
  const [boqSearch, setBoqSearch] = useState('');

  const ct = DATA.controlTotals;
  const activeTable = TABLES_META.find((t) => t.id === selectedTableId) || TABLES_META[0];

  const filteredCols = useMemo(() => {
    const q = colSearch.trim().toLowerCase();
    if (!q) return activeTable.columns;
    return activeTable.columns.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q),
    );
  }, [activeTable, colSearch]);

  const filteredMaterials = useMemo(() => {
    const q = boqSearch.trim().toLowerCase();
    if (!q) return DATA.materials.slice(0, 24);
    return DATA.materials
      .filter(
        (m) =>
          m.id.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q),
      )
      .slice(0, 30);
  }, [boqSearch]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-sky-500 mb-1">
            <Database className="h-3.5 w-3.5" /> Data Dictionary &amp; Star Schema Documentation
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">
            Dataset Description &amp; Schema Explorer
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Complete technical &amp; business documentation of the 6-table Construction Procurement Star Schema (Jan 2024 – Dec 2026)
          </p>
        </div>
      </div>

      {/* Top Metadata Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Dataset Volume',
            val: `${ct.recordsTotal.toLocaleString('en-IN')} Rows`,
            sub: '3 Dimension + 3 Fact CSV Tables',
            icon: FileSpreadsheet,
            color: 'text-sky-500',
          },
          {
            label: 'Time Coverage',
            val: 'Jan 2024 – Dec 2026',
            sub: '36 Full Months (3 Years)',
            icon: CalendarRange,
            color: 'text-indigo-500',
          },
          {
            label: 'Portfolio & Currency',
            val: 'INR (₹ / Crores)',
            sub: `${ct.projectCount} Sites • ${ct.vendorCount} Vendors • ${ct.itemCount} BOQ Items`,
            icon: IndianRupee,
            color: 'text-emerald-500',
          },
          {
            label: 'Reconciled Control Value',
            val: formatCr(ct.poSpendCr),
            sub: `${formatCr(ct.invoicedCr)} Invoiced • ${formatCr(ct.outstandingCr)} Open AP`,
            icon: CheckCircle2,
            color: 'text-amber-500',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="surface-card rounded-xl p-4 flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  {card.label}
                </div>
                <div className="text-lg font-display font-extrabold font-mono-num mt-1">{card.val}</div>
                <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                  {card.sub}
                </div>
              </div>
              <div className="p-2 rounded-lg surface-elevated shrink-0">
                <Icon className={`h-4 w-4 ${card.color}`} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Star Schema Visual Relationship Map */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <Layers className="h-4 w-4 text-sky-500" />
              Star Schema Architecture &amp; Table Relationships
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Click any table card below to inspect its grain, keys, sample values, and full column descriptions
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Dimension Tables */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-500">
              Dimension Tables (Master Reference)
            </div>
            {TABLES_META.filter((t) => t.kind === 'Dimension').map((t) => {
              const active = selectedTableId === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedTableId(t.id)}
                  className={`w-full text-left rounded-xl p-3.5 border transition cursor-pointer ${
                    active ? 'border-sky-500 bg-sky-500/10' : 'surface-elevated hover:border-sky-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-bold flex items-center gap-1.5">
                      <Table2 className="h-3.5 w-3.5 text-sky-500" />
                      {t.filename}
                    </span>
                    <span className="text-[11px] font-mono-num font-bold px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-500">
                      {t.rows.toLocaleString('en-IN')} rows
                    </span>
                  </div>
                  <div className="text-[11px] mt-1 flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                    <KeyRound className="h-3 w-3 text-amber-500 shrink-0" />
                    <span>PK: <strong className="font-mono-num">{t.primaryKey}</strong> • {t.grain}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Fact Tables */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-500">
              Fact Tables (Transactional Events)
            </div>
            {TABLES_META.filter((t) => t.kind === 'Fact').map((t) => {
              const active = selectedTableId === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedTableId(t.id)}
                  className={`w-full text-left rounded-xl p-3.5 border transition cursor-pointer ${
                    active ? 'border-amber-500 bg-amber-500/10' : 'surface-elevated hover:border-amber-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-bold flex items-center gap-1.5">
                      <Table2 className="h-3.5 w-3.5 text-amber-500" />
                      {t.filename}
                    </span>
                    <span className="text-[11px] font-mono-num font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-500">
                      {t.rows.toLocaleString('en-IN')} rows
                    </span>
                  </div>
                  <div className="text-[11px] mt-1 flex items-center gap-1.5 flex-wrap" style={{ color: 'var(--text-muted)' }}>
                    <Link2 className="h-3 w-3 text-sky-500 shrink-0" />
                    <span>PK: <strong className="font-mono-num">{t.primaryKey}</strong> • FKs: {t.foreignKeys.join(', ')}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Selected Table Column Dictionary */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span
                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                  activeTable.kind === 'Dimension' ? 'bg-sky-500/15 text-sky-500' : 'bg-amber-500/15 text-amber-500'
                }`}
              >
                {activeTable.kind} Table
              </span>
              <span className="font-mono-num text-sm font-extrabold">{activeTable.filename}</span>
              <span className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                ({activeTable.rows.toLocaleString('en-IN')} records • Grain: {activeTable.grain})
              </span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {activeTable.summary}
            </p>
          </div>

          <div className="relative w-64">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={colSearch}
              onChange={(e) => setColSearch(e.target.value)}
              placeholder="Filter columns or description..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs border outline-none"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
                <th className="py-2.5 pr-3">Column Name</th>
                <th className="py-2.5 pr-3">Type</th>
                <th className="py-2.5 pr-3">Role</th>
                <th className="py-2.5 pr-3">Real CSV Sample</th>
                <th className="py-2.5">Business Description</th>
              </tr>
            </thead>
            <tbody>
              {filteredCols.map((col) => (
                <tr key={col.name} className="border-b hover:bg-sky-500/5" style={{ borderColor: 'var(--border-subtle)' }}>
                  <td className="py-2.5 pr-3 font-mono-num font-bold text-sky-500 whitespace-nowrap">{col.name}</td>
                  <td className="py-2.5 pr-3 font-mono-num">{col.type}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        col.role === 'PK'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : col.role === 'FK'
                            ? 'bg-sky-500/15 text-sky-500'
                            : col.role === 'Metric'
                              ? 'bg-amber-500/15 text-amber-500'
                              : 'surface-elevated'
                      }`}
                    >
                      {col.role}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 font-mono-num text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {col.sample}
                  </td>
                  <td className="py-2.5 leading-relaxed">{col.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 12 BOQ Categories + Sample 144 BOQ Catalog */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="surface-card rounded-2xl p-5 space-y-3">
          <div>
            <h2 className="font-display text-base font-bold">12 Construction BOQ Material &amp; Service Categories</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Spend share, OTIF, and weather-sensitivity across all procurement categories
            </p>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs">
              <thead className="sticky top-0" style={{ backgroundColor: 'var(--bg-card)' }}>
                <tr className="border-b text-left" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
                  <th className="py-2 pr-2">Category</th>
                  <th className="py-2 pr-2 text-right">POs</th>
                  <th className="py-2 pr-2 text-right">Spend</th>
                  <th className="py-2 pr-2 text-right">OTIF</th>
                  <th className="py-2 text-right">Monsoon Risk</th>
                </tr>
              </thead>
              <tbody>
                {DATA.categories.map((c) => (
                  <tr key={c.category} className="border-b hover:bg-sky-500/5" style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="py-2 pr-2 font-medium">{c.category}</td>
                    <td className="py-2 pr-2 text-right font-mono-num">{c.poCount.toLocaleString('en-IN')}</td>
                    <td className="py-2 pr-2 text-right font-mono-num font-semibold">{formatCr(c.spendCr)}</td>
                    <td className="py-2 pr-2 text-right font-mono-num">{c.otifPct}%</td>
                    <td className="py-2 text-right">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          c.weatherSensitive ? 'bg-amber-500/15 text-amber-500' : 'surface-elevated'
                        }`}
                      >
                        {c.weatherSensitive ? 'Weather-Sensitive' : 'Standard'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold">144 BOQ Items Catalog Explorer</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Search items from dim_materials_services.csv with benchmark price &amp; GST
              </p>
            </div>
            <div className="relative w-52">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                type="text"
                value={boqSearch}
                onChange={(e) => setBoqSearch(e.target.value)}
                placeholder="Search ITM or material..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-xl text-xs border outline-none"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          </div>

          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs">
              <thead className="sticky top-0" style={{ backgroundColor: 'var(--bg-card)' }}>
                <tr className="border-b text-left" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
                  <th className="py-2 pr-2">Item ID</th>
                  <th className="py-2 pr-2">Material / Service</th>
                  <th className="py-2 pr-2">UOM</th>
                  <th className="py-2 pr-2 text-right">Benchmark</th>
                  <th className="py-2 text-right">GST</th>
                </tr>
              </thead>
              <tbody>
                {filteredMaterials.map((m) => (
                  <tr key={m.id} className="border-b hover:bg-sky-500/5" style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="py-2 pr-2 font-mono-num font-bold text-sky-500">{m.id}</td>
                    <td className="py-2 pr-2 font-medium">{m.name}</td>
                    <td className="py-2 pr-2 font-mono-num">{m.uom}</td>
                    <td className="py-2 pr-2 text-right font-mono-num">₹{m.benchmarkPrice.toLocaleString('en-IN')}</td>
                    <td className="py-2 text-right font-mono-num">{m.gstPct}%</td>
                  </tr>
                ))}
                {filteredMaterials.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                      Loading BOQ catalog or no matching items found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* 4 Key Business Analyst KPI Domains */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold">Data Dictionary Analytical Domains (A–D)</h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Core business questions &amp; calculations documented in DATA_DICTIONARY_AND_ANALYSIS_GUIDE.txt
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ANALYTICAL_DOMAINS.map((dom) => (
            <div key={dom.code} className="surface-elevated rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2">
                <span className="h-6 w-6 rounded-lg bg-sky-500/15 text-sky-500 font-mono-num font-bold text-xs flex items-center justify-center">
                  {dom.code}
                </span>
                <h3 className="font-display font-bold text-sm">{dom.title}</h3>
              </div>
              <ul className="space-y-1.5 text-xs list-disc pl-5" style={{ color: 'var(--text-secondary)' }}>
                {dom.points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
