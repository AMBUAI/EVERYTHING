import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {TOOLS_BATCH_14} from '../src/registry/toolsBatch14.ts';
import {ALL_TOOLS, getBatchTools, getToolById} from '../src/registry/toolsRegistry.ts';
import {
  calculateChargeableWeight,
  calculateContainerLoad,
  calculateDimensionalWeight,
  calculateEoq,
  calculateFreightCost,
  calculateInventoryTurnover,
  calculatePalletPlan,
  calculateReorderPoint,
  computeStopSequenceStats,
  forecastDemandMovingAverage,
  haversineKm,
  nearestNeighborOrderStops,
  scoreSupplierWeighted,
} from '../src/suites/suite27-business/batch14LogisticsEngines.ts';
import {
  calculateCuttingSpeedAndFeed,
  calculateOee,
  calculateProcessCapability,
  calculateProductionCapacity,
  calculateProductionWaste,
  calculateToleranceStackUp,
  calculateYieldFpyRty,
  computeCChart,
  computeDefectPareto,
  computePChart,
  computeXbarRChart,
  detectMachineScheduleOverlaps,
  explodeBomRequirements,
  generateBoltHoleCircle,
  traceLotGenealogy,
} from '../src/suites/suite23-engineering/batch14MfgEngines.ts';
import {
  analyzeAttendanceRecords,
  analyzeSkillsGap,
  calculateLeaveLedgerSummary,
  calculateOvertimeBreakdown,
  calculatePayrollWorksheet,
  calculateSalaryStructure,
  computeWeightedScorecard,
  detectInterviewConflicts,
  detectRosterConflicts,
  generateRotationRoster,
} from '../src/suites/suite27-business/batch14HrEngines.ts';
import {
  calcMiredShift,
  calculateAspectCropDimensions,
  calculateDepthOfField,
  calculateEquivalentFocalLength,
  calculateEv100,
  calculateFieldOfView,
  calculateFlashGuideNumber,
  calculateHyperfocal,
  calculateLightingRatio,
  calculateLongExposureNd,
  calculatePanoramaGrid,
  calculatePhotographyPackageQuote,
  calculateStarTrailPlan,
  calculateTimelapse,
  detectPhotoBookingConflicts,
  estimateArchiveStorage,
  expandPhotoFileNamingTemplate,
  kelvinToApproximateSrgb,
  solveExposureParameter,
} from '../src/suites/suite05-image/batch14PhotoEngines.ts';

