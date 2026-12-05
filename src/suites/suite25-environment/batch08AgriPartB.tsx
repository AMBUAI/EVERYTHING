import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  DEFAULT_EMISSION_FACTORS,
  calcCompostMix,
  calcTransportEmissionsCompare,
} from './batch08AgriEngines';

function uid(prefix: string): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

async function resizePhotoFileToDataUrl(file: File, maxDim = 480): Promise<string> {
  const rawUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = rawUrl;
    });
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.75);
  } finally {
    URL.revokeObjectURL(rawUrl);
  }
}

// =========================================================================
// #764 SOIL MOISTURE LOG
// =========================================================================
interface B8SoilMoistureEntry {
  id: string;
  kind: 'b8_soil_moisture';
  plot: string;
  crop: string;
  dateYmd: string;
  value: number;
  unit: '% VWC' | 'cbar' | 'kPa';
  notes: string;
  createdAt: number;
}

const SoilMoistureLogB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [entries, setEntries] = useState<B8SoilMoistureEntry[]>([]);
  const [plot, setPlot] = useState('North Plot A');
  const [crop, setCrop] = useState('Tomatoes');
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const [value, setValue] = useState('28.5');
  const [unit, setUnit] = useState<B8SoilMoistureEntry['unit']>('% VWC');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<B8SoilMoistureEntry>('environment').then((all) =>
      setEntries(all.filter((x) => x.kind === 'b8_soil_moisture').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd)))
    );
  }, []);

  const add = async () => {
    const v = Number(value);
    if (!plot.trim() || !Number.isFinite(v)) return;
    const rec: B8SoilMoistureEntry = {
      id: uid('b8sm'),
      kind: 'b8_soil_moisture',
      plot: plot.trim(),
      crop: crop.trim() || 'General',
      dateYmd,
      value: v,
      unit,
      notes: notes.trim(),
      createdAt: Date.now(),
    };
    await dbPut('environment', rec);
    setEntries((p) => [rec, ...p].sort((a, b) => b.dateYmd.localeCompare(a.dateYmd)));
    setNotes('');
    showToast('Moisture reading logged', 'success');
  };

  const chartPts = useMemo(() => {
    const recent = [...entries].slice(0, 14).reverse();
    if (recent.length < 2) return '';
    const maxV = Math.max(...recent.map((r) => r.value), 1);
    const minV = Math.min(...recent.map((r) => r.value), 0);
    const span = Math.max(1, maxV - minV);
    return recent
      .map((r, idx) => `${(12 + (idx / (recent.length - 1)) * 376).toFixed(1)},${(88 - ((r.value - minV) / span) * 72).toFixed(1)}`)
      .join(' ');
  }, [entries]);

  const exportCsv = () => {
    const rows = ['Date,Plot,Crop,Value,Unit,Notes', ...entries.map((e) => `"${e.dateYmd}","${e.plot}","${e.crop}",${e.value},"${e.unit}","${e.notes.replace(/"/g, '""')}"`)];
    downloadText(rows.join('\n'), 'soil-moisture-log.csv', 'text/csv');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Logs manual sensor or tensiometer readings locally. Optimal ranges depend on soil texture and crop root depth.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2">
          <input value={plot} onChange={(e) => setPlot(e.target.value)} placeholder="Plot / Zone" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={crop} onChange={(e) => setCrop(e.target.value)} placeholder="Crop" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="flex gap-1">
            <input type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={unit} onChange={(e) => setUnit(e.target.value as B8SoilMoistureEntry['unit'])} className="flex-1 h-9 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="% VWC">% VWC</option><option value="cbar">cbar</option><option value="kPa">kPa</option>
            </select>
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={add} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Log Reading</button>
        </div>

        {chartPts && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="flex justify-between items-center"><span className="font-bold">Recent Moisture Trend</span><button type="button" onClick={exportCsv} className="text-blue-600 hover:underline">Export CSV</button></div>
            <svg viewBox="0 0 400 100" className="w-full max-w-lg h-24 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
              <polyline fill="none" stroke="#2563eb" strokeWidth="2" points={chartPts} />
            </svg>
          </div>
        )}

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {entries.length === 0 && <div className="p-4 text-slate-500">No readings recorded yet.</div>}
          {entries.map((e) => (
            <div key={e.id} className="p-3 flex items-center justify-between gap-2">
              <div><strong className="font-mono">{e.dateYmd}</strong> · <strong>{e.plot}</strong> ({e.crop}) — <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{e.value} {e.unit}</span> {e.notes && <span className="text-slate-500">· {e.notes}</span>}</div>
              <button type="button" onClick={async () => { await dbDelete('environment', e.id); setEntries((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-600">Del</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #765 COMPOST MIX RATIO CALCULATOR
// =========================================================================
const CompostMixB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [totalKg, setTotalKg] = useState('100');
  const [items, setItems] = useState([
    {id: 'm1', name: 'Dry Leaves / Straw (Brown)', parts: 3, cnRatio: 60},
    {id: 'm2', name: 'Kitchen Greens / Grass (Green)', parts: 1, cnRatio: 18},
  ]);

  const res = useMemo(() => calcCompostMix(items, Number(totalKg)), [items, totalKg]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="User-defined planning calculations only — not guaranteed composting recipes. Target C:N ratio for aerobic hot composting is roughly 25:1 to 35:1.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2">Total Batch Mass (kg):<input type="number" step="any" value={totalKg} onChange={(e) => setTotalKg(e.target.value)} className="w-28 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button type="button" onClick={() => setItems((p) => [...p, {id: String(Date.now()), name: 'Wood Chips / Manure', parts: 1, cnRatio: 30}])} className="px-3 py-1 rounded bg-blue-600 text-white">+ Add Feedstock</button>
          </div>
          {items.map((it) => (
            <div key={it.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center font-mono">
              <input value={it.name} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, name: e.target.value} : x)))} className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-sans" />
              <label className="flex items-center gap-1">Parts:<input type="number" step="any" value={it.parts} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, parts: Number(e.target.value)} : x)))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <div className="flex items-center gap-1">
                <label className="flex items-center gap-1 flex-1">C:N<input type="number" step="any" value={it.cnRatio} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, cnRatio: Number(e.target.value)} : x)))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                {items.length > 1 && <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="text-rose-600">×</button>}
              </div>
            </div>
          ))}
        </div>
        {res.ok ? (
          <div className="space-y-3 font-mono">
            {res.weightedCnRatio !== null && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                Estimated Weighted C:N Ratio: <strong>{res.weightedCnRatio.toFixed(1)} : 1</strong> {res.weightedCnRatio >= 25 && res.weightedCnRatio <= 35 ? '(Within 25–35:1 aerobic target)' : '(Adjust browns/greens to approach ~30:1)'}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {res.items.map((it) => (
                <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between">
                  <span className="font-sans font-medium">{it.name}</span>
                  <span><strong>{it.qtyKg.toFixed(1)} kg</strong> ({it.sharePct.toFixed(1)}%)</span>
                </div>
              ))}
            </div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #766 COMPOST BATCH TRACKER
// =========================================================================
interface B8CompostBatch {
  id: string;
  kind: 'b8_compost_batch';
  name: string;
  startDate: string;
  materials: string;
  status: 'Active' | 'Curing' | 'Finished';
  turns: Array<{date: string; tempC?: string; note: string}>;
}

const CompostBatchB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [batches, setBatches] = useState<B8CompostBatch[]>([]);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [materials, setMaterials] = useState('');
  const [turnTemp, setTurnTemp] = useState('58');
  const [turnNote, setTurnNote] = useState('Turned pile & checked moisture');

  useEffect(() => {
    dbGetAll<B8CompostBatch>('environment').then((all) => setBatches(all.filter((x) => x.kind === 'b8_compost_batch')));
  }, []);

  const addBatch = async () => {
    if (!name.trim()) return;
    const rec: B8CompostBatch = {id: uid('b8comp'), kind: 'b8_compost_batch', name: name.trim(), startDate, materials: materials.trim(), status: 'Active', turns: []};
    await dbPut('environment', rec);
    setBatches((p) => [rec, ...p]);
    setName('');
    setMaterials('');
  };

  const logTurn = async (b: B8CompostBatch) => {
    const u: B8CompostBatch = {
      ...b,
      turns: [{date: new Date().toISOString().slice(0, 10), tempC: turnTemp, note: turnNote}, ...b.turns],
    };
    await dbPut('environment', u);
    setBatches((p) => p.map((x) => (x.id === u.id ? u : x)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Manual compost log with turning history — does not automatically detect compost readiness. Record turns, temperature, and moisture observations manually.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Pile / Bay name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={materials} onChange={(e) => setMaterials(e.target.value)} placeholder="Feedstock summary" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={addBatch} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Start Compost Batch</button>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <span>Quick Turn Defaults:</span>
          <input value={turnTemp} onChange={(e) => setTurnTemp(e.target.value)} placeholder="°C" className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={turnNote} onChange={(e) => setTurnNote(e.target.value)} placeholder="Moisture &amp; turning note" className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="space-y-3">
          {batches.map((b) => (
            <div key={b.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div><strong className="text-sm">{b.name}</strong> · Started <span className="font-mono">{b.startDate}</span> {b.materials && `· ${b.materials}`}</div>
                <div className="flex items-center gap-2">
                  <select
                    value={b.status}
                    onChange={async (e) => {
                      const u: B8CompostBatch = {...b, status: e.target.value as B8CompostBatch['status']};
                      await dbPut('environment', u);
                      setBatches((p) => p.map((x) => (x.id === u.id ? u : x)));
                    }}
                    className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Active">Active</option><option value="Curing">Curing</option><option value="Finished">Finished</option>
                  </select>
                  <button type="button" onClick={() => logTurn(b)} className="h-8 px-2.5 rounded bg-emerald-600 text-white font-medium">+ Log Turn</button>
                  <button type="button" onClick={async () => { await dbDelete('environment', b.id); setBatches((p) => p.filter((x) => x.id !== b.id)); }} className="text-rose-600">Del</button>
                </div>
              </div>
              {b.turns.length > 0 && (
                <div className="space-y-1 pl-2 border-l-2 border-emerald-500 font-mono text-[11px]">
                  {b.turns.slice(0, 5).map((t, idx) => (
                    <div key={idx}>{t.date} · {t.tempC ? `${t.tempC}°C` : 'No temp'} · {t.note}</div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #767 CARBON FOOTPRINT & #768 TRANSPORT EMISSION COMPARATOR
// =========================================================================
const CarbonFootprintB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState(
    DEFAULT_EMISSION_FACTORS.map((f) => ({
      ...f,
      qty: f.id === 'electricity' ? 280 : f.id === 'petrol_car' ? 120 : f.id === 'rail' ? 80 : 0,
      factor: f.defaultFactorKgCo2ePerUnit,
    }))
  );

  const totalKg = rows.reduce((s, r) => s + Math.max(0, r.qty) * Math.max(0, r.factor), 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Approximate planning estimate only — not an audited carbon inventory. Update emission factors to your local grid intensity or transport methodology for accuracy.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono flex justify-between items-center">
          <div><div className="text-slate-500 font-sans">Estimated Total CO₂e</div><div className="text-2xl font-bold">{totalKg.toFixed(1)} kg CO₂e</div></div>
          <div className="text-right text-slate-500">{(totalKg / 1000).toFixed(3)} tonnes CO₂e</div>
        </div>
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
              <div className="sm:col-span-2">
                <div className="font-bold">{r.label}</div>
                <div className="text-[10px] text-slate-500">{r.sourceNote}</div>
              </div>
              <label className="flex items-center gap-1 font-mono">Qty ({r.unit})<input type="number" min={0} step="any" value={r.qty} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, qty: Number(e.target.value)} : x)))} className="w-20 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <div className="flex items-center justify-between gap-2 font-mono">
                <label className="flex items-center gap-1">Factor<input type="number" min={0} step="0.001" value={r.factor} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, factor: Number(e.target.value)} : x)))} className="w-16 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <strong>{(Math.max(0, r.qty) * Math.max(0, r.factor)).toFixed(1)} kg</strong>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

const TransportEmissionB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [distKm, setDistKm] = useState('150');
  const [passengers, setPassengers] = useState('2');
  const modes = [
    {name: 'Petrol Car (vehicle total)', factor: 0.171, modeType: 'per_vehicle' as const},
    {name: 'Diesel Car (vehicle total)', factor: 0.168, modeType: 'per_vehicle' as const},
    {name: 'Local Bus (per passenger-km)', factor: 0.096, modeType: 'per_passenger' as const},
    {name: 'National Rail (per passenger-km)', factor: 0.035, modeType: 'per_passenger' as const},
    {name: 'Short-Haul Flight (per passenger-km)', factor: 0.151, modeType: 'per_passenger' as const},
  ];
  const [factors, setFactors] = useState<number[]>(modes.map((m) => m.factor));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Editable default DEFRA/EPA planning factors; real emissions depend on occupancy, vehicle efficiency, and fuel lifecycle.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Trip Distance (km)<input type="number" min={0} step="any" value={distKm} onChange={(e) => setDistKm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Travellers / Passengers<input type="number" min={1} step="1" value={passengers} onChange={(e) => setPassengers(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="space-y-2">
          {modes.map((m, idx) => {
            const res = calcTransportEmissionsCompare(Number(distKm), Number(passengers), factors[idx], m.modeType);
            return (
              <div key={m.name} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2 font-mono">
                <div className="font-sans font-semibold">{m.name}</div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1">Factor:<input type="number" step="0.001" value={factors[idx]} onChange={(e) => setFactors((p) => p.map((v, i) => (i === idx ? Number(e.target.value) : v)))} className="w-16 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                  {res.ok && <span>Total: <strong>{res.totalKgCo2e.toFixed(2)} kg</strong> · Per person: <strong>{res.perPersonKgCo2e.toFixed(2)} kg</strong></span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #769 WASTE TRACKER & #770 WASTE SORTING REFERENCE
// =========================================================================
interface B8WasteLog {
  id: string;
  kind: 'b8_waste_log';
  dateYmd: string;
  category: 'Organic' | 'Paper' | 'Plastic' | 'Metal' | 'Glass' | 'E-Waste' | 'Landfill' | 'Other';
  qtyKg: number;
  note: string;
}

const WasteTrackerB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<B8WasteLog[]>([]);
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<B8WasteLog['category']>('Organic');
  const [qtyKg, setQtyKg] = useState('1.5');
  const [note, setNote] = useState('');

  useEffect(() => {
    dbGetAll<B8WasteLog>('environment').then((all) => setLogs(all.filter((x) => x.kind === 'b8_waste_log').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd))));
  }, []);

  const totals = useMemo(() => {
    const map = new Map<string, number>();
    let sum = 0;
    let daySum = 0;
    let weekSum = 0;
    let monthSum = 0;
    const refMs = Date.parse(dateYmd || new Date().toISOString().slice(0, 10));
    const weekStartMs = refMs - 6 * 86400000;
    const monthPrefix = (dateYmd || new Date().toISOString().slice(0, 10)).slice(0, 7);
    for (const l of logs) {
      map.set(l.category, (map.get(l.category) || 0) + l.qtyKg);
      sum += l.qtyKg;
      if (l.dateYmd === dateYmd) daySum += l.qtyKg;
      const lMs = Date.parse(l.dateYmd);
      if (Number.isFinite(lMs) && lMs >= weekStartMs && lMs <= refMs) weekSum += l.qtyKg;
      if (l.dateYmd.startsWith(monthPrefix)) monthSum += l.qtyKg;
    }
    return {sum, daySum, weekSum, monthSum, monthPrefix, entries: Array.from(map.entries())};
  }, [logs, dateYmd]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Log household waste weights across Organic, Paper, Plastic, Metal, Glass, E-Waste, Landfill, and Other with daily, 7-day weekly, and monthly summaries.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2">
          <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={category} onChange={(e) => setCategory(e.target.value as B8WasteLog['category'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['Organic', 'Paper', 'Plastic', 'Metal', 'Glass', 'E-Waste', 'Landfill', 'Other'].map((c) => <option key={c}>{c}</option>)}
          </select>
          <input type="number" step="any" value={qtyKg} onChange={(e) => setQtyKg(e.target.value)} placeholder="kg" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={async () => {
              const q = Number(qtyKg);
              if (!(q > 0)) return;
              const rec: B8WasteLog = {id: uid('b8wst'), kind: 'b8_waste_log', dateYmd, category, qtyKg: q, note: note.trim()};
              await dbPut('environment', rec);
              setLogs((p) => [rec, ...p].sort((a, b) => b.dateYmd.localeCompare(a.dateYmd)));
              setNote('');
            }}
            className="h-9 px-3 rounded bg-blue-600 text-white font-medium"
          >Log Waste</button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Day ({dateYmd})</div><div className="text-lg font-bold mt-0.5">{totals.daySum.toFixed(2)} kg</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">7-Day Window</div><div className="text-lg font-bold mt-0.5">{totals.weekSum.toFixed(2)} kg</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Month ({totals.monthPrefix})</div><div className="text-lg font-bold mt-0.5">{totals.monthSum.toFixed(2)} kg</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">All-Time Total</div><div className="text-lg font-bold mt-0.5">{totals.sum.toFixed(2)} kg</div></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 font-mono items-center justify-between">
          <div className="flex flex-wrap gap-2">
            {totals.entries.map(([k, v]) => <span key={k} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{k}: {v.toFixed(1)} kg</span>)}
          </div>
          <button type="button" onClick={() => downloadText(['Date,Category,Kg,Note', ...logs.map((l) => `${l.dateYmd},${l.category},${l.qtyKg},"${l.note}"`)].join('\n'), 'waste-log.csv', 'text/csv')} className="text-blue-600 hover:underline font-sans">Export CSV</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {logs.map((l) => (
            <div key={l.id} className="p-3 flex justify-between">
              <span><strong className="font-mono">{l.dateYmd}</strong> · {l.category} · <strong className="font-mono">{l.qtyKg} kg</strong> {l.note && `· ${l.note}`}</span>
              <button type="button" onClick={async () => { await dbDelete('environment', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600">Del</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface B8WasteRule {
  id: string;
  kind: 'b8_waste_rule';
  item: string;
  material?: string;
  bin: string;
  note: string;
}

const DEFAULT_WASTE_GUIDE: Array<{item: string; material: string; bin: string; note: string}> = [
  {item: 'Clean cardboard & office paper', material: 'Paper / Cardboard', bin: 'Dry Recycling (Paper)', note: 'Flatten boxes; keep free of grease/food oil.'},
  {item: 'Greasy pizza boxes / soiled paper towels', material: 'Food-Soiled Fiber', bin: 'Compost / General Waste', note: 'Food-soiled paper contaminates paper pulp.'},
  {item: 'Aluminum & steel food cans', material: 'Metal (Al / Fe)', bin: 'Dry Recycling (Metal)', note: 'Rinse lightly; labels can usually stay.'},
  {item: 'PET & HDPE bottles (#1, #2)', material: 'Rigid Plastic', bin: 'Dry Recycling (Plastic)', note: 'Empty liquid and replace cap per local council rules.'},
  {item: 'Fruit peels, coffee grounds, yard trimmings', material: 'Organic Matter', bin: 'Compost / Organics', note: 'Ideal nitrogen/carbon feedstock.'},
  {item: 'Lithium batteries & old electronics', material: 'E-Waste / Hazardous', bin: 'E-Waste / Hazardous Drop-off', note: 'NEVER place batteries in household bins (fire risk).'},
  {item: 'Glass bottles & jars', material: 'Glass', bin: 'Glass / Mixed Recycling', note: 'Check if local council separates clear/green/amber.'},
];

const WasteSortingB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [search, setSearch] = useState('');
  const [customRules, setCustomRules] = useState<B8WasteRule[]>([]);
  const [item, setItem] = useState('');
  const [material, setMaterial] = useState('Plastic');
  const [bin, setBin] = useState('Local Recycling Bin');
  const [note, setNote] = useState('');

  useEffect(() => {
    dbGetAll<B8WasteRule>('environment').then((all) => setCustomRules(all.filter((x) => x.kind === 'b8_waste_rule')));
  }, []);

  const combined = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = [
      ...customRules.map((c) => ({...c, material: c.material || 'Local Custom', custom: true})),
      ...DEFAULT_WASTE_GUIDE.map((d, idx) => ({id: `def_${idx}`, kind: 'b8_waste_rule' as const, ...d, custom: false})),
    ];
    return q ? list.filter((r) => r.item.toLowerCase().includes(q) || r.material.toLowerCase().includes(q) || r.bin.toLowerCase().includes(q) || r.note.toLowerCase().includes(q)) : list;
  }, [customRules, search]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="General material guidelines only — local municipal rules differ by city/council. Add your local authority rules below.">
      <div className="space-y-4 text-xs">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search waste item, material, or bin (e.g. battery, glass, greasy)..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Add local item rule..." className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="Material (Plastic, E-Waste...)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={bin} onChange={(e) => setBin(e.target.value)} placeholder="Local Bin / Rule" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Disposal instruction / council note" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={async () => {
              if (!item.trim()) return;
              const rec: B8WasteRule = {id: uid('b8wr'), kind: 'b8_waste_rule', item: item.trim(), material: material.trim() || 'Other', bin: bin.trim(), note: note.trim()};
              await dbPut('environment', rec);
              setCustomRules((p) => [rec, ...p]);
              setItem(''); setNote('');
            }}
            className="h-8 px-3 rounded bg-blue-600 text-white font-medium"
          >Save Local Rule</button>
        </div>
        <div className="space-y-2">
          {combined.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-start gap-2">
              <div>
                <div className="font-bold">{r.item} <span className="font-normal text-slate-400">[{r.material}]</span> → <span className="text-emerald-700 dark:text-emerald-400">{r.bin}</span> {r.custom && <span className="text-[10px] text-blue-600">(Custom Local)</span>}</div>
                <div className="text-slate-500 mt-0.5">{r.note}</div>
              </div>
              {r.custom && <button type="button" onClick={async () => { await dbDelete('environment', r.id); setCustomRules((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Del</button>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #771 WATER USAGE TRACKER & #772 WATER CONSUMPTION COMPARATOR
// =========================================================================
interface B8WaterLog {
  id: string;
  kind: 'b8_water_log';
  dateYmd: string;
  source?: string;
  category?: string;
  label: string;
  liters: number;
}

const WaterTrackerB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<B8WaterLog[]>([]);
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const [source, setSource] = useState('Municipal');
  const [category, setCategory] = useState('Household');
  const [entryMode, setEntryMode] = useState<'direct' | 'meter'>('direct');
  const [label, setLabel] = useState('Daily Water Use');
  const [liters, setLiters] = useState('240');
  const [prevMeterM3, setPrevMeterM3] = useState('102.4');
  const [currMeterM3, setCurrMeterM3] = useState('102.7');

  useEffect(() => {
    dbGetAll<B8WaterLog>('environment').then((all) => setLogs(all.filter((x) => x.kind === 'b8_water_log').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd))));
  }, []);

  const totalL = logs.reduce((s, l) => s + l.liters, 0);
  const dailyL = logs.filter((l) => l.dateYmd === dateYmd).reduce((s, l) => s + l.liters, 0);
  const monthPrefix = dateYmd.slice(0, 7);
  const monthlyL = logs.filter((l) => l.dateYmd.startsWith(monthPrefix)).reduce((s, l) => s + l.liters, 0);
  const computedMeterL = Math.max(0, (Number(currMeterM3) - Number(prevMeterM3)) * 1000);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Water meters are NOT read automatically — enter daily direct volumes or manual previous/current meter readings locally.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <div className="flex gap-1.5">
              <button type="button" onClick={() => setEntryMode('direct')} className={`px-3 py-1 rounded border font-medium ${entryMode === 'direct' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Direct Litres</button>
              <button type="button" onClick={() => setEntryMode('meter')} className={`px-3 py-1 rounded border font-medium ${entryMode === 'meter' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Manual Meter Delta (m³)</button>
            </div>
            <span className="text-slate-500">Manual entry only (no live smart-meter sync)</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={source} onChange={(e) => setSource(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Municipal', 'Borewell', 'Rainwater', 'Canal', 'Other'].map((s) => <option key={s}>{s}</option>)}
            </select>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Household', 'Crop Irrigation', 'Livestock', 'Cleaning'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Activity / Meter Note" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            {entryMode === 'direct' ? (
              <input type="number" step="any" value={liters} onChange={(e) => setLiters(e.target.value)} placeholder="Litres" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            ) : (
              <div className="flex gap-1">
                <input type="number" step="any" value={prevMeterM3} onChange={(e) => setPrevMeterM3(e.target.value)} placeholder="Prev m³" title="Previous meter m³" className="w-1/2 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" step="any" value={currMeterM3} onChange={(e) => setCurrMeterM3(e.target.value)} placeholder="Curr m³" title="Current meter m³" className="w-1/2 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            )}
            <button
              type="button"
              onClick={async () => {
                const l = entryMode === 'direct' ? Number(liters) : computedMeterL;
                if (!(l >= 0) || !label.trim() || (entryMode === 'meter' && Number(currMeterM3) < Number(prevMeterM3))) return;
                const rec: B8WaterLog = {id: uid('b8wat'), kind: 'b8_water_log', dateYmd, source, category, label: label.trim(), liters: Number(l.toFixed(1))};
                await dbPut('environment', rec);
                setLogs((p) => [rec, ...p].sort((a, b) => b.dateYmd.localeCompare(a.dateYmd)));
              }}
              className="h-9 px-3 rounded bg-blue-600 text-white font-medium"
            >Log Usage</button>
          </div>
          {entryMode === 'meter' && (
            <div className="font-mono text-slate-500">Meter Delta Volume: <strong>{computedMeterL.toFixed(1)} L</strong> ({(computedMeterL / 1000).toFixed(3)} m³)</div>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Selected Day ({dateYmd})</div><div className="text-lg font-bold mt-0.5">{dailyL.toLocaleString()} L</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Month ({monthPrefix})</div><div className="text-lg font-bold mt-0.5">{monthlyL.toLocaleString()} L ({(monthlyL / 1000).toFixed(2)} m³)</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-center justify-between">
            <div><div className="text-slate-500">All Logged</div><div className="text-lg font-bold mt-0.5">{totalL.toLocaleString()} L</div></div>
            <button type="button" onClick={() => downloadText(['Date,Source,Category,Activity,Litres', ...logs.map((l) => `${l.dateYmd},"${l.source || 'Manual'}","${l.category || 'General'}","${l.label}",${l.liters}`)].join('\n'), 'water-usage.csv', 'text/csv')} className="text-blue-600 hover:underline font-sans">Export CSV</button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {logs.map((l) => (
            <div key={l.id} className="p-3 flex justify-between gap-2">
              <span><strong className="font-mono">{l.dateYmd}</strong> · {l.source || 'Manual'} / {l.category || 'General'} · {l.label} — <strong className="font-mono">{l.liters} L</strong></span>
              <button type="button" onClick={async () => { await dbDelete('environment', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600">Del</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

const WaterComparatorB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [labelA, setLabelA] = useState('Previous Month');
  const [litersA, setLitersA] = useState('9500');
  const [labelB, setLabelB] = useState('Current Month');
  const [litersB, setLitersB] = useState('7800');

  const a = Number(litersA), b = Number(litersB);
  const diff = b - a;
  const pct = a > 0 ? (diff / a) * 100 : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Period / Activity A<input value={labelA} onChange={(e) => setLabelA(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Volume A (L)<input type="number" step="any" value={litersA} onChange={(e) => setLitersA(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Period / Activity B<input value={labelB} onChange={(e) => setLabelB(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Volume B (L)<input type="number" step="any" value={litersB} onChange={(e) => setLitersB(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Difference (B − A)</div><div className="text-xl font-bold mt-1">{diff >= 0 ? `+${diff.toLocaleString()}` : diff.toLocaleString()} L</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Percentage Change</div><div className="text-xl font-bold mt-1">{pct >= 0 ? `+${pct.toFixed(1)}` : pct.toFixed(1)}%</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Status</div><div className="text-lg font-bold mt-1">{diff < 0 ? 'Water Saved' : diff > 0 ? 'Higher Consumption' : 'Unchanged'}</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #773 TREE PLANTING REGISTER, #774 PLANT GROWTH JOURNAL, #775 ENV JOURNAL
// =========================================================================
interface B8TreeRegisterEntry {
  id: string;
  kind: 'b8_tree_register';
  species: string;
  quantity: number;
  plantedDate: string;
  siteLabel: string;
  status: 'Thriving' | 'Establishing' | 'Needs Care' | 'Lost';
  notes?: string;
  updates?: Array<{date: string; note: string}>;
  photoDataUrl?: string;
}

const TreePlantingB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [trees, setTrees] = useState<B8TreeRegisterEntry[]>([]);
  const [species, setSpecies] = useState('');
  const [quantity, setQuantity] = useState('5');
  const [plantedDate, setPlantedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [siteLabel, setSiteLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [updateInputs, setUpdateInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    dbGetAll<B8TreeRegisterEntry>('environment').then((all) => setTrees(all.filter((x) => x.kind === 'b8_tree_register')));
  }, []);

  const totalCount = trees.reduce((s, t) => s + t.quantity, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Site labels and species are entered manually — no automatic plant identification or geolocation tracking. Uploaded photos are resized locally in your browser before IndexedDB storage.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2">
          <input value={species} onChange={(e) => setSpecies(e.target.value)} placeholder="Species (e.g. Neem, Oak)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="Qty" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="date" value={plantedDate} onChange={(e) => setPlantedDate(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={siteLabel} onChange={(e) => setSiteLabel(e.target.value)} placeholder="Manual site label" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <label className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer truncate">
            {photoDataUrl ? 'Photo Ready' : 'Local Photo'}
            <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhotoDataUrl(await resizePhotoFileToDataUrl(f)); }} />
          </label>
          <button
            type="button"
            onClick={async () => {
              if (!species.trim()) return;
              const rec: B8TreeRegisterEntry = {id: uid('b8tree'), kind: 'b8_tree_register', species: species.trim(), quantity: Math.max(1, Number(quantity) || 1), plantedDate, siteLabel: siteLabel.trim() || 'Main Site', status: 'Establishing', notes: notes.trim(), updates: [], photoDataUrl: photoDataUrl || undefined};
              await dbPut('environment', rec);
              setTrees((p) => [rec, ...p]);
              setSpecies(''); setSiteLabel(''); setNotes(''); setPhotoDataUrl('');
            }}
            className="h-9 px-3 rounded bg-emerald-600 text-white font-medium"
          >Add Entry</button>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Planting notes (soil prep, spacing, stake...)" className="sm:col-span-6 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="font-mono font-bold">Total Planted Across Register: {totalCount} trees ({trees.length} records)</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {trees.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex gap-3 items-start">
              {t.photoDataUrl && <img src={t.photoDataUrl} alt={t.species} className="w-16 h-16 object-cover rounded-lg shrink-0" />}
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="font-bold">{t.species} (×{t.quantity})</div>
                <div className="text-slate-500 font-mono">{t.plantedDate} · {t.siteLabel}</div>
                {t.notes && <div className="text-slate-600 dark:text-slate-300">{t.notes}</div>}
                <div className="flex items-center gap-2 pt-0.5">
                  <select value={t.status} onChange={async (e) => { const u = {...t, status: e.target.value as B8TreeRegisterEntry['status']}; await dbPut('environment', u); setTrees((p) => p.map((x) => (x.id === u.id ? u : x))); }} className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="Thriving">Thriving</option><option value="Establishing">Establishing</option><option value="Needs Care">Needs Care</option><option value="Lost">Lost</option>
                  </select>
                  <button type="button" onClick={async () => { await dbDelete('environment', t.id); setTrees((p) => p.filter((x) => x.id !== t.id)); }} className="ml-auto text-rose-600">Del</button>
                </div>
                <div className="flex gap-1">
                  <input value={updateInputs[t.id] || ''} onChange={(e) => setUpdateInputs((p) => ({...p, [t.id]: e.target.value}))} placeholder="Log care/survival update..." className="flex-1 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <button
                    type="button"
                    onClick={async () => {
                      const txt = (updateInputs[t.id] || '').trim();
                      if (!txt) return;
                      const u: B8TreeRegisterEntry = {...t, updates: [{date: new Date().toISOString().slice(0, 10), note: txt}, ...(t.updates || [])]};
                      await dbPut('environment', u);
                      setTrees((p) => p.map((x) => (x.id === u.id ? u : x)));
                      setUpdateInputs((p) => ({...p, [t.id]: ''}));
                    }}
                    className="h-7 px-2 rounded bg-slate-100 dark:bg-slate-800 font-medium"
                  >+ Update</button>
                </div>
                {t.updates && t.updates.length > 0 && (
                  <div className="pl-2 border-l-2 border-emerald-500 text-[11px] font-mono space-y-0.5">
                    {t.updates.slice(0, 3).map((u, idx) => <div key={idx}>{u.date}: {u.note}</div>)}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface B8PlantJournalEntry {
  id: string;
  kind: 'b8_plant_journal';
  plantName: string;
  plantingDate?: string;
  treeId?: string;
  dateYmd: string;
  heightCm: number;
  spreadCm: number;
  wateringNotes?: string;
  fertilizerNotes?: string;
  notes: string;
  photoDataUrl?: string;
}

const PlantGrowthJournalB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [entries, setEntries] = useState<B8PlantJournalEntry[]>([]);
  const [trees, setTrees] = useState<B8TreeRegisterEntry[]>([]);
  const [plantName, setPlantName] = useState('Backyard Olive');
  const [plantingDate, setPlantingDate] = useState('');
  const [treeId, setTreeId] = useState('');
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const [heightCm, setHeightCm] = useState('45');
  const [spreadCm, setSpreadCm] = useState('28');
  const [wateringNotes, setWateringNotes] = useState('');
  const [fertilizerNotes, setFertilizerNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [comparePlant, setComparePlant] = useState('');

  useEffect(() => {
    dbGetAll<B8PlantJournalEntry | B8TreeRegisterEntry>('environment').then((all) => {
      const pj = all.filter((x): x is B8PlantJournalEntry => x.kind === 'b8_plant_journal').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd));
      setEntries(pj);
      if (pj[0] && !comparePlant) setComparePlant(pj[0].plantName);
      setTrees(all.filter((x): x is B8TreeRegisterEntry => x.kind === 'b8_tree_register'));
    });
  }, []);

  const plantNames = useMemo(() => Array.from(new Set(entries.map((e) => e.plantName))), [entries]);
  const selectedPlantHistory = useMemo(() => {
    const target = comparePlant || plantNames[0] || '';
    if (!target) return [];
    return entries.filter((e) => e.plantName === target).sort((a, b) => a.dateYmd.localeCompare(b.dateYmd));
  }, [entries, comparePlant, plantNames]);
  const photoTimeline = selectedPlantHistory.filter((e) => Boolean(e.photoDataUrl));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Track plant height/spread measurements, planting dates, watering/fertilizer notes, and side-by-side Earliest vs Latest local photos. Optionally link to Tree Planting Register (#773) entries.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2">
          <input value={plantName} onChange={(e) => setPlantName(e.target.value)} placeholder="Plant name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={treeId} onChange={(e) => { setTreeId(e.target.value); const found = trees.find((t) => t.id === e.target.value); if (found) { setPlantName(`${found.species} (${found.siteLabel})`); setPlantingDate(found.plantedDate); } }} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="">Standalone plant</option>
            {trees.map((t) => <option key={t.id} value={t.id}>Link: {t.species} ({t.siteLabel})</option>)}
          </select>
          <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} title="Observation date" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="number" step="any" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} placeholder="Height cm" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="number" step="any" value={spreadCm} onChange={(e) => setSpreadCm(e.target.value)} placeholder="Spread cm" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <label className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer">{photoDataUrl ? 'Photo Ready' : 'Progress Photo'}<input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhotoDataUrl(await resizePhotoFileToDataUrl(f)); }} /></label>
          <input type="date" value={plantingDate} onChange={(e) => setPlantingDate(e.target.value)} title="Planting date (optional)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={wateringNotes} onChange={(e) => setWateringNotes(e.target.value)} placeholder="Watering schedule/note" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={fertilizerNotes} onChange={(e) => setFertilizerNotes(e.target.value)} placeholder="Fertilizer note" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="General pruning / health note" className="col-span-2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={async () => {
              if (!plantName.trim()) return;
              const rec: B8PlantJournalEntry = {id: uid('b8pg'), kind: 'b8_plant_journal', plantName: plantName.trim(), plantingDate: plantingDate || undefined, treeId: treeId || undefined, dateYmd, heightCm: Number(heightCm) || 0, spreadCm: Number(spreadCm) || 0, wateringNotes: wateringNotes.trim() || undefined, fertilizerNotes: fertilizerNotes.trim() || undefined, notes: notes.trim(), photoDataUrl: photoDataUrl || undefined};
              await dbPut('environment', rec);
              setEntries((p) => [rec, ...p].sort((a, b) => b.dateYmd.localeCompare(a.dateYmd)));
              setComparePlant(rec.plantName);
              setNotes(''); setWateringNotes(''); setFertilizerNotes(''); setPhotoDataUrl('');
            }}
            className="h-9 px-3 rounded bg-blue-600 text-white font-medium"
          >Log Growth</button>
        </div>

        {plantNames.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-sm">Growth History &amp; Side-by-Side Comparison</div>
              <select value={comparePlant || plantNames[0]} onChange={(e) => setComparePlant(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {plantNames.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            {selectedPlantHistory.length > 0 && (
              <div className="font-mono text-slate-600 dark:text-slate-300">
                Entries: <strong>{selectedPlantHistory.length}</strong> · Height: <strong>{selectedPlantHistory[0].heightCm} cm → {selectedPlantHistory[selectedPlantHistory.length - 1].heightCm} cm</strong> ({(selectedPlantHistory[selectedPlantHistory.length - 1].heightCm - selectedPlantHistory[0].heightCm >= 0 ? '+' : '')}{(selectedPlantHistory[selectedPlantHistory.length - 1].heightCm - selectedPlantHistory[0].heightCm).toFixed(1)} cm)
              </div>
            )}
            {photoTimeline.length >= 2 && (
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2 space-y-1">
                  <div className="font-mono text-[11px] text-slate-500">Earliest Photo ({photoTimeline[0].dateYmd} · {photoTimeline[0].heightCm} cm)</div>
                  <img src={photoTimeline[0].photoDataUrl} alt="Earliest plant photo" className="w-full h-36 object-cover rounded" />
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2 space-y-1">
                  <div className="font-mono text-[11px] text-slate-500">Latest Photo ({photoTimeline[photoTimeline.length - 1].dateYmd} · {photoTimeline[photoTimeline.length - 1].heightCm} cm)</div>
                  <img src={photoTimeline[photoTimeline.length - 1].photoDataUrl} alt="Latest plant photo" className="w-full h-36 object-cover rounded" />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="space-y-2">
          {entries.map((e) => (
            <div key={e.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex gap-3 items-start">
              {e.photoDataUrl && <img src={e.photoDataUrl} alt={e.plantName} className="w-16 h-16 object-cover rounded shrink-0" />}
              <div className="flex-1">
                <div className="font-bold">{e.plantName} · <span className="font-mono">{e.dateYmd}</span> {e.plantingDate && <span className="font-normal text-slate-400">(Planted {e.plantingDate})</span>}</div>
                <div className="font-mono text-slate-600 dark:text-slate-300">Height: {e.heightCm} cm · Spread: {e.spreadCm} cm</div>
                {(e.wateringNotes || e.fertilizerNotes || e.notes) && (
                  <div className="text-slate-500 mt-0.5">
                    {[e.wateringNotes && `Water: ${e.wateringNotes}`, e.fertilizerNotes && `Fertilizer: ${e.fertilizerNotes}`, e.notes].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
              <button type="button" onClick={async () => { await dbDelete('environment', e.id); setEntries((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-600">Del</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface B8EnvJournalEntry {
  id: string;
  kind: 'b8_env_journal';
  dateYmd: string;
  category: 'Weather' | 'Rainfall' | 'Wind' | 'Water Quality' | 'Wildlife' | 'Farm Field';
  observation: string;
  metric: string;
  tempC?: string;
  rainfallMm?: string;
  windNote?: string;
  cloudNote?: string;
  locationNote?: string;
}

const EnvObservationJournalB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [entries, setEntries] = useState<B8EnvJournalEntry[]>([]);
  const [linkedCounts, setLinkedCounts] = useState({moisture: 0, compost: 0, water: 0, trees: 0});
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<B8EnvJournalEntry['category']>('Weather');
  const [observation, setObservation] = useState('');
  const [metric, setMetric] = useState('');
  const [tempC, setTempC] = useState('');
  const [rainfallMm, setRainfallMm] = useState('');
  const [windNote, setWindNote] = useState('');
  const [cloudNote, setCloudNote] = useState('');
  const [locationNote, setLocationNote] = useState('');
  const [filterCat, setFilterCat] = useState('All');
  const [filterDate, setFilterDate] = useState('');

  useEffect(() => {
    dbGetAll<{id: string; kind: string; dateYmd?: string}>('environment').then((all) => {
      setEntries(all.filter((x): x is B8EnvJournalEntry => x.kind === 'b8_env_journal').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd)));
      setLinkedCounts({
        moisture: all.filter((x) => x.kind === 'b8_soil_moisture').length,
        compost: all.filter((x) => x.kind === 'b8_compost_batch').length,
        water: all.filter((x) => x.kind === 'b8_water_log').length,
        trees: all.filter((x) => x.kind === 'b8_tree_register').length,
      });
    });
  }, []);

  const filtered = entries.filter((e) => (filterCat === 'All' || e.category === filterCat) && (!filterDate || e.dateYmd === filterDate));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Log manual weather, rainfall, wind, cloud cover, and site observations alongside connected Soil Moisture (#764), Compost (#766), Water (#771), and Tree (#773) agricultural records. Manual locations only (no geolocation).">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={category} onChange={(e) => setCategory(e.target.value as B8EnvJournalEntry['category'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Weather', 'Rainfall', 'Wind', 'Water Quality', 'Wildlife', 'Farm Field'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <input value={observation} onChange={(e) => setObservation(e.target.value)} placeholder="Field observation..." className="sm:col-span-2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={metric} onChange={(e) => setMetric(e.target.value)} placeholder="Summary metric (e.g. 14mm)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <input value={tempC} onChange={(e) => setTempC(e.target.value)} placeholder="Temp (°C)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={rainfallMm} onChange={(e) => setRainfallMm(e.target.value)} placeholder="Rainfall (mm)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={windNote} onChange={(e) => setWindNote(e.target.value)} placeholder="Wind speed/dir" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={cloudNote} onChange={(e) => setCloudNote(e.target.value)} placeholder="Cloud cover" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={locationNote} onChange={(e) => setLocationNote(e.target.value)} placeholder="Manual site/plot label" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={async () => {
                if (!observation.trim()) return;
                const rec: B8EnvJournalEntry = {id: uid('b8ej'), kind: 'b8_env_journal', dateYmd, category, observation: observation.trim(), metric: metric.trim(), tempC: tempC.trim() || undefined, rainfallMm: rainfallMm.trim() || undefined, windNote: windNote.trim() || undefined, cloudNote: cloudNote.trim() || undefined, locationNote: locationNote.trim() || undefined};
                await dbPut('environment', rec);
                setEntries((p) => [rec, ...p].sort((a, b) => b.dateYmd.localeCompare(a.dateYmd)));
                setObservation(''); setMetric(''); setTempC(''); setRainfallMm(''); setWindNote(''); setCloudNote('');
              }}
              className="h-8 px-3 rounded bg-blue-600 text-white font-medium"
            >Log Observation</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap gap-3 items-center justify-between">
          <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
            Connected Agricultural Records — Soil Moisture (#764): <strong>{linkedCounts.moisture}</strong> · Compost Batches (#766): <strong>{linkedCounts.compost}</strong> · Water Logs (#771): <strong>{linkedCounts.water}</strong> · Tree Register (#773): <strong>{linkedCounts.trees}</strong>
          </div>
          <div className="flex gap-2 items-center">
            <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['All', 'Weather', 'Rainfall', 'Wind', 'Water Quality', 'Wildlife', 'Farm Field'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {filtered.length === 0 && <div className="p-4 text-slate-500">No field observations match current filter.</div>}
          {filtered.map((e) => (
            <div key={e.id} className="p-3 flex justify-between gap-2">
              <div className="space-y-0.5">
                <div><strong className="font-mono">{e.dateYmd}</strong> · <span className="font-semibold">{e.category}</span> {e.locationNote && `· ${e.locationNote}`} — {e.observation} {e.metric && <span className="font-mono text-blue-600">({e.metric})</span>}</div>
                {(e.tempC || e.rainfallMm || e.windNote || e.cloudNote) && (
                  <div className="text-[11px] font-mono text-slate-500">
                    {[e.tempC && `${e.tempC}°C`, e.rainfallMm && `${e.rainfallMm}mm rain`, e.windNote && `Wind: ${e.windNote}`, e.cloudNote && `Clouds: ${e.cloudNote}`].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
              <button type="button" onClick={async () => { await dbDelete('environment', e.id); setEntries((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-600">Del</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch08AgriPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b8-764': return <SoilMoistureLogB8Tool {...props} />;
    case 'b8-765': return <CompostMixB8Tool {...props} />;
    case 'b8-766': return <CompostBatchB8Tool {...props} />;
    case 'b8-767': return <CarbonFootprintB8Tool {...props} />;
    case 'b8-768': return <TransportEmissionB8Tool {...props} />;
    case 'b8-769': return <WasteTrackerB8Tool {...props} />;
    case 'b8-770': return <WasteSortingB8Tool {...props} />;
    case 'b8-771': return <WaterTrackerB8Tool {...props} />;
    case 'b8-772': return <WaterComparatorB8Tool {...props} />;
    case 'b8-773': return <TreePlantingB8Tool {...props} />;
    case 'b8-774': return <PlantGrowthJournalB8Tool {...props} />;
    case 'b8-775': return <EnvObservationJournalB8Tool {...props} />;
    default: return null;
  }
}
