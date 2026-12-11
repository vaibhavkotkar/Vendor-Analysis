import rawData from './analyticsData.json';
import type { AnalyticsDataset, GlobalFilters, KpiItem } from '../types/analytics';

export const DATA: AnalyticsDataset = rawData as AnalyticsDataset;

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

export function getFilteredMonthly(filters: GlobalFilters) {
  return DATA.monthlySeries.filter((m) => (filters.year === 'ALL' ? true : m.year === filters.year));
}

export function getFilteredVendors(filters: GlobalFilters) {
  return DATA.vendors.filter((v) => {
    if (filters.region !== 'ALL' && v.region !== filters.region) return false;
    if (filters.category !== 'ALL' && v.category !== filters.category) return false;
    if (filters.tier !== 'ALL' && v.tier !== filters.tier) return false;
    return true;
  });
}

export function getFilteredProjects(filters: GlobalFilters) {
  return DATA.projects.filter((p) => {
    if (filters.region !== 'ALL' && p.region !== filters.region) return false;
    return true;
  });
}

export function getFilteredCategories(filters: GlobalFilters) {
  if (filters.category !== 'ALL') {
    return DATA.categories.filter((c) => c.category === filters.category);
  }
  return DATA.categories;
}

export function hasActiveFilters(filters: GlobalFilters): boolean {
  return (
    filters.year !== 'ALL' ||
    filters.region !== 'ALL' ||
    filters.category !== 'ALL' ||
    filters.tier !== 'ALL'
  );
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const toCr = (inr: number) => r2(inr / 1e7);

export interface FilteredSnapshot {
  poCount: number;
  invoiceCount: number;
  auditCount: number;
  poSpendCr: number;
  invoicedCr: number;
  paidCr: number;
  outstandingCr: number;
  retentionCr: number;
  ppvCr: number;
  otifPct: number;
  emergPct: number;
  avgDelayDays: number;
  rejRatePct: number;
  msmeOnTimePct: number;
  kpis: KpiItem[];
  categories: { category: string; spendCr: number; ppvCr: number; otifPct: number; poCount: number }[];
  tiers: { tier: string; spendCr: number; ppvCr: number; otifPct: number; poCount: number }[];
}

export function computeFilteredSnapshot(filters: GlobalFilters): FilteredSnapshot {
  if (!hasActiveFilters(filters)) {
    const ct = DATA.controlTotals;
    return {
      poCount: ct.poCount,
      invoiceCount: ct.invoiceCount,
      auditCount: ct.auditCount,
      poSpendCr: ct.poSpendCr,
      invoicedCr: ct.invoicedCr,
      paidCr: ct.paidCr,
      outstandingCr: ct.outstandingCr,
      retentionCr: ct.retentionCr,
      ppvCr: DATA.kpis[0].value,
      otifPct: DATA.kpis[4].value,
      emergPct: DATA.kpis[2].value,
      avgDelayDays: DATA.kpis[5].value,
      rejRatePct: DATA.kpis[6].value,
      msmeOnTimePct: DATA.kpis[11].value,
      kpis: DATA.kpis,
      categories: DATA.categories,
      tiers: DATA.tiers,
    };
  }

  const cells = DATA.cube.filter((cell) => {
    if (filters.year !== 'ALL' && cell.y !== filters.year) return false;
    if (filters.region !== 'ALL' && cell.r !== filters.region) return false;
    if (filters.category !== 'ALL' && cell.c !== filters.category) return false;
    if (filters.tier !== 'ALL' && cell.t !== filters.tier) return false;
    return true;
  });

  let po = 0, sp = 0, ppv = 0, comp = 0, em = 0, emSp = 0, tier12Sp = 0;
  let otY = 0, otD = 0, dlS = 0, dlC = 0, delQ = 0, rejQ = 0, qS = 0, qC = 0;
  let inv = 0, invG = 0, invB = 0, paid = 0, out = 0, ovd = 0, ret = 0, disc = 0;
  let dpoS = 0, dpoW = 0, msT = 0, msO = 0, aud = 0, audP = 0, inc = 0;

  const catMap = new Map<string, { category: string; sp: number; ppv: number; otY: number; otD: number; po: number }>();
  const tierMap = new Map<string, { tier: string; sp: number; ppv: number; otY: number; otD: number; po: number }>();

  for (const c of cells) {
    po += c.po; sp += c.sp; ppv += c.ppv; comp += c.comp; em += c.em; emSp += c.emSp;
    if (c.t === 'Tier-1 Strategic' || c.t === 'Tier-2 Preferred') tier12Sp += c.sp;
    otY += c.otY; otD += c.otD; dlS += c.dlS; dlC += c.dlC; delQ += c.delQ; rejQ += c.rejQ; qS += c.qS; qC += c.qC;
    inv += c.inv; invG += c.invG; invB += c.invB; paid += c.paid; out += c.out; ovd += c.ovd; ret += c.ret; disc += c.disc;
    dpoS += c.dpoS; dpoW += c.dpoW; msT += c.msT; msO += c.msO; aud += c.aud; audP += c.audP; inc += c.inc;

    const ce = catMap.get(c.c) || { category: c.c, sp: 0, ppv: 0, otY: 0, otD: 0, po: 0 };
    ce.sp += c.sp; ce.ppv += c.ppv; ce.otY += c.otY; ce.otD += c.otD; ce.po += c.po;
    catMap.set(c.c, ce);

    const te = tierMap.get(c.t) || { tier: c.t, sp: 0, ppv: 0, otY: 0, otD: 0, po: 0 };
    te.sp += c.sp; te.ppv += c.ppv; te.otY += c.otY; te.otD += c.otD; te.po += c.po;
    tierMap.set(c.t, te);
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
    ppvCr,
    otifPct,
    emergPct,
    avgDelayDays: avgDelay,
    rejRatePct: rejPct,
    msmeOnTimePct: msmePct,
    kpis,
    categories: Array.from(catMap.values())
      .map((c) => ({
        category: c.category,
        spendCr: toCr(c.sp),
        ppvCr: toCr(c.ppv),
        otifPct: c.otD > 0 ? r1((c.otY / c.otD) * 100) : 0,
        poCount: c.po,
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
