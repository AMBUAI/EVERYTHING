import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_27} from '../src/registry/toolsBatch27.ts';
import {ALL_TOOLS, getBatchTools, getToolById, getToolsBySuite} from '../src/registry/toolsRegistry.ts';
import {
  getAllAvailableCountries,
  getIndianStatesFromCatalog,
  LEGEND_BY_ID,
  LEGEND_CATEGORIES,
  VERIFIED_LEGENDS_CATALOG,
} from '../src/suites/suite97-legends/batch27LegendsData.ts';
import {
  buildLegendComparison,
  fetchWikipediaReference,
  filterTimelineLegends,
  findContemporaries,
  generateLegendsQuiz,
  getLegendOfTheDay,
  getSearchSuggestions,
  isEligibleCompleteProfile,
  isValidSafeHttpsUrl,
  pickRandomLegend,
  searchLegends,
  type QuizMode,
} from '../src/suites/suite97-legends/batch27LegendsEngine.ts';

test('Batch 27 Registry & Routing: single unified Tool 2551 (LEGENDS) in Suite 97, total 2,737 tools & 97 suites', () => {
  assert.equal(ALL_TOOLS.length, 2737);
  assert.equal(SUITES.length, 97);

  const b27 = getBatchTools('batch-27');
  assert.equal(b27.length, 1);
  assert.equal(TOOLS_BATCH_27.length, 1);
  assert.equal(getToolsBySuite('suite-97').length, 1);

  const tool = getToolById('b27-2551-legends');
  assert.ok(tool);
  assert.equal(tool.name, 'LEGENDS');
  assert.equal(tool.batchNumber, '2551');
  assert.equal(tool.suiteId, 'suite-97');
  assert.equal(tool.componentKey, 'b27-2551');
  assert.equal(tool.availability, 'HYBRID');

  const globalHits = searchTools({query: 'legends'});
  assert.ok(globalHits.some((t) => t.id === 'b27-2551-legends'));

  const suiteDir = path.resolve('src/suites/suite97-legends');
  const tsxCombined = fs
    .readdirSync(suiteDir)
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => fs.readFileSync(path.join(suiteDir, f), 'utf8'))
    .join('\n');
  assert.ok(tsxCombined.includes("'b27-2551'"));

  const banned = ['eval(', 'new Function(', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert', 'window.open'];
  const codeFiles = [
    ...fs.readdirSync(suiteDir).map((f) => path.join(suiteDir, f)),
    path.resolve('src/registry/toolsBatch27.ts'),
  ];
  for (const file of codeFiles) {
    const src = fs.readFileSync(file, 'utf8');
    for (const pattern of banned) {
      assert.equal(src.includes(pattern), false, `Banned pattern "${pattern}" found in ${file}`);
    }
  }
});

test('Suite 97 Verified Catalog Integrity: unique records, all Categories A–H covered, sources & editorial nuance tags', () => {
  assert.equal(LEGEND_CATEGORIES.length, 8);
  assert.ok(VERIFIED_LEGENDS_CATALOG.length >= 80, `Expected >= 80 verified legends, got ${VERIFIED_LEGENDS_CATALOG.length}`);
  console.log(`VERIFIED_LEGENDS_CATALOG count: ${VERIFIED_LEGENDS_CATALOG.length}`);

  const ids = new Set<string>();
  const catsPresent = new Set<string>();

  for (const profile of VERIFIED_LEGENDS_CATALOG) {
    assert.equal(ids.has(profile.id), false, `Duplicate legend ID: ${profile.id}`);
    ids.add(profile.id);
    assert.ok(LEGEND_BY_ID.has(profile.id));
    assert.equal(isEligibleCompleteProfile(profile), true, `Incomplete profile detected: ${profile.id}`);
    assert.ok(profile.sources.length > 0, `Missing source citations on ${profile.id}`);
    for (const src of profile.sources) {
      assert.equal(isValidSafeHttpsUrl(src.url), true, `Invalid or non-HTTPS source URL on ${profile.id}: ${src.url}`);
    }
    catsPresent.add(profile.mainCategoryId);
  }

  for (const cat of LEGEND_CATEGORIES) {
    assert.ok(catsPresent.has(cat.id), `Missing records for category ${cat.code} (${cat.id})`);
  }

  const rama = LEGEND_BY_ID.get('rama-ayodhya');
  assert.ok(rama);
  assert.equal(rama.recordNature, 'mythological-traditional');

  const hitler = LEGEND_BY_ID.get('adolf-hitler');
  const stalin = LEGEND_BY_ID.get('joseph-stalin');
  assert.ok(hitler?.contentWarningNote);
  assert.ok(stalin?.contentWarningNote);

  const countries = getAllAvailableCountries();
  const indianStates = getIndianStatesFromCatalog();
  assert.ok(countries.includes('India'));
  assert.ok(countries.includes('United Kingdom'));
  assert.ok(indianStates.includes('Karnataka'));
});

