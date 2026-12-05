import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {TOOLS_BATCH_12} from '../src/registry/toolsBatch12.ts';
import {ALL_TOOLS, getBatchTools} from '../src/registry/toolsRegistry.ts';
import {
  analysePetFoodInventory,
  buildSimpleIcs,
  computeDurationMinutesHm,
  computeNextDueDateYmd,
  convertPetWaterToMl,
  convertPetWeight,
  exportSimpleStructuredPdf,
  PET_TRAVEL_AUTHORITIES,
  summarizePetFoodExpenses,
} from '../src/suites/suite17-health/batch12PetEngines.ts';
import {
  analyseGpxTrack,
  CAMPFIRE_AUTHORITIES,
  computeOutdoorTripSplit,
  haversineDistanceKm,
  joinGpxSegments,
  parseGpxXml,
  planTentCapacity,
  removeGpxPoint,
  serializeGpx11,
  splitGpxSegment,
  STARTER_BIRDS,
} from '../src/suites/suite18-travel/batch12OutdoorEngines.ts';
import {
  calcBoardFeetSummary,
  calcCandleMaterials,
  calcCraftMaterialCost,
  calcFabricRequirement,
  calcHandmadePrice,
  calcKnittingRows,
  calcKnittingStitches,
  calcPatternScale,
  calcResinMaterials,
  calcSoapBatchCost,
  calcSoapBatchFromIngredients,
  calcWcagContrast,
  convertCraftLength,
  exportCraftPdf,
  optimiseWoodCuts1D,
} from '../src/suites/suite19-shopping/batch12CraftEngines.ts';
import {
  buildCollectiblesCsv,
  COLLECTION_CATALOGUES,
  findCollectionDuplicates,
  maskSerialNumber,
  normalizeCollectionRecord,
  searchStorageLocations,
  summarizeCollectionValues,
} from '../src/suites/suite26-games/batch12CollectiblesEngines.ts';

