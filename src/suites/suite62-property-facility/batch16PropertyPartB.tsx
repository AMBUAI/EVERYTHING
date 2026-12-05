import React, {useMemo, useState} from 'react';
import {AlertTriangle, Building2, Download} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbGetAll} from '../../storage/db';
import {buildCsv, createSharedReminderB14, daysBetweenYmd, todayYmd} from '../../utils/batch14Shared';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {detectTimeWindowOverlaps} from '../suite61-education-admin/batch16EduAdminEngines';
import {allocateFacilityUtilityCost, calcBuildingOccupancy, type UtilityUnitShareInput} from './batch16PropertyEngines';
import {useApp} from '../../storage/settingsContext';

const BuildingOccupancyTool: React.FC = () => {
  const [units, setUnits] = useState<Array<{id: string; propertyName: string; unitLabel: string; areaSqM: number; status: 'Occupied' | 'Vacant' | 'Maintenance' | 'Reserved'}>>([]);
  React.useEffect(() => {
    dbGetAll<{id: string; kind?: string; propertyName?: string; unitLabel?: string; areaSqM?: number; status?: string}>('business').then((all) => {
      setUnits(
        all.filter((u) => u.kind === 'b16_prop_unit').map((u) => ({
          id: u.id,
          propertyName: String(u.propertyName || 'Main'),
          unitLabel: String(u.unitLabel || ''),
          areaSqM: Number(u.areaSqM || 0),
          status: (['Occupied', 'Vacant', 'Maintenance', 'Reserved'].includes(String(u.status)) ? u.status : 'Vacant') as 'Occupied' | 'Vacant' | 'Maintenance' | 'Reserved',
        }))
      );
    });
  }, []);
  const occ = useMemo(() => calcBuildingOccupancy(units), [units]);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Live occupancy summary computed from Property Unit Register (#1552). Add or update unit occupancy states there to recalculate here." />
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{occ.totalUnits}</div><div className="font-sans text-slate-500">Total Units</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold text-emerald-600">{occ.occupiedUnits}</div><div className="font-sans text-slate-500">Occupied</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold text-amber-600">{occ.vacantUnits}</div><div className="font-sans text-slate-500">Vacant</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{occ.unitOccupancyPct}%</div><div className="font-sans text-slate-500">Unit Occupancy</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{occ.areaOccupancyPct}%</div><div className="font-sans text-slate-500">Area Occupancy</div></div>
      </div>
    </div>
  );
};

const SpaceBookingTool: React.FC = () => {
  const {items} = useLocalKindStore<{id: string; kind: string; roomName: string; dateYmd: string; startTime: string; endTime: string}>('business', 'b16_prop_space_booking');
  const overlaps = useMemo(() => detectTimeWindowOverlaps(items, (i) => String(i.roomName || '')), [items]);
  return (
    <div className="space-y-3 text-xs">
      {overlaps.length > 0 && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> Space Booking Conflicts: {overlaps.map((o) => `${o.resourceKey} (${o.dateYmd})`).join(', ')}
        </div>
      )}
      <GenericCrudRegister
        store="business"
        kind="b16_prop_space_booking"
        title="Room Booking & Space Reservation"
        filenamePrefix="space-bookings"
        fields={[
          {key: 'roomName', label: 'Room / Common Space', required: true},
          {key: 'bookedBy', label: 'Tenant / Department', required: true},
          {key: 'dateYmd', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'startTime', label: 'Start Time', type: 'time', required: true, defaultValue: '14:00'},
          {key: 'endTime', label: 'End Time', type: 'time', required: true, defaultValue: '16:00'},
          {key: 'purpose', label: 'Event / Purpose'},
        ]}
      />
    </div>
  );
};

