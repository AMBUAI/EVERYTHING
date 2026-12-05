import React, {useEffect, useState} from 'react';
import Decimal from 'decimal.js';
import {Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {type ToolComponentProps} from '../../utils/toolHelpers';
import {HomeNotice, newHomeUid} from './batch07HomePartA';
import {
  PROPERTY_AREA_UNITS,
  calcApplianceConsumption,
  calcApplianceRunningCost,
  calcElectricityBill,
  calcHomeMaintenanceTotal,
  calcMovingVolume,
  calcRentDeposit,
  calcSolarOutput,
  calcSolarRequirement,
  calcStaircaseDimensions,
  compareRentalProperties,
  convertPropertyArea,
  type ElectricitySlab,
} from './homeEngines';

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

// #614 Staircase Dimension Calculator
const StaircaseDimensionCalcB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [totalH, setTotalH] = useState('280');
  const [mode, setMode] = useState<'byRisers' | 'byTargetRiser'>('byTargetRiser');
  const [riserParam, setRiserParam] = useState('17.5');
  const [treadCm, setTreadCm] = useState('26');

  const res = calcStaircaseDimensions({
    totalHeightCm: Number(totalH),
    mode,
    riserCountOrTargetCm: Number(riserParam),
    treadDepthCm: Number(treadCm),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <HomeNotice text="Estimates must be verified against local building codes (guardrails, headroom, min tread, max riser) before construction." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Total Floor-to-Floor Height (cm)<input type="number" step="0.5" value={totalH} onChange={(e) => setTotalH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Calculation Mode<select value={mode} onChange={(e) => { const m = e.target.value as 'byRisers' | 'byTargetRiser'; setMode(m); setRiserParam(m === 'byRisers' ? '16' : '17.5'); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="byTargetRiser">Target Riser Height (cm)</option><option value="byRisers">Fixed Riser Count</option></select></label>
          <label>{mode === 'byRisers' ? 'Number of Risers' : 'Target Riser Height (cm)'}<input type="number" step="0.5" value={riserParam} onChange={(e) => setRiserParam(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Tread Depth / Going (cm)<input type="number" step="0.5" value={treadCm} onChange={(e) => setTreadCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Risers / Treads</div><div className="text-xl font-bold">{res.riserCount} / {res.treadCount}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Actual Riser Height</div><div className="text-xl font-bold text-blue-600">{res.riserHeightCm} cm</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Horizontal Run</div><div className="text-xl font-bold">{res.totalRunCm} cm</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Slope / Stringer</div><div className="text-lg font-bold">{res.slopeDeg}° · {res.stringerCm} cm</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">2R + T Blondel Check</div><div className="text-lg font-bold">{res.comfortRuleSumCm} cm</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #615 Solar Panel Output Estimator
const SolarPanelOutputB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [watts, setWatts] = useState('410');
  const [count, setCount] = useState('10');
  const [sunHours, setSunHours] = useState('4.8');
  const [eff, setEff] = useState('80');
  const res = calcSolarOutput({panelWatts: Number(watts), panelCount: Number(count), peakSunHours: Number(sunHours), efficiencyPct: Number(eff)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <HomeNotice text="Estimates depend on your entered peak sun hours and system efficiency factor; real yield varies with season, roof tilt, shading, and inverter losses." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Panel Capacity (Wp)<input type="number" value={watts} onChange={(e) => setWatts(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Number of Panels<input type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Peak Sun Hours / Day<input type="number" step="0.1" value={sunHours} onChange={(e) => setSunHours(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>System Derate / Efficiency (%)<input type="number" min={1} max={100} value={eff} onChange={(e) => setEff(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Installed Array</div><div className="text-xl font-bold">{res.systemKw} kWp</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Est. Daily Output</div><div className="text-2xl font-bold text-blue-600">{res.dailyKwh} kWh</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Est. 30-Day Output</div><div className="text-xl font-bold">{res.monthlyKwh} kWh</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Est. 365-Day Output</div><div className="text-xl font-bold">{res.yearlyKwh} kWh</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #616 Solar Panel Requirement Calculator
const SolarPanelRequirementB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [demand, setDemand] = useState('16');
  const [sunHours, setSunHours] = useState('4.5');
  const [eff, setEff] = useState('80');
  const [panelW, setPanelW] = useState('400');
  const res = calcSolarRequirement({dailyDemandKwh: Number(demand), peakSunHours: Number(sunHours), efficiencyPct: Number(eff), panelRatingWatts: Number(panelW)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Daily Electricity Need (kWh)<input type="number" step="0.5" value={demand} onChange={(e) => setDemand(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Peak Sun Hours / Day<input type="number" step="0.1" value={sunHours} onChange={(e) => setSunHours(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>System Efficiency (%)<input type="number" min={1} max={100} value={eff} onChange={(e) => setEff(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Panel Rating (Watts)<input type="number" step="10" value={panelW} onChange={(e) => setPanelW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Required System Size</div><div className="text-xl font-bold">{res.requiredSystemKw} kWp</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Panels Needed (Rounded Up)</div><div className="text-2xl font-bold text-blue-600">{res.panelsNeeded} panels</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Installed Array Size</div><div className="text-xl font-bold">{res.actualInstalledKw} kWp</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #617 Electricity Bill Estimator
const ElectricityBillEstimatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [units, setUnits] = useState('420');
  const [fixed, setFixed] = useState('12.00');
  const [slabs, setSlabs] = useState<ElectricitySlab[]>([
    {label: 'Tier 1 (0–100 kWh)', unitsInSlab: 100, ratePerUnit: '0.12'},
    {label: 'Tier 2 (101–300 kWh)', unitsInSlab: 200, ratePerUnit: '0.18'},
    {label: 'Tier 3 (Remaining kWh)', unitsInSlab: null, ratePerUnit: '0.24'},
  ]);
  const [extras, setExtras] = useState([{label: 'Metering / Grid Surcharge', amount: '6.50'}]);

  const res = calcElectricityBill({
    unitsKwh: Number(units),
    slabs,
    fixedCharge: fixed,
    extraCharges: extras,
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <HomeNotice text="Tariffs vary by utility and region. Edit the slab widths, rates, fixed fee, and surcharges below to match your utility bill." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Units Consumed (kWh)<input type="number" min={0} step="1" value={units} onChange={(e) => setUnits(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Fixed Monthly Charge<input type="number" step="0.01" value={fixed} onChange={(e) => setFixed(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex justify-between items-center pt-1">
            <strong>Tariff Slabs (Width = blank for unlimited remaining units)</strong>
            <button type="button" onClick={() => setSlabs((p) => [...p, {label: `Tier ${p.length + 1}`, unitsInSlab: 100, ratePerUnit: '0.20'}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Slab</button>
          </div>
          {slabs.map((s, idx) => (
            <div key={idx} className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-center">
              <input value={s.label} onChange={(e) => setSlabs((p) => p.map((r, i) => (i === idx ? {...r, label: e.target.value} : r)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" placeholder="Unlimited" value={s.unitsInSlab ?? ''} onChange={(e) => setSlabs((p) => p.map((r, i) => (i === idx ? {...r, unitsInSlab: e.target.value === '' ? null : Number(e.target.value)} : r)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" step="0.001" value={s.ratePerUnit} onChange={(e) => setSlabs((p) => p.map((r, i) => (i === idx ? {...r, ratePerUnit: e.target.value} : r)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={() => slabs.length > 1 && setSlabs((p) => p.filter((_, i) => i !== idx))} className="h-8 px-2 rounded border border-rose-200 text-rose-600 flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
          <div className="flex justify-between items-center pt-1">
            <strong>Taxes / Extra Charges</strong>
            <button type="button" onClick={() => setExtras((p) => [...p, {label: 'Tax / Fee', amount: '0'}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Charge</button>
          </div>
          {extras.map((ex, idx) => (
            <div key={idx} className="grid grid-cols-3 gap-2 items-center">
              <input value={ex.label} onChange={(e) => setExtras((p) => p.map((r, i) => (i === idx ? {...r, label: e.target.value} : r)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" step="0.01" value={ex.amount} onChange={(e) => setExtras((p) => p.map((r, i) => (i === idx ? {...r, amount: e.target.value} : r)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={() => setExtras((p) => p.filter((_, i) => i !== idx))} className="h-8 px-2 rounded border border-rose-200 text-rose-600 flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono">
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {res.slabBreakdown.map((b, i) => (
                <div key={i} className="py-1.5 flex justify-between"><span>{b.label} ({b.units} kWh × {b.rate})</span><strong>{b.amount}</strong></div>
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Energy Charge</div><div className="font-bold">{res.energyCharge}</div></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Fixed Charge</div><div className="font-bold">{res.fixedCharge}</div></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Extra Charges</div><div className="font-bold">{res.extraChargeTotal}</div></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Estimated Bill Total</div><div className="text-xl font-bold text-blue-600">{res.grandTotal}</div></div>
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #618 Electricity Consumption Analyser
const ElectricityConsumptionB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [appliances, setAppliances] = useState([
    {id: 'a1', name: 'Refrigerator (avg cycle)', watts: 150, hoursPerDay: 12, qty: 1},
    {id: 'a2', name: 'Split AC Unit', watts: 1400, hoursPerDay: 6, qty: 1},
    {id: 'a3', name: 'LED Lighting', watts: 10, hoursPerDay: 5, qty: 8},
    {id: 'a4', name: 'Router + Workstation', watts: 120, hoursPerDay: 8, qty: 1},
  ]);

  const res = calcApplianceConsumption(appliances);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Household Appliances</h3>
            <button type="button" onClick={() => setAppliances((p) => [...p, {id: newHomeUid('app'), name: 'Custom Appliance', watts: 500, hoursPerDay: 2, qty: 1}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium">+ Add Appliance</button>
          </div>
          {res.rows.map((a) => (
            <div key={a.id} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
              <input value={a.name} onChange={(e) => setAppliances((p) => p.map((x) => (x.id === a.id ? {...x, name: e.target.value} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <label>Watts<input type="number" min={0} value={a.watts} onChange={(e) => setAppliances((p) => p.map((x) => (x.id === a.id ? {...x, watts: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Hrs/Day<input type="number" step="0.5" min={0} max={24} value={a.hoursPerDay} onChange={(e) => setAppliances((p) => p.map((x) => (x.id === a.id ? {...x, hoursPerDay: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Qty<input type="number" min={1} value={a.qty} onChange={(e) => setAppliances((p) => p.map((x) => (x.id === a.id ? {...x, qty: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <div className="font-mono text-[11px]">{a.dailyKwh} kWh/d ({a.sharePct}%)</div>
              <button type="button" onClick={() => appliances.length > 1 && setAppliances((p) => p.filter((x) => x.id !== a.id))} className="h-8 px-2 rounded border border-rose-200 text-rose-600 flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3 font-mono">
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Daily Usage</div><div className="text-2xl font-bold text-blue-600">{res.totalDailyKwh} kWh / day</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Est. 30-Day Usage</div><div className="text-2xl font-bold">{res.totalMonthlyKwh} kWh / mo</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

// #619 Appliance Running Cost Calculator
const ApplianceRunningCostB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [watts, setWatts] = useState('1500');
  const [hours, setHours] = useState('3');
  const [days, setDays] = useState('30');
  const [tariff, setTariff] = useState('0.18');
  const res = calcApplianceRunningCost({powerWatts: Number(watts), hoursPerDay: Number(hours), daysUsed: Number(days), tariffPerKwh: tariff});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>Appliance Power (Watts)<input type="number" value={watts} onChange={(e) => setWatts(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Usage Hours / Day<input type="number" step="0.25" min={0} max={24} value={hours} onChange={(e) => setHours(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Period (Days)<input type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Tariff Rate / kWh<input type="number" step="0.01" value={tariff} onChange={(e) => setTariff(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex flex-wrap gap-2">
            {[['Space Heater (1500W)', '1500'], ['Washing Machine (500W)', '500'], ['Gaming PC (450W)', '450'], ['Ceiling Fan (65W)', '65']].map(([lbl, w]) => (
              <button key={lbl} type="button" onClick={() => setWatts(w)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">{lbl}</button>
            ))}
          </div>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Daily Energy</div><div className="text-lg font-bold">{res.kwhPerDay} kWh</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Period Energy</div><div className="text-lg font-bold">{res.totalKwh} kWh</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Daily Cost</div><div className="text-xl font-bold">{res.dailyCost}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Cost ({days}d)</div><div className="text-2xl font-bold text-blue-600">{res.totalCost}</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #620 Home Maintenance Cost Estimator
const HomeMaintenanceCostB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type SavedMaint = {id: string; kind: 'b7_home_maint'; projectName: string; contingencyPct: string; total: string; tasksCount: number};
  const [projectName, setProjectName] = useState('Bathroom Refresh');
  const [contingencyPct, setContingencyPct] = useState('10');
  const [tasks, setTasks] = useState([
    {category: 'Plumbing', labour: '320', material: '180'},
    {category: 'Painting', labour: '240', material: '110'},
    {category: 'Electrical', labour: '190', material: '85'},
  ]);
  const [saved, setSaved] = useState<SavedMaint[]>([]);

  useEffect(() => {
    dbGetAll<SavedMaint>('toolState').then((all) => setSaved(all.filter((x) => x.kind === 'b7_home_maint')));
  }, []);

  const res = calcHomeMaintenanceTotal(tasks, contingencyPct);

  const saveProject = async () => {
    const rec: SavedMaint = {id: newHomeUid('hmaint'), kind: 'b7_home_maint', projectName, contingencyPct, total: res.grandTotal, tasksCount: tasks.length};
    await dbPut('toolState', rec);
    setSaved((p) => [rec, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <label>Project Name<input value={projectName} onChange={(e) => setProjectName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Contingency Reserve (%)<input type="number" min={0} step="1" value={contingencyPct} onChange={(e) => setContingencyPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button type="button" onClick={() => setTasks((p) => [...p, {category: 'Carpentry', labour: '100', material: '50'}])} className="h-9 rounded border border-slate-300 dark:border-slate-700 font-medium">+ Add Repair Task</button>
          </div>
          {tasks.map((t, idx) => (
            <div key={idx} className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
              <label>Category<input value={t.category} onChange={(e) => setTasks((p) => p.map((x, i) => (i === idx ? {...x, category: e.target.value} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>Labour Cost<input type="number" value={t.labour} onChange={(e) => setTasks((p) => p.map((x, i) => (i === idx ? {...x, labour: e.target.value} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Material Cost<input type="number" value={t.material} onChange={(e) => setTasks((p) => p.map((x, i) => (i === idx ? {...x, material: e.target.value} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <button type="button" onClick={() => tasks.length > 1 && setTasks((p) => p.filter((_, i) => i !== idx))} className="h-8 px-2 rounded border border-rose-200 text-rose-600 flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Labour</div><div className="font-bold">{res.labourSubtotal}</div></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Materials</div><div className="font-bold">{res.materialSubtotal}</div></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Contingency</div><div className="font-bold">{res.contingencyAmount}</div></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Grand Total</div><div className="text-xl font-bold text-blue-600">{res.grandTotal}</div></div>
          </div>
          <button type="button" onClick={saveProject} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-sans font-semibold">Save Project Estimate</button>
          {saved.length > 0 && (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 pt-2">
              {saved.map((s) => (
                <div key={s.id} className="py-1.5 flex justify-between"><span>{s.projectName} ({s.tasksCount} tasks, {s.contingencyPct}% cont.) — <strong>{s.total}</strong></span><button type="button" onClick={async () => { await dbDelete('toolState', s.id); setSaved((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600">Del</button></div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #621 Rental Cost Comparator
const RentalCostComparatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [propsList, setPropsList] = useState([
    {id: 'r1', label: 'Apartment A (City Center)', monthlyRent: '1650', deposit: '3300', maintenance: '90', utilities: '140'},
    {id: 'r2', label: 'Apartment B (Suburb)', monthlyRent: '1350', deposit: '2700', maintenance: '60', utilities: '180'},
  ]);

  const results = compareRentalProperties(propsList);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex justify-end">
          <button type="button" onClick={() => setPropsList((p) => [...p, {id: newHomeUid('rent'), label: `Property ${p.length + 1}`, monthlyRent: '1500', deposit: '3000', maintenance: '75', utilities: '150'}])} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">+ Add Property</button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {results.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex gap-2">
                <input value={r.label} onChange={(e) => setPropsList((p) => p.map((x) => (x.id === r.id ? {...x, label: e.target.value} : x)))} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" />
                {propsList.length > 1 && <button type="button" onClick={() => setPropsList((p) => p.filter((x) => x.id !== r.id))} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label>Monthly Rent<input type="number" value={r.monthlyRent} onChange={(e) => setPropsList((p) => p.map((x) => (x.id === r.id ? {...x, monthlyRent: e.target.value} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label>Security Deposit<input type="number" value={r.deposit} onChange={(e) => setPropsList((p) => p.map((x) => (x.id === r.id ? {...x, deposit: e.target.value} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label>Monthly Maintenance<input type="number" value={r.maintenance} onChange={(e) => setPropsList((p) => p.map((x) => (x.id === r.id ? {...x, maintenance: e.target.value} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label>Monthly Utilities<input type="number" value={r.utilities} onChange={(e) => setPropsList((p) => p.map((x) => (x.id === r.id ? {...x, utilities: e.target.value} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2 font-mono">
                <div>Monthly All-In: <strong>{r.monthlyRecurring}</strong></div>
                <div>Initial Move-In: <strong>{r.initialPayment}</strong></div>
                <div>12-Mo Recurring: <strong>{r.yearlyRecurringCost}</strong></div>
                <div className="text-blue-600 font-bold">Year 1 Cash Out: {r.firstYearCashOut}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #622 Rent Deposit Calculator
const RentDepositCalcB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rent, setRent] = useState('1800');
  const [mode, setMode] = useState<'months' | 'fixed'>('months');
  const [depVal, setDepVal] = useState('2');
  const [advMonths, setAdvMonths] = useState('1');
  const [brok, setBrok] = useState('900');
  const [other, setOther] = useState('150');

  const res = calcRentDeposit({monthlyRent: rent, depositMode: mode, depositValue: depVal, advanceRentMonths: Number(advMonths), brokerage: brok, otherCharges: other});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Monthly Rent<input type="number" value={rent} onChange={(e) => setRent(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Deposit Type<select value={mode} onChange={(e) => { const m = e.target.value as 'months' | 'fixed'; setMode(m); setDepVal(m === 'months' ? '2' : '3600'); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="months">Months of Rent</option><option value="fixed">Fixed Deposit Amount</option></select></label>
          <label>{mode === 'months' ? 'Deposit (Months)' : 'Deposit Amount'}<input type="number" step="0.5" value={depVal} onChange={(e) => setDepVal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Advance Rent (Months)<input type="number" min={0} step="1" value={advMonths} onChange={(e) => setAdvMonths(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Brokerage / Agency Fee<input type="number" value={brok} onChange={(e) => setBrok(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Agreement / Move-In Charges<input type="number" value={other} onChange={(e) => setOther(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Security Deposit</div><div className="text-lg font-bold">{res.depositAmount}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Advance Rent</div><div className="text-lg font-bold">{res.advanceRentAmount}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Upfront Cash</div><div className="text-2xl font-bold text-blue-600">{res.totalUpfront}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Refundable Share</div><div className="text-lg font-bold text-emerald-600">{res.refundableAmount}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Non-Refundable Fees</div><div className="text-lg font-bold text-rose-600">{res.nonRefundableAmount}</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

// #623 Property Area Converter
const PropertyAreaConverterB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [val, setVal] = useState('1200');
  const [unitId, setUnitId] = useState('ft2');
  const res = convertPropertyArea(Number(val), unitId);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <HomeNotice text="Regional units like Bigha and Marla vary historically by state/district. Each unit below states the exact square-metre basis applied." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Property Area Value<input type="number" step="0.01" value={val} onChange={(e) => setVal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>From Unit<select value={unitId} onChange={(e) => setUnitId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{PROPERTY_AREA_UNITS.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}</select></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {res.conversions.map((c) => (
              <div key={c.id} className="p-3 rounded bg-slate-50 dark:bg-slate-950">
                <div className="font-semibold">{c.label}</div>
                <div className="text-lg font-mono font-bold text-blue-600">{c.value}</div>
                <div className="text-[11px] text-slate-500">{c.basisNote}</div>
              </div>
            ))}
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #624 Home Moving Volume Estimator
const HomeMovingVolumeB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState([
    {id: 'm1', name: 'Medium Moving Box (50×40×40 cm)', qty: 18, lCm: 50, wCm: 40, hCm: 40},
    {id: 'm2', name: '3-Seater Sofa (210×90×85 cm)', qty: 1, lCm: 210, wCm: 90, hCm: 85},
    {id: 'm3', name: 'Queen Mattress + Frame', qty: 1, lCm: 205, wCm: 155, hCm: 45},
    {id: 'm4', name: 'Dining Table + Chairs', qty: 1, lCm: 160, wCm: 95, hCm: 76},
  ]);

  const res = calcMovingVolume(items);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <HomeNotice text="Estimates packing/load volume mathematically; non-stackable fragile shapes require ~15–20% truck void allowance." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Moving Boxes &amp; Furniture Items</h3>
            <button type="button" onClick={() => setItems((p) => [...p, {id: newHomeUid('mov'), name: 'Wardrobe / Box', qty: 2, lCm: 60, wCm: 50, hCm: 100}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium">+ Add Item</button>
          </div>
          {res.rows.map((it) => (
            <div key={it.id} className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-end">
              <input value={it.name} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, name: e.target.value} : x)))} className="col-span-2 sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <label>Qty<input type="number" min={0} value={it.qty} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, qty: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>L (cm)<input type="number" value={it.lCm} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, lCm: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>W (cm)<input type="number" value={it.wCm} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, wCm: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>H (cm)<input type="number" value={it.hCm} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, hCm: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <div className="flex items-center justify-between gap-1 font-mono"><span>{it.rowM3} m³</span><button type="button" onClick={() => items.length > 1 && setItems((p) => p.filter((x) => x.id !== it.id))} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></div>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3 font-mono">
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Cargo Volume</div><div className="text-2xl font-bold text-blue-600">{res.totalM3} m³</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Cubic Feet</div><div className="text-2xl font-bold">{res.totalFt3} ft³</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

// #625 Home Project Budget Planner (with Expense Logbook Sync into 'finance' store)
const HomeProjectBudgetB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type BudgetItem = {id: string; kind: 'b7_home_budget'; project: string; category: 'Materials' | 'Labour' | 'Equipment' | 'Transport'; label: string; estimated: string; actual: string};
  const [items, setItems] = useState<BudgetItem[]>([]);
  const [project, setProject] = useState('Kitchen Upgrade');
  const [category, setCategory] = useState<BudgetItem['category']>('Materials');
  const [label, setLabel] = useState('Wall Tiles & Adhesive');
  const [estimated, setEstimated] = useState('650');
  const [actual, setActual] = useState('615');
  const [syncMsg, setSyncMsg] = useState('');

  useEffect(() => {
    dbGetAll<BudgetItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b7_home_budget')));
  }, []);

  const add = async () => {
    if (!label.trim()) return;
    const item: BudgetItem = {id: newHomeUid('hbud'), kind: 'b7_home_budget', project: project.trim() || 'Home Project', category, label: label.trim(), estimated: estimated || '0', actual: actual || '0'};
    await dbPut('toolState', item);
    setItems((p) => [item, ...p]);
  };

  const syncToFinance = async (it: BudgetItem) => {
    const amt = Number(it.actual) || 0;
    if (amt <= 0) return;
    await dbPut('finance', {
      id: newHomeUid('fin'),
      kind: 'expense',
      label: `[Home: ${it.project}] ${it.label} (${it.category})`,
      amount: amt,
      date: todayYmd(),
    });
    setSyncMsg(`Synced "${it.label}" (${amt.toFixed(2)}) into Finance Expense Logbook (Suite 11).`);
  };

  const totals = items.reduce(
    (acc, it) => ({
      est: acc.est.plus(new Decimal(it.estimated || '0')),
      act: acc.act.plus(new Decimal(it.actual || '0')),
    }),
    {est: new Decimal(0), act: new Decimal(0)},
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
          <label>Project<input value={project} onChange={(e) => setProject(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Category<select value={category} onChange={(e) => setCategory(e.target.value as BudgetItem['category'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Materials</option><option>Labour</option><option>Equipment</option><option>Transport</option></select></label>
          <label>Line Item<input value={label} onChange={(e) => setLabel(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Estimated<input type="number" step="0.01" value={estimated} onChange={(e) => setEstimated(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Actual<input type="number" step="0.01" value={actual} onChange={(e) => setActual(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="col-span-2 sm:col-span-5 flex flex-wrap gap-3 items-center">
            <button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Add Budget Line</button>
            {syncMsg && <span className="text-emerald-600 font-medium">{syncMsg}</span>}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Estimated</div><div className="text-xl font-bold">{totals.est.toFixed(2)}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Actual Spend</div><div className="text-xl font-bold text-blue-600">{totals.act.toFixed(2)}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Remaining Budget</div><div className={`text-xl font-bold ${totals.est.minus(totals.act).isNegative() ? 'text-rose-600' : 'text-emerald-600'}`}>{totals.est.minus(totals.act).toFixed(2)}</div></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {items.length === 0 ? <div className="text-slate-500">No project line items saved yet.</div> : items.map((it) => (
            <div key={it.id} className="py-2 flex flex-wrap justify-between items-center gap-2">
              <div><strong>{it.project}</strong> · [{it.category}] {it.label} — <span className="font-mono">Est: {it.estimated} · Act: {it.actual}</span></div>
              <div className="flex gap-2">
                <button type="button" onClick={() => syncToFinance(it)} className="px-2.5 py-1 rounded border border-blue-300 text-blue-600">Push Actual to Finance Log</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch07HomePartB(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b7-614': return <StaircaseDimensionCalcB7 {...props} />;
    case 'b7-615': return <SolarPanelOutputB7 {...props} />;
    case 'b7-616': return <SolarPanelRequirementB7 {...props} />;
    case 'b7-617': return <ElectricityBillEstimatorB7 {...props} />;
    case 'b7-618': return <ElectricityConsumptionB7 {...props} />;
    case 'b7-619': return <ApplianceRunningCostB7 {...props} />;
    case 'b7-620': return <HomeMaintenanceCostB7 {...props} />;
    case 'b7-621': return <RentalCostComparatorB7 {...props} />;
    case 'b7-622': return <RentDepositCalcB7 {...props} />;
    case 'b7-623': return <PropertyAreaConverterB7 {...props} />;
    case 'b7-624': return <HomeMovingVolumeB7 {...props} />;
    case 'b7-625': return <HomeProjectBudgetB7 {...props} />;
    default: return null;
  }
}
