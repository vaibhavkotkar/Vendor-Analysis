import coreRaw from './coreData.json';
import type { AnalyticsDataset, GlobalFilters, KpiItem, QuarterFilter } from '../types/analytics';

interface DateDataset {
  dates: string[];
  dayPo: number[][];
  dayInv: number[][];
  dayAud: number[][];
}

export const DATA: AnalyticsDataset = {
  ...(coreRaw as unknown as Omit<
    AnalyticsDataset,
    'cubeRows' | 'monthlyCube' | 'ageingCube' | 'defectCube' | 'discCube' | 'auditCube' | 'approvalCube' | 'exceptions' | 'vendors' | 'projects' | 'materials'
  >),
  cubeRows: [],
  monthlyCube: [],
  ageingCube: [],
  defectCube: [],
  discCube: [],
  auditCube: [],
  approvalCube: [],
  exceptions: {
    highPpvPOs: [],
    emergencyPOs: [],
    invoiceExceptions: [],
    highRiskAudits: [],
  },
  vendors: [],
  projects: [],
  materials: [],
};

let detailLoaded = false;
let detailLoadPromise: Promise<void> | null = null;
let dateLoaded = false;
let dateLoadPromise: Promise<void> | null = null;
let DATE_STORE: DateDataset | null = null;
const listeners = new Set<() => void>();

export function isDetailDataReady(): boolean {
  return detailLoaded;
}

export function isDateDataReady(): boolean {
  return dateLoaded;
}

export function subscribeDetailReady(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

// Memoization caches cleared whenever detailData or dateData arrives
const snapCache = new Map<string, FilteredSnapshot>();
const monthlyCache = new Map<string, { ym: string; spendCr: number; emergSpendCr: number; otifPct: number }[]>();
const vendorCache = new Map<string, ReturnType<typeof computeFilteredVendors>>();
const paretoCache = new Map<string, ReturnType<typeof computeFilteredPareto>>();
const ageingCache = new Map<string, ReturnType<typeof computeFilteredAgeing>>();
const defectCache = new Map<string, ReturnType<typeof computeFilteredDefects>>();
const discCache = new Map<string, ReturnType<typeof computeFilteredDisc>>();
const auditCache = new Map<string, ReturnType<typeof computeFilteredAudits>>();
const approvalCache = new Map<string, ReturnType<typeof computeFilteredApprovals>>();

function clearCaches() {
  snapCache.clear();
  monthlyCache.clear();
  vendorCache.clear();
  paretoCache.clear();
  ageingCache.clear();
  defectCache.clear();
  discCache.clear();
  auditCache.clear();
  approvalCache.clear();
}

export function ensureDetailDataLoaded(): Promise<void> {
  if (detailLoaded) return Promise.resolve();
  if (!detailLoadPromise) {
    detailLoadPromise = import('./detailData.json').then((mod) => {
      const detail = mod.default as unknown as Pick<
        AnalyticsDataset,
        | 'dims'
        | 'cubeRows'
        | 'monthlyCube'
        | 'ageingCube'
        | 'defectCube'
        | 'discCube'
        | 'auditCube'
        | 'approvalCube'
        | 'exceptions'
        | 'vendors'
        | 'projects'
        | 'materials'
      >;
      DATA.dims = detail.dims;
      DATA.cubeRows = detail.cubeRows;
      DATA.monthlyCube = detail.monthlyCube;
      DATA.ageingCube = detail.ageingCube;
      DATA.defectCube = detail.defectCube;
      DATA.discCube = detail.discCube;
      DATA.auditCube = detail.auditCube;
      DATA.approvalCube = detail.approvalCube;
      DATA.exceptions = detail.exceptions;
      DATA.vendors = detail.vendors;
      DATA.projects = detail.projects;
      DATA.materials = detail.materials;
      detailLoaded = true;
      clearCaches();
      listeners.forEach((cb) => cb());
    });
  }
  return detailLoadPromise;
}

export function ensureDateDataLoaded(): Promise<void> {
  if (dateLoaded) return Promise.resolve();
  if (!dateLoadPromise) {
    dateLoadPromise = Promise.all([
      ensureDetailDataLoaded(),
      import('./dateData.json'),
    ]).then(([, mod]) => {
      DATE_STORE = mod.default as unknown as DateDataset;
      dateLoaded = true;
      clearCaches();
      listeners.forEach((cb) => cb());
    });
  }
  return dateLoadPromise;
}

export function formatCr(cr: number, showSign = false): string {
  const abs = Math.abs(cr);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (cr < 0) return `-₹${formatted} Cr`;
  return `${showSign && cr > 0 ? '+' : ''}₹${formatted} Cr`;
}

export function formatLakhsOrCr(inr: number): string {
  if (Math.abs(inr) >= 1e7) {
    return `₹${(inr / 1e7).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr`;
  }
  if (Math.abs(inr) >= 1e5) {
    return `₹${(inr / 1e5).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`;
  }
  return `₹${Math.round(inr).toLocaleString('en-IN')}`;
}

export function formatNum(n: number): string {
  return n.toLocaleString('en-IN');
}

export function monthToQuarter(mm: string): QuarterFilter {
  const m = Number(mm);
  if (m >= 1 && m <= 3) return 'Q1';
  if (m >= 4 && m <= 6) return 'Q2';
  if (m >= 7 && m <= 9) return 'Q3';
  if (m >= 10 && m <= 12) return 'Q4';
  return 'ALL';
}

export function hasDateRange(filters: GlobalFilters): boolean {
  return Boolean(filters.dateFrom || filters.dateTo);
}

export function hasActiveFilters(filters: GlobalFilters): boolean {
  return (
    filters.year !== 'ALL' ||
    filters.quarter !== 'ALL' ||
    filters.month !== 'ALL' ||
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo) ||
    filters.region !== 'ALL' ||
    filters.category !== 'ALL' ||
    filters.tier !== 'ALL'
  );
}

