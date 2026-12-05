import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle, Camera, Compass, Eye, EyeOff, Fish, MapPin, Mountain, Sun, Users,
} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadText, fetchWithTimeout, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, pushSharedExpense, readFileAsDataUrlSafe, todayYmd} from '../suite17-health/batch12PetEngines';
import {
  computeOutdoorTripSplit,
  makeOutdoorId,
  serializeGpx11,
  STARTER_BIRDS,
  type OutdoorSplitParticipant,
} from './batch12OutdoorEngines';

// #1139 Outdoor Route Journal
interface RouteJournalEntry { id: string; kind: 'b12_out_route'; dateYmd: string; routeName: string; activity: string; distanceKm: string; duration?: string; participants?: string; conditions: string; notes: string; photoDataUrl?: string; lat?: string; lon?: string; }

const OutdoorRouteJournalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [entries, setEntries] = useState<RouteJournalEntry[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [routeName, setRouteName] = useState('');
  const [activity, setActivity] = useState('Hiking');
  const [distanceKm, setDistanceKm] = useState('');
  const [duration, setDuration] = useState('');
  const [participants, setParticipants] = useState('');
  const [conditions, setConditions] = useState('');
  const [notes, setNotes] = useState('');
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<RouteJournalEntry>('toolState').then((all) => setEntries(all.filter((x) => x.kind === 'b12_out_route')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setRouteName('');
    setActivity('Hiking');
    setDistanceKm('');
    setDuration('');
    setParticipants('');
    setConditions('');
    setNotes('');
    setLat('');
    setLon('');
    setPhotoDataUrl('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Route Journal Entry' : 'Log Outdoor Route'}</h3>
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Route', 'Activity', 'DistanceKm', 'Duration', 'Participants', 'Conditions', 'Notes'], entries.map((e) => [e.dateYmd, e.routeName, e.activity, e.distanceKm, e.duration || '', e.participants || '', e.conditions, e.notes])), 'outdoor-route-journal.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={routeName} onChange={(e) => setRouteName(e.target.value)} placeholder="Route / Trail name *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={activity} onChange={(e) => setActivity(e.target.value)} placeholder="Hiking, Cycling, Kayak" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.1" value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} placeholder="Distance (km)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="Duration (e.g. 3h 20m)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={participants} onChange={(e) => setParticipants(e.target.value)} placeholder="Participants" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={conditions} onChange={(e) => setConditions(e.target.value)} placeholder="Trail surface / weather" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={lat} onChange={(e) => setLat(e.target.value)} placeholder="Start Lat (optional)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={lon} onChange={(e) => setLon(e.target.value)} placeholder="Start Lon (optional)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhotoDataUrl(await readFileAsDataUrlSafe(f).catch(() => '')); }} className="text-[11px]" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Route journal notes..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!routeName.trim()) { setErr('Route name is required.'); return; }
              setErr('');
              const rec: RouteJournalEntry = {id: editingId || makeOutdoorId('rte'), kind: 'b12_out_route', dateYmd, routeName: routeName.trim(), activity, distanceKm, duration: duration.trim(), participants: participants.trim(), conditions: conditions.trim(), notes: notes.trim(), lat: lat.trim() || undefined, lon: lon.trim() || undefined, photoDataUrl: photoDataUrl || undefined};
              await dbPut('toolState', rec);
              setEntries((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Entry' : 'Save Entry'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>
        <div className="space-y-2">
          {entries.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No route journal entries saved yet.</div>}
          {entries.map((e) => (
            <div key={e.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap justify-between items-center gap-3">
              <div className="flex items-center gap-3">
                {e.photoDataUrl && <img src={e.photoDataUrl} alt={e.routeName} className="w-12 h-12 rounded object-cover" />}
                <div>
                  <div><span className="font-mono text-slate-400 mr-2">{e.dateYmd}</span><strong>{e.routeName}</strong> · {e.activity}{e.distanceKm ? ` (${e.distanceKm} km)` : ''}{e.duration ? ` · ${e.duration}` : ''}</div>
                  <div className="text-slate-500">{e.conditions}{e.participants ? ` · Party: ${e.participants}` : ''}{e.notes ? ` · ${e.notes}` : ''}</div>
                </div>
              </div>
              <div className="flex gap-2">
                {e.lat && e.lon && Number.isFinite(Number(e.lat)) && Number.isFinite(Number(e.lon)) && (
                  <button type="button" onClick={() => downloadText(serializeGpx11({name: e.routeName, desc: e.notes, segments: [{points: [{lat: Number(e.lat), lon: Number(e.lon)}]}]}), `${e.routeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.gpx`, 'application/gpx+xml')} className="text-blue-600 hover:underline">Export GPX</button>
                )}
                <button type="button" onClick={() => {
                  setEditingId(e.id); setDateYmd(e.dateYmd); setRouteName(e.routeName); setActivity(e.activity);
                  setDistanceKm(e.distanceKm); setDuration(e.duration || ''); setParticipants(e.participants || '');
                  setConditions(e.conditions); setNotes(e.notes); setLat(e.lat || ''); setLon(e.lon || ''); setPhotoDataUrl(e.photoDataUrl || '');
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', e.id); setEntries((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1140 Outdoor Activity Log
const ACTIVITY_PRESETS = ['Hiking', 'Trekking', 'Camping', 'Cycling', 'Kayaking', 'Climbing', 'Fishing', 'Birdwatching', 'Custom'] as const;
interface OutActivityItem { id: string; kind: 'b12_out_activity'; dateYmd: string; category: string; durationMin: number; distanceKm: number; notes: string; }

const OutdoorActivityLogTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<OutActivityItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [category, setCategory] = useState<string>('Hiking');
  const [customCategory, setCustomCategory] = useState('');
  const [durationMin, setDurationMin] = useState('90');
  const [distanceKm, setDistanceKm] = useState('8.5');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<OutActivityItem>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b12_out_activity')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setCategory('Hiking');
    setCustomCategory('');
    setDurationMin('90');
    setDistanceKm('8.5');
    setNotes('');
    setErr('');
  };

  const totalHours = (logs.reduce((s, l) => s + l.durationMin, 0) / 60).toFixed(1);
  const totalDist = logs.reduce((s, l) => s + l.distanceKm, 0).toFixed(1);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Sessions</div><div className="text-lg font-bold">{logs.length}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Total Hours</div><div className="text-lg font-bold text-blue-600">{totalHours} h</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Total Distance</div><div className="text-lg font-bold">{totalDist} km</div></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Outdoor Activity' : 'Log Outdoor Activity'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {ACTIVITY_PRESETS.map((p) => <option key={p}>{p}</option>)}
            </select>
            <input type="number" min={1} value={durationMin} onChange={(e) => setDurationMin(e.target.value)} placeholder="Duration (min)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="number" step="0.1" value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} placeholder="Distance (km)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          {category === 'Custom' && <input value={customCategory} onChange={(e) => setCustomCategory(e.target.value)} placeholder="Custom activity name *" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />}
          <div className="flex flex-wrap gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Session notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              const cat = category === 'Custom' ? customCategory.trim() : category;
              if (!cat) { setErr('Custom activity name is required.'); return; }
              setErr('');
              const rec: OutActivityItem = {id: editingId || makeOutdoorId('act'), kind: 'b12_out_activity', dateYmd, category: cat, durationMin: Math.max(1, Number(durationMin) || 30), distanceKm: Math.max(0, Number(distanceKm) || 0), notes: notes.trim()};
              await dbPut('toolState', rec);
              setLogs((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Activity' : 'Log Activity'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Activity', 'DurationMin', 'DistanceKm', 'Notes'], logs.map((l) => [l.dateYmd, l.category, l.durationMin, l.distanceKm, l.notes])), 'outdoor-activities.csv', 'text/csv;charset=utf-8')} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {logs.length === 0 && <div className="p-6 text-center text-slate-500">No outdoor activity sessions logged yet.</div>}
          {logs.map((l) => (
            <div key={l.id} className="p-3 flex justify-between items-center gap-2">
              <div><span className="font-mono text-slate-400 mr-2">{l.dateYmd}</span><strong>{l.category}</strong> · <span className="font-mono">{l.durationMin}m · {l.distanceKm}km</span>{l.notes ? ` · ${l.notes}` : ''}</div>
              <div className="flex gap-2">
                <button type="button" onClick={() => {
                  setEditingId(l.id); setDateYmd(l.dateYmd);
                  if ((ACTIVITY_PRESETS as readonly string[]).includes(l.category)) { setCategory(l.category); setCustomCategory(''); }
                  else { setCategory('Custom'); setCustomCategory(l.category); }
                  setDurationMin(String(l.durationMin)); setDistanceKm(String(l.distanceKm)); setNotes(l.notes);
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

// #1141 Fishing Trip Journal (HYBRID)
interface FishingTrip { id: string; kind: 'b12_out_fish_trip'; dateYmd: string; waterbody: string; weatherNote: string; equipment?: string; baitOrLure: string; catchSummary: string; notes: string; }

const FishingTripJournalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [trips, setTrips] = useState<FishingTrip[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [waterbody, setWaterbody] = useState('');
  const [weatherNote, setWeatherNote] = useState('');
  const [equipment, setEquipment] = useState('');
  const [baitOrLure, setBaitOrLure] = useState('');
  const [catchSummary, setCatchSummary] = useState('');
  const [notes, setNotes] = useState('');
  const [lat, setLat] = useState('44.27');
  const [lon, setLon] = useState('-71.30');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<FishingTrip>('toolState').then((all) => setTrips(all.filter((x) => x.kind === 'b12_out_fish_trip')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setWaterbody('');
    setWeatherNote('');
    setEquipment('');
    setBaitOrLure('');
    setCatchSummary('');
    setNotes('');
    setErr('');
  };

  const fetchOptionalWeather = async () => {
    try {
      const res = await fetchWithTimeout(`https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,wind_speed_10m,surface_pressure`);
      const data = await res.json();
      const cur = data?.current;
      if (cur) {
        setWeatherNote(`Open-Meteo verified: ${cur.temperature_2m}°C, Wind ${cur.wind_speed_10m} km/h, Pressure ${cur.surface_pressure} hPa`);
        showToast('Fetched live Open-Meteo weather snapshot', 'success');
      }
    } catch (ex) {
      showToast(ex instanceof Error ? ex.message : 'Unable to fetch weather offline', 'error');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Fishing Trip' : 'Log Fishing Trip'}</h3>
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Waterbody', 'Equipment', 'Bait/Lure', 'Weather', 'Catch Summary', 'Notes'], trips.map((t) => [t.dateYmd, t.waterbody, t.equipment || '', t.baitOrLure, t.weatherNote, t.catchSummary, t.notes])), 'fishing-trips.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={waterbody} onChange={(e) => setWaterbody(e.target.value)} placeholder="Lake / River / Coast *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={equipment} onChange={(e) => setEquipment(e.target.value)} placeholder="Rod / Line weight / Reel" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={baitOrLure} onChange={(e) => setBaitOrLure(e.target.value)} placeholder="Bait / Lure / Fly" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <input value={lat} onChange={(e) => setLat(e.target.value)} placeholder="Lat" className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={lon} onChange={(e) => setLon(e.target.value)} placeholder="Lon" className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={fetchOptionalWeather} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Fetch Open-Meteo Weather (Optional)</button>
            <input value={weatherNote} onChange={(e) => setWeatherNote(e.target.value)} placeholder="Manual or fetched conditions note" className="flex-1 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={catchSummary} onChange={(e) => setCatchSummary(e.target.value)} placeholder="Catch summary" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Water clarity / trip notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!waterbody.trim()) { setErr('Waterbody or fishing location is required.'); return; }
              setErr('');
              const rec: FishingTrip = {id: editingId || makeOutdoorId('ftrip'), kind: 'b12_out_fish_trip', dateYmd, waterbody: waterbody.trim(), weatherNote: weatherNote.trim(), equipment: equipment.trim(), baitOrLure: baitOrLure.trim(), catchSummary: catchSummary.trim(), notes: notes.trim()};
              await dbPut('toolState', rec);
              setTrips((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Trip' : 'Save Trip'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>
        <div className="space-y-2">
          {trips.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No fishing trips recorded yet.</div>}
          {trips.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-start gap-2">
              <div>
                <strong>{t.waterbody}</strong> · <span className="font-mono">{t.dateYmd}</span>{t.equipment ? ` · ${t.equipment}` : ''}{t.baitOrLure ? ` · ${t.baitOrLure}` : ''}
                <div className="text-slate-500">{t.weatherNote}{t.catchSummary ? ` · ${t.catchSummary}` : ''}{t.notes ? ` · ${t.notes}` : ''}</div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => {
                  setEditingId(t.id); setDateYmd(t.dateYmd); setWaterbody(t.waterbody); setEquipment(t.equipment || '');
                  setBaitOrLure(t.baitOrLure); setWeatherNote(t.weatherNote); setCatchSummary(t.catchSummary); setNotes(t.notes);
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', t.id); setTrips((p) => p.filter((x) => x.id !== t.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1142 Fish Catch Register
interface FishCatch { id: string; kind: 'b12_out_fish_catch'; dateYmd: string; species: string; count?: number; lengthCm: string; weightKg: string; disposition: 'Released' | 'Retained'; location: string; photoDataUrl?: string; }

const FishCatchRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [catches, setCatches] = useState<FishCatch[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [species, setSpecies] = useState('');
  const [count, setCount] = useState('1');
  const [lengthCm, setLengthCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [disposition, setDisposition] = useState<'Released' | 'Retained'>('Released');
  const [location, setLocation] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<FishCatch>('toolState').then((all) => setCatches(all.filter((x) => x.kind === 'b12_out_fish_catch')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setSpecies('');
    setCount('1');
    setLengthCm('');
    setWeightKg('');
    setDisposition('Released');
    setLocation('');
    setPhotoDataUrl('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <Fish className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Angler self-recorded log only: No AI species identification or legal regulation advice. Always consult official local fishing licences, season dates, size limits, and protected species laws.</span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Fish Catch' : 'Log Fish Catch'}</h3>
            <div className="flex gap-2">
              <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Species', 'Count', 'LengthCm', 'WeightKg', 'Disposition', 'Location'], catches.map((c) => [c.dateYmd, c.species, c.count || 1, c.lengthCm, c.weightKg, c.disposition, c.location])), 'fish-catches.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
              <button type="button" onClick={() => downloadText(JSON.stringify(catches, null, 2), 'fish-catches.json', 'application/json')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
            </div>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={species} onChange={(e) => setSpecies(e.target.value)} placeholder="User-identified species *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} placeholder="Count" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="number" step="0.1" value={lengthCm} onChange={(e) => setLengthCm(e.target.value)} placeholder="Length (cm)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="number" step="0.01" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder="Weight (kg)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={disposition} onChange={(e) => setDisposition(e.target.value as 'Released' | 'Retained')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Released</option><option>Retained</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhotoDataUrl(await readFileAsDataUrlSafe(f).catch(() => '')); }} className="text-[11px]" />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Waterbody / spot" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!species.trim()) { setErr('Species name is required.'); return; }
              setErr('');
              const rec: FishCatch = {id: editingId || makeOutdoorId('ctch'), kind: 'b12_out_fish_catch', dateYmd, species: species.trim(), count: Math.max(1, Number(count) || 1), lengthCm, weightKg, disposition, location: location.trim(), photoDataUrl: photoDataUrl || undefined};
              await dbPut('toolState', rec);
              setCatches((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Catch' : 'Record Catch'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>
        <div className="space-y-2">
          {catches.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No fish catches recorded yet.</div>}
          {catches.map((c) => (
            <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center gap-3">
              <div className="flex items-center gap-3">
                {c.photoDataUrl && <img src={c.photoDataUrl} alt={c.species} className="w-10 h-10 rounded object-cover" />}
                <div><strong>{c.species}</strong> ×{c.count || 1} [Owner ID] · <span className="font-mono">{c.dateYmd} · {c.lengthCm || '—'} cm / {c.weightKg || '—'} kg</span>{c.location ? ` · ${c.location}` : ''} · <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{c.disposition}</span></div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => {
                  setEditingId(c.id); setDateYmd(c.dateYmd); setSpecies(c.species); setCount(String(c.count || 1));
                  setLengthCm(c.lengthCm); setWeightKg(c.weightKg); setDisposition(c.disposition); setLocation(c.location); setPhotoDataUrl(c.photoDataUrl || '');
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', c.id); setCatches((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1143 Birdwatching Journal
interface BirdSighting { id: string; kind: 'b12_out_bird_log'; dateYmd: string; species: string; count: number; location?: string; habitat: string; audioNote: string; photoDataUrl?: string; notes: string; }

const BirdwatchingJournalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sightings, setSightings] = useState<BirdSighting[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [species, setSpecies] = useState('');
  const [count, setCount] = useState('1');
  const [location, setLocation] = useState('');
  const [habitat, setHabitat] = useState('');
  const [audioNote, setAudioNote] = useState('');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<BirdSighting>('toolState').then((all) => setSightings(all.filter((x) => x.kind === 'b12_out_bird_log')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setSpecies('');
    setCount('1');
    setLocation('');
    setHabitat('');
    setAudioNote('');
    setNotes('');
    setPhotoDataUrl('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Personal field sighting log — species names are observer-entered without automated visual or audio AI identification claims.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Bird Sighting' : 'Log Bird Sighting'}</h3>
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Species', 'Count', 'Location', 'Habitat', 'Audio Ref', 'Notes'], sightings.map((s) => [s.dateYmd, s.species, s.count, s.location || '', s.habitat, s.audioNote, s.notes])), 'birdwatching-journal.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={species} onChange={(e) => setSpecies(e.target.value)} placeholder="Observed species *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} placeholder="Count" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Site / Park location *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={habitat} onChange={(e) => setHabitat(e.target.value)} placeholder="Habitat (marsh, canopy)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhotoDataUrl(await readFileAsDataUrlSafe(f).catch(() => '')); }} className="text-[11px]" />
            <input value={audioNote} onChange={(e) => setAudioNote(e.target.value)} placeholder="Call / audio ref" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Plumage / behaviour notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!species.trim() || !location.trim()) { setErr('Observed species and location are required.'); return; }
              setErr('');
              const rec: BirdSighting = {id: editingId || makeOutdoorId('brdlog'), kind: 'b12_out_bird_log', dateYmd, species: species.trim(), count: Math.max(1, Number(count) || 1), location: location.trim(), habitat: habitat.trim(), audioNote: audioNote.trim(), notes: notes.trim(), photoDataUrl: photoDataUrl || undefined};
              await dbPut('toolState', rec);
              setSightings((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Sighting' : 'Log Sighting'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>
        <div className="space-y-2">
          {sightings.length === 0 && <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No bird sightings logged yet.</div>}
          {sightings.map((s) => (
            <div key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center gap-3">
              <div className="flex items-center gap-3">
                {s.photoDataUrl && <img src={s.photoDataUrl} alt={s.species} className="w-10 h-10 rounded object-cover" />}
                <div><strong>{s.species}</strong> ×{s.count} · <span className="font-mono">{s.dateYmd}</span>{s.location ? ` · ${s.location}` : ''}{s.habitat ? ` (${s.habitat})` : ''}<div className="text-slate-500">{[s.audioNote, s.notes].filter(Boolean).join(' · ')}</div></div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => {
                  setEditingId(s.id); setDateYmd(s.dateYmd); setSpecies(s.species); setCount(String(s.count));
                  setLocation(s.location || ''); setHabitat(s.habitat); setAudioNote(s.audioNote); setNotes(s.notes); setPhotoDataUrl(s.photoDataUrl || '');
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', s.id); setSightings((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1144 Bird Species Checklist
interface BirdChecklistItem { id: string; kind: 'b12_out_bird_chk'; commonName: string; scientificName: string; habitat: string; location?: string; notes?: string; observed: boolean; firstSeenYmd?: string; }

const BirdSpeciesChecklistTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [list, setList] = useState<BirdChecklistItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [commonName, setCommonName] = useState('');
  const [scientificName, setScientificName] = useState('');
  const [habitat, setHabitat] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'observed' | 'needed'>('all');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<BirdChecklistItem>('toolState').then(async (all) => {
      const existing = all.filter((x) => x.kind === 'b12_out_bird_chk');
      if (existing.length > 0) {
        setList(existing);
      } else {
        const seeded: BirdChecklistItem[] = STARTER_BIRDS.map((b, i) => ({
          id: `bchk_seed_${i}`,
          kind: 'b12_out_bird_chk',
          commonName: b.commonName,
          scientificName: b.scientificName,
          habitat: b.habitat,
          observed: false,
        }));
        for (const item of seeded) await dbPut('toolState', item);
        setList(seeded);
      }
    });
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setCommonName('');
    setScientificName('');
    setHabitat('');
    setLocation('');
    setNotes('');
    setErr('');
  };

  const visible = list.filter((b) => filterMode === 'all' || (filterMode === 'observed' ? b.observed : !b.observed));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Species Entry' : 'Add Bird Species to Checklist'}</h3>
          {err && <div className="text-rose-600">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={commonName} onChange={(e) => setCommonName(e.target.value)} placeholder="Species common name *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={scientificName} onChange={(e) => setScientificName(e.target.value)} placeholder="Scientific name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 italic" />
            <input value={habitat} onChange={(e) => setHabitat(e.target.value)} placeholder="Habitat" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Sighting location" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Checklist notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!commonName.trim()) { setErr('Species common name is required.'); return; }
              setErr('');
              const existing = list.find((x) => x.id === editingId);
              const rec: BirdChecklistItem = {id: editingId || makeOutdoorId('bchk'), kind: 'b12_out_bird_chk', commonName: commonName.trim(), scientificName: scientificName.trim(), habitat: habitat.trim(), location: location.trim(), notes: notes.trim(), observed: existing?.observed || false, firstSeenYmd: existing?.firstSeenYmd};
              await dbPut('toolState', rec);
              setList((p) => (editingId ? p.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update' : '+ Add Species'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="flex gap-1.5">
            {(['all', 'observed', 'needed'] as const).map((m) => (
              <button key={m} type="button" onClick={() => setFilterMode(m)} className={`px-3 py-1 rounded-lg border capitalize ${filterMode === m ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{m}</button>
            ))}
          </div>
          <button type="button" onClick={() => downloadText(buildCsv(['Common Name', 'Scientific Name', 'Habitat', 'Location', 'Notes', 'Observed', 'First Seen'], list.map((b) => [b.commonName, b.scientificName, b.habitat, b.location || '', b.notes || '', b.observed ? 'Yes' : 'No', b.firstSeenYmd || ''])), 'bird-species-checklist.csv', 'text/csv;charset=utf-8')} className="text-blue-600 hover:underline">Export CSV</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {visible.length === 0 && <div className="p-6 text-center text-slate-500">No species match this filter yet.</div>}
          {visible.map((b) => (
            <div key={b.id} className="p-3 flex justify-between items-center gap-2">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={b.observed} onChange={async () => { const u = {...b, observed: !b.observed, firstSeenYmd: !b.observed ? todayYmd() : b.firstSeenYmd}; await dbPut('toolState', u); setList((p) => p.map((x) => (x.id === u.id ? u : x))); }} />
                <span><strong>{b.commonName}</strong> <em className="text-slate-400">{b.scientificName}</em> · {b.habitat}{b.location ? ` · ${b.location}` : ''}{b.firstSeenYmd ? ` · Seen ${b.firstSeenYmd}` : ''}{b.notes ? ` · ${b.notes}` : ''}</span>
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setEditingId(b.id); setCommonName(b.commonName); setScientificName(b.scientificName); setHabitat(b.habitat); setLocation(b.location || ''); setNotes(b.notes || ''); }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', b.id); setList((p) => p.filter((x) => x.id !== b.id)); }} className="text-rose-600 hover:underline">Remove</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1145 Nature Observation Journal
interface NatureObsItem { id: string; kind: 'b12_out_nature'; dateYmd: string; category: string; subject: string; tags: string; gpsLabel?: string; photoDataUrl?: string; notes: string; }

const NatureObservationJournalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [items, setItems] = useState<NatureObsItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [category, setCategory] = useState('Plants');
  const [subject, setSubject] = useState('');
  const [tags, setTags] = useState('');
  const [gpsLabel, setGpsLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [search, setSearch] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<NatureObsItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b12_out_nature')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setCategory('Plants');
    setSubject('');
    setTags('');
    setGpsLabel('');
    setNotes('');
    setPhotoDataUrl('');
    setErr('');
  };

  const visible = items.filter((i) => !search.trim() || i.subject.toLowerCase().includes(search.toLowerCase()) || i.tags.toLowerCase().includes(search.toLowerCase()) || i.category.toLowerCase().includes(search.toLowerCase()) || i.dateYmd.includes(search.trim()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Field notebook only — never consume or handle wild plants, fungi, or berries based on personal notes; no automated edibility or taxonomic identification is provided.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Observation' : 'Log Nature Observation'}</h3>
            <div className="flex gap-2">
              {editingId && <button type="button" onClick={clearForm} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel Edit</button>}
              <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Category', 'Subject', 'Tags', 'GPS', 'Notes'], items.map((i) => [i.dateYmd, i.category, i.subject, i.tags, i.gpsLabel || '', i.notes])), 'nature-observations.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
            </div>
          </div>
          {err && <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Plants</option><option>Fungi</option><option>Insects</option><option>Mammals</option><option>Landscape</option><option>Natural Events</option><option>Weather / Sky</option>
            </select>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Observed subject *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Tags (alpine, bark, lichen)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" onClick={() => {
              if (!navigator.geolocation) { showToast('Geolocation unavailable', 'error'); return; }
              navigator.geolocation.getCurrentPosition((pos) => { setGpsLabel(`${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`); showToast('Optional GPS captured', 'success'); }, () => showToast('Location access denied', 'error'));
            }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {gpsLabel || 'Optional GPS'}</button>
            <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhotoDataUrl(await readFileAsDataUrlSafe(f).catch(() => '')); }} className="text-[11px]" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observation notes" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!subject.trim()) { setErr('Please enter an observed subject.'); return; }
              const rec: NatureObsItem = {id: editingId || makeOutdoorId('nat'), kind: 'b12_out_nature', dateYmd, category, subject: subject.trim(), tags: tags.trim(), gpsLabel: gpsLabel || undefined, photoDataUrl: photoDataUrl || undefined, notes: notes.trim()};
              await dbPut('toolState', rec);
              setItems((p) => (editingId ? p.map((x) => (x.id === editingId ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update' : 'Save'}</button>
          </div>
        </div>

        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by subject, category, tag, or YYYY-MM-DD..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        <div className="space-y-2">
          {visible.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
              {items.length === 0 ? 'No nature observations logged yet. Record plants, landscapes, weather, or natural events above.' : 'No observations match your current search filter.'}
            </div>
          ) : visible.map((i) => (
            <div key={i.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center gap-3">
              <div className="flex items-center gap-3">
                {i.photoDataUrl && <img src={i.photoDataUrl} alt={i.subject} className="w-10 h-10 rounded object-cover" />}
                <div><strong>{i.subject}</strong> ({i.category}) · <span className="font-mono">{i.dateYmd}</span>{i.gpsLabel ? ` · GPS: ${i.gpsLabel}` : ''}<div className="text-slate-500">{i.tags ? `#${i.tags}` : ''} {i.notes}</div></div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button type="button" onClick={() => {
                  setEditingId(i.id);
                  setDateYmd(i.dateYmd);
                  setCategory(i.category);
                  setSubject(i.subject);
                  setTags(i.tags);
                  setGpsLabel(i.gpsLabel || '');
                  setNotes(i.notes);
                  setPhotoDataUrl(i.photoDataUrl || '');
                  setErr('');
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', i.id); setItems((p) => p.filter((x) => x.id !== i.id)); if (editingId === i.id) clearForm(); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1146 Outdoor Photography Planner
interface PhotoPlanItem { id: string; kind: 'b12_out_photo_plan'; title: string; subject?: string; location: string; targetDateYmd: string; cameraEquipment?: string; lens?: string; lightingNotes?: string; shotList: string; gearNote: string; refImageDataUrl?: string; }

const OutdoorPhotographyPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [plans, setPlans] = useState<PhotoPlanItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [location, setLocation] = useState('');
  const [targetDateYmd, setTargetDateYmd] = useState(todayYmd);
  const [cameraEquipment, setCameraEquipment] = useState('');
  const [lens, setLens] = useState('');
  const [lightingNotes, setLightingNotes] = useState('');
  const [shotList, setShotList] = useState('');
  const [gearNote, setGearNote] = useState('');
  const [refImageDataUrl, setRefImageDataUrl] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PhotoPlanItem>('toolState').then((all) => setPlans(all.filter((x) => x.kind === 'b12_out_photo_plan')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setTitle('');
    setSubject('');
    setLocation('');
    setTargetDateYmd(todayYmd());
    setCameraEquipment('');
    setLens('');
    setLightingNotes('');
    setShotList('');
    setGearNote('');
    setRefImageDataUrl('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3.5 flex flex-wrap justify-between items-center gap-2">
          <span className="text-blue-900 dark:text-blue-200 font-medium flex items-center gap-1.5"><Sun className="w-4 h-4" /> Check exact solar twilight windows before your shoot:</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => onOpenTool?.('b11-1063-golden-hour-calculator')} className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold">Golden Hour (#1063)</button>
            <button type="button" onClick={() => onOpenTool?.('b11-1064-blue-hour-calculator')} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold">Blue Hour (#1064)</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Photography Plan' : 'New Photography Plan'}</h3>
            {editingId && <button type="button" onClick={clearForm} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel Edit</button>}
          </div>
          {err && <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Shoot title *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Primary subject (Alpine reflection, birds)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Overlook / Location" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={targetDateYmd} onChange={(e) => setTargetDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={cameraEquipment} onChange={(e) => setCameraEquipment(e.target.value)} placeholder="Camera equipment / body" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={lens} onChange={(e) => setLens(e.target.value)} placeholder="Lens (e.g. 16-35mm f/2.8)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={lightingNotes} onChange={(e) => setLightingNotes(e.target.value)} placeholder="Lighting notes (sunrise azimuth, cloud cover)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={shotList} onChange={(e) => setShotList(e.target.value)} placeholder="Shot list (ridge panorama, waterfall)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={gearNote} onChange={(e) => setGearNote(e.target.value)} placeholder="Filters / tripod / batteries" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap justify-between items-center gap-2">
            <label className="flex items-center gap-2">
              <span className="text-slate-500">Reference image:</span>
              <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRefImageDataUrl(await readFileAsDataUrlSafe(f).catch(() => '')); }} className="text-[11px]" />
            </label>
            <button type="button" onClick={async () => {
              if (!title.trim()) { setErr('Please enter a shoot title.'); return; }
              const rec: PhotoPlanItem = {
                id: editingId || makeOutdoorId('phpl'),
                kind: 'b12_out_photo_plan',
                title: title.trim(),
                subject: subject.trim(),
                location: location.trim(),
                targetDateYmd,
                cameraEquipment: cameraEquipment.trim(),
                lens: lens.trim(),
                lightingNotes: lightingNotes.trim(),
                shotList: shotList.trim(),
                gearNote: gearNote.trim(),
                refImageDataUrl: refImageDataUrl || undefined,
              };
              await dbPut('toolState', rec);
              setPlans((p) => (editingId ? p.map((x) => (x.id === editingId ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Plan' : 'Save Plan'}</button>
          </div>
        </div>
        <div className="space-y-2">
          {plans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
              No photography plans saved yet. Create a shoot plan with camera, lens, lighting, and reference image above.
            </div>
          ) : plans.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center gap-3">
              <div className="flex items-center gap-3">
                {p.refImageDataUrl && <img src={p.refImageDataUrl} alt={p.title} className="w-12 h-12 rounded object-cover border border-slate-200 dark:border-slate-700" />}
                <div>
                  <strong>{p.title}</strong>{p.subject ? ` (${p.subject})` : ''} · <span className="font-mono">{p.targetDateYmd}</span> · {p.location || '—'}
                  <div className="text-slate-500">Camera/Lens: {p.cameraEquipment || '—'} {p.lens ? `· ${p.lens}` : ''} · Light: {p.lightingNotes || '—'}</div>
                  <div className="text-slate-500">Shots: {p.shotList || '—'} · Accessories: {p.gearNote || '—'}</div>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button type="button" onClick={() => {
                  setEditingId(p.id);
                  setTitle(p.title);
                  setSubject(p.subject || '');
                  setLocation(p.location);
                  setTargetDateYmd(p.targetDateYmd);
                  setCameraEquipment(p.cameraEquipment || '');
                  setLens(p.lens || '');
                  setLightingNotes(p.lightingNotes || '');
                  setShotList(p.shotList);
                  setGearNote(p.gearNote);
                  setRefImageDataUrl(p.refImageDataUrl || '');
                  setErr('');
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', p.id); setPlans((prev) => prev.filter((x) => x.id !== p.id)); if (editingId === p.id) clearForm(); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1147 Outdoor Photography Shot Log
interface PhotoShotLogItem { id: string; kind: 'b12_out_shot_log'; dateYmd: string; timeHm?: string; subject: string; camera: string; lens: string; settings: string; location: string; notes?: string; photoDataUrl?: string; }

const OutdoorPhotographyShotLogTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [shots, setShots] = useState<PhotoShotLogItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [timeHm, setTimeHm] = useState('06:30');
  const [subject, setSubject] = useState('');
  const [camera, setCamera] = useState('');
  const [lens, setLens] = useState('');
  const [settings, setSettings] = useState('f/8 · 1/125s · ISO 100');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [search, setSearch] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PhotoShotLogItem>('toolState').then((all) => setShots(all.filter((x) => x.kind === 'b12_out_shot_log')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setDateYmd(todayYmd());
    setTimeHm('06:30');
    setSubject('');
    setCamera('');
    setLens('');
    setSettings('f/8 · 1/125s · ISO 100');
    setLocation('');
    setNotes('');
    setPhotoDataUrl('');
    setErr('');
  };

  const visible = shots.filter((s) => !search.trim() || `${s.subject} ${s.camera} ${s.lens} ${s.location} ${s.notes || ''} ${s.dateYmd}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Logged Shot' : 'Log Outdoor Shot'}</h3>
            {editingId && <button type="button" onClick={clearForm} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel Edit</button>}
          </div>
          {err && <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="time" value={timeHm} onChange={(e) => setTimeHm(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Shot subject *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={camera} onChange={(e) => setCamera(e.target.value)} placeholder="Camera body" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={lens} onChange={(e) => setLens(e.target.value)} placeholder="Lens (e.g. 24-70mm)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={settings} onChange={(e) => setSettings(e.target.value)} placeholder="Aperture / Shutter / ISO" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Field / exposure notes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhotoDataUrl(await readFileAsDataUrlSafe(f).catch(() => '')); }} className="text-[11px]" />
            <button type="button" onClick={async () => {
              if (!subject.trim()) { setErr('Please enter a shot subject.'); return; }
              const rec: PhotoShotLogItem = {id: editingId || makeOutdoorId('shot'), kind: 'b12_out_shot_log', dateYmd, timeHm, subject: subject.trim(), camera: camera.trim(), lens: lens.trim(), settings: settings.trim(), location: location.trim(), notes: notes.trim(), photoDataUrl: photoDataUrl || undefined};
              await dbPut('toolState', rec);
              setShots((p) => (editingId ? p.map((x) => (x.id === editingId ? rec : x)) : [rec, ...p]));
              clearForm();
            }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold flex items-center gap-1"><Camera className="w-3.5 h-3.5" /> {editingId ? 'Update Shot' : 'Log Shot'}</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Time', 'Subject', 'Camera', 'Lens', 'Settings', 'Location', 'Notes'], shots.map((s) => [s.dateYmd, s.timeHm || '', s.subject, s.camera, s.lens, s.settings, s.location, s.notes || ''])), 'outdoor-shot-log.csv', 'text/csv;charset=utf-8')} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter shots by subject, camera, lens, or location..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {visible.length === 0 ? (
            <div className="md:col-span-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
              {shots.length === 0 ? 'No photography shots logged yet. Record camera, lens, time, and exposure settings above.' : 'No shots match your filter.'}
            </div>
          ) : visible.map((s) => (
            <div key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center gap-3">
              <div className="flex items-center gap-3">
                {s.photoDataUrl && <img src={s.photoDataUrl} alt={s.subject} className="w-12 h-12 rounded object-cover" />}
                <div>
                  <strong>{s.subject}</strong> · <span className="font-mono">{s.dateYmd}{s.timeHm ? ` ${s.timeHm}` : ''}</span>{s.location ? ` · ${s.location}` : ''}
                  <div className="font-mono text-[11px] text-slate-500">{s.camera} {s.lens} · {s.settings}</div>
                  {s.notes && <div className="text-slate-500">{s.notes}</div>}
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button type="button" onClick={() => {
                  setEditingId(s.id);
                  setDateYmd(s.dateYmd);
                  setTimeHm(s.timeHm || '06:30');
                  setSubject(s.subject);
                  setCamera(s.camera);
                  setLens(s.lens);
                  setSettings(s.settings);
                  setLocation(s.location);
                  setNotes(s.notes || '');
                  setPhotoDataUrl(s.photoDataUrl || '');
                  setErr('');
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', s.id); setShots((p) => p.filter((x) => x.id !== s.id)); if (editingId === s.id) clearForm(); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1148 Outdoor Activity Group Register
interface GroupMember {
  id: string;
  kind: 'b12_out_group';
  groupName?: string;
  memberName: string;
  role: string;
  contactDetails?: string;
  sharedGear: string;
  emergencyContact: string;
  participationStatus?: 'Confirmed' | 'Pending' | 'Backup' | 'Declined';
  notes?: string;
}

const OutdoorActivityGroupRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState('Cascade Summit Crew');
  const [memberName, setMemberName] = useState('');
  const [role, setRole] = useState('Hiker');
  const [contactDetails, setContactDetails] = useState('');
  const [sharedGear, setSharedGear] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [participationStatus, setParticipationStatus] = useState<'Confirmed' | 'Pending' | 'Backup' | 'Declined'>('Confirmed');
  const [notes, setNotes] = useState('');
  const [maskContacts, setMaskContacts] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<GroupMember>('toolState').then((all) => setMembers(all.filter((x) => x.kind === 'b12_out_group')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setMemberName('');
    setRole('Hiker');
    setContactDetails('');
    setSharedGear('');
    setEmergencyContact('');
    setParticipationStatus('Confirmed');
    setNotes('');
    setErr('');
  };

  const maskValue = (v?: string) => {
    if (!v) return '—';
    return maskContacts ? `${v.slice(0, 3)}••••${v.slice(-2)}` : v;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm flex items-center gap-1.5"><Users className="w-4 h-4 text-blue-600" /> {editingId ? 'Edit Roster Participant' : 'Outdoor Group Roster'}</h3>
            <div className="flex gap-2">
              {editingId && <button type="button" onClick={clearForm} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel Edit</button>}
              <button type="button" onClick={() => setMaskContacts((m) => !m)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1">
                {maskContacts ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />} {maskContacts ? 'Reveal Contacts' : 'Mask Contacts'}
              </button>
              <button type="button" onClick={() => downloadText(buildCsv(['Group', 'Name', 'Role', 'Status', 'Contact', 'Shared Gear', 'Emergency Contact', 'Notes'], members.map((m) => [m.groupName || '', m.memberName, m.role, m.participationStatus || 'Confirmed', maskContacts ? '[REDACTED]' : (m.contactDetails || ''), m.sharedGear, maskContacts ? '[REDACTED]' : m.emergencyContact, m.notes || ''])), 'outdoor-group-roster.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export {maskContacts ? 'Redacted ' : ''}CSV</button>
            </div>
          </div>
          {err && <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Trip / Group name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={memberName} onChange={(e) => setMemberName(e.target.value)} placeholder="Participant name *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role (Lead, Navigator, First Aid)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={participationStatus} onChange={(e) => setParticipationStatus(e.target.value as 'Confirmed' | 'Pending' | 'Backup' | 'Declined')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Confirmed</option><option>Pending</option><option>Backup</option><option>Declined</option>
            </select>
            <input value={contactDetails} onChange={(e) => setContactDetails(e.target.value)} placeholder="Member contact (masked)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={sharedGear} onChange={(e) => setSharedGear(e.target.value)} placeholder="Shared gear carried" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="ICE emergency contact (masked)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1.5">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (diet/carpool)" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" onClick={async () => {
                if (!memberName.trim()) { setErr('Please enter a participant name.'); return; }
                const rec: GroupMember = {
                  id: editingId || makeOutdoorId('grp'),
                  kind: 'b12_out_group',
                  groupName: groupName.trim(),
                  memberName: memberName.trim(),
                  role: role.trim(),
                  contactDetails: contactDetails.trim(),
                  sharedGear: sharedGear.trim(),
                  emergencyContact: emergencyContact.trim(),
                  participationStatus,
                  notes: notes.trim(),
                };
                await dbPut('toolState', rec);
                setMembers((p) => (editingId ? p.map((x) => (x.id === editingId ? rec : x)) : [...p, rec]));
                clearForm();
              }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update' : 'Add'}</button>
            </div>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {members.length === 0 ? (
            <div className="p-6 text-center text-slate-500">
              No participants added to this group roster yet. Personal contact &amp; emergency details remain masked by default.
            </div>
          ) : members.map((m) => (
            <div key={m.id} className="p-3 flex justify-between items-center gap-2">
              <div>
                <strong>{m.memberName}</strong>{m.groupName ? ` [${m.groupName}]` : ''} · {m.role} · <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">{m.participationStatus || 'Confirmed'}</span>
                <div className="text-slate-500">Contact: <span className="font-mono">{maskValue(m.contactDetails)}</span> · ICE: <span className="font-mono">{maskValue(m.emergencyContact)}</span>{m.sharedGear ? ` · Gear: ${m.sharedGear}` : ''}{m.notes ? ` · ${m.notes}` : ''}</div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button type="button" onClick={() => {
                  setEditingId(m.id);
                  setGroupName(m.groupName || 'Cascade Summit Crew');
                  setMemberName(m.memberName);
                  setRole(m.role);
                  setContactDetails(m.contactDetails || '');
                  setSharedGear(m.sharedGear);
                  setEmergencyContact(m.emergencyContact);
                  setParticipationStatus(m.participationStatus || 'Confirmed');
                  setNotes(m.notes || '');
                  setErr('');
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', m.id); setMembers((p) => p.filter((x) => x.id !== m.id)); if (editingId === m.id) clearForm(); }} className="text-rose-600 hover:underline">Remove</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1149 Outdoor Trip Cost Splitter
const OutdoorTripCostSplitterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [mode, setMode] = useState<'equal' | 'exact' | 'percent'>('equal');
  const [tripLabel, setTripLabel] = useState('Pine Ridge Weekend');
  const [participants, setParticipants] = useState<OutdoorSplitParticipant[]>([
    {name: 'Alex', paid: 120, exactShare: 75, percentShare: 40},
    {name: 'Sam', paid: 45, exactShare: 60, percentShare: 30},
    {name: 'Jordan', paid: 15, exactShare: 45, percentShare: 30},
  ]);

  const res = useMemo(() => computeOutdoorTripSplit(participants, mode), [participants, mode]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <input value={tripLabel} onChange={(e) => setTripLabel(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
            <div className="flex gap-1.5">
              {(['equal', 'exact', 'percent'] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)} className={`px-3 py-1.5 rounded-lg border capitalize ${mode === m ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>{m}</button>
              ))}
              <button type="button" onClick={() => setParticipants((p) => [...p, {name: `Camper ${p.length + 1}`, paid: 0, exactShare: 0, percentShare: 0}])} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">+ Person</button>
            </div>
          </div>

          <div className="space-y-2">
            {participants.map((p, idx) => (
              <div key={idx} className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-center">
                <input value={p.name} onChange={(e) => setParticipants((prev) => prev.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} placeholder="Name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <label className="flex items-center gap-1">Paid $<input type="number" step="0.01" value={p.paid} onChange={(e) => setParticipants((prev) => prev.map((x, i) => (i === idx ? {...x, paid: Number(e.target.value)} : x)))} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                {mode === 'exact' && <label className="flex items-center gap-1">Share $<input type="number" step="0.01" value={p.exactShare ?? 0} onChange={(e) => setParticipants((prev) => prev.map((x, i) => (i === idx ? {...x, exactShare: Number(e.target.value)} : x)))} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
                {mode === 'percent' && <label className="flex items-center gap-1">%<input type="number" step="0.1" value={p.percentShare ?? 0} onChange={(e) => setParticipants((prev) => prev.map((x, i) => (i === idx ? {...x, percentShare: Number(e.target.value)} : x)))} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
                {participants.length > 2 && <button type="button" onClick={() => setParticipants((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-600 text-left">Remove</button>}
              </div>
            ))}
          </div>
        </div>

        {!res.ok ? (
          <div className="p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {res.error}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="font-bold text-sm">Balances (Total: ${res.totalAmount})</div>
              {res.rows.map((r) => (
                <div key={r.name} className="flex justify-between font-mono py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>{r.name} (Paid ${r.paid} · Share ${r.share})</span>
                  <strong className={Number(r.net) >= 0 ? 'text-emerald-600' : 'text-rose-600'}>{Number(r.net) >= 0 ? `+${r.net}` : r.net}</strong>
                </div>
              ))}
              <button type="button" onClick={async () => {
                await pushSharedExpense({dateYmd: todayYmd(), category: 'Outdoor & Camping', amount: Number(res.totalAmount), description: `Group Trip: ${tripLabel}`});
                showToast('Logged trip total to Shared Expenses (#448)', 'success');
              }} className="mt-2 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-blue-600">Push Total to Expenses (#448)</button>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="font-bold text-sm">Settlement Transfers ({res.settlements.length})</div>
              {res.settlements.length === 0 ? <div className="text-slate-500">All balances settled!</div> : res.settlements.map((s, idx) => (
                <div key={idx} className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">
                  <strong>{s.from}</strong> → pays <strong>{s.to}</strong>: <strong>${s.amount}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1150 Outdoor Adventure Dashboard
const OutdoorAdventureDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [records, setRecords] = useState<Array<{kind?: string}>>([]);

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('toolState').then((all) => setRecords(all.filter((x) => typeof x.kind === 'string' && x.kind.startsWith('b12_out_')) as Array<{kind?: string}>));
  }, []);

  const count = (k: string) => records.filter((r) => r.kind === k).length;
  const summaryCards = [
    ['Camping Trips', count('b12_out_camp_trip')],
    ['Gear Checklist', count('b12_out_gear')],
    ['Meals Planned', count('b12_out_meal')],
    ['Food Storage Items', count('b12_out_food_store')],
    ['Fire Restriction Logs', count('b12_out_fire_check')],
    ['Maintenance Logs', count('b12_out_maint')],
    ['Hike Plans', count('b12_out_hike_plan')],
    ['Routes & Activities', count('b12_out_route') + count('b12_out_activity')],
    ['Fishing & Wildlife', count('b12_out_fish_trip') + count('b12_out_fish_catch') + count('b12_out_bird_log') + count('b12_out_bird_chk') + count('b12_out_nature')],
    ['Photos & Group Roster', count('b12_out_photo_plan') + count('b12_out_shot_log') + count('b12_out_group')],
  ] as const;

  const launchers = [
    ['#1126 Camping Trip', 'b12-1126-camping-trip-planner'],
    ['#1127 Gear Checklist', 'b12-1127-camping-gear-checklist'],
    ['#1129 Site Layout', 'b12-1129-camping-space-planner'],
    ['#1130 Camp Meals', 'b12-1130-camp-meal-planner'],
    ['#1131 Food Storage', 'b12-1131-camp-food-storage-checklist'],
    ['#1132 Fire Restrictions', 'b12-1132-campfire-restriction-checker'],
    ['#1133 Gear Maintenance', 'b12-1133-gear-maintenance-log'],
    ['#1134 Hike Planner', 'b12-1134-hiking-trip-planner'],
    ['#1135 Distance & Pace', 'b12-1135-hiking-distance-pace-analyser'],
    ['#1137 GPX Inspector', 'b12-1137-gpx-track-inspector'],
    ['#1138 GPX Editor', 'b12-1138-gpx-track-editor'],
    ['#1139 Route Journal', 'b12-1139-outdoor-route-journal'],
    ['#1141 Fishing Journal', 'b12-1141-fishing-trip-journal'],
    ['#1144 Bird Checklist', 'b12-1144-bird-species-checklist'],
    ['#1146 Photo Planner', 'b12-1146-outdoor-photography-planner'],
    ['#1149 Cost Splitter', 'b12-1149-outdoor-trip-cost-splitter'],
  ] as const;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono">
          {summaryCards.map(([label, val]) => (
            <div key={label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <div className="text-slate-500 text-[11px] font-sans">{label}</div>
              <div className="text-xl font-bold mt-1">{val}</div>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm flex items-center gap-1.5"><Mountain className="w-4 h-4 text-emerald-600" /> Launch Outdoor &amp; Camping Tools</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {launchers.map(([lbl, id]) => (
              <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left font-medium flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch12OutdoorPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b12-1139': return <OutdoorRouteJournalTool {...props} />;
    case 'b12-1140': return <OutdoorActivityLogTool {...props} />;
    case 'b12-1141': return <FishingTripJournalTool {...props} />;
    case 'b12-1142': return <FishCatchRegisterTool {...props} />;
    case 'b12-1143': return <BirdwatchingJournalTool {...props} />;
    case 'b12-1144': return <BirdSpeciesChecklistTool {...props} />;
    case 'b12-1145': return <NatureObservationJournalTool {...props} />;
    case 'b12-1146': return <OutdoorPhotographyPlannerTool {...props} />;
    case 'b12-1147': return <OutdoorPhotographyShotLogTool {...props} />;
    case 'b12-1148': return <OutdoorActivityGroupRegisterTool {...props} />;
    case 'b12-1149': return <OutdoorTripCostSplitterTool {...props} />;
    case 'b12-1150': return <OutdoorAdventureDashboardTool {...props} />;
    default: return null;
  }
}
