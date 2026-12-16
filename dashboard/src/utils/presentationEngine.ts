import { DATA, formatCr, computeFilteredSnapshot } from '../data/dataService';
import { answerDataQuestion } from './aiQueryEngine';
import { DEFAULT_FILTERS, type GlobalFilters, type NavTab } from '../types/analytics';

export interface PresentationScene {
  id: string;
  title: string;
  subtitle: string;
  tab: NavTab;
  filters: GlobalFilters;
  narration: string;
  highlightMetrics: { label: string; value: string; tone?: 'neutral' | 'good' | 'warn' | 'bad' }[];
  durationSec: number;
}

export interface VideoPresentation {
  question: string;
  title: string;
  scenes: PresentationScene[];
}

const ALL_FILTERS: GlobalFilters = DEFAULT_FILTERS;

function detectFiltersFromQuery(q: string): GlobalFilters {
  const ql = q.toLowerCase();
  let year: GlobalFilters['year'] = 'ALL';
  if (ql.includes('2024')) year = '2024';
  else if (ql.includes('2025')) year = '2025';
  else if (ql.includes('2026')) year = '2026';

  let quarter: GlobalFilters['quarter'] = 'ALL';
  if (/\bq1\b/.test(ql)) quarter = 'Q1';
  else if (/\bq2\b/.test(ql)) quarter = 'Q2';
  else if (/\bq3\b/.test(ql)) quarter = 'Q3';
  else if (/\bq4\b/.test(ql)) quarter = 'Q4';

  const MONTH_KW: [RegExp, GlobalFilters['month']][] = [
    [/\bjan(uary)?\b/, '01'], [/\bfeb(ruary)?\b/, '02'], [/\bmar(ch)?\b/, '03'], [/\bapr(il)?\b/, '04'],
    [/\bmay\b/, '05'], [/\bjun(e)?\b/, '06'], [/\bjul(y)?\b/, '07'], [/\baug(ust)?\b/, '08'],
    [/\bsep(tember)?\b/, '09'], [/\boct(ober)?\b/, '10'], [/\bnov(ember)?\b/, '11'], [/\bdec(ember)?\b/, '12'],
  ];
  let month: GlobalFilters['month'] = 'ALL';
  for (const [re, m] of MONTH_KW) {
    if (re.test(ql)) {
      month = m;
      break;
    }
  }

  let region = 'ALL';
  for (const r of DATA.regions) {
    if (ql.includes(r.region.toLowerCase())) {
      region = r.region;
      break;
    }
  }

  let category = 'ALL';
  for (const c of DATA.categories) {
    const kws = c.category.toLowerCase().split(/[\s,&]+/).filter((w) => w.length > 3);
    if (kws.some((w) => ql.includes(w))) {
      category = c.category;
      break;
    }
  }

  let tier = 'ALL';
  if (ql.includes('tier-1') || ql.includes('tier 1')) tier = 'Tier-1 Strategic';
  else if (ql.includes('tier-2') || ql.includes('tier 2')) tier = 'Tier-2 Preferred';
  else if (ql.includes('tier-3') || ql.includes('tier 3')) tier = 'Tier-3 Standard';
  else if (ql.includes('tier-4') || ql.includes('tier 4')) tier = 'Tier-4 Ad-hoc';

  return { ...DEFAULT_FILTERS, year, quarter, month, region, category, tier };
}

