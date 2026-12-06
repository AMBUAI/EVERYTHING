import React, {useState} from 'react';
import {todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, SuiteNotice} from '../../utils/batch16Shared';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcApiFromSg,
  calcGasOilRatio,
  calcGasProductionRate,
  calcOilProductionRate,
  calcOilTankCapacity,
  calcPetroleumDensityAndApi,
  calcSgFromApi,
  calcWaterCut,
  convertTankVolume,
  type GasVolUnit,
  type OilVolUnit,
  type TimeUnit,
} from './batch20OilGasEngines';

const OG_NOTICE =
  'Operational record-keeping, planning & engineering estimation aid ONLY — must NOT control industrial equipment or replace certified engineering, process safety, or regulatory systems.';

export function renderBatch20OilGasPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b20-1926') return <OilGasWellRegister />;
  if (key === 'b20-1927') return <WellProductionRegister />;
  if (key === 'b20-1928') return <OilProductionRateTool />;
  if (key === 'b20-1929') return <GasProductionRateTool />;
  if (key === 'b20-1930') return <WaterCutCalculatorTool />;
  if (key === 'b20-1931') return <GasOilRatioTool />;
  if (key === 'b20-1932') return <OilTankCapacityTool />;
  if (key === 'b20-1933') return <PetroleumTankInventory />;
  if (key === 'b20-1934') return <OilTankVolumeConverter />;
  if (key === 'b20-1935') return <PetroleumDensitySgTool />;
  if (key === 'b20-1936') return <ApiGravityCalculatorTool />;
  if (key === 'b20-1937') return <PetroleumViscosityConverter />;
  if (key === 'b20-1938') return <PipelineFlowRateTool />;
  return null;
}

function OilGasWellRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_og_wells"
      title="Oil & Gas Well Register"
      filenamePrefix="og-wells"
      notice={OG_NOTICE}
      fields={[
        {key: 'wellId', label: 'Well ID / UWI', required: true, placeholder: 'WELL-NB-014'},
        {key: 'location', label: 'Basin / Coordinates', required: true, placeholder: 'North Basin Block 4'},
        {key: 'wellType', label: 'Well Type', type: 'select', options: ['Oil Producer', 'Gas Producer', 'Water Injector', 'Observation', 'Exploration']},
        {key: 'operator', label: 'Operator', required: true, placeholder: 'Meridian E&P'},
        {key: 'spudDate', label: 'Drilling Date', type: 'date', defaultValue: todayYmd()},
        {key: 'completionRef', label: 'Completion Ref', placeholder: 'CMP-2026-14'},
        {key: 'status', label: 'Operational Status', type: 'select', options: ['Producing', 'Shut-In', 'Workover', 'Drilling', 'Plugged & Abandoned']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const wid = String(draft.wellId || '').trim().toUpperCase();
        if (existing.some((x) => String(x.wellId || '').trim().toUpperCase() === wid)) {
          return `Well ID "${wid}" already exists.`;
        }
        return null;
      }}
    />
  );
}

function WellProductionRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_og_production"
      title="Well Production Data Register"
      filenamePrefix="og-well-production"
      fields={[
        {key: 'wellId', label: 'Well ID', required: true, placeholder: 'WELL-NB-014'},
        {key: 'measureDate', label: 'Measurement Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'oilBbl', label: 'Oil Volume (bbl)', type: 'number', defaultValue: 420},
        {key: 'gasMcf', label: 'Gas Volume (Mcf)', type: 'number', defaultValue: 310},
        {key: 'waterBbl', label: 'Water Volume (bbl)', type: 'number', defaultValue: 85},
        {key: 'meterRef', label: 'Meter / Separator Ref', placeholder: 'TEST-SEP-02'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Entries', value: items.length},
        {label: 'Cumulative Oil (bbl)', value: items.reduce((s, i) => s + Number(i.oilBbl || 0), 0).toFixed(1)},
        {label: 'Cumulative Gas (Mcf)', value: items.reduce((s, i) => s + Number(i.gasMcf || 0), 0).toFixed(1)},
      ]}
    />
  );
}

