import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../construction_vendor_big_dataset');
const OUT_DIR = path.resolve(__dirname, '../src/data');

fs.mkdirSync(OUT_DIR, { recursive: true });

function parseLine(line) {
  const res = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQ = !inQ;
    } else if (ch === ',' && !inQ) {
      res.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  res.push(cur);
  return res;
}

function parseCSV(filename) {
  const fullPath = path.join(DATA_DIR, filename);
  const raw = fs.readFileSync(fullPath, 'utf8').trim();
  const lines = raw.split(/\r?\n/);
  const headers = parseLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = parseLine(line);
    const obj = {};
    for (let i = 0; i < headers.length; i++) {
      obj[headers[i]] = vals[i] ?? '';
    }
    return obj;
  });
}

const r2 = (n) => Math.round(n * 100) / 100;
const r1 = (n) => Math.round(n * 10) / 10;
const toCr = (inr) => r2(inr / 1e7);

console.log('Loading CSV files...');
const vendorsRaw = parseCSV('dim_vendors.csv');
const projectsRaw = parseCSV('dim_projects.csv');
const materialsRaw = parseCSV('dim_materials_services.csv');
const posRaw = parseCSV('fact_purchase_orders.csv');
const invoicesRaw = parseCSV('fact_invoices_payments.csv');
const auditsRaw = parseCSV('fact_vendor_site_audits.csv');

const vendorMap = new Map();
for (const v of vendorsRaw) {
  vendorMap.set(v.Vendor_ID, {
    id: v.Vendor_ID,
    name: v.Vendor_Name,
    category: v.Primary_Category,
    tier: v.Vendor_Tier,
    city: v.City,
    state: v.State,
    region: v.Region,
    gstin: v.GSTIN,
    paymentTerms: +v.Payment_Terms_Days || 30,
    iso9001: v.ISO_9001_Certified === 'Yes',
    msme: v.MSME_Registered === 'Yes',
    onboardingDate: v.Onboarding_Date,
    riskRating: v.Risk_Rating,
    status: v.Vendor_Status,
    annualCapacityCr: +v.Annual_Capacity_INR_Cr || 0,
    // Aggregated metrics
    poCount: 0,
    spendINR: 0,
    ppvINR: 0,
    compliantSpendINR: 0,
    emergCount: 0,
    emergSpendINR: 0,
    otifYes: 0,
    otifDen: 0,
    delaySum: 0,
    delayCnt: 0,
    deliveredQty: 0,
    rejectedQty: 0,
    qualitySum: 0,
    qualityCnt: 0,
    invCount: 0,
    invoicedINR: 0,
    paidINR: 0,
    outstandingINR: 0,
    overdueINR: 0,
    retentionINR: 0,
    discCount: 0,
    dpoWeightedSum: 0,
    dpoWeightDen: 0,
    msmeOnTime: 0,
    msmeTotal: 0,
    auditCount: 0,
    safetySum: 0,
    auditQualSum: 0,
    respSum: 0,
    docsSum: 0,
    overallAuditSum: 0,
    incidents: 0,
    auditPassCount: 0,
    auditFailCount: 0,
  });
}

const projectMap = new Map();
for (const p of projectsRaw) {
  projectMap.set(p.Project_ID, {
    id: p.Project_ID,
    name: p.Project_Name,
    type: p.Project_Type,
    city: p.Site_City,
    state: p.Site_State,
    region: p.Region,
    manager: p.Project_Manager,
    budgetINR: +p.Contract_Budget_INR || 0,
    budgetCr: toCr(+p.Contract_Budget_INR || 0),
    startDate: p.Start_Date,
    plannedEndDate: p.Planned_End_Date,
    status: p.Project_Status,
    poCount: 0,
    openPoCount: 0,
    spendINR: 0,
    ppvINR: 0,
    emergCount: 0,
    emergSpendINR: 0,
    otifYes: 0,
    otifDen: 0,
    deliveredQty: 0,
    rejectedQty: 0,
    delaySum: 0,
    delayCnt: 0,
    invoicedINR: 0,
    outstandingINR: 0,
    overdueINR: 0,
    retentionINR: 0,
    discCount: 0,
    invCount: 0,
    auditCount: 0,
    auditScoreSum: 0,
    incidents: 0,
  });
}

const itemMap = new Map();
for (const m of materialsRaw) {
  itemMap.set(m.Item_ID, {
    id: m.Item_ID,
    name: m.Item_Name,
    category: m.Category,
    uom: m.Unit_Of_Measure,
    benchmarkPrice: +m.Benchmark_Unit_Price_INR || 0,
    gstPct: +m.GST_Rate_Pct || 18,
    stdLeadTime: +m.Standard_Lead_Time_Days || 7,
    poCount: 0,
    orderedQty: 0,
    deliveredQty: 0,
    rejectedQty: 0,
    spendINR: 0,
    ppvINR: 0,
    contractPriceSum: 0,
    actualPriceSum: 0,
    otifYes: 0,
    otifDen: 0,
    y2024Sum: 0,
    y2024Cnt: 0,
    y2025Sum: 0,
    y2025Cnt: 0,
    y2026Sum: 0,
    y2026Cnt: 0,
  });
}

const monthMap = new Map();
const catMap = new Map();
const regionMap = new Map();
const tierMap = new Map();
const defectMap = new Map();
const approvalMap = new Map();
const yearCatMap = new Map();
const mlBucketMap = new Map();
const cubeMap = new Map();
const poCategoryMap = new Map();
const monthlyCubeMap = new Map();
const ageingCubeMap = new Map();
const defectCubeMap = new Map();
const discCubeMap = new Map();
const auditCubeMap = new Map();
const approvalCubeMap = new Map();
const dayPoRaw = [];
const dayInvRaw = [];
const dayAudRaw = [];

function getCubeCell(ym, region, category, tier) {
  const key = `${ym}|${region}|${category}|${tier}`;
  if (!cubeMap.has(key)) {
    cubeMap.set(key, {
      ym,
      y: ym.slice(0, 4),
      r: region,
      c: category,
      t: tier,
      po: 0,
      sp: 0,
      ppv: 0,
      comp: 0,
      em: 0,
      emSp: 0,
      otY: 0,
      otD: 0,
      dlS: 0,
      dlC: 0,
      delQ: 0,
      rejQ: 0,
      qS: 0,
      qC: 0,
      mPo: 0,
      mDel: 0,
      mDlS: 0,
      mDlC: 0,
      mOtY: 0,
      mOtD: 0,
      nmPo: 0,
      nmDel: 0,
      nmDlS: 0,
      nmDlC: 0,
      nmOtY: 0,
      nmOtD: 0,
      inv: 0,
      invG: 0,
      invB: 0,
      paid: 0,
      out: 0,
      ovd: 0,
      ret: 0,
      tds: 0,
      disc: 0,
      dDayS: 0,
      dDayC: 0,
      cDayS: 0,
      cDayC: 0,
      dpoS: 0,
      dpoW: 0,
      msT: 0,
      msO: 0,
      msOvdCnt: 0,
      msOvdINR: 0,
      aud: 0,
      audP: 0,
      audS: 0,
      inc: 0,
    });
  }
  return cubeMap.get(key);
}

function getOrInit(map, key, factory) {
  if (!map.has(key)) map.set(key, factory());
  return map.get(key);
}

const MONSOON_MONTHS = new Set(['06', '07', '08', '09']);
const WEATHER_SENSITIVE = new Set([
  'Aggregates, Sand & Bricks',
  'Cement & Ready-Mix Concrete',
  'Civil & Earthwork Subcontractor',
]);

let totalPOSpend = 0;
let totalPPV = 0;
let compliantSpend = 0;
let emergCount = 0;
let emergSpend = 0;
let tier12Spend = 0;
let otifYes = 0;
let otifDen = 0;
let delaySum = 0;
let delayCnt = 0;
let totalDelivered = 0;
let totalRejected = 0;
let qualSum = 0;
let qualCnt = 0;

let monsoonPoCount = 0, monsoonDelayed = 0, monsoonDelaySum = 0, monsoonDelayCnt = 0, monsoonOtifYes = 0, monsoonOtifDen = 0;
let nonMonsoonPoCount = 0, nonMonsoonDelayed = 0, nonMonsoonDelaySum = 0, nonMonsoonDelayCnt = 0, nonMonsoonOtifYes = 0, nonMonsoonOtifDen = 0;

const highPpvPOs = [];
const emergencyPOs = [];