export function matchesMonthStr(ym: string, filters: GlobalFilters): boolean {
  const y = ym.slice(0, 4);
  const mm = ym.slice(5, 7);
  if (filters.year !== 'ALL' && y !== filters.year) return false;
  if (filters.quarter !== 'ALL' && monthToQuarter(mm) !== filters.quarter) return false;
  if (filters.month !== 'ALL' && mm !== filters.month) return false;
  if (filters.dateFrom && ym < filters.dateFrom.slice(0, 7)) return false;
  if (filters.dateTo && ym > filters.dateTo.slice(0, 7)) return false;
  return true;
}

export function matchesDateStr(dateStr: string, filters: GlobalFilters): boolean {
  const y = dateStr.slice(0, 4);
  const mm = dateStr.slice(5, 7);
  if (filters.year !== 'ALL' && y !== filters.year) return false;
  if (filters.quarter !== 'ALL' && monthToQuarter(mm) !== filters.quarter) return false;
  if (filters.month !== 'ALL' && mm !== filters.month) return false;
  if (filters.dateFrom && dateStr < filters.dateFrom) return false;
  if (filters.dateTo && dateStr > filters.dateTo) return false;
  return true;
}

export function formatFilterSummaryParts(filters: GlobalFilters): string[] {
  const MONTH_NAMES: Record<string, string> = {
    '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr',
    '05': 'May', '06': 'Jun', '07': 'Jul', '08': 'Aug',
    '09': 'Sep', '10': 'Oct', '11': 'Nov', '12': 'Dec',
  };
  return [
    filters.year !== 'ALL' ? `Year: ${filters.year}` : null,
    filters.quarter !== 'ALL' ? `Quarter: ${filters.quarter}` : null,
    filters.month !== 'ALL' ? `Month: ${MONTH_NAMES[filters.month] || filters.month}` : null,
    filters.dateFrom || filters.dateTo
      ? `Dates: ${filters.dateFrom || '2024-01-01'} → ${filters.dateTo || '2026-12-31'}`
      : null,
    filters.region !== 'ALL' ? `Region: ${filters.region}` : null,
    filters.category !== 'ALL' ? `Category: ${filters.category}` : null,
    filters.tier !== 'ALL' ? `Tier: ${filters.tier}` : null,
  ].filter(Boolean) as string[];
}

function filterKey(filters: GlobalFilters): string {
  return `${filters.year}|${filters.quarter}|${filters.month}|${filters.dateFrom}|${filters.dateTo}|${filters.region}|${filters.category}|${filters.tier}|${dateLoaded ? 1 : 0}`;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const toCr = (inr: number) => r2(inr / 1e7);
const MONSOON_MONTHS = new Set(['06', '07', '08', '09']);

function resolveDimIndices(filters: GlobalFilters) {
  const dims = DATA.dims;
  if (!dims) return null;
  const monthAllowed = dims.months.map((ym) => matchesMonthStr(ym, filters));
  const dateAllowed = DATE_STORE ? DATE_STORE.dates.map((d) => matchesDateStr(d, filters)) : null;
  return {
    monthAllowed,
    dateAllowed,
    r: filters.region === 'ALL' ? -1 : dims.regions.indexOf(filters.region),
    c: filters.category === 'ALL' ? -1 : dims.categories.indexOf(filters.category),
    t: filters.tier === 'ALL' ? -1 : dims.tiers.indexOf(filters.tier),
    dims,
  };
}

function computeFilteredMonthly(filters: GlobalFilters) {
  if (!hasActiveFilters(filters)) {
    return DATA.monthlySeries;
  }

  // Exact daily/monthly trend when Date Range is active and dateData is loaded
  if (hasDateRange(filters) && dateLoaded && DATE_STORE) {
    const di = resolveDimIndices(filters);
    if (di && di.dateAllowed) {
      const matchingDates = DATE_STORE.dates.filter((_, i) => di.dateAllowed![i]);
      const useDaily = matchingDates.length > 0 && matchingDates.length <= 62;
      const map = new Map<string, { ym: string; sp: number; emSp: number; otY: number; otD: number }>();
      for (const row of DATE_STORE.dayPo) {
        const [dIdx, rIdx, cIdx, tIdx, sp, , , em, ot] = row;
        if (!di.dateAllowed[dIdx]) continue;
        if (di.r !== -1 && rIdx !== di.r) continue;
        if (di.c !== -1 && cIdx !== di.c) continue;
        if (di.t !== -1 && tIdx !== di.t) continue;
        const dStr = DATE_STORE.dates[dIdx];
        const key = useDaily ? dStr : dStr.slice(0, 7);
        const prev = map.get(key) || { ym: key, sp: 0, emSp: 0, otY: 0, otD: 0 };
        prev.sp += sp;
        if (em === 1) prev.emSp += sp;
        if (ot === 1 || ot === 0) {
          prev.otD++;
          if (ot === 1) prev.otY++;
        }
        map.set(key, prev);
      }
      return Array.from(map.values())
        .sort((a, b) => a.ym.localeCompare(b.ym))
        .map((m) => ({
          ym: m.ym,
          spendCr: toCr(m.sp),
          emergSpendCr: toCr(m.emSp),
          otifPct: m.otD > 0 ? r1((m.otY / m.otD) * 100) : 0,
        }));
    }
  }

  if (
    filters.region === 'ALL' &&
    filters.category === 'ALL' &&
    filters.tier === 'ALL'
  ) {
    return DATA.monthlySeries.filter((m) => matchesMonthStr(m.ym, filters));
  }

  if (!detailLoaded) {
    return DATA.monthlySeries.filter((m) => matchesMonthStr(m.ym, filters));
  }

  const di = resolveDimIndices(filters);
  if (!di) return DATA.monthlySeries;

  const map = new Map<number, { ym: string; spendCr: number; emergSpendCr: number; otY: number; otD: number }>();
  for (const row of DATA.cubeRows) {
    const mIdx = row[0], rIdx = row[1], cIdx = row[2], tIdx = row[3];
    if (!di.monthAllowed[mIdx]) continue;
    if (di.r !== -1 && rIdx !== di.r) continue;
    if (di.c !== -1 && cIdx !== di.c) continue;
    if (di.t !== -1 && tIdx !== di.t) continue;
    const sp = row[5], emSp = row[9], otY = row[10], otD = row[11];
    if (sp === 0 && otD === 0) continue;
    const prev = map.get(mIdx) || { ym: di.dims.months[mIdx], spendCr: 0, emergSpendCr: 0, otY: 0, otD: 0 };
    prev.spendCr += sp;
    prev.emergSpendCr += emSp;
    prev.otY += otY;
    prev.otD += otD;
    map.set(mIdx, prev);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, m]) => ({
      ym: m.ym,
      spendCr: toCr(m.spendCr),
      emergSpendCr: toCr(m.emergSpendCr),
      otifPct: m.otD > 0 ? r1((m.otY / m.otD) * 100) : 0,
    }));
}