test('Batch 12 Registry & Routing: >= 1,390 total tools, 100 Batch 12 tools (#1101..#1200), explicit suite routes & security hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 1390);
  const b12 = getBatchTools('batch-12');
  assert.equal(b12.length, 100);
  assert.equal(TOOLS_BATCH_12.length, 100);
  assert.equal(b12[0].batchNumber, '1101');
  assert.equal(b12[b12.length - 1].batchNumber, '1200');

  const nums = new Set(b12.map((t) => Number(t.batchNumber)));
  for (let n = 1101; n <= 1200; n++) {
    assert.ok(nums.has(n), `Missing Batch 12 tool #${n}`);
  }

  for (let b = 1; b <= 11; b++) {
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

  for (const t of b12) {
    const code = readSuite(t.suiteId);
    assert.ok(
      code.includes(`'${t.componentKey}'`),
      `Tool ${t.id} (${t.componentKey}) missing explicit branch in ${t.suiteId}`
    );
  }

  // Search discovers representative Batch 12 tools across all 4 suites
  assert.ok(searchTools({query: 'pet profile manager'}).some((t) => t.id === 'b12-1101-pet-profile-manager'));
  assert.ok(searchTools({query: 'camping trip planner'}).some((t) => t.id === 'b12-1126-camping-trip-planner'));
  assert.ok(searchTools({query: 'wood cutting optimiser'}).some((t) => t.id === 'b12-1170-wood-cutting-optimiser'));
  assert.ok(searchTools({query: 'personal collections dashboard'}).some((t) => t.id === 'b12-1200-personal-collections-dashboard'));

  // Security & hygiene audit across all Batch 12 files
  const batch12Files = [
    'src/registry/toolsBatch12.ts',
    'src/suites/suite17-health/batch12PetEngines.ts',
    'src/suites/suite17-health/batch12PetPartA.tsx',
    'src/suites/suite17-health/batch12PetPartB.tsx',
    'src/suites/suite18-travel/batch12OutdoorEngines.ts',
    'src/suites/suite18-travel/batch12OutdoorPartA.tsx',
    'src/suites/suite18-travel/batch12OutdoorPartB.tsx',
    'src/suites/suite19-shopping/batch12CraftEngines.ts',
    'src/suites/suite19-shopping/batch12CraftPartA.tsx',
    'src/suites/suite19-shopping/batch12CraftPartB.tsx',
    'src/suites/suite26-games/batch12CollectiblesEngines.ts',
    'src/suites/suite26-games/batch12CollectiblesPartA.tsx',
    'src/suites/suite26-games/batch12CollectiblesPartB.tsx',
  ];
  const banned = ['eval(', 'new Function', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert(', 'window.open('];
  for (const rel of batch12Files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    for (const pat of banned) {
      assert.equal(content.includes(pat), false, `Banned pattern "${pat}" found in ${rel}`);
    }
  }
});

test('Suite 44 Pet Care Engines (#1101–#1125): weight/water conversions, intervals, food stock, ICS & PDF', async () => {
  assert.equal(convertPetWeight(10, 'kg', 'lb'), 22.05);
  assert.equal(convertPetWeight(22.05, 'lb', 'kg'), 10);
  assert.equal(convertPetWaterToMl(2, 'cups'), 473);
  assert.equal(convertPetWaterToMl(1, 'L'), 1000);
  assert.equal(computeDurationMinutesHm('08:15', '09:05'), 50);
  assert.equal(computeNextDueDateYmd('2026-06-01', 30), '2026-07-01');

  const inv = analysePetFoodInventory(
    [
      {
        id: '1', kind: 'b12_pet_food_inv', petId: 'p1', itemName: 'Dry Kibble', brand: 'BrandA',
        quantity: 2, unit: 'bags', lowThreshold: 1, expiryYmd: '2026-10-05',
        purchasePrice: '45', currency: 'USD', storageSpot: 'Pantry',
      },
      {
        id: '2', kind: 'b12_pet_food_inv', petId: 'p1', itemName: 'Wet Cans', brand: 'BrandB',
        quantity: 1, unit: 'cans', lowThreshold: 2, expiryYmd: '2026-09-01',
        purchasePrice: '15', currency: 'USD', storageSpot: 'Shelf',
      },
    ],
    '2026-10-01'
  );
  assert.equal(inv.expiringSoon.length, 1);
  assert.equal(inv.expired.length, 1);
  assert.equal(inv.lowStock.length, 1);
  assert.equal(inv.healthy.length, 0);

  const expSum = summarizePetFoodExpenses(
    [
      {id: 'e1', kind: 'b12_pet_food_exp', petId: 'p1', dateYmd: '2026-10-02', vendor: 'VetShop', itemName: 'Kibble', amount: '85.00', currency: 'USD', notes: ''},
      {id: 'e2', kind: 'b12_pet_food_exp', petId: 'p1', dateYmd: '2026-09-10', vendor: 'VetShop', itemName: 'Treats', amount: '15.00', currency: 'USD', notes: ''},
      {id: 'e3', kind: 'b12_pet_food_exp', petId: 'p1', dateYmd: '2026-10-05', vendor: 'EuroPet', itemName: 'Chews', amount: '20.00', currency: 'EUR', notes: ''},
    ],
    '2026-10',
    '2026'
  );
  assert.equal(expSum.byCurrencyMonth.USD, '85.00');
  assert.equal(expSum.byCurrencyYear.USD, '100.00');
  assert.equal(expSum.byCurrencyAll.EUR, '20.00');

  const ics = buildSimpleIcs('Rabies Booster', '2026-11-10', '09:00', 'Vet Clinic');
  assert.ok(ics.includes('BEGIN:VCALENDAR') && ics.includes('20261110T090000'));

  const pdfBytes = await exportSimpleStructuredPdf('Pet Care Summary', 'Luna (Dog)', [
    {heading: 'Vaccines', lines: ['Rabies - Due 2027-01-15']},
  ]);
  assert.ok(pdfBytes.byteLength > 400);
  assert.ok(PET_TRAVEL_AUTHORITIES.length >= 4);
});

test('Suite 45 Outdoor Engines (#1126–#1150): GPX XML parse/analyse/split/join, tent sizing & trip cost splitter', () => {
  const sampleGpx = `<?xml version="1.0" encoding="UTF-8"?>
  <gpx version="1.1"><trk><name>Summit Ridge</name><trkseg>
    <trkpt lat="44.2700" lon="-71.3030"><ele>1100</ele><time>2026-08-15T08:00:00Z</time></trkpt>
    <trkpt lat="44.2750" lon="-71.3030"><ele>1250</ele><time>2026-08-15T08:30:00Z</time></trkpt>
    <trkpt lat="44.2800" lon="-71.3030"><ele>1200</ele><time>2026-08-15T09:00:00Z</time></trkpt>
  </trkseg></trk></gpx>`;

  const parsed = parseGpxXml(sampleGpx);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.track.name, 'Summit Ridge');
    assert.equal(parsed.track.segments[0].points.length, 3);
    const stats = analyseGpxTrack(parsed.track);
    assert.ok(stats.totalDistanceKm > 1.0 && stats.totalDistanceKm < 1.2);
    assert.equal(stats.hasElevation, true);
    assert.equal(stats.totalAscentM, 150);
    assert.equal(stats.totalDescentM, 50);

    // Split + Rejoin roundtrip without mutating input
    const split = splitGpxSegment(parsed.track, 0, 1);
    assert.equal(split.segments.length, 2);
    assert.equal(parsed.track.segments.length, 1); // original unchanged

    const rejoined = joinGpxSegments(split, 0);
    assert.equal(rejoined.segments.length, 1);
    assert.equal(rejoined.segments[0].points.length, 3);

    const trimmed = removeGpxPoint(parsed.track, 0, 1);
    assert.equal(trimmed.segments[0].points.length, 2);

    const gpxOut = serializeGpx11(rejoined);
    assert.ok(gpxOut.includes('<gpx version="1.1"') && gpxOut.includes('Summit Ridge'));
  }

  // Track without <ele> must report null elevation honestly
  const noEleGpx = `<gpx><trk><name>Flat</name><trkseg><trkpt lat="10" lon="10"/><trkpt lat="10.01" lon="10"/></trkseg></trk></gpx>`;
  const pNoEle = parseGpxXml(noEleGpx);
  assert.equal(pNoEle.ok, true);
  if (pNoEle.ok) {
    const s = analyseGpxTrack(pNoEle.track);
    assert.equal(s.hasElevation, false);
    assert.equal(s.totalAscentM, null);
  }

  assert.equal(parseGpxXml('<notgpx></notgpx>').ok, false);
  assert.ok(haversineDistanceKm(0, 0, 0, 1) > 110);

  const tent = planTentCapacity({
    adults: 3, children: 0, pets: 0, statedBerth: 4,
    floorWidthCm: 250, floorLengthCm: 220, padWidthCm: 64, storeGearInside: true,
  });
  assert.equal(tent.recommendedMinBerth, 4);
  assert.equal(tent.fitsByStatedBerth, true);

  const splitRes = computeOutdoorTripSplit(
    [
      {name: 'Alex', paid: 120, exactShare: 80},
      {name: 'Sam', paid: 40, exactShare: 80},
    ],
    'exact'
  );
  assert.equal(splitRes.ok, true);
  if (splitRes.ok) {
    assert.equal(splitRes.settlements.length, 1);
    assert.equal(splitRes.settlements[0].from, 'Sam');
    assert.equal(splitRes.settlements[0].to, 'Alex');
    assert.equal(splitRes.settlements[0].amount, '40.00');
  }
  assert.ok(CAMPFIRE_AUTHORITIES.length >= 4 && STARTER_BIRDS.length >= 10);
});

test('Suite 46 Crafting & DIY Engines (#1151–#1175): cost, fabric, knitting gauge, WCAG, wood optimiser & pricing', async () => {
  assert.equal(convertCraftLength(10, 'in', 'cm'), 25.4);
  const mc = calcCraftMaterialCost({qtyNeeded: 10, unitCost: 5, wastePct: 10, fixedFees: 5});
  assert.equal(mc.totalCost, '60.00');

  const packMc = calcCraftMaterialCost({
    materialName: 'Merino Yarn',
    purchaseQty: 100,
    purchasePrice: 20,
    amountUsed: 25,
    wastePct: 20,
    fixedFees: 2,
  });
  assert.equal(packMc.unitCost, '0.20');
  assert.equal(packMc.amountConsumed, '30');
  assert.equal(packMc.estimatedMaterialCost, '8.00');
  assert.equal(packMc.remainingMaterialValue, '14.00');

  const fab = calcFabricRequirement({
    pieces: [{name: 'Panel', widthCm: 50, lengthCm: 60, qty: 2}],
    boltWidthCm: 140,
    seamAllowanceCm: 1,
    repeatCm: 0,
  });
  assert.equal(fab.totalLengthCm, 62); // both fit side-by-side (52+52 <= 140)

  const scale = calcPatternScale(100, 115);
  assert.equal(scale.scalePct, 115);

  const ks = calcKnittingStitches({stitchesPerSpan: 20, spanLen: 10, targetWidth: 50, repeatMultiple: 4, repeatOffset: 2, rounding: 'nearest'});
  assert.equal(ks.roundedStitches, 102);

  const kr = calcKnittingRows({rowsPerSpan: 30, spanLen: 10, targetLength: 40, shapingDelta: 10});
  assert.equal(kr.totalRows, 120);
  assert.equal(kr.shapingIntervalRows, 12);

  assert.equal(calcWcagContrast('#000000', '#ffffff'), 21);

  const candle = calcCandleMaterials({diameterCm: 8, fillHeightCm: 10, quantity: 1, waxSpecificGravity: 0.86, fragrancePct: 8, waxCostPerKg: 20, fragranceCostPerKg: 100});
  assert.ok(candle.jarVolumeMl > 500 && candle.totalWaxG > 380);

  const soap = calcSoapBatchCost({oilsCost: 15, lyeWaterCost: 5, fragranceColorCost: 8, packagingCost: 4, overheadCost: 4, barCount: 12});
  assert.equal(soap.costPerBar, '3.00');

  const dynSoap = calcSoapBatchFromIngredients({
    ingredients: [
      {name: 'Olive Oil', purchasedQty: 1000, purchasedPrice: 20, qtyUsed: 500},
      {name: 'Lye', purchasedQty: 500, purchasedPrice: 10, qtyUsed: 100},
    ],
    packagingCost: 6,
    overheadCost: 4,
    batchOutputCount: 11,
  });
  assert.equal(dynSoap.totalBatchMaterialCost, '12.00');
  assert.equal(dynSoap.estimatedTotalCost, '22.00');
  assert.equal(dynSoap.costPerUnit, '2.00');

  const resin = calcResinMaterials({shape: 'rectangular', lengthOrDiaCm: 20, widthCm: 10, depthCm: 1, densityGPerCm3: 1.1, partARatio: 1, partBRatio: 1});
  assert.equal(resin.volumeMl, 200);
  assert.equal(resin.partAMl, 100);

  const bf = calcBoardFeetSummary([{name: 'Oak', thicknessIn: 2, widthIn: 6, lengthFt: 8, qty: 2, pricePerBf: 10}]);
  assert.equal(bf.totalBoardFeet, '16.00');
  assert.equal(bf.totalCost, '160.00');

  // Exact search vs heuristic branch
  const exactPlan = optimiseWoodCuts1D({
    stockLength: 1000,
    trimEnds: 0,
    kerf: 0,
    requests: [{label: 'A', length: 600, qty: 2}, {label: 'B', length: 400, qty: 2}],
  });
  assert.equal(exactPlan.ok, true);
  if (exactPlan.ok) {
    assert.equal(exactPlan.isExactOptimum, true);
    assert.equal(exactPlan.totalBars, 2);
  }
  const heurPlan = optimiseWoodCuts1D({
    stockLength: 1000,
    trimEnds: 0,
    kerf: 2,
    requests: [{label: 'P', length: 300, qty: 16}],
  });
  assert.equal(heurPlan.ok, true);
  if (heurPlan.ok) assert.equal(heurPlan.isExactOptimum, false);

  const mkPrice = calcHandmadePrice({materialsCost: 10, labourHours: 1, hourlyRate: 20, overheadCost: 5, packagingShipping: 5, platformFeePct: 0, targetPct: 50, mode: 'markup'});
  assert.equal(mkPrice.suggestedRetailPrice, '60.00'); // 40 * 1.5
  const mgPrice = calcHandmadePrice({materialsCost: 10, labourHours: 1, hourlyRate: 20, overheadCost: 5, packagingShipping: 5, platformFeePct: 0, targetPct: 50, mode: 'margin'});
  assert.equal(mgPrice.suggestedRetailPrice, '80.00'); // 40 / (1 - 0.5)

  const craftPdf = await exportCraftPdf('Workshop Sheet', 'Project #1', [{heading: 'Parts', lines: ['Panel A 500x300']}]);
  assert.ok(craftPdf.byteLength > 400);
});

test('Suite 47 Collectibles Engines (#1176–#1200): 19 schemas, duplicate clustering, multi-currency totals, serial masking & storage', () => {
  assert.equal(COLLECTION_CATALOGUES.length, 19);
  assert.ok(COLLECTION_CATALOGUES.find((c) => c.componentKey === 'b12-1176')?.fields.some((f) => f.key === 'denomination'));
  assert.ok(COLLECTION_CATALOGUES.find((c) => c.componentKey === 'b12-1180')?.fields.some((f) => f.key === 'writer' && f.label === 'Writer'));
  assert.ok(COLLECTION_CATALOGUES.find((c) => c.componentKey === 'b12-1186')?.fields.some((f) => f.key === 'kitNumber'));

  const r1 = normalizeCollectionRecord({id: 'c1', kind: 'b12_col_stamps', title: 'Penny Black', catalogueRef: 'SG-1', year: '1840', quantity: 1, estimatedValue: 250, currency: 'GBP'});
  const r2 = normalizeCollectionRecord({id: 'c2', kind: 'b12_col_stamps', title: 'Penny Black', catalogueRef: 'SG-1', year: '1840', quantity: 1, estimatedValue: 200, currency: 'GBP'});
  const r3 = normalizeCollectionRecord({id: 'c3', kind: 'b12_col_tcg', title: 'Charizard', series: 'Base Set', userIdentifier: '004/102', year: '1999', quantity: 3, estimatedValue: 150, currency: 'USD'});
  const r4 = normalizeCollectionRecord({id: 'c4', kind: 'b12_col_tcg', title: 'Charizard', series: 'Evolutions', userIdentifier: '004/102', year: '1999', quantity: 1, estimatedValue: 40, currency: 'USD'});
  assert.ok(r1 && r2 && r3 && r4);

  const dups = findCollectionDuplicates([r1!, r2!, r3!, r4!]);
  assert.equal(dups.length, 2); // c1+c2 match, c3 has qty>1, while c4 in different series stays distinct
  assert.ok(dups.some((d) => d.reason === 'Multiple Entries'));
  assert.ok(dups.some((d) => d.reason === 'Quantity > 1'));

  const vals = summarizeCollectionValues([
    {currency: 'GBP', amount: 250, quantity: 1, categoryLabel: 'Stamp Catalogue'},
    {currency: 'GBP', amount: 200, quantity: 1, categoryLabel: 'Stamp Catalogue'},
    {currency: 'USD', amount: 150, quantity: 2, categoryLabel: 'Trading Card Manager'},
  ]);
  assert.equal(vals.byCurrency.find((v) => v.currency === 'GBP')?.total, '450.00');
  assert.equal(vals.byCurrency.find((v) => v.currency === 'USD')?.total, '300.00');

  assert.equal(maskSerialNumber('JA14829104'), '*******104');

  const bn = normalizeCollectionRecord({id: 'bn1', kind: 'b12_col_banknotes', title: '10 Pounds', serialNumber: 'AB998877', estimatedValue: 20, currency: 'GBP'})!;
  const redactedCsv = buildCollectiblesCsv([bn], true);
  assert.equal(redactedCsv.includes('AB998877'), false);
  assert.ok(redactedCsv.includes('*****877'));

  const storageRes = searchStorageLocations(
    [{id: 's1', kind: 'b12_col_storage', room: 'Study', cabinet: 'Case A', shelf: 'Shelf 2', boxDrawer: 'Binder 1', position: 'Page 4', assignedItemIds: ['c1'], notes: ''}],
    [r1!, r3!],
    'Penny'
  );
  assert.equal(storageRes.length, 1);
  assert.equal(storageRes[0].path, 'Study -> Case A -> Shelf 2 -> Binder 1 -> Page 4');
});
