import React, {useState} from 'react';
import {useApp} from '../../storage/settingsContext';
import {todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcEquipmentUtilisation,
  calcHaulCycleTime,
  calcHaulageCost,
  calcMiningProductionCost,
} from './batch20MiningEngines';

export function renderBatch20MiningPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b20-1964') return <MineEquipmentRegister />;
  if (key === 'b20-1965') return <EquipmentUtilisationTool />;
  if (key === 'b20-1966') return <FuelConsumptionTracker />;
  if (key === 'b20-1967') return <HaulCycleTimeTool />;
  if (key === 'b20-1968') return <HaulageCostTool />;
  if (key === 'b20-1969') return <ShiftProductionReportBuilder />;
  if (key === 'b20-1970') return <MineWaterRegister />;
  if (key === 'b20-1971') return <WasteTailingsRegister />;
  if (key === 'b20-1972') return <MiningMaintenanceWorkOrders />;
  if (key === 'b20-1973') return <MineInspectionRegister />;
  if (key === 'b20-1974') return <MiningProductionCostTool />;
  if (key === 'b20-1975') return <MiningDashboard onOpenTool={onOpenTool} />;
  return null;
}

function MineEquipmentRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_mine_equipment"
      title="Mine Equipment Register"
      filenamePrefix="mine-equipment"
      fields={[
        {key: 'unitId', label: 'Fleet / Machine ID', required: true, placeholder: 'HT-785-04'},
        {key: 'machineType', label: 'Machine Type', type: 'select', options: ['Haul Truck', 'Excavator / Shovel', 'Wheel Loader', 'Blast Hole Drill', 'Dozer', 'Grader', 'Crusher / Screen']},
        {key: 'manufacturer', label: 'Make & Model', required: true, placeholder: 'Caterpillar 785D'},
        {key: 'operatingArea', label: 'Assigned Area', required: true, placeholder: 'West Pit Haulage'},
        {key: 'operator', label: 'Primary Operator', placeholder: 'R. Alvarez'},
        {key: 'status', label: 'Status', type: 'select', options: ['Operational', 'Standby', 'Scheduled Service', 'Breakdown']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const uid = String(draft.unitId || '').trim().toUpperCase();
        if (existing.some((x) => String(x.unitId || '').trim().toUpperCase() === uid)) {
          return `Fleet ID "${uid}" already exists.`;
        }
        return null;
      }}
    />
  );
}

