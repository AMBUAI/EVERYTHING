import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {TOOLS_BATCH_09} from '../src/registry/toolsBatch09.ts';
import {ALL_TOOLS, getBatchTools} from '../src/registry/toolsRegistry.ts';
import {
  analyzeIpv6,
  buildFormattedDnsRecord,
  calcIpRangeFromCidr,
  calcNetworkTimingStats,
  convertIpv4AllFormats,
  formatMacAddress,
  lookupMacVendor,
  validateDomainSyntax,
  validateWebhookUrl,
} from '../src/suites/suite14-network/batch09NetEngines.ts';
import {
  classifyDuplicateFiles,
  cleanCsvDataset,
  computeCsvColumnStats,
  filterCsvRecords,
  flattenJsonPaths,
  generateSeedDataset,
  generateSqlDdl,
  inferJsonSchemaDraft07,
  parseCsvRfc4180,
  parseSqlDumpReadOnly,
  planFileOrganisation,
  previewBatchRename,
  previewExtensionRename,
  profileCsvDataset,
  selectAndReorderCsvColumns,
  serializeCsvRfc4180,
  validateJsonWithDraft07Subset,
} from '../src/suites/suite15-files/batch09FileDataEngines.ts';
import {
  analyzeEquipmentList,
  analyzeRunOfShowProgramme,
  assignGuestToTable,
  calcPersonalExpiryCountdown,
  checkInEventGuest,
  detectVolunteerOverlaps,
  findAvailableAppointmentSlots,
  summarizeEventBudget,
  summarizeRsvpStatuses,
} from '../src/suites/suite20-productivity/batch09EventsEngines.ts';
import {
  calcBizExpiryStatus,
  calcDocumentTotals,
  calcKpiPerformance,
  calcLeaveDaysInclusive,
  calcPaymentBalance,
  calcShiftDurationMinutes,
  calcStockLedgerBalance,
  calcWorkHoursBreakdown,
  detectLeaveOverlaps,
  detectShiftOverlaps,
  generateStructuredPdf,
  validateBarcodeValue,
} from '../src/suites/suite27-business/batch09BizEngines.ts';

