import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import test from 'node:test';
import {PDFDocument} from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const require = createRequire(import.meta.url);
const {GIFEncoder, applyPalette, quantize} = require('gifenc') as typeof import('gifenc');
import {searchTools} from '../src/registry/search.ts';
import {TOOLS_BATCH_02} from '../src/registry/toolsBatch02.ts';
import {ALL_TOOLS, getBatchTools} from '../src/registry/toolsRegistry.ts';
import {
  applyFadeEnvelope,
  detectSilenceSegments,
  encodePcmWav,
  mixChannelsToMono,
  monoToStereoDuplicate,
  normaliseChannels,
  parseAudioContainerMetadata,
  pitchShiftChannels,
  reverseChannelBuffers,
  spectralNoiseGate,
  timeStretchWsola,
} from '../src/suites/suite06-audio/audioEngines.ts';
import {
  applyInvertPreserveAlpha,
  applyLuminanceGrayscale,
  applySharpenRgba,
  calcPrintDimensions,
  computeHistogram,
  extractDominantPalette,
  parseExifMetadata,
  parseImageBinaryInfo,
  rgbToHsl,
  stripJpegMetadataLossless,
} from '../src/suites/suite05-image/imageEngines.ts';
import {
  buildDocxFromParagraphs,
  buildPdfFromText,
  docxToSanitizedHtml,
  encryptPdfRc4128,
  extractDocxContent,
  matchStandardPageSize,
  pdfPagesToSanitizedHtml,
  sanitizeWinAnsiText,
  validateAndAttemptSafePdfRepair,
} from '../src/suites/suite04-pdf/pdfEngines.ts';
import {
  calcAspectGeometry,
  calcVideoPlaybackTiming,
  parseGifFrames,
  parseSrtSubtitles,
} from '../src/suites/suite07-video/videoEngines.ts';
import {detectFileSignature, escapeHtml, sanitizeFilename} from '../src/utils/fileValidation.ts';

test('Batch 02 Registry & Routing: >= 390 total tools, 100 Batch 02 tools (#101..#200), Batch 01 intact, unique IDs', () => {
  assert.ok(ALL_TOOLS.length >= 390);
  const b1 = getBatchTools('batch-01');
  const b2 = getBatchTools('batch-02');
  assert.equal(b1.length, 100);
  assert.equal(b2.length, 100);
  assert.equal(b2[0].batchNumber, '101');
  assert.equal(b2[b2.length - 1].batchNumber, '200');

  const b2Numbers = b2.map((t) => Number(t.batchNumber));
  for (let n = 101; n <= 200; n++) {
    assert.ok(b2Numbers.includes(n), `Missing Batch 02 tool #${n}`);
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

  for (const t of TOOLS_BATCH_02) {
    const code = readSuite(t.suiteId);
    assert.ok(code.includes(`'${t.componentKey}'`), `Missing routing key ${t.componentKey} in ${t.suiteId}`);
  }
});

test('Batch 02 Search queries resolve expected tools (#101, 200, watermark, gif to video)', () => {
  const res101 = searchTools({query: '#101'});
  assert.ok(res101.length > 0);
  assert.equal(res101[0].batchNumber, '101');

  const res200 = searchTools({query: '200'});
  assert.ok(res200.some((t) => t.batchNumber === '200'));

  const resWm = searchTools({query: 'watermark'});
  assert.ok(resWm.some((t) => t.id === 'pdf-watermark-tool'));
  assert.ok(resWm.some((t) => t.id === 'vid-watermark-tool'));

  const resGif = searchTools({query: 'gif to video'});
  assert.ok(resGif.length > 0);
  assert.equal(resGif[0].id, 'gif-to-video');
});

test('File Validation: magic bytes, filename sanitization, and HTML escaping', () => {
  assert.equal(detectFileSignature(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])), 'pdf');
  assert.equal(detectFileSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'png');
  assert.equal(detectFileSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'jpeg');
  assert.equal(detectFileSignature(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])), 'gif');
  assert.equal(detectFileSignature(new Uint8Array([0x42, 0x4d, 0x00, 0x00])), 'bmp');
  assert.equal(detectFileSignature(new Uint8Array([0x50, 0x4b, 0x03, 0x04])), 'zip');
  assert.equal(detectFileSignature(new Uint8Array([0x4f, 0x67, 0x67, 0x53])), 'ogg');
  assert.equal(detectFileSignature(new Uint8Array([0x66, 0x4c, 0x61, 0x43])), 'flac');
  assert.equal(detectFileSignature(new Uint8Array([0x49, 0x44, 0x33, 0x04])), 'mp3');
  assert.equal(detectFileSignature(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])), 'webm');

  assert.equal(sanitizeFilename('../../evil<script>?.pdf'), 'evil_script_.pdf');
  assert.equal(escapeHtml('<script>"alert(\'1\')&"</script>'), '&lt;script&gt;&quot;alert(&#39;1&#39;)&amp;&quot;&lt;/script&gt;');
});

