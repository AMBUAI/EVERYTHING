import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {TOOLS_BATCH_05} from '../src/registry/toolsBatch05.ts';
import {ALL_TOOLS, getBatchTools} from '../src/registry/toolsRegistry.ts';
import {
  analyzeNoteContent,
  analyzeWikiGraph,
  compareNoteVersions,
  detectDuplicateIds,
  exportMarkdownAsSafeHtml,
  exportNetscapeBookmarks,
  exportReferencesToBibtex,
  formatCitationStrict,
  mergeNotes,
  parseMarkdownBlocks,
  parseMarkdownInline,
  parseNetscapeBookmarks,
  searchNotesAdvanced,
  splitNoteContent,
  validateNotesBackupBundle,
  validateSafeUrl,
} from '../src/suites/suite20-productivity/notesEngines.ts';
import {
  calcBillableSummary,
  calcCommercialTotals,
  calcExpenseLogSummary,
  calcHabitStreakStats,
  calcMonthlyCompletionPct,
  detectTimeOverlaps,
  distributeWorkloadPlan,
  evaluateDecisionMatrix,
  findCommonMeetingSlots,
  getDaysInMonth,
  matchWorkflowRules,
  shiftYmd,
} from '../src/suites/suite20-productivity/productivityEngines.ts';
import {calculateMolarMass, ELEMENTS, getElectronConfig} from '../src/suites/suite16-education/elements.ts';
import {
  analyzeStudyPerformance,
  balanceChemicalEquation,
  calcChemicalSolution,
  csprngShuffle,
  generateSciNotationExercise,
  generateUnitPracticeExercise,
  parseSciInput,
  sm2NextReview,
  solveMathWithSteps,
} from '../src/suites/suite16-education/educationEngines.ts';
import {
  analyzeTextLegibility,
  auditHtmlImagesPure,
  auditScreenReaderStructure,
  calcReadingWpm,
  calcWcagContrast,
  simplifyTextLayout,
  simulateCvdHex,
  simulateCvdRgb,
} from '../src/suites/suite24-accessibility/accessibilityEngines.ts';

