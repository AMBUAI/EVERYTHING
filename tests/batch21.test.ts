import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_21} from '../src/registry/toolsBatch21.ts';
import {ALL_TOOLS, getBatchTools, getToolById, getToolsBySuite} from '../src/registry/toolsRegistry.ts';
import {
  analyseTravelSales,
  calcAgencyCommission,
  calcPaymentBalance,
  calcTourPackageCost,
  calcTravelQuotation,
  calcTravelRefund,
  detectGuideConflict,
  detectTransportConflict,
} from '../src/suites/suite80-travel-agency/batch21TravelEngines.ts';
import {
  calcDigitisationProgress,
  calcLibraryFine,
  daysBetweenYmd,
  detectReadingSeatConflict,
  formatLibraryCitation,
  reconcileLibraryStocktake,
} from '../src/suites/suite81-library-archive/batch21LibraryEngines.ts';
import {
  calcProductConsumptionCost,
  calcSalonCommission,
  calcSalonReceiptTotals,
  calcSalonServiceDuration,
  calcSalonServiceProfit,
  detectSalonResourceConflict,
} from '../src/suites/suite82-salon-spa/batch21SalonEngines.ts';
import {
  analyseGymAttendance,
  calcSportsFacilityRental,
  calcVolumeAndOneRepMax,
  detectGymTimeSlotConflict,
  summariseGymPerformance,
} from '../src/suites/suite83-gym-sports/batch21GymEngines.ts';

