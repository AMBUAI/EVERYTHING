import React, {useMemo, useState} from 'react';
import {Bell} from 'lucide-react';
import {createSharedReminderB14, todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, SuiteNotice} from '../../utils/batch16Shared';
import {useApp} from '../../storage/settingsContext';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcFcr,
  calcFeedRequirement,
  calcFishGrowthRate,
  calcFishPopulationBalance,
  calcFishStocking,
  calcHarvestEstimate,
} from './batch23FishEngines';

export function renderBatch23FishPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b23-2251') return <FishFarmSiteRegister />;
  if (k === 'b23-2252') return <AquaculturePondRegister />;
  if (k === 'b23-2253') return <FishSpeciesCatalogueManager />;
  if (k === 'b23-2254') return <FishStockingCalculator />;
  if (k === 'b23-2255') return <FishStockPopulationRegister />;
  if (k === 'b23-2256') return <FishGrowthMeasurementLog />;
  if (k === 'b23-2257') return <FishGrowthRateCalculator />;
  if (k === 'b23-2258') return <AquacultureFeedRequirementCalculator />;
  if (k === 'b23-2259') return <FishFeedInventoryManager />;
  if (k === 'b23-2260') return <FishFeedingSchedulePlanner />;
  if (k === 'b23-2261') return <AquacultureFcrCalculator />;
  if (k === 'b23-2262') return <FishHarvestQuantityCalculator />;
  return null;
}

function FishFarmSiteRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_site"
      title="Fish Farm Site Register"
      filenamePrefix="fish-farm-sites"
      notice="Maintain farm site codes, water source type, manager details, total surface/pond area, and operating status locally."
      noticeTone="blue"
      fields={[
        {key: 'siteCode', label: 'Site Code', required: true, placeholder: 'FARM-DELTA-01'},
        {key: 'siteName', label: 'Farm Name', required: true, placeholder: 'East Estuary Tilapia Farm'},
        {key: 'location', label: 'Location / District', required: true, placeholder: 'Coastal Block B'},
        {key: 'waterSource', label: 'Water Source', type: 'select', options: ['Freshwater River', 'Borehole / Well', 'Brackish Canal', 'Marine Cage / Bay', 'RAS Recirculating']},
        {key: 'totalAreaHa', label: 'Area (Hectares)', type: 'number', defaultValue: 4.5},
        {key: 'manager', label: 'Site Manager', placeholder: 'R. Das'},
        {key: 'notes', label: 'Site Notes', type: 'textarea', hideInTable: true},
      ]}
      validateBeforeSave={(draft, existing) => {
        const c = String(draft.siteCode || '').trim().toUpperCase();
        if (existing.some((x) => String(x.siteCode || '').trim().toUpperCase() === c)) {
          return `Site Code "${c}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Farm Sites', value: items.length},
        {label: 'Total Area (ha)', value: items.reduce((s, i) => s + Number(i.totalAreaHa || 0), 0).toFixed(1)},
      ]}
    />
  );
}

function AquaculturePondRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_pond"
      title="Aquaculture Pond Register"
      filenamePrefix="aquaculture-ponds"
      notice="Track pond/tank dimensions, auto-computed surface area and nominal volume, water exchange source, and structural condition."
      noticeTone="blue"
      fields={[
        {key: 'pondCode', label: 'Pond / Tank ID', required: true, placeholder: 'POND-A1'},
        {key: 'siteName', label: 'Farm Site', required: true, placeholder: 'East Estuary Farm'},
        {key: 'lengthM', label: 'Length (m)', type: 'number', required: true, defaultValue: 50},
        {key: 'widthM', label: 'Width (m)', type: 'number', required: true, defaultValue: 20},
        {key: 'depthM', label: 'Avg Depth (m)', type: 'number', required: true, defaultValue: 1.5},
        {key: 'condition', label: 'Condition', type: 'select', options: ['Active / Stocked', 'Prepared & Limed', 'Drying / Fallow', 'Needs Bund Repair']},
      ]}
      extraBadges={(item) => {
        const area = Number(item.lengthM || 0) * Number(item.widthM || 0);
        const vol = area * Number(item.depthM || 0);
        return (
          <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300 font-mono font-semibold">
            {area.toFixed(0)} m² · {vol.toFixed(0)} m³
          </span>
        );
      }}
      summaryMetrics={(items) => [
        {label: 'Registered Ponds', value: items.length},
        {
          label: 'Total Nominal Volume (m³)',
          value: items.reduce((s, i) => s + Number(i.lengthM || 0) * Number(i.widthM || 0) * Number(i.depthM || 0), 0).toFixed(0),
        },
      ]}
    />
  );
}

function FishSpeciesCatalogueManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_species"
      title="Fish Species Catalogue Manager"
      filenamePrefix="fish-species-catalogue"
      notice="Reference catalogue storing species common/scientific names and user-supplied husbandry targets or verified extension links."
      noticeTone="slate"
      fields={[
        {key: 'speciesCode', label: 'Species Code', required: true, placeholder: 'SPP-TIL-01'},
        {key: 'commonName', label: 'Common Name', required: true, placeholder: 'Nile Tilapia'},
        {key: 'scientificName', label: 'Scientific Name', placeholder: 'Oreochromis niloticus'},
        {key: 'waterType', label: 'Environment', type: 'select', options: ['Freshwater', 'Brackish', 'Marine']},
        {key: 'sourceRef', label: 'Reference / Guide URL', placeholder: 'FAO Fisheries Datasheet'},
        {key: 'husbandryNotes', label: 'User-Entered Husbandry Notes', type: 'textarea', hideInTable: true},
      ]}
      summaryMetrics={(items) => [{label: 'Catalogued Species', value: items.length}]}
    />
  );
}

function FishStockingCalculator() {
  const [mode, setMode] = useState<'area' | 'volume'>('area');
  const [dimensionVal, setDimensionVal] = useState(1000);
  const [density, setDensity] = useState(5);
  const [bufferPct, setBufferPct] = useState(10);

  const res = useMemo(
    () => calcFishStocking({mode, dimensionValue: dimensionVal, stockingDensity: density, survivalBufferPct: bufferPct}),
    [mode, dimensionVal, density, bufferPct]
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text={`Planning calculation based on user-supplied stocking density (${density} fish/${mode === 'area' ? 'm²' : 'm³'}). Adjust density conservatively for aeration, water exchange, and species guidelines.`}
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label className="space-y-1">
            <span className="font-semibold">Basis Mode</span>
            <select value={mode} onChange={(e) => setMode(e.target.value as 'area' | 'volume')} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="area">Pond Surface Area (m²)</option>
              <option value="volume">Tank / Cage Volume (m³)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold">{mode === 'area' ? 'Surface Area (m²)' : 'Water Volume (m³)'}</span>
            <input type="number" min={0} value={dimensionVal} onChange={(e) => setDimensionVal(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Stocking Density (fish/{mode === 'area' ? 'm²' : 'm³'})</span>
            <input type="number" min={0} step="0.5" value={density} onChange={(e) => setDensity(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Mortality Buffer (%)</span>
            <input type="number" min={0} max={50} value={bufferPct} onChange={(e) => setBufferPct(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-2xl font-bold font-mono">{res.baseFishCount.toLocaleString()}</div>
          <div className="text-[11px] text-slate-500">Net Target Stocking Quantity ({dimensionVal} × {density})</div>
        </div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4">
          <div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.bufferedFishCount.toLocaleString()}</div>
          <div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Recommended Fingerlings (+{bufferPct}% buffer)</div>
        </div>
      </div>
    </div>
  );
}

function FishStockPopulationRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_pop"
      title="Fish Stock Population Register"
      filenamePrefix="fish-stock-populations"
      notice="Track active batch stocking counts, additions, partial harvests, and mortalities while blocking inconsistent negative stock balances."
      noticeTone="blue"
      fields={[
        {key: 'batchCode', label: 'Batch / Stock Ref', required: true, placeholder: 'BAT-TIL-2026-01'},
        {key: 'pondId', label: 'Pond / Tank ID', required: true, placeholder: 'POND-A1'},
        {key: 'species', label: 'Species', required: true, placeholder: 'Nile Tilapia'},
        {key: 'initialStocked', label: 'Initial Stocked', type: 'number', required: true, defaultValue: 5000},
        {key: 'addedCount', label: 'Additions (+)', type: 'number', defaultValue: 0},
        {key: 'harvestedCount', label: 'Harvested (-)', type: 'number', defaultValue: 0},
        {key: 'mortalityCount', label: 'Recorded Mortality (-)', type: 'number', defaultValue: 0},
      ]}
      validateBeforeSave={(draft) => {
        const res = calcFishPopulationBalance(
          Number(draft.initialStocked || 0),
          Number(draft.addedCount || 0),
          Number(draft.harvestedCount || 0),
          Number(draft.mortalityCount || 0)
        );
        return res.error;
      }}
      extraBadges={(item) => {
        const res = calcFishPopulationBalance(
          Number(item.initialStocked || 0),
          Number(item.addedCount || 0),
          Number(item.harvestedCount || 0),
          Number(item.mortalityCount || 0)
        );
        return <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono font-semibold">Est. Live: {res.balance.toLocaleString()}</span>;
      }}
      summaryMetrics={(items) => [
        {label: 'Active Batches', value: items.length},
        {
          label: 'Total Est. Population',
          value: items
            .reduce(
              (s, i) =>
                s +
                Math.max(
                  0,
                  calcFishPopulationBalance(
                    Number(i.initialStocked || 0),
                    Number(i.addedCount || 0),
                    Number(i.harvestedCount || 0),
                    Number(i.mortalityCount || 0)
                  ).balance
                ),
              0
            )
            .toLocaleString(),
        },
      ]}
    />
  );
}

function FishGrowthMeasurementLog() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_growth_log"
      title="Fish Growth Measurement Log"
      filenamePrefix="fish-growth-samples"
      notice="Record regular sample weights and body lengths per batch and pond to track biometric growth over the culture cycle."
      noticeTone="slate"
      fields={[
        {key: 'sampleDate', label: 'Sample Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'batchCode', label: 'Batch / Pond Ref', required: true, placeholder: 'POND-A1 / BAT-01'},
        {key: 'sampleSize', label: 'Fish Sampled (n)', type: 'number', required: true, defaultValue: 30},
        {key: 'avgWeightG', label: 'Avg Weight (g)', type: 'number', required: true, defaultValue: 145},
        {key: 'avgLengthCm', label: 'Avg Length (cm)', type: 'number', defaultValue: 18.5},
        {key: 'notes', label: 'Sampling Notes', placeholder: 'Uniform size distribution'},
      ]}
      summaryMetrics={(items) => [{label: 'Growth Samples', value: items.length}]}
    />
  );
}

function FishGrowthRateCalculator() {
  const [w1, setW1] = useState(12);
  const [w2, setW2] = useState(320);
  const [days, setDays] = useState(90);

  const res = useMemo(() => calcFishGrowthRate(w1, w2, days), [w1, w2, days]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Formulas: Total Gain = W2 − W1; Average Daily Gain (ADG) = (W2 − W1) / t; Specific Growth Rate (SGR %/day) = [(ln W2 − ln W1) / t] × 100."
        tone="blue"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="font-semibold">Initial Avg Weight W1 (g)</span><input type="number" step="0.1" min={0.01} value={w1} onChange={(e) => setW1(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Final Avg Weight W2 (g)</span><input type="number" step="0.1" min={0.01} value={w2} onChange={(e) => setW2(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Culture Period t (Days)</span><input type="number" min={1} value={days} onChange={(e) => setDays(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {!res.valid ? (
        <SuiteNotice text="Enter strictly positive initial weight, final weight, and days (> 0)." tone="amber" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.totalGainG} g</div><div className="text-[11px] text-slate-500">Total Weight Gain</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.adgGPerDay} g/d</div><div className="text-[11px] text-slate-500">Average Daily Gain (ADG)</div></div>
          <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.sgrPctPerDay} %/d</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Specific Growth Rate (SGR)</div></div>
        </div>
      )}
    </div>
  );
}

function AquacultureFeedRequirementCalculator() {
  const [fishCount, setFishCount] = useState(4500);
  const [avgWeightG, setAvgWeightG] = useState(180);
  const [feedingRatePct, setFeedingRatePct] = useState(3.0);
  const [days, setDays] = useState(14);

  const biomassKg = Number(((Math.max(0, fishCount) * Math.max(0, avgWeightG)) / 1000).toFixed(2));
  const res = useMemo(() => calcFeedRequirement(biomassKg, feedingRatePct, days), [biomassKg, feedingRatePct, days]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Planning aid only: Daily Feed (kg) = Biomass (kg) × (Feeding Rate % / 100). Always observe feeding response and water dissolved oxygen before adjusting rations."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="font-semibold">Estimated Fish Count</span><input type="number" min={0} value={fishCount} onChange={(e) => setFishCount(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Avg Body Weight (g)</span><input type="number" min={0} value={avgWeightG} onChange={(e) => setAvgWeightG(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Feeding Rate (% BW/day)</span><input type="number" min={0} step="0.1" value={feedingRatePct} onChange={(e) => setFeedingRatePct(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Planning Days</span><input type="number" min={1} value={days} onChange={(e) => setDays(Number(e.target.value) || 1)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{biomassKg.toLocaleString()} kg</div><div className="text-[11px] text-slate-500">Standing Biomass</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.dailyFeedKg} kg/day</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Daily Feed Requirement</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.periodFeedKg.toLocaleString()} kg</div><div className="text-[11px] text-slate-500">{days}-Day Period Feed Total</div></div>
      </div>
    </div>
  );
}

function FishFeedInventoryManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_feed_inv"
      title="Fish Feed Inventory Manager"
      filenamePrefix="fish-feed-inventory"
      notice="Track feed batches, pellet grades, suppliers, expiry dates, and stock balances while blocking negative feed quantities."
      noticeTone="blue"
      fields={[
        {key: 'feedBatch', label: 'Feed Batch #', required: true, placeholder: 'FD-3MM-08'},
        {key: 'feedName', label: 'Feed Type & Grade', required: true, placeholder: 'Floating 3mm 32% Protein'},
        {key: 'supplier', label: 'Supplier', placeholder: 'AquaNutrition Ltd'},
        {key: 'expiryDate', label: 'Expiry Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'openingKg', label: 'Opening (kg)', type: 'number', defaultValue: 1000},
        {key: 'receivedKg', label: 'Received (+kg)', type: 'number', defaultValue: 0},
        {key: 'issuedKg', label: 'Fed / Issued (-kg)', type: 'number', defaultValue: 250},
      ]}
      validateBeforeSave={(draft) => {
        const avail = Number(draft.openingKg || 0) + Number(draft.receivedKg || 0);
        const iss = Number(draft.issuedKg || 0);
        if (iss < 0 || Number(draft.openingKg || 0) < 0 || Number(draft.receivedKg || 0) < 0) return 'Quantities cannot be negative.';
        if (iss > avail) return `Cannot issue ${iss} kg when only ${avail} kg is available.`;
        return null;
      }}
      extraBadges={(item) => {
        const bal = Number(item.openingKg || 0) + Number(item.receivedKg || 0) - Number(item.issuedKg || 0);
        return <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono font-semibold">{bal} kg left</span>;
      }}
      summaryMetrics={(items) => [
        {label: 'Feed Batches', value: items.length},
        {
          label: 'Total Feed On Hand (kg)',
          value: items.reduce((s, i) => s + Math.max(0, Number(i.openingKg || 0) + Number(i.receivedKg || 0) - Number(i.issuedKg || 0)), 0),
        },
      ]}
    />
  );
}

function FishFeedingSchedulePlanner() {
  const {showToast} = useApp();
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_feed_sched"
      title="Fish Feeding Schedule Planner"
      filenamePrefix="fish-feeding-schedule"
      notice="Plan daily pond feeding windows, ration quantities, and push recurring meal alerts to Notification Center."
      noticeTone="blue"
      fields={[
        {key: 'pondId', label: 'Pond / Cage ID', required: true, placeholder: 'POND-A1'},
        {key: 'feedGrade', label: 'Feed Type', required: true, placeholder: '3mm Floating Pellets'},
        {key: 'mealTimes', label: 'Feeding Times', required: true, placeholder: '07:30, 12:30, 17:30'},
        {key: 'dailyKg', label: 'Daily Ration (kg)', type: 'number', required: true, defaultValue: 24.5},
        {key: 'startDate', label: 'Effective Date', type: 'date', required: true, defaultValue: todayYmd()},
      ]}
      extraBadges={(item) => (
        <button
          type="button"
          onClick={async () => {
            await createSharedReminderB14({
              title: `Feed ${String(item.pondId)} (${String(item.dailyKg)} kg/day)`,
              date: String(item.startDate || todayYmd()),
              time: '07:30',
              repeat: 'daily',
              description: `${String(item.feedGrade)} at ${String(item.mealTimes)}`,
            });
            showToast('Daily feeding reminder added.', 'success');
          }}
          className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold inline-flex items-center gap-1"
        >
          <Bell className="w-3 h-3" /> Remind Daily
        </button>
      )}
      summaryMetrics={(items) => [
        {label: 'Scheduled Ponds', value: items.length},
        {label: 'Total Daily Feed (kg)', value: items.reduce((s, i) => s + Number(i.dailyKg || 0), 0).toFixed(1)},
      ]}
    />
  );
}

function AquacultureFcrCalculator() {
  const [feedConsumedKg, setFeedConsumedKg] = useState(1800);
  const [initialBiomassKg, setInitialBiomassKg] = useState(50);
  const [finalBiomassKg, setFinalBiomassKg] = useState(1300);

  const res = useMemo(() => calcFcr(feedConsumedKg, initialBiomassKg, finalBiomassKg), [feedConsumedKg, initialBiomassKg, finalBiomassKg]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Formula: FCR = Total Feed Fed (kg) / (Final Biomass − Initial Biomass). Lower FCR indicates better feed conversion efficiency." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="font-semibold">Total Feed Fed (kg)</span><input type="number" min={0} step="0.5" value={feedConsumedKg} onChange={(e) => setFeedConsumedKg(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Initial Biomass (kg)</span><input type="number" min={0} step="0.5" value={initialBiomassKg} onChange={(e) => setInitialBiomassKg(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Final Biomass (kg)</span><input type="number" min={0} step="0.5" value={finalBiomassKg} onChange={(e) => setFinalBiomassKg(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {!res.valid ? (
        <SuiteNotice text="Net biomass gain must be greater than zero (Final Biomass > Initial Biomass) to calculate FCR." tone="amber" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.netGainKg} kg</div><div className="text-[11px] text-slate-500">Net Biomass Gain</div></div>
          <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.fcr}</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Feed Conversion Ratio (FCR)</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.feedEfficiencyPct}%</div><div className="text-[11px] text-slate-500">Feed Efficiency (Gain/Feed)</div></div>
        </div>
      )}
    </div>
  );
}

function FishHarvestQuantityCalculator() {
  const [population, setPopulation] = useState(5000);
  const [avgWeightG, setAvgWeightG] = useState(420);
  const [survivalPct, setSurvivalPct] = useState(88);

  const res = useMemo(() => calcHarvestEstimate(population, avgWeightG, survivalPct), [population, avgWeightG, survivalPct]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="font-semibold">Initial Stocked Count</span><input type="number" min={0} value={population} onChange={(e) => setPopulation(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Target Harvest Weight (g)</span><input type="number" min={0} value={avgWeightG} onChange={(e) => setAvgWeightG(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Expected Survival (%)</span><input type="number" min={0} max={100} value={survivalPct} onChange={(e) => setSurvivalPct(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.survivingCount.toLocaleString()}</div><div className="text-[11px] text-slate-500">Projected Harvested Fish</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.estimatedKg.toLocaleString()} kg</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Projected Harvest Biomass</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.estimatedTonnes} t</div><div className="text-[11px] text-slate-500">Metric Tonnes</div></div>
      </div>
    </div>
  );
}