test('Suite 04 PDF Engines: page sizing, WinAnsi sanitization, PDF build, RC4-128 encryption verified with pdfjs-dist, DOCX round-trip, XSS escaping & safe repair', async () => {
  const a4 = matchStandardPageSize(595.28, 841.89);
  assert.equal(a4.name, 'A4');
  assert.equal(a4.orientation, 'Portrait');

  const win = sanitizeWinAnsiText('Hello\u2014World \u201Ctest\u201D \u2603');
  assert.equal(win.text, 'Hello-World "test" ?');
  assert.equal(win.replacedCount, 1);

  const built = await buildPdfFromText('Secret Verification Payload Line 1\nSecond line of text.', {
    pageSize: 'A4',
    orientation: 'portrait',
    marginPt: 50,
    fontFamily: 'Helvetica',
    fontSize: 12,
    lineSpacing: 1.4,
    includePageNumbers: true,
  });
  assert.ok(built.pageCount >= 1);
  const loaded = await PDFDocument.load(built.bytes);
  assert.equal(loaded.getPageCount(), built.pageCount);

  // Real RC4-128 encryption verified with pdfjs-dist
  const encryptedBytes = await encryptPdfRc4128(built.bytes, {
    userPassword: 'user-pass-123',
    ownerPassword: 'owner-pass-456',
    allowPrint: true,
    allowCopy: false,
  });

  // 1) Opening without password MUST fail with PasswordException
  await assert.rejects(
    async () => {
      const task = pdfjsLib.getDocument({data: encryptedBytes.slice(), verbosity: 0});
      await task.promise;
    },
    (err: unknown) => Boolean(err && typeof err === 'object' && 'name' in err)
  );

  // 2) Opening with the wrong password MUST fail
  await assert.rejects(async () => {
    const task = pdfjsLib.getDocument({data: encryptedBytes.slice(), password: 'wrong-password', verbosity: 0});
    await task.promise;
  });

  // 3) Opening with correct user password MUST succeed and expose page text
  const unlockedTask = pdfjsLib.getDocument({data: encryptedBytes.slice(), password: 'user-pass-123', verbosity: 0});
  const unlockedPdf = await unlockedTask.promise;
  assert.equal(unlockedPdf.numPages, built.pageCount);
  const page1 = await unlockedPdf.getPage(1);
  const content = await page1.getTextContent();
  const extractedText = content.items
    .map((it) => ('str' in it ? it.str : ''))
    .join(' ');
  assert.ok(extractedText.includes('Secret Verification Payload'));
  await unlockedTask.destroy();

  // DOCX round-trip + XSS sanitization
  const xssPayload = '<img src=x onerror=alert(1)> & Title';
  const docxBytes = await buildDocxFromParagraphs(
    [
      {text: xssPayload, headingLevel: 1},
      {text: 'Body paragraph with multiple words here.'},
    ],
    'Test Doc'
  );
  const parsedDocx = await extractDocxContent(docxBytes);
  assert.equal(parsedDocx.blocks.length, 2);
  assert.ok(parsedDocx.wordCount >= 6);
  const html = docxToSanitizedHtml(parsedDocx);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));

  const pdfHtml = pdfPagesToSanitizedHtml([{pageNumber: 1, lines: ['<script>bad()</script>']}]);
  assert.ok(!pdfHtml.includes('<script>bad()</script>'));
  assert.ok(pdfHtml.includes('&lt;script&gt;bad()&lt;/script&gt;'));

  // Safe repair validator
  const repairUnenc = await validateAndAttemptSafePdfRepair(built.bytes);
  assert.equal(repairUnenc.hasPdfHeader, true);
  assert.equal(repairUnenc.hasEofMarker, true);
  assert.equal(repairUnenc.pdfLibReadable, true);
  assert.ok(repairUnenc.repairedBytes && repairUnenc.repairedBytes.length > 0);
});