test('Batch 05 Registry & Routing: >= 690 total tools, 100 Batch 05 tools (#401..#500), unique IDs & explicit routes', () => {
  assert.ok(ALL_TOOLS.length >= 690);
  const b5 = getBatchTools('batch-05');
  assert.equal(b5.length, 100);
  assert.equal(b5[0].batchNumber, '401');
  assert.equal(b5[b5.length - 1].batchNumber, '500');

  const nums = new Set(b5.map((t) => Number(t.batchNumber)));
  for (let n = 401; n <= 500; n++) {
    assert.ok(nums.has(n), `Missing Batch 05 tool #${n}`);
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

  for (const t of TOOLS_BATCH_05) {
    const code = readSuite(t.suiteId);
    assert.ok(code.includes(`'${t.componentKey}'`), `Missing routing key ${t.componentKey} in ${t.suiteId}`);
  }
});

test('Batch 05 Search queries resolve tools 401..500 cleanly', () => {
  assert.equal(searchTools({query: '#401'})[0]?.batchNumber, '401');
  assert.equal(searchTools({query: '#500'})[0]?.batchNumber, '500');
  assert.ok(searchTools({query: 'personal wiki'}).some((t) => t.id === 'b5-409-personal-wiki'));
  assert.ok(searchTools({query: 'invoice generator'}).some((t) => t.id === 'b5-446-invoice-generator'));
  assert.ok(searchTools({query: 'chemistry reaction balancer'}).some((t) => t.id === 'b5-466-chemistry-balancer'));
  assert.ok(searchTools({query: 'colour contrast checker'}).some((t) => t.id === 'b5-488-colour-contrast-checker'));
});

test('Notes & Knowledge Engines (401..425): markdown AST, wiki backlinks, citations, diff/merge/split, search, bookmarks, backup & Web Crypto AES-GCM', async () => {
  const blocks = parseMarkdownBlocks('# Title\n\n- [x] Done\n- [ ] Todo\n\n```js\nconst x = 1;\n```');
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'checklist');
  assert.equal(blocks[2].type, 'code');

  const safeHtml = exportMarkdownAsSafeHtml('# Hello <script>alert(1)</script>');
  assert.equal(safeHtml.includes('<script>'), false);
  assert.ok(safeHtml.includes('&lt;script&gt;'));

  assert.equal(validateSafeUrl('javascript:alert(1)').ok, false);
  assert.equal(validateSafeUrl('https://example.org/docs').ok, true);
  const inline = parseMarkdownInline('Click [bad](javascript:alert) or [[Home]]');
  const linkTok = inline.find((t) => t.type === 'link');
  assert.ok(linkTok && linkTok.type === 'link' && linkTok.href === '#');

  const graph = analyzeWikiGraph([
    {id: '1', title: 'Index', content: 'Links to [[Architecture]] and [[Missing Page]]'},
    {id: '2', title: 'Architecture', content: 'Back to [[Index]]'},
  ]);
  assert.deepEqual(graph.backlinksByTitle.Architecture, ['Index']);
  assert.deepEqual(graph.brokenLinksByPageId['1'], ['Missing Page']);

  const bmHtml = exportNetscapeBookmarks([
    {id: 'b1', title: 'Spec', url: 'https://example.org/spec', description: 'Ref', category: 'Docs', tags: ['a', 'b'], createdAt: 1},
  ]);
  const parsedBm = parseNetscapeBookmarks(bmHtml);
  assert.equal(parsedBm.length, 1);
  assert.equal(parsedBm[0].url, 'https://example.org/spec');

  const badCite = formatCitationStrict({authors: 'Doe, J.', title: 'Paper', year: '', publication: ''}, 'APA');
  assert.equal(badCite.valid, false);
  assert.deepEqual(badCite.missingFields, ['Year', 'Publication / Publisher']);

  const okCite = formatCitationStrict(
    {authors: 'Doe, J.', title: 'Study', year: '2026', publication: 'Journal', doi: '10.1000/test'},
    'IEEE'
  );
  assert.equal(okCite.valid, true);
  assert.ok(okCite.citation.includes('https://doi.org/10.1000/test'));
  assert.ok(exportReferencesToBibtex([{id: 'r1', title: 'Study', authors: 'Doe', publication: 'J', year: '2026'}]).includes('@misc{'));

  const diff = compareNoteVersions('line1\nline2', 'line1\nline2-edited\nline3');
  assert.equal(diff.addedLines, 2);
  assert.equal(diff.removedLines, 1);

  const merged = mergeNotes([{title: 'A', body: 'Hello'}, {title: 'B', body: 'World'}], {includeHeadings: true, separator: '---'});
  assert.ok(merged.includes('# A') && merged.includes('---') && merged.includes('# B'));
  assert.equal(splitNoteContent('Part 1\n---\nPart 2', 'separator', '---').length, 2);
  assert.equal(splitNoteContent('# H1\nAlpha\n# H2\nBeta', 'headings', 1).length, 2);

  const stats = analyzeNoteContent('Alpha beta alpha.\n\nGamma delta epsilon alpha.');
  assert.equal(stats.paragraphs, 2);
  assert.equal(stats.topWords[0].word, 'alpha');
  assert.equal(stats.topWords[0].count, 3);

  const hits = searchNotesAdvanced(
    [
      {id: 'n1', title: 'Release Notes', body: 'exact phrase check', tags: ['v1'], updatedAt: Date.parse('2026-06-15T12:00:00Z')},
      {id: 'n2', title: 'Other', body: 'phrase exact mismatch', tags: ['v2'], updatedAt: Date.parse('2026-06-15T12:00:00Z')},
    ],
    {query: 'exact phrase', exactPhrase: true, tags: ['v1'], fromDateYmd: '2026-06-01', toDateYmd: '2026-06-30'}
  );
  assert.equal(hits.length, 1);
  assert.equal(hits[0].id, 'n1');

  assert.equal(validateNotesBackupBundle({app: 'EVERYTHING-NOTES', schemaVersion: 1, exportedAt: '2026-01-01', notes: []}), true);
  assert.equal(validateNotesBackupBundle({app: 'OTHER', notes: []}), false);
  const dups = detectDuplicateIds([{id: 'a'}], [{id: 'a'}, {id: 'b'}]);
  assert.deepEqual(dups, {duplicateIds: ['a'], newIds: ['b']});

  // Web Crypto AES-256-GCM PBKDF2 round-trip check
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode('secret-passphrase'), 'PBKDF2', false, ['deriveKey']);
  const aesKey = await crypto.subtle.deriveKey(
    {name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256'},
    baseKey,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt']
  );
  const cipher = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, aesKey, enc.encode('Private encrypted note'));
  const plainBuf = await crypto.subtle.decrypt({name: 'AES-GCM', iv}, aesKey, cipher);
  assert.equal(new TextDecoder().decode(plainBuf), 'Private encrypted note');
});

