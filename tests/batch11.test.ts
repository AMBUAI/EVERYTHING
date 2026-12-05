import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {TOOLS_BATCH_11} from '../src/registry/toolsBatch11.ts';
import {ALL_TOOLS, getBatchTools} from '../src/registry/toolsRegistry.ts';
import {encryptJsonWithPassphrase, decryptJsonWithPassphrase} from '../src/storage/db.ts';
import {
  compareTimeZones,
  findMeetingOverlapSlots,
  getZoneOffsetMinutes,
  localWallTimeToUtcMs,
} from '../src/utils/timezoneService.ts';
import {
  buildMotionCsv,
  computeBubbleTiltAngles,
  computeProtractorAngles,
  computeRulerPxPerMm,
  computeShakeDelta,
  estimateRefreshRateStats,
  inspectBrowserSensorApis,
  validateCustomVibratePattern,
} from '../src/suites/suite13-device/batch11PhoneEngines.ts';
import JSZip from 'jszip';
import {
  CURATED_CONJUGATIONS,
  CURATED_GRAMMAR_GUIDES,
} from '../src/suites/suite03-text/batch11LangData.ts';
import {
  compareTranslationsDiff,
  detectLanguageAndScript,
  exportBilingualDocxBytes,
  exportBilingualPdf,
  formatBidiMixedText,
  inspectUnicodeCharacters,
  normaliseMultilingualText,
  parseGlossaryImport,
  parseSubtitleFile,
  serializeSubtitleFile,
  translateTextViaService,
  transliterateText,
  validateTranslationEndpointUrl,
} from '../src/suites/suite03-text/batch11LangEngines.ts';
import {
  analyseHumidityComfort,
  ASTRONOMY_EVENTS_2025_2027,
  buildLunarMonthCalendar,
  calcDewPointMagnus,
  calcHeatIndexChecked,
  calcMoonPhaseDetails,
  calcMoonriseMoonsetLocal,
  calcSolarDayMetrics,
  calcWindChillChecked,
  convertWeatherUnit,
  decodeWmoWeatherCode,
} from '../src/suites/suite25-environment/batch11SkyEngines.ts';
import {
  analyseSupplyInventory,
  buildEmergencySmsText,
  EMERGENCY_NUMBERS,
  exportSafetyPackPdf,
  FIRST_AID_GUIDES,
  isVerificationStale,
  lookupEmergencyNumbers,
  sanitizeMailtoHref,
  sanitizeSmsHref,
  sanitizeTelHref,
} from '../src/suites/suite21-contacts/batch11SafetyEngines.ts';

