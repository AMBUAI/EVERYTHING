import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_25} from '../src/registry/toolsBatch25.ts';
import {ALL_TOOLS, getBatchTools, getToolById, getToolsBySuite} from '../src/registry/toolsRegistry.ts';
import {
  ARMS_LAW_REFERENCES,
  ARMS_QUESTION_BANK,
  HISTORICAL_FIREARMS,
  MILITARY_MUSEUMS,
  SHOTGUN_GAUGE_CHART,
} from '../src/suites/suite94-arms-military-history/batch25ArmsData.ts';
import {shuffleWithCrypto} from '../src/suites/suite94-arms-military-history/batch25ArmsDiagrams.tsx';
import {
  CONTINENTS,
  COUNTRIES,
  GEO_QUESTION_BANK,
  INDIAN_STATES_AND_UTS,
  PHYSICAL_FEATURES,
} from '../src/suites/suite95-geography-atlas/batch25GeoData.ts';
import {projectEquirect} from '../src/suites/suite95-geography-atlas/batch25GeoMaps.tsx';

test('Batch 25 Registry & Routing: >= 2,686 total tools, >= 95 suites, 100 Batch 25 tools (#2401–#2500), suite-94..95 routing & code hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 2686);
  assert.ok(SUITES.length >= 95);

  const b25 = getBatchTools('batch-25');
  assert.equal(b25.length, 100);
  assert.equal(TOOLS_BATCH_25.length, 100);

  const nums = new Set(b25.map((t) => Number(t.batchNumber)));
  for (let n = 2401; n <= 2500; n++) {
    assert.ok(nums.has(n), `Missing Batch 25 tool #${n}`);
  }

  for (let b = 1; b <= 25; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length, 'Duplicate tool IDs detected');

  assert.equal(getToolsBySuite('suite-94').length, 50);
  assert.equal(getToolsBySuite('suite-95').length, 50);

  for (let n = 2401; n <= 2500; n++) {
    const expectedKey = `b25-${n}`;
    assert.ok(b25.some((t) => t.componentKey === expectedKey), `Missing componentKey ${expectedKey}`);
  }

  assert.ok(getToolById('b25-2401-firearms-history-explorer'));
  assert.ok(getToolById('b25-2413-cartridge-anatomy-reference'));
  assert.ok(getToolById('b25-2437-firearm-ownership-law-information-guide'));
  assert.ok(getToolById('b25-2450-arms-and-military-history-dashboard'));
  assert.ok(getToolById('b25-2451-interactive-world-atlas'));
  assert.ok(getToolById('b25-2477-earthquakes-geography-explorer'));
  assert.ok(getToolById('b25-2490-indian-states-and-capitals-explorer'));
  assert.ok(getToolById('b25-2500-geography-and-world-atlas-dashboard'));

  assert.ok(searchTools({query: 'firearms history'}).length > 0);
  assert.ok(searchTools({query: 'world atlas'}).length > 0);
  assert.ok(searchTools({query: 'indian states'}).length > 0);
  assert.ok(searchTools({query: 'tectonic plates'}).length > 0);

  const dirsToScan = [
    path.resolve('src/suites/suite94-arms-military-history'),
    path.resolve('src/suites/suite95-geography-atlas'),
    path.resolve('src/registry/toolsBatch25.ts'),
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

test('Suite 94 Arms & Military History Knowledge: strict non-operational scope, sourced law refs, museums, gauge math & Q&A integrity', () => {
  assert.ok(HISTORICAL_FIREARMS.length >= 18);
  assert.ok(MILITARY_MUSEUMS.length >= 10);
  assert.ok(ARMS_LAW_REFERENCES.length >= 7);
  assert.ok(SHOTGUN_GAUGE_CHART.some((g) => g.gauge.includes('12 Gauge')));
  assert.ok(SHOTGUN_GAUGE_CHART.some((g) => g.gauge.includes('.410 Bore')));

  for (const law of ARMS_LAW_REFERENCES) {
    assert.ok(law.officialSourceUrl.startsWith('https://'));
    assert.ok(law.lastVerified.length >= 7);
    assert.ok(law.primaryStatute.length > 5);
  }

  for (const q of ARMS_QUESTION_BANK) {
    assert.ok(q.options.length >= 4);
    assert.ok(q.answerIndex >= 0 && q.answerIndex < q.options.length);
    assert.ok(q.explanation.length > 10);
  }

  const shuffled = shuffleWithCrypto([1, 2, 3, 4, 5, 6]);
  assert.equal(shuffled.length, 6);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6]);

  // Safety check: ensure Suite 94 source contains no prohibited reloading/propellant-formula terms
  const armsSrc = fs.readFileSync(path.resolve('src/suites/suite94-arms-military-history/batch25ArmsData.ts'), 'utf8').toLowerCase();
  for (const forbidden of ['reloading recipe', 'powder charge grain', 'muzzle velocity calculator', 'how to assemble a firearm']) {
    assert.ok(!armsSrc.includes(forbidden), `Forbidden phrase "${forbidden}" found`);
  }
});

test('Suite 95 Geography & World Atlas: all 7 continents, 30+ countries, 28 Indian States + 8 UTs, equirectangular projection & Q&A integrity', () => {
  assert.equal(CONTINENTS.length, 7);
  assert.ok(COUNTRIES.length >= 30);
  assert.ok(PHYSICAL_FEATURES.length >= 30);

  const states = INDIAN_STATES_AND_UTS.filter((x) => x.type === 'State');
  const uts = INDIAN_STATES_AND_UTS.filter((x) => x.type === 'Union Territory');
  assert.equal(states.length, 28, 'Must contain all 28 Indian States');
  assert.equal(uts.length, 8, 'Must contain all 8 Indian Union Territories');

  const eqCenter = projectEquirect(0, 0);
  assert.equal(eqCenter.x, 360);
  assert.equal(eqCenter.y, 180);

  for (const q of GEO_QUESTION_BANK) {
    assert.ok(q.options.length >= 4);
    assert.ok(q.answerIndex >= 0 && q.answerIndex < q.options.length);
    assert.ok(q.explanation.length > 10);
  }
});
