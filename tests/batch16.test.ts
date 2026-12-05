import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_16} from '../src/registry/toolsBatch16.ts';
import {ALL_TOOLS, getBatchTools, getToolById, getToolsBySuite} from '../src/registry/toolsRegistry.ts';
import {
  calcAntennaLengths,
  calcFreeSpacePathLoss,
  calcInternationalCallCost,
  calcRadioLinkBudget,
  calcTelecomDataPlan,
  compareMobileDataPackages,
  convertRfPower,
  countSmsSegments,
  decodeDtmfGoertzel,
  decodeMorseAudioSamples,
  normalizePhoneNumber,
  planRadioChannels,
  renderSmsTemplate,
  rfFrequencyToWavelength,
  rfWavelengthToFrequency,
  synthesizeDtmfSequence,
  synthesizeMorseAudio,
} from '../src/suites/suite60-telecom-radio/batch16TelecomEngines.ts';
import {
  allocateExamRoomSeating,
  auditTeacherAllocations,
  checkDuplicateEnrolment,
  consolidateAttendance,
  detectExamScheduleConflicts,
  detectInvigilatorConflicts,
  detectTimeWindowOverlaps,
  detectTimetableConflicts,
  evaluatePromotionRuleCheck,
  evaluateSubjectMark,
  groupFeeArrears,
} from '../src/suites/suite61-education-admin/batch16EduAdminEngines.ts';
import {
  allocateFacilityUtilityCost,
  calcBuildingOccupancy,
  calcLeaseEscalationSchedule,
  calcRentArrearsAgeing,
} from '../src/suites/suite62-property-facility/batch16PropertyEngines.ts';
import {
  calcBillableHoursSummary,
  calcProjectBudgetVariance,
  calcRetainerStatus,
  calcServiceProposalTotals,
  calcSlaPerformance,
} from '../src/suites/suite63-prof-services/batch16ProfServicesEngines.ts';

