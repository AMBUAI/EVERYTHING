import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle, CalendarPlus, Compass, Download, ExternalLink, Flame, Mountain, RotateCcw, Upload,
} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  buildCsv,
  buildSimpleIcs,
  computeNextDueDateYmd,
  createSharedReminder,
  pushSharedExpense,
  readFileAsDataUrlSafe,
  todayYmd,
} from '../suite17-health/batch12PetEngines';
import {
  analyseGpxTrack,
  CAMPFIRE_AUTHORITIES,
  cloneGpxTrack,
  joinGpxSegments,
  makeOutdoorId,
  parseGpxXml,
  planTentCapacity,
  removeGpxPoint,
  serializeGpx11,
  splitGpxSegment,
  type GpxTrack,
} from './batch12OutdoorEngines';

const SAMPLE_GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Sample Trail">
  <metadata><name>Ridge Loop Trail</name><desc>Sample demonstration track</desc></metadata>
  <trk><name>Ridge Loop Trail</name>
    <trkseg>
      <trkpt lat="44.2700" lon="-71.3030"><ele>1120</ele><time>2026-08-15T08:00:00Z</time></trkpt>
      <trkpt lat="44.2745" lon="-71.2980"><ele>1285</ele><time>2026-08-15T08:25:00Z</time></trkpt>
      <trkpt lat="44.2790" lon="-71.2925"><ele>1490</ele><time>2026-08-15T09:00:00Z</time></trkpt>
      <trkpt lat="44.2755" lon="-71.2870"><ele>1360</ele><time>2026-08-15T09:30:00Z</time></trkpt>
      <trkpt lat="44.2702" lon="-71.2915"><ele>1140</ele><time>2026-08-15T10:05:00Z</time></trkpt>
    </trkseg>
  </trk>
