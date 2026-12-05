import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {TOOLS_BATCH_10} from '../src/registry/toolsBatch10.ts';
import {ALL_TOOLS, getBatchTools} from '../src/registry/toolsRegistry.ts';
import {
  buildPageNumberingPlan,
  calculateBleedAndTrim,
  calculateEffectivePpi,
  calculateLabelSheetLayout,
  calculatePosterSpecs,
  calculatePrintMargins,
  calculatePrintPaperUsage,
  calculatePrintProductionCost,
  compareDocumentRevisions,
  convertRgbToNaiveCmyk,
  estimateLineLength,
  exportLabelSheetPdf,
  exportPageLayoutPdf,
  generateColourHarmony,
  generateDocumentGridSpec,
  generateSlideGridSpec,
  generateTypographyScale,
  parseDocumentContentInventory,
  planBookletImposition,
} from '../src/suites/suite04-pdf/batch10DesignEngines.ts';
import {
  analyzePrintConditions,
  checkToolRegistryHealth,
  countPrimesBounded,
  exportCapabilityReportPdf,
  inspectIndexedDbOrigin,
  inspectMediaCapabilities,
  inspectServiceWorkerStatus,
  inspectStorageSnapshot,
  measureOriginLocalStorage,
  queryBrowserPermissions,
  runOfflineReadinessChecks,
  runWebCryptoSelfTest,
} from '../src/suites/suite13-device/batch10DeviceEngines.ts';
import {
  analyzeGroupings,
  analyzeMissingData,
  analyzePercentiles,
  analyzeTimeSeriesTrend,
  buildCrossTabulation,
  buildFrequencyDistribution,
  buildPivotTable,
  computeCorrelation,
  computeDataQualityScorecard,
  computeMovingAverages,
  detectOutliers,
  fitLinearRegression,
  formatResearchCitation,
  generateSyntheticDataset,
  normaliseNumericColumn,
  parseDatasetText,
  sampleDataset,
  scoreQuestionnaire,
  validateDatasetRules,
} from '../src/suites/suite15-files/batch10ResearchEngines.ts';
import {generateStructuredPdf} from '../src/suites/suite27-business/batch09BizEngines.ts';
import {
  calculateContractRenewalReminder,
  calculateUserRuleDeadline,
  checkContactVerificationStatus,
  compareAgreementDrafts,
  sortChronologicalEvents,
  summarizeLegalFees,
} from '../src/suites/suite27-business/batch10LegalEngines.ts';

