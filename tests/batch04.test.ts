import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import JSZip from 'jszip';
import {searchTools} from '../src/registry/search.ts';
import {TOOLS_BATCH_04} from '../src/registry/toolsBatch04.ts';
import {ALL_TOOLS, getBatchTools} from '../src/registry/toolsRegistry.ts';
import {
  addToDate,
  calcAgeFromDob,
  calcBusinessDays,
  calcCalendarDiff,
  calcSolarTimesNoaa,
  calcWorkShifts,
  convertBetweenTimezones,
  convertDateFormat,
  convertUnixTimestamp,
  evaluateMeetingSlot,
  generateMonthCalendarGrid,
  getDstStatusForZone,
  getWeekNumberInfo,
  isLeapYear,
  sumTimeDurations,
} from '../src/suites/suite12-datetime/dateTimeEngines.ts';
import {
  analyzeIpv6,
  calcBandwidthRequirements,
  calcIpv4Subnet,
  calcTransferTime,
  evaluateSpfCandidates,
  explainIpv4ToIpv6,
  formatMacAddress,
  generateIpv4Range,
  inspectUrlEncoding,
  parseUserAgentBestEffort,
} from '../src/suites/suite14-network/networkEngines.ts';
import {
  analyzeFilenameOrPath,
  calcFileSizeStats,
  categorizeFilename,
  computeBufferDigest,
  convertFileSizeUnits,
  exportFileListingText,
  findExactDuplicates,
  generateRenamedPreview,
  identifyExtension,
  identifyFileMagicSignature,
  joinChunksWithManifest,
  sanitizeArchiveEntryPath,
  splitBytesIntoChunks,
  validateSelectiveBackupBundle,
} from '../src/suites/suite15-files/fileEngines.ts';
import {
  ensureObjectUrlTracker,
  fetchWithTimeout,
  formatBytes,
  getTrackedObjectUrls,
  releaseTrackedObjectUrls,
} from '../src/utils/toolHelpers.ts';

