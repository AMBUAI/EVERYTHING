import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_17} from '../src/registry/toolsBatch17.ts';
import {ALL_TOOLS, getBatchTools, getToolById} from '../src/registry/toolsRegistry.ts';
import {
  analyzeFleetFuelLogs,
  calcFleetAvailability,
  calcFleetOperatingCost,
  calcTripProfitability,
  calcVehicleUtilisation,
  checkPayloadCapacity,
  detectVehicleAssignmentConflicts,
  evaluateVehicleReplacement,
} from '../src/suites/suite64-fleet-transport/batch17FleetEngines.ts';
import {
  calcApplianceEnergy,
  calcElectricityEmissions,
  calcGeneratorFuelAndRuntime,
  calcPowerFactorValues,
  calcSolarBatteryBank,
  calcSolarInverterSizing,
  calcSolarPayback,
  calcSolarStringConfig,
  calcThreePhasePower,
  calcTieredUtilityBill,
  calcTimeOfUseBill,
  estimateSolarPvOutput,
} from '../src/suites/suite65-energy-utility/batch17EnergyEngines.ts';
import {
  auditPublicationPageAllocation,
  calcAuthorRoyalty,
  calcPrintRunScenario,
  computeEditorialRevisionDiff,
  formatSourceCitations,
  parseContentCsvMetrics,
} from '../src/suites/suite66-publishing-editorial/batch17PublishingEngines.ts';
import {
  calcFundraisingProgress,
  calcGrantBudgetSummary,
  calcNonprofitBudgetVariance,
  checkDuplicateMember,
  detectVolunteerShiftOverlaps,
  summariseImpactIndicators,
} from '../src/suites/suite67-nonprofit-membership/batch17NonprofitEngines.ts';