for (const p of posRaw) {
  const tot = +p.PO_Total_Amount_INR || 0;
  const pv = +p.Price_Variance_INR || 0;
  const oq = +p.Ordered_Qty || 0;
  const dq = +p.Delivered_Qty || 0;
  const rq = +p.Rejected_Qty || 0;
  const dd = +p.Delivery_Delay_Days;
  const qs = p.Quality_Score !== '' ? +p.Quality_Score : NaN;
  const isEmerg = p.Is_Emergency_Order === 'Yes';
  const ym = p.PO_Date.slice(0, 7);
  const year = p.PO_Date.slice(0, 4);
  const mm = p.PO_Date.slice(5, 7);
  const isMonsoon = MONSOON_MONTHS.has(mm);

  const v = vendorMap.get(p.Vendor_ID);
  const prj = projectMap.get(p.Project_ID);
  const itm = itemMap.get(p.Item_ID);
  const region = v?.region || prj?.region || 'West';
  const tier = v?.tier || 'Tier-3 Standard';

  totalPOSpend += tot;
  totalPPV += pv;
  if (pv <= 0) compliantSpend += tot;
  if (isEmerg) {
    emergCount++;
    emergSpend += tot;
  }
  if (tier === 'Tier-1 Strategic' || tier === 'Tier-2 Preferred') tier12Spend += tot;
  if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
    otifDen++;
    if (p.OTIF_Flag === 'Yes') otifYes++;
  }
  if (!isNaN(dd) && dd > 0) {
    delaySum += dd;
    delayCnt++;
  }
  totalDelivered += dq;
  totalRejected += rq;
  if ((p.PO_Status === 'Closed - Fulfilled' || p.PO_Status === 'Partially Fulfilled') && !isNaN(qs)) {
    qualSum += qs;
    qualCnt++;
  }

  // Monsoon vs non-monsoon
  if (isMonsoon) {
    monsoonPoCount++;
    if (!isNaN(dd) && dd > 0) {
      monsoonDelayed++;
      monsoonDelaySum += dd;
      monsoonDelayCnt++;
    }
    if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
      monsoonOtifDen++;
      if (p.OTIF_Flag === 'Yes') monsoonOtifYes++;
    }
  } else {
    nonMonsoonPoCount++;
    if (!isNaN(dd) && dd > 0) {
      nonMonsoonDelayed++;
      nonMonsoonDelaySum += dd;
      nonMonsoonDelayCnt++;
    }
    if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
      nonMonsoonOtifDen++;
      if (p.OTIF_Flag === 'Yes') nonMonsoonOtifYes++;
    }
  }

  // Vendor agg
  if (v) {
    v.poCount++;
    v.spendINR += tot;
    v.ppvINR += pv;
    if (pv <= 0) v.compliantSpendINR += tot;
    if (isEmerg) { v.emergCount++; v.emergSpendINR += tot; }
    if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
      v.otifDen++;
      if (p.OTIF_Flag === 'Yes') v.otifYes++;
    }
    if (!isNaN(dd) && dd > 0) { v.delaySum += dd; v.delayCnt++; }
    v.deliveredQty += dq;
    v.rejectedQty += rq;
    if ((p.PO_Status === 'Closed - Fulfilled' || p.PO_Status === 'Partially Fulfilled') && !isNaN(qs)) {
      v.qualitySum += qs;
      v.qualityCnt++;
    }
  }

  // Project agg
  if (prj) {
    prj.poCount++;
    if (p.PO_Status === 'Open - In Transit' || p.PO_Status === 'Partially Fulfilled') prj.openPoCount++;
    prj.spendINR += tot;
    prj.ppvINR += pv;
    if (isEmerg) { prj.emergCount++; prj.emergSpendINR += tot; }
    if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
      prj.otifDen++;
      if (p.OTIF_Flag === 'Yes') prj.otifYes++;
    }
    prj.deliveredQty += dq;
    prj.rejectedQty += rq;
    if (!isNaN(dd) && dd > 0) { prj.delaySum += dd; prj.delayCnt++; }
  }

  // Item agg
  if (itm) {
    itm.poCount++;
    itm.orderedQty += oq;
    itm.deliveredQty += dq;
    itm.rejectedQty += rq;
    itm.spendINR += tot;
    itm.ppvINR += pv;
    itm.contractPriceSum += (+p.Contract_Unit_Price_INR || 0);
    itm.actualPriceSum += (+p.Actual_Unit_Price_INR || 0);
    if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
      itm.otifDen++;
      if (p.OTIF_Flag === 'Yes') itm.otifYes++;
    }
    const ap = +p.Actual_Unit_Price_INR || 0;
    if (ap > 0) {
      if (year === '2024') { itm.y2024Sum += ap; itm.y2024Cnt++; }
      else if (year === '2025') { itm.y2025Sum += ap; itm.y2025Cnt++; }
      else if (year === '2026') { itm.y2026Sum += ap; itm.y2026Cnt++; }
    }
  }

  // Monthly agg
  const mObj = getOrInit(monthMap, ym, () => ({
    ym,
    year,
    isMonsoon,
    poCount: 0,
    spendINR: 0,
    ppvINR: 0,
    emergCount: 0,
    emergSpendINR: 0,
    otifYes: 0,
    otifDen: 0,
    delaySum: 0,
    delayCnt: 0,
    deliveredQty: 0,
    rejectedQty: 0,
    invoicedINR: 0,
    paidINR: 0,
    overdueINR: 0,
    retentionINR: 0,
    discCount: 0,
    invCount: 0,
    auditCount: 0,
    auditScoreSum: 0,
    incidents: 0,
  }));
  mObj.poCount++;
  mObj.spendINR += tot;
  mObj.ppvINR += pv;
  if (isEmerg) { mObj.emergCount++; mObj.emergSpendINR += tot; }
  if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
    mObj.otifDen++;
    if (p.OTIF_Flag === 'Yes') mObj.otifYes++;
  }
  if (!isNaN(dd) && dd > 0) { mObj.delaySum += dd; mObj.delayCnt++; }
  mObj.deliveredQty += dq;
  mObj.rejectedQty += rq;

  // Category agg
  const cObj = getOrInit(catMap, p.Category, () => ({
    category: p.Category,
    weatherSensitive: WEATHER_SENSITIVE.has(p.Category),
    poCount: 0,
    spendINR: 0,
    ppvINR: 0,
    compliantSpendINR: 0,
    emergCount: 0,
    emergSpendINR: 0,
    otifYes: 0,
    otifDen: 0,
    delaySum: 0,
    delayCnt: 0,
    monsoonDelaySum: 0,
    monsoonDelayCnt: 0,
    nonMonsoonDelaySum: 0,
    nonMonsoonDelayCnt: 0,
    deliveredQty: 0,
    rejectedQty: 0,
    qualSum: 0,
    qualCnt: 0,
    vendorIds: new Set(),
    unitPrice2024Sum: 0,
    unitPrice2024Cnt: 0,
    unitPrice2025Sum: 0,
    unitPrice2025Cnt: 0,
    unitPrice2026Sum: 0,
    unitPrice2026Cnt: 0,
  }));
  cObj.poCount++;
  cObj.spendINR += tot;
  cObj.ppvINR += pv;
  if (pv <= 0) cObj.compliantSpendINR += tot;
  if (isEmerg) { cObj.emergCount++; cObj.emergSpendINR += tot; }
  if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
    cObj.otifDen++;
    if (p.OTIF_Flag === 'Yes') cObj.otifYes++;
  }
  if (!isNaN(dd) && dd > 0) {
    cObj.delaySum += dd; cObj.delayCnt++;
    if (isMonsoon) { cObj.monsoonDelaySum += dd; cObj.monsoonDelayCnt++; }
    else { cObj.nonMonsoonDelaySum += dd; cObj.nonMonsoonDelayCnt++; }
  }
  cObj.deliveredQty += dq;
  cObj.rejectedQty += rq;
  if (!isNaN(qs)) { cObj.qualSum += qs; cObj.qualCnt++; }
  cObj.vendorIds.add(p.Vendor_ID);
  const up = +p.Actual_Unit_Price_INR || 0;
  const cp = +p.Contract_Unit_Price_INR || 1;
  const priceRatio = up / cp;
  if (year === '2024') { cObj.unitPrice2024Sum += priceRatio; cObj.unitPrice2024Cnt++; }
  else if (year === '2025') { cObj.unitPrice2025Sum += priceRatio; cObj.unitPrice2025Cnt++; }
  else if (year === '2026') { cObj.unitPrice2026Sum += priceRatio; cObj.unitPrice2026Cnt++; }

  // Year x Category
  const ycKey = `${year}|${p.Category}`;
  const ycObj = getOrInit(yearCatMap, ycKey, () => ({ year, category: p.Category, spendINR: 0, ppvINR: 0, poCount: 0 }));
  ycObj.spendINR += tot;
  ycObj.ppvINR += pv;
  ycObj.poCount++;

  // Region agg
  const rObj = getOrInit(regionMap, region, () => ({
    region,
    poCount: 0,
    spendINR: 0,
    ppvINR: 0,
    emergCount: 0,
    otifYes: 0,
    otifDen: 0,
    delaySum: 0,
    delayCnt: 0,
    monsoonDelaySum: 0,
    monsoonDelayCnt: 0,
    nonMonsoonDelaySum: 0,
    nonMonsoonDelayCnt: 0,
    deliveredQty: 0,
    rejectedQty: 0,
    invoicedINR: 0,
    outstandingINR: 0,
    overdueINR: 0,
    retentionINR: 0,
  }));
  rObj.poCount++;
  rObj.spendINR += tot;
  rObj.ppvINR += pv;
  if (isEmerg) rObj.emergCount++;
  if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
    rObj.otifDen++;
    if (p.OTIF_Flag === 'Yes') rObj.otifYes++;
  }
  if (!isNaN(dd) && dd > 0) {
    rObj.delaySum += dd; rObj.delayCnt++;
    if (isMonsoon) { rObj.monsoonDelaySum += dd; rObj.monsoonDelayCnt++; }
    else { rObj.nonMonsoonDelaySum += dd; rObj.nonMonsoonDelayCnt++; }
  }
  rObj.deliveredQty += dq;
  rObj.rejectedQty += rq;

  // Tier agg
  const tObj = getOrInit(tierMap, tier, () => ({
    tier,
    poCount: 0,
    spendINR: 0,
    ppvINR: 0,
    emergCount: 0,
    otifYes: 0,
    otifDen: 0,
    delaySum: 0,
    delayCnt: 0,
    deliveredQty: 0,
    rejectedQty: 0,
    qualSum: 0,
    qualCnt: 0,
    priceVarPctSum: 0,
  }));
  tObj.poCount++;
  tObj.spendINR += tot;
  tObj.ppvINR += pv;
  if (isEmerg) tObj.emergCount++;
  if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
    tObj.otifDen++;
    if (p.OTIF_Flag === 'Yes') tObj.otifYes++;
  }
  if (!isNaN(dd) && dd > 0) { tObj.delaySum += dd; tObj.delayCnt++; }
  tObj.deliveredQty += dq;
  tObj.rejectedQty += rq;
  if (!isNaN(qs)) { tObj.qualSum += qs; tObj.qualCnt++; }
  tObj.priceVarPctSum += ((up - cp) / cp) * 100;

  // Defect Reason
  if (p.Defect_Reason && p.Defect_Reason !== 'None') {
    const dObj = getOrInit(defectMap, p.Defect_Reason, () => ({ reason: p.Defect_Reason, poCount: 0, rejectedQty: 0, spendAffectedINR: 0 }));
    dObj.poCount++;
    dObj.rejectedQty += rq;
    dObj.spendAffectedINR += tot;
  }

  // Approval Level
  const aLvl = p.Approval_Level || 'Site Manager';
  const apObj = getOrInit(approvalMap, aLvl, () => ({ level: aLvl, poCount: 0, spendINR: 0, ppvINR: 0, emergCount: 0 }));
  apObj.poCount++;
  apObj.spendINR += tot;
  apObj.ppvINR += pv;
  if (isEmerg) apObj.emergCount++;

  // ML Delay Matrix bucket: Tier | Monsoon | Emergency | Category
  const mlKey = `${tier}|${isMonsoon ? 'M' : 'N'}|${isEmerg ? 'E' : 'P'}|${p.Category}`;
  const mlObj = getOrInit(mlBucketMap, mlKey, () => ({ key: mlKey, total: 0, delayed: 0, delaySum: 0 }));
  if (p.OTIF_Flag !== 'N/A' && p.PO_Status !== 'Cancelled') {
    mlObj.total++;
    if (!isNaN(dd) && dd > 0) {
      mlObj.delayed++;
      mlObj.delaySum += dd;
    }
  }

  poCategoryMap.set(p.PO_ID, p.Category);
  const cell = getCubeCell(ym, region, p.Category, tier);
  cell.po++;
  cell.sp += tot;
  cell.ppv += pv;
  if (pv <= 0) cell.comp += tot;
  if (isEmerg) { cell.em++; cell.emSp += tot; }
  if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
    cell.otD++;
    if (p.OTIF_Flag === 'Yes') cell.otY++;
  }
  if (!isNaN(dd) && dd > 0) { cell.dlS += dd; cell.dlC++; }
  cell.delQ += dq;
  cell.rejQ += rq;
  if ((p.PO_Status === 'Closed - Fulfilled' || p.PO_Status === 'Partially Fulfilled') && !isNaN(qs)) {
    cell.qS += qs;
    cell.qC++;
  }
  if (isMonsoon) {
    cell.mPo++;
    if (!isNaN(dd) && dd > 0) { cell.mDel++; cell.mDlS += dd; cell.mDlC++; }
    if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
      cell.mOtD++;
      if (p.OTIF_Flag === 'Yes') cell.mOtY++;
    }
  } else {
    cell.nmPo++;
    if (!isNaN(dd) && dd > 0) { cell.nmDel++; cell.nmDlS += dd; cell.nmDlC++; }
    if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
      cell.nmOtD++;
      if (p.OTIF_Flag === 'Yes') cell.nmOtY++;
    }
  }

  // Monthly sub-cube (ym | region | category | tier)
  const mcKey = `${ym}|${region}|${p.Category}|${tier}`;
  const mcCell = getOrInit(monthlyCubeMap, mcKey, () => ({
    ym, y: year, r: region, c: p.Category, t: tier, sp: 0, emSp: 0, otY: 0, otD: 0,
  }));
  mcCell.sp += tot;
  if (isEmerg) mcCell.emSp += tot;
  if (p.OTIF_Flag === 'Yes' || p.OTIF_Flag === 'No') {
    mcCell.otD++;
    if (p.OTIF_Flag === 'Yes') mcCell.otY++;
  }

  // Defect sub-cube
  if (p.Defect_Reason && p.Defect_Reason !== 'None') {
    const dfKey = `${ym}|${region}|${p.Category}|${tier}|${p.Defect_Reason}`;
    const dfCell = getOrInit(defectCubeMap, dfKey, () => ({
      ym, r: region, c: p.Category, t: tier, k: p.Defect_Reason, cnt: 0, qty: 0,
    }));
    dfCell.cnt++;
    dfCell.qty += rq;
  }

  // Approval sub-cube
  const apKey = `${ym}|${region}|${p.Category}|${tier}|${aLvl}`;
  const apC = getOrInit(approvalCubeMap, apKey, () => ({
    ym, r: region, c: p.Category, t: tier, k: aLvl, cnt: 0, sp: 0, ppv: 0, em: 0,
  }));
  apC.cnt++;
  apC.sp += tot;
  apC.ppv += pv;
  if (isEmerg) apC.em++;

  const otfCode = p.OTIF_Flag === 'Yes' ? 1 : p.OTIF_Flag === 'No' ? 0 : -1;
  const qScored = (p.PO_Status === 'Closed - Fulfilled' || p.PO_Status === 'Partially Fulfilled') && !isNaN(qs);
  dayPoRaw.push({
    date: p.PO_Date,
    r: region,
    c: p.Category,
    t: tier,
    sp: Math.round(tot),
    ppv: Math.round(pv),
    comp: pv <= 0 ? 1 : 0,
    em: isEmerg ? 1 : 0,
    ot: otfCode,
    dl: !isNaN(dd) && dd > 0 ? r1(dd) : 0,
    delQ: r2(dq),
    rejQ: r2(rq),
    q: qScored ? r1(qs) : -1,
    def: p.Defect_Reason && p.Defect_Reason !== 'None' ? p.Defect_Reason : null,
    app: aLvl,
  });

  // Top exceptions
  if (pv > 200000) {
    highPpvPOs.push({
      poId: p.PO_ID,
      date: p.PO_Date,
      year,
      region,
      vendorId: p.Vendor_ID,
      vendorName: v?.name || p.Vendor_ID,
      vendorTier: tier,
      projectId: p.Project_ID,
      category: p.Category,
      itemName: itm?.name || p.Item_ID,
      spendINR: r2(tot),
      ppvINR: r2(pv),
      isEmergency: isEmerg,
      approvalLevel: aLvl,
      buyer: p.Buyer_Name,
      delayDays: isNaN(dd) ? 0 : dd,
    });
  }
  if (isEmerg && tot > 1000000) {
    emergencyPOs.push({
      poId: p.PO_ID,
      date: p.PO_Date,
      year,
      region,
      vendorTier: tier,
      vendorId: p.Vendor_ID,
      vendorName: v?.name || p.Vendor_ID,
      projectId: p.Project_ID,
      category: p.Category,
      spendINR: r2(tot),
      ppvINR: r2(pv),
      approvalLevel: aLvl,
      buyer: p.Buyer_Name,
    });
  }
}