test('Batch 11 Registry & Routing: >= 1,290 total tools, 100 Batch 11 tools (#1001..#1100), explicit suite routes & security hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 1290);
  const b11 = getBatchTools('batch-11');
  assert.equal(b11.length, 100);
  assert.equal(TOOLS_BATCH_11.length, 100);
  assert.equal(b11[0].batchNumber, '1001');
  assert.equal(b11[b11.length - 1].batchNumber, '1100');

  const nums = new Set(b11.map((t) => Number(t.batchNumber)));
  for (let n = 1001; n <= 1100; n++) {
    assert.ok(nums.has(n), `Missing Batch 11 tool #${n}`);
  }

  // Verify Batches 01-10 remain preserved
  for (let b = 1; b <= 10; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Existing batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length);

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

  for (const t of b11) {
    const code = readSuite(t.suiteId);
    assert.ok(
      code.includes(`'${t.componentKey}'`),
      `Tool ${t.id} (${t.componentKey}) missing explicit branch in ${t.suiteId}`
    );
  }

  // Verify search discovers Batch 11 tools across all 4 suites
  assert.ok(searchTools({query: 'bubble level'}).some((t) => t.id === 'b11-1001-bubble-level'));
  assert.ok(searchTools({query: 'language translator'}).some((t) => t.id === 'b11-1026-language-translator'));
  assert.ok(searchTools({query: 'sunrise and sunset'}).some((t) => t.id === 'b11-1062-sunrise-sunset-calculator'));
  assert.ok(searchTools({query: 'emergency and safety dashboard'}).some((t) => t.id === 'b11-1100-emergency-safety-dashboard'));

  // Security & hygiene audit across all Batch 11 files
  const batch11Files = [
    'src/registry/toolsBatch11.ts',
    'src/utils/timezoneService.ts',
    'src/suites/suite13-device/batch11PhoneEngines.ts',
    'src/suites/suite13-device/batch11PhonePartA.tsx',
    'src/suites/suite13-device/batch11PhonePartB.tsx',
    'src/suites/suite03-text/batch11LangData.ts',
    'src/suites/suite03-text/batch11LangEngines.ts',
    'src/suites/suite03-text/batch11LangPartA.tsx',
    'src/suites/suite03-text/batch11LangPartB.tsx',
    'src/suites/suite25-environment/batch11SkyEngines.ts',
    'src/suites/suite25-environment/batch11SkyPartA.tsx',
    'src/suites/suite25-environment/batch11SkyPartB.tsx',
    'src/suites/suite21-contacts/batch11SafetyEngines.ts',
    'src/suites/suite21-contacts/batch11SafetyPartA.tsx',
    'src/suites/suite21-contacts/batch11SafetyPartB.tsx',
  ];
  const banned = ['eval(', 'new Function', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert(', 'window.open('];
  for (const rel of batch11Files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    for (const pat of banned) {
      assert.equal(content.includes(pat), false, `Banned pattern "${pat}" found in ${rel}`);
    }
  }
});

test('Suite 40 Physical Phone Utilities Engines (#1001–#1025): tilt zeroing, ruler calibration, protractor, motion CSV, FPS & sensors', () => {
  const level = computeBubbleTiltAngles(12.5, -3.2, 12.0, -3.0, 1.0);
  assert.equal(level.pitchDeg, 0.5);
  assert.equal(level.rollDeg, -0.2);
  assert.equal(level.isLevel, true);

  const cardCal = computeRulerPxPerMm({mode: 'credit-card', measuredPx: 428, cardAxis: 'width'});
  assert.equal(cardCal.ok, true);
  if (cardCal.ok) {
    assert.equal(cardCal.calibrated, true);
    assert.equal(cardCal.pxPerMm, 5);
  }
  const badCal = computeRulerPxPerMm({mode: 'known-length', measuredPx: 10, knownValue: 50, knownUnit: 'mm'});
  assert.equal(badCal.ok, false);

  const ang = computeProtractorAngles(350, 35);
  assert.equal(ang.clockwiseDeg, 45);
  assert.equal(ang.acuteOrObtuseDeg, 45);

  assert.equal(computeShakeDelta(3, 4, 0), 5);
  const csv = buildMotionCsv([
    {
      timestampIso: '2026-10-01T12:00:00.000Z',
      elapsedMs: 120,
      ax: 0.1234,
      ay: null,
      az: 9.81,
      rotAlpha: null,
      rotBeta: 1.5,
      rotGamma: 0,
      orientAlpha: 180,
      orientBeta: null,
      orientGamma: 2,
    },
  ]);
  assert.ok(csv.includes('unavailable'));
  assert.ok(csv.includes('0.1234'));

  const fps = estimateRefreshRateStats([0, 16.67, 33.34, 50.01, 66.68]);
  assert.equal(Math.round(fps.estimatedFps), 60);

  const apis = inspectBrowserSensorApis({}, {});
  assert.ok(apis.length >= 8);
  assert.ok(apis.every((a) => a.apiPresent === false));

  assert.equal(validateCustomVibratePattern('100,50,200').ok, true);
  assert.equal(validateCustomVibratePattern('-5,200').ok, false);
});

test('Suite 41 Translation & Language Intelligence Engines (#1026–#1050): endpoint validation, offline honesty, script/lang detect, transliteration, bidi, SRT/VTT & PDF', async () => {
  assert.equal(validateTranslationEndpointUrl('https://translate.example.org/translate').ok, true);
  assert.equal(validateTranslationEndpointUrl('http://localhost:5000/translate').ok, true);
  assert.equal(validateTranslationEndpointUrl('http://public.example.org/translate').ok, false);

  // Explicit failure when offline and no browser on-device Translator API
  const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {onLine: false},
  });
  const offlineRes = await translateTextViaService({
    text: 'Hello world',
    sourceLang: 'en',
    targetLang: 'es',
    mode: 'auto',
  });
  if (origNav) Object.defineProperty(globalThis, 'navigator', origNav);
  assert.equal(offlineRes.ok, false);
  if (!offlineRes.ok) assert.equal(offlineRes.reason, 'offline-no-model');

  const ruDet = detectLanguageAndScript('Привет мир, это тест кириллицы.');
  assert.equal(ruDet.dominantScript, 'Cyrillic');
  assert.equal(ruDet.topLanguageCode, 'ru');

  const esDet = detectLanguageAndScript('Hola, ¿cómo estás? Muchas gracias por la ayuda.');
  assert.equal(esDet.dominantScript, 'Latin');
  assert.equal(esDet.topLanguageCode, 'es');

  const shortDet = detectLanguageAndScript('Hi');
  assert.ok(shortDet.shortTextWarning !== null);

  assert.equal(transliterateText('Москва', 'cyrillic-to-latin'), 'Moskva');
  assert.equal(transliterateText('Αθήνα', 'greek-to-latin'), 'Athina');
  assert.equal(transliterateText('नमस्ते', 'devanagari-to-latin'), 'namaste');
  assert.equal(transliterateText('さくら', 'kana-to-romaji'), 'sakura');

  const diff = compareTranslationsDiff('Hello world', 'Hello brave world');
  assert.ok(diff.some((p) => p.added && p.value.includes('brave')));

  const norm = normaliseMultilingualText('  café\u0301   “quote”  ', 'NFC', {collapseSpaces: true, normalizeQuotes: true});
  assert.ok(norm.includes('"quote"'));

  const bidi = formatBidiMixedText('مرحبا 2026', 'rtl-isolate');
  assert.ok(bidi.startsWith('\u2067') && bidi.endsWith('\u2069'));

  const chars = inspectUnicodeCharacters('Aअ');
  assert.equal(chars[0].codePointHex, 'U+0041');
  assert.equal(chars[1].scriptGuess, 'Devanagari');

  const srt = '1\n00:00:01,000 --> 00:00:03,000\nHello world!\n\n2\n00:00:04,000 --> 00:00:06,500\nSecond cue.';
  const parsed = parseSubtitleFile(srt);
  assert.equal(parsed.format, 'srt');
  assert.equal(parsed.cues.length, 2);
  assert.equal(parsed.cues[0].timecodeLine, '00:00:01,000 --> 00:00:03,000');
  const roundTrip = serializeSubtitleFile(parsed);
  assert.ok(roundTrip.includes('00:00:04,000 --> 00:00:06,500'));

  const biPdf = await exportBilingualPdf({
    title: 'Sample Bilingual Export',
    sourceLang: 'en',
    targetLang: 'es',
    pairs: [{original: 'Good morning', translated: 'Buenos días'}],
  });
  assert.ok(biPdf.byteLength > 400);

  // #1048 Parallel DOCX OOXML generation
  const docxBytes = await exportBilingualDocxBytes({
    title: 'Dual Contract & Notes',
    sourceLang: 'en',
    targetLang: 'fr',
    pairs: [{original: 'Terms & Conditions', translated: 'Conditions générales'}],
  });
  assert.equal(docxBytes[0], 0x50); // 'P'
  assert.equal(docxBytes[1], 0x4b); // 'K'
  const loadedDocx = await JSZip.loadAsync(docxBytes);
  const docXml = await loadedDocx.file('word/document.xml')?.async('string');
  assert.ok(docXml && docXml.includes('Terms &amp; Conditions') && docXml.includes('Conditions générales'));

  // #1049 Glossary JSON & CSV import parsing
  const jsonTerms = parseGlossaryImport(
    JSON.stringify([{sourceTerm: 'API key', targetTerm: 'clave API', context: 'security', notes: 'keep literal'}]),
    'en',
    'es'
  );
  assert.equal(jsonTerms.length, 1);
  assert.equal(jsonTerms[0].sourceTerm, 'API key');
  assert.equal(jsonTerms[0].notes, 'keep literal');

  const csvTerms = parseGlossaryImport(
    'sourceTerm,targetTerm,sourceLang,targetLang,context,notes\n"Hello, world","Hola, mundo",en,es,greeting,"Preserve comma"',
    'en',
    'es'
  );
  assert.equal(csvTerms.length, 1);
  assert.equal(csvTerms[0].sourceTerm, 'Hello, world');
  assert.equal(csvTerms[0].targetTerm, 'Hola, mundo');
  assert.equal(csvTerms[0].notes, 'Preserve comma');

  // #1036 & #1037 Curated conjugation moods & grammar partsOfSpeech/cases
  assert.ok(CURATED_CONJUGATIONS.some((c) => Boolean(c.moodsSummary)));
  assert.ok(CURATED_GRAMMAR_GUIDES.every((g) => g.partsOfSpeech.length > 0 && g.cases.length > 0));
});