test('Batch 09 Registry & Routing: >= 1090 total tools, 100 Batch 09 tools (#801..#900), availability counts, explicit routes & security hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 1090);
  const b9 = getBatchTools('batch-09');
  assert.equal(b9.length, 100);
  assert.equal(TOOLS_BATCH_09.length, 100);
  assert.equal(b9[0].batchNumber, '801');
  assert.equal(b9[b9.length - 1].batchNumber, '900');

  const nums = new Set(b9.map((t) => Number(t.batchNumber)));
  for (let n = 801; n <= 900; n++) {
    assert.ok(nums.has(n), `Missing Batch 09 tool #${n}`);
  }

  const seenIds = new Set<string>();
  for (const t of ALL_TOOLS) {
    assert.equal(seenIds.has(t.id), false, `Duplicate tool ID: ${t.id}`);
    seenIds.add(t.id);
  }

  const onlineIds = b9.filter((t) => t.availability === 'ONLINE_REQUIRED').map((t) => t.batchNumber);
  const devDepIds = b9.filter((t) => t.availability === 'DEVICE_DEPENDENT').map((t) => t.batchNumber);
  const hybridIds = b9.filter((t) => t.availability === 'HYBRID').map((t) => t.batchNumber);
  const offlineCount = b9.filter((t) => t.availability === 'OFFLINE').length;

  assert.deepEqual(onlineIds, ['851', '853', '854', '855', '856', '857', '866', '869', '870', '872', '873']);
  assert.deepEqual(devDepIds, ['831', '852', '868']);
  assert.deepEqual(hybridIds, ['823', '875', '879']);
  assert.equal(offlineCount, 83);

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

  for (const t of b9) {
    const code = readSuite(t.suiteId);
    assert.ok(
      code.includes(`'${t.componentKey}'`),
      `Tool ${t.id} (${t.componentKey}) missing explicit componentKey branch in ${t.suiteId}`
    );
  }

  const batch09Files = [
    'src/registry/toolsBatch09.ts',
    'src/suites/suite27-business/batch09BizEngines.ts',
    'src/suites/suite27-business/batch09BizPartA.tsx',
    'src/suites/suite27-business/batch09BizPartB.tsx',
    'src/suites/suite15-files/batch09FileDataEngines.ts',
    'src/suites/suite15-files/batch09FilesPartA.tsx',
    'src/suites/suite15-files/batch09FilesPartB.tsx',
    'src/suites/suite14-network/batch09NetEngines.ts',
    'src/suites/suite14-network/batch09NetPartA.tsx',
    'src/suites/suite14-network/batch09NetPartB.tsx',
    'src/suites/suite20-productivity/batch09EventsEngines.ts',
    'src/suites/suite20-productivity/batch09EventsPartA.tsx',
    'src/suites/suite20-productivity/batch09EventsPartB.tsx',
  ];
  for (const rel of batch09Files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.equal(/\beval\s*\(/.test(content), false, `Forbidden eval() in ${rel}`);
    assert.equal(/\bnew\s+Function\b/.test(content), false, `Forbidden new Function in ${rel}`);
    assert.equal(/dangerouslySetInnerHTML/.test(content), false, `Forbidden dangerouslySetInnerHTML in ${rel}`);
    assert.equal(/Math\.random\s*\(/.test(content), false, `Forbidden Math.random() in ${rel}`);
    assert.equal(/window\.alert\s*\(/.test(content), false, `Forbidden window.alert() in ${rel}`);
    assert.equal(/window\.open\s*\(/.test(content), false, `Forbidden window.open() in ${rel}`);
  }

  assert.ok(searchTools({query: 'Invoice Generator'}).some((t) => t.id === 'b9-802-invoice-generator'));
  assert.ok(searchTools({query: 'CSV Data Cleaner'}).some((t) => t.id === 'b9-837-csv-data-cleaner'));
  assert.ok(searchTools({query: 'Subnet Calculator'}).some((t) => t.id === 'b9-859-subnet-calculator'));
  assert.ok(searchTools({query: 'Personal Administration Dashboard'}).some((t) => t.id === 'b9-900-personal-administration-dashboard'));
});

test('Batch 09 Small Business & Operations Engines (#801..#825)', async () => {
  const totals = calcDocumentTotals(
    [
      {id: '1', description: 'Consulting', qty: 2, unitPrice: 100, discountPct: 10, taxPct: 5},
      {id: '2', description: 'Setup', qty: 1, unitPrice: 50, discountPct: 0, taxPct: 0},
    ],
    10,
    10
  );
  assert.equal(totals.ok, true);
  assert.equal(totals.subtotal, 250);
  assert.equal(totals.lineDiscounts, 20);
  assert.equal(totals.overallDiscount, 23);
  assert.equal(totals.taxableAmount, 207);
  assert.equal(totals.lineTaxes, 9);
  assert.equal(totals.overallTax, 20.7);
  assert.equal(totals.totalTax, 29.7);
  assert.equal(totals.grandTotal, 236.7);

  const overdue = calcPaymentBalance(500, [{id: 'p1', amount: 200, dateYmd: '2026-05-01'}], '2026-05-05', '2026-05-10');
  assert.equal(overdue.ok, true);
  assert.equal(overdue.remainingBalance, 300);
  assert.equal(overdue.status, 'Overdue');
  assert.equal(overdue.daysOverdue, 5);

  const paid = calcPaymentBalance(200, [{id: 'p1', amount: 200, dateYmd: '2026-05-01'}], '2026-05-05', '2026-05-10');
  assert.equal(paid.status, 'Paid');

  const stock = calcStockLedgerBalance(
    10,
    [
      {id: 'm1', sku: 'SKU-1', type: 'Purchase', quantity: 5, timestamp: '2026-05-01', reference: 'PO1', notes: ''},
      {id: 'm2', sku: 'SKU-1', type: 'Sale', quantity: 8, timestamp: '2026-05-02', reference: 'INV1', notes: ''},
      {id: 'm3', sku: 'SKU-1', type: 'Damaged', quantity: 2, timestamp: '2026-05-03', reference: 'DMG', notes: ''},
      {id: 'm4', sku: 'SKU-1', type: 'Adjustment', quantity: -1, timestamp: '2026-05-04', reference: 'ADJ', notes: ''},
    ],
    5
  );
  assert.equal(stock.currentBalance, 4);
  assert.equal(stock.damaged, 2);
  assert.equal(stock.belowReorder, true);

  assert.equal(validateBarcodeValue('4006381333931', 'EAN13').ok, true);
  assert.equal(validateBarcodeValue('4006381333939', 'EAN13').ok, false);
  assert.equal(validateBarcodeValue('96385074', 'EAN8').ok, true);
  assert.equal(validateBarcodeValue('ABC-123', 'CODE39').ok, true);
  assert.equal(validateBarcodeValue('abc_123', 'CODE39').ok, false);

  const night = calcShiftDurationMinutes('22:00', '06:00', 30);
  assert.equal(night.ok, true);
  assert.equal(night.crossedMidnight, true);
  assert.equal(night.grossMinutes, 480);
  assert.equal(night.netMinutes, 450);

  const shiftOv = detectShiftOverlaps([
    {id: '1', employee: 'Maya', dateYmd: '2026-05-10', startTime: '09:00', endTime: '13:00', breakMinutes: 0, role: 'Desk'},
    {id: '2', employee: 'Maya', dateYmd: '2026-05-10', startTime: '12:00', endTime: '16:00', breakMinutes: 0, role: 'Support'},
  ]);
  assert.equal(shiftOv.length, 1);
  assert.equal(shiftOv[0].overlapMinutes, 60);

  const leaveDays = calcLeaveDaysInclusive('2026-06-01', '2026-06-03');
  assert.equal(leaveDays.ok, true);
  assert.equal(leaveDays.days, 3);
  assert.equal(
    detectLeaveOverlaps([
      {id: 'l1', employee: 'Rohan', leaveType: 'Annual', startDateYmd: '2026-06-01', endDateYmd: '2026-06-04', status: 'Approved', reason: ''},
      {id: 'l2', employee: 'Rohan', leaveType: 'Sick', startDateYmd: '2026-06-03', endDateYmd: '2026-06-05', status: 'Pending', reason: ''},
    ]).length,
    1
  );

  const wh = calcWorkHoursBreakdown([{id: 'w1', label: 'Long shift', startTime: '08:00', endTime: '20:30', breakMinutes: 30}], 10);
  assert.equal(wh.ok, true);
  assert.equal(wh.totalHours, 12);
  assert.equal(wh.regularHours, 10);
  assert.equal(wh.overtimeHours, 2);

  assert.equal(calcBizExpiryStatus('2026-05-01', 30, '2026-05-10').status, 'Expired');
  assert.equal(calcBizExpiryStatus('2026-05-20', 30, '2026-05-10').status, 'Expiring Soon');
  assert.equal(calcKpiPerformance(100, 110, 'higher_better').status, 'Target Met');

  const pdfBytes = await generateStructuredPdf('Invoice #1', 'Test PDF', [{heading: 'Summary', lines: ['Total Rs. 100']}]);
  assert.ok(pdfBytes.length > 100);
});

test('Batch 09 File & Data Management Engines (#826..#850)', () => {
  const ren = previewBatchRename(['Report Final.pdf', 'Report Draft.pdf'], {
    prefix: '',
    suffix: '',
    find: 'Report ',
    replace: '',
    datePattern: '',
    seqEnabled: false,
    seqStart: 1,
    seqPad: 3,
    caseMode: 'lower',
  });
  assert.equal(ren.hasCollisions, false);
  assert.deepEqual(ren.rows.map((r) => r.newName), ['final.pdf', 'draft.pdf']);

  const coll = previewExtensionRename(['a.txt', 'a.md'], 'log');
  assert.equal(coll.hasCollisions, true);

  const org = planFileOrganisation([{name: 'invoice_jan.pdf', lastModified: Date.UTC(2026, 0, 15)}], {
    groupByExtension: true,
    dateGrouping: 'year-month',
    namePattern: 'invoice',
    patternFolder: 'Invoices',
    customExtMap: {},
  });
  assert.equal(org[0].targetPath, 'Invoices/2026-01/invoice_jan.pdf');

  const dup = classifyDuplicateFiles([
    {id: '1', name: 'a.bin', size: 100, sha256: 'abc'},
    {id: '2', name: 'copy.bin', size: 100, sha256: 'abc'},
    {id: '3', name: 'notes.txt', size: 10, sha256: 'h1'},
    {id: '4', name: 'Notes.txt', size: 12, sha256: 'h2'},
  ]);
  assert.equal(dup.exactContentGroups.length, 1);
  assert.equal(dup.nameOnlyGroups.length, 1);

  const rawCsv = 'Name,Note,Score\r\n"Alice, Jr.","Said ""Hi""\nLine2",95\r\nBob,Simple,85\r\nBob,Simple,85\r\n,,\r\n';
  const parsed = parseCsvRfc4180(rawCsv);
  assert.equal(parsed[1][0], 'Alice, Jr.');
  assert.equal(parsed[1][1], 'Said "Hi"\nLine2');
  assert.equal(parseCsvRfc4180(serializeCsvRfc4180(parsed)).length, parsed.length);

  const cleaned = cleanCsvDataset(rawCsv, {removeEmptyRows: true, trimWhitespace: true, removeDuplicateRows: true});
  assert.equal(cleaned.removedEmptyCount, 1);
  assert.equal(cleaned.removedDuplicateCount, 1);
  assert.equal(cleaned.rows.length, 2);

  const reordered = selectAndReorderCsvColumns(cleaned.headers, cleaned.rows, ['Score', 'Name']);
  assert.deepEqual(reordered.headers, ['Score', 'Name']);

  const filtered = filterCsvRecords(cleaned.headers, cleaned.rows, [{id: 'f1', column: 'Score', op: 'gt', value: '90'}]);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0][0], 'Alice, Jr.');

  const stats = computeCsvColumnStats(['Val'], [['10'], ['20'], ['30'], ['']]);
  assert.equal(stats[0].detectedType, 'numeric');
  assert.equal(stats[0].missing, 1);
  assert.equal(stats[0].mean, 20);
  assert.equal(stats[0].median, 20);

  const flat = flattenJsonPaths({user: {name: 'Neha', scores: [10, 20]}});
  assert.ok(flat.nodes.some((n) => n.path === '$.user.scores[1]' && n.valuePreview === '20'));

  const inferred = inferJsonSchemaDraft07({id: 1, tag: 'ok'});
  const validRes = validateJsonWithDraft07Subset({id: 2, tag: 'yes'}, inferred.schema);
  assert.equal(validRes.valid, true);
  const badRes = validateJsonWithDraft07Subset({id: 'wrong'}, inferred.schema);
  assert.equal(badRes.valid, false);
  assert.ok(badRes.errors.length >= 2);

  const ddl = generateSqlDdl([
    {
      id: 't1',
      name: 'orders',
      columns: [
        {id: 'c1', name: 'id', type: 'INTEGER', primaryKey: true, nullable: false},
        {id: 'c2', name: 'customer_id', type: 'INTEGER', primaryKey: false, nullable: false, foreignTable: 'customers', foreignColumn: 'id'},
      ],
    },
  ]);
  assert.ok(ddl.includes('FOREIGN KEY (customer_id) REFERENCES customers(id)'));

  const sqlDump = parseSqlDumpReadOnly("CREATE TABLE items (id INT, title TEXT); INSERT INTO items VALUES (1, 'a;b');");
  assert.equal(sqlDump.executed, false);
  assert.equal(sqlDump.tableDefinitions[0].tableName, 'items');
  assert.equal(sqlDump.insertCountByTable.items, 1);

  const seed = generateSeedDataset('users', [{id: 's1', name: 'id', type: 'integer', nullablePct: 0, unique: true}], 5);
  assert.equal(seed.syntheticTestData, true);
  assert.equal(seed.rows.length, 5);

  const prof = profileCsvDataset('city,pop\nDelhi,100\nPune,50\nPune,50');
  assert.equal(prof.rowCount, 3);
  assert.equal(prof.duplicateRowCount, 1);
});

test('Batch 09 Internet & Network Engines (#851..#875)', () => {
  const oui = lookupMacVendor('b8-27-eb-11-22-33');
  assert.equal(oui.ok, true);
  assert.equal(oui.matched, true);
  assert.ok(oui.vendor.includes('Raspberry Pi'));

  const laMac = lookupMacVendor('02:00:00:11:22:33');
  assert.equal(laMac.locallyAdministered, true);

  const ipv4 = convertIpv4AllFormats('192.168.1.1');
  assert.equal(ipv4.ok, true);
  assert.equal(ipv4.hexWithPrefix, '0xC0A80101');
  assert.equal(ipv4.integer, 3232235777);

  const r31 = calcIpRangeFromCidr('10.0.0.0/31');
  assert.equal(r31.ok, true);
  assert.equal(r31.subnet?.usableHosts, 2);
  const r32 = calcIpRangeFromCidr('10.0.0.5/32');
  assert.equal(r32.ok, true);
  assert.equal(r32.subnet?.usableHosts, 1);
  assert.equal(calcIpRangeFromCidr('10.0.0.0/24', 26).childSubnetCount, 4);

  assert.equal(validateDomainSyntax('sub.example.com').valid, true);
  assert.equal(validateDomainSyntax('example.123').valid, false);
  assert.equal(validateDomainSyntax('münchen.de').isIdn, true);

  const mxRec = buildFormattedDnsRecord({type: 'MX', host: '@', ttl: 3600, value: 'mail.example.com', priority: 10});
  assert.equal(mxRec.ok, true);
  assert.ok(mxRec.zoneLine.includes('IN\tMX\t10\tmail.example.com.'));

  const timing = calcNetworkTimingStats([
    {ok: true, durationMs: 20},
    {ok: true, durationMs: 40},
    {ok: false, durationMs: 0},
  ]);
  assert.equal(timing.attempts, 3);
  assert.equal(timing.succeeded, 2);
  assert.equal(timing.avgMs, 30);
  assert.equal(timing.jitterMs, 20);

  assert.equal(validateWebhookUrl('https://example.org/hook').ok, true);
  assert.equal(validateWebhookUrl('ftp://example.org/file').ok, false);
  assert.equal(analyzeIpv6('2001:0db8:0000:0000:0000:0000:0000:0001').compressed, '2001:db8::1');
  assert.equal(formatMacAddress('aabb.ccdd.eeff').colonUpper, 'AA:BB:CC:DD:EE:FF');
});

test('Batch 09 Events & Personal Administration Engines (#876..#900)', () => {
  const rsvp = summarizeRsvpStatuses([
    {rsvpStatus: 'Accepted'},
    {rsvpStatus: 'Accepted'},
    {rsvpStatus: 'Declined'},
    {rsvpStatus: 'Maybe'},
  ]);
  assert.equal(rsvp.total, 4);
  assert.equal(rsvp.accepted, 2);

  const guest = {
    id: 'g1',
    kind: 'b9_event_guest' as const,
    eventId: 'e1',
    name: 'Kiran',
    contact: 'kiran@example.invalid',
    category: 'VIP',
    rsvpStatus: 'Accepted' as const,
    checkedIn: false,
    notes: '',
  };
  const firstIn = checkInEventGuest(guest, '2026-05-10T09:00:00Z');
  assert.equal(firstIn.ok, true);
  const dupIn = checkInEventGuest(firstIn.updated, '2026-05-10T09:05:00Z');
  assert.equal(dupIn.ok, false);
  assert.equal(dupIn.duplicate, true);

  const tables = [
    {id: 't1', name: 'Table 1', capacity: 1, guestIds: []},
    {id: 't2', name: 'Table 2', capacity: 2, guestIds: []},
  ];
  const s1 = assignGuestToTable(tables, 'g1', 't1', false);
  assert.equal(s1.ok, true);
  const dupSeat = assignGuestToTable(s1.tables, 'g1', 't2', false);
  assert.equal(dupSeat.ok, false);
  const fullSeat = assignGuestToTable(s1.tables, 'g2', 't1', false);
  assert.equal(fullSeat.ok, false);
  const moved = assignGuestToTable(s1.tables, 'g1', 't2', true);
  assert.equal(moved.ok, true);
  assert.deepEqual(moved.tables[1].guestIds, ['g1']);

  const bud = summarizeEventBudget(
    [{id: 'b1', eventId: 'e1', category: 'Venue', allocated: 1000, estimated: 950}],
    [{id: 'x1', eventId: 'e1', category: 'venue', description: 'Deposit', amount: 400, dateYmd: '2026-05-01', paymentStatus: 'Deposit', notes: ''}]
  );
  assert.equal(bud.totalActual, 400);
  assert.equal(bud.remainingVsAllocated, 600);

  const ros = analyzeRunOfShowProgramme([
    {id: 'r2', eventId: 'e1', title: 'Keynote', startTime: '09:30', durationMinutes: 45, owner: 'Host', description: '', dependencies: ''},
    {id: 'r1', eventId: 'e1', title: 'Doors Open', startTime: '09:00', durationMinutes: 45, owner: 'Staff', description: '', dependencies: ''},
  ]);
  assert.equal(ros.sorted[0].id, 'r1');
  assert.equal(ros.overlaps.length, 1);
  assert.equal(ros.overlaps[0].overlapMinutes, 15);
  assert.equal(ros.finalEndTime, '10:15');

  const volOv = detectVolunteerOverlaps([
    {id: 'v1', eventId: 'e1', volunteer: 'Sam', task: 'Gate', dateYmd: '2026-05-10', startTime: '08:00', endTime: '11:00', location: 'A', contact: '', status: 'Assigned'},
    {id: 'v2', eventId: 'e1', volunteer: 'Sam', task: 'Stage', dateYmd: '2026-05-10', startTime: '10:30', endTime: '12:00', location: 'B', contact: '', status: 'Confirmed'},
  ]);
  assert.equal(volOv.length, 1);

  const eq = analyzeEquipmentList([
    {id: 'q1', eventId: 'e1', item: 'Mic', requiredQty: 4, availableQty: 2, location: 'Stage', packed: true, returned: false},
  ]);
  assert.equal(eq.shortages[0].deficit, 2);
  assert.equal(eq.unreturned.length, 1);

  const slots = findAvailableAppointmentSlots({
    workStart: '09:00',
    workEnd: '12:00',
    durationMinutes: 60,
    bufferMinutes: 0,
    busyPeriods: [{startTime: '10:00', endTime: '11:00'}],
  });
  assert.equal(slots.ok, true);
  assert.deepEqual(slots.slots.map((s) => `${s.startTime}-${s.endTime}`), ['09:00-10:00', '11:00-12:00']);

  assert.equal(calcPersonalExpiryCountdown('2026-05-20', 30, '2026-05-10').status, 'Due Soon');
  assert.equal(calcPersonalExpiryCountdown('2026-05-01', 30, '2026-05-10').status, 'Expired');
});