// Process Invoices
const ageingMap = new Map();
const discReasonMap = new Map();
let totalInvGross = 0;
let totalInvBase = 0;
let totalRetention = 0;
let totalTDS = 0;
let totalPaid = 0;
let totalOutstanding = 0;
let overdueOutstanding = 0;
let discCount = 0;
let paidWeightedDays = 0;
let paidSumForDPO = 0;
let msmeTotalInv = 0;
let msmeOnTimeInv = 0;
let msmeOverdueInv = 0;
let msmeOverdueAmt = 0;
let discDaysSum = 0, discDaysCnt = 0, cleanDaysSum = 0, cleanDaysCnt = 0;

const invoiceExceptions = [];

for (const inv of invoicesRaw) {
  const base = +inv.Invoice_Base_Amount_INR || 0;
  const gross = +inv.Invoice_Gross_Amount_INR || 0;
  const ret = +inv.Retention_Held_INR || 0;
  const tds = +inv.TDS_Deducted_INR || 0;
  const paid = +inv.Paid_Amount_INR || 0;
  const out = +inv.Outstanding_Amount_INR || 0;
  const overdueDays = +inv.Overdue_Days || 0;
  const dtp = inv.Days_To_Pay !== '' ? +inv.Days_To_Pay : NaN;
  const isDisc = inv.Invoice_Discrepancy_Flag === 'Yes';
  const ym = inv.Invoice_Date.slice(0, 7);

  const v = vendorMap.get(inv.Vendor_ID);
  const prj = projectMap.get(inv.Project_ID);
  const region = v?.region || prj?.region || 'West';

  totalInvBase += base;
  totalInvGross += gross;
  totalRetention += ret;
  totalTDS += tds;
  totalPaid += paid;
  totalOutstanding += out;
  if (overdueDays > 0) overdueOutstanding += out;
  if (isDisc) discCount++;

  if (paid > 0 && !isNaN(dtp)) {
    paidWeightedDays += paid * dtp;
    paidSumForDPO += paid;
  }
  if (!isNaN(dtp)) {
    if (isDisc) { discDaysSum += dtp; discDaysCnt++; }
    else { cleanDaysSum += dtp; cleanDaysCnt++; }
  }

  const isMsme = v?.msme === true;
  if (isMsme) {
    msmeTotalInv++;
    if (inv.Payment_Status === 'Paid' && !isNaN(dtp) && dtp <= 45) msmeOnTimeInv++;
    if (out > 0 && overdueDays > 0) {
      msmeOverdueInv++;
      msmeOverdueAmt += out;
    }
  }

  if (v) {
    v.invCount++;
    v.invoicedINR += gross;
    v.paidINR += paid;
    v.outstandingINR += out;
    if (overdueDays > 0) v.overdueINR += out;
    v.retentionINR += ret;
    if (isDisc) v.discCount++;
    if (paid > 0 && !isNaN(dtp)) { v.dpoWeightedSum += paid * dtp; v.dpoWeightDen += paid; }
    if (v.msme) {
      v.msmeTotal++;
      if (inv.Payment_Status === 'Paid' && !isNaN(dtp) && dtp <= 45) v.msmeOnTime++;
    }
  }

  if (prj) {
    prj.invCount++;
    prj.invoicedINR += gross;
    prj.outstandingINR += out;
    if (overdueDays > 0) prj.overdueINR += out;
    prj.retentionINR += ret;
    if (isDisc) prj.discCount++;
  }

  const mObj = monthMap.get(ym);
  if (mObj) {
    mObj.invCount++;
    mObj.invoicedINR += gross;
    mObj.paidINR += paid;
    if (overdueDays > 0) mObj.overdueINR += out;
    mObj.retentionINR += ret;
    if (isDisc) mObj.discCount++;
  }

  const rObj = regionMap.get(region);
  if (rObj) {
    rObj.invoicedINR += gross;
    rObj.outstandingINR += out;
    if (overdueDays > 0) rObj.overdueINR += out;
    rObj.retentionINR += ret;
  }

  const invYear = inv.Invoice_Date.slice(0, 4);
  const invCat = poCategoryMap.get(inv.PO_ID) || v?.category || 'Civil & Earthwork Subcontractor';
  const invTier = v?.tier || 'Tier-3 Standard';
  const invCell = getCubeCell(ym, region, invCat, invTier);
  invCell.inv++;
  invCell.invG += gross;
  invCell.invB += base;
  invCell.paid += paid;
  invCell.out += out;
  if (overdueDays > 0) invCell.ovd += out;
  invCell.ret += ret;
  invCell.tds += tds;
  if (isDisc) invCell.disc++;
  if (!isNaN(dtp)) {
    if (isDisc) { invCell.dDayS += dtp; invCell.dDayC++; }
    else { invCell.cDayS += dtp; invCell.cDayC++; }
  }
  if (paid > 0 && !isNaN(dtp)) { invCell.dpoS += paid * dtp; invCell.dpoW += paid; }
  if (isMsme) {
    invCell.msT++;
    if (inv.Payment_Status === 'Paid' && !isNaN(dtp) && dtp <= 45) invCell.msO++;
    if (out > 0 && overdueDays > 0) { invCell.msOvdCnt++; invCell.msOvdINR += out; }
  }

  const bucket = inv.Ageing_Bucket || 'Not Due';
  const agObj = getOrInit(ageingMap, bucket, () => ({ bucket, count: 0, grossINR: 0, outstandingINR: 0, msmeOutstandingINR: 0 }));
  agObj.count++;
  agObj.grossINR += gross;
  agObj.outstandingINR += out;
  if (isMsme) agObj.msmeOutstandingINR += out;

  const agKey = `${ym}|${region}|${invCat}|${invTier}|${bucket}`;
  const agC = getOrInit(ageingCubeMap, agKey, () => ({
    ym, r: region, c: invCat, t: invTier, k: bucket, cnt: 0, out: 0, msOut: 0,
  }));
  agC.cnt++;
  agC.out += out;
  if (isMsme) agC.msOut += out;

  if (isDisc && inv.Discrepancy_Reason && inv.Discrepancy_Reason !== 'None') {
    const drObj = getOrInit(discReasonMap, inv.Discrepancy_Reason, () => ({ reason: inv.Discrepancy_Reason, count: 0, grossINR: 0, outstandingINR: 0 }));
    drObj.count++;
    drObj.grossINR += gross;
    drObj.outstandingINR += out;

    const drKey = `${ym}|${region}|${invCat}|${invTier}|${inv.Discrepancy_Reason}`;
    const drC = getOrInit(discCubeMap, drKey, () => ({
      ym, r: region, c: invCat, t: invTier, k: inv.Discrepancy_Reason, cnt: 0, out: 0,
    }));
    drC.cnt++;
    drC.out += out;
  }

  dayInvRaw.push({
    date: inv.Invoice_Date,
    r: region,
    c: invCat,
    t: invTier,
    gross: Math.round(gross),
    base: Math.round(base),
    paid: Math.round(paid),
    out: Math.round(out),
    ovd: overdueDays > 0 ? 1 : 0,
    ret: Math.round(ret),
    tds: Math.round(tds),
    disc: isDisc ? 1 : 0,
    dtp: !isNaN(dtp) ? Math.round(dtp) : -1,
    msme: isMsme ? 1 : 0,
    ag: bucket,
    discReason: isDisc && inv.Discrepancy_Reason && inv.Discrepancy_Reason !== 'None' ? inv.Discrepancy_Reason : null,
  });

  if ((isDisc || (isMsme && overdueDays > 15)) && out > 0) {
    invoiceExceptions.push({
      invoiceId: inv.Invoice_ID,
      poId: inv.PO_ID,
      year: invYear,
      region,
      category: invCat,
      vendorTier: invTier,
      vendorId: inv.Vendor_ID,
      vendorName: v?.name || inv.Vendor_ID,
      msme: isMsme,
      projectId: inv.Project_ID,
      invoiceDate: inv.Invoice_Date,
      dueDate: inv.Due_Date,
      grossINR: r2(gross),
      outstandingINR: r2(out),
      overdueDays,
      status: inv.Payment_Status,
      discrepancy: isDisc,
      reason: inv.Discrepancy_Reason,
    });
  }
}

