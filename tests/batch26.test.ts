import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_26} from '../src/registry/toolsBatch26.ts';
import {ALL_TOOLS, getBatchTools, getToolById, getToolsBySuite} from '../src/registry/toolsRegistry.ts';
import {
  COLOR_FLASHCARDS,
  COLOR_QUIZ_BANK,
  CULTURAL_COLOUR_MEANINGS,
  PIGMENT_AND_DYE_LIBRARY,
  PSYCHOLOGY_GUIDE,
  RYB_12_SEGMENTS,
  STANDARD_NAMED_COLORS,
} from '../src/suites/suite96-color-theory/batch26ColorData.ts';
import {
  checkGamutMembership,
  computeHarmonyAngles,
  deltaE2000,
  deltaE76,
  hexToRgb,
  interpolateGradient,
  kelvinToRgb,
  labToRgb,
  rgbToCmyk,
  rgbToHex,
  rgbToHsl,
  rgbToLab,
  rgbToXyzD65,
  shuffleWithCrypto,
  simulateCvdHex,
  suggestAccessibleForeground,
  wavelengthToRgb,
  wcagContrastRatio,
  xyzToChromaticityXy,
} from '../src/suites/suite96-color-theory/batch26ColorMath.ts';

test('Batch 26 Registry & Routing: >= 2,736 total tools, >= 96 suites, 50 Batch 26 tools (#2501–#2550), search & code hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 2736);
  assert.ok(SUITES.length >= 96);

  const b26 = getBatchTools('batch-26');
  assert.equal(b26.length, 50);
  assert.equal(TOOLS_BATCH_26.length, 50);
  assert.equal(getToolsBySuite('suite-96').length, 50);

  const nums = new Set(b26.map((t) => Number(t.batchNumber)));
  for (let n = 2501; n <= 2550; n++) {
    assert.ok(nums.has(n), `Missing Batch 26 tool #${n}`);
    assert.ok(b26.some((t) => t.componentKey === `b26-${n}`), `Missing componentKey b26-${n}`);
  }

  for (let b = 1; b <= 26; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length, 'Duplicate tool IDs detected');

  assert.ok(getToolById('b26-2501-interactive-colour-wheel-explorer'));
  assert.ok(getToolById('b26-2525-colour-difference-explorer'));
  assert.ok(getToolById('b26-2537-colour-contrast-accessibility-checker'));
  assert.ok(getToolById('b26-2541-image-colour-distribution-analyzer'));
  assert.ok(getToolById('b26-2550-color-theory-and-colour-science-dashboard'));

  assert.ok(searchTools({query: 'colour wheel'}).length > 0);
  assert.ok(searchTools({query: 'cielab'}).length > 0);
  assert.ok(searchTools({query: 'delta e'}).length > 0);
  assert.ok(searchTools({query: 'colour gamut'}).length > 0);

  const suiteDir = path.resolve('src/suites/suite96-color-theory');
  const combinedHandlers = fs
    .readdirSync(suiteDir)
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => fs.readFileSync(path.join(suiteDir, f), 'utf8'))
    .join('\n');

  for (let n = 2501; n <= 2550; n++) {
    assert.ok(combinedHandlers.includes(`'b26-${n}'`), `Missing handler for b26-${n} in suite96-color-theory`);
  }

  const banned = ['eval(', 'new Function(', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert', 'window.open'];
  const files = [...fs.readdirSync(suiteDir).map((f) => path.join(suiteDir, f)), path.resolve('src/registry/toolsBatch26.ts')];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const bad of banned) {
      assert.ok(!src.includes(bad), `Banned pattern "${bad}" found in ${f}`);
    }
  }
});