test('Batch 04 Registry & Routing: >= 590 total tools (including later batches), 100 Batch 04 tools (#301..#400), unique IDs & explicit routes', () => {
  assert.ok(ALL_TOOLS.length >= 590);
  const b4 = getBatchTools('batch-04');
  assert.equal(b4.length, 100);
  assert.equal(b4[0].batchNumber, '301');
  assert.equal(b4[b4.length - 1].batchNumber, '400');

  const nums = new Set(b4.map((t) => Number(t.batchNumber)));
  for (let n = 301; n <= 400; n++) {
    assert.ok(nums.has(n), `Missing Batch 04 tool #${n}`);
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

  for (const t of TOOLS_BATCH_04) {
    const code = readSuite(t.suiteId);
    assert.ok(code.includes(`'${t.componentKey}'`), `Missing routing key ${t.componentKey} in ${t.suiteId}`);
  }
});

test('Batch 04 Search queries resolve tools 301..400 cleanly', () => {
  const r301 = searchTools({query: '#301'});
  assert.equal(r301[0]?.batchNumber, '301');

  const r400 = searchTools({query: '#400'});
  assert.equal(r400[0]?.batchNumber, '400');

  assert.ok(searchTools({query: 'sunrise'}).some((t) => t.id === 'b4-325-sunrise-sunset-calc'));
  assert.ok(searchTools({query: 'webhook'}).some((t) => t.id === 'b4-371-webhook-tester'));
  assert.ok(searchTools({query: 'zip archive extractor'}).some((t) => t.id === 'b4-388-zip-archive-extractor'));
});

test('Suite 12 Date & Time Engines: leap years, month-end clamp/overflow, DST transitions, shifts, workdays, ISO weeks & NOAA solar', () => {
  assert.equal(isLeapYear(2000).isLeap, true);
  assert.equal(isLeapYear(1900).isLeap, false);
  assert.equal(isLeapYear(2024).isLeap, true);
  assert.equal(isLeapYear(2026).isLeap, false);

  const clamped = addToDate('2026-01-31', {months: 1}, 'clamp');
  assert.equal(clamped.ok && clamped.resultDate === '2026-02-28', true);
  const clampedLeap = addToDate('2024-01-31', {months: 1}, 'clamp');
  assert.equal(clampedLeap.ok && clampedLeap.resultDate === '2024-02-29', true);
  const overflowed = addToDate('2026-01-31', {months: 1}, 'overflow');
  assert.equal(overflowed.ok && overflowed.resultDate === '2026-03-03', true);

  // DST spring forward nonexistent 2026-03-08 02:30 in America/New_York
  const dstNonexistent = convertBetweenTimezones('2026-03-08', '02:30', 'America/New_York', 'UTC');
  assert.equal(dstNonexistent.ok && dstNonexistent.status === 'nonexistent', true);

  // DST fall back ambiguous 2026-11-01 01:30 in America/New_York
  const dstAmbiguous = convertBetweenTimezones('2026-11-01', '01:30', 'America/New_York', 'UTC');
  assert.equal(dstAmbiguous.ok && dstAmbiguous.status === 'ambiguous', true);

  // Timezone day boundary change (Tokyo -> New York)
  const dayChange = convertBetweenTimezones('2026-06-15', '01:00', 'Asia/Tokyo', 'America/New_York');
  assert.equal(dayChange.ok && dayChange.destDate === '2026-06-14', true);

  assert.equal(getDstStatusForZone(Date.UTC(2026, 6, 1), 'Asia/Tokyo').observesDst, false);
  assert.equal(getDstStatusForZone(Date.UTC(2026, 6, 1), 'America/New_York').observesDst, true);

  // Negative & positive date diff
  const negDiff = calcCalendarDiff('2026-05-10', '2026-05-01', {includeStart: false, includeEnd: false});
  assert.equal(negDiff.ok && negDiff.isNegative && negDiff.signedTotalDays === -9, true);
  const posDiff = calcCalendarDiff('2026-05-01', '2026-05-10', {includeStart: true, includeEnd: true});
  assert.equal(posDiff.ok && posDiff.countedDays === 10, true);

  // Age check
  const age = calcAgeFromDob('2000-02-29', '2026-02-28');
  assert.equal(age.ok && age.years === 25, true);

  // Business days with Fri/Sat weekend vs Sat/Sun
  const friSat = calcBusinessDays('2026-06-01', '2026-06-07', [5, 6], ['2026-06-02']);
  assert.equal(friSat.ok && friSat.workingDays === 4, true);

  // Date format ambiguity guard
  const ambig = convertDateFormat('04/07/2026', 'AUTO', 'YYYY-MM-DD');
  assert.equal(ambig.ok, false);
  const unambiguous = convertDateFormat('04/07/2026', 'DD/MM/YYYY', 'YYYY-MM-DD');
  assert.equal(unambiguous.ok && unambiguous.normalizedYmd === '2026-07-04', true);

  // Week numbers
  const wk = getWeekNumberInfo('2026-01-01', 1);
  assert.equal(wk.ok && wk.isoWeek === 1, true);
  assert.equal(generateMonthCalendarGrid(2026, 2, 1).length, 5);
  assert.equal(generateMonthCalendarGrid(2026, 2, 0).length, 4);

  // Unix timestamp & duration sum
  const ux = convertUnixTimestamp('1700000000', 'seconds');
  assert.equal(ux.ok && ux.seconds === 1700000000, true);
  const sum = sumTimeDurations([
    {sign: 1, hours: 1, minutes: 30, seconds: 0},
    {sign: 1, hours: 0, minutes: 45, seconds: 30},
    {sign: -1, hours: 0, minutes: 15, seconds: 30},
  ]);
  assert.equal(sum.formattedHms, '02:00:00');

  // Overnight shift (22:00 -> 06:30 minus 30m break = 8h = 480m)
  const shifts = calcWorkShifts([{label: 'Night', startTime: '22:00', endTime: '06:30', breakMinutes: 30}]);
  assert.equal(shifts.ok && shifts.totalNetMinutes === 480, true);

  // Meeting planner & NOAA polar day
  const slot = evaluateMeetingSlot('2026-06-15', '14:00', 'UTC', [
    {tz: 'UTC', workStartHour: 9, workEndHour: 17},
    {tz: 'America/New_York', workStartHour: 9, workEndHour: 17},
    {tz: 'Asia/Tokyo', workStartHour: 9, workEndHour: 17},
  ]);
  assert.equal(slot.ok && slot.results.length === 3, true);
  const polar = calcSolarTimesNoaa(78.2232, 15.6267, '2026-06-21', 'Arctic/Longyearbyen');
  assert.equal(polar.ok && polar.status === 'polar_day', true);
});

test('Suite 14 Network Engines: IPv4 /0../32, IPv6, MAC, transfer, bandwidth, IP range limit, URL escapes & SPF', () => {
  const s24 = calcIpv4Subnet('192.168.1.42', 24);
  assert.equal(s24.ok && s24.networkAddress === '192.168.1.0' && s24.usableHosts === 254, true);
  assert.equal(calcIpv4Subnet('10.0.0.1', 31).usableHosts, 2);
  assert.equal(calcIpv4Subnet('10.0.0.1', 32).usableHosts, 1);
  assert.equal(calcIpv4Subnet('10.0.0.1', 0).networkAddress, '0.0.0.0');
  assert.equal(calcIpv4Subnet('10.0.0.1', '255.0.255.0').ok, false);

  const v6 = analyzeIpv6('2001:0db8:0000:0000:0000:0000:0000:0001/64');
  assert.equal(v6.ok && v6.compressed === '2001:db8::1', true);
  assert.equal(analyzeIpv6('2001::db8::1').ok, false);

  const mapped = explainIpv4ToIpv6('192.0.2.128');
  assert.equal(mapped.ok && mapped.dottedMapped === '::ffff:192.0.2.128', true);

  const mac = formatMacAddress('aa-bb-cc-11-22-33');
  assert.equal(mac.ok && mac.colonUpper === 'AA:BB:CC:11:22:33' && mac.dotLower === 'aabb.cc11.2233', true);

  const tr = calcTransferTime(1, 'GB', 100, 'Mbps', 100);
  assert.equal(tr.ok && Math.round(tr.seconds) === 80, true);
  const bw = calcBandwidthRequirements({
    concurrentTransfers: 1,
    transferTargetMbps: 20,
    videoStreams: 2,
    videoBitrateMbps: 5,
    concurrentUsers: 5,
    perUserMbps: 2,
    overheadPct: 25,
  });
  assert.equal(bw.ok && bw.recommendedMbps === 50, true);

  assert.equal(generateIpv4Range('cidr', '10.0.0.0', '/16', 512).ok, false);
  const smallRange = generateIpv4Range('cidr', '10.0.0.0', '/30', 512);
  assert.equal(smallRange.ok && smallRange.totalCount === 4, true);

  assert.ok(parseUserAgentBestEffort('Mozilla/5.0 Chrome/126.0.0.0 Safari/537.36').browser.includes('Chrome'));

  const urlBad = inspectUrlEncoding('https://example.com/?q=%ZZbad');
  assert.equal(urlBad.hasInvalidEscapes, true);
  const urlOk = inspectUrlEncoding('https://example.com/?q=hello%20world');
  assert.equal(urlOk.hasInvalidEscapes, false);
  assert.equal(urlOk.queryParameters[0]?.value, 'hello world');

  const spf = evaluateSpfCandidates(['"v=spf1 +all"']);
  assert.ok(spf.warnings.some((w) => w.includes('+all')));
});

test('Suite 15 File Engines: 0-byte edge cases, magic bytes mismatch, hashes, duplicates, split/join round-trip, ZIP traversal & backup validation', async () => {
  const sizes = convertFileSizeUnits(1, 'KiB');
  assert.equal(sizes?.B, '1,024');
  assert.equal(calcFileSizeStats([{name: 'empty.txt', size: 0}, {name: 'a.bin', size: 10}]).emptyCount, 1);
  assert.equal(identifyExtension('.ts')?.ambiguous, true);

  // Magic-byte PNG disguised as .jpg
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const sig = identifyFileMagicSignature(pngBytes, 'photo.jpg');
  assert.equal(sig.detectedFormat, 'PNG Image');
  assert.equal(sig.extensionMatches, 'mismatch');
  assert.equal(identifyFileMagicSignature(new Uint8Array(0), 'zero.bin').category, 'Empty');

  // Duplicates
  const a1 = new Uint8Array([1, 2, 3, 4]);
  const a2 = new Uint8Array([1, 2, 3, 4]);
  const b1 = new Uint8Array([1, 2, 3, 5]);
  const dups = await findExactDuplicates([
    {id: '1', name: 'a1.bin', size: 4, bytes: a1},
    {id: '2', name: 'a2.bin', size: 4, bytes: a2},
    {id: '3', name: 'b1.bin', size: 4, bytes: b1},
  ]);
  assert.equal(dups.length, 1);
  assert.equal(dups[0].files.length, 2);

  // Split & join round-trip + corruption rejection
  const payload = new Uint8Array(500);
  for (let i = 0; i < payload.length; i++) payload[i] = i & 255;
  const split = await splitBytesIntoChunks(payload, 'sample.bin', 'chunkCount', 3);
  assert.equal(split.ok && split.chunks?.length === 3, true);
  const rejoined = await joinChunksWithManifest(JSON.stringify(split.manifest), split.chunks!);
  assert.equal(rejoined.ok && rejoined.outputName === 'sample.bin', true);
  assert.deepEqual(rejoined.bytes, payload);

  const tampered = split.chunks!.map((c, idx) => (idx === 0 ? {name: c.name, bytes: new Uint8Array(c.bytes.length).fill(9)} : c));
  const badJoin = await joinChunksWithManifest(JSON.stringify(split.manifest), tampered);
  assert.equal(badJoin.ok, false);

  // ZIP traversal rejection & invalid ZIP rejection
  assert.equal(sanitizeArchiveEntryPath('../etc/passwd').safe, false);
  assert.equal(sanitizeArchiveEntryPath('/abs/file.txt').safe, false);
  assert.equal(sanitizeArchiveEntryPath('dir\\evil.txt').safe, false);
  assert.equal(sanitizeArchiveEntryPath('C:boot.ini').safe, false);
  assert.equal(sanitizeArchiveEntryPath('folder/safe-file.txt').safe, true);
  await assert.rejects(() => JSZip.loadAsync(new Uint8Array([1, 2, 3, 4])));

  // Rename collision & invalid chars
  const ren = generateRenamedPreview(['a.txt', 'b.txt'], {mode: 'batch', prefix: 'same', useSequence: false, find: 'a', replace: 'b'});
  assert.equal(ren.hasCollisions, true);

  assert.equal(categorizeFilename('2026-invoice.pdf', 'application/pdf', [{pattern: 'invoice', category: 'Billing'}]), 'Billing');
  assert.ok(exportFileListingText([{name: 'a.txt', extension: 'txt', size: 5, lastModified: 0, type: 'text/plain'}], 'csv', ['name', 'size']).includes('a.txt,5'));
  assert.ok(analyzeFilenameOrPath('CON.txt').warnings.length > 0);
  assert.ok((await computeBufferDigest(new Uint8Array(0), 'SHA-256')).length === 64);

  assert.equal(validateSelectiveBackupBundle({app: 'OTHER'}), false);
  assert.equal(
    validateSelectiveBackupBundle({
      app: 'EVERYTHING',
      schemaVersion: 1,
      backupType: 'selective',
      exportedAt: new Date().toISOString(),
      includedSections: ['favorites'],
      stores: {},
    }),
    true
  );
});

test('File Renamer datePrefix & Tool Helpers: tracked URLs, formatBytes & fetchWithTimeout guards', async () => {
  const dated = generateRenamedPreview(['report.pdf', 'notes.txt'], {
    mode: 'batch',
    datePrefix: '2026-11-27',
    useSequence: true,
    seqStart: 1,
    seqPad: 2,
  });
  assert.equal(dated.hasCollisions, false);
  assert.equal(dated.rows[0].newName, '2026-11-27_report_01.pdf');
  assert.equal(dated.rows[1].newName, '2026-11-27_notes_02.txt');

  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(2048), '2.00 KB');

  ensureObjectUrlTracker();
  const url = URL.createObjectURL(new Blob(['hello'], {type: 'text/plain'}));
  assert.ok(getTrackedObjectUrls().some((item) => item.url === url));
  assert.equal(releaseTrackedObjectUrls([url]), 1);
  assert.equal(getTrackedObjectUrls().some((item) => item.url === url), false);

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response('Too Many Requests', {status: 429, headers: {'Retry-After': '12'}});
    await assert.rejects(() => fetchWithTimeout('https://example.test/rate-limit'), /HTTP 429.*12s/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