// Process Audits
let totalAuditPass = 0;
let totalIncidents = 0;
let totalAuditScoreSum = 0;
const auditOutcomeMap = new Map();
const highRiskAudits = [];

for (const a of auditsRaw) {
  const sScore = +a.Safety_Compliance_Score || 0;
  const qScore = +a.Quality_Control_Score || 0;
  const rScore = +a.Responsiveness_Score || 0;
  const dScore = +a.Documentation_Compliance_Score || 0;
  const oScore = +a.Overall_Audit_Score || 0;
  const inc = +a.Safety_Incidents_Reported || 0;
  const ym = a.Audit_Date.slice(0, 7);

  if (a.Audit_Outcome === 'Pass - Preferred') totalAuditPass++;
  totalIncidents += inc;
  totalAuditScoreSum += oScore;

  const aoObj = getOrInit(auditOutcomeMap, a.Audit_Outcome, () => ({ outcome: a.Audit_Outcome, count: 0, incidents: 0, avgScoreSum: 0 }));
  aoObj.count++;
  aoObj.incidents += inc;
  aoObj.avgScoreSum += oScore;

  const v = vendorMap.get(a.Vendor_ID);
  if (v) {
    v.auditCount++;
    v.safetySum += sScore;
    v.auditQualSum += qScore;
    v.respSum += rScore;
    v.docsSum += dScore;
    v.overallAuditSum += oScore;
    v.incidents += inc;
    if (a.Audit_Outcome === 'Pass - Preferred') v.auditPassCount++;
    if (a.Audit_Outcome === 'Fail - Warning Issued') v.auditFailCount++;
  }

  const prj = projectMap.get(a.Project_ID);
  if (prj) {
    prj.auditCount++;
    prj.auditScoreSum += oScore;
    prj.incidents += inc;
  }

  const mObj = monthMap.get(ym);
  if (mObj) {
    mObj.auditCount++;
    mObj.auditScoreSum += oScore;
    mObj.incidents += inc;
  }

  const audReg = v?.region || 'West';
  const audCat = v?.category || 'Civil & Earthwork Subcontractor';
  const audTier = v?.tier || 'Tier-3 Standard';
  const audCell = getCubeCell(ym, audReg, audCat, audTier);
  audCell.aud++;
  if (a.Audit_Outcome === 'Pass - Preferred') audCell.audP++;
  audCell.audS += oScore;
  audCell.inc += inc;

  const auKey = `${ym}|${audReg}|${audCat}|${audTier}|${a.Audit_Outcome}`;
  const auC = getOrInit(auditCubeMap, auKey, () => ({
    ym, r: audReg, c: audCat, t: audTier, k: a.Audit_Outcome, cnt: 0, inc: 0,
  }));
  auC.cnt++;
  auC.inc += inc;

  dayAudRaw.push({
    date: a.Audit_Date,
    r: audReg,
    c: audCat,
    t: audTier,
    pass: a.Audit_Outcome === 'Pass - Preferred' ? 1 : 0,
    score: r1(oScore),
    inc,
    outcome: a.Audit_Outcome,
  });

  if (oScore < 60 || inc >= 2) {
    highRiskAudits.push({
      auditId: a.Audit_ID,
      date: a.Audit_Date,
      vendorId: a.Vendor_ID,
      vendorName: v?.name || a.Vendor_ID,
      projectId: a.Project_ID,
      safetyScore: sScore,
      qualityScore: qScore,
      overallScore: oScore,
      incidents: inc,
      outcome: a.Audit_Outcome,
    });
  }
}

