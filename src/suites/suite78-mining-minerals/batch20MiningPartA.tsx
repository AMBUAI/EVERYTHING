import React, {useState} from 'react';
import {Trash2} from 'lucide-react';
import {useApp} from '../../storage/settingsContext';
import {createSharedReminderB14, todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcBulkDensity,
  calcMineralRecoveryRate,
  calcMiningExcavationVolume,
  calcOreGrade,
  calcOreTonnage,
  calcStockpileVolume,
  type ExcavationShape,
  type OreContentUnit,
  type OreMassUnit,
  type StockpileShape,
} from './batch20MiningEngines';

const MINING_NOTICE =
  'Supports mining administration, inventory, operational tracking & preliminary engineering calculations ONLY. NOT a substitute for certified geological surveys, statutory mine safety inspections, or professional mine planning.';

export function renderBatch20MiningPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b20-1951') return <MineSiteRegister />;
  if (key === 'b20-1952') return <MiningLeasePermitRegister />;
  if (key === 'b20-1953') return <DepositObservationRegister />;
  if (key === 'b20-1954') return <GeologicalSampleRegister />;
  if (key === 'b20-1955') return <MineralChainCustodyRegister />;
  if (key === 'b20-1956') return <OreGradeCalculatorTool />;
  if (key === 'b20-1957') return <MineralRecoveryCalculatorTool />;
  if (key === 'b20-1958') return <MiningProductionRegister />;
  if (key === 'b20-1959') return <OreTonnageCalculatorTool />;
  if (key === 'b20-1960') return <BulkDensityCalculatorTool />;
  if (key === 'b20-1961') return <ExcavationVolumeTool />;
  if (key === 'b20-1962') return <StockpileInventoryManager />;
  if (key === 'b20-1963') return <StockpileVolumeEstimatorTool />;
  return null;
}

function MineSiteRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_mine_sites"
      title="Mine Site Register"
      filenamePrefix="mine-sites"
      notice={MINING_NOTICE}
      fields={[
        {key: 'siteCode', label: 'Mine Site Code', required: true, placeholder: 'MINE-PIL-01'},
        {key: 'siteName', label: 'Mine Name', required: true, placeholder: 'Pilbara Iron Ridge'},
        {key: 'location', label: 'Location / Coords', required: true, placeholder: '22.3°S, 118.6°E — Zone B'},
        {key: 'mineralTypes', label: 'Primary Mineral(s)', required: true, placeholder: 'Hematite Iron Ore'},
        {key: 'operator', label: 'Operator / Entity', required: true, placeholder: 'Horizon Minerals Pty'},
        {key: 'docRef', label: 'Reference Docs / Map ID', placeholder: 'SITE-MAP-REV7'},
        {key: 'status', label: 'Operating Status', type: 'select', options: ['Active Production', 'Development', 'Care & Maintenance', 'Exploration', 'Rehabilitation']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const sc = String(draft.siteCode || '').trim().toUpperCase();
        if (existing.some((x) => String(x.siteCode || '').trim().toUpperCase() === sc)) {
          return `Mine Site Code "${sc}" already exists.`;
        }
        return null;
      }}
    />
  );
}

function MiningLeasePermitRegister() {
  const {showToast} = useApp();
  const [remTitle, setRemTitle] = useState('Tenement Renewal Due — ML-44/2020');
  const [remDate, setRemDate] = useState(todayYmd());
  const today = todayYmd();

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center text-xs">
        <input value={remTitle} onChange={(e) => setRemTitle(e.target.value)} className="flex-1 min-w-48 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input type="date" value={remDate} onChange={(e) => setRemDate(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button
          type="button"
          onClick={async () => {
            await createSharedReminderB14({title: remTitle, description: 'Mining Lease / Tenement Renewal Reminder', date: remDate});
            showToast('Permit renewal reminder added to Shared Reminder Center.', 'success');
          }}
          className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold"
        >
          Sync Renewal Reminder
        </button>
      </div>
      <GenericCrudRegister
        store="business"
        kind="b20_mine_permits"
        title="Mining Lease & Permit Register"
        filenamePrefix="mine-leases-permits"
        fields={[
          {key: 'leaseRef', label: 'Lease / Permit Ref', required: true, placeholder: 'ML-44/2020'},
          {key: 'permitType', label: 'Permit Type', type: 'select', options: ['Mining Lease', 'Exploration Licence', 'Environmental Approval', 'Explosives Permit', 'Water Extraction']},
          {key: 'authority', label: 'Issuing Authority', required: true, placeholder: 'Dept of Mines & Resources'},
          {key: 'issueDate', label: 'Issue Date', type: 'date', defaultValue: today},
          {key: 'expiryDate', label: 'Expiry Date', type: 'date', required: true, defaultValue: today},
          {key: 'conditions', label: 'Key Conditions / Renewal Notes', placeholder: 'Submit annual environmental return 60d prior'},
        ]}
        extraBadges={(it) => {
          const exp = String(it.expiryDate || '');
          if (!exp) return null;
          return exp < today ? (
            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">Expired</span>
          ) : (
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">Active</span>
          );
        }}
      />
    </div>
  );
}

function DepositObservationRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_mine_observations"
      title="Mineral Deposit Observation Register"
      filenamePrefix="mine-deposit-observations"
      notice={MINING_NOTICE}
      fields={[
        {key: 'obsDate', label: 'Observation Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'locationRef', label: 'Pit / Bench / Outcrop Location', required: true, placeholder: 'North Bench RL 340'},
        {key: 'sampleRef', label: 'Linked Sample ID', placeholder: 'GS-2026-109'},
        {key: 'lithology', label: 'Lithology & Mineralisation Note', required: true, placeholder: 'Quartz vein w/ disseminated chalcopyrite'},
        {key: 'fieldNotes', label: 'Detailed Field Notes', type: 'textarea', hideInTable: true},
      ]}
    />
  );
}

function GeologicalSampleRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_mine_samples"
      title="Geological Sample Register"
      filenamePrefix="mine-geological-samples"
      fields={[
        {key: 'sampleId', label: 'Sample ID', required: true, placeholder: 'GS-2026-109'},
        {key: 'sampleType', label: 'Sample Type', type: 'select', options: ['Diamond Drill Core', 'RC Chips', 'Channel Sample', 'Grab Sample', 'Blast Hole Cuttings']},
        {key: 'collectionLoc', label: 'Collar / Bench Location', required: true, placeholder: 'DDH-14 (112m–114m)'},
        {key: 'collectionDate', label: 'Collection Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'labRef', label: 'Assay Lab Reference', placeholder: 'ALS-JOB-88241'},
        {key: 'description', label: 'Description', placeholder: '2m half-core HQ sulphide zone'},
      ]}
      validateBeforeSave={(draft, existing) => {
        const sid = String(draft.sampleId || '').trim().toUpperCase();
        if (existing.some((x) => String(x.sampleId || '').trim().toUpperCase() === sid)) {
          return `Geological Sample ID "${sid}" already exists.`;
        }
        return null;
      }}
    />
  );
}

function MineralChainCustodyRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_mine_custody"
      title="Mineral Sample Chain-of-Custody Register"
      filenamePrefix="mine-sample-custody"
      fields={[
        {key: 'sampleId', label: 'Sample / Batch ID', required: true, placeholder: 'GS-2026-109..124'},
        {key: 'stage', label: 'Custody Event', type: 'select', options: ['Field Collection', 'Core Shed Bagging', 'Courier Dispatch', 'Assay Lab Receipt', 'Pulp Storage', 'Retained / Archived']},
        {key: 'timestampStr', label: 'Date & Time', required: true, defaultValue: `${todayYmd()} 09:00`},
        {key: 'custodian', label: 'Responsible Person', required: true, placeholder: 'J. McAllister (Field Geo)'},
        {key: 'sealRef', label: 'Tamper Seal / Waybill Ref', placeholder: 'SEAL-77412'},
      ]}
    />
  );
}

