import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_07} from '../src/registry/toolsBatch07.ts';
import {ALL_TOOLS, getBatchTools} from '../src/registry/toolsRegistry.ts';
import {
  calcApplianceConsumption,
  calcApplianceRunningCost,
  calcBrickQuantity,
  calcConcreteVolume,
  calcCurtainSize,
  calcElectricityBill,
  calcFlooringMaterials,
  calcHomeMaintenanceTotal,
  calcMovingVolume,
  calcPaintQuantity,
  calcRentDeposit,
  calcRoofArea,
  calcRoomArea,
  calcRoomVolume,
  calcSolarOutput,
  calcSolarRequirement,
  calcStaircaseDimensions,
  calcTileLayout,
  calcWallArea,
  calcWallpaperRolls,
  compareRentalProperties,
  convertPropertyArea,
} from '../src/suites/suite19-shopping/homeEngines.ts';
import {
  analyzeOdometerReadings,
  calcEvChargingCost,
  calcEvChargingTime,
  calcEvRange,
  calcFuelCostPerKm,
  calcFuelEconomy,
  calcParkingFee,
  calcVehicleDepreciation,
  calcVehicleEmissions,
  calcVehicleLoan,
  calcVehicleOwnershipCost,
  calcVehicleTripCost,
  convertTyrePressure,
  evaluateExpiryStatus,
  evaluateMaintenanceReminderStatus,
  parseTyreSizeNotation,
  splitTransportFare,
} from '../src/suites/suite18-travel/automotiveEngines.ts';
import {
  CALLING_CODES_DATASET,
  analyzeSmsSegments,
  applyTemplateVariables,
  buildEmailSignature,
  buildMailtoUri,
  buildVCard3,
  detectDuplicateScore,
  extractTemplateVariables,
  formatHashtags,
  formatPhoneNumber,
  generateEmailSubjectLines,
  mergeContactsNonDestructive,
  parseVCardText,
  validateEmailSyntax,
} from '../src/suites/suite21-contacts/communicationEngines.ts';
import {
  analyzeGifOptimizationMetrics,
  calcAudioPlaylistDuration,
  calcVideoWatchTime,
  comparePlaybackSpeeds,
  computeScoreboardStandings,
  detectSubtitleFormat,
  estimateMediaStorage,
  inspectGifBytes,
  parseGifLoopCount,
  parseSubtitles,
  pickRandomEntertainmentItem,
  serializeSubtitles,
  shiftSubtitles,
} from '../src/suites/suite26-games/mediaEngines.ts';

test('Batch 07 Registry & Routing: >=890 total tools, 100 Batch 07 tools (#601..#700), unique IDs & explicit routes', () => {
  assert.ok(ALL_TOOLS.length >= 890);
  const b7 = getBatchTools('batch-07');
  assert.equal(b7.length, 100);
  assert.equal(TOOLS_BATCH_07.length, 100);
  assert.equal(b7[0].batchNumber, '601');
  assert.equal(b7[b7.length - 1].batchNumber, '700');

  const nums = new Set(b7.map((t) => Number(t.batchNumber)));
  for (let n = 601; n <= 700; n++) {
    assert.ok(nums.has(n), `Missing Batch 07 tool #${n}`);
  }

  const seenIds = new Set<string>();
  for (const t of ALL_TOOLS) {
    assert.equal(seenIds.has(t.id), false, `Duplicate ID: ${t.id}`);
    seenIds.add(t.id);
  }

  const s18 = SUITES.find((s) => s.id === 'suite-18');
  const s19 = SUITES.find((s) => s.id === 'suite-19');
  const s26 = SUITES.find((s) => s.id === 'suite-26');
  assert.ok(s18?.subcategories.includes('Automotive & Vehicles'));
  assert.ok(s19?.subcategories.includes('Home & Property'));
  assert.ok(s26?.subcategories.includes('Entertainment & Media'));

  const onlineB7 = b7.filter((t) => t.availability === 'ONLINE_REQUIRED');
  assert.deepEqual(onlineB7.map((t) => t.id), ['b7-664-email-domain-checker']);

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

  for (const t of b7) {
    const code = readSuite(t.suiteId);
    assert.ok(
      code.includes(`'${t.componentKey}'`),
      `Tool ${t.id} (${t.componentKey}) missing explicit componentKey branch in ${t.suiteId}`,
    );
  }

  assert.ok(searchTools({query: 'Room Area Calculator'}).some((t) => t.id === 'b7-601-room-area-calculator'));
  assert.ok(searchTools({query: 'Vehicle Fuel Economy'}).some((t) => t.id === 'b7-626-vehicle-fuel-economy'));
  assert.ok(searchTools({query: 'Email Domain Checker'}).some((t) => t.id === 'b7-664-email-domain-checker'));
  assert.ok(searchTools({query: 'Entertainment Dashboard'}).some((t) => t.id === 'b7-700-entertainment-dashboard'));
});