// Finalize Vendors with Composite Scorecard Formula from BRD Section 3.1
const vendorsList = Array.from(vendorMap.values()).map((v) => {
  const otifPct = v.otifDen > 0 ? (v.otifYes / v.otifDen) * 100 : 75;
  const avgQual = v.qualityCnt > 0 ? v.qualitySum / v.qualityCnt : 75;
  const priceAdherence = v.spendINR > 0 ? Math.max(0, Math.min(100, 100 - (Math.max(0, v.ppvINR) / v.spendINR) * 400)) : 80;
  const avgAudit = v.auditCount > 0 ? v.overallAuditSum / v.auditCount : 75;
  const compositeScore = r1(0.30 * otifPct + 0.25 * avgQual + 0.25 * priceAdherence + 0.20 * avgAudit);

  let governanceBand = 'Preferred Partner';
  if (compositeScore < 55) governanceBand = 'Auto-Hold & Blacklist Review';
  else if (compositeScore < 70) governanceBand = 'Conditional Watchlist';
  else if (compositeScore < 85) governanceBand = 'Standard Active';

  const fr08Alert = v.status === 'Blacklisted' || avgAudit < 65 || v.incidents >= 10;

  return {
    id: v.id,
    name: v.name,
    category: v.category,
    tier: v.tier,
    city: v.city,
    state: v.state,
    region: v.region,
    paymentTerms: v.paymentTerms,
    iso9001: v.iso9001,
    msme: v.msme,
    riskRating: v.riskRating,
    status: v.status,
    annualCapacityCr: v.annualCapacityCr,
    poCount: v.poCount,
    spendCr: toCr(v.spendINR),
    spendINR: r2(v.spendINR),
    ppvCr: toCr(v.ppvINR),
    ppvINR: r2(v.ppvINR),
    contractCompliancePct: v.spendINR > 0 ? r1((v.compliantSpendINR / v.spendINR) * 100) : 0,
    emergCount: v.emergCount,
    emergPct: v.poCount > 0 ? r1((v.emergCount / v.poCount) * 100) : 0,
    otifPct: r1(otifPct),
    avgDelayDays: v.delayCnt > 0 ? r1(v.delaySum / v.delayCnt) : 0,
    rejRatePct: v.deliveredQty > 0 ? r2((v.rejectedQty / v.deliveredQty) * 100) : 0,
    avgQuality: r1(avgQual),
    priceAdherence: r1(priceAdherence),
    invoicedCr: toCr(v.invoicedINR),
    outstandingCr: toCr(v.outstandingINR),
    overdueCr: toCr(v.overdueINR),
    retentionCr: toCr(v.retentionINR),
    discRatePct: v.invCount > 0 ? r1((v.discCount / v.invCount) * 100) : 0,
    dpo: v.dpoWeightDen > 0 ? r1(v.dpoWeightedSum / v.dpoWeightDen) : 0,
    msmeOnTimePct: v.msmeTotal > 0 ? r1((v.msmeOnTime / v.msmeTotal) * 100) : null,
    auditCount: v.auditCount,
    avgSafetyScore: v.auditCount > 0 ? r1(v.safetySum / v.auditCount) : 0,
    avgAuditScore: r1(avgAudit),
    incidents: v.incidents,
    compositeScore,
    governanceBand,
    fr08Alert,
  };
}).sort((a, b) => b.spendINR - a.spendINR);

// Add Pareto Cumulative Spend %
let cumSpend = 0;
for (let i = 0; i < vendorsList.length; i++) {
  cumSpend += vendorsList[i].spendINR;
  vendorsList[i].spendSharePct = r2((vendorsList[i].spendINR / totalPOSpend) * 100);
  vendorsList[i].cumSpendPct = r1((cumSpend / totalPOSpend) * 100);
  vendorsList[i].rank = i + 1;
}

const projectsList = Array.from(projectMap.values()).map((p) => ({
  id: p.id,
  name: p.name,
  type: p.type,
  city: p.city,
  state: p.state,
  region: p.region,
  manager: p.manager,
  budgetCr: p.budgetCr,
  startDate: p.startDate,
  plannedEndDate: p.plannedEndDate,
  status: p.status,
  poCount: p.poCount,
  openPoCount: p.openPoCount,
  spendCr: toCr(p.spendINR),
  budgetBurnPct: p.budgetINR > 0 ? r1((p.spendINR / p.budgetINR) * 100) : 0,
  ppvCr: toCr(p.ppvINR),
  emergPct: p.poCount > 0 ? r1((p.emergCount / p.poCount) * 100) : 0,
  otifPct: p.otifDen > 0 ? r1((p.otifYes / p.otifDen) * 100) : 0,
  rejRatePct: p.deliveredQty > 0 ? r2((p.rejectedQty / p.deliveredQty) * 100) : 0,
  avgDelayDays: p.delayCnt > 0 ? r1(p.delaySum / p.delayCnt) : 0,
  invoicedCr: toCr(p.invoicedINR),
  outstandingCr: toCr(p.outstandingINR),
  overdueCr: toCr(p.overdueINR),
  retentionCr: toCr(p.retentionINR),
  discRatePct: p.invCount > 0 ? r1((p.discCount / p.invCount) * 100) : 0,
  avgAuditScore: p.auditCount > 0 ? r1(p.auditScoreSum / p.auditCount) : 0,
  incidents: p.incidents,
})).sort((a, b) => b.spendCr - a.spendCr);

const materialsList = Array.from(itemMap.values()).map((m) => {
  const avg2024 = m.y2024Cnt > 0 ? m.y2024Sum / m.y2024Cnt : m.benchmarkPrice;
  const avg2025 = m.y2025Cnt > 0 ? m.y2025Sum / m.y2025Cnt : avg2024;
  const avg2026 = m.y2026Cnt > 0 ? m.y2026Sum / m.y2026Cnt : avg2025;
  const inflPct = avg2024 > 0 ? ((avg2026 - avg2024) / avg2024) * 100 : 0;
  const cagr = avg2024 > 0 ? Math.pow(avg2026 / avg2024, 0.5) - 1 : 0;
  return {
    id: m.id,
    name: m.name,
    category: m.category,
    uom: m.uom,
    benchmarkPrice: r2(m.benchmarkPrice),
    gstPct: m.gstPct,
    stdLeadTime: m.stdLeadTime,
    poCount: m.poCount,
    orderedQty: Math.round(m.orderedQty),
    spendCr: toCr(m.spendINR),
    ppvCr: toCr(m.ppvINR),
    avgContractPrice: m.poCount > 0 ? r2(m.contractPriceSum / m.poCount) : m.benchmarkPrice,
    avgActualPrice: m.poCount > 0 ? r2(m.actualPriceSum / m.poCount) : m.benchmarkPrice,
    avg2024: r2(avg2024),
    avg2025: r2(avg2025),
    avg2026: r2(avg2026),
    forecast2027: r2(avg2026 * (1 + Math.max(-0.05, Math.min(0.18, cagr)))),
    inflation24to26Pct: r1(inflPct),
    rejRatePct: m.deliveredQty > 0 ? r2((m.rejectedQty / m.deliveredQty) * 100) : 0,
    otifPct: m.otifDen > 0 ? r1((m.otifYes / m.otifDen) * 100) : 0,
  };
}).sort((a, b) => b.spendCr - a.spendCr);