test('Batch 16 Registry & Routing: >= 1,886 total tools, 100 Batch 16 tools (#1501–#1600), suite-60..63 routing & hygiene', () => {
  assert.ok(ALL_TOOLS.length >= 1886);
  const b16 = getBatchTools('batch-16');
  assert.equal(b16.length, 100);
  assert.equal(TOOLS_BATCH_16.length, 100);

  const nums = new Set(b16.map((t) => Number(t.batchNumber)));
  for (let n = 1501; n <= 1600; n++) {
    assert.ok(nums.has(n), `Missing Batch 16 tool #${n}`);
  }

  for (let b = 1; b <= 16; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length, 'Duplicate tool IDs detected');
  assert.ok(SUITES.length >= 67, 'Expected at least 67 registered suites');

  for (const s of SUITES) {
    assert.ok(getToolsBySuite(s.id).length > 0, `Suite ${s.id} has no tools`);
  }

  for (const t of b16) {
    const num = Number(t.batchNumber);
    if (num <= 1525) assert.equal(t.suiteId, 'suite-60');
    else if (num <= 1550) assert.equal(t.suiteId, 'suite-61');
    else if (num <= 1575) assert.equal(t.suiteId, 'suite-62');
    else assert.equal(t.suiteId, 'suite-63');
  }

  const readDirCode = (dir: string) =>
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'))
      .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
      .join('\n');

  const suiteWrapperCode: Record<string, string> = {
    'suite-60': readDirCode(path.resolve(process.cwd(), 'src/suites/suite60-telecom-radio')),
    'suite-61': readDirCode(path.resolve(process.cwd(), 'src/suites/suite61-education-admin')),
    'suite-62': readDirCode(path.resolve(process.cwd(), 'src/suites/suite62-property-facility')),
    'suite-63': readDirCode(path.resolve(process.cwd(), 'src/suites/suite63-prof-services')),
  };

  for (const t of b16) {
    assert.ok(suiteWrapperCode[t.suiteId]?.includes(`'${t.componentKey}'`), `${t.id} key ${t.componentKey} missing in ${t.suiteId}`);
  }

  // Verify dashboard quick-link IDs resolve cleanly
  const shortcuts = [
    'b16-1501-phone-number-normaliser',
    'b16-1507-data-recharge-expiry-tracker',
    'b16-1514-radio-link-budget-calculator',
    'b16-1521-dtmf-tone-generator',
    'b16-1523-morse-code-audio-transmitter',
    'b16-1526-student-admission-register',
    'b16-1529-classroom-timetable-manager',
    'b16-1532-student-fee-collection-register',
    'b16-1539-marks-entry-register',
    'b16-1541-student-report-card-builder',
    'b16-1551-property-portfolio-register',
    'b16-1555-rent-collection-ledger',
    'b16-1556-rental-arrears-tracker',
    'b16-1561-facility-work-order-manager',
    'b16-1565-building-occupancy-register',
    'b16-1576-client-engagement-register',
    'b16-1581-service-proposal-builder',
    'b16-1586-professional-timesheet-manager',
    'b16-1590-professional-project-budget-monitor',
    'b16-1595-service-level-agreement-tracker',
  ];
  for (const sid of shortcuts) {
    assert.ok(getToolById(sid), `Missing shortcut target ${sid}`);
  }

  assert.ok(searchTools({query: 'dtmf decoder', favorites: []}).some((r) => r.id === 'b16-1522-dtmf-tone-decoder'));
  assert.ok(searchTools({query: 'lease escalation', favorites: []}).some((r) => r.id === 'b16-1557-lease-escalation-calculator'));

  const banned = ['eval(', 'new Function(', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert(', 'window.open('];
  for (const code of Object.values(suiteWrapperCode)) {
    for (const pat of banned) {
      assert.ok(!code.includes(pat), `Banned pattern "${pat}" detected in Suite 60–63 code`);
    }
  }
});

test('Suite 60 Telecom & RF Engines: E.164, Calling Cost, GSM/UCS-2 SMS, Link Budget, DTMF Goertzel & Morse Roundtrip', () => {
  const normUk = normalizePhoneNumber('07700 900123', 'GB');
  assert.equal(normUk.ok, true);
  assert.equal(normUk.e164, '+447700900123');
  assert.equal(normUk.plausibleLength, true);

  const call = calcInternationalCallCost({durationMinutes: 2, durationSeconds: 10, ratePerMinute: 0.30, connectionFee: 0.15, billingIncrementSec: 60});
  assert.equal(call.billedSeconds, 180);
  assert.equal(call.totalCost, 1.05);

  const gsm = countSmsSegments('Hello world! Ticket #42 €');
  assert.equal(gsm.encoding, 'GSM-7');
  assert.equal(gsm.segments, 1);
  assert.ok(gsm.extendedGsmChars.includes('€'));

  const ucs2 = countSmsSegments('Hello 🚀');
  assert.equal(ucs2.encoding, 'UCS-2');
  const tpl = renderSmsTemplate('Hi {name}, code {otp}', {name: 'Sam'});
  assert.deepEqual(tpl.unresolved, ['otp']);

  const dataPlan = calcTelecomDataPlan({activities: [{label: 'Video', minutesPerDay: 60, mbPerHour: 1024}], extraDownloadsGbPerMonth: 5, monthlyCapGb: 40, daysInCycle: 30});
  assert.equal(dataPlan.monthlyGb, 35);
  assert.equal(dataPlan.overCap, false);

  const plans = compareMobileDataPackages([
    {id: 'a', operator: 'OpA', planName: 'Big', price: 20, dataGb: 40, validityDays: 28},
    {id: 'b', operator: 'OpB', planName: 'Small', price: 15, dataGb: 10, validityDays: 30},
  ]);
  assert.equal(plans[0].id, 'a');

  const wl = rfFrequencyToWavelength({frequency: 145, freqUnit: 'MHz'});
  assert.ok(Math.abs(wl.wavelengthMeters - 2.0675) < 0.01);
  const fr = rfWavelengthToFrequency({wavelength: wl.wavelengthMeters, lenUnit: 'm'});
  assert.ok(Math.abs(fr.frequencyMHz - 145) < 0.01);

  const fspl = calcFreeSpacePathLoss({distance: 10, distanceUnit: 'km', frequency: 2.4, freqUnit: 'GHz'});
  assert.ok(Math.abs(fspl.fsplDb - 120.04) < 0.2);

  const lb = calcRadioLinkBudget({txPowerDbm: 20, txAntennaGainDbi: 3, txCableLossDb: 1, pathLossDb: 100, miscLossDb: 2, rxAntennaGainDbi: 3, rxCableLossDb: 1, rxSensitivityDbm: -95});
  assert.equal(lb.viable, true);
  assert.equal(lb.fadeMarginDb, 17);

  assert.ok(calcAntennaLengths({frequencyMHz: 100}).halfWaveDipoleM > 1.3);
  assert.ok(Math.abs(convertRfPower(30, 'dBm').watts - 1) < 1e-6);

  const ch = planRadioChannels({startMHz: 446.0, endMHz: 446.1, channelSpacingKHz: 12.5, channelBandwidthKHz: 12.5});
  assert.equal(ch.ok, true);
  assert.equal(ch.overlapCount, 0);

  // DTMF synthesis -> Goertzel decode roundtrip
  const dtmfWav = synthesizeDtmfSequence('409*#A', 140, 80, 8000);
  const dtmfRes = decodeDtmfGoertzel(dtmfWav.samples, dtmfWav.sampleRate, 45);
  assert.equal(dtmfRes.decoded, '409*#A');

  // Morse synthesis -> envelope decode roundtrip
  const morseWav = synthesizeMorseAudio({text: 'CQ SOS', wpm: 18, toneHz: 700, sampleRate: 16000});
  const morseRes = decodeMorseAudioSamples({samples: morseWav.samples, sampleRate: morseWav.sampleRate, toneHz: 700});
  assert.equal(morseRes.text, 'CQ SOS');
});

test('Suite 61 Education, Suite 62 Property & Suite 63 Professional Services Engines', () => {
  // Suite 61
  assert.equal(
    checkDuplicateEnrolment([{id: '1', studentId: 'S01', session: '2026', classOrCourse: '10A'}], {studentId: 's01', session: '2026', classOrCourse: '10a'}).duplicate,
    true
  );
  const ttClashes = detectTimetableConflicts([
    {id: '1', dayOfWeek: 'Mon', periodLabel: 'P1', classSection: '10A', subject: 'Math', teacher: 'Mr. Rao', room: 'R101'},
    {id: '2', dayOfWeek: 'Mon', periodLabel: 'P1', classSection: '10B', subject: 'Physics', teacher: 'Mr. Rao', room: 'R101'},
  ]);
  assert.equal(ttClashes.length, 2); // teacher + room clash

  const teacherAudit = auditTeacherAllocations([{id: '1', teacher: 'Ms. Lin', subject: 'Chem', classSection: '10A', weeklyPeriods: 30}], [{subject: 'Chem', classSection: '10A'}, {subject: 'Bio', classSection: '10A'}], 25);
  assert.equal(teacherAudit.teacherLoads[0].overloaded, true);
  assert.equal(teacherAudit.unassignedSubjects.length, 1);

  const arrears = groupFeeArrears([{id: 'f1', studentId: 'S1', studentName: 'Ana', classSection: '10A', session: '2026', feeCategory: 'Tuition', dueDate: '2026-01-01', billedAmount: 1000, paidAmount: 400}], 'classSection', '2026-02-01');
  assert.equal(arrears[0].outstandingTotal, 600);
  assert.equal(arrears[0].overdueCount, 1);

  const att = consolidateAttendance([
    {studentId: 'S1', studentName: 'Ana', dateYmd: '2026-05-01', status: 'Present'},
    {studentId: 'S1', studentName: 'Ana', dateYmd: '2026-05-02', status: 'Absent'},
  ], ['2026-05-01', '2026-05-02', '2026-05-03']);
  assert.equal(att.studentSummaries[0].ratePct, 50);
  assert.deepEqual(att.missingDates, ['2026-05-03']);

  assert.equal(detectExamScheduleConflicts([{id: 'e1', dateYmd: '2026-06-01', startTime: '09:00', endTime: '12:00', classCohort: 'Grade 10', subject: 'Math', room: 'Hall A'}, {id: 'e2', dateYmd: '2026-06-01', startTime: '11:00', endTime: '13:00', classCohort: 'Grade 10', subject: 'Hist', room: 'Hall B'}]).length, 1);
  assert.equal(allocateExamRoomSeating([{rollNo: '1', name: 'A', cohort: 'X'}, {rollNo: '2', name: 'B', cohort: 'Y'}, {rollNo: '3', name: 'C', cohort: 'X'}], [{roomName: 'R1', capacity: 2}]).unassigned.length, 1);
  assert.equal(detectInvigilatorConflicts([{id: 'd1', staffName: 'Ali', dateYmd: '2026-06-01', startTime: '09:00', endTime: '11:00', room: 'H1'}, {id: 'd2', staffName: 'ali', dateYmd: '2026-06-01', startTime: '10:30', endTime: '12:00', room: 'H2'}]).length, 1);
  assert.equal(evaluateSubjectMark(105, 100).ok, false);
  assert.equal(evaluateSubjectMark(85, 100).grade, 'A');
  assert.equal(evaluatePromotionRuleCheck({overallPct: 55, attendancePct: 80, failedSubjects: 0, minPassPct: 40, minAttendancePct: 75, maxAllowedBacklogs: 0}).eligible, true);
  assert.equal(detectTimeWindowOverlaps([{id: '1', dateYmd: '2026-05-01', startTime: '10:00', endTime: '11:00', res: 'Lab 1'}, {id: '2', dateYmd: '2026-05-01', startTime: '10:30', endTime: '11:30', res: 'Lab 1'}], (x) => x.res).length, 1);

  // Suite 62
  const rentAge = calcRentArrearsAgeing([{id: 'r1', tenantName: 'Bob', unitLabel: '1A', dueDateYmd: '2026-01-01', billedAmount: 1500, paidAmount: 500}], '2026-02-15');
  assert.equal(rentAge.totalOutstanding, 1000);
  assert.equal(rentAge.bucket31to60, 1000);

  const esc = calcLeaseEscalationSchedule({baseMonthlyRent: 1000, startDateYmd: '2026-01-01', years: 3, escalationType: 'percentage', escalationValue: 10});
  assert.equal(esc.schedule[1].monthlyRent, 1100);
  assert.equal(esc.schedule[2].monthlyRent, 1210);

  assert.equal(calcBuildingOccupancy([{status: 'Occupied', areaSqM: 60}, {status: 'Vacant', areaSqM: 40}]).areaOccupancyPct, 60);
  const split = allocateFacilityUtilityCost({
    totalBillAmount: 100.01,
    method: 'equal',
    units: [{id: 'u1', unitLabel: 'A', areaSqM: 50, meterReadingUnits: 10}, {id: 'u2', unitLabel: 'B', areaSqM: 50, meterReadingUnits: 10}, {id: 'u3', unitLabel: 'C', areaSqM: 50, meterReadingUnits: 10}],
  });
  assert.equal(split.sumAllocated, 100.01);

  // Suite 63
  const prop = calcServiceProposalTotals([{id: 'l1', description: 'Design', qty: 10, rate: 100, discountPct: 10, taxPct: 10}]);
  assert.equal(prop.grandTotal, 990);
  const ts = calcBillableHoursSummary([{id: 't1', roleOrTier: 'Senior', minutes: 70, hourlyRate: 120, billable: true}], 15, 'up');
  assert.equal(ts.roundedHours, 1.25);
  assert.equal(ts.roundedAmount, 150);
  assert.equal(calcRetainerStatus({includedHours: 20, usedHours: 25, hourlyOverageRate: 150, monthlyRetainerFee: 2500}).totalEstimatedCharge, 3250);
  assert.equal(calcProjectBudgetVariance([{category: 'Labour', plannedCost: 5000, actualCost: 5500}]).overBudget, true);
  assert.equal(calcSlaPerformance([{id: 't1', targetResponseHrs: 2, actualResponseHrs: 1.5, targetResolutionHrs: 8, actualResolutionHrs: 10}]).breachedIds.length, 1);
});