test('Batch 17 Registry & Routing: 100 Batch 17 tools (#1601–#1700), suite-64..67 routing & hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 1886);
  const b17 = getBatchTools('batch-17');
  assert.equal(b17.length, 100);
  assert.equal(TOOLS_BATCH_17.length, 100);

  const nums = new Set(b17.map((t) => Number(t.batchNumber)));
  for (let n = 1601; n <= 1700; n++) {
    assert.ok(nums.has(n), `Missing Batch 17 tool #${n}`);
  }
  assert.ok(getBatchTools('batch-17').length === 100);
  assert.ok(SUITES.length >= 67);

  for (const t of b17) {
    const num = Number(t.batchNumber);
    if (num <= 1625) assert.equal(t.suiteId, 'suite-64');
    else if (num <= 1650) assert.equal(t.suiteId, 'suite-65');
    else if (num <= 1675) assert.equal(t.suiteId, 'suite-66');
    else assert.equal(t.suiteId, 'suite-67');
  }

  const readDirCode = (dir: string) =>
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'))
      .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
      .join('\n');

  const suiteWrapperCode: Record<string, string> = {
    'suite-64': readDirCode(path.resolve(process.cwd(), 'src/suites/suite64-fleet-transport')),
    'suite-65': readDirCode(path.resolve(process.cwd(), 'src/suites/suite65-energy-utility')),
    'suite-66': readDirCode(path.resolve(process.cwd(), 'src/suites/suite66-publishing-editorial')),
    'suite-67': readDirCode(path.resolve(process.cwd(), 'src/suites/suite67-nonprofit-membership')),
  };

  for (const t of b17) {
    assert.ok(suiteWrapperCode[t.suiteId]?.includes(`'${t.componentKey}'`), `${t.id} key ${t.componentKey} missing in ${t.suiteId}`);
  }

  const shortcuts = [
    'b17-1601-fleet-vehicle-register',
    'b17-1607-fleet-fuel-consumption-analyser',
    'b17-1609-fleet-maintenance-planner',
    'b17-1613-fleet-operating-cost-analyser',
    'b17-1619-fleet-trip-profitability-calculator',
    'b17-1627-electricity-bill-breakdown-analyser',
    'b17-1632-solar-panel-output-estimator',
    'b17-1633-solar-panel-string-configuration-calculator',
    'b17-1641-power-factor-calculator',
    'b17-1642-three-phase-power-calculator',
    'b17-1651-editorial-calendar-manager',
    'b17-1658-editorial-revision-comparison',
    'b17-1661-publication-page-allocation-planner',
    'b17-1666-newsletter-issue-builder',
    'b17-1671-author-royalty-worksheet',
    'b17-1677-member-registration-manager',
    'b17-1682-volunteer-shift-scheduler',
    'b17-1684-donation-register',
    'b17-1687-fundraising-target-tracker',
    'b17-1689-grant-budget-builder',
    'b17-1698-membership-certificate-generator',
    'b17-1699-nonprofit-impact-measurement-tracker',
  ];
  for (const sid of shortcuts) {
    assert.ok(getToolById(sid), `Missing shortcut target ${sid}`);
  }

  assert.ok(searchTools({query: 'solar battery bank', favorites: []}).some((r) => r.id === 'b17-1634-solar-battery-bank-calculator'));
  assert.ok(searchTools({query: 'membership certificate', favorites: []}).some((r) => r.id === 'b17-1698-membership-certificate-generator'));

  const banned = ['eval(', 'new Function(', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert(', 'window.open('];
  for (const code of Object.values(suiteWrapperCode)) {
    for (const pat of banned) {
      assert.ok(!code.includes(pat), `Banned pattern "${pat}" detected in Suite 64–67 code`);
    }
  }
});

test('Suite 64 Fleet & Suite 65 Energy Engines: Fuel, Payload, Tariffs, Solar Strings & Three-Phase Power', () => {
  assert.equal(
    detectVehicleAssignmentConflicts([
      {id: 'a1', vehicleId: 'TRK-01', driverName: 'Sam', dateYmd: '2026-08-01', startTime: '08:00', endTime: '14:00'},
      {id: 'a2', vehicleId: 'TRK-01', driverName: 'Lee', dateYmd: '2026-08-01', startTime: '12:00', endTime: '16:00'},
    ]).length,
    1
  );
  assert.equal(calcVehicleUtilisation([{vehicleId: 'TRK-01', operatingHours: 75, availableHours: 100}])[0].utilisationPct, 75);

  const fuel = analyzeFleetFuelLogs([
    {id: 'f1', vehicleId: 'TRK-01', dateYmd: '2026-08-01', odometerKm: 10000, litres: 50, cost: 80, fullTank: true},
    {id: 'f2', vehicleId: 'TRK-01', dateYmd: '2026-08-05', odometerKm: 10500, litres: 100, cost: 160, fullTank: true},
  ]);
  assert.equal(fuel.avgLPer100Km, 20);
  assert.equal(fuel.segments[0].kmPerLitre, 5);

  assert.equal(calcFleetAvailability(100, 15).availabilityPct, 85);
  assert.equal(calcFleetOperatingCost({distanceKm: 1000, fuelCost: 300, maintenanceCost: 100, insuranceCost: 50, tollsAndMiscCost: 50}).costPerKm, 0.5);
  assert.equal(checkPayloadCapacity(5000, [{label: 'Pallets', weightKg: 5200}]).overloaded, true);
  assert.equal(calcTripProfitability({freightRevenue: 2000, fuelCost: 500, tollsCost: 100, driverAllowance: 400, otherTripCost: 0}).marginPct, 50);
  assert.equal(evaluateVehicleReplacement({ageYears: 10, maxAgeThreshold: 8, odometerKm: 550000, maxKmThreshold: 500000, annualMaintenanceCost: 12000, currentResaleValue: 20000, newVehicleNetCost: 80000, newVehicleAnnualSavings: 15000}).recommendation, 'Review for Replacement');

  // Suite 65 Energy
  const bill = calcTieredUtilityBill({
    unitsConsumed: 250,
    fixedStandingCharge: 10,
    taxPct: 10,
    slabs: [{upToUnits: 100, ratePerUnit: 0.1, label: 'Tier 1'}, {upToUnits: null, ratePerUnit: 0.2, label: 'Tier 2'}],
  });
  assert.equal(bill.energyChargeTotal, 40); // 100*0.1 + 150*0.2 = 10 + 30 = 40
  assert.equal(bill.totalBill, 55); // (40+10)*1.1 = 55

  assert.equal(calcTimeOfUseBill({peakKwh: 100, shoulderKwh: 100, offPeakKwh: 100, peakRate: 0.3, shoulderRate: 0.2, offPeakRate: 0.1, fixedDailyCharge: 1, days: 30}).totalBill, 90);
  assert.equal(calcApplianceEnergy({powerWatts: 1000, hoursPerDay: 2, daysPerMonth: 30, tariffPerKwh: 0.2}).monthlyKwh, 60);
  assert.equal(estimateSolarPvOutput({systemKw: 5, peakSunHoursPerDay: 5, performanceRatio: 0.8}).dailyKwh, 20);

  const strOk = calcSolarStringConfig({panelVoc: 40, panelVmp: 34, panelIsc: 10, panelImp: 9.5, seriesCount: 8, parallelStrings: 2, inverterMaxVoc: 500, inverterMpptMinV: 150, inverterMpptMaxV: 450, inverterMaxInputCurrent: 25});
  assert.equal(strOk.withinLimits, true);
  assert.equal(calcSolarBatteryBank({dailyLoadKwh: 10, daysAutonomy: 2, depthOfDischargePct: 80, systemVoltageV: 48, roundTripEfficiencyPct: 90}).usableKwhRequired, 20);
  assert.ok(calcSolarInverterSizing({continuousLoadWatts: 4000, surgeLoadWatts: 2000}).requiredSurgeWatts >= 6000);
  assert.equal(calcSolarPayback({netSystemCost: 10000, annualElectricitySavings: 2200, annualMaintenanceCost: 200}).simplePaybackYears, 5);
  assert.equal(calcGeneratorFuelAndRuntime({tankLitres: 100, reservePct: 10, burnRateLitresPerHr: 4.5}).runtimeHours, 20);
  assert.equal(calcPowerFactorValues({realPowerKw: 80, powerFactor: 0.8, mode: 'lagging'}).apparentKva, 100);
  assert.ok(Math.abs(calcThreePhasePower({lineVoltageV: 400, lineCurrentA: 10, powerFactor: 0.9}).realPowerKw - 6.235) < 0.01);
  assert.equal(calcElectricityEmissions(1000, 0.45).metricTonnesCo2e, 0.45);
});

test('Suite 66 Publishing & Suite 67 Nonprofit Engines: Diff, Flatplan, Royalties, Donations, Grants & Impact', () => {
  const diff = computeEditorialRevisionDiff('quick brown fox', 'quick red fox jumps', 'word');
  assert.ok(diff.addedCount >= 2);
  assert.ok(diff.deletedCount >= 1);
  assert.ok(diff.similarityPct > 0 && diff.similarityPct < 100);

  const flat = auditPublicationPageAllocation(8, [
    {id: '1', title: 'Cover', kind: 'Cover / Back', startPage: 1, pageSpan: 2},
    {id: '2', title: 'Overlap', kind: 'Article', startPage: 2, pageSpan: 3},
  ]);
  assert.deepEqual(flat.overlappingPages, [2]);
  assert.ok(flat.unallocatedPages.includes(8));

  const cites = formatSourceCitations([{id: 's1', title: 'Offline Data', author: 'Doe, J.', year: '2026', publication: 'Tech Journal', url: 'https://example.org'}]);
  assert.ok(cites.bibtex.includes('@misc{doe2026'));

  const csvRes = parseContentCsvMetrics('Title,Period,Views,Clicks,Conversions\nGuide,Q4,1000,100,10\nGuide,Q4,1000,100,10', {titleCol: 0, periodCol: 1, viewsCol: 2, clicksCol: 3, conversionsCol: 4});
  assert.equal(csvRes.rows.length, 1);
  assert.equal(csvRes.duplicateCount, 1);

  const roy = calcAuthorRoyalty({unitsSold: 1500, basisPricePerUnit: 20, model: 'tiered-pct', tiers: [{upToUnits: 1000, ratePct: 10}, {upToUnits: null, ratePct: 15}], advancePaid: 2000});
  assert.equal(roy.grossRoyalty, 3500);
  assert.equal(roy.netPayableAfterAdvance, 1500);
  assert.equal(calcPrintRunScenario({forecastDemandCopies: 1000, reservePct: 10, promoAndReviewCopies: 50, fixedPrepressCost: 500, unitPrintCost: 4}).recommendedPrintRun, 1150);

  // Suite 67 Nonprofit
  assert.equal(checkDuplicateMember([{id: '1', memberId: 'M-10', email: 'a@b.org'}], {memberId: 'm-10', email: 'other@b.org'}).duplicate, true);
  assert.equal(detectVolunteerShiftOverlaps([{id: '1', volunteerName: 'Mia', dateYmd: '2026-09-01', startTime: '09:00', endTime: '12:00'}, {id: '2', volunteerName: 'mia', dateYmd: '2026-09-01', startTime: '11:00', endTime: '14:00'}]).length, 1);

  const camp = calcFundraisingProgress([{id: 'c1', campaignName: 'Winter Relief', targetAmount: 5000}], [{campaignName: 'winter relief', amount: 1250}, {campaignName: 'Winter Relief', amount: 1250}]);
  assert.equal(camp[0].raisedAmount, 2500);
  assert.equal(camp[0].progressPct, 50);

  const grant = calcGrantBudgetSummary([{category: 'Personnel', requestedAmount: 6000, availableFunding: 2000}, {category: 'Materials', requestedAmount: 4000, availableFunding: 1000}]);
  assert.equal(grant.totalRequested, 10000);
  assert.equal(grant.fundingGap, 7000);

  const bv = calcNonprofitBudgetVariance([{category: 'Events', budgetedAmount: 1000, actualExpenseAmount: 1200}]);
  assert.equal(bv.rows[0].status, 'Over');

  const imp = summariseImpactIndicators([
    {kindType: 'Output', metricName: 'Workshops Held', target: 10, actual: 9, measuredOrEstimate: 'Measured'},
    {kindType: 'Outcome', metricName: 'Participants Employed', target: 50, actual: 40, measuredOrEstimate: 'Estimate'},
  ]);
  assert.equal(imp.outputs[0].attainmentPct, 90);
  assert.equal(imp.outcomes[0].attainmentPct, 80);
});
