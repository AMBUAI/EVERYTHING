import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_22} from '../src/registry/toolsBatch22.ts';
import {ALL_TOOLS, getBatchTools, getToolById, getToolsBySuite} from '../src/registry/toolsRegistry.ts';
import {
  analyseResponseTimes,
  calcAgentScorecard,
  calcAhtMetrics,
  calcBusinessHoursSla,
  calcFcrMetrics,
  calcNpsScore,
  calcStaffingErlang,
  forecastCallVolume,
  renderResponseTemplate,
} from '../src/suites/suite84-call-centre/batch22CallCentreEngines.ts';
import {
  auditSecurityConfig,
  calcCvss31Base,
  calcRiskMatrixScore,
  classifyAssetCriticality,
  correlateSecurityEvents,
  inspectSecurityHeaders,
  parseSecurityLogs,
} from '../src/suites/suite85-cybersecurity/batch22CyberEngines.ts';
import {
  allocateCloudCosts,
  auditCloudTags,
  calcUptimeMetrics,
  compareConfigTexts,
  detectSecretLikeInput,
  maskSecretValue,
  parseCiTestResults,
  summariseResourceMetrics,
  validateAndBumpSemver,
  validateIacSyntax,
} from '../src/suites/suite86-cloud-devops/batch22CloudEngines.ts';
import {
  analyseClassBalance,
  calcClassificationMetrics,
  calcRegressionMetrics,
  cleanTabularDataset,
  createCrossValidationFolds,
  encodeCategoricalColumn,
  parseTabularDataset,
  runKMeans,
  runPca,
  scaleNumericColumns,
  splitTrainTest,
  trainDecisionTree,
  trainLinearRegression,
  trainLogisticRegression,
} from '../src/suites/suite87-ai-ml/batch22MlEngines.ts';

