import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {ALL_TOOLS, getBatchTools} from '../src/registry/toolsRegistry';
import {searchTools} from '../src/registry/search';
import {DIMENSIONS} from '../src/suites/suite01-conversion/unitTables';
import {
  convertCookingMeasurement,
  convertCookingTemp,
  convertDimensionValue,
  convertImageResolution,
  convertMapScale,
  convertScreenPpi,
  convertSoundLevel,
  convertTypographyUnits,
  speedOfSoundCelsius,
} from '../src/suites/suite01-conversion/conversionEngines';
import {
  analyzeIntegerPrimality,
  calcAverageSet,
  calcFactorialStrict,
  calcGcdLcmBig,
  calcLogarithms,
  calcPercentageMetrics,
  calcPowerRoot,
  calcStatsSummary,
  calcWeightedAverage,
  combinePolynomials,
  convertSciNotation,
  decimalToSimplifiedFraction,
  evalPolynomialExpr,
  evaluateStandardCalcExpr,
  findAllFactors,
  formatPolynomialExpr,
  generatePrimesRange,
  generateRandomNumbers,
  intToRomanStrict,
  matrixDeterminant,
  matrixInverse,
  multiplyMatrices,
  parsePolynomialExpr,
  parseSignedBigIntInBase,
  romanToIntStrict,
  solveAlgebraicEquation,
  solveGaussianSystem,
  solveLinearSystem2x2,
  solveProportion,
  solveTriangleGeneral,
} from '../src/suites/suite02-math/mathEngines';
import {
  analyzeCharactersDetailed,
  analyzeWordsMetrics,
  asciiCodesToText,
  base64DecodeUtf8,
  base64EncodeUtf8,
  binaryUtf8ToText,
  calcReadingDuration,
  cleanTextSelective,
  convertBinaryNumberFormat,
  convertTextCase,
  convertToSlug,
  decodeFromMorse,
  decodeHtmlEntities,
  deduplicateLines,
  encodeHtmlEntities,
  encodeToMorse,
  formatIndentation,
  hexUtf8ToText,
  inspectAndConvertLineBreaks,
  inspectUnicodeText,
  natoWordsToText,
  prepareSpeechScript,
  reverseTextByMode,
  sortTextLines,
  textToAsciiStrict,
  textToBinaryUtf8,
  textToHexUtf8,
  textToNatoWords,
  urlCodec,
  visualizeWhitespaceChars,
} from '../src/suites/suite03-text/textEngines';

