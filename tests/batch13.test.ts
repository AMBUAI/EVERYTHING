import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {TOOLS_BATCH_13} from '../src/registry/toolsBatch13.ts';
import {ALL_TOOLS, getBatchTools, getToolById} from '../src/registry/toolsRegistry.ts';
import {
  buildChordNotes,
  buildMusicXmlDocument,
  calculateMusicInterval,
  computeTapTempoStats,
  detectPitchFromPcmBuffer,
  estimateStringTension,
  frequencyToNoteInfo,
  getScaleNotes,
  identifyChordsFromNotes,
  KEY_SIGNATURES,
  midiToFrequencyHz,
  noteToFrequencyInfo,
  noteToMidi,
  transposeChordSheet,
} from '../src/suites/suite06-audio/batch13MusicTheoryEngines.ts';
import {
  calculateCricketRunRates,
  calculateCyclingPerformance,
  calculateRaceSplits,
  calculateRiegelProjection,
  calculateSwimmingPace,
  computeLeagueStandings,
  computeRoundRobinStandings,
  createInitialBadmintonState,
  createInitialTableTennisState,
  createInitialTennisState,
  createInitialVolleyballState,
  detectScheduleConflicts,
  evaluateHighJumpCompetition,
  evaluateLongJumpCompetition,
  generateRoundRobinFixtures,
  generateSingleEliminationBracket,
  parseCricketOvers,
  scoreBadmintonPoint,
  scoreTableTennisPoint,
  scoreTennisPoint,
  scoreVolleyballPoint,
  summarizeCricketCareer,
  summarizeTrainingLoad,
  updateBracketMatchScore,
} from '../src/suites/suite17-health/batch13SportsEngines.ts';
import {
  computeCoordinateBearing,
  computeCoordinateDistance,
  computeCoordinatePathSegments,
  computeDestinationCoordinate,
  computeSphericalCentroid,
  computeSphericalPolygonArea,
  csvRowsToGeoJson,
  decodeGeohash,
  decodePlusCode,
  encodeGeohash,
  encodePlusCode,
  extractGeoJsonFeatures,
  formatCoordinateFormats,
  geoJsonToCsvString,
  latLonToUtm,
  parseFlexibleCoordinateAxis,
  pointInRing,
  utmToLatLon,
  validateGeospatialText,
} from '../src/suites/suite18-travel/batch13GisEngines.ts';
import {
  analyzeSigFigs,
  balanceChemicalEquation,
  buildSerialDilutionSeries,
  calculateExperimentalError,
  computeCombinedUncertainty,
  computeLimitingReactant,
  computeReplicateStats,
  computeStoichiometryFromBalanced,
  convertLabTemperature,
  convertSiPrefix,
  fitScientificRegression,
  parseHydrateFormula,
  propagateBinaryUncertainty,
  propagatePowerUncertainty,
  roundToSigFigs,
  sigFigArithmetic,
  solveDilutionC1V1,
  solvePhPoh,
} from '../src/suites/suite23-engineering/batch13LabEngines.ts';