test('Suite 42 Weather, Sky & Timezone Engines (#1051–#1075): domain-checked weather math, NOAA solar/polar, Meeus lunar & DST timezones', () => {
  assert.equal(decodeWmoWeatherCode(95), 'Thunderstorm');

  const dp = calcDewPointMagnus(25, 60);
  assert.equal(dp.ok, true);
  if (dp.ok) assert.ok(dp.dewPointC > 16 && dp.dewPointC < 17.5);

  const comfort = analyseHumidityComfort(24, 55);
  assert.equal(comfort.ok, true);

  // Heat Index valid vs outside domain
  const hiOut = calcHeatIndexChecked(20, 50);
  assert.equal(hiOut.ok, true);
  if (hiOut.ok) assert.equal(hiOut.inDomain, false);

  const hiIn = calcHeatIndexChecked(32, 70);
  assert.equal(hiIn.ok, true);
  if (hiIn.ok) {
    assert.equal(hiIn.inDomain, true);
    assert.ok(hiIn.heatIndexC > 38);
  }

  // Wind chill valid vs outside domain
  const wcOut = calcWindChillChecked(15, 20);
  assert.equal(wcOut.ok, true);
  if (wcOut.ok) assert.equal(wcOut.inDomain, false);

  const wcIn = calcWindChillChecked(0, 25);
  assert.equal(wcIn.ok, true);
  if (wcIn.ok) {
    assert.equal(wcIn.inDomain, true);
    assert.ok(wcIn.windChillC < -5);
  }

  assert.equal(Math.round(convertWeatherUnit('temperature', 100, '°C', '°F')), 212);

  // NOAA solar normal & polar cases
  const eq = calcSolarDayMetrics({lat: 0, lon: 0, dateYmd: '2026-03-20', tz: 'UTC'});
  assert.equal(eq.ok, true);
  if (eq.ok) {
    assert.equal(eq.report.polarState, 'normal');
    assert.ok(eq.report.dayLengthHours > 11.9 && eq.report.dayLengthHours < 12.3);
  }
  const polarDay = calcSolarDayMetrics({lat: 78.22, lon: 15.65, dateYmd: '2026-06-21', tz: 'Arctic/Longyearbyen'});
  assert.equal(polarDay.ok, true);
  if (polarDay.ok) assert.equal(polarDay.report.polarState, 'polar-day');

  // Meeus Lunar Phase, Calendar, and Moonrise/Moonset skipping dates
  const moon = calcMoonPhaseDetails('2026-05-01');
  assert.ok(moon.illuminationPct >= 0 && moon.illuminationPct <= 100);
  const cal = buildLunarMonthCalendar(2026, 5);
  assert.equal(cal.length, 31);
  assert.ok(cal.some((r) => r.isExactFullHighlight));
  assert.ok(cal.some((r) => r.isExactNewHighlight));

  const mr = calcMoonriseMoonsetLocal(51.5074, -0.1278, '2026-05-01', 'Europe/London');
  assert.equal(mr.ok, true);
  assert.ok(ASTRONOMY_EVENTS_2025_2027.length >= 12);

  // DST-aware IANA Timezones: New York winter UTC-5 vs summer UTC-4
  const winterNy = localWallTimeToUtcMs('2026-01-15', '12:00', 'America/New_York');
  const summerNy = localWallTimeToUtcMs('2026-07-15', '12:00', 'America/New_York');
  assert.equal(winterNy.ok, true);
  assert.equal(summerNy.ok, true);
  if (winterNy.ok && summerNy.ok) {
    assert.equal(getZoneOffsetMinutes(winterNy.utcMs, 'America/New_York'), -300);
    assert.equal(getZoneOffsetMinutes(summerNy.utcMs, 'America/New_York'), -240);
  }

  const cmp = compareTimeZones(Date.UTC(2026, 6, 15, 22, 0, 0), 'UTC', ['Asia/Tokyo']);
  assert.equal(cmp[0].dayDelta, 1);

  const overlap = findMeetingOverlapSlots({
    dateYmd: '2026-07-15',
    zones: ['America/New_York', 'Europe/London'],
    workStartHour: 9,
    workEndHour: 17,
    durationMinutes: 60,
  });
  assert.equal(overlap.ok, true);
  if (overlap.ok) {
    assert.ok(overlap.slots.some((s) => s.inWorkingHoursAll && s.utcHour === 14));
  }
});

