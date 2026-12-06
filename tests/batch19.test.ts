import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_19} from '../src/registry/toolsBatch19.ts';
import {ALL_TOOLS, getBatchTools, getToolById, getToolsBySuite} from '../src/registry/toolsRegistry.ts';
import {
  analyzeStorePerformance,
  calcAffiliatePayout,
  calcBundleComparison,
  calcDimensionalWeight,
  calcDiscountCampaignStatus,
  calcInventoryReorderPlan,
  calcMarketplaceCommission,
  calcOrderProfit,
  calcRefundWorksheet,
  calcSalesTaxWorksheet,
  calcSeoSnippetMetrics,
  calcShippingRateFromTiers,
} from '../src/suites/suite72-ecommerce/batch19EcommerceEngines.ts';
import {
  calcArchitecturalTakeoff,
  calcParkingLayout,
  calcPolygonAreaPerimeter,
  calcRoofGeometry,
  calcStaircaseGeometry,
  checkAccessibleRouteCriteria,
  convertDrawingScale,
  parseAsciiDxf,
  serializeAsciiDxf,
  transformCadCoordinate,
} from '../src/suites/suite73-architecture-cad-bim/batch19CadBimEngines.ts';
import {
  calcLegalBillingSummary,
  calcLimitationDate,
  canArchiveLegalMatter,
  checkLegalConflicts,
  computeTrustLedger,
  formatAuthorityCitation,
  mergeLegalTemplate,
} from '../src/suites/suite74-legal-practice/batch19LegalEngines.ts';
import {
  calcGrnDiscrepancy,
  calcPharmacyMarginProfit,
  calcPharmacyReorderPoint,
  calcPharmacyStockMovementBalances,
  evaluateBatchExpiry,
  evaluateColdChainExcursion,
  reconcileControlledStock,
} from '../src/suites/suite75-pharmacy-ops/batch19PharmacyEngines.ts';