</gpx>`;

// #1126 Camping Trip Planner
interface CampTrip {
  id: string;
  kind: 'b12_out_camp_trip';
  title: string;
  destination?: string;
  campsite: string;
  transport?: string;
  permitRef: string;
  startYmd: string;
  endYmd: string;
  campers: string;
  budgetAmount: string;
  notes: string;
}

const CampingTripPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [trips, setTrips] = useState<CampTrip[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [campsite, setCampsite] = useState('');
  const [transport, setTransport] = useState('');
  const [permitRef, setPermitRef] = useState('');
  const [startYmd, setStartYmd] = useState(todayYmd);
  const [endYmd, setEndYmd] = useState(todayYmd);
  const [campers, setCampers] = useState('');
  const [budgetAmount, setBudgetAmount] = useState('180');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<CampTrip>('toolState').then((all) => setTrips(all.filter((x) => x.kind === 'b12_out_camp_trip')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setTitle('');
    setDestination('');
    setCampsite('');
    setTransport('');
    setPermitRef('');
    setStartYmd(todayYmd());
    setEndYmd(todayYmd());
    setCampers('');
    setBudgetAmount('180');
    setNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Camping Trip' : 'Plan Camping Trip'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Trip name *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Park / Destination region" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={campsite} onChange={(e) => setCampsite(e.target.value)} placeholder="Campground / Loop / Site #" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={transport} onChange={(e) => setTransport(e.target.value)} placeholder="Transport (Car, Hike-in, Van)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={permitRef} onChange={(e) => setPermitRef(e.target.value)} placeholder="Reservation / Permit #" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <label>Check-in<input type="date" value={startYmd} onChange={(e) => setStartYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Check-out<input type="date" value={endYmd} onChange={(e) => setEndYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Est. Budget ($)<input type="number" step="0.01" value={budgetAmount} onChange={(e) => setBudgetAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={campers} onChange={(e) => setCampers(e.target.value)} placeholder="Campers (comma separated)" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Arrival / gate code / notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!title.trim()) { setErr('Trip name is required.'); return; }
              if (endYmd < startYmd) { setErr('Check-out date cannot be before check-in date.'); return; }
              setErr('');
              const rec: CampTrip = {id: editingId || makeOutdoorId('ctrp'), kind: 'b12_out_camp_trip', title: title.trim(), destination: destination.trim(), campsite: campsite.trim(), transport: transport.trim(), permitRef: permitRef.trim(), startYmd, endYmd, campers: campers.trim(), budgetAmount, notes: notes.trim()};
              await dbPut('toolState', rec);
              setTrips((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Trip' : 'Save Trip'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="space-y-2.5">
          {trips.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No camping trips planned yet.</div>}
          {trips.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-start gap-2">
              <div className="space-y-1">
                <div><strong className="text-sm">{t.title}</strong> · <span className="font-mono">{t.startYmd} → {t.endYmd}</span></div>
                <div className="text-slate-600 dark:text-slate-300">{t.destination ? `${t.destination} · ` : ''}{t.campsite || 'Site TBD'}{t.transport ? ` · ${t.transport}` : ''}{t.permitRef ? ` · Permit: ${t.permitRef}` : ''} · Budget: <strong>${t.budgetAmount}</strong></div>
                {t.campers && <div className="text-slate-500">Campers: {t.campers}</div>}
              </div>
              <div className="flex flex-wrap gap-1.5 items-center">
                <button type="button" onClick={() => downloadText(buildSimpleIcs(`Camping: ${t.title}`, t.startYmd, '14:00', `${t.campsite} (${t.permitRef})`), `camping-${t.startYmd}.ics`, 'text/calendar;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">.ics</button>
                <button type="button" onClick={async () => {
                  const amt = Number(t.budgetAmount);
                  if (amt > 0) await pushSharedExpense({dateYmd: t.startYmd, category: 'Outdoor & Camping', amount: amt, description: `Camping: ${t.title}`});
                  showToast('Synced trip budget to Expenses (#448)', 'success');
                }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-blue-600">Sync Expense (#448)</button>
                <button type="button" onClick={() => {
                  setEditingId(t.id); setTitle(t.title); setDestination(t.destination || ''); setCampsite(t.campsite);
                  setTransport(t.transport || ''); setPermitRef(t.permitRef); setStartYmd(t.startYmd); setEndYmd(t.endYmd);
                  setCampers(t.campers); setBudgetAmount(t.budgetAmount); setNotes(t.notes);
                }} className="text-blue-600 hover:underline px-1">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', t.id); setTrips((p) => p.filter((x) => x.id !== t.id)); }} className="text-rose-600 hover:underline px-1">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1127 Camping Gear Checklist
const GEAR_CATS = ['Shelter', 'Sleeping', 'Cooking', 'Lighting', 'Personal Equipment', 'Clothing', 'Safety', 'Navigation', 'Hygiene', 'Tools'] as const;
interface CampGearItem { id: string; kind: 'b12_out_gear'; tripLabel?: string; category: string; name: string; qty: number; packed: boolean; }

const GEAR_TEMPLATES: Record<string, Array<[string, string, number]>> = {
  'Weekend Car Camp': [
    ['Shelter', 'Tent, stakes & ground tarp', 1],
    ['Sleeping', 'Sleeping bag & insulated pad', 2],
    ['Cooking', 'Two-burner stove & fuel canister', 1],
    ['Lighting', 'Headlamp & tent lantern', 2],
    ['Safety', 'First-aid kit & whistle', 1],
    ['Hygiene', 'Biodegradable soap & towel', 1],
  ],
  'Backpacking Light': [
    ['Shelter', 'Ultralight tent / trekking poles', 1],
    ['Sleeping', 'Quilt & inflatable R-value pad', 1],
    ['Cooking', 'Backpacking stove & titanium pot', 1],
    ['Navigation', 'Topographic map & baseplate compass', 1],
    ['Personal Equipment', 'Water filter + emergency bivvy', 1],
  ],
};

const CampingGearChecklistTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<CampGearItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tripLabel, setTripLabel] = useState('');
  const [category, setCategory] = useState<string>('Shelter');
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [catFilter, setCatFilter] = useState('All');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<CampGearItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b12_out_gear')));
  }, []);

  const visible = items.filter((i) => catFilter === 'All' || i.category === catFilter);
  const packedCount = items.filter((i) => i.packed).length;
  const pct = items.length ? Math.round((packedCount / items.length) * 100) : 0;

  const clearForm = () => {
    setEditingId(null);
    setName('');
    setQty('1');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <span className="font-bold text-sm">Readiness: {packedCount}/{items.length} ({pct}%)</span>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(GEAR_TEMPLATES).map(([tName, rows]) => (
                <button key={tName} type="button" onClick={async () => {
                  const created: CampGearItem[] = [];
                  for (const [c, n, q] of rows) {
                    const it: CampGearItem = {id: makeOutdoorId('gear'), kind: 'b12_out_gear', tripLabel: tripLabel.trim() || tName, category: c, name: n, qty: q, packed: false};
                    await dbPut('toolState', it);
                    created.push(it);
                  }
                  setItems((p) => [...created, ...p]);
                }} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 font-medium">+ {tName}</button>
              ))}
              <button type="button" onClick={() => downloadText(buildCsv(['Trip', 'Category', 'Item', 'Qty', 'Packed'], items.map((g) => [g.tripLabel || '', g.category, g.name, g.qty, g.packed ? 'Yes' : 'No'])), 'camping-gear.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
              <button type="button" onClick={() => downloadText(items.map((g) => `[${g.packed ? 'X' : ' '}] (${g.category}) ${g.name} x${g.qty}${g.tripLabel ? ` [${g.tripLabel}]` : ''}`).join('\n'), 'camping-gear.txt')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export TXT</button>
            </div>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-emerald-600" style={{width: `${pct}%`}} /></div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-1">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {GEAR_CATS.map((c) => <option key={c}>{c}</option>)}
            </select>
            <input value={tripLabel} onChange={(e) => setTripLabel(e.target.value)} placeholder="Trip label (optional)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Gear item *" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1.5">
              <input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="w-16 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={async () => {
                if (!name.trim()) { setErr('Gear item name is required.'); return; }
                setErr('');
                const existing = items.find((x) => x.id === editingId);
                const it: CampGearItem = {id: editingId || makeOutdoorId('gear'), kind: 'b12_out_gear', tripLabel: tripLabel.trim() || undefined, category, name: name.trim(), qty: Math.max(1, Number(qty) || 1), packed: existing?.packed || false};
                await dbPut('toolState', it);
                setItems((p) => (editingId ? p.map((x) => (x.id === it.id ? it : x)) : [it, ...p]));
                clearForm();
              }} className="flex-1 h-9 px-3 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Save' : 'Add'}</button>
              {editingId && <button type="button" onClick={clearForm} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700">×</button>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['All', ...GEAR_CATS].map((c) => (
            <button key={c} type="button" onClick={() => setCatFilter(c)} className={`px-2.5 py-1 rounded-lg border ${catFilter === c ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{c}</button>
          ))}
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {visible.length === 0 && <div className="p-4 text-slate-500">No camping gear items yet. Load a template or add gear above.</div>}
          {visible.map((g) => (
            <div key={g.id} className="p-3 flex justify-between items-center gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={g.packed} onChange={async () => { const u = {...g, packed: !g.packed}; await dbPut('toolState', u); setItems((p) => p.map((x) => (x.id === u.id ? u : x))); }} />
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">{g.category}</span>
                <span className={g.packed ? 'line-through text-slate-400' : ''}>{g.name} (×{g.qty}){g.tripLabel ? ` · ${g.tripLabel}` : ''}</span>
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setEditingId(g.id); setCategory(g.category); setTripLabel(g.tripLabel || ''); setName(g.name); setQty(String(g.qty)); }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', g.id); setItems((p) => p.filter((x) => x.id !== g.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1128 Tent Capacity Planner
const TentCapacityPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [adults, setAdults] = useState('2');
  const [children, setChildren] = useState('1');
  const [pets, setPets] = useState('0');
  const [statedBerth, setStatedBerth] = useState('4');
  const [floorWidthCm, setFloorWidthCm] = useState('240');
  const [floorLengthCm, setFloorLengthCm] = useState('215');
  const [padWidthCm, setPadWidthCm] = useState('63');
  const [storeGearInside, setStoreGearInside] = useState(true);

  const res = planTentCapacity({
    adults: Math.max(0, Number(adults) || 0),
    children: Math.max(0, Number(children) || 0),
    pets: Math.max(0, Number(pets) || 0),
    statedBerth: Math.max(1, Number(statedBerth) || 1),
    floorWidthCm: Math.max(50, Number(floorWidthCm) || 200),
    floorLengthCm: Math.max(50, Number(floorLengthCm) || 200),
    padWidthCm: Math.max(30, Number(padWidthCm) || 60),
    storeGearInside,
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Planning estimator only — tapered walls, vestibule geometry, and cold-weather bags reduce usable floor space. Verify exact manufacturer floorplans; no comfort or safety guarantee is implied.
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Adults<input type="number" min={0} value={adults} onChange={(e) => setAdults(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Children<input type="number" min={0} value={children} onChange={(e) => setChildren(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Pets<input type="number" min={0} value={pets} onChange={(e) => setPets(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Stated Tent Berth (P)<input type="number" min={1} value={statedBerth} onChange={(e) => setStatedBerth(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Floor Width (cm)<input type="number" min={50} value={floorWidthCm} onChange={(e) => setFloorWidthCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Floor Length (cm)<input type="number" min={50} value={floorLengthCm} onChange={(e) => setFloorLengthCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Sleeping Pad Width (cm)<input type="number" min={30} value={padWidthCm} onChange={(e) => setPadWidthCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="flex items-center gap-2 pt-5 cursor-pointer"><input type="checkbox" checked={storeGearInside} onChange={(e) => setStoreGearInside(e.target.checked)} /> Store packs inside tent</label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Target Comfort Rating</div><div className="text-xl font-bold mt-1">{res.recommendedMinBerth}P Tent</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Pad Bays Across Floor</div><div className="text-xl font-bold mt-1">{res.padColumns} pads ({res.usableWidthCm} cm)</div></div>
          <div className={`rounded-xl border p-3.5 ${res.fitsByStatedBerth ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200' : 'border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'}`}>
            <div>Fit Estimate</div>
            <div className="text-sm font-bold mt-1">{res.fitsByStatedBerth ? 'Comfortable Match' : 'Tight / Consider Larger Tent'}</div>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="font-medium mb-2">{res.summary}</p>
          <div className="border-2 border-dashed border-slate-400 rounded-lg p-3 flex gap-2 overflow-x-auto bg-slate-50 dark:bg-slate-950">
            {Array.from({length: Math.max(1, res.padColumns)}).map((_, idx) => (
              <div key={idx} className="w-16 h-24 rounded bg-blue-100 dark:bg-blue-900/50 border border-blue-400 flex items-center justify-center font-mono font-bold shrink-0">Pad {idx + 1}</div>
            ))}
            {storeGearInside && <div className="w-14 h-24 rounded bg-amber-100 dark:bg-amber-900/40 border border-amber-400 flex items-center justify-center font-mono text-[10px] shrink-0">Gear Zone</div>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1129 Camping Space Planner
interface CampPlotBlock { id: string; label: string; kind: string; gx: number; gy: number; w: number; h: number; color: string; }

const CampingSpacePlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [blocks, setBlocks] = useState<CampPlotBlock[]>([
    {id: 'blk_1', label: 'Main Tent', kind: 'Tent', gx: 1, gy: 1, w: 3, h: 2, color: '#2563eb'},
    {id: 'blk_2', label: 'Cook / Stove', kind: 'Cooking', gx: 6, gy: 2, w: 2, h: 2, color: '#ea580c'},
    {id: 'blk_3', label: 'Vehicle', kind: 'Vehicle', gx: 0, gy: 5, w: 3, h: 2, color: '#475569'},
  ]);
  const [selectedId, setSelectedId] = useState('blk_1');
  const [newLabel, setNewLabel] = useState('Seating Circle');
  const [newKind, setNewKind] = useState('Seating');
  const [dragId, setDragId] = useState<string | null>(null);
  const [err, setErr] = useState('');

  const selected = blocks.find((b) => b.id === selectedId);
  const gridCols = 10;
  const gridRows = 8;

  const updateSelected = (patch: Partial<CampPlotBlock>) => {
    if (!selected) return;
    setBlocks((p) => p.map((b) => (b.id === selected.id ? {...b, ...patch} : b)));
  };

  const moveBlockToCell = (blockId: string, cellX: number, cellY: number) => {
    setBlocks((p) => p.map((b) => {
      if (b.id !== blockId) return b;
      const gx = Math.max(0, Math.min(gridCols - b.w, cellX));
      const gy = Math.max(0, Math.min(gridRows - b.h, cellY));
      return {...b, gx, gy};
    }));
  };

  const buildPlotSvg = () => {
    const rects = blocks.map((b) => {
      const x = b.gx * 50 + 10;
      const y = b.gy * 50 + 10;
      const w = b.w * 50 - 4;
      const h = b.h * 50 - 4;
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${b.color}" fill-opacity="0.85" stroke="#0f172a"/><text x="${x + w / 2}" y="${y + h / 2}" font-family="sans-serif" font-size="11" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${b.label.replace(/[<>&]/g, '')}</text>`;
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="420" viewBox="0 0 520 420"><rect width="520" height="420" fill="#f8fafc"/>${rects}</svg>`;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Visual campsite diagram only — click any grid cell or drag blocks to reposition, and observe local fire-ring clearance, wind direction, slope/drainage, and park rules on arrival.
        </div>
        {err && <div className="text-rose-600">{err}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
            <div
              onClick={(e) => {
                if (!selected || e.target !== e.currentTarget) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const cx = Math.floor((e.clientX - rect.left) / 50);
                const cy = Math.floor((e.clientY - rect.top) / 50);
                moveBlockToCell(selected.id, cx, cy);
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!dragId) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const cx = Math.floor((e.clientX - rect.left) / 50);
                const cy = Math.floor((e.clientY - rect.top) / 50);
                moveBlockToCell(dragId, cx, cy);
                setDragId(null);
              }}
              className="relative bg-emerald-50/70 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg cursor-crosshair"
              style={{width: 500, height: 400, backgroundImage: 'linear-gradient(to right, rgba(148,163,184,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.2) 1px, transparent 1px)', backgroundSize: '50px 50px'}}
            >
              {blocks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  draggable
                  onDragStart={() => { setDragId(b.id); setSelectedId(b.id); }}
                  onClick={(e) => { e.stopPropagation(); setSelectedId(b.id); }}
                  style={{left: b.gx * 50, top: b.gy * 50, width: b.w * 50, height: b.h * 50, backgroundColor: b.color}}
                  className={`absolute rounded-lg text-white font-bold p-1 flex flex-col items-center justify-center shadow transition-all cursor-grab ${selectedId === b.id ? 'ring-2 ring-amber-400 ring-offset-1' : 'opacity-90'}`}
                >
                  <span className="truncate max-w-full">{b.label}</span>
                  <span className="text-[10px] font-mono opacity-80">{b.w}×{b.h}m</span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="font-bold text-sm">Add &amp; Position Zone</h3>
            <div className="flex gap-1.5">
              <select value={newKind} onChange={(e) => setNewKind(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option>Tent</option><option>Cooking</option><option>Seating</option><option>Storage</option><option>Vehicle</option><option>Custom</option>
              </select>
              <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" onClick={() => {
                const colMap: Record<string, string> = {Tent: '#2563eb', Cooking: '#ea580c', Seating: '#059669', Storage: '#7c3aed', Vehicle: '#475569', Custom: '#0891b2'};
                const b: CampPlotBlock = {id: makeOutdoorId('blk'), label: newLabel.trim() || newKind, kind: newKind, gx: 3, gy: 3, w: 2, h: 2, color: colMap[newKind] || '#0891b2'};
                setBlocks((p) => [...p, b]);
                setSelectedId(b.id);
              }} className="h-8 px-2.5 rounded bg-blue-600 text-white font-semibold">Add</button>
            </div>

            {selected && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold">Selected: {selected.label}</div>
                <input value={selected.label} onChange={(e) => updateSelected({label: e.target.value})} placeholder="Block label" className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <div className="grid grid-cols-2 gap-1.5">
                  <label>Width (m)<input type="number" min={1} max={gridCols - selected.gx} value={selected.w} onChange={(e) => updateSelected({w: Math.max(1, Math.min(gridCols - selected.gx, Number(e.target.value) || 1))})} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                  <label>Length (m)<input type="number" min={1} max={gridRows - selected.gy} value={selected.h} onChange={(e) => updateSelected({h: Math.max(1, Math.min(gridRows - selected.gy, Number(e.target.value) || 1))})} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button type="button" onClick={() => updateSelected({gx: Math.max(0, selected.gx - 1)})} className="py-1.5 rounded border border-slate-300 dark:border-slate-700">← Left</button>
                  <button type="button" onClick={() => updateSelected({gx: Math.min(gridCols - selected.w, selected.gx + 1)})} className="py-1.5 rounded border border-slate-300 dark:border-slate-700">Right →</button>
                  <button type="button" onClick={() => updateSelected({gy: Math.max(0, selected.gy - 1)})} className="py-1.5 rounded border border-slate-300 dark:border-slate-700">↑ Up</button>
                  <button type="button" onClick={() => updateSelected({gy: Math.min(gridRows - selected.h, selected.gy + 1)})} className="py-1.5 rounded border border-slate-300 dark:border-slate-700">Down ↓</button>
                  <button type="button" onClick={() => updateSelected({w: Math.min(gridCols - selected.gx, selected.h), h: Math.min(gridRows - selected.gy, selected.w)})} className="py-1.5 rounded border border-slate-300 dark:border-slate-700">Rotate 90°</button>
                  <button type="button" onClick={() => { setBlocks((p) => p.filter((x) => x.id !== selected.id)); setSelectedId(''); }} className="py-1.5 rounded border border-rose-300 text-rose-600">Remove</button>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => downloadText(buildPlotSvg(), 'campsite-layout.svg', 'image/svg+xml')} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export SVG</button>
              <button type="button" onClick={() => downloadText(JSON.stringify(blocks, null, 2), 'campsite-layout.json', 'application/json')} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
              <label className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">
                Import JSON
                <input type="file" accept=".json,application/json" className="hidden" onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const data = JSON.parse(await f.text()) as CampPlotBlock[];
                    if (!Array.isArray(data)) throw new Error('Invalid layout JSON array.');
                    setErr('');
                    setBlocks(data);
                    if (data[0]) setSelectedId(data[0].id);
                  } catch (ex) {
                    setErr(ex instanceof Error ? ex.message : 'Failed to import layout JSON.');
                  }
                }} />
              </label>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1130 Camping Meal Planner
interface CampMealItem { id: string; kind: 'b12_out_meal'; dayNum: number; slot: string; dishName: string; method: string; ingredientsCsv: string; mealNotes?: string; prepNotes?: string; }

const CampingMealPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [meals, setMeals] = useState<CampMealItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [campersCount, setCampersCount] = useState('4');
  const [daysCount, setDaysCount] = useState('3');
  const [dayNum, setDayNum] = useState('1');
  const [slot, setSlot] = useState('Dinner');
  const [dishName, setDishName] = useState('');
  const [method, setMethod] = useState('Camp Stove');
  const [ingredientsCsv, setIngredientsCsv] = useState('');
  const [mealNotes, setMealNotes] = useState('');
  const [prepNotes, setPrepNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<CampMealItem>('toolState').then((all) => setMeals(all.filter((x) => x.kind === 'b12_out_meal')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setDishName('');
    setIngredientsCsv('');
    setMealNotes('');
    setPrepNotes('');
    setErr('');
  };

  const combinedIngredients = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of meals) {
      for (const raw of m.ingredientsCsv.split(',').map((s) => s.trim()).filter(Boolean)) {
        map.set(raw, (map.get(raw) || 0) + 1);
      }
    }
    return Array.from(map.entries());
  }, [meals]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Camp Meal' : 'Add Camp Meal'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <label>Campers<input type="number" min={1} value={campersCount} onChange={(e) => setCampersCount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Trip Days<input type="number" min={1} value={daysCount} onChange={(e) => setDaysCount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Day #<input type="number" min={1} value={dayNum} onChange={(e) => setDayNum(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Meal Slot<select value={slot} onChange={(e) => setSlot(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Breakfast</option><option>Lunch</option><option>Dinner</option><option>Snacks</option></select></label>
            <label>Cooking Method<select value={method} onChange={(e) => setMethod(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Camp Stove</option><option>No-Cook</option><option>Campfire (where allowed)</option><option>Boiling Water Only</option></select></label>
            <label>Dish Name *<input value={dishName} onChange={(e) => setDishName(e.target.value)} placeholder="One-pot chilli" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={mealNotes} onChange={(e) => setMealNotes(e.target.value)} placeholder="Dietary / portion notes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={prepNotes} onChange={(e) => setPrepNotes(e.target.value)} placeholder="Camp preparation & fuel notes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={ingredientsCsv} onChange={(e) => setIngredientsCsv(e.target.value)} placeholder="Ingredients (comma-separated, e.g. Oats, Powdered milk, Raisins)" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!dishName.trim()) { setErr('Dish name is required.'); return; }
              setErr('');
              const rec: CampMealItem = {id: editingId || makeOutdoorId('meal'), kind: 'b12_out_meal', dayNum: Math.max(1, Number(dayNum) || 1), slot, dishName: dishName.trim(), method, ingredientsCsv: ingredientsCsv.trim(), mealNotes: mealNotes.trim(), prepNotes: prepNotes.trim()};
              await dbPut('toolState', rec);
              setMeals((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [...p, rec]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Meal' : 'Add Meal'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Meal Plan ({campersCount} Campers · {daysCount} Days)</h3>
            {meals.length === 0 && <div className="text-slate-500">No camp meals added yet.</div>}
            {[...meals].sort((a, b) => a.dayNum - b.dayNum).map((m) => (
              <div key={m.id} className="py-2 border-b border-slate-100 dark:border-slate-800 flex justify-between items-start gap-2">
                <div>
                  <strong>Day {m.dayNum} · {m.slot}:</strong> {m.dishName} ({m.method})
                  <div className="text-slate-500">{m.ingredientsCsv}{m.mealNotes ? ` · ${m.mealNotes}` : ''}{m.prepNotes ? ` · Prep: ${m.prepNotes}` : ''}</div>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setEditingId(m.id); setDayNum(String(m.dayNum)); setSlot(m.slot); setDishName(m.dishName); setMethod(m.method); setIngredientsCsv(m.ingredientsCsv); setMealNotes(m.mealNotes || ''); setPrepNotes(m.prepNotes || ''); }} className="text-blue-600 hover:underline">Edit</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', m.id); setMeals((p) => p.filter((x) => x.id !== m.id)); }} className="text-rose-600 hover:underline">Del</button>
                </div>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h3 className="font-bold text-sm">Combined Grocery Checklist ({combinedIngredients.length})</h3>
              <div className="flex gap-2">
                <button type="button" onClick={() => downloadText(combinedIngredients.map(([k, n]) => `[ ] ${k} (used in ${n} meal(s) for ${campersCount} campers)`).join('\n'), 'camping-groceries.txt')} className="text-blue-600 hover:underline">TXT</button>
                <button type="button" onClick={() => downloadText(buildCsv(['Ingredient', 'Meals Count', 'Campers'], combinedIngredients.map(([k, n]) => [k, n, campersCount])), 'camping-groceries.csv', 'text/csv;charset=utf-8')} className="text-blue-600 hover:underline">CSV</button>
              </div>
            </div>
            {combinedIngredients.length === 0 && <div className="text-slate-500">Ingredients added to meals appear automatically here.</div>}
            {combinedIngredients.map(([k, n]) => (
              <div key={k} className="p-1.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">• {k} (×{n} meal{n > 1 ? 's' : ''} · {campersCount} campers)</div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1131 Camping Food Storage Planner
interface CampStorageItem { id: string; kind: 'b12_out_food_store'; name: string; quantity?: string; storageMethod: string; storageLocation?: string; expiryYmd: string; handlingNotes?: string; status: 'To Pack' | 'Packed' | 'Consumed'; }

const CampingFoodStoragePlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<CampStorageItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [storageMethod, setStorageMethod] = useState('Insulated Cooler');
  const [storageLocation, setStorageLocation] = useState('');
  const [expiryYmd, setExpiryYmd] = useState('');
  const [handlingNotes, setHandlingNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<CampStorageItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b12_out_food_store')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setName('');
    setQuantity('1');
    setStorageLocation('');
    setExpiryYmd('');
    setHandlingNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          General storage reminder only: Keep perishables cold (&lt;=4°C / 40°F) and follow local bear-resistant canister/locker rules. App does not verify food safety.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Food Storage Item' : 'Add Food Storage Item'}</h3>
            <div className="flex gap-2">
              <button type="button" onClick={() => downloadText(buildCsv(['Item', 'Qty', 'Method', 'Location', 'Expiry', 'Handling', 'Status'], items.map((i) => [i.name, i.quantity || '1', i.storageMethod, i.storageLocation || '', i.expiryYmd, i.handlingNotes || '', i.status])), 'camp-food-storage.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
              <button type="button" onClick={() => downloadText(items.map((i) => `[${i.status}] ${i.name} (×${i.quantity || '1'}) · ${i.storageMethod}${i.storageLocation ? ` @ ${i.storageLocation}` : ''}${i.expiryYmd ? ` · Exp ${i.expiryYmd}` : ''}`).join('\n'), 'camp-food-storage.txt')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export TXT</button>
            </div>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Food item *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="Quantity (e.g. 2 packs)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={storageMethod} onChange={(e) => setStorageMethod(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Insulated Cooler</option><option>Bear Canister</option><option>Dry Sack / Bear Hang</option><option>Pantry Bin</option>
            </select>
            <input value={storageLocation} onChange={(e) => setStorageLocation(e.target.value)} placeholder="Container / Locker spot" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input type="date" value={expiryYmd} onChange={(e) => setExpiryYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={handlingNotes} onChange={(e) => setHandlingNotes(e.target.value)} placeholder="Ice pack / allergen / bear-hang notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!name.trim()) { setErr('Food item name is required.'); return; }
              setErr('');
              const existing = items.find((x) => x.id === editingId);
              const it: CampStorageItem = {id: editingId || makeOutdoorId('fstr'), kind: 'b12_out_food_store', name: name.trim(), quantity: quantity.trim() || '1', storageMethod, storageLocation: storageLocation.trim(), expiryYmd, handlingNotes: handlingNotes.trim(), status: existing?.status || 'To Pack'};
              await dbPut('toolState', it);
              setItems((p) => (editingId ? p.map((x) => (x.id === it.id ? it : x)) : [it, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Item' : 'Add Food Item'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {items.length === 0 && <div className="p-4 text-slate-500">No stored camp food items recorded yet.</div>}
          {items.map((it) => (
            <div key={it.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div>
                <strong>{it.name}</strong> (×{it.quantity || '1'}) · {it.storageMethod}{it.storageLocation ? ` @ ${it.storageLocation}` : ''}{it.expiryYmd ? ` · Exp: ${it.expiryYmd}` : ''}
                {it.handlingNotes && <div className="text-slate-500">{it.handlingNotes}</div>}
              </div>
              <div className="flex gap-2 items-center">
                <select value={it.status} onChange={async (e) => { const u = {...it, status: e.target.value as CampStorageItem['status']}; await dbPut('toolState', u); setItems((p) => p.map((x) => (x.id === u.id ? u : x))); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option>To Pack</option><option>Packed</option><option>Consumed</option>
                </select>
                <button type="button" onClick={() => { setEditingId(it.id); setName(it.name); setQuantity(it.quantity || '1'); setStorageMethod(it.storageMethod); setStorageLocation(it.storageLocation || ''); setExpiryYmd(it.expiryYmd); setHandlingNotes(it.handlingNotes || ''); }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1132 Campfire Restriction Checker (HYBRID)
interface FireCheckLog { id: string; kind: 'b12_out_fire_check'; regionName: string; agencyUrl: string; status: 'Unknown / Verify Locally' | 'Total Fire Ban' | 'Gas Stove Only' | 'Permitted with Notice'; checkedAtIso: string; notes: string; }

const MANUAL_FIRE_CHECKLIST = [
  'Check forestry/park headquarters notice board upon arrival for same-day Stage 1/2/Total Fire Bans',
  'Confirm whether canister gas stoves with shutoff valve are permitted if wood/charcoal fires are banned',
  'Verify campfire permit requirements, clearing ring (3m / 10ft), and water/shovel readiness',
];

const CampfireRestrictionCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<FireCheckLog[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [regionName, setRegionName] = useState('');
  const [agencyUrl, setAgencyUrl] = useState<string>(CAMPFIRE_AUTHORITIES[0].url);
  const [status, setStatus] = useState<FireCheckLog['status']>('Unknown / Verify Locally');
  const [notes, setNotes] = useState('');
  const [manualChecks, setManualChecks] = useState<boolean[]>(() => MANUAL_FIRE_CHECKLIST.map(() => false));
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<FireCheckLog>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b12_out_fire_check')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setRegionName('');
    setAgencyUrl(CAMPFIRE_AUTHORITIES[0].url);
    setStatus('Unknown / Verify Locally');
    setNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 flex items-start gap-2 text-rose-900 dark:text-rose-200">
          <Flame className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Critical Fire Safety Notice: Live automated agency feeds are unavailable offline; default restriction state is Unknown / Verify Locally. Never assume campfires are permitted.</span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Manual Verification Checklist (Offline Fallback)</h3>
          {MANUAL_FIRE_CHECKLIST.map((item, idx) => (
            <label key={idx} className="flex items-center gap-2 cursor-pointer p-1.5 rounded bg-slate-50 dark:bg-slate-950">
              <input type="checkbox" checked={manualChecks[idx]} onChange={() => setManualChecks((prev) => prev.map((v, i) => (i === idx ? !v : v)))} />
              <span className={manualChecks[idx] ? 'line-through text-slate-400' : ''}>{item}</span>
            </label>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Verified Forestry &amp; Fire Restriction Portals</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {CAMPFIRE_AUTHORITIES.map((a) => (
              <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex justify-between items-center gap-2">
                <div><div className="font-semibold text-blue-600 dark:text-blue-400">{a.name}</div><div className="text-slate-500">{a.region}</div></div>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              </a>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Authority Check' : 'Record Manual Authority Check'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={regionName} onChange={(e) => setRegionName(e.target.value)} placeholder="Forest / Park / County *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={status} onChange={(e) => setStatus(e.target.value as FireCheckLog['status'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Unknown / Verify Locally</option><option>Total Fire Ban</option><option>Gas Stove Only</option><option>Permitted with Notice</option>
            </select>
            <input value={agencyUrl} onChange={(e) => setAgencyUrl(e.target.value)} placeholder="Verified source URL" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Stage level / permit notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!regionName.trim()) { setErr('Forest, park, or county name is required.'); return; }
              setErr('');
              const rec: FireCheckLog = {id: editingId || makeOutdoorId('fire'), kind: 'b12_out_fire_check', regionName: regionName.trim(), agencyUrl: agencyUrl.trim(), status, checkedAtIso: new Date().toISOString().slice(0, 16).replace('T', ' '), notes: notes.trim()};
              await dbPut('toolState', rec);
              setLogs((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Check' : 'Save Check'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="space-y-2">
          {logs.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No restriction checks logged yet.</div>}
          {logs.map((l) => (
            <div key={l.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap justify-between items-center gap-2">
              <div><strong>{l.regionName}</strong> · <span className={`px-2 py-0.5 rounded font-semibold ${l.status === 'Total Fire Ban' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`}>{l.status}</span> · <span className="font-mono text-slate-400">Checked {l.checkedAtIso}</span>{l.notes ? ` · ${l.notes}` : ''}</div>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setEditingId(l.id); setRegionName(l.regionName); setAgencyUrl(l.agencyUrl); setStatus(l.status); setNotes(l.notes); }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1133 Outdoor Equipment Maintenance Log
interface GearMaintLog { id: string; kind: 'b12_out_maint'; itemName: string; task: string; condition?: 'Good' | 'Fair' | 'Needs Repair' | 'Retired'; lastDoneYmd: string; intervalDays: number; nextDueYmd: string; photoDataUrl?: string; notes: string; }

const OutdoorEquipmentMaintenanceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [logs, setLogs] = useState<GearMaintLog[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [task, setTask] = useState('DWR Waterproofing');
  const [condition, setCondition] = useState<GearMaintLog['condition']>('Good');
  const [lastDoneYmd, setLastDoneYmd] = useState(todayYmd);
  const [intervalDays, setIntervalDays] = useState('90');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<GearMaintLog>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b12_out_maint')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setItemName('');
    setTask('DWR Waterproofing');
    setCondition('Good');
    setLastDoneYmd(todayYmd());
    setIntervalDays('90');
    setPhotoDataUrl('');
    setNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Equipment Maintenance Entry' : 'Log Equipment Maintenance'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Gear item (Rainfly, Stove) *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={task} onChange={(e) => setTask(e.target.value)} placeholder="Maintenance task" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={condition} onChange={(e) => setCondition(e.target.value as GearMaintLog['condition'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Good</option><option>Fair</option><option>Needs Repair</option><option>Retired</option>
            </select>
            <input type="date" value={lastDoneYmd} onChange={(e) => setLastDoneYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="number" min={1} value={intervalDays} onChange={(e) => setIntervalDays(e.target.value)} placeholder="Interval (days)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhotoDataUrl(await readFileAsDataUrlSafe(f).catch(() => '')); }} className="text-[11px]" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Inspection notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!itemName.trim()) { setErr('Gear item name is required.'); return; }
              setErr('');
              const iv = Math.max(1, Number(intervalDays) || 90);
              const rec: GearMaintLog = {id: editingId || makeOutdoorId('mnt'), kind: 'b12_out_maint', itemName: itemName.trim(), task: task.trim(), condition, lastDoneYmd, intervalDays: iv, nextDueYmd: computeNextDueDateYmd(lastDoneYmd, iv), photoDataUrl: photoDataUrl || undefined, notes: notes.trim()};
              await dbPut('toolState', rec);
              setLogs((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Log' : 'Log Maintenance'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>
        <div className="space-y-2">
          {logs.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No equipment maintenance records yet.</div>}
          {logs.map((l) => (
            <div key={l.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap justify-between items-center gap-2">
              <div className="flex items-center gap-3">
                {l.photoDataUrl && <img src={l.photoDataUrl} alt={l.itemName} className="w-10 h-10 rounded object-cover" />}
                <div>
                  <strong>{l.itemName}</strong> [{l.condition || 'Good'}] — {l.task} · Last: {l.lastDoneYmd} · Next Inspect: <strong className="font-mono text-blue-600">{l.nextDueYmd}</strong>
                  {l.notes && <div className="text-slate-500">{l.notes}</div>}
                </div>
              </div>
              <div className="flex gap-2 items-center">
                <button type="button" onClick={async () => { await createSharedReminder({title: `Gear Inspect: ${l.itemName}`, description: l.task, date: l.nextDueYmd, time: '09:00'}); showToast('Added inspection reminder (#314)', 'success'); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><CalendarPlus className="w-3.5 h-3.5" /> Reminder</button>
                <button type="button" onClick={() => {
                  setEditingId(l.id); setItemName(l.itemName); setTask(l.task); setCondition(l.condition || 'Good');
                  setLastDoneYmd(l.lastDoneYmd); setIntervalDays(String(l.intervalDays)); setPhotoDataUrl(l.photoDataUrl || ''); setNotes(l.notes);
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1134 Hiking Trip Planner
interface HikePlan { id: string; kind: 'b12_out_hike_plan'; trailName: string; destination?: string; trailhead: string; dateYmd: string; expectedDuration?: string; participants?: string; distanceKm: string; elevGainM: string; officialRating: string; ratingSource: string; emergencyContact: string; notes?: string; }

const HikingTripPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [plans, setPlans] = useState<HikePlan[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [trailName, setTrailName] = useState('');
  const [destination, setDestination] = useState('');
  const [trailhead, setTrailhead] = useState('');
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [expectedDuration, setExpectedDuration] = useState('4.5 hrs');
  const [participants, setParticipants] = useState('');
  const [distanceKm, setDistanceKm] = useState('12.5');
  const [elevGainM, setElevGainM] = useState('520');
  const [officialRating, setOfficialRating] = useState('Not Listed');
  const [ratingSource, setRatingSource] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<HikePlan>('toolState').then((all) => setPlans(all.filter((x) => x.kind === 'b12_out_hike_plan')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setTrailName('');
    setDestination('');
    setTrailhead('');
    setDateYmd(todayYmd());
    setExpectedDuration('4.5 hrs');
    setParticipants('');
    setDistanceKm('12.5');
    setElevGainM('520');
    setOfficialRating('Not Listed');
    setRatingSource('');
    setEmergencyContact('');
    setNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Hike Plan' : 'New Hiking Trip Plan'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={trailName} onChange={(e) => setTrailName(e.target.value)} placeholder="Trail name *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Park / Mountain range" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={trailhead} onChange={(e) => setTrailhead(e.target.value)} placeholder="Trailhead / Coordinates" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="number" step="0.1" value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} placeholder="Distance (km)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="number" value={elevGainM} onChange={(e) => setElevGainM(e.target.value)} placeholder="Elev gain (m)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={expectedDuration} onChange={(e) => setExpectedDuration(e.target.value)} placeholder="Expected duration" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={officialRating} onChange={(e) => setOfficialRating(e.target.value)} placeholder="Published Difficulty (from park)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={participants} onChange={(e) => setParticipants(e.target.value)} placeholder="Participants (comma separated)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={ratingSource} onChange={(e) => setRatingSource(e.target.value)} placeholder="Difficulty attribution source (e.g. NPS Trail Map)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="Check-in emergency contact" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Water sources, permit, turnaround time notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!trailName.trim()) { setErr('Trail name is required.'); return; }
              setErr('');
              const rec: HikePlan = {id: editingId || makeOutdoorId('hike'), kind: 'b12_out_hike_plan', trailName: trailName.trim(), destination: destination.trim(), trailhead: trailhead.trim(), dateYmd, expectedDuration: expectedDuration.trim(), participants: participants.trim(), distanceKm, elevGainM, officialRating: officialRating.trim(), ratingSource: ratingSource.trim(), emergencyContact: emergencyContact.trim(), notes: notes.trim()};
              await dbPut('toolState', rec);
              setPlans((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Hike Plan' : 'Save Hike Plan'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>
        <div className="space-y-2">
          {plans.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No hiking trip plans created yet.</div>}
          {plans.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <strong>{p.trailName}</strong>{p.destination ? ` (${p.destination})` : ''} · <span className="font-mono">{p.dateYmd}</span> · {p.distanceKm} km / +{p.elevGainM}m{p.expectedDuration ? ` · ${p.expectedDuration}` : ''}
                <div className="text-slate-500">Rating: {p.officialRating}{p.ratingSource ? ` (${p.ratingSource})` : ' [Owner note]'} · Check-in: {p.emergencyContact || 'None'}{p.participants ? ` · Party: ${p.participants}` : ''}</div>
                {p.notes && <div className="text-slate-500">{p.notes}</div>}
              </div>
              <div className="flex gap-2 items-center">
                <button type="button" onClick={() => downloadText(buildSimpleIcs(`Hike: ${p.trailName}`, p.dateYmd, '07:00', `Trailhead: ${p.trailhead} · Emergency: ${p.emergencyContact}`), `hike-${p.dateYmd}.ics`, 'text/calendar;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">.ics</button>
                <button type="button" onClick={() => {
                  setEditingId(p.id); setTrailName(p.trailName); setDestination(p.destination || ''); setTrailhead(p.trailhead);
                  setDateYmd(p.dateYmd); setExpectedDuration(p.expectedDuration || ''); setParticipants(p.participants || '');
                  setDistanceKm(p.distanceKm); setElevGainM(p.elevGainM); setOfficialRating(p.officialRating);
                  setRatingSource(p.ratingSource); setEmergencyContact(p.emergencyContact); setNotes(p.notes || '');
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', p.id); setPlans((prev) => prev.filter((x) => x.id !== p.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1135 Hiking Distance & Pace Analyser
const HikingDistancePaceAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [gpxXml, setGpxXml] = useState(SAMPLE_GPX);
  const [manualDistKm, setManualDistKm] = useState('10');
  const [manualMinutes, setManualMinutes] = useState('150');
  const parsed = useMemo(() => parseGpxXml(gpxXml), [gpxXml]);
  const analysis = useMemo(() => (parsed.ok ? analyseGpxTrack(parsed.track) : null), [parsed]);

  const mDist = Math.max(0, Number(manualDistKm) || 0);
  const mMin = Math.max(0, Number(manualMinutes) || 0);
  const mPaceKm = mDist > 0 ? mMin / mDist : 0;
  const mSpeedKmh = mMin > 0 ? mDist / (mMin / 60) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">GPX Track Analyser <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 ml-1">[Measured GPX]</span></h3>
              <label className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">
                Upload .gpx
                <input type="file" accept=".gpx,application/gpx+xml,text/xml" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setGpxXml(await f.text()); }} />
              </label>
            </div>
            <textarea rows={4} value={gpxXml} onChange={(e) => setGpxXml(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]" />
            {!parsed.ok ? <div className="text-rose-600">{parsed.error}</div> : analysis && (
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">Dist: <strong>{analysis.totalDistanceKm} km</strong> ({analysis.totalDistanceMi} mi)</div>
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">Moving/Elapsed: <strong>{analysis.movingMinutes ?? '—'}m</strong> / {analysis.elapsedMinutes ?? '—'}m</div>
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">Avg Pace: <strong>{analysis.avgPaceMinPerKm ?? '—'} min/km</strong></div>
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">Avg Speed: <strong>{analysis.avgSpeedKmh ?? '—'} km/h</strong></div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <h3 className="font-bold text-sm">Manual Calculator <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 ml-1">[User Calculated]</span></h3>
            <div className="grid grid-cols-2 gap-2">
              <label>Distance (km)<input type="number" step="0.1" value={manualDistKm} onChange={(e) => setManualDistKm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Moving Time (min)<input type="number" value={manualMinutes} onChange={(e) => setManualMinutes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div>Pace: <strong>{mPaceKm.toFixed(2)} min/km</strong> · <strong>{(mPaceKm * 1.60934).toFixed(2)} min/mi</strong></div>
              <div>Speed: <strong>{mSpeedKmh.toFixed(2)} km/h</strong> · <strong>{(mSpeedKmh * 0.621371).toFixed(2)} mph</strong></div>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1136 Elevation Profile Viewer
const ElevationProfileViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [gpxXml, setGpxXml] = useState(SAMPLE_GPX);
  const parsed = useMemo(() => parseGpxXml(gpxXml), [gpxXml]);
  const analysis = useMemo(() => (parsed.ok ? analyseGpxTrack(parsed.track) : null), [parsed]);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const pts = analysis?.profilePoints || [];
  const minE = analysis?.minEleM ?? 0;
  const maxE = analysis?.maxEleM ?? 100;
  const maxD = Math.max(0.01, analysis?.totalDistanceKm ?? 1);
  const spanE = Math.max(1, maxE - minE);

  const exportProfilePng = () => {
    if (!svgRef.current) return;
    const svgText = new XMLSerializer().serializeToString(svgRef.current);
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svgText], {type: 'image/svg+xml;charset=utf-8'}));
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 300;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (blob) downloadBlob(blob, 'elevation-profile.png');
          URL.revokeObjectURL(url);
        }, 'image/png');
      } else {
        URL.revokeObjectURL(url);
      }
    };
    img.src = url;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm flex items-center gap-1.5"><Mountain className="w-4 h-4 text-emerald-600" /> Load GPX Track</h3>
            <div className="flex flex-wrap gap-2">
              <label className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer flex items-center gap-1"><Upload className="w-3.5 h-3.5" /> Import GPX<input type="file" accept=".gpx,text/xml" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setGpxXml(await f.text()); }} /></label>
              {pts.length > 0 && (
                <>
                  <button type="button" onClick={() => { if (svgRef.current) downloadText(svgRef.current.outerHTML, 'elevation-profile.svg', 'image/svg+xml'); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export SVG</button>
                  <button type="button" onClick={exportProfilePng} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export PNG</button>
                  <button type="button" onClick={() => downloadText(buildCsv(['Distance_km', 'Elevation_m'], pts.map((p) => [p.distKm, p.eleM])), 'elevation-profile.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
                </>
              )}
            </div>
          </div>
          <textarea rows={3} value={gpxXml} onChange={(e) => setGpxXml(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]" />
        </div>

        {!gpxXml.trim() ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">Upload or paste GPX XML above to plot an elevation profile.</div>
        ) : !parsed.ok ? (
          <div className="p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-800">{parsed.error}</div>
        ) : analysis && !analysis.hasElevation ? (
          <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900">No &lt;ele&gt; elevation data found in this GPX track. Missing elevations are never fabricated.</div>
        ) : analysis && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Min / Max Ele</div><div className="font-bold text-sm">{analysis.minEleM}m / {analysis.maxEleM}m</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Total Ascent</div><div className="font-bold text-sm text-emerald-600">+{analysis.totalAscentM}m</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Total Descent</div><div className="font-bold text-sm text-rose-600">-{analysis.totalDescentM}m</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Total Distance</div><div className="font-bold text-sm">{analysis.totalDistanceKm} km</div></div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 200" className="w-full h-52">
                <line x1="45" y1="20" x2="45" y2="170" stroke="#94a3b8" />
                <line x1="45" y1="170" x2="580" y2="170" stroke="#94a3b8" />
                <text x="5" y="25" fontSize="10" fill="currentColor">{maxE}m</text>
                <text x="5" y="170" fontSize="10" fill="currentColor">{minE}m</text>
                <text x="45" y="190" fontSize="10" fill="currentColor">0 km</text>
                <text x="545" y="190" fontSize="10" fill="currentColor">{analysis.totalDistanceKm} km</text>
                <polyline
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2.5"
                  points={pts.map((p) => {
                    const x = 45 + (p.distKm / maxD) * 530;
                    const y = 165 - ((p.eleM - minE) / spanE) * 140;
                    return `${x},${y}`;
                  }).join(' ')}
                />
              </svg>
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #1137 GPX Track Inspector
const GpxTrackInspectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [xml, setXml] = useState(SAMPLE_GPX);
  const parsed = useMemo(() => parseGpxXml(xml), [xml]);
  const analysis = useMemo(() => (parsed.ok ? analyseGpxTrack(parsed.track) : null), [parsed]);

  const mapSvgPts = useMemo(() => {
    if (!parsed.ok || !analysis) return '';
    const {minLat, maxLat, minLon, maxLon} = analysis.bounds;
    const latSpan = Math.max(0.0001, maxLat - minLat);
    const lonSpan = Math.max(0.0001, maxLon - minLon);
    return parsed.track.segments.flatMap((s) => s.points).map((p) => {
      const x = 20 + ((p.lon - minLon) / lonSpan) * 260;
      const y = 160 - ((p.lat - minLat) / latSpan) * 140;
      return `${x},${y}`;
    }).join(' ');
  }, [parsed, analysis]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm flex items-center gap-1.5"><Compass className="w-4 h-4 text-blue-600" /> Read-Only GPX Inspector</h3>
            <label className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">Load .gpx File<input type="file" accept=".gpx,text/xml" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setXml(await f.text()); }} /></label>
          </div>
          <textarea rows={4} value={xml} onChange={(e) => setXml(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]" />
        </div>

        {!parsed.ok ? <div className="p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-800">{parsed.error}</div> : analysis && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5 font-mono">
              <div className="font-sans font-bold text-sm mb-1">{parsed.track.name}</div>
              <div>Segments: <strong>{analysis.segmentCount}</strong> · Trackpoints: <strong>{analysis.pointCount}</strong></div>
              <div>Distance: <strong>{analysis.totalDistanceKm} km</strong> ({analysis.totalDistanceMi} mi)</div>
              <div>Start: {analysis.startTimeIso || 'No timestamp'}</div>
              <div>End: {analysis.endTimeIso || 'No timestamp'}</div>
              <div>Lat Bounds: {analysis.bounds.minLat.toFixed(4)} .. {analysis.bounds.maxLat.toFixed(4)}</div>
              <div>Lon Bounds: {analysis.bounds.minLon.toFixed(4)} .. {analysis.bounds.maxLon.toFixed(4)}</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="font-bold text-sm mb-2">Track Shape Preview (SVG)</div>
              <svg viewBox="0 0 300 180" className="w-full h-44 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
                <polyline fill="none" stroke="#2563eb" strokeWidth="2.5" points={mapSvgPts} />
              </svg>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1138 GPX Track Editor
const GpxTrackEditorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [originalTrack, setOriginalTrack] = useState<GpxTrack>(() => {
    const r = parseGpxXml(SAMPLE_GPX);
    return r.ok ? r.track : {name: 'Track', desc: '', segments: []};
  });
  const [editedTrack, setEditedTrack] = useState<GpxTrack>(() => cloneGpxTrack(originalTrack));
  const [err, setErr] = useState('');

  const origStats = useMemo(() => analyseGpxTrack(originalTrack), [originalTrack]);
  const editStats = useMemo(() => analyseGpxTrack(editedTrack), [editedTrack]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div>
              <h3 className="font-bold text-sm">GPX Track Editor (Untouched Original Preserved)</h3>
              <div className="text-slate-500 font-mono">Original: {origStats.pointCount} pts, {origStats.segmentCount} seg · Edited: {editStats.pointCount} pts, {editStats.segmentCount} seg</div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <label className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">
                Load .gpx
                <input type="file" accept=".gpx,text/xml" className="hidden" onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const parsed = parseGpxXml(await f.text());
                  if (!parsed.ok) { setErr(parsed.error); return; }
                  setErr('');
                  setOriginalTrack(parsed.track);
                  setEditedTrack(cloneGpxTrack(parsed.track));
                }} />
              </label>
              <button type="button" onClick={() => { setEditedTrack(cloneGpxTrack(originalTrack)); showToast('Reverted to original track', 'info'); }} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" /> Revert</button>
              <button type="button" onClick={() => downloadText(serializeGpx11(originalTrack), 'track-original.gpx', 'application/gpx+xml')} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export Original</button>
              <button type="button" onClick={() => downloadText(serializeGpx11(editedTrack), 'track-edited.gpx', 'application/gpx+xml')} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export Edited GPX</button>
            </div>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label>Track Name<input value={editedTrack.name} onChange={(e) => setEditedTrack((t) => ({...t, name: e.target.value}))} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Description<input value={editedTrack.desc} onChange={(e) => setEditedTrack((t) => ({...t, desc: e.target.value}))} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
        </div>

        <div className="space-y-3">
          {editedTrack.segments.map((seg, sIdx) => (
            <div key={sIdx} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between items-center">
                <strong>Segment {sIdx + 1} ({seg.points.length} points)</strong>
                {sIdx < editedTrack.segments.length - 1 && (
                  <button type="button" onClick={() => setEditedTrack((t) => joinGpxSegments(t, sIdx))} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Join with Segment {sIdx + 2}</button>
                )}
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
                {seg.points.map((p, pIdx) => (
                  <div key={pIdx} className="py-1.5 flex flex-wrap justify-between items-center gap-2">
                    <span>#{pIdx + 1}: {p.lat.toFixed(5)}, {p.lon.toFixed(5)}{p.ele !== undefined ? ` · ${p.ele}m` : ''}{p.time ? ` · ${p.time}` : ''}</span>
                    <div className="flex gap-2 font-sans">
                      {pIdx > 0 && pIdx < seg.points.length && (
                        <button type="button" onClick={() => setEditedTrack((t) => splitGpxSegment(t, sIdx, pIdx))} className="text-blue-600 hover:underline">Split Here</button>
                      )}
                      <button type="button" onClick={() => setEditedTrack((t) => removeGpxPoint(t, sIdx, pIdx))} className="text-rose-600 hover:underline">Remove</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch12OutdoorPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b12-1126': return <CampingTripPlannerTool {...props} />;
    case 'b12-1127': return <CampingGearChecklistTool {...props} />;
    case 'b12-1128': return <TentCapacityPlannerTool {...props} />;
    case 'b12-1129': return <CampingSpacePlannerTool {...props} />;
    case 'b12-1130': return <CampingMealPlannerTool {...props} />;
    case 'b12-1131': return <CampingFoodStoragePlannerTool {...props} />;
    case 'b12-1132': return <CampfireRestrictionCheckerTool {...props} />;
    case 'b12-1133': return <OutdoorEquipmentMaintenanceTool {...props} />;
    case 'b12-1134': return <HikingTripPlannerTool {...props} />;
    case 'b12-1135': return <HikingDistancePaceAnalyserTool {...props} />;
    case 'b12-1136': return <ElevationProfileViewerTool {...props} />;
    case 'b12-1137': return <GpxTrackInspectorTool {...props} />;
    case 'b12-1138': return <GpxTrackEditorTool {...props} />;
    default: return null;
  }
}