function OilProductionRateTool() {
  const [vol, setVol] = useState('1260');
  const [unit, setUnit] = useState<OilVolUnit>('bbl');
  const [dur, setDur] = useState('72');
  const [tUnit, setTUnit] = useState<TimeUnit>('hours');

  const res = calcOilProductionRate(Number(vol), unit, Number(dur), tUnit);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="1 bbl = 42 US gal = 0.158987 m³ (158.987 L). Transparent rate factors applied to entered gross/net volumes." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Volume<input type="number" step="any" value={vol} onChange={(e) => setVol(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Volume Unit<select value={unit} onChange={(e) => setUnit(e.target.value as OilVolUnit)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="bbl">bbl</option><option value="m3">m³</option><option value="L">Litres</option><option value="US gal">US gal</option><option value="Imp gal">Imp gal</option></select></label>
        <label>Interval<input type="number" step="any" value={dur} onChange={(e) => setDur(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Time Unit<select value={tUnit} onChange={(e) => setTUnit(e.target.value as TimeUnit)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="hours">Hours</option><option value="days">Days</option></select></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3"><div>bbl / day</div><div className="text-xl font-bold">{res.bblPerDay}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>m³ / day</div><div className="text-xl font-bold">{res.m3PerDay}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>bbl / hour</div><div className="text-xl font-bold">{res.bblPerHour}</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function GasProductionRateTool() {
  const [vol, setVol] = useState('4500');
  const [unit, setUnit] = useState<GasVolUnit>('Mcf');
  const [dur, setDur] = useState('7');
  const [tUnit, setTUnit] = useState<TimeUnit>('days');

  const res = calcGasProductionRate(Number(vol), unit, Number(dur), tUnit);
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Gas Volume<input type="number" step="any" value={vol} onChange={(e) => setVol(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Volume Unit<select value={unit} onChange={(e) => setUnit(e.target.value as GasVolUnit)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="Mcf">Mcf</option><option value="MMcf">MMcf</option><option value="m3">m³</option><option value="Sm3">Sm³</option></select></label>
        <label>Period<input type="number" step="any" value={dur} onChange={(e) => setDur(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Time Unit<select value={tUnit} onChange={(e) => setTUnit(e.target.value as TimeUnit)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="days">Days</option><option value="hours">Hours</option></select></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Mcf / day</div><div className="text-xl font-bold">{res.mcfPerDay}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>MMcf / day</div><div className="text-xl font-bold">{res.mmcfPerDay}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>m³ / day</div><div className="text-xl font-bold">{res.m3PerDay}</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function WaterCutCalculatorTool() {
  const [water, setWater] = useState('180');
  const [total, setTotal] = useState('600');
  const [unit, setUnit] = useState('bbl');
  const res = calcWaterCut(Number(water), Number(total));

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label>Water Volume<input type="number" step="any" value={water} onChange={(e) => setWater(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Total Liquid Volume (Oil + Water)<input type="number" step="any" value={total} onChange={(e) => setTotal(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Unit<select value={unit} onChange={(e) => setUnit(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="bbl">bbl</option><option value="m³">m³</option></select></label>
      </div>
      {res.valid ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
          <div>Formula: Water Cut (%) = (Water / Total Liquid) × 100 = ({water} / {total}) × 100</div>
          <div className="grid grid-cols-3 gap-3 pt-1">
            <div>Water Cut: <strong>{res.waterCutPercent}%</strong></div>
            <div>Oil Cut: <strong>{res.oilCutPercent}%</strong></div>
            <div>Net Oil: <strong>{res.netOilVol} {unit}</strong></div>
          </div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function GasOilRatioTool() {
  const [gasMcf, setGasMcf] = useState('520');
  const [oilBbl, setOilBbl] = useState('400');
  const res = calcGasOilRatio(Number(gasMcf), Number(oilBbl));

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3">
        <label>Produced Gas (Mcf)<input type="number" step="any" value={gasMcf} onChange={(e) => setGasMcf(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Produced Oil (bbl)<input type="number" step="any" value={oilBbl} onChange={(e) => setOilBbl(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>GOR (scf/bbl)</div><div className="text-xl font-bold">{res.scfPerBbl}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Mcf / bbl</div><div className="text-xl font-bold">{res.mcfPerBbl}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Sm³ / m³</div><div className="text-xl font-bold">{res.sm3PerM3}</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function OilTankCapacityTool() {
  const [shape, setShape] = useState<'vertical_cyl' | 'horizontal_cyl' | 'rectangular'>('vertical_cyl');
  const [dia, setDia] = useState('6.0');
  const [lenH, setLenH] = useState('8.5');
  const [widthM, setWidthM] = useState('4.0');
  const [fillDepth, setFillDepth] = useState('5.0');

  const res = calcOilTankCapacity({
    shape,
    diameterM: Number(dia),
    lengthOrHeightM: Number(lenH),
    widthM: Number(widthM),
    liquidDepthM: Number(fillDepth),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label>Tank Shape<select value={shape} onChange={(e) => setShape(e.target.value as 'vertical_cyl' | 'horizontal_cyl' | 'rectangular')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="vertical_cyl">Vertical Cylinder</option><option value="horizontal_cyl">Horizontal Cylinder</option><option value="rectangular">Rectangular Tank</option></select></label>
        <label>{shape === 'rectangular' ? 'Length (m)' : 'Diameter (m)'}<input type="number" step="0.1" value={dia} onChange={(e) => setDia(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>{shape === 'horizontal_cyl' ? 'Length (m)' : 'Height (m)'}<input type="number" step="0.1" value={lenH} onChange={(e) => setLenH(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        {shape === 'rectangular' && <label>Width (m)<input type="number" step="0.1" value={widthM} onChange={(e) => setWidthM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>}
        <label>Liquid Gauge Depth (m)<input type="number" step="0.1" value={fillDepth} onChange={(e) => setFillDepth(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Gross Capacity</div><div className="text-lg font-bold">{res.totalM3} m³</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Gross (bbl)</div><div className="text-lg font-bold">{res.totalBbl} bbl</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Liquid Vol (m³)</div><div className="text-lg font-bold">{res.fillM3} m³</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Liquid Vol (bbl)</div><div className="text-lg font-bold">{res.fillBbl} bbl</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function PetroleumTankInventory() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_og_tanks"
      title="Petroleum Tank Inventory Register"
      filenamePrefix="og-tank-inventory"
      fields={[
        {key: 'tankId', label: 'Tank ID', required: true, placeholder: 'TK-104'},
        {key: 'productType', label: 'Product / Grade', type: 'select', options: ['Crude Oil', 'Diesel / Gasoil', 'Gasoline', 'Jet A-1', 'Fuel Oil', 'Produced Water']},
        {key: 'capacityBbl', label: 'Safe Capacity (bbl)', type: 'number', required: true, defaultValue: 5000},
        {key: 'currentBbl', label: 'Current Gauge (bbl)', type: 'number', required: true, defaultValue: 3250},
        {key: 'inspectionDate', label: 'Last Inspection', type: 'date', defaultValue: todayYmd()},
        {key: 'status', label: 'Operational Status', type: 'select', options: ['In Service', 'Receiving', 'Out of Service', 'Cleaning / Inspection']},
      ]}
    />
  );
}

function OilTankVolumeConverter() {
  const [val, setVal] = useState('1000');
  const [unit, setUnit] = useState<OilVolUnit>('bbl');
  const conv = convertTankVolume(Number(val), unit);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3">
        <label>Original Measured Volume<input type="number" step="any" value={val} onChange={(e) => setVal(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label>Source Unit<select value={unit} onChange={(e) => setUnit(e.target.value as OilVolUnit)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="bbl">US Oil Barrel (bbl = 42 US gal)</option><option value="m3">Cubic Metres (m³)</option><option value="L">Litres (L)</option><option value="US gal">US Gallons</option><option value="Imp gal">Imperial Gallons</option></select></label>
      </div>
      {conv && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
          <div>Preserved Original Input: <strong>{val} {unit}</strong> (Ambient volumetric equivalence; no thermal VCF applied)</div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2">
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">bbl: <strong>{conv.bbl}</strong></div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">m³: <strong>{conv.m3}</strong></div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">L: <strong>{conv.L}</strong></div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">US gal: <strong>{conv.usGal}</strong></div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">Imp gal: <strong>{conv.impGal}</strong></div>
          </div>
        </div>
      )}
    </div>
  );
}

function PetroleumDensitySgTool() {
  const [massKg, setMassKg] = useState('845');
  const [volM3, setVolM3] = useState('1.0');
  const [refTemp, setRefTemp] = useState('15.56°C / 60°F (water 999.016 kg/m³)');
  const res = calcPetroleumDensityAndApi(Number(massKg), Number(volM3));

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Specific gravity depends directly on measurement temperature vs reference water temperature. Does NOT apply ASTM D1250 thermal expansion tables automatically." tone="amber" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label>Fluid Mass (kg)<input type="number" step="any" value={massKg} onChange={(e) => setMassKg(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Fluid Volume (m³)<input type="number" step="any" value={volM3} onChange={(e) => setVolM3(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Reference Basis<input value={refTemp} onChange={(e) => setRefTemp(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid && (
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Density (kg/m³)</div><div className="text-xl font-bold">{res.densityKgM3}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Specific Gravity</div><div className="text-xl font-bold">{res.specificGravity}</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Approx °API</div><div className="text-xl font-bold">{res.apiGravity}°</div></div>
        </div>
      )}
    </div>
  );
}

function ApiGravityCalculatorTool() {
  const [mode, setMode] = useState<'sg2api' | 'api2sg'>('sg2api');
  const [sgIn, setSgIn] = useState('0.850');
  const [apiIn, setApiIn] = useState('34.97');
  const resApi = calcApiFromSg(Number(sgIn));
  const resSg = calcSgFromApi(Number(apiIn));

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="API Gravity = (141.5 / SG @ 60°F) − 131.5. Input SG must be corrected to standard reference temperature 60°F (15.56°C)." tone="blue" />
      <div className="flex gap-2">
        <button type="button" onClick={() => setMode('sg2api')} className={`px-3 py-1.5 rounded font-semibold ${mode === 'sg2api' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>SG → °API</button>
        <button type="button" onClick={() => setMode('api2sg')} className={`px-3 py-1.5 rounded font-semibold ${mode === 'api2sg' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>°API → SG</button>
      </div>
      {mode === 'sg2api' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <label className="block max-w-xs">Specific Gravity (SG @ 60°F / 60°F)<input type="number" step="0.001" value={sgIn} onChange={(e) => setSgIn(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {resApi.valid ? <div className="font-mono text-lg font-bold">{resApi.api}° API — {resApi.grade}</div> : <div className="text-rose-600">{resApi.error}</div>}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <label className="block max-w-xs">API Gravity (°API @ 60°F)<input type="number" step="0.1" value={apiIn} onChange={(e) => setApiIn(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {resSg.valid ? <div className="font-mono text-lg font-bold">SG @ 60°F = {resSg.sg}</div> : <div className="text-rose-600">{resSg.error}</div>}
        </div>
      )}
    </div>
  );
}

function PetroleumViscosityConverter() {
  const [dynCp, setDynCp] = useState('12.5');
  const [densityKgM3, setDensityKgM3] = useState('850');
  const cP = Math.max(0, Number(dynCp || 0));
  const rho = Math.max(1, Number(densityKgM3 || 850));
  // 1 cP = 1 mPa·s = 0.001 Pa·s; nu (cSt) = cP / SG (where SG approx rho/1000)
  const sg = rho / 1000;
  const cSt = cP / sg;

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Dynamic viscosity (µ: resistance to shear, cP / mPa·s) is distinct from Kinematic viscosity (ν = µ/ρ: ratio to fluid density, cSt / mm²/s). Converting between them requires density." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3">
        <label>Dynamic Viscosity (cP / mPa·s)<input type="number" step="any" value={dynCp} onChange={(e) => setDynCp(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Fluid Density (kg/m³, for cP↔cSt)<input type="number" step="any" value={densityKgM3} onChange={(e) => setDensityKgM3(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
          <div className="font-sans font-bold text-slate-500">Dynamic Viscosity (µ)</div>
          <div>{cP.toFixed(4)} cP (= mPa·s)</div>
          <div>{(cP * 0.001).toFixed(6)} Pa·s</div>
          <div>{(cP * 0.01).toFixed(5)} Poise</div>
        </div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3 space-y-1">
          <div className="font-sans font-bold text-blue-700 dark:text-blue-300">Kinematic Viscosity (ν = µ / ρ)</div>
          <div>{cSt.toFixed(4)} cSt (= mm²/s)</div>
          <div>{(cSt * 1e-6).toExponential(4)} m²/s</div>
        </div>
      </div>
    </div>
  );
}

function PipelineFlowRateTool() {
  const [volBbl, setVolBbl] = useState('2500');
  const [hours, setHours] = useState('8');
  const ok = Number(volBbl) >= 0 && Number(hours) > 0;
  const bblH = ok ? Number(volBbl) / Number(hours) : 0;
  const m3H = bblH * 0.158987;
  const gpm = (bblH * 42) / 60;

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Calculates bulk average transfer rate from total metered volume ÷ elapsed time. Assumes steady incompressible single-phase flow." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3">
        <label>Transferred Volume (bbl)<input type="number" step="any" value={volBbl} onChange={(e) => setVolBbl(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Elapsed Time (hours)<input type="number" step="any" value={hours} onChange={(e) => setHours(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {ok && (
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>bbl / hr</div><div className="text-xl font-bold">{bblH.toFixed(2)}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>m³ / hr</div><div className="text-xl font-bold">{m3H.toFixed(2)}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>US gpm</div><div className="text-xl font-bold">{gpm.toFixed(2)}</div></div>
        </div>
      )}
    </div>
  );
}
