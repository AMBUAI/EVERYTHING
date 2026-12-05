import React, {useEffect, useMemo, useState} from 'react';
import Decimal from 'decimal.js';
import {Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {AutoNotice, newAutoUid} from './batch07AutomotivePartA';
import {
  calcEvChargingCost,
  calcEvChargingTime,
  calcEvRange,
  calcParkingFee,
  calcVehicleEmissions,
  calcVehicleOwnershipCost,
  splitTransportFare,
} from './automotiveEngines';

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

// #639 Vehicle Trip Mileage Log
const VehicleTripMileageLogB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type MileageRow = {id: string; kind: 'b7_trip_mileage'; vehicle: string; dateYmd: string; startLoc: string; endLoc: string; startOdo: number; endOdo: number; purpose: string; ratePerKm: string; note: string};
  const [rows, setRows] = useState<MileageRow[]>([]);
  const [q, setQ] = useState('');
  const [vehicle, setVehicle] = useState('Sedan');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [startLoc, setStartLoc] = useState('Office');
  const [endLoc, setEndLoc] = useState('Client Site');
  const [startOdo, setStartOdo] = useState('42850');
  const [endOdo, setEndOdo] = useState('42894');
  const [purpose, setPurpose] = useState('Business');
  const [ratePerKm, setRatePerKm] = useState('0.45');
  const [note, setNote] = useState('');
  const [syncNotice, setSyncNotice] = useState('');

  useEffect(() => {
    dbGetAll<MileageRow>('toolState').then((all) => setRows(all.filter((x) => x.kind === 'b7_trip_mileage').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd))));
  }, []);

  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => `${r.vehicle} ${r.startLoc} ${r.endLoc} ${r.purpose} ${r.note}`.toLowerCase().includes(s)) : rows;
  }, [rows, q]);

  const add = async () => {
    const s = Number(startOdo);
    const e = Number(endOdo);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return;
    const item: MileageRow = {
      id: newAutoUid('tmile'),
      kind: 'b7_trip_mileage',
      vehicle,
      dateYmd,
      startLoc,
      endLoc,
      startOdo: s,
      endOdo: e,
      purpose,
      ratePerKm: ratePerKm || '0',
      note,
    };
    await dbPut('toolState', item);
    setRows((p) => [item, ...p]);
  };

  const syncToTravelExpenses = async (r: MileageRow) => {
    const dist = Math.max(0, r.endOdo - r.startOdo);
    const amt = new Decimal(dist).mul(new Decimal(r.ratePerKm || '0')).toFixed(2);
    await dbPut('toolState', {
      id: newAutoUid('trv_exp'),
      kind: 'b6_travel_expense',
      tripName: `${r.vehicle}: ${r.startLoc} -> ${r.endLoc}`,
      dateYmd: r.dateYmd,
      location: `${r.startLoc} - ${r.endLoc}`,
      category: 'Transport',
      amount: amt,
      currency: '$',
      description: `${r.vehicle} (${r.purpose}, ${dist} km @ ${r.ratePerKm}/km)`,
    });
    setSyncNotice(`Synced ${dist} km (${amt}) to Travel Expenses (#564).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Vehicle<input value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Start Location<input value={startLoc} onChange={(e) => setStartLoc(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>End Location<input value={endLoc} onChange={(e) => setEndLoc(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Start Odometer<input type="number" value={startOdo} onChange={(e) => setStartOdo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>End Odometer<input type="number" value={endOdo} onChange={(e) => setEndOdo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Purpose<input value={purpose} onChange={(e) => setPurpose(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Expense Rate / km<input type="number" step="0.01" value={ratePerKm} onChange={(e) => setRatePerKm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="col-span-2">Note<input value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="col-span-2 flex items-end gap-2">
            <button type="button" onClick={add} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">+ Log Journey</button>
            <button type="button" onClick={() => downloadText(['Date,Vehicle,From,To,StartOdo,EndOdo,Distance,Purpose', ...visible.map((r) => `${r.dateYmd},"${r.vehicle}","${r.startLoc}","${r.endLoc}",${r.startOdo},${r.endOdo},${r.endOdo - r.startOdo},"${r.purpose}"`)].join('\n'), 'trip-mileage-log.csv', 'text/csv')} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
          {syncNotice && <div className="col-span-2 sm:col-span-4 text-emerald-600 font-medium">{syncNotice}</div>}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search trips by route, vehicle, purpose..." className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {visible.length === 0 ? <div className="py-2 text-slate-500">No trip logs match filter.</div> : visible.map((r) => (
              <div key={r.id} className="py-2 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong>{r.dateYmd}</strong> · {r.vehicle} ({r.purpose}): {r.startLoc} → {r.endLoc} · <span className="font-mono font-bold">{r.endOdo - r.startOdo} km</span>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => syncToTravelExpenses(r)} className="px-2 py-1 rounded border border-blue-300 text-blue-600">Export to Travel Expense</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #640 Parking Fee Calculator
const ParkingFeeCalcB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [durationMins, setDurationMins] = useState('195');
  const [grace, setGrace] = useState('15');
  const [incMins, setIncMins] = useState('60');
  const [rate, setRate] = useState('2.50');
  const [dailyMax, setDailyMax] = useState('18.00');
  const res = calcParkingFee({
    durationMinutes: Number(durationMins),
    graceMinutes: Number(grace),
    incrementMinutes: Number(incMins),
    ratePerIncrement: rate,
    dailyMax,
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Duration (minutes)<input type="number" min={0} value={durationMins} onChange={(e) => setDurationMins(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Grace Period (min)<input type="number" min={0} value={grace} onChange={(e) => setGrace(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Billing Step (min)<input type="number" min={1} value={incMins} onChange={(e) => setIncMins(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rate / Step<input type="number" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Daily Max Cap (0=none)<input type="number" step="0.01" value={dailyMax} onChange={(e) => setDailyMax(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Billable Minutes</div><div className="text-xl font-bold">{res.billableMinutes} min</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Increments Charged</div><div className="text-xl font-bold">{res.incrementsCharged}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Parking Fee</div><div className="text-2xl font-bold text-blue-600">{res.totalFee} {res.cappedDaysApplied ? '(Cap Applied)' : ''}</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #641 Toll Cost Planner
const TollCostPlannerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type TollItem = {id: string; kind: 'b7_toll_item'; plaza: string; direction: 'outbound' | 'return' | 'both'; amount: string};
  const [items, setItems] = useState<TollItem[]>([]);
  const [plaza, setPlaza] = useState('Expressway Gate 2');
  const [direction, setDirection] = useState<'outbound' | 'return' | 'both'>('both');
  const [amount, setAmount] = useState('4.25');

  useEffect(() => {
    dbGetAll<TollItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b7_toll_item')));
  }, []);

  const totals = useMemo(() => {
    let out = new Decimal(0);
    let ret = new Decimal(0);
    for (const i of items) {
      const a = new Decimal(i.amount || '0');
      if (i.direction === 'outbound' || i.direction === 'both') out = out.plus(a);
      if (i.direction === 'return' || i.direction === 'both') ret = ret.plus(a);
    }
    return {outbound: out.toFixed(2), returnSum: ret.toFixed(2), grand: out.plus(ret).toFixed(2)};
  }, [items]);

  const add = async () => {
    if (!plaza.trim()) return;
    const it: TollItem = {id: newAutoUid('toll'), kind: 'b7_toll_item', plaza: plaza.trim(), direction, amount: amount || '0'};
    await dbPut('toolState', it);
    setItems((p) => [...p, it]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <AutoNotice text="Uses manually entered toll plaza amounts — does not fetch external live toll tariffs." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
          <label>Toll Plaza / Bridge<input value={plaza} onChange={(e) => setPlaza(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Direction<select value={direction} onChange={(e) => setDirection(e.target.value as 'outbound' | 'return' | 'both')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="both">Both Ways (2×)</option><option value="outbound">Outbound Only</option><option value="return">Return Only</option></select></label>
          <label>Single-Pass Fee<input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={add} className="h-9 rounded-lg bg-blue-600 text-white font-semibold">+ Add Toll</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Outbound</div><div className="text-lg font-bold">{totals.outbound}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Return</div><div className="text-lg font-bold">{totals.returnSum}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Planned Tolls</div><div className="text-2xl font-bold text-blue-600">{totals.grand}</div></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {items.map((it) => (
            <div key={it.id} className="py-1.5 flex justify-between items-center">
              <span><strong>{it.plaza}</strong> ({it.direction}) — <span className="font-mono">{it.amount}</span></span>
              <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #642 Public Transport Fare Splitter
const PublicTransportFareSplitterB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'equal' | 'custom_allocation'>('equal');
  const [sharedTotal, setSharedTotal] = useState('32.00');
  const [people, setPeople] = useState([
    {id: 'p1', name: 'Passenger 1', individualFare: '4.50', shareWeight: 1},
    {id: 'p2', name: 'Passenger 2', individualFare: '0.00', shareWeight: 1},
    {id: 'p3', name: 'Passenger 3', individualFare: '2.25', shareWeight: 1},
  ]);

  const res = splitTransportFare({mode, sharedTotal, participants: people});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <label>Shared Group Pass / Cab Total<input type="number" step="0.01" value={sharedTotal} onChange={(e) => setSharedTotal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Split Mode<select value={mode} onChange={(e) => setMode(e.target.value as 'equal' | 'custom_allocation')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="equal">Equal Shared Split + Individual</option><option value="custom_allocation">Custom Weight Allocation</option></select></label>
            <button type="button" onClick={() => setPeople((p) => [...p, {id: newAutoUid('pax'), name: `Passenger ${p.length + 1}`, individualFare: '0', shareWeight: 1}])} className="h-9 rounded border border-slate-300 dark:border-slate-700 font-medium">+ Add Passenger</button>
          </div>
          {people.map((p) => (
            <div key={p.id} className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
              <input value={p.name} onChange={(e) => setPeople((x) => x.map((r) => (r.id === p.id ? {...r, name: e.target.value} : r)))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <label>Individual Ticket<input type="number" step="0.01" value={p.individualFare} onChange={(e) => setPeople((x) => x.map((r) => (r.id === p.id ? {...r, individualFare: e.target.value} : r)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Share Weight<input type="number" step="0.5" min={0} disabled={mode === 'equal'} value={p.shareWeight} onChange={(e) => setPeople((x) => x.map((r) => (r.id === p.id ? {...r, shareWeight: Number(e.target.value)} : r)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <button type="button" onClick={() => people.length > 1 && setPeople((x) => x.filter((r) => r.id !== p.id))} className="h-9 px-2 rounded border border-rose-200 text-rose-600 flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
            <div className="text-sm font-bold">Total Exact Settlement: <span className="text-blue-600">{res.grandTotal}</span></div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {res.shares.map((s) => (
                <div key={s.id} className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">{s.name}</div><div className="text-lg font-bold">{s.amount}</div></div>
              ))}
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #643 Commute Cost Tracker
const CommuteCostTrackerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type CommuteLog = {id: string; kind: 'b7_commute_log'; dateYmd: string; mode: string; amount: string; note: string};
  const [logs, setLogs] = useState<CommuteLog[]>([]);
  const [modeCosts, setModeCosts] = useState([
    {mode: 'Personal Car', dailyRoundTrip: '7.50', monthlyPass: '45.00'},
    {mode: 'Metro / Bus', dailyRoundTrip: '3.20', monthlyPass: '68.00'},
    {mode: 'Rideshare / Taxi', dailyRoundTrip: '19.00', monthlyPass: '0'},
    {mode: 'Bicycle / Walk', dailyRoundTrip: '0.50', monthlyPass: '0'},
  ]);
  const [workDays, setWorkDays] = useState('22');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [mode, setMode] = useState('Metro / Bus');
  const [amount, setAmount] = useState('3.20');
  const [note, setNote] = useState('');

  useEffect(() => {
    dbGetAll<CommuteLog>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b7_commute_log').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd))));
  }, []);

  const add = async () => {
    const it: CommuteLog = {id: newAutoUid('cmute'), kind: 'b7_commute_log', dateYmd, mode, amount: amount || '0', note: note.trim()};
    await dbPut('toolState', it);
    setLogs((p) => [it, ...p]);
  };

  const totalActual = logs.reduce((s, l) => s.plus(new Decimal(l.amount || '0')), new Decimal(0)).toFixed(2);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Monthly Transport Mode Comparison</h3>
            <label>Commute Days / Month: <input type="number" min={1} max={31} value={workDays} onChange={(e) => setWorkDays(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {modeCosts.map((m, idx) => {
              const est = new Decimal(m.monthlyPass || '0').gt(0)
                ? new Decimal(m.monthlyPass)
                : new Decimal(m.dailyRoundTrip || '0').mul(Math.max(1, Number(workDays) || 22));
              return (
                <div key={m.mode} className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-bold">{m.mode}</div>
                  <label className="block">Daily Cost<input type="number" step="0.1" value={m.dailyRoundTrip} onChange={(e) => setModeCosts((p) => p.map((r, i) => (i === idx ? {...r, dailyRoundTrip: e.target.value} : r)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                  <label className="block">Monthly Pass/Fixed<input type="number" step="1" value={m.monthlyPass} onChange={(e) => setModeCosts((p) => p.map((r, i) => (i === idx ? {...r, monthlyPass: e.target.value} : r)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                  <div className="font-mono font-bold text-blue-600">Est./mo: {est.toFixed(2)}</div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Daily Commute Expense Log</h3><span className="font-mono font-bold">Total Logged: {totalActual}</span></div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
            <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Mode<select value={mode} onChange={(e) => setMode(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{modeCosts.map((m) => <option key={m.mode}>{m.mode}</option>)}</select></label>
            <label>Amount<input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Note<input value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <button type="button" onClick={add} className="h-9 rounded-lg bg-blue-600 text-white font-semibold">+ Log</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {logs.map((l) => (
              <div key={l.id} className="py-1.5 flex justify-between"><span>{l.dateYmd} · <strong>{l.mode}</strong> · <span className="font-mono">{l.amount}</span> {l.note && `(${l.note})`}</span><button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #644 Vehicle Resale Value Comparison
const VehicleResaleComparisonB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type Offer = {id: string; kind: 'b7_resale_offer'; vehicle: string; sourceType: string; buyerName: string; amount: string; fees: string; validUntil: string; notes: string};
  const [offers, setOffers] = useState<Offer[]>([]);
  const [vehicle, setVehicle] = useState('2020 Compact SUV');
  const [sourceType, setSourceType] = useState('Dealer');
  const [buyerName, setBuyerName] = useState('Metro Auto Group');
  const [amount, setAmount] = useState('18400');
  const [fees, setFees] = useState('250');
  const [validUntil, setValidUntil] = useState(todayYmd());

  useEffect(() => {
    dbGetAll<Offer>('toolState').then((all) => setOffers(all.filter((x) => x.kind === 'b7_resale_offer')));
  }, []);

  const add = async () => {
    if (!buyerName.trim()) return;
    const it: Offer = {id: newAutoUid('resale'), kind: 'b7_resale_offer', vehicle, sourceType, buyerName, amount, fees, validUntil, notes: ''};
    await dbPut('toolState', it);
    setOffers((p) => [...p, it]);
  };

  const nets = offers.map((o) => ({...o, net: new Decimal(o.amount || '0').minus(new Decimal(o.fees || '0'))})).sort((a, b) => b.net.comparedTo(a.net));
  const best = nets[0];
  const worst = nets[nets.length - 1];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <AutoNotice text="Compares user-entered dealer/buyer quotes locally — does not fetch third-party live car valuations." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Vehicle<input value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Offer Source<select value={sourceType} onChange={(e) => setSourceType(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Dealer</option><option>Private Buyer</option><option>Trade-In</option><option>Online Quote</option></select></label>
          <label>Buyer / Dealer Name<input value={buyerName} onChange={(e) => setBuyerName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Offered Amount<input type="number" step="50" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Deductions / Fees<input type="number" step="10" value={fees} onChange={(e) => setFees(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Valid Until<input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="col-span-2 sm:col-span-3"><button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Add Quote</button></div>
        </div>
        {best && worst && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Top Net Offer</div><div className="text-xl font-bold text-emerald-600">{best.net.toFixed(2)}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Lowest Net Offer</div><div className="text-xl font-bold">{worst.net.toFixed(2)}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Offer Spread</div><div className="text-xl font-bold text-blue-600">{best.net.minus(worst.net).toFixed(2)}</div></div>
          </div>
        )}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {nets.map((o, idx) => (
            <div key={o.id} className="py-2 flex justify-between items-center">
              <span><strong>#{idx + 1} {o.buyerName}</strong> ({o.sourceType}) — Gross: {o.amount}, Fees: {o.fees} → <strong className="font-mono">Net: {o.net.toFixed(2)}</strong></span>
              <button type="button" onClick={async () => { await dbDelete('toolState', o.id); setOffers((p) => p.filter((x) => x.id !== o.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #645 Electric Vehicle Range Estimator
const EvRangeEstimatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cap, setCap] = useState('64');
  const [soc, setSoc] = useState('78');
  const [cons, setCons] = useState('15.8');
  const res = calcEvRange({batteryCapacityKwh: Number(cap), socPct: Number(soc), consumptionKwhPer100Km: Number(cons)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <AutoNotice text="Mathematical estimate from SoC & consumption input — ambient temperature, speed, elevation, and HVAC alter real EV range." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Usable Battery Capacity (kWh)<input type="number" step="0.5" value={cap} onChange={(e) => setCap(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>State of Charge (%)<input type="number" min={0} max={100} value={soc} onChange={(e) => setSoc(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Consumption (kWh / 100 km)<input type="number" step="0.1" value={cons} onChange={(e) => setCons(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Available Energy</div><div className="text-xl font-bold">{res.usableKwh} kWh</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Estimated Range</div><div className="text-2xl font-bold text-blue-600">{res.estimatedKm} km</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Miles Equivalent</div><div className="text-2xl font-bold">{res.estimatedMiles} mi</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #646 EV Charging Cost Calculator
const EvChargingCostB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [kwh, setKwh] = useState('42');
  const [rate, setRate] = useState('0.22');
  const [eff, setEff] = useState('90');
  const [fee, setFee] = useState('1.00');
  const res = calcEvChargingCost({energyAddedKwh: Number(kwh), electricityPricePerKwh: rate, efficiencyPct: Number(eff), sessionFee: fee});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Energy Added to Battery (kWh)<input type="number" step="0.5" value={kwh} onChange={(e) => setKwh(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Electricity Rate / kWh<input type="number" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Charging Efficiency (%)<input type="number" min={1} max={100} value={eff} onChange={(e) => setEff(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Session Fee<input type="number" step="0.1" value={fee} onChange={(e) => setFee(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Grid Energy Drawn</div><div className="text-xl font-bold">{res.energyDrawnFromGridKwh} kWh</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Electricity Cost</div><div className="text-xl font-bold">{res.energyCost}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Session Cost</div><div className="text-2xl font-bold text-blue-600">{res.totalCost}</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #647 EV Charging Time Estimator
const EvChargingTimeB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [curPct, setCurPct] = useState('20');
  const [tgtPct, setTgtPct] = useState('85');
  const [cap, setCap] = useState('64');
  const [kw, setKw] = useState('11');
  const [eff, setEff] = useState('90');
  const res = calcEvChargingTime({currentPct: Number(curPct), targetPct: Number(tgtPct), batteryCapacityKwh: Number(cap), chargerPowerKw: Number(kw), efficiencyPct: Number(eff)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Current SoC (%)<input type="number" min={0} max={99} value={curPct} onChange={(e) => setCurPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Target SoC (%)<input type="number" min={1} max={100} value={tgtPct} onChange={(e) => setTgtPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Battery Capacity (kWh)<input type="number" step="0.5" value={cap} onChange={(e) => setCap(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Charger Power (kW)<input type="number" step="0.1" value={kw} onChange={(e) => setKw(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Efficiency (%)<input type="number" min={1} max={100} value={eff} onChange={(e) => setEff(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="space-y-3">
            {res.includesHighSocTaperNote && <AutoNotice text="Target SoC exceeds 80%. Real DC fast chargers significantly taper charging power above 80% SoC, so actual time will be longer." />}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-3 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Energy Required</div><div className="text-xl font-bold">{res.energyNeededKwh} kWh ({res.gridKwh} grid)</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Estimated Hours</div><div className="text-xl font-bold">{res.hours} h</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Duration</div><div className="text-2xl font-bold text-blue-600">{res.formattedDuration}</div></div>
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #648 Vehicle Emission Estimator
const VehicleEmissionEstimatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dist, setDist] = useState('1200');
  const [factor, setFactor] = useState('145');
  const res = calcVehicleEmissions(Number(dist), Number(factor));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Distance Travelled (km)<input type="number" step="1" value={dist} onChange={(e) => setDist(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Emission Factor (g CO₂e / km)<input type="number" step="1" value={factor} onChange={(e) => setFactor(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              ['Petrol Compact (145 g/km)', '145'],
              ['Hybrid Sedan (105 g/km)', '105'],
              ['Diesel SUV (185 g/km)', '185'],
              ['EV Grid Approx (55 g/km)', '55'],
              ['Motorbike (90 g/km)', '90'],
            ].map(([lbl, v]) => (
              <button key={lbl} type="button" onClick={() => setFactor(v)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">{lbl}</button>
            ))}
          </div>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Estimated Emissions (kg)</div><div className="text-2xl font-bold text-blue-600">{res.kgCo2e} kg CO₂e</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Metric Tonnes</div><div className="text-2xl font-bold">{res.tonnesCo2e} t</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #649 Vehicle Expense Comparator
const VehicleExpenseComparatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [vehicles, setVehicles] = useState([
    {id: 'v1', name: 'Petrol Hatchback', annualKm: '12000', fuel: '1400', maint: '450', ins: '650', taxOther: '200'},
    {id: 'v2', name: 'Hybrid Crossover', annualKm: '12000', fuel: '880', maint: '480', ins: '740', taxOther: '220'},
  ]);

  const evaluated = vehicles.map((v) => {
    const annual = new Decimal(v.fuel || '0').plus(v.maint || '0').plus(v.ins || '0').plus(v.taxOther || '0');
    const km = Math.max(1, Number(v.annualKm) || 1);
    return {...v, annualTotal: annual.toFixed(2), perKm: annual.div(km).toFixed(3)};
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex justify-end">
          <button type="button" onClick={() => setVehicles((p) => [...p, {id: newAutoUid('vcmp'), name: `Vehicle ${p.length + 1}`, annualKm: '12000', fuel: '1000', maint: '400', ins: '600', taxOther: '200'}])} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">+ Add Vehicle</button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {evaluated.map((v) => (
            <div key={v.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex gap-2">
                <input value={v.name} onChange={(e) => setVehicles((p) => p.map((x) => (x.id === v.id ? {...x, name: e.target.value} : x)))} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" />
                {vehicles.length > 1 && <button type="button" onClick={() => setVehicles((p) => p.filter((x) => x.id !== v.id))} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label>Annual km<input type="number" value={v.annualKm} onChange={(e) => setVehicles((p) => p.map((x) => (x.id === v.id ? {...x, annualKm: e.target.value} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label>Annual Fuel/Energy<input type="number" value={v.fuel} onChange={(e) => setVehicles((p) => p.map((x) => (x.id === v.id ? {...x, fuel: e.target.value} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label>Annual Maintenance<input type="number" value={v.maint} onChange={(e) => setVehicles((p) => p.map((x) => (x.id === v.id ? {...x, maint: e.target.value} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label>Insurance<input type="number" value={v.ins} onChange={(e) => setVehicles((p) => p.map((x) => (x.id === v.id ? {...x, ins: e.target.value} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label className="col-span-2">Tax / Registration / Other<input type="number" value={v.taxOther} onChange={(e) => setVehicles((p) => p.map((x) => (x.id === v.id ? {...x, taxOther: e.target.value} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between font-mono font-bold">
                <span>Annual: {v.annualTotal}</span>
                <span className="text-blue-600">Per km: {v.perKm}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #650 Vehicle Ownership Cost Analyser
const VehicleOwnershipCostB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [purchase, setPurchase] = useState('26000');
  const [finInt, setFinInt] = useState('3200');
  const [fuel, setFuel] = useState('1350');
  const [maint, setMaint] = useState('500');
  const [ins, setIns] = useState('720');
  const [reg, setReg] = useState('180');
  const [resale, setResale] = useState('12000');
  const [years, setYears] = useState('5');

  const res = calcVehicleOwnershipCost({
    purchasePrice: purchase,
    financingInterest: finInt,
    annualFuelOrElec: fuel,
    annualMaintenance: maint,
    annualInsurance: ins,
    annualRegistrationAndOther: reg,
    resaleEstimate: resale,
    years: Number(years),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Purchase Price<input type="number" value={purchase} onChange={(e) => setPurchase(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Total Loan Interest<input type="number" value={finInt} onChange={(e) => setFinInt(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Fuel / Electricity<input type="number" value={fuel} onChange={(e) => setFuel(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Maintenance<input type="number" value={maint} onChange={(e) => setMaint(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Insurance<input type="number" value={ins} onChange={(e) => setIns(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Tax / Reg.<input type="number" value={reg} onChange={(e) => setReg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Est. Resale Value<input type="number" value={resale} onChange={(e) => setResale(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Ownership Years<input type="number" min={1} value={years} onChange={(e) => setYears(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Gross Outflow</div><div className="text-lg font-bold">{res.grossOutflow}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Net Ownership Cost</div><div className="text-2xl font-bold text-blue-600">{res.netOwnershipCost}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Annual Average</div><div className="text-lg font-bold">{res.annualAverageCost} / yr</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Monthly Average</div><div className="text-lg font-bold text-emerald-600">{res.monthlyAverageCost} / mo</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

export function renderBatch07AutoPartB(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b7-639': return <VehicleTripMileageLogB7 {...props} />;
    case 'b7-640': return <ParkingFeeCalcB7 {...props} />;
    case 'b7-641': return <TollCostPlannerB7 {...props} />;
    case 'b7-642': return <PublicTransportFareSplitterB7 {...props} />;
    case 'b7-643': return <CommuteCostTrackerB7 {...props} />;
    case 'b7-644': return <VehicleResaleComparisonB7 {...props} />;
    case 'b7-645': return <EvRangeEstimatorB7 {...props} />;
    case 'b7-646': return <EvChargingCostB7 {...props} />;
    case 'b7-647': return <EvChargingTimeB7 {...props} />;
    case 'b7-648': return <VehicleEmissionEstimatorB7 {...props} />;
    case 'b7-649': return <VehicleExpenseComparatorB7 {...props} />;
    case 'b7-650': return <VehicleOwnershipCostB7 {...props} />;
    default: return null;
  }
}
