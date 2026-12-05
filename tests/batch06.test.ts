import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {TOOLS_BATCH_06} from '../src/registry/toolsBatch06.ts';
import {ALL_TOOLS, getBatchTools} from '../src/registry/toolsRegistry.ts';
import {
  calcBmi,
  calcBodyFat,
  calcDailyCalorieNeeds,
  calcHeartRateZones,
  calcIdealWeightReferences,
  calcLeanBodyMass,
  calcMacroDistribution,
  calcMetCalorieBurn,
  calcOneRepMax,
  calcProteinTarget,
  calcRunningPace,
  calcSleepScheduleConsistency,
  calcSleepSegmentsDuration,
  calcTargetHeartRate,
  calcWalkingDistance,
} from '../src/suites/suite17-health/fitnessEngines.ts';
import {
  FOOD_NUTRITION_DATASET,
  calcBakersPercentages,
  calcCoffeeBrewRatio,
  calcCostPerServingExtras,
  calcDoughHydration,
  calcRecipeIngredientCost,
  combineGroceryIngredients,
  convertIngredientUnit,
  convertOvenTemp,
  convertRecipeToSystem,
  formatKitchenFraction,
  parseNutritionLabelText,
  reverseBakersWeights,
  scaleCookingTime,
  scaleFoodNutrition,
  scaleIngredients,
} from '../src/suites/suite19-shopping/cookingEngines.ts';
import {
  buildLocationShareUrls,
  calcFlightDuration,
  calcGreatCircleDistance,
  calcHotelCostSplit,
  calcMultiWaypointRoute,
  calcPassportValidityCountdown,
  calcRoadTripFuel,
  calcTravelSpeed,
  calcTripDayCounts,
  compareTravelTimeZones,
  convertTravelCurrency,
  ddmToDecimal,
  decimalToDdmParts,
  decimalToDmsParts,
  dmsToDecimal,
  settleGroupExpenses,
  validateLatLon,
} from '../src/suites/suite18-travel/travelEngines.ts';
import {
  advanceChoreRotation,
  calcLaundryLoadWeight,
  calcNextDueDateYmd,
  calcReturnDeadline,
  calcSubscriptionSummary,
  calcTipSplit,
  calcWarrantyExpiry,
  compareUnitPrices,
  evaluateCouponRules,
  evaluateSequentialDiscounts,
  generateRecurringPayments,
  splitBillExact,
} from '../src/suites/suite19-shopping/everydayEngines.ts';

test('Batch 06 Registry & Routing: 790 total tools, 100 Batch 06 tools (#501..#600), unique IDs & explicit routes', () => {
  assert.ok(ALL_TOOLS.length >= 790);
  const b6 = getBatchTools('batch-06');
  assert.equal(b6.length, 100);
  assert.equal(TOOLS_BATCH_06.length, 100);
  assert.equal(b6[0].batchNumber, '501');
  assert.equal(b6[b6.length - 1].batchNumber, '600');

  const nums = new Set(b6.map((t) => Number(t.batchNumber)));
  for (let n = 501; n <= 600; n++) {
    assert.ok(nums.has(n), `Missing Batch 06 tool #${n}`);
  }

  const seenIds = new Set<string>();
  for (const t of ALL_TOOLS) {
    assert.equal(seenIds.has(t.id), false, `Duplicate ID: ${t.id}`);
    seenIds.add(t.id);
  }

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

  for (const t of b6) {
    const code = readSuite(t.suiteId);
    assert.ok(
      code.includes(`'${t.componentKey}'`),
      `Tool ${t.id} (${t.componentKey}) missing explicit componentKey branch in ${t.suiteId}`,
    );
  }
});

test('Batch 06 Search Discovery: finds representative tools across all 4 sections', () => {
  assert.ok(searchTools({query: 'BMI Calculator'}).some((r) => r.id === 'b6-501-bmi-calculator'));
  assert.ok(searchTools({query: 'Baking Ratio Calculator'}).some((r) => r.id === 'b6-545-baking-ratio-calc'));
  assert.ok(searchTools({query: 'Flight Duration'}).some((r) => r.id === 'b6-561-flight-duration-calc'));
  assert.ok(searchTools({query: 'Everyday Life Dashboard'}).some((r) => r.id === 'b6-600-everyday-life-dashboard'));
});

