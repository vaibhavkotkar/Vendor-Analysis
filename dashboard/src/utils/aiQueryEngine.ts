import {
  DATA,
  computeFilteredSnapshot,
  formatCr,
  formatFilterSummaryParts,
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
  'infraa',
]);

function extractQuerySlice(ql: string): {
  filters: GlobalFilters;
  hasExplicitSlice: boolean;
  monthLabel: string | null;
} {
  let year: GlobalFilters['year'] = 'ALL';
  if (/\b2024\b/.test(ql)) year = '2024';
  else if (/\b2025\b/.test(ql)) year = '2025';
  else if (/\b2026\b/.test(ql)) year = '2026';

  let quarter: QuarterFilter = 'ALL';
  if (/\bq1\b|\bfirst quarter\b/.test(ql)) quarter = 'Q1';
  else if (/\bq2\b|\bsecond quarter\b/.test(ql)) quarter = 'Q2';
  else if (/\bq3\b|\bthird quarter\b/.test(ql)) quarter = 'Q3';
  else if (/\bq4\b|\bfourth quarter\b/.test(ql)) quarter = 'Q4';

  let month: MonthFilter = 'ALL';
  let monthLabel: string | null = null;
  for (const [re, code, label] of MONTH_MAP) {
    if (re.test(ql)) {
      month = code;
      monthLabel = label;
      break;
    }
  }

  let region = 'ALL';
  const regionHits = DATA.regions.filter((r) => new RegExp(`\\b${r.region.toLowerCase()}\\b`).test(ql));
  if (regionHits.length === 1) {
    region = regionHits[0].region;
  }

  let category = 'ALL';
  for (const c of DATA.categories) {
    const kws = c.category
      .toLowerCase()
      .split(/[\s,&]+/)
      .filter((w) => w.length > 3);
    if (kws.some((w) => new RegExp(`\\b${w}`).test(ql))) {
      category = c.category;
      break;
    }
  }

  let tier = 'ALL';
  if (/\btier[-\s]?1\b/.test(ql)) tier = 'Tier-1 Strategic';
  else if (/\btier[-\s]?2\b/.test(ql)) tier = 'Tier-2 Preferred';
  else if (/\btier[-\s]?3\b/.test(ql)) tier = 'Tier-3 Standard';
  else if (/\btier[-\s]?4\b/.test(ql)) tier = 'Tier-4 Ad-hoc';

  const filters: GlobalFilters = {
    ...DEFAULT_FILTERS,
    year,
    quarter,
    month,
    region,
    category,
    tier,
  };
  const hasExplicitSlice = hasActiveFilters(filters);
  return { filters, hasExplicitSlice, monthLabel };
}

function hasAny(ql: string, terms: string[]): boolean {
  return terms.some((t) => ql.includes(t));
}

function formatVendorAnswer(v: (typeof DATA.vendors)[number]): AssistantAnswer {
  const verdict =
    v.compositeScore >= 85
      ? 'This supplier qualifies as a Preferred Partner suitable for multi-project frame agreements.'
      : v.compositeScore >= 70
        ? 'This supplier is Standard Active, though tightening OTIF and rate-card adherence can lift them to Preferred status.'
        : v.compositeScore >= 55
          ? 'This supplier sits on the Conditional Watchlist and requires a mandatory Corrective Action Plan.'
          : 'This supplier falls below 55 points and triggers an Auto-Hold & Blacklist Review under BRD Section 3.1.';
  return {
    text: `**${v.name} (${v.id}) — Vendor Intelligence:**\n• **Profile:** ${v.tier} supplier in **${v.category}** (${v.city}, ${v.state} — ${v.region}). Status: **${v.status}**, Risk: **${v.riskRating}**, MSME: **${v.msme ? 'Yes' : 'No'}**, ISO 9001: **${v.iso9001 ? 'Yes' : 'No'}**.\n• **Performance:** **${formatCr(v.spendCr)}** spend across **${v.poCount}** POs, **${v.otifPct}% OTIF**, **${v.avgQuality}/100** quality, **${v.avgAuditScore}/100** audit score, **${formatCr(v.ppvCr, true)}** PPV, and **${formatCr(v.outstandingCr)}** open payables.\n• **Verdict:** ${verdict}`,
    speechText: `${v.name}, vendor ID ${v.id}, is a ${v.tier} supplier in ${v.category} from ${v.city}. Total spend is ${v.spendCr} crore rupees across ${v.poCount} purchase orders, with ${v.otifPct} percent on-time in-full delivery and a composite score of ${v.compositeScore} out of 100. ${verdict}`,
    metrics: [
      { label: 'Total Spend', value: formatCr(v.spendCr) },
      { label: 'PPV', value: formatCr(v.ppvCr, true), tone: v.ppvCr > 0 ? 'bad' : 'good' },
      { label: 'OTIF %', value: `${v.otifPct}%`, tone: v.otifPct >= 80 ? 'good' : 'warn' },
      { label: 'Composite Score', value: `${v.compositeScore}/100`, tone: v.compositeScore >= 85 ? 'good' : v.compositeScore < 65 ? 'bad' : 'warn' },
      { label: 'Audit Score', value: `${v.avgAuditScore}/100` },
      { label: 'Incidents', value: `${v.incidents}`, tone: v.incidents > 2 ? 'bad' : 'good' },
    ],
    suggestedTab: { tab: 'vendors', label: 'Open Vendor Scorecard' },
  };
}

function formatProjectAnswer(p: (typeof DATA.projects)[number]): AssistantAnswer {
  return {
    text: `**${p.name} — Project Site Analysis:**\n• **Site Profile:** ${p.type} project in **${p.city}, ${p.state}** (${p.region}), led by **${p.manager}**. Current status: **${p.status}**.\n• **Budget Burn:** Spent **${formatCr(p.spendCr)}** against **${formatCr(p.budgetCr)}** contract budget (**${p.budgetBurnPct}%** burn ratio, vs ≤95% BRD target).\n• **Execution & Quality:** **${p.poCount}** POs (${p.openPoCount} open), **${p.otifPct}% OTIF**, **${p.avgDelayDays}d** avg delay, **${formatCr(p.ppvCr, true)}** PPV, **${p.avgAuditScore}/100** audit score, and **${formatCr(p.retentionCr)}** held in 5% retention.`,
    speechText: `${p.name} is a ${p.type} project in ${p.city} managed by ${p.manager}. Purchase order spend is ${p.spendCr} crore rupees against a contract budget of ${p.budgetCr} crore rupees, a ${p.budgetBurnPct} percent burn ratio. On-time in-full delivery is ${p.otifPct} percent, with ${p.retentionCr} crore rupees held in retention.`,
    metrics: [
      { label: 'Contract Budget', value: formatCr(p.budgetCr) },
      { label: 'PO Spend', value: formatCr(p.spendCr) },
      { label: 'Budget Burn', value: `${p.budgetBurnPct}%`, tone: p.budgetBurnPct > 95 ? 'bad' : 'good' },
      { label: 'OTIF %', value: `${p.otifPct}%` },
      { label: 'PPV', value: formatCr(p.ppvCr, true) },
      { label: 'Retention Held', value: formatCr(p.retentionCr) },
    ],
    suggestedTab: { tab: 'risk', label: 'View Projects & Risk' },
  };
}

function formatMaterialAnswer(m: (typeof DATA.materials)[number]): AssistantAnswer {
  return {
    text: `**${m.name} (${m.id}) — BOQ Commodity Analysis:**\n• **Specification:** ${m.category} (${m.uom}, **${m.gstPct}% GST**, **${m.stdLeadTime}d** standard lead time).\n• **Volume & Spend:** **${formatCr(m.spendCr)}** across **${m.poCount.toLocaleString('en-IN')}** POs (**${m.orderedQty.toLocaleString('en-IN')} ${m.uom}**), with **${formatCr(m.ppvCr, true)}** PPV and **${m.otifPct}% OTIF**.\n• **Inflation & Forecast:** Unit price moved from **₹${m.avg2024.toLocaleString('en-IN')}** (2024) → **₹${m.avg2026.toLocaleString('en-IN')}** (2026) (**${m.inflation24to26Pct > 0 ? '+' : ''}${m.inflation24to26Pct}%**). 2027E forecast: **₹${m.forecast2027.toLocaleString('en-IN')}/${m.uom}**.`,
    speechText: `${m.name} in ${m.category} has total spend of ${m.spendCr} crore rupees across ${m.poCount} purchase orders. Unit prices shifted by ${m.inflation24to26Pct} percent from 2024 to 2026, and the 2027 forecast price is ${Math.round(m.forecast2027)} rupees per ${m.uom}.`,
    metrics: [
      { label: 'Spend', value: formatCr(m.spendCr) },
      { label: 'PPV', value: formatCr(m.ppvCr, true), tone: m.ppvCr > 0 ? 'bad' : 'good' },
      { label: '2024→26 Inflation', value: `${m.inflation24to26Pct}%` },
      { label: '2027E Forecast', value: `₹${m.forecast2027.toLocaleString('en-IN')}` },
    ],
    suggestedTab: { tab: 'analytics', label: 'Open Commodity Forecaster' },
  };
}

