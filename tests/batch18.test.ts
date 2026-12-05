import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {searchTools} from '../src/registry/search.ts';
import {SUITES} from '../src/registry/suites.ts';
import {TOOLS_BATCH_18} from '../src/registry/toolsBatch18.ts';
import {ALL_TOOLS, getBatchTools, getToolById, getToolsBySuite} from '../src/registry/toolsRegistry.ts';
import {
  buildWbsHierarchy,
  calcBoqTotals,
  calcCostToComplete,
  calcGanttSchedule,
  calcLabourEstimate,
  calcMaterialTakeoff,
  calcMaterialVariance,
  calcPaymentCertificate,
  calcProgressSummary,
  calcRetentionSummary,
  detectEquipmentOverlaps,
} from '../src/suites/suite68-construction-civil/batch18ConstructionEngines.ts';
import {
  analyzeShipFuelConsumption,
  calcCargoManifestTotals,
  calcComponentRemainingLife,
  calcFlightScheduleDelays,
  detectResourceTimeOverlaps,
  validateManifestPassenger,
} from '../src/suites/suite69-aviation-maritime/batch18AviationMaritimeEngines.ts';
import {
  analyzeClinicOperationsMetrics,
  calcClinicBillingSummary,
  checkDuplicatePatientRef,
  detectClinicSlotOverlap,
  evaluateInventoryStatus,
} from '../src/suites/suite70-healthcare-admin/batch18ClinicEngines.ts';
import {
  analyzeTechnicianWorkload,
  calcDowntimeAvailability,
  calcLicenceUtilization,
  checkActiveAssetAssignment,
  classifyIncidentPriority,
  detectMaintenanceOverlap,
  evaluateBackupVerification,
  evaluateSlaTargets,
  validateNetworkRecordNoSecrets,
} from '../src/suites/suite71-it-service-desk/batch18ItDeskEngines.ts';