test('Suite 43 Emergency & Personal Safety Engines (#1076–#1100): verified numbers, inventory flags, sanitized links, AES-GCM & PDF', async () => {
  assert.ok(EMERGENCY_NUMBERS.length >= 40);
  const jp = lookupEmergencyNumbers('Japan');
  assert.equal(jp[0].police, '110');
  assert.equal(jp[0].ambulance, '119');
  assert.equal(lookupEmergencyNumbers('AtlantisUnknown').length, 0);

  assert.ok(FIRST_AID_GUIDES.length >= 6);

  const inv = analyseSupplyInventory(
    [
      {id: '1', name: 'Water', category: 'Water', qty: 4, minTarget: 10, expiryYmd: '2027-01-01', location: 'Shelf'},
      {id: '2', name: 'Saline', category: 'Med', qty: 2, minTarget: 2, expiryYmd: '2026-01-01', location: 'Kit'},
      {id: '3', name: 'Gauze', category: 'Med', qty: 0, minTarget: 4, expiryYmd: '2028-01-01', location: 'Kit'},
      {id: '4', name: 'Bars', category: 'Food', qty: 6, minTarget: 6, expiryYmd: '2026-10-15', location: 'Shelf'},
    ],
    '2026-10-01'
  );
  assert.equal(inv.lowStock.length, 1);
  assert.equal(inv.expired.length, 1);
  assert.equal(inv.missing.length, 1);
  assert.equal(inv.expiringSoon.length, 1);

  assert.equal(sanitizeTelHref('+1 (555) 010-9999'), 'tel:+1(555)010-9999');
  assert.equal(sanitizeTelHref('javascript:alert(1)'), null);
  assert.ok(sanitizeSmsHref('112', 'Need help')?.startsWith('sms:112?body='));
  assert.equal(sanitizeMailtoHref('safe@example.com'), 'mailto:safe@example.com');
  assert.equal(sanitizeMailtoHref('bad-email'), null);

  const msg = buildEmergencySmsText({
    presetTitle: 'Need Assistance',
    customNote: 'Flat tyre on Highway 1',
    coordsText: '37.77490, -122.41940',
  });
  assert.ok(msg.includes('Highway 1') && msg.includes('37.77490'));

  assert.equal(isVerificationStale('2024-01-01', '2026-10-01'), true);
  assert.equal(isVerificationStale('2026-08-01', '2026-10-01'), false);

  // AES-256-GCM incident/medical payload roundtrip
  const secretPayload = {incident: 'Test private log', count: 1};
  const encrypted = await encryptJsonWithPassphrase(secretPayload, 'StrongPass!23');
  const decrypted = await decryptJsonWithPassphrase<typeof secretPayload>(encrypted, 'StrongPass!23');
  assert.deepEqual(decrypted, secretPayload);

  const pdfBytes = await exportSafetyPackPdf('HOME EMERGENCY PLAN', [
    {heading: 'Contacts', lines: ['ICE: Alex +1 555-0100']},
  ]);
  assert.ok(pdfBytes.byteLength > 400);
});