test('Registry & Routing: all Batch 01 tools 001..100 exist uniquely and route properly', () => {
  const batch01 = getBatchTools('batch-01');
  assert.equal(batch01.length, 100, 'Expected exactly 100 Batch 01 tools');

  const nums = new Set(batch01.map((t) => t.batchNumber));
  for (let i = 1; i <= 100; i++) {
    const code = String(i).padStart(3, '0');
    assert.ok(nums.has(code), `Missing Batch 01 tool number ${code}`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length, 'Tool IDs must be globally unique');

  const s01Source = fs.readFileSync(path.resolve('src/suites/suite01-conversion/index.tsx'), 'utf8');
  const s02Source = fs.readFileSync(path.resolve('src/suites/suite02-math/index.tsx'), 'utf8');
  const s03Source = fs.readFileSync(path.resolve('src/suites/suite03-text/index.tsx'), 'utf8');

  for (const t of ALL_TOOLS) {
    if (t.suiteId === 'suite-01') {
      assert.ok(s01Source.includes(`'${t.componentKey}'`), `Suite 01 missing route for ${t.componentKey} (${t.name})`);
    } else if (t.suiteId === 'suite-02') {
      assert.ok(s02Source.includes(`'${t.componentKey}'`), `Suite 02 missing route for ${t.componentKey} (${t.name})`);
    } else if (t.suiteId === 'suite-03') {
      assert.ok(s03Source.includes(`'${t.componentKey}'`), `Suite 03 missing route for ${t.componentKey} (${t.name})`);
    }
  }

  assert.equal(searchTools({query: '#046'})[0]?.id, 'math-proportion');
  assert.equal(searchTools({query: '100'})[0]?.id, 'text-speech-prep');
  assert.ok(searchTools({query: 'roman numeral'}).some((t) => t.id === 'math-roman'));
});

test('Suite 01 Engines: physical dimensions, bounds validation, and specialized tools', () => {
  const len = convertDimensionValue('length', '1', 'km', 'm');
  assert.equal(len.ok, true);
  if (len.ok) assert.equal(len.data.output, 1000);

  // Absolute zero validation
  assert.equal(convertDimensionValue('temperature', '-273.15', 'C', 'K').ok, true);
  assert.equal(convertDimensionValue('temperature', '-274', 'C', 'K').ok, false);
  assert.equal(convertDimensionValue('temperature', '-460', 'F', 'K').ok, false);

  // Non-negative domain enforcement
  assert.equal(convertDimensionValue('mass', '-5', 'kg', 'g').ok, false);
  assert.equal(convertDimensionValue('dataStorage', '-1', 'GB', 'MB').ok, false);

  // Mach ISA temp speed of sound
  const c0 = speedOfSoundCelsius(0);
  assert.ok(Math.abs(c0 - 331.3) < 0.05);
  const machTest = convertDimensionValue('speed', '1', 'mach', 'ms', {machSpeedMs: c0});
  assert.equal(machTest.ok, true);
  if (machTest.ok) assert.ok(Math.abs(machTest.data.output - 331.3) < 0.05);

  // Angle normalization
  const ang = convertDimensionValue('angle', '450', 'deg', 'deg', {normalizeAngle: '0_360'});
  assert.equal(ang.ok, true);
  if (ang.ok) assert.ok(Math.abs(ang.data.output - 90) < 1e-9);

  // US vs Imperial fluid oz and Fuel volume
  const usVsUk = convertDimensionValue('volume', '1', 'floz', 'flozUK');
  assert.equal(usVsUk.ok, true);
  if (usVsUk.ok) assert.ok(usVsUk.data.output > 1.03 && usVsUk.data.output < 1.05);
  assert.ok(DIMENSIONS.fuelVolume);

  // Cooking density & conversions
  const cook = convertCookingMeasurement('1', 'cup', 'us', 'flour');
  assert.equal(cook.ok, true);
  if (cook.ok) assert.ok(Math.abs((cook.data.grams || 0) - 120) < 0.5);
  assert.equal(convertCookingMeasurement('100', 'g', 'us', 'none').ok, false);

  // Typography
  const typ = convertTypographyUnits('16', 'px', 16, 96);
  assert.equal(typ.ok, true);
  if (typ.ok) {
    assert.equal(typ.data.rem, 1);
    assert.ok(Math.abs(typ.data.pt - 12) < 1e-6);
  }

  // Sound bidirectional dB <-> Pa
  const snd = convertSoundLevel('94', 'dB', 2e-5);
  assert.equal(snd.ok, true);
  if (snd.ok) assert.ok(Math.abs(snd.data.pa - 1.0) < 0.01);
  assert.equal(convertSoundLevel('0', 'Pa').ok, false);

  // Image resolution
  const img = convertImageResolution(1920, 1080, 24);
  assert.equal(img.ok, true);
  if (img.ok) {
    assert.equal(img.data.aspectRatio, '16:9');
    assert.equal(img.data.rawBytes, 1920 * 1080 * 3);
  }

  // Cooking oven temperature + Gas Mark
  const oven = convertCookingTemp('4', 'gas');
  assert.equal(oven.ok, true);
  if (oven.ok) assert.ok(Math.abs(oven.data.celsius - 180) < 1);
  assert.equal(convertCookingTemp('11', 'gas').ok, false);

  // Map scale 3-way solver
  const mapRes = convertMapScale({solveFor: 'ground', scaleN: 50000, mapValue: 4, mapUnit: 'cm', groundValue: 0, groundUnit: 'km'});
  assert.equal(mapRes.ok, true);
  if (mapRes.ok) assert.ok(Math.abs(mapRes.data.groundKm - 2) < 1e-9);

  // Screen PPI with optional diagonal
  const ppiNoDiag = convertScreenPpi(3840, 2160);
  assert.equal(ppiNoDiag.ok, true);
  if (ppiNoDiag.ok) assert.equal(ppiNoDiag.data.ppi, null);
  const ppi27 = convertScreenPpi(3840, 2160, 27);
  assert.equal(ppi27.ok, true);
  if (ppi27.ok) assert.ok(Math.abs((ppi27.data.ppi || 0) - 163.18) < 0.2);
});

test('Suite 02 Engines: calculators, number theory, algebra, geometry, matrices', () => {
  // Standard calc % behavior
  const calc = evaluateStandardCalcExpr('200 + 10%');
  assert.equal(calc.ok, true);
  if (calc.ok) assert.equal(calc.data, 220);

  // Percentages
  const pct = calcPercentageMetrics({xOfY_p: 15, xOfY_v: 200, whatPct_x: 30, whatPct_y: 0, inc_base: 100, inc_pct: 20, dec_base: 100, dec_pct: 25, diff_a: 50, diff_b: 75});
  assert.equal(pct.xOfY, 30);
  assert.equal(pct.whatPct, null);
  assert.equal(pct.incResult, 120);
  assert.equal(pct.decResult, 75);
  assert.equal(pct.pctChange, 50);

  // Decimal -> Fraction
  const frac = decimalToSimplifiedFraction('0.375');
  assert.equal(frac.ok, true);
  if (frac.ok) {
    assert.equal(frac.data.num, 3);
    assert.equal(frac.data.den, 8);
  }

  // Proportion (direct & inverse)
  const dirProp = solveProportion({mode: 'direct', a: '3', b: '4', c: '9', d: '', solveFor: 'd'});
  assert.equal(dirProp.ok, true);
  if (dirProp.ok) assert.equal(dirProp.data.value, 12);
  const invProp = solveProportion({mode: 'inverse', a: '4', b: '6', c: '8', d: '', solveFor: 'd'});
  assert.equal(invProp.ok, true);
  if (invProp.ok) assert.equal(invProp.data.value, 3);

  // Averages & Weighted Avg & Std Dev
  const avg = calcAverageSet('2, 4, 4, 4, 5, 5, 7, 9');
  assert.equal(avg.ok, true);
  if (avg.ok) {
    assert.equal(avg.data.mean, 5);
    assert.equal(avg.data.median, 4.5);
    assert.deepEqual(avg.data.modes, [4]);
    assert.equal(avg.data.range, 7);
  }
  const wAvg = calcWeightedAverage([{value: '90', weight: '2'}, {value: '80', weight: '3'}]);
  assert.equal(wAvg.ok, true);
  if (wAvg.ok) assert.equal(wAvg.data.weightedMean, 84);
  const sd = calcStatsSummary('2, 4, 4, 4, 5, 5, 7, 9');
  assert.equal(sd.ok, true);
  if (sd.ok) assert.ok(Math.abs(sd.data.popStdDev - 2) < 1e-9);

  // Deterministic seeded RNG
  const r1 = generateRandomNumbers({min: 1, max: 100, count: 5, mode: 'integer', decimals: 2, seed: 'alpha-42'});
  const r2 = generateRandomNumbers({min: 1, max: 100, count: 5, mode: 'integer', decimals: 2, seed: 'alpha-42'});
  assert.equal(r1.ok, true);
  assert.deepEqual(r1, r2);

  // Primes, Range, Factors, GCD/LCM, Factorial, Powers, Logs
  const pNeg = analyzeIntegerPrimality('-7');
  assert.equal(pNeg.ok && !pNeg.data.isPrime, true);
  const pOne = analyzeIntegerPrimality('1');
  assert.equal(pOne.ok && pOne.data.classification === 'Unit (1)', true);
  const p97 = analyzeIntegerPrimality('97');
  assert.equal(p97.ok && p97.data.isPrime, true);

  const pRange = generatePrimesRange(10, 30);
  assert.equal(pRange.ok, true);
  if (pRange.ok) assert.deepEqual(pRange.data.primes, [11, 13, 17, 19, 23, 29]);

  const fac = findAllFactors('12');
  assert.equal(fac.ok, true);
  if (fac.ok) assert.deepEqual(fac.data.factors, [1, 2, 3, 4, 6, 12]);

  const gl = calcGcdLcmBig('24 36 60');
  assert.equal(gl.ok, true);
  if (gl.ok) {
    assert.equal(gl.data.gcd, '12');
    assert.equal(gl.data.lcm, '360');
  }

  const fact = calcFactorialStrict('25');
  assert.equal(fact.ok, true);
  if (fact.ok) assert.equal(fact.data.exact, '15511210043330985984000000');

  const pr = calcPowerRoot('-8', '3', '3');
  assert.equal(pr.ok, true);
  if (pr.ok) {
    assert.equal(pr.data.power, -512);
    assert.equal(pr.data.sqrtX, null);
    assert.equal(pr.data.cbrtX, -2);
    assert.equal(pr.data.nthRoot, -2);
  }
  assert.equal(calcPowerRoot('-8', '0.5', '2').ok, false);

  const lg = calcLogarithms('1000', '10');
  assert.equal(lg.ok, true);
  if (lg.ok) assert.ok(Math.abs(lg.data.log10 - 3) < 1e-9);
  assert.equal(calcLogarithms('-5', '10').ok, false);

  // Sci notation, Base converter (negative BigInt), Strict Roman
  const sci = convertSciNotation('decToSci', '299792458', '', '', 5);
  assert.equal(sci.ok, true);
  const bHex = parseSignedBigIntInBase('-0xFF', 16);
  assert.equal(bHex.ok, true);
  if (bHex.ok) assert.equal(bHex.data, -255n);

  const rom = intToRomanStrict('1994');
  assert.equal(rom.ok && rom.data === 'MCMXCIV', true);
  assert.equal(intToRomanStrict('4000').ok, false);
  const romInt = romanToIntStrict('MCMXCIV');
  assert.equal(romInt.ok && romInt.data === 1994, true);
  assert.equal(romanToIntStrict('IIII').ok, false);
  assert.equal(romanToIntStrict('IC').ok, false);
  assert.equal(romanToIntStrict('VV').ok, false);

  // Algebra & Systems & Polynomials
  const alg = solveAlgebraicEquation('x^2 - 5x + 6 = 0');
  assert.equal(alg.ok, true);
  if (alg.ok) assert.deepEqual(alg.data.solutions, ['2', '3']);

  assert.equal(solveLinearSystem2x2(1, 1, 2, 1, 1, 5).kind, 'inconsistent');
  assert.equal(solveLinearSystem2x2(1, 1, 2, 2, 2, 4).kind, 'dependent');

  const g3 = solveGaussianSystem([
    [1, 1, 1, 6],
    [0, 2, 5, -4],
    [2, 5, -1, 27],
  ]);
  assert.equal(g3.ok, true);
  if (g3.ok && g3.data.solution) {
    assert.ok(Math.abs(g3.data.solution[0] - 5) < 1e-6);
    assert.ok(Math.abs(g3.data.solution[1] - 3) < 1e-6);
    assert.ok(Math.abs(g3.data.solution[2] + 2) < 1e-6);
  }

  const p1 = parsePolynomialExpr('x + 1');
  const p2 = parsePolynomialExpr('x - 1');
  assert.equal(p1.ok && p2.ok, true);
  if (p1.ok && p2.ok) {
    const prod = combinePolynomials(p1.data, p2.data, 'mul');
    assert.equal(formatPolynomialExpr(prod), 'x^2 − 1');
    assert.equal(evalPolynomialExpr(prod, 3), 8);
  }

  // Ambiguous SSA triangle yielding 2 solutions: a = 7, b = 10, A = 30 deg
  const ssa = solveTriangleGeneral({caseType: 'SSA', v1: 7, v2: 10, v3: 30, angleUnit: 'deg'});
  assert.equal(ssa.ok, true);
  if (ssa.ok) assert.equal(ssa.data.solutions.length, 2);

  // 3x3 Matrix det & inverse
  const mat = [
    [2, 1, 0],
    [1, 2, 1],
    [0, 1, 2],
  ];
  assert.ok(Math.abs(matrixDeterminant(mat) - 4) < 1e-9);
  const inv = matrixInverse(mat);
  assert.ok(inv !== null);
  if (inv) {
    const prod = multiplyMatrices(mat, inv);
    assert.equal(prod.ok, true);
    if (prod.ok) assert.ok(Math.abs(prod.data[0][0] - 1) < 1e-9 && Math.abs(prod.data[0][1]) < 1e-9);
  }
});

test('Suite 03 Engines: counters, cleaners, codecs, encodings, formatters, and speech prep', () => {
  const wc = analyzeWordsMetrics('Hello world!\nSecond line.');
  assert.equal(wc.words, 4);
  assert.equal(wc.lines, 2);

  const cc = analyzeCharactersDetailed('Hi 1!');
  assert.equal(cc.total, 5);
  assert.equal(cc.noSpaces, 4);
  assert.equal(cc.letters, 2);
  assert.equal(cc.digits, 1);

  assert.equal(convertTextCase('the lord of the rings', 'title'), 'The Lord of the Rings');
  assert.equal(convertTextCase('the lord of the rings', 'capitalized'), 'The Lord Of The Rings');

  assert.equal(reverseTextByMode('ab cd', 'chars'), 'dc ba');
  assert.equal(reverseTextByMode('one two', 'words'), 'two one');
  assert.equal(reverseTextByMode('line1\nline2', 'lines'), 'line2\nline1');

  const dd = deduplicateLines('A\na\n  a  \nB', {caseSensitive: false, trimComparison: true});
  assert.equal(dd.output, 'A\nB');
  assert.equal(dd.removedCount, 2);

  const sorted = sortTextLines('10\n2\n1', 'num-asc', false);
  assert.equal(sorted.output, '1\n2\n10');

  const cleaned = cleanTextSelective('  hi\u200B  there \n\n\u00A0end ', {
    trimLines: true,
    collapseSpaces: true,
    removeBlankLines: true,
    removeZeroWidth: true,
    normalizeNbsp: true,
  });
  assert.equal(cleaned.output, 'hi there\nend');
  assert.equal(cleaned.removedInvisible, 2);

  assert.equal(convertToSlug('Café & Résumé 2026!'), 'cafe-resume-2026');

  // UTF-8 binary & hex round-trip + errors
  const bin = textToBinaryUtf8('A€');
  const binBack = binaryUtf8ToText(bin);
  assert.equal(binBack.ok && binBack.data === 'A€', true);
  assert.equal(binaryUtf8ToText('1010').ok, false);

  const hex = textToHexUtf8('Café');
  const hexBack = hexUtf8ToText(hex);
  assert.equal(hexBack.ok && hexBack.data === 'Café', true);
  assert.equal(hexUtf8ToText('ZZZZ').ok, false);

  // Strict 7-bit ASCII rejects non-ASCII
  assert.equal(textToAsciiStrict('ABC').ok, true);
  assert.equal(textToAsciiStrict('Café').ok, false);
  const asciiDec = asciiCodesToText('65 66 67', 10);
  assert.equal(asciiDec.ok && asciiDec.data === 'ABC', true);

  // Unicode inspector
  const u = inspectUnicodeText('AΩ');
  assert.equal(u[1].hex, 'U+03A9');

  // URL, HTML entities, Base64
  assert.equal(urlCodec('%E0%A4%A', 'decode').ok, false);
  const encHtml = encodeHtmlEntities('<div "x">');
  assert.equal(encHtml, '&lt;div &quot;x&quot;&gt;');
  assert.equal(decodeHtmlEntities(encHtml), '<div "x">');

  const b64u = base64EncodeUtf8('Café?+/', true, true);
  assert.ok(!b64u.includes('='));
  const b64Back = base64DecodeUtf8(b64u, true);
  assert.equal(b64Back.ok && b64Back.data === 'Café?+/', true);

  // Morse punctuation & NATO & Binary numeric
  const morse = encodeToMorse('SOS!');
  assert.equal(decodeFromMorse(morse.encoded).decoded, 'SOS!');
  const nato = textToNatoWords('SOS 9');
  assert.equal(natoWordsToText(nato).decoded, 'SOS 9');

  const bnum = convertBinaryNumberFormat('42', 'decToBin');
  assert.equal(bnum.ok && bnum.data.binary === '101010', true);
  const bdec = convertBinaryNumberFormat('-0b101010', 'binToDec');
  assert.equal(bdec.ok && bdec.data.decimal === '-42', true);

  // Line breaks, Indent, Whitespace visualizer, Reading time, Speech script
  const lb = inspectAndConvertLineBreaks('a\r\nb\nc\rd', 'CRLF');
  assert.deepEqual(lb.counts, {lf: 1, crlf: 1, cr: 1});
  assert.equal(lb.output, 'a\r\nb\r\nc\r\nd');

  assert.equal(formatIndentation('a\nb\nc', 'indent', 'spaces', 2, 2, 2), 'a\n  b\nc');

  const ws = visualizeWhitespaceChars('a \tb\u200B');
  assert.deepEqual(ws.counts, {spaces: 1, tabs: 1, nbsp: 0, zeroWidth: 1, cr: 0, lf: 0});

  const rt = calcReadingDuration('one two three four', 120);
  assert.equal(rt.ok && rt.data.formatted === '2s', true);

  const sp = prepareSpeechScript('Hello, e.g. https://example.com.\n\nSecond paragraph.', {
    cleanWhitespace: true,
    stripUrls: true,
    expandAbbreviations: true,
    sentencePauseMs: 400,
    paragraphPauseMs: 900,
  });
  assert.equal(sp.segments.length, 2);
  assert.ok(sp.cleanedText.includes('for example'));
  assert.ok(!sp.cleanedText.includes('https://'));
});

test('Suite 01 rejects invalid source/target units cleanly without fallback', () => {
  const badFrom = convertDimensionValue('length', '10', 'invalid_unit', 'm');
  assert.equal(badFrom.ok, false);
  const badTo = convertDimensionValue('length', '10', 'm', 'invalid_unit');
  assert.equal(badTo.ok, false);
});

test('Registry & Routing: all tools across all suites have unique IDs and explicit componentKey cases', () => {
  assert.ok(ALL_TOOLS.length >= 294);
  const seenIds = new Set<string>();
  const suitesDir = path.resolve(process.cwd(), 'src/suites');
  const suiteDirs = fs.readdirSync(suitesDir).filter((d) => d.startsWith('suite'));
  const dirContentCache = new Map<string, string>();

  const readSuiteDir = (prefix: string) => {
    if (dirContentCache.has(prefix)) return dirContentCache.get(prefix)!;
    const matchDir = suiteDirs.find((d) => d.startsWith(`${prefix}-`));
    assert.ok(matchDir, `Missing suite directory for ${prefix}`);
    const fullDir = path.join(suitesDir, matchDir);
    const files = fs.readdirSync(fullDir).filter((f) => f.endsWith('.tsx') || f.endsWith('.ts'));
    const combined = files.map((f) => fs.readFileSync(path.join(fullDir, f), 'utf8')).join('\n');
    dirContentCache.set(prefix, combined);
    return combined;
  };

  for (const t of ALL_TOOLS) {
    assert.equal(seenIds.has(t.id), false, `Duplicate tool id: ${t.id}`);
    seenIds.add(t.id);
    const prefix = t.suiteId.replace('suite-', 'suite');
    const code = readSuiteDir(prefix);
    assert.ok(
      code.includes(`'${t.componentKey}'`),
      `Missing explicit case/routing for ${t.id} (${t.componentKey}) in ${prefix}`
    );
  }
});