test('Batch 14 Registry & Routing: >= 1,586 total tools, 99 new Batch 14 tools (#1389 omitted -> #160/#930), explicit suite routes & security hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 1586);
  const b14 = getBatchTools('batch-14');
  assert.equal(b14.length, 99);
  assert.equal(TOOLS_BATCH_14.length, 99);

  const nums = new Set(b14.map((t) => Number(t.batchNumber)));
  for (let n = 1301; n <= 1400; n++) {
    if (n === 1389) {
      assert.equal(nums.has(n), false, 'Overlapping Print Size Calculator #1389 must be omitted');
    } else {
      assert.ok(nums.has(n), `Missing Batch 14 tool #${n}`);
    }
  }

  // Cross-link & overlap cover checks
  assert.ok(getToolById('img-print-dpi'));
  assert.ok(getToolById('b10-930-print-resolution-checker'));
  assert.ok(getToolById('b9-804-purchase-order-generator'));
  assert.ok(getToolById('b9-814-inventory-stock-register'));
  assert.ok(getToolById('b9-818-work-shift-scheduler'));
  assert.ok(getToolById('b9-826-file-batch-renamer'));
  assert.ok(getToolById('b12-1146-outdoor-photography-planner'));

  for (let b = 1; b <= 13; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Existing batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length);

  const suitesDir = path.resolve(process.cwd(), 'src/suites');
  const suiteDirs = fs.readdirSync(suitesDir).filter((d) => d.startsWith('suite'));
  const cache = new Map<string, string>();
  const readSuite = (suiteId: string) => {
    const prefix = suiteId.replace('suite-', 'suite');
    if (cache.has(prefix)) return cache.get(prefix)!;
    const matchDir = suiteDirs.find((d) => d.startsWith(`${prefix}-`));
    assert.ok(matchDir, `Missing suite folder for ${suiteId}`);
    const fullDir = path.join(suitesDir, matchDir);
    const combined = fs
      .readdirSync(fullDir)
      .filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'))
      .map((f) => fs.readFileSync(path.join(fullDir, f), 'utf8'))
      .join('\n');
    cache.set(prefix, combined);
    return combined;
  };

  for (const t of b14) {
    const code = readSuite(t.suiteId);
    assert.ok(
      code.includes(`'${t.componentKey}'`),
      `Tool ${t.id} (${t.componentKey}) missing explicit branch in ${t.suiteId}`
    );
  }

  // PrintDpiTool (#160) enhancement check
  const partBCode = fs.readFileSync(path.resolve(process.cwd(), 'src/suites/suite05-image/partB.tsx'), 'utf8');
  assert.ok(partBCode.includes('b10-930-print-resolution-checker'));
  assert.ok(partBCode.includes('Insufficient (<150 PPI)'));

  // Search discovers representative Batch 14 tools across Suites 52-55
  assert.ok(searchTools({query: 'chargeable weight'}).some((t) => t.id === 'b14-1306-chargeable-weight-calculator'));
  assert.ok(searchTools({query: 'oee calculator'}).some((t) => t.id === 'b14-1331-overall-equipment-effectiveness-calculator'));
  assert.ok(searchTools({query: 'payroll worksheet'}).some((t) => t.id === 'b14-1364-employee-payroll-worksheet'));
  assert.ok(searchTools({query: 'depth of field'}).some((t) => t.id === 'b14-1380-depth-of-field-calculator'));

  // Security & hygiene audit across all Batch 14 files
  const batch14Files = [
    'src/registry/toolsBatch14.ts',
    'src/utils/batch14Shared.ts',
    'src/suites/suite27-business/batch14LogisticsEngines.ts',
    'src/suites/suite27-business/batch14LogisticsPartA.tsx',
    'src/suites/suite27-business/batch14LogisticsPartB.tsx',
    'src/suites/suite23-engineering/batch14MfgEngines.ts',
    'src/suites/suite23-engineering/batch14MfgPartA.tsx',
    'src/suites/suite23-engineering/batch14MfgPartB.tsx',
    'src/suites/suite27-business/batch14HrEngines.ts',
    'src/suites/suite27-business/batch14HrPartA.tsx',
    'src/suites/suite27-business/batch14HrPartB.tsx',
    'src/suites/suite05-image/batch14PhotoEngines.ts',
    'src/suites/suite05-image/batch14PhotoPartA.tsx',
    'src/suites/suite05-image/batch14PhotoPartB.tsx',
  ];
  const banned = ['eval(', 'new Function', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert(', 'window.open('];
  for (const rel of batch14Files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    for (const pat of banned) {
      assert.equal(content.includes(pat), false, `Banned pattern "${pat}" found in ${rel}`);
    }
  }
});

test('Suite 52 Logistics & Supply Chain Engines (#1301–#1325)', () => {
  const fc = calculateFreightCost({
    weightKg: 100, volumeCbm: 2, distanceKm: 500, ratePerKg: 1.5, ratePerCbm: 40, ratePerKm: 0.5, handlingFee: 30, fuelSurchargePct: 10, flatSurcharge: 20,
  });
  assert.ok(fc.ok);
  assert.equal(fc.baseFreight, 480); // 150 + 80 + 250
  assert.equal(fc.fuelSurcharge, 48);
  assert.equal(fc.totalEstimatedCost, 578);

  const cw = calculateChargeableWeight({lengthCm: 100, widthCm: 50, heightCm: 60, pieces: 2, actualWeightPerPieceKg: 35, divisorCm3PerKg: 6000});
  assert.ok(cw.ok);
  assert.equal(cw.actualWeightKg, 70);
  assert.equal(cw.volumetricWeightKg, 100);
  assert.equal(cw.chargeableWeightKg, 100);
  assert.equal(cw.basis, 'Volumetric Weight');

  const dim = calculateDimensionalWeight({length: 20, width: 12, height: 10, unit: 'in', dimFactor: 139, factorBasis: 'in3_per_lb'});
  assert.ok(dim.ok);
  assert.ok(Math.abs(dim.dimWeightLb - 2400 / 139) < 0.02);

  const cont = calculateContainerLoad({contLcm: 589, contWcm: 235, contHcm: 239, maxPayloadKg: 28000, boxLcm: 50, boxWcm: 40, boxHcm: 30, boxWeightKg: 15, allowRotation: true});
  assert.ok(cont.ok);
  assert.ok(cont.effectiveCount > 0 && cont.volumeUtilPct > 50 && cont.volumeUtilPct <= 100);

  const pal = calculatePalletPlan({palletLcm: 120, palletWcm: 80, palletDeckHeightCm: 14.4, maxStackHeightCm: 164.4, maxPayloadKg: 1500, boxLcm: 40, boxWcm: 30, boxHcm: 30, boxWeightKg: 10, orientation: 'auto'});
  assert.ok(pal.ok);
  assert.equal(pal.boxesPerLayer, 8);
  assert.equal(pal.layers, 5);
  assert.equal(pal.effectiveBoxes, 40);

  const rop = calculateReorderPoint({mode: 'variability', avgDailyDemand: 20, leadTimeDays: 5, fixedSafetyStock: 0, demandStdDevDaily: 4, leadTimeStdDevDays: 1, zScore: 1.65});
  assert.ok(rop.ok);
  assert.equal(rop.leadTimeDemand, 100);
  assert.ok(rop.reorderPoint > 120);

  const eoq = calculateEoq({annualDemand: 10000, orderingCostPerOrder: 50, holdingCostPerUnitYear: 4});
  assert.ok(eoq.ok);
  assert.equal(eoq.eoq, 500);
  assert.equal(eoq.ordersPerYear, 20);

  const fcst = forecastDemandMovingAverage([100, 120, 140, 160], 2);
  assert.ok(fcst.ok);
  assert.equal(fcst.smaForecast, 150);

  const turn = calculateInventoryTurnover({cogs: 240000, beginningInventory: 40000, endingInventory: 80000});
  assert.ok(turn.ok);
  assert.equal(turn.turnoverRatio, 4);
  assert.equal(turn.daysInventoryOutstanding, 91.3);

  const dKm = haversineKm(0, 0, 0, 1);
  assert.ok(Math.abs(dKm - 111.19) < 0.5);

  const stops = [
    {id: '1', label: 'Depot', address: 'A', lat: 0, lon: 0, notes: ''},
    {id: '2', label: 'Far', address: 'B', lat: 0, lon: 2, notes: ''},
    {id: '3', label: 'Near', address: 'C', lat: 0, lon: 0.5, notes: ''},
  ];
  const nn = nearestNeighborOrderStops(stops);
  assert.equal(nn[1].label, 'Near');
  const stats = computeStopSequenceStats(nn);
  assert.ok(stats.totalStraightLineKm > 220 && stats.totalStraightLineKm < 230);

  const sup = scoreSupplierWeighted({onTimePct: 95, defectFreePct: 99, costScorePct: 80, wDelivery: 40, wQuality: 40, wCost: 20});
  assert.ok(sup.ok && Math.abs(sup.weightedScore - 93.6) < 0.05);
});

test('Suite 53 Manufacturing & Industrial Workshop Engines (#1326–#1350)', () => {
  const overlaps = detectMachineScheduleOverlaps([
    {id: '1', machine: 'CNC-1', shiftDate: '2026-07-01', startHm: '08:00', endHm: '12:00', jobName: 'A'},
    {id: '2', machine: 'CNC-1', shiftDate: '2026-07-01', startHm: '11:30', endHm: '14:00', jobName: 'B'},
  ]);
  assert.equal(overlaps.length, 1);

  const cap = calculateProductionCapacity({machines: 2, shiftsPerDay: 2, hoursPerShift: 8, plannedDowntimeMinPerShift: 30, unitsPerMachineHour: 10, efficiencyPct: 90});
  assert.ok(cap.ok);
  assert.equal(cap.theoreticalHoursPerDay, 32);
  assert.equal(cap.netOperatingHoursPerDay, 30);
  assert.equal(cap.adjustedUnitsPerDay, 270);

  const oee = calculateOee({plannedProductionMin: 480, downtimeMin: 48, idealCycleSecPerUnit: 6, totalCount: 3888, goodCount: 3600});
  assert.ok(oee.ok);
  assert.equal(oee.availabilityPct, 90);
  assert.equal(oee.performancePct, 90);
  assert.ok(oee.oeePct > 70 && oee.oeePct < 80);

  const bom = explodeBomRequirements([{id: 'b1', parentAssembly: 'Frame', componentSku: 'M6', componentName: 'Bolt', qtyPerParent: 4, scrapPct: 10, unit: 'pcs'}], 100);
  assert.equal(bom[0].netRequired, 400);
  assert.equal(bom[0].grossWithScrap, 440);

  const waste = calculateProductionWaste({inputQty: 1000, goodOutputQty: 900, scrapQty: 100});
  assert.ok(waste.ok);
  assert.equal(waste.scrapPctOfInput, 10);
  assert.equal(waste.goodYieldPct, 90);

  const rty = calculateYieldFpyRty([
    {name: 'Cut', unitsStarted: 100, unitsPassedFirstPass: 95},
    {name: 'Weld', unitsStarted: 95, unitsPassedFirstPass: 85},
  ]);
  assert.ok(rty.ok && rty.rtyPct < 86);

  const trace = traceLotGenealogy([
    {id: '1', inputLot: 'RAW-01', outputBatch: 'WIP-01', materialName: 'Alu', qtyUsed: '10', dateYmd: '2026-07-01'},
    {id: '2', inputLot: 'WIP-01', outputBatch: 'FG-09', materialName: 'Housing', qtyUsed: '10', dateYmd: '2026-07-02'},
  ], 'WIP-01');
  assert.deepEqual(trace.forwardAffectedBatches, ['FG-09']);
  assert.deepEqual(trace.backwardSourceLots, ['RAW-01']);

  const pareto = computeDefectPareto([{defectType: 'Scratch', qty: 30}, {defectType: 'Dent', qty: 10}, {defectType: 'Scratch', qty: 10}]);
  assert.equal(pareto[0].defectType, 'Scratch');
  assert.equal(pareto[0].pct, 80);

  const xbar = computeXbarRChart([[10.1, 10.0, 9.9], [10.2, 10.0, 10.1], [9.8, 10.0, 10.0]]);
  assert.ok(xbar.ok && xbar.subgroupSize === 3);

  const pChart = computePChart([{inspected: 100, defective: 2}, {inspected: 100, defective: 4}]);
  assert.ok(pChart.ok && pChart.pBar === 0.03);

  const cChart = computeCChart([2, 3, 1, 2]);
  assert.ok(cChart.ok && cChart.cBar === 2);

  const cpk = calculateProcessCapability({values: [10.0, 10.01, 9.99, 10.02, 9.98], lsl: 9.8, usl: 10.2});
  assert.ok(cpk.ok && cpk.cp > 2 && cpk.warnings.some((w) => w.includes('Small sample')));

  const stack = calculateToleranceStackUp([
    {id: '1', label: 'A', direction: 1, nominal: 50, plusTol: 0.2, minusTol: 0.1},
    {id: '2', label: 'B', direction: -1, nominal: 20, plusTol: 0.1, minusTol: 0.1},
  ]);
  assert.ok(stack.ok);
  assert.equal(stack.nominalResult, 30);
  assert.equal(stack.worstCaseMax, 30.3);
  assert.equal(stack.worstCaseMin, 29.8);

  const cnc = calculateCuttingSpeedAndFeed({unitSystem: 'metric', toolDiameter: 10, surfaceSpeed: 100, flutes: 4, chipLoadPerTooth: 0.05});
  assert.ok(cnc.ok && cnc.spindleRpm === 3183);

  const holes = generateBoltHoleCircle({centerX: 0, centerY: 0, pcdRadius: 50, holeCount: 4, startAngleDeg: 0});
  assert.equal(holes.length, 4);
  assert.equal(holes[0].x, 50);
  assert.equal(holes[1].y, 50);
});

test('Suite 54 Human Resources & Workforce Management Engines (#1351–#1375)', () => {
  const ic = detectInterviewConflicts([
    {id: '1', candidateName: 'A', interviewer: 'Jane', dateYmd: '2026-08-01', startHm: '09:00', durationMin: 60},
    {id: '2', candidateName: 'B', interviewer: 'Jane', dateYmd: '2026-08-01', startHm: '09:30', durationMin: 60},
  ]);
  assert.equal(ic.length, 1);

  const sc = computeWeightedScorecard([
    {name: 'Tech', weight: 60, score: 4, maxScore: 5},
    {name: 'Comm', weight: 40, score: 5, maxScore: 5},
  ]);
  assert.ok(sc.ok && sc.weightedPct === 88);

  const gap = analyzeSkillsGap([{skill: 'CNC', requiredLevel: 3}], [{employee: 'Sam', levels: {CNC: 2}}]);
  assert.equal(gap.coverageByEmployee[0].gaps[0].gap, 1);
  assert.equal(gap.coverageBySkill[0].coveragePct, 0);

  const roster = generateRotationRoster({
    employees: ['A', 'B', 'C'],
    patternTokens: ['D', 'E', 'OFF'],
    weeks: 1,
    shiftTimes: {D: {startHm: '06:00', durationHrs: 8}, E: {startHm: '14:00', durationHrs: 8}},
  });
  assert.ok(roster.length >= 12);
  const rc = detectRosterConflicts(
    [
      {id: '1', employee: 'A', dayIndex: 0, shiftCode: 'E', startMinFromMidnight: 14 * 60, durationMin: 480},
      {id: '2', employee: 'A', dayIndex: 1, shiftCode: 'D', startMinFromMidnight: 6 * 60, durationMin: 480},
    ],
    10
  );
  assert.equal(rc.length, 1); // 24*60 + 360 - (14*60+480) = 480 min = 8h < 10h rest

  const ot = calculateOvertimeBreakdown({hourlyRate: 20, regularHours: 40, weekdayOtHours: 4, weekdayOtMultiplier: 1.5, weekendOtHours: 2, weekendOtMultiplier: 2, holidayOtHours: 0, holidayOtMultiplier: 2.5});
  assert.ok(ot.ok && ot.totalPay === 1000);

  const pay = calculatePayrollWorksheet({baseSalary: 5000, overtimePay: 200, allowances: [{id: '1', label: 'Meal', amount: 100}], deductions: [{id: '2', label: 'Tax', amount: 800}]});
  assert.ok(pay.ok && pay.grossPay === 5300 && pay.netPay === 4500);

  const sal = calculateSalaryStructure(4000, [
    {id: '1', name: 'HRA', category: 'Earning', mode: 'pct_of_base', value: 25},
    {id: '2', name: 'Health', category: 'Benefit', mode: 'fixed', value: 300},
    {id: '3', name: 'Tax', category: 'Deduction', mode: 'fixed', value: 600},
  ]);
  assert.ok(sal.ok && sal.grossCash === 5000 && sal.totalCtc === 5300 && sal.estimatedNetCash === 4400);

  const lv = calculateLeaveLedgerSummary({carryoverFromPriorYear: 10, maxCarryoverCap: 5, accrualRatePerPeriod: 1.5, periodsCompleted: 6, adjustmentsDays: 1, usedDays: 4});
  assert.ok(lv.ok && lv.effectiveCarryover === 5 && lv.totalAvailable === 15 && lv.remainingBalance === 11);

  const att = analyzeAttendanceRecords([
    {employee: 'A', dateYmd: '2026-07-01', status: 'Present', lateMinutes: 0},
    {employee: 'A', dateYmd: '2026-07-02', status: 'Present', lateMinutes: 12},
    {employee: 'A', dateYmd: '2026-07-03', status: 'Absent', lateMinutes: 0},
  ], 5);
  assert.equal(att.lateCount, 1);
  assert.equal(att.absentCount, 1);
});

test('Suite 55 Professional Photography & Studio Management Engines (#1376–#1400)', () => {
  const ev = calculateEv100(8, 1 / 125, 100);
  assert.ok(ev.ok && Math.abs(ev.ev100 - 13) < 0.05);

  const solved = solveExposureParameter({solveFor: 'shutter', ev100: 13, apertureN: 5.6, shutterSec: 0, iso: 100});
  assert.ok(solved.ok && Math.abs(solved.shutterSec - 0.0038) < 0.001);

  const dof = calculateDepthOfField({focalMm: 50, fStop: 2.8, distM: 3, cocMm: 0.03});
  assert.ok(dof.ok && dof.nearLimitM < 3 && (dof.farLimitM ?? 0) > 3 && dof.hyperfocalM > 25);

  const hyp = calculateHyperfocal(24, 8, 0.03);
  assert.ok(hyp.ok && Math.abs(hyp.hyperfocalM - 2.42) < 0.05 && Math.abs(hyp.nearLimitM - 1.21) < 0.05);

  const fov = calculateFieldOfView({focalMm: 35, sensorWmm: 36, sensorHmm: 24, subjectDistM: 5});
  assert.ok(fov.ok && Math.abs(fov.fovHorizontalDeg - 54.43) < 0.2);

  const eq = calculateEquivalentFocalLength(35, 1.8, 1.5);
  assert.ok(eq.ok && eq.equivalentFocalMm === 52.5 && eq.equivalentDofFStop === 2.7 && eq.exposureFStopUnchanged === 1.8);

  const flash = calculateFlashGuideNumber({solveFor: 'distance', gn100m: 60, distanceM: 0, fStop: 4, iso: 400, powerFraction: 0.25});
  assert.ok(flash.ok && flash.effectiveGnM === 60 && flash.distanceM === 15);

  const nd = calculateLongExposureNd({baseShutterSec: 1 / 125, mode: 'stops', ndStops: 10, ndFactor: 1000});
  assert.ok(nd.ok && nd.factor === 1024 && Math.abs(nd.targetShutterSec - 8.192) < 0.01);

  const tl = calculateTimelapse({solveFor: 'frames', intervalSec: 5, eventDurationMin: 30, frameCount: 0, fps: 24, mbPerFrame: 20});
  assert.ok(tl.ok && tl.frameCount === 360 && tl.clipDurationSec === 15);

  const star = calculateStarTrailPlan({frameExposureSec: 30, writeGapSec: 2, mode: 'by_duration', shotCount: 0, totalMinutes: 64, focalMm: 14, cropFactor: 1, fStop: 2.8, pixelPitchUm: 5.9});
  assert.ok(star.ok && star.shotCount === 120 && Math.abs(star.rule500MaxSec - 35.7) < 0.2);

  const pano = calculatePanoramaGrid({focalMm: 50, sensorWmm: 36, sensorHmm: 24, orientation: 'portrait', targetFovH: 120, targetFovV: 40, overlapPct: 30});
  assert.ok(pano.ok && pano.cols >= 5 && pano.rows >= 1);

  const crop = calculateAspectCropDimensions({origW: 6000, origH: 4000, ratioW: 4, ratioH: 5, orientation: 'portrait'});
  assert.ok(crop.ok && crop.outW === 3200 && crop.outH === 4000);

  const kSwatch = kelvinToApproximateSrgb(5600);
  assert.ok(kSwatch.hex.startsWith('#') && kSwatch.r > 240);
  assert.ok(calcMiredShift(5600, 3200) > 100);

  const lr = calculateLightingRatio({keyVal: 200, fillVal: 50, unitMode: 'ws'});
  assert.ok(lr.ok && lr.keyToFillRatio === 4 && lr.stopDelta === 2);

  const naming = expandPhotoFileNamingTemplate({template: '{date}_{client}_{seq}', dateStr: '2026-07-01', client: 'Acme', shoot: 'Studio', customTag: '', startSeq: 1, padDigits: 4, count: 3, ext: 'cr3'});
  assert.equal(naming.filenames[0], '2026-07-01_Acme_0001.cr3');
  assert.equal(naming.duplicates.length, 0);

  const bkConf = detectPhotoBookingConflicts([
    {id: '1', dateYmd: '2026-07-10', startHm: '10:00', endHm: '12:00', location: 'Studio', title: 'S1'},
    {id: '2', dateYmd: '2026-07-10', startHm: '11:30', endHm: '13:00', location: 'Studio', title: 'S2'},
  ]);
  assert.equal(bkConf.length, 1);

  const quote = calculatePhotographyPackageQuote({shootHours: 4, shootRate: 200, editHours: 2, editRate: 100, travelDistance: 20, travelRate: 1, licensingAndPrints: 80, discountPct: 10, taxPct: 10});
  assert.equal(quote.subtotal, 1100);
  assert.equal(quote.discountAmt, 110);
  assert.equal(quote.totalQuote, 1089);

  const arch = estimateArchiveStorage({shootsPerYear: 10, photosPerShoot: 100, rawPct: 100, rawMb: 50, jpegMb: 10, years: 2});
  assert.equal(arch.totalPhotosPerYear, 1000);
  assert.ok(Math.abs(arch.backup321TotalTb - arch.multiYearPrimaryTb * 3) < 0.02);
});