const UtilityCostAllocatorTool: React.FC<{utility: 'electricity' | 'water'}> = ({utility}) => {
  const [totalBill, setTotalBill] = useState(utility === 'electricity' ? 1240 : 480);
  const [fixedPct, setFixedPct] = useState(20);
  const [method, setMethod] = useState<'area' | 'meter' | 'equal' | 'hybrid-meter-area'>(utility === 'water' ? 'hybrid-meter-area' : 'meter');
  const [rowsRaw, setRowsRaw] = useState('Unit 101,80,320,true\nUnit 102,100,450,true\nUnit 103,60,0,false');

  const units: UtilityUnitShareInput[] = useMemo(
    () =>
      rowsRaw
        .split(/\r?\n/)
        .map((l) => l.split(','))
        .filter((p) => p[0]?.trim())
        .map((p, idx) => ({
          id: `u-${idx}`,
          unitLabel: p[0].trim(),
          areaSqM: Number(p[1] || 0),
          meterReadingUnits: Number(p[2] || 0),
          hasIndividualMeter: (p[3] || '').trim().toLowerCase() !== 'false',
        })),
    [rowsRaw]
  );

  const alloc = useMemo(() => allocateFacilityUtilityCost({totalBillAmount: totalBill, method, units, fixedChargeSharePct: fixedPct}), [totalBill, method, units, fixedPct]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={`Estimated Allocation (${utility}): Splits fixed standing charges equally and allocates variable consumption via penny-reconciled largest-remainder rounding so shares sum strictly to the entered bill.`} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Total Utility Bill</span><input type="number" step="0.01" value={totalBill} onChange={(e) => setTotalBill(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Fixed Charge Share (%)</span><input type="number" min={0} max={100} value={fixedPct} onChange={(e) => setFixedPct(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Allocation Method</span><select value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="meter">Sub-Meter Reading</option><option value="area">Floor Area (sq m)</option><option value="equal">Equal Split</option><option value="hybrid-meter-area">Hybrid (Metered + Shared Area)</option></select></label>
        <label className="sm:col-span-3 space-y-1"><span className="text-slate-500">Units (UnitLabel,AreaSqM,MeterUnits,HasSubMeter[true/false] per line)</span><textarea rows={4} value={rowsRaw} onChange={(e) => setRowsRaw(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      {!alloc.ok ? <div className="text-rose-600">{alloc.error}</div> : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 overflow-x-auto">
          <div className="flex justify-between items-center">
            <span>Reconciled Total: <strong className="font-mono">{alloc.sumAllocated.toFixed(2)}</strong></span>
            <button type="button" onClick={() => downloadText(buildCsv(['Unit', 'Basis', 'Share %', 'Allocated Amount'], alloc.allocations.map((a) => [a.unitLabel, a.basisNote, a.sharePct, a.allocatedAmount.toFixed(2)])), `${utility}-cost-allocation.csv`, 'text/csv')} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3 h-3" /> Export CSV</button>
          </div>
          <table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1.5 pr-3">Unit</th><th className="py-1.5 pr-3">Basis (Estimated)</th><th className="py-1.5 pr-3">Share %</th><th className="py-1.5">Allocated</th></tr></thead>
            <tbody>
              {alloc.allocations.map((a) => (
                <tr key={a.id} className="border-b border-slate-100 dark:border-slate-800 font-mono">
                  <td className="py-1.5 pr-3 font-sans font-medium">{a.unitLabel}</td>
                  <td className="py-1.5 pr-3 font-sans">{a.basisNote}</td>
                  <td className="py-1.5 pr-3">{a.sharePct}%</td>
                  <td className="py-1.5 font-bold">{a.allocatedAmount.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const PropertyDashboardTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const [stats, setStats] = useState({properties: 0, units: 0, tenancies: 0, workOrders: 0, fireItems: 0});
  React.useEffect(() => {
    dbGetAll<{kind?: string}>('business').then((all) => {
      const k = (kind: string) => all.filter((x) => x.kind === kind).length;
      setStats({properties: k('b16_prop_portfolio'), units: k('b16_prop_unit'), tenancies: k('b16_prop_tenancy'), workOrders: k('b16_prop_workorder'), fireItems: k('b16_prop_fire')});
    });
  }, []);
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {Object.entries(stats).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-xl font-bold font-mono">{v}</div>
            <div className="capitalize text-slate-500">{k}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {[
          ['b16-1551-property-portfolio-register', 'Properties'],
          ['b16-1555-rent-collection-ledger', 'Rent Ledger'],
          ['b16-1556-rental-arrears-tracker', 'Arrears Ageing'],
          ['b16-1561-facility-work-order-manager', 'Work Orders'],
          ['b16-1565-building-occupancy-register', 'Occupancy'],
        ].map(([id, label]) => (
          <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-blue-600" /> {label}
          </button>
        ))}
      </div>
    </div>
  );
};

export function renderBatch16PropertyPartB(props: ToolComponentProps): React.ReactElement | null {
  const {showToast} = useApp();
  const k = props.tool.componentKey;
  if (!['b16-1563', 'b16-1564', 'b16-1565', 'b16-1566', 'b16-1567', 'b16-1568', 'b16-1569', 'b16-1570', 'b16-1571', 'b16-1572', 'b16-1573', 'b16-1574', 'b16-1575'].includes(k)) return null;
  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b16-1563' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_cleaning"
          title="Building Cleaning Schedule Planner"
          filenamePrefix="cleaning-schedules"
          fields={[
            {key: 'zone', label: 'Zone / Floor / Common Area', required: true},
            {key: 'cadence', label: 'Frequency', type: 'select', options: ['Daily', 'Twice Weekly', 'Weekly', 'Monthly', 'Deep Clean Quarterly']},
            {key: 'assignedTo', label: 'Crew / Cleaner', required: true},
            {key: 'nextDueDate', label: 'Next Due Date', type: 'date', defaultValue: todayYmd()},
            {key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Completed', 'Missed / Reschedule']},
          ]}
        />
      )}
      {k === 'b16-1564' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_facility_check"
          title="Facility Inspection Checklist"
          filenamePrefix="facility-checklists"
          fields={[
            {key: 'buildingArea', label: 'Building / System', required: true},
            {key: 'checkItem', label: 'Checklist Item', required: true},
            {key: 'inspectionDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
            {key: 'outcome', label: 'Outcome', type: 'select', options: ['Pass', 'Advisory', 'Fail - Action Needed', 'N/A']},
            {key: 'notes', label: 'Notes', type: 'textarea', hideInTable: true},
          ]}
        />
      )}
      {k === 'b16-1565' && <BuildingOccupancyTool />}
      {k === 'b16-1566' && <SpaceBookingTool />}
      {k === 'b16-1567' && (
        <GenericCrudRegister
          store="environment"
          kind="b16_prop_utility_meter"
          title="Facility Utility Consumption Register"
          filenamePrefix="facility-utilities"
          notice="Manually entered utility meter readings and bill summaries — does not pull live telemetry from smart meters unless imported manually."
          fields={[
            {key: 'propertyUnit', label: 'Property / Meter ID', required: true},
            {key: 'utilityType', label: 'Utility', type: 'select', options: ['Electricity (kWh)', 'Water (m³)', 'Gas (m³ / therms)', 'District Cooling']},
            {key: 'readingDate', label: 'Reading Date', type: 'date', defaultValue: todayYmd()},
            {key: 'consumption', label: 'Consumption Units', type: 'number', required: true, defaultValue: 0},
            {key: 'sourceMode', label: 'Data Source', type: 'select', options: ['Manual Reading', 'Utility Invoice', 'CSV Import']},
          ]}
        />
      )}
      {k === 'b16-1568' && <UtilityCostAllocatorTool utility="electricity" />}
      {k === 'b16-1569' && <UtilityCostAllocatorTool utility="water" />}
      {k === 'b16-1570' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_contract"
          title="Building Service Contract Register"
          filenamePrefix="building-contracts"
          fields={[
            {key: 'vendorName', label: 'Service Vendor', required: true},
            {key: 'serviceScope', label: 'Scope (Lift/Security/HVAC/Cleaning)', required: true},
            {key: 'annualValue', label: 'Annual Cost', type: 'number', defaultValue: 0},
            {key: 'expiryDate', label: 'Contract Expiry', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Renewal Review', 'Expired']},
          ]}
          extraBadges={(it) => {
            const left = daysBetweenYmd(todayYmd(), String(it.expiryDate || todayYmd()));
            return (
              <button type="button" onClick={() => { void createSharedReminderB14({title: `Contract Renewal: ${it.vendorName}`, description: String(it.serviceScope), date: String(it.expiryDate)}); showToast('Reminder added.', 'success'); }} className={`px-2 py-0.5 rounded font-mono ${left <= 30 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                {left}d (+Rem)
              </button>
            );
          }}
        />
      )}
      {k === 'b16-1571' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_vendor_visit"
          title="Facility Vendor Visit Register"
          filenamePrefix="vendor-visits"
          fields={[
            {key: 'vendorCompany', label: 'Vendor / Contractor', required: true},
            {key: 'technicianName', label: 'Technician Name', required: true},
            {key: 'visitDate', label: 'Visit Date', type: 'date', defaultValue: todayYmd()},
            {key: 'arrivalTime', label: 'Arrival', type: 'time', defaultValue: '09:30'},
            {key: 'departureTime', label: 'Departure', type: 'time', defaultValue: '11:00'},
            {key: 'linkedRef', label: 'Work Order / Contract Ref'},
          ]}
        />
      )}
      {k === 'b16-1572' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_fire"
          title="Fire Safety Equipment Register"
          filenamePrefix="fire-safety-equipment"
          notice="Inventory and service reminder log only — does NOT certify statutory fire safety compliance. Certified inspections must be conducted by licensed fire engineers."
          fields={[
            {key: 'equipId', label: 'Tag / Serial ID', required: true},
            {key: 'equipType', label: 'Equipment', type: 'select', options: ['CO2 Extinguisher', 'ABC Dry Powder', 'Foam Extinguisher', 'Smoke Detector', 'Sprinkler Zone', 'Fire Hose Reel', 'Emergency Exit Sign']},
            {key: 'location', label: 'Building / Floor Location', required: true},
            {key: 'lastChecked', label: 'Last Checked', type: 'date', defaultValue: todayYmd()},
            {key: 'nextServiceDue', label: 'Next Service Due', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'condition', label: 'Condition', type: 'select', options: ['Serviceable', 'Recharge Needed', 'Faulty / Replace']},
          ]}
        />
      )}
      {k === 'b16-1573' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_accessibility"
          title="Building Accessibility Inspection Planner"
          filenamePrefix="accessibility-inspection"
          notice="Internal facility review checklist — does NOT constitute formal statutory ADA/accessibility certification."
          fields={[
            {key: 'zone', label: 'Area (Entrance/Ramp/Corridor/Restroom/Signage)', required: true},
            {key: 'criterion', label: 'Observation Criterion', required: true},
            {key: 'auditDate', label: 'Review Date', type: 'date', defaultValue: todayYmd()},
            {key: 'status', label: 'Finding', type: 'select', options: ['Meets Internal Check', 'Improvement Recommended', 'Barrier Identified']},
            {key: 'actionPlan', label: 'Improvement Plan', type: 'textarea', hideInTable: true},
          ]}
        />
      )}
      {k === 'b16-1574' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_handover"
          title="Property Handover Checklist Builder"
          filenamePrefix="property-handover"
          fields={[
            {key: 'unitLabel', label: 'Property / Unit', required: true},
            {key: 'handoverType', label: 'Handover Type', type: 'select', options: ['Move-In Check-In', 'Move-Out Check-Out']},
            {key: 'dateYmd', label: 'Handover Date', type: 'date', defaultValue: todayYmd()},
            {key: 'keysCount', label: 'Keys / Access Cards Issued', type: 'number', defaultValue: 2},
            {key: 'meterReadings', label: 'Electricity / Water Meter Snapshot', required: true},
            {key: 'acknowledgedBy', label: 'Acknowledged By (Name)', required: true},
          ]}
        />
      )}
      {k === 'b16-1575' && <PropertyDashboardTool onOpenTool={props.onOpenTool} />}
    </ToolShell>
  );
}
