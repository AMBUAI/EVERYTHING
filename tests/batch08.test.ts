import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {TOOLS_BATCH_08} from '../src/registry/toolsBatch08.ts';
import {ALL_TOOLS, getBatchTools} from '../src/registry/toolsRegistry.ts';
import {
  analyzeDimensionalExpression,
  calcGradesSummary,
  calcSessionDurationMinutes,
  convertCgpaToPercentage,
  convertPercentageToCgpa,
  detectTimetableOverlaps,
  estimateBookReadingTime,
  formatReadableFormula,
  scoreAnswerSheet,
} from '../src/suites/suite16-education/batch08EduEngines.ts';
import {
  calcCompoundGearTrain,
  calcElectricalPower,
  calcProjectileTrajectory,
  calcSimplySupportedBeam,
  calcSoundSpeedInDryAir,
  calcStressStrain,
  calcTransformerRatio,
  calcVoltageDivider,
  convertBatteryCapacity,
  decodeCapacitorCode,
  decodeResistorBands,
  encodeOhmsToResistorBands,
  estimateBatteryRuntime,
  evaluateResistorNetworkExpression,
  sampleSafeMathFunction,
  solveOhmsLaw,
  solveSimpleCircuit,
  solveWaveEquation,
} from '../src/suites/suite23-engineering/batch08ScienceEngines.ts';
import {
  calcCompostMix,
  calcCropPopulation,
  calcCropYield,
  calcDripFlow,
  calcFertilizerBlend,
  calcFertilizerRequirement,
  calcHarvestLoss,
  calcIrrigationVolume,
  calcPolygonAreaShoelace,
  calcRainwaterHarvest,
  calcSeedRate,
  calcSoilBulkDensity,
  calcTransportEmissionsCompare,
  calcWaterTankCapacity,
} from '../src/suites/suite25-environment/batch08AgriEngines.ts';
import {
  analyzeDocumentReadability,
  calcHabitStreakStats,
  calcMonthlyCompletionPct,
  calcWcagContrast,
  inspectHtmlAccessibility,
  summarizeTimeAudit,
  validateSafeUrl,
} from '../src/suites/suite20-productivity/batch08ProdAccessEngines.ts';