test('Batch 19 Registry & Routing: >= 2,086 total tools, >= 75 suites, 100 Batch 19 tools (#1801–#1900), suite-72..75 routing & hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 2086);
  assert.ok(SUITES.length >= 75);
  const b19 = getBatchTools('batch-19');
  assert.equal(b19.length, 100);
  assert.equal(TOOLS_BATCH_19.length, 100);

  const nums = new Set(b19.map((t) => Number(t.batchNumber)));
  for (let n = 1801; n <= 1900; n++) {
    assert.ok(nums.has(n), `Missing Batch 19 tool #${n}`);
  }

  for (let b = 1; b <= 19; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length, 'Duplicate tool IDs detected');

  for (const s of SUITES) {
    assert.ok(getToolsBySuite(s.id).length > 0, `Suite ${s.id} has no tools`);
  }

  for (const t of b19) {
    const num = Number(t.batchNumber);
    if (num <= 1825) assert.equal(t.suiteId, 'suite-72');
    else if (num <= 1850) assert.equal(t.suiteId, 'suite-73');
    else if (num <= 1875) assert.equal(t.suiteId, 'suite-74');
    else assert.equal(t.suiteId, 'suite-75');
  }

  // Verify search discovers representative tools across Suites 72-75
  assert.ok(searchTools({query: 'dimensional weight', favorites: []}).some((r) => r.id === 'b19-1807-package-dimensional-weight-calculator'));
  assert.ok(searchTools({query: 'dxf viewer', favorites: []}).some((r) => r.id === 'b19-1844-dxf-drawing-viewer-and-inspector'));
  assert.ok(searchTools({query: 'conflict check', favorites: []}).some((r) => r.id === 'b19-1853-legal-conflict-check-register'));
  assert.ok(searchTools({query: 'cold chain', favorites: []}).some((r) => r.id === 'b19-1893-pharmacy-cold-chain-temperature-log'));

  // Verify every componentKey, every dashboard shortcut resolves in registry, and zero banned patterns
  const suiteDirs: Record<string, string> = {
    'suite-72': 'src/suites/suite72-ecommerce',
    'suite-73': 'src/suites/suite73-architecture-cad-bim',
    'suite-74': 'src/suites/suite74-legal-practice',
    'suite-75': 'src/suites/suite75-pharmacy-ops',
  };
  const banned = ['eval(', 'new Function(', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert(', 'window.open('];
  let totalDashboardLinks = 0;

  const suiteCodeMap: Record<string, string> = {};
  for (const [sid, d] of Object.entries(suiteDirs)) {
    let combined = '';
    for (const file of fs.readdirSync(path.resolve(process.cwd(), d))) {
      const content = fs.readFileSync(path.resolve(process.cwd(), d, file), 'utf8');
      combined += '\n' + content;
      for (const b of banned) {
        assert.equal(content.includes(b), false, `Banned pattern "${b}" found in ${d}/${file}`);
      }
      const idMatches = content.match(/id:\s*'(b19-[a-z0-9-]+)'/g) || [];
      for (const m of idMatches) {
        totalDashboardLinks++;
        const id = m.replace(/id:\s*'/, '').replace(/'$/, '');
        assert.ok(getToolById(id), `Broken dashboard tool link ID "${id}" in ${d}/${file}`);
      }
    }
    suiteCodeMap[sid] = combined;
  }
  assert.equal(totalDashboardLinks, 96, `Expected 96 dashboard quick-launch links across Suites 72-75, got ${totalDashboardLinks}`);
  for (const t of b19) {
    assert.ok(suiteCodeMap[t.suiteId]?.includes(`'${t.componentKey}'`), `Missing componentKey ${t.componentKey} in ${t.suiteId}`);
  }
});

test('Suite 72 E-commerce Engines: SEO, Shipping, Refunds, Commissions, Profit, Bundles, Affiliates, Reorder, Tax & Analytics', () => {
  const seo = calcSeoSnippetMetrics({
    title: 'Insulated Water Bottle 750ml Stainless Steel',
    description: 'Double-wall insulated steel bottle designed to keep beverages cold or hot all day during outdoor trips and office commutes.',
    slug: 'Insulated Bottle 750ml!!',
    keywordsCsv: 'insulated, bottle, titanium',
  });
  assert.equal(seo.normalizedSlug, 'insulated-bottle-750ml');
  assert.equal(seo.titleStatus, 'Optimal');
  assert.equal(seo.descriptionStatus, 'Optimal');
  assert.equal(seo.keywordMatchesInTitle, 2);

  const dim = calcDimensionalWeight({lengthCm: 50, widthCm: 40, heightCm: 30, actualWeightKg: 4, divisor: 5000});
  assert.equal(dim.dimensionalWeightKg, 12);
  assert.equal(dim.chargeableWeightKg, 12);
  assert.equal(dim.billedBasis, 'Dimensional');

  const rate = calcShippingRateFromTiers({
    chargeableWeightKg: 12,
    zone: 'National',
    method: 'Standard',
    tiers: [{zone: 'National', method: 'Standard', maxKg: 20, baseFee: 10, perKgRate: 1.5}],
    handlingFee: 2,
  });
  assert.equal(rate.shippingCost, 30);

  const ref = calcRefundWorksheet({
    unitPrice: 50,
    orderedQty: 2,
    returnedQty: 1,
    orderDiscountTotal: 10,
    taxRatePercent: 10,
    refundableShipping: 0,
    restockingFeePercent: 10,
  });
  assert.equal(ref.grossReturnedAmount, 50);
  assert.equal(ref.proRatedDiscount, 5);
  assert.equal(ref.proRatedTax, 4.5);
  assert.equal(ref.restockingFee, 4.5);
  assert.equal(ref.netRefund, 45);

  const comm = calcMarketplaceCommission({grossSale: 100, marketplaceFeePercent: 15, paymentFeePercent: 3, fixedFee: 0.5});
  assert.equal(comm.totalFees, 18.5);
  assert.equal(comm.netProceeds, 81.5);

  const profit = calcOrderProfit({grossRevenue: 100, discountAmount: 10, cogs: 30, packagingCost: 2, shippingCost: 8, platformFees: 12, adCost: 8});
  assert.equal(profit.netRevenue, 90);
  assert.equal(profit.netProfit, 30);

  const bundle = calcBundleComparison({
    items: [{name: 'A', unitPrice: 30, qty: 1, unitCost: 10}, {name: 'B', unitPrice: 20, qty: 2, unitCost: 6}],
    bundlePrice: 56,
  });
  assert.equal(bundle.individualTotal, 70);
  assert.equal(bundle.customerSavings, 14);
  assert.equal(bundle.savingsPercent, 20);

  const aff = calcAffiliatePayout({
    salesAmount: 2500,
    conversions: 20,
    tiers: [{label: 'Base', minSales: 0, ratePercent: 5, bonusPerConversion: 1}, {label: 'Silver', minSales: 2000, ratePercent: 10, bonusPerConversion: 2}],
  });
  assert.equal(aff.matchedTier, 'Silver');
  assert.equal(aff.totalCommission, 290);

  const rop = calcInventoryReorderPlan({stockOnHand: 30, avgDailySales: 5, leadTimeDays: 6, safetyStock: 10, moq: 50});
  assert.equal(rop.reorderPoint, 40);
  assert.equal(rop.needsReorder, true);
  assert.equal(rop.suggestedOrderQty % 50, 0);

  assert.equal(calcDiscountCampaignStatus('2026-12-01', '2026-12-10', '2026-12-05'), 'Active');
  assert.equal(calcDiscountCampaignStatus('2026-12-10', '2026-12-20', '2026-12-05'), 'Scheduled');

  const tax = calcSalesTaxWorksheet([{category: 'Std', taxableValue: 200, taxRatePercent: 20}]);
  assert.equal(tax.totalEstimatedTax, 40);

  const perf = analyzeStorePerformance([
    {orderRef: '1', channel: 'Webstore', productName: 'Bottle', grossAmount: 100, refundAmount: 0, status: 'Delivered'},
    {orderRef: '2', channel: 'Webstore', productName: 'Mug', grossAmount: 50, refundAmount: 50, status: 'Returned'},
  ]);
  assert.equal(perf.orderCount, 2);
  assert.equal(perf.netRevenue, 100);
});

test('Suite 73 Architecture, CAD & BIM Engines: ASCII DXF lossless round-trip, Polygons, Scale, Stairs, Roof, Parking & Coords', () => {
  const sampleDxf = `  0\nSECTION\n  2\nHEADER\n  0\nENDSEC\n  0\nSECTION\n  2\nENTITIES\n  0\nLINE\n  8\nWALLS\n 10\n0\n 20\n0\n 11\n100\n 21\n0\n  0\nINSERT\n  8\nFURN\n  2\nDESK_BLOCK\n 10\n20\n 20\n20\n  0\nENDSEC\n  0\nEOF\n`;
  const parsed = parseAsciiDxf(sampleDxf);
  assert.equal(parsed.entities.length, 2);
  assert.equal(parsed.unsupportedCount, 1);
  assert.deepEqual(parsed.extents, {minX: 0, minY: 0, maxX: 100, maxY: 0});
  // Mutate supported LINE and ensure unsupported INSERT block survives export verbatim
  if (parsed.entities[0].type === 'LINE') parsed.entities[0].x2 = 150;
  const serialized = serializeAsciiDxf(parsed);
  assert.ok(serialized.includes('150'));
  assert.ok(serialized.includes('DESK_BLOCK'));

  const poly = calcPolygonAreaPerimeter([{x: 0, y: 0}, {x: 5, y: 0}, {x: 5, y: 4}, {x: 0, y: 4}]);
  assert.equal(poly.area, 20);
  assert.equal(poly.perimeter, 18);

  const sc = convertDrawingScale({realValueMm: 5000, scaleDenominator: 50});
  assert.equal(sc.paperMm, 100);

  const stair = calcStaircaseGeometry({floorHeightMm: 3060, riserCount: 17, treadDepthMm: 260, stairWidthMm: 1000, landingDepthMm: 1000});
  assert.equal(stair.riserHeightMm, 180);
  assert.equal(stair.blondel2RPlusT, 620);

  const roof = calcRoofGeometry({roofType: 'Gable', spanMeters: 8, lengthMeters: 10, pitchDegrees: 0, overhangMeters: 0});
  assert.equal(roof.planAreaM2, 80);

  const park = calcParkingLayout({siteWidthM: 16, siteLengthM: 25, stallWidthM: 2.5, stallDepthM: 5, aisleWidthM: 6});
  assert.equal(park.baysCount, 2);
  assert.equal(park.stallsPerRow, 10);
  assert.equal(park.totalStalls, 20);

  const acc = checkAccessibleRouteCriteria({
    corridorClearWidthMm: 1200,
    minCorridorWidthMm: 1200,
    doorClearWidthMm: 800,
    minDoorWidthMm: 850,
    rampSlopePercent: 8,
    maxRampSlopePercent: 8.33,
    turningCircleMm: 1500,
    minTurningCircleMm: 1500,
  });
  assert.equal(acc[0].pass, true);
  assert.equal(acc[1].pass, false);

  const takeoff = calcArchitecturalTakeoff({wallLengthM: 20, wallHeightM: 3, openingsAreaM2: 6, floorAreaM2: 24, roomPerimeterM: 20, doorOpeningWidthsM: 2, wastagePercent: 10});
  assert.equal(takeoff.netWallM2, 54);
  assert.equal(takeoff.skirtingLengthM, 18);

  const ucs = transformCadCoordinate({x: 3, y: 4, originOffsetX: 10, originOffsetY: 20, rotationDeg: 90, scaleFactor: 1});
  assert.equal(ucs.polarRadius, 5);
  assert.equal(ucs.worldX, 6);
  assert.equal(ucs.worldY, 23);
});

test('Suite 74 Legal Practice Engines: Conflict Match, Limitation Intervals, Template Merge, Trust Negative Guard & Closure Gate', () => {
  const conflicts = checkLegalConflicts('Apex Logistics Ltd', [
    {id: '1', source: 'Matters', matterRef: 'MAT-01', partyName: 'Apex Logistics PLC', role: 'Opposing Party'},
    {id: '2', source: 'Matters', matterRef: 'MAT-02', partyName: 'Harbour Bakery', role: 'Client'},
  ]);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].reviewLabel, 'Potential Match — Requires Professional Lawyer Review');

  const lim = calcLimitationDate({triggerDateYmd: '2026-01-15', years: 3, months: 0, days: 0});
  assert.equal(lim.candidateDeadlineYmd, '2029-01-15');

  const doc = mergeLegalTemplate('Dear {{client_name}}, Matter {{matter_ref}} due {{due_date}}.', {client_name: 'Acme', matter_ref: 'M-1'});
  assert.equal(doc.mergedText, 'Dear Acme, Matter M-1 due {{due_date}}.');
  assert.deepEqual(doc.unfilledPlaceholders, ['due_date']);

  assert.ok(formatAuthorityCitation({style: 'OSCOLA-like', authorityType: 'Case', title: 'Donoghue v Stevenson', year: '1932', citationRef: 'AC 562'}).includes('1932'));

  const bill = calcLegalBillingSummary({timeEntries: [{hours: 2, hourlyRate: 300}], fixedFees: 100, billableExpenses: 50, taxPercent: 20});
  assert.equal(bill.subtotal, 750);
  assert.equal(bill.grandTotal, 900);

  const okTrust = computeTrustLedger([
    {id: '1', date: '2026-01-01', matterRef: 'M1', txType: 'Deposit', amount: 1000},
    {id: '2', date: '2026-01-02', matterRef: 'M1', txType: 'Withdrawal', amount: 400},
  ]);
  assert.equal(okTrust.closingBalance, 600);
  assert.equal(okTrust.hasNegativeViolation, false);

  const badTrust = computeTrustLedger([
    {id: '1', date: '2026-01-01', matterRef: 'M1', txType: 'Deposit', amount: 200},
    {id: '2', date: '2026-01-02', matterRef: 'M1', txType: 'Withdrawal', amount: 500},
  ]);
  assert.equal(badTrust.hasNegativeViolation, true);

  assert.equal(canArchiveLegalMatter({allFilesIndexed: true, trustBalanceCleared: true, finalFeeNoteIssued: true, openTasksCount: 2}).allowed, false);
  assert.equal(canArchiveLegalMatter({allFilesIndexed: true, trustBalanceCleared: true, finalFeeNoteIssued: true, openTasksCount: 0}).allowed, true);
});