test('Batch 07 Home & Property Engines (#601..#625)', () => {
  const room = calcRoomArea([
    {id: '1', label: 'Main', shape: 'rectangle', a: 5, b: 4, unit: 'm'},
    {id: '2', label: 'Square', shape: 'square', a: 2, unit: 'm'},
    {id: '3', label: 'Bay', shape: 'triangle', a: 4, b: 1, unit: 'm'},
  ]);
  assert.equal(room.ok, true);
  if (room.ok) {
    assert.equal(room.totalM2, 26);
    assert.ok(room.totalFt2 > 279);
  }

  const badRoom = calcRoomArea([{id: 'x', label: 'Bad', shape: 'rectangle', a: 0, b: 2, unit: 'm'}]);
  assert.equal(badRoom.ok, false);

  const wall = calcWallArea({
    wallWidth: 5, wallHeight: 3, wallCount: 2, unit: 'm',
    openings: [{label: 'Door', width: 1, height: 2, count: 1}],
  });
  assert.equal(wall.ok, true);
  if (wall.ok) {
    assert.equal(wall.grossM2, 30);
    assert.equal(wall.excludedM2, 2);
    assert.equal(wall.netM2, 28);
    assert.equal(wall.exceededWarning, false);
  }

  const wallWarn = calcWallArea({
    wallWidth: 2, wallHeight: 2, wallCount: 1, unit: 'm',
    openings: [{label: 'Big', width: 3, height: 2, count: 1}],
  });
  assert.equal(wallWarn.ok && wallWarn.exceededWarning && wallWarn.netM2 === 0, true);

  const paint = calcPaintQuantity({wallAreaM2: 40, ceilingAreaM2: 20, coats: 2, coverageM2PerLitre: 12, wastagePct: 10});
  assert.equal(paint.ok, true);
  if (paint.ok) {
    assert.equal(paint.totalCoatAreaM2, 120);
    assert.equal(paint.baseLitres, 10);
    assert.equal(paint.totalLitresWithWastage, 11);
  }

  const flooring = calcFlooringMaterials({floorAreaM2: 20, pieceLengthCm: 100, pieceWidthCm: 50, groutMm: 0, wastagePct: 10});
  assert.equal(flooring.ok, true);
  if (flooring.ok) {
    assert.equal(flooring.netPieces, 40);
    assert.equal(flooring.totalPieces, 44);
  }

  const tile = calcTileLayout({roomWidthM: 3, roomLengthM: 4, tileWidthCm: 50, tileLengthCm: 50, orientation: 'diagonal45', groutMm: 0, wastagePct: 10});
  assert.equal(tile.ok && tile.totalWithWastage > tile.gridCount, true);

  const wp = calcWallpaperRolls({wallWidthM: 4, wallHeightM: 2.5, wallCount: 2, rollWidthCm: 53, rollLengthM: 10, patternRepeatCm: 0, wastagePct: 10});
  assert.equal(wp.ok && wp.estimatedRolls >= 6, true);

  const curt = calcCurtainSize({windowWidthCm: 200, desiredDropCm: 240, fullnessRatio: 2, panels: 2, hemAllowanceCm: 20});
  assert.equal(curt.ok && curt.totalGatheredWidthCm === 400 && curt.cutDropPerPanelCm === 260, true);

  const vol = calcRoomVolume([{label: 'Main', length: 5, width: 4, height: 3, unit: 'm'}]);
  assert.equal(vol.ok && vol.totalM3 === 60 && vol.totalLitres === 60000, true);

  const conc = calcConcreteVolume([
    {id: 'c1', label: 'Slab', type: 'slab', lengthM: 4, widthM: 5, depthM: 0.15, quantity: 1},
    {id: 'c2', label: 'Column', type: 'column', lengthM: 3, widthM: 0.4, depthM: 0, quantity: 2},
  ], 10);
  assert.equal(conc.ok && conc.totalM3 > conc.netM3, true);

  const bricks = calcBrickQuantity({wallLengthM: 10, wallHeightM: 3, brickLengthMm: 190, brickHeightMm: 90, mortarMm: 10, wythes: 1, openingsM2: 2, wastagePct: 5});
  assert.equal(bricks.ok && bricks.netAreaM2 === 28 && bricks.bricksPerM2 === 50, true);

  const roof = calcRoofArea({type: 'gable', footprintLengthM: 10, footprintWidthM: 8, overhangM: 0.5, slopeMode: 'degrees', slopeValue: 30});
  assert.equal(roof.ok && roof.surfaceAreaM2 > roof.projectedAreaM2, true);

  const stair = calcStaircaseDimensions({totalHeightCm: 280, mode: 'byRisers', riserCountOrTargetCm: 16, treadDepthCm: 26});
  assert.equal(stair.ok && stair.riserHeightCm === 17.5 && stair.treadCount === 15, true);

  const solOut = calcSolarOutput({panelWatts: 400, panelCount: 10, peakSunHours: 5, efficiencyPct: 80});
  assert.equal(solOut.ok && solOut.systemKw === 4 && solOut.dailyKwh === 16, true);

  const solReq = calcSolarRequirement({dailyDemandKwh: 16, peakSunHours: 5, efficiencyPct: 80, panelRatingWatts: 400});
  assert.equal(solReq.ok && solReq.panelsNeeded === 10, true);

  const bill = calcElectricityBill({
    unitsKwh: 250,
    slabs: [{label: 'T1', unitsInSlab: 100, ratePerUnit: '0.10'}, {label: 'T2', unitsInSlab: null, ratePerUnit: '0.20'}],
    fixedCharge: '10',
    extraCharges: [{label: 'Fee', amount: '5'}],
  });
  assert.equal(bill.ok && bill.energyCharge === '40.00' && bill.grandTotal === '55.00', true);

  const appCons = calcApplianceConsumption([{id: '1', name: 'AC', watts: 1500, hoursPerDay: 4, qty: 1}]);
  assert.equal(appCons.totalDailyKwh, 6);

  const appCost = calcApplianceRunningCost({powerWatts: 1000, hoursPerDay: 5, daysUsed: 10, tariffPerKwh: '0.20'});
  assert.equal(appCost.ok && appCost.totalKwh === 50 && appCost.totalCost === '10.00', true);

  const maint = calcHomeMaintenanceTotal([{category: 'Plumbing', labour: '200', material: '100'}], '10');
  assert.equal(maint.grandTotal, '330.00');

  const rentCmp = compareRentalProperties([{id: 'a', label: 'A', monthlyRent: '1000', deposit: '2000', maintenance: '50', utilities: '50'}]);
  assert.equal(rentCmp[0].monthlyRecurring, '1100.00');
  assert.equal(rentCmp[0].firstYearCashOut, '15200.00');

  const dep = calcRentDeposit({monthlyRent: '1500', depositMode: 'months', depositValue: '2', advanceRentMonths: 1, brokerage: '500', otherCharges: '100'});
  assert.equal(dep.depositAmount, '3000.00');
  assert.equal(dep.totalUpfront, '5100.00');
  assert.equal(dep.refundableAmount, '3000.00');

  const propConv = convertPropertyArea(1, 'hectare');
  assert.equal(propConv.ok, true);
  if (propConv.ok) {
    const m2 = propConv.conversions.find((c) => c.id === 'm2')?.value;
    assert.equal(m2, 10000);
  }

  const mov = calcMovingVolume([{id: '1', name: 'Box', qty: 10, lCm: 50, wCm: 40, hCm: 50}]);
  assert.equal(mov.totalM3, 1);
});