const monthlySeries = Array.from(monthMap.values())
  .sort((a, b) => a.ym.localeCompare(b.ym))
  .map((m) => ({
    ym: m.ym,
    year: m.year,
    isMonsoon: m.isMonsoon,
    poCount: m.poCount,
    spendCr: toCr(m.spendINR),
    ppvCr: toCr(m.ppvINR),
    emergSpendCr: toCr(m.emergSpendINR),
    emergPct: m.poCount > 0 ? r1((m.emergCount / m.poCount) * 100) : 0,
    otifPct: m.otifDen > 0 ? r1((m.otifYes / m.otifDen) * 100) : 0,
    avgDelayDays: m.delayCnt > 0 ? r1(m.delaySum / m.delayCnt) : 0,
    rejRatePct: m.deliveredQty > 0 ? r2((m.rejectedQty / m.deliveredQty) * 100) : 0,
    invoicedCr: toCr(m.invoicedINR),
    paidCr: toCr(m.paidINR),
    overdueCr: toCr(m.overdueINR),
    retentionCr: toCr(m.retentionINR),
    discRatePct: m.invCount > 0 ? r1((m.discCount / m.invCount) * 100) : 0,
    avgAuditScore: m.auditCount > 0 ? r1(m.auditScoreSum / m.auditCount) : 0,
    incidents: m.incidents,
  }));

const categories = Array.from(catMap.values())
  .map((c) => {
    const idx24 = c.unitPrice2024Cnt > 0 ? (c.unitPrice2024Sum / c.unitPrice2024Cnt) * 100 : 100;
    const idx25 = c.unitPrice2025Cnt > 0 ? (c.unitPrice2025Sum / c.unitPrice2025Cnt) * 100 : 100;
    const idx26 = c.unitPrice2026Cnt > 0 ? (c.unitPrice2026Sum / c.unitPrice2026Cnt) * 100 : 100;
    return {
      category: c.category,
      weatherSensitive: c.weatherSensitive,
      poCount: c.poCount,
      spendCr: toCr(c.spendINR),
      spendSharePct: r1((c.spendINR / totalPOSpend) * 100),
      ppvCr: toCr(c.ppvINR),
      contractCompliancePct: c.spendINR > 0 ? r1((c.compliantSpendINR / c.spendINR) * 100) : 0,
      emergPct: c.poCount > 0 ? r1((c.emergCount / c.poCount) * 100) : 0,
      emergSpendCr: toCr(c.emergSpendINR),
      otifPct: c.otifDen > 0 ? r1((c.otifYes / c.otifDen) * 100) : 0,
      avgDelayDays: c.delayCnt > 0 ? r1(c.delaySum / c.delayCnt) : 0,
      monsoonAvgDelay: c.monsoonDelayCnt > 0 ? r1(c.monsoonDelaySum / c.monsoonDelayCnt) : 0,
      nonMonsoonAvgDelay: c.nonMonsoonDelayCnt > 0 ? r1(c.nonMonsoonDelaySum / c.nonMonsoonDelayCnt) : 0,
      rejRatePct: c.deliveredQty > 0 ? r2((c.rejectedQty / c.deliveredQty) * 100) : 0,
      avgQuality: c.qualCnt > 0 ? r1(c.qualSum / c.qualCnt) : 0,
      vendorCount: c.vendorIds.size,
      priceIndex2024: r2(idx24),
      priceIndex2025: r2(idx25),
      priceIndex2026: r2(idx26),
    };
  })
  .sort((a, b) => b.spendCr - a.spendCr);

const regions = Array.from(regionMap.values()).map((r) => ({
  region: r.region,
  poCount: r.poCount,
  spendCr: toCr(r.spendINR),
  ppvCr: toCr(r.ppvINR),
  emergPct: r.poCount > 0 ? r1((r.emergCount / r.poCount) * 100) : 0,
  otifPct: r.otifDen > 0 ? r1((r.otifYes / r.otifDen) * 100) : 0,
  avgDelayDays: r.delayCnt > 0 ? r1(r.delaySum / r.delayCnt) : 0,
  monsoonAvgDelay: r.monsoonDelayCnt > 0 ? r1(r.monsoonDelaySum / r.monsoonDelayCnt) : 0,
  nonMonsoonAvgDelay: r.nonMonsoonDelayCnt > 0 ? r1(r.nonMonsoonDelaySum / r.nonMonsoonDelayCnt) : 0,
  rejRatePct: r.deliveredQty > 0 ? r2((r.rejectedQty / r.deliveredQty) * 100) : 0,
  invoicedCr: toCr(r.invoicedINR),
  outstandingCr: toCr(r.outstandingINR),
  overdueCr: toCr(r.overdueINR),
  retentionCr: toCr(r.retentionINR),
})).sort((a, b) => b.spendCr - a.spendCr);

const tiers = Array.from(tierMap.values()).map((t) => ({
  tier: t.tier,
  poCount: t.poCount,
  spendCr: toCr(t.spendINR),
  spendSharePct: r1((t.spendINR / totalPOSpend) * 100),
  ppvCr: toCr(t.ppvINR),
  emergPct: t.poCount > 0 ? r1((t.emergCount / t.poCount) * 100) : 0,
  otifPct: t.otifDen > 0 ? r1((t.otifYes / t.otifDen) * 100) : 0,
  avgDelayDays: t.delayCnt > 0 ? r1(t.delaySum / t.delayCnt) : 0,
  rejRatePct: t.deliveredQty > 0 ? r2((t.rejectedQty / t.deliveredQty) * 100) : 0,
  avgQuality: t.qualCnt > 0 ? r1(t.qualSum / t.qualCnt) : 0,
  avgPricePremiumPct: t.poCount > 0 ? r2(t.priceVarPctSum / t.poCount) : 0,
})).sort((a, b) => a.tier.localeCompare(b.tier));

const BUCKET_ORDER = ['Not Due', '1-30 Days Overdue', '31-60 Days Overdue', '61-90 Days Overdue', '90+ Days Overdue', 'Settled'];
const ageingBuckets = Array.from(ageingMap.values())
  .map((a) => ({
    bucket: a.bucket,
    count: a.count,
    grossCr: toCr(a.grossINR),
    outstandingCr: toCr(a.outstandingINR),
    msmeOutstandingCr: toCr(a.msmeOutstandingINR),
  }))
  .sort((a, b) => BUCKET_ORDER.indexOf(a.bucket) - BUCKET_ORDER.indexOf(b.bucket));

const defectReasons = Array.from(defectMap.values())
  .map((d) => ({
    reason: d.reason,
    poCount: d.poCount,
    rejectedQty: Math.round(d.rejectedQty),
    spendAffectedCr: toCr(d.spendAffectedINR),
  }))
  .sort((a, b) => b.rejectedQty - a.rejectedQty);

const discrepancyReasons = Array.from(discReasonMap.values())
  .map((d) => ({
    reason: d.reason,
    count: d.count,
    grossCr: toCr(d.grossINR),
    outstandingCr: toCr(d.outstandingINR),
  }))
  .sort((a, b) => b.count - a.count);

const approvalLevels = Array.from(approvalMap.values())
  .map((a) => ({
    level: a.level,
    poCount: a.poCount,
    spendCr: toCr(a.spendINR),
    ppvCr: toCr(a.ppvINR),
    emergPct: a.poCount > 0 ? r1((a.emergCount / a.poCount) * 100) : 0,
  }))
  .sort((a, b) => b.spendCr - a.spendCr);

const auditOutcomes = Array.from(auditOutcomeMap.values()).map((a) => ({
  outcome: a.outcome,
  count: a.count,
  pct: r1((a.count / auditsRaw.length) * 100),
  incidents: a.incidents,
  avgScore: a.count > 0 ? r1(a.avgScoreSum / a.count) : 0,
}));

const totalContractBudget = projectsList.reduce((acc, p) => acc + p.budgetCr, 0);

const mlMatrix = {};
for (const [k, v] of mlBucketMap.entries()) {
  if (v.total > 0) {
    mlMatrix[k] = {
      total: v.total,
      delayProbPct: r1((v.delayed / v.total) * 100),
      avgDelayDays: v.delayed > 0 ? r1(v.delaySum / v.delayed) : 0,
    };
  }
}

const top20PctCount = Math.ceil(vendorsList.length * 0.2);
const top20PctSpendShare = r1(vendorsList.slice(0, top20PctCount).reduce((s, v) => s + v.spendSharePct, 0));