test('Batch 21 Registry & Routing: >= 2,286 total tools, >= 83 suites, 100 Batch 21 tools (#2001–#2100), suite-80..83 routing & hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 2286);
  assert.ok(SUITES.length >= 83);

  const b21 = getBatchTools('batch-21');
  assert.equal(b21.length, 100);
  assert.equal(TOOLS_BATCH_21.length, 100);

  const nums = new Set(b21.map((t) => Number(t.batchNumber)));
  for (let n = 2001; n <= 2100; n++) {
    assert.ok(nums.has(n), `Missing Batch 21 tool #${n}`);
  }

  for (let b = 1; b <= 21; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length, 'Duplicate tool IDs detected');

  for (const s of SUITES) {
    assert.ok(getToolsBySuite(s.id).length > 0, `Suite ${s.id} has no tools`);
  }

  for (const [sid, expectedCount] of [
    ['suite-80', 25],
    ['suite-81', 25],
    ['suite-82', 25],
    ['suite-83', 25],
  ] as const) {
    assert.equal(getToolsBySuite(sid).length, expectedCount, `Unexpected count for ${sid}`);
  }

  // Spot check tool lookups & search
  assert.ok(getToolById('b21-2001-travel-agency-customer-register'));
  assert.ok(getToolById('b21-2029-library-barcode-and-qr-label-generator'));
  assert.ok(getToolById('b21-2054-salon-appointment-booking-manager'));
  assert.ok(getToolById('b21-2091-sports-court-reservation-manager'));
  assert.ok(searchTools({query: 'itinerary'}).length > 0);
  assert.ok(searchTools({query: 'citation'}).length > 0);
  assert.ok(searchTools({query: 'balayage'}).length > 0 || searchTools({query: 'salon'}).length > 0);
  assert.ok(searchTools({query: 'badminton'}).length > 0 || searchTools({query: 'court'}).length > 0);

  // Code hygiene: verify zero banned patterns across suites 80..83 & toolsBatch21
  const dirsToScan = [
    path.resolve('src/suites/suite80-travel-agency'),
    path.resolve('src/suites/suite81-library-archive'),
    path.resolve('src/suites/suite82-salon-spa'),
    path.resolve('src/suites/suite83-gym-sports'),
    path.resolve('src/registry/toolsBatch21.ts'),
  ];
  const banned = ['eval(', 'new Function(', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert', 'window.open'];

  const files: string[] = [];
  for (const target of dirsToScan) {
    if (fs.statSync(target).isDirectory()) {
      for (const f of fs.readdirSync(target)) {
        files.push(path.join(target, f));
      }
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

test('Suite 80 Travel Agency Engines: costing, quotes, commission, refund, balances & conflict guards', () => {
  const pkg = calcTourPackageCost({
    pax: 10,
    fixedCoachCost: 1000,
    fixedGuideCost: 500,
    fixedPermitsCost: 100,
    varHotelPerPax: 200,
    varTicketsPerPax: 50,
    varMealsPerPax: 50,
    markupPct: 20,
  });
  // fixed = 1600, varPerPax = 300, varTotal = 3000, netGroup = 4600, net/pax = 460, sellTotal = 5520, sell/pax = 552
  assert.equal(pkg.fixedTotal, 1600);
  assert.equal(pkg.netGroupCost, 4600);
  assert.equal(pkg.netCostPerPax, 460);
  assert.equal(pkg.sellGroupTotal, 5520);
  assert.equal(pkg.sellPerPax, 552);
  assert.equal(pkg.breakEvenPax, 7); // ceil(1600 / (552 - 300)) = ceil(6.34) = 7

  const quote = calcTravelQuotation(
    [
      {category: 'Accommodation', description: 'Hotel', qty: 2, unitPrice: 200},
      {category: 'Service Fees', description: 'Fee', qty: 1, unitPrice: 100},
    ],
    10,
    10
  );
  // subtotal 500 -> -10% = 450 -> +10% tax = 495
  assert.equal(quote.subtotal, 500);
  assert.equal(quote.discountAmount, 50);
  assert.equal(quote.taxAmount, 45);
  assert.equal(quote.grandTotal, 495);

  const comm = calcAgencyCommission({
    mode: 'gross',
    amount: 5000,
    commissionPct: 10,
    tieredBonusThreshold: 4000,
    tieredBonusPct: 2,
    taxOnCommissionPct: 5,
  });
  assert.equal(comm.effectivePct, 12);
  assert.equal(comm.grossCommission, 600);
  assert.equal(comm.supplierPayable, 4400);
  assert.equal(comm.taxOnCommission, 30);
  assert.equal(comm.netCommission, 570);

  const refund = calcTravelRefund({
    amountPaid: 1000,
    cancellationAdminFee: 100,
    supplierPenalty: 300,
    nonRefundableTaxesOrFees: 50,
  });
  assert.equal(refund.totalDeductions, 450);
  assert.equal(refund.refundableAmount, 550);

  const clampedRefund = calcTravelRefund({
    amountPaid: 200,
    cancellationAdminFee: 150,
    supplierPenalty: 200,
    nonRefundableTaxesOrFees: 0,
  });
  assert.equal(clampedRefund.refundableAmount, 0);
  assert.equal(clampedRefund.shortfall, 150);

  assert.equal(calcPaymentBalance(3700, 1500).balanceDue, 2200);

  assert.ok(
    detectTransportConflict(
      {vehicleId: 'COACH-01', date: '2026-08-10', startTime: '09:00', endTime: '12:00'},
      [{id: '1', vehicleId: 'coach-01', date: '2026-08-10', startTime: '11:00', endTime: '14:00'}]
    )
  );
  assert.equal(
    detectTransportConflict(
      {vehicleId: 'COACH-01', date: '2026-08-10', startTime: '14:00', endTime: '17:00'},
      [{id: '1', vehicleId: 'coach-01', date: '2026-08-10', startTime: '11:00', endTime: '14:00'}]
    ),
    null
  );
  assert.ok(
    detectGuideConflict(
      {guideName: 'Elena', startDate: '2026-08-12', endDate: '2026-08-15'},
      [{guideName: 'elena', startDate: '2026-08-10', endDate: '2026-08-12'}]
    )
  );

  const sales = analyseTravelSales(
    [{status: 'Converted'}, {status: 'New'}],
    [{packageName: 'Alps', totalAmount: 2000, status: 'Confirmed'}, {packageName: 'Drop', totalAmount: 999, status: 'Cancelled'}]
  );
  assert.equal(sales.totalSales, 2000);
  assert.equal(sales.conversionPct, 50);
});

test('Suite 81 Library & Archive Engines: overdue days, fines, stocktake, citations, seats & digitisation', () => {
  assert.equal(daysBetweenYmd('2026-05-01', '2026-05-11'), 10);

  const fine = calcLibraryFine({overdueDays: 12, graceDays: 2, dailyRate: 1.5, maxFineCap: 12, lostItemReplacementFee: 0});
  assert.equal(fine.chargeableDays, 10);
  assert.equal(fine.rawLateFine, 15);
  assert.equal(fine.cappedLateFine, 12);
  assert.equal(fine.wasCapped, true);
  assert.equal(fine.totalDue, 12);

  const st = reconcileLibraryStocktake(['LIB-1', 'LIB-2', 'LIB-3'], ['lib-1', 'LIB-3', 'LIB-9']);
  assert.deepEqual(st.found, ['LIB-1', 'LIB-3']);
  assert.deepEqual(st.missing, ['LIB-2']);
  assert.deepEqual(st.unexpected, ['LIB-9']);

  const apa = formatLibraryCitation({authors: 'Knuth, D.', title: 'TAOCP', publisher: 'Addison', year: '1997'}, 'APA');
  assert.ok(apa.includes('Knuth, D. (1997). TAOCP.'));
  const bib = formatLibraryCitation({authors: 'Knuth', title: 'TAOCP', publisher: 'Addison', year: '1997'}, 'BibTeX');
  assert.ok(bib.startsWith('@book{'));

  assert.ok(
    detectReadingSeatConflict(
      {seatCode: 'QN-14', date: '2026-05-10', startTime: '10:00', endTime: '12:00'},
      [{seatCode: 'qn-14', date: '2026-05-10', startTime: '11:30', endTime: '13:00'}]
    )
  );

  const dig = calcDigitisationProgress(1000, 750, 500);
  assert.equal(dig.scanPct, 75);
  assert.equal(dig.qaPct, 50);
});

test('Suite 82 Salon & Spa Engines: conflict checks, duration buffers, consumption, margins, receipts & commission', () => {
  assert.ok(
    detectSalonResourceConflict(
      'staffName',
      {resourceValue: 'Rhea', date: '2026-06-01', startTime: '11:00', endTime: '12:00'},
      [{staffName: 'rhea', date: '2026-06-01', startTime: '10:30', endTime: '11:30'}]
    )
  );
  assert.equal(
    detectSalonResourceConflict(
      'roomOrChair',
      {resourceValue: 'Spa Suite 1', date: '2026-06-01', startTime: '12:00', endTime: '13:00'},
      [{roomOrChair: 'Spa Suite 1', date: '2026-06-01', startTime: '10:30', endTime: '12:00'}]
    ),
    null
  );

  const dur = calcSalonServiceDuration({
    startTime: '10:30',
    serviceMinutes: [45, 30],
    prepMinutes: 10,
    processingMinutes: 15,
    cleanupMinutes: 5,
  });
  assert.equal(dur.totalMinutes, 105);
  assert.equal(dur.endTime, '12:15');

  const backbar = calcProductConsumptionCost(50, 200, 24);
  assert.equal(backbar.consumptionCost, 6);

  const profit = calcSalonServiceProfit({serviceRevenue: 150, labourCost: 50, backbarProductCost: 15, overheadCost: 10});
  assert.equal(profit.grossProfit, 75);
  assert.equal(profit.marginPct, 50);

  const rcpt = calcSalonReceiptTotals([{qty: 2, unitPrice: 50}], 10, 10, 10);
  // subtotal 100 - (10 + 10) = 80 + 8 = 88
  assert.equal(rcpt.grandTotal, 88);

  const comm = calcSalonCommission({
    serviceSales: 4000,
    serviceTierThreshold: 3000,
    serviceBaseRatePct: 30,
    serviceTierBonusPct: 5,
    retailSales: 500,
    retailRatePct: 10,
    tipsAmount: 100,
  });
  assert.equal(comm.serviceCommission, 1400);
  assert.equal(comm.retailCommission, 50);
  assert.equal(comm.totalPayout, 1550);
});

test('Suite 83 Gym & Sports Engines: time conflicts, 1RM & volume load, rentals, attendance & facility P&L', () => {
  assert.ok(
    detectGymTimeSlotConflict(
      'courtName',
      {resourceValue: 'Tennis Court A', date: '2026-07-10', startTime: '18:00', endTime: '19:00'},
      [{courtName: 'tennis court a', date: '2026-07-10', startTime: '17:30', endTime: '18:30'}]
    )
  );

  const lift = calcVolumeAndOneRepMax(100, 5, 4);
  assert.equal(lift.volumeLoad, 2000);
  assert.equal(lift.estOneRm, 116.67);

  const rental = calcSportsFacilityRental({
    hourlyRate: 40,
    hours: 2,
    equipmentHireFee: 20,
    memberDiscountPct: 10,
    taxPct: 10,
  });
  // base 80 + 20 = 100 -> -10% = 90 -> +10% tax = 99
  assert.equal(rental.totalDue, 99);

  const att = analyseGymAttendance([
    {date: '2026-07-01', checkInTime: '07:15', memberId: 'M1'},
    {date: '2026-07-01', checkInTime: '07:45', memberId: 'M2'},
    {date: '2026-07-02', checkInTime: '18:10', memberId: 'm1'},
  ]);
  assert.equal(att.totalCheckins, 3);
  assert.equal(att.uniqueMembers, 2);

  const perf = summariseGymPerformance({
    renewals: [{fee: 1000}],
    ptPackages: [{price: 500}],
    courts: [{rentalFee: 200, status: 'Completed'}, {rentalFee: 99, status: 'Cancelled'}],
    expenses: [{amount: 600}],
  });
  assert.equal(perf.totalRevenue, 1700);
  assert.equal(perf.netOperating, 1100);
});
