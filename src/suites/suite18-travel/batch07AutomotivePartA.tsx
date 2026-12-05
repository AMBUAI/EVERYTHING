import React, {useEffect, useMemo, useState} from 'react';
import {AlertCircle, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyzeOdometerReadings,
  calcFuelCostPerKm,
  calcFuelEconomy,
  calcVehicleDepreciation,
  calcVehicleLoan,
  calcVehicleTripCost,
  convertTyrePressure,
  evaluateExpiryStatus,
  evaluateMaintenanceReminderStatus,
  parseTyreSizeNotation,
  type EconomyUnit,
  type PressureUnit,
} from './automotiveEngines';

export function newAutoUid(prefix: string): string {
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  return `${prefix}_${Date.now()}_${r[0].toString(36)}`;
}

export const AutoNotice: React.FC<{text: string}> = ({text}) => (
  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
    <span>{text}</span>
  </div>
);

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

// #626 Vehicle Fuel Economy Calculator
const FuelEconomyCalcB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dist, setDist] = useState('480');
  const [distUnit, setDistUnit] = useState<'km' | 'mi'>('km');
  const [fuel, setFuel] = useState('34.5');
  const [fuelUnit, setFuelUnit] = useState<'l' | 'gal_us' | 'gal_uk'>('l');
  const res = calcFuelEconomy({
    distance: Number(dist),
    distanceUnit: distUnit,
    fuelConsumed: Number(fuel),
    fuelUnit,
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Distance Travelled<input type="number" step="0.1" value={dist} onChange={(e) => setDist(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Distance Unit<select value={distUnit} onChange={(e) => setDistUnit(e.target.value as 'km' | 'mi')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="km">Kilometres (km)</option><option value="mi">Miles (mi)</option></select></label>
          <label>Fuel Consumed<input type="number" step="0.01" value={fuel} onChange={(e) => setFuel(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Fuel Unit<select value={fuelUnit} onChange={(e) => setFuelUnit(e.target.value as 'l' | 'gal_us' | 'gal_uk')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="l">Litres (L)</option><option value="gal_us">US Gallons</option><option value="gal_uk">UK Imperial Gallons</option></select></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">km / Litre</div><div className="text-2xl font-bold text-blue-600">{res.kmPerL}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">L / 100 km</div><div className="text-2xl font-bold">{res.lPer100km}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">MPG (US)</div><div className="text-2xl font-bold">{res.mpgUs}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">MPG (UK)</div><div className="text-2xl font-bold">{res.mpgUk}</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #627 Fuel Cost Per Kilometre Calculator
const FuelCostPerKmB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [price, setPrice] = useState('1.65');
  const [econVal, setEconVal] = useState('15.5');
  const [econUnit, setEconUnit] = useState<EconomyUnit>('km_l');
  const [customDist, setCustomDist] = useState('250');
  const res = calcFuelCostPerKm({
    fuelPricePerLitre: price,
    economyValue: Number(econVal),
    economyUnit: econUnit,
    customDistanceKm: Number(customDist),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Fuel Price / Litre<input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Fuel Economy<input type="number" step="0.1" value={econVal} onChange={(e) => setEconVal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Economy Unit<select value={econUnit} onChange={(e) => setEconUnit(e.target.value as EconomyUnit)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="km_l">km / L</option><option value="l_100km">L / 100km</option><option value="mpg_us">MPG (US)</option><option value="mpg_uk">MPG (UK)</option></select></label>
          <label>Custom Distance (km)<input type="number" step="1" value={customDist} onChange={(e) => setCustomDist(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Fuel Cost / km</div><div className="text-2xl font-bold text-blue-600">{res.costPerKm}</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Equivalent L / 100km</div><div className="text-2xl font-bold">{res.lPer100Km}</div></div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {res.projections.map((p) => (
                <div key={p.km} className="p-2.5 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">{p.km} km</div><div className="font-bold text-sm">{p.cost}</div></div>
              ))}
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #628 Vehicle Trip Cost Calculator
const VehicleTripCostB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dist, setDist] = useState('180');
  const [roundTrip, setRoundTrip] = useState(true);
  const [econ, setEcon] = useState('14');
  const [econUnit, setEconUnit] = useState<EconomyUnit>('km_l');
  const [price, setPrice] = useState('1.70');
  const [tolls, setTolls] = useState('12.50');
  const [parking, setParking] = useState('8.00');
  const [other, setOther] = useState('0');
  const [passengers, setPassengers] = useState('2');

  const res = calcVehicleTripCost({
    oneWayDistanceKm: Number(dist),
    returnTrip: roundTrip,
    economyValue: Number(econ),
    economyUnit: econUnit,
    fuelPricePerLitre: price,
    tolls,
    parking,
    otherExpenses: other,
    passengers: Number(passengers),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>One-Way Distance (km)<input type="number" step="0.1" value={dist} onChange={(e) => setDist(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Economy<input type="number" step="0.1" value={econ} onChange={(e) => setEcon(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Economy Unit<select value={econUnit} onChange={(e) => setEconUnit(e.target.value as EconomyUnit)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="km_l">km / L</option><option value="l_100km">L / 100km</option><option value="mpg_us">MPG (US)</option><option value="mpg_uk">MPG (UK)</option></select></label>
          <label>Fuel Price / Litre<input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Manual Tolls<input type="number" step="0.01" value={tolls} onChange={(e) => setTolls(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Parking Fee<input type="number" step="0.01" value={parking} onChange={(e) => setParking(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Other Expenses<input type="number" step="0.01" value={other} onChange={(e) => setOther(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Passengers<input type="number" min={1} value={passengers} onChange={(e) => setPassengers(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="col-span-2 flex items-center gap-2 font-medium pt-1"><input type="checkbox" checked={roundTrip} onChange={(e) => setRoundTrip(e.target.checked)} /> Include return journey (2× distance)</label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Distance</div><div className="text-lg font-bold">{res.totalDistanceKm} km</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Fuel Needed</div><div className="text-lg font-bold">{res.fuelLitres} L</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Fuel + Extras</div><div className="text-lg font-bold">{res.fuelCost} + {res.extrasCost}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Trip Cost</div><div className="text-2xl font-bold text-blue-600">{res.totalCost}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Per Person</div><div className="text-2xl font-bold text-emerald-600">{res.perPersonCost}</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

interface MaintEntry {
  id: string;
  kind: 'b7_veh_maint';
  vehicle: string;
  dateYmd: string;
  serviceType: string;
  odometerKm: number;
  workshop: string;
  cost: string;
  notes: string;
}

// #629 Vehicle Maintenance Log
const VehicleMaintenanceLogB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<MaintEntry[]>([]);
  const [filterVeh, setFilterVeh] = useState('All');
  const [vehicle, setVehicle] = useState('Family Hatchback');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [serviceType, setServiceType] = useState('Engine Oil & Filter');
  const [odometerKm, setOdometerKm] = useState('42500');
  const [workshop, setWorkshop] = useState('City Auto Service');
  const [cost, setCost] = useState('95.00');
  const [notes, setNotes] = useState('5W-30 synthetic oil');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    dbGetAll<MaintEntry>('toolState').then((all) => setRows(all.filter((x) => x.kind === 'b7_veh_maint').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd))));
  }, []);

  const vehicles = useMemo(() => ['All', ...Array.from(new Set(rows.map((r) => r.vehicle)))], [rows]);
  const visible = useMemo(() => rows.filter((r) => filterVeh === 'All' || r.vehicle === filterVeh), [rows, filterVeh]);

  const addEntry = async () => {
    if (!vehicle.trim() || !serviceType.trim()) return;
    const item: MaintEntry = {
      id: newAutoUid('vmaint'),
      kind: 'b7_veh_maint',
      vehicle: vehicle.trim(),
      dateYmd,
      serviceType: serviceType.trim(),
      odometerKm: Number(odometerKm) || 0,
      workshop: workshop.trim(),
      cost: cost || '0',
      notes: notes.trim(),
    };
    await dbPut('toolState', item);
    setRows((p) => [item, ...p]);
  };

  const pushNextReminder = async (r: MaintEntry) => {
    const dueDate = new Date(`${r.dateYmd}T00:00:00Z`);
    dueDate.setMonth(dueDate.getMonth() + 6);
    const rem = {
      id: newAutoUid('vrem'),
      kind: 'b7_veh_reminder' as const,
      vehicle: r.vehicle,
      serviceName: `Next ${r.serviceType}`,
      dueDateYmd: dueDate.toISOString().slice(0, 10),
      dueOdometerKm: r.odometerKm > 0 ? r.odometerKm + 10000 : 0,
      currentOdometerKm: r.odometerKm,
      warningDays: 14,
      warningKm: 1000,
      completed: false,
      completedAt: '',
    };
    await dbPut('toolState', rem);
    setNotice(`Added reminder "+6 months / +10,000 km" for ${r.vehicle} (${r.serviceType}) in Service Reminder (#630).`);
  };

  const exportCsv = () => {
    const csv = ['Vehicle,Date,Service,OdometerKm,Workshop,Cost,Notes', ...visible.map((r) => `"${r.vehicle}",${r.dateYmd},"${r.serviceType}",${r.odometerKm},"${r.workshop}",${r.cost},"${r.notes.replace(/"/g, '""')}"`)].join('\n');
    downloadText(csv, 'vehicle-maintenance-log.csv', 'text/csv');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Vehicle<input value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Service Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Service Type<input value={serviceType} onChange={(e) => setServiceType(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Odometer (km)<input type="number" value={odometerKm} onChange={(e) => setOdometerKm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Workshop<input value={workshop} onChange={(e) => setWorkshop(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Cost<input type="number" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="col-span-2">Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="col-span-2 sm:col-span-4 flex flex-wrap gap-2">
            <button type="button" onClick={addEntry} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Add Service Record</button>
            <select value={filterVeh} onChange={(e) => setFilterVeh(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {vehicles.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
            <button type="button" onClick={exportCsv} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 font-medium">Export CSV</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(visible, null, 2), 'vehicle-maintenance-log.json', 'application/json')} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 font-medium">Export JSON</button>
          </div>
          {notice && <div className="col-span-2 sm:col-span-4 text-emerald-600 font-medium">{notice}</div>}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {visible.length === 0 ? <div className="text-slate-500">No service records saved yet.</div> : visible.map((r) => (
            <div key={r.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong>{r.vehicle}</strong> · {r.serviceType} ({r.dateYmd}) · <span className="font-mono">{r.odometerKm} km · {r.cost}</span>
                {r.workshop && <span className="text-slate-500"> · {r.workshop}</span>}
                {r.notes && <div className="text-slate-500">{r.notes}</div>}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => pushNextReminder(r)} className="px-2 py-1 rounded border border-blue-300 text-blue-600 font-medium">Set Next Reminder</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface ReminderEntry {
  id: string;
  kind: 'b7_veh_reminder';
  vehicle: string;
  serviceName: string;
  dueDateYmd: string;
  dueOdometerKm: number;
  currentOdometerKm: number;
  warningDays: number;
  warningKm: number;
  completed: boolean;
  completedAt: string;
}

// #630 Vehicle Service Reminder
const VehicleServiceReminderB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<ReminderEntry[]>([]);
  const [vehicle, setVehicle] = useState('Family Hatchback');
  const [serviceName, setServiceName] = useState('Brake Fluid & Pad Inspection');
  const [dueDateYmd, setDueDateYmd] = useState(todayYmd());
  const [dueOdo, setDueOdo] = useState('50000');
  const [currOdo, setCurrOdo] = useState('48800');
  const [warnDays, setWarnDays] = useState('14');
  const [warnKm, setWarnKm] = useState('1000');

  useEffect(() => {
    dbGetAll<ReminderEntry>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b7_veh_reminder')));
  }, []);

  const addItem = async () => {
    if (!serviceName.trim()) return;
    const item: ReminderEntry = {
      id: newAutoUid('vrem'),
      kind: 'b7_veh_reminder',
      vehicle: vehicle.trim() || 'Primary Vehicle',
      serviceName: serviceName.trim(),
      dueDateYmd,
      dueOdometerKm: Number(dueOdo) || 0,
      currentOdometerKm: Number(currOdo) || 0,
      warningDays: Number(warnDays) || 14,
      warningKm: Number(warnKm) || 1000,
      completed: false,
      completedAt: '',
    };
    await dbPut('toolState', item);
    setItems((p) => [item, ...p]);
  };

  const markComplete = async (r: ReminderEntry) => {
    const updated: ReminderEntry = {...r, completed: !r.completed, completedAt: !r.completed ? todayYmd() : ''};
    await dbPut('toolState', updated);
    setItems((p) => p.map((x) => (x.id === r.id ? updated : x)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <AutoNotice text="Reminders are tracked locally inside this app from your manual dates and odometer entries (no automatic vehicle telemetry or OS background push alarms)." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Vehicle<input value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Service Task<input value={serviceName} onChange={(e) => setServiceName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Due Date<input type="date" value={dueDateYmd} onChange={(e) => setDueDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Due Odometer (km)<input type="number" value={dueOdo} onChange={(e) => setDueOdo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Current Odometer (km)<input type="number" value={currOdo} onChange={(e) => setCurrOdo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Warn Within (days)<input type="number" value={warnDays} onChange={(e) => setWarnDays(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Warn Within (km)<input type="number" value={warnKm} onChange={(e) => setWarnKm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="flex items-end"><button type="button" onClick={addItem} className="w-full h-9 rounded-lg bg-blue-600 text-white font-semibold">+ Add Reminder</button></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {items.length === 0 ? <div className="text-slate-500">No reminders saved yet.</div> : items.map((r) => {
            const st = evaluateMaintenanceReminderStatus({
              dueDateYmd: r.dueDateYmd,
              dueOdometer: r.dueOdometerKm,
              currentOdometer: r.currentOdometerKm,
              warningDaysThreshold: r.warningDays,
              warningKmThreshold: r.warningKm,
              referenceDateYmd: todayYmd(),
            });
            const badgeCls = r.completed ? 'bg-slate-200 text-slate-700' : st.status === 'Overdue' ? 'bg-rose-100 text-rose-700' : st.status === 'Due Soon' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700';
            return (
              <div key={r.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className={`px-2 py-0.5 rounded font-semibold mr-2 ${badgeCls}`}>{r.completed ? `Completed ${r.completedAt}` : st.status}</span>
                  <strong>{r.vehicle}</strong> — {r.serviceName}
                  <div className="text-slate-500 font-mono mt-0.5">Due: {r.dueDateYmd || 'N/A'} {st.daysDelta !== null ? `(${st.daysDelta}d)` : ''} · Odometer: {r.currentOdometerKm}/{r.dueOdometerKm} km {st.kmDelta !== null ? `(${st.kmDelta} km)` : ''}</div>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => markComplete(r)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium">{r.completed ? 'Reopen' : 'Mark Done'}</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setItems((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #631 Vehicle Insurance Tracker
const VehicleInsuranceTrackerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type Policy = {id: string; kind: 'b7_veh_insurance'; vehicle: string; provider: string; policyRef: string; premium: string; expiryYmd: string; notes: string};
  const [list, setList] = useState<Policy[]>([]);
  const [vehicle, setVehicle] = useState('Sedan');
  const [provider, setProvider] = useState('Regional Motor Mutual');
  const [policyRef, setPolicyRef] = useState('POL-88241');
  const [premium, setPremium] = useState('680.00');
  const [expiryYmd, setExpiryYmd] = useState(todayYmd());
  const [notes, setNotes] = useState('Comprehensive cover');

  useEffect(() => {
    dbGetAll<Policy>('toolState').then((all) => setList(all.filter((x) => x.kind === 'b7_veh_insurance')));
  }, []);

  const add = async () => {
    if (!provider.trim()) return;
    const item: Policy = {id: newAutoUid('vins'), kind: 'b7_veh_insurance', vehicle: vehicle.trim(), provider: provider.trim(), policyRef: policyRef.trim(), premium, expiryYmd, notes};
    await dbPut('toolState', item);
    setList((p) => [item, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <AutoNotice text="Manual local record only — this tool does not connect to insurers or verify active coverage." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Vehicle<input value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Provider<input value={provider} onChange={(e) => setProvider(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Policy Reference<input value={policyRef} onChange={(e) => setPolicyRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Premium<input type="number" step="0.01" value={premium} onChange={(e) => setPremium(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Expiry Date<input type="date" value={expiryYmd} onChange={(e) => setExpiryYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="col-span-2 sm:col-span-3"><button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Save Policy</button></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {list.length === 0 ? <div className="text-slate-500">No policies saved.</div> : list.map((p) => {
            const st = evaluateExpiryStatus(p.expiryYmd, todayYmd(), 30);
            return (
              <div key={p.id} className="py-2 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong>{p.vehicle}</strong> · {p.provider} (<span className="font-mono">{p.policyRef}</span>) · Premium: <span className="font-mono">{p.premium}</span>
                  <div className="font-mono text-slate-500">Expires {p.expiryYmd} · {st.ok ? `${st.status} (${st.daysRemaining} days)` : st.error}</div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('toolState', p.id); setList((x) => x.filter((i) => i.id !== p.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #632 Vehicle Document Expiry Tracker
const VehicleDocumentExpiryB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type DocItem = {id: string; kind: 'b7_veh_doc'; vehicle: string; docType: string; docNumber: string; expiryYmd: string; notes: string};
  const [list, setList] = useState<DocItem[]>([]);
  const [vehicle, setVehicle] = useState('Family Hatchback');
  const [docType, setDocType] = useState('Registration / RC');
  const [docNumber, setDocNumber] = useState('REG-2026');
  const [expiryYmd, setExpiryYmd] = useState(todayYmd());
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<DocItem>('toolState').then((all) => setList(all.filter((x) => x.kind === 'b7_veh_doc')));
  }, []);

  const add = async () => {
    if (!docType.trim()) return;
    const item: DocItem = {id: newAutoUid('vdoc'), kind: 'b7_veh_doc', vehicle: vehicle.trim(), docType: docType.trim(), docNumber: docNumber.trim(), expiryYmd, notes: notes.trim()};
    await dbPut('toolState', item);
    setList((p) => [item, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Vehicle<input value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Document Type<select value={docType} onChange={(e) => setDocType(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Registration / RC</option><option>Emissions / PUC Certificate</option><option>Safety Inspection</option><option>Road Permit</option><option>Custom Document</option></select></label>
          <label>Reference #<input value={docNumber} onChange={(e) => setDocNumber(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Expiry Date<input type="date" value={expiryYmd} onChange={(e) => setExpiryYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="col-span-2 sm:col-span-3">Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="flex items-end"><button type="button" onClick={add} className="w-full h-9 rounded-lg bg-blue-600 text-white font-semibold">+ Add Document</button></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {list.length === 0 ? <div className="text-slate-500">No documents saved.</div> : list.map((d) => {
            const st = evaluateExpiryStatus(d.expiryYmd, todayYmd(), 30);
            const cls = st.ok ? (st.status === 'Expired' ? 'bg-rose-100 text-rose-700' : st.status === 'Expiring Soon' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700') : 'bg-slate-100';
            return (
              <div key={d.id} className="py-2 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <span className={`px-2 py-0.5 rounded font-semibold mr-2 ${cls}`}>{st.ok ? `${st.status} (${st.daysRemaining}d)` : 'Invalid Date'}</span>
                  <strong>{d.vehicle}</strong> · {d.docType} <span className="font-mono text-slate-500">({d.docNumber})</span> — Exp: {d.expiryYmd}
                </div>
                <button type="button" onClick={async () => { await dbDelete('toolState', d.id); setList((x) => x.filter((i) => i.id !== d.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #633 Tyre Pressure Record
const TyrePressureRecordB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type TyreLog = {id: string; kind: 'b7_tyre_log'; vehicle: string; dateYmd: string; condition: 'Cold' | 'Warm'; unit: 'psi' | 'bar' | 'kpa'; fl: string; fr: string; rl: string; rr: string; spare: string; notes: string};
  const [logs, setLogs] = useState<TyreLog[]>([]);
  const [vehicle, setVehicle] = useState('Sedan');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [condition, setCondition] = useState<'Cold' | 'Warm'>('Cold');
  const [unit, setUnit] = useState<'psi' | 'bar' | 'kpa'>('psi');
  const [fl, setFl] = useState('33');
  const [fr, setFr] = useState('33');
  const [rl, setRl] = useState('32');
  const [rr, setRr] = useState('32');
  const [spare, setSpare] = useState('60');
  const [notes, setNotes] = useState('Door placard spec');

  useEffect(() => {
    dbGetAll<TyreLog>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b7_tyre_log').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd))));
  }, []);

  const add = async () => {
    const item: TyreLog = {id: newAutoUid('tyre'), kind: 'b7_tyre_log', vehicle, dateYmd, condition, unit, fl, fr, rl, rr, spare, notes};
    await dbPut('toolState', item);
    setLogs((p) => [item, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <AutoNotice text="Manual inspection log only — browser apps cannot read hardware TPMS tyre pressure sensors." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Vehicle<input value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Condition<select value={condition} onChange={(e) => setCondition(e.target.value as 'Cold' | 'Warm')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Cold</option><option>Warm</option></select></label>
          <label>Unit<select value={unit} onChange={(e) => setUnit(e.target.value as 'psi' | 'bar' | 'kpa')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="psi">PSI</option><option value="bar">Bar</option><option value="kpa">kPa</option></select></label>
          <label>Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Front Left (FL)<input value={fl} onChange={(e) => setFl(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Front Right (FR)<input value={fr} onChange={(e) => setFr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rear Left (RL)<input value={rl} onChange={(e) => setRl(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rear Right (RR)<input value={rr} onChange={(e) => setRr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Spare<input value={spare} onChange={(e) => setSpare(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="col-span-2 sm:col-span-5"><button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Save Check Record</button></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800 font-mono">
          {logs.length === 0 ? <div className="text-slate-500">No pressure checks saved.</div> : logs.map((l) => (
            <div key={l.id} className="py-2 flex flex-wrap justify-between items-center gap-2">
              <span><strong>{l.vehicle}</strong> ({l.dateYmd}, {l.condition}) · FL:{l.fl} FR:{l.fr} RL:{l.rl} RR:{l.rr} Spare:{l.spare} {l.unit.toUpperCase()}</span>
              <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLogs((x) => x.filter((i) => i.id !== l.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #634 Tyre Size Explainer
const TyreSizeExplainerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [code, setCode] = useState('205/55R16 91V');
  const res = parseTyreSizeNotation(code);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-end">
            <label className="flex-1 min-w-[220px]">Tyre Sidewall Code<input value={code} onChange={(e) => setCode(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm font-bold" /></label>
            {['205/55R16 91V', 'LT265/70R17 121S', 'P225/45ZR17 94Y', '185/65R15 88H'].map((p) => (
              <button key={p} type="button" onClick={() => setCode(p)} className="h-10 px-3 rounded border border-slate-300 dark:border-slate-700 font-mono">{p}</button>
            ))}
          </div>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Prefix Class</div><div className="text-base font-bold">{res.prefix}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Section Width</div><div className="text-lg font-bold text-blue-600">{res.widthMm} mm</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Aspect Ratio</div><div className="text-lg font-bold">{res.aspectRatioPct}% ({res.sidewallMm} mm sidewall)</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Construction / Rim</div><div className="text-base font-bold">{res.construction} · {res.rimInches}"</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Overall Diameter</div><div className="text-lg font-bold">{res.overallDiameterMm} mm</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Circumference</div><div className="text-lg font-bold">{res.circumferenceMm} mm</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Load Index</div><div className="text-base font-bold">{res.loadIndex ? `${res.loadIndex} (${res.loadMaxKg ? `${res.loadMaxKg} kg/tyre` : 'Lookup table N/A'})` : 'Not specified'}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Speed Rating</div><div className="text-base font-bold">{res.speedRating ? `${res.speedRating} (${res.speedLimit || 'Custom'})` : 'Not specified'}</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #635 Tyre Pressure Unit Converter
const TyrePressureConverterB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [val, setVal] = useState('34');
  const [unit, setUnit] = useState<PressureUnit>('psi');
  const res = convertTyrePressure(Number(val), unit);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Pressure Value<input type="number" step="0.1" value={val} onChange={(e) => setVal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Input Unit<select value={unit} onChange={(e) => setUnit(e.target.value as PressureUnit)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="psi">PSI (lb/in²)</option><option value="bar">Bar</option><option value="kpa">Kilopascal (kPa)</option><option value="kgf_cm2">kgf/cm²</option></select></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">PSI</div><div className="text-2xl font-bold text-blue-600">{res.psi}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Bar</div><div className="text-2xl font-bold">{res.bar}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">kPa</div><div className="text-2xl font-bold">{res.kpa}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">kgf/cm²</div><div className="text-2xl font-bold">{res.kgfCm2}</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #636 Vehicle Loan Cost Calculator
const VehicleLoanCostB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [price, setPrice] = useState('28000');
  const [down, setDown] = useState('5000');
  const [rate, setRate] = useState('6.8');
  const [months, setMonths] = useState('60');
  const [fees, setFees] = useState('450');
  const [rollFees, setRollFees] = useState(false);

  const res = calcVehicleLoan({
    vehiclePrice: price,
    downPayment: down,
    annualInterestPct: Number(rate),
    durationMonths: Number(months),
    additionalFees: fees,
    rollFeesIntoLoan: rollFees,
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Vehicle Price<input type="number" step="100" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Down Payment<input type="number" step="100" value={down} onChange={(e) => setDown(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Rate (%)<input type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Duration (Months)<input type="number" min={1} value={months} onChange={(e) => setMonths(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Dealer / Processing Fees<input type="number" step="10" value={fees} onChange={(e) => setFees(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="flex items-center gap-2 pt-4"><input type="checkbox" checked={rollFees} onChange={(e) => setRollFees(e.target.checked)} /> Roll fees into financed loan</label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Financed Principal</div><div className="text-lg font-bold">{res.principalFinanced}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Monthly Payment</div><div className="text-2xl font-bold text-blue-600">{res.monthlyPayment}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Interest</div><div className="text-lg font-bold text-amber-600">{res.totalInterest}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Loan Payments</div><div className="text-lg font-bold">{res.totalLoanPayments}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">All-In Vehicle Cost</div><div className="text-lg font-bold">{res.totalAllInCost}</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #637 Vehicle Depreciation Estimator
const VehicleDepreciationB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [val, setVal] = useState('30000');
  const [method, setMethod] = useState<'reducing_balance' | 'straight_line'>('reducing_balance');
  const [rate, setRate] = useState('15');
  const [years, setYears] = useState('5');
  const res = calcVehicleDepreciation({initialValue: val, method, annualRatePct: Number(rate), years: Number(years)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <AutoNotice text="Illustrative book-value projection only from user rates — actual resale depends on mileage, condition, and local market demand." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Initial Value<input type="number" step="100" value={val} onChange={(e) => setVal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Method<select value={method} onChange={(e) => setMethod(e.target.value as 'reducing_balance' | 'straight_line')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="reducing_balance">Reducing Balance (%/yr)</option><option value="straight_line">Straight-Line (%/yr)</option></select></label>
          <label>Annual Rate (%)<input type="number" step="0.5" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Years<input type="number" min={1} max={30} value={years} onChange={(e) => setYears(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-end"><button type="button" onClick={() => downloadText(['Year,StartValue,Depreciation,EndValue', ...res.schedule.map((r) => `${r.year},${r.startValue},${r.depreciation},${r.endValue}`)].join('\n'), 'vehicle-depreciation.csv', 'text/csv')} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium">Export CSV</button></div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
              {res.schedule.map((r) => (
                <div key={r.year} className="py-1.5 flex justify-between"><span>Year {r.year}</span><span>Start: {r.startValue} · -{r.depreciation} · <strong>End: {r.endValue}</strong></span></div>
              ))}
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #638 Odometer Trip Log
const OdometerTripLogB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type OdoEntry = {id: string; kind: 'b7_odo_log'; vehicle: string; dateYmd: string; reading: number; note: string};
  const [rows, setRows] = useState<OdoEntry[]>([]);
  const [vehicle, setVehicle] = useState('Sedan');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [reading, setReading] = useState('42850');
  const [note, setNote] = useState('Fuel top-up');

  useEffect(() => {
    dbGetAll<OdoEntry>('toolState').then((all) => setRows(all.filter((x) => x.kind === 'b7_odo_log')));
  }, []);

  const analyzed = useMemo(() => analyzeOdometerReadings(rows.filter((r) => r.vehicle === vehicle)), [rows, vehicle]);

  const add = async () => {
    const num = Number(reading);
    if (!Number.isFinite(num) || num < 0) return;
    const item: OdoEntry = {id: newAutoUid('odo'), kind: 'b7_odo_log', vehicle: vehicle.trim() || 'Sedan', dateYmd, reading: num, note: note.trim()};
    await dbPut('toolState', item);
    setRows((p) => [...p, item]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Vehicle<input value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Odometer Reading<input type="number" step="0.1" value={reading} onChange={(e) => setReading(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Note<input value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="col-span-2 sm:col-span-4"><button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Log Reading</button></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800 font-mono">
          {analyzed.length === 0 ? <div className="text-slate-500">No readings logged for "{vehicle}".</div> : analyzed.map((e) => (
            <div key={e.id} className="py-2 flex flex-wrap justify-between items-center gap-2">
              <div>
                <span>{e.dateYmd} · <strong>{e.reading}</strong></span>
                {e.deltaSincePrev !== null && <span className={`ml-2 ${e.suspiciousDecrease ? 'text-rose-600 font-bold' : 'text-emerald-600'}`}>({e.deltaSincePrev >= 0 ? '+' : ''}{e.deltaSincePrev})</span>}
                {e.suspiciousDecrease && <span className="ml-2 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">Anomaly: reading decreased</span>}
                {e.note && <span className="ml-2 text-slate-500">{e.note}</span>}
              </div>
              <button type="button" onClick={async () => { await dbDelete('toolState', e.id); setRows((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch07AutoPartA(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b7-626': return <FuelEconomyCalcB7 {...props} />;
    case 'b7-627': return <FuelCostPerKmB7 {...props} />;
    case 'b7-628': return <VehicleTripCostB7 {...props} />;
    case 'b7-629': return <VehicleMaintenanceLogB7 {...props} />;
    case 'b7-630': return <VehicleServiceReminderB7 {...props} />;
    case 'b7-631': return <VehicleInsuranceTrackerB7 {...props} />;
    case 'b7-632': return <VehicleDocumentExpiryB7 {...props} />;
    case 'b7-633': return <TyrePressureRecordB7 {...props} />;
    case 'b7-634': return <TyreSizeExplainerB7 {...props} />;
    case 'b7-635': return <TyrePressureConverterB7 {...props} />;
    case 'b7-636': return <VehicleLoanCostB7 {...props} />;
    case 'b7-637': return <VehicleDepreciationB7 {...props} />;
    case 'b7-638': return <OdometerTripLogB7 {...props} />;
    default: return null;
  }
}
