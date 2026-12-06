import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_20} from '../src/registry/toolsBatch20.ts';
import {ALL_TOOLS, getBatchTools, getToolById, getToolsBySuite} from '../src/registry/toolsRegistry.ts';
import {
  addDaysYmd,
  calcReagentDilution,
  calcReagentMassPrep,
  convertLabResultValue,
  evaluateQcControlSeries,
  verifyAuditHashChain,
} from '../src/suites/suite76-laboratory-lims/batch20LimsEngines.ts';
import {
  calcApiFromSg,
  calcDarcyPressureDrop,
  calcDrillingFluidVolume,
  calcGasOilRatio,
  calcGasProductionRate,
  calcOilProductionRate,
  calcOilTankCapacity,
  calcPetroleumDensityAndApi,
  calcPetroleumStorageLoss,
  calcPipelineInternalVolume,
  calcSgFromApi,
  calcWaterCut,
  convertMudDensity,
  convertTankVolume,
} from '../src/suites/suite77-oil-gas-ops/batch20OilGasEngines.ts';
import {
  calcBulkDensity,
  calcEquipmentUtilisation,
  calcHaulCycleTime,
  calcHaulageCost,
  calcMineralRecoveryRate,
  calcMiningExcavationVolume,
  calcMiningProductionCost,
  calcOreGrade,
  calcOreTonnage,
  calcStockpileVolume,
} from '../src/suites/suite78-mining-minerals/batch20MiningEngines.ts';
import {
  calcGoldAlloyMix,
  calcGoldPricePerGram,
  calcJewelleryMakingCost,
  calcJewelleryProfitMargin,
  calcJewelleryWastage,
  calcPreciousMetalValue,
  convertGemstoneWeight,
  convertGoldKaratPurity,
  convertPreciousMetalWeight,
  convertRingSizeByCircumference,
} from '../src/suites/suite79-jewellery-metals/batch20JewelleryEngines.ts';