test('Suite 05 Image Engines: print DPI, PNG/JPEG header parser, EXIF APP1 + GPS + lossless strip, histogram, palette, filters', () => {
  const print = calcPrintDimensions(3000, 2000, 300);
  assert.equal(print.widthIn, 10);
  assert.equal(print.heightIn, 6.67);
  assert.equal(print.aspectRatio, '3:2');

  // Minimal PNG 64x32 RGBA header
  const pngBytes = new Uint8Array(32);
  pngBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const pngDv = new DataView(pngBytes.buffer);
  pngDv.setUint32(16, 64, false);
  pngDv.setUint32(20, 32, false);
  pngBytes[24] = 8;
  pngBytes[25] = 6;
  const pngInfo = parseImageBinaryInfo(pngBytes);
  assert.equal(pngInfo.format, 'png');
  assert.equal(pngInfo.width, 64);
  assert.equal(pngInfo.height, 32);
  assert.equal(pngInfo.hasAlphaChannelHint, true);

  // Synthetic JPEG with APP1 EXIF IFD0 (Make="Canon") + GPS (37 deg 30 min N, 122 deg 15 min W) + SOF0 (120x80)
  const tiff = new Uint8Array(128);
  const tdv = new DataView(tiff.buffer);
  tiff[0] = 0x49; tiff[1] = 0x49; // 'II' little-endian
  tdv.setUint16(2, 42, true);
  tdv.setUint32(4, 8, true); // IFD0 offset = 8
  // IFD0 at 8: 2 entries -> Make (0x010f) and GPS IFD pointer (0x8825)
  tdv.setUint16(8, 2, true);
  // Entry 0: Make "Canon\0" (6 bytes at offset 40)
  tdv.setUint16(10, 0x010f, true);
  tdv.setUint16(12, 2, true);
  tdv.setUint32(14, 6, true);
  tdv.setUint32(18, 40, true);
  // Entry 1: GPS IFD pointer at offset 50
  tdv.setUint16(22, 0x8825, true);
  tdv.setUint16(24, 4, true);
  tdv.setUint32(26, 1, true);
  tdv.setUint32(30, 50, true);
  tdv.setUint32(34, 0, true);
  // "Canon\0" at 40
  tiff.set([0x43, 0x61, 0x6e, 0x6f, 0x6e, 0x00], 40);
  // GPS IFD at 50: 4 entries
  tdv.setUint16(50, 4, true);
  // Entry 0: GPSLatitudeRef = "N\0"
  tdv.setUint16(52, 1, true); tdv.setUint16(54, 2, true); tdv.setUint32(56, 2, true);
  tiff[60] = 0x4e; tiff[61] = 0x00;
  // Entry 1: GPSLatitude = 3 rationals at 104? Let's fit neatly into 160 bytes!
  const tiffBig = new Uint8Array(176);
  tiffBig.set(tiff);
  const bdv = new DataView(tiffBig.buffer);
  // Lat rationals at 104: 37/1, 30/1, 0/1
  bdv.setUint16(64, 2, true); bdv.setUint16(66, 5, true); bdv.setUint32(68, 3, true); bdv.setUint32(72, 104, true);
  bdv.setUint32(104, 37, true); bdv.setUint32(108, 1, true);
  bdv.setUint32(112, 30, true); bdv.setUint32(116, 1, true);
  bdv.setUint32(120, 0, true); bdv.setUint32(124, 1, true);
  // LonRef = "W\0"
  bdv.setUint16(76, 3, true); bdv.setUint16(78, 2, true); bdv.setUint32(80, 2, true);
  tiffBig[84] = 0x57; tiffBig[85] = 0x00;
  // Lon rationals at 128: 122/1, 15/1, 0/1
  bdv.setUint16(88, 4, true); bdv.setUint16(90, 5, true); bdv.setUint32(92, 3, true); bdv.setUint32(96, 128, true);
  bdv.setUint32(128, 122, true); bdv.setUint32(132, 1, true);
  bdv.setUint32(136, 15, true); bdv.setUint32(140, 1, true);
  bdv.setUint32(144, 0, true); bdv.setUint32(148, 1, true);

  const app1Len = 2 + 6 + tiffBig.length;
  const jpeg = new Uint8Array(2 + 2 + app1Len + 13);
  const jdv = new DataView(jpeg.buffer);
  jpeg[0] = 0xff; jpeg[1] = 0xd8; // SOI
  jpeg[2] = 0xff; jpeg[3] = 0xe1; // APP1
  jdv.setUint16(4, app1Len, false);
  jpeg.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 6); // Exif\0\0
  jpeg.set(tiffBig, 12);
  const sofPos = 12 + tiffBig.length;
  jpeg[sofPos] = 0xff; jpeg[sofPos + 1] = 0xc0; // SOF0
  jdv.setUint16(sofPos + 2, 9, false);
  jpeg[sofPos + 4] = 8;
  jdv.setUint16(sofPos + 5, 80, false); // height
  jdv.setUint16(sofPos + 7, 120, false); // width
  jpeg[sofPos + 9] = 0xff; jpeg[sofPos + 10] = 0xd9; // EOI

  const jpgInfo = parseImageBinaryInfo(jpeg);
  assert.equal(jpgInfo.format, 'jpeg');
  assert.equal(jpgInfo.width, 120);
  assert.equal(jpgInfo.height, 80);

  const exif = parseExifMetadata(jpeg);
  assert.equal(exif.hasExif, true);
  assert.equal(exif.make, 'Canon');
  assert.equal(exif.gpsWarning, true);
  assert.equal(exif.gpsLat, 37.5);
  assert.equal(exif.gpsLon, -122.25);

  const stripped = stripJpegMetadataLossless(jpeg);
  assert.equal(stripped.removedSegments, 1);
  assert.equal(parseExifMetadata(stripped.bytes).hasExif, false);
  assert.equal(parseImageBinaryInfo(stripped.bytes).width, 120);

  // Histogram, Palette, Invert, Grayscale, HSL, Sharpen
  const rgba = new Uint8ClampedArray([
    255, 0, 0, 200,
    255, 0, 0, 200,
    0, 255, 0, 255,
    0, 0, 255, 128,
  ]);
  const hist = computeHistogram(rgba);
  assert.equal(hist.pixelCount, 4);
  const pal = extractDominantPalette(rgba, 3);
  assert.ok(pal.length >= 2);
  const inv = applyInvertPreserveAlpha(rgba);
  assert.equal(inv[0], 0);
  assert.equal(inv[1], 255);
  assert.equal(inv[3], 200); // alpha preserved!
  const gray = applyLuminanceGrayscale(rgba, 100);
  assert.equal(gray[0], gray[1]);
  assert.equal(gray[1], gray[2]);
  assert.deepEqual(rgbToHsl(255, 0, 0), {h: 0, s: 100, l: 50});
  const sharp = applySharpenRgba(new Uint8ClampedArray(3 * 3 * 4).fill(128), 3, 3, 50);
  assert.equal(sharp.length, 36);
});