test('Productivity & Planning Engines (426..450): overlaps, calendar leap days, streaks, workload, decision matrix, slots, Decimal.js billing & invoices', () => {
  const overlaps = detectTimeOverlaps([
    {id: '1', label: 'Block A', startTime: '09:00', endTime: '10:30'},
    {id: '2', label: 'Block B', startTime: '10:00', endTime: '11:00'},
  ]);
  assert.equal(overlaps.length, 1);
  assert.equal(overlaps[0].overlapMinutes, 30);

  assert.equal(getDaysInMonth(2024, 2), 29);
  assert.equal(getDaysInMonth(2026, 2), 28);
  assert.equal(shiftYmd('2026-02-28', 1), '2026-03-01');
  assert.equal(calcMonthlyCompletionPct(['2026-02-01', '2026-02-14'], 2026, 2), 7.1);

  const streak = calcHabitStreakStats(['2026-11-24', '2026-11-25', '2026-11-27', '2026-11-28'], '2026-11-28');
  assert.equal(streak.currentStreak, 2);
  assert.equal(streak.longestStreak, 2);
  assert.equal(streak.totalCompleted, 4);

  const plan = distributeWorkloadPlan(
    [{id: 't1', title: 'Report', effortHours: 10, deadlineYmd: '2026-11-29'}],
    '2026-11-28',
    6
  );
  assert.equal(plan.days.length, 2);
  assert.equal(plan.unallocatedTasks.length, 0);

  const ranked = evaluateDecisionMatrix(
    [{id: 'o1', name: 'Option 1'}, {id: 'o2', name: 'Option 2'}],
    [{id: 'c1', name: 'Cost', weight: 2}, {id: 'c2', name: 'Quality', weight: 3}],
    {o1: {c1: 5, c2: 9}, o2: {c1: 9, c2: 5}}
  );
  assert.equal(ranked[0].optionId, 'o1');
  assert.equal(ranked[0].weightedTotal, 37);

  const slots = findCommonMeetingSlots(
    [
      {participant: 'Alice', startTime: '09:00', endTime: '12:00'},
      {participant: 'Bob', startTime: '10:30', endTime: '14:00'},
    ],
    '08:00',
    '17:00',
    45
  );
  assert.equal(slots.length, 1);
  assert.equal(slots[0].startTime, '10:30');
  assert.equal(slots[0].endTime, '12:00');
  assert.equal(slots[0].durationMinutes, 90);

  const comm = calcCommercialTotals([{description: 'Design', qty: '2', unitPrice: '150.10'}], '10', '0');
  assert.equal(comm.subtotal, '300.20');
  assert.equal(comm.discountAmount, '30.02');
  assert.equal(comm.taxAmount, '0.00');
  assert.equal(comm.grandTotal, '270.18');

  const bill = calcBillableSummary([
    {hours: '2.5', rate: '80', billable: true},
    {hours: '1.0', rate: '80', billable: false},
  ]);
  assert.equal(bill.totalHours, '3.50');
  assert.equal(bill.billableHours, '2.50');
  assert.equal(bill.billableAmount, '200.00');

  const exp = calcExpenseLogSummary([
    {amount: '12.34', category: 'Travel'},
    {amount: '7.66', category: 'Travel'},
    {amount: '5.00', category: 'Office'},
  ]);
  assert.equal(exp.totalAmount, '25.00');
  assert.equal(exp.byCategory[0].category, 'Travel');

  const matched = matchWorkflowRules(
    [{id: 'r1', name: 'Followup', enabled: true, trigger: 'task_completed', conditionKeyword: 'invoice', actionType: 'create_note', actionPayload: 'Archive'}],
    'task_completed',
    'Send client invoice'
  );
  assert.equal(matched.length, 1);
});