test('Batch 07 Automotive & Transportation Engines (#626..#650)', () => {
  const eco = calcFuelEconomy({distance: 450, distanceUnit: 'km', fuelConsumed: 30, fuelUnit: 'l'});
  assert.equal(eco.ok && eco.kmPerL === 15 && eco.lPer100km > 6.6 && eco.mpgUs > 35, true);

  const cpk = calcFuelCostPerKm({fuelPricePerLitre: '2.00', economyValue: 10, economyUnit: 'km_l', customDistanceKm: 120});
  assert.equal(cpk.ok && cpk.costPerKm === '0.2000', true);

  const trip = calcVehicleTripCost({
    oneWayDistanceKm: 100, returnTrip: true, economyValue: 10, economyUnit: 'km_l',
    fuelPricePerLitre: '2.00', tolls: '10', parking: '5', otherExpenses: '5', passengers: 2,
  });
  assert.equal(trip.ok && trip.totalDistanceKm === 200 && trip.fuelCost === '40.00' && trip.totalCost === '60.00' && trip.perPersonCost === '30.00', true);

  const remOverdue = evaluateMaintenanceReminderStatus({
    dueDateYmd: '2026-01-01', dueOdometer: 50000, currentOdometer: 50200,
    warningDaysThreshold: 14, warningKmThreshold: 500, referenceDateYmd: '2026-02-01',
  });
  assert.equal(remOverdue.status, 'Overdue');

  const remSoon = evaluateMaintenanceReminderStatus({
    dueDateYmd: '2026-02-10', dueOdometer: 50000, currentOdometer: 49700,
    warningDaysThreshold: 14, warningKmThreshold: 500, referenceDateYmd: '2026-02-01',
  });
  assert.equal(remSoon.status, 'Due Soon');

  const ins = evaluateExpiryStatus('2026-02-20', '2026-02-01', 30);
  assert.equal(ins.ok && ins.status === 'Expiring Soon' && ins.daysRemaining === 19, true);

  const tyre = parseTyreSizeNotation('205/55R16 91V');
  assert.equal(tyre.ok && tyre.widthMm === 205 && tyre.aspectRatioPct === 55 && tyre.rimInches === 16 && tyre.loadMaxKg === 615 && tyre.speedRating === 'V', true);

  const psiConv = convertTyrePressure(100, 'kpa');
  assert.equal(psiConv.ok && psiConv.bar === 1 && Math.abs(psiConv.psi - 14.5) < 0.05, true);

  const loan = calcVehicleLoan({vehiclePrice: '25000', downPayment: '5000', annualInterestPct: 0, durationMonths: 40, additionalFees: '400', rollFeesIntoLoan: false});
  assert.equal(loan.ok && loan.principalFinanced === '20000.00' && loan.monthlyPayment === '500.00' && loan.totalAllInCost === '25400.00', true);

  const dep = calcVehicleDepreciation({initialValue: '20000', method: 'reducing_balance', annualRatePct: 10, years: 2});
  assert.equal(dep.ok && dep.schedule[1].endValue === '16200.00', true);

  const odo = analyzeOdometerReadings([
    {id: '1', dateYmd: '2026-01-01', reading: 40000},
    {id: '2', dateYmd: '2026-01-10', reading: 40500},
    {id: '3', dateYmd: '2026-01-15', reading: 39800},
  ]);
  assert.equal(odo[1].deltaSincePrev, 500);
  assert.equal(odo[2].suspiciousDecrease, true);

  const parkFree = calcParkingFee({durationMinutes: 10, graceMinutes: 15, incrementMinutes: 60, ratePerIncrement: '3', dailyMax: '18'});
  assert.equal(parkFree.ok && parkFree.totalFee === '0.00', true);

  const parkCap = calcParkingFee({durationMinutes: 600, graceMinutes: 15, incrementMinutes: 60, ratePerIncrement: '3', dailyMax: '18'});
  assert.equal(parkCap.ok && parkCap.totalFee === '18.00' && parkCap.cappedDaysApplied, true);

  const fare = splitTransportFare({
    mode: 'equal', sharedTotal: '10.00',
    participants: [
      {id: 'a', name: 'A', individualFare: '2.00', shareWeight: 1},
      {id: 'b', name: 'B', individualFare: '0.00', shareWeight: 1},
      {id: 'c', name: 'C', individualFare: '0.00', shareWeight: 1},
    ],
  });
  assert.equal(fare.ok && fare.grandTotal === '12.00', true);

  const evRange = calcEvRange({batteryCapacityKwh: 60, socPct: 50, consumptionKwhPer100Km: 15});
  assert.equal(evRange.ok && evRange.usableKwh === 30 && evRange.estimatedKm === 200, true);

  const evCost = calcEvChargingCost({energyAddedKwh: 45, electricityPricePerKwh: '0.20', efficiencyPct: 90, sessionFee: '1.00'});
  assert.equal(evCost.ok && evCost.energyDrawnFromGridKwh === 50 && evCost.totalCost === '11.00', true);

  const evTime = calcEvChargingTime({currentPct: 20, targetPct: 90, batteryCapacityKwh: 60, chargerPowerKw: 10, efficiencyPct: 100});
  assert.equal(evTime.ok && evTime.energyNeededKwh === 42 && evTime.hours === 4.2 && evTime.includesHighSocTaperNote, true);

  const em = calcVehicleEmissions(500, 120);
  assert.equal(em.ok && em.kgCo2e === 60, true);

  const tco = calcVehicleOwnershipCost({
    purchasePrice: '30000', financingInterest: '2000', annualFuelOrElec: '1000',
    annualMaintenance: '500', annualInsurance: '800', annualRegistrationAndOther: '200',
    resaleEstimate: '14500', years: 4,
  });
  assert.equal(tco.ok && tco.grossOutflow === '42000.00' && tco.netOwnershipCost === '27500.00', true);
});