function EquipmentUtilisationTool() {
  const [shiftH, setShiftH] = useState('12');
  const [opH, setOpH] = useState('8.5');
  const [idleH, setIdleH] = useState('2.0');
  const [maintH, setMaintH] = useState('1.5');

  const res = calcEquipmentUtilisation(Number(shiftH), Number(opH), Number(idleH), Number(maintH));

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Scheduled Shift Hours<input type="number" step="0.25" value={shiftH} onChange={(e) => setShiftH(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Operating Hours<input type="number" step="0.25" value={opH} onChange={(e) => setOpH(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Idle / Standby Hours<input type="number" step="0.25" value={idleH} onChange={(e) => setIdleH(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Unavailable / Maint Hours<input type="number" step="0.25" value={maintH} onChange={(e) => setMaintH(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Mechanical Availability</div><div className="text-xl font-bold">{res.availabilityPct}%</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Use of Availability</div><div className="text-xl font-bold">{res.useOfAvailabilityPct}%</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Effective Utilisation</div><div className="text-xl font-bold">{res.effectiveUtilisationPct}%</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Unaccounted Hrs</div><div className="text-xl font-bold">{res.unaccountedHours} h</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function FuelConsumptionTracker() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_mine_fuel"
      title="Mining Equipment Fuel Consumption Tracker"
      filenamePrefix="mine-fuel-usage"
      fields={[
        {key: 'fuelDate', label: 'Refuel Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'unitId', label: 'Machine ID', required: true, placeholder: 'HT-785-04'},
        {key: 'fuelLitres', label: 'Fuel Added (L)', type: 'number', required: true, defaultValue: 920},
        {key: 'opHours', label: 'Interval Operating Hrs', type: 'number', required: true, defaultValue: 10.5},
        {key: 'fuelStation', label: 'Fuel Bowzer / Bay', placeholder: 'Pit Fuel Island #2'},
      ]}
      extraBadges={(it) => {
        const l = Number(it.fuelLitres || 0);
        const h = Number(it.opHours || 0);
        if (h <= 0) return null;
        return <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-mono font-semibold">{(l / h).toFixed(1)} L/hr</span>;
      }}
      summaryMetrics={(items) => {
        const totL = items.reduce((s, i) => s + Number(i.fuelLitres || 0), 0);
        const totH = items.reduce((s, i) => s + Number(i.opHours || 0), 0);
        return [
          {label: 'Refuelling Events', value: items.length},
          {label: 'Total Fuel Logged (L)', value: totL.toFixed(0)},
          {label: 'Fleet Avg Burn Rate', value: totH > 0 ? `${(totL / totH).toFixed(1)} L/h` : '—'},
        ];
      }}
    />
  );
}

function HaulCycleTimeTool() {
  const [loadM, setLoadM] = useState('3.5');
  const [haulM, setHaulM] = useState('9.2');
  const [dumpM, setDumpM] = useState('1.8');
  const [retM, setRetM] = useState('6.5');
  const [payload, setPayload] = useState('135');
  const [trucks, setTrucks] = useState('6');
  const [effMin, setEffMin] = useState('50');

  const res = calcHaulCycleTime(Number(loadM), Number(haulM), Number(dumpM), Number(retM), Number(payload), Number(trucks), Number(effMin));

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Loading (min)<input type="number" step="0.1" value={loadM} onChange={(e) => setLoadM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Loaded Travel (min)<input type="number" step="0.1" value={haulM} onChange={(e) => setHaulM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Spot & Dump (min)<input type="number" step="0.1" value={dumpM} onChange={(e) => setDumpM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Empty Return (min)<input type="number" step="0.1" value={retM} onChange={(e) => setRetM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Truck Payload (t)<input type="number" step="any" value={payload} onChange={(e) => setPayload(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Active Trucks<input type="number" step="1" value={trucks} onChange={(e) => setTrucks(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Effective min/hr<input type="number" step="1" value={effMin} onChange={(e) => setEffMin(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Total Cycle Time</div><div className="text-xl font-bold">{res.totalCycleMin} min</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Loads / Truck / Hr</div><div className="text-xl font-bold">{res.tripsPerHourPerTruck}</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Est. Fleet Output</div><div className="text-xl font-bold">{res.fleetTph} t/h</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function HaulageCostTool() {
  const [dist, setDist] = useState('4.2');
  const [payload, setPayload] = useState('135');
  const [trips, setTrips] = useState('80');
  const [fuelPerTrip, setFuelPerTrip] = useState('52');
  const [fuelPrice, setFuelPrice] = useState('1.45');
  const [otherCost, setOtherCost] = useState('18400');

  const res = calcHaulageCost(Number(dist), Number(payload), Number(trips), Number(fuelPerTrip), Number(fuelPrice), Number(otherCost));
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
        <label>One-Way Haul Dist (km)<input type="number" step="0.1" value={dist} onChange={(e) => setDist(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Payload / Trip (t)<input type="number" step="any" value={payload} onChange={(e) => setPayload(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Number of Trips<input type="number" step="1" value={trips} onChange={(e) => setTrips(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Fuel / Round Trip (L)<input type="number" step="any" value={fuelPerTrip} onChange={(e) => setFuelPerTrip(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Fuel Unit Price<input type="number" step="0.01" value={fuelPrice} onChange={(e) => setFuelPrice(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Other Operating Costs (Total)<input type="number" step="any" value={otherCost} onChange={(e) => setOtherCost(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Total Tonnes</div><div className="text-xl font-bold">{res.totalTonnes} t</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Total Haulage Cost</div><div className="text-xl font-bold">{res.totalCost}</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Unit Cost / Tonne</div><div className="text-xl font-bold">{res.costPerTonne}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Cost / Tonne-km</div><div className="text-xl font-bold">{res.costPerTonneKm}</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function ShiftProductionReportBuilder() {
  const {showToast} = useApp();
  const [site, setSite] = useState('MINE-PIL-01');
  const [shiftDate, setShiftDate] = useState(todayYmd());
  const [shift, setShift] = useState('Day Shift (06:00–18:00)');
  const [supervisor, setSupervisor] = useState('M. Thornton');
  const [oreT, setOreT] = useState('14200');
  const [wasteT, setWasteT] = useState('28400');
  const [downtimeNotes, setDowntimeNotes] = useState('Primary Crusher Apron Feeder Trip: 45 min delay (11:10–11:55).\nAll 6 haul trucks available after morning tyre check.');

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `MINE SHIFT PRODUCTION REPORT — ${site}`,
      `${shiftDate} | ${shift} | Supervisor: ${supervisor}`,
      [
        {heading: 'Production Totals', lines: [`Ore Mined: ${oreT} t`, `Waste Stripped: ${wasteT} t`, `Total Material Moved: ${Number(oreT) + Number(wasteT)} t`]},
        {heading: 'Equipment Usage, Downtime & Notes', lines: downtimeNotes.split('\n')},
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `mine-shift-${site}-${shiftDate}.pdf`);
    showToast('Shift production PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Mine Site<input value={site} onChange={(e) => setSite(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Shift Date<input type="date" value={shiftDate} onChange={(e) => setShiftDate(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Shift<input value={shift} onChange={(e) => setShift(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Supervisor Ref<input value={supervisor} onChange={(e) => setSupervisor(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Ore Tonnes (t)<input type="number" value={oreT} onChange={(e) => setOreT(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Waste Tonnes (t)<input type="number" value={wasteT} onChange={(e) => setWasteT(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <label className="block">Equipment Usage, Downtime & Shift Observations<textarea rows={4} value={downtimeNotes} onChange={(e) => setDowntimeNotes(e.target.value)} className="mt-1 w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <div className="flex gap-2">
          <button type="button" onClick={() => downloadBlob(buildHtmlDocumentBlob(`Shift ${site}`, `<h2>Shift Report: ${site} (${shiftDate})</h2><p>${shift} | Supervisor: ${supervisor}</p><p>Ore: ${oreT} t | Waste: ${wasteT} t</p><pre>${downtimeNotes}</pre>`), `mine-shift-${site}.html`)} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export HTML</button>
          <button type="button" onClick={exportPdf} className="px-3 py-2 rounded bg-blue-600 text-white font-semibold">Export Shift PDF</button>
        </div>
      </div>
    </div>
  );
}

function MineWaterRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_mine_water"
      title="Mine Water Consumption Register"
      filenamePrefix="mine-water-usage"
      fields={[
        {key: 'periodDate', label: 'Period / Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'siteCode', label: 'Mine Site', required: true, placeholder: 'MINE-PIL-01'},
        {key: 'activity', label: 'Activity / Circuit', type: 'select', options: ['Processing Plant', 'Dust Suppression', 'Pit Dewatering Recycle', 'Drill Rig Supply', 'Camp / Potable']},
        {key: 'volumeKL', label: 'Volume (kL / m³)', type: 'number', required: true, defaultValue: 1850},
        {key: 'meterRef', label: 'Flowmeter / Bore Ref', required: true, placeholder: 'FM-PROCESS-03'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Meter Readings', value: items.length},
        {label: 'Total Water (kL)', value: items.reduce((s, i) => s + Number(i.volumeKL || 0), 0).toFixed(0)},
      ]}
    />
  );
}

function WasteTailingsRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_mine_tailings"
      title="Mine Waste & Tailings Register"
      filenamePrefix="mine-waste-tailings"
      fields={[
        {key: 'logDate', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'facility', label: 'Dump / TSF Location', required: true, placeholder: 'TSF Cell 2 / North Waste Dump'},
        {key: 'materialDesc', label: 'Material Classification', required: true, placeholder: 'Non-Acid Forming (NAF) Overburden'},
        {key: 'tonnes', label: 'Quantity (t)', type: 'number', required: true, defaultValue: 12400},
        {key: 'monitoringRef', label: 'Piezo / Monitoring Ref', placeholder: 'PIEZO-TSF2-N4'},
      ]}
    />
  );
}

function MiningMaintenanceWorkOrders() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_mine_work_orders"
      title="Mining Maintenance Work Order Manager"
      filenamePrefix="mine-work-orders"
      fields={[
        {key: 'woNumber', label: 'Work Order #', required: true, placeholder: 'WO-2026-881'},
        {key: 'unitId', label: 'Machine / Plant ID', required: true, placeholder: 'EX-6040-01'},
        {key: 'technician', label: 'Assigned Technician', required: true, placeholder: 'D. Kowalski'},
        {key: 'partsNote', label: 'Parts Required / Used', placeholder: 'Bucket teeth kit, hydraulic hose #12'},
        {key: 'downtimeHrs', label: 'Downtime (hrs)', type: 'number', defaultValue: 6.0},
        {key: 'status', label: 'Status', type: 'select', options: ['Open', 'Awaiting Parts', 'In Progress', 'Closed / Verified']},
      ]}
    />
  );
}

function MineInspectionRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_mine_inspections"
      title="Mine Inspection & Observation Register"
      filenamePrefix="mine-inspections"
      notice="Operational observation tracker ONLY — does NOT replace statutory mine safety inspections, geotechnical sign-offs, or certified hazard compliance records."
      noticeTone="amber"
      fields={[
        {key: 'inspDate', label: 'Inspection Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'area', label: 'Area / Haul Road / Bench', required: true, placeholder: 'South Ramp Windrow'},
        {key: 'observation', label: 'Observation', required: true, placeholder: 'Windrow berm height below 1.8m near bend'},
        {key: 'correctiveAction', label: 'Corrective Action', required: true, placeholder: 'Dispatch grader/loader to rebuild berm'},
        {key: 'deadline', label: 'Target Deadline', type: 'date', defaultValue: todayYmd()},
        {key: 'closureStatus', label: 'Status', type: 'select', options: ['Open', 'Action Assigned', 'Closed & Verified']},
      ]}
    />
  );
}

function MiningProductionCostTool() {
  const [labour, setLabour] = useState('92000');
  const [fuel, setFuel] = useState('68000');
  const [equip, setEquip] = useState('54000');
  const [mat, setMat] = useState('41000');
  const [maint, setMaint] = useState('37000');
  const [tonnes, setTonnes] = useState('42000');

  const res = calcMiningProductionCost({
    labour: Number(labour),
    fuel: Number(fuel),
    equipment: Number(equip),
    materials: Number(mat),
    maintenance: Number(maint),
    tonnageProduced: Number(tonnes),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
        <label>Labour Cost<input type="number" step="any" value={labour} onChange={(e) => setLabour(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Fuel & Power<input type="number" step="any" value={fuel} onChange={(e) => setFuel(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Equipment Cost<input type="number" step="any" value={equip} onChange={(e) => setEquip(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Consumables / Materials<input type="number" step="any" value={mat} onChange={(e) => setMat(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Maintenance Cost<input type="number" step="any" value={maint} onChange={(e) => setMaint(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Production Tonnage (t)<input type="number" step="any" value={tonnes} onChange={(e) => setTonnes(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Total Mining Cost</div><div className="text-xl font-bold">{res.totalCost}</div></div>
            <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Unit Mining Cost (/t)</div><div className="text-xl font-bold">{res.costPerTonne} / t</div></div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5">
            {res.breakdown.map((b) => (
              <div key={b.label} className="flex justify-between font-mono">
                <span className="font-sans">{b.label}</span>
                <span>{b.amount} ({b.pct}%)</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

const MINING_SHORTCUTS = [
  {id: 'b20-1951-mine-site-register', label: '1951 Mine Sites'},
  {id: 'b20-1952-mining-lease-and-permit-register', label: '1952 Leases & Permits'},
  {id: 'b20-1953-mineral-deposit-observation-register', label: '1953 Deposit Obs'},
  {id: 'b20-1954-geological-sample-register', label: '1954 Geo Samples'},
  {id: 'b20-1955-mineral-sample-chain-of-custody-register', label: '1955 Sample Custody'},
  {id: 'b20-1956-ore-grade-calculator', label: '1956 Ore Grade'},
  {id: 'b20-1957-mineral-recovery-rate-calculator', label: '1957 Recovery Rate'},
  {id: 'b20-1958-mining-production-register', label: '1958 Prod Register'},
  {id: 'b20-1959-ore-tonnage-calculator', label: '1959 Ore Tonnage'},
  {id: 'b20-1960-bulk-material-density-calculator', label: '1960 Bulk Density'},
  {id: 'b20-1961-mining-excavation-volume-calculator', label: '1961 Excavation Vol'},
  {id: 'b20-1962-mine-stockpile-inventory-manager', label: '1962 Stockpiles'},
  {id: 'b20-1963-stockpile-volume-estimator', label: '1963 Stockpile Vol'},
  {id: 'b20-1964-mine-equipment-register', label: '1964 Fleet Register'},
  {id: 'b20-1965-mining-equipment-utilisation-analyser', label: '1965 Utilisation'},
  {id: 'b20-1966-mining-equipment-fuel-consumption-tracker', label: '1966 Fuel Tracker'},
  {id: 'b20-1967-mining-haul-truck-cycle-time-calculator', label: '1967 Haul Cycle'},
  {id: 'b20-1968-mining-haulage-cost-calculator', label: '1968 Haulage Cost'},
  {id: 'b20-1969-mine-shift-production-report-builder', label: '1969 Shift Reports'},
  {id: 'b20-1970-mine-water-consumption-register', label: '1970 Water Usage'},
  {id: 'b20-1971-mine-waste-and-tailings-register', label: '1971 Waste & TSF'},
  {id: 'b20-1972-mining-maintenance-work-order-manager', label: '1972 Work Orders'},
  {id: 'b20-1973-mine-inspection-and-observation-register', label: '1973 Inspections'},
  {id: 'b20-1974-mining-production-cost-calculator', label: '1974 Unit Costs'},
];

function MiningDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: sites} = useLocalKindStore<{id: string; kind: string}>('business', 'b20_mine_sites');
  const {items: samples} = useLocalKindStore<{id: string; kind: string}>('business', 'b20_mine_samples');
  const {items: stockpiles} = useLocalKindStore<{id: string; kind: string; estTonnes: number}>('business', 'b20_mine_stockpiles');
  const {items: wos} = useLocalKindStore<{id: string; kind: string; status: string}>('business', 'b20_mine_work_orders');

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Mine Sites</div><div className="text-2xl font-bold">{sites.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Geo Samples</div><div className="text-2xl font-bold">{samples.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Stockpile Tonnes</div><div className="text-2xl font-bold">{stockpiles.reduce((s, p) => s + Number(p.estTonnes || 0), 0).toFixed(0)} t</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Open Work Orders</div><div className="text-2xl font-bold">{wos.filter((w) => !String(w.status || '').startsWith('Closed')).length}</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-bold text-sm">Suite 78 Mining & Minerals Modules (1951–1974)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {MINING_SHORTCUTS.map((s) => (
            <button key={s.id} type="button" onClick={() => onOpenTool?.(s.id)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-left font-medium hover:border-blue-500">
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