test('Batch 18 Registry & Routing: 1,986 total tools, 71 suites, 100 Batch 18 tools (#1701–#1800), suite-68..71 routing & hygiene', () => {
  assert.equal(ALL_TOOLS.length, 1986);
  assert.equal(SUITES.length, 71);
  const b18 = getBatchTools('batch-18');
  assert.equal(b18.length, 100);
  assert.equal(TOOLS_BATCH_18.length, 100);

  const nums = new Set(b18.map((t) => Number(t.batchNumber)));
  for (let n = 1701; n <= 1800; n++) {
    assert.ok(nums.has(n), `Missing Batch 18 tool #${n}`);
  }

  for (let b = 1; b <= 18; b++) {
    const id = `batch-${String(b).padStart(2, '0')}`;
    assert.ok(getBatchTools(id).length > 0, `Batch ${id} missing`);
  }

  const allIds = new Set(ALL_TOOLS.map((t) => t.id));
  assert.equal(allIds.size, ALL_TOOLS.length, 'Duplicate tool IDs detected');

  for (const s of SUITES) {
    assert.ok(getToolsBySuite(s.id).length > 0, `Suite ${s.id} has no tools`);
  }

  for (const t of b18) {
    const num = Number(t.batchNumber);
    if (num <= 1725) assert.equal(t.suiteId, 'suite-68');
    else if (num <= 1750) assert.equal(t.suiteId, 'suite-69');
    else if (num <= 1775) assert.equal(t.suiteId, 'suite-70');
    else assert.equal(t.suiteId, 'suite-71');
  }

  const readDirCode = (dir: string) =>
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'))
      .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
      .join('\n');

  const suiteWrapperCode: Record<string, string> = {
    'suite-68': readDirCode(path.resolve(process.cwd(), 'src/suites/suite68-construction-civil')),
    'suite-69': readDirCode(path.resolve(process.cwd(), 'src/suites/suite69-aviation-maritime')),
    'suite-70': readDirCode(path.resolve(process.cwd(), 'src/suites/suite70-healthcare-admin')),
    'suite-71': readDirCode(path.resolve(process.cwd(), 'src/suites/suite71-it-service-desk')),
  };

  for (const t of b18) {
    assert.ok(suiteWrapperCode[t.suiteId]?.includes(`'${t.componentKey}'`), `${t.id} key ${t.componentKey} missing in ${t.suiteId}`);
  }

  const crossLinks = [
    'b9-804-purchase-order-generator',
    ...Object.values(suiteWrapperCode).flatMap((code) =>
      Array.from(code.matchAll(/\['(b18-[a-z0-9-]+)',\s*'[^']+'\]/g)).map((m) => m[1])
    ),
  ];
  assert.ok(crossLinks.length >= 97, `Expected >= 97 crossLinks, got ${crossLinks.length}`);
  for (const id of crossLinks) {
    assert.ok(getToolById(id), `Cross-linked tool ${id} missing from registry`);
  }

  const combinedCode = Object.values(suiteWrapperCode).join('\n');
  for (const forbidden of ['eval(', 'new Function(', 'dangerouslySetInnerHTML', 'Math.random(', 'window.alert(', 'window.open(']) {
    assert.ok(!combinedCode.includes(forbidden), `Forbidden pattern ${forbidden} found in Batch 18 suites`);
  }

  assert.ok(searchTools({query: 'boq bill of quantities', favorites: []}).some((r) => r.id === 'b18-1703-construction-boq-builder'));
  assert.ok(searchTools({query: 'flight logbook', favorites: []}).some((r) => r.id === 'b18-1727-aircraft-flight-logbook'));
  assert.ok(searchTools({query: 'medical supply expiry', favorites: []}).some((r) => r.id === 'b18-1762-medical-supply-expiry-tracker'));
  assert.ok(searchTools({query: 'incident priority', favorites: []}).some((r) => r.id === 'b18-1777-it-incident-priority-classifier'));
});

test('Suite 68 Construction Engines: WBS, BOQ, Takeoff, Labour, Equipment Overlap, Gantt, IPC & Cost-to-Complete', () => {
  const wbs = buildWbsHierarchy([
    {id: '1', code: '1', title: 'Substructure', parentCode: '', level: 'Phase', durationDays: 10, orderIndex: 1},
    {id: '2', code: '1.1', title: 'Excavation', parentCode: '1', level: 'Activity', durationDays: 6, orderIndex: 2},
  ]);
  assert.equal(wbs.ok, true);
  assert.equal(wbs.totalDurationDays, 6);
  assert.equal(wbs.ordered[1].depth, 1);

  const boq = calcBoqTotals([
    {id: 'b1', section: 'Earthworks', itemCode: 'E1', description: 'Cut & Fill', unit: 'm3', quantity: 100, rate: 15.5},
    {id: 'b2', section: 'Concrete', itemCode: 'C1', description: 'C30 Slab', unit: 'm3', quantity: 20, rate: 120},
  ]);
  assert.equal(boq.grandTotal, 3950);

  const takeoff = calcMaterialTakeoff({elementGroup: 'Slab', mode: 'volume', length: 10, width: 5, height: 0.2, count: 1, wastagePct: 10, unitLabel: 'm3'});
  assert.equal(takeoff.ok, true);
  assert.equal(takeoff.netQuantity, 10);
  assert.equal(takeoff.grossQuantity, 11);

  const labour = calcLabourEstimate({trade: 'Masonry', workQuantity: 120, productivityUnitsPerHour: 15, hourlyRate: 25, actualHoursWorked: 10});
  assert.equal(labour.ok, true);
  assert.equal(labour.estimatedWorkerHours, 8);
  assert.equal(labour.estimatedCost, 200);
  assert.equal(labour.hoursVariance, 2);

  const conflicts = detectEquipmentOverlaps(
    {equipmentName: 'CRANE-1', startDate: '2026-05-10', endDate: '2026-05-15'},
    [{id: 'eq1', equipmentName: 'crane-1', startDate: '2026-05-14', endDate: '2026-05-20'}]
  );
  assert.equal(conflicts.length, 1);

  const gantt = calcGanttSchedule([
    {id: 't1', taskCode: 'A', title: 'Site Prep', startDate: '2026-05-01', durationDays: 5, completedPct: 100},
    {id: 't2', taskCode: 'B', title: 'Foundations', startDate: '2026-05-01', durationDays: 10, dependsOnCode: 'A', completedPct: 20},
  ], '2026-06-01');
  assert.equal(gantt[1].computedStartDate, '2026-05-06');
  assert.equal(gantt[1].computedEndDate, '2026-05-16');

  const prog = calcProgressSummary([{item: 'Rebar', plannedQty: 100, completedQty: 75}]);
  assert.equal(prog.overallPct, 75);

  const ipc = calcPaymentCertificate({grossWorkToDate: 100000, retentionPct: 10, previousCertified: 40000, deductions: 5000});
  assert.equal(ipc.currentNetPayable, 45000);

  const ret = calcRetentionSummary([{retainedAmount: 10000, releasedAmount: 4000}]);
  assert.equal(ret.outstandingBalance, 6000);

  const mat = calcMaterialVariance({issuedQty: 120, returnedQty: 10, estimatedQty: 100});
  assert.equal(mat.netConsumed, 110);
  assert.equal(mat.overEstimate, true);

  const ctc = calcCostToComplete({originalBudget: 100000, approvedVariations: 10000, actualSpendToDate: 60000, estimatedRemainingCost: 60000});
  assert.equal(ctc.revisedBudget, 110000);
  assert.equal(ctc.projectedFinalCostEac, 120000);
  assert.equal(ctc.overrunRisk, true);
});

test('Suite 69 Aviation & Maritime Engines: Overlap, Component Life, OTP, Passenger Manifest, Cargo & Ship Fuel', () => {
  const standConflict = detectResourceTimeOverlaps(
    {resourceKey: 'Gate-A4', dateYmd: '2026-06-01', startHm: '09:00', endHm: '10:30'},
    [{id: 's1', resourceKey: 'Gate-A4', dateYmd: '2026-06-01', startHm: '10:00', endHm: '11:00'}]
  );
  assert.equal(standConflict.ok, false);

  const life = calcComponentRemainingLife({lifeLimitHours: 2000, usedHours: 1900, lifeLimitCycles: 1000, usedCycles: 950});
  assert.equal(life.remainingHours, 100);
  assert.equal(life.approachingLimit, true);

  const otp = calcFlightScheduleDelays([
    {flightNo: 'XY101', route: 'DEL-BOM', dateYmd: '2026-06-01', scheduledDepHm: '09:00', actualDepHm: '09:05', scheduledArrHm: '11:00', actualArrHm: '11:05', sourceLabel: 'Log'},
    {flightNo: 'XY102', route: 'BOM-DEL', dateYmd: '2026-06-01', scheduledDepHm: '12:00', actualDepHm: '12:40', scheduledArrHm: '14:00', actualArrHm: '14:45', sourceLabel: 'Log'},
  ]);
  assert.equal(otp.onTimeCount, 1);
  assert.equal(otp.onTimePct, 50);

  const seatConflict = validateManifestPassenger(
    {flightRef: 'XY101', passengerRef: 'PX-2', seatNo: '12A'},
    [{id: 'm1', flightRef: 'XY101', passengerRef: 'PX-1', seatNo: '12A'}]
  );
  assert.ok(seatConflict !== null);

  const cargo = calcCargoManifestTotals([
    {itemRef: 'IT-1', description: 'Machinery', containerRef: 'MSKU123', qty: 10, weightKg: 2500},
    {itemRef: 'IT-2', description: 'Pallets', containerRef: 'MSKU124', qty: 5, weightKg: 500},
  ]);
  assert.equal(cargo.totalWeightKg, 3000);
  assert.equal(cargo.complete, true);

  const shipFuel = analyzeShipFuelConsumption([{vesselName: 'MV Horizon', voyageRef: 'VOY-1', fuelLitresOrTonnes: 40, unitLabel: 't', operatingHours: 20}]);
  assert.equal(shipFuel.perVoyage[0].ratePerHour, 2);
});

test('Suite 70 Clinic Admin Engines: Patient Duplicate, Slot Overlap, Inventory Expiry, Billing & Ops Analytics', () => {
  const dup = checkDuplicatePatientRef({patientRef: 'P-100', phone: '555-0100'}, [{id: 'p1', patientRef: 'p-100', phone: '555-9999'}]);
  assert.ok(dup !== null);

  const roomConflict = detectClinicSlotOverlap(
    {resourceName: 'Room-2', dateYmd: '2026-06-15', startHm: '10:00', endHm: '10:30'},
    [{id: 'r1', resourceName: 'Room-2', dateYmd: '2026-06-15', startHm: '10:15', endHm: '10:45'}]
  );
  assert.ok(roomConflict !== null);

  const inv = evaluateInventoryStatus({qtyOnHand: 4, reorderThreshold: 8, expiryYmd: '2026-06-01', todayYmd: '2026-06-10'});
  assert.equal(inv.lowStock, true);
  assert.equal(inv.expiryState, 'Expired');

  const billing = calcClinicBillingSummary([{billedAmount: 250, paidAmount: 200}]);
  assert.equal(billing.totalOutstanding, 50);

  const ops = analyzeClinicOperationsMetrics([
    {department: 'General', status: 'Completed', checkInHm: '09:00', seenHm: '09:15'},
    {department: 'General', status: 'No-Show', checkInHm: '09:00', seenHm: '09:00'},
  ]);
  assert.equal(ops.attendanceRatePct, 50);
  assert.equal(ops.avgWaitMin, 15);
});

test('Suite 71 IT Service Desk Engines: Priority Matrix, Workload, SLA, Assets, Licences, Secret Guard, Maint, Backups & Uptime', () => {
  const p1 = classifyIncidentPriority('High', 'High');
  assert.equal(p1.priority, 'P1 - Critical');
  assert.equal(p1.responseMinutes, 15);

  const wl = analyzeTechnicianWorkload([
    {technician: 'Alex', estHours: 6, status: 'Open'},
    {technician: 'Alex', estHours: 4, status: 'In Progress'},
    {technician: 'Alex', estHours: 5, status: 'Closed'},
  ], 8);
  assert.equal(wl[0].activeHours, 10);
  assert.equal(wl[0].overloaded, true);

  const sla = evaluateSlaTargets([
    {ticketRef: 'T-1', priority: 'P1', targetResponseMin: 15, actualResponseMin: 10, targetResolutionHr: 4, actualResolutionHr: 3},
    {ticketRef: 'T-2', priority: 'P2', targetResponseMin: 30, actualResponseMin: 45, targetResolutionHr: 8, actualResolutionHr: 6},
  ]);
  assert.equal(sla.overallRatePct, 50);

  assert.ok(checkActiveAssetAssignment({assetTag: 'LAP-99', status: 'Checked Out'}, [{assetTag: 'lap-99', status: 'Checked Out'}]) !== null);

  const lic = calcLicenceUtilization(20, 25);
  assert.equal(lic.overAllocated, true);
  assert.equal(lic.utilizationPct, 125);

  const secretBlocked = validateNetworkRecordNoSecrets({hostname: 'sw-core-01', notes: 'snmp community public'});
  assert.ok(secretBlocked && secretBlocked.includes('Security Guard'));
  assert.equal(validateNetworkRecordNoSecrets({hostname: 'sw-core-01', notes: 'Rack B2 VLAN 100 uplink'}), null);

  assert.ok(detectMaintenanceOverlap(
    {systemName: 'ERP-DB', dateYmd: '2026-07-01', startHm: '02:00', endHm: '04:00'},
    [{systemName: 'ERP-DB', dateYmd: '2026-07-01', startHm: '03:00', endHm: '05:00'}]
  ) !== null);

  const bk = evaluateBackupVerification([
    {systemName: 'ERP', verifiedDate: '2026-06-01', outcome: 'Verified OK'},
    {systemName: 'Mail', verifiedDate: '2026-04-01', outcome: 'Verification Failed'},
  ], '2026-06-15');
  assert.equal(bk.passRatePct, 50);
  assert.equal(bk.staleOver30d, 1);

  const avail = calcDowntimeAvailability([{serviceName: 'Auth', downtimeMinutes: 43.2}], 720);
  assert.equal(avail.availabilityPct, 99.9);
});