test('Suite 06 Audio Engines: 16/24-bit WAV, container metadata, mono/stereo, reverse, fade, normalise, silence, WSOLA stretch, pitch shift, noise gate', () => {
  const sr = 8000;
  const len = 4000;
  const tone = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    tone[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sr);
  }

  const wav16 = encodePcmWav([tone, tone], sr, 16);
  assert.equal(wav16.length, 44 + len * 2 * 2);
  const wav24 = encodePcmWav([tone], sr, 24);
  assert.equal(wav24.length, 44 + len * 3);

  const wavMeta = parseAudioContainerMetadata(wav16);
  assert.equal(wavMeta.container, 'WAV (RIFF PCM)');
  assert.equal(wavMeta.sampleRate, sr);
  assert.equal(wavMeta.channels, 2);
  assert.equal(wavMeta.bitsPerSample, 16);

  // Synthetic ID3v2.3 MP3 header
  const titleBytes = new TextEncoder().encode('Test Track');
  const frameLen = 1 + titleBytes.length;
  const tagBodyLen = 10 + frameLen;
  const mp3 = new Uint8Array(10 + tagBodyLen);
  mp3.set([0x49, 0x44, 0x33, 3, 0, 0], 0);
  mp3[9] = tagBodyLen & 0x7f;
  mp3.set([0x54, 0x49, 0x54, 0x32], 10); // TIT2
  new DataView(mp3.buffer).setUint32(14, frameLen, false);
  mp3[20] = 3; // UTF-8
  mp3.set(titleBytes, 21);
  const mp3Meta = parseAudioContainerMetadata(mp3);
  assert.equal(mp3Meta.container, 'MP3 (MPEG Audio)');
  assert.ok(mp3Meta.tags.some((t) => t.key === 'Title' && t.value === 'Test Track'));

  const mono = mixChannelsToMono([tone, new Float32Array(len)], 'average');
  assert.equal(mono.length, 1);
  assert.ok(Math.abs(mono[0][10] - tone[10] * 0.5) < 1e-6);

  const stereo = monoToStereoDuplicate(tone, -1);
  assert.equal(stereo.length, 2);
  assert.ok(Math.abs(stereo[1][10]) === 0); // panned fully left -> right channel is 0

  const rev = reverseChannelBuffers([new Float32Array([1, 2, 3, 4])]);
  assert.deepEqual(Array.from(rev[0]), [4, 3, 2, 1]);

  const faded = applyFadeEnvelope([new Float32Array(800).fill(1)], 800, 0.25, 0.25, 'linear');
  assert.equal(faded[0][0], 0);
  assert.ok(faded[0][400] > 0.99);

  const normPeak = normaliseChannels([tone], 'peak', 0);
  assert.ok(normPeak.appliedGainLinear > 1.9);
  const normRms = normaliseChannels([tone], 'rms', -3);
  assert.ok(normRms.appliedGainLinear > 1.0);

  // Silence detection: 0.5s signal + 0.6s silence
  const withSilence = new Float32Array(8800);
  for (let i = 0; i < 4000; i++) withSilence[i] = 0.6;
  const silences = detectSilenceSegments([withSilence], 8000, -40, 0.4);
  assert.equal(silences.length, 1);
  assert.ok(silences[0].durationSec >= 0.4);

  // WSOLA time-stretch 2x -> half duration
  const fast = timeStretchWsola([tone], sr, 2.0);
  assert.ok(Math.abs(fast[0].length - len / 2) < 120);

  // Pitch shift +5 semitones -> EXACT same sample count (duration preserved), waveform modified
  const shifted = pitchShiftChannels([tone], sr, 5);
  assert.equal(shifted[0].length, tone.length);
  let diffSum = 0;
  for (let i = 100; i < 1000; i++) diffSum += Math.abs(shifted[0][i] - tone[i]);
  assert.ok(diffSum > 10);

  const gated = spectralNoiseGate([new Float32Array(1000).fill(0.001)], sr, -30, 0.9, 80);
  assert.equal(gated[0].length, 1000);
});