test('Fitness Engines (#501–#525): BMI, Body Fat, LBM, Ideal Weight, Calories, Macros, Pace, 1RM, HR, Sleep', () => {
  const bmi = calcBmi(70, 175);
  assert.equal(bmi.ok, true);
  if (bmi.ok) {
    assert.equal(bmi.bmi, 22.86);
    assert.match(bmi.category, /Normal weight/);
  }
  assert.equal(calcBmi(0, 175).ok, false);

  const bfNavy = calcBodyFat({method: 'us_navy', sex: 'male', age: 30, heightCm: 178, weightKg: 78, waistCm: 84, neckCm: 38});
  assert.equal(bfNavy.ok, true);
  if (bfNavy.ok) assert.ok(bfNavy.bodyFatPct > 10 && bfNavy.bodyFatPct < 25);
  assert.equal(calcBodyFat({method: 'us_navy', sex: 'male', age: 30, heightCm: 178, weightKg: 78, waistCm: 36, neckCm: 38}).ok, false);

  const bfDeur = calcBodyFat({method: 'deurenberg', sex: 'female', age: 28, heightCm: 165, weightKg: 60});
  assert.equal(bfDeur.ok, true);

  const lbm = calcLeanBodyMass({formula: 'boer', sex: 'male', weightKg: 80, heightCm: 180});
  assert.equal(lbm.ok, true);
  if (lbm.ok) assert.ok(lbm.lbmKg > 55 && lbm.lbmKg < 70);

  const ibw = calcIdealWeightReferences('male', 180);
  assert.equal(ibw.ok, true);
  assert.equal(calcIdealWeightReferences('female', 90).ok, false);

  const tdee = calcDailyCalorieNeeds({formula: 'mifflin', sex: 'male', age: 30, heightCm: 175, weightKg: 70, activityFactor: 1.55});
  assert.equal(tdee.ok, true);
  if (tdee.ok) assert.equal(tdee.bmr, 1649);

  assert.equal(calcMacroDistribution({calories: 2000, proteinPct: 30, carbsPct: 40, fatPct: 30}).ok, true);
  assert.equal(calcMacroDistribution({calories: 2000, proteinPct: 40, carbsPct: 40, fatPct: 30}).ok, false);

  const prot = calcProteinTarget(70, 1.6);
  assert.equal(prot.ok, true);
  if (prot.ok) assert.equal(prot.dailyGrams, 112);

  const walk = calcWalkingDistance(10000, 0.75);
  assert.equal(walk.ok, true);
  if (walk.ok) assert.equal(walk.kilometers, 7.5);

  const pace = calcRunningPace(5, 1500); // 5 km in 25:00 -> 5:00/km
  assert.equal(pace.ok, true);
  if (pace.ok) {
    assert.equal(pace.paceMinPerKm, '5:00 /km');
    assert.equal(pace.predictions[1].predictedTime, '50:00');
  }

  const burn = calcMetCalorieBurn(8, 70, 30);
  assert.equal(burn.ok, true);
  if (burn.ok) assert.equal(burn.kcal, 294);

  const orm = calcOneRepMax(100, 5, 'epley');
  assert.equal(orm.ok, true);
  if (orm.ok) assert.equal(orm.oneRm, 116.7);

  const hrz = calcHeartRateZones(30, 'tanaka', 60);
  assert.equal(hrz.ok, true);
  if (hrz.ok) {
    assert.equal(hrz.hrMax, 187);
    assert.equal(hrz.zones.length, 5);
  }
  const thr = calcTargetHeartRate({hrMax: 187, minPct: 60, maxPct: 70, restingHr: 60, useKarvonen: true});
  assert.equal(thr.ok, true);
  if (thr.ok) assert.equal(thr.minBpm, 136);

  // Overnight sleep segment + awake break + consistency
  const sleep = calcSleepSegmentsDuration([
    {startTime: '23:30', endTime: '07:00', awakeBreakMinutes: 15},
    {startTime: '14:00', endTime: '14:30', awakeBreakMinutes: 0},
  ]);
  assert.equal(sleep.ok, true);
  if (sleep.ok) {
    assert.equal(sleep.grossMinutes, 480);
    assert.equal(sleep.netMinutes, 465);
    assert.equal(sleep.formattedNet, '7h 45m');
  }
  const cons = calcSleepScheduleConsistency([
    {bedtime: '23:00', wakeTime: '07:00'},
    {bedtime: '23:30', wakeTime: '07:30'},
  ]);
  assert.equal(cons.bedtimeSpreadMin, 30);
  assert.equal(cons.consistencyScore, 88);
});

