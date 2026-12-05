import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_15} from '../src/registry/toolsBatch15.ts';
import {ALL_TOOLS, getBatchTools, getToolById, getToolsBySuite} from '../src/registry/toolsRegistry.ts';
import {
  analyzeCoverageGaps,
  annualisePremium,
  buildRiskMatrixGrid,
  calcDeductibleOutOfPocket,
  calcInsuranceSettlement,
  calcRtoRpoCompliance,
  scoreRisk,
} from '../src/suites/suite27-business/batch15InsuranceEngines.ts';
import {
  calcBankReconciliationSummary,
  calcCreditUtilisation,
  calcFixedDepositMaturity,
  calcRecurringDepositValue,
  convertAmountToWords,
  matchCategoryByRules,
  parseBankStatementCsv,
  reconcileLoanStatement,
  reconcileStatements,
  simulateCreditCardPayoff,
} from '../src/suites/suite11-finance/batch15BankingEngines.ts';
import {
  calcBundlePricing,
  calcRetailConversionAndBasket,
  calcRetailRefund,
  calcRetailSkuMargin,
  calcStocktakeVariance,
  detectCampaignOverlaps,
  evaluateRetailCartWithPromos,
  generateVariantMatrix,
  reconcileCashDrawer,
} from '../src/suites/suite27-business/batch15RetailEngines.ts';
import {
  calcDishPlateCost,
  calcFoodCostPercentage,
  calcHotelMetrics,
  calcKitchenPrepNeeds,
  calcServiceChargePool,
  calcTableTurnoverAndRevPash,
  classifyMenuEngineering,
  detectReservationConflicts,
  detectRoomBookingConflicts,
  scaleCommercialRecipe,
  sortFefoFoodStock,
  splitRestaurantCheckBySeat,
} from '../src/suites/suite27-business/batch15HospitalityEngines.ts';