export function buildVideoPresentation(rawQuestion: string, activeDashboardFilters?: GlobalFilters): VideoPresentation {
  const q = rawQuestion.trim() || 'Give me an executive overview';
  const ql = q.toLowerCase();
  const baseAns = answerDataQuestion(q, activeDashboardFilters);
  const detected = detectFiltersFromQuery(q);

  // Check for specific Project / Vendor ID
  const pMatch = q.match(/\bPRJ-\d{3}\b/i);
  const vMatch = q.match(/\bVND-\d{4}\b/i);

  if (pMatch) {
    const prj = DATA.projects.find((p) => p.id.toLowerCase() === pMatch[0].toLowerCase());
    if (prj) {
      const regFilter: GlobalFilters = { ...DEFAULT_FILTERS, region: prj.region };
      const regSnap = computeFilteredSnapshot(regFilter);
      return {
        question: q,
        title: `Project Deep-Dive Briefing: ${prj.name}`,
        scenes: [
          {
            id: 'prj-1',
            title: '1. Portfolio Context',
            subtitle: 'Switching to Risk & Project Portfolio • All Regions',
            tab: 'risk',
            filters: ALL_FILTERS,
            narration: `Let us inspect ${prj.name}, a ${prj.type} project in ${prj.city} managed by ${prj.manager}. Across all 60 projects, total spend stands at ${DATA.controlTotals.poSpendCr} crore rupees.`,
            highlightMetrics: [
              { label: 'Project Budget', value: formatCr(prj.budgetCr) },
              { label: 'Project Spend', value: formatCr(prj.spendCr) },
              { label: 'Budget Burn', value: `${prj.budgetBurnPct}%`, tone: prj.budgetBurnPct > 95 ? 'bad' : 'good' },
            ],
            durationSec: 9,
          },
          {
            id: 'prj-2',
            title: `2. ${prj.region} Region Filter Applied`,
            subtitle: `Filtering Dashboard → Region: ${prj.region}`,
            tab: 'overview',
            filters: regFilter,
            narration: `I have filtered the executive command center to the ${prj.region} region where ${prj.id} operates. ${prj.region} region accounts for ${regSnap.poSpendCr} crore rupees in spend with ${regSnap.otifPct} percent on-time in-full delivery.`,
            highlightMetrics: [
              { label: `${prj.region} Spend`, value: formatCr(regSnap.poSpendCr) },
              { label: `${prj.region} OTIF`, value: `${regSnap.otifPct}%`, tone: regSnap.otifPct >= 75 ? 'good' : 'warn' },
              { label: 'Project OTIF', value: `${prj.otifPct}%` },
            ],
            durationSec: 9,
          },
          {
            id: 'prj-3',
            title: '3. Retention & Cash Flow Check',
            subtitle: 'Opening AP Cash Flow & Retention View',
            tab: 'finance',
            filters: regFilter,
            narration: `For ${prj.id}, current retention held is ${prj.retentionCr} crore rupees, with ${prj.outstandingCr} crore rupees in open payables. Automating 3-way match ensures timely milestone settlements.`,
            highlightMetrics: [
              { label: 'Project Retention', value: formatCr(prj.retentionCr) },
              { label: 'Open Payables', value: formatCr(prj.outstandingCr) },
              { label: 'Avg Audit Score', value: `${prj.avgAuditScore}/100` },
            ],
            durationSec: 8,
          },
        ],
      };
    }
  }

  if (vMatch) {
    const vnd = DATA.vendors.find((v) => v.id.toLowerCase() === vMatch[0].toLowerCase());
    if (vnd) {
      const vFilter: GlobalFilters = { ...DEFAULT_FILTERS, region: vnd.region, category: vnd.category, tier: vnd.tier };
      const vSnap = computeFilteredSnapshot(vFilter);
      return {
        question: q,
        title: `Vendor Intelligence Briefing: ${vnd.name}`,
        scenes: [
          {
            id: 'v-1',
            title: '1. Vendor Scorecard Overview',
            subtitle: `Navigating to Vendor Scorecard • ${vnd.id}`,
            tab: 'vendors',
            filters: ALL_FILTERS,
            narration: `Reviewing ${vnd.name}, a ${vnd.tier} supplier in ${vnd.category}. Their composite vendor score is ${vnd.compositeScore} out of 100, placing them in ${vnd.governanceBand}.`,
            highlightMetrics: [
              { label: 'Composite Score', value: `${vnd.compositeScore}/100`, tone: vnd.compositeScore >= 85 ? 'good' : vnd.compositeScore < 65 ? 'bad' : 'warn' },
              { label: 'Vendor Spend', value: formatCr(vnd.spendCr) },
              { label: 'OTIF %', value: `${vnd.otifPct}%` },
            ],
            durationSec: 9,
          },
          {
            id: 'v-2',
            title: '2. Peer Cohort Filter Applied',
            subtitle: `Filtering → ${vnd.region} • ${vnd.category} • ${vnd.tier}`,
            tab: 'overview',
            filters: vFilter,
            narration: `Filtering the dashboard to ${vnd.name}'s exact peer cohort in ${vnd.region} shows ${vSnap.poCount} purchase orders totaling ${vSnap.poSpendCr} crore rupees, with cohort OTIF at ${vSnap.otifPct} percent.`,
            highlightMetrics: [
              { label: 'Cohort Spend', value: formatCr(vSnap.poSpendCr) },
              { label: 'Cohort OTIF', value: `${vSnap.otifPct}%` },
              { label: 'Vendor PPV', value: formatCr(vnd.ppvCr, true), tone: vnd.ppvCr > 0 ? 'bad' : 'good' },
            ],
            durationSec: 9,
          },
          {
            id: 'v-3',
            title: '3. Risk & Backup Optimization',
            subtitle: 'Switching to Advanced AI Studio',
            tab: 'analytics',
            filters: ALL_FILTERS,
            narration: `In the AI Studio, you can simulate shifting volume toward higher-scoring Tier-1 partners and predict monsoon delay exposure for ${vnd.category}.`,
            highlightMetrics: [
              { label: 'Safety Incidents', value: `${vnd.incidents}`, tone: vnd.incidents > 2 ? 'bad' : 'good' },
              { label: 'Status', value: vnd.status },
              { label: 'MSME', value: vnd.msme ? 'Registered' : 'Non-MSME' },
            ],
            durationSec: 8,
          },
        ],
      };
    }
  }

  // Monsoon / Delay story
  if (ql.includes('monsoon') || ql.includes('rain') || ql.includes('delay') || ql.includes('weather')) {
    const aggFilter: GlobalFilters = { ...DEFAULT_FILTERS, category: 'Aggregates, Sand & Bricks' };
    const cemFilter: GlobalFilters = { ...DEFAULT_FILTERS, year: '2026', category: 'Cement & Ready-Mix Concrete' };
    const aggSnap = computeFilteredSnapshot(aggFilter);
    const cemSnap = computeFilteredSnapshot(cemFilter);
    const mc = DATA.monsoonComparison;

    return {
      question: q,
      title: 'Monsoon Supply-Chain Delay Analysis',
      scenes: [
        {
          id: 'mon-1',
          title: '1. Monsoon vs Non-Monsoon Impact',
          subtitle: 'Opening Projects, Monsoon & EHS View • Baseline',
          tab: 'risk',
          filters: ALL_FILTERS,
          narration: `During June to September monsoon months, delivery delay probability rises from ${mc.nonMonsoon.delayProbPct} percent to ${mc.monsoon.delayProbPct} percent, and average delay jumps to ${mc.monsoon.avgDelayDays} days while OTIF drops to ${mc.monsoon.otifPct} percent.`,
          highlightMetrics: [
            { label: 'Monsoon Delay Prob', value: `${mc.monsoon.delayProbPct}%`, tone: 'bad' },
            { label: 'Monsoon Avg Delay', value: `${mc.monsoon.avgDelayDays} Days`, tone: 'bad' },
            { label: 'Monsoon OTIF', value: `${mc.monsoon.otifPct}%`, tone: 'warn' },
          ],
          durationSec: 10,
        },
        {
          id: 'mon-2',
          title: '2. Filter: Aggregates, Sand & Bricks',
          subtitle: 'Modifying Category Filter → Aggregates, Sand & Bricks',
          tab: 'overview',
          filters: aggFilter,
          narration: `Now filtering the dashboard to Aggregates, Sand and Bricks, one of the most weather-sensitive categories. Spend is ${aggSnap.poSpendCr} crore rupees with an average delay of ${aggSnap.avgDelayDays} days and ${aggSnap.otifPct} percent OTIF.`,
          highlightMetrics: [
            { label: 'Category Spend', value: formatCr(aggSnap.poSpendCr) },
            { label: 'Slice OTIF %', value: `${aggSnap.otifPct}%`, tone: 'warn' },
            { label: 'Avg Delay', value: `${aggSnap.avgDelayDays} Days`, tone: 'bad' },
          ],
          durationSec: 9,
        },
        {
          id: 'mon-3',
          title: '3. Filter: 2026 Cement & RMC',
          subtitle: 'Modifying Filters → Year: 2026 • Category: Cement & Ready-Mix Concrete',
          tab: 'overview',
          filters: cemFilter,
          narration: `Drilling into 2026 Cement and Ready-Mix Concrete shows ${cemSnap.poSpendCr} crore rupees in spend with ${cemSnap.ppvCr} crore rupees in price variance and ${cemSnap.emergPct} percent emergency orders.`,
          highlightMetrics: [
            { label: '2026 Cement Spend', value: formatCr(cemSnap.poSpendCr) },
            { label: 'Slice PPV', value: formatCr(cemSnap.ppvCr, true), tone: cemSnap.ppvCr > 0 ? 'bad' : 'good' },
            { label: 'Emergency POs', value: `${cemSnap.emergPct}%`, tone: 'warn' },
          ],
          durationSec: 9,
        },
        {
          id: 'mon-4',
          title: '4. Predictive Delay Scorer & Buffer Plan',
          subtitle: 'Opening Advanced AI Studio • Resetting Filters',
          tab: 'analytics',
          filters: ALL_FILTERS,
          narration: `Finally, in the Advanced AI Studio, our ML delay predictor recommends pre-stocking aggregates and steel in May and adding 3 to 5 monsoon buffer days under BRD FR-07 to cut monsoon delays by 35 to 45 percent.`,
          highlightMetrics: [
            { label: 'Target Delay Drop', value: '35%–45%', tone: 'good' },
            { label: 'FR-07 Buffer', value: '+3 to +5 Days', tone: 'good' },
            { label: 'Target OTIF', value: '≥ 85.0%', tone: 'good' },
          ],
          durationSec: 9,
        },
      ],
    };
  }

  // PPV / Spend / Emergency / Tier story
  if (ql.includes('ppv') || ql.includes('variance') || ql.includes('leakage') || ql.includes('emergency') || ql.includes('maverick') || ql.includes('tier') || ql.includes('saving')) {
    const t4Filter: GlobalFilters = { ...detected, tier: 'Tier-4 Ad-hoc' };
    const t1Filter: GlobalFilters = { ...detected, tier: 'Tier-1 Strategic' };
    const t4Snap = computeFilteredSnapshot(t4Filter);
    const t1Snap = computeFilteredSnapshot(t1Filter);

    return {
      question: q,
      title: 'PPV Leakage, Emergency Spend & Tier Optimization',
      scenes: [
        {
          id: 'ppv-1',
          title: '1. Spend & PPV Leakage Overview',
          subtitle: 'Opening Spend & PPV Intelligence • Enterprise Baseline',
          tab: 'spend',
          filters: ALL_FILTERS,
          narration: `Across ${DATA.controlTotals.poSpendCr} crore rupees in total purchase orders, net purchase price variance leakage is plus 15.90 crore rupees, driven heavily by 11.8 percent emergency orders paying 5 to 14 percent urgency premiums.`,
          highlightMetrics: [
            { label: 'Total PO Spend', value: formatCr(DATA.controlTotals.poSpendCr) },
            { label: 'Net PPV Leakage', value: '+₹15.90 Cr', tone: 'bad' },
            { label: 'Emergency POs', value: '11.8%', tone: 'bad' },
          ],
          durationSec: 10,
        },
        {
          id: 'ppv-2',
          title: '2. Filter: Tier-4 Ad-hoc Suppliers',
          subtitle: 'Modifying Filter → Vendor Tier: Tier-4 Ad-hoc',
          tab: 'overview',
          filters: t4Filter,
          narration: `Filtering the dashboard to Tier-4 Ad-hoc suppliers reveals why tail-spend hurts margins: OTIF drops to ${t4Snap.otifPct} percent with ${t4Snap.avgDelayDays} days average delay and ${t4Snap.emergPct} percent emergency orders.`,
          highlightMetrics: [
            { label: 'Tier-4 Spend', value: formatCr(t4Snap.poSpendCr) },
            { label: 'Tier-4 OTIF', value: `${t4Snap.otifPct}%`, tone: 'bad' },
            { label: 'Tier-4 PPV', value: formatCr(t4Snap.ppvCr, true), tone: 'bad' },
          ],
          durationSec: 9,
        },
        {
          id: 'ppv-3',
          title: '3. Contrast: Tier-1 Strategic Suppliers',
          subtitle: 'Modifying Filter → Vendor Tier: Tier-1 Strategic',
          tab: 'overview',
          filters: t1Filter,
          narration: `Now switching the filter to Tier-1 Strategic suppliers: OTIF climbs to ${t1Snap.otifPct} percent across ${t1Snap.poSpendCr} crore rupees in spend, demonstrating why consolidating tail spend unlocks 7 to 9.5 crore rupees annually.`,
          highlightMetrics: [
            { label: 'Tier-1 Spend', value: formatCr(t1Snap.poSpendCr) },
            { label: 'Tier-1 OTIF', value: `${t1Snap.otifPct}%`, tone: 'good' },
            { label: 'Savings Opportunity', value: '₹22.5–31.0 Cr/yr', tone: 'good' },
          ],
          durationSec: 9,
        },
        {
          id: 'ppv-4',
          title: '4. Live Savings Simulator',
          subtitle: 'Opening Advanced AI Studio • Resetting Filters',
          tab: 'analytics',
          filters: ALL_FILTERS,
          narration: `In the Advanced AI Studio, use the What-If Savings Simulator to combine rate-card locks, tail consolidation, and dynamic discounting to model annualized savings up to 31 crore rupees.`,
          highlightMetrics: [
            { label: 'Rate Card Locks', value: '₹10.5–13.0 Cr', tone: 'good' },
            { label: 'Tail Consolidation', value: '₹7.0–9.5 Cr', tone: 'good' },
            { label: 'Target OTIF', value: '≥ 85.0%', tone: 'good' },
          ],
          durationSec: 8,
        },
      ],
    };
  }

  // MSME / Finance / AP / Retention story
  if (ql.includes('msme') || ql.includes('retention') || ql.includes('payable') || ql.includes('invoice') || ql.includes('ageing') || ql.includes('discrepancy') || ql.includes('dpo')) {
    const f2026: GlobalFilters = { ...detected, year: '2026' };
    const snap26 = computeFilteredSnapshot(f2026);
    const di = DATA.discrepancyImpact;

    return {
      question: q,
      title: 'Accounts Payable, MSME Compliance & Retention',
      scenes: [
        {
          id: 'fin-1',
          title: '1. AP Ageing & Retention Ledger',
          subtitle: 'Opening AP Cash Flow & MSME View',
          tab: 'finance',
          filters: ALL_FILTERS,
          narration: `Total invoiced volume is ${DATA.controlTotals.invoicedCr} crore rupees, with ${DATA.controlTotals.outstandingCr} crore rupees in open payables and ${DATA.controlTotals.retentionCr} crore rupees held in 5 percent DLP retention.`,
          highlightMetrics: [
            { label: 'Open Payables', value: formatCr(DATA.controlTotals.outstandingCr), tone: 'warn' },
            { label: 'Retention Held', value: formatCr(DATA.controlTotals.retentionCr) },
            { label: 'MSME Overdue', value: formatCr(di.msmeOverdueCr), tone: 'bad' },
          ],
          durationSec: 9,
        },
        {
          id: 'fin-2',
          title: '2. 3-Way Match Discrepancy Delay',
          subtitle: 'Filtering Executive KPIs → Year: 2026',
          tab: 'overview',
          filters: f2026,
          narration: `7.0 percent of invoices suffer 3-way match discrepancies, extending payment cycles from ${di.avgDaysWithoutDiscrepancy} days to ${di.avgDaysWithDiscrepancy} days. In 2026 alone, open payables stand at ${snap26.outstandingCr} crore rupees.`,
          highlightMetrics: [
            { label: 'Clean Invoice Pay', value: `${di.avgDaysWithoutDiscrepancy} Days`, tone: 'good' },
            { label: 'Disputed Pay Cycle', value: `${di.avgDaysWithDiscrepancy} Days`, tone: 'bad' },
            { label: '2026 Open AP', value: formatCr(snap26.outstandingCr) },
          ],
          durationSec: 9,
        },
        {
          id: 'fin-3',
          title: '3. FR-04 & FR-05 Automation Blueprint',
          subtitle: 'Opening BRD Governance Matrix • Resetting Filters',
          tab: 'brd',
          filters: ALL_FILTERS,
          narration: `Implementing BRD FR-04 automated 3-way matching and FR-05 weekly MSME settlement runs targets 100 percent statutory compliance within 45 days and unlocks 2.5 to 5 crore rupees in working capital.`,
          highlightMetrics: [
            { label: 'MSME Target', value: '100% ≤ 45d', tone: 'good' },
            { label: 'Working Capital Gain', value: '₹2.5–5.0 Cr', tone: 'good' },
            { label: 'Target Discrepancy', value: '≤ 1.5%', tone: 'good' },
          ],
          durationSec: 8,
        },
      ],
    };
  }

  // Regional comparison story
  if (ql.includes('region') || /\b(north|south|east|west)\b/.test(ql)) {
    const bySpend = [...DATA.regions].sort((a, b) => b.spendCr - a.spendCr);
    const worstOtif = [...DATA.regions].sort((a, b) => a.otifPct - b.otifPct)[0];
    const topReg = bySpend[0];
    return {
      question: q,
      title: 'Regional Spend, PPV & Delivery Walkthrough',
      scenes: [
        {
          id: 'reg-1',
          title: '1. All-Regions Portfolio Overview',
          subtitle: 'Opening Risk & Regional Portfolio • Baseline',
          tab: 'risk',
          filters: ALL_FILTERS,
          narration: baseAns.speechText,
          highlightMetrics: [
            { label: `${topReg.region} Spend`, value: formatCr(topReg.spendCr) },
            { label: `${worstOtif.region} OTIF`, value: `${worstOtif.otifPct}%`, tone: 'warn' },
            { label: 'Total Sites', value: '60 Projects' },
          ],
          durationSec: 10,
        },
        {
          id: 'reg-2',
          title: `2. Filtering Top Spend: ${topReg.region} Region`,
          subtitle: `Modifying Region Filter → ${topReg.region}`,
          tab: 'overview',
          filters: { ...DEFAULT_FILTERS, region: topReg.region },
          narration: `${topReg.region} region generates ${topReg.spendCr} crore rupees across ${topReg.poCount} purchase orders with ${topReg.ppvCr} crore rupees in price variance and ${topReg.otifPct} percent OTIF.`,
          highlightMetrics: [
            { label: `${topReg.region} Spend`, value: formatCr(topReg.spendCr) },
            { label: 'Slice PPV', value: formatCr(topReg.ppvCr, true), tone: 'bad' },
            { label: 'Open AP', value: formatCr(topReg.outstandingCr) },
          ],
          durationSec: 9,
        },
        {
          id: 'reg-3',
          title: `3. Bottleneck Focus: ${worstOtif.region} Region`,
          subtitle: `Modifying Region Filter → ${worstOtif.region}`,
          tab: 'spend',
          filters: { ...DEFAULT_FILTERS, region: worstOtif.region },
          narration: `Switching to ${worstOtif.region} region shows the lowest OTIF at ${worstOtif.otifPct} percent and monsoon delay of ${worstOtif.monsoonAvgDelay} days across ${worstOtif.poCount} orders.`,
          highlightMetrics: [
            { label: `${worstOtif.region} OTIF`, value: `${worstOtif.otifPct}%`, tone: 'bad' },
            { label: 'Monsoon Delay', value: `${worstOtif.monsoonAvgDelay} Days`, tone: 'bad' },
            { label: 'Slice Spend', value: formatCr(worstOtif.spendCr) },
          ],
          durationSec: 9,
        },
      ],
    };
  }

  // Risk / Blacklisted / Audits / Quality / Defects story
  if (ql.includes('blacklist') || ql.includes('risk') || ql.includes('audit') || ql.includes('safety') || ql.includes('defect') || ql.includes('reject') || ql.includes('quality') || ql.includes('fr-08') || ql.includes('worst')) {
    return {
      question: q,
      title: 'Vendor Risk, EHS Audits & Quality Governance',
      scenes: [
        {
          id: 'rsk-1',
          title: '1. Watchlist & Quality Scorecard',
          subtitle: 'Opening Vendor Scorecard & Defect Analysis',
          tab: 'vendors',
          filters: ALL_FILTERS,
          narration: baseAns.speechText,
          highlightMetrics: (baseAns.metrics || []).slice(0, 3),
          durationSec: 11,
        },
        {
          id: 'rsk-2',
          title: '2. Site Audits & EHS Incidents',
          subtitle: 'Opening Projects, Monsoon & EHS Governance',
          tab: 'risk',
          filters: ALL_FILTERS,
          narration: `Across ${DATA.controlTotals.auditCount} site audits, ${DATA.discrepancyImpact.totalIncidents} safety incidents occurred. Enforcing FR-08 auto-holds vendors below 65 audit score or with repeated safety incidents.`,
          highlightMetrics: [
            { label: 'Site Audits', value: `${DATA.controlTotals.auditCount}` },
            { label: 'Avg Audit Score', value: `${DATA.discrepancyImpact.avgOverallAuditScore}/100` },
            { label: 'Safety Incidents', value: `${DATA.discrepancyImpact.totalIncidents}`, tone: 'bad' },
          ],
          durationSec: 9,
        },
        {
          id: 'rsk-3',
          title: '3. Tier-4 Ad-hoc Risk Isolation',
          subtitle: 'Modifying Tier Filter → Tier-4 Ad-hoc',
          tab: 'overview',
          filters: { ...DEFAULT_FILTERS, tier: 'Tier-4 Ad-hoc' },
          narration: `Filtering the dashboard to Tier-4 Ad-hoc vendors isolates the highest rejection and lowest OTIF segment, reinforcing why shifting volume to Tier-1 Strategic suppliers protects site safety and quality.`,
          highlightMetrics: [
            { label: 'Tier-4 OTIF', value: `${DATA.tiers[3]?.otifPct}%`, tone: 'bad' },
            { label: 'Tier-1 OTIF', value: `${DATA.tiers[0]?.otifPct}%`, tone: 'good' },
            { label: 'QA Gate Impact', value: '₹2.5–3.5 Cr', tone: 'good' },
          ],
          durationSec: 9,
        },
      ],
    };
  }

  // Quarterly walkthrough story
  if (ql.includes('quarter') || /\bq[1-4]\b/.test(ql)) {
    const q1 = computeFilteredSnapshot({ ...DEFAULT_FILTERS, quarter: 'Q1' });
    const q3 = computeFilteredSnapshot({ ...DEFAULT_FILTERS, quarter: 'Q3' });
    const q4 = computeFilteredSnapshot({ ...DEFAULT_FILTERS, quarter: 'Q4' });
    return {
      question: q,
      title: 'Quarterly Seasonality & Monsoon Walkthrough (Q1 → Q4)',
      scenes: [
        {
          id: 'qtr-1',
          title: '1. Q1 Peak Construction Window (Jan–Mar)',
          subtitle: 'Modifying Quarter Filter → Q1 (Jan–Mar)',
          tab: 'overview',
          filters: { ...DEFAULT_FILTERS, quarter: 'Q1' },
          narration: `In Q1, January to March, procurement spend totals ${q1.poSpendCr} crore rupees across ${q1.poCount} orders with ${q1.otifPct} percent OTIF.`,
          highlightMetrics: [
            { label: 'Q1 Spend', value: formatCr(q1.poSpendCr) },
            { label: 'Q1 OTIF', value: `${q1.otifPct}%` },
            { label: 'Q1 PPV', value: formatCr(q1.ppvCr, true) },
          ],
          durationSec: 9,
        },
        {
          id: 'qtr-2',
          title: '2. Q3 Monsoon Disruption (Jul–Sep)',
          subtitle: 'Modifying Quarter Filter → Q3 (Jul–Sep)',
          tab: 'risk',
          filters: { ...DEFAULT_FILTERS, quarter: 'Q3' },
          narration: `Stepping into Q3 monsoon quarter slows execution to ${q3.poSpendCr} crore rupees while OTIF drops to ${q3.otifPct} percent and avg delay climbs to ${q3.avgDelayDays} days.`,
          highlightMetrics: [
            { label: 'Q3 Spend', value: formatCr(q3.poSpendCr) },
            { label: 'Q3 OTIF', value: `${q3.otifPct}%`, tone: 'bad' },
            { label: 'Q3 Delay', value: `${q3.avgDelayDays} Days`, tone: 'bad' },
          ],
          durationSec: 9,
        },
        {
          id: 'qtr-3',
          title: '3. Q4 Post-Monsoon Surge (Oct–Dec)',
          subtitle: 'Modifying Quarter Filter → Q4 (Oct–Dec)',
          tab: 'spend',
          filters: { ...DEFAULT_FILTERS, quarter: 'Q4' },
          narration: `In Q4 recovery, spend rebounds to ${q4.poSpendCr} crore rupees with ${q4.otifPct} percent OTIF, making Q4 ideal for forward rate-card locking.`,
          highlightMetrics: [
            { label: 'Q4 Spend', value: formatCr(q4.poSpendCr) },
            { label: 'Q4 OTIF', value: `${q4.otifPct}%`, tone: 'good' },
            { label: 'Q4 PPV', value: formatCr(q4.ppvCr, true) },
          ],
          durationSec: 9,
        },
      ],
    };
  }

  // Year-by-year or general executive story
  const s24 = computeFilteredSnapshot({ ...detected, year: '2024' });
  const s25 = computeFilteredSnapshot({ ...detected, year: '2025' });
  const s26 = computeFilteredSnapshot({ ...detected, year: '2026' });
  const customFilter: GlobalFilters = detected;
  const customSnap = computeFilteredSnapshot(customFilter);

  return {
    question: q,
    title: 'Interactive Data Briefing & Filter Walkthrough',
    scenes: [
      {
        id: 'gen-1',
        title: '1. Answer Overview & Active Slice',
        subtitle: `Executive Command • ${detected.year === 'ALL' ? '2024–2026' : detected.year} • ${detected.region === 'ALL' ? 'All Regions' : detected.region}`,
        tab: baseAns.suggestedTab?.tab || 'overview',
        filters: customFilter,
        narration: baseAns.speechText,
        highlightMetrics: (baseAns.metrics || [
          { label: 'Slice Spend', value: formatCr(customSnap.poSpendCr) },
          { label: 'Slice PPV', value: formatCr(customSnap.ppvCr, true) },
          { label: 'Slice OTIF', value: `${customSnap.otifPct}%` },
        ]).slice(0, 4),
        durationSec: 11,
      },
      {
        id: 'gen-2',
        title: '2. Stepping Through Year 2024 → 2025',
        subtitle: 'Modifying Year Filter → 2025 Performance Slice',
        tab: 'overview',
        filters: { ...detected, year: '2025' },
        narration: `Comparing yearly performance: 2024 recorded ${s24.poSpendCr} crore rupees at ${s24.otifPct} percent OTIF, while 2025 reached ${s25.poSpendCr} crore rupees with ${s25.ppvCr} crore rupees in price variance.`,
        highlightMetrics: [
          { label: '2024 Spend', value: formatCr(s24.poSpendCr) },
          { label: '2025 Spend', value: formatCr(s25.poSpendCr) },
          { label: '2025 OTIF', value: `${s25.otifPct}%` },
        ],
        durationSec: 9,
      },
      {
        id: 'gen-3',
        title: '3. Latest 2026 Trajectory & Vendor Health',
        subtitle: 'Modifying Year Filter → 2026 • Opening Vendor Scorecard',
        tab: 'vendors',
        filters: { ...detected, year: '2026' },
        narration: `In 2026, procurement spend is ${s26.poSpendCr} crore rupees with ${s26.otifPct} percent OTIF. Switching to the Vendor Scorecard lets you inspect all 250 suppliers and enforce FR-08 risk alerts.`,
        highlightMetrics: [
          { label: '2026 Spend', value: formatCr(s26.poSpendCr) },
          { label: '2026 PPV', value: formatCr(s26.ppvCr, true) },
          { label: '2026 OTIF', value: `${s26.otifPct}%` },
        ],
        durationSec: 9,
      },
      {
        id: 'gen-4',
        title: '4. Predictive Optimization Next Steps',
        subtitle: 'Opening Advanced AI Studio • Resetting Filters',
        tab: 'analytics',
        filters: ALL_FILTERS,
        narration: `Here in the Advanced AI Studio, you can forecast 2027 commodity prices, predict delivery delays before releasing purchase orders, and simulate up to 31 crore rupees in annual cost savings.`,
        highlightMetrics: [
          { label: 'Annual Savings', value: '₹22.5–31.0 Cr', tone: 'good' },
          { label: 'Target OTIF', value: '≥ 85.0%', tone: 'good' },
          { label: 'Records Live', value: '77,102' },
        ],
        durationSec: 8,
      },
    ],
  };
}
