import React, {useEffect, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {formatNumber, type ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch06TravelTool} from './batch06Travel';
import {renderBatch07AutoPartA} from './batch07AutomotivePartA';
import {renderBatch07AutoPartB} from './batch07AutomotivePartB';
import {renderBatch12OutdoorPartA} from './batch12OutdoorPartA';
import {renderBatch12OutdoorPartB} from './batch12OutdoorPartB';
import {renderBatch13GisPartA} from './batch13GisPartA';
import {renderBatch13GisPartB} from './batch13GisPartB';

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(lat2 - lat1), dLon = toR(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const TripPlanningTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lat1, setLat1] = useState('40.7128');
  const [lon1, setLon1] = useState('-74.0060');
  const [lat2, setLat2] = useState('51.5074');
  const [lon2, setLon2] = useState('-0.1278');
  const [speedKmh, setSpeedKmh] = useState('80');
  const [fuelL100, setFuelL100] = useState('7.5');
  const [fuelPrice, setFuelPrice] = useState('1.65');
  const [travelers, setTravelers] = useState('2');
  const [lodging, setLodging] = useState('450');

  const [stopsText, setStopsText] = useState('Boston (340 km)\nMontreal (540 km)');
  const [fxAmount, setFxAmount] = useState('250');
  const [fxRate, setFxRate] = useState('1.08');
  const [origTz, setOrigTz] = useState('America/New_York');
  const [destTz, setDestTz] = useState('Europe/London');

  const dist = haversineKm(Number(lat1), Number(lon1), Number(lat2), Number(lon2));
  const hours = Number(speedKmh) > 0 ? dist / Number(speedKmh) : 0;
  const fuelNeeded = (dist / 100) * Number(fuelL100);
  const fuelCost = fuelNeeded * Number(fuelPrice);
  const totalBudget = fuelCost + Number(lodging);
  const perPerson = Number(travelers) > 0 ? totalBudget / Number(travelers) : totalBudget;
  const convertedCash = (Number(fxAmount) || 0) * (Number(fxRate) || 1);
  const stopLines = stopsText.split('\n').map((s) => s.trim()).filter(Boolean);
  const tzPreview = (() => {
    const now = new Date();
    const f = (tz: string) => new Intl.DateTimeFormat('en-US', {timeZone: tz, timeStyle: 'short', dateStyle: 'short'}).format(now);
    return `${origTz.split('/')[1]} ${f(origTz)} ↔ ${destTz.split('/')[1]} ${f(destTz)}`;
  })();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Origin Lat<input type="number" step="any" value={lat1} onChange={(e) => setLat1(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Origin Lon<input type="number" step="any" value={lon1} onChange={(e) => setLon1(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Dest Lat<input type="number" step="any" value={lat2} onChange={(e) => setLat2(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Dest Lon<input type="number" step="any" value={lon2} onChange={(e) => setLon2(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Avg Speed (km/h)<input type="number" value={speedKmh} onChange={(e) => setSpeedKmh(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Fuel (L/100km)<input type="number" step="0.1" value={fuelL100} onChange={(e) => setFuelL100(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Fuel Price / L<input type="number" step="0.01" value={fuelPrice} onChange={(e) => setFuelPrice(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Lodging + Other ($)<input type="number" value={lodging} onChange={(e) => setLodging(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Travelers<input type="number" min={1} value={travelers} onChange={(e) => setTravelers(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Cash Amount<input type="number" value={fxAmount} onChange={(e) => setFxAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Manual FX Rate<input type="number" step="0.01" value={fxRate} onChange={(e) => setFxRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="flex flex-col justify-end font-mono p-2 rounded bg-slate-50 dark:bg-slate-950">FX Split: <strong>{convertedCash.toFixed(2)}</strong> ({(convertedCash / Math.max(1, Number(travelers))).toFixed(2)}/ea)</div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Great-Circle Distance</div><div className="text-lg font-bold mt-1">{formatNumber(dist, 5)} km</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Est. Drive/Flight Time</div><div className="text-lg font-bold mt-1">{hours.toFixed(1)} h</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Fuel Needed / Cost</div><div className="text-lg font-bold mt-1">{fuelNeeded.toFixed(1)} L / ${fuelCost.toFixed(2)}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Total / Per Person</div><div className="text-lg font-bold mt-1">${totalBudget.toFixed(2)} / ${perPerson.toFixed(2)}</div></div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold text-sm">Multi-Stop Itinerary ({stopLines.length} stops)</div>
            <textarea rows={3} value={stopsText} onChange={(e) => setStopsText(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold text-sm">Travel Time Zone Compare</div>
            <div className="grid grid-cols-2 gap-2">
              <select value={origTz} onChange={(e) => setOrigTz(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option>America/New_York</option><option>America/Los_Angeles</option><option>Europe/London</option><option>Asia/Tokyo</option><option>Asia/Kolkata</option>
              </select>
              <select value={destTz} onChange={(e) => setDestTz(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option>Europe/London</option><option>America/New_York</option><option>Asia/Tokyo</option><option>Europe/Paris</option><option>Australia/Sydney</option>
              </select>
            </div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">{tzPreview}</div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

interface PackItem { id: string; kind: 'travel_pack'; text: string; packed: boolean; weightKg: number; }
interface TripTimelineLeg { id: string; kind: 'travel_timeline'; when: string; activity: string; place: string; }

const PackingJetLagTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<PackItem[]>([]);
  const [timeline, setTimeline] = useState<TripTimelineLeg[]>([]);
  const [text, setText] = useState('');
  const [weight, setWeight] = useState('0.5');
  const [tzDiff, setTzDiff] = useState('6');
  const [legWhen, setLegWhen] = useState('Day 1 · 09:30');
  const [legActivity, setLegActivity] = useState('Flight / Rail Check-in');
  const [legPlace, setLegPlace] = useState('Terminal 4');

  const [iceNote, setIceNote] = useState('ICE Contact: +1-555-0199 · Blood Type: O+ · Policy #TRV-2026');

  useEffect(() => {
    dbGetAll<PackItem | TripTimelineLeg | {id: string; note?: string}>('toolState').then((all) => {
      setItems(all.filter((x): x is PackItem => 'kind' in x && x.kind === 'travel_pack'));
      setTimeline(all.filter((x): x is TripTimelineLeg => 'kind' in x && x.kind === 'travel_timeline'));
      const savedIce = all.find((x) => x.id === 'travel_ice_card') as {id: string; note?: string} | undefined;
      if (savedIce?.note) setIceNote(savedIce.note);
    });
  }, []);

  const add = async () => {
    if (!text.trim()) return;
    const item: PackItem = {id: `pack_${Date.now()}`, kind: 'travel_pack', text: text.trim(), packed: false, weightKg: Number(weight) || 0};
    await dbPut('toolState', item);
    setItems((p) => [...p, item]);
    setText('');
  };

  const applyTemplate = async (preset: 'Weekend' | 'Business' | 'Beach') => {
    const map: Record<typeof preset, Array<[string, number]>> = {
      Weekend: [['Passport/ID', 0.1], ['Phone Charger', 0.2], ['2 Days Apparel', 1.8], ['Toiletries Kit', 0.4]],
      Business: [['Laptop & Charger', 1.9], ['Blazer & Shirt', 1.4], ['Universal Adapter', 0.2], ['Badge/Cards', 0.1]],
      Beach: [['Sunscreen & Hat', 0.4], ['Swimwear', 0.3], ['Flip-Flops', 0.4], ['Microfiber Towel', 0.3]],
    };
    const next: PackItem[] = [];
    for (const [label, w] of map[preset]) {
      const rand = new Uint32Array(1);
      crypto.getRandomValues(rand);
      const it: PackItem = {id: `pack_${Date.now()}_${rand[0].toString(36)}`, kind: 'travel_pack', text: label, packed: false, weightKg: w};
      await dbPut('toolState', it);
      next.push(it);
    }
    setItems((p) => [...p, ...next]);
  };

  const addLeg = async () => {
    if (!legActivity.trim()) return;
    const rand = new Uint32Array(1);
    crypto.getRandomValues(rand);
    const leg: TripTimelineLeg = {id: `tleg_${Date.now()}_${rand[0].toString(36)}`, kind: 'travel_timeline', when: legWhen.trim(), activity: legActivity.trim(), place: legPlace.trim()};
    await dbPut('toolState', leg);
    setTimeline((p) => [...p, leg]);
  };

  const totalKg = items.reduce((s, x) => s + x.weightKg, 0);
  const diffNum = Number(tzDiff);
  const shiftDays = Math.ceil(Math.abs(diffNum) / 1.5);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Packing Checklist & Templates</h3><span className="font-mono font-bold">{totalKg.toFixed(1)} kg total</span></div>
          <div className="flex flex-wrap gap-1.5">
            {(['Weekend', 'Business', 'Beach'] as const).map((t) => (
              <button key={t} type="button" onClick={() => applyTemplate(t)} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 font-medium">+ {t} Kit</button>
            ))}
          </div>
          <div className="flex gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Item (e.g. Passport, Adapter)" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={add} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Add</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((it) => (
              <div key={it.id} className="py-2 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={it.packed} onChange={async () => { const u = {...it, packed: !it.packed}; await dbPut('toolState', u); setItems((p) => p.map((x) => (x.id === u.id ? u : x))); }} />
                  <span className={it.packed ? 'line-through text-slate-400' : ''}>{it.text} ({it.weightKg} kg)</span>
                </label>
                <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600 hover:underline">Remove</button>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="font-bold text-sm">Jet Lag Adjustment Guide</h3>
            <label className="block">Time Zone Shift (hours, + East / - West)<input type="number" value={tzDiff} onChange={(e) => setTzDiff(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 space-y-1">
              <div>Direction: <strong>{diffNum >= 0 ? 'Eastbound (advance clock)' : 'Westbound (delay clock)'}</strong></div>
              <div>Estimated full adaptation: <strong>~{shiftDays} days</strong> (~1–1.5h shift/day).</div>
              <div className="text-slate-500">{diffNum >= 0 ? 'Seek bright morning light at destination and avoid late evening light.' : 'Seek late afternoon/evening light to stay awake until local bedtime.'}</div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Emergency Info / ICE Card (Saved Locally)</h3>
            <textarea rows={2} value={iceNote} onChange={(e) => setIceNote(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={() => dbPut('toolState', {id: 'travel_ice_card', note: iceNote})} className="px-3 py-1.5 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium">Save ICE Card</button>
          </div>
        </div>

        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Trip Timeline Builder (Saved Locally)</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={legWhen} onChange={(e) => setLegWhen(e.target.value)} placeholder="Day / Time" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={legActivity} onChange={(e) => setLegActivity(e.target.value)} placeholder="Activity / Flight" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={legPlace} onChange={(e) => setLegPlace(e.target.value)} placeholder="Location / Terminal" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addLeg} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Timeline Leg</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {timeline.length === 0 && <p className="text-slate-500 py-1">No timeline milestones saved yet.</p>}
            {timeline.map((leg) => (
              <div key={leg.id} className="py-2 flex justify-between items-center gap-2">
                <span><strong className="font-mono text-blue-600">{leg.when}</strong> — <strong>{leg.activity}</strong> ({leg.place})</span>
                <button type="button" onClick={async () => { await dbDelete('toolState', leg.id); setTimeline((p) => p.filter((x) => x.id !== leg.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function computeSolarTimes(lat: number, lon: number, dateStr: string) {
  const d = new Date(dateStr + 'T12:00:00Z');
  const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 0));
  const doy = Math.floor((d.getTime() - start.getTime()) / 86400000);
  const rad = Math.PI / 180;
  const decl = 23.44 * rad * Math.sin(((2 * Math.PI) / 365) * (doy - 81));
  const cosH = (Math.cos(90.833 * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  if (cosH > 1) return {sunrise: 'Polar night', sunset: 'Polar night', dayLenHours: 0};
  if (cosH < -1) return {sunrise: 'Midnight sun', sunset: 'Midnight sun', dayLenHours: 24};
  const Hdeg = Math.acos(cosH) / rad;
  const solarNoonUtc = 12 - lon / 15;
  const fmt = (h: number) => {
    const n = ((h % 24) + 24) % 24;
    return `${String(Math.floor(n)).padStart(2, '0')}:${String(Math.round((n % 1) * 60) % 60).padStart(2, '0')} UTC`;
  };
  const sr = solarNoonUtc - Hdeg / 15;
  const ss = solarNoonUtc + Hdeg / 15;
  return {sunrise: fmt(sr), sunset: fmt(ss), dayLenHours: (2 * Hdeg) / 15};
}

export function computeMoonPhase(dateStr: string) {
  const d = new Date(dateStr + 'T12:00:00Z').getTime();
  const knownNew = Date.UTC(2000, 0, 6, 18, 14);
  const synodic = 29.53058867;
  const age = (((d - knownNew) / 86400000) % synodic + synodic) % synodic;
  const illum = 0.5 * (1 - Math.cos((2 * Math.PI * age) / synodic));
  const names = ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'];
  const name = names[Math.floor((age / synodic) * 8) % 8];
  return {age, illum: illum * 100, name};
}

const GeoAstroTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lat, setLat] = useState('40.7128');
  const [lon, setLon] = useState('-74.0060');
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [heading, setHeading] = useState<number | null>(null);
  const [scaleDenom, setScaleDenom] = useState('50000');
  const [mapDistCm, setMapDistCm] = useState('4');
  const [altValue, setAltValue] = useState('1500');
  const [altUnit, setAltUnit] = useState<'m' | 'ft'>('m');

  useEffect(() => {
    const onOrient = (e: DeviceOrientationEvent) => { if (typeof e.alpha === 'number') setHeading(e.alpha); };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, []);

  const toDms = (val: number, pos: string, neg: string) => {
    const dir = val >= 0 ? pos : neg;
    const abs = Math.abs(val);
    const d = Math.floor(abs), m = Math.floor((abs - d) * 60), s = ((abs - d) * 60 - m) * 60;
    return `${d}° ${m}' ${s.toFixed(1)}" ${dir}`;
  };

  const toUtm = (la: number, lo: number) => {
    const zone = Math.floor((lo + 180) / 6) + 1;
    const band = la >= 0 ? 'N' : 'S';
    const lon0 = ((zone - 1) * 6 - 180 + 3) * (Math.PI / 180);
    const rad = Math.PI / 180;
    const phi = la * rad;
    const a = 6378137, e2 = 0.00669438;
    const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
    const dl = lo * rad - lon0;
    const easting = 500000 + 0.9996 * N * dl * Math.cos(phi);
    const northing = (la < 0 ? 10000000 : 0) + 0.9996 * 111132.92 * la;
    return `Zone ${zone}${band} · ${Math.round(easting)}E ${Math.round(northing)}N`;
  };

  const solar = computeSolarTimes(Number(lat), Number(lon), dateStr);
  const moon = computeMoonPhase(dateStr);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Latitude (DD)<input type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Longitude (DD)<input type="number" step="any" value={lon} onChange={(e) => setLon(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Date<input type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="text-slate-500">DMS & UTM Grid</div>
            <div className="font-bold">{toDms(Number(lat), 'N', 'S')}</div>
            <div className="font-bold">{toDms(Number(lon), 'E', 'W')}</div>
            <div className="text-[11px] text-slate-500">{toUtm(Number(lat), Number(lon))}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="text-slate-500">Solar & Golden Hour Window</div>
            <div>Sunrise: <strong>{solar.sunrise}</strong></div>
            <div>Sunset: <strong>{solar.sunset}</strong></div>
            <div>Daylight: <strong>{solar.dayLenHours.toFixed(2)} h</strong> (±40m golden hr)</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="text-slate-500">Moon &amp; Compass</div>
            <div className="font-bold text-sm">{moon.name}</div>
            <div>{moon.illum.toFixed(0)}% illum · Age {moon.age.toFixed(1)}d</div>
            <div>Heading: <strong>{heading !== null ? `${heading.toFixed(0)}°` : 'Sensor idle'}</strong></div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-sans font-bold text-sm">Map Scale Calculator (1 : N)</div>
            <div className="grid grid-cols-2 gap-2">
              <label>Scale 1:<input type="number" min={1} value={scaleDenom} onChange={(e) => setScaleDenom(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>Map (cm)<input type="number" step="any" value={mapDistCm} onChange={(e) => setMapDistCm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">
              Ground: <strong>{((Number(mapDistCm) * Number(scaleDenom)) / 100).toLocaleString(undefined, {maximumFractionDigits: 2})} m</strong> ({((Number(mapDistCm) * Number(scaleDenom)) / 100000).toFixed(3)} km / {(((Number(mapDistCm) * Number(scaleDenom)) / 100000) * 0.621371).toFixed(3)} mi)
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-sans font-bold text-sm">Altitude Converter &amp; Flight Level</div>
            <div className="flex gap-2">
              <input type="number" step="any" value={altValue} onChange={(e) => setAltValue(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={altUnit} onChange={(e) => setAltUnit(e.target.value as 'm' | 'ft')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="m">Meters (m)</option>
                <option value="ft">Feet (ft)</option>
              </select>
            </div>
            {(() => {
              const meters = altUnit === 'm' ? Number(altValue) : Number(altValue) * 0.3048;
              const feet = meters / 0.3048;
              const isaHpa = 1013.25 * Math.pow(Math.max(0.01, 1 - 2.25577e-5 * meters), 5.25588);
              return (
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">
                  <strong>{meters.toFixed(1)} m</strong> = <strong>{Math.round(feet).toLocaleString()} ft</strong> (FL{Math.max(0, Math.round(feet / 100)).toString().padStart(3, '0')}) · ISA ≈ {isaHpa.toFixed(0)} hPa
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const PHRASES: Record<string, Array<{en: string; tr: string}>> = {
  Spanish: [{en: 'Hello / Good morning', tr: 'Hola / Buenos días'}, {en: 'Thank you', tr: 'Gracias'}, {en: 'Where is the train station?', tr: '¿Dónde está la estación de tren?'}, {en: 'How much does this cost?', tr: '¿Cuánto cuesta esto?'}, {en: 'I need a doctor', tr: 'Necesito un médico'}],
  French: [{en: 'Hello / Good morning', tr: 'Bonjour'}, {en: 'Thank you', tr: 'Merci'}, {en: 'Where is the train station?', tr: 'Où est la gare ?'}, {en: 'How much does this cost?', tr: 'Combien coûte ceci ?'}, {en: 'I need a doctor', tr: "J'ai besoin d'un médecin"}],
  German: [{en: 'Hello / Good morning', tr: 'Hallo / Guten Morgen'}, {en: 'Thank you', tr: 'Danke'}, {en: 'Where is the train station?', tr: 'Wo ist der Bahnhof?'}, {en: 'How much does this cost?', tr: 'Wie viel kostet das?'}, {en: 'I need a doctor', tr: 'Ich brauche einen Arzt'}],
  Japanese: [{en: 'Hello', tr: 'Konnichiwa (こんにちは)'}, {en: 'Thank you', tr: 'Arigatō (ありがとう)'}, {en: 'Where is the station?', tr: 'Eki wa doko desu ka?'}, {en: 'How much?', tr: 'Ikura desu ka?'}, {en: 'Please help', tr: 'Tasukete kudasai'}],
  Hindi: [{en: 'Hello', tr: 'Namaste (नमस्ते)'}, {en: 'Thank you', tr: 'Dhanyavaad (धन्यवाद)'}, {en: 'Where is the station?', tr: 'Station kahaan hai?'}, {en: 'How much?', tr: 'Kitne ka hai?'}, {en: 'I need help', tr: 'Mujhe madad chahiye'}],
  Italian: [{en: 'Hello', tr: 'Ciao / Buongiorno'}, {en: 'Thank you', tr: 'Grazie'}, {en: 'Where is the station?', tr: "Dov'è la stazione?"}, {en: 'How much?', tr: 'Quanto costa?'}, {en: 'I need help', tr: 'Ho bisogno di aiuto'}],
};

const TRAVEL_CODES = [
  ['JFK', 'US', 'USA', '+1', 'New York John F. Kennedy'],
  ['LAX', 'US', 'USA', '+1', 'Los Angeles International'],
  ['ORD', 'US', 'USA', '+1', 'Chicago O’Hare'],
  ['SFO', 'US', 'USA', '+1', 'San Francisco International'],
  ['YYZ', 'CA', 'CAN', '+1', 'Toronto Pearson'],
  ['YVR', 'CA', 'CAN', '+1', 'Vancouver International'],
  ['MEX', 'MX', 'MEX', '+52', 'Mexico City Benito Juárez'],
  ['GRU', 'BR', 'BRA', '+55', 'São Paulo Guarulhos'],
  ['EZE', 'AR', 'ARG', '+54', 'Buenos Aires Ezeiza'],
  ['LHR', 'GB', 'GBR', '+44', 'London Heathrow'],
  ['LGW', 'GB', 'GBR', '+44', 'London Gatwick'],
  ['CDG', 'FR', 'FRA', '+33', 'Paris Charles de Gaulle'],
  ['FRA', 'DE', 'DEU', '+49', 'Frankfurt'],
  ['MUC', 'DE', 'DEU', '+49', 'Munich'],
  ['AMS', 'NL', 'NLD', '+31', 'Amsterdam Schiphol'],
  ['MAD', 'ES', 'ESP', '+34', 'Madrid Barajas'],
  ['FCO', 'IT', 'ITA', '+39', 'Rome Fiumicino'],
  ['ZRH', 'CH', 'CHE', '+41', 'Zurich'],
  ['IST', 'TR', 'TUR', '+90', 'Istanbul'],
  ['DXB', 'AE', 'ARE', '+971', 'Dubai International'],
  ['DOH', 'QA', 'QAT', '+974', 'Doha Hamad International'],
  ['DEL', 'IN', 'IND', '+91', 'Delhi Indira Gandhi'],
  ['BOM', 'IN', 'IND', '+91', 'Mumbai Chhatrapati Shivaji'],
  ['BLR', 'IN', 'IND', '+91', 'Bengaluru Kempegowda'],
  ['SIN', 'SG', 'SGP', '+65', 'Singapore Changi'],
  ['BKK', 'TH', 'THA', '+66', 'Bangkok Suvarnabhumi'],
  ['KUL', 'MY', 'MYS', '+60', 'Kuala Lumpur International'],
  ['HKG', 'HK', 'HKG', '+852', 'Hong Kong International'],
  ['PEK', 'CN', 'CHN', '+86', 'Beijing Capital'],
  ['ICN', 'KR', 'KOR', '+82', 'Seoul Incheon'],
  ['HND', 'JP', 'JPN', '+81', 'Tokyo Haneda'],
  ['NRT', 'JP', 'JPN', '+81', 'Tokyo Narita'],
  ['SYD', 'AU', 'AUS', '+61', 'Sydney Kingsford Smith'],
  ['AKL', 'NZ', 'NZL', '+64', 'Auckland'],
  ['JNB', 'ZA', 'ZAF', '+27', 'Johannesburg OR Tambo'],
  ['CAI', 'EG', 'EGY', '+20', 'Cairo International'],
] as const;

const CodesPhrasebookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lang, setLang] = useState('Spanish');
  const [codeQ, setCodeQ] = useState('');
  const [parkNote, setParkNote] = useState('Terminal 2 Garage · Level 4 Row C');

  useEffect(() => {
    dbGetAll<{id: string; note?: string}>('toolState').then((all) => {
      const f = all.find((x) => x.id === 'travel_parking_note');
      if (f?.note) setParkNote(f.note);
    });
  }, []);

  const filteredCodes = TRAVEL_CODES.filter((r) => !codeQ || r.some((c) => c.toLowerCase().includes(codeQ.toLowerCase())));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {Object.keys(PHRASES).map((l) => (
            <button key={l} type="button" onClick={() => setLang(l)} className={`px-3 py-1.5 rounded-lg border font-medium ${lang === l ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700'}`}>{l}</button>
          ))}
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {PHRASES[lang].map((p) => (
            <div key={p.en} className="p-3 flex justify-between gap-4">
              <span className="text-slate-500">{p.en}</span>
              <strong className="text-slate-900 dark:text-white">{p.tr}</strong>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold text-sm">ISO Country / IATA Airport / Calling Code Lookup</div>
          <input type="search" value={codeQ} onChange={(e) => setCodeQ(e.target.value)} placeholder="Search JFK, +81, Tokyo, GB..." className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono">
            {filteredCodes.map(([iata, iso2, iso3, dial, label]) => (
              <div key={iata} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between gap-2">
                <span><strong>{iata}</strong> · {label}</span>
                <span className="text-slate-500">{iso2}/{iso3} {dial}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <strong className="text-sm">Parking, Vehicle &amp; Location Note:</strong>
          <input value={parkNote} onChange={(e) => setParkNote(e.target.value)} className="flex-1 min-w-[200px] h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={() => dbPut('toolState', {id: 'travel_parking_note', note: parkNote})} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">Save Note</button>
        </div>
      </div>
    </ToolShell>
  );
};

export default function Suite18Travel(props: ToolComponentProps) {
  const b13 = renderBatch13GisPartA(props) ?? renderBatch13GisPartB(props);
  if (b13) return b13;
  const b12 = renderBatch12OutdoorPartA(props) ?? renderBatch12OutdoorPartB(props);
  if (b12) return b12;
  const b6 = renderBatch06TravelTool(props);
  if (b6) return b6;
  const b7 = renderBatch07AutoPartA(props) ?? renderBatch07AutoPartB(props);
  if (b7) return b7;
  switch (props.tool.componentKey) {
    case 's18-planning': return <TripPlanningTool {...props} />;
    case 's18-pack': return <PackingJetLagTool {...props} />;
    case 's18-astro': return <GeoAstroTool {...props} />;
    case 's18-codes': return <CodesPhrasebookTool {...props} />;
    default: return <TripPlanningTool {...props} />;
  }
}
