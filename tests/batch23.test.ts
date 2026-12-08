import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_23} from '../src/registry/toolsBatch23.ts';
import {ALL_TOOLS, getBatchTools, getToolById, getToolsBySuite} from '../src/registry/toolsRegistry.ts';
import {
  addDaysYmd,
  analyseFieldSla,
  calcRepairCost,
  calcSparePartBalance,
  calcWarrantyStatus,
  haversineKm,
  planFieldRoute,
} from '../src/suites/suite88-field-service/batch23FieldEngines.ts';
import {
  addWorkingDaysYmd,
  analyseBudgetUtilisation,
  analyseInfoRequestDeadline,
  calcRecordRetention,
} from '../src/suites/suite89-government-admin/batch23GovEngines.ts';
import {
  analyseWaterQualitySeries,
  calcAerationPlan,
  calcFcr,
  calcFeedRequirement,
  calcFisheriesProfit,
  calcFishGrowthRate,
  calcFishPopulationBalance,
  calcFishStocking,
  calcHarvestEstimate,
  calcPondVolume,
  calcWaterExchange,
} from '../src/suites/suite90-fisheries-aquaculture/batch23FishEngines.ts';
import {
  analyseLineBalance,
  calcDyeRecipe,
  calcFabricConsumption,
  calcFabricGsm,
  calcGarmentCosting,
  calcTextileCapacity,
  calcYarnRequirement,
  compareColoursLab,
  convertFabricLengthWeight,
  convertYarnCount,
  packRectangularLayout,
} from '../src/suites/suite91-textile-garment/batch23TextileEngines.ts';

test('Batch 23 Registry & Routing: >=2,486 total tools, >=91 suites, 100 Batch 23 tools (#2201–#2300), suite-88..91 routing & hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 2486);
  assert.ok(SUITES.length >= 91);

  const b23 = getBatchTools('batch-23');
  assert.equal(b23.length, 100);
  assert.equal(TOOLS_BATCH_23.length, 100);

  const nums = new Set(b23.map((t) => Number(t.batchNumber)));
  for (let n = 2201; n <= 2300; n++) {
    assert.ok(nums.has(n), `Missing Batch 23 tool #${n}`);
  }

  for (let b = 1; b <= 23; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length, 'Duplicate tool IDs detected');

  for (const s of SUITES) {
    assert.ok(getToolsBySuite(s.id).length > 0, `Suite ${s.id} has no tools`);
  }

  for (const sid of ['suite-88', 'suite-89', 'suite-90', 'suite-91']) {
    assert.equal(getToolsBySuite(sid).length, 25, `Expected 25 tools in ${sid}`);
  }

  for (let n = 2201; n <= 2300; n++) {
    const expectedKey = `b23-${n}`;
    assert.ok(b23.some((t) => t.componentKey === expectedKey), `Missing componentKey ${expectedKey}`);
  }

  assert.ok(getToolById('b23-2207-field-service-route-planner'));
  assert.ok(getToolById('b23-2220-field-service-customer-signature-register'));
  assert.ok(getToolById('b23-2242-government-budget-utilisation-analyser'));
  assert.ok(getToolById('b23-2261-aquaculture-feed-conversion-ratio-calculator'));
  assert.ok(getToolById('b23-2280-textile-yarn-count-converter'));
  assert.ok(getToolById('b23-2294-garment-production-line-balancing-calculator'));

  assert.ok(searchTools({query: 'warranty'}).length > 0);
  assert.ok(searchTools({query: 'grievance'}).length > 0);
  assert.ok(searchTools({query: 'aquaculture'}).length > 0);
  assert.ok(searchTools({query: 'gsm'}).length > 0);

  // Code hygiene scan across Suites 88-91 & toolsBatch23
  const dirsToScan = [
    path.resolve('src/suites/suite88-field-service'),
    path.resolve('src/suites/suite89-government-admin'),
    path.resolve('src/suites/suite90-fisheries-aquaculture'),
    path.resolve('src/suites/suite91-textile-garment'),
    path.resolve('src/registry/toolsBatch23.ts'),
  ];
  const banned = ['eval(', 'new Function(', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert', 'window.open'];

  const files: string[] = [];
  for (const target of dirsToScan) {
    if (fs.statSync(target).isDirectory()) {
      for (const f of fs.readdirSync(target)) files.push(path.join(target, f));
    } else {
      files.push(target);
    }
  }
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const bad of banned) {
      assert.ok(!src.includes(bad), `Banned pattern "${bad}" found in ${f}`);
    }
  }
});

