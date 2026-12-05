import React, {useMemo, useState} from 'react';
import {AlertTriangle, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {createSharedReminderB14, daysBetweenYmd, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {
  analyzeFleetFuelLogs,
  calcFleetAvailability,
  calcVehicleUtilisation,
  detectVehicleAssignmentConflicts,
  type FuelFillEntry,
} from './batch17FleetEngines';

const AssignmentSchedulerTool: React.FC = () => {
  const {items} = useLocalKindStore<{id: string; kind: string; vehicleId: string; driverName: string; dateYmd: string; startTime: string; endTime: string}>('business', 'b17_flt_assign');
  const conflicts = useMemo(() => detectVehicleAssignmentConflicts(items), [items]);
  return (
    <div className="space-y-3 text-xs">
      {conflicts.length > 0 && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> Assignment Conflicts ({conflicts.length}): {conflicts.map((c) => `${c.type}: ${c.resource} on ${c.dateYmd}`).join(' | ')}
        </div>
      )}
      <GenericCrudRegister store="business" kind="b17_flt_assign" title="Vehicle Assignment Scheduler" filenamePrefix="vehicle-assignments" fields={[
        {key: 'vehicleId', label: 'Vehicle Reg / ID', required: true},
        {key: 'driverName', label: 'Assigned Driver', required: true},
        {key: 'dateYmd', label: 'Assignment Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'startTime', label: 'Start Time', type: 'time', required: true, defaultValue: '08:00'},
        {key: 'endTime', label: 'End Time', type: 'time', required: true, defaultValue: '17:00'},
        {key: 'routeZone', label: 'Route / Shift Note'},
      ]} />
    </div>
  );
};

const UtilisationAnalyserTool: React.FC = () => {
  const [rows, setRows] = useState([
    {vehicleId: 'TRK-101', operatingHours: 162, availableHours: 200, distanceKm: 6400},
    {vehicleId: 'VAN-204', operatingHours: 118, availableHours: 200, distanceKm: 3150},
    {vehicleId: 'VAN-209', operatingHours: 185, availableHours: 200, distanceKm: 7900},
  ]);
  const [vid, setVid] = useState('');
  const [opH, setOpH] = useState(140);
  const [avH, setAvH] = useState(200);
  const [km, setKm] = useState(4200);
  const res = useMemo(() => calcVehicleUtilisation(rows), [rows]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-end">
        <input value={vid} onChange={(e) => setVid(e.target.value)} placeholder="Vehicle ID" className="w-32 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <label className="space-y-1"><span className="text-slate-500">Operating Hrs</span><input type="number" value={opH} onChange={(e) => setOpH(Number(e.target.value))} className="block w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Available Hrs</span><input type="number" value={avH} onChange={(e) => setAvH(Number(e.target.value))} className="block w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Distance (km)</span><input type="number" value={km} onChange={(e) => setKm(Number(e.target.value))} className="block w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <button type="button" onClick={() => { if (!vid.trim()) return; setRows([...rows, {vehicleId: vid.trim(), operatingHours: opH, availableHours: avH, distanceKm: km}]); setVid(''); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Vehicle</button>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <MiniBarSvgChart data={res.map((r) => ({label: r.vehicleId, value: r.utilisationPct}))} unit="%" />
        <table className="w-full text-left border-collapse">
          <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1.5 pr-3">Vehicle</th><th className="py-1.5 pr-3">Operating / Avail</th><th className="py-1.5 pr-3">Idle Hrs</th><th className="py-1.5 pr-3">Utilisation %</th><th className="py-1.5">Distance (km)</th></tr></thead>
          <tbody>
            {res.map((r) => (
              <tr key={r.vehicleId} className="border-b border-slate-100 dark:border-slate-800 font-mono">
                <td className="py-1.5 pr-3 font-sans font-semibold">{r.vehicleId}</td>
                <td className="py-1.5 pr-3">{r.operatingHours} / {r.availableHours} h</td>
                <td className="py-1.5 pr-3">{r.idleHours} h</td>
                <td className="py-1.5 pr-3 font-bold">{r.utilisationPct}%</td>
                <td className="py-1.5">{r.distanceKm}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const FuelConsumptionTool: React.FC = () => {
  const [entries, setEntries] = useState<FuelFillEntry[]>([
    {id: 'f1', vehicleId: 'TRK-101', dateYmd: '2026-11-01', odometerKm: 42100, litres: 120, cost: 192, fullTank: true},
    {id: 'f2', vehicleId: 'TRK-101', dateYmd: '2026-11-08', odometerKm: 42650, litres: 148, cost: 236.8, fullTank: true},
    {id: 'f3', vehicleId: 'TRK-101', dateYmd: '2026-11-15', odometerKm: 43220, litres: 149, cost: 241.38, fullTank: true},
  ]);
  const [vid, setVid] = useState('TRK-101');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [odo, setOdo] = useState(43750);
  const [litres, setLitres] = useState(142);
  const [cost, setCost] = useState(228);

  const res = useMemo(() => analyzeFleetFuelLogs(entries), [entries]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-end">
        <input value={vid} onChange={(e) => setVid(e.target.value)} placeholder="Vehicle" className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <label className="space-y-1"><span className="text-slate-500">Odometer km</span><input type="number" value={odo} onChange={(e) => setOdo(Number(e.target.value))} className="block w-28 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Litres</span><input type="number" step="0.1" value={litres} onChange={(e) => setLitres(Number(e.target.value))} className="block w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Cost</span><input type="number" step="0.01" value={cost} onChange={(e) => setCost(Number(e.target.value))} className="block w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <button type="button" onClick={() => setEntries([...entries, {id: makeB14Id('ff'), vehicleId: vid, dateYmd, odometerKm: odo, litres, cost, fullTank: true}])} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Fill-up</button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.totalKm} km</div><div className="font-sans text-slate-500">Tracked Distance</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.totalLitres} L</div><div className="font-sans text-slate-500">Fuel Consumed</div></div>
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{res.avgLPer100Km} L/100km</div><div className="font-sans text-slate-600">Fleet Mean</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.totalCost.toFixed(2)}</div><div className="font-sans text-slate-500">Fuel Spend</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto space-y-2">
        {res.segments.map((s) => (
          <div key={s.id} className="flex flex-wrap justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800 font-mono">
            <span>{s.vehicleId} · {s.dateYmd} · Δ{s.distanceKm} km / {s.litres} L</span>
            <span className="flex items-center gap-2">
              <strong>{s.lPer100Km} L/100km</strong> ({s.kmPerLitre} km/L · {s.mpgUs} MPG)
              {s.anomaly && <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-sans">{s.anomaly}</span>}
              <button type="button" onClick={() => setEntries(entries.filter((e) => e.id !== s.id))} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export function renderBatch17FleetPartA(props: ToolComponentProps): React.ReactElement | null {
  const {showToast} = useApp();
  const k = props.tool.componentKey;
  if (!['b17-1601', 'b17-1602', 'b17-1603', 'b17-1604', 'b17-1605', 'b17-1606', 'b17-1607', 'b17-1608', 'b17-1609', 'b17-1610', 'b17-1611', 'b17-1612'].includes(k)) return null;
  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b17-1601' && (
        <GenericCrudRegister store="business" kind="b17_flt_vehicle" title="Fleet Vehicle Register" filenamePrefix="fleet-vehicles" fields={[
          {key: 'unitCode', label: 'Fleet ID / Reg Plate', required: true},
          {key: 'makeModel', label: 'Make & Model', required: true},
          {key: 'vehicleType', label: 'Category', type: 'select', options: ['Box Truck', 'Cargo Van', 'Pickup', 'Tractor-Trailer', 'Sedan', 'EV Van']},
          {key: 'payloadKg', label: 'Max Payload (kg)', type: 'number', defaultValue: 1500},
          {key: 'odometerKm', label: 'Current Odometer (km)', type: 'number', defaultValue: 0},
          {key: 'status', label: 'Status', type: 'select', options: ['Active', 'In Maintenance', 'Reserve', 'Decommissioned']},
        ]} />
      )}
      {k === 'b17-1602' && (
        <B15PrivacyPinGate configKey="pin_b17_flt_driver" label="Fleet Driver Register" notice="Driver contact details and licence numbers protected locally by optional PIN.">
          <GenericCrudRegister store="contacts" kind="b17_flt_driver" title="Fleet Driver Register" filenamePrefix="fleet-drivers" fields={[
            {key: 'driverCode', label: 'Driver ID', required: true},
            {key: 'fullName', label: 'Driver Name', required: true},
            {key: 'phone', label: 'Phone'},
            {key: 'licenceClass', label: 'Licence Class', required: true, placeholder: 'CDL-B'},
            {key: 'licenceNoLast4', label: 'Licence No Last 4', maskDisplay: true},
            {key: 'status', label: 'Availability', type: 'select', options: ['Active', 'On Leave', 'Training', 'Inactive']},
          ]} />
        </B15PrivacyPinGate>
      )}
      {k === 'b17-1603' && <AssignmentSchedulerTool />}
      {k === 'b17-1604' && (
        <GenericCrudRegister store="business" kind="b17_flt_dispatch" title="Fleet Trip Dispatch Register" filenamePrefix="trip-dispatch" fields={[
          {key: 'tripRef', label: 'Dispatch Ref', required: true},
          {key: 'vehicleId', label: 'Vehicle', required: true},
          {key: 'driverName', label: 'Driver', required: true},
          {key: 'origin', label: 'Origin Hub', required: true},
          {key: 'destination', label: 'Destination', required: true},
          {key: 'plannedKm', label: 'Planned Distance (km)', type: 'number', defaultValue: 120},
          {key: 'status', label: 'Dispatch Status', type: 'select', options: ['Scheduled', 'Dispatched', 'In Transit', 'Arrived', 'Cancelled']},
        ]} />
      )}
      {k === 'b17-1605' && (
        <GenericCrudRegister store="business" kind="b17_flt_completion" title="Fleet Trip Completion Register" filenamePrefix="trip-completion" fields={[
          {key: 'tripRef', label: 'Trip Ref', required: true},
          {key: 'vehicleId', label: 'Vehicle', required: true},
          {key: 'plannedKm', label: 'Planned Distance (km)', type: 'number', defaultValue: 120},
          {key: 'actualKm', label: 'Actual Distance (km)', type: 'number', defaultValue: 128},
          {key: 'plannedHrs', label: 'Planned Hrs', type: 'number', defaultValue: 2.5},
          {key: 'actualHrs', label: 'Actual Hrs', type: 'number', defaultValue: 2.8},
        ]} extraBadges={(it) => {
          const dKm = Number(it.actualKm || 0) - Number(it.plannedKm || 0);
          return <span className={`px-2 py-0.5 rounded font-mono ${dKm > 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>{dKm >= 0 ? '+' : ''}{dKm} km</span>;
        }} />
      )}
      {k === 'b17-1606' && <UtilisationAnalyserTool />}
      {k === 'b17-1607' && <FuelConsumptionTool />}
      {k === 'b17-1608' && (
        <GenericCrudRegister store="finance" kind="b17_flt_fuel_buy" title="Fleet Fuel Purchase Register" filenamePrefix="fuel-purchases" fields={[
          {key: 'vehicleId', label: 'Vehicle', required: true},
          {key: 'dateYmd', label: 'Purchase Date', type: 'date', defaultValue: todayYmd()},
          {key: 'station', label: 'Fuel Station / Card', required: true},
          {key: 'litres', label: 'Litres / Gallons', type: 'number', required: true, defaultValue: 50},
          {key: 'totalCost', label: 'Total Paid', type: 'number', required: true, defaultValue: 80},
          {key: 'receiptNo', label: 'Receipt Ref'},
        ]} summaryMetrics={(items) => [
          {label: 'Receipts', value: items.length},
          {label: 'Total Litres', value: items.reduce((s, i) => s + Number(i.litres || 0), 0).toFixed(1)},
          {label: 'Total Cost', value: items.reduce((s, i) => s + Number(i.totalCost || 0), 0).toFixed(2)},
        ]} />
      )}
      {k === 'b17-1609' && (
        <GenericCrudRegister store="business" kind="b17_flt_maint" title="Fleet Maintenance Planner" filenamePrefix="fleet-maintenance" fields={[
          {key: 'vehicleId', label: 'Vehicle', required: true},
          {key: 'serviceTask', label: 'Service Task (Oil/Brakes/Filter)', required: true},
          {key: 'dueDate', label: 'Due Date', type: 'date', defaultValue: todayYmd()},
          {key: 'dueKm', label: 'Due Odometer (km)', type: 'number', defaultValue: 50000},
          {key: 'dueEngineHrs', label: 'Due Engine Hrs', type: 'number', defaultValue: 0},
          {key: 'status', label: 'Status', type: 'select', options: ['Upcoming', 'Due Now', 'In Workshop', 'Completed']},
        ]} extraBadges={(it) => {
          const left = daysBetweenYmd(todayYmd(), String(it.dueDate || todayYmd()));
          return <button type="button" onClick={() => { void createSharedReminderB14({title: `Fleet Service: ${it.vehicleId}`, description: String(it.serviceTask), date: String(it.dueDate)}); showToast('Service reminder added.', 'success'); }} className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-mono">{left}d (+Rem)</button>;
        }} />
      )}
      {k === 'b17-1610' && (
        <GenericCrudRegister store="business" kind="b17_flt_tyre" title="Fleet Tyre Management Register" filenamePrefix="fleet-tyres" fields={[
          {key: 'vehicleId', label: 'Vehicle', required: true},
          {key: 'tyreSerial', label: 'Tyre Serial / Brand', required: true},
          {key: 'wheelPosition', label: 'Wheel Position', type: 'select', options: ['FL (Front Left)', 'FR (Front Right)', 'RL-Out', 'RL-In', 'RR-Out', 'RR-In', 'Spare']},
          {key: 'treadDepthMm', label: 'Tread Depth (mm)', type: 'number', defaultValue: 8.0},
          {key: 'lastRotatedDate', label: 'Last Rotation / Check', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Condition', type: 'select', options: ['Good', 'Rotation Due', 'Low Tread Warning', 'Replaced']},
        ]} />
      )}
      {k === 'b17-1611' && (
        <GenericCrudRegister store="business" kind="b17_flt_inspection" title="Fleet Vehicle Inspection Checklist" filenamePrefix="vehicle-inspections" fields={[
          {key: 'vehicleId', label: 'Vehicle', required: true},
          {key: 'inspector', label: 'Driver / Inspector', required: true},
          {key: 'checkDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'checkType', label: 'Inspection Type', type: 'select', options: ['Pre-Trip', 'Post-Trip', 'Weekly Workshop']},
          {key: 'safetyOutcome', label: 'Result', type: 'select', options: ['Roadworthy - Pass', 'Minor Defect Noted', 'Hold - Unsafe to Operate']},
          {key: 'notes', label: 'Notes (Lights/Brakes/Fluid)', type: 'textarea', hideInTable: true},
        ]} />
      )}
      {k === 'b17-1612' && (
        <div className="space-y-3">
          <SuiteNotice tone="blue" text="Availability formula: (Period Hours − Downtime Hours) / Period Hours × 100%." />
          <GenericCrudRegister store="business" kind="b17_flt_downtime" title="Fleet Vehicle Downtime Register" filenamePrefix="fleet-downtime" fields={[
            {key: 'vehicleId', label: 'Vehicle', required: true},
            {key: 'reason', label: 'Downtime Reason', type: 'select', options: ['Scheduled Service', 'Breakdown Repair', 'Accident Bodywork', 'Parts Wait', 'Inspection']},
            {key: 'periodHours', label: 'Evaluated Period (hrs)', type: 'number', defaultValue: 720},
            {key: 'downtimeHours', label: 'Downtime (hrs)', type: 'number', required: true, defaultValue: 18},
            {key: 'startDate', label: 'Start Date', type: 'date', defaultValue: todayYmd()},
          ]} extraBadges={(it) => {
            const av = calcFleetAvailability(Number(it.periodHours || 720), Number(it.downtimeHours || 0));
            return <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 font-mono">{av.availabilityPct}% avail</span>;
          }} />
        </div>
      )}
    </ToolShell>
  );
}