test('Suite 96 Colour Science Math: CIELAB, CIEDE2000, WCAG Contrast, CVD Simulation, Gamuts & Gradients', () => {
  // White & Black WCAG max contrast = 21:1
  const bw = wcagContrastRatio('#000000', '#FFFFFF');
  assert.ok(Math.abs(bw - 21) < 0.01);

  // Accessible foreground suggestion reaches target >= 4.5:1
  const fixedFg = suggestAccessibleForeground('#94A3B8', '#FFFFFF', 4.5);
  assert.ok(wcagContrastRatio(fixedFg, '#FFFFFF') >= 4.5);

  // CIELAB roundtrip accuracy for vivid primary blue
  const blueRgb = hexToRgb('#2563EB');
  const blueLab = rgbToLab(blueRgb);
  assert.ok(blueLab.L > 35 && blueLab.L < 55);
  assert.ok(blueLab.b < -40);
  const back = labToRgb(blueLab);
  assert.equal(back.inSrgbGamut, true);
  assert.ok(Math.abs(back.rgb.r - blueRgb.r) <= 2);
  assert.ok(Math.abs(back.rgb.b - blueRgb.b) <= 2);

  // CIEDE2000 zero for identical colours, positive for distinct colours
  assert.equal(deltaE2000(blueLab, blueLab), 0);
  const redLab = rgbToLab(hexToRgb('#DC2626'));
  assert.ok(deltaE2000(blueLab, redLab) > 40);
  assert.ok(deltaE76(blueLab, redLab) > 60);

  // Harmony geometry
  assert.deepEqual(computeHarmonyAngles(30, 'complementary'), [30, 210]);
  assert.deepEqual(computeHarmonyAngles(0, 'triadic'), [0, 120, 240]);
  assert.deepEqual(computeHarmonyAngles(0, 'tetradic-square'), [0, 90, 180, 270]);

  // Additive / Subtractive / Temperature / Spectrum checks
  assert.equal(rgbToHex(rgbToHsl(blueRgb).h ? blueRgb : {r: 0, g: 0, b: 0}), '#2563EB');
  assert.deepEqual(rgbToCmyk({r: 0, g: 0, b: 0}), {c: 0, m: 0, y: 0, k: 100});
  const warmK = kelvinToRgb(2500);
  const coolK = kelvinToRgb(10000);
  assert.ok(warmK.r > warmK.b);
  assert.ok(coolK.b >= coolK.r);
  const greenNm = wavelengthToRgb(535);
  assert.ok(greenNm.g > 200);

  // CVD simulation shifts green toward tan under deuteranopia & preserves valid hex
  const simDeut = simulateCvdHex('#16A34A', 'deuteranopia');
  assert.match(simDeut, /^#[0-9A-F]{6}$/);
  assert.notEqual(simDeut, '#16A34A');

  // CIE xy gamut membership for D65 mid-blue is inside sRGB & P3
  const xy = xyzToChromaticityXy(rgbToXyzD65(blueRgb));
  const mem = checkGamutMembership(xy);
  assert.equal(mem.inSrgb, true);
  assert.equal(mem.inDisplayP3, true);

  // Gradient Lab preserves higher mid chroma than sRGB linear on complements
  const srgbMid = hexToRgb(interpolateGradient('#FF0000', '#00FFFF', 5, 'srgb')[2]);
  const labMid = hexToRgb(interpolateGradient('#FF0000', '#00FFFF', 5, 'lab')[2]);
  assert.ok(rgbToHsl(labMid).s > rgbToHsl(srgbMid).s);
});

test('Suite 96 Reference Datasets Integrity: RYB segments, pigments, psychology, cultural table, named colours, flashcards & quiz bank', () => {
  assert.equal(RYB_12_SEGMENTS.length, 12);
  assert.ok(PIGMENT_AND_DYE_LIBRARY.length >= 10);
  assert.ok(PSYCHOLOGY_GUIDE.length >= 6);
  assert.ok(CULTURAL_COLOUR_MEANINGS.length >= 6);
  assert.ok(STANDARD_NAMED_COLORS.length >= 45);
  assert.ok(COLOR_FLASHCARDS.length >= 24);
  assert.ok(COLOR_QUIZ_BANK.length >= 20);

  for (const q of COLOR_QUIZ_BANK) {
    assert.equal(q.options.length, 4);
    assert.ok(q.answerIndex >= 0 && q.answerIndex < 4);
    assert.ok(q.explanation.length > 12);
  }

  const shuffled = shuffleWithCrypto([1, 2, 3, 4, 5, 6]);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6]);
});