test('Suite 88 Field Service Engines: Haversine route ordering, warranty expiry, parts stock guard, Decimal repair cost & SLA analysis', () => {
  assert.equal(haversineKm(0, 0, 0, 1) > 110, true);
  const route = planFieldRoute(
    [
      {id: '1', label: 'Depot', address: 'Origin', lat: 0, lon: 0},
      {id: '2', label: 'Far', address: 'Far', lat: 0, lon: 2},
      {id: '3', label: 'Near', address: 'Near', lat: 0, lon: 0.5},
    ],
    40
  );
  assert.equal(route.orderedStops[1].label, 'Near');
  assert.equal(route.orderedStops[2].label, 'Far');
  assert.ok(route.osmDirectionsUrl.includes('openstreetmap.org'));

  const warIn = calcWarrantyStatus('2025-06-01', 24, '2026-12-07');
  assert.equal(warIn.inWarranty, true);
  assert.equal(warIn.expiryYmd, '2027-06-01');
  const warOut = calcWarrantyStatus('2023-01-01', 12, '2026-12-07');
  assert.equal(warOut.inWarranty, false);

  assert.equal(calcSparePartBalance(10, 5, 16).valid, false);
  assert.equal(calcSparePartBalance(10, 5, 8).balance, 7);

  const cost = calcRepairCost({
    labourHours: 2,
    hourlyRate: 50,
    parts: [{qty: 2, unitCost: 25}],
    travelFee: 20,
    extraCharges: 10,
    taxRatePct: 10,
  });
  assert.equal(cost.subtotal, 180);
  assert.equal(cost.taxAmount, 18);
  assert.equal(cost.grandTotal, 198);

  const sla = analyseFieldSla(
    [
      {id: 'a', responseMinutes: 30, resolutionMinutes: 120},
      {id: 'b', responseMinutes: 90, resolutionMinutes: 300},
    ],
    60,
    240
  );
  assert.equal(sla.responseCompliancePct, 50);
  assert.equal(sla.resolutionCompliancePct, 50);
  assert.equal(addDaysYmd('2026-12-01', 10), '2026-12-11');
});

test('Suite 89 Government Admin Engines: working-day deadlines with holidays, budget utilisation, record retention & info request timing', () => {
  // Dec 7 2026 is Monday -> +5 working days = Dec 14; skip Dec 8 holiday -> Dec 15
  assert.equal(addWorkingDaysYmd('2026-12-07', 5, []), '2026-12-14');
  assert.equal(addWorkingDaysYmd('2026-12-07', 5, ['2026-12-08']), '2026-12-15');

  const budget = analyseBudgetUtilisation([
    {id: '1', department: 'Water', allocated: 1000, expended: 800},
    {id: '2', department: 'Health', allocated: 500, expended: 600},
  ]);
  assert.equal(budget.totalAllocated, 1500);
  assert.equal(budget.totalExpended, 1400);
  assert.equal(budget.totalRemaining, 100);
  assert.equal(budget.items[1].overBudget, true);

  const retOld = calcRecordRetention('2018-01-01', 7, '2026-12-07');
  assert.equal(retOld.eligibleForReview, true);
  assert.equal(retOld.eligibleDateYmd, '2025-01-01');

  const info = analyseInfoRequestDeadline('2026-11-02', 20, '2026-12-07');
  assert.equal(info.overdue, true);
});