test('Suite 07 Video & GIF Engines: gifenc encode -> parseGifFrames round-trip, SRT parser, speed timing & aspect geometry', () => {
  // Encode 2 frames (4x4) with gifenc
  const gif = GIFEncoder();
  const frame1 = new Uint8ClampedArray(4 * 4 * 4);
  const frame2 = new Uint8ClampedArray(4 * 4 * 4);
  for (let i = 0; i < 16; i++) {
    frame1[i * 4] = 255; frame1[i * 4 + 3] = 255; // Red
    frame2[i * 4 + 2] = 255; frame2[i * 4 + 3] = 255; // Blue
  }
  const p1 = quantize(frame1, 16);
  gif.writeFrame(applyPalette(frame1, p1), 4, 4, {palette: p1, delay: 120, repeat: 0});
  const p2 = quantize(frame2, 16);
  gif.writeFrame(applyPalette(frame2, p2), 4, 4, {palette: p2, delay: 200});
  gif.finish();
  const gifBytes = gif.bytes();

  assert.equal(detectFileSignature(gifBytes), 'gif');
  const parsed = parseGifFrames(gifBytes);
  assert.equal(parsed.width, 4);
  assert.equal(parsed.height, 4);
  assert.equal(parsed.frames.length, 2);
  assert.equal(parsed.frames[0].delayMs, 120);
  assert.equal(parsed.frames[1].delayMs, 200);
  assert.equal(parsed.frames[0].rgba[0], 255);
  assert.equal(parsed.frames[1].rgba[2], 255);

  const cues = parseSrtSubtitles(
    '1\n00:00:01,000 --> 00:00:03,500\nFirst line\n\n2\n00:00:04,000 --> 00:00:06,000\nSecond line'
  );
  assert.equal(cues.length, 2);
  assert.equal(cues[0].startSec, 1);
  assert.equal(cues[0].endSec, 3.5);
  assert.equal(cues[1].text, 'Second line');

  const timing = calcVideoPlaybackTiming(60, 30, 2);
  assert.equal(timing.resultingDurationSec, 30);
  assert.equal(timing.effectiveFps, 60);

  const fit = calcAspectGeometry(1920, 1080, 1080, 1920, 'fit');
  assert.equal(fit.dw, 1080);
  assert.ok(fit.dy > 0);
});