function OreGradeCalculatorTool() {
  const [content, setContent] = useState('14.5');
  const [cUnit, setCUnit] = useState<OreContentUnit>('g');
  const [mass, setMass] = useState('2.5');
  const [mUnit, setMUnit] = useState<OreMassUnit>('kg');

  const res = calcOreGrade(Number(content), cUnit, Number(mass), mUnit);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Assumes representative dry sample weight (1 metric tonne = 1,000 kg; 1 short ton = 907.185 kg; 1 troy oz = 31.1035 g). Verify moisture & assay recovery independently." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Mineral Content<input type="number" step="any" value={content} onChange={(e) => setContent(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Content Unit<select value={cUnit} onChange={(e) => setCUnit(e.target.value as OreContentUnit)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="g">Grams (g)</option><option value="kg">Kilograms (kg)</option><option value="t">Metric Tonnes (t)</option><option value="oz_troy">Troy Ounces (ozt)</option></select></label>
        <label>Total Sample Mass<input type="number" step="any" value={mass} onChange={(e) => setMass(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Sample Mass Unit<select value={mUnit} onChange={(e) => setMUnit(e.target.value as OreMassUnit)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="kg">Kilograms (kg)</option><option value="t">Metric Tonnes (t)</option><option value="lb">Pounds (lb)</option><option value="st">Short Tons (st)</option></select></label>
      </div>
      {res.valid ? (
        <div className="space-y-2">
          <div className="text-[11px] text-slate-500">Original Input: <strong className="text-slate-900 dark:text-white">{res.originalSummary}</strong></div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Grade (%)</div><div className="text-xl font-bold">{res.pct}%</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>g/t (ppm)</div><div className="text-xl font-bold">{res.ppmGPerT}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>ppb</div><div className="text-xl font-bold">{res.ppb}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>ozt / short ton</div><div className="text-xl font-bold">{res.ozTroyPerShortTon}</div></div>
          </div>
          <div className="text-[11px] text-slate-500">{res.formulaSummary}</div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function MineralRecoveryCalculatorTool() {
  const [gradeMode, setGradeMode] = useState(false);
  const [feedQty, setFeedQty] = useState('1000');
  const [recQty, setRecQty] = useState('845');
  const [feedGrade, setFeedGrade] = useState('2.4');
  const [concGrade, setConcGrade] = useState('28.0');

  const res = calcMineralRecoveryRate(Number(feedQty), Number(recQty), gradeMode, Number(feedGrade), Number(concGrade));

  return (
    <div className="space-y-4 text-xs">
      <div className="flex gap-2">
        <button type="button" onClick={() => {setGradeMode(false); setFeedQty('1000'); setRecQty('845');}} className={`px-3 py-1.5 rounded-lg font-semibold ${!gradeMode ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>Direct Mineral Mass</button>
        <button type="button" onClick={() => {setGradeMode(true); setFeedQty('1000'); setRecQty('72');}} className={`px-3 py-1.5 rounded-lg font-semibold ${gradeMode ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>Ore Feed + Concentrate Grades</button>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>{gradeMode ? 'Ore Feed Tonnage (t)' : 'Feed Mineral Qty'}<input type="number" step="any" value={feedQty} onChange={(e) => setFeedQty(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>{gradeMode ? 'Concentrate Tonnage (t)' : 'Recovered Mineral Qty'}<input type="number" step="any" value={recQty} onChange={(e) => setRecQty(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        {gradeMode && (
          <>
            <label>Feed Grade (%)<input type="number" step="any" value={feedGrade} onChange={(e) => setFeedGrade(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Concentrate Grade (%)<input type="number" step="any" value={concGrade} onChange={(e) => setConcGrade(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </>
        )}
      </div>
      {res.valid ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Recovery Rate</div><div className="text-2xl font-bold">{res.recoveryPct}%</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Unrecovered / Tailings</div><div className="text-2xl font-bold">{res.tailingsLossPct}%</div></div>
            {res.massPullPct && <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Mass Pull</div><div className="text-2xl font-bold">{res.massPullPct}%</div></div>}
          </div>
          <div className="text-[11px] text-slate-500">{res.formulaSummary}</div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function MiningProductionRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_mine_production"
      title="Mining Production Register"
      filenamePrefix="mine-production-log"
      fields={[
        {key: 'prodDate', label: 'Production Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'siteCode', label: 'Mine Site', required: true, placeholder: 'MINE-PIL-01'},
        {key: 'workingArea', label: 'Working Area / Bench', required: true, placeholder: 'Pit West — Bench 310'},
        {key: 'mineralType', label: 'Mineral / Ore Type', required: true, placeholder: 'High Grade Iron Ore'},
        {key: 'shift', label: 'Shift', type: 'select', options: ['Day Shift', 'Night Shift', 'Swing Shift']},
        {key: 'quantity', label: 'Quantity', type: 'number', required: true, defaultValue: 4850},
        {key: 'unit', label: 'Unit', type: 'select', options: ['Metric Tonnes (t)', 'Dry Metric Tonnes (dmt)', 'BCM (m³)', 'Short Tons (st)', 'Kilograms (kg)']},
      ]}
      summaryMetrics={(items) => [
        {label: 'Production Entries', value: items.length},
        {label: 'Total Reported Units', value: items.reduce((s, i) => s + Number(i.quantity || 0), 0).toFixed(1)},
      ]}
    />
  );
}

function OreTonnageCalculatorTool() {
  const [vol, setVol] = useState('14200');
  const [density, setDensity] = useState('2.85');
  const [source, setSource] = useState('Site Drill Core Dry Bulk Density Lab Report #CR-22');
  const res = calcOreTonnage(Number(vol), Number(density));

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Tonnage = Volume (m³) × Bulk Density (t/m³). Moisture content, void ratio & geological dilution are NOT factored automatically unless embedded in your entered bulk density." tone="amber" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label>Ore Volume (m³)<input type="number" step="any" value={vol} onChange={(e) => setVol(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Bulk Density (t/m³)<input type="number" step="any" value={density} onChange={(e) => setDensity(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Density Source Reference<input value={source} onChange={(e) => setSource(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Estimated Tonnes (t)</div><div className="text-xl font-bold">{res.tonnes} t</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Kilograms (kg)</div><div className="text-xl font-bold">{res.kilograms} kg</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Short Tons (st)</div><div className="text-xl font-bold">{res.shortTons} st</div></div>
          </div>
          <div className="text-[11px] text-slate-500">Cited Density Source: <strong>{source || 'User Entry'}</strong></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

interface DensityObsRecord {
  id: string;
  kind: string;
  material: string;
  originalInput: string;
  tPerM3: string;
  kgPerM3: string;
  recordedAt: string;
}

function BulkDensityCalculatorTool() {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<DensityObsRecord>('business', 'b20_mine_density_obs');
  const [material, setMaterial] = useState('Crushed Basalt Aggregate');
  const [mass, setMass] = useState('24.5');
  const [massUnit, setMassUnit] = useState<'kg' | 't' | 'g'>('kg');
  const [vol, setVol] = useState('15.2');
  const [volUnit, setVolUnit] = useState<'m3' | 'L' | 'cm3'>('L');

  const res = calcBulkDensity(Number(mass), massUnit, Number(vol), volUnit);

  const handleSaveObs = async () => {
    if (!res.valid) return;
    await saveItem({
      material: material.trim() || 'Sample Material',
      originalInput: res.originalSummary,
      tPerM3: res.tPerM3,
      kgPerM3: res.kgPerM3,
      recordedAt: todayYmd(),
    });
    showToast('Bulk density observation saved.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <label className="sm:col-span-2">Material Description<input value={material} onChange={(e) => setMaterial(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Measured Mass<input type="number" step="any" value={mass} onChange={(e) => setMass(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Mass Unit<select value={massUnit} onChange={(e) => setMassUnit(e.target.value as 'kg' | 't' | 'g')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="kg">kg</option><option value="t">t</option><option value="g">g</option></select></label>
          <div className="grid grid-cols-2 gap-1.5">
            <label>Vol<input type="number" step="any" value={vol} onChange={(e) => setVol(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Unit<select value={volUnit} onChange={(e) => setVolUnit(e.target.value as 'm3' | 'L' | 'cm3')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="L">L</option><option value="m3">m³</option><option value="cm3">cm³</option></select></label>
          </div>
        </div>
        {res.valid ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex gap-4 font-mono">
              <span><strong>{res.tPerM3}</strong> t/m³</span>
              <span><strong>{res.kgPerM3}</strong> kg/m³</span>
              <span><strong>{res.lbPerFt3}</strong> lb/ft³</span>
            </div>
            <button type="button" onClick={handleSaveObs} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Record Observation</button>
          </div>
        ) : (
          <div className="text-rose-600 font-semibold">{res.error}</div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-bold">Recorded Density Observation History ({items.length})</div>
        {items.length === 0 ? (
          <div className="text-slate-500">No saved bulk density observations yet.</div>
        ) : (
          <div className="space-y-1.5">
            {items.map((o) => (
              <div key={o.id} className="flex items-center justify-between gap-2 p-2 rounded border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div>
                  <div className="font-semibold">{o.material} <span className="text-slate-500 font-normal">({o.recordedAt})</span></div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">{o.originalInput} → <strong>{o.tPerM3} t/m³</strong> ({o.kgPerM3} kg/m³)</div>
                </div>
                <button type="button" onClick={() => removeItem(o.id)} className="p-1 text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ExcavationVolumeTool() {
  const [shape, setShape] = useState<ExcavationShape>('bench');
  const [lenM, setLenM] = useState('45');
  const [widM, setWidM] = useState('20');
  const [heightM, setHeightM] = useState('12');
  const [topLenM, setTopLenM] = useState('120');
  const [topWidM, setTopWidM] = useState('80');
  const [botLenM, setBotLenM] = useState('60');
  const [botWidM, setBotWidM] = useState('35');
  const [diaM, setDiaM] = useState('6.5');
  const [wallH, setWallH] = useState('3.2');

  const res = calcMiningExcavationVolume(shape, {
    lenM: Number(lenM),
    widM: Number(widM),
    heightM: Number(heightM),
    topLenM: Number(topLenM),
    topWidM: Number(topWidM),
    botLenM: Number(botLenM),
    botWidM: Number(botWidM),
    diaM: Number(diaM),
    wallHeightM: Number(wallH),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap gap-2">
        {[
          {id: 'bench', label: 'Rectangular Bench Cut'},
          {id: 'frustum_pit', label: 'Trapezoidal Pit Frustum'},
          {id: 'shaft', label: 'Vertical Cylindrical Shaft'},
          {id: 'arched_tunnel', label: 'Arched Drive / Tunnel'},
        ].map((s) => (
          <button key={s.id} type="button" onClick={() => setShape(s.id as ExcavationShape)} className={`px-3 py-1.5 rounded-lg font-semibold ${shape === s.id ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>
            {s.label}
          </button>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {shape === 'bench' && (
          <>
            <label>Length (m)<input type="number" step="any" value={lenM} onChange={(e) => setLenM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Width (m)<input type="number" step="any" value={widM} onChange={(e) => setWidM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Bench Height (m)<input type="number" step="any" value={heightM} onChange={(e) => setHeightM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </>
        )}
        {shape === 'frustum_pit' && (
          <>
            <label>Crest Length L₁ (m)<input type="number" step="any" value={topLenM} onChange={(e) => setTopLenM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Crest Width W₁ (m)<input type="number" step="any" value={topWidM} onChange={(e) => setTopWidM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Floor Length L₂ (m)<input type="number" step="any" value={botLenM} onChange={(e) => setBotLenM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Floor Width W₂ (m)<input type="number" step="any" value={botWidM} onChange={(e) => setBotWidM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Pit Depth H (m)<input type="number" step="any" value={heightM} onChange={(e) => setHeightM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </>
        )}
        {shape === 'shaft' && (
          <>
            <label>Shaft Diameter (m)<input type="number" step="any" value={diaM} onChange={(e) => setDiaM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Shaft Depth (m)<input type="number" step="any" value={heightM} onChange={(e) => setHeightM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </>
        )}
        {shape === 'arched_tunnel' && (
          <>
            <label>Heading Width (m)<input type="number" step="any" value={widM} onChange={(e) => setWidM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Sidewall Height (m)<input type="number" step="any" value={wallH} onChange={(e) => setWallH(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Drive Length (m)<input type="number" step="any" value={lenM} onChange={(e) => setLenM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </>
        )}
      </div>
      {res.valid ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3 font-mono">
            <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Excavated Volume (BCM m³)</div><div className="text-xl font-bold">{res.volumeM3} m³</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Cubic Yards (yd³)</div><div className="text-xl font-bold">{res.volumeYd3} yd³</div></div>
          </div>
          <div className="text-[11px] text-slate-500">{res.formulaSummary}</div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function StockpileInventoryManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_mine_stockpiles"
      title="Mine Stockpile Inventory Manager"
      filenamePrefix="mine-stockpiles"
      fields={[
        {key: 'pileId', label: 'Stockpile ID', required: true, placeholder: 'SP-ROM-02'},
        {key: 'mineralType', label: 'Material / Grade', required: true, placeholder: 'ROM Gold Ore (1.8 g/t)'},
        {key: 'location', label: 'Pad / Yard Location', required: true, placeholder: 'Primary Crusher ROM Pad'},
        {key: 'estTonnes', label: 'Estimated Tonnes (t)', type: 'number', required: true, defaultValue: 18500},
        {key: 'inspectionDate', label: 'Survey / Inspection Date', type: 'date', defaultValue: todayYmd()},
        {key: 'movementNote', label: 'Latest Movement Note', placeholder: '+1,200t hauled from Pit W; -900t crushed'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Active Stockpiles', value: items.length},
        {label: 'Total Est. Stock (t)', value: items.reduce((s, i) => s + Number(i.estTonnes || 0), 0).toFixed(0)},
      ]}
    />
  );
}

function StockpileVolumeEstimatorTool() {
  const [shape, setShape] = useState<StockpileShape>('cone');
  const [baseDia, setBaseDia] = useState('28');
  const [topDia, setTopDia] = useState('10');
  const [height, setHeight] = useState('9.5');
  const [lengthM, setLengthM] = useState('45');
  const [baseWid, setBaseWid] = useState('16');
  const [topWid, setTopWid] = useState('4');
  const [swell, setSwell] = useState('1.30');

  const res = calcStockpileVolume(shape, {
    baseDiaM: Number(baseDia),
    topDiaM: Number(topDia),
    heightM: Number(height),
    lengthM: Number(lengthM),
    baseWidM: Number(baseWid),
    topWidM: Number(topWid),
    swellFactor: Number(swell),
  });

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="ESTIMATE ONLY: Uses simplified geometric approximations from manual dimensions. NOT equivalent to certified drone photogrammetry, LiDAR, or total-station stockpile surveys."
        tone="amber"
      />
      <div className="flex flex-wrap gap-2">
        {[
          {id: 'cone', label: 'Conical Pile'},
          {id: 'frustum_cone', label: 'Flat-Top Truncated Cone'},
          {id: 'windrow_wedge', label: 'Elongated Windrow / Pad'},
        ].map((s) => (
          <button key={s.id} type="button" onClick={() => setShape(s.id as StockpileShape)} className={`px-3 py-1.5 rounded-lg font-semibold ${shape === s.id ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>
            {s.label}
          </button>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {shape === 'cone' && <label>Base Diameter (m)<input type="number" step="any" value={baseDia} onChange={(e) => setBaseDia(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>}
        {shape === 'frustum_cone' && (
          <>
            <label>Base Diameter (m)<input type="number" step="any" value={baseDia} onChange={(e) => setBaseDia(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Top Flat Dia (m)<input type="number" step="any" value={topDia} onChange={(e) => setTopDia(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </>
        )}
        {shape === 'windrow_wedge' && (
          <>
            <label>Windrow Length (m)<input type="number" step="any" value={lengthM} onChange={(e) => setLengthM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Base Width (m)<input type="number" step="any" value={baseWid} onChange={(e) => setBaseWid(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Crest Width (m)<input type="number" step="any" value={topWid} onChange={(e) => setTopWid(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </>
        )}
        <label>Height (m)<input type="number" step="any" value={height} onChange={(e) => setHeight(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Swell Factor (≥1.0)<input type="number" step="0.05" value={swell} onChange={(e) => setSwell(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3 font-mono">
            <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3"><div>Estimated Loose Volume</div><div className="text-xl font-bold">{res.looseVolumeM3} LCM m³</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Bank Equivalent (BCM)</div><div className="text-xl font-bold">{res.bankEquivalentM3} BCM m³</div></div>
          </div>
          <div className="text-[11px] text-slate-500">{res.formulaSummary}</div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}