test('Suite 90 Fisheries & Aquaculture Engines: stocking, population guard, ADG/SGR, feed, FCR, harvest, pond volumes, exchange, water trends, aeration & profit', () => {
  const st = calcFishStocking({mode: 'area', dimensionValue: 1000, stockingDensity: 5, survivalBufferPct: 10});
  assert.equal(st.baseFishCount, 5000);
  assert.equal(st.bufferedFishCount, 5500);

  assert.equal(calcFishPopulationBalance(1000, 0, 900, 200).valid, false);
  assert.equal(calcFishPopulationBalance(1000, 100, 300, 50).balance, 750);

  const gr = calcFishGrowthRate(10, 110, 50);
  assert.equal(gr.valid, true);
  assert.equal(gr.totalGainG, 100);
  assert.equal(gr.adgGPerDay, 2);
  assert.ok(gr.sgrPctPerDay > 4.7 && gr.sgrPctPerDay < 4.9);

  const fd = calcFeedRequirement(500, 3, 10);
  assert.equal(fd.dailyFeedKg, 15);
  assert.equal(fd.periodFeedKg, 150);

  const fcr = calcFcr(1500, 50, 1050);
  assert.equal(fcr.fcr, 1.5);
  assert.equal(calcFcr(500, 200, 150).valid, false);

  const hv = calcHarvestEstimate(1000, 500, 80);
  assert.equal(hv.estimatedKg, 400);

  assert.equal(calcPondVolume({shape: 'rectangular', lengthM: 50, widthM: 20, depthM: 2}).volumeM3, 2000);
  assert.ok(calcPondVolume({shape: 'circular', lengthM: 0, widthM: 0, radiusM: 10, depthM: 2}).volumeM3 > 628);

  const ex = calcWaterExchange(1000, 20, 50);
  assert.equal(ex.exchangeVolumeM3, 200);
  assert.equal(ex.pumpHours, 4);

  const wq = analyseWaterQualitySeries([{label: 'd1', value: 5.2}, {label: 'd2', value: 3.9}], 4.5, 10);
  assert.equal(wq.outOfRangeCount, 1);

  const aer = calcAerationPlan(2, 1.5, 10, 30, 0.2);
  assert.equal(aer.dailyKwh, 30);
  assert.equal(aer.totalKwh, 900);
  assert.equal(aer.totalCost, 180);

  const prof = calcFisheriesProfit({
    fingerlingsCost: 500,
    feedCost: 2000,
    labourCost: 500,
    energyCost: 300,
    equipmentCost: 100,
    transportOtherCost: 100,
    harvestedKg: 1000,
    salePricePerKg: 4.5,
  });
  assert.equal(prof.totalCost, 3500);
  assert.equal(prof.totalRevenue, 4500);
  assert.equal(prof.netProfit, 1000);
  assert.equal(prof.breakEvenPricePerKg, 3.5);
});

test('Suite 91 Textile & Garment Engines: consumption, GSM, length/weight, yarn count, dye recipe, CIELAB deltaE, rectangular nesting, line balancing, capacity & costing', () => {
  const cons = calcFabricConsumption(1.5, 100, 10);
  assert.equal(cons.netMetres, 150);
  assert.equal(cons.grossMetres, 165);

  const gsm = calcFabricGsm({sampleWeightG: 2.0, mode: 'rect_cm', widthCm: 10, heightCm: 10});
  assert.equal(gsm.gsm, 200);

  const lenWt = convertFabricLengthWeight({value: 100, unit: 'm', widthCm: 150, gsm: 200});
  assert.equal(lenWt.kg, 30);

  const yc = convertYarnCount(20, 'tex');
  assert.equal(yc.denier, 180);
  assert.equal(yc.dtex, 200);
  assert.equal(yc.nm, 50);

  const yr = calcYarnRequirement(100, 60, 10);
  assert.equal(yr.totalYarnKg, 110);
  assert.equal(yr.warpKg, 66);
  assert.equal(yr.weftKg, 44);

  const dye = calcDyeRecipe({
    fabricWeightKg: 10,
    liquorRatio: 10,
    items: [
      {id: '1', name: 'Dye A', basis: 'owf_pct', rate: 2},
      {id: '2', name: 'Salt', basis: 'g_per_l', rate: 30},
    ],
  });
  assert.equal(dye.waterLitres, 100);
  assert.equal(dye.rows[0].qtyGrams, 200);
  assert.equal(dye.rows[1].qtyGrams, 3000);

  const clrSame = compareColoursLab('#123456', '#123456');
  assert.equal(clrSame.deltaE76, 0);
  const clrDiff = compareColoursLab('#000000', '#FFFFFF');
  assert.ok(clrDiff.deltaE76 > 95);

  const packed = packRectangularLayout([{id: 'p1', label: 'Block', widthCm: 50, heightCm: 40, qty: 3}], 150);
  assert.equal(packed.totalLengthCm, 40);
  assert.equal(packed.efficiencyPct, 100);

  const lb = analyseLineBalance(
    [
      {id: '1', name: 'Op A', samMin: 0.5, workstations: 1},
      {id: '2', name: 'Op B', samMin: 1.0, workstations: 2},
    ],
    120
  );
  assert.equal(lb.totalSam, 1.5);
  assert.equal(lb.taktTimeMin, 0.5);
  assert.equal(lb.lineEfficiencyPct, 100);

  const cap = calcTextileCapacity(10, 20, 80, 8, 25);
  assert.equal(cap.dailyOutput, 1280);
  assert.equal(cap.periodOutput, 32000);

  const cost = calcGarmentCosting({
    fabricCost: 4,
    trimsCost: 1,
    cmLabourCost: 2,
    washFinishCost: 1,
    packagingCost: 1,
    overheadCost: 1,
    marginPct: 25,
  });
  assert.equal(cost.unitCost, 10);
  assert.equal(cost.sellingPrice, 12.5);
});
