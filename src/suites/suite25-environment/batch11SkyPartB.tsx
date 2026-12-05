import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbGetById, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  compareTimeZones,
  DEFAULT_WORLD_ZONES,
  findMeetingOverlapSlots,
  getSupportedTimeZones,
} from '../../utils/timezoneService';
import {
  ASTRONOMY_EVENTS_2025_2027,
  buildLunarMonthCalendar,
  calcMoonPhaseDetails,
  calcMoonriseMoonsetLocal,
  calcSolarDayMetrics,
  OBSERVATION_TARGETS,
} from './batch11SkyEngines';
import {SolarMetricsTool} from './batch11SkyPartA';

function cryptoHex(): string {
  const arr = new Uint8Array(4);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

// #1066 Moon Phase Calculator
const MoonPhaseTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const phase = useMemo(() => calcMoonPhaseDetails(dateYmd), [dateYmd]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Offline synodic lunar phase calculation showing lunar age (days), illumination percentage, and next New/Full Moon dates.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-end gap-4">
          <label>
            Observation Date
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="block h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center gap-6">
          <div className="text-5xl">{phase.emoji}</div>
          <div className="space-y-1 font-mono">
            <div className="text-xl font-bold font-sans">{phase.phaseName}</div>
            <div>Illumination: <strong>{phase.illuminationPct}%</strong> · Lunar Age: <strong>{phase.ageDays} days</strong></div>
            <div className="text-slate-500">Next Full Moon: <strong>{phase.nextFullMoonYmd}</strong> · Next New Moon: <strong>{phase.nextNewMoonYmd}</strong></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1067 Moonrise & Moonset Viewer
const MoonriseMoonsetTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [latStr, setLatStr] = useState('51.5074');
  const [lonStr, setLonStr] = useState('-0.1278');
  const [tz, setTz] = useState('Europe/London');
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const zones = useMemo(() => getSupportedTimeZones(), []);

  useEffect(() => {
    dbGetById<{lat?: number; lon?: number; tz?: string}>('toolState', 'b11_sky_coords').then((saved) => {
      if (saved && typeof saved.lat === 'number' && typeof saved.lon === 'number') {
        setLatStr(String(saved.lat));
        setLonStr(String(saved.lon));
        if (saved.tz) setTz(saved.tz);
      }
    });
  }, []);

  const res = useMemo(
    () => calcMoonriseMoonsetLocal(Number(latStr), Number(lonStr), dateYmd, tz),
    [latStr, lonStr, dateYmd, tz]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses Meeus lunar ecliptic position with -0.583° horizon crossing detection. Explicitly reports dates where moonrise or moonset does not occur.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label>Latitude<input type="number" step="any" value={latStr} onChange={(e) => setLatStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Longitude<input type="number" step="any" value={lonStr} onChange={(e) => setLonStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Timezone
            <select value={tz} onChange={(e) => setTz(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {DEFAULT_WORLD_ZONES.map((z) => <option key={`m-${z}`} value={z}>{z}</option>)}
              {zones.slice(0, 100).map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </label>
        </div>
        {!res.ok ? (
          <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500">Moonrise</div>
                <div className="text-lg font-bold mt-1">{res.moonrise}</div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500">Moonset</div>
                <div className="text-lg font-bold mt-1">{res.moonset}</div>
              </div>
            </div>
            <div className="text-slate-500 text-[11px]">{res.note}</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1068 Lunar Calendar
const LunarCalendarTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const now = new Date();
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [selectedYmd, setSelectedYmd] = useState('');

  const rows = useMemo(() => buildLunarMonthCalendar(year, month), [year, month]);
  const selectedDay = rows.find((r) => r.dateYmd === selectedYmd) || rows[0];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-end">
          <label>Year<input type="number" min={1900} max={2100} value={year} onChange={(e) => setYear(Number(e.target.value) || 2026)} className="block w-24 h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Month
            <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="block h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {Array.from({length: 12}, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>{String(m).padStart(2, '0')}</option>
              ))}
            </select>
          </label>
          <span className="text-slate-500 pb-2">Click any date to inspect lunar age and illumination details.</span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 font-mono">
          {rows.map((r) => (
            <button
              key={r.dateYmd}
              type="button"
              onClick={() => setSelectedYmd(r.dateYmd)}
              className={`p-2.5 rounded-xl border text-left transition ${
                r.isExactFullHighlight
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30'
                  : r.isExactNewHighlight
                  ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="flex justify-between items-center">
                <span className="font-bold">{r.day}</span>
                <span className="text-base">{r.emoji}</span>
              </div>
              <div className="text-[10px] text-slate-500 mt-1">{r.illuminationPct}%</div>
              {r.isExactFullHighlight && <div className="text-[9px] font-sans font-bold text-amber-700 dark:text-amber-300">Full Moon</div>}
              {r.isExactNewHighlight && <div className="text-[9px] font-sans font-bold text-indigo-700 dark:text-indigo-300">New Moon</div>}
            </button>
          ))}
        </div>

        {selectedDay && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono">
            <strong>{selectedDay.dateYmd}</strong> {selectedDay.emoji} · {selectedDay.phaseName} · Illumination: {selectedDay.illuminationPct}% · Lunar Age: {selectedDay.ageDays}d
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1069 Star Observation Planner
interface StarPlanItem {
  id: string;
  kind: 'b11_star_plan';
  dateYmd: string;
  obsTime: string;
  target: string;
  location: string;
  equipment: string;
  notes: string;
}

const CATALOGUE_LINKS = [
  {name: 'SIMBAD Astronomical Database', url: 'https://simbad.cds.unistra.fr/simbad/'},
  {name: 'NASA/IPAC Extragalactic Database (NED)', url: 'https://ned.ipac.caltech.edu/'},
  {name: 'IAU International Astronomical Union', url: 'https://www.iau.org/'},
  {name: 'Stellarium Web Online Chart', url: 'https://stellarium-web.org/'},
] as const;

const StarObservationPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const [obsTime, setObsTime] = useState('22:00');
  const [target, setTarget] = useState<string>(OBSERVATION_TARGETS[0].code);
  const [location, setLocation] = useState('Dark Sky Site');
  const [equipment, setEquipment] = useState('10x50 Binoculars');
  const [notes, setNotes] = useState('');
  const [plans, setPlans] = useState<StarPlanItem[]>([]);
  const [coords, setCoords] = useState<{lat: number; lon: number; tz: string; label?: string}>({lat: 51.5, lon: -0.12, tz: 'UTC'});

  useEffect(() => {
    dbGetAll<{id: string; kind?: string}>('environment').then((rows) =>
      setPlans(rows.filter((r) => r.kind === 'b11_star_plan') as StarPlanItem[])
    );
    dbGetById<{lat?: number; lon?: number; tz?: string; label?: string}>('toolState', 'b11_sky_coords').then((saved) => {
      if (saved && typeof saved.lat === 'number' && typeof saved.lon === 'number') {
        setCoords({lat: saved.lat, lon: saved.lon, tz: saved.tz || 'UTC', label: saved.label});
        if (saved.label) setLocation(saved.label);
      }
    });
  }, []);

  const solar = useMemo(() => calcSolarDayMetrics({lat: coords.lat, lon: coords.lon, dateYmd, tz: coords.tz}), [coords, dateYmd]);
  const moon = useMemo(() => calcMoonPhaseDetails(dateYmd), [dateYmd]);

  const addPlan = async () => {
    const rec: StarPlanItem = {
      id: `sp_${Date.now()}_${cryptoHex()}`,
      kind: 'b11_star_plan',
      dateYmd,
      obsTime: obsTime || '22:00',
      target,
      location: location.trim() || 'Observing Site',
      equipment: equipment.trim() || 'Naked eye',
      notes: notes.trim(),
    };
    await dbPut('environment', rec);
    setPlans((p) => [rec, ...p]);
    setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="font-bold">Verified Messier &amp; Bright Targets</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {OBSERVATION_TARGETS.map((t) => (
              <button
                key={t.code}
                type="button"
                onClick={() => setTarget(`${t.code} — ${t.name}`)}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <div className="font-bold">{t.code}: {t.name}</div>
                <div className="text-[11px] text-slate-500">{t.type} · Mag {t.mag} · {t.season}</div>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2">
            <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Obs. Time<input type="time" value={obsTime} onChange={(e) => setObsTime(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Target<input value={target} onChange={(e) => setTarget(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Site<input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Optics<input value={equipment} onChange={(e) => setEquipment(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="flex gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Horizon / filter / checklist notes..." className="flex-1 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addPlan} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">Save Session Plan</button>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[11px]">
            Moon on {dateYmd}: {moon.emoji} {moon.phaseName} ({moon.illuminationPct}% illuminated)
            {solar.ok && ` · Astro Dusk/Dawn (${coords.lat.toFixed(2)}°, ${coords.lon.toFixed(2)}° ${coords.tz}): ${solar.report.astronomicalDusk} / ${solar.report.astronomicalDawn}`}
          </div>
          <div className="flex flex-wrap gap-2 items-center pt-1">
            <span className="font-semibold text-slate-500">Verified Catalogues:</span>
            {CATALOGUE_LINKS.map((cat) => (
              <a key={cat.url} href={cat.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                {cat.name} ↗
              </a>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Planned Observing Sessions ({plans.length})</div>
          {plans.length === 0 ? <div className="text-slate-500">No saved plans yet.</div> : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {plans.map((p) => (
                <div key={p.id} className="py-2 flex justify-between items-center gap-2">
                  <div><strong>{p.dateYmd} {p.obsTime || ''}</strong> · {p.target} · {p.equipment} @ {p.location} {p.notes && `— ${p.notes}`}</div>
                  <button type="button" onClick={async () => { await dbDelete('environment', p.id); setPlans((x) => x.filter((i) => i.id !== p.id)); }} className="text-rose-600">Delete</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #1070 Astronomical Event Calendar
const AstronomicalEventCalendarTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [yearFilter, setYearFilter] = useState<'ALL' | '2025' | '2026' | '2027'>('ALL');
  const [catFilter, setCatFilter] = useState<string>('ALL');

  const events = useMemo(
    () =>
      ASTRONOMY_EVENTS_2025_2027.filter(
        (e) =>
          (yearFilter === 'ALL' || e.date.startsWith(yearFilter)) &&
          (catFilter === 'ALL' || e.category === catFilter)
      ),
    [yearFilter, catFilter]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Verified 2025–2027 astronomical events with regional visibility disclosures and source attribution (NASA / IMO / USNO).">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {(['ALL', '2025', '2026', '2027'] as const).map((y) => (
            <button key={y} type="button" onClick={() => setYearFilter(y)} className={`px-3 py-1 rounded border ${yearFilter === y ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
              {y === 'ALL' ? 'All Years (2025–2027)' : y}
            </button>
          ))}
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="ALL">All Categories</option>
            <option value="Solar Eclipse">Solar Eclipse</option>
            <option value="Lunar Eclipse">Lunar Eclipse</option>
            <option value="Meteor Shower">Meteor Shower</option>
            <option value="Solstice / Equinox">Solstice / Equinox</option>
          </select>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {events.map((ev) => (
            <div key={`${ev.date}-${ev.title}`} className="p-3.5 flex flex-wrap justify-between gap-2">
              <div>
                <div className="font-bold text-sm">{ev.date} — {ev.title}</div>
                <div className="text-slate-600 dark:text-slate-300">Visibility: {ev.visibility}</div>
              </div>
              <div className="text-right font-mono text-[11px] text-slate-500">
                <div>{ev.category}</div>
                <div>{ev.source}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1071 Night Sky Observation Log
interface SkyObsEntry {
  id: string;
  kind: 'b11_sky_obs';
  objectName: string;
  observedAt: string;
  location: string;
  equipment: string;
  weatherConditions?: string;
  photoDataUrl?: string;
  seeingNotes: string;
}

const NightSkyObservationLogTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [entries, setEntries] = useState<SkyObsEntry[]>([]);
  const [search, setSearch] = useState('');
  const [objectName, setObjectName] = useState('M42 Orion Nebula');
  const [location, setLocation] = useState('Backyard / Dark Site');
  const [equipment, setEquipment] = useState('8-inch Dobsonian, 25mm Plossl');
  const [weatherConditions, setWeatherConditions] = useState('Clear, calm wind, 8°C');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [latestWeatherRecord, setLatestWeatherRecord] = useState('');
  const [seeingNotes, setSeeingNotes] = useState('Steady seeing, Trapezium 4 stars clean.');

  useEffect(() => {
    dbGetAll<{id: string; kind?: string; dateYmd?: string; observation?: string; cloudNote?: string; tempC?: string}>('environment').then((rows) => {
      setEntries(rows.filter((r) => r.kind === 'b11_sky_obs') as SkyObsEntry[]);
      const savedEnv = rows
        .filter((r) => r.kind === 'b8_env_journal')
        .sort((a, b) => (b.dateYmd || '').localeCompare(a.dateYmd || ''))[0];
      if (savedEnv) {
        const parts = [savedEnv.dateYmd, savedEnv.tempC ? `${savedEnv.tempC}°C` : '', savedEnv.cloudNote, savedEnv.observation].filter(Boolean);
        setLatestWeatherRecord(parts.join(' · '));
      }
    });
  }, []);

  const filtered = entries.filter(
    (e) => !search || `${e.objectName} ${e.location} ${e.weatherConditions || ''} ${e.seeingNotes}`.toLowerCase().includes(search.toLowerCase())
  );

  const handlePhotoFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const saveEntry = async () => {
    if (!objectName.trim()) return;
    const rec: SkyObsEntry = {
      id: `obs_${Date.now()}_${cryptoHex()}`,
      kind: 'b11_sky_obs',
      objectName: objectName.trim(),
      observedAt: new Date().toISOString(),
      location: location.trim(),
      equipment: equipment.trim(),
      weatherConditions: weatherConditions.trim(),
      photoDataUrl: photoDataUrl || undefined,
      seeingNotes: seeingNotes.trim(),
    };
    await dbPut('environment', rec);
    setEntries((p) => [rec, ...p]);
    setPhotoDataUrl('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={objectName} onChange={(e) => setObjectName(e.target.value)} placeholder="Target / Object" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={equipment} onChange={(e) => setEquipment(e.target.value)} placeholder="Optics / Camera" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={weatherConditions} onChange={(e) => setWeatherConditions(e.target.value)} placeholder="Weather conditions (cloud, dew, temp)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          {latestWeatherRecord && (
            <div className="flex flex-wrap gap-2 items-center text-[11px] text-slate-500">
              <span>Latest Saved Environmental Log: {latestWeatherRecord}</span>
              <button type="button" onClick={() => setWeatherConditions(latestWeatherRecord)} className="text-blue-600 hover:underline font-medium">Use Saved Weather Record</button>
            </div>
          )}
          <textarea value={seeingNotes} onChange={(e) => setSeeingNotes(e.target.value)} rows={2} placeholder="Seeing, transparency, sketches/notes..." className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-2 items-center">
            <label className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">
              Attach Photo (Local)
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handlePhotoFile(f); }} />
            </label>
            {photoDataUrl && <button type="button" onClick={() => setPhotoDataUrl('')} className="text-rose-600">Remove Photo</button>}
            <button type="button" onClick={saveEntry} className="px-3.5 py-1.5 rounded bg-blue-600 text-white font-semibold">Add Observation</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(entries, null, 2), 'night-sky-observations.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
            <button type="button" onClick={() => downloadText(['ObservedAt,Object,Location,Equipment,Weather,Notes', ...entries.map((e) => `"${e.observedAt}","${e.objectName.replace(/"/g, '""')}","${e.location.replace(/"/g, '""')}","${e.equipment.replace(/"/g, '""')}","${(e.weatherConditions || '').replace(/"/g, '""')}","${e.seeingNotes.replace(/"/g, '""')}"`)].join('\n'), 'night-sky-observations.csv', 'text/csv')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
          {photoDataUrl && <img src={photoDataUrl} alt="Pending sky capture" className="h-24 rounded border border-slate-200 dark:border-slate-800 object-cover" />}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center gap-2">
            <strong>Logged Observations ({filtered.length})</strong>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter logs..." className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((e) => (
              <div key={e.id} className="py-2 flex justify-between gap-3 items-start">
                <div className="space-y-1">
                  <div><strong>{e.objectName}</strong> · <span className="font-mono text-[11px]">{e.observedAt.slice(0, 16).replace('T', ' ')}</span> · {e.location} ({e.equipment})</div>
                  {e.weatherConditions && <div className="text-[11px] text-blue-600 dark:text-blue-400">Weather: {e.weatherConditions}</div>}
                  <div className="text-slate-500">{e.seeingNotes}</div>
                  {e.photoDataUrl && <img src={e.photoDataUrl} alt={e.objectName} className="h-20 rounded border border-slate-200 dark:border-slate-800 object-cover mt-1" />}
                </div>
                <button type="button" onClick={async () => { await dbDelete('environment', e.id); setEntries((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-600 shrink-0">Delete</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1072 Light Pollution Observation Log
interface BortleEntry {
  id: string;
  kind: 'b11_bortle_log';
  bortleClass: number;
  nelm: string;
  location: string;
  notes: string;
  recordedAt: string;
}

const BORTLE_DESC: Record<number, string> = {
  1: 'Excellent dark-sky site (NELM ~7.6–8.0)',
  2: 'Typical truly dark site (NELM ~7.1–7.5)',
  3: 'Rural sky (NELM ~6.6–7.0)',
  4: 'Rural/suburban transition (NELM ~6.1–6.5)',
  5: 'Suburban sky (NELM ~5.6–6.0)',
  6: 'Bright suburban sky (NELM ~5.1–5.5)',
  7: 'Suburban/urban transition (NELM ~4.6–5.0)',
  8: 'City sky (NELM ~4.1–4.5)',
  9: 'Inner-city sky (NELM <= 4.0)',
};

const LightPollutionLogTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [bortleClass, setBortleClass] = useState(5);
  const [nelm, setNelm] = useState('5.6');
  const [location, setLocation] = useState('Suburban Park');
  const [notes, setNotes] = useState('Milky Way faint near zenith, glow to south.');
  const [logs, setLogs] = useState<BortleEntry[]>([]);

  useEffect(() => {
    dbGetAll<{id: string; kind?: string}>('environment').then((rows) =>
      setLogs(rows.filter((r) => r.kind === 'b11_bortle_log') as BortleEntry[])
    );
  }, []);

  const add = async () => {
    const rec: BortleEntry = {
      id: `bl_${Date.now()}_${cryptoHex()}`,
      kind: 'b11_bortle_log',
      bortleClass,
      nelm: nelm.trim(),
      location: location.trim() || 'Site',
      notes: notes.trim(),
      recordedAt: new Date().toISOString(),
    };
    await dbPut('environment', rec);
    setLogs((p) => [rec, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Visual Bortle class and Naked-Eye Limiting Magnitude (NELM) field log. Visual observer estimates only — does NOT substitute for a calibrated hardware Sky Quality Meter (SQM).">
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">
          <strong>Measurement Honesty Notice:</strong> Browsers cannot measure night-sky luminance in mag/arcsec². Record your visual Bortle class and estimated limiting magnitude here; use a dedicated SQM device for calibrated radiometric readings.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label>Bortle Class (1–9)
              <select value={bortleClass} onChange={(e) => setBortleClass(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => <option key={c} value={c}>Class {c} — {BORTLE_DESC[c]}</option>)}
              </select>
            </label>
            <label>Est. Limiting Mag (NELM)<input value={nelm} onChange={(e) => setNelm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Site / Coordinates<input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Glare sources, cloud reflection, zodiacal light..." className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Visual Log</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {logs.length === 0 ? <div className="text-slate-500">No light pollution logs saved yet.</div> : logs.map((l) => (
            <div key={l.id} className="py-2 flex justify-between gap-2">
              <div><strong>Bortle {l.bortleClass}</strong> (NELM {l.nelm}) · {l.location} · {l.recordedAt.slice(0, 10)}<div className="text-slate-500">{l.notes}</div></div>
              <button type="button" onClick={async () => { await dbDelete('environment', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1073 World Clock, #1074 Meeting Time Overlap Finder, #1075 Time Difference Visualiser
const WorldTimeSuiteTools: React.FC<ToolComponentProps & {mode: 'clock' | 'overlap' | 'visual'}> = ({
  tool, onBack, onSelectSuite, mode,
}) => {
  const allZones = useMemo(() => getSupportedTimeZones(), []);
  const [refTz, setRefTz] = useState('UTC');
  const [zones, setZones] = useState<string[]>(['America/New_York', 'Europe/London', 'Asia/Kolkata', 'Asia/Tokyo']);
  const [addTz, setAddTz] = useState('Australia/Sydney');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [useCustomRefTime, setUseCustomRefTime] = useState(false);
  const [customRefIso, setCustomRefIso] = useState(() => new Date().toISOString().slice(0, 16));
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const [workStart, setWorkStart] = useState(9);
  const [workEnd, setWorkEnd] = useState(17);
  const [durationMin, setDurationMin] = useState(60);

  useEffect(() => {
    if (mode === 'overlap' || useCustomRefTime) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [mode, useCustomRefTime]);

  const effectiveMs = useMemo(() => {
    if (mode === 'visual' && useCustomRefTime) {
      const parsed = new Date(customRefIso).getTime();
      return Number.isNaN(parsed) ? nowMs : parsed;
    }
    return nowMs;
  }, [mode, useCustomRefTime, customRefIso, nowMs]);

  const rows = useMemo(() => compareTimeZones(effectiveMs, refTz, zones), [effectiveMs, refTz, zones]);
  const overlap = useMemo(
    () => findMeetingOverlapSlots({dateYmd, zones: [refTz, ...zones.filter((z) => z !== refTz)], workStartHour: workStart, workEndHour: workEnd, durationMinutes: durationMin}),
    [dateYmd, refTz, zones, workStart, workEnd, durationMin]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Built on the shared DST-aware IANA Intl.DateTimeFormat service so summer/winter shifts and half-hour zones (e.g. Asia/Kolkata UTC+5:30) stay accurate.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-end">
          <label>Reference Zone
            <select value={refTz} onChange={(e) => setRefTz(e.target.value)} className="block h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {DEFAULT_WORLD_ZONES.map((z) => <option key={`r-${z}`} value={z}>{z}</option>)}
              {allZones.slice(0, 150).map((z) => <option key={`ra-${z}`} value={z}>{z}</option>)}
            </select>
          </label>
          <label>Add City/Timezone
            <select value={addTz} onChange={(e) => setAddTz(e.target.value)} className="block h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {allZones.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </label>
          <button
            type="button"
            onClick={() => { if (!zones.includes(addTz)) setZones((p) => [...p, addTz]); }}
            className="h-9 px-3 rounded bg-blue-600 text-white font-semibold"
          >
            Add Zone
          </button>
          {mode === 'visual' && (
            <div className="flex flex-wrap gap-2 items-center ml-auto">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={useCustomRefTime} onChange={(e) => setUseCustomRefTime(e.target.checked)} />
                Custom Reference Time
              </label>
              {useCustomRefTime && (
                <input type="datetime-local" value={customRefIso} onChange={(e) => setCustomRefIso(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {zones.map((z) => (
            <span key={z} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 font-mono">
              {z}
              {zones.length > 1 && <button type="button" onClick={() => setZones((p) => p.filter((x) => x !== z))} className="text-rose-600 font-bold">×</button>}
            </span>
          ))}
        </div>

        {mode === 'clock' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 font-mono">
            {rows.map((r) => (
              <div key={r.tz} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-bold font-sans text-sm">{r.tz}</span>
                  <span>{r.isDaytime ? '☀️ Day' : '🌙 Night'}</span>
                </div>
                <div className="text-2xl font-bold">{r.localTime}</div>
                <div className="text-slate-500">{r.localDate} · {r.offsetLabel} · {r.deltaFromRefHours >= 0 ? `+${r.deltaFromRefHours}h` : `${r.deltaFromRefHours}h`} vs {refTz} {r.dayDelta !== 0 ? `(${r.dayDelta > 0 ? '+1d' : '-1d'})` : ''}</div>
              </div>
            ))}
          </div>
        )}

        {mode === 'overlap' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label>Meeting Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Work Start (hr)<input type="number" min={0} max={23} value={workStart} onChange={(e) => setWorkStart(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Work End (hr)<input type="number" min={1} max={24} value={workEnd} onChange={(e) => setWorkEnd(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Duration (min)<input type="number" min={15} max={240} step={15} value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            {!overlap.ok ? <div className="text-rose-600">{overlap.error}</div> : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
                <table className="w-full text-left font-mono text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2">UTC Start</th>
                      <th className="p-2">All Work Hours</th>
                      {[refTz, ...zones.filter((z) => z !== refTz)].map((z) => <th key={z} className="p-2">{z}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {overlap.slots.map((s) => (
                      <tr key={s.utcHour} className={s.inWorkingHoursAll ? 'bg-emerald-50/70 dark:bg-emerald-950/20' : ''}>
                        <td className="p-2 font-bold">{String(s.utcHour).padStart(2, '0')}:00</td>
                        <td className="p-2">{s.inWorkingHoursAll ? '✅ Match' : '—'}</td>
                        {s.zoneDetails.map((zd) => (
                          <td key={zd.tz} className={`p-2 ${zd.withinWorkHours ? 'text-emerald-700 dark:text-emerald-300 font-semibold' : 'text-slate-500'}`}>
                            {zd.startHhmm}–{zd.endHhmm} ({zd.ymd.slice(5)})
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {mode === 'visual' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono">
            {rows.map((r) => (
              <div key={r.tz} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-bold">{r.tz} ({r.offsetLabel})</span>
                  <span>{r.localTime} · {r.deltaFromRefHours >= 0 ? `+${r.deltaFromRefHours}h` : `${r.deltaFromRefHours}h`} {r.dayDelta !== 0 ? `(${r.dayDelta > 0 ? '+1 day' : '-1 day'})` : ''}</span>
                </div>
                <div className="grid grid-cols-24 gap-0.5">
                  {Array.from({length: 24}, (_, h) => {
                    const currentH = Math.floor(r.localHourDecimal);
                    const isNow = h === currentH;
                    const isWork = h >= 9 && h < 17;
                    return (
                      <div
                        key={h}
                        title={`${String(h).padStart(2, '0')}:00`}
                        className={`h-5 rounded-sm text-[9px] flex items-center justify-center ${
                          isNow ? 'bg-blue-600 text-white font-bold' : isWork ? 'bg-emerald-200 dark:bg-emerald-900 text-emerald-950 dark:text-emerald-100' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {h}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch11SkyPartB(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b11-1064': return <SolarMetricsTool {...props} focus="blue" />;
    case 'b11-1065': return <SolarMetricsTool {...props} focus="twilight" />;
    case 'b11-1066': return <MoonPhaseTool {...props} />;
    case 'b11-1067': return <MoonriseMoonsetTool {...props} />;
    case 'b11-1068': return <LunarCalendarTool {...props} />;
    case 'b11-1069': return <StarObservationPlannerTool {...props} />;
    case 'b11-1070': return <AstronomicalEventCalendarTool {...props} />;
    case 'b11-1071': return <NightSkyObservationLogTool {...props} />;
    case 'b11-1072': return <LightPollutionLogTool {...props} />;
    case 'b11-1073': return <WorldTimeSuiteTools {...props} mode="clock" />;
    case 'b11-1074': return <WorldTimeSuiteTools {...props} mode="overlap" />;
    case 'b11-1075': return <WorldTimeSuiteTools {...props} mode="visual" />;
    default: return null;
  }
}