test('Batch 08 Registry & Routing: >= 990 total tools, 100 Batch 08 tools (#701..#800), unique IDs, explicit routes & security hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 990);
  const b8 = getBatchTools('batch-08');
  assert.equal(b8.length, 100);
  assert.equal(TOOLS_BATCH_08.length, 100);
  assert.equal(b8[0].batchNumber, '701');
  assert.equal(b8[b8.length - 1].batchNumber, '800');

  const nums = new Set(b8.map((t) => Number(t.batchNumber)));
  for (let n = 701; n <= 800; n++) {
    assert.ok(nums.has(n), `Missing Batch 08 tool #${n}`);
  }

  const seenIds = new Set<string>();
  for (const t of ALL_TOOLS) {
    assert.equal(seenIds.has(t.id), false, `Duplicate ID: ${t.id}`);
    seenIds.add(t.id);
  }

  const devDep = b8.filter((t) => t.availability === 'DEVICE_DEPENDENT').map((t) => t.id);
  const hybrid = b8.filter((t) => t.availability === 'HYBRID').map((t) => t.id);
  assert.deepEqual(devDep, ['b8-787-text-to-speech-reader']);
  assert.deepEqual(hybrid, ['b8-788-speech-to-text-notepad']);
  assert.equal(b8.filter((t) => t.availability === 'OFFLINE').length, 98);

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

  for (const t of b8) {
    const code = readSuite(t.suiteId);
    assert.ok(
      code.includes(`'${t.componentKey}'`),
      `Tool ${t.id} (${t.componentKey}) missing explicit componentKey branch in ${t.suiteId}`,
    );
  }

  const batch08Files = [
    'src/suites/suite16-education/batch08EduEngines.ts',
    'src/suites/suite16-education/batch08EduPartA.tsx',
    'src/suites/suite16-education/batch08EduPartB.tsx',
    'src/suites/suite23-engineering/batch08ScienceEngines.ts',
    'src/suites/suite23-engineering/batch08SciPartA.tsx',
    'src/suites/suite23-engineering/batch08SciPartB.tsx',
    'src/suites/suite25-environment/batch08AgriEngines.ts',
    'src/suites/suite25-environment/batch08AgriPartA.tsx',
    'src/suites/suite25-environment/batch08AgriPartB.tsx',
    'src/suites/suite20-productivity/batch08ProdAccessEngines.ts',
    'src/suites/suite20-productivity/batch08ProdPartA.tsx',
    'src/suites/suite24-accessibility/batch08AccessPartA.tsx',
  ];
  for (const rel of batch08Files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.equal(/\beval\s*\(/.test(content), false, `Forbidden eval() found in ${rel}`);
    assert.equal(/\bnew\s+Function\b/.test(content), false, `Forbidden new Function found in ${rel}`);
    assert.equal(/dangerouslySetInnerHTML/.test(content), false, `Forbidden dangerouslySetInnerHTML found in ${rel}`);
    assert.equal(/Math\.random\s*\(/.test(content), false, `Forbidden Math.random() found in ${rel}`);
    assert.equal(/window\.open\s*\(/.test(content), false, `Forbidden window.open() found in ${rel}`);
  }

  assert.ok(searchTools({query: 'Grade Calculator'}).some((t) => t.id === 'b8-701-grade-calculator'));
  assert.ok(searchTools({query: 'Resistor Colour Code'}).some((t) => t.id === 'b8-728-resistor-colour-code-decoder'));
  assert.ok(searchTools({query: 'Crop Plant Population'}).some((t) => t.id === 'b8-751-crop-plant-population-calc'));
  assert.ok(searchTools({query: 'Personal Productivity Dashboard'}).some((t) => t.id === 'b8-800-personal-productivity-dashboard'));
});

test('Batch 08 Education Engines (#701..#725)', () => {
  const grades = calcGradesSummary([
    {id: '1', name: 'Math', obtained: 90, max: 100},
    {id: '2', name: 'Physics', obtained: 70, max: 100},
  ]);
  assert.equal(grades.ok, true);
  if (grades.ok) {
    assert.equal(grades.result.overallPercentage, 80);
    assert.equal(grades.result.overallGrade, 'A');
    assert.equal(grades.result.allPassed, true);
  }
  assert.equal(calcGradesSummary([{id: '1', name: 'Bad', obtained: 110, max: 100}]).ok, false);

  const pct = convertCgpaToPercentage(8.5, 10, 9.5, 0);
  assert.equal(pct.ok, true);
  if (pct.ok) assert.equal(pct.percentage, 80.75);

  const cgpa = convertPercentageToCgpa(85, 10, 10, 0);
  assert.equal(cgpa.ok, true);
  if (cgpa.ok) assert.equal(cgpa.cgpa, 8.5);

  const overlaps = detectTimetableOverlaps([
    {id: 'a', day: 'Mon', subject: 'Math', startTime: '09:00', endTime: '10:30', color: 'blue'},
    {id: 'b', day: 'Mon', subject: 'Bio', startTime: '10:00', endTime: '11:00', color: 'green'},
  ]);
  assert.equal(overlaps.length, 1);
  assert.equal(overlaps[0].overlapMinutes, 30);
  assert.equal(calcSessionDurationMinutes('09:15', '10:45'), 90);

  const scored = scoreAnswerSheet(['A', 'B', 'C', 'D'], ['A', 'C', '', 'D'], 4, 1);
  assert.equal(scored.ok, true);
  if (scored.ok) {
    assert.equal(scored.report.correct, 2);
    assert.equal(scored.report.incorrect, 1);
    assert.equal(scored.report.unanswered, 1);
    assert.equal(scored.report.rawScore, 7);
  }

  const readEst = estimateBookReadingTime({
    mode: 'words',
    count: 60000,
    wordsPerPage: 250,
    wpm: 200,
    dailyMinutes: 60,
    startYmd: '2026-01-01',
  });
  assert.equal(readEst.ok, true);
  if (readEst.ok) {
    assert.equal(readEst.result.totalMinutes, 300);
    assert.equal(readEst.result.daysToFinish, 5);
  }

  assert.ok(formatReadableFormula('x^2 + sqrt(pi)').includes('²'));
  const dimOk = analyzeDimensionalExpression('kg * m / s^2 = Force');
  assert.equal(dimOk.ok, true);
  if (dimOk.ok) assert.equal(dimOk.consistent, true);
  assert.equal(analyzeDimensionalExpression('kg * m = Force').ok, false);
});

test('Batch 08 Science & Engineering Engines (#726..#750)', () => {
  const ohm = solveOhmsLaw({v: 12, r: 4});
  assert.equal(ohm.ok, true);
  if (ohm.ok) {
    assert.equal(ohm.i, 3);
    assert.equal(ohm.powerW, 36);
  }
  assert.equal(solveOhmsLaw({v: 12}).ok, false);

  const pwr = calcElectricalPower('vi', 24, 2);
  assert.equal(pwr.ok, true);
  if (pwr.ok) assert.equal(pwr.watts, 48);

  const dec = decodeResistorBands({bands: 4, b1: 'brown', b2: 'black', mult: 'red', tol: 'gold'});
  assert.equal(dec.ok, true);
  if (dec.ok) assert.equal(dec.ohms, 1000);
  const enc = encodeOhmsToResistorBands(4700, 4, 5);
  assert.equal(enc.ok, true);
  if (enc.ok) assert.deepEqual(enc.bandIds, ['yellow', 'violet', 'red', 'gold']);

  const net = evaluateResistorNetworkExpression('100 + (200 || 200)');
  assert.equal(net.ok, true);
  if (net.ok) assert.equal(net.totalOhms, 200);

  const cap = decodeCapacitorCode('104K');
  assert.equal(cap.ok, true);
  if (cap.ok) assert.equal(cap.nF, 100);
  assert.equal(decodeCapacitorCode('47').ok, false);

  const circ = solveSimpleCircuit('parallel', 10, [
    {id: '1', label: 'R1', ohms: 10},
    {id: '2', label: 'R2', ohms: 10},
  ]);
  assert.equal(circ.ok, true);
  if (circ.ok) {
    assert.equal(circ.totalOhms, 5);
    assert.equal(circ.totalCurrentA, 2);
  }

  const div = calcVoltageDivider(10, 1000, 1000, 1000);
  assert.equal(div.ok, true);
  if (div.ok) {
    assert.equal(div.voutUnloaded, 5);
    assert.ok(Math.abs((div.voutLoaded ?? 0) - 3.333333) < 1e-4);
  }

  const bat = estimateBatteryRuntime({
    capacityVal: 100,
    capacityUnit: 'Ah',
    batteryVoltageV: 12,
    loadVal: 120,
    loadUnit: 'W',
    efficiencyPct: 90,
  });
  assert.equal(bat.ok, true);
  if (bat.ok) assert.equal(bat.hours, 9);

  const capConv = convertBatteryCapacity(2000, 'mAh', 3.7);
  assert.equal(capConv.ok, true);
  if (capConv.ok) assert.ok(Math.abs(capConv.Wh - 7.4) < 1e-6);

  const xf = calcTransformerRatio(120, 100, 25);
  assert.equal(xf.ok, true);
  if (xf.ok) {
    assert.equal(xf.vs, 30);
    assert.equal(xf.mode, 'Step-Down');
  }

  const wv = solveWaveEquation({speedMs: 340, freqHz: 170});
  assert.equal(wv.ok, true);
  if (wv.ok) assert.equal(wv.wavelengthM, 2);
  assert.ok(Math.abs(calcSoundSpeedInDryAir(20) - 343.42) < 1e-6);

  const proj = calcProjectileTrajectory(20, 45, 0, 10);
  assert.equal(proj.ok, true);
  if (proj.ok) assert.ok(Math.abs(proj.result.rangeM - 40) < 1e-6);

  const gear = calcCompoundGearTrain([{driverTeeth: 10, drivenTeeth: 30}, {driverTeeth: 12, drivenTeeth: 24}], 600);
  assert.equal(gear.ok, true);
  if (gear.ok) {
    assert.equal(gear.totalRatio, 6);
    assert.equal(gear.outputRpm, 100);
  }

  const beam = calcSimplySupportedBeam({loadType: 'center_point', spanL: 4, loadMag: 1000});
  assert.equal(beam.ok, true);
  if (beam.ok) assert.equal(beam.maxMomentNm, 1000);

  const ss = calcStressStrain(1000, 0.01, 0.001, 1);
  assert.equal(ss.ok, true);
  if (ss.ok) assert.equal(ss.stressPa, 100000);

  const plot = sampleSafeMathFunction('sin(x) + x^2', -2, 2, 40);
  assert.equal(plot.ok, true);
  assert.equal(sampleSafeMathFunction('window.alert(1)', -1, 1, 20).ok, false);
});

test('Batch 08 Agriculture & Environment Engines (#751..#775)', () => {
  const pop = calcCropPopulation(1, 'ha', 50, 20);
  assert.equal(pop.ok, true);
  if (pop.ok) assert.equal(pop.plantsTotal, 100000);

  const seed = calcSeedRate({
    areaHa: 2,
    targetPlantsPerM2: 40,
    weightMode: 'tsw',
    weightValue: 250,
    germinationPct: 90,
    establishmentPct: 80,
  });
  assert.equal(seed.ok, true);
  if (seed.ok) assert.ok(seed.requiredKg > 270);

  const fert = calcFertilizerRequirement(92, 46, 3);
  assert.equal(fert.ok, true);
  if (fert.ok) assert.equal(fert.totalFertilizerKg, 600);

  const blend = calcFertilizerBlend([
    {id: '1', name: 'Urea', massKg: 100, nPct: 46, p2o5Pct: 0, k2oPct: 0},
    {id: '2', name: 'Gypsum', massKg: 100, nPct: 0, p2o5Pct: 0, k2oPct: 0, otherLabel: 'S', otherPct: 12},
  ]);
  assert.equal(blend.ok, true);
  if (blend.ok) {
    assert.equal(blend.totalN, 46);
    assert.deepEqual(blend.otherTotals, [{label: 'S', kg: 12}]);
  }

  const poly = calcPolygonAreaShoelace([{x: 0, y: 0}, {x: 10, y: 0}, {x: 10, y: 5}, {x: 0, y: 5}]);
  assert.equal(poly.ok, true);
  if (poly.ok) assert.equal(poly.areaSqUnits, 50);

  const irr = calcIrrigationVolume(1000, 25, 80);
  assert.equal(irr.ok, true);
  if (irr.ok) assert.equal(irr.grossVolumeM3, 31.25);

  const drip = calcDripFlow(100, 2, 30);
  assert.equal(drip.ok, true);
  if (drip.ok) assert.equal(drip.totalLiters, 100);

  const tank = calcWaterTankCapacity({shape: 'rect', lengthM: 2, widthM: 3, heightM: 1.5});
  assert.equal(tank.ok, true);
  if (tank.ok) assert.equal(tank.liters, 9000);

  const rain = calcRainwaterHarvest(100, 50, 0.85);
  assert.equal(rain.ok, true);
  if (rain.ok) assert.equal(rain.collectedLiters, 4250);

  const yld = calcCropYield(10, 4.5, 2);
  assert.equal(yld.ok, true);
  if (yld.ok) assert.equal(yld.kgPerHa, 4500);

  const loss = calcHarvestLoss(500, 25);
  assert.equal(loss.ok, true);
  if (loss.ok) assert.equal(loss.lossPct, 5);

  const bd = calcSoilBulkDensity(132.5, 100);
  assert.equal(bd.ok, true);
  if (bd.ok) assert.equal(bd.gPerCm3, 1.325);

  const comp = calcCompostMix([
    {id: '1', name: 'Leaves', parts: 3, cnRatio: 50},
    {id: '2', name: 'Scraps', parts: 1, cnRatio: 15},
  ], 40);
  assert.equal(comp.ok, true);
  if (comp.ok) {
    assert.equal(comp.items[0].qtyKg, 30);
    assert.equal(comp.weightedCnRatio, 41.25);
  }

  const tr = calcTransportEmissionsCompare(100, 2, 0.171, 'per_vehicle');
  assert.equal(tr.ok, true);
  if (tr.ok) assert.equal(tr.perPersonKgCo2e, 8.55);
});

test('Batch 08 Productivity & Accessibility Engines (#776..#800)', () => {
  const audit = summarizeTimeAudit([
    {id: '1', dateYmd: '2026-05-01', category: 'Work', minutes: 120, label: 'Build'},
    {id: '2', dateYmd: '2026-05-01', category: 'Study', minutes: 60, label: 'Read'},
  ]);
  assert.equal(audit.totalMinutes, 180);
  assert.equal(audit.byCategory.find((c) => c.category === 'Work')?.percentage, 66.7);

  const streak = calcHabitStreakStats(['2026-05-01', '2026-05-02', '2026-05-04', '2026-05-05'], '2026-05-05');
  assert.equal(streak.currentStreak, 2);
  assert.equal(streak.longestStreak, 2);
  assert.ok(calcMonthlyCompletionPct(['2026-05-01', '2026-05-02'], 2026, 5) > 6);

  assert.equal(validateSafeUrl('https://example.org/docs').ok, true);
  assert.equal(validateSafeUrl('javascript:alert(1)').ok, false);
  assert.equal(validateSafeUrl('data:text/html,hi').ok, false);

  const wcag = calcWcagContrast('#000000', '#FFFFFF');
  assert.equal(wcag.ok, true);
  if (wcag.ok) {
    assert.equal(wcag.ratio, 21);
    assert.equal(wcag.aaaNormal, true);
  }

  const a11y = inspectHtmlAccessibility('<h1>Title</h1><h3>Skip</h3><img src="x.png"><a href="/a">click here</a><input type="text"><button></button>');
  assert.equal(a11y.headingSkips.length, 1);
  assert.equal(a11y.imagesMissingAlt.length, 1);
  assert.equal(a11y.genericLinkTexts.length, 1);
  assert.equal(a11y.unlabeledInputs.length, 1);
  assert.equal(a11y.emptyInteractive.length, 1);
  assert.equal(a11y.totalIssues, 5);

  const read = analyzeDocumentReadability('Short sentences make text easy to read. Clear prose helps everyone.');
  assert.equal(read.sentences, 2);
  assert.ok(read.words >= 10);
  assert.ok(read.fleschReadingEase > 50);
});
