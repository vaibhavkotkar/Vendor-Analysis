import {
  DATA,
  computeFilteredSnapshot,
  formatCr,
  formatFilterSummaryParts,
  formatLakhsOrCr,
  getFilteredAgeingBuckets,
  getFilteredApprovalLevels,
  getFilteredAuditOutcomes,
  getFilteredDefectReasons,
  getFilteredDiscrepancyReasons,
  getFilteredMonthly,
  getFilteredProjects,
  getFilteredVendors,
  hasActiveFilters,
  monthToQuarter,
} from '../data/dataService';
import {
  DEFAULT_FILTERS,
  type GlobalFilters,
  type MonthFilter,
  type NavTab,
  type QuarterFilter,
} from '../types/analytics';

export interface AssistantMetric {
  label: string;
  value: string;
  tone?: 'neutral' | 'good' | 'warn' | 'bad';
}

export interface AssistantTable {
  headers: string[];
  rows: string[][];
}

export interface AssistantAnswer {
  text: string;
  speechText: string;
  metrics?: AssistantMetric[];
  table?: AssistantTable;
  suggestedTab?: { tab: NavTab; label: string };
}

function cleanSpeech(s: string): string {
  return s
    .replace(/₹/g, '')
    .replace(/\bCr\b/g, 'crore rupees')
    .replace(/\bPOs\b/g, 'purchase orders')
    .replace(/\bPO\b/g, 'purchase order')
    .replace(/\bPPV\b/g, 'purchase price variance')
    .replace(/\bOTIF\b/g, 'on-time in-full')
    .replace(/\bDPO\b/g, 'days payable outstanding')
    .replace(/\bMSME\b/g, 'M S M E')
    .replace(/\bEHS\b/g, 'E H S')
    .replace(/\bBOQ\b/g, 'B O Q')
    .replace(/\bTDS\b/g, 'T D S')
    .replace(/\*\*/g, '')
    .replace(/`/g, '');
}

const MONTH_MAP: [RegExp, MonthFilter, string][] = [
  [/\bjan(uary)?\b/, '01', 'January'],
  [/\bfeb(ruary)?\b/, '02', 'February'],
  [/\bmar(ch)?\b/, '03', 'March'],
  [/\bapr(il)?\b/, '04', 'April'],
  [/\bmay\b/, '05', 'May'],
  [/\bjun(e)?\b/, '06', 'June'],
  [/\bjul(y)?\b/, '07', 'July'],
  [/\baug(ust)?\b/, '08', 'August'],
  [/\bsep(tember)?\b/, '09', 'September'],
  [/\boct(ober)?\b/, '10', 'October'],
  [/\bnov(ember)?\b/, '11', 'November'],
  [/\bdec(ember)?\b/, '12', 'December'],
];

const VENDOR_STOPWORDS = new Set([
  'constructions',
  'construction',
  'engineering',
  'logistics',
  'industries',
  'materials',
  'enterprises',
  'infra',
  'solutions',
  'trading',
  'suppliers',
  'works',
  'india',
  'private',
  'limited',
  'builders',
  'projects',
  'services',
]);

const CATEGORY_SYNONYMS: [RegExp, string][] = [
  [/\b(steel|tmt|rebar|fe500)\b/, 'Steel & TMT Bars'],
  [/\b(cement|rmc|ready[-\s]?mix|concrete)\b/, 'Cement & Ready-Mix Concrete'],
  [/\b(aggregate|aggregates|sand|brick|bricks|block)\b/, 'Aggregates, Sand & Bricks'],
  [/\b(electrical|plumbing|mep|cable|wire|switchgear|pipe)\b/, 'Electrical & Plumbing (MEP)'],
  [/\b(hvac|fire[-\s]?fighting|chiller|ahu|sprinkler)\b/, 'HVAC & Fire Fighting'],
  [/\b(civil|earthwork|excavation)\b/, 'Civil & Earthwork Subcontractor'],
  [/\b(paint|waterproof|waterproofing|finishing)\b/, 'Paint, Waterproofing & Finishing'],
  [/\b(tile|tiles|marble|granite|flooring)\b/, 'Tiles, Marble & Flooring'],
  [/\b(aluminum|aluminium|glass|facade|glazing|window)\b/, 'Aluminum, Glass & Facade'],
  [/\b(wood|carpentry|door|doors|plywood|joinery)\b/, 'Wood, Carpentry & Doors'],
  [/\b(structural steel|fabrication|truss)\b/, 'Structural Steel Fabrication'],
  [/\b(equipment|rental|crane|hoist|scaffold|elevator|lift)\b/, 'Equipment Rental & Formwork'],
];

function hasAny(ql: string, terms: string[]): boolean {
  return terms.some((t) => ql.includes(t));
}

function hasWord(ql: string, words: string[]): boolean {
  return words.some((w) => new RegExp(`\\b${w}\\b`).test(ql));
}

export function extractQuerySlice(
  rawQuery: string,
  activeDashboardFilters?: GlobalFilters,
): {
  filters: GlobalFilters;
  hasExplicitSlice: boolean;
  yearsMentioned: ('2024' | '2025' | '2026')[];
  regionsMentioned: string[];
} {
  const ql = rawQuery.toLowerCase();

  const dateMatches = rawQuery.match(/\b202[4-6]-\d{2}-\d{2}\b/g) || [];
  let dateFrom = '';
  let dateTo = '';
  if (dateMatches.length >= 2) {
    const sorted = [...dateMatches].sort();
    dateFrom = sorted[0];
    dateTo = sorted[sorted.length - 1];
  } else if (dateMatches.length === 1) {
    if (ql.includes('after') || ql.includes('since') || ql.includes('from')) dateFrom = dateMatches[0];
    else if (ql.includes('before') || ql.includes('until') || ql.includes('to ')) dateTo = dateMatches[0];
    else {
      dateFrom = dateMatches[0];
      dateTo = dateMatches[0];
    }
  }

  const yearsMentioned: ('2024' | '2025' | '2026')[] = [];
  if (/\b2024\b/.test(ql)) yearsMentioned.push('2024');
  if (/\b2025\b/.test(ql)) yearsMentioned.push('2025');
  if (/\b2026\b/.test(ql)) yearsMentioned.push('2026');
  const year: GlobalFilters['year'] = yearsMentioned.length === 1 && !dateFrom && !dateTo ? yearsMentioned[0] : 'ALL';

  let quarter: QuarterFilter = 'ALL';
  const qHits = ['Q1', 'Q2', 'Q3', 'Q4'].filter((qr) => new RegExp(`\\b${qr.toLowerCase()}\\b`).test(ql));
  if (qHits.length === 1) quarter = qHits[0] as QuarterFilter;
  else if (/\bfirst quarter\b/.test(ql)) quarter = 'Q1';
  else if (/\bsecond quarter\b/.test(ql)) quarter = 'Q2';
  else if (/\bthird quarter\b/.test(ql)) quarter = 'Q3';
  else if (/\bfourth quarter\b/.test(ql)) quarter = 'Q4';

  let month: MonthFilter = 'ALL';
  for (const [re, code] of MONTH_MAP) {
    if (re.test(ql)) {
      month = code;
      break;
    }
  }

  const regionsMentioned = DATA.regions
    .map((r) => r.region)
    .filter((reg) => new RegExp(`\\b${reg.toLowerCase()}\\b`).test(ql));
  const region = regionsMentioned.length === 1 ? regionsMentioned[0] : 'ALL';

  let category = 'ALL';
  for (const c of DATA.categories) {
    const exactLower = c.category.toLowerCase();
    if (ql.includes(exactLower)) {
      category = c.category;
      break;
    }
  }
  if (category === 'ALL') {
    for (const [re, cat] of CATEGORY_SYNONYMS) {
      if (re.test(ql)) {
        // Verify exact category exists in DATA.categories
        if (DATA.categories.some((c) => c.category === cat)) {
          category = cat;
          break;
        }
      }
    }
  }

  let tier = 'ALL';
  if (/\btier[-\s]?1\b/.test(ql)) tier = 'Tier-1 Strategic';
  else if (/\btier[-\s]?2\b/.test(ql)) tier = 'Tier-2 Preferred';
  else if (/\btier[-\s]?3\b/.test(ql)) tier = 'Tier-3 Standard';
  else if (/\btier[-\s]?4\b/.test(ql)) tier = 'Tier-4 Ad-hoc';

  const explicit: GlobalFilters = {
    year,
    quarter,
    month,
    dateFrom,
    dateTo,
    region,
    category,
    tier,
  };
  const hasExplicitSlice = hasActiveFilters(explicit);

  if (
    !hasExplicitSlice &&
    activeDashboardFilters &&
    hasActiveFilters(activeDashboardFilters) &&
    hasAny(ql, ['current', 'active filter', 'active slice', 'this slice', 'filtered', 'this view', 'selected', 'here'])
  ) {
    return { filters: activeDashboardFilters, hasExplicitSlice: true, yearsMentioned, regionsMentioned };
  }

  return { filters: explicit, hasExplicitSlice, yearsMentioned, regionsMentioned };
}

type MetricKey =
  | 'spend'
  | 'ppv'
  | 'otif'
  | 'delay'
  | 'quality'
  | 'rejection'
  | 'emergency'
  | 'compliance'
  | 'score'
  | 'audit'
  | 'incidents'
  | 'burn'
  | 'outstanding'
  | 'overdue'
  | 'msme'
  | 'retention'
  | 'dpo'
  | 'discrepancy'
  | 'tds'
  | 'invoiced'
  | 'paid'
  | 'inflation'
  | 'poCount';

function detectMetric(ql: string): MetricKey | null {
  if (hasAny(ql, ['ppv', 'price variance', 'leakage', 'overcharg', 'price premium'])) return 'ppv';
  if (hasAny(ql, ['msme', '45 day', '45-day', '45d'])) return 'msme';
  if (hasAny(ql, ['retention', 'dlp'])) return 'retention';
  if (hasAny(ql, ['discrepancy', '3-way', '3 way', 'mismatch'])) return 'discrepancy';
  if (hasAny(ql, ['overdue', 'over due'])) return 'overdue';
  if (hasAny(ql, ['outstanding', 'open payable', 'open ap', 'unpaid', 'payable', 'ageing', 'aging'])) return 'outstanding';
  if (hasAny(ql, ['dpo', 'days to pay', 'days payable', 'turnaround'])) return 'dpo';
  if (hasAny(ql, ['tds', 'tax deducted'])) return 'tds';
  if (hasAny(ql, ['invoiced', 'billed', 'billing'])) return 'invoiced';
  if (hasAny(ql, ['paid amount', 'settled amount', 'how much paid'])) return 'paid';
  if (hasAny(ql, ['incident', 'incidents', 'safety incident'])) return 'incidents';
  if (hasAny(ql, ['audit score', 'site audit', 'safety score', 'audit pass', 'ehs'])) return 'audit';
  if (hasAny(ql, ['reject', 'rejection', 'defect', 'rework'])) return 'rejection';
  if (hasAny(ql, ['quality', 'first-pass', 'first pass'])) return 'quality';
  if (hasAny(ql, ['otif', 'on-time', 'on time'])) return 'otif';
  if (hasAny(ql, ['delay', 'late', 'lead time'])) return 'delay';
  if (hasAny(ql, ['emergency', 'maverick', 'urgent'])) return 'emergency';
  if (hasAny(ql, ['contract compliance', 'rate card compliance', 'compliant'])) return 'compliance';
  if (hasAny(ql, ['budget burn', 'burn ratio', 'over budget', 'over-budget'])) return 'burn';
  if (hasAny(ql, ['inflation', 'forecast', '2027', 'price rise', 'unit price'])) return 'inflation';
  if (hasAny(ql, ['composite', 'scorecard', 'score', 'rating', 'perform'])) return 'score';
  if (hasAny(ql, ['how many po', 'po count', 'number of po', 'orders count'])) return 'poCount';
  if (hasAny(ql, ['spend', 'cost', 'value', 'amount', 'budget', 'volume'])) return 'spend';
  return null;
}

function formatVendorAnswer(v: (typeof DATA.vendors)[number]): AssistantAnswer {
  const verdict =
    v.compositeScore >= 85
      ? 'Preferred Partner — eligible for multi-project frame agreements.'
      : v.compositeScore >= 70
        ? 'Standard Active — tightening OTIF & rate adherence can lift to Preferred.'
        : v.compositeScore >= 55
          ? 'Conditional Watchlist — requires mandatory Corrective Action Plan.'
          : 'Auto-Hold & Blacklist Review under BRD Section 3.1 (<55 score).';
  return {
    text: `**${v.name} (${v.id}) — Exact Supplier Record:**\n• **Profile:** ${v.tier} | **${v.category}** | **${v.city}, ${v.state} (${v.region})** | Status: **${v.status}** | Risk: **${v.riskRating}** | MSME: **${v.msme ? 'Yes' : 'No'}** | ISO 9001: **${v.iso9001 ? 'Yes' : 'No'}** | Terms: **${v.paymentTerms}d**.\n• **Procurement & Quality:** **${formatCr(v.spendCr)}** spend (${v.spendSharePct}% share, Rank #${v.rank}) across **${v.poCount}** POs | **${formatCr(v.ppvCr, true)}** PPV | **${v.contractCompliancePct}%** compliance | **${v.emergPct}%** emergency | **${v.otifPct}% OTIF** | **${v.avgDelayDays}d** avg delay | **${v.rejRatePct}%** rejection | **${v.avgQuality}/100** quality.\n• **AP & Site Audits:** **${formatCr(v.invoicedCr)}** invoiced | **${formatCr(v.outstandingCr)}** open AP (**${formatCr(v.overdueCr)}** overdue) | **${formatCr(v.retentionCr)}** retention | **${v.dpo}d** DPO | **${v.discRatePct}%** discrepancy | Audit: **${v.avgAuditScore}/100** (${v.incidents} safety incidents) | **Composite Score: ${v.compositeScore}/100** (**${verdict}**).`,
    speechText: `${v.name}, vendor ID ${v.id}, is a ${v.tier} supplier in ${v.category} from ${v.city}. Total spend is ${v.spendCr} crore rupees across ${v.poCount} purchase orders, with ${v.otifPct} percent on-time in-full delivery, ${v.ppvCr} crore rupees price variance, and a composite score of ${v.compositeScore} out of 100. ${verdict}`,
    metrics: [
      { label: 'Total Spend', value: `${formatCr(v.spendCr)} (#${v.rank})` },
      { label: 'PPV Variance', value: formatCr(v.ppvCr, true), tone: v.ppvCr > 0 ? 'bad' : 'good' },
      { label: 'OTIF %', value: `${v.otifPct}%`, tone: v.otifPct >= 85 ? 'good' : 'warn' },
      { label: 'Composite Score', value: `${v.compositeScore}/100`, tone: v.compositeScore >= 85 ? 'good' : v.compositeScore < 55 ? 'bad' : 'warn' },
      { label: 'Open / Overdue AP', value: `${formatCr(v.outstandingCr)} / ${formatCr(v.overdueCr)}` },
      { label: 'Audit / Incidents', value: `${v.avgAuditScore}/100 (${v.incidents})`, tone: v.incidents >= 3 || v.avgAuditScore < 65 ? 'bad' : 'good' },
    ],
    suggestedTab: { tab: 'vendors', label: 'Inspect in Vendor Scorecard' },
  };
}

function formatProjectAnswer(p: (typeof DATA.projects)[number]): AssistantAnswer {
  return {
    text: `**${p.name} — Exact Project Site Record:**\n• **Site Details:** ${p.type} in **${p.city}, ${p.state} (${p.region})** | Manager: **${p.manager}** | Status: **${p.status}** | Window: **${p.startDate} → ${p.plannedEndDate}**.\n• **Budget & Spend:** **${formatCr(p.spendCr)}** PO spend vs **${formatCr(p.budgetCr)}** contract budget (**${p.budgetBurnPct}%** burn vs ≤95% target) | **${p.poCount}** POs (**${p.openPoCount}** open) | **${formatCr(p.ppvCr, true)}** PPV | **${p.emergPct}%** emergency.\n• **Delivery & Cash Flow:** **${p.otifPct}% OTIF** | **${p.avgDelayDays}d** avg delay | **${p.rejRatePct}%** rejection | **${formatCr(p.outstandingCr)}** open AP (**${formatCr(p.overdueCr)}** overdue) | **${formatCr(p.retentionCr)}** retention | Audit: **${p.avgAuditScore}/100** (${p.incidents} incidents).`,
    speechText: `${p.name} is a ${p.type} project in ${p.city} managed by ${p.manager}, currently ${p.status}. Spend is ${p.spendCr} crore rupees against a contract budget of ${p.budgetCr} crore rupees, a ${p.budgetBurnPct} percent burn ratio. On-time in-full delivery is ${p.otifPct} percent, open payables are ${p.outstandingCr} crore rupees, and audit score is ${p.avgAuditScore} out of 100.`,
    metrics: [
      { label: 'Budget / Spend', value: `${formatCr(p.budgetCr)} / ${formatCr(p.spendCr)}` },
      { label: 'Budget Burn', value: `${p.budgetBurnPct}%`, tone: p.budgetBurnPct > 95 ? 'bad' : 'good' },
      { label: 'OTIF / Delay', value: `${p.otifPct}% / ${p.avgDelayDays}d`, tone: p.otifPct >= 80 ? 'good' : 'warn' },
      { label: 'PPV Variance', value: formatCr(p.ppvCr, true), tone: p.ppvCr > 0 ? 'bad' : 'good' },
      { label: 'Open AP / Retention', value: `${formatCr(p.outstandingCr)} / ${formatCr(p.retentionCr)}` },
      { label: 'Audit / Incidents', value: `${p.avgAuditScore}/100 (${p.incidents})` },
    ],
    suggestedTab: { tab: 'risk', label: 'View Site in Projects & Risk' },
  };
}

function formatMaterialAnswer(m: (typeof DATA.materials)[number]): AssistantAnswer {
  return {
    text: `**${m.name} (${m.id}) — Exact BOQ Material Record:**\n• **Catalog Specs:** **${m.category}** | UOM: **${m.uom}** | Benchmark Rate: **₹${m.benchmarkPrice.toLocaleString('en-IN')}** | GST: **${m.gstPct}%** | Std Lead Time: **${m.stdLeadTime} days**.\n• **Volume & Spend:** **${formatCr(m.spendCr)}** across **${m.poCount.toLocaleString('en-IN')}** POs (**${m.orderedQty.toLocaleString('en-IN')} ${m.uom}**) | PPV: **${formatCr(m.ppvCr, true)}** | OTIF: **${m.otifPct}%** | Rejection: **${m.rejRatePct}%**.\n• **Price Trajectory:** Avg actual rate moved **₹${m.avg2024.toLocaleString('en-IN')}** (2024) → **₹${m.avg2025.toLocaleString('en-IN')}** (2025) → **₹${m.avg2026.toLocaleString('en-IN')}** (2026) (**${m.inflation24to26Pct > 0 ? '+' : ''}${m.inflation24to26Pct}%**). **2027E Forecast: ₹${m.forecast2027.toLocaleString('en-IN')}/${m.uom}**.`,
    speechText: `${m.name} in ${m.category} has ${m.spendCr} crore rupees total spend across ${m.poCount} purchase orders, with ${m.otifPct} percent on-time in-full and ${m.rejRatePct} percent rejection. Average unit price changed by ${m.inflation24to26Pct} percent from 2024 to 2026, with a 2027 forecast of ${Math.round(m.forecast2027)} rupees per ${m.uom}.`,
    metrics: [
      { label: 'Total Spend', value: formatCr(m.spendCr) },
      { label: 'PPV / OTIF', value: `${formatCr(m.ppvCr, true)} / ${m.otifPct}%` },
      { label: '2024→2026 Change', value: `${m.inflation24to26Pct > 0 ? '+' : ''}${m.inflation24to26Pct}%` },
      { label: '2027E Price', value: `₹${m.forecast2027.toLocaleString('en-IN')}/${m.uom}` },
    ],
    suggestedTab: { tab: 'analytics', label: 'Open 2027 Price Forecaster' },
  };
}

function getVendorMetricVal(v: (typeof DATA.vendors)[number], metric: MetricKey): number {
  switch (metric) {
    case 'ppv': return v.ppvCr;
    case 'otif': return v.otifPct;
    case 'delay': return v.avgDelayDays;
    case 'quality': return v.avgQuality;
    case 'rejection': return v.rejRatePct;
    case 'emergency': return v.emergPct;
    case 'compliance': return v.contractCompliancePct;
    case 'score': return v.compositeScore;
    case 'audit': return v.avgAuditScore;
    case 'incidents': return v.incidents;
    case 'outstanding': return v.outstandingCr;
    case 'overdue': return v.overdueCr;
    case 'retention': return v.retentionCr;
    case 'dpo': return v.dpo;
    case 'discrepancy': return v.discRatePct;
    case 'invoiced': return v.invoicedCr;
    case 'poCount': return v.poCount;
    default: return v.spendCr;
  }
}

function formatVendorMetricCell(v: (typeof DATA.vendors)[number], metric: MetricKey): string {
  switch (metric) {
    case 'ppv': return formatCr(v.ppvCr, true);
    case 'otif': return `${v.otifPct}%`;
    case 'delay': return `${v.avgDelayDays}d`;
    case 'quality': return `${v.avgQuality}/100`;
    case 'rejection': return `${v.rejRatePct}%`;
    case 'emergency': return `${v.emergPct}%`;
    case 'compliance': return `${v.contractCompliancePct}%`;
    case 'score': return `${v.compositeScore}/100`;
    case 'audit': return `${v.avgAuditScore}/100`;
    case 'incidents': return `${v.incidents}`;
    case 'outstanding': return formatCr(v.outstandingCr);
    case 'overdue': return formatCr(v.overdueCr);
    case 'retention': return formatCr(v.retentionCr);
    case 'dpo': return `${v.dpo}d`;
    case 'discrepancy': return `${v.discRatePct}%`;
    case 'invoiced': return formatCr(v.invoicedCr);
    case 'poCount': return `${v.poCount}`;
    default: return formatCr(v.spendCr);
  }
}

function getProjectMetricVal(p: (typeof DATA.projects)[number], metric: MetricKey): number {
  switch (metric) {
    case 'burn': return p.budgetBurnPct;
    case 'ppv': return p.ppvCr;
    case 'otif': return p.otifPct;
    case 'delay': return p.avgDelayDays;
    case 'rejection': return p.rejRatePct;
    case 'emergency': return p.emergPct;
    case 'audit': return p.avgAuditScore;
    case 'incidents': return p.incidents;
    case 'outstanding': return p.outstandingCr;
    case 'overdue': return p.overdueCr;
    case 'retention': return p.retentionCr;
    case 'discrepancy': return p.discRatePct;
    case 'invoiced': return p.invoicedCr;
    case 'poCount': return p.poCount;
    default: return p.spendCr;
  }
}

function formatProjectMetricCell(p: (typeof DATA.projects)[number], metric: MetricKey): string {
  switch (metric) {
    case 'burn': return `${p.budgetBurnPct}%`;
    case 'ppv': return formatCr(p.ppvCr, true);
    case 'otif': return `${p.otifPct}%`;
    case 'delay': return `${p.avgDelayDays}d`;
    case 'rejection': return `${p.rejRatePct}%`;
    case 'emergency': return `${p.emergPct}%`;
    case 'audit': return `${p.avgAuditScore}/100`;
    case 'incidents': return `${p.incidents}`;
    case 'outstanding': return formatCr(p.outstandingCr);
    case 'overdue': return formatCr(p.overdueCr);
    case 'retention': return formatCr(p.retentionCr);
    case 'discrepancy': return `${p.discRatePct}%`;
    case 'invoiced': return formatCr(p.invoicedCr);
    case 'poCount': return `${p.poCount}`;
    default: return formatCr(p.spendCr);
  }
}

const METRIC_LABELS: Record<MetricKey, string> = {
  spend: 'PO Spend',
  ppv: 'PPV Variance',
  otif: 'OTIF %',
  delay: 'Avg Delay Days',
  quality: 'Quality Score',
  rejection: 'Rejection Rate',
  emergency: 'Emergency PO %',
  compliance: 'Contract Compliance',
  score: 'Composite Score',
  audit: 'Audit Score',
  incidents: 'Safety Incidents',
  burn: 'Budget Burn %',
  outstanding: 'Open Payables',
  overdue: 'Overdue AP',
  msme: 'MSME Compliance',
  retention: '5% Retention',
  dpo: 'Weighted DPO',
  discrepancy: 'Invoice Discrepancy',
  tds: 'TDS Deducted',
  invoiced: 'Invoiced Value',
  paid: 'Settled Paid',
  inflation: '2024→26 Inflation %',
  poCount: 'PO Count',
};

export function answerDataQuestion(
  rawQuery: string,
  activeDashboardFilters?: GlobalFilters,
): AssistantAnswer {
  const q = rawQuery.trim();
  const ql = q.toLowerCase();
  const ct = DATA.controlTotals;

  // 0. Guard against out-of-scope real-world / PII / non-dataset attributes (100% truthfulness)
  if (
    hasAny(ql, [
      'phone', 'mobile number', 'email', 'address', 'pan number', 'bank account', 'ifsc',
      'salary', 'salaries', 'employee', 'profit margin', 'ebitda', 'stock price', 'share price',
      '2028', '2029 actual', 'weather forecast', 'tomorrow', 'live market',
    ])
  ) {
    return {
      text: `**Not Present in Dataset (Strict Data Verification):**\n• The **77,102-row Construction Procurement dataset** (Jan 2024 – Dec 2026) does **not** contain phone numbers, emails, bank/PAN details, employee salaries, company EBITDA/profit margins, or live external market prices.\n• **Verified Fields Available:** Vendor master (\`GSTIN\`, \`City/State/Region\`, \`Tier\`, \`Payment_Terms_Days\`, \`MSME\`, \`ISO 9001\`), 60 Project budgets, 144 BOQ benchmark/actual rates, 35,000 POs, 37,148 invoices/payments, and 4,500 site audits.\n• Open **Data Details** to inspect every column name.`,
      speechText: `That information is not present in this 77,102-row procurement dataset. The dataset covers vendor master details, 60 project budgets, 144 B O Q items, 35,000 purchase orders, 37,148 invoices, and 4,500 site audits from 2024 through 2026.`,
      metrics: [
        { label: 'Verified Window', value: 'Jan 2024 – Dec 2026' },
        { label: 'Total Tables', value: '6 CSVs (77,102 rows)' },
      ],
      suggestedTab: { tab: 'data', label: 'Inspect Exact Columns' },
    };
  }

  // 1. Greeting / Capability Guide
  if (
    /^(hi|hello|hey|good morning|good afternoon|good evening|namaste)\b/.test(ql) ||
    hasAny(ql, ['what can you', 'list of question', 'example question', 'help me', 'what questions'])
  ) {
    return {
      text: `**BuildIQ Data Intelligence — Ask Any Specific Metric, Entity, or Filter Slice:**\n• **Exact Rankings (Max/Min):** *"Which vendor has highest PPV / lowest OTIF / most safety incidents?"*, *"Which project has lowest OTIF / highest open payables?"*, *"Which month had peak PPV?"*\n• **Counting & Segments:** *"How many MSME / ISO 9001 / Blacklisted vendors?"*, *"How many Delayed or Highway projects?"*\n• **IDs & Names:** *"VND-0001"*, *"PRJ-001"*, *"ITM-0001"*, *"PO-2024-..."*, *"INV-2024-..."*, *"Mehta BuildTech"*, *"TMT Bar Fe500D 8mm"*\n• **Exact Time & Cross-Slices:** *"Show Q3 2025 Cement spend"*, *"Compare 2024 vs 2025 vs 2026 for South region"*, *"Spend from 2025-07-01 to 2025-07-15"*, *"Summarize current filter"*\n• **KPIs, BRD & Schema:** *"What is Retention Reserve Ratio?"*, *"KPI #12"*, *"Brief BRD-PROC-2026-01"*, *"Explain the 6 CSV tables"*`,
      speechText: `Ask me any exact question across the 77,102 procurement records: vendor or project rankings, exact counts like M S M E or blacklisted suppliers, specific vendor, project, item, or P O IDs, regional comparisons, quarterly or exact date-range slices, or any of the 16 B R D KPIs.`,
      metrics: [
        { label: 'Records Indexed', value: ct.recordsTotal.toLocaleString('en-IN') },
        { label: 'Projects / Vendors', value: `${ct.projectCount} / ${ct.vendorCount}` },
        { label: 'BOQ Items', value: `${ct.itemCount} (12 Cats)` },
      ],
      suggestedTab: { tab: 'overview', label: 'Explore Executive Command' },
    };
  }

  // 2. Exact Entity ID Lookups (Vendor, Project, Item, PO, Invoice, Audit)
  const vIdMatch = q.match(/\bVND-\d{4}\b/i);
  if (vIdMatch) {
    const v = DATA.vendors.find((x) => x.id.toLowerCase() === vIdMatch[0].toLowerCase());
    if (v) return formatVendorAnswer(v);
    return {
      text: `**Vendor ${vIdMatch[0].toUpperCase()} Not Found:** Valid Vendor IDs span \`VND-0001\` through \`VND-0250\` (250 registered suppliers).`,
      speechText: `Vendor I D ${vIdMatch[0]} was not found. Valid vendor IDs span V N D 0001 through V N D 0250.`,
      suggestedTab: { tab: 'vendors', label: 'Search All 250 Vendors' },
    };
  }

  const pIdMatch = q.match(/\bPRJ-\d{3}\b/i);
  if (pIdMatch) {
    const p = DATA.projects.find((x) => x.id.toLowerCase() === pIdMatch[0].toLowerCase());
    if (p) return formatProjectAnswer(p);
    return {
      text: `**Project ${pIdMatch[0].toUpperCase()} Not Found:** Valid Project IDs span \`PRJ-001\` through \`PRJ-060\` (60 construction sites).`,
      speechText: `Project I D ${pIdMatch[0]} was not found. Valid project IDs span P R J 001 through P R J 060.`,
      suggestedTab: { tab: 'risk', label: 'Browse All 60 Projects' },
    };
  }

  const iIdMatch = q.match(/\bITM-\d{4}\b/i);
  if (iIdMatch) {
    const m = DATA.materials.find((x) => x.id.toLowerCase() === iIdMatch[0].toLowerCase());
    if (m) return formatMaterialAnswer(m);
    return {
      text: `**BOQ Item ${iIdMatch[0].toUpperCase()} Not Found:** Valid Item IDs span \`ITM-0001\` through \`ITM-0144\` (144 BOQ items).`,
      speechText: `Item I D ${iIdMatch[0]} was not found. Valid item IDs span I T M 0001 through I T M 0144.`,
      suggestedTab: { tab: 'data', label: 'Browse All 144 BOQ Items' },
    };
  }

  const poIdMatch = q.match(/\bPO-\d{4}-\d{6}\b/i);
  if (poIdMatch) {
    const idUp = poIdMatch[0].toUpperCase();
    const hp = DATA.exceptions.highPpvPOs.find((x) => x.poId === idUp);
    const ep = DATA.exceptions.emergencyPOs.find((x) => x.poId === idUp);
    const row = hp || ep;
    if (row) {
      return {
        text: `**${row.poId} — Exception PO Record:**\n• **Vendor & Site:** **${row.vendorName}** (${row.vendorId}, ${row.vendorTier}) for **${row.projectId}** (${row.region}) on **${row.date}**.\n• **Details:** **${row.category}** | Spend: **${formatLakhsOrCr(row.spendINR)}** | PPV: **${formatLakhsOrCr(row.ppvINR)}** | Approval: **${row.approvalLevel}** | Buyer: **${row.buyer}**.`,
        speechText: `Purchase order ${row.poId} dated ${row.date} with ${row.vendorName} for project ${row.projectId} totals ${formatLakhsOrCr(row.spendINR)} with ${formatLakhsOrCr(row.ppvINR)} price variance.`,
        metrics: [
          { label: 'PO Spend', value: formatLakhsOrCr(row.spendINR) },
          { label: 'PPV Variance', value: formatLakhsOrCr(row.ppvINR), tone: row.ppvINR > 0 ? 'bad' : 'good' },
          { label: 'Vendor Tier', value: row.vendorTier.split(' ')[0] },
          { label: 'Approval', value: row.approvalLevel },
        ],
        suggestedTab: { tab: 'spend', label: 'View Exception POs' },
      };
    }
    return {
      text: `**${idUp} Note:** Only the top 200 high-PPV and top 200 high-value emergency POs are indexed individually in the client bundle (all 35,000 POs are aggregated in the live KPI cubes). Check [Spend & PPV Leakage](?) or \`fact_purchase_orders.csv\` for full line-level records.`,
      speechText: `${idUp} is not among the top 200 exception purchase orders indexed individually in the browser, though all 35,000 orders are included in the live KPI cubes.`,
      suggestedTab: { tab: 'spend', label: 'View Top Exception POs' },
    };
  }

  // Extract slice, target metric, and operator
  const slice = extractQuerySlice(q, activeDashboardFilters);
  const f = slice.filters;
  const metric = detectMetric(ql);
  const isMaxOp = hasWord(ql, ['highest', 'most', 'top', 'largest', 'max', 'maximum', 'peak', 'biggest', 'leading', 'heaviest']);
  const isMinOp = hasWord(ql, ['lowest', 'least', 'bottom', 'min', 'minimum', 'smallest', 'cheapest']);
  const isBestOp = hasWord(ql, ['best']);
  const isWorstOp = hasWord(ql, ['worst']);
  const isRankOp = isMaxOp || isMinOp || isBestOp || isWorstOp;
  const isCountOp = hasAny(ql, ['how many', 'count of', 'number of', 'total count']);
  const isCompareOp = hasAny(ql, ['compare', 'comparison', ' vs ', 'versus', 'across', 'breakdown']);

  // 3. Fuzzy Vendor / Project / Material Name Match (scored carefully to avoid false hits)
  if (!isCountOp && !isCompareOp && !hasAny(ql, ['all vendor', 'all project', 'which vendor', 'which project', 'which material'])) {
    // Score vendors by token match
    const scoredVendor = DATA.vendors
      .map((v) => {
        const words = v.name
          .toLowerCase()
          .split(/[\s,&]+/)
          .filter((w) => w.length > 4 && !VENDOR_STOPWORDS.has(w));
        const hits = words.filter((w) => new RegExp(`\\b${w}\\b`).test(ql)).length;
        return { v, hits };
      })
      .filter((x) => x.hits > 0)
      .sort((a, b) => b.hits - a.hits)[0];
    if (scoredVendor && !hasWord(ql, ['project', 'site', 'highway', 'hospital', 'region'])) {
      return formatVendorAnswer(scoredVendor.v);
    }

    // Fuzzy Project match
    const matchedProj = DATA.projects.find((p) => {
      const baseName = p.name.replace(/\s*\(PRJ-\d+\)/i, '').toLowerCase();
      return (
        ql.includes(baseName) ||
        (p.city.length > 4 &&
          new RegExp(`\\b${p.city.toLowerCase()}\\b`).test(ql) &&
          hasWord(ql, ['project', 'site', 'highway', 'hospital', 'township', 'park', 'industrial', 'residential']))
      );
    });
    if (matchedProj) return formatProjectAnswer(matchedProj);

    // Fuzzy Material BOQ item match (2+ significant token hits or exact name)
    const scoredMat = DATA.materials
      .map((m) => {
        const clean = m.name.toLowerCase();
        if (ql.includes(clean)) return { m, score: 100 };
        const toks = clean.split(/[\s/()-]+/).filter((w) => w.length > 2);
        const hits = toks.filter((w) => ql.includes(w)).length;
        return { m, score: hits >= 2 && hits === toks.length ? hits * 10 : hits >= 3 ? hits : 0 };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)[0];
    if (scoredMat) return formatMaterialAnswer(scoredMat.m);
  }

  // 4. Individual KPI Lookup (by "KPI #1..#16" OR exact KPI phrase)
  const kpiNumMatch = ql.match(/\bkpi\s*#?\s*(\d{1,2})\b/);
  if (kpiNumMatch) {
    const id = Number(kpiNumMatch[1]);
    const kpi = DATA.kpis.find((k) => k.id === id);
    if (kpi) {
      const slicedKpi = slice.hasExplicitSlice ? computeFilteredSnapshot(f).kpis.find((k) => k.id === id)! : kpi;
      const scope = slice.hasExplicitSlice ? formatFilterSummaryParts(f).join(' • ') : 'Full 2024–2026 Baseline';
      return {
        text: `**KPI #${slicedKpi.id}: ${slicedKpi.name} (${scope}):**\n• **Actual Value:** **${slicedKpi.display}** (Target: **${slicedKpi.target}** | BRD Baseline: **${slicedKpi.brdBaseline}** | Status: **${slicedKpi.status.toUpperCase()}**).\n• **Pillar & Cadence:** ${slicedKpi.pillar} (${slicedKpi.cadence}).\n• **Exact Formula:** \`${slicedKpi.formula}\``,
        speechText: `KPI ${slicedKpi.id}, ${slicedKpi.name}, for ${scope}, is ${slicedKpi.display} against a target of ${slicedKpi.target}.`,
        metrics: [
          { label: 'Actual Value', value: slicedKpi.display, tone: slicedKpi.status === 'critical' ? 'bad' : slicedKpi.status === 'good' ? 'good' : 'warn' },
          { label: 'Target', value: slicedKpi.target, tone: 'good' },
          { label: 'BRD Baseline', value: slicedKpi.brdBaseline },
          { label: 'Cadence', value: slicedKpi.cadence },
        ],
        suggestedTab: { tab: 'overview', label: 'View in 16-KPI Command' },
      };
    }
  }

  // 5. Counting Questions ("How many MSME vendors / ISO / Blacklisted / Delayed projects / Highway projects / BOQ items / GST?")
  if (isCountOp) {
    if (hasWord(ql, ['vendor', 'vendors', 'supplier', 'suppliers'])) {
      const pool = getFilteredVendors(f);
      const msmeCnt = pool.filter((v) => v.msme).length;
      const isoCnt = pool.filter((v) => v.iso9001).length;
      const activeCnt = pool.filter((v) => v.status === 'Active').length;
      const onHoldCnt = pool.filter((v) => v.status === 'On Hold').length;
      const blackCnt = pool.filter((v) => v.status === 'Blacklisted').length;
      const fr08Cnt = pool.filter((v) => v.fr08Alert).length;
      const scopeLabel = [f.region !== 'ALL' ? f.region : null, f.category !== 'ALL' ? f.category : null, f.tier !== 'ALL' ? f.tier : null].filter(Boolean).join(' • ') || 'All 250 Vendors';
      const msmeSpend = pool.filter((v) => v.msme).reduce((s, v) => s + v.spendCr, 0);
      return {
        text: `**Exact Supplier Counts (${scopeLabel} — ${pool.length} Vendors):**\n• **Status:** **${activeCnt}** Active | **${onHoldCnt}** On Hold | **${blackCnt}** Blacklisted | **${fr08Cnt}** Triggering FR-08 Risk Alerts.\n• **Compliance Flags:** **${msmeCnt}** MSME-Registered (**${Math.round((msmeCnt / (pool.length || 1)) * 100)}%**, driving **${formatCr(msmeSpend)}**) | **${isoCnt}** ISO 9001 Certified (**${Math.round((isoCnt / (pool.length || 1)) * 100)}%**).\n• **Tier Mix:** T1: **${pool.filter((v) => v.tier === 'Tier-1 Strategic').length}**, T2: **${pool.filter((v) => v.tier === 'Tier-2 Preferred').length}**, T3: **${pool.filter((v) => v.tier === 'Tier-3 Standard').length}**, T4: **${pool.filter((v) => v.tier === 'Tier-4 Ad-hoc').length}**.`,
        speechText: `Across ${pool.length} matching suppliers, ${activeCnt} are active, ${onHoldCnt} are on hold, ${blackCnt} are blacklisted, and ${fr08Cnt} trigger F R 08 risk alerts. ${msmeCnt} vendors are M S M E registered and ${isoCnt} hold I S O 9001 certification.`,
        metrics: [
          { label: 'Matching Vendors', value: `${pool.length}` },
          { label: 'MSME Registered', value: `${msmeCnt} (${Math.round((msmeCnt / (pool.length || 1)) * 100)}%)` },
          { label: 'ISO 9001 Certified', value: `${isoCnt}` },
          { label: 'Blacklisted / On Hold', value: `${blackCnt} / ${onHoldCnt}`, tone: blackCnt > 0 ? 'bad' : 'good' },
        ],
        suggestedTab: { tab: 'vendors', label: 'Filter Vendor Registry' },
      };
    }

    if (hasWord(ql, ['project', 'projects', 'site', 'sites'])) {
      const pool = getFilteredProjects(f);
      const types = Array.from(new Set(pool.map((p) => p.type))).map((t) => ({
        type: t,
        count: pool.filter((p) => p.type === t).length,
        spend: pool.filter((p) => p.type === t).reduce((s, p) => s + p.spendCr, 0),
      })).sort((a, b) => b.count - a.count);
      const inProg = pool.filter((p) => p.status === 'In Progress').length;
      const comp = pool.filter((p) => p.status === 'Completed').length;
      const delayed = pool.filter((p) => p.status === 'Delayed').length;
      const over95 = pool.filter((p) => p.budgetBurnPct > 95).length;
      return {
        text: `**Exact Project Site Counts (${f.region !== 'ALL' ? `${f.region} Region — ` : ''}${pool.length} Projects):**\n• **Execution Status:** **${inProg}** In Progress | **${comp}** Completed | **${delayed}** Delayed | **${over95}** exceeding 95% budget burn.\n• **Asset Breakdown:** ${types.map((t) => `${t.type}: **${t.count}**`).join(' • ')}.`,
        speechText: `Out of ${pool.length} matching construction projects, ${inProg} are in progress, ${comp} are completed, and ${delayed} are delayed, with ${over95} exceeding 95 percent budget burn.`,
        metrics: [
          { label: 'Total Projects', value: `${pool.length}` },
          { label: 'In Progress / Completed', value: `${inProg} / ${comp}` },
          { label: 'Delayed Sites', value: `${delayed}`, tone: delayed > 0 ? 'bad' : 'good' },
          { label: 'Burn > 95%', value: `${over95}`, tone: over95 > 0 ? 'warn' : 'good' },
        ],
        table: {
          headers: ['Project Type', 'Sites', 'Combined Spend'],
          rows: types.map((t) => [t.type, `${t.count}`, formatCr(t.spend)]),
        },
        suggestedTab: { tab: 'risk', label: 'Inspect All Projects' },
      };
    }

    if (hasWord(ql, ['material', 'materials', 'item', 'items', 'boq'])) {
      const byGst = [5, 12, 18, 28].map((g) => ({
        gst: `${g}% GST`,
        count: DATA.materials.filter((m) => m.gstPct === g).length,
      })).filter((x) => x.count > 0);
      return {
        text: `**BOQ Material Catalog Counts (${DATA.materials.length} Items Across ${DATA.categories.length} Categories):**\n• **GST Slab Split:** ${byGst.map((x) => `${x.gst}: **${x.count}** items`).join(' • ')}.`,
        speechText: `The B O Q catalog contains ${DATA.materials.length} materials and services across ${DATA.categories.length} procurement categories.`,
        metrics: byGst.map((x) => ({ label: x.gst, value: `${x.count} items` })),
        suggestedTab: { tab: 'data', label: 'Search 144 BOQ Items' },
      };
    }
  }

  // 6. Exception Records Lookup ("single highest PPV PO", "largest emergency PO", "most overdue invoice", "worst audit")
  if (hasAny(ql, ['single ', 'individual ', 'highest single', 'largest po', 'biggest po', 'largest invoice', 'most overdue invoice']) && hasWord(ql, ['po', 'order', 'invoice', 'bill', 'audit'])) {
    if (hasWord(ql, ['invoice', 'bill']) || hasAny(ql, ['overdue'])) {
      const list = [...DATA.exceptions.invoiceExceptions].sort((a, b) => b.overdueDays - a.overdueDays || b.outstandingINR - a.outstandingINR).slice(0, 5);
      const top = list[0];
      return {
        text: `**Top Overdue / Disputed Vendor Invoices (${list.length} Highest Exposure):**\n• **#1 Most Overdue:** **${top.invoiceId}** (Vendor: **${top.vendorName}**, ${top.msme ? 'MSME' : 'Non-MSME'}) — **${top.overdueDays} days overdue**, Open Balance: **${formatLakhsOrCr(top.outstandingINR)}** (${top.reason || top.status}).`,
        speechText: `The most overdue exception invoice is ${top.invoiceId} from ${top.vendorName} at ${top.overdueDays} days overdue with ${formatLakhsOrCr(top.outstandingINR)} outstanding.`,
        metrics: [
          { label: 'Top Overdue Bill', value: top.invoiceId },
          { label: 'Overdue Days', value: `${top.overdueDays}d`, tone: 'bad' },
          { label: 'Open Amount', value: formatLakhsOrCr(top.outstandingINR), tone: 'bad' },
        ],
        table: {
          headers: ['Invoice', 'Vendor', 'Overdue', 'Open Amt', 'Status'],
          rows: list.map((i) => [i.invoiceId, i.vendorName, `${i.overdueDays}d`, formatLakhsOrCr(i.outstandingINR), i.msme ? 'MSME' : i.status]),
        },
        suggestedTab: { tab: 'finance', label: 'Open Invoice Exception Queue' },
      };
    }
    if (metric === 'emergency') {
      const list = [...DATA.exceptions.emergencyPOs].sort((a, b) => b.spendINR - a.spendINR).slice(0, 5);
      const top = list[0];
      return {
        text: `**Largest Individual Emergency POs:**\n• **#1 Largest Emergency PO:** **${top.poId}** (${top.date}) to **${top.vendorName}** for **${top.projectId}** — **${formatLakhsOrCr(top.spendINR)}** (PPV: **${formatLakhsOrCr(top.ppvINR)}**, Buyer: **${top.buyer}**).`,
        speechText: `The largest individual emergency purchase order is ${top.poId} dated ${top.date} with ${top.vendorName} worth ${formatLakhsOrCr(top.spendINR)}.`,
        table: {
          headers: ['PO ID', 'Date', 'Vendor', 'Spend', 'PPV'],
          rows: list.map((p) => [p.poId, p.date, p.vendorName, formatLakhsOrCr(p.spendINR), formatLakhsOrCr(p.ppvINR)]),
        },
        suggestedTab: { tab: 'spend', label: 'Open Emergency POs' },
      };
    }
    const list = [...DATA.exceptions.highPpvPOs].sort((a, b) => b.ppvINR - a.ppvINR).slice(0, 5);
    const top = list[0];
    return {
      text: `**Highest Individual Purchase Price Variance (PPV) POs:**\n• **#1 Highest Single-PO PPV:** **${top.poId}** (${top.date}) to **${top.vendorName}** for **${top.itemName}** — **${formatLakhsOrCr(top.ppvINR)} PPV** on **${formatLakhsOrCr(top.spendINR)}** spend.`,
      speechText: `The single highest price variance purchase order is ${top.poId} with ${top.vendorName} for ${top.itemName}, incurring ${formatLakhsOrCr(top.ppvINR)} in price variance.`,
      table: {
        headers: ['PO ID', 'Vendor', 'Item', 'PPV Leakage', 'Spend'],
        rows: list.map((p) => [p.poId, p.vendorName, p.itemName, formatLakhsOrCr(p.ppvINR), formatLakhsOrCr(p.spendINR)]),
      },
      suggestedTab: { tab: 'spend', label: 'Inspect High-PPV POs' },
    };
  }

  // 7. Dynamic Entity Ranking by ANY Metric ("Which vendor/project/category/month/region has highest/lowest/best/worst X?")
  const isPositiveMetric = (m: MetricKey) => m === 'otif' || m === 'quality' || m === 'compliance' || m === 'score' || m === 'audit';
  const shouldSortAsc = (m: MetricKey) => {
    if (isMinOp) return true;
    if (isMaxOp) return false;
    if (isBestOp) return !isPositiveMetric(m);
    if (isWorstOp) return isPositiveMetric(m);
    return false;
  };

  if (isRankOp && hasWord(ql, ['vendor', 'vendors', 'supplier', 'suppliers'])) {
    const m: MetricKey = metric || (isWorstOp || isBestOp ? 'score' : 'spend');
    const asc = shouldSortAsc(m);
    const pool = getFilteredVendors(f).filter((v) => v.poCount >= 5);
    const sorted = [...pool].sort((a, b) => asc ? getVendorMetricVal(a, m) - getVendorMetricVal(b, m) : getVendorMetricVal(b, m) - getVendorMetricVal(a, m));
    const top5 = sorted.slice(0, 5);
    const winner = top5[0];
    const dirLabel = isBestOp ? 'Best' : isWorstOp ? 'Worst' : asc ? 'Lowest' : 'Highest';
    const timeNote =
      f.year !== 'ALL' || f.quarter !== 'ALL' || f.month !== 'ALL' || f.dateFrom || f.dateTo
        ? `\n• *Transparency Note:* Vendor-level leaderboard rows reflect **2024–2026 cumulative supplier totals** matching your region/category/tier criteria.`
        : '';
    return {
      text: `**${dirLabel} Vendor by ${METRIC_LABELS[m]} (Among ${pool.length} Suppliers):**\n• **#1 Result:** **${winner.name} (${winner.id})** (${winner.tier}, ${winner.region}) with **${formatVendorMetricCell(winner, m)}** (${METRIC_LABELS[m]}), total spend **${formatCr(winner.spendCr)}**, and Composite Score **${winner.compositeScore}/100**.${timeNote}`,
      speechText: `The vendor with the ${dirLabel.toLowerCase()} ${METRIC_LABELS[m]} is ${winner.name}, vendor ID ${winner.id}, at ${formatVendorMetricCell(winner, m)}, with ${winner.spendCr} crore rupees total spend.`,
      metrics: [
        { label: `#1 (${dirLabel})`, value: winner.name },
        { label: METRIC_LABELS[m], value: formatVendorMetricCell(winner, m), tone: ql.includes('worst') || m === 'ppv' || m === 'incidents' ? 'bad' : 'neutral' },
        { label: 'Vendor Spend', value: formatCr(winner.spendCr) },
        { label: 'Score / Status', value: `${winner.compositeScore}/100 (${winner.status})` },
      ],
      table: {
        headers: ['Vendor', 'Tier', METRIC_LABELS[m], 'Spend', 'Score'],
        rows: top5.map((v) => [v.name, v.tier.split(' ')[0], formatVendorMetricCell(v, m), formatCr(v.spendCr), `${v.compositeScore}/100`]),
      },
      suggestedTab: { tab: 'vendors', label: 'Inspect Vendor Leaderboard' },
    };
  }

  if (isRankOp && hasWord(ql, ['project', 'projects', 'site', 'sites'])) {
    const m: MetricKey = metric || (isWorstOp || isBestOp ? 'otif' : 'burn');
    const asc = shouldSortAsc(m);
    const pool = getFilteredProjects(f);
    const sorted = [...pool].sort((a, b) => asc ? getProjectMetricVal(a, m) - getProjectMetricVal(b, m) : getProjectMetricVal(b, m) - getProjectMetricVal(a, m));
    const top5 = sorted.slice(0, 5);
    const winner = top5[0];
    const dirLabel = isBestOp ? 'Best' : isWorstOp ? 'Worst' : asc ? 'Lowest' : 'Highest';
    return {
      text: `**${dirLabel} Project Site by ${METRIC_LABELS[m]} (${pool.length} Sites):**\n• **#1 Site:** **${winner.name}** (${winner.type}, ${winner.city} — PM: **${winner.manager}**) at **${formatProjectMetricCell(winner, m)}** (${METRIC_LABELS[m]}), total spend **${formatCr(winner.spendCr)}** vs budget **${formatCr(winner.budgetCr)}**.`,
      speechText: `The project site with the ${dirLabel.toLowerCase()} ${METRIC_LABELS[m]} is ${winner.name} in ${winner.city} at ${formatProjectMetricCell(winner, m)}.`,
      metrics: [
        { label: `#1 Site (${dirLabel})`, value: winner.id },
        { label: METRIC_LABELS[m], value: formatProjectMetricCell(winner, m), tone: ql.includes('worst') || m === 'ppv' || m === 'delay' ? 'bad' : 'neutral' },
        { label: 'Site Spend / Budget', value: `${formatCr(winner.spendCr)} / ${formatCr(winner.budgetCr)}` },
      ],
      table: {
        headers: ['Project Site', 'Status', METRIC_LABELS[m], 'Burn %', 'OTIF %'],
        rows: top5.map((p) => [p.name, p.status, formatProjectMetricCell(p, m), `${p.budgetBurnPct}%`, `${p.otifPct}%`]),
      },
      suggestedTab: { tab: 'risk', label: 'Explore Project Portfolio' },
    };
  }

  if (isRankOp && hasWord(ql, ['month', 'months'])) {
    const series = DATA.monthlySeries.filter((m) => (f.year === 'ALL' ? true : m.year === f.year));
    const mKey = metric || (isWorstOp || isBestOp ? 'otif' : 'spend');
    const getMVal = (x: (typeof DATA.monthlySeries)[number]) =>
      mKey === 'ppv' ? x.ppvCr : mKey === 'otif' ? x.otifPct : mKey === 'delay' ? x.avgDelayDays : mKey === 'emergency' ? x.emergPct : mKey === 'rejection' ? x.rejRatePct : mKey === 'incidents' ? x.incidents : mKey === 'overdue' ? x.overdueCr : mKey === 'retention' ? x.retentionCr : mKey === 'discrepancy' ? x.discRatePct : mKey === 'invoiced' ? x.invoicedCr : x.spendCr;
    const asc = shouldSortAsc(mKey);
    const sorted = [...series].sort((a, b) => (asc ? getMVal(a) - getMVal(b) : getMVal(b) - getMVal(a)));
    const top5 = sorted.slice(0, 5);
    const w = top5[0];
    const dirLabel = isBestOp ? 'Best' : isWorstOp ? 'Worst' : asc ? 'Lowest' : 'Highest';
    return {
      text: `**${dirLabel} Month by ${METRIC_LABELS[mKey]} (${f.year === 'ALL' ? '2024–2026' : f.year}):**\n• **#1 Month:** **${w.ym}**${w.isMonsoon ? ' (Monsoon)' : ''} — Spend: **${formatCr(w.spendCr)}** | PPV: **${formatCr(w.ppvCr, true)}** | OTIF: **${w.otifPct}%** | Avg Delay: **${w.avgDelayDays}d** | Emergencies: **${w.emergPct}%**.`,
      speechText: `The month with the ${dirLabel.toLowerCase()} ${METRIC_LABELS[mKey]} is ${w.ym}, recording ${w.spendCr} crore rupees spend, ${w.ppvCr} crore rupees price variance, and ${w.otifPct} percent on-time in-full.`,
      table: {
        headers: ['Month', 'PO Spend', 'PPV', 'OTIF %', 'Avg Delay'],
        rows: top5.map((x) => [x.ym, formatCr(x.spendCr), formatCr(x.ppvCr, true), `${x.otifPct}%`, `${x.avgDelayDays}d`]),
      },
      suggestedTab: { tab: 'overview', label: 'Inspect Monthly Trend' },
    };
  }

  // 8. Year Comparison (2024 vs 2025 vs 2026 — optionally scoped to any Region/Category/Tier/Quarter!)
  if (
    slice.yearsMentioned.length >= 2 ||
    hasAny(ql, ['2024 vs', '2025 vs', 'compare year', 'yearly trend', 'year over year', 'year-over-year', 'three year', '3 year', '3-year'])
  ) {
    const years: ('2024' | '2025' | '2026')[] = ['2024', '2025', '2026'];
    const baseSlice = { ...f, year: 'ALL' as const };
    const rows = years.map((yr) => {
      const s = computeFilteredSnapshot({ ...baseSlice, year: yr });
      return { yr, s };
    });
    const scope = formatFilterSummaryParts(baseSlice).join(' • ') || 'Enterprise Full Scope';
    return {
      text: `**Year-over-Year Exact Comparison — 2024 vs 2025 vs 2026 (${scope}):**\n• **2024:** **${formatCr(rows[0].s.poSpendCr)}** (${rows[0].s.poCount.toLocaleString('en-IN')} POs) | PPV: **${formatCr(rows[0].s.ppvCr, true)}** | OTIF: **${rows[0].s.otifPct}%** | Emergencies: **${rows[0].s.emergPct}%**.\n• **2025:** **${formatCr(rows[1].s.poSpendCr)}** (${rows[1].s.poCount.toLocaleString('en-IN')} POs) | PPV: **${formatCr(rows[1].s.ppvCr, true)}** | OTIF: **${rows[1].s.otifPct}%** | Emergencies: **${rows[1].s.emergPct}%**.\n• **2026:** **${formatCr(rows[2].s.poSpendCr)}** (${rows[2].s.poCount.toLocaleString('en-IN')} POs) | PPV: **${formatCr(rows[2].s.ppvCr, true)}** | OTIF: **${rows[2].s.otifPct}%** | Emergencies: **${rows[2].s.emergPct}%**.`,
      speechText: `Comparing 2024, 2025, and 2026 for ${scope}: spend was ${rows[0].s.poSpendCr} crore in 2024, ${rows[1].s.poSpendCr} crore in 2025, and ${rows[2].s.poSpendCr} crore in 2026.`,
      metrics: rows.map((r) => ({
        label: `${r.yr} Spend / OTIF`,
        value: `${formatCr(r.s.poSpendCr)} (${r.s.otifPct}%)`,
      })),
      table: {
        headers: ['Year', 'POs', 'PO Spend', 'PPV', 'OTIF %', 'Open AP'],
        rows: rows.map((r) => [r.yr, r.s.poCount.toLocaleString('en-IN'), formatCr(r.s.poSpendCr), formatCr(r.s.ppvCr, true), `${r.s.otifPct}%`, formatCr(r.s.outstandingCr)]),
      },
      suggestedTab: { tab: 'overview', label: 'Explore Year-by-Year' },
    };
  }

  // 9. Quarterly Comparison ("Compare Q1 vs Q2 vs Q3 vs Q4" optionally for a specific Year/Region/Category)
  const qMentionsCount = ['q1', 'q2', 'q3', 'q4'].filter((qr) => new RegExp(`\\b${qr}\\b`).test(ql)).length;
  if ((hasAny(ql, ['quarter', 'quarterly']) || qMentionsCount >= 2) && (f.quarter === 'ALL' || isCompareOp)) {
    const baseSlice = { ...f, quarter: 'ALL' as const };
    const qRows = (['Q1', 'Q2', 'Q3', 'Q4'] as const).map((qr) => ({
      qr,
      s: computeFilteredSnapshot({ ...baseSlice, quarter: qr }),
    }));
    const peakQ = [...qRows].sort((a, b) => b.s.poSpendCr - a.s.poSpendCr)[0];
    const q3 = qRows[2];
    const scope = formatFilterSummaryParts(baseSlice).join(' • ') || '2024–2026 Combined';
    return {
      text: `**Exact Quarterly Breakdown Q1–Q4 (${scope}):**\n• **Peak Spend Quarter:** **${peakQ.qr}** at **${formatCr(peakQ.s.poSpendCr)}** (${peakQ.s.poCount.toLocaleString('en-IN')} POs, **${peakQ.s.otifPct}% OTIF**).\n• **Monsoon Quarter (Q3: Jul–Sep):** Spend is **${formatCr(q3.s.poSpendCr)}** with OTIF at **${q3.s.otifPct}%** and avg delay **${q3.s.avgDelayDays} days**.`,
      speechText: `Across Q1 through Q4 for ${scope}, ${peakQ.qr} records peak spend at ${peakQ.s.poSpendCr} crore rupees. In Q3 monsoon quarter, on-time in-full is ${q3.s.otifPct} percent with ${q3.s.avgDelayDays} days average delay.`,
      metrics: qRows.map((x) => ({
        label: `${x.qr} Spend / OTIF`,
        value: `${formatCr(x.s.poSpendCr)} (${x.s.otifPct}%)`,
      })),
      table: {
        headers: ['Quarter', 'POs', 'Spend', 'PPV', 'OTIF %', 'Avg Delay'],
        rows: qRows.map((x) => [x.qr, x.s.poCount.toLocaleString('en-IN'), formatCr(x.s.poSpendCr), formatCr(x.s.ppvCr, true), `${x.s.otifPct}%`, `${x.s.avgDelayDays}d`]),
      },
      suggestedTab: { tab: 'overview', label: 'Slice Dashboard by Quarter' },
    };
  }

  // 10. Exact Slice Query (Date Range, Quarter, Month, Single Year, or Multi-Dimension Slice)
  if (slice.hasExplicitSlice && (f.dateFrom || f.dateTo || f.quarter !== 'ALL' || f.month !== 'ALL' || f.year !== 'ALL' || (f.region !== 'ALL' && (f.category !== 'ALL' || f.tier !== 'ALL')) || (activeDashboardFilters && hasActiveFilters(activeDashboardFilters) && hasAny(ql, ['current', 'active', 'this slice', 'this view', 'filtered'])))) {
    const snap = computeFilteredSnapshot(f);
    const scope = formatFilterSummaryParts(f).join(' • ');
    const monthly = getFilteredMonthly(f);
    const ageing = getFilteredAgeingBuckets(f);
    const defects = getFilteredDefectReasons(f);
    const approvals = getFilteredApprovalLevels(f);

    // Tailor the slice headline directly to the metric requested if specified!
    let focusLine = '';
    if (metric === 'retention') {
      focusLine = `**5% Retention Reserve** in this slice totals **${formatCr(snap.retentionCr)}** (Ratio: **${snap.kpis[12].display}** of base invoiced volume).`;
    } else if (metric === 'msme' || metric === 'overdue' || metric === 'outstanding') {
      focusLine = `**Open Payables:** **${formatCr(snap.outstandingCr)}** (**${snap.kpis[9].display}** overdue) | **MSME On-Time ≤45d:** **${snap.msmeOnTimePct}%** (**${snap.msmeOverdueCount.toLocaleString('en-IN')}** overdue MSME bills totaling **${formatCr(snap.msmeOverdueCr)}**).`;
    } else if (metric === 'otif' || metric === 'delay') {
      focusLine = `**OTIF Rate:** **${snap.otifPct}%** | **Avg Delay Days:** **${snap.avgDelayDays} days** | Monsoon delay prob: **${snap.monsoonDelayProbPct}%** vs Non-Monsoon **${snap.nonMonsoonDelayProbPct}%**.`;
    } else if (metric === 'ppv' || metric === 'emergency' || metric === 'compliance') {
      focusLine = `**Net PPV:** **${formatCr(snap.ppvCr, true)}** | **Contract Compliance:** **${snap.kpis[1].display}** | **Emergency POs:** **${snap.emergPct}%**.`;
    } else if (metric === 'rejection' || metric === 'quality') {
      focusLine = `**First-Pass Quality:** **${snap.kpis[7].display}** | **Material Rejection:** **${snap.rejRatePct}%**${defects[0] ? ` (Top defect: **${defects[0].reason}**, ${defects[0].rejectedQty.toLocaleString('en-IN')} units)` : ''}.`;
    } else if (metric === 'audit' || metric === 'incidents') {
      focusLine = `**Site Audits:** **${snap.auditCount.toLocaleString('en-IN')}** audits (**${snap.kpis[13].display}** Pass Rate, Avg Score **${snap.avgAuditScore}/100**) with **${snap.totalIncidents}** safety incidents.`;
    }

    return {
      text: `**Exact Filtered Data Answer (${scope}):**\n${focusLine ? `• **Requested Metric Focus:** ${focusLine}\n` : ''}• **Volume & Spend:** **${formatCr(snap.poSpendCr)}** PO spend (**${snap.poCount.toLocaleString('en-IN')}** POs) | **${formatCr(snap.invoicedCr)}** invoiced (**${snap.invoiceCount.toLocaleString('en-IN')}** bills) | **${formatCr(snap.paidCr)}** paid.\n• **Fulfillment & Risk:** Net PPV **${formatCr(snap.ppvCr, true)}** | Emergency **${snap.emergPct}%** | OTIF **${snap.otifPct}%** | Avg Delay **${snap.avgDelayDays}d** | Rejection **${snap.rejRatePct}%** | Open AP **${formatCr(snap.outstandingCr)}** | Audit Avg **${snap.avgAuditScore}/100**.`,
      speechText: `For ${scope}, purchase order spend is ${snap.poSpendCr} crore rupees across ${snap.poCount} purchase orders, net price variance is ${snap.ppvCr} crore rupees, on-time in-full is ${snap.otifPct} percent, and open payables stand at ${snap.outstandingCr} crore rupees.`,
      metrics: [
        { label: 'PO Spend (POs)', value: `${formatCr(snap.poSpendCr)} (${snap.poCount.toLocaleString('en-IN')})` },
        { label: 'Net PPV', value: formatCr(snap.ppvCr, true), tone: snap.ppvCr > 0 ? 'bad' : 'good' },
        { label: 'OTIF / Delay', value: `${snap.otifPct}% / ${snap.avgDelayDays}d`, tone: snap.otifPct >= 85 ? 'good' : 'warn' },
        { label: 'Open AP / Ret.', value: `${formatCr(snap.outstandingCr)} / ${formatCr(snap.retentionCr)}` },
      ],
      table:
        metric === 'outstanding' || metric === 'overdue' || metric === 'msme'
          ? {
              headers: ['Ageing Bucket', 'Bills', 'Open AP', 'MSME AP'],
              rows: ageing.map((b) => [b.bucket, `${b.count}`, formatCr(b.outstandingCr), formatCr(b.msmeOutstandingCr)]),
            }
          : hasAny(ql, ['approval'])
            ? {
                headers: ['Approval', 'POs', 'Spend', 'PPV'],
                rows: approvals.map((a) => [a.level, `${a.poCount}`, formatCr(a.spendCr), formatCr(a.ppvCr, true)]),
              }
            : snap.categories.length > 1
              ? {
                  headers: ['Category in Slice', 'Spend', 'PPV', 'OTIF %'],
                  rows: snap.categories.slice(0, 4).map((c) => [c.category, formatCr(c.spendCr), formatCr(c.ppvCr, true), `${c.otifPct}%`]),
                }
              : monthly.length > 1
                ? {
                    headers: ['Period', 'Spend', 'Emerg Spend', 'OTIF %'],
                    rows: monthly.slice(-5).map((m) => [m.ym, formatCr(m.spendCr), formatCr(m.emergSpendCr), `${m.otifPct}%`]),
                  }
                : undefined,
      suggestedTab: {
        tab: metric === 'outstanding' || metric === 'overdue' || metric === 'msme' || metric === 'retention' ? 'finance' : metric === 'audit' || metric === 'incidents' ? 'risk' : 'overview',
        label: 'Inspect Slice in Dashboard',
      },
    };
  }

  // 11. Single Region vs Regional Comparison
  if (f.region !== 'ALL') {
    const reg = DATA.regions.find((r) => r.region === f.region)!;
    const snap = computeFilteredSnapshot({ ...DEFAULT_FILTERS, region: reg.region });
    return {
      text: `**${reg.region} Region Exact Breakdown:**\n• **Spend & Orders:** **${formatCr(reg.spendCr)}** across **${reg.poCount.toLocaleString('en-IN')}** POs | PPV: **${formatCr(reg.ppvCr, true)}** | Emergency Orders: **${reg.emergPct}%**.\n• **Delivery & Monsoon:** OTIF: **${reg.otifPct}%** | Avg Delay: **${reg.avgDelayDays}d** | Monsoon Delay: **${reg.monsoonAvgDelay}d** vs Non-Monsoon **${reg.nonMonsoonAvgDelay}d** | Rejection: **${reg.rejRatePct}%**.\n• **Cash Flow:** **${formatCr(reg.invoicedCr)}** invoiced | **${formatCr(reg.outstandingCr)}** open payables (**${formatCr(reg.overdueCr)}** overdue) | **${formatCr(reg.retentionCr)}** retention.`,
      speechText: `${reg.region} region accounts for ${reg.spendCr} crore rupees across ${reg.poCount} purchase orders, with ${reg.ppvCr} crore rupees price variance, ${reg.otifPct} percent on-time in-full delivery, and ${reg.outstandingCr} crore rupees open payables.`,
      metrics: [
        { label: `${reg.region} Spend`, value: formatCr(reg.spendCr) },
        { label: 'PPV Variance', value: formatCr(reg.ppvCr, true), tone: reg.ppvCr > 0 ? 'bad' : 'good' },
        { label: 'OTIF %', value: `${reg.otifPct}%`, tone: reg.otifPct >= 80 ? 'good' : 'warn' },
        { label: 'Open / Overdue AP', value: `${formatCr(reg.outstandingCr)} / ${formatCr(reg.overdueCr)}` },
      ],
      table: {
        headers: [`Top Categories (${reg.region})`, 'Spend', 'PPV', 'OTIF %'],
        rows: snap.categories.slice(0, 4).map((c) => [c.category, formatCr(c.spendCr), formatCr(c.ppvCr, true), `${c.otifPct}%`]),
      },
      suggestedTab: { tab: 'risk', label: `Inspect ${reg.region} Sites` },
    };
  }

  if (hasWord(ql, ['region', 'regions', 'north', 'south', 'east', 'west', 'zone', 'geography'])) {
    const bySpend = [...DATA.regions].sort((a, b) => b.spendCr - a.spendCr);
    const worstOtif = [...DATA.regions].sort((a, b) => a.otifPct - b.otifPct)[0];
    const highestPpv = [...DATA.regions].sort((a, b) => b.ppvCr - a.ppvCr)[0];
    return {
      text: `**Exact Regional Comparison (North, South, East, West):**\n• **Highest Spend:** **${bySpend[0].region}** leads at **${formatCr(bySpend[0].spendCr)}** (**${bySpend[0].poCount.toLocaleString('en-IN')}** POs).\n• **Highest PPV Leakage:** **${highestPpv.region}** at **${formatCr(highestPpv.ppvCr, true)}**.\n• **Lowest OTIF / Monsoon Risk:** **${worstOtif.region}** at **${worstOtif.otifPct}% OTIF** (**${worstOtif.monsoonAvgDelay}d** monsoon delay).`,
      speechText: `Across the four regions, ${bySpend[0].region} has the highest spend at ${bySpend[0].spendCr} crore rupees, ${highestPpv.region} has the highest price variance at ${highestPpv.ppvCr} crore rupees, and ${worstOtif.region} has the lowest on-time in-full at ${worstOtif.otifPct} percent.`,
      metrics: bySpend.map((r) => ({ label: `${r.region} Spend / OTIF`, value: `${formatCr(r.spendCr)} (${r.otifPct}%)` })),
      table: {
        headers: ['Region', 'POs', 'Spend', 'PPV', 'OTIF %', 'Open AP'],
        rows: bySpend.map((r) => [r.region, r.poCount.toLocaleString('en-IN'), formatCr(r.spendCr), formatCr(r.ppvCr, true), `${r.otifPct}%`, formatCr(r.outstandingCr)]),
      },
      suggestedTab: { tab: 'risk', label: 'Open Regional Sites' },
    };
  }

  // 12. Data Schema, Star Schema & Which Side Has What
  if (hasAny(ql, ['schema', 'dictionary', 'table', 'column', 'data detail', 'data description', 'explain data', 'explain the data', 'which data', 'which side', 'dataset', 'csv'])) {
    return {
      text: `**6-Table Star Schema Description (${ct.recordsTotal.toLocaleString('en-IN')} Rows | Jan 2024 – Dec 2026 | INR):**\n• **Master / Reference Side (3 Dimensions — 454 rows):** \`dim_vendors.csv\` (**${ct.vendorCount}** suppliers, tiers, MSME/ISO), \`dim_projects.csv\` (**${ct.projectCount}** project sites & budgets), \`dim_materials_services.csv\` (**${ct.itemCount}** BOQ items across 12 categories).\n• **Transaction Side (3 Facts — 76,648 rows):** \`fact_purchase_orders.csv\` (**${ct.poCount.toLocaleString('en-IN')}** POs — prices, PPV, OTIF, delays, quality), \`fact_invoices_payments.csv\` (**${ct.invoiceCount.toLocaleString('en-IN')}** bills — open AP, ageing, 5% retention, TDS, discrepancies), \`fact_vendor_site_audits.csv\` (**${ct.auditCount.toLocaleString('en-IN')}** site safety & quality audits).`,
      speechText: `The dataset has 77,102 rows across 6 CSV files from January 2024 to December 2026. Three dimension tables cover 250 vendors, 60 projects, and 144 B O Q materials, and three fact tables cover 35,000 purchase orders, 37,148 invoices, and 4,500 site audits.`,
      metrics: [
        { label: 'Total Rows', value: ct.recordsTotal.toLocaleString('en-IN') },
        { label: 'Dimension Side', value: '3 CSVs (454 rows)' },
        { label: 'Transaction Side', value: '3 CSVs (76,648 rows)' },
      ],
      suggestedTab: { tab: 'data', label: 'Open Data Details Page' },
    };
  }

  // 13. BRD Requirements, Governance, Levers & Roadmap
  if (hasAny(ql, ['brd', 'functional requirement', 'fr-0', 'nfr-', 'roadmap', 'horizon', 'lever', 'steering', 'brief'])) {
    return {
      text: `**BRD-PROC-2026-01 Executive Brief (6 Sections):**\n• **Diagnostic Baseline:** **${formatCr(ct.poSpendCr)}** PO spend (**${ct.projectCount}** sites, **${ct.vendorCount}** vendors) | **11.8%** emergency POs | **${DATA.kpis[0].display}** PPV leakage | **${DATA.kpis[4].display}** OTIF.\n• **Functional Controls (FR-01–08) & NFR-01–03:** +2% rate-card tolerance lock (FR-01), emergency gatekeeper >5% (FR-02), weighted 0–100 Vendor Scorecard (FR-03), automated 3-way match (FR-04), MSME ≤45d tracker (FR-05), 5% DLP retention ledger (FR-06), Jun–Sep monsoon +3–5d buffer (FR-07), EHS auto-hold <65 audit / ≥2 incidents (FR-08).\n• **Annual Opportunity:** 5 levers unlock **₹22.5 Cr – ₹31.0 Cr/year** across Horizons 1–3 (2027–2029).`,
      speechText: `BRD PROC 2026 01 addresses 15.90 crore rupees in price variance leakage and 63.5 percent on-time in-full across 1,754.02 crore rupees in spend. Enforcing requirements F R 01 through F R 08 and executing the 5 cost-saving levers unlocks 22.5 to 31 crore rupees annually.`,
      metrics: [
        { label: 'Annual Savings Target', value: '₹22.5–31.0 Cr', tone: 'good' },
        { label: 'KPI Framework', value: '16 KPIs (4 Pillars)' },
        { label: 'Controls', value: 'FR-01–08 / NFR-01–03' },
      ],
      suggestedTab: { tab: 'brd-brief', label: 'Open BRD Brief Page' },
    };
  }

  // 14. Project Portfolio Summary
  if (hasWord(ql, ['project', 'projects', 'site', 'sites']) || metric === 'burn') {
    const delayed = DATA.projects.filter((p) => p.status === 'Delayed');
    const over95 = DATA.projects.filter((p) => p.budgetBurnPct > 95);
    const highBurn = [...DATA.projects].sort((a, b) => b.budgetBurnPct - a.budgetBurnPct).slice(0, 5);
    return {
      text: `**Project Portfolio Summary (${DATA.projects.length} Construction Sites):**\n• **Budget Utilization:** **${formatCr(ct.poSpendCr)}** PO spend vs **${formatCr(ct.totalBudgetCr)}** combined contract budget (**${DATA.kpis[15].display}** portfolio burn vs ≤95% target).\n• **Risk Flags:** **${delayed.length}** sites are currently **Delayed**, and **${over95.length}** sites exceed 95% budget burn (highest: **${highBurn[0].name}** at **${highBurn[0].budgetBurnPct}%**).`,
      speechText: `Across 60 construction projects totaling ${ct.totalBudgetCr} crore rupees in contract budgets, ${delayed.length} projects are delayed and ${over95.length} exceed 95 percent budget burn, led by ${highBurn[0].name} at ${highBurn[0].budgetBurnPct} percent.`,
      metrics: [
        { label: 'Total Contract Budget', value: formatCr(ct.totalBudgetCr) },
        { label: 'Portfolio Burn', value: DATA.kpis[15].display },
        { label: 'Delayed Sites', value: `${delayed.length}`, tone: 'bad' },
        { label: 'Burn > 95%', value: `${over95.length}`, tone: 'warn' },
      ],
      table: {
        headers: ['Top Burn Site', 'Status', 'Burn %', 'OTIF %'],
        rows: highBurn.map((p) => [p.name, p.status, `${p.budgetBurnPct}%`, `${p.otifPct}%`]),
      },
      suggestedTab: { tab: 'risk', label: 'Open Projects & Risk' },
    };
  }

  // 15. Approval Hierarchy Breakdown
  if (hasAny(ql, ['approval', 'approve', 'approver', 'cfo', 'cpo', 'procurement head', 'site manager', 'project head'])) {
    const lvls = DATA.approvalLevels;
    return {
      text: `**PO Approval Level Hierarchy & Emergency Rates:**\n• **Top Channel:** **${lvls[0].level}** approved **${formatCr(lvls[0].spendCr)}** (**${lvls[0].poCount.toLocaleString('en-IN')}** POs, **${lvls[0].emergPct}%** emergency rate).\n• **Policy (FR-02):** Emergency POs require root-cause justification and Procurement Head sign-off whenever site emergency volume exceeds 5%.`,
      speechText: `${lvls[0].level} approved the largest share at ${lvls[0].spendCr} crore rupees across ${lvls[0].poCount} orders with ${lvls[0].emergPct} percent emergency orders.`,
      metrics: lvls.slice(0, 4).map((l) => ({ label: l.level, value: `${formatCr(l.spendCr)} (${l.emergPct}%)` })),
      table: {
        headers: ['Approval Level', 'POs', 'Spend', 'PPV', 'Emerg %'],
        rows: lvls.map((l) => [l.level, l.poCount.toLocaleString('en-IN'), formatCr(l.spendCr), formatCr(l.ppvCr, true), `${l.emergPct}%`]),
      },
      suggestedTab: { tab: 'spend', label: 'Inspect Approval Controls' },
    };
  }

  // 16. Monsoon Impact
  if (hasAny(ql, ['monsoon', 'rain', 'weather', 'seasonal', 'jun-sep', 'june to september'])) {
    const mc = DATA.monsoonComparison;
    const diffProb = (mc.monsoon.delayProbPct - mc.nonMonsoon.delayProbPct).toFixed(1);
    const topCats = [...DATA.categories].sort((a, b) => b.monsoonAvgDelay - a.monsoonAvgDelay).slice(0, 4);
    return {
      text: `**Monsoon (Jun–Sep) vs Non-Monsoon Exact Supply-Chain Comparison:**\n• **Delay Jump:** Late-delivery probability rises from **${mc.nonMonsoon.delayProbPct}%** to **${mc.monsoon.delayProbPct}%** (**+${diffProb} pp**); avg delay rises **${mc.nonMonsoon.avgDelayDays}d → ${mc.monsoon.avgDelayDays}d**; OTIF drops to **${mc.monsoon.otifPct}%**.\n• **Worst Hit:** **${topCats[0].category}** averages **${topCats[0].monsoonAvgDelay}d** in monsoon vs **${topCats[0].nonMonsoonAvgDelay}d** non-monsoon.\n• **BRD FR-07 Fix:** Pre-stock non-perishable aggregates, steel & conduits in May and add **+3 to +5 buffer days** (cutting delays **35%–45%**).`,
      speechText: `During June to September monsoon months, delivery delay probability rises from ${mc.nonMonsoon.delayProbPct} percent to ${mc.monsoon.delayProbPct} percent, and average delay stretches to ${mc.monsoon.avgDelayDays} days while on-time in-full drops to ${mc.monsoon.otifPct} percent.`,
      metrics: [
        { label: 'Monsoon Delay Prob', value: `${mc.monsoon.delayProbPct}%`, tone: 'bad' },
        { label: 'Non-Monsoon Prob', value: `${mc.nonMonsoon.delayProbPct}%`, tone: 'good' },
        { label: 'Monsoon Avg Delay', value: `${mc.monsoon.avgDelayDays} Days`, tone: 'bad' },
        { label: 'Monsoon OTIF', value: `${mc.monsoon.otifPct}%`, tone: 'warn' },
      ],
      table: {
        headers: ['Category', 'Monsoon Delay', 'Non-Monsoon', 'OTIF %'],
        rows: topCats.map((c) => [c.category, `${c.monsoonAvgDelay}d`, `${c.nonMonsoonAvgDelay}d`, `${c.otifPct}%`]),
      },
      suggestedTab: { tab: 'risk', label: 'Open Monsoon Impact' },
    };
  }

  // 17. Specific Exact KPI Metric Topics (Rejection/Quality, OTIF/Delay, Finance/MSME/Retention/TDS, PPV/Emergency, Audit/Risk)
  if (metric === 'rejection' || metric === 'quality') {
    const rej = DATA.kpis[6], qual = DATA.kpis[7];
    const defs = getFilteredDefectReasons(f);
    return {
      text: `**Exact Material Quality & Rejection Analysis:**\n• **Baseline Metrics:** Material Rejection Rate is **${rej.display}** (target **${rej.target}**) | First-Pass Quality Score is **${qual.display}** (target **${qual.target}**).\n• **Top Defect Cause:** **${defs[0].reason}** (**${defs[0].rejectedQty.toLocaleString('en-IN')}** rejected units across **${defs[0].poCount}** POs). Mandating digital Mill Test Certificates before GRN avoids **₹2.5–3.5 Cr** rework.`,
      speechText: `Material rejection rate is ${rej.value} percent against a 0.25 percent target, and first-pass quality score is ${qual.value} out of 100. The top defect cause is ${defs[0].reason} with ${defs[0].rejectedQty} rejected units.`,
      metrics: [
        { label: 'Rejection Rate', value: rej.display, tone: 'bad' },
        { label: 'First-Pass Quality', value: qual.display, tone: 'warn' },
        { label: 'Top Defect Cause', value: defs[0].reason },
      ],
      table: {
        headers: ['Defect Reason', 'POs', 'Rejected Qty'],
        rows: defs.slice(0, 5).map((d) => [d.reason, `${d.poCount}`, d.rejectedQty.toLocaleString('en-IN')]),
      },
      suggestedTab: { tab: 'vendors', label: 'Inspect QA & Defects' },
    };
  }

  if (metric === 'otif' || metric === 'delay') {
    const otif = DATA.kpis[4], del = DATA.kpis[5];
    const worstCats = [...DATA.categories].sort((a, b) => a.otifPct - b.otifPct).slice(0, 4);
    return {
      text: `**Exact OTIF & Delivery Reliability Metrics:**\n• **Portfolio Performance:** Overall OTIF is **${otif.display}** (target **${otif.target}**) | Avg Delivery Delay is **${del.display}** (target **${del.target}**).\n• **Tier Gap:** Tier-1 Strategic reaches **${DATA.tiers[0]?.otifPct}%** vs Tier-4 Ad-hoc at **${DATA.tiers[3]?.otifPct}%**.\n• **Bottleneck Category:** **${worstCats[0].category}** (**${worstCats[0].otifPct}% OTIF**, **${worstCats[0].avgDelayDays}d** delay).`,
      speechText: `Overall on-time in-full delivery is ${otif.value} percent against an 85 percent target, with late orders averaging ${del.value} days delay. Tier 1 Strategic vendors deliver ${DATA.tiers[0]?.otifPct} percent OTIF versus ${DATA.tiers[3]?.otifPct} percent for Tier 4.`,
      metrics: [
        { label: 'Overall OTIF', value: otif.display, tone: 'warn' },
        { label: 'Avg Delay Days', value: del.display, tone: 'bad' },
        { label: 'Tier-1 OTIF', value: `${DATA.tiers[0]?.otifPct}%`, tone: 'good' },
        { label: 'Tier-4 OTIF', value: `${DATA.tiers[3]?.otifPct}%`, tone: 'bad' },
      ],
      table: {
        headers: ['Lowest OTIF Categories', 'OTIF %', 'Avg Delay', 'Spend'],
        rows: worstCats.map((c) => [c.category, `${c.otifPct}%`, `${c.avgDelayDays}d`, formatCr(c.spendCr)]),
      },
      suggestedTab: { tab: 'risk', label: 'Open Delivery & Monsoon' },
    };
  }

  if (
    metric === 'msme' ||
    metric === 'retention' ||
    metric === 'discrepancy' ||
    metric === 'outstanding' ||
    metric === 'overdue' ||
    metric === 'dpo' ||
    metric === 'tds' ||
    metric === 'invoiced' ||
    metric === 'paid'
  ) {
    const di = DATA.discrepancyImpact;
    const msme = DATA.kpis[11], disc = DATA.kpis[10], dpo = DATA.kpis[8], ovd = DATA.kpis[9], ret = DATA.kpis[12];
    const extra = (di.avgDaysWithDiscrepancy - di.avgDaysWithoutDiscrepancy).toFixed(1);
    return {
      text: `**Exact Accounts Payable, MSME & Retention Ledger:**\n• **Cash Flow Totals:** **${formatCr(ct.invoicedCr)}** invoiced | **${formatCr(ct.paidCr)}** paid | **${formatCr(ct.tdsCr)}** TDS deducted | **${formatCr(ct.outstandingCr)}** open payables (**${ovd.display}** overdue) | Weighted DPO: **${dpo.display}**.\n• **5% DLP Retention:** **${formatCr(ct.retentionCr)}** held (**${ret.display}** reserve ratio).\n• **MSME & 3-Way Match:** **${msme.display}** paid ≤45d (**${di.msmeOverdueCount.toLocaleString('en-IN')}** overdue MSME bills = **${formatCr(di.msmeOverdueCr)}**); **${disc.display}** discrepancy rate adds **+${extra}d** delay (${di.avgDaysWithDiscrepancy}d vs ${di.avgDaysWithoutDiscrepancy}d).`,
      speechText: `Total invoiced value is ${ct.invoicedCr} crore rupees, ${ct.paidCr} crore is paid, ${ct.outstandingCr} crore remains open, and ${ct.retentionCr} crore is held in 5 percent retention. Only ${msme.value} percent of M S M E bills are paid within 45 days, leaving ${di.msmeOverdueCr} crore rupees overdue. Discrepancies at ${disc.value} percent add ${extra} extra days to payment turnaround.`,
      metrics: [
        { label: 'Invoiced / Paid', value: `${formatCr(ct.invoicedCr)} / ${formatCr(ct.paidCr)}` },
        { label: 'Open AP (Overdue %)', value: `${formatCr(ct.outstandingCr)} (${ovd.display})`, tone: 'warn' },
        { label: 'Retention (Ratio)', value: `${formatCr(ct.retentionCr)} (${ret.display})` },
        { label: 'MSME ≤45d (Overdue)', value: `${msme.display} (${formatCr(di.msmeOverdueCr)})`, tone: 'bad' },
      ],
      table: {
        headers: ['Ageing Bucket', 'Bills', 'Open Balance', 'MSME Balance'],
        rows: DATA.ageingBuckets.filter((b) => b.bucket !== 'Settled').map((b) => [b.bucket, b.count.toLocaleString('en-IN'), formatCr(b.outstandingCr), formatCr(b.msmeOutstandingCr)]),
      },
      suggestedTab: { tab: 'finance', label: 'Open AP & MSME Cash Flow' },
    };
  }

  if (metric === 'ppv' || metric === 'emergency' || metric === 'compliance' || hasWord(ql, ['saving', 'savings'])) {
    const ppv = DATA.kpis[0], comp = DATA.kpis[1], em = DATA.kpis[2];
    const topCats = [...DATA.categories].sort((a, b) => b.ppvCr - a.ppvCr).slice(0, 4);
    const topV = [...DATA.vendors].sort((a, b) => b.ppvCr - a.ppvCr).slice(0, 4);
    return {
      text: `**Exact PPV Leakage, Emergency Spend & Cost Savings:**\n• **Variance & Compliance:** Net PPV is **${ppv.display}** (target **${ppv.target}**) | Contract Compliance is **${comp.display}** (target **${comp.target}**) | Emergency Orders: **${em.display}** (carrying 5%–14% premiums).\n• **Top Drivers:** Category leader is **${topCats[0].category}** (**${formatCr(topCats[0].ppvCr, true)}** PPV); vendor leader is **${topV[0].name}** (**${formatCr(topV[0].ppvCr, true)}**).\n• **Value Capture:** Executing FR-01 (+2% lock) & Tier-1/2 consolidation saves **₹22.5 Cr – ₹31.0 Cr/year**.`,
      speechText: `Net purchase price variance is ${ppv.value} crore rupees against a 3.50 crore target, with ${comp.value} percent contract compliance and ${em.value} percent emergency orders. ${topCats[0].category} leads category variance at ${topCats[0].ppvCr} crore rupees.`,
      metrics: [
        { label: 'Net PPV Leakage', value: ppv.display, tone: 'bad' },
        { label: 'Contract Compliance', value: comp.display, tone: 'warn' },
        { label: 'Emergency Orders', value: em.display, tone: 'bad' },
        { label: 'Annual Savings Potential', value: '₹22.5–31.0 Cr', tone: 'good' },
      ],
      table: {
        headers: ['Top PPV Vendor', 'Tier', 'Spend', 'PPV Leakage'],
        rows: topV.map((v) => [v.name, v.tier.split(' ')[0], formatCr(v.spendCr), formatCr(v.ppvCr, true)]),
      },
      suggestedTab: { tab: 'spend', label: 'Open Spend & PPV Leakage' },
    };
  }

  if (metric === 'audit' || metric === 'incidents' || hasAny(ql, ['blacklist', 'on hold', 'fr-08', 'ehs', 'risk', 'worst'])) {
    const black = DATA.vendors.filter((v) => v.status === 'Blacklisted');
    const hold = DATA.vendors.filter((v) => v.status === 'On Hold');
    const fr08 = DATA.vendors.filter((v) => v.fr08Alert);
    const worst = [...DATA.vendors].sort((a, b) => a.compositeScore - b.compositeScore).slice(0, 5);
    const outcomes = getFilteredAuditOutcomes(f);
    return {
      text: `**Exact Vendor Risk, FR-08 Alerts & Site Safety Audit Breakdown:**\n• **Supplier Alerts:** **${black.length}** Blacklisted | **${hold.length}** On Hold | **${fr08.length}** FR-08 Flagged (<65 audit, blacklisted, or high incidents).\n• **Audit Telemetry (${ct.auditCount.toLocaleString('en-IN')} Audits):** Pass Rate **${DATA.kpis[13].display}** | Avg Overall Score **${DATA.discrepancyImpact.avgOverallAuditScore}/100** | Total Incidents: **${DATA.discrepancyImpact.totalIncidents}** (**${DATA.kpis[14].display}**).`,
      speechText: `Out of 250 vendors, ${black.length} are blacklisted, ${hold.length} are on hold, and ${fr08.length} trigger F R 08 safety or audit alerts. Across 4,500 site audits, ${DATA.discrepancyImpact.totalIncidents} safety incidents occurred, and the lowest scoring vendor is ${worst[0].name} at ${worst[0].compositeScore} points.`,
      metrics: [
        { label: 'Blacklisted / On Hold', value: `${black.length} / ${hold.length}`, tone: 'bad' },
        { label: 'FR-08 Alerts', value: `${fr08.length}`, tone: 'bad' },
        { label: 'Audit Pass Rate', value: DATA.kpis[13].display, tone: 'warn' },
        { label: 'Safety Incidents', value: `${DATA.discrepancyImpact.totalIncidents} (${DATA.kpis[14].display})`, tone: 'bad' },
      ],
      table: {
        headers: ['Audit Outcome / Lowest Vendor', 'Count / Tier', 'Pct / Score'],
        rows: [
          ...outcomes.map((o) => [o.outcome, `${o.count} audits`, `${o.pct}% (${o.incidents} inc.)`]),
          ...worst.slice(0, 2).map((v) => [`Worst: ${v.name}`, v.status, `${v.compositeScore}/100`]),
        ],
      },
      suggestedTab: { tab: 'vendors', label: 'Open Risk & Watchlist' },
    };
  }

  // 18. Category standalone
  if (f.category !== 'ALL') {
    const c = DATA.categories.find((x) => x.category === f.category)!;
    const mats = DATA.materials.filter((m) => m.category === f.category).slice(0, 4);
    return {
      text: `**Category Exact Metrics — ${c.category}:**\n• **Volume:** **${formatCr(c.spendCr)}** (**${c.spendSharePct}%** share) across **${c.poCount.toLocaleString('en-IN')}** POs & **${c.vendorCount}** suppliers.\n• **Execution:** PPV **${formatCr(c.ppvCr, true)}** | Compliance **${c.contractCompliancePct}%** | Emergency **${c.emergPct}%** | OTIF **${c.otifPct}%** | Rejection **${c.rejRatePct}%** | Monsoon Delay **${c.monsoonAvgDelay}d** (vs **${c.nonMonsoonAvgDelay}d** non-monsoon).`,
      speechText: `${c.category} totals ${c.spendCr} crore rupees, or ${c.spendSharePct} percent of spend across ${c.poCount} purchase orders, with ${c.otifPct} percent on-time in-full and ${c.ppvCr} crore rupees price variance.`,
      metrics: [
        { label: 'Spend (Share)', value: `${formatCr(c.spendCr)} (${c.spendSharePct}%)` },
        { label: 'PPV Variance', value: formatCr(c.ppvCr, true), tone: c.ppvCr > 0 ? 'bad' : 'good' },
        { label: 'OTIF / Monsoon', value: `${c.otifPct}% / ${c.monsoonAvgDelay}d` },
        { label: 'Quality / Rejection', value: `${c.avgQuality}/100 (${c.rejRatePct}%)` },
      ],
      table: {
        headers: ['Top Items in Category', 'Spend', '24→26 %', '2027E'],
        rows: mats.map((m) => [m.name, formatCr(m.spendCr), `${m.inflation24to26Pct}%`, `₹${m.forecast2027.toLocaleString('en-IN')}`]),
      },
      suggestedTab: { tab: 'spend', label: 'View Category Spend' },
    };
  }

  // 19. Vendor Pareto / Tier Breakdown
  if (hasAny(ql, ['pareto', 'tier', 'concentration', 'top vendor', 'best vendor', 'vendor', 'supplier']) || metric === 'score') {
    const topByScore = [...DATA.vendors].sort((a, b) => b.compositeScore - a.compositeScore).slice(0, 5);
    const topBySpend = DATA.vendors.slice(0, 5);
    const wantBest = hasAny(ql, ['best', 'highest score', 'top score']) || metric === 'score';
    const list = wantBest ? topByScore : topBySpend;
    return {
      text: `**${wantBest ? 'Top Scoring Vendors' : 'Pareto 80/20 & Supplier Tier Breakdown'}:**\n• **Pareto Concentration:** Top 20% (**${ct.top20VendorCount} of ${ct.vendorCount}** vendors) generate **${ct.top20SpendSharePct}%** of total spend.\n• **Tier Performance:** ${DATA.tiers.map((t) => `${t.tier.split(' ')[0]}: **${formatCr(t.spendCr)}** (${t.otifPct}% OTIF)`).join(' • ')}.`,
      speechText: `The top 20 percent of vendors, ${ct.top20VendorCount} suppliers, drive ${ct.top20SpendSharePct} percent of spend. Tier 1 Strategic achieves ${DATA.tiers[0]?.otifPct} percent on-time in-full compared to ${DATA.tiers[3]?.otifPct} percent for Tier 4.`,
      metrics: [
        { label: 'Top 20% Share', value: `${ct.top20SpendSharePct}%` },
        { label: 'Tier-1 OTIF', value: `${DATA.tiers[0]?.otifPct}%`, tone: 'good' },
        { label: 'Tier-4 OTIF', value: `${DATA.tiers[3]?.otifPct}%`, tone: 'bad' },
      ],
      table: {
        headers: ['Vendor', 'Tier', 'Spend', 'OTIF %', 'Score'],
        rows: list.map((v) => [v.name, v.tier.split(' ')[0], formatCr(v.spendCr), `${v.otifPct}%`, `${v.compositeScore}/100`]),
      },
      suggestedTab: { tab: 'vendors', label: 'Explore Vendor Scorecard' },
    };
  }

  // 20. Materials & 2027 Commodity Inflation
  if (metric === 'inflation' || hasWord(ql, ['material', 'materials', 'boq', 'item', 'items', 'commodity', 'hedge'])) {
    const topInf = [...DATA.materials].sort((a, b) => b.inflation24to26Pct - a.inflation24to26Pct).slice(0, 5);
    const topMat = DATA.materials[0];
    return {
      text: `**BOQ Commodity & 2024–2027E Inflation Analysis (${DATA.materials.length} Items):**\n• **Highest Spend Item:** **${topMat.name}** at **${formatCr(topMat.spendCr)}** (${topMat.poCount.toLocaleString('en-IN')} POs).\n• **Steepest 2024→2026 Inflation:** **${topInf[0].name}** jumped **+${topInf[0].inflation24to26Pct}%** (2027E forecast: **₹${topInf[0].forecast2027.toLocaleString('en-IN')}/${topInf[0].uom}**).`,
      speechText: `Across 144 B O Q items, ${topMat.name} leads spend at ${topMat.spendCr} crore rupees, while ${topInf[0].name} saw the highest inflation at plus ${topInf[0].inflation24to26Pct} percent from 2024 to 2026.`,
      table: {
        headers: ['Highest Inflation Item', '2024', '2026', '24→26 %', '2027E'],
        rows: topInf.map((m) => [m.name, `₹${m.avg2024.toLocaleString('en-IN')}`, `₹${m.avg2026.toLocaleString('en-IN')}`, `+${m.inflation24to26Pct}%`, `₹${m.forecast2027.toLocaleString('en-IN')}`]),
      },
      suggestedTab: { tab: 'analytics', label: 'Open 2027 Forecaster' },
    };
  }

  // 21. 16 KPIs Overview
  if (hasAny(ql, ['kpi', 'kpis', 'metric', 'metrics', 'target', 'status', 'scorecard'])) {
    const crit = DATA.kpis.filter((k) => k.status === 'critical');
    const warn = DATA.kpis.filter((k) => k.status === 'warning');
    const good = DATA.kpis.filter((k) => k.status === 'good');
    return {
      text: `**Exact 16-KPI Balanced Scorecard Status:**\n• **Summary:** **${good.length}** Good | **${warn.length}** Warning | **${crit.length}** Critical KPIs.\n• **Ask *"KPI #1"* through *"KPI #16"* anytime** for exact formula & target breakdown.`,
      speechText: `Across all 16 B R D KPIs, ${good.length} are on target, ${warn.length} are at warning, and ${crit.length} are critical.`,
      metrics: [
        { label: 'On Target / Warn / Crit', value: `${good.length} / ${warn.length} / ${crit.length}` },
        { label: 'Net PPV (#1)', value: DATA.kpis[0].display, tone: 'bad' },
        { label: 'OTIF (#5)', value: DATA.kpis[4].display, tone: 'warn' },
        { label: 'MSME ≤45d (#12)', value: DATA.kpis[11].display, tone: 'bad' },
      ],
      table: {
        headers: ['#', 'KPI', 'Actual', 'Target', 'Status'],
        rows: DATA.kpis.slice(0, 10).map((k) => [`${k.id}`, k.name, k.display, k.target, k.status.toUpperCase()]),
      },
      suggestedTab: { tab: 'overview', label: 'Inspect All 16 KPIs' },
    };
  }

  // 22. Monthly / Multi-year Trend Fallback or Total Spend / Category Share / Po Count fallback
  if (hasAny(ql, ['monthly', 'trend', 'timeline', 'month by month'])) {
    const peakM = [...DATA.monthlySeries].sort((a, b) => b.spendCr - a.spendCr)[0];
    const lowOtif = [...DATA.monthlySeries].sort((a, b) => a.otifPct - b.otifPct)[0];
    return {
      text: `**Monthly Trend Summary (36 Months: 2024-01 to 2026-12):**\n• **Peak Spend Month:** **${peakM.ym}** at **${formatCr(peakM.spendCr)}** (**${peakM.otifPct}% OTIF**).\n• **Lowest OTIF Month:** **${lowOtif.ym}** dropped to **${lowOtif.otifPct}% OTIF** (Monsoon).\n• Use the **Month** & **Year** selectors in the top filter bar to inspect any exact month.`,
      speechText: `Across 36 months from January 2024 to December 2026, peak spend occurred in ${peakM.ym} at ${peakM.spendCr} crore rupees, while lowest OTIF was ${lowOtif.ym} at ${lowOtif.otifPct} percent.`,
      metrics: [
        { label: 'Peak Month', value: `${peakM.ym} (${formatCr(peakM.spendCr)})` },
        { label: 'Lowest OTIF Month', value: `${lowOtif.ym} (${lowOtif.otifPct}%)`, tone: 'bad' },
      ],
      suggestedTab: { tab: 'overview', label: 'Inspect Monthly Trend' },
    };
  }

  if (metric === 'spend' || metric === 'poCount' || hasWord(ql, ['category', 'categories'])) {
    const topCats = DATA.categories.slice(0, 5);
    return {
      text: `**Exact Enterprise Spend & PO Volume (2024–2026):**\n• **Totals:** **${formatCr(ct.poSpendCr)}** across **${ct.poCount.toLocaleString('en-IN')}** POs, **${ct.projectCount}** projects (combined contract budget **${formatCr(ct.totalBudgetCr)}**), and **${ct.vendorCount}** vendors.\n• **Top Category:** **${topCats[0].category}** at **${formatCr(topCats[0].spendCr)}** (**${topCats[0].spendSharePct}%** share).`,
      speechText: `Total purchase order spend across 35,000 purchase orders and 60 sites is ${ct.poSpendCr} crore rupees, led by ${topCats[0].category} at ${topCats[0].spendCr} crore rupees.`,
      metrics: [
        { label: 'PO Spend (POs)', value: `${formatCr(ct.poSpendCr)} (${ct.poCount.toLocaleString('en-IN')})` },
        { label: 'Total Contract Budget', value: formatCr(ct.totalBudgetCr) },
        { label: 'Top Category', value: topCats[0].category.split(' ')[0] },
      ],
      table: {
        headers: ['Top Categories', 'Spend', 'Share %', 'OTIF %'],
        rows: topCats.map((c) => [c.category, formatCr(c.spendCr), `${c.spendSharePct}%`, `${c.otifPct}%`]),
      },
      suggestedTab: { tab: 'spend', label: 'Open Spend Analysis' },
    };
  }

  // 23. Honest Clarification Prompt for Unmapped / Ambiguous Questions (never fabricates or hides behind a static canned block)
  const effective = activeDashboardFilters && hasActiveFilters(activeDashboardFilters) ? activeDashboardFilters : DEFAULT_FILTERS;
  const scopeLabel = hasActiveFilters(effective) ? formatFilterSummaryParts(effective).join(' • ') : 'Full 2024–2026 Baseline';
  return {
    text: `**Exact Clarification Needed for *“${q}”*:**\n• I did not match a specific metric, vendor/project/material entity, or time slice with 100% certainty in that phrasing.\n• To guarantee **100% accurate numbers**, please specify the **metric** (e.g., *Spend, PPV, OTIF, Delay, Rejection, Open AP, MSME, Retention, Audit Score, Incidents*) or **entity/filter** (e.g., *Vendor/Project/Item ID, Region, Quarter Q1–Q4, Year 2024–2026, or Month*).\n• Current view (**${scopeLabel}**): **${formatCr(computeFilteredSnapshot(effective).poSpendCr)}** PO spend | **${computeFilteredSnapshot(effective).otifPct}% OTIF**.`,
    speechText: `To give you a 100 percent exact data-verified answer for that question, please mention the specific metric, region, quarter, vendor, or project name you would like me to compute.`,
    metrics: [
      { label: 'View Spend', value: formatCr(computeFilteredSnapshot(effective).poSpendCr) },
      { label: 'View OTIF', value: `${computeFilteredSnapshot(effective).otifPct}%` },
    ],
    suggestedTab: { tab: 'overview', label: 'Explore Command Center' },
  };
}

export function cleanTextForSpeech(text: string): string {
  return cleanSpeech(text);
}
