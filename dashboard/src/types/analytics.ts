export type ThemeMode = 'dark' | 'white' | 'mix';
export type ViewMode = 'desktop' | 'mobile';

export type NavTab =
  | 'overview'
  | 'spend'
  | 'vendors'
  | 'finance'
  | 'risk'
  | 'analytics'
  | 'brd'
  | 'brd-brief'
  | 'data';

export type QuarterFilter = 'ALL' | 'Q1' | 'Q2' | 'Q3' | 'Q4';
export type MonthFilter = 'ALL' | '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09' | '10' | '11' | '12';

export interface GlobalFilters {
  year: 'ALL' | '2024' | '2025' | '2026';
  quarter: QuarterFilter;
  month: MonthFilter;
  dateFrom: string;
  dateTo: string;
  region: string;
  category: string;
  tier: string;
}

export const DEFAULT_FILTERS: GlobalFilters = {
  year: 'ALL',
  quarter: 'ALL',
  month: 'ALL',
  dateFrom: '',
  dateTo: '',
  region: 'ALL',
  category: 'ALL',
  tier: 'ALL',
};

export interface KpiItem {
  id: number;
  pillar: 'Spend & Cost' | 'Vendor & Supply' | 'AP & Cash Flow' | 'Risk & Governance';
  name: string;
  value: number;
  display: string;
  target: string;
  brdBaseline: string;
  status: 'good' | 'warning' | 'critical';
  cadence: string;
  formula: string;
}

export interface MonthlyPoint {
  ym: string;
  year: string;
  isMonsoon: boolean;
  poCount: number;
  spendCr: number;
  ppvCr: number;
  emergSpendCr: number;
  emergPct: number;
  otifPct: number;
  avgDelayDays: number;
  rejRatePct: number;
  invoicedCr: number;
  paidCr: number;
  overdueCr: number;
  retentionCr: number;
  discRatePct: number;
  avgAuditScore: number;
  incidents: number;
}

export interface CategoryMetric {
  category: string;
  weatherSensitive: boolean;
  poCount: number;
  spendCr: number;
  spendSharePct: number;
  ppvCr: number;
  contractCompliancePct: number;
  emergPct: number;
  emergSpendCr: number;
  otifPct: number;
  avgDelayDays: number;
  monsoonAvgDelay: number;
  nonMonsoonAvgDelay: number;
  rejRatePct: number;
  avgQuality: number;
  vendorCount: number;
  priceIndex2024: number;
  priceIndex2025: number;
  priceIndex2026: number;
}

export interface RegionMetric {
  region: string;
  poCount: number;
  spendCr: number;
  ppvCr: number;
  emergPct: number;
  otifPct: number;
  avgDelayDays: number;
  monsoonAvgDelay: number;
  nonMonsoonAvgDelay: number;
  rejRatePct: number;
  invoicedCr: number;
  outstandingCr: number;
  overdueCr: number;
  retentionCr: number;
}

export interface TierMetric {
  tier: string;
  poCount: number;
  spendCr: number;
  spendSharePct: number;
  ppvCr: number;
  emergPct: number;
  otifPct: number;
  avgDelayDays: number;
  rejRatePct: number;
  avgQuality: number;
  avgPricePremiumPct: number;
}

export interface VendorRecord {
  id: string;
  name: string;
  category: string;
  tier: string;
  city: string;
  state: string;
  region: string;
  paymentTerms: number;
  iso9001: boolean;
  msme: boolean;
  riskRating: string;
  status: string;
  annualCapacityCr: number;
  poCount: number;
  spendCr: number;
  spendINR: number;
  ppvCr: number;
  ppvINR: number;
  contractCompliancePct: number;
  emergCount: number;
  emergPct: number;
  otifPct: number;
  avgDelayDays: number;
  rejRatePct: number;
  avgQuality: number;
  priceAdherence: number;
  invoicedCr: number;
  outstandingCr: number;
  overdueCr: number;
  retentionCr: number;
  discRatePct: number;
  dpo: number;
  msmeOnTimePct: number | null;
  auditCount: number;
  avgSafetyScore: number;
  avgAuditScore: number;
  incidents: number;
  compositeScore: number;
  governanceBand: string;
  fr08Alert: boolean;
  spendSharePct: number;
  cumSpendPct: number;
  rank: number;
}

export interface ProjectRecord {
  id: string;
  name: string;
  type: string;
  city: string;
  state: string;
  region: string;
  manager: string;
  budgetCr: number;
  startDate: string;
  plannedEndDate: string;
  status: string;
  poCount: number;
  openPoCount: number;
  spendCr: number;
  budgetBurnPct: number;
  ppvCr: number;
  emergPct: number;
  otifPct: number;
  rejRatePct: number;
  avgDelayDays: number;
  invoicedCr: number;
  outstandingCr: number;
  overdueCr: number;
  retentionCr: number;
  discRatePct: number;
  avgAuditScore: number;
  incidents: number;
}

export interface MaterialRecord {
  id: string;
  name: string;
  category: string;
  uom: string;
  benchmarkPrice: number;
  gstPct: number;
  stdLeadTime: number;
  poCount: number;
  orderedQty: number;
  spendCr: number;
  ppvCr: number;
  avgContractPrice: number;
  avgActualPrice: number;
  avg2024: number;
  avg2025: number;
  avg2026: number;
  forecast2027: number;
  inflation24to26Pct: number;
  rejRatePct: number;
  otifPct: number;
}