test('Batch 22 Registry & Routing: 2,386 total tools, 87 suites, 100 Batch 22 tools (#2101–#2200), suite-84..87 routing & hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 2386);
  assert.ok(SUITES.length >= 87);

  const b22 = getBatchTools('batch-22');
  assert.equal(b22.length, 100);
  assert.equal(TOOLS_BATCH_22.length, 100);

  const nums = new Set(b22.map((t) => Number(t.batchNumber)));
  for (let n = 2101; n <= 2200; n++) {
    assert.ok(nums.has(n), `Missing Batch 22 tool #${n}`);
  }

  for (let b = 1; b <= 22; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length, 'Duplicate tool IDs detected');

  for (const s of SUITES) {
    assert.ok(getToolsBySuite(s.id).length > 0, `Suite ${s.id} has no tools`);
  }

  for (const sid of ['suite-84', 'suite-85', 'suite-86', 'suite-87']) {
    assert.equal(getToolsBySuite(sid).length, 25, `Expected 25 tools in ${sid}`);
  }

  // Verify every componentKey #b22-2101..#b22-2200 matches
  for (let n = 2101; n <= 2200; n++) {
    const expectedKey = `b22-${n}`;
    assert.ok(b22.some((t) => t.componentKey === expectedKey), `Missing componentKey ${expectedKey}`);
  }

  assert.ok(getToolById('b22-2114-call-centre-staffing-requirement-calculator'));
  assert.ok(getToolById('b22-2142-cvss-score-reference-calculator'));
  assert.ok(getToolById('b22-2157-cloud-infrastructure-architecture-diagrammer'));
  assert.ok(getToolById('b22-2187-linear-regression-model-trainer'));
  assert.ok(searchTools({query: 'erlang'}).length > 0);
  assert.ok(searchTools({query: 'cvss'}).length > 0);
  assert.ok(searchTools({query: 'terraform'}).length > 0 || searchTools({query: 'iac'}).length > 0);
  assert.ok(searchTools({query: 'k-means'}).length > 0 || searchTools({query: 'clustering'}).length > 0);

  // Code hygiene scan across Suites 84-87 & toolsBatch22
  const dirsToScan = [
    path.resolve('src/suites/suite84-call-centre'),
    path.resolve('src/suites/suite85-cybersecurity'),
    path.resolve('src/suites/suite86-cloud-devops'),
    path.resolve('src/suites/suite87-ai-ml'),
    path.resolve('src/registry/toolsBatch22.ts'),
  ];
  const banned = ['eval(', 'new Function(', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert', 'window.open'];

  const files: string[] = [];
  for (const target of dirsToScan) {
    if (fs.statSync(target).isDirectory()) {
      for (const f of fs.readdirSync(target)) files.push(path.join(target, f));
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

test('Suite 84 Call Centre Engines: SLA, response times, Erlang-C staffing, forecasting, AHT, FCR, scorecard, NPS & templates', () => {
  const sla24 = calcBusinessHoursSla({
    createdIso: '2026-12-07T10:00:00Z',
    responseTargetMinutes: 30,
    resolutionTargetMinutes: 120,
    mode: '24x7',
    workStartHour: 9,
    workEndHour: 17,
    skipWeekends: true,
    holidaysYmd: [],
  });
  assert.equal(sla24.responseDueIso, '2026-12-07T10:30:00.000Z');
  assert.equal(sla24.resolutionDueIso, '2026-12-07T12:00:00.000Z');

  const resp = analyseResponseTimes([
    {id: 'T1', createdAt: '2026-12-07T09:00:00Z', firstResponseAt: '2026-12-07T09:10:00Z', resolvedAt: '2026-12-07T11:00:00Z'},
    {id: 'T2', createdAt: '2026-12-07T09:00:00Z', firstResponseAt: '2026-12-07T09:30:00Z', resolvedAt: '2026-12-07T13:00:00Z'},
  ]);
  assert.equal(resp.count, 2);
  assert.equal(resp.avgFirstResponseMin, 20);
  assert.equal(resp.avgResolutionHours, 3);

  const staff = calcStaffingErlang({
    contactsPerHour: 120,
    ahtSeconds: 300,
    targetOccupancyPct: 85,
    shrinkagePct: 25,
    serviceLevelTargetPct: 80,
    serviceLevelWaitSeconds: 20,
  });
  // 120 * 300 / 3600 = 10 Erlangs
  assert.equal(staff.trafficErlangs, 10);
  assert.ok(staff.erlangCAgents >= 12);
  assert.ok(staff.rosteredFteWithShrinkage > staff.erlangCAgents);

  const fcst = forecastCallVolume([100, 110, 120, 130], 2, 'linear_trend');
  assert.deepEqual(fcst.forecasts, [140, 150]);

  const aht = calcAhtMetrics(100, 18000, 3000, 9000);
  assert.equal(aht.ahtSeconds, 300);
  assert.equal(aht.ahtFormatted, '5m 00s');

  assert.equal(calcFcrMetrics(200, 164).fcrPct, 82);

  const sc = calcAgentScorecard({
    handledPct: 90,
    handledWeight: 25,
    fcrPct: 80,
    fcrWeight: 25,
    slaCompliancePct: 100,
    slaWeight: 25,
    qaAttendancePct: 90,
    qaWeight: 25,
  });
  assert.equal(sc.score, 90);
  assert.equal(sc.band, 'Exceeds');

  const nps = calcNpsScore([10, 9, 8, 5]); // 50% promoters, 25% detractors -> +25
  assert.equal(nps.nps, 25);

  const tpl = renderResponseTemplate('Hi {{name}}, ticket {{id}}', {name: 'Sam'});
  assert.deepEqual(tpl.missing, ['id']);
  assert.equal(tpl.rendered, 'Hi Sam, ticket [id]');
});

test('Suite 85 Cybersecurity Engines: criticality, risk matrix, log parsing/correlation, official CVSS v3.1, config audit & headers', () => {
  const crit = classifyAssetCriticality({businessImportance: 5, dataSensitivity: 5, availabilityNeed: 5, operationalImpact: 5});
  assert.equal(crit.weighted, 5);
  assert.ok(crit.tier.includes('Critical'));

  const risk = calcRiskMatrixScore({likelihood: 4, maxLikelihood: 5, impact: 5, maxImpact: 5, controlReductionPct: 50});
  assert.equal(risk.inherentScore, 20);
  assert.equal(risk.residualScore, 10);

  const logs = parseSecurityLogs(
    '2026-12-07T08:14:11Z ERROR 203.0.113.45 sshd Failed login\n2026-12-07T08:14:30Z ERROR 203.0.113.45 sshd Failed login'
  );
  assert.equal(logs.length, 2);
  const clusters = correlateSecurityEvents(logs, 60, 2);
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].count, 2);

  // Official FIRST CVSS v3.1 test vectors
  const cvss98 = calcCvss31Base({AV: 'N', AC: 'L', PR: 'N', UI: 'N', S: 'U', C: 'H', I: 'H', A: 'H'});
  assert.equal(cvss98.baseScore, 9.8);
  assert.equal(cvss98.severity, 'Critical');

  const cvss10 = calcCvss31Base({AV: 'N', AC: 'L', PR: 'N', UI: 'N', S: 'C', C: 'H', I: 'H', A: 'H'});
  assert.equal(cvss10.baseScore, 10.0);

  const audit = auditSecurityConfig('PermitRootLogin=no\nPasswordAuthentication=no\nMaxAuthTries=3', 'PermitRootLogin=no\nPasswordAuthentication=yes');
  assert.equal(audit[0].status, 'PASS');
  assert.equal(audit[1].status, 'DRIFT');
  assert.equal(audit[2].status, 'MISSING');

  const hdrs = inspectSecurityHeaders('Content-Security-Policy: default-src \'self\'\nX-Content-Type-Options: nosniff');
  assert.equal(hdrs.filter((h) => h.present).length, 2);
});

test('Suite 86 Cloud & DevOps Engines: secret guard, masking, tag audit, cost split, diff, IaC validation, SemVer, JUnit & uptime', () => {
  assert.equal(detectSecretLikeInput('password=mySecret123'), true);
  assert.equal(detectSecretLikeInput('acct-prod-8821'), false);
  assert.equal(maskSecretValue('DB_PASSWORD', 'hunter2'), '********r2');
  assert.equal(maskSecretValue('LOG_LEVEL', 'debug'), 'debug');

  const tagAudit = auditCloudTags(['env', 'owner'], [{resourceId: 'vm1', tags: 'env=prod, owner=core'}, {resourceId: 'vm2', tags: 'env=dev'}]);
  assert.equal(tagAudit[0].compliant, true);
  assert.equal(tagAudit[1].compliant, false);
  assert.deepEqual(tagAudit[1].missing, ['owner']);

  const alloc = allocateCloudCosts(100, [{target: 'A', weight: 1}, {target: 'B', weight: 2}]);
  assert.equal(alloc.totalAllocated, 100);

  const diff = compareConfigTexts('a=1\nb=2', 'a=1\nb=3');
  assert.equal(diff.added, 1);
  assert.equal(diff.removed, 1);

  assert.equal(validateIacSyntax('resource "a" "b" { x = 1 }', 'terraform').valid, true);
  assert.equal(validateIacSyntax('resource "a" "b" { x = 1', 'terraform').valid, false);
  assert.equal(validateIacSyntax('FROM node:22\nRUN npm ci', 'dockerfile').valid, true);

  assert.equal(validateAndBumpSemver('1.4.2', 'minor').nextVersion, '1.5.0');

  const ci = parseCiTestResults('<testsuite tests="50" failures="2" errors="1" skipped="2" />');
  assert.equal(ci.passed, 45);
  assert.equal(ci.passRatePct, 90);

  const up = calcUptimeMetrics(10, 14.4, 99.9);
  assert.equal(up.availabilityPct, 99.9);
  assert.equal(up.slaBreached, false);

  const resStats = summariseResourceMetrics([10, 20, 30, 85, 95], 80);
  assert.equal(resStats.breaches, 2);
  assert.equal(resStats.max, 95);
});

test('Suite 87 AI/ML Engines: dataset profiling, clean, seeded split, scaling, encoding, eval metrics, OLS linear, logistic, CART tree, KMeans & PCA', () => {
  const ds = parseTabularDataset('x1,x2,cat,target\n1,2,A,10\n2,4,B,17\n3,6,A,24\n,6,A,24\n3,6,A,24');
  assert.equal(ds.headers.length, 4);
  assert.equal(ds.rows.length, 5);
  assert.equal(ds.profiles[0].nullCount, 1);

  const cleaned = cleanTabularDataset(ds.headers, ds.rows, {trimWhitespace: true, dedupe: true, missingStrategy: 'drop'});
  assert.equal(cleaned.droppedMissing, 1);
  assert.equal(cleaned.droppedDuplicates, 1);
  assert.equal(cleaned.cleanedRows.length, 3);

  const splitA = splitTrainTest(cleaned.cleanedRows, 0.34, 42);
  const splitB = splitTrainTest(cleaned.cleanedRows, 0.34, 42);
  assert.deepEqual(splitA.trainRows, splitB.trainRows);
  assert.equal(splitA.trainRows.length + splitA.testRows.length, 3);

  const scaled = scaleNumericColumns(cleaned.cleanedRows, ['x1'], 'minmax');
  assert.equal(scaled.params.x1.min, 1);
  assert.equal(scaled.params.x1.max, 3);

  const enc = encodeCategoricalColumn(ds.headers, cleaned.cleanedRows, 'cat', 'onehot');
  assert.ok(enc.headers.includes('cat_A'));

  const bal = analyseClassBalance(cleaned.cleanedRows, 'cat');
  assert.equal(bal.classes[0].label, 'A');

  const clsEval = calcClassificationMetrics([
    {actual: '1', predicted: '1'},
    {actual: '1', predicted: '1'},
    {actual: '0', predicted: '0'},
    {actual: '0', predicted: '1'},
  ]);
  assert.equal(clsEval.accuracyPct, 75);

  const regEval = calcRegressionMetrics([
    {actual: 10, predicted: 12},
    {actual: 20, predicted: 18},
  ]);
  assert.equal(regEval.mae, 2);
  assert.equal(regEval.rmse, 2);

  const folds = createCrossValidationFolds(20, 5, 7);
  assert.equal(folds.length, 5);
  assert.equal(folds[0].valCount, 4);

  // Linear regression exact check: y = 5 + 2*x1 + 3*x2
  const linX = [
    [1, 0],
    [0, 1],
    [2, 1],
    [3, 2],
    [4, 5],
  ];
  const linY = linX.map(([a, b]) => 5 + 2 * a + 3 * b);
  const linModel = trainLinearRegression(linX, linY, 1e-9);
  assert.ok(Math.abs(linModel.intercept - 5) < 0.01);
  assert.ok(Math.abs(linModel.weights[0] - 2) < 0.01);
  assert.ok(Math.abs(linModel.weights[1] - 3) < 0.01);
  assert.equal(linModel.r2, 1);

  // Logistic regression separable binary check
  const logX = [[-3, -2], [-2, -1], [-1, -1], [2, 2], [3, 3], [4, 2]];
  const logY = [0, 0, 0, 1, 1, 1];
  const logModel = trainLogisticRegression(logX, logY, 0.5, 200, 0.001);
  assert.equal(logModel.accuracyPct, 100);

  // Decision tree check
  const tree = trainDecisionTree(
    [[1, 1], [2, 1], [8, 9], [9, 8]],
    ['Low', 'Low', 'High', 'High'],
    ['f1', 'f2'],
    2,
    2
  );
  assert.equal(tree.trainAccuracyPct, 100);

  // K-means 2 distinct clusters
  const km = runKMeans([[0, 0], [0.2, 0.1], [10, 10], [10.1, 9.9]], 2, 11, 20);
  assert.notEqual(km.assignments[0], km.assignments[2]);
  assert.equal(km.assignments[0], km.assignments[1]);
  assert.equal(km.assignments[2], km.assignments[3]);

  // PCA explained variance sums to ~100%
  const pca = runPca([[1, 2, 1], [2, 4, 3], [3, 6, 4], [4, 8, 6]], ['a', 'b', 'c'], 3);
  assert.ok(Math.abs((pca.cumulativePct[pca.cumulativePct.length - 1] ?? 0) - 100) < 0.1);
});