test('Cooking & Food Engines (#526–#550): Density conversion, scaling, grocery strict units, baker %, nutrition, costing', () => {
  // Density required for mass<->volume
  assert.equal(convertIngredientUnit({amount: 1, fromUnit: 'cup', toUnit: 'g'}).ok, false);
  const flourG = convertIngredientUnit({amount: 1, fromUnit: 'cup', toUnit: 'g', ingredientId: 'ap_flour'});
  assert.equal(flourG.ok, true);
  if (flourG.ok) assert.ok(flourG.value > 120 && flourG.value < 130);

  assert.equal(formatKitchenFraction(1.5), '1 1/2');

  const scaled = scaleIngredients(
    [{name: 'Flour', quantity: 200, unit: 'g'}, {name: 'Salt', quantity: 1, unit: 'tsp'}],
    2,
    6,
  );
  assert.equal(scaled.ok, true);
  if (scaled.ok) {
    assert.equal(scaled.scaled[0].quantity, 600);
    assert.ok(scaled.scaled[1].reviewNote);
  }

  const cookTime = scaleCookingTime(40, 4, 8);
  assert.equal(cookTime.ok, true);
  if (cookTime.ok) assert.ok(cookTime.suggestedRangeMin[0] < cookTime.linearEstimateMin);

  const oven = convertOvenTemp(180, 'C');
  assert.equal(oven.fahrenheit, 356);
  assert.equal(oven.fanCelsius, 160);
  assert.match(oven.nearestGasMark, /Gas Mark 4/);

  // Grocery combine: merges same dimension, preserves incompatible units separately!
  const groc = combineGroceryIngredients([
    {name: 'Flour', quantity: 500, unit: 'g'},
    {name: 'Flour', quantity: 0.75, unit: 'kg'},
    {name: 'Garlic', quantity: 2, unit: 'cloves'},
    {name: 'Garlic', quantity: 50, unit: 'g'},
  ]);
  const flourRows = groc.filter((g) => g.name === 'Flour');
  assert.equal(flourRows.length, 1);
  assert.equal(flourRows[0].quantity, 1.25);
  assert.equal(flourRows[0].unit, 'kg');
  const garlicRows = groc.filter((g) => g.name === 'Garlic');
  assert.equal(garlicRows.length, 2);
  assert.equal(garlicRows[0].incompatibleConflict, true);

  const oats = FOOD_NUTRITION_DATASET.find((f) => f.id === 'oats')!;
  const oatsSrv = scaleFoodNutrition(oats, 'perServing');
  assert.equal(oatsSrv.kcal, 156);

  const parsedLbl = parseNutritionLabelText('Serving Size: 30g\nCalories 140\nTotal Fat 5g\nTotal Carbohydrate 20g\nSugars 6g\nProtein 4g\nSodium 150mg');
  assert.equal(parsedLbl.calories, '140');
  assert.equal(parsedLbl.sodiumMg, '150');

  const costing = calcRecipeIngredientCost(
    [{name: 'Butter', usedQty: '125', packageQty: '250', packagePrice: '4.00'}],
    4,
  );
  assert.equal(costing.totalCost, '2.00');
  assert.equal(costing.costPerServing, '0.50');
  const extras = calcCostPerServingExtras(costing.totalCost, 4, [{label: 'Box', amount: '1.00'}]);
  assert.equal(extras.perServing, '0.75');

  const bp = calcBakersPercentages(500, [{name: 'Water', grams: 350}, {name: 'Salt', grams: 10}]);
  assert.equal(bp.ok, true);
  if (bp.ok) {
    assert.equal(bp.totalDoughWeightG, 860);
    assert.equal(bp.rows[0].bakerPct, 70);
  }
  const rev = reverseBakersWeights(860, [{name: 'Water', bakerPct: 70}, {name: 'Salt', bakerPct: 2}]);
  assert.equal(rev.ok, true);
  if (rev.ok) assert.equal(rev.flourG, 500);

  const hyd = calcDoughHydration([400, 100], [325, 25]);
  assert.equal(hyd.ok, true);
  if (hyd.ok) assert.equal(hyd.hydrationPct, 70);

  const coffee = calcCoffeeBrewRatio({solveFor: 'water', coffeeG: 18, waterMl: 0, ratioWaterPerCoffee: 16});
  assert.equal(coffee.ok, true);
  if (coffee.ok) assert.equal(coffee.waterMl, 288);

  const sysConv = convertRecipeToSystem(
    [{name: 'Sugar', quantity: 1, unit: 'cup', ingredientId: 'sugar_gran'}, {name: 'Eggs', quantity: 2, unit: 'large'}],
    'metric',
  );
  assert.equal(sysConv[0].needsReview, false);
  assert.equal(sysConv[1].needsReview, true);
});