test('Suite 75 Pharmacy Operations Engines: FEFO Expiry, Reorder/MOQ, GRN Discrepancy, Margin/Profit, Cold Chain & Controlled Stock', () => {
  const exp = evaluateBatchExpiry(
    [
      {id: '1', productName: 'Drug A', batchNo: 'B1', expiryDate: '2026-11-30', availableQty: 5},
      {id: '2', productName: 'Drug B', batchNo: 'B2', expiryDate: '2026-12-20', availableQty: 10},
      {id: '3', productName: 'Drug C', batchNo: 'B3', expiryDate: '2027-06-01', availableQty: 20},
    ],
    30,
    '2026-12-05'
  );
  assert.equal(exp[0].status, 'Expired');
  assert.equal(exp[1].status, 'Expiring Soon');
  assert.equal(exp[2].status, 'OK');

  const rop = calcPharmacyReorderPoint({stockOnHand: 20, avgDailyUsage: 4, leadTimeDays: 5, safetyStock: 10, moq: 25});
  assert.equal(rop.reorderPoint, 30);
  assert.equal(rop.needsReorder, true);
  assert.equal(rop.suggestedOrderQty % 25, 0);

  assert.equal(calcGrnDiscrepancy(100, 96).status, 'Short Delivery');
  assert.equal(calcGrnDiscrepancy(100, 96).variance, -4);

  const margin = calcPharmacyMarginProfit({purchaseCost: 5, sellingPrice: 10, discountPercent: 0, overheadPerUnit: 1, unitsSold: 50});
  assert.equal(margin.unitProfit, 4);
  assert.equal(margin.grossMarginPercent, 40);
  assert.equal(margin.totalProfit, 200);

  assert.equal(evaluateColdChainExcursion(5.0, 2, 8), 'In Range');
  assert.equal(evaluateColdChainExcursion(9.4, 2, 8), 'Excursion High');
  assert.equal(evaluateColdChainExcursion(1.2, 2, 8), 'Excursion Low');

  const ctrl = reconcileControlledStock({openingBalance: 50, receivedQty: 20, dispensedQty: 15, damagedOrDestroyedQty: 2, physicalCountQty: 53});
  assert.equal(ctrl.expectedClosingBalance, 53);
  assert.equal(ctrl.reconciled, true);

  const stock = calcPharmacyStockMovementBalances([
    {sku: 'P1', movementType: 'Purchase', qty: 100},
    {sku: 'P1', movementType: 'Sale', qty: 24},
    {sku: 'P1', movementType: 'Damaged', qty: 2},
  ]);
  assert.equal(stock.P1, 74);
});