test('Batch 20 Registry & Routing: 2,186 total tools, 79 suites, 100 Batch 20 tools (#1901–#2000), suite-76..79 routing & hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 2186);
  assert.ok(SUITES.length >= 79);

  const b20 = getBatchTools('batch-20');
  assert.equal(b20.length, 100);
  assert.equal(TOOLS_BATCH_20.length, 100);

  const nums = new Set(b20.map((t) => Number(t.batchNumber)));
  for (let n = 1901; n <= 2000; n++) {
    assert.ok(nums.has(n), `Missing Batch 20 tool #${n}`);
  }

  for (let b = 1; b <= 20; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length, 'Duplicate tool IDs detected');

  for (const s of SUITES) {
    assert.ok(getToolsBySuite(s.id).length > 0, `Suite ${s.id} has no tools`);
  }

  assert.equal(getToolsBySuite('suite-76').length, 25);
  assert.equal(getToolsBySuite('suite-77').length, 25);
  assert.equal(getToolsBySuite('suite-78').length, 25);
  assert.equal(getToolsBySuite('suite-79').length, 25);

  for (const t of b20) {
    const num = Number(t.batchNumber);
    if (num <= 1925) assert.equal(t.suiteId, 'suite-76');
    else if (num <= 1950) assert.equal(t.suiteId, 'suite-77');
    else if (num <= 1975) assert.equal(t.suiteId, 'suite-78');
    else assert.equal(t.suiteId, 'suite-79');
    assert.ok(getToolById(t.id), `Registry lookup failed for ${t.id}`);
  }

  // Verify search discovers representative tools across Suites 76-79
  assert.ok(searchTools({query: 'levey jennings', favorites: []}).some((r) => r.id === 'b20-1914-laboratory-quality-control-chart-builder'));
  assert.ok(searchTools({query: 'api gravity', favorites: []}).some((r) => r.id === 'b20-1936-api-gravity-calculator'));
  assert.ok(searchTools({query: 'ore grade', favorites: []}).some((r) => r.id === 'b20-1956-ore-grade-calculator'));
  assert.ok(searchTools({query: 'ring size converter', favorites: []}).some((r) => r.id === 'b20-1995-ring-size-conversion-tool'));

  // Verify every Suite 76-79 dashboard shortcut ID resolves cleanly + zero banned security/simulation patterns
  const dirs = [
    'suite76-laboratory-lims',
    'suite77-oil-gas-ops',
    'suite78-mining-minerals',
    'suite79-jewellery-metals',
  ];
  const banned = ['eval(', 'new Function(', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert(', 'window.open('];
  for (const dir of dirs) {
    const fullDir = path.resolve(process.cwd(), 'src/suites', dir);
    const files = fs.readdirSync(fullDir);
    assert.ok(files.includes('index.tsx'), `${dir} missing index.tsx`);
    for (const file of files) {
      const content = fs.readFileSync(path.join(fullDir, file), 'utf8');
      for (const pat of banned) {
        assert.ok(!content.includes(pat), `${dir}/${file} contains banned pattern ${pat}`);
      }
      const matches = content.matchAll(/'(b20-19\d\d-[a-z0-9-]+)'/g);
      for (const m of matches) {
        assert.ok(getToolById(m[1]), `Dashboard shortcut ID ${m[1]} missing from central registry`);
      }
    }
  }
});

test('Suite 76 LIMS engines: reagent prep, QC chart evaluation, unit normaliser, dates & hash chain verification', async () => {
  const massRes = calcReagentMassPrep({
    targetConc: 100,
    targetConcUnit: 'mM',
    finalVolume: 250,
    volumeUnit: 'mL',
    molecularWeightGPerMol: 58.44,
  });
  assert.equal(massRes.valid, true);
  assert.equal(massRes.massGrams, 1.461);
  assert.equal(calcReagentMassPrep({targetConc: -1, targetConcUnit: 'M', finalVolume: 100, volumeUnit: 'mL', molecularWeightGPerMol: 58.44}).valid, false);

  const dil = calcReagentDilution({
    stockConc: 1,
    stockUnit: 'M',
    targetConc: 50,
    targetUnit: 'mM',
    finalVolume: 200,
    volumeUnit: 'mL',
  });
  assert.equal(dil.valid, true);
  assert.equal(dil.stockVolume, 10);
  assert.equal(dil.diluentVolume, 190);
  assert.equal(calcReagentDilution({stockConc: 0.01, stockUnit: 'M', targetConc: 1, targetUnit: 'M', finalVolume: 100, volumeUnit: 'mL'}).valid, false);

  const qc = evaluateQcControlSeries({
    values: [
      {label: 'R1', value: 99.5},
      {label: 'R2', value: 100.2},
      {label: 'R3', value: 100.8},
      {label: 'R4', value: 108.5},
    ],
    targetMean: 100,
    lcl: 95,
    ucl: 105,
  });
  assert.equal(qc.valid, true);
  assert.equal(qc.outOfLimitCount, 1);

  const norm = convertLabResultValue(180, 'glu_mgdl_mmol');
  assert.equal(norm.valid, true);
  assert.equal(norm.originalValue, 180);
  assert.equal(norm.fromUnit, 'mg/dL');
  assert.ok(Math.abs(norm.convertedValue - 9.99) < 0.02);

  assert.equal(addDaysYmd('2026-01-30', 5), '2026-02-04');

  const fakeHash = async (s: string) => `h_${s}`;
  const ts = '2026-05-01T10:00:00Z';
  const h1 = await fakeHash(`GENESIS|${ts}|CREATED|Sample 1`);
  const h2 = await fakeHash(`${h1}|${ts}|APPROVED|Approved`);
  const validChain = await verifyAuditHashChain(
    [
      {id: '1', timestamp: ts, action: 'CREATED', summary: 'Sample 1', prevHash: 'GENESIS', entryHash: h1},
      {id: '2', timestamp: ts, action: 'APPROVED', summary: 'Approved', prevHash: h1, entryHash: h2},
    ],
    fakeHash
  );
  assert.equal(validChain.valid, true);
  const tamperedChain = await verifyAuditHashChain(
    [
      {id: '1', timestamp: ts, action: 'CREATED', summary: 'TAMPERED', prevHash: 'GENESIS', entryHash: h1},
      {id: '2', timestamp: ts, action: 'APPROVED', summary: 'Approved', prevHash: h1, entryHash: h2},
    ],
    fakeHash
  );
  assert.equal(tamperedChain.valid, false);
  assert.equal(tamperedChain.brokenIndex, 0);
});

test('Suite 77 Oil & Gas engines: rates, water cut, GOR, tanks, API gravity, Darcy dP, linefill & mud weights', () => {
  const oil = calcOilProductionRate(1200, 'bbl', 48, 'hours');
  assert.equal(oil.valid, true);
  assert.equal(oil.bblPerDay, 600);

  const gas = calcGasProductionRate(3500, 'Mcf', 7, 'days');
  assert.equal(gas.valid, true);
  assert.equal(gas.mcfPerDay, 500);

  const wc = calcWaterCut(150, 600);
  assert.equal(wc.valid, true);
  assert.equal(wc.waterCutPercent, 25);
  assert.equal(calcWaterCut(700, 600).valid, false);

  const gor = calcGasOilRatio(450, 500);
  assert.equal(gor.valid, true);
  assert.equal(gor.scfPerBbl, 900);

  const tank = calcOilTankCapacity({shape: 'vertical_cyl', diameterM: 10, lengthOrHeightM: 10, liquidDepthM: 5});
  assert.equal(tank.valid, true);
  assert.ok(Math.abs(tank.fillM3 - tank.totalM3 * 0.5) < 0.01);

  const tv = convertTankVolume(100, 'bbl');
  assert.ok(tv);
  assert.equal(tv.bbl, 100);
  assert.ok(Math.abs(tv.m3 - 15.8987) < 0.01);

  const dens = calcPetroleumDensityAndApi(850, 1);
  assert.equal(dens.valid, true);
  assert.ok(Math.abs(dens.apiGravity - 34.8) < 0.3);

  const api = calcApiFromSg(0.85);
  assert.equal(api.valid, true);
  const sgBack = calcSgFromApi(api.api);
  assert.equal(sgBack.valid, true);
  assert.ok(Math.abs(sgBack.sg - 0.85) < 0.001);

  const dp = calcDarcyPressureDrop({lengthM: 1000, diameterMm: 200, flowRateM3PerHour: 100, densityKgM3: 850, frictionFactor: 0.02});
  assert.equal(dp.valid, true);
  assert.ok(dp.deltaPKpa > 0);

  const pipeV = calcPipelineInternalVolume(1000, 200);
  assert.equal(pipeV.valid, true);
  assert.ok(Math.abs(pipeV.volumeM3 - 31.4159) < 0.01);

  const mud = calcDrillingFluidVolume({holeDiameterIn: 8.5, sectionLengthFt: 1000, pipeOdIn: 5, washoutPercent: 0});
  assert.equal(mud.valid, true);
  assert.ok(mud.annulusBbl < mud.openHoleBbl);
  assert.equal(calcDrillingFluidVolume({holeDiameterIn: 5, sectionLengthFt: 100, pipeOdIn: 6, washoutPercent: 0}).valid, false);

  const mw = convertMudDensity(12, 'ppg');
  assert.ok(mw && Math.abs(mw.sg - 1.438) < 0.01);

  const loss = calcPetroleumStorageLoss(10000, 2000, 3000, 8950);
  assert.equal(loss.valid, true);
  assert.equal(loss.bookClosing, 9000);
  assert.equal(loss.difference, 50);
});

test('Suite 78 Mining engines: ore grade, recovery, tonnage, bulk density, excavation, stockpile, fleet utilisation & haulage', () => {
  const grade = calcOreGrade(31.1034768, 'g', 1, 't');
  assert.equal(grade.valid, true);
  assert.ok(Math.abs(Number(grade.ppmGPerT) - 31.103) < 0.01);
  assert.equal(calcOreGrade(5, 'kg', 2, 'kg').valid, false);

  const rec = calcMineralRecoveryRate(1000, 850, false);
  assert.equal(rec.valid, true);
  assert.equal(rec.recoveryPct, '85');
  assert.equal(calcMineralRecoveryRate(500, 600, false).valid, false);

  const ton = calcOreTonnage(1000, 2.75);
  assert.equal(ton.valid, true);
  assert.equal(ton.tonnes, '2750');

  const bd = calcBulkDensity(2700, 'kg', 1, 'm3');
  assert.equal(bd.valid, true);
  assert.equal(bd.tPerM3, '2.7');
  assert.equal(bd.originalSummary, '2700 kg / 1 m3');

  const exc = calcMiningExcavationVolume('bench', {lenM: 20, widM: 10, heightM: 12});
  assert.equal(exc.valid, true);
  assert.equal(exc.volumeM3, '2400');

  const sp = calcStockpileVolume('cone', {baseDiaM: 20, heightM: 6, swellFactor: 1.25});
  assert.equal(sp.valid, true);
  assert.equal(sp.isEstimate, true);
  assert.ok(Math.abs(Number(sp.looseVolumeM3) - 628.32) < 0.2);

  const util = calcEquipmentUtilisation(12, 9, 1.5, 1.5);
  assert.equal(util.valid, true);
  assert.equal(util.availabilityPct, '87.5');
  assert.equal(util.effectiveUtilisationPct, '75');
  assert.equal(calcEquipmentUtilisation(12, 10, 3, 1).valid, false);

  const cycle = calcHaulCycleTime(4, 9, 2, 5, 100, 5, 50);
  assert.equal(cycle.valid, true);
  assert.equal(cycle.totalCycleMin, '20');
  assert.equal(cycle.tripsPerHourPerTruck, '2.5');
  assert.equal(cycle.fleetTph, '1250');

  const haul = calcHaulageCost(4, 100, 50, 40, 1.5, 7000);
  assert.equal(haul.valid, true);
  assert.equal(haul.fuelCost, '3000');
  assert.equal(haul.totalCost, '10000');
  assert.equal(haul.costPerTonne, '2');

  const mCost = calcMiningProductionCost({labour: 50000, fuel: 25000, equipment: 15000, materials: 5000, maintenance: 5000, tonnageProduced: 10000});
  assert.equal(mCost.valid, true);
  assert.equal(mCost.totalCost, '100000');
  assert.equal(mCost.costPerTonne, '10');
});

test('Suite 79 Jewellery engines: weights, karat purity, alloy mixing, price/g, wastage, margins, carats & ISO ring sizes', () => {
  const mw = convertPreciousMetalWeight(1, 'ozt');
  assert.equal(mw.valid, true);
  assert.equal(mw.g, '31.1035');
  assert.equal(mw.dwt, '20');
  assert.equal(mw.originalSummary, '1 ozt');

  const k = convertGoldKaratPurity(18, 'fromKarat');
  assert.equal(k.valid, true);
  assert.equal(k.purityPct, '75');
  assert.equal(k.finenessPerMille, '750');
  assert.equal(convertGoldKaratPurity(25, 'fromKarat').valid, false);

  const mix = calcGoldAlloyMix(20, 18, 24);
  assert.equal(mix.valid, true);
  assert.equal(mix.pureGoldGrams, '15');
  assert.equal(mix.masterAlloyGrams, '5');
  assert.equal(calcGoldAlloyMix(20, 22, 18).valid, false);

  const ppg = calcGoldPricePerGram(3110.34768, 'ozt', 100, 18);
  assert.equal(ppg.valid, true);
  assert.equal(ppg.pricePerGram24k, '100');
  assert.equal(ppg.pricePerGramAtKarat, '75');

  const val = calcPreciousMetalValue(10, 75, 80, 120, 200);
  assert.equal(val.valid, true);
  assert.equal(val.fineMetalGrams, '7.5');
  assert.equal(val.pureMetalValue, '600');
  assert.equal(val.craftsmanshipAndExtras, '320');
  assert.equal(val.totalIndicativePieceValue, '920');

  const makeCost = calcJewelleryMakingCost({metalWeightG: 10, metalPricePerG: 60, wastagePct: 5, stoneCost: 200, labourCharge: 100, overheadCost: 50, finishingCost: 20});
  assert.equal(makeCost.valid, true);
  assert.equal(makeCost.totalMakingCost, '1000');

  const waste = calcJewelleryWastage(20, 16, 3.5);
  assert.equal(waste.valid, true);
  assert.equal(waste.grossWastageG, '4');
  assert.equal(waste.netLossG, '0.5');
  assert.equal(calcJewelleryWastage(20, 18, 3).valid, false);

  const pm = calcJewelleryProfitMargin(500, 200, 50, 50, 1000);
  assert.equal(pm.valid, true);
  assert.equal(pm.grossProfit, '200');
  assert.equal(pm.markupPct, '25');
  assert.equal(pm.marginPct, '20');

  const gemW = convertGemstoneWeight(2, 'ct');
  assert.equal(gemW.valid, true);
  assert.equal(gemW.g, '0.4');
  assert.equal(gemW.pt, '200');
  assert.equal(gemW.mg, '400');

  const ring = convertRingSizeByCircumference(54.4);
  assert.equal(ring.valid, true);
  assert.equal(ring.nearest?.us, '7');
  assert.equal(ring.nearest?.euIso, 54);
});