export interface AnalyticsDataset {
  controlTotals: {
    recordsTotal: number;
    vendorCount: number;
    projectCount: number;
    itemCount: number;
    poCount: number;
    invoiceCount: number;
    auditCount: number;
    poSpendCr: number;
    invoicedCr: number;
    paidCr: number;
    outstandingCr: number;
    retentionCr: number;
    tdsCr: number;
    totalBudgetCr: number;
    top20VendorCount: number;
    top20SpendSharePct: number;
  };
  kpis: KpiItem[];
  monsoonComparison: {
    monsoon: { poCount: number; delayProbPct: number; avgDelayDays: number; otifPct: number };
    nonMonsoon: { poCount: number; delayProbPct: number; avgDelayDays: number; otifPct: number };
  };
  discrepancyImpact: {
    avgDaysWithDiscrepancy: number;
    avgDaysWithoutDiscrepancy: number;
    msmeOverdueCount: number;
    msmeOverdueCr: number;
    msmeTotalInvoices: number;
    totalIncidents: number;
    avgOverallAuditScore: number;
  };
  monthlySeries: MonthlyPoint[];
  categories: CategoryMetric[];
  regions: RegionMetric[];
  tiers: TierMetric[];
  ageingBuckets: { bucket: string; count: number; grossCr: number; outstandingCr: number; msmeOutstandingCr: number }[];
  defectReasons: { reason: string; poCount: number; rejectedQty: number; spendAffectedCr: number }[];
  discrepancyReasons: { reason: string; count: number; grossCr: number; outstandingCr: number }[];
  approvalLevels: { level: string; poCount: number; spendCr: number; ppvCr: number; emergPct: number }[];
  auditOutcomes: { outcome: string; count: number; pct: number; incidents: number; avgScore: number }[];
  yearCategory: { year: string; category: string; spendCr: number; ppvCr: number; poCount: number }[];
  mlMatrix: Record<string, { total: number; delayProbPct: number; avgDelayDays: number }>;
  dims?: {
    years: string[];
    regions: string[];
    categories: string[];
    tiers: string[];
    months: string[];
    ageing: string[];
    defects: string[];
    disc: string[];
    audits: string[];
    approvals: string[];
  };
  cubeRows: number[][];
  monthlyCube: [number, number, number, number, number, number, number, number, number][];
  ageingCube: [number, number, number, number, number, number, number, number][];
  defectCube: [number, number, number, number, number, number, number][];
  discCube: [number, number, number, number, number, number, number][];
  auditCube: [number, number, number, number, number, number, number][];
  approvalCube: [number, number, number, number, number, number, number, number, number][];
  exceptions: {
    highPpvPOs: {
      poId: string; date: string; year: string; region: string; vendorId: string; vendorName: string; vendorTier: string;
      projectId: string; category: string; itemName: string; spendINR: number; ppvINR: number;
      isEmergency: boolean; approvalLevel: string; buyer: string; delayDays: number;
    }[];
    emergencyPOs: {
      poId: string; date: string; year: string; region: string; vendorTier: string; vendorId: string; vendorName: string; projectId: string;
      category: string; spendINR: number; ppvINR: number; approvalLevel: string; buyer: string;
    }[];
    invoiceExceptions: {
      invoiceId: string; poId: string; year: string; region: string; category: string; vendorTier: string; vendorId: string; vendorName: string; msme: boolean;
      projectId: string; invoiceDate: string; dueDate: string; grossINR: number;
      outstandingINR: number; overdueDays: number; status: string; discrepancy: boolean; reason: string;
    }[];
    highRiskAudits: {
      auditId: string; date: string; vendorId: string; vendorName: string; projectId: string;
      safetyScore: number; qualityScore: number; overallScore: number; incidents: number; outcome: string;
    }[];
  };
  vendors: VendorRecord[];
  projects: ProjectRecord[];
  materials: MaterialRecord[];
}

export interface CubeCell {
  y: string;
  r: string;
  c: string;
  t: string;
  po: number;
  sp: number;
  ppv: number;
  comp: number;
  em: number;
  emSp: number;
  otY: number;
  otD: number;
  dlS: number;
  dlC: number;
  delQ: number;
  rejQ: number;
  qS: number;
  qC: number;
  mPo: number;
  mDel: number;
  mDlS: number;
  mDlC: number;
  mOtY: number;
  mOtD: number;
  nmPo: number;
  nmDel: number;
  nmDlS: number;
  nmDlC: number;
  nmOtY: number;
  nmOtD: number;
  inv: number;
  invG: number;
  invB: number;
  paid: number;
  out: number;
  ovd: number;
  ret: number;
  tds: number;
  disc: number;
  dDayS: number;
  dDayC: number;
  cDayS: number;
  cDayC: number;
  dpoS: number;
  dpoW: number;
  msT: number;
  msO: number;
  msOvdCnt: number;
  msOvdINR: number;
  aud: number;
  audP: number;
  audS: number;
  inc: number;
}