export function getFilteredMonthly(filters: GlobalFilters) {
  const k = filterKey(filters);
  let res = monthlyCache.get(k);
  if (!res) {
    res = computeFilteredMonthly(filters);
    monthlyCache.set(k, res);
  }
  return res;
}

function computeFilteredVendors(filters: GlobalFilters) {
  return DATA.vendors.filter((v) => {
    if (filters.region !== 'ALL' && v.region !== filters.region) return false;
    if (filters.category !== 'ALL' && v.category !== filters.category) return false;
    if (filters.tier !== 'ALL' && v.tier !== filters.tier) return false;
    return true;
  });
}

export function getFilteredVendors(filters: GlobalFilters) {
  const k = `${filters.region}|${filters.category}|${filters.tier}`;
  let res = vendorCache.get(k);
  if (!res) {
    res = computeFilteredVendors(filters);
    vendorCache.set(k, res);
  }
  return res;
}

function computeFilteredPareto(filters: GlobalFilters) {
  const list = getFilteredVendors(filters);
  const total = list.reduce((s, v) => s + v.spendCr, 0) || 1;
  let cum = 0;
  return list.slice(0, 40).map((v, i) => {
    cum += v.spendCr;
    return {
      rank: `#${i + 1}`,
      name: v.name.split(' ')[0],
      fullName: v.name,
      spendCr: v.spendCr,
      cumSpendPct: r1((cum / total) * 100),
    };
  });
}

export function getFilteredParetoVendors(filters: GlobalFilters) {
  const k = `${filters.region}|${filters.category}|${filters.tier}`;
  let res = paretoCache.get(k);
  if (!res) {
    res = computeFilteredPareto(filters);
    paretoCache.set(k, res);
  }
  return res;
}

export function getFilteredProjects(filters: GlobalFilters) {
  return DATA.projects.filter((p) => (filters.region === 'ALL' ? true : p.region === filters.region));
}