test('Batch 15 Registry & Routing: 1,686 total tools, 100 new Batch 15 tools (#1401–#1500), explicit suite routes & security hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 1686);
  const b15 = getBatchTools('batch-15');
  assert.equal(b15.length, 100);
  assert.equal(TOOLS_BATCH_15.length, 100);

  const nums = new Set(b15.map((t) => Number(t.batchNumber)));
  for (let n = 1401; n <= 1500; n++) {
    assert.ok(nums.has(n), `Missing Batch 15 tool #${n}`);
  }

  for (let b = 1; b <= 15; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length, 'Duplicate tool IDs found in ALL_TOOLS');

  // Verify all 59+ suites exist and have assigned tools
  assert.ok(SUITES.length >= 59, 'Expected at least 59 registered tool suites');
  for (const s of SUITES) {
    assert.ok(getToolsBySuite(s.id).length > 0, `Suite ${s.id} (${s.name}) should have tools`);
  }

  // Verify suite assignments for Batch 15 (#1401–#1500 -> suite-56..suite-59)
  for (const t of b15) {
    const num = Number(t.batchNumber);
    if (num >= 1401 && num <= 1425) {
      assert.equal(t.suiteId, 'suite-56', `${t.id} should belong to suite-56`);
    } else if (num >= 1426 && num <= 1450) {
      assert.equal(t.suiteId, 'suite-57', `${t.id} should belong to suite-57`);
    } else if (num >= 1451 && num <= 1475) {
      assert.equal(t.suiteId, 'suite-58', `${t.id} should belong to suite-58`);
    } else {
      assert.equal(t.suiteId, 'suite-59', `${t.id} should belong to suite-59`);
    }
  }

  // Verify every componentKey is routed cleanly in its dedicated suite wrapper and batch module
  const readDirCode = (dir: string) =>
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'))
      .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
      .join('\n');

  const suite56Dir = path.resolve(process.cwd(), 'src/suites/suite56-insurance-risk');
  const suite57Dir = path.resolve(process.cwd(), 'src/suites/suite57-banking-admin');
  const suite58Dir = path.resolve(process.cwd(), 'src/suites/suite58-retail-pos');
  const suite59Dir = path.resolve(process.cwd(), 'src/suites/suite59-hospitality-restaurant');
  const suite11Dir = path.resolve(process.cwd(), 'src/suites/suite11-finance');
  const suite27Dir = path.resolve(process.cwd(), 'src/suites/suite27-business');

  const suiteWrapperCode: Record<string, string> = {
    'suite-56': readDirCode(suite56Dir),
    'suite-57': readDirCode(suite57Dir),
    'suite-58': readDirCode(suite58Dir),
    'suite-59': readDirCode(suite59Dir),
  };
  const s11Code = readDirCode(suite11Dir);
  const s27Code = readDirCode(suite27Dir);

  for (const t of b15) {
    assert.ok(
      suiteWrapperCode[t.suiteId].includes(`'${t.componentKey}'`),
      `Missing key '${t.componentKey}' in wrapper for ${t.suiteId}`
    );
    const implCode = t.suiteId === 'suite-57' ? s11Code : s27Code;
    assert.ok(implCode.includes(`'${t.componentKey}'`), `Missing route branch for ${t.id} (${t.componentKey})`);
  }

  // Verify index.tsx delegation wiring in Suites 56–59
  assert.ok(
    suiteWrapperCode['suite-56'].includes('renderBatch15InsurancePartA') &&
      suiteWrapperCode['suite-56'].includes('renderBatch15InsurancePartB')
  );
  assert.ok(
    suiteWrapperCode['suite-57'].includes('renderBatch15BankingPartA') &&
      suiteWrapperCode['suite-57'].includes('renderBatch15BankingPartB')
  );
  assert.ok(
    suiteWrapperCode['suite-58'].includes('renderBatch15RetailPartA') &&
      suiteWrapperCode['suite-58'].includes('renderBatch15RetailPartB')
  );
  assert.ok(
    suiteWrapperCode['suite-59'].includes('renderBatch15HospitalityPartA') &&
      suiteWrapperCode['suite-59'].includes('renderBatch15HospitalityPartB')
  );

  // Verify ToolRouter wires all 59 suites
  const routerCode = fs.readFileSync(path.resolve(process.cwd(), 'src/suites/ToolRouter.tsx'), 'utf8');
  for (const s of SUITES) {
    assert.ok(routerCode.includes(`'${s.id}'`), `ToolRouter missing route for ${s.id}`);
  }

  // Search discovers tools across Suites 56–59
  assert.ok(searchTools({query: 'policy register'}).some((t) => t.id === 'b15-1401-policy-register'));
  assert.ok(searchTools({query: 'cheque amount in words'}).some((t) => t.id === 'b15-1437-cheque-amount-in-words-converter'));
  assert.ok(searchTools({query: 'cash drawer reconciliation'}).some((t) => t.id === 'b15-1466-cash-drawer-reconciliation-tool'));
  assert.ok(searchTools({query: 'table bill splitter'}).some((t) => t.id === 'b15-1497-restaurant-table-bill-splitter'));
  assert.ok(getToolById('b15-1500-hospitality-operations-dashboard'));

  // Security & hygiene audit across all Batch 15 files
  const batch15Files = [
    'src/registry/toolsBatch15.ts',
    'src/utils/batch15Shared.tsx',
    'src/suites/suite27-business/batch15InsuranceEngines.ts',
    'src/suites/suite27-business/batch15InsurancePartA.tsx',
    'src/suites/suite27-business/batch15InsurancePartB.tsx',
    'src/suites/suite11-finance/batch15BankingEngines.ts',
    'src/suites/suite11-finance/batch15BankingPartA.tsx',
    'src/suites/suite11-finance/batch15BankingPartB.tsx',
    'src/suites/suite27-business/batch15RetailEngines.ts',
    'src/suites/suite27-business/batch15RetailPartA.tsx',
    'src/suites/suite27-business/batch15RetailPartB.tsx',
    'src/suites/suite27-business/batch15HospitalityEngines.ts',
    'src/suites/suite27-business/batch15HospitalityPartA.tsx',
    'src/suites/suite27-business/batch15HospitalityPartB.tsx',
  ];
  const banned = ['eval(', 'new Function', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert(', 'window.open('];
  for (const rel of batch15Files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    for (const pat of banned) {
      assert.equal(content.includes(pat), false, `Banned pattern "${pat}" found in ${rel}`);
    }
  }
});

test('Suite 56 Insurance & Risk Management Engines (#1401–#1425)', () => {
  const ded = calcDeductibleOutOfPocket({
    claimAmount: 10000,
    policyLimit: 50000,
    deductibleType: 'flat',
    deductibleValue: 1000,
    compulsoryExcess: 500,
    coPayPct: 20,
  });
  assert.ok(ded.ok);
  assert.equal(ded.afterDeductible, 8500);
  assert.equal(ded.coPayApplied, 1700);
  assert.equal(ded.insurerPayable, 6800);
  assert.equal(ded.userOutOfPocket, 3200);

  const settle = calcInsuranceSettlement({
    assessedLoss: 20000,
    depreciationPct: 10,
    subLimit: 15000,
    deductibleAndExcess: 1000,
    priorInterimPaid: 4000,
  });
  assert.ok(settle.ok);
  assert.equal(settle.depreciatedValue, 18000);
  assert.equal(settle.afterSubLimit, 15000);
  assert.equal(settle.afterDeductible, 14000);
  assert.equal(settle.netPayableBalance, 10000);

  const gaps = analyzeCoverageGaps(
    [
      {id: 'a1', name: 'Forklift', category: 'Equipment', valuation: 30000, linkedPolicyId: 'p1'},
      {id: 'a2', name: 'Server Rack', category: 'Equipment', valuation: 15000},
    ],
    [{id: 'p1', policyName: 'Equip Cover', category: 'Equipment', coverageLimit: 25000, endDate: '2027-01-01', status: 'Active'}],
    '2026-12-01'
  );
  assert.equal(gaps[0].severity, 'Warning');
  assert.equal(gaps[0].gapAmount, 5000);
  assert.equal(gaps[1].severity, 'Critical');

  assert.equal(scoreRisk(4, 4, 5).tier, 'Critical');
  assert.equal(buildRiskMatrixGrid([{id: 'r1', title: 'Fire', likelihood: 4, impact: 5}], 5).length, 25);
  assert.equal(annualisePremium(250, 'Monthly'), 3000);
  assert.equal(calcRtoRpoCompliance(120, 180).compliant, false);
});

test('Suite 57 Banking & Financial Administration Engines (#1426–#1450)', () => {
  const csv = 'Date,Description,Debit,Credit,Ref\n2026-11-01,AWS Cloud,120.50,,INV9\n2026-11-02,Client Deposit,,2500.00,DEP1';
  const parsed = parseBankStatementCsv(csv, {dateCol: 0, descCol: 1, debitCol: 2, creditCol: 3, refCol: 4, hasHeader: true});
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].type, 'Debit');
  assert.equal(parsed.rows[1].type, 'Credit');

  const recon = reconcileStatements(
    [{id: 's1', date: '2026-11-01', type: 'Debit', amount: 120.5, description: 'AWS'}],
    [{id: 'l1', date: '2026-11-02', type: 'Debit', amount: 120.5, description: 'Cloud Bill'}],
    3
  );
  assert.equal(recon.pairs[0].status, 'Matched');
  assert.equal(recon.unmatchedLedgerIds.length, 0);

  assert.equal(matchCategoryByRules('Monthly AWS Hosting', 'Debit', [{id: '1', keyword: 'aws', txType: 'Debit', category: 'Cloud'}]), 'Cloud');

  const wIntl = convertAmountToWords({amountStr: '1250045.75', majorUnit: 'Dollars', minorUnit: 'Cents', numberingSystem: 'International'});
  assert.ok(wIntl.ok && wIntl.words.includes('Million') && wIntl.words.includes('Seventy-Five Cents'));

  const wInd = convertAmountToWords({amountStr: '1250000', majorUnit: 'Rupees', minorUnit: 'Paise', numberingSystem: 'Indian'});
  assert.ok(wInd.ok && wInd.words.includes('Twelve Lakh Fifty Thousand'));

  const fd = calcFixedDepositMaturity(10000, 6, 365, 4);
  assert.ok(fd.maturityValue > 10610 && fd.interestEarned > 610);
  const rd = calcRecurringDepositValue(500, 6, 12);
  assert.equal(rd.totalDeposited, 6000);
  assert.ok(rd.maturityValue > 6190);

  const loanRecon = reconcileLoanStatement(10000, 12, 12, [{month: 1, totalPaid: 888.49, interestCharged: 100}]);
  assert.ok(Math.abs(loanRecon.rows[0].variance) < 0.05);

  const util = calcCreditUtilisation([{id: 'c1', name: 'Visa', balance: 1500, limit: 5000, aprPct: 21, minDue: 50}]);
  assert.equal(util.aggregatePct, 30);
  const payoff = simulateCreditCardPayoff([{id: 'c1', name: 'Visa', balance: 1500, limit: 5000, aprPct: 21, minDue: 50}], 250, 'avalanche');
  assert.ok(payoff.months > 0 && payoff.months < 12);

  const bankRec = calcBankReconciliationSummary({
    bookBalance: 5000,
    bankStatementBalance: 5200,
    depositsInTransit: 300,
    outstandingCheques: 550,
    unrecordedBankCredits: 0,
    unrecordedBankFees: 50,
  });
  assert.equal(bankRec.isBalanced, true);
});