export function answerDataQuestion(
  rawQuery: string,
  activeDashboardFilters?: GlobalFilters,
): AssistantAnswer {
  const q = rawQuery.trim();
  const ql = q.toLowerCase();
  const ct = DATA.controlTotals;

  // 0. Greeting / What questions can I ask / Help
  if (
    /^(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(ql) ||
    hasAny(ql, ['what can you', 'list of question', 'example question', 'help me', 'what questions'])
  ) {
    return {
      text: `**Ask me anything specific about the 77,102 procurement records — here is what I can answer:**\n• **Regions & Sites:** *"Compare North, South, East, West regions"* or *"Which projects are delayed or over-budget?"* or *"PRJ-001"*\n• **Vendors & Tiers:** *"Who are the blacklisted/FR-08 vendors?"*, *"Top 5 vendors by spend"*, *"Tier-1 vs Tier-4 OTIF"*, or *"VND-0001"*\n• **Spend, PPV & Savings:** *"Why is PPV +₹15.90 Cr?"*, *"Who approves emergency POs?"*, *"Contract compliance rate"*\n• **Time Slices:** *"Show Q3 2025 OTIF"*, *"Compare 2024 vs 2025 vs 2026"*, *"July spend for Cement"*, or *"Summarize current dashboard filter"*\n• **Finance & Compliance:** *"MSME overdue exposure"*, *"AP ageing buckets"*, *"5% retention held"*, *"Why do discrepancies delay payment?"*\n• **Quality, Materials, BRD & Schema:** *"Top material defect causes"*, *"Steel/Cement inflation 2027"*, *"List 16 KPIs"*, *"Brief the BRD"*, *"Explain the 6 CSV tables"*`,
      speechText: `You can ask me specific questions about any region, project site, supplier, B O Q material, quarter, or KPI. Try asking to compare all four regions, check Q3 monsoon delays, inspect M S M E overdue exposure, review approval levels, or brief the B R D requirements.`,
      metrics: [
        { label: 'Records Indexed', value: ct.recordsTotal.toLocaleString('en-IN') },
        { label: 'Projects / Vendors', value: `${ct.projectCount} / ${ct.vendorCount}` },
        { label: 'BOQ Categories', value: '12 (144 Items)' },
      ],
      suggestedTab: { tab: 'overview', label: 'Explore Executive Command' },
    };
  }

  // 1. Exact Vendor ID / Fuzzy Vendor Name
  const vIdMatch = q.match(/\bVND-\d{4}\b/i);
  if (vIdMatch) {
    const v = DATA.vendors.find((x) => x.id.toLowerCase() === vIdMatch[0].toLowerCase());
    if (v) return formatVendorAnswer(v);
  }

  // 2. Exact Project ID / Fuzzy Project Name or City
  const pIdMatch = q.match(/\bPRJ-\d{3}\b/i);
  if (pIdMatch) {
    const p = DATA.projects.find((x) => x.id.toLowerCase() === pIdMatch[0].toLowerCase());
    if (p) return formatProjectAnswer(p);
  }

  // 3. Exact Material Item ID
  const iIdMatch = q.match(/\bITM-\d{4}\b/i);
  if (iIdMatch) {
    const m = DATA.materials.find((x) => x.id.toLowerCase() === iIdMatch[0].toLowerCase());
    if (m) return formatMaterialAnswer(m);
  }

  // Fuzzy Vendor name lookup
  if (!hasAny(ql, ['project', 'prj-', 'region', 'material', 'item', 'category'])) {
    const matchedVendor = DATA.vendors.find((v) => {
      const words = v.name
        .toLowerCase()
        .split(/[\s,&]+/)
        .filter((w) => w.length > 4 && !VENDOR_STOPWORDS.has(w));
      return words.some((w) => new RegExp(`\\b${w}\\b`).test(ql));
    });
    if (matchedVendor) return formatVendorAnswer(matchedVendor);
  }

  // Fuzzy Project name lookup (only when asking about a specific city or project)
  if (!hasAny(ql, ['vendor', 'supplier', 'compare', 'all project', 'how many project'])) {
    const matchedProj = DATA.projects.find((p) => {
      const baseName = p.name.replace(/\s*\(PRJ-\d+\)/i, '').toLowerCase();
      return ql.includes(baseName) || (p.city.length > 4 && new RegExp(`\\b${p.city.toLowerCase()}\\b`).test(ql) && hasAny(ql, ['project', 'site', 'highway', 'hospital', 'township', 'park', 'industrial', 'burn', 'budget']));
    });
    if (matchedProj) return formatProjectAnswer(matchedProj);
  }

  // Fuzzy specific BOQ item match
  if (hasAny(ql, ['price', 'rate', 'inflation', 'forecast', '2027', 'tmt', 'opc', 'ppc', 'sand', 'brick', 'elevator', 'chiller', 'ahu', 'cable', 'pipe', 'rmc'])) {
    const matchedMat = DATA.materials.find((m) => {
      const clean = m.name.toLowerCase();
      return ql.includes(clean) || clean.split(/\s+/).filter((w) => w.length > 4).every((w) => ql.includes(w));
    });
    if (matchedMat) return formatMaterialAnswer(matchedMat);
  }

  // 4. Contextual "current filter / active view / this slice" question
  if (
    activeDashboardFilters &&
    hasActiveFilters(activeDashboardFilters) &&
    hasAny(ql, ['current filter', 'active filter', 'active slice', 'this slice', 'filtered', 'this view', 'selected filter', 'explain this'])
  ) {
    const snap = computeFilteredSnapshot(activeDashboardFilters);
    const parts = formatFilterSummaryParts(activeDashboardFilters);
    return {
      text: `**Current Filtered Dashboard Analysis (${parts.join(' • ')}):**\n• **Volume:** **${formatCr(snap.poSpendCr)}** across **${snap.poCount.toLocaleString('en-IN')}** POs and **${snap.invoiceCount.toLocaleString('en-IN')}** invoices (**${formatCr(snap.invoicedCr)}** billed).\n• **Cost & Delivery:** Net PPV is **${formatCr(snap.ppvCr, true)}**, emergency orders are **${snap.emergPct}%**, OTIF is **${snap.otifPct}%**, and avg delay is **${snap.avgDelayDays} days**.\n• **AP & Risk:** Open payables total **${formatCr(snap.outstandingCr)}**, 5% retention is **${formatCr(snap.retentionCr)}**, MSME ≤45d compliance is **${snap.msmeOnTimePct}%**, and avg site audit score is **${snap.avgAuditScore}/100**.`,
      speechText: `For your active filter slice of ${parts.join(', ')}, total purchase order spend is ${snap.poSpendCr} crore rupees across ${snap.poCount} purchase orders. Net price variance is ${snap.ppvCr} crore rupees, on-time in-full is ${snap.otifPct} percent, and open payables are ${snap.outstandingCr} crore rupees.`,
      metrics: [
        { label: 'Slice PO Spend', value: formatCr(snap.poSpendCr) },
        { label: 'Slice PPV', value: formatCr(snap.ppvCr, true), tone: snap.ppvCr > 0 ? 'bad' : 'good' },
        { label: 'Slice OTIF', value: `${snap.otifPct}%`, tone: snap.otifPct >= 85 ? 'good' : 'warn' },
        { label: 'Open AP', value: formatCr(snap.outstandingCr) },
      ],
      suggestedTab: { tab: 'overview', label: 'Inspect Filtered Command' },
    };
  }

  // 5. Extract explicit slice dimensions from question text (Year, Quarter, Month, Region, Category, Tier)
  const slice = extractQuerySlice(ql);
  const f = slice.filters;
  const activeDimsCount =
    (f.year !== 'ALL' ? 1 : 0) +
    (f.quarter !== 'ALL' ? 1 : 0) +
    (f.month !== 'ALL' ? 1 : 0) +
    (f.region !== 'ALL' ? 1 : 0) +
    (f.category !== 'ALL' ? 1 : 0) +
    (f.tier !== 'ALL' ? 1 : 0);

  // If the user explicitly asked for a multi-dimensional or specific Quarter/Month/Year/Region/Tier/Category slice
  // (or asked about a specific Quarter/Month like "What happened in Q3?" or "Show July Cement spend"):
  if (
    activeDimsCount >= 2 ||
    f.quarter !== 'ALL' ||
    f.month !== 'ALL' ||
    (f.year !== 'ALL' && !hasAny(ql, ['2024 vs', 'vs 2025', 'vs 2026', 'compare year', 'all year', '3-year', 'three year', 'trend']))
  ) {
    const snap = computeFilteredSnapshot(f);
    const labelParts = formatFilterSummaryParts(f);
    const label = labelParts.join(' • ');
    const topCat = snap.categories[0];
    return {
      text: `**Targeted Slice Analysis (${label}):**\n• **Procurement Volume:** **${formatCr(snap.poSpendCr)}** PO spend across **${snap.poCount.toLocaleString('en-IN')}** POs (**${snap.invoiceCount.toLocaleString('en-IN')}** invoices totaling **${formatCr(snap.invoicedCr)}**).\n• **Cost & Fulfillment:** Net PPV is **${formatCr(snap.ppvCr, true)}**, emergency orders stand at **${snap.emergPct}%**, OTIF is **${snap.otifPct}%**, avg delay is **${snap.avgDelayDays} days**, and material rejection rate is **${snap.rejRatePct}%**.\n• **Cash Flow & Audits:** Open payables total **${formatCr(snap.outstandingCr)}**, MSME on-time payment is **${snap.msmeOnTimePct}%**, and avg audit score is **${snap.avgAuditScore}/100**${topCat ? ` (top category: **${topCat.category}** at **${formatCr(topCat.spendCr)}**)` : ''}.`,
      speechText: `For ${label}, purchase order spend is ${snap.poSpendCr} crore rupees across ${snap.poCount} orders. Price variance is ${snap.ppvCr} crore rupees, emergency orders are ${snap.emergPct} percent, on-time in-full is ${snap.otifPct} percent, and open payables stand at ${snap.outstandingCr} crore rupees.`,
      metrics: [
        { label: 'PO Spend', value: formatCr(snap.poSpendCr) },
        { label: 'Net PPV', value: formatCr(snap.ppvCr, true), tone: snap.ppvCr > 0 ? 'bad' : 'good' },
        { label: 'OTIF %', value: `${snap.otifPct}%`, tone: snap.otifPct >= 85 ? 'good' : 'warn' },
        { label: 'Emergency %', value: `${snap.emergPct}%`, tone: snap.emergPct > 8 ? 'bad' : 'warn' },
        { label: 'Open AP', value: formatCr(snap.outstandingCr) },
        { label: 'Audit Score', value: `${snap.avgAuditScore}/100` },
      ],
      table:
        snap.categories.length > 1
          ? {
              headers: ['Top Category in Slice', 'Spend', 'PPV', 'OTIF %'],
              rows: snap.categories.slice(0, 4).map((c) => [c.category, formatCr(c.spendCr), formatCr(c.ppvCr, true), `${c.otifPct}%`]),
            }
          : undefined,
      suggestedTab: {
        tab: f.category !== 'ALL' ? 'spend' : f.quarter === 'Q3' || f.month === '07' || f.month === '08' || f.month === '09' ? 'risk' : 'overview',
        label: 'Open Relevant View',
      },
    };
  }

  // 6. Single-Region Deep Dive OR All-Regions Comparison
  if (f.region !== 'ALL') {
    const reg = DATA.regions.find((r) => r.region === f.region)!;
    const snap = computeFilteredSnapshot({ ...DEFAULT_FILTERS, region: reg.region });
    return {
      text: `**${reg.region} Region Performance Breakdown:**\n• **Scale & Spend:** **${formatCr(reg.spendCr)}** across **${reg.poCount.toLocaleString('en-IN')}** POs, with **${formatCr(reg.ppvCr, true)}** PPV and **${reg.emergPct}%** emergency orders.\n• **Delivery & Monsoon:** Overall OTIF is **${reg.otifPct}%** (avg delay **${reg.avgDelayDays}d**; Monsoon Jun–Sep jumps to **${reg.monsoonAvgDelay}d** vs **${reg.nonMonsoonAvgDelay}d** non-monsoon).\n• **Finance & Rejection:** Material rejection is **${reg.rejRatePct}%**; open payables are **${formatCr(reg.outstandingCr)}** (**${formatCr(reg.overdueCr)}** overdue) and retention held is **${formatCr(reg.retentionCr)}**.`,
      speechText: `${reg.region} region accounts for ${reg.spendCr} crore rupees across ${reg.poCount} purchase orders. Price variance is ${reg.ppvCr} crore rupees, on-time in-full delivery is ${reg.otifPct} percent, monsoon average delay is ${reg.monsoonAvgDelay} days, and open payables total ${reg.outstandingCr} crore rupees.`,
      metrics: [
        { label: `${reg.region} Spend`, value: formatCr(reg.spendCr) },
        { label: 'PPV', value: formatCr(reg.ppvCr, true), tone: reg.ppvCr > 0 ? 'bad' : 'good' },
        { label: 'OTIF %', value: `${reg.otifPct}%`, tone: reg.otifPct >= 80 ? 'good' : 'warn' },
        { label: 'Open AP', value: formatCr(reg.outstandingCr) },
      ],
      table: {
        headers: [`Top Categories (${reg.region})`, 'Spend', 'PPV', 'OTIF %'],
        rows: snap.categories.slice(0, 4).map((c) => [c.category, formatCr(c.spendCr), formatCr(c.ppvCr, true), `${c.otifPct}%`]),
      },
      suggestedTab: { tab: 'overview', label: `Filter to ${reg.region} Region` },
    };
  }

  if (hasAny(ql, ['region', 'regions', 'north', 'south', 'east', 'west', 'zone', 'geography', 'geographic'])) {
    const bySpend = [...DATA.regions].sort((a, b) => b.spendCr - a.spendCr);
    const worstOtif = [...DATA.regions].sort((a, b) => a.otifPct - b.otifPct)[0];
    const highestPpv = [...DATA.regions].sort((a, b) => b.ppvCr - a.ppvCr)[0];
    return {
      text: `**Regional Procurement Comparison (North, South, East, West):**\n• **Highest Spend:** **${bySpend[0].region} Region** leads at **${formatCr(bySpend[0].spendCr)}** across **${bySpend[0].poCount.toLocaleString('en-IN')}** POs.\n• **Price Leakage Leader:** **${highestPpv.region} Region** carries the largest PPV at **${formatCr(highestPpv.ppvCr, true)}**.\n• **Delivery Bottleneck:** **${worstOtif.region} Region** records the lowest OTIF (**${worstOtif.otifPct}%**) with **${worstOtif.monsoonAvgDelay}d** monsoon delay.`,
      speechText: `Across all four regions, ${bySpend[0].region} has the highest spend at ${bySpend[0].spendCr} crore rupees, while ${highestPpv.region} has the highest price variance at ${highestPpv.ppvCr} crore rupees. ${worstOtif.region} has the lowest on-time in-full rate at ${worstOtif.otifPct} percent.`,
      metrics: [
        { label: 'Top Spend Region', value: `${bySpend[0].region} (${formatCr(bySpend[0].spendCr)})` },
        { label: 'Highest PPV', value: `${highestPpv.region} (${formatCr(highestPpv.ppvCr, true)})`, tone: 'bad' },
        { label: 'Lowest OTIF', value: `${worstOtif.region} (${worstOtif.otifPct}%)`, tone: 'warn' },
      ],
      table: {
        headers: ['Region', 'PO Spend', 'PPV', 'OTIF %', 'Open AP'],
        rows: bySpend.map((r) => [r.region, formatCr(r.spendCr), formatCr(r.ppvCr, true), `${r.otifPct}%`, formatCr(r.outstandingCr)]),
      },
      suggestedTab: { tab: 'risk', label: 'Inspect Regional Sites' },
    };
  }

  // 7. Data Schema, Star Schema & Which Side Has What Data
  if (hasAny(ql, ['schema', 'dictionary', 'table', 'column', 'data detail', 'data description', 'explain data', 'explain the data', 'which data', 'which side', 'dataset', 'csv'])) {
    return {
      text: `**6-Table Construction Procurement Star Schema (${ct.recordsTotal.toLocaleString('en-IN')} Rows | Jan 2024 – Dec 2026):**\n• **Master / Reference Side (3 Dimensions):** \`dim_vendors.csv\` (**${ct.vendorCount}** suppliers, tiers, MSME/ISO), \`dim_projects.csv\` (**${ct.projectCount}** construction sites & budgets), and \`dim_materials_services.csv\` (**${ct.itemCount}** BOQ items across 12 categories).\n• **Transaction Side (3 Facts):** \`fact_purchase_orders.csv\` (**${ct.poCount.toLocaleString('en-IN')}** POs — pricing, PPV, OTIF, delays, quality), \`fact_invoices_payments.csv\` (**${ct.invoiceCount.toLocaleString('en-IN')}** bills — AP ageing, 5% retention, TDS, discrepancies), and \`fact_vendor_site_audits.csv\` (**${ct.auditCount.toLocaleString('en-IN')}** EHS & quality audits).\n• Open **Data Details** to search every column, PK/FK join, and sample CSV values.`,
      speechText: `The dataset follows a 6-table star schema totaling ${ct.recordsTotal} rows from January 2024 to December 2026. The master side has 3 dimension tables for 250 vendors, 60 projects, and 144 B O Q items. The transaction side has 3 fact tables for 35,000 purchase orders, 37,148 invoices, and 4,500 site safety audits.`,
      metrics: [
        { label: 'Total Records', value: ct.recordsTotal.toLocaleString('en-IN') },
        { label: 'Dimensions', value: '3 Tables (454 rows)' },
        { label: 'Fact Tables', value: '3 Tables (76,648 rows)' },
      ],
      suggestedTab: { tab: 'data', label: 'Open Data Details & Dictionary' },
    };
  }

  // 8. BRD Requirements, Governance, Levers & Roadmap
  if (hasAny(ql, ['brd', 'functional requirement', 'fr-0', 'nfr-', 'roadmap', 'horizon', 'lever', 'brief the brd', 'brief brd'])) {
    return {
      text: `**BRD-PROC-2026-01 Executive Brief (6 Sections | 2024–2026 Baseline):**\n• **Core Diagnostic:** Across **${formatCr(ct.poSpendCr)}** PO spend (**${ct.projectCount}** projects, **${ct.vendorCount}** vendors), **11.8%** emergency POs drive **${DATA.kpis[0].display}** PPV leakage while OTIF sits at **${DATA.kpis[4].display}**.\n• **8 Functional Controls (FR-01–08) & 3 NFRs:** Automated +2% rate-card locks, emergency PO gatekeeper, 0–100 Vendor Scorecard, automated 3-way match, MSME ≤45d alerts, 5% DLP retention ledger, Jun–Sep monsoon buffer (+3–5d), and EHS auto-hold.\n• **Value & Roadmap:** Executing 5 BRD levers unlocks **₹22.5 Cr – ₹31.0 Cr** annually across Horizons 1–3 (2027–2029).`,
      speechText: `Here is the executive brief of BRD PROC 2026 01. Across ${ct.poSpendCr} crore rupees in baseline spend, 11.8 percent emergency orders cause 15.90 crore rupees in price variance leakage and 63.5 percent on-time in-full delivery. Enforcing requirements F R 01 through F R 08 and executing the 5 cost-saving levers unlocks 22.5 to 31 crore rupees annually across 2027 to 2029.`,
      metrics: [
        { label: 'Annual Savings', value: '₹22.5–31.0 Cr', tone: 'good' },
        { label: 'Core KPIs', value: '16 KPIs (4 Pillars)' },
        { label: 'Requirements', value: 'FR-01–08 & NFR-01–03' },
      ],
      suggestedTab: { tab: 'brd-brief', label: 'Open BRD Executive Brief' },
    };
  }

  // 9. Project Portfolio Analysis (60 sites, delayed, over-budget)
  if (hasAny(ql, ['project', 'projects', 'site', 'sites', 'budget burn', 'burn ratio', 'over budget', 'delayed site'])) {
    const delayed = DATA.projects.filter((p) => p.status === 'Delayed');
    const overBurn = DATA.projects.filter((p) => p.budgetBurnPct > 95);
    const highestBurn = [...DATA.projects].sort((a, b) => b.budgetBurnPct - a.budgetBurnPct).slice(0, 5);
    const inProg = DATA.projects.filter((p) => p.status === 'In Progress').length;
    const completed = DATA.projects.filter((p) => p.status === 'Completed').length;
    return {
      text: `**Project Portfolio Analysis (${DATA.projects.length} Construction Sites):**\n• **Status Mix:** **${inProg}** In Progress, **${completed}** Completed, and **${delayed.length}** Delayed; **${overBurn.length}** sites exceed the 95% planned budget burn threshold.\n• **Total Budget vs Spend:** Contract budget totals **${formatCr(ct.totalBudgetCr)}** vs **${formatCr(ct.poSpendCr)}** PO spend (**${DATA.kpis[15].display}** overall burn).\n• **Top Burn Risk Sites:** **${highestBurn[0].name}** leads budget burn at **${highestBurn[0].budgetBurnPct}%** (**${highestBurn[0].otifPct}% OTIF**).`,
      speechText: `Across 60 construction projects, ${inProg} are in progress, ${completed} are completed, and ${delayed.length} are delayed. ${overBurn.length} sites exceed the 95 percent budget burn limit, led by ${highestBurn[0].name} at ${highestBurn[0].budgetBurnPct} percent burn.`,
      metrics: [
        { label: 'Total Sites', value: `${DATA.projects.length}` },
        { label: 'Delayed Sites', value: `${delayed.length}`, tone: delayed.length > 0 ? 'bad' : 'good' },
        { label: 'Burn > 95%', value: `${overBurn.length}`, tone: overBurn.length > 0 ? 'warn' : 'good' },
        { label: 'Portfolio Burn', value: DATA.kpis[15].display },
      ],
      table: {
        headers: ['Highest Burn Site', 'Status', 'Burn %', 'OTIF %'],
        rows: highestBurn.map((p) => [p.name, p.status, `${p.budgetBurnPct}%`, `${p.otifPct}%`]),
      },
      suggestedTab: { tab: 'risk', label: 'Explore All 60 Sites' },
    };
  }

  // 10. Approval Levels & Authority
  if (hasAny(ql, ['approval', 'approve', 'approver', 'cfo', 'cpo', 'procurement head', 'site manager', 'project head'])) {
    const lvls = DATA.approvalLevels;
    return {
      text: `**PO Approval Hierarchy & Emergency Bypass Breakdown:**\n• **Highest Spend Channel:** **${lvls[0].level}** approved **${formatCr(lvls[0].spendCr)}** across **${lvls[0].poCount.toLocaleString('en-IN')}** POs (**${lvls[0].emergPct}%** emergency rate).\n• **Leakage Concentration:** Emergency rates spike to **${Math.max(...lvls.map((l) => l.emergPct))}%** at higher escalation levels — BRD **FR-02** requires mandatory root-cause justification & Procurement Head sign-off whenever monthly emergency POs exceed **5%**.`,
      speechText: `${lvls[0].level} accounts for the largest share of purchase order approvals at ${lvls[0].spendCr} crore rupees with ${lvls[0].emergPct} percent emergency orders. Requirement F R 02 enforces escalation whenever emergency ordering exceeds 5 percent.`,
      metrics: lvls.slice(0, 4).map((l) => ({
        label: l.level,
        value: `${formatCr(l.spendCr)} (${l.emergPct}% em.)`,
      })),
      table: {
        headers: ['Approval Level', 'PO Count', 'Spend', 'PPV', 'Emerg %'],
        rows: lvls.map((l) => [l.level, l.poCount.toLocaleString('en-IN'), formatCr(l.spendCr), formatCr(l.ppvCr, true), `${l.emergPct}%`]),
      },
      suggestedTab: { tab: 'spend', label: 'Review Approval Controls' },
    };
  }

  // 11. Monsoon / Weather / Seasonal Delay
  if (hasAny(ql, ['monsoon', 'rain', 'weather', 'seasonal', 'jun-sep', 'june to september'])) {
    const mc = DATA.monsoonComparison;
    const diffProb = (mc.monsoon.delayProbPct - mc.nonMonsoon.delayProbPct).toFixed(1);
    const topDelayedCats = [...DATA.categories].sort((a, b) => b.monsoonAvgDelay - a.monsoonAvgDelay).slice(0, 4);
    return {
      text: `**Why Monsoon Drives Delivery Delays (Jun–Sep Impact):**\n• **Quantitative Impact:** During June–September, late-delivery probability jumps from **${mc.nonMonsoon.delayProbPct}%** to **${mc.monsoon.delayProbPct}%** (**+${diffProb} pp**), avg delay rises from **${mc.nonMonsoon.avgDelayDays}d** to **${mc.monsoon.avgDelayDays}d**, and OTIF drops to **${mc.monsoon.otifPct}%**.\n• **Hardest-Hit Category:** **${topDelayedCats[0].category}** averages **${topDelayedCats[0].monsoonAvgDelay} days** delay during monsoon.\n• **Fix (BRD FR-07):** Pre-stock aggregates, steel, and MEP conduits in May, dual-source nearby RMC plants, and add **+3 to +5 buffer days** in Jun–Sep (**35%–45%** delay drop).`,
      speechText: `Between June and September, delivery delay probability rises from ${mc.nonMonsoon.delayProbPct} percent to ${mc.monsoon.delayProbPct} percent, an increase of ${diffProb} percentage points. Average delay stretches to ${mc.monsoon.avgDelayDays} days and on-time in-full drops to ${mc.monsoon.otifPct} percent. Pre-stocking aggregates and steel in May under F R 07 cuts monsoon delays by 35 to 45 percent.`,
      metrics: [
        { label: 'Monsoon Delay Prob', value: `${mc.monsoon.delayProbPct}%`, tone: 'bad' },
        { label: 'Non-Monsoon Prob', value: `${mc.nonMonsoon.delayProbPct}%`, tone: 'good' },
        { label: 'Monsoon Avg Delay', value: `${mc.monsoon.avgDelayDays} Days`, tone: 'bad' },
        { label: 'Monsoon OTIF', value: `${mc.monsoon.otifPct}%`, tone: 'warn' },
      ],
      table: {
        headers: ['Category', 'Monsoon Delay', 'Non-Monsoon', 'OTIF %'],
        rows: topDelayedCats.map((c) => [c.category, `${c.monsoonAvgDelay}d`, `${c.nonMonsoonAvgDelay}d`, `${c.otifPct}%`]),
      },
      suggestedTab: { tab: 'risk', label: 'Open Monsoon & Risk View' },
    };
  }

  // 12. Quality & Material Rejections / Defects
  if (hasAny(ql, ['quality', 'reject', 'rejection', 'defect', 'rework', 'damaged', 'mtc', 'mill test', 'first-pass'])) {
    const rejKpi = DATA.kpis.find((k) => k.id === 7)!;
    const qualKpi = DATA.kpis.find((k) => k.id === 8)!;
    const topDef = DATA.defectReasons.slice(0, 5);
    return {
      text: `**Material Quality & Defect Rejection Analysis:**\n• **Quality Metrics:** First-Pass Quality averages **${qualKpi.display}** (target **≥90/100**), while Material Rejection Rate is **${rejKpi.display}** (vs **≤0.25%** target).\n• **Top Defect Root Cause:** **${topDef[0].reason}** accounts for **${topDef[0].rejectedQty.toLocaleString('en-IN')}** rejected units (**${topDef[0].poCount}** POs, affecting **${formatCr(topDef[0].spendAffectedCr)}**).\n• **Recommended Fix (Pre-Dispatch QA Gate):** Mandate digital upload of Mill Test Certificates (MTC) & cube/tensile test logs prior to gate GRN to avoid **₹2.5 Cr – ₹3.5 Cr** in site rework.`,
      speechText: `First-pass material quality averages ${qualKpi.value} out of 100, and the material rejection rate is ${rejKpi.value} percent against a target of 0.25 percent. The leading defect cause is ${topDef[0].reason} with ${topDef[0].rejectedQty} rejected units. Mandating digital Mill Test Certificates before gate entry avoids up to 3.5 crore rupees in rework.`,
      metrics: [
        { label: 'Rejection Rate', value: rejKpi.display, tone: 'bad' },
        { label: 'First-Pass Quality', value: qualKpi.display, tone: 'warn' },
        { label: 'Top Defect', value: topDef[0].reason },
        { label: 'Rework Avoidable', value: '₹2.5–3.5 Cr', tone: 'good' },
      ],
      table: {
        headers: ['Defect Reason', 'POs', 'Rejected Qty', 'Spend Affected'],
        rows: topDef.map((d) => [d.reason, `${d.poCount}`, d.rejectedQty.toLocaleString('en-IN'), formatCr(d.spendAffectedCr)]),
      },
      suggestedTab: { tab: 'vendors', label: 'Inspect QA & Defects' },
    };
  }

  // 13. OTIF / Delivery Reliability / Delays (non-monsoon specific)
  if (hasAny(ql, ['otif', 'on-time', 'on time', 'delivery', 'delay', 'late', 'lead time'])) {
    const otifKpi = DATA.kpis.find((k) => k.id === 5)!;
    const delKpi = DATA.kpis.find((k) => k.id === 6)!;
    const sortedTiers = [...DATA.tiers].sort((a, b) => b.otifPct - a.otifPct);
    const worstCats = [...DATA.categories].sort((a, b) => a.otifPct - b.otifPct).slice(0, 4);
    return {
      text: `**Delivery Reliability (OTIF) & Lead-Time Performance:**\n• **Portfolio Baseline:** Overall On-Time In-Full is **${otifKpi.display}** (target **≥85.0%**) with **${delKpi.display}** average delay on late deliveries.\n• **Tier Gap:** **${sortedTiers[0].tier}** achieves **${sortedTiers[0].otifPct}% OTIF** vs **${sortedTiers[sortedTiers.length - 1].tier}** at only **${sortedTiers[sortedTiers.length - 1].otifPct}% OTIF**.\n• **Lowest-OTIF Category:** **${worstCats[0].category}** averages **${worstCats[0].otifPct}% OTIF** (**${worstCats[0].avgDelayDays}d** avg delay).`,
      speechText: `Overall on-time in-full delivery is ${otifKpi.value} percent against an 85 percent target, with late orders averaging ${delKpi.value} days delay. Tier 1 Strategic vendors reach ${sortedTiers[0].otifPct} percent OTIF compared to ${sortedTiers[sortedTiers.length - 1].otifPct} percent for Tier 4 vendors.`,
      metrics: [
        { label: 'Overall OTIF %', value: otifKpi.display, tone: 'warn' },
        { label: 'Avg Delay Days', value: delKpi.display, tone: 'bad' },
        { label: 'Tier-1 OTIF', value: `${sortedTiers[0].otifPct}%`, tone: 'good' },
        { label: 'Lowest Cat OTIF', value: `${worstCats[0].otifPct}%`, tone: 'bad' },
      ],
      table: {
        headers: ['Lowest OTIF Categories', 'OTIF %', 'Avg Delay', 'Spend'],
        rows: worstCats.map((c) => [c.category, `${c.otifPct}%`, `${c.avgDelayDays}d`, formatCr(c.spendCr)]),
      },
      suggestedTab: { tab: 'risk', label: 'Open Delivery & Monsoon View' },
    };
  }

  // 14. Accounts Payable, MSME, Ageing, Retention, Discrepancies, DPO, TDS, Cash Flow
  if (hasAny(ql, ['msme', 'retention', 'dlp', 'ageing', 'aging', 'overdue', 'payable', 'invoice', 'discrepancy', '3-way', '3 way', 'dpo', 'tds', 'cash', 'paid', 'working capital'])) {
    const di = DATA.discrepancyImpact;
    const msmeKpi = DATA.kpis.find((k) => k.id === 12)!;
    const discKpi = DATA.kpis.find((k) => k.id === 11)!;
    const dpoKpi = DATA.kpis.find((k) => k.id === 9)!;
    const extraDays = (di.avgDaysWithDiscrepancy - di.avgDaysWithoutDiscrepancy).toFixed(1);
    return {
      text: `**Accounts Payable, MSME Compliance & Retention Breakdown:**\n• **Cash Flow Ledger:** **${formatCr(ct.invoicedCr)}** invoiced, **${formatCr(ct.paidCr)}** paid (**${formatCr(ct.tdsCr)}** TDS deducted), **${formatCr(ct.outstandingCr)}** open payables, and **${formatCr(ct.retentionCr)}** held in 5% DLP retention.\n• **MSME Statutory Exposure:** **${msmeKpi.display}** of MSME bills are settled ≤45 days, leaving **${di.msmeOverdueCount.toLocaleString('en-IN')} overdue MSME invoices (${formatCr(di.msmeOverdueCr)})** at risk.\n• **3-Way Match Discrepancies:** **${discKpi.display}** of bills have discrepancies, extending settlement from **${di.avgDaysWithoutDiscrepancy}d** to **${di.avgDaysWithDiscrepancy}d** (**+${extraDays} days** delay).`,
      speechText: `Out of ${ct.invoicedCr} crore rupees invoiced, ${ct.paidCr} crore rupees has been paid, leaving ${ct.outstandingCr} crore rupees in open payables and ${ct.retentionCr} crore rupees in 5 percent retention. Only ${msmeKpi.value} percent of M S M E invoices are paid within 45 days, with ${di.msmeOverdueCr} crore rupees overdue. Invoice discrepancies at ${discKpi.value} percent add ${extraDays} extra days to settlement.`,
      metrics: [
        { label: 'Open Payables', value: formatCr(ct.outstandingCr), tone: 'warn' },
        { label: 'Retention (5%)', value: formatCr(ct.retentionCr) },
        { label: 'MSME Overdue', value: formatCr(di.msmeOverdueCr), tone: 'bad' },
        { label: 'Weighted DPO', value: dpoKpi.display },
      ],
      table: {
        headers: ['Ageing Bucket', 'Invoices', 'Outstanding', 'MSME Outst.'],
        rows: DATA.ageingBuckets.filter((b) => b.bucket !== 'Settled').map((b) => [b.bucket, b.count.toLocaleString('en-IN'), formatCr(b.outstandingCr), formatCr(b.msmeOutstandingCr)]),
      },
      suggestedTab: { tab: 'finance', label: 'Open AP & MSME Cash Flow' },
    };
  }

  // 15. PPV Leakage, Emergency Orders, Contract Compliance & Cost Savings
  if (hasAny(ql, ['ppv', 'variance', 'leakage', 'emergency', 'maverick', 'saving', 'compliance', 'contract', 'rate card', 'premium'])) {
    const ppvKpi = DATA.kpis.find((k) => k.id === 1)!;
    const compKpi = DATA.kpis.find((k) => k.id === 2)!;
    const emergKpi = DATA.kpis.find((k) => k.id === 3)!;
    const topPpvCats = [...DATA.categories].sort((a, b) => b.ppvCr - a.ppvCr).slice(0, 4);
    const topPpvVendors = [...DATA.vendors].sort((a, b) => b.ppvCr - a.ppvCr).slice(0, 4);
    return {
      text: `**Spend Leakage (PPV), Contract Compliance & ₹22.5–31.0 Cr Savings Opportunity:**\n• **Leakage Root Cause:** Net PPV is **${ppvKpi.display}** (target **≤+₹3.50 Cr**) while Contract Compliance sits at **${compKpi.display}** (target **≥88%**), driven by **${emergKpi.display}** emergency spot orders paying **5%–14%** premiums.\n• **Top Leakage Drivers:** **${topPpvCats[0].category}** leads categories at **${formatCr(topPpvCats[0].ppvCr, true)}** PPV; **${topPpvVendors[0].name}** leads vendors at **${formatCr(topPpvVendors[0].ppvCr, true)}**.\n• **Controls (FR-01 & FR-02):** +2% PO price tolerance locks, quarterly rate cards, and Tier-1/2 consolidation unlock **₹22.5 Cr – ₹31.0 Cr/yr**.`,
      speechText: `Net purchase price variance leakage is ${ppvKpi.value} crore rupees, with contract compliance at ${compKpi.value} percent. Unplanned emergency orders at ${emergKpi.value} percent drive spot-rate premiums led by ${topPpvCats[0].category}. Locking quarterly rate cards and consolidating tail spend unlocks 22.5 to 31 crore rupees annually.`,
      metrics: [
        { label: 'Net PPV Leakage', value: ppvKpi.display, tone: 'bad' },
        { label: 'Contract Compliance', value: compKpi.display, tone: 'warn' },
        { label: 'Emergency POs', value: emergKpi.display, tone: 'bad' },
        { label: 'Annual Savings', value: '₹22.5–31.0 Cr', tone: 'good' },
      ],
      table: {
        headers: ['Top PPV Vendor', 'Tier', 'Spend', 'PPV Leakage'],
        rows: topPpvVendors.map((v) => [v.name, v.tier.split(' ')[0], formatCr(v.spendCr), formatCr(v.ppvCr, true)]),
      },
      suggestedTab: { tab: 'spend', label: 'Open Spend & PPV Leakage' },
    };
  }

  // 16. Vendor Risk, Blacklisted, On-Hold, FR-08 & Site Safety Audits
  if (hasAny(ql, ['blacklist', 'on hold', 'on-hold', 'risk', 'audit', 'safety', 'incident', 'ehs', 'fr-08', 'worst', 'lowest'])) {
    const flagged = DATA.vendors.filter((v) => v.fr08Alert || v.status === 'Blacklisted' || v.compositeScore < 58);
    const blacklisted = DATA.vendors.filter((v) => v.status === 'Blacklisted');
    const onHold = DATA.vendors.filter((v) => v.status === 'On Hold');
    const topWorst = [...DATA.vendors].sort((a, b) => a.compositeScore - b.compositeScore).slice(0, 5);
    return {
      text: `**Vendor Risk, EHS Safety Audits & FR-08 Watchlist:**\n• **Risk Status:** Out of **${ct.vendorCount}** suppliers, **${blacklisted.length}** are Blacklisted, **${onHold.length}** are On Hold, and **${flagged.length}** trigger **BRD FR-08** suspension alerts.\n• **Site Audit Telemetry:** Across **${ct.auditCount.toLocaleString('en-IN')}** audits, pass rate is **${DATA.kpis[13].display}** (avg score **${DATA.discrepancyImpact.avgOverallAuditScore}/100**) with **${DATA.discrepancyImpact.totalIncidents}** safety incidents (**${DATA.kpis[14].display}** audits).\n• **Lowest-Scoring Vendor:** **${topWorst[0].name}** (**${topWorst[0].compositeScore}/100**, status: **${topWorst[0].status}**).`,
      speechText: `Out of 250 vendors, ${blacklisted.length} are blacklisted, ${onHold.length} are on hold, and ${flagged.length} trigger F R 08 risk alerts. Site audits recorded ${DATA.discrepancyImpact.totalIncidents} safety incidents with an average score of ${DATA.discrepancyImpact.avgOverallAuditScore} out of 100. The lowest scoring vendor is ${topWorst[0].name} at ${topWorst[0].compositeScore} points.`,
      metrics: [
        { label: 'Blacklisted', value: `${blacklisted.length}`, tone: 'bad' },
        { label: 'On Hold', value: `${onHold.length}`, tone: 'warn' },
        { label: 'FR-08 Alerts', value: `${flagged.length}`, tone: 'bad' },
        { label: 'Safety Incidents', value: `${DATA.discrepancyImpact.totalIncidents}`, tone: 'bad' },
      ],
      table: {
        headers: ['Lowest-Scoring Vendor', 'Status', 'Score', 'Spend'],
        rows: topWorst.map((v) => [v.name, v.status, `${v.compositeScore}/100`, formatCr(v.spendCr)]),
      },
      suggestedTab: { tab: 'vendors', label: 'View Vendor Watchlist' },
    };
  }

  // 17. Top Vendors / Best Vendors / Pareto 80/20 / Tier Comparison / Score
  if (hasAny(ql, ['top vendor', 'best vendor', 'pareto', 'tier', 'concentration', 'scorecard', 'score', 'vendor', 'supplier'])) {
    const topBySpend = DATA.vendors.slice(0, 5);
    const topByScore = [...DATA.vendors].sort((a, b) => b.compositeScore - a.compositeScore).slice(0, 5);
    const wantBest = hasAny(ql, ['best', 'highest score', 'top score', 'perform']);
    const list = wantBest ? topByScore : topBySpend;
    return {
      text: `**${wantBest ? 'Top Performing Vendors (Composite Scorecard)' : 'Vendor Pareto 80/20 & Tier Performance'}:**\n• **Concentration:** The top 20% of vendors (**${ct.top20VendorCount} of ${ct.vendorCount}**) account for **${ct.top20SpendSharePct}%** of total spend.\n• **Tier Disparity:** **Tier-1 Strategic** delivers **${DATA.tiers[0]?.otifPct}% OTIF** vs **Tier-4 Ad-hoc** at **${DATA.tiers[3]?.otifPct}% OTIF** — consolidating tail spend yields **2.5%–4%** volume rebates.\n• **Leader:** **${list[0].name}** (**${formatCr(list[0].spendCr)}**, score **${list[0].compositeScore}/100**).`,
      speechText: `The top 20 percent of suppliers, ${ct.top20VendorCount} vendors, drive ${ct.top20SpendSharePct} percent of spend. Tier 1 Strategic vendors reach ${DATA.tiers[0]?.otifPct} percent on-time in-full versus ${DATA.tiers[3]?.otifPct} percent for Tier 4. Top listed supplier ${list[0].name} scores ${list[0].compositeScore} out of 100.`,
      metrics: [
        { label: 'Top 20% Share', value: `${ct.top20SpendSharePct}%` },
        { label: 'Tier-1 OTIF', value: `${DATA.tiers[0]?.otifPct}%`, tone: 'good' },
        { label: 'Tier-4 OTIF', value: `${DATA.tiers[3]?.otifPct}%`, tone: 'bad' },
      ],
      table: {
        headers: ['Vendor', 'Tier', 'Spend', 'Score'],
        rows: list.map((v) => [v.name, v.tier.split(' ')[0], formatCr(v.spendCr), `${v.compositeScore}/100`]),
      },
      suggestedTab: { tab: 'vendors', label: 'Explore All 250 Vendors' },
    };
  }

  // 18. Specific Category Lookup (if mentioned standalone)
  if (f.category !== 'ALL') {
    const matchedCat = DATA.categories.find((c) => c.category === f.category)!;
    const catMats = DATA.materials.filter((m) => m.category === f.category).slice(0, 4);
    return {
      text: `**Category Deep-Dive — ${matchedCat.category}:**\n• **Scale:** **${formatCr(matchedCat.spendCr)}** (**${matchedCat.spendSharePct}%** of enterprise spend) across **${matchedCat.poCount.toLocaleString('en-IN')}** POs & **${matchedCat.vendorCount}** suppliers.\n• **Operations:** PPV is **${formatCr(matchedCat.ppvCr, true)}**, OTIF is **${matchedCat.otifPct}%**, emergency rate is **${matchedCat.emergPct}%**, quality is **${matchedCat.avgQuality}/100**, and monsoon delay reaches **${matchedCat.monsoonAvgDelay} days**.`,
      speechText: `${matchedCat.category} accounts for ${matchedCat.spendCr} crore rupees, or ${matchedCat.spendSharePct} percent of enterprise spend across ${matchedCat.poCount} purchase orders. On-time in-full is ${matchedCat.otifPct} percent, price variance is ${matchedCat.ppvCr} crore rupees, and monsoon delay averages ${matchedCat.monsoonAvgDelay} days.`,
      metrics: [
        { label: 'Spend Share', value: `${matchedCat.spendSharePct}%` },
        { label: 'PPV', value: formatCr(matchedCat.ppvCr, true), tone: matchedCat.ppvCr > 0 ? 'bad' : 'good' },
        { label: 'OTIF %', value: `${matchedCat.otifPct}%` },
        { label: 'Monsoon Delay', value: `${matchedCat.monsoonAvgDelay}d` },
      ],
      table:
        catMats.length > 0
          ? {
              headers: ['Top BOQ Items', 'Spend', '24→26 Infl.', '2027E'],
              rows: catMats.map((m) => [m.name, formatCr(m.spendCr), `${m.inflation24to26Pct}%`, `₹${m.forecast2027.toLocaleString('en-IN')}`]),
            }
          : undefined,
      suggestedTab: { tab: 'spend', label: 'Open Category Spend' },
    };
  }

  // 19. Material Catalog, Top BOQ Items & 2027 Commodity Inflation
  if (hasAny(ql, ['material', 'materials', 'boq', 'item', 'items', 'commodity', 'inflation', 'forecast', '2027', 'hedge'])) {
    const topInf = [...DATA.materials].sort((a, b) => b.inflation24to26Pct - a.inflation24to26Pct).slice(0, 5);
    const topSpendMat = [...DATA.materials].sort((a, b) => b.spendCr - a.spendCr)[0];
    return {
      text: `**BOQ Materials & 2024–2027E Commodity Inflation Analysis (${DATA.materials.length} Items):**\n• **Highest Spend BOQ Item:** **${topSpendMat.name}** leads at **${formatCr(topSpendMat.spendCr)}** across **${topSpendMat.poCount.toLocaleString('en-IN')}** POs.\n• **Steepest Price Inflation (2024→2026):** **${topInf[0].name}** rose **+${topInf[0].inflation24to26Pct}%** (2027E forecast: **₹${topInf[0].forecast2027.toLocaleString('en-IN')}/${topInf[0].uom}**).\n• **Hedge Action:** Lock quarterly forward contracts before Q1/Q4 construction peaks in Advanced AI Studio.`,
      speechText: `Across 144 B O Q items, ${topSpendMat.name} has the highest spend at ${topSpendMat.spendCr} crore rupees, while ${topInf[0].name} saw the highest price inflation at plus ${topInf[0].inflation24to26Pct} percent from 2024 to 2026.`,
      metrics: [
        { label: 'BOQ Items', value: `${DATA.materials.length} (12 Cats)` },
        { label: 'Top Spend Item', value: formatCr(topSpendMat.spendCr) },
        { label: 'Top Inflation', value: `+${topInf[0].inflation24to26Pct}%`, tone: 'bad' },
      ],
      table: {
        headers: ['Highest Inflation Item', '2024', '2026', '24→26 %', '2027E'],
        rows: topInf.map((m) => [
          m.name,
          `₹${m.avg2024.toLocaleString('en-IN')}`,
          `₹${m.avg2026.toLocaleString('en-IN')}`,
          `+${m.inflation24to26Pct}%`,
          `₹${m.forecast2027.toLocaleString('en-IN')}`,
        ]),
      },
      suggestedTab: { tab: 'analytics', label: 'Open Price Forecaster' },
    };
  }

  // 20. Quarterly / Monthly / Yearly Trends
  if (hasAny(ql, ['quarter', 'quarterly', 'q1', 'q2', 'q3', 'q4'])) {
    const qMap = new Map<string, { q: string; po: number; sp: number; ppv: number; otSum: number; n: number }>();
    for (const m of DATA.monthlySeries) {
      const qr = monthToQuarter(m.ym.slice(5, 7));
      const cur = qMap.get(qr) || { q: qr, po: 0, sp: 0, ppv: 0, otSum: 0, n: 0 };
      cur.po += m.poCount;
      cur.sp += m.spendCr;
      cur.ppv += m.ppvCr;
      cur.otSum += m.otifPct;
      cur.n += 1;
      qMap.set(qr, cur);
    }
    const qList = ['Q1', 'Q2', 'Q3', 'Q4'].map((qr) => qMap.get(qr)!);
    const bestQ = [...qList].sort((a, b) => b.sp - a.sp)[0];
    const q3 = qList[2];
    return {
      text: `**Quarterly Procurement Breakdown (Q1–Q4 Aggregated Across 2024–2026):**\n• **Peak Spend Quarter:** **${bestQ.q}** drives the highest volume at **${formatCr(bestQ.sp)}** across **${bestQ.po.toLocaleString('en-IN')}** POs.\n• **Monsoon Impact in Q3 (Jul–Sep):** Spend dips to **${formatCr(q3.sp)}** and avg OTIF drops to **${(q3.otSum / q3.n).toFixed(1)}%** due to heavy rainfall.\n• Use the **All Quarters** filter in the top header bar to slice any page by Q1, Q2, Q3, or Q4.`,
      speechText: `Across 2024 to 2026, ${bestQ.q} has the highest quarterly spend at ${bestQ.sp.toFixed(1)} crore rupees. In monsoon quarter Q3, July to September, average on-time in-full drops to ${(q3.otSum / q3.n).toFixed(1)} percent.`,
      metrics: qList.map((x) => ({
        label: `${x.q} Spend / OTIF`,
        value: `${formatCr(x.sp)} (${(x.otSum / x.n).toFixed(1)}%)`,
      })),
      table: {
        headers: ['Quarter', 'POs', 'PO Spend', 'Net PPV', 'Avg OTIF'],
        rows: qList.map((x) => [x.q, x.po.toLocaleString('en-IN'), formatCr(x.sp), formatCr(x.ppv, true), `${(x.otSum / x.n).toFixed(1)}%`]),
      },
      suggestedTab: { tab: 'overview', label: 'Slice Dashboard by Quarter' },
    };
  }

  if (hasAny(ql, ['2024', '2025', '2026', 'trend', 'year', 'month', 'monthly', 'timeline', 'history'])) {
    const byYear = ['2024', '2025', '2026'].map((y) => {
      const ms = DATA.monthlySeries.filter((m) => m.year === y);
      const spend = ms.reduce((s, m) => s + m.spendCr, 0);
      const ppv = ms.reduce((s, m) => s + m.ppvCr, 0);
      const otif = ms.reduce((s, m) => s + m.otifPct, 0) / ms.length;
      return { year: y, spend: Math.round(spend * 100) / 100, ppv: Math.round(ppv * 100) / 100, otif: Math.round(otif * 10) / 10 };
    });
    const peakM = [...DATA.monthlySeries].sort((a, b) => b.spendCr - a.spendCr)[0];
    const lowM = [...DATA.monthlySeries].sort((a, b) => a.otifPct - b.otifPct)[0];
    return {
      text: `**3-Year & Monthly Trend Analysis (Jan 2024 – Dec 2026):**\n• **Yearly Trajectory:** **${formatCr(byYear[0].spend)}** (2024) → **${formatCr(byYear[1].spend)}** (2025) → **${formatCr(byYear[2].spend)}** (2026).\n• **Monthly Extremes:** Peak spend month was **${peakM.ym}** (**${formatCr(peakM.spendCr)}**), while lowest OTIF occurred in **${lowM.ym}** (**${lowM.otifPct}%**).\n• Use the **Year**, **Quarter**, **Month**, and **Date** filters in the top header bar to inspect any period.`,
      speechText: `From 2024 to 2026, annual spend moved from ${byYear[0].spend} crore in 2024 to ${byYear[1].spend} crore in 2025 and ${byYear[2].spend} crore in 2026. Peak monthly spend occurred in ${peakM.ym} at ${peakM.spendCr} crore rupees.`,
      metrics: [
        { label: '2024 Spend', value: formatCr(byYear[0].spend) },
        { label: '2025 Spend', value: formatCr(byYear[1].spend) },
        { label: '2026 Spend', value: formatCr(byYear[2].spend) },
        { label: 'Peak Month', value: `${peakM.ym} (${formatCr(peakM.spendCr)})` },
      ],
      table: {
        headers: ['Year', 'PO Spend', 'Net PPV', 'Avg OTIF'],
        rows: byYear.map((y) => [y.year, formatCr(y.spend), formatCr(y.ppv, true), `${y.otif}%`]),
      },
      suggestedTab: { tab: 'overview', label: 'View Monthly Trajectory' },
    };
  }

  // 21. 16 BRD KPIs Framework Lookup (all KPIs or specific KPI #)
  const kpiNumMatch = ql.match(/\bkpi\s*#?\s*(\d{1,2})\b/);
  if (kpiNumMatch) {
    const id = Number(kpiNumMatch[1]);
    const kpi = DATA.kpis.find((k) => k.id === id);
    if (kpi) {
      return {
        text: `**KPI #${kpi.id}: ${kpi.name} (${kpi.pillar}):**\n• **Current Value:** **${kpi.display}** (BRD Target: **${kpi.target}** | Baseline: **${kpi.brdBaseline}** | Cadence: **${kpi.cadence}**).\n• **Formula:** \`${kpi.formula}\``,
        speechText: `KPI ${kpi.id}, ${kpi.name}, is currently at ${kpi.display} compared to the target of ${kpi.target}. It belongs to the ${kpi.pillar} pillar and is tracked ${kpi.cadence}.`,
        metrics: [
          { label: 'Current Value', value: kpi.display, tone: kpi.status === 'critical' ? 'bad' : kpi.status === 'good' ? 'good' : 'warn' },
          { label: 'Target', value: kpi.target, tone: 'good' },
          { label: 'Cadence', value: kpi.cadence },
        ],
        suggestedTab: { tab: 'overview', label: 'View All 16 KPIs' },
      };
    }
  }

  if (hasAny(ql, ['kpi', 'kpis', 'metric', 'metrics', 'scorecard', 'status', 'target'])) {
    const critical = DATA.kpis.filter((k) => k.status === 'critical');
    return {
      text: `**Enterprise 16-KPI Balanced Scorecard Summary:**\n• **Health Snapshot:** **${DATA.kpis.filter((k) => k.status === 'good').length}** On Target, **${DATA.kpis.filter((k) => k.status === 'warning').length}** Warning, and **${critical.length}** Critical KPIs.\n• **Top Critical Gaps:** PPV (**${DATA.kpis[0].display}** vs ${DATA.kpis[0].target}), Emergency POs (**${DATA.kpis[2].display}** vs ${DATA.kpis[2].target}), Delay Days (**${DATA.kpis[5].display}**), Overdue AP (**${DATA.kpis[9].display}**), and MSME ≤45d (**${DATA.kpis[11].display}**).`,
      speechText: `Across the 16 BRD KPIs, ${critical.length} metrics are in critical status, led by purchase price variance at ${DATA.kpis[0].value} crore rupees, emergency orders at ${DATA.kpis[2].value} percent, and M S M E on-time payment at ${DATA.kpis[11].value} percent.`,
      metrics: [
        { label: 'Critical KPIs', value: `${critical.length} / 16`, tone: 'bad' },
        { label: 'Net PPV', value: DATA.kpis[0].display, tone: 'bad' },
        { label: 'Overall OTIF', value: DATA.kpis[4].display, tone: 'warn' },
        { label: 'MSME ≤45d', value: DATA.kpis[11].display, tone: 'bad' },
      ],
      table: {
        headers: ['#', 'KPI', 'Actual', 'Target', 'Status'],
        rows: DATA.kpis.slice(0, 8).map((k) => [`${k.id}`, k.name, k.display, k.target, k.status.toUpperCase()]),
      },
      suggestedTab: { tab: 'overview', label: 'Inspect All 16 KPIs' },
    };
  }

  // 22. Total Spend / Purchase Orders / Category Breakdown
  if (hasAny(ql, ['spend', 'purchase order', 'po count', 'total po', 'budget', 'category', 'categories', 'how much', 'total value'])) {
    const topCats = DATA.categories.slice(0, 5);
    return {
      text: `**Enterprise Spend & Category Breakdown (${ct.poCount.toLocaleString('en-IN')} POs | 2024–2026):**\n• **Total Spend:** **${formatCr(ct.poSpendCr)}** against **${formatCr(ct.totalBudgetCr)}** combined contract budget across **${ct.projectCount}** sites.\n• **Top Category:** **${topCats[0].category}** leads at **${formatCr(topCats[0].spendCr)}** (**${topCats[0].spendSharePct}%** of total spend).\n• **Top Categories Share:** Top 5 categories drive **${Math.round(topCats.reduce((s, c) => s + c.spendSharePct, 0))}%** of enterprise spend.`,
      speechText: `Total purchase order spend across 35,000 orders and 60 sites is ${ct.poSpendCr} crore rupees. The highest spending category is ${topCats[0].category} at ${topCats[0].spendCr} crore rupees, representing ${topCats[0].spendSharePct} percent of total spend.`,
      metrics: [
        { label: 'Total PO Spend', value: formatCr(ct.poSpendCr) },
        { label: 'Total POs', value: ct.poCount.toLocaleString('en-IN') },
        { label: 'Top Category', value: topCats[0].category.split(' ')[0] },
        { label: 'Contract Budget', value: formatCr(ct.totalBudgetCr) },
      ],
      table: {
        headers: ['Top Categories', 'Spend', 'Share', 'OTIF %'],
        rows: topCats.map((c) => [c.category, formatCr(c.spendCr), `${c.spendSharePct}%`, `${c.otifPct}%`]),
      },
      suggestedTab: { tab: 'spend', label: 'Open Spend Analysis' },
    };
  }

  // 23. Context-aware Fallback (never returns an identical canned overview; adapts to query & active slice)
  const effectiveFilters = activeDashboardFilters && hasActiveFilters(activeDashboardFilters) ? activeDashboardFilters : DEFAULT_FILTERS;
  const isSliced = hasActiveFilters(effectiveFilters);
  const snap = computeFilteredSnapshot(effectiveFilters);
  const filteredVendors = getFilteredVendors(effectiveFilters);
  const sliceDesc = isSliced ? formatFilterSummaryParts(effectiveFilters).join(' • ') : 'Full 2024–2026 Baseline (77,102 rows)';

  return {
    text: `**Specific Answer Scope for *“${q}”* (${sliceDesc}):**\n• I did not find an exact entity ID or metric match in your wording, so here are the live headline figures for your current view (**${snap.poCount.toLocaleString('en-IN')}** POs, **${formatCr(snap.poSpendCr)}** spend, **${formatCr(snap.ppvCr, true)}** PPV, **${snap.otifPct}%** OTIF, **${filteredVendors.length}** matching vendors).\n• **Ask me more specifically to get exact charts & tables**, for example:\n  - *“Compare North, South, East and West regions”*\n  - *“Show delayed and high-burn projects”*\n  - *“What is Q3 2025 Cement spend and OTIF?”*\n  - *“List approval levels and emergency bypasses”*\n  - *“Show top inflated BOQ materials & 2027 forecast”*`,
    speechText: `For ${sliceDesc}, total purchase order spend is ${snap.poSpendCr} crore rupees across ${snap.poCount} purchase orders, with ${snap.ppvCr} crore rupees in price variance and ${snap.otifPct} percent on-time in-full delivery. You can ask specifically about regions, projects, B O Q materials, approval levels, quarterly slices, or specific vendor or project IDs.`,
    metrics: [
      { label: 'PO Spend', value: formatCr(snap.poSpendCr) },
      { label: 'Net PPV', value: formatCr(snap.ppvCr, true), tone: snap.ppvCr > 0 ? 'bad' : 'good' },
      { label: 'OTIF %', value: `${snap.otifPct}%`, tone: snap.otifPct >= 85 ? 'good' : 'warn' },
      { label: 'Open Payables', value: formatCr(snap.outstandingCr) },
    ],
    suggestedTab: { tab: 'overview', label: 'Go to Executive Command' },
  };
}

export function cleanTextForSpeech(text: string): string {
  return cleanSpeech(text);
}
