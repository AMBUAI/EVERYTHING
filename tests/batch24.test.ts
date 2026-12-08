import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_24} from '../src/registry/toolsBatch24.ts';
import {ALL_TOOLS, getBatchTools, getToolById, getToolsBySuite} from '../src/registry/toolsRegistry.ts';
import {
  VERIFIED_BOOKS,
  VERIFIED_MOVIES,
  VERIFIED_TV_SHOWS,
} from '../src/suites/suite92-entertainment-recommendations/batch24EntData.ts';
import {
  filterAndExplainBooks,
  filterAndExplainMovies,
  filterAndExplainTv,
  findSimilarBooks,
  findSimilarMovies,
  findSimilarTvShows,
  parseCustomCatalogueImport,
} from '../src/suites/suite92-entertainment-recommendations/batch24EntEngines.ts';
import {
  ANATOMY_QUESTION_BANK,
  ANATOMY_STRUCTURES,
  BODY_SYSTEMS,
  HORMONES_LIST,
  JOINTS_LIST,
  MUSCLES_LIST,
  SKELETAL_BONES,
} from '../src/suites/suite93-human-anatomy/batch24AnatomyData.ts';
import {
  buildProceduralAnatomy3DMesh,
  parseObjWireframe,
} from '../src/suites/suite93-human-anatomy/batch24AnatomyDiagrams.tsx';

test('Batch 24 Registry & Routing: >= 2,586 total tools, >= 93 suites, 100 Batch 24 tools (#2301–#2400), suite-92..93 routing & hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 2586);
  assert.ok(SUITES.length >= 93);

  const b24 = getBatchTools('batch-24');
  assert.equal(b24.length, 100);
  assert.equal(TOOLS_BATCH_24.length, 100);

  const nums = new Set(b24.map((t) => Number(t.batchNumber)));
  for (let n = 2301; n <= 2400; n++) {
    assert.ok(nums.has(n), `Missing Batch 24 tool #${n}`);
  }

  for (let b = 1; b <= 24; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length, 'Duplicate tool IDs detected');

  assert.equal(getToolsBySuite('suite-92').length, 50);
  assert.equal(getToolsBySuite('suite-93').length, 50);

  for (let n = 2301; n <= 2400; n++) {
    const expectedKey = `b24-${n}`;
    assert.ok(b24.some((t) => t.componentKey === expectedKey), `Missing componentKey ${expectedKey}`);
  }

  assert.ok(getToolById('b24-2301-movie-recommendation-finder'));
  assert.ok(getToolById('b24-2321-tv-show-recommendation-finder'));
  assert.ok(getToolById('b24-2350-personalised-reading-and-watching-discovery-dashboard'));
  assert.ok(getToolById('b24-2351-interactive-human-body-explorer'));
  assert.ok(getToolById('b24-2398-human-anatomy-3d-model-viewer'));
  assert.ok(getToolById('b24-2400-human-anatomy-and-physiology-learning-dashboard'));

  assert.ok(searchTools({query: 'movie similarity'}).length > 0);
  assert.ok(searchTools({query: 'open library'}).length > 0);
  assert.ok(searchTools({query: 'reflex arc'}).length > 0);
  assert.ok(searchTools({query: 'sarcomere'}).length > 0 || searchTools({query: 'skeletal muscle'}).length > 0);

  const dirsToScan = [
    path.resolve('src/suites/suite92-entertainment-recommendations'),
    path.resolve('src/suites/suite93-human-anatomy'),
    path.resolve('src/registry/toolsBatch24.ts'),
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

test('Suite 92 Entertainment Recommendation Engines: transparent filters, Jaccard similarity, and CSV/JSON import parser', () => {
  const animFamily = filterAndExplainMovies(VERIFIED_MOVIES, {animatedOnly: true, familyOnly: true});
  assert.ok(animFamily.length >= 4);
  assert.ok(animFamily.every((r) => r.item.isAnimated && r.item.familyFriendly && r.reasons.length > 0));

  const classics = filterAndExplainMovies(VERIFIED_MOVIES, {classicOnly: true});
  assert.ok(classics.every((r) => r.item.year < 1990));

  const simMovies = findSimilarMovies(VERIFIED_MOVIES[2], VERIFIED_MOVIES); // Spirited Away
  assert.equal(simMovies.length, VERIFIED_MOVIES.length - 1);
  assert.ok(simMovies[0].score > 0);

  const miniEnded = filterAndExplainTv(VERIFIED_TV_SHOWS, {miniSeriesOnly: true, completedOnly: true});
  assert.ok(miniEnded.length >= 5);
  assert.ok(miniEnded.every((r) => r.item.isMiniSeries && r.item.status !== 'Ongoing'));

  const simTv = findSimilarTvShows(VERIFIED_TV_SHOWS[0], VERIFIED_TV_SHOWS);
  assert.equal(simTv.length, VERIFIED_TV_SHOWS.length - 1);

  const shortBooks = filterAndExplainBooks(VERIFIED_BOOKS, {maxPages: 190});
  assert.ok(shortBooks.length >= 4);
  assert.ok(shortBooks.every((r) => r.item.pages <= 190));

  const simBooks = findSimilarBooks(VERIFIED_BOOKS[6], VERIFIED_BOOKS);
  assert.equal(simBooks.length, VERIFIED_BOOKS.length - 1);

  const csvOk = parseCustomCatalogueImport(
    'The Iron Giant,movie,Brad Bird,1999,English,United States,Animation|Sci-Fi,Heartwarming,86,PG,Boy befriends robot.',
    'movie'
  );
  assert.equal(csvOk.error, undefined);
  assert.equal(csvOk.entries.length, 1);
  assert.equal(csvOk.entries[0].title, 'The Iron Giant');

  const jsonBad = parseCustomCatalogueImport('{not valid json', 'book');
  assert.ok(jsonBad.error);
});

test('Suite 93 Human Anatomy & Physiology Data & 3D Wireframe Viewer: 11 systems, verified Q&A bank, procedural meshes & OBJ parser', () => {
  assert.equal(BODY_SYSTEMS.length, 11);
  assert.ok(ANATOMY_STRUCTURES.length >= 12);
  assert.ok(SKELETAL_BONES.length >= 15);
  assert.ok(MUSCLES_LIST.length >= 12);
  assert.ok(JOINTS_LIST.length >= 8);
  assert.ok(HORMONES_LIST.length >= 9);

  for (const q of ANATOMY_QUESTION_BANK) {
    assert.ok(q.options.length >= 4);
    assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
    assert.ok(q.explanation.length > 10);
  }

  for (const kind of ['cranium', 'ribcage', 'spine', 'heart'] as const) {
    const mesh = buildProceduralAnatomy3DMesh(kind);
    assert.ok(mesh.points.length > 10);
    assert.ok(mesh.edges.length > 10);
  }

  const obj = parseObjWireframe('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n');
  assert.ok(obj);
  assert.equal(obj?.points.length, 3);
  assert.equal(obj?.edges.length, 3);
});