test('Suite 58 Retail & Point-of-Sale Engines (#1451–#1475)', () => {
  const variants = generateVariantMatrix('TEE', 8, 24, [
    {name: 'Size', values: ['S', 'M']},
    {name: 'Color', values: ['Black', 'White', 'Navy']},
  ]);
  assert.equal(variants.length, 6);

  const cartRes = evaluateRetailCartWithPromos(
    [{id: '1', sku: 'S1', name: 'Socks', category: 'Apparel', qty: 3, unitPrice: 10}],
    [{id: 'r1', name: 'Buy 2 Get 1 Free', kind: 'BXGY', targetCategory: 'Apparel', buyQty: 2, getQty: 1, active: true}],
    10
  );
  assert.equal(cartRes.grossSubtotal, 30);
  assert.equal(cartRes.promoDiscounts, 10);
  assert.equal(cartRes.taxAmount, 2);
  assert.equal(cartRes.grandTotal, 22);

  const ref = calcRetailRefund({returnedSubtotal: 100, orderDiscountPct: 10, taxRatePct: 10, restockingFeePct: 10});
  assert.equal(ref.netItemCredit, 90);
  assert.equal(ref.taxRefunded, 9);
  assert.equal(ref.restockingFeeDeducted, 9);
  assert.equal(ref.netRefundPayable, 90);

  const ov = detectCampaignOverlaps([
    {id: '1', name: 'Spring Sale', startDate: '2026-04-01', endDate: '2026-04-15', category: 'Footwear'},
    {id: '2', name: 'Storewide', startDate: '2026-04-10', endDate: '2026-04-20', category: 'All'},
  ]);
  assert.equal(ov.length, 1);

  const bundle = calcBundlePricing([{name: 'A', standalonePrice: 30, costPrice: 12, qty: 1}, {name: 'B', standalonePrice: 20, costPrice: 8, qty: 1}], 40);
  assert.equal(bundle.customerSavings, 10);
  assert.equal(bundle.bundleProfit, 20);
  assert.equal(bundle.grossMarginPct, 50);

  const skuMargin = calcRetailSkuMargin({costExTax: 50, retailPrice: 110, taxRatePct: 10, priceIncludesTax: true, markdownPct: 0});
  assert.equal(skuMargin.netSellingExTax, 100);
  assert.equal(skuMargin.grossMarginPct, 50);

  const drawer = reconcileCashDrawer([{value: 100, count: 4}, {value: 20, count: 2}], 200, 260, 20, 0);
  assert.equal(drawer.countedCash, 440);
  assert.equal(drawer.expectedCash, 440);
  assert.equal(drawer.status, 'Balanced');

  const kpi = calcRetailConversionAndBasket({revenue: 2400, transactions: 40, unitsSold: 100, footfall: 200});
  assert.equal(kpi.conversionPct, 20);
  assert.equal(kpi.atv, 60);
  assert.equal(kpi.upt, 2.5);

  const st = calcStocktakeVariance([{sku: 'X', name: 'Cap', unitCost: 10, expectedQty: 50, countedQty: 47}]);
  assert.equal(st.rows[0].unitVariance, -3);
  assert.equal(st.totalValueVariance, -30);
});