test('Travel & Navigation Engines (#551–#575): Coords, Haversine, DST-safe Flights, Currency, Settlements, Fuel', () => {
  assert.equal(validateLatLon(91, 0).ok, false);
  assert.equal(validateLatLon(37.7749, -122.4194).ok, true);

  const dms = decimalToDmsParts(37.7749, true);
  const backDms = dmsToDecimal(dms.deg, dms.min, dms.sec, dms.dir);
  assert.equal(backDms.ok, true);
  if (backDms.ok) assert.ok(Math.abs(backDms.value - 37.7749) < 0.001);

  const ddm = decimalToDdmParts(-122.4194, false);
  const backDdm = ddmToDecimal(ddm.deg, ddm.decimalMinutes, ddm.dir);
  assert.equal(backDdm.ok, true);
  if (backDdm.ok) assert.ok(Math.abs(backDdm.value - -122.4194) < 0.001);

  // NYC (40.7128, -74.0060) to London (51.5074, -0.1278) ~ 5570 km
  const dist = calcGreatCircleDistance(40.7128, -74.006, 51.5074, -0.1278, 'haversine');
  assert.equal(dist.ok, true);
  if (dist.ok) assert.ok(dist.km > 5550 && dist.km < 5600);

  const route = calcMultiWaypointRoute([
    {label: 'A', lat: 0, lon: 0},
    {label: 'B', lat: 0, lon: 1},
    {label: 'C', lat: 1, lon: 1},
  ]);
  assert.equal(route.ok, true);
  if (route.ok) {
    assert.equal(route.legs.length, 2);
    assert.ok(route.totalKm > 220 && route.totalKm < 225);
  }

  // Flight across international date line / timezones: LAX -> HND
  const fl = calcFlightDuration({
    depDate: '2026-07-01',
    depTime: '12:00',
    depTz: 'America/Los_Angeles', // UTC-7 in July
    arrDate: '2026-07-02',
    arrTime: '15:30',
    arrTz: 'Asia/Tokyo', // UTC+9 -> +16h ahead -> 27.5h local delta minus 16h = 11h 30m
  });
  assert.equal(fl.ok, true);
  if (fl.ok) {
    assert.equal(fl.durationMinutes, 690);
    assert.equal(fl.formatted, '11h 30m');
  }

  const tzCmp = compareTravelTimeZones('2026-07-01', '22:00', 'America/New_York', 'Asia/Tokyo');
  assert.equal(tzCmp.ok, true);
  if (tzCmp.ok) assert.match(tzCmp.dayShiftNote, /\+1 day/);

  const fx = convertTravelCurrency('100', '0.92');
  assert.equal(fx.ok, true);
  if (fx.ok) assert.equal(fx.converted, '92.00');

  const pp = calcPassportValidityCountdown('2026-10-01', '2026-06-01', 6);
  assert.equal(pp.ok, true);
  if (pp.ok) {
    assert.equal(pp.recommendedRenewBeforeYmd, '2026-04-01');
    assert.equal(pp.withinBufferWindow, true);
  }

  const hotel = calcHotelCostSplit('600', 3, 2);
  assert.equal(hotel.ok, true);
  if (hotel.ok) assert.equal(hotel.perPersonPerNight, '100.00');

  const settle = settleGroupExpenses(['Alice', 'Bob', 'Cara'], [
    {id: '1', description: 'Dinner', amount: '90.00', paidBy: 'Alice', participants: ['Alice', 'Bob', 'Cara']},
  ]);
  assert.equal(settle.settlements.length, 2);
  assert.equal(settle.balances[0].net, '60.00');

  const fuel = calcRoadTripFuel({distance: 200, distanceUnit: 'km', economyValue: 7.5, economyUnit: 'L_per_100km', fuelPricePerUnit: 1.8, roundTrip: false});
  assert.equal(fuel.ok, true);
  if (fuel.ok) {
    assert.equal(fuel.fuelLiters, 15);
    assert.equal(fuel.estimatedCost, '27.00');
  }

  const spd = calcTravelSpeed(120, 90);
  assert.equal(spd.ok, true);
  if (spd.ok) assert.equal(spd.kmh, 80);

  const trip = calcTripDayCounts('2026-08-10', '2026-08-15', '2026-08-01');
  assert.equal(trip.ok, true);
  if (trip.ok) {
    assert.equal(trip.nights, 5);
    assert.equal(trip.inclusiveDays, 6);
    assert.equal(trip.daysUntilDeparture, 9);
  }

  const urls = buildLocationShareUrls(48.8566, 2.3522, 'Paris');
  assert.equal(urls.ok, true);
  if (urls.ok) assert.match(urls.osmUrl, /openstreetmap\.org/);
});