test('Education & Study Engines (451..475): SM-2, periodic table, stoichiometry balancer, solutions, step math solver, unit & sci notation drills, analytics', () => {
  const s1 = sm2NextReview({repetitions: 0, intervalDays: 0, easeFactor: 2.5, nextReviewAt: 0}, 4, 1000);
  assert.equal(s1.repetitions, 1);
  assert.equal(s1.intervalDays, 1);
  const s2 = sm2NextReview(s1, 4, 2000);
  assert.equal(s2.intervalDays, 6);
  const sReset = sm2NextReview(s2, 1, 3000);
  assert.equal(sReset.repetitions, 0);
  assert.equal(sReset.intervalDays, 1);

  assert.equal(ELEMENTS.length, 118);
  assert.ok(getElectronConfig(6).includes('2p²'));
  const water = calculateMolarMass('H2O');
  assert.ok(Math.abs(water.total - 18.015) < 0.01);

  const rx1 = balanceChemicalEquation('Fe + O2 -> Fe2O3');
  assert.equal(rx1.ok, true);
  if (rx1.ok) assert.equal(rx1.balancedEquation, '4Fe + 3O2 → 2Fe2O3');

  const rx2 = balanceChemicalEquation('C3H8 + O2 -> CO2 + H2O');
  assert.equal(rx2.ok, true);
  if (rx2.ok) assert.equal(rx2.balancedEquation, 'C3H8 + 5O2 → 3CO2 + 4H2O');

  const rxBad = balanceChemicalEquation('H2 + O2 -> NaCl');
  assert.equal(rxBad.ok, false);

  const sol = calcChemicalSolution({mode: 'molarity_from_moles', moles: 0.5, volumeLiters: 2});
  assert.equal(sol.ok, true);
  if (sol.ok) assert.equal(sol.value, 0.25);

  const lin = solveMathWithSteps('2x + 6 = 14');
  assert.equal(lin.ok, true);
  if (lin.ok) assert.ok(lin.result.includes('4'));

  const quad = solveMathWithSteps('x^2 - 5x + 6 = 0');
  assert.equal(quad.ok, true);
  if (quad.ok) assert.ok(quad.result.includes('3') && quad.result.includes('2'));

  const frac = solveMathWithSteps('1/2 + 1/3');
  assert.equal(frac.ok, true);
  if (frac.ok) assert.ok(frac.result.startsWith('5/6'));

  assert.equal(solveMathWithSteps('sin(x) + cos(y) = 5').ok, false);

  const unitDrill = generateUnitPracticeExercise('length', 'easy');
  assert.notEqual(unitDrill.fromUnitId, unitDrill.toUnitId);

  const sciEx = generateSciNotationExercise('multiply');
  assert.ok(sciEx.steps.length >= 2);
  assert.equal(parseSciInput('3.5 × 10^4'), 35000);

  const perf = analyzeStudyPerformance(
    [{id: 'a1', subject: 'Physics', score: 8, maxScore: 10, missedTopics: ['Optics'], timestamp: 1}],
    [{id: 's1', subject: 'Physics', durationMinutes: 45, timestamp: 1}]
  );
  assert.equal(perf.overallAccuracyPct, 80);
  assert.equal(perf.totalStudyMinutes, 45);
  assert.equal(perf.recurringWeakTopics[0].topic, 'Optics');

  const shuffled = csprngShuffle([1, 2, 3, 4, 5]);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), [1, 2, 3, 4, 5]);
});

test('Accessibility & Reading Engines (476..500): legibility, word-preserving simplification, WPM, WCAG contrast, CVD matrices, HTML alt & SR audits', () => {
  const leg = analyzeTextLegibility('Short sentence. WARNING ALLCAPS HERE!!');
  assert.equal(leg.words, 5);
  assert.equal(leg.allCapsWordCount, 3);
  assert.equal(leg.repeatedPunctuationCount, 1);

  const rawText = 'Heading One\nThis   has    extra   spaces\nand broken lines.';
  const blocks = simplifyTextLayout(rawText);
  const origWords = rawText.trim().split(/\s+/);
  const simplifiedWords = blocks.map((b) => b.text).join(' ').trim().split(/\s+/);
  assert.deepEqual(simplifiedWords, origWords);

  assert.equal(calcReadingWpm(250, 60000), 250);

  const bw = calcWcagContrast('#000000', '#ffffff');
  assert.equal(bw.ok, true);
  if (bw.ok) {
    assert.equal(bw.ratio, 21);
    assert.equal(bw.aaNormal, true);
    assert.equal(bw.aaaNormal, true);
  }
  assert.equal(calcWcagContrast('not-hex', '#fff').ok, false);

  assert.notEqual(simulateCvdHex('#ff0000', 'protanopia'), '#ff0000');
  const gray = simulateCvdRgb(200, 100, 50, 'grayscale');
  assert.equal(gray[0], gray[1]);
  assert.equal(gray[1], gray[2]);

  const imgFindings = auditHtmlImagesPure(
    '<img src="a.png" /><img src="b.png" alt="" /><img src="c.png" alt="photo" /><img src="d.png" alt="Sunset over mountain ridge" />'
  );
  assert.equal(imgFindings[0].status, 'missing');
  assert.equal(imgFindings[1].status, 'empty_review');
  assert.equal(imgFindings[2].status, 'unhelpful');
  assert.equal(imgFindings[3].status, 'ok');

  const sr = auditScreenReaderStructure({
    headings: [{level: 1, text: 'Main'}, {level: 3, text: 'Jump'}],
    landmarksCount: 0,
    controls: [{tag: 'input', accessibleName: ''}, {tag: 'input', accessibleName: 'Email'}],
    buttonsAndLinks: [{tag: 'button', accessibleName: ''}, {tag: 'a', accessibleName: 'Docs'}],
  });
  assert.equal(sr.headingOrderIssues.length, 1);
  assert.equal(sr.unlabeledControls.length, 1);
  assert.equal(sr.emptyButtonsOrLinks.length, 1);
  assert.equal(sr.landmarksCount, 0);
});