test('Suite 97 Engine: Typo-tolerant Search, Timeline/Contemporaries, Domain Comparison, Quiz Generator & Offline Wikipedia Guard', async () => {
  // Typo-tolerant search across full catalog
  const einsteinHits = searchLegends(VERIFIED_LEGENDS_CATALOG, {query: 'Einstien'});
  assert.ok(einsteinHits.length > 0);
  assert.equal(einsteinHits[0].profile.id, 'albert-einstein');

  const sachinHits = searchLegends(VERIFIED_LEGENDS_CATALOG, {query: 'Tendulkr'});
  assert.ok(sachinHits.length > 0);
  assert.equal(sachinHits[0].profile.id, 'sachin-tendulkar');

  // Combined Country + Indian State filtering
  const karnatakaLegends = searchLegends(VERIFIED_LEGENDS_CATALOG, {
    country: 'India',
    indianState: 'Karnataka',
  });
  assert.ok(karnatakaLegends.length >= 2);
  assert.ok(karnatakaLegends.every((h) => h.profile.countryOfOrigin === 'India' && h.profile.indianState === 'Karnataka'));

  // Search suggestions
  const suggestions = getSearchSuggestions(VERIFIED_LEGENDS_CATALOG, 'Cricket');
  assert.ok(suggestions.length > 0);

  // Deterministic Legend of the Day (excludes authoritarian entries by design)
  const lotdA = getLegendOfTheDay(VERIFIED_LEGENDS_CATALOG, '2026-12-09');
  const lotdB = getLegendOfTheDay(VERIFIED_LEGENDS_CATALOG, '2026-12-09');
  assert.equal(lotdA.id, lotdB.id);
  assert.equal(lotdA.subcategoryIds.includes('a-dictators-authoritarian'), false);

  // Random legend respects category filter
  const sportsPick = pickRandomLegend(VERIFIED_LEGENDS_CATALOG, {categoryId: 'cat-c'});
  assert.ok(sportsPick);
  assert.equal(sportsPick.mainCategoryId, 'cat-c');

  // Timeline filter: born in 1809 catches Lincoln and Darwin
  const born1809 = filterTimelineLegends(VERIFIED_LEGENDS_CATALOG, {bornInYear: 1809});
  assert.ok(born1809.some((p) => p.id === 'abraham-lincoln'));
  assert.ok(born1809.some((p) => p.id === 'charles-darwin'));

  // Contemporaries overlap detection & provenance distinction
  const gandhi = LEGEND_BY_ID.get('mahatma-gandhi')!;
  const contemporaries = findContemporaries(gandhi);
  assert.ok(contemporaries.some((c) => c.profile.id === 'br-ambedkar' && Boolean(c.documentedConnection)));
  const tagoreOverlap = contemporaries.find((c) => c.profile.id === 'rabindranath-tagore');
  assert.ok(tagoreOverlap);
  assert.equal(tagoreOverlap.documentedConnection, null);

  // Profession-adapted comparison vs cross-domain omission of fake ranking
  const sachin = LEGEND_BY_ID.get('sachin-tendulkar')!;
  const kohli = LEGEND_BY_ID.get('virat-kohli')!;
  const sameDomainCmp = buildLegendComparison([sachin, kohli]);
  assert.equal(sameDomainCmp.mode, 'domain-matched');
  assert.equal(sameDomainCmp.sharedDomain, 'cricket');
  assert.ok(sameDomainCmp.rows.some((r) => /centuries|runs/i.test(r.label)));

  const einstein = LEGEND_BY_ID.get('albert-einstein')!;
  const crossDomainCmp = buildLegendComparison([sachin, einstein]);
  assert.equal(crossDomainCmp.mode, 'general-biographical');
  assert.equal(crossDomainCmp.sharedDomain, null);

  // Dynamic quiz generation across key modes
  const modes: QuizMode[] = ['identification', 'clues', 'achievements', 'profession', 'sports', 'science', 'country'];
  for (const mode of modes) {
    const questions = generateLegendsQuiz(mode, 'medium', 4);
    assert.equal(questions.length, 4);
    for (const q of questions) {
      assert.equal(q.options.length, 4);
      assert.ok(q.correctIndex >= 0 && q.correctIndex < 4);
      assert.ok(q.explanation.length > 15);
    }
  }

  // Offline guard prevents remote fetch cleanly
  await assert.rejects(() => fetchWikipediaReference(einstein, false), /offline/i);
});
