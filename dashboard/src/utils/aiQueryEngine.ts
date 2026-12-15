import { DATA, formatCr } from '../data/dataService';
import type { NavTab } from '../types/analytics';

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
    .replace(/\*\*/g, '')
    .replace(/`/g, '');
}

export function answerDataQuestion(rawQuery: string): AssistantAnswer {
  const q = rawQuery.trim();
  const ql = q.toLowerCase();
  const ct = DATA.controlTotals;

  // 1. Specific Vendor ID lookup
  const vIdMatch = q.match(/\bVND-\d{4}\b/i);
  if (vIdMatch) {
    const v = DATA.vendors.find((x) => x.id.toLowerCase() === vIdMatch[0].toLowerCase());
    if (v) {
      const verdict =
        v.compositeScore >= 85
          ? 'This supplier qualifies as a Preferred Partner suitable for multi-project frame agreements.'
          : v.compositeScore >= 70
            ? 'This supplier is Standard Active, though tightening OTIF and rate-card adherence can lift them to Preferred status.'
            : v.compositeScore >= 55
              ? 'This supplier sits on the Conditional Watchlist and requires a mandatory Corrective Action Plan.'
              : 'This supplier falls below 55 points and triggers an Auto-Hold & Blacklist Review under BRD Section 3.1.';
      return {
        text: `**${v.name} (${v.id}) — Detailed Explanation:**\n• **Profile:** ${v.tier} supplier in **${v.category}** based in **${v.city}, ${v.state}** (${v.region} region). Status: **${v.status}**, Risk: **${v.riskRating}**, MSME: **${v.msme ? 'Yes' : 'No'}**, ISO 9001: **${v.iso9001 ? 'Yes' : 'No'}**.\n• **Performance Breakdown:** Generated **${formatCr(v.spendCr)}** across **${v.poCount}** POs with **${v.otifPct}% OTIF**, **${v.avgQuality}/100** quality, **${v.avgAuditScore}/100** site audit score, and **${formatCr(v.ppvCr, true)}** PPV.\n• **Why It Matters:** ${verdict}`,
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
  }

  // Fuzzy Vendor name match
  if (!ql.includes('project') && !ql.includes('prj-')) {
    const matchedVendor = DATA.vendors.find((v) => {
      const words = v.name
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 4 && !['constructions', 'engineering', 'logistics', 'industries', 'materials', 'enterprises', 'infra', 'solutions', 'trading', 'suppliers', 'works'].includes(w));
      return words.some((w) => ql.includes(w));
    });
    if (matchedVendor && (ql.includes('vendor') || ql.includes('tell') || ql.includes('about') || ql.includes('score') || ql.includes('how is') || ql.includes('spend'))) {
      const v = matchedVendor;
      return {
        text: `**${v.name} (${v.id}) — Vendor Explanation:**\n• **Segment:** ${v.tier} in **${v.category}** (${v.region}).\n• **Financial & Delivery Impact:** Total spend is **${formatCr(v.spendCr)}** (${v.poCount} POs) with **${formatCr(v.ppvCr, true)}** PPV and **${v.otifPct}% OTIF**.\n• **Governance Verdict:** Composite Score is **${v.compositeScore}/100** (**${v.governanceBand}**), with **${formatCr(v.outstandingCr)}** open payables.`,
        speechText: `${v.name} is a ${v.tier} supplier in ${v.category}. Total spend is ${v.spendCr} crore rupees, purchase price variance is ${v.ppvCr} crore rupees, on-time in-full is ${v.otifPct} percent, and composite score is ${v.compositeScore} out of 100 in ${v.governanceBand}.`,
        metrics: [
          { label: 'Spend', value: formatCr(v.spendCr) },
          { label: 'OTIF %', value: `${v.otifPct}%` },
          { label: 'Composite', value: `${v.compositeScore}/100` },
          { label: 'Outstanding AP', value: formatCr(v.outstandingCr) },
        ],
        suggestedTab: { tab: 'vendors', label: 'Inspect Vendor in Scorecard' },
      };
    }
  }

  // 2. Specific Project ID lookup
  const pIdMatch = q.match(/\bPRJ-\d{3}\b/i);
  if (pIdMatch) {
    const p = DATA.projects.find((x) => x.id.toLowerCase() === pIdMatch[0].toLowerCase());
    if (p) {
      return {
        text: `**${p.name} — Project Analysis & Explanation:**\n• **Site Details:** ${p.type} project in **${p.city}, ${p.state}** (${p.region}), led by **${p.manager}**. Current status: **${p.status}**.\n• **Budget Burn:** Spent **${formatCr(p.spendCr)}** against a **${formatCr(p.budgetCr)}** contract budget (**${p.budgetBurnPct}%** burn ratio, vs ≤95% BRD target).\n• **Execution Risk:** OTIF is **${p.otifPct}%**, PPV is **${formatCr(p.ppvCr, true)}**, average audit score is **${p.avgAuditScore}/100**, and **${formatCr(p.retentionCr)}** is held in 5% retention.`,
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
  }

  // 3. Specific Item ID lookup
  const iIdMatch = q.match(/\bITM-\d{4}\b/i);
  if (iIdMatch) {
    const m = DATA.materials.find((x) => x.id.toLowerCase() === iIdMatch[0].toLowerCase());
    if (m) {
      return {
        text: `**${m.name} (${m.id}) — Commodity Explanation:**\n• **Category & Tax:** ${m.category} (${m.uom}, ${m.gstPct}% GST, ${m.stdLeadTime}d standard lead time).\n• **Price Inflation:** Unit price moved from **₹${m.avg2024.toLocaleString('en-IN')}** (2024) to **₹${m.avg2026.toLocaleString('en-IN')}** (2026) — a **${m.inflation24to26Pct}%** shift. 2027E forecast is **₹${m.forecast2027.toLocaleString('en-IN')}**.\n• **Action:** Lock quarterly rate cards ahead of seasonal construction peaks to eliminate PPV (**${formatCr(m.ppvCr, true)}**).`,
        speechText: `${m.name} in ${m.category} has total spend of ${m.spendCr} crore rupees across ${m.poCount} purchase orders. Unit prices changed by ${m.inflation24to26Pct} percent from 2024 to 2026, and the 2027 forecast price is ${Math.round(m.forecast2027)} rupees per ${m.uom}. Locking quarterly rate cards helps avoid spot price variance.`,
        metrics: [
          { label: 'Spend', value: formatCr(m.spendCr) },
          { label: 'PPV', value: formatCr(m.ppvCr, true) },
          { label: '2024→26 Inflation', value: `${m.inflation24to26Pct}%` },
          { label: '2027E Price', value: `₹${m.forecast2027.toLocaleString('en-IN')}` },
        ],
        suggestedTab: { tab: 'analytics', label: 'Open Inflation Forecaster' },
      };
    }
  }

  // 4. Monsoon / Weather / Delay
  if (ql.includes('monsoon') || ql.includes('rain') || ql.includes('delay') || ql.includes('weather')) {
    const mc = DATA.monsoonComparison;
    const diffProb = (mc.monsoon.delayProbPct - mc.nonMonsoon.delayProbPct).toFixed(1);
    const topDelayedCats = [...DATA.categories]
      .sort((a, b) => b.monsoonAvgDelay - a.monsoonAvgDelay)
      .slice(0, 4);
    return {
      text: `**Why Monsoon Drives Delivery Delays (Jun–Sep Explanation):**\n• **Quantitative Impact:** During June–September, late-delivery probability jumps from **${mc.nonMonsoon.delayProbPct}%** to **${mc.monsoon.delayProbPct}%** (**+${diffProb} pp**), average delay rises from **${mc.nonMonsoon.avgDelayDays} days** to **${mc.monsoon.avgDelayDays} days**, and OTIF falls to **${mc.monsoon.otifPct}%**.\n• **Root Cause:** Heavy rainfall disrupts quarry extraction, highway transit, and batching plant dispatches for bulk categories (**${topDelayedCats[0].category}** averages **${topDelayedCats[0].monsoonAvgDelay}d** delay).\n• **Recommended Fix (BRD FR-07):** Pre-stock non-perishable aggregates, TMT steel, and MEP conduits in May, dual-source nearby RMC batching plants, and add **+3 to +5 buffer days** to lead times in Jun–Sep (cutting monsoon delays by **35%–45%**).`,
      speechText: `Here is why monsoon impacts our construction supply chain. Between June and September, delivery delay probability rises from ${mc.nonMonsoon.delayProbPct} percent to ${mc.monsoon.delayProbPct} percent, an increase of ${diffProb} percentage points. Average delay stretches from ${mc.nonMonsoon.avgDelayDays} days to ${mc.monsoon.avgDelayDays} days, and on-time in-full drops to ${mc.monsoon.otifPct} percent. The hardest-hit category is ${topDelayedCats[0].category} at ${topDelayedCats[0].monsoonAvgDelay} days. Under BRD requirement F R 07, pre-stocking aggregates and steel in May and adding 3 to 5 monsoon buffer days cuts delays by 35 to 45 percent.`,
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

  // 5. MSME / Accounts Payable / Ageing / Retention / Discrepancy / DPO
  if (ql.includes('msme') || ql.includes('retention') || ql.includes('ageing') || ql.includes('aging') || ql.includes('overdue') || ql.includes('payable') || ql.includes('invoice') || ql.includes('discrepancy') || ql.includes('dpo')) {
    const di = DATA.discrepancyImpact;
    const msmeKpi = DATA.kpis.find((k) => k.id === 12)!;
    const discKpi = DATA.kpis.find((k) => k.id === 11)!;
    const dpoKpi = DATA.kpis.find((k) => k.id === 9)!;
    const extraDays = (di.avgDaysWithDiscrepancy - di.avgDaysWithoutDiscrepancy).toFixed(1);
    return {
      text: `**Accounts Payable, MSME & Retention Explanation:**\n• **Cash Position:** Out of **${formatCr(ct.invoicedCr)}** invoiced, **${formatCr(ct.outstandingCr)}** remains unpaid, and **${formatCr(ct.retentionCr)}** is locked in 5% DLP retention.\n• **Why MSME Compliance Is At Risk:** Only **${msmeKpi.display}** of MSME invoices are settled within the statutory 45-day limit, leaving **${di.msmeOverdueCount.toLocaleString('en-IN')} overdue MSME invoices (${formatCr(di.msmeOverdueCr)})** exposed to penal interest.\n• **Discrepancy Bottleneck:** **${discKpi.display}** of invoices have PO/GRN/GST mismatches, stretching payment turnaround from **${di.avgDaysWithoutDiscrepancy}d** to **${di.avgDaysWithDiscrepancy}d** (**+${extraDays} days** delay).\n• **Recommended Fix (FR-04 & FR-05):** Automate 3-way match at GRN posting and run a dedicated weekly MSME fast-track payment batch (≤30 days) to unlock **₹2.5–₹5.0 Cr** in working capital.`,
      speechText: `Let me explain our accounts payable and M S M E position. Total invoiced volume is ${ct.invoicedCr} crore rupees, with ${ct.outstandingCr} crore rupees in open payables and ${ct.retentionCr} crore rupees held in retention. Currently, only ${msmeKpi.value} percent of M S M E invoices are paid within 45 days, leaving ${di.msmeOverdueCount} overdue M S M E invoices worth ${di.msmeOverdueCr} crore rupees. A major root cause is our ${discKpi.value} percent invoice discrepancy rate, which adds ${extraDays} extra days to payment turnaround. Automating 3-way matching and running weekly M S M E payment batches resolves statutory exposure and frees up 2.5 to 5 crore rupees.`,
      metrics: [
        { label: 'Open Payables', value: formatCr(ct.outstandingCr), tone: 'warn' },
        { label: 'Retention Held', value: formatCr(ct.retentionCr) },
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

  // 6. PPV / Price Variance / Leakage / Emergency / Maverick
  if (ql.includes('ppv') || ql.includes('variance') || ql.includes('leakage') || ql.includes('emergency') || ql.includes('maverick') || ql.includes('saving')) {
    const ppvKpi = DATA.kpis.find((k) => k.id === 1)!;
    const emergKpi = DATA.kpis.find((k) => k.id === 3)!;
    const topPpvCats = [...DATA.categories].sort((a, b) => b.ppvCr - a.ppvCr).slice(0, 4);
    const topPpvVendors = [...DATA.vendors].sort((a, b) => b.ppvCr - a.ppvCr).slice(0, 4);
    return {
      text: `**Why Spend Leakage (PPV) Occurs & How to Capture ₹22.5–31.0 Cr Savings:**\n• **Diagnosis:** Net Purchase Price Variance is **${ppvKpi.display}** (vs ≤+₹3.50 Cr target). The primary driver is **${emergKpi.display}** maverick/emergency orders carrying **5%–14% urgency premiums** over contracted BOQ rate cards.\n• **Highest Leakage Category:** **${topPpvCats[0].category}** alone accounts for **${formatCr(topPpvCats[0].ppvCr, true)}** PPV.\n• **Recommended Fix (FR-01 & FR-02):** Enforce a +2% PO price-tolerance lock, require 14-day rolling site requisitions, and consolidate Tier-3/4 tail spend into Tier-1/2 annual rate agreements to save **₹22.5 Cr – ₹31.0 Cr annually**.`,
      speechText: `Our net purchase price variance leakage is plus ${ppvKpi.value} crore rupees against a target of 3.50 crore rupees. This happens because ${emergKpi.value} percent of purchase orders are unplanned emergency orders paying 5 to 14 percent spot-rate premiums, led by ${topPpvCats[0].category}. Locking quarterly rate cards for steel and cement, enforcing a 2 percent tolerance block under F R 01, and consolidating Tier 3 and 4 tail spend unlocks 22.5 to 31 crore rupees in annual savings.`,
      metrics: [
        { label: 'Net PPV Leakage', value: ppvKpi.display, tone: 'bad' },
        { label: 'Emergency POs', value: emergKpi.display, tone: 'bad' },
        { label: 'Top PPV Category', value: `${topPpvCats[0].category.split(' ')[0]} (${formatCr(topPpvCats[0].ppvCr, true)})` },
        { label: 'Annual Savings Potential', value: '₹22.5–31.0 Cr', tone: 'good' },
      ],
      table: {
        headers: ['Top PPV Vendor', 'Tier', 'Spend', 'PPV Leakage'],
        rows: topPpvVendors.map((v) => [v.name, v.tier.split(' ')[0], formatCr(v.spendCr), formatCr(v.ppvCr, true)]),
      },
      suggestedTab: { tab: 'spend', label: 'Open Spend & PPV Intelligence' },
    };
  }

  // 7. Blacklisted / High Risk / FR-08 / Safety / Audit / Defect / Rejection
  if (ql.includes('blacklist') || ql.includes('risk') || ql.includes('audit') || ql.includes('safety') || ql.includes('incident') || ql.includes('reject') || ql.includes('defect') || ql.includes('fr-08') || ql.includes('worst')) {
    const flagged = DATA.vendors.filter((v) => v.fr08Alert || v.status === 'Blacklisted' || v.compositeScore < 58);
    const blacklisted = DATA.vendors.filter((v) => v.status === 'Blacklisted');
    const onHold = DATA.vendors.filter((v) => v.status === 'On Hold');
    const topWorst = [...DATA.vendors].sort((a, b) => a.compositeScore - b.compositeScore).slice(0, 5);
    return {
      text: `**Vendor Risk, EHS Compliance & Rejection Explanation:**\n• **Risk Exposure:** **${blacklisted.length}** vendors are Blacklisted, **${onHold.length}** are On Hold, and **${flagged.length}** trigger **BRD FR-08** suspension alerts (Blacklisted, Avg Audit < 65, or high safety incidents).\n• **Quality & Safety Link:** Across **${ct.auditCount.toLocaleString('en-IN')}** site audits, **${DATA.discrepancyImpact.totalIncidents}** safety incidents occurred (Avg Audit Score: **${DATA.discrepancyImpact.avgOverallAuditScore}/100**). Top material defect is **${DATA.defectReasons[0].reason}** (**${DATA.defectReasons[0].rejectedQty.toLocaleString('en-IN')}** rejected units).\n• **Recommended Fix (FR-08 & QA Gate):** Auto-suspend new POs to FR-08 flagged vendors and mandate digital Mill Test Certificates before GRN entry to avoid **₹2.5–₹3.5 Cr** in rework.`,
      speechText: `Across 250 suppliers, ${blacklisted.length} are blacklisted, ${onHold.length} are on hold, and ${flagged.length} trigger F R 08 safety or audit risk alerts. Site audits recorded ${DATA.discrepancyImpact.totalIncidents} safety incidents, and the top defect cause is ${DATA.defectReasons[0].reason}. The lowest scoring supplier is ${topWorst[0].name} at ${topWorst[0].compositeScore} out of 100. Enforcing automatic purchase order holds and digital Mill Test Certificate gates avoids up to 3.5 crore rupees in rework.`,
      metrics: [
        { label: 'Blacklisted', value: `${blacklisted.length}`, tone: 'bad' },
        { label: 'On Hold', value: `${onHold.length}`, tone: 'warn' },
        { label: 'FR-08 Alerts', value: `${flagged.length}`, tone: 'bad' },
        { label: 'Safety Incidents', value: `${DATA.discrepancyImpact.totalIncidents}`, tone: 'bad' },
      ],
      table: {
        headers: ['Lowest-Scoring Vendors', 'Status', 'Score', 'Spend'],
        rows: topWorst.map((v) => [v.name, v.status, `${v.compositeScore}/100`, formatCr(v.spendCr)]),
      },
      suggestedTab: { tab: 'vendors', label: 'View Vendor Watchlist' },
    };
  }

  // 8. Top vendors / Best vendors / Pareto / Tier
  if (ql.includes('top vendor') || ql.includes('best vendor') || ql.includes('pareto') || ql.includes('tier') || ql.includes('concentration')) {
    const topBySpend = DATA.vendors.slice(0, 5);
    const topByScore = [...DATA.vendors].sort((a, b) => b.compositeScore - a.compositeScore).slice(0, 5);
    const wantBest = ql.includes('best') || ql.includes('score') || ql.includes('perform');
    const list = wantBest ? topByScore : topBySpend;
    return {
      text: `**${wantBest ? 'Top Performing Vendors' : 'Pareto 80/20 Concentration'} Explanation:**\n• **Concentration:** The top 20% of vendors (**${ct.top20VendorCount} of ${ct.vendorCount}**) drive **${ct.top20SpendSharePct}%** of total procurement spend.\n• **Tier Performance Gap:** Tier-1 Strategic vendors achieve **${DATA.tiers[0]?.otifPct}% OTIF** vs Tier-4 Ad-hoc at **${DATA.tiers[3]?.otifPct}% OTIF** — proving why shifting fragmented tail spend to top Tier-1/2 suppliers improves both reliability and pricing (2.5%–4% volume rebates).`,
      speechText: `The top 20 percent of vendors, ${ct.top20VendorCount} suppliers, account for ${ct.top20SpendSharePct} percent of total spend. Tier 1 Strategic suppliers deliver ${DATA.tiers[0]?.otifPct} percent on-time in-full compared to only ${DATA.tiers[3]?.otifPct} percent for Tier 4 ad-hoc vendors. Shifting tail spend toward top performers like ${list[0].name} unlocks 7 to 9.5 crore rupees in volume rebates.`,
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

  // 9. Yearly trends / 2024 vs 2025 vs 2026 / Inflation / Forecast
  if (ql.includes('2024') || ql.includes('2025') || ql.includes('2026') || ql.includes('2027') || ql.includes('trend') || ql.includes('inflation') || ql.includes('year')) {
    const byYear = ['2024', '2025', '2026'].map((y) => {
      const ms = DATA.monthlySeries.filter((m) => m.year === y);
      const spend = ms.reduce((s, m) => s + m.spendCr, 0);
      const ppv = ms.reduce((s, m) => s + m.ppvCr, 0);
      const otif = ms.reduce((s, m) => s + m.otifPct, 0) / ms.length;
      return { year: y, spend: Math.round(spend * 100) / 100, ppv: Math.round(ppv * 100) / 100, otif: Math.round(otif * 10) / 10 };
    });
    const topInf = [...DATA.materials].sort((a, b) => b.inflation24to26Pct - a.inflation24to26Pct).slice(0, 4);
    return {
      text: `**3-Year Spend & Commodity Inflation Explanation (2024–2026):**\n• **Yearly Trajectory:** Spend progressed from **${formatCr(byYear[0].spend)}** (2024) → **${formatCr(byYear[1].spend)}** (2025) → **${formatCr(byYear[2].spend)}** (2026), while PPV leakage persisted across all three years.\n• **Commodity Price Pressure:** Highest 2024→2026 inflation occurred in **${topInf[0].name}** (**+${topInf[0].inflation24to26Pct}%**).\n• **Action:** Use the 2027E Hedge Forecaster in Advanced AI Studio to time bulk forward contracts ahead of Q1/Q4 construction peaks.`,
      speechText: `Across 2024 to 2026, annual procurement spend moved from ${byYear[0].spend} crore in 2024 to ${byYear[1].spend} crore in 2025 and ${byYear[2].spend} crore in 2026. Commodity inflation was highest on ${topInf[0].name} at plus ${topInf[0].inflation24to26Pct} percent. Forward rate-card hedging before Q1 and Q4 construction peaks protects 2027 project margins.`,
      table: {
        headers: ['Year', 'PO Spend', 'Net PPV', 'Avg OTIF'],
        rows: byYear.map((y) => [y.year, formatCr(y.spend), formatCr(y.ppv, true), `${y.otif}%`]),
      },
      suggestedTab: { tab: 'analytics', label: 'Open Commodity Forecaster' },
    };
  }

  // 10. Category breakdown
  const matchedCat = DATA.categories.find((c) => {
    const words = c.category.toLowerCase().split(/[\s,&]+/).filter((w) => w.length > 3);
    return words.some((w) => ql.includes(w));
  });
  if (matchedCat) {
    return {
      text: `**Category Deep-Dive — ${matchedCat.category}:**\n• **Scale:** Represents **${formatCr(matchedCat.spendCr)}** (**${matchedCat.spendSharePct}%** of enterprise spend) across **${matchedCat.poCount.toLocaleString('en-IN')}** POs & **${matchedCat.vendorCount}** suppliers.\n• **Operational Health:** PPV is **${formatCr(matchedCat.ppvCr, true)}**, OTIF is **${matchedCat.otifPct}%**, emergency rate is **${matchedCat.emergPct}%**, and monsoon average delay reaches **${matchedCat.monsoonAvgDelay} days**.`,
      speechText: `${matchedCat.category} accounts for ${matchedCat.spendCr} crore rupees, or ${matchedCat.spendSharePct} percent of enterprise spend across ${matchedCat.poCount} purchase orders. On-time in-full is ${matchedCat.otifPct} percent, purchase price variance is ${matchedCat.ppvCr} crore rupees, and monsoon average delay is ${matchedCat.monsoonAvgDelay} days.`,
      metrics: [
        { label: 'Spend Share', value: `${matchedCat.spendSharePct}%` },
        { label: 'PPV', value: formatCr(matchedCat.ppvCr, true), tone: matchedCat.ppvCr > 0 ? 'bad' : 'good' },
        { label: 'OTIF %', value: `${matchedCat.otifPct}%` },
        { label: 'Monsoon Delay', value: `${matchedCat.monsoonAvgDelay}d` },
      ],
      suggestedTab: { tab: 'spend', label: 'Open Category Spend' },
    };
  }

  // 10b. Data dictionary / schema / tables
  if (ql.includes('schema') || ql.includes('dictionary') || ql.includes('table') || ql.includes('column') || ql.includes('data detail') || ql.includes('data description')) {
    return {
      text: `**6-Table Construction Procurement Star Schema (${ct.recordsTotal.toLocaleString('en-IN')} Rows | Jan 2024 – Dec 2026):**\n• **Dimensions:** \`dim_vendors.csv\` (${ct.vendorCount} vendors), \`dim_projects.csv\` (${ct.projectCount} sites), \`dim_materials_services.csv\` (${ct.itemCount} BOQ items).\n• **Facts:** \`fact_purchase_orders.csv\` (${ct.poCount.toLocaleString('en-IN')} POs), \`fact_invoices_payments.csv\` (${ct.invoiceCount.toLocaleString('en-IN')} bills), \`fact_vendor_site_audits.csv\` (${ct.auditCount.toLocaleString('en-IN')} audits).\n• Open the **Data Details** page to inspect every column, key relationship, and sample CSV value.`,
      speechText: `The dataset follows a 6-table star schema totaling ${ct.recordsTotal} rows from January 2024 to December 2026. It includes 3 dimension tables for 250 vendors, 60 projects, and 144 B O Q items, joined to 3 fact tables for purchase orders, invoices, and site safety audits.`,
      metrics: [
        { label: 'Total Rows', value: ct.recordsTotal.toLocaleString('en-IN') },
        { label: 'Tables', value: '3 Dim + 3 Fact' },
        { label: 'Time Window', value: '2024–2026' },
      ],
      suggestedTab: { tab: 'data', label: 'Open Data Details & Dictionary' },
    };
  }

  // 10c. BRD Brief / Document summary
  if (ql.includes('brd') || ql.includes('requirement') || ql.includes('brief') || ql.includes('roadmap') || ql.includes('lever')) {
    return {
      text: `**BRD-PROC-2026-01 Executive Brief (6 Sections | 2024–2026 Baseline):**\n• **Diagnostic Baseline:** **${formatCr(ct.poSpendCr)}** PO spend across **${ct.projectCount}** sites & **${ct.vendorCount}** vendors; **11.8%** emergency POs drive **${DATA.kpis[0].display}** PPV leakage and **${DATA.kpis[4].display}** OTIF.\n• **Controls (FR-01–08 & NFR-01–03):** Automated +2% rate-card locks, emergency gatekeeper, 0–100 Vendor Scorecard, 3-way match, MSME ≤45d tracker, monsoon buffers, and EHS suspension alerts.\n• **Value Opportunity:** 5 levers unlock **₹22.5 Cr – ₹31.0 Cr** annually across Horizons 1–3 (2027–2029).`,
      speechText: `Here is the executive brief of BRD PROC 2026 01. Across ${ct.poSpendCr} crore rupees in baseline spend, 11.8 percent emergency orders cause 15.90 crore rupees in price variance leakage and 63.5 percent on-time in-full delivery. Enforcing requirements F R 01 through F R 08 and executing the 5 cost-saving levers unlocks 22.5 to 31 crore rupees annually across 2027 to 2029.`,
      metrics: [
        { label: 'Annual Savings Target', value: '₹22.5–31.0 Cr', tone: 'good' },
        { label: 'Core KPIs', value: '16 KPIs (4 Pillars)' },
        { label: 'Controls', value: 'FR-01–08 / NFR-01–03' },
      ],
      suggestedTab: { tab: 'brd-brief', label: 'Open BRD Executive Brief' },
    };
  }

  // 11. Default Executive KPI & BRD Explanation
  return {
    text: `**Executive Procurement Explanation (${ct.recordsTotal.toLocaleString('en-IN')} Records | 2024–2026):**\n• **Portfolio Scale:** **${formatCr(ct.poSpendCr)}** PO spend across **${ct.poCount.toLocaleString('en-IN')}** POs, **${ct.projectCount}** projects, and **${ct.vendorCount}** vendors; **${formatCr(ct.invoicedCr)}** invoiced, **${formatCr(ct.outstandingCr)}** open payables, and **${formatCr(ct.retentionCr)}** retention held.\n• **Core Diagnostic:** Unplanned emergency orders (**${DATA.kpis[2].display}**) drive **${DATA.kpis[0].display}** in PPV leakage, while monsoon transit disruptions hold OTIF at **${DATA.kpis[4].display}** (vs ≥85% target).\n• **Opportunity:** Executing the 5 BRD levers unlocks **₹22.5 Cr – ₹31.0 Cr** in annual savings.`,
    speechText: `Across 77,102 construction procurement records covering 60 projects and 250 vendors, total purchase order spend is ${ct.poSpendCr} crore rupees, with ${ct.outstandingCr} crore rupees in open payables and ${ct.retentionCr} crore rupees held in retention. Unplanned emergency orders at ${DATA.kpis[2].value} percent are driving ${DATA.kpis[0].value} crore rupees in price variance leakage, while monsoon delays keep on-time in-full at ${DATA.kpis[4].value} percent. Applying the BRD rate-card locks, tail consolidation, and 3-way invoice automation unlocks 22.5 to 31 crore rupees annually.`,
    metrics: [
      { label: 'Total PO Spend', value: formatCr(ct.poSpendCr) },
      { label: 'Invoiced Value', value: formatCr(ct.invoicedCr) },
      { label: 'Open Payables', value: formatCr(ct.outstandingCr), tone: 'warn' },
      { label: 'Retention Held', value: formatCr(ct.retentionCr) },
      { label: 'Net PPV', value: DATA.kpis[0].display, tone: 'bad' },
      { label: 'Overall OTIF', value: DATA.kpis[4].display, tone: 'warn' },
    ],
    suggestedTab: { tab: 'overview', label: 'Go to Executive Command' },
  };
}

export function cleanTextForSpeech(text: string): string {
  return cleanSpeech(text);
}
