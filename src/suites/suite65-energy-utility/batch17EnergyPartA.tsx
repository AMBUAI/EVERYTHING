import React, {useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {todayYmd} from '../../utils/batch14Shared';
import {type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice} from '../../utils/batch16Shared';
import {
  calcApplianceEnergy,
  calcSolarBatteryBank,
  calcSolarInverterSizing,
  calcSolarPayback,
  calcSolarStringConfig,
  calcTieredUtilityBill,
  calcTimeOfUseBill,
  estimateSolarPvOutput,
} from './batch17EnergyEngines';

const TieredElectricityBillTool: React.FC = () => {
  const [kwh, setKwh] = useState(420);
  const [fixed, setFixed] = useState(14);
  const [taxPct, setTaxPct] = useState(8);
  const [r1, setR1] = useState(0.12);
  const [r2, setR2] = useState(0.18);
  const [r3, setR3] = useState(0.26);

  const res = useMemo(
    () =>
      calcTieredUtilityBill({
        unitsConsumed: kwh,
        fixedStandingCharge: fixed,
        taxPct,
        slabs: [
          {upToUnits: 150, ratePerUnit: r1, label: 'Tier 1 (0–150 kWh)'},
          {upToUnits: 350, ratePerUnit: r2, label: 'Tier 2 (151–350 kWh)'},
          {upToUnits: null, ratePerUnit: r3, label: 'Tier 3 (350+ kWh)'},
        ],
      }),
    [kwh, fixed, taxPct, r1, r2, r3]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5">
        <label className="space-y-1"><span className="text-slate-500">Total kWh</span><input type="number" value={kwh} onChange={(e) => setKwh(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Fixed Charge</span><input type="number" value={fixed} onChange={(e) => setFixed(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Tax %</span><input type="number" value={taxPct} onChange={(e) => setTaxPct(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Tier 1 Rate</span><input type="number" step="0.01" value={r1} onChange={(e) => setR1(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Tier 2 Rate</span><input type="number" step="0.01" value={r2} onChange={(e) => setR2(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Tier 3 Rate</span><input type="number" step="0.01" value={r3} onChange={(e) => setR3(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      {res.ok && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.energyChargeTotal.toFixed(2)}</div><div className="font-sans text-slate-500">Energy Slabs</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.taxAmount.toFixed(2)}</div><div className="font-sans text-slate-500">Taxes & Levies</div></div>
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{res.totalBill.toFixed(2)}</div><div className="font-sans text-slate-600">Estimated Total Bill</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.effectiveUnitCost.toFixed(4)}</div><div className="font-sans text-slate-500">Effective / kWh</div></div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <MiniBarSvgChart data={res.tierRows.map((t) => ({label: `${t.label} (${t.units})`, value: t.amount}))} />
          </div>
        </div>
      )}
    </div>
  );
};

const TariffComparatorAndTouTool: React.FC<{mode: 'compare' | 'tou'}> = ({mode}) => {
  const [peak, setPeak] = useState(140);
  const [shoulder, setShoulder] = useState(180);
  const [offPeak, setOffPeak] = useState(200);
  const [pRate, setPRate] = useState(0.32);
  const [sRate, setSRate] = useState(0.18);
  const [oRate, setORate] = useState(0.10);
  const [flatRate, setFlatRate] = useState(0.20);
  const [fixedDaily, setFixedDaily] = useState(0.45);
  const [days, setDays] = useState(30);

  const tou = useMemo(() => calcTimeOfUseBill({peakKwh: peak, shoulderKwh: shoulder, offPeakKwh: offPeak, peakRate: pRate, shoulderRate: sRate, offPeakRate: oRate, fixedDailyCharge: fixedDaily, days}), [peak, shoulder, offPeak, pRate, sRate, oRate, fixedDaily, days]);
  const flatBill = Number(((tou.totalKwh * flatRate) + (fixedDaily * days)).toFixed(2));
  const tiered = calcTieredUtilityBill({
    unitsConsumed: tou.totalKwh,
    fixedStandingCharge: fixedDaily * days,
    taxPct: 0,
    slabs: [{upToUnits: 200, ratePerUnit: 0.14, label: 'Band 1'}, {upToUnits: 450, ratePerUnit: 0.21, label: 'Band 2'}, {upToUnits: null, ratePerUnit: 0.29, label: 'Band 3'}],
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Peak kWh</span><input type="number" value={peak} onChange={(e) => setPeak(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Shoulder kWh</span><input type="number" value={shoulder} onChange={(e) => setShoulder(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Off-Peak kWh</span><input type="number" value={offPeak} onChange={(e) => setOffPeak(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Fixed $/day ({days}d)</span><input type="number" step="0.01" value={fixedDaily} onChange={(e) => setFixedDaily(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Peak Rate</span><input type="number" step="0.01" value={pRate} onChange={(e) => setPRate(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Shoulder Rate</span><input type="number" step="0.01" value={sRate} onChange={(e) => setSRate(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Off-Peak Rate</span><input type="number" step="0.01" value={oRate} onChange={(e) => setORate(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        {mode === 'compare' ? (
          <label className="space-y-1"><span className="text-slate-500">Flat Tariff Rate</span><input type="number" step="0.01" value={flatRate} onChange={(e) => setFlatRate(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        ) : (
          <label className="space-y-1"><span className="text-slate-500">Billing Days</span><input type="number" value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{tou.totalBill.toFixed(2)}</div><div className="font-sans text-slate-600">TOU Plan ({tou.avgRatePerKwh.toFixed(3)}/kWh)</div></div>
        {mode === 'compare' && (
          <>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{flatBill.toFixed(2)}</div><div className="font-sans text-slate-500">Flat Plan (@ {flatRate}/kWh)</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{tiered.totalBill.toFixed(2)}</div><div className="font-sans text-slate-500">Sample Tiered Plan</div></div>
          </>
        )}
      </div>
    </div>
  );
};

const ApplianceCalcTool: React.FC = () => {
  const [watts, setWatts] = useState(1400);
  const [hrs, setHrs] = useState(2.5);
  const [rate, setRate] = useState(0.18);
  const res = useMemo(() => calcApplianceEnergy({powerWatts: watts, hoursPerDay: hrs, tariffPerKwh: rate}), [watts, hrs, rate]);
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Appliance Power (Watts)</span><input type="number" value={watts} onChange={(e) => setWatts(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Usage Hours / Day (0–24)</span><input type="number" step="0.25" value={hrs} onChange={(e) => setHrs(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Tariff Rate / kWh</span><input type="number" step="0.01" value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.dailyKwh} kWh</div><div className="font-sans text-slate-500">Daily Energy</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.monthlyKwh} kWh</div><div className="font-sans text-slate-500">Monthly (30d)</div></div>
          <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{res.monthlyCost.toFixed(2)}</div><div className="font-sans text-slate-600">Monthly Cost</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.annualCost.toFixed(2)} ({res.annualKwh} kWh)</div><div className="font-sans text-slate-500">Annual Cost</div></div>
        </div>
      )}
    </div>
  );
};

const SolarToolkit: React.FC<{mode: 'output' | 'string' | 'battery' | 'inverter' | 'payback'}> = ({mode}) => {
  const [sysKw, setSysKw] = useState(6.0);
  const [psh, setPsh] = useState(4.8);
  const [pr, setPr] = useState(0.78);
  const pvOut = useMemo(() => estimateSolarPvOutput({systemKw: sysKw, peakSunHoursPerDay: psh, performanceRatio: pr}), [sysKw, psh, pr]);

  const [voc, setVoc] = useState(49.5);
  const [vmp, setVmp] = useState(41.2);
  const [isc, setIsc] = useState(11.6);
  const [imp, setImp] = useState(10.8);
  const [ser, setSer] = useState(10);
  const [par, setPar] = useState(2);
  const [invVoc, setInvVoc] = useState(600);
  const [mpptMin, setMpptMin] = useState(150);
  const [mpptMax, setMpptMax] = useState(500);
  const [maxI, setMaxI] = useState(26);
  const strRes = useMemo(() => calcSolarStringConfig({panelVoc: voc, panelVmp: vmp, panelIsc: isc, panelImp: imp, seriesCount: ser, parallelStrings: par, inverterMaxVoc: invVoc, inverterMpptMinV: mpptMin, inverterMpptMaxV: mpptMax, inverterMaxInputCurrent: maxI}), [voc, vmp, isc, imp, ser, par, invVoc, mpptMin, mpptMax, maxI]);

  const [dailyLoad, setDailyLoad] = useState(14);
  const [auton, setAuton] = useState(1.5);
  const [dod, setDod] = useState(80);
  const [sysV, setSysV] = useState<12 | 24 | 48>(48);
  const batRes = useMemo(() => calcSolarBatteryBank({dailyLoadKwh: dailyLoad, daysAutonomy: auton, depthOfDischargePct: dod, systemVoltageV: sysV}), [dailyLoad, auton, dod, sysV]);

  const [contW, setContW] = useState(3200);
  const [surgeW, setSurgeW] = useState(2400);
  const invRes = useMemo(() => calcSolarInverterSizing({continuousLoadWatts: contW, surgeLoadWatts: surgeW}), [contW, surgeW]);

  const [capex, setCapex] = useState(9500);
  const [annSave, setAnnSave] = useState(1850);
  const [annMaint, setAnnMaint] = useState(120);
  const payRes = useMemo(() => calcSolarPayback({netSystemCost: capex, annualElectricitySavings: annSave, annualMaintenanceCost: annMaint}), [capex, annSave, annMaint]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Offline planning estimate only — does not poll live solar irradiance APIs and does not replace licensed PV electrical design sign-off." />
      {mode === 'output' && (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-3 gap-3">
            <label className="space-y-1"><span className="text-slate-500">System Size (kWp)</span><input type="number" step="0.1" value={sysKw} onChange={(e) => setSysKw(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Peak Sun Hours/day</span><input type="number" step="0.1" value={psh} onChange={(e) => setPsh(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Performance Ratio</span><input type="number" step="0.01" value={pr} onChange={(e) => setPr(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{pvOut.dailyKwh} kWh</div><div className="font-sans text-slate-500">Est Daily Output</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{pvOut.monthlyKwh} kWh</div><div className="font-sans text-slate-500">Est Monthly (30d)</div></div>
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{pvOut.annualKwh} kWh</div><div className="font-sans text-slate-600">Est Annual Yield</div></div>
          </div>
        </>
      )}
      {mode === 'string' && (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {[['Panel Voc', voc, setVoc], ['Panel Vmp', vmp, setVmp], ['Panel Isc', isc, setIsc], ['Panel Imp', imp, setImp], ['Series Panels', ser, setSer], ['Parallel Strings', par, setPar], ['Inv Max Voc', invVoc, setInvVoc], ['MPPT Min V', mpptMin, setMpptMin], ['MPPT Max V', mpptMax, setMpptMax], ['Inv Max Amps', maxI, setMaxI]].map(([lbl, v, s]) => (
              <label key={String(lbl)} className="space-y-1"><span className="text-slate-500">{String(lbl)}</span><input type="number" step="any" value={Number(v)} onChange={(e) => (s as React.Dispatch<React.SetStateAction<number>>)(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            ))}
          </div>
          <div className={`rounded-xl border p-4 font-mono ${strRes.withinLimits ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-rose-300 bg-rose-50 text-rose-800'}`}>
            <div>Cold Voc: {strRes.stringVocCold} V · String Vmp: {strRes.stringVmp} V · Array Isc: {strRes.arrayIsc} A · Peak Power: {strRes.arrayPeakWatts} W</div>
            {strRes.warnings.map((w) => <div key={w} className="font-sans mt-1 font-semibold">• {w}</div>)}
          </div>
        </>
      )}
      {mode === 'battery' && (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="space-y-1"><span className="text-slate-500">Daily Load (kWh)</span><input type="number" value={dailyLoad} onChange={(e) => setDailyLoad(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Days Autonomy</span><input type="number" step="0.5" value={auton} onChange={(e) => setAuton(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Max DoD (%)</span><input type="number" value={dod} onChange={(e) => setDod(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Bank Voltage</span><select value={sysV} onChange={(e) => setSysV(Number(e.target.value) as 12 | 24 | 48)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value={12}>12 V</option><option value={24}>24 V</option><option value={48}>48 V</option></select></label>
          </div>
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{batRes.usableKwhRequired} kWh</div><div className="font-sans text-slate-500">Usable Storage</div></div>
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{batRes.grossKwhRequired} kWh</div><div className="font-sans text-slate-600">Gross Bank Capacity</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{batRes.bankAmpHours} Ah</div><div className="font-sans text-slate-500">@ {sysV} V Nominal</div></div>
          </div>
        </>
      )}
      {mode === 'inverter' && (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3">
            <label className="space-y-1"><span className="text-slate-500">Continuous AC Loads (W)</span><input type="number" value={contW} onChange={(e) => setContW(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Additional Motor Surge (W)</span><input type="number" value={surgeW} onChange={(e) => setSurgeW(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{invRes.recommendedContinuousWatts} W</div><div className="font-sans text-slate-600">Recommended Rating (+25%)</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{invRes.recommendedKva} kVA</div><div className="font-sans text-slate-500">Apparent (0.85 PF)</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{invRes.requiredSurgeWatts} W</div><div className="font-sans text-slate-500">Peak Surge Cap</div></div>
          </div>
        </>
      )}
      {mode === 'payback' && (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-3 gap-3">
            <label className="space-y-1"><span className="text-slate-500">Net Installed Cost</span><input type="number" value={capex} onChange={(e) => setCapex(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Annual Savings</span><input type="number" value={annSave} onChange={(e) => setAnnSave(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Annual O&M Cost</span><input type="number" value={annMaint} onChange={(e) => setAnnMaint(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{payRes.simplePaybackYears ?? 'N/A'} yrs</div><div className="font-sans text-slate-600">Illustrative Payback</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{payRes.fiveYearNet.toFixed(0)}</div><div className="font-sans text-slate-500">5-Year Net Cumulative</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{payRes.tenYearNet.toFixed(0)}</div><div className="font-sans text-slate-500">10-Year Net Cumulative</div></div>
          </div>
        </>
      )}
    </div>
  );
};

export function renderBatch17EnergyPartA(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!['b17-1626', 'b17-1627', 'b17-1628', 'b17-1629', 'b17-1630', 'b17-1631', 'b17-1632', 'b17-1633', 'b17-1634', 'b17-1635', 'b17-1636', 'b17-1637'].includes(k)) return null;
  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b17-1626' && (
        <GenericCrudRegister store="environment" kind="b17_eng_elec_meter" title="Electricity Meter Reading Register" filenamePrefix="electricity-meters" fields={[
          {key: 'meterId', label: 'Meter Serial / Name', required: true},
          {key: 'readingDate', label: 'Reading Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'prevKwh', label: 'Previous Reading (kWh)', type: 'number', defaultValue: 10200},
          {key: 'currKwh', label: 'Current Reading (kWh)', type: 'number', required: true, defaultValue: 10540},
        ]} extraBadges={(it) => <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-mono">{Math.max(0, Number(it.currKwh || 0) - Number(it.prevKwh || 0))} kWh</span>} />
      )}
      {k === 'b17-1627' && <TieredElectricityBillTool />}
      {k === 'b17-1628' && <TariffComparatorAndTouTool mode="compare" />}
      {k === 'b17-1629' && <TariffComparatorAndTouTool mode="tou" />}
      {k === 'b17-1630' && <ApplianceCalcTool />}
      {k === 'b17-1631' && (
        <GenericCrudRegister store="environment" kind="b17_eng_appliance" title="Appliance Energy Usage Register" filenamePrefix="appliance-energy" fields={[
          {key: 'appliance', label: 'Appliance Name', required: true},
          {key: 'roomCategory', label: 'Room / Category', required: true, placeholder: 'Kitchen / HVAC'},
          {key: 'watts', label: 'Rated Watts (W)', type: 'number', required: true, defaultValue: 800},
          {key: 'hoursPerDay', label: 'Avg Hours / Day', type: 'number', required: true, defaultValue: 4},
        ]} extraBadges={(it) => <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 font-mono">{((Number(it.watts || 0) * Number(it.hoursPerDay || 0) * 30) / 1000).toFixed(1)} kWh/mo</span>} />
      )}
      {k === 'b17-1632' && <SolarToolkit mode="output" />}
      {k === 'b17-1633' && <SolarToolkit mode="string" />}
      {k === 'b17-1634' && <SolarToolkit mode="battery" />}
      {k === 'b17-1635' && <SolarToolkit mode="inverter" />}
      {k === 'b17-1636' && <SolarToolkit mode="payback" />}
      {k === 'b17-1637' && (
        <GenericCrudRegister store="environment" kind="b17_eng_benchmark" title="Energy Consumption Benchmarking Tool" filenamePrefix="energy-benchmarks" fields={[
          {key: 'buildingName', label: 'Building / Site', required: true},
          {key: 'periodLabel', label: 'Period', required: true, defaultValue: '2026 Annual'},
          {key: 'areaSqM', label: 'Floor Area (sq m)', type: 'number', required: true, defaultValue: 250},
          {key: 'totalKwh', label: 'Total Energy (kWh)', type: 'number', required: true, defaultValue: 28500},
        ]} extraBadges={(it) => {
          const area = Number(it.areaSqM || 0);
          const eui = area > 0 ? (Number(it.totalKwh || 0) / area).toFixed(1) : '0';
          return <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-mono">{eui} kWh/m²</span>;
        }} />
      )}
    </ToolShell>
  );
}