test('Batch 07 Communication & Social Engines (#651..#675)', () => {
  const uri = buildMailtoUri({to: 'team@example.com', cc: 'mgr@example.com', subject: 'Hello World', body: 'Line 1\nLine 2'});
  assert.ok(uri.startsWith('mailto:team@example.com?cc='));
  assert.ok(uri.includes('subject=Hello%20World'));

  const sig = buildEmailSignature({name: 'A <Script>', role: 'Lead', org: 'Co', email: 'a@co.example'});
  assert.ok(!sig.html.includes('<Script>'));
  assert.ok(sig.html.includes('&lt;Script&gt;'));
  assert.ok(sig.plainText.includes('Lead · Co'));

  const subjs = generateEmailSubjectLines({topic: 'Release Plan', purpose: 'request', deadline: 'Monday'});
  assert.ok(subjs.length >= 3 && subjs.some((s) => s.includes('Release Plan')));

  const tpl = 'Hello {{name}}, meet at {{room}} on {{day}}.';
  assert.deepEqual(extractTemplateVariables(tpl), ['name', 'room', 'day']);
  const applied = applyTemplateVariables(tpl, {name: 'Ava', room: '101'});
  assert.equal(applied.rendered, 'Hello Ava, meet at 101 on {{day}}.');
  assert.deepEqual(applied.unresolved, ['day']);

  const vcard = buildVCard3({fullName: 'Jordan Patel', phone: '+1-555-0192', email: 'jordan@example.com', org: 'Labs'});
  assert.equal(vcard.ok, true);
  if (vcard.ok) {
    const parsed = parseVCardText(vcard.vcf);
    assert.equal(parsed[0].fullName, 'Jordan Patel');
    assert.equal(parsed[0].email, 'jordan@example.com');
  }

  const c1 = {id: 'c1', fullName: 'Jordan Patel', org: 'Labs', title: 'Eng', phone: '+1-555-0192', email: ''};
  const c2 = {id: 'c2', fullName: 'Jordan Patel', org: '', title: 'Senior Eng', phone: '+1 555 0192', email: 'j@labs.io'};
  const dup = detectDuplicateScore(c1, c2);
  assert.equal(dup.likelyDuplicate, true);
  const merged = mergeContactsNonDestructive(c1, c2, {title: 'secondary', email: 'secondary'});
  assert.equal(merged.title, 'Senior Eng');
  assert.equal(merged.org, 'Labs');
  assert.equal(c1.email, ''); // source untouched

  assert.ok(CALLING_CODES_DATASET.length >= 50);
  const ph = formatPhoneNumber({rawNumber: '09876543210', iso2: 'IN', separator: 'space'});
  assert.equal(ph.ok && ph.e164 === '+919876543210' && ph.validStructure, true);

  assert.equal(validateEmailSyntax('user@gmial.com').suggestion, 'user@gmail.com');
  assert.equal(validateEmailSyntax('josé@münchen.example', true).valid, true);
  assert.equal(validateEmailSyntax('invalid@@example.com').valid, false);

  const smsGsm = analyzeSmsSegments('Hello world! Cost is €5.');
  assert.equal(smsGsm.detectedEncoding, 'GSM-7');
  assert.equal(smsGsm.septetsOrUnits, 25); // € takes 2 septets
  assert.equal(smsGsm.segments, 1);

  const smsUni = analyzeSmsSegments('Hello team 🚀');
  assert.equal(smsUni.detectedEncoding, 'UCS-2 (Unicode)');
  assert.equal(smsUni.singleSegmentLimit, 70);

  const tags = formatHashtags('Café Culture, Solar Power 2026, café culture, हिंदी भाषा', 'preserve');
  assert.deepEqual(tags, ['#CaféCulture', '#SolarPower2026', '#हिंदीभाषा']);
});