test('Batch 13 Registry & Routing: >= 1,487 total tools, 97 new Batch 13 tools (3 exact overlaps omitted), explicit suite routes & security hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 1487);
  const b13 = getBatchTools('batch-13');
  assert.equal(b13.length, 97);
  assert.equal(TOOLS_BATCH_13.length, 97);

  const omitted = new Set([1247, 1266, 1279]);
  const nums = new Set(b13.map((t) => Number(t.batchNumber)));
  for (let n = 1201; n <= 1300; n++) {
    if (omitted.has(n)) {
      assert.equal(nums.has(n), false, `Overlapping tool #${n} should not be duplicated`);
    } else {
      assert.ok(nums.has(n), `Missing Batch 13 tool #${n}`);
    }
  }

  // Confirm covered existing target tools exist for cross-links
  assert.ok(getToolById('b6-512-running-pace'));
  assert.ok(getToolById('math-statistics'));
  assert.ok(getToolById('math-std-dev'));
  assert.ok(ALL_TOOLS.some((t) => t.batchNumber === '1136'));

  for (let b = 1; b <= 12; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Existing batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length);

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

  for (const t of b13) {
    const code = readSuite(t.suiteId);
    assert.ok(
      code.includes(`'${t.componentKey}'`),
      `Tool ${t.id} (${t.componentKey}) missing explicit branch in ${t.suiteId}`
    );
  }

  // Search discovers representative Batch 13 tools across Suites 48-51
  assert.ok(searchTools({query: 'circle of fifths'}).some((t) => t.id === 'b13-1206-circle-of-fifths-explorer'));
  assert.ok(searchTools({query: 'geohash'}).some((t) => t.id === 'b13-1244-geohash-encoder-decoder'));
  assert.ok(searchTools({query: 'high jump'}).some((t) => t.id === 'b13-1270-high-jump-competition-tracker'));
  assert.ok(searchTools({query: 'chemical equation balancer'}).some((t) => t.id === 'b13-1287-chemical-equation-balancer'));

  // Security & hygiene audit across all Batch 13 files
  const batch13Files = [
    'src/registry/toolsBatch13.ts',
    'src/suites/suite06-audio/batch13MusicTheoryEngines.ts',
    'src/suites/suite06-audio/batch13MusicPartA.tsx',
    'src/suites/suite06-audio/batch13MusicPartB.tsx',
    'src/suites/suite18-travel/batch13GisEngines.ts',
    'src/suites/suite18-travel/batch13GisPartA.tsx',
    'src/suites/suite18-travel/batch13GisPartB.tsx',
    'src/suites/suite17-health/batch13SportsEngines.ts',
    'src/suites/suite17-health/batch13SportsPartA.tsx',
    'src/suites/suite17-health/batch13SportsPartB.tsx',
    'src/suites/suite23-engineering/batch13LabEngines.ts',
    'src/suites/suite23-engineering/batch13LabPartA.tsx',
    'src/suites/suite23-engineering/batch13LabPartB.tsx',
  ];
  const banned = ['eval(', 'new Function', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert(', 'window.open('];
  for (const rel of batch13Files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    for (const pat of banned) {
      assert.equal(content.includes(pat), false, `Banned pattern "${pat}" found in ${rel}`);
    }
  }
});

test('Suite 48 Music Theory Engines (#1201–#1225): 12-TET pitch, scales, chords, transposition, tension, pitch PCM, MusicXML', () => {
  assert.equal(noteToMidi('C', 4), 60);
  assert.equal(noteToMidi('A', 4), 69);

  const a4 = noteToFrequencyInfo('A', 4, 440);
  assert.ok(a4.ok);
  assert.ok(Math.abs(a4.frequencyHz - 440) < 1e-6);

  const a4Baroque = noteToFrequencyInfo('A', 4, 432);
  assert.ok(a4Baroque.ok);
  assert.ok(Math.abs(a4Baroque.frequencyHz - 432) < 1e-6);

  const nearC4 = frequencyToNoteInfo(261.6256, 440);
  assert.ok(nearC4.ok);
  assert.equal(nearC4.label, 'C4');
  assert.ok(Math.abs(nearC4.cents) < 0.2);

  const dDorian = getScaleNotes('D', 'dorian');
  assert.deepEqual(dDorian.notes, ['D', 'E', 'F', 'G', 'A', 'B', 'C']);

  const maj7 = buildChordNotes('C', 'maj7', 4);
  assert.deepEqual(maj7.notes, ['C', 'E', 'G', 'B']);

  const identified = identifyChordsFromNotes(['E', 'G', 'C']);
  assert.ok(identified.some((m) => m.symbol === 'C/E'));

  assert.equal(KEY_SIGNATURES.find((k) => k.major === 'D')?.count, 2);
  assert.equal(KEY_SIGNATURES.find((k) => k.major === 'Bb')?.count, -2);

  const tritone = calculateMusicInterval(60, 66);
  assert.equal(tritone.semitones, 6);
  assert.equal(tritone.direction, 'Ascending');

  const p5 = calculateMusicInterval(60, 67);
  assert.equal(p5.simpleName, 'Perfect 5th');
  assert.equal(p5.inversionName, 'Perfect 4th');

  const transposed = transposeChordSheet('C G Am F/C', 2, false);
  assert.equal(transposed, 'D A Bm G/D');

  const tap = computeTapTempoStats([0, 500, 1000, 1500, 2000]);
  assert.equal(tap.bpm, 120);
  assert.equal(tap.stabilityPct, 100);

  const tension = estimateStringTension({
    scaleLengthInches: 25.5,
    gaugeInches: 0.010,
    frequencyHz: midiToFrequencyHz(64, 440), // E4
    wound: false,
  });
  assert.ok(tension.tensionLbs > 12 && tension.tensionLbs < 20);

  // Synthetic pure 440 Hz sine wave PCM buffer -> detects ~440 Hz
  const sr = 44100;
  const buf = new Float32Array(2048);
  for (let i = 0; i < buf.length; i++) {
    buf[i] = 0.4 * Math.sin((2 * Math.PI * 440 * i) / sr);
  }
  const detected = detectPitchFromPcmBuffer(buf, sr);
  assert.ok(detected !== null);
  assert.ok(Math.abs(detected.hz - 440) < 2);

  const xml = buildMusicXmlDocument({
    title: 'Test & Etude',
    composer: 'Tester',
    tempoBpm: 120,
    timeBeats: 4,
    timeBeatType: 4,
    notes: [{step: 'C', octave: 4, durationQuarters: 1, chordSymbol: 'Cmaj7'}],
  });
  assert.ok(xml.includes('<score-partwise version="3.1">'));
  assert.ok(xml.includes('Test &amp; Etude'));
});

test('Suite 49 Mapping & GIS Engines (#1226–#1250, excl. #1247): Haversine, UTM, Spherical Polygon, Antimeridian Centroid, Geohash & Plus Code', () => {
  // NYC (40.7128, -74.0060) to London (51.5074, -0.1278) ~ 5570 km
  const dist = computeCoordinateDistance(40.7128, -74.0060, 51.5074, -0.1278);
  assert.ok(dist.ok);
  assert.ok(dist.km > 5550 && dist.km < 5590);

  const bear = computeCoordinateBearing(0, 0, 0, 10);
  assert.ok(bear.ok);
  assert.equal(bear.initialBearingDeg, 90);
  assert.equal(bear.cardinal, 'E');

  const dest = computeDestinationCoordinate(0, 0, 90, 111.195);
  assert.ok(dest.ok);
  assert.ok(Math.abs(dest.lat) < 0.01 && Math.abs(dest.lon - 1.0) < 0.02);

  const fmt = formatCoordinateFormats(37.7749, -122.4194);
  assert.ok(fmt.ok);
  assert.ok(fmt.dms.includes('N') && fmt.dms.includes('W'));
  assert.ok(Math.abs((parseFlexibleCoordinateAxis("37° 46' 29.64\" N", 'lat') ?? 0) - 37.7749) < 0.001);
  assert.equal(parseFlexibleCoordinateAxis("10° 65' 00\" N", 'lat'), null);

  const u = latLonToUtm(48.8566, 2.3522);
  assert.ok(u.ok);
  assert.equal(u.zoneNum, 31);
  const back = utmToLatLon(u.easting, u.northing, u.zoneNum, u.hemisphere);
  assert.ok(back.ok);
  assert.ok(Math.abs(back.lat - 48.8566) < 0.001 && Math.abs(back.lon - 2.3522) < 0.001);

  const square = [
    {lat: 0, lon: 0},
    {lat: 0, lon: 1},
    {lat: 1, lon: 1},
    {lat: 1, lon: 0},
  ];
  const area = computeSphericalPolygonArea(square);
  assert.ok(area.ok);
  assert.equal(area.selfIntersecting, false);
  assert.ok(area.areaKm2 > 12200 && area.areaKm2 < 12500);

  const bowtie = [
    {lat: 0, lon: 0},
    {lat: 1, lon: 1},
    {lat: 1, lon: 0},
    {lat: 0, lon: 1},
  ];
  const bowtieArea = computeSphericalPolygonArea(bowtie);
  assert.ok(bowtieArea.ok && bowtieArea.selfIntersecting);

  const perim = computeCoordinatePathSegments(square, true);
  assert.ok(perim.ok);
  assert.equal(perim.segmentsKm.length, 4);

  assert.equal(pointInRing(0.5, 0.5, square), 'inside');
  assert.equal(pointInRing(0, 0.5, square), 'boundary');
  assert.equal(pointInRing(2, 2, square), 'outside');

  // Antimeridian centroid: 179E and -179W -> centroid at 180 or -180, NOT 0!
  const anti = computeSphericalCentroid([
    {lat: 0, lon: 179},
    {lat: 0, lon: -179},
  ]);
  assert.ok(anti.ok);
  assert.ok(Math.abs(Math.abs(anti.lon) - 180) < 0.01);
  assert.equal(anti.crossesAntimeridianLikely, true);

  const gh = encodeGeohash(37.7749, -122.4194, 7);
  assert.ok(gh.ok);
  assert.equal(gh.neighbors.length, 8);
  const ghDec = decodeGeohash(gh.hash);
  assert.ok(ghDec.ok);
  assert.ok(Math.abs(ghDec.lat - 37.7749) < 0.01);

  const pc = encodePlusCode(51.5074, -0.1278, 10);
  assert.ok(pc.ok);
  const pcDec = decodePlusCode(pc.code);
  assert.ok(pcDec.ok);
  assert.ok(Math.abs(pcDec.lat - 51.5074) < 0.001);

  const gj = JSON.stringify({
    type: 'FeatureCollection',
    features: [{type: 'Feature', properties: {name: 'HQ'}, geometry: {type: 'Point', coordinates: [-122.4, 37.78]}}],
  });
  const ext = extractGeoJsonFeatures(gj);
  assert.ok(ext.ok && ext.bbox?.minLon === -122.4);
  const csvRes = geoJsonToCsvString(gj);
  assert.ok(csvRes.ok && csvRes.rowCount === 1);
  const conv = csvRowsToGeoJson([['37.78', '-122.4', 'HQ'], ['95', '200', 'Bad']], ['lat', 'lon', 'name'], 0, 1);
  assert.equal(conv.validCount, 1);
  assert.equal(conv.skippedRows.length, 1);

  const badVal = validateGeospatialText('{"type":"Polygon","coordinates":[[[0,0],[1,0],[1,1]]]}');
  assert.equal(badVal.valid, false);
});

test('Suite 50 Sports & Athletics Engines (#1251–#1275, excl. #1266): Brackets, Berger, Cricket overs, Racquets, High Jump, Cycling & sRPE', () => {
  // Single elimination 6 teams -> bracketSize 8, 2 BYEs auto-advanced
  const bracket = generateSingleEliminationBracket(['T1', 'T2', 'T3', 'T4', 'T5', 'T6']);
  assert.equal(bracket.bracketSize, 8);
  assert.equal(bracket.rounds.length, 3);
  assert.ok(bracket.rounds[0].some((m) => m.isBye && m.winner === 'T1'));
  const updatedRounds = updateBracketMatchScore(bracket.rounds, 0, 1, '3', '1');
  assert.ok(updatedRounds[1][0].teamB !== null);

  // Round robin odd count -> 5 teams => 5 rounds * 2 matches = 10 matches
  const rr = generateRoundRobinFixtures(['A', 'B', 'C', 'D', 'E'], 1);
  assert.equal(rr.length, 10);
  rr[0].homeScore = '2';
  rr[0].awayScore = '0';
  const rrTable = computeRoundRobinStandings(['A', 'B', 'C', 'D', 'E'], rr);
  assert.equal(rrTable[0].points, 3);

  const league = computeLeagueStandings([
    {team: 'Alpha', wins: 2, draws: 0, losses: 1, gf: 5, ga: 3},
    {team: 'Beta', wins: 2, draws: 0, losses: 1, gf: 7, ga: 3},
  ]);
  assert.equal(league[0].team, 'Beta');

  const conflicts = detectScheduleConflicts([
    {id: '1', dateYmd: '2026-08-01', timeHm: '15:00', durationMin: 90, homeTeam: 'A', awayTeam: 'B', venue: 'Pitch 1', notes: ''},
    {id: '2', dateYmd: '2026-08-01', timeHm: '16:00', durationMin: 90, homeTeam: 'A', awayTeam: 'C', venue: 'Pitch 1', notes: ''},
  ]);
  assert.equal(conflicts.length, 2); // Both venue and team overlap

  // Cricket overs validation
  assert.equal(parseCricketOvers('14.3').ok, true);
  assert.equal(parseCricketOvers('14.3').totalBalls, 87);
  assert.equal(parseCricketOvers('14.6').ok, false);
  const chase = calculateCricketRunRates({runs: 150, oversStr: '15.0', maxOvers: 20, targetRuns: 200});
  assert.ok(chase.ok);
  assert.equal(chase.crr, 10);
  assert.equal(chase.rrr, 10);
  const done = calculateCricketRunRates({runs: 201, oversStr: '19.4', maxOvers: 20, targetRuns: 200});
  assert.ok(done.ok && done.runsNeeded === 0 && done.chaseStatus === 'Target achieved');

  const career = summarizeCricketCareer([
    {id: '1', dateYmd: '2026-05-01', opponent: 'X', runsScored: 105, ballsFaced: 80, fours: 10, sixes: 3, notOut: true, oversBowled: '4.3', maidens: 0, runsConceded: 27, wickets: 2, catches: 1, stumpings: 0, runOuts: 0},
    {id: '2', dateYmd: '2026-05-05', opponent: 'Y', runsScored: 45, ballsFaced: 30, fours: 5, sixes: 1, notOut: false, oversBowled: '3.3', maidens: 1, runsConceded: 21, wickets: 1, catches: 0, stumpings: 0, runOuts: 0},
  ]);
  assert.equal(career.battingAvg, 150);
  assert.equal(career.oversBowledFormatted, '8.0');
  assert.equal(career.economy, 6);

  // Tennis state machine (4 points -> game win; 6-6 -> tiebreak)
  let t = createInitialTennisState();
  for (let i = 0; i < 4; i++) t = scoreTennisPoint(t, 'A');
  assert.equal(t.gamesA, 1);

  // Badminton 29-29 -> 30-pt cap
  let bad = createInitialBadmintonState();
  for (let i = 0; i < 29; i++) {
    bad = scoreBadmintonPoint(bad, 'A');
    bad = scoreBadmintonPoint(bad, 'B');
  }
  bad = scoreBadmintonPoint(bad, 'A');
  assert.equal(bad.gamesA, 1);

  // Volleyball sideout rotation
  let vb = createInitialVolleyballState();
  vb = scoreVolleyballPoint(vb, 'B');
  assert.equal(vb.serving, 'B');
  assert.equal(vb.rotationB, 2);

  // Table tennis 10-10 deuce 1-serve alternation
  let tt = createInitialTableTennisState();
  for (let i = 0; i < 10; i++) {
    tt = scoreTableTennisPoint(tt, 'A');
    tt = scoreTableTennisPoint(tt, 'B');
  }
  assert.equal(tt.server, 'A');
  tt = scoreTableTennisPoint(tt, 'A');
  assert.equal(tt.server, 'B');

  // Race splits exact sum invariant & Riegel projection
  const splits = calculateRaceSplits({totalDistanceKm: 10, targetSeconds: 2400, strategy: 'negative', splitKm: 1});
  assert.equal(splits.length, 10);
  assert.ok(Math.abs(splits[9].cumulativeSec - 2400) < 1e-6);
  const halfPred = calculateRiegelProjection(10000, 2400, 21097.5);
  assert.ok(halfPred > 5200 && halfPred < 5500);

  // Field events: Long Jump & High Jump countback
  const lj = evaluateLongJumpCompetition([
    {id: '1', name: 'A', attempts: [{value: 7.50, status: 'valid'}, {value: null, status: 'X'}]},
    {id: '2', name: 'B', attempts: [{value: 7.50, status: 'valid'}, {value: 7.40, status: 'valid'}]},
  ]);
  assert.equal(lj[0].name, 'B');
  assert.equal(lj[0].rank, 1);

  const hj = evaluateHighJumpCompetition([2.00, 2.05, 2.10], [
    {id: '1', name: 'J1', openingHeightIdx: 0, cells: {0: 'O', 1: 'XO', 2: 'XXX'}},
    {id: '2', name: 'J2', openingHeightIdx: 0, cells: {0: 'XO', 1: 'XO', 2: 'XXX'}},
  ]);
  assert.equal(hj[0].name, 'J1'); // Both cleared 2.05 on 2nd attempt, J1 fewer total misses below
  assert.equal(hj[0].rank, 1);
  assert.equal(hj[1].rank, 2);

  const swim = calculateSwimmingPace({distanceM: 1500, timeSec: 1200, poolLengthM: 25, css400Sec: 360, css200Sec: 170});
  assert.equal(swim.pacePer100mSec, 80);
  assert.equal(swim.poolLengths, 60);
  assert.equal(swim.cssPer100mSec, 95);

  const cyc = calculateCyclingPerformance({
    distanceKm: 40, durationSec: 3600, chainringTeeth: 52, cogTeeth: 16, wheelCircumMm: 2105,
    cadenceRpm: 90, riderKg: 70, bikeKg: 8, gradientPct: 0, wattsInput: 280,
  });
  assert.equal(cyc.speedKmh, 40);
  assert.equal(cyc.wattsPerKg, 4);
  assert.ok(cyc.estimatedSteadyWatts > 250 && cyc.estimatedSteadyWatts < 400);

  const load = summarizeTrainingLoad(
    [
      {id: '1', kind: 'b13_training_load', dateYmd: '2026-12-01', sport: 'Run', durationMin: 60, rpe: 7, srpeLoad: 420, notes: '', createdAt: 1},
      {id: '2', kind: 'b13_training_load', dateYmd: '2026-11-15', sport: 'Bike', durationMin: 90, rpe: 4, srpeLoad: 360, notes: '', createdAt: 2},
    ],
    '2026-12-02'
  );
  assert.equal(load.acute7d, 420);
  assert.equal(load.chronicWeekly28d, (420 + 360) / 4);
});

test('Suite 51 Laboratory & Scientific Research Engines (#1276–#1300, excl. #1279): Sig Figs, Uncertainty, SI Prefixes, Hydrate Mass, Rational Balancer, Regression', () => {
  assert.equal(analyzeSigFigs('0.00450').sigFigs, 3);
  assert.equal(analyzeSigFigs('1200').sigFigs, 2);
  assert.equal(analyzeSigFigs('1200.').sigFigs, 4);
  assert.equal(roundToSigFigs(0.04567, 2), '0.046');

  const sfAdd = sigFigArithmetic('12.34', '+', '1.2');
  assert.ok(sfAdd.ok && sfAdd.rounded === '13.5');
  const sfMul = sigFigArithmetic('2.50', '*', '3.1');
  assert.ok(sfMul.ok && sfMul.rounded === '7.8');

  const unc = propagateBinaryUncertainty({a: 10, ua: 0.3, b: 5, ub: 0.4, op: '+'});
  assert.ok(unc.ok && Math.abs(unc.absUncertainty - 0.5) < 1e-9);
  const pwr = propagatePowerUncertainty(2, 0.1, 3);
  assert.ok(pwr.ok && Math.abs(pwr.result - 8) < 1e-9 && Math.abs(pwr.pctUncertainty - 15) < 1e-9);

  const comb = computeCombinedUncertainty([10.0, 10.2, 9.8], 0.01, 0.05);
  assert.equal(comb.n, 3);
  assert.ok(comb.uCombined > 0);

  const err = calculateExperimentalError([9.8, 10.2], 10);
  assert.ok(err.ok && Math.abs((err.rows[0].pctError ?? 0) - 2) < 1e-9);

  const si = convertSiPrefix('5', 3, -3); // 5 km -> 5,000,000 mm
  assert.ok(si.ok && si.decimalStr === '5000000');

  const hydrate = parseHydrateFormula('CuSO4·5H2O');
  assert.ok(hydrate.ok);
  assert.equal(hydrate.counts.Cu, 1);
  assert.equal(hydrate.counts.H, 10);
  assert.equal(hydrate.counts.O, 9);
  assert.ok(Math.abs(hydrate.molarMass - 249.68) < 0.2);

  const dil = solveDilutionC1V1({solveFor: 'v1', c1: 2, c1Unit: 'M', v1: 0, v1Unit: 'mL', c2: 0.5, c2Unit: 'M', v2: 100, v2Unit: 'mL'});
  assert.ok(dil.ok && Math.abs(dil.solvedValue - 25) < 1e-9);
  const badDil = solveDilutionC1V1({solveFor: 'v1', c1: 0.2, c1Unit: 'M', v1: 0, v1Unit: 'mL', c2: 0.5, c2Unit: 'M', v2: 100, v2Unit: 'mL'});
  assert.equal(badDil.ok, false);

  const ph = solvePhPoh('H', 1e-3);
  assert.ok(ph.ok && Math.abs(ph.pH - 3) < 1e-9 && Math.abs(ph.pOH - 11) < 1e-9);

  // Exact BigInt rational Gauss-Jordan chemical equation balancer
  const bal1 = balanceChemicalEquation('Fe + O2 -> Fe2O3');
  assert.ok(bal1.ok);
  assert.equal(bal1.balancedString, '4 Fe + 3 O2 -> 2 Fe2O3');

  const bal2 = balanceChemicalEquation('KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2');
  assert.ok(bal2.ok);
  assert.equal(bal2.balancedString, '2 KMnO4 + 16 HCl -> 2 KCl + 2 MnCl2 + 8 H2O + 5 Cl2');

  const balBad = balanceChemicalEquation('H2 + O2 -> NaCl');
  assert.equal(balBad.ok, false);

  const sto = computeStoichiometryFromBalanced({equationStr: 'H2 + O2 -> H2O', refSpeciesIndex: 0, amount: 4, unit: 'mol'});
  assert.ok(sto.ok);
  assert.equal(sto.rows[1].moles, 2); // O2
  assert.equal(sto.rows[2].moles, 4); // H2O

  const lim = computeLimitingReactant({
    equationStr: '2 H2 + O2 -> 2 H2O',
    reactantInputs: [{amount: 3, unit: 'mol'}, {amount: 2, unit: 'mol'}],
  });
  assert.ok(lim.ok);
  assert.equal(lim.limitingFormula, 'H2');
  assert.equal(lim.reactantSummary[1].excessMol, 0.5);
  assert.equal(lim.productYields[0].yieldMol, 3);

  const series = buildSerialDilutionSeries({initialConc: 100, concUnit: 'µM', dilutionFactor: 2, transferVol: 100, volUnit: 'µL', stages: 4});
  assert.equal(series.length, 4);
  assert.equal(series[3].conc, 6.25);

  assert.equal(convertLabTemperature(-300, 'C').ok, false);
  const kConv = convertLabTemperature(25, 'C');
  assert.ok(kConv.ok && Math.abs(kConv.K - 298.15) < 1e-9);

  const linFit = fitScientificRegression([{x: 1, y: 3}, {x: 2, y: 5}, {x: 3, y: 7}], 'linear');
  assert.ok(linFit.ok);
  assert.ok(Math.abs(linFit.r2 - 1) < 1e-9);
  assert.ok(Math.abs(linFit.predict(4) - 9) < 1e-9);

  const badExp = fitScientificRegression([{x: 1, y: -2}, {x: 2, y: 4}], 'exp');
  assert.equal(badExp.ok, false);

  const rep = computeReplicateStats([10, 10, 10]);
  assert.equal(rep.mean, 10);
  assert.equal(rep.sd, 0);
});