const summary = {
  controlTotals: {
    recordsTotal: vendorsRaw.length + projectsRaw.length + materialsRaw.length + posRaw.length + invoicesRaw.length + auditsRaw.length,
    vendorCount: vendorsRaw.length,
    projectCount: projectsRaw.length,
    itemCount: materialsRaw.length,
    poCount: posRaw.length,
    invoiceCount: invoicesRaw.length,
    auditCount: auditsRaw.length,
    poSpendCr: toCr(totalPOSpend),
    invoicedCr: toCr(totalInvGross),
    paidCr: toCr(totalPaid),
    outstandingCr: toCr(totalOutstanding),
    retentionCr: toCr(totalRetention),
    tdsCr: toCr(totalTDS),
    totalBudgetCr: r2(totalContractBudget),
    top20VendorCount: top20PctCount,
    top20SpendSharePct: top20PctSpendShare,
  },
  kpis: [
    { id: 1, pillar: 'Spend & Cost', name: 'Purchase Price Variance (PPV)', value: toCr(totalPPV), display: `+₹${toCr(totalPPV)} Cr`, target: '≤ +₹3.50 Cr', brdBaseline: '+₹15.90 Cr', status: 'critical', cadence: 'Weekly', formula: 'SUM((Actual_Unit_Price - Contract_Unit_Price) * Ordered_Qty)' },
    { id: 2, pillar: 'Spend & Cost', name: 'Contract Compliance Rate', value: r1((compliantSpend / totalPOSpend) * 100), display: `${r1((compliantSpend / totalPOSpend) * 100)}%`, target: '≥ 88.0%', brdBaseline: '54.2%', status: 'warning', cadence: 'Monthly', formula: 'SUM(PO_Total WHERE Price_Variance ≤ 0) / SUM(PO_Total)' },
    { id: 3, pillar: 'Spend & Cost', name: 'Maverick / Emergency Spend %', value: r1((emergCount / posRaw.length) * 100), display: `${r1((emergCount / posRaw.length) * 100)}% (${r1((emergSpend / totalPOSpend) * 100)}% val)`, target: '≤ 4.0%', brdBaseline: '11.8%', status: 'critical', cadence: 'Weekly', formula: 'Emergency POs / Total POs (Value Share: ' + r1((emergSpend / totalPOSpend) * 100) + '%)' },
    { id: 4, pillar: 'Spend & Cost', name: 'Strategic Tier Consolidation', value: r1((tier12Spend / totalPOSpend) * 100), display: `${r1((tier12Spend / totalPOSpend) * 100)}%`, target: '≥ 82.0%', brdBaseline: '68.4%', status: 'warning', cadence: 'Quarterly', formula: 'SUM(PO_Total WHERE Tier IN (Tier-1, Tier-2)) / SUM(PO_Total)' },
    { id: 5, pillar: 'Vendor & Supply', name: 'On-Time In-Full (OTIF %)', value: r1((otifYes / otifDen) * 100), display: `${r1((otifYes / otifDen) * 100)}%`, target: '≥ 85.0%', brdBaseline: '63.5%', status: 'warning', cadence: 'Weekly', formula: 'COUNT(OTIF_Flag=Yes) / COUNT(OTIF_Flag != N/A)' },
    { id: 6, pillar: 'Vendor & Supply', name: 'Average Delivery Delay Days', value: r1(delaySum / delayCnt), display: `${r1(delaySum / delayCnt)} Days`, target: '≤ 2.5 Days', brdBaseline: '6.8 Days', status: 'critical', cadence: 'Weekly', formula: 'AVG(Delivery_Delay_Days WHERE Delivery_Delay_Days > 0)' },
    { id: 7, pillar: 'Vendor & Supply', name: 'Material Rejection Rate %', value: r2((totalRejected / totalDelivered) * 100), display: `${r2((totalRejected / totalDelivered) * 100)}%`, target: '≤ 0.25%', brdBaseline: '0.67%', status: 'critical', cadence: 'Monthly', formula: 'SUM(Rejected_Qty) / SUM(Delivered_Qty)' },
    { id: 8, pillar: 'Vendor & Supply', name: 'First-Pass Quality Score', value: r1(qualSum / qualCnt), display: `${r1(qualSum / qualCnt)} / 100`, target: '≥ 90.0 / 100', brdBaseline: '81.4 / 100', status: 'warning', cadence: 'Monthly', formula: 'AVG(Quality_Score) across closed & partially fulfilled POs' },
    { id: 9, pillar: 'AP & Cash Flow', name: 'Days Payable Outstanding (DPO)', value: r1(paidWeightedDays / paidSumForDPO), display: `${r1(paidWeightedDays / paidSumForDPO)} Days`, target: '42–48 Days', brdBaseline: '46.2 Days', status: 'warning', cadence: 'Monthly', formula: 'AVG(Days_To_Pay) weighted by Paid_Amount_INR' },
    { id: 10, pillar: 'AP & Cash Flow', name: 'Overdue AP Ratio %', value: r1((overdueOutstanding / totalOutstanding) * 100), display: `${r1((overdueOutstanding / totalOutstanding) * 100)}%`, target: '≤ 12.0%', brdBaseline: '38.4%', status: 'critical', cadence: 'Weekly', formula: 'SUM(Outstanding WHERE Overdue_Days > 0) / SUM(Outstanding)' },
    { id: 11, pillar: 'AP & Cash Flow', name: 'Invoice Discrepancy Rate', value: r1((discCount / invoicesRaw.length) * 100), display: `${r1((discCount / invoicesRaw.length) * 100)}%`, target: '≤ 1.5%', brdBaseline: '7.0%', status: 'critical', cadence: 'Weekly', formula: 'COUNT(Invoice_Discrepancy_Flag=Yes) / COUNT(*)' },
    { id: 12, pillar: 'AP & Cash Flow', name: 'MSME On-Time Payment %', value: r1((msmeOnTimeInv / msmeTotalInv) * 100), display: `${r1((msmeOnTimeInv / msmeTotalInv) * 100)}%`, target: '100.0%', brdBaseline: '74.5%', status: 'critical', cadence: 'Weekly', formula: 'COUNT(MSME Invoices Paid ≤ 45d) / COUNT(Total MSME Invoices)' },
    { id: 13, pillar: 'AP & Cash Flow', name: 'Retention Reserve Ratio', value: r2((totalRetention / totalInvBase) * 100), display: `${r2((totalRetention / totalInvBase) * 100)}%`, target: 'Audit-Matched', brdBaseline: '1.76%', status: 'good', cadence: 'Quarterly', formula: 'SUM(Retention_Held_INR) / SUM(Invoice_Base_Amount_INR)' },
    { id: 14, pillar: 'Risk & Governance', name: 'Site Audit Pass Rate %', value: r1((totalAuditPass / auditsRaw.length) * 100), display: `${r1((totalAuditPass / auditsRaw.length) * 100)}%`, target: '≥ 80.0%', brdBaseline: '58.9%', status: 'critical', cadence: 'Monthly', formula: 'COUNT(Audit_Outcome=Pass - Preferred) / COUNT(Audits)' },
    { id: 15, pillar: 'Risk & Governance', name: 'Safety Incident Frequency', value: r1((totalIncidents / auditsRaw.length) * 100), display: `${r1((totalIncidents / auditsRaw.length) * 100)} / 100`, target: '≤ 2.0 / 100', brdBaseline: '11.2 / 100', status: 'critical', cadence: 'Monthly', formula: 'SUM(Safety_Incidents_Reported) per 100 Vendor Site Audits' },
    { id: 16, pillar: 'Risk & Governance', name: 'Project Budget Burn Ratio', value: r1((toCr(totalPOSpend) / totalContractBudget) * 100), display: `${r1((toCr(totalPOSpend) / totalContractBudget) * 100)}%`, target: '≤ 95% Planned', brdBaseline: 'Tracked/Site', status: 'good', cadence: 'Monthly', formula: 'SUM(PO_Total_Amount_INR) / SUM(Contract_Budget_INR)' },
  ],
  monsoonComparison: {
    monsoon: {
      poCount: monsoonPoCount,
      delayProbPct: r1((monsoonDelayed / monsoonPoCount) * 100),
      avgDelayDays: r1(monsoonDelaySum / monsoonDelayCnt),
      otifPct: r1((monsoonOtifYes / monsoonOtifDen) * 100),
    },
    nonMonsoon: {
      poCount: nonMonsoonPoCount,
      delayProbPct: r1((nonMonsoonDelayed / nonMonsoonPoCount) * 100),
      avgDelayDays: r1(nonMonsoonDelaySum / nonMonsoonDelayCnt),
      otifPct: r1((nonMonsoonOtifYes / nonMonsoonOtifDen) * 100),
    },
  },
  discrepancyImpact: {
    avgDaysWithDiscrepancy: r1(discDaysSum / discDaysCnt),
    avgDaysWithoutDiscrepancy: r1(cleanDaysSum / cleanDaysCnt),
    msmeOverdueCount: msmeOverdueInv,
    msmeOverdueCr: toCr(msmeOverdueAmt),
    msmeTotalInvoices: msmeTotalInv,
    totalIncidents,
    avgOverallAuditScore: r1(totalAuditScoreSum / auditsRaw.length),
  },
  monthlySeries,
  categories,
  regions,
  tiers,
  ageingBuckets,
  defectReasons,
  discrepancyReasons,
  approvalLevels,
  auditOutcomes,
  yearCategory: Array.from(yearCatMap.values()).map((x) => ({
    year: x.year,
    category: x.category,
    spendCr: toCr(x.spendINR),
    ppvCr: toCr(x.ppvINR),
    poCount: x.poCount,
  })),
  mlMatrix,
  cube: Array.from(cubeMap.values()).map((c) => ({
    ...c,
    sp: r2(c.sp),
    ppv: r2(c.ppv),
    comp: r2(c.comp),
    emSp: r2(c.emSp),
    invG: r2(c.invG),
    invB: r2(c.invB),
    paid: r2(c.paid),
    out: r2(c.out),
    ovd: r2(c.ovd),
    ret: r2(c.ret),
    tds: r2(c.tds),
    msOvdINR: r2(c.msOvdINR),
    dpoS: Math.round(c.dpoS),
    dpoW: Math.round(c.dpoW),
  })),
  monthlyCube: Array.from(monthlyCubeMap.values()).map((m) => [
    m.ym, m.y, m.r, m.c, m.t, toCr(m.sp), toCr(m.emSp), m.otY, m.otD,
  ]),
  ageingCube: Array.from(ageingCubeMap.values()).map((a) => [
    a.ym, a.r, a.c, a.t, a.k, a.cnt, toCr(a.out), toCr(a.msOut),
  ]),
  defectCube: Array.from(defectCubeMap.values()).map((d) => [
    d.ym, d.r, d.c, d.t, d.k, d.cnt, Math.round(d.qty),
  ]),
  discCube: Array.from(discCubeMap.values()).map((d) => [
    d.ym, d.r, d.c, d.t, d.k, d.cnt, toCr(d.out),
  ]),
  auditCube: Array.from(auditCubeMap.values()).map((a) => [
    a.ym, a.r, a.c, a.t, a.k, a.cnt, a.inc,
  ]),
  approvalCube: Array.from(approvalCubeMap.values()).map((a) => [
    a.ym, a.r, a.c, a.t, a.k, a.cnt, toCr(a.sp), toCr(a.ppv), a.em,
  ]),
  exceptions: {
    highPpvPOs: highPpvPOs.sort((a, b) => b.ppvINR - a.ppvINR).slice(0, 200),
    emergencyPOs: emergencyPOs.sort((a, b) => b.spendINR - a.spendINR).slice(0, 200),
    invoiceExceptions: invoiceExceptions.sort((a, b) => b.overdueDays - a.overdueDays || b.outstandingINR - a.outstandingINR).slice(0, 200),
    highRiskAudits: highRiskAudits.sort((a, b) => a.overallScore - b.overallScore).slice(0, 100),
  },
  vendors: vendorsList,
  projects: projectsList,
  materials: materialsList,
};