test('Suite 59 Hospitality & Restaurant Engines (#1476–#1500)', () => {
  const plate = calcDishPlateCost([{name: 'Steak', qty: 0.25, unitCost: 20, yieldPct: 80}], 0.75, 28);
  // 0.25 / 0.8 = 0.3125 * 20 = 6.25 + 0.75 garnish = 7.00 -> / 0.28 = 25.00
  assert.equal(plate.totalPlateCost, 7);
  assert.equal(plate.suggestedMenuPrice, 25);

  const eng = classifyMenuEngineering([
    {id: '1', name: 'Star Burger', unitsSold: 100, sellingPrice: 20, plateCost: 5},
    {id: '2', name: 'Dog Salad', unitsSold: 10, sellingPrice: 10, plateCost: 7},
  ]);
  assert.equal(eng.items.find((x) => x.id === '1')?.category, 'Star');
  assert.equal(eng.items.find((x) => x.id === '2')?.category, 'Dog');

  const scaled = scaleCommercialRecipe([{name: 'Tomato', qty: 500, unit: 'g', unitCost: 0.01, potent: true}], 10, 40, 80);
  // multiplier 4 / 0.8 = 5x -> 2500g = 2.5 kg, potentAlert true
  assert.equal(scaled.lines[0].displayQty, '2.5 kg');
  assert.equal(scaled.lines[0].potentAlert, true);

  const prep = calcKitchenPrepNeeds([{id: '1', station: 'Grill', item: 'Steaks', parLevel: 30, onHand: 12, unit: 'pcs'}]);
  assert.equal(prep.byStation.Grill[0].prepNeeded, 18);

  const resoConf = detectReservationConflicts(
    [
      {id: 'r1', guestName: 'Alice', date: '2026-12-10', timeStart: '19:00', durationMin: 90, partySize: 4, tableId: 't1', status: 'Confirmed'},
      {id: 'r2', guestName: 'Bob', date: '2026-12-10', timeStart: '19:45', durationMin: 60, partySize: 6, tableId: 't1', status: 'Confirmed'},
    ],
    [{id: 't1', name: 'T-01', seats: 4}]
  );
  assert.equal(resoConf.some((c) => c.type === 'over_capacity'), true);
  assert.equal(resoConf.some((c) => c.type === 'time_overlap'), true);

  const fefo = sortFefoFoodStock(
    [
      {id: 'b1', itemName: 'Milk Pack A', qty: 2, unit: 'L', storage: 'Chiller', baseExpiryDate: '2026-12-20', openedDate: '2026-12-01', openedShelfLifeDays: 3},
      {id: 'b2', itemName: 'Milk Pack B', qty: 4, unit: 'L', storage: 'Chiller', baseExpiryDate: '2026-12-10'},
    ],
    '2026-12-03'
  );
  assert.equal(fefo[0].id, 'b1');
  assert.equal(fefo[0].effectiveExpiry, '2026-12-04');
  assert.equal(fefo[0].fefoStatus, 'Use First');

  const fc = calcFoodCostPercentage(2000, 3000, 2000, 10000, 28);
  assert.equal(fc.cogs, 3000);
  assert.equal(fc.foodCostPct, 30);

  const pool = calcServiceChargePool(1000, 10, 0, [
    {staffName: 'A', role: 'Server', points: 1},
    {staffName: 'B', role: 'Server', points: 1},
    {staffName: 'C', role: 'Runner', points: 1},
  ]);
  const sumPayouts = pool.payouts.reduce((s, p) => s + Math.round(p.payout * 100), 0);
  assert.equal(sumPayouts, 10000); // exact 100.00 split (33.34 + 33.33 + 33.33)

  const split = splitRestaurantCheckBySeat(
    ['Seat 1', 'Seat 2', 'Seat 3'],
    [{id: '1', name: 'Shared Platter', price: 10, qty: 1, assignedSeats: ['Seat 1', 'Seat 2', 'Seat 3']}],
    10,
    10
  );
  const sumSeatsCents = split.seats.reduce((s, x) => s + Math.round(x.total * 100), 0);
  assert.equal(sumSeatsCents, Math.round(split.checkGrandTotal * 100));

  const rev = calcTableTurnoverAndRevPash([{covers: 40, durationMin: 60, revenue: 1200}], 40, 3);
  assert.equal(rev.revPash, 10);

  const hotelConf = detectRoomBookingConflicts([
    {id: 's1', roomNo: '101', guestName: 'G1', checkIn: '2026-12-05', checkOut: '2026-12-08', status: 'Booked'},
    {id: 's2', roomNo: '101', guestName: 'G2', checkIn: '2026-12-07', checkOut: '2026-12-09', status: 'Booked'},
  ]);
  assert.equal(hotelConf.length, 1);
  const hMet = calcHotelMetrics(10, 20, 3000, 4);
  assert.equal(hMet.occupancyPct, 50);
  assert.equal(hMet.adr, 150);
  assert.equal(hMet.revPar, 75);
});