function computeFilteredAgeing(filters: GlobalFilters) {
  if (!hasActiveFilters(filters) || !detailLoaded) {
    return DATA.ageingBuckets.filter((b) => b.bucket !== 'Settled');
  }
  const di = resolveDimIndices(filters);
  if (!di) return DATA.ageingBuckets.filter((b) => b.bucket !== 'Settled');

  const ORDER = ['Not Due', '1-30 Days Overdue', '31-60 Days Overdue', '61-90 Days Overdue', '90+ Days Overdue'];
  const map = new Map<string, { bucket: string; count: number; outstandingCr: number; msmeOutstandingCr: number }>();

  if (hasDateRange(filters) && dateLoaded && DATE_STORE && di.dateAllowed) {
    for (const row of DATE_STORE.dayInv) {
      const [dIdx, rIdx, cIdx, tIdx, , , , out, , , , , , msme, agIdx] = row;
      if (!di.dateAllowed[dIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      const bucket = di.dims.ageing[agIdx];
      if (bucket === 'Settled') continue;
      const prev = map.get(bucket) || { bucket, count: 0, outstandingCr: 0, msmeOutstandingCr: 0 };
      prev.count++;
      prev.outstandingCr += out / 1e7;
      if (msme === 1) prev.msmeOutstandingCr += out / 1e7;
      map.set(bucket, prev);
    }
  } else {
    for (const row of DATA.ageingCube) {
      const [mIdx, rIdx, cIdx, tIdx, aIdx, cnt, out, msOut] = row;
      const bucket = di.dims.ageing[aIdx];
      if (bucket === 'Settled') continue;
      if (!di.monthAllowed[mIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      const prev = map.get(bucket) || { bucket, count: 0, outstandingCr: 0, msmeOutstandingCr: 0 };
      prev.count += cnt;
      prev.outstandingCr += out;
      prev.msmeOutstandingCr += msOut;
      map.set(bucket, prev);
    }
  }

  return Array.from(map.values())
    .map((b) => ({ ...b, outstandingCr: r2(b.outstandingCr), msmeOutstandingCr: r2(b.msmeOutstandingCr) }))
    .sort((a, b) => ORDER.indexOf(a.bucket) - ORDER.indexOf(b.bucket));
}

export function getFilteredAgeingBuckets(filters: GlobalFilters) {
  const k = filterKey(filters);
  let res = ageingCache.get(k);
  if (!res) {
    res = computeFilteredAgeing(filters);
    ageingCache.set(k, res);
  }
  return res;
}

function computeFilteredDefects(filters: GlobalFilters) {
  if (!hasActiveFilters(filters) || !detailLoaded) return DATA.defectReasons;
  const di = resolveDimIndices(filters);
  if (!di) return DATA.defectReasons;

  const map = new Map<string, { reason: string; poCount: number; rejectedQty: number }>();
  if (hasDateRange(filters) && dateLoaded && DATE_STORE && di.dateAllowed) {
    for (const row of DATE_STORE.dayPo) {
      const [dIdx, rIdx, cIdx, tIdx, , , , , , , , rejQ, , defIdx] = row;
      if (defIdx < 0) continue;
      if (!di.dateAllowed[dIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      const reason = di.dims.defects[defIdx];
      const prev = map.get(reason) || { reason, poCount: 0, rejectedQty: 0 };
      prev.poCount++;
      prev.rejectedQty += rejQ;
      map.set(reason, prev);
    }
  } else {
    for (const row of DATA.defectCube) {
      const [mIdx, rIdx, cIdx, tIdx, dIdx, cnt, qty] = row;
      if (!di.monthAllowed[mIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      const reason = di.dims.defects[dIdx];
      const prev = map.get(reason) || { reason, poCount: 0, rejectedQty: 0 };
      prev.poCount += cnt;
      prev.rejectedQty += qty;
      map.set(reason, prev);
    }
  }
  return Array.from(map.values())
    .map((d) => ({ ...d, rejectedQty: Math.round(d.rejectedQty) }))
    .sort((a, b) => b.rejectedQty - a.rejectedQty);
}

export function getFilteredDefectReasons(filters: GlobalFilters) {
  const k = filterKey(filters);
  let res = defectCache.get(k);
  if (!res) {
    res = computeFilteredDefects(filters);
    defectCache.set(k, res);
  }
  return res;
}

function computeFilteredDisc(filters: GlobalFilters) {
  if (!hasActiveFilters(filters) || !detailLoaded) return DATA.discrepancyReasons;
  const di = resolveDimIndices(filters);
  if (!di) return DATA.discrepancyReasons;

  const map = new Map<string, { reason: string; count: number; outstandingCr: number }>();
  if (hasDateRange(filters) && dateLoaded && DATE_STORE && di.dateAllowed) {
    for (const row of DATE_STORE.dayInv) {
      const [dIdx, rIdx, cIdx, tIdx, , , , out, , , , disc, , , , discIdx] = row;
      if (disc !== 1 || discIdx < 0) continue;
      if (!di.dateAllowed[dIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      const reason = di.dims.disc[discIdx];
      const prev = map.get(reason) || { reason, count: 0, outstandingCr: 0 };
      prev.count++;
      prev.outstandingCr += out / 1e7;
      map.set(reason, prev);
    }
  } else {
    for (const row of DATA.discCube) {
      const [mIdx, rIdx, cIdx, tIdx, dIdx, cnt, out] = row;
      if (!di.monthAllowed[mIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      const reason = di.dims.disc[dIdx];
      const prev = map.get(reason) || { reason, count: 0, outstandingCr: 0 };
      prev.count += cnt;
      prev.outstandingCr += out;
      map.set(reason, prev);
    }
  }
  return Array.from(map.values())
    .map((d) => ({ ...d, outstandingCr: r2(d.outstandingCr) }))
    .sort((a, b) => b.count - a.count);
}

export function getFilteredDiscrepancyReasons(filters: GlobalFilters) {
  const k = filterKey(filters);
  let res = discCache.get(k);
  if (!res) {
    res = computeFilteredDisc(filters);
    discCache.set(k, res);
  }
  return res;
}

function computeFilteredAudits(filters: GlobalFilters) {
  if (!hasActiveFilters(filters) || !detailLoaded) return DATA.auditOutcomes;
  const di = resolveDimIndices(filters);
  if (!di) return DATA.auditOutcomes;

  const map = new Map<string, { outcome: string; count: number; incidents: number }>();
  let total = 0;
  if (hasDateRange(filters) && dateLoaded && DATE_STORE && di.dateAllowed) {
    for (const row of DATE_STORE.dayAud) {
      const [dIdx, rIdx, cIdx, tIdx, , , inc, outIdx] = row;
      if (!di.dateAllowed[dIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      total++;
      const outcome = di.dims.audits[outIdx];
      const prev = map.get(outcome) || { outcome, count: 0, incidents: 0 };
      prev.count++;
      prev.incidents += inc;
      map.set(outcome, prev);
    }
  } else {
    for (const row of DATA.auditCube) {
      const [mIdx, rIdx, cIdx, tIdx, aIdx, cnt, inc] = row;
      if (!di.monthAllowed[mIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      total += cnt;
      const outcome = di.dims.audits[aIdx];
      const prev = map.get(outcome) || { outcome, count: 0, incidents: 0 };
      prev.count += cnt;
      prev.incidents += inc;
      map.set(outcome, prev);
    }
  }
  return Array.from(map.values()).map((a) => ({
    ...a,
    pct: total > 0 ? r1((a.count / total) * 100) : 0,
  }));
}

export function getFilteredAuditOutcomes(filters: GlobalFilters) {
  const k = filterKey(filters);
  let res = auditCache.get(k);
  if (!res) {
    res = computeFilteredAudits(filters);
    auditCache.set(k, res);
  }
  return res;
}

function computeFilteredApprovals(filters: GlobalFilters) {
  if (!hasActiveFilters(filters) || !detailLoaded) return DATA.approvalLevels;
  const di = resolveDimIndices(filters);
  if (!di) return DATA.approvalLevels;

  const map = new Map<string, { level: string; poCount: number; spendCr: number; ppvCr: number; em: number }>();
  if (hasDateRange(filters) && dateLoaded && DATE_STORE && di.dateAllowed) {
    for (const row of DATE_STORE.dayPo) {
      const [dIdx, rIdx, cIdx, tIdx, sp, ppv, , em, , , , , , , appIdx] = row;
      if (!di.dateAllowed[dIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      const level = di.dims.approvals[appIdx];
      const prev = map.get(level) || { level, poCount: 0, spendCr: 0, ppvCr: 0, em: 0 };
      prev.poCount++;
      prev.spendCr += sp / 1e7;
      prev.ppvCr += ppv / 1e7;
      prev.em += em;
      map.set(level, prev);
    }
  } else {
    for (const row of DATA.approvalCube) {
      const [mIdx, rIdx, cIdx, tIdx, lIdx, cnt, sp, ppv, em] = row;
      if (!di.monthAllowed[mIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      const level = di.dims.approvals[lIdx];
      const prev = map.get(level) || { level, poCount: 0, spendCr: 0, ppvCr: 0, em: 0 };
      prev.poCount += cnt;
      prev.spendCr += sp;
      prev.ppvCr += ppv;
      prev.em += em;
      map.set(level, prev);
    }
  }
  return Array.from(map.values())
    .map((a) => ({
      level: a.level,
      poCount: a.poCount,
      spendCr: r2(a.spendCr),
      ppvCr: r2(a.ppvCr),
      emergPct: a.poCount > 0 ? r1((a.em / a.poCount) * 100) : 0,
    }))
    .sort((a, b) => b.spendCr - a.spendCr);
}

export function getFilteredApprovalLevels(filters: GlobalFilters) {
  const k = filterKey(filters);
  let res = approvalCache.get(k);
  if (!res) {
    res = computeFilteredApprovals(filters);
    approvalCache.set(k, res);
  }
  return res;
}

export interface FilteredSnapshot {
  poCount: number;
  invoiceCount: number;
  auditCount: number;
  poSpendCr: number;
  invoicedCr: number;
  paidCr: number;
  outstandingCr: number;
  retentionCr: number;
  tdsCr: number;
  ppvCr: number;
  otifPct: number;
  emergPct: number;
  avgDelayDays: number;
  rejRatePct: number;
  msmeOnTimePct: number;
  msmeOverdueCount: number;
  msmeOverdueCr: number;
  avgDaysWithDiscrepancy: number;
  avgDaysWithoutDiscrepancy: number;
  monsoonDelayProbPct: number;
  nonMonsoonDelayProbPct: number;
  monsoonOtifPct: number;
  totalIncidents: number;
  avgAuditScore: number;
  kpis: KpiItem[];
  categories: {
    category: string;
    spendCr: number;
    ppvCr: number;
    otifPct: number;
    poCount: number;
    monsoonAvgDelay: number;
    nonMonsoonAvgDelay: number;
  }[];
  tiers: { tier: string; spendCr: number; ppvCr: number; otifPct: number; poCount: number }[];
}

function buildFilteredSnapshot(filters: GlobalFilters): FilteredSnapshot {
  if (!hasActiveFilters(filters) || !detailLoaded) {
    const ct = DATA.controlTotals;
    const di = DATA.discrepancyImpact;
    const mc = DATA.monsoonComparison;
    return {
      poCount: ct.poCount,
      invoiceCount: ct.invoiceCount,
      auditCount: ct.auditCount,
      poSpendCr: ct.poSpendCr,
      invoicedCr: ct.invoicedCr,
      paidCr: ct.paidCr,
      outstandingCr: ct.outstandingCr,
      retentionCr: ct.retentionCr,
      tdsCr: ct.tdsCr,
      ppvCr: DATA.kpis[0].value,
      otifPct: DATA.kpis[4].value,
      emergPct: DATA.kpis[2].value,
      avgDelayDays: DATA.kpis[5].value,
      rejRatePct: DATA.kpis[6].value,
      msmeOnTimePct: DATA.kpis[11].value,
      msmeOverdueCount: di.msmeOverdueCount,
      msmeOverdueCr: di.msmeOverdueCr,
      avgDaysWithDiscrepancy: di.avgDaysWithDiscrepancy,
      avgDaysWithoutDiscrepancy: di.avgDaysWithoutDiscrepancy,
      monsoonDelayProbPct: mc.monsoon.delayProbPct,
      nonMonsoonDelayProbPct: mc.nonMonsoon.delayProbPct,
      monsoonOtifPct: mc.monsoon.otifPct,
      totalIncidents: di.totalIncidents,
      avgAuditScore: di.avgOverallAuditScore,
      kpis: DATA.kpis,
      categories: DATA.categories,
      tiers: DATA.tiers,
    };
  }

  const di = resolveDimIndices(filters);
  if (!di) {
    return buildFilteredSnapshot({ ...filters, year: 'ALL', quarter: 'ALL', month: 'ALL', dateFrom: '', dateTo: '', region: 'ALL', category: 'ALL', tier: 'ALL' });
  }

  let po = 0, sp = 0, ppv = 0, comp = 0, em = 0, emSp = 0, tier12Sp = 0;
  let otY = 0, otD = 0, dlS = 0, dlC = 0, delQ = 0, rejQ = 0, qS = 0, qC = 0;
  let mPo = 0, mDel = 0, mOtY = 0, mOtD = 0, nmPo = 0, nmDel = 0;
  let inv = 0, invG = 0, invB = 0, paid = 0, out = 0, ovd = 0, ret = 0, tds = 0, disc = 0;
  let dDayS = 0, dDayC = 0, cDayS = 0, cDayC = 0;
  let dpoS = 0, dpoW = 0, msT = 0, msO = 0, msOvdCnt = 0, msOvdINR = 0;
  let aud = 0, audP = 0, audS = 0, inc = 0;

  const catMap = new Map<
    string,
    { category: string; sp: number; ppv: number; otY: number; otD: number; po: number; mDlS: number; mDlC: number; nmDlS: number; nmDlC: number }
  >();
  const tierMap = new Map<string, { tier: string; sp: number; ppv: number; otY: number; otD: number; po: number }>();

  if (hasDateRange(filters) && dateLoaded && DATE_STORE && di.dateAllowed) {
    for (const row of DATE_STORE.dayPo) {
      const [dIdx, rIdx, cIdx, tIdx, rSp, rPpv, rComp, rEm, ot, dl, rDelQ, rRejQ, q] = row;
      if (!di.dateAllowed[dIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      const cat = di.dims.categories[cIdx];
      const tier = di.dims.tiers[tIdx];
      const dStr = DATE_STORE.dates[dIdx];
      const isMon = MONSOON_MONTHS.has(dStr.slice(5, 7));

      po++;
      sp += rSp;
      ppv += rPpv;
      if (rComp === 1) comp += rSp;
      if (rEm === 1) { em++; emSp += rSp; }
      if (tier === 'Tier-1 Strategic' || tier === 'Tier-2 Preferred') tier12Sp += rSp;
      if (ot === 1 || ot === 0) {
        otD++;
        if (ot === 1) otY++;
      }
      if (dl > 0) { dlS += dl; dlC++; }
      delQ += rDelQ;
      rejQ += rRejQ;
      if (q >= 0) { qS += q; qC++; }

      if (isMon) {
        mPo++;
        if (dl > 0) mDel++;
        if (ot === 1 || ot === 0) { mOtD++; if (ot === 1) mOtY++; }
      } else {
        nmPo++;
        if (dl > 0) nmDel++;
      }

      const ce = catMap.get(cat) || { category: cat, sp: 0, ppv: 0, otY: 0, otD: 0, po: 0, mDlS: 0, mDlC: 0, nmDlS: 0, nmDlC: 0 };
      ce.sp += rSp; ce.ppv += rPpv; ce.po++;
      if (ot === 1 || ot === 0) { ce.otD++; if (ot === 1) ce.otY++; }
      if (dl > 0) {
        if (isMon) { ce.mDlS += dl; ce.mDlC++; }
        else { ce.nmDlS += dl; ce.nmDlC++; }
      }
      catMap.set(cat, ce);

      const te = tierMap.get(tier) || { tier, sp: 0, ppv: 0, otY: 0, otD: 0, po: 0 };
      te.sp += rSp; te.ppv += rPpv; te.po++;
      if (ot === 1 || ot === 0) { te.otD++; if (ot === 1) te.otY++; }
      tierMap.set(tier, te);
    }

    for (const row of DATE_STORE.dayInv) {
      const [dIdx, rIdx, cIdx, tIdx, gross, base, rPaid, rOut, rOvd, rRet, rTds, rDisc, dtp, msme] = row;
      if (!di.dateAllowed[dIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      inv++;
      invG += gross;
      invB += base;
      paid += rPaid;
      out += rOut;
      if (rOvd === 1) ovd += rOut;
      ret += rRet;
      tds += rTds;
      if (rDisc === 1) disc++;
      if (dtp >= 0) {
        if (rDisc === 1) { dDayS += dtp; dDayC++; }
        else { cDayS += dtp; cDayC++; }
        if (rPaid > 0) { dpoS += rPaid * dtp; dpoW += rPaid; }
      }
      if (msme === 1) {
        msT++;
        if (rOut === 0 && dtp >= 0 && dtp <= 45) msO++;
        if (rOut > 0 && rOvd === 1) { msOvdCnt++; msOvdINR += rOut; }
      }
    }

    for (const row of DATE_STORE.dayAud) {
      const [dIdx, rIdx, cIdx, tIdx, pass, score, rInc] = row;
      if (!di.dateAllowed[dIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;
      aud++;
      if (pass === 1) audP++;
      audS += score;
      inc += rInc;
    }
  } else {
    for (const c of DATA.cubeRows) {
      const mIdx = c[0], rIdx = c[1], cIdx = c[2], tIdx = c[3];
      if (!di.monthAllowed[mIdx]) continue;
      if (di.r !== -1 && rIdx !== di.r) continue;
      if (di.c !== -1 && cIdx !== di.c) continue;
      if (di.t !== -1 && tIdx !== di.t) continue;

      const cat = di.dims.categories[cIdx];
      const tier = di.dims.tiers[tIdx];

      po += c[4]; sp += c[5]; ppv += c[6]; comp += c[7]; em += c[8]; emSp += c[9];
      if (tier === 'Tier-1 Strategic' || tier === 'Tier-2 Preferred') tier12Sp += c[5];
      otY += c[10]; otD += c[11]; dlS += c[12]; dlC += c[13]; delQ += c[14]; rejQ += c[15]; qS += c[16]; qC += c[17];
      mPo += c[18]; mDel += c[19]; mOtY += c[22]; mOtD += c[23];
      nmPo += c[24]; nmDel += c[25];
      inv += c[30]; invG += c[31]; invB += c[32]; paid += c[33]; out += c[34]; ovd += c[35]; ret += c[36]; tds += c[37]; disc += c[38];
      dDayS += c[39]; dDayC += c[40]; cDayS += c[41]; cDayC += c[42];
      dpoS += c[43]; dpoW += c[44]; msT += c[45]; msO += c[46]; msOvdCnt += c[47]; msOvdINR += c[48];
      aud += c[49]; audP += c[50]; audS += c[51]; inc += c[52];

      const ce = catMap.get(cat) || {
        category: cat, sp: 0, ppv: 0, otY: 0, otD: 0, po: 0, mDlS: 0, mDlC: 0, nmDlS: 0, nmDlC: 0,
      };
      ce.sp += c[5]; ce.ppv += c[6]; ce.otY += c[10]; ce.otD += c[11]; ce.po += c[4];
      ce.mDlS += c[20]; ce.mDlC += c[21]; ce.nmDlS += c[26]; ce.nmDlC += c[27];
      catMap.set(cat, ce);

      const te = tierMap.get(tier) || { tier, sp: 0, ppv: 0, otY: 0, otD: 0, po: 0 };
      te.sp += c[5]; te.ppv += c[6]; te.otY += c[10]; te.otD += c[11]; te.po += c[4];
      tierMap.set(tier, te);
    }
  }

  const ppvCr = toCr(ppv);
  const compPct = sp > 0 ? r1((comp / sp) * 100) : 0;
  const emergPct = po > 0 ? r1((em / po) * 100) : 0;
  const emergValPct = sp > 0 ? r1((emSp / sp) * 100) : 0;
  const tier12Pct = sp > 0 ? r1((tier12Sp / sp) * 100) : 0;
  const otifPct = otD > 0 ? r1((otY / otD) * 100) : 0;
  const avgDelay = dlC > 0 ? r1(dlS / dlC) : 0;
  const rejPct = delQ > 0 ? r2((rejQ / delQ) * 100) : 0;
  const avgQual = qC > 0 ? r1(qS / qC) : 0;
  const dpo = dpoW > 0 ? r1(dpoS / dpoW) : 0;
  const ovdPct = out > 0 ? r1((ovd / out) * 100) : 0;
  const discPct = inv > 0 ? r1((disc / inv) * 100) : 0;
  const msmePct = msT > 0 ? r1((msO / msT) * 100) : 0;
  const retRatio = invB > 0 ? r2((ret / invB) * 100) : 0;
  const audPassPct = aud > 0 ? r1((audP / aud) * 100) : 0;
  const incPer100 = aud > 0 ? r1((inc / aud) * 100) : 0;
  const projectsBudget = getFilteredProjects(filters).reduce((s, p) => s + p.budgetCr, 0) || DATA.controlTotals.totalBudgetCr;
  const burnPct = projectsBudget > 0 ? r1((toCr(sp) / projectsBudget) * 100) : 0;

  const baseKpis = DATA.kpis;
  const values: { val: number; disp: string; status: 'good' | 'warning' | 'critical' }[] = [
    { val: ppvCr, disp: `${ppvCr >= 0 ? '+' : ''}₹${ppvCr} Cr`, status: ppvCr <= 3.5 ? 'good' : ppvCr <= 6 ? 'warning' : 'critical' },
    { val: compPct, disp: `${compPct}%`, status: compPct >= 88 ? 'good' : compPct >= 50 ? 'warning' : 'critical' },
    { val: emergPct, disp: `${emergPct}% (${emergValPct}% val)`, status: emergPct <= 4 ? 'good' : emergPct <= 10 ? 'warning' : 'critical' },
    { val: tier12Pct, disp: `${tier12Pct}%`, status: tier12Pct >= 82 ? 'good' : tier12Pct >= 65 ? 'warning' : 'critical' },
    { val: otifPct, disp: `${otifPct}%`, status: otifPct >= 85 ? 'good' : otifPct >= 62 ? 'warning' : 'critical' },
    { val: avgDelay, disp: `${avgDelay} Days`, status: avgDelay <= 2.5 ? 'good' : avgDelay <= 5.5 ? 'warning' : 'critical' },
    { val: rejPct, disp: `${rejPct}%`, status: rejPct <= 0.25 ? 'good' : rejPct <= 0.55 ? 'warning' : 'critical' },
    { val: avgQual, disp: `${avgQual} / 100`, status: avgQual >= 90 ? 'good' : avgQual >= 75 ? 'warning' : 'critical' },
    { val: dpo, disp: `${dpo} Days`, status: dpo >= 42 && dpo <= 48 ? 'good' : 'warning' },
    { val: ovdPct, disp: `${ovdPct}%`, status: ovdPct <= 12 ? 'good' : ovdPct <= 35 ? 'warning' : 'critical' },
    { val: discPct, disp: `${discPct}%`, status: discPct <= 1.5 ? 'good' : discPct <= 5 ? 'warning' : 'critical' },
    { val: msmePct, disp: `${msmePct}%`, status: msmePct >= 95 ? 'good' : msmePct >= 60 ? 'warning' : 'critical' },
    { val: retRatio, disp: `${retRatio}%`, status: 'good' },
    { val: audPassPct, disp: `${audPassPct}%`, status: audPassPct >= 80 ? 'good' : audPassPct >= 50 ? 'warning' : 'critical' },
    { val: incPer100, disp: `${incPer100} / 100`, status: incPer100 <= 2 ? 'good' : incPer100 <= 20 ? 'warning' : 'critical' },
    { val: burnPct, disp: `${burnPct}%`, status: burnPct <= 95 ? 'good' : 'critical' },
  ];

  const kpis: KpiItem[] = baseKpis.map((k, i) => ({
    ...k,
    value: values[i].val,
    display: values[i].disp,
    status: values[i].status,
  }));

  return {
    poCount: po,
    invoiceCount: inv,
    auditCount: aud,
    poSpendCr: toCr(sp),
    invoicedCr: toCr(invG),
    paidCr: toCr(paid),
    outstandingCr: toCr(out),
    retentionCr: toCr(ret),
    tdsCr: toCr(tds),
    ppvCr,
    otifPct,
    emergPct,
    avgDelayDays: avgDelay,
    rejRatePct: rejPct,
    msmeOnTimePct: msmePct,
    msmeOverdueCount: msOvdCnt,
    msmeOverdueCr: toCr(msOvdINR),
    avgDaysWithDiscrepancy: dDayC > 0 ? r1(dDayS / dDayC) : 0,
    avgDaysWithoutDiscrepancy: cDayC > 0 ? r1(cDayS / cDayC) : 0,
    monsoonDelayProbPct: mPo > 0 ? r1((mDel / mPo) * 100) : 0,
    nonMonsoonDelayProbPct: nmPo > 0 ? r1((nmDel / nmPo) * 100) : 0,
    monsoonOtifPct: mOtD > 0 ? r1((mOtY / mOtD) * 100) : 0,
    totalIncidents: inc,
    avgAuditScore: aud > 0 ? r1(audS / aud) : 0,
    kpis,
    categories: Array.from(catMap.values())
      .map((c) => ({
        category: c.category,
        spendCr: toCr(c.sp),
        ppvCr: toCr(c.ppv),
        otifPct: c.otD > 0 ? r1((c.otY / c.otD) * 100) : 0,
        poCount: c.po,
        monsoonAvgDelay: c.mDlC > 0 ? r1(c.mDlS / c.mDlC) : 0,
        nonMonsoonAvgDelay: c.nmDlC > 0 ? r1(c.nmDlS / c.nmDlC) : 0,
      }))
      .sort((a, b) => b.spendCr - a.spendCr),
    tiers: Array.from(tierMap.values())
      .map((t) => ({
        tier: t.tier,
        spendCr: toCr(t.sp),
        ppvCr: toCr(t.ppv),
        otifPct: t.otD > 0 ? r1((t.otY / t.otD) * 100) : 0,
        poCount: t.po,
      }))
      .sort((a, b) => a.tier.localeCompare(b.tier)),
  };
}

export function computeFilteredSnapshot(filters: GlobalFilters): FilteredSnapshot {
  const k = filterKey(filters);
  let res = snapCache.get(k);
  if (!res) {
    res = buildFilteredSnapshot(filters);
    snapCache.set(k, res);
  }
  return res;
}