const coreData = {
  controlTotals: summary.controlTotals,
  kpis: summary.kpis,
  monsoonComparison: summary.monsoonComparison,
  discrepancyImpact: summary.discrepancyImpact,
  monthlySeries: summary.monthlySeries,
  categories: summary.categories,
  regions: summary.regions,
  tiers: summary.tiers,
  ageingBuckets: summary.ageingBuckets,
  defectReasons: summary.defectReasons,
  discrepancyReasons: summary.discrepancyReasons,
  approvalLevels: summary.approvalLevels,
  auditOutcomes: summary.auditOutcomes,
  yearCategory: summary.yearCategory,
  mlMatrix: summary.mlMatrix,
};

// Dictionary-encode repeated strings across sub-cubes to cut payload by ~70%
const uniq = (arr) => Array.from(new Set(arr));
const dims = {
  years: uniq(summary.cube.map((c) => c.y)).sort(),
  regions: uniq(summary.cube.map((c) => c.r)).sort(),
  categories: uniq(summary.cube.map((c) => c.c)).sort(),
  tiers: uniq(summary.cube.map((c) => c.t)).sort(),
  months: uniq(summary.monthlyCube.map((m) => m[0])).sort(),
  ageing: uniq(summary.ageingCube.map((a) => a[4])),
  defects: uniq(summary.defectCube.map((d) => d[4])),
  disc: uniq(summary.discCube.map((d) => d[4])),
  audits: uniq(summary.auditCube.map((a) => a[4])),
  approvals: uniq(summary.approvalCube.map((a) => a[4])),
};

const idx = (arr, val) => arr.indexOf(val);

const detailData = {
  dims,
  cubeRows: summary.cube.map((c) => [
    idx(dims.months, c.ym), idx(dims.regions, c.r), idx(dims.categories, c.c), idx(dims.tiers, c.t),
    c.po, c.sp, c.ppv, c.comp, c.em, c.emSp, c.otY, c.otD,
    r1(c.dlS), c.dlC, r2(c.delQ), r2(c.rejQ), r1(c.qS), c.qC,
    c.mPo, c.mDel, r1(c.mDlS), c.mDlC, c.mOtY, c.mOtD,
    c.nmPo, c.nmDel, r1(c.nmDlS), c.nmDlC, c.nmOtY, c.nmOtD,
    c.inv, c.invG, c.invB, c.paid, c.out, c.ovd, c.ret, c.tds, c.disc,
    c.dDayS, c.dDayC, c.cDayS, c.cDayC, c.dpoS, c.dpoW,
    c.msT, c.msO, c.msOvdCnt, c.msOvdINR,
    c.aud, c.audP, r1(c.audS), c.inc,
  ]),
  monthlyCube: summary.monthlyCube.map((m) => [
    idx(dims.months, m[0]), idx(dims.years, m[1]), idx(dims.regions, m[2]), idx(dims.categories, m[3]), idx(dims.tiers, m[4]),
    m[5], m[6], m[7], m[8],
  ]),
  ageingCube: summary.ageingCube.map((a) => [
    idx(dims.months, a[0]), idx(dims.regions, a[1]), idx(dims.categories, a[2]), idx(dims.tiers, a[3]), idx(dims.ageing, a[4]),
    a[5], a[6], a[7],
  ]),
  defectCube: summary.defectCube.map((d) => [
    idx(dims.months, d[0]), idx(dims.regions, d[1]), idx(dims.categories, d[2]), idx(dims.tiers, d[3]), idx(dims.defects, d[4]),
    d[5], d[6],
  ]),
  discCube: summary.discCube.map((d) => [
    idx(dims.months, d[0]), idx(dims.regions, d[1]), idx(dims.categories, d[2]), idx(dims.tiers, d[3]), idx(dims.disc, d[4]),
    d[5], d[6],
  ]),
  auditCube: summary.auditCube.map((a) => [
    idx(dims.months, a[0]), idx(dims.regions, a[1]), idx(dims.categories, a[2]), idx(dims.tiers, a[3]), idx(dims.audits, a[4]),
    a[5], a[6],
  ]),
  approvalCube: summary.approvalCube.map((a) => [
    idx(dims.months, a[0]), idx(dims.regions, a[1]), idx(dims.categories, a[2]), idx(dims.tiers, a[3]), idx(dims.approvals, a[4]),
    a[5], a[6], a[7], a[8],
  ]),
  exceptions: summary.exceptions,
  vendors: vendorsList,
  projects: projectsList,
  materials: materialsList,
};

const allDates = uniq([
  ...dayPoRaw.map((d) => d.date),
  ...dayInvRaw.map((d) => d.date),
  ...dayAudRaw.map((d) => d.date),
]).sort();

const dateData = {
  dates: allDates,
  dayPo: dayPoRaw.map((p) => [
    idx(allDates, p.date), idx(dims.regions, p.r), idx(dims.categories, p.c), idx(dims.tiers, p.t),
    p.sp, p.ppv, p.comp, p.em, p.ot, p.dl, p.delQ, p.rejQ, p.q,
    p.def ? idx(dims.defects, p.def) : -1,
    idx(dims.approvals, p.app),
  ]),
  dayInv: dayInvRaw.map((i) => [
    idx(allDates, i.date), idx(dims.regions, i.r), idx(dims.categories, i.c), idx(dims.tiers, i.t),
    i.gross, i.base, i.paid, i.out, i.ovd, i.ret, i.tds, i.disc, i.dtp, i.msme,
    idx(dims.ageing, i.ag),
    i.discReason ? idx(dims.disc, i.discReason) : -1,
  ]),
  dayAud: dayAudRaw.map((a) => [
    idx(allDates, a.date), idx(dims.regions, a.r), idx(dims.categories, a.c), idx(dims.tiers, a.t),
    a.pass, a.score, a.inc, idx(dims.audits, a.outcome),
  ]),
};

fs.writeFileSync(path.join(OUT_DIR, 'coreData.json'), JSON.stringify(coreData));
fs.writeFileSync(path.join(OUT_DIR, 'detailData.json'), JSON.stringify(detailData));
fs.writeFileSync(path.join(OUT_DIR, 'dateData.json'), JSON.stringify(dateData));
if (fs.existsSync(path.join(OUT_DIR, 'analyticsData.json'))) {
  fs.unlinkSync(path.join(OUT_DIR, 'analyticsData.json'));
}
console.log('Generated split coreData.json + detailData.json + dateData.json successfully!', {
  coreKB: Math.round(fs.statSync(path.join(OUT_DIR, 'coreData.json')).size / 1024),
  detailKB: Math.round(fs.statSync(path.join(OUT_DIR, 'detailData.json')).size / 1024),
  dateKB: Math.round(fs.statSync(path.join(OUT_DIR, 'dateData.json')).size / 1024),
  dates: allDates.length,
  vendors: vendorsList.length,
  projects: projectsList.length,
  materials: materialsList.length,
  months: monthlySeries.length,
});