test('Batch 07 Entertainment & Media Engines (#676..#700)', () => {
  const srt = '1\n00:00:02,000 --> 00:00:04,500\nFirst line\n\n2\n00:00:05,000 --> 00:00:07,000\nSecond line';
  assert.equal(detectSubtitleFormat(srt), 'srt');
  const parsed = parseSubtitles(srt);
  assert.equal(parsed.cues.length, 2);

  const shifted = shiftSubtitles(parsed.cues, -3000, {fromCueIndex: 1, toCueIndex: 1});
  assert.equal(shifted.clampedCount, 1);
  assert.equal(shifted.cues[0].startMs, 0);
  assert.equal(shifted.cues[1].startMs, 5000);

  const vttOut = serializeSubtitles(parsed.cues, 'vtt');
  assert.ok(vttOut.startsWith('WEBVTT'));
  assert.equal(detectSubtitleFormat(vttOut), 'vtt');

  const aud = calcAudioPlaylistDuration([180, 240], 1.5);
  assert.equal(aud.ok && aud.totalSeconds === 420 && aud.adjustedSeconds === 280, true);

  const vid = calcVideoWatchTime({durationsMinutes: [40, 40], playbackSpeed: 2, breakMinutesPerVideo: 5});
  assert.equal(vid.ok && vid.totalMinutes === 45, true);

  const stor = estimateMediaStorage({
    audioBitrateKbps: 128, audioDurationSec: 10, audioFiles: 2,
    videoBitrateKbps: 800, videoDurationSec: 10, videoFiles: 1,
    imageWidthPx: 100, imageHeightPx: 100, imageBitsPerPixel: 8, imageFiles: 2,
  });
  assert.equal(stor.audioBytes, 320000);
  assert.equal(stor.videoBytes, 1000000);
  assert.equal(stor.imageBytes, 20000);
  assert.equal(stor.totalBytes, 1340000);

  // Minimal synthetic 1x1 GIF89a with NETSCAPE2.0 loopCount=3 and 1 frame (delay 120ms)
  const gifBytes = new Uint8Array([
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61, // GIF89a
    0x01, 0x00, 0x01, 0x00, 0x80, 0x00, 0x00, // 1x1, GCT 2 colors
    0x00, 0x00, 0x00, 0xff, 0xff, 0xff, // GCT black, white
    0x21, 0xff, 0x0b, // NETSCAPE2.0 App Ext
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
    0x03, 0x01, 0x03, 0x00, 0x00, // loop count 3
    0x21, 0xf9, 0x04, 0x00, 0x0c, 0x00, 0x00, 0x00, // GCE delay=12 (120ms)
    0x2c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, // Image Descriptor 1x1
    0x02, 0x02, 0x44, 0x01, 0x00, // LZW min=2, 2 bytes [0x44, 0x01], terminator
    0x3b, // Trailer
  ]);
  assert.equal(parseGifLoopCount(gifBytes), 3);
  const gifInfo = inspectGifBytes(gifBytes);
  assert.equal(gifInfo.width, 1);
  assert.equal(gifInfo.frameCount, 1);
  const opt = analyzeGifOptimizationMetrics(gifInfo, gifBytes.length);
  assert.equal(opt.uncompressedRgbaBytes, 4);

  const spd = comparePlaybackSpeeds(3600, [1, 2]);
  assert.equal(spd.ok && spd.rows[1].resultingSec === 1800, true);

  const picked = pickRandomEntertainmentItem({
    items: [
      {id: '1', category: 'Movies'},
      {id: '2', category: 'Movies'},
      {id: '3', category: 'Games'},
    ],
    categoryFilter: 'Movies',
    excludeIds: ['1'],
  });
  assert.equal(picked?.id, '2');

  const board = computeScoreboardStandings([
    {id: 'p1', name: 'Alice', roundScores: [10, 20]},
    {id: 'p2', name: 'Bob', roundScores: [15, 15]},
    {id: 'p3', name: 'Cara', roundScores: [5, 10]},
  ]);
  assert.equal(board[0].rank, 1);
  assert.equal(board[1].rank, 1);
  assert.equal(board[2].rank, 3);
});