test('Shopping & Everyday Life Engines (#576–#600): Unit Prices, Discounts, Coupons, Returns, Subscriptions, Exact Bills, Laundry, Chores', () => {
  const upSame = compareUnitPrices([
    {id: 'a', label: '500g', price: '4.00', qty: '500', unit: 'g'},
    {id: 'b', label: '1kg', price: '7.50', qty: '1', unit: 'kg'},
  ]);
  assert.equal(upSame.ok, true);
  if (upSame.ok) assert.equal(upSame.results[1].isBestValue, true);

  // Dimension mismatch guard
  assert.equal(
    compareUnitPrices([
      {id: 'a', label: 'Sugar', price: '4.00', qty: '500', unit: 'g'},
      {id: 'b', label: 'Milk', price: '3.00', qty: '1', unit: 'l'},
    ]).ok,
    false,
  );

  // Stacked sequential discounts: 20% then 10% on 100 = 80 -> 72 (28% effective)
  const disc = evaluateSequentialDiscounts('100', [{type: 'percent', value: '20'}, {type: 'percent', value: '10'}]);
  assert.equal(disc.ok, true);
  if (disc.ok) {
    assert.equal(disc.finalPrice, '72.00');
    assert.equal(disc.effectiveDiscountPct, '28.00');
  }

  const coup = evaluateCouponRules({
    eligibleSubtotal: '80',
    excludedSubtotal: '20',
    couponType: 'percent',
    couponValue: '25',
    minSpend: '50',
    maxCap: '15',
  });
  assert.equal(coup.eligible, true);
  assert.equal(coup.discountAmount, '15.00');
  assert.equal(coup.finalTotal, '85.00');

  const war = calcWarrantyExpiry('2025-01-15', 24, 'months', '2026-12-20');
  assert.equal(war.ok, true);
  if (war.ok) {
    assert.equal(war.expiryYmd, '2027-01-15');
    assert.equal(war.status, 'Expiring Soon');
  }

  const retCal = calcReturnDeadline('2026-06-01', 30, 'calendar', '2026-06-15');
  assert.equal(retCal.ok, true);
  if (retCal.ok) assert.equal(retCal.deadlineYmd, '2026-07-01');

  const retBiz = calcReturnDeadline('2026-06-01', 5, 'business', '2026-06-01'); // Mon + 5 biz days -> next Mon 2026-06-08
  assert.equal(retBiz.ok, true);
  if (retBiz.ok) assert.equal(retBiz.deadlineYmd, '2026-06-08');

  const subSum = calcSubscriptionSummary([
    {amount: '10', cycle: 'monthly', active: true},
    {amount: '120', cycle: 'yearly', active: true},
    {amount: '50', cycle: 'monthly', active: false},
  ]);
  assert.equal(subSum.annualTotal, '240.00');
  assert.equal(subSum.monthlyEquivalent, '20.00');

  const rec = generateRecurringPayments({amount: '25', cycle: 'monthly', startYmd: '2026-01-01', endYmd: '2026-03-15'});
  assert.equal(rec.ok, true);
  if (rec.ok) {
    assert.equal(rec.occurrenceCount, 3);
    assert.equal(rec.totalAmount, '75.00');
  }

  // Exact cent bill splitting reconciliation ($100 / 3 people = 33.34 + 33.33 + 33.33 = 100.00)
  const bill = splitBillExact({
    subtotal: '100',
    taxAmount: '0',
    tipAmount: '0',
    mode: 'equal',
    participants: [
      {name: 'A', weightOrAmount: '1'},
      {name: 'B', weightOrAmount: '1'},
      {name: 'C', weightOrAmount: '1'},
    ],
  });
  assert.equal(bill.ok, true);
  if (bill.ok) {
    assert.equal(bill.reconciledSum, '100.00');
    assert.equal(bill.shares[0].amount, '33.34');
    assert.equal(bill.shares[1].amount, '33.33');
  }

  const tip = calcTipSplit('80', 'percent', '20', 4);
  assert.equal(tip.ok, true);
  if (tip.ok) assert.equal(tip.perPerson, '24.00');

  const laundry = calcLaundryLoadWeight([{qty: 5, unitKg: 0.2}, {qty: 2, unitKg: 1.0}], 7);
  assert.equal(laundry.totalKg, 3);
  assert.equal(laundry.overCapacity, false);

  assert.equal(calcNextDueDateYmd('2026-01-01', 30), '2026-01-31');

  const rot = advanceChoreRotation(['Alex', 'Sam', 'Jordan'], 2);
  assert.equal(rot.currentPerson, 'Jordan');
  assert.equal(rot.nextPerson, 'Alex');
  assert.equal(rot.nextIndex, 0);
});