test('Batch 10 Registry & Routing: >= 1,190 total tools, 100 Batch 10 tools (#901..#1000), explicit suite routes & security hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 1190);
  const b10 = getBatchTools('batch-10');
  assert.equal(b10.length, 100);
  assert.equal(TOOLS_BATCH_10.length, 100);
  assert.equal(b10[0].batchNumber, '901');
  assert.equal(b10[b10.length - 1].batchNumber, '1000');

  const nums = new Set(b10.map((t) => Number(t.batchNumber)));
  for (let n = 901; n <= 1000; n++) {
    assert.ok(nums.has(n), `Missing Batch 10 tool #${n}`);
  }

  // Verify Batches 01-09 remain preserved
  for (let b = 1; b <= 9; b++) {
    const id = `batch-0${b}`;
    assert.ok(getBatchTools(id).length > 0, `Existing batch ${id} missing`);
  }

  const health = checkToolRegistryHealth();
  assert.equal(health.statusOk, true);
  assert.equal(health.duplicateIds.length, 0);
  assert.ok(health.totalTools >= 1190);

  // Verify explicit componentKey routing per suite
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

  for (const t of b10) {
    const code = readSuite(t.suiteId);
    assert.ok(
      code.includes(`'${t.componentKey}'`),
      `Tool ${t.id} (${t.componentKey}) missing explicit branch in ${t.suiteId}`
    );
  }

  // Verify search discovers Batch 10 tools across all 4 domains
  assert.ok(searchTools({query: 'survey builder'}).some((t) => t.id === 'b10-901-survey-builder'));
  assert.ok(searchTools({query: 'booklet imposition'}).some((t) => t.id === 'b10-928-booklet-imposition-planner'));
  assert.ok(searchTools({query: 'chain-of-custody'}).some((t) => t.id === 'b10-955-evidence-chain-of-custody-log'));
  assert.ok(searchTools({query: 'system health dashboard'}).some((t) => t.id === 'b10-1000-everything-system-health-dashboard'));

  // Scan all Batch 10 source files for banned patterns
  const batch10Files = [
    'src/registry/toolsBatch10.ts',
    'src/suites/suite15-files/batch10ResearchEngines.ts',
    'src/suites/suite15-files/batch10ResearchPartA.tsx',
    'src/suites/suite15-files/batch10ResearchPartB.tsx',
    'src/suites/suite04-pdf/batch10DesignEngines.ts',
    'src/suites/suite04-pdf/batch10DesignPartA.tsx',
    'src/suites/suite04-pdf/batch10DesignPartB.tsx',
    'src/suites/suite27-business/batch10LegalEngines.ts',
    'src/suites/suite27-business/batch10LegalPartA.tsx',
    'src/suites/suite27-business/batch10LegalPartB.tsx',
    'src/suites/suite13-device/batch10PerfWorker.ts',
    'src/suites/suite13-device/batch10DeviceEngines.ts',
    'src/suites/suite13-device/batch10DevicePartA.tsx',
    'src/suites/suite13-device/batch10DevicePartB.tsx',
  ];
  const banned = ['eval(', 'new Function', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert(', 'window.open('];
  for (const rel of batch10Files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    for (const pat of banned) {
      assert.equal(content.includes(pat), false, `Banned pattern "${pat}" found in ${rel}`);
    }
  }
});

test('Suite 36 Research Engines (#901–#925): scoring, CSV/JSON parse, pivot, grouping, sampling, synthetic, normalisation, stats, validation & citations', () => {
  // #904 Survey scoring with weights & reverse scoring
  const scored = scoreQuestionnaire(
    [
      {id: 'q1', question: 'Satisfaction', section: 'A', weight: 2, reverseScored: false, scaleMin: 1, scaleMax: 5},
      {id: 'q2', question: 'Frustration', section: 'A', weight: 1, reverseScored: true, scaleMin: 1, scaleMax: 5},
    ],
    {q1: 4, q2: 2},
    [{id: 'b1', label: 'High', minScore: 10, maxScore: 15}]
  );
  assert.equal(scored.ok, true);
  assert.equal(scored.overallScore, 4 * 2 + (1 + 5 - 2) * 1); // 8 + 4 = 12
  assert.equal(scored.matchedBand, 'High');

  // #905–#920 Dataset parsing (CSV & JSON), Pivot, Grouping
  const ds = parseDatasetText('region,product,sales\nNorth,A,10\nNorth,B,20\nSouth,A,30\n,B,40');
  assert.equal(ds.headers.length, 3);
  assert.equal(ds.rows.length, 4);

  const jsonDs = parseDatasetText('[{"a":1,"b":"x"},{"a":2,"b":"y"}]');
  assert.deepEqual(jsonDs.headers, ['a', 'b']);
  assert.equal(jsonDs.rows.length, 2);

  const pivSum = buildPivotTable(ds.headers, ds.rows, {rowField: 'region', colField: 'product', valField: 'sales', agg: 'sum'});
  assert.equal(pivSum.grandTotal, 100);
  assert.equal(pivSum.cells['North']['A'], 10);
  assert.equal(pivSum.cells['(Missing)']['B'], 40);

  const pivAvg = buildPivotTable(ds.headers, ds.rows, {rowField: 'region', colField: 'product', valField: 'sales', agg: 'avg'});
  assert.equal(pivAvg.grandTotal, 25);

  const grouped = analyzeGroupings(ds.headers, ds.rows, ['region'], 'sales');
  assert.ok(grouped.some((g) => g.missingCategoryUsed && g.sum === 40));

  // #907 Sampling reproducibility & stratification
  const s1 = sampleDataset(ds.headers, ds.rows, {method: 'simple', sampleSize: 2, seed: 777});
  const s2 = sampleDataset(ds.headers, ds.rows, {method: 'simple', sampleSize: 2, seed: 777});
  assert.deepEqual(s1.sampledIndices, s2.sampledIndices);

  const strat = sampleDataset(
    ['group', 'val'],
    [['X', '1'], ['X', '2'], ['X', '3'], ['X', '4'], ['Y', '5'], ['Y', '6']],
    {method: 'stratified', sampleSize: 3, seed: 42, strataColumn: 'group'}
  );
  assert.equal(strat.sampledRows.length, 3);
  assert.equal(strat.sampledRows.filter((r) => r[0] === 'X').length, 2);
  assert.equal(strat.sampledRows.filter((r) => r[0] === 'Y').length, 1);

  // #908 Synthetic generator
  const syn = generateSyntheticDataset(
    [
      {id: '1', name: 'id', kind: 'uid', missingRatePct: 0},
      {id: '2', name: 'score', kind: 'numeric', min: 10, max: 20, decimals: 1, missingRatePct: 0},
    ],
    10,
    99
  );
  assert.equal(syn.syntheticTestData, true);
  assert.equal(syn.rows.length, 10);

  // #909 Normalisation + constant column edge case
  const norm = normaliseNumericColumn(['10', '20', '', '30'], 'minmax');
  assert.equal(norm.ok, true);
  assert.equal(norm.missingCount, 1);
  assert.equal(norm.rows[0].transformed, 0);
  assert.equal(norm.rows[3].transformed, 1);

  const constNorm = normaliseNumericColumn(['5', '5', '5'], 'zscore');
  assert.equal(constNorm.isConstantColumn, true);
  assert.equal(constNorm.rows[0].transformed, 0);

  // #910 & #915 Percentiles + Outliers
  const pct = analyzePercentiles([10, 20, 30, 40, 50], 90);
  assert.equal(pct.median, 30);
  assert.equal(pct.iqr, 20);
  const out = detectOutliers(['10', '11', '12', '13', '14', '200'], 'iqr', 1.5);
  assert.deepEqual(out.outlierIndices, [5]);

  // #911 & #912 Correlation + Linear Regression (exact linear y = 2x + 3)
  const corr = computeCorrelation(['1', '2', '3', '4'], ['5', '7', '9', '11']);
  assert.equal(corr.pearson, 1);
  assert.equal(corr.spearman, 1);

  const reg = fitLinearRegression(['x'], [[1], [2], [3], [4]], [5, 7, 9, 11]);
  assert.equal(reg.ok, true);
  assert.equal(Math.round(reg.intercept), 3);
  assert.equal(Math.round(reg.coefficients[0].value), 2);
  assert.equal(reg.rSquared, 1);

  // #913 Trend & #914 Moving averages
  const trend = analyzeTimeSeriesTrend(['2026-01-01', '2026-02-01', '2026-03-01'], ['100', '120', '150']);
  assert.equal(trend.ok, true);
  assert.equal(trend.direction, 'Increasing');
  assert.equal(trend.overallPctChange, 50);

  const ma = computeMovingAverages([10, 20, 30, 40], 3, 'sma');
  assert.equal(ma.excludedInitialCount, 2);
  assert.equal(ma.rows[2].average, 20);
  assert.equal(ma.rows[3].average, 30);

  // #916 Frequency & #917 Cross-tab
  const freq = buildFrequencyDistribution(['A', 'B', 'A', 'C'], 'categorical');
  assert.equal(freq[0].label, 'A');
  assert.equal(freq[0].count, 2);
  const xtab = buildCrossTabulation(ds.headers, ds.rows, 'region', 'product');
  assert.equal(xtab.grandTotal, 4);

  // #918 Missing data, #919 Validation, #920 Quality scorecard
  const miss = analyzeMissingData(['a', 'b'], [['1', ''], ['2', 'ok']]);
  assert.equal(miss.completeRows, 1);
  assert.equal(miss.incompleteRows, 1);

  const val = validateDatasetRules(
    ['id', 'date', 'score'],
    [['1', '2026-02-29', '105'], ['1', '2026-01-15', '80']],
    [
      {id: 'r1', column: 'id', ruleType: 'unique'},
      {id: 'r2', column: 'date', ruleType: 'date_iso'},
      {id: 'r3', column: 'score', ruleType: 'numeric_range', min: 0, max: 100},
    ]
  );
  assert.equal(val.failures.length, 3); // dup id + non-leap 2026-02-29 + score 105

  const qual = computeDataQualityScorecard(['id', 'val'], [['1', 'ok'], ['2', '']]);
  assert.equal(qual.completeness, 75);

  // #922 Citation builder non-fabrication check
  const cit = formatResearchCitation({authors: 'Ada Lovelace', title: 'Notes', publication: '', year: '1843'}, 'APA');
  assert.ok(cit.missingFields.includes('Publication / Publisher'));
  assert.ok(cit.formatted.includes('Ada Lovelace'));
});

test('Suite 37 Design & Publishing Engines (#926–#950): margins, booklet, bleed, PPI, scale, CMYK, sheet nesting, labels, cost & PDFs', async () => {
  const margins = calculatePrintMargins({
    pageWidthMm: 210,
    pageHeightMm: 297,
    marginTopMm: 15,
    marginBottomMm: 15,
    marginInnerMm: 20,
    marginOuterMm: 15,
    bindingAllowanceMm: 5,
  });
  assert.equal(margins.ok, true);
  assert.equal(margins.usableWidthMm, 170);
  assert.equal(margins.usableHeightMm, 267);

  // Booklet imposition: 14 content pages -> padded 16, 2 blanks, 4 sheets
  const booklet = planBookletImposition(14, 'A4 folded to A5');
  assert.equal(booklet.ok, true);
  assert.equal(booklet.paddedTotalPages, 16);
  assert.equal(booklet.blankPagesAdded, 2);
  assert.equal(booklet.sheetCount, 4);
  assert.equal(booklet.sheets[0].frontLeft, null); // page 16 blank
  assert.equal(booklet.sheets[0].frontRight, 1);

  const bleed = calculateBleedAndTrim(210, 297, 3, 5, 0);
  assert.equal(bleed.artworkWidthMm, 216);
  assert.equal(bleed.safeWidthMm, 200);

  const ppi = calculateEffectivePpi(3000, 2400, 10, 8, 'in');
  assert.equal(ppi.effectivePpi, 300);

  const scale = generateTypographyScale(16, 1.25, 3, 1);
  assert.equal(scale.rows.find((r) => r.step === 0)?.px, 16);
  assert.equal(scale.rows.find((r) => r.step === 1)?.px, 20);

  const cpl = estimateLineLength(520, 16, 0.5);
  assert.equal(cpl.cpl, 65);

  const grid = generateDocumentGridSpec({
    pageWidthMm: 210,
    pageHeightMm: 297,
    columns: 4,
    gutterMm: 5,
    marginTopMm: 15,
    marginRightMm: 15,
    marginBottomMm: 15,
    marginLeftMm: 15,
    baselineStepPx: 8,
  });
  assert.equal(grid.contentWidthMm, 180);
  assert.equal(grid.columnWidthMm, 41.25);

  const blackCmyk = convertRgbToNaiveCmyk(0, 0, 0);
  assert.deepEqual(blackCmyk, {c: 0, m: 0, y: 0, k: 100, totalInkPct: 100});

  const triad = generateColourHarmony('#2563EB', 'triadic');
  assert.equal(triad.length, 3);

  const poster = calculatePosterSpecs({width: 24, height: 36, unit: 'in', orientation: 'portrait', dpi: 150, bleedMm: 0, safeMarginMm: 12.7});
  assert.equal(poster.pixelWidth, 3600);
  assert.equal(poster.pixelHeight, 5400);

  const slideGrid = generateSlideGridSpec({aspect: '16:9', customWidthPx: 1920, customHeightPx: 1080, columns: 12, gutterPx: 20, marginPx: 60});
  assert.equal(slideGrid.widthPx, 1920);
  assert.equal(slideGrid.heightPx, 1080);

  const numPlan = buildPageNumberingPlan([
    {id: '1', name: 'Front', role: 'front-matter', format: 'roman-lower', startAt: 1, pageCount: 3},
    {id: '2', name: 'Body', role: 'body', format: 'arabic', startAt: 1, pageCount: 2},
  ]);
  assert.equal(numPlan.totalPhysicalPages, 5);
  assert.equal(numPlan.entries[2].displayLabel, 'iii');
  assert.equal(numPlan.entries[3].displayLabel, '1');

  const inv = parseDocumentContentInventory('# Title\n| A | B |\n|---|---|\nFigure 1: Sample\n# Appendix A');
  assert.equal(inv.headings.length, 2);
  assert.equal(inv.tables, 1);
  assert.equal(inv.figures.length, 1);
  assert.equal(inv.appendices.length, 1);

  const paper = calculatePrintPaperUsage({
    itemWidthMm: 85,
    itemHeightMm: 55,
    sheetWidthMm: 210,
    sheetHeightMm: 297,
    marginMm: 10,
    gutterMm: 2,
    quantity: 100,
    allowRotation: true,
  });
  assert.equal(paper.ok, true);
  assert.equal(paper.rotated, true);
  assert.equal(paper.itemsPerSheet, 9);
  assert.equal(paper.sheetsRequired, Math.ceil(100 / paper.itemsPerSheet));

  const labels = calculateLabelSheetLayout({
    sheetWidthMm: 210,
    sheetHeightMm: 297,
    labelWidthMm: 63.5,
    labelHeightMm: 38.1,
    hGapMm: 2.5,
    vGapMm: 0,
    cols: 3,
    rows: 7,
    marginLeftMm: 7.2,
    marginTopMm: 15.1,
  });
  assert.equal(labels.fitsSheet, true);
  assert.equal(labels.totalLabelsPerSheet, 21);

  const rev = compareDocumentRevisions('# Title\nAlpha line', '# Title\nBeta updated line');
  assert.ok(rev.addedWords >= 2);

  const cost = calculatePrintProductionCost({
    quantity: 200,
    paperCost: 0.15,
    paperPerCopy: true,
    inkCost: 0.1,
    inkPerCopy: true,
    bindingCost: 50,
    bindingPerCopy: false,
    finishingCost: 20,
    finishingPerCopy: false,
    labourCost: 80,
    additionalExpenses: 10,
  });
  assert.equal(cost.ok, true);
  assert.equal(cost.totalCost, 210);
  assert.equal(cost.perCopyCost, 1.05);

  const layoutPdf = await exportPageLayoutPdf({
    title: 'Test Layout',
    pageWidthMm: 210,
    pageHeightMm: 297,
    orientation: 'portrait',
    marginTopMm: 15,
    marginRightMm: 15,
    marginBottomMm: 15,
    marginLeftMm: 15,
    columns: 2,
    gutterMm: 6,
    headerText: 'Header',
    footerText: 'Footer',
    blocks: [{title: 'Main Block', colStart: 1, colSpan: 2, heightMm: 50}],
  });
  assert.ok(layoutPdf.byteLength > 500);

  const labelPdf = await exportLabelSheetPdf(210, 297, labels.boxes);
  assert.ok(labelPdf.byteLength > 500);
});

test('Suite 38 Legal & Civic Engines (#951–#975): timeline sort, deadline arithmetic, contract reminders, diffs, freshness & fees', async () => {
  const sorted = sortChronologicalEvents(
    [
      {date: '2026-05-10', title: 'Later'},
      {date: '2026-01-03', title: 'Earlier'},
    ],
    'asc'
  );
  assert.equal(sorted[0].title, 'Earlier');

  // Working days skipping Sat/Sun & custom holiday
  const dl = calculateUserRuleDeadline({
    startDateIso: '2026-03-06', // Friday
    mode: 'working',
    days: 2,
    includeStartDate: false,
    excludeWeekdays: [0, 6],
    userHolidayDates: ['2026-03-09'], // Monday holiday
    rollForwardNonWorkingEnd: true,
  });
  assert.equal(dl.ok, true);
  // Sat 07, Sun 08 skipped, Mon 09 holiday skipped, Tue 10 = day 1, Wed 11 = day 2
  assert.equal(dl.targetDateIso, '2026-03-11');

  const calRoll = calculateUserRuleDeadline({
    startDateIso: '2026-03-01',
    mode: 'calendar',
    days: 6, // Mar 7 (Saturday) -> roll to Mon Mar 9
    includeStartDate: false,
    excludeWeekdays: [0, 6],
    userHolidayDates: [],
    rollForwardNonWorkingEnd: true,
  });
  assert.equal(calRoll.targetDateIso, '2026-03-09');

  const ren = calculateContractRenewalReminder('2026-06-30', 30, '2026-06-05');
  assert.equal(ren.ok, true);
  assert.equal(ren.reminderDateIso, '2026-05-31');
  assert.equal(ren.urgency, 'Notice Window Active');

  const agDiff = compareAgreementDrafts('Clause 1: Pay within 14 days.', 'Clause 1: Pay within 30 days.\nClause 2: Notice required.');
  assert.ok(agDiff.addedClauses >= 1);

  assert.equal(checkContactVerificationStatus('2024-01-01', '2026-06-01').status, 'Outdated (>365d)');
  assert.equal(checkContactVerificationStatus('2026-05-01', '2026-06-01').status, 'Recently Verified');
  assert.equal(checkContactVerificationStatus('', '2026-06-01').status, 'Unverified');

  const fees = summarizeLegalFees([
    {amount: 120.5, paymentStatus: 'Paid'},
    {amount: 45.25, paymentStatus: 'Pending'},
    {amount: 34.25, paymentStatus: 'Reimbursed'},
  ]);
  assert.equal(fees.total, 200);
  assert.equal(fees.paid, 154.75);
  assert.equal(fees.pending, 45.25);

  const legalPdf = await generateStructuredPdf('Matter Summary', 'Neutral Record', [{heading: 'Cases', lines: ['Case #1']}], 'Admin only');
  assert.ok(legalPdf.byteLength > 400);
});

test('Suite 39 Device & Browser Engines (#976–#1000): safe fallbacks, prime sieve, print calc, Web Crypto & PDF report', async () => {
  const storage = await inspectStorageSnapshot();
  assert.equal(typeof storage.indexedDbAvailable, 'boolean');

  const ls = measureOriginLocalStorage();
  assert.equal(ls.available, false); // Node test env has no window.localStorage

  const idb = await inspectIndexedDbOrigin();
  assert.equal(idb.available, false);

  const sw = await inspectServiceWorkerStatus();
  assert.equal(sw.supported, false);

  const offline = await runOfflineReadinessChecks();
  assert.equal(typeof offline.summary, 'string');

  const perms = await queryBrowserPermissions();
  assert.equal(perms.apiAvailable, false);
  assert.ok(perms.items.every((p) => p.state === 'unavailable'));

  const printDiag = analyzePrintConditions({paperFormat: 'A4', marginsMm: 10, documentHeightPx: 2500, viewportWidthPx: 1024, scrollWidthPx: 1024});
  assert.equal(printDiag.printableWidthMm, 190);
  assert.equal(printDiag.horizontalOverflowPx, 0);
  assert.ok(printDiag.estimatedPages >= 2);

  // Exact prime counts: pi(100) = 25, pi(1000) = 168
  assert.equal(countPrimesBounded(100).primeCount, 25);
  assert.equal(countPrimesBounded(1000).primeCount, 168);

  const media = await inspectMediaCapabilities();
  assert.equal(media.htmlMediaAvailable, false);
  assert.ok(media.codecs.length >= 8);

  const cryptoRes = await runWebCryptoSelfTest('test-payload');
  assert.equal(cryptoRes.subtleAvailable, true);
  assert.equal(cryptoRes.aesGcmRoundTripOk, true);
  assert.equal(cryptoRes.sha256Hex?.length, 64);

  const capPdf = await exportCapabilityReportPdf({storage, workers: {supported: false}});
  assert.ok(capPdf.byteLength > 400);
});
