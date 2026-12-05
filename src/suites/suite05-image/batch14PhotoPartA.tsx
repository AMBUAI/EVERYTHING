import React, {useEffect, useMemo, useState} from 'react';
import {Camera, CheckSquare, Pause, Play, Plus, RotateCcw, Square, Trash2} from 'lucide-react';
import {useApp} from '../../storage/settingsContext';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {buildCsv, escHtml, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  SENSOR_PRESETS,
  STANDARD_APERTURES,
  STANDARD_ISOS,
  calculateDepthOfField,
  calculateEquivalentFocalLength,
  calculateEv100,
  calculateFieldOfView,
  calculateFlashGuideNumber,
  calculateHyperfocal,
  calculateLongExposureNd,
  calculatePanoramaGrid,
  calculateStarTrailPlan,
  calculateTimelapse,
  formatShutterSpeed,
  solveExposureParameter,
} from './batch14PhotoEngines';

export interface PhotoSessionRec {
  id: string;
  kind: 'b14_photo_session';
  title: string;
  shootDate: string;
  location: string;
  clientOrSubject: string;
  shotRequirements: string;
  status: 'Planned' | 'Confirmed' | 'Shot' | 'Wrapped';
}

export interface PhotoShotListRec {
  id: string;
  kind: 'b14_photo_shotlist';
  sessionTitle: string;
  scene: string;
  framing: string;
  gearNotes: string;
  priority: 'Must Have' | 'Recommended' | 'Bonus';
  completed: boolean;
}

// ============================================================================
// #1376 Photography Session Planner
// ============================================================================
const PhotoSessionPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const [sessions, setSessions] = useState<PhotoSessionRec[]>([]);
  const [title, setTitle] = useState('');
  const [shootDate, setShootDate] = useState(todayYmd());
  const [location, setLocation] = useState('');
  const [clientOrSubject, setClientOrSubject] = useState('');
  const [shotRequirements, setShotRequirements] = useState('');

  useEffect(() => {
    dbGetAll<PhotoSessionRec>('business').then((all) => setSessions(all.filter((x) => x.kind === 'b14_photo_session').reverse()));
  }, []);

  const addSession = async () => {
    if (!title.trim()) { showToast('Enter a session title.', 'error'); return; }
    const rec: PhotoSessionRec = {
      id: makeB14Id('psess'), kind: 'b14_photo_session', title: title.trim(),
      shootDate, location: location.trim() || 'Studio / TBD', clientOrSubject: clientOrSubject.trim() || 'Personal / Editorial',
      shotRequirements: shotRequirements.trim(), status: 'Planned',
    };
    await dbPut('business', rec);
    setSessions((p) => [rec, ...p]);
    setTitle(''); setShotRequirements('');
    showToast('Photo session saved locally.', 'success');
  };

  const downloadCallSheet = (s: PhotoSessionRec) => {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(s.title)}</title><style>body{font-family:sans-serif;padding:28px;max-width:720px;margin:auto}h1{margin:0 0 6px}.meta{color:#475569;font-size:13px;margin-bottom:16px}.box{border:1px solid #cbd5e1;padding:14px;border-radius:8px;white-space:pre-wrap}</style></head><body><h1>Session Plan: ${escHtml(s.title)}</h1><div class="meta">Date: ${escHtml(s.shootDate)} · Location: ${escHtml(s.location)} · Client/Subject: ${escHtml(s.clientOrSubject)} · Status: ${escHtml(s.status)}</div><div class="box"><strong>Shot Requirements &amp; Notes:</strong>\n${escHtml(s.shotRequirements || 'None specified')}</div></body></html>`;
    downloadText(html, `session-plan-${s.shootDate}.html`, 'text/html');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 justify-end">
          {onOpenTool && <button type="button" onClick={() => onOpenTool('b14-1377-photography-shot-list-builder')} className="px-3 py-1.5 rounded-lg border border-blue-400 text-blue-600 font-medium">Open Shot List Builder (#1377)</button>}
          {onOpenTool && <button type="button" onClick={() => onOpenTool('b12-1146-outdoor-photography-planner')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Outdoor Photo Planner (#1146)</button>}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Session Title *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={shootDate} onChange={(e) => setShootDate(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={clientOrSubject} onChange={(e) => setClientOrSubject(e.target.value)} placeholder="Client / Subject" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <textarea value={shotRequirements} onChange={(e) => setShotRequirements(e.target.value)} rows={2} placeholder="Deliverables, moodboard notes, wardrobe, props..." className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={addSession} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Save Session</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Title', 'Date', 'Location', 'Client', 'Status', 'Notes'], sessions.map((s) => [s.title, s.shootDate, s.location, s.clientOrSubject, s.status, s.shotRequirements])), 'photo-sessions.csv', 'text/csv')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {sessions.length === 0 ? <div className="p-6 text-center text-slate-500">No photography sessions planned yet.</div> : sessions.map((s) => (
            <div key={s.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-semibold">{s.title} <span className="font-mono text-slate-500">· {s.shootDate} · {s.location}</span></div>
                <div className="text-slate-500">{s.clientOrSubject}{s.shotRequirements ? ` · ${s.shotRequirements}` : ''}</div>
              </div>
              <div className="flex items-center gap-2">
                <select value={s.status} onChange={async (e) => { const up = {...s, status: e.target.value as PhotoSessionRec['status']}; await dbPut('business', up); setSessions((p) => p.map((x) => (x.id === s.id ? up : x))); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['Planned', 'Confirmed', 'Shot', 'Wrapped'].map((st) => <option key={st}>{st}</option>)}
                </select>
                <button type="button" onClick={() => downloadCallSheet(s)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Call Sheet HTML</button>
                <button type="button" onClick={async () => { await dbDelete('business', s.id); setSessions((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1377 Photography Shot List Builder
// ============================================================================
const ShotListBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [items, setItems] = useState<PhotoShotListRec[]>([]);
  const [sessionTitle, setSessionTitle] = useState('Editorial Portrait Shoot');
  const [scene, setScene] = useState('');
  const [framing, setFraming] = useState('Medium / 3:4 Portrait');
  const [gearNotes, setGearNotes] = useState('85mm f/1.8 + 120cm Octabox');
  const [priority, setPriority] = useState<PhotoShotListRec['priority']>('Must Have');

  useEffect(() => {
    dbGetAll<PhotoShotListRec>('business').then((all) => setItems(all.filter((x) => x.kind === 'b14_photo_shotlist')));
  }, []);

  const addShot = async () => {
    if (!scene.trim()) { showToast('Describe the shot scene.', 'error'); return; }
    const rec: PhotoShotListRec = {
      id: makeB14Id('shot'), kind: 'b14_photo_shotlist', sessionTitle: sessionTitle.trim() || 'General',
      scene: scene.trim(), framing: framing.trim(), gearNotes: gearNotes.trim(), priority, completed: false,
    };
    await dbPut('business', rec);
    setItems((p) => [rec, ...p]);
    setScene('');
  };

  const doneCount = items.filter((i) => i.completed).length;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Shoot / Set<input value={sessionTitle} onChange={(e) => setSessionTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="col-span-2">Scene / Shot Description *<input value={scene} onChange={(e) => setScene(e.target.value)} placeholder="Golden hour silhouette on rooftop" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Framing<input value={framing} onChange={(e) => setFraming(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Priority<select value={priority} onChange={(e) => setPriority(e.target.value as PhotoShotListRec['priority'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Must Have</option><option>Recommended</option><option>Bonus</option></select></label>
          <button type="button" onClick={addShot} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">+ Add Shot</button>
        </div>
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="font-mono">Completed: <strong>{doneCount} / {items.length}</strong> shots</div>
          <button type="button" onClick={() => downloadText(buildCsv(['Set', 'Scene', 'Framing', 'Gear', 'Priority', 'Completed'], items.map((i) => [i.sessionTitle, i.scene, i.framing, i.gearNotes, i.priority, i.completed ? 'Yes' : 'No'])), 'shot-list.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {items.length === 0 ? <div className="p-6 text-center text-slate-500">Add your first shot item above.</div> : items.map((it) => (
            <div key={it.id} className="p-3 flex justify-between items-center gap-2">
              <button type="button" onClick={async () => { const up = {...it, completed: !it.completed}; await dbPut('business', up); setItems((p) => p.map((x) => (x.id === it.id ? up : x))); }} className="flex items-start gap-2.5 text-left flex-1">
                {it.completed ? <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" /> : <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />}
                <div>
                  <div className={`font-semibold ${it.completed ? 'line-through text-slate-400' : ''}`}>{it.scene}</div>
                  <div className="text-slate-500 font-mono">{it.sessionTitle} · {it.framing} · {it.gearNotes} · [{it.priority}]</div>
                </div>
              </button>
              <button type="button" onClick={async () => { await dbDelete('business', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1378 Camera Exposure Calculator
// ============================================================================
const CameraExposureTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [solveFor, setSolveFor] = useState<'ev100' | 'aperture' | 'shutter' | 'iso'>('ev100');
  const [ev100, setEv100] = useState('12');
  const [aperture, setAperture] = useState('5.6');
  const [shutterDenom, setShutterDenom] = useState('0.008'); // 1/125s = 0.008s
  const [iso, setIso] = useState('100');

  const res = useMemo(() => solveExposureParameter({
    solveFor, ev100: Number(ev100), apertureN: Number(aperture), shutterSec: Number(shutterDenom), iso: Number(iso),
  }), [solveFor, ev100, aperture, shutterDenom, iso]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Computes Exposure Value normalized to ISO 100: EV100 = log2(N² / t) − log2(ISO / 100).">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <label>Solve For<select value={solveFor} onChange={(e) => setSolveFor(e.target.value as typeof solveFor)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="ev100">EV100</option><option value="aperture">Aperture (f/)</option><option value="shutter">Shutter (sec)</option><option value="iso">ISO</option></select></label>
          <label>EV100<input type="number" step="0.5" disabled={solveFor === 'ev100'} value={solveFor === 'ev100' ? res.ev100 : ev100} onChange={(e) => setEv100(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-60" /></label>
          <label>Aperture (f/)<input type="number" step="0.1" disabled={solveFor === 'aperture'} value={solveFor === 'aperture' ? res.apertureN : aperture} onChange={(e) => setAperture(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-60" /></label>
          <label>Shutter (sec)<input type="number" step="0.001" disabled={solveFor === 'shutter'} value={solveFor === 'shutter' ? Number(res.shutterSec.toFixed(5)) : shutterDenom} onChange={(e) => setShutterDenom(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-60" /></label>
          <label>ISO<input type="number" step="50" disabled={solveFor === 'iso'} value={solveFor === 'iso' ? res.iso : iso} onChange={(e) => setIso(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-60" /></label>
        </div>
        {res.ok ? (
          <>
            <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 font-mono flex flex-wrap gap-6">
              <div>EV100: <strong className="text-base">{res.ev100}</strong></div>
              <div>Aperture: <strong className="text-base">f/{res.apertureN}</strong></div>
              <div>Shutter: <strong className="text-base">{formatShutterSpeed(res.shutterSec)}</strong></div>
              <div>ISO: <strong className="text-base">{res.iso}</strong></div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="font-semibold mb-2">Equivalent Exposure Table (EV100 = {res.ev100} at ISO {res.iso})</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono">
                {res.equivalents.map((eq) => (
                  <div key={eq.apertureN} className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">{eq.label}</div>
                ))}
              </div>
            </div>
          </>
        ) : <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1379 Exposure Triangle Explorer
// ============================================================================
const SHUTTER_STEPS = [1 / 4000, 1 / 2000, 1 / 1000, 1 / 500, 1 / 250, 1 / 125, 1 / 60, 1 / 30, 1 / 15, 1 / 8, 1 / 4, 0.5, 1, 2, 4, 8];
const ExposureTriangleTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [apIdx, setApIdx] = useState(3); // f/4
  const [shIdx, setShIdx] = useState(5); // 1/125s
  const [isoIdx, setIsoIdx] = useState(2); // ISO 200
  const [baseEv, setBaseEv] = useState<number | null>(null);

  const fStop = STANDARD_APERTURES[apIdx];
  const shutter = SHUTTER_STEPS[shIdx];
  const iso = STANDARD_ISOS[isoIdx];
  const ev = calculateEv100(fStop, shutter, iso);
  const deltaStops = baseEv !== null ? Number((baseEv - ev.ev100).toFixed(2)) : 0; // positive = brighter vs base

  const irisRadius = Math.max(8, Math.min(36, Math.round(44 / fStop)));
  const blurPct = Math.min(100, Math.round(((shIdx + 1) / SHUTTER_STEPS.length) * 100));
  const noisePct = Math.min(100, Math.round(((isoIdx + 1) / STANDARD_ISOS.length) * 100));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="font-mono">Current Meter: <strong>EV100 = {ev.ev100}</strong> · {baseEv === null ? 'No baseline locked' : `Exposure Δ vs baseline: ${deltaStops > 0 ? `+${deltaStops}` : deltaStops} stops (${deltaStops > 0 ? 'Brighter' : deltaStops < 0 ? 'Darker' : 'Exact Match'})`}</div>
            <button type="button" onClick={() => setBaseEv(baseEv === null ? ev.ev100 : null)} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">{baseEv === null ? 'Lock Baseline EV' : 'Unlock Baseline'}</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label>Aperture: <strong className="font-mono">f/{fStop}</strong> (DoF vs Light)
              <input type="range" min={0} max={STANDARD_APERTURES.length - 1} value={apIdx} onChange={(e) => setApIdx(Number(e.target.value))} className="w-full mt-2" />
            </label>
            <label>Shutter: <strong className="font-mono">{formatShutterSpeed(shutter)}</strong> (Motion Freeze vs Blur)
              <input type="range" min={0} max={SHUTTER_STEPS.length - 1} value={shIdx} onChange={(e) => setShIdx(Number(e.target.value))} className="w-full mt-2" />
            </label>
            <label>ISO: <strong className="font-mono">ISO {iso}</strong> (Sensitivity vs Noise)
              <input type="range" min={0} max={STANDARD_ISOS.length - 1} value={isoIdx} onChange={(e) => setIsoIdx(Number(e.target.value))} className="w-full mt-2" />
            </label>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-around items-center gap-4">
          <div className="text-center">
            <svg width="96" height="96" viewBox="0 0 96 96" className="mx-auto">
              <circle cx="48" cy="48" r="42" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
              <circle cx="48" cy="48" r={irisRadius} fill="#38bdf8" opacity="0.85" />
            </svg>
            <div className="font-mono mt-1">Iris Opening (f/{fStop})</div>
          </div>
          <div className="w-52 space-y-2 font-mono">
            <div>Motion Blur Risk ({blurPct}%)<div className="h-2.5 rounded bg-slate-200 dark:bg-slate-800 mt-1"><div className="h-2.5 rounded bg-amber-500" style={{width: `${blurPct}%`}} /></div></div>
            <div>Sensor Gain / Noise ({noisePct}%)<div className="h-2.5 rounded bg-slate-200 dark:bg-slate-800 mt-1"><div className="h-2.5 rounded bg-rose-500" style={{width: `${noisePct}%`}} /></div></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1380 Depth of Field Calculator
// ============================================================================
const DepthOfFieldTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sensorId, setSensorId] = useState('ff');
  const [cocMm, setCocMm] = useState('0.030');
  const [focalMm, setFocalMm] = useState('50');
  const [fStop, setFStop] = useState('2.8');
  const [distM, setDistM] = useState('3');

  const res = useMemo(() => calculateDepthOfField({
    focalMm: Number(focalMm), fStop: Number(fStop), distM: Number(distM), cocMm: Number(cocMm),
  }), [focalMm, fStop, distM, cocMm]);

  const maxBarM = res.ok ? Math.max(Number(distM) * 1.8, res.farLimitM ?? Number(distM) * 2.5) : 10;
  const nearX = res.ok ? Math.min(360, Math.max(20, (res.nearLimitM / maxBarM) * 340 + 20)) : 80;
  const subjX = res.ok ? Math.min(360, Math.max(20, (Number(distM) / maxBarM) * 340 + 20)) : 160;
  const farX = res.ok ? (res.farLimitM === null ? 360 : Math.min(360, (res.farLimitM / maxBarM) * 340 + 20)) : 260;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Thin-lens Depth of Field equations using Circle of Confusion (CoC). Macro distances (< 10× focal length) may shift effective pupil magnification.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <label>Sensor Preset<select value={sensorId} onChange={(e) => { setSensorId(e.target.value); const p = SENSOR_PRESETS.find((x) => x.id === e.target.value); if (p) setCocMm(String(p.cocMm)); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{SENSOR_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          <label>CoC (mm)<input type="number" step="0.001" value={cocMm} onChange={(e) => setCocMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Focal (mm)<input type="number" value={focalMm} onChange={(e) => setFocalMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Aperture (f/)<input type="number" step="0.1" value={fStop} onChange={(e) => setFStop(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Subject Dist (m)<input type="number" step="0.1" value={distM} onChange={(e) => setDistM(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Near Focus Limit</div><div className="text-base font-bold">{res.nearLimitM} m</div></div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Far Focus Limit</div><div className="text-base font-bold">{res.farLimitM === null ? '∞ (Infinity)' : `${res.farLimitM} m`}</div></div>
              <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30"><div className="text-slate-500">Total Depth of Field</div><div className="text-base font-bold">{res.totalDofM === null ? '∞' : `${res.totalDofM} m`}</div></div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">In Front / Behind</div><div className="font-bold">{res.inFrontM}m / {res.behindM === null ? '∞' : `${res.behindM}m`}</div>{res.frontPct !== null && <div className="text-[11px] text-slate-500">{res.frontPct}% / {res.behindPct}%</div>}</div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Hyperfocal (H)</div><div className="text-base font-bold">{res.hyperfocalM} m</div></div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <svg viewBox="0 0 380 64" className="w-full h-16">
                <line x1="20" y1="36" x2="360" y2="36" stroke="#94a3b8" strokeWidth="2" />
                <rect x={nearX} y="24" width={Math.max(4, farX - nearX)} height="24" rx="4" fill="#3b82f6" opacity="0.28" />
                <line x1={subjX} y1="14" x2={subjX} y2="54" stroke="#ef4444" strokeWidth="2.5" />
                <text x="12" y="16" fontSize="9" fill="#64748b">Camera</text>
                <text x={subjX} y="11" fontSize="9" fill="#ef4444" textAnchor="middle">Subject {distM}m</text>
                <text x={nearX} y="60" fontSize="9" fill="#2563eb" textAnchor="middle">{res.nearLimitM}m</text>
                <text x={farX} y="60" fontSize="9" fill="#2563eb" textAnchor="middle">{res.farLimitM === null ? '∞' : `${res.farLimitM}m`}</text>
              </svg>
            </div>
          </>
        ) : <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1381 Hyperfocal Distance Calculator
// ============================================================================
const HyperfocalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sensorId, setSensorId] = useState('ff');
  const [cocMm, setCocMm] = useState('0.030');
  const [focalMm, setFocalMm] = useState('24');
  const [fStop, setFStop] = useState('8');
  const [unit, setUnit] = useState<'m' | 'cm' | 'ft' | 'in'>('m');

  const conv = (m: number) => unit === 'm' ? m : unit === 'cm' ? m * 100 : unit === 'ft' ? m * 3.28084 : m * 39.3701;
  const res = calculateHyperfocal(Number(focalMm), Number(fStop), Number(cocMm));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Focusing at Hyperfocal Distance H keeps everything sharp from H/2 to Infinity (∞) within your Circle of Confusion standard.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <label>Sensor<select value={sensorId} onChange={(e) => { setSensorId(e.target.value); const p = SENSOR_PRESETS.find((x) => x.id === e.target.value); if (p) setCocMm(String(p.cocMm)); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{SENSOR_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          <label>CoC (mm)<input type="number" step="0.001" value={cocMm} onChange={(e) => setCocMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Focal (mm)<input type="number" value={focalMm} onChange={(e) => setFocalMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Aperture (f/)<input type="number" step="0.1" value={fStop} onChange={(e) => setFStop(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Unit<select value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="m">Metres (m)</option><option value="cm">Centimetres (cm)</option><option value="ft">Feet (ft)</option><option value="in">Inches (in)</option></select></label>
        </div>
        {res.ok && (
          <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 font-mono flex flex-wrap gap-8">
            <div>Focus At Hyperfocal (H): <strong className="text-base">{conv(res.hyperfocalM).toFixed(2)} {unit}</strong></div>
            <div>Near Sharp Limit (H/2): <strong className="text-base">{conv(res.nearLimitM).toFixed(2)} {unit}</strong></div>
            <div>Far Sharp Limit: <strong className="text-base">∞</strong></div>
          </div>
        )}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="font-semibold mb-2">Aperture Hyperfocal Reference ({focalMm}mm)</div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono">
            {[2.8, 4, 5.6, 8, 11, 16, 22].map((n) => {
              const r = calculateHyperfocal(Number(focalMm), n, Number(cocMm));
              return <div key={n} className="p-2 rounded bg-slate-50 dark:bg-slate-950">f/{n}: H=<strong>{conv(r.hyperfocalM).toFixed(2)}{unit}</strong> (Near {conv(r.nearLimitM).toFixed(2)}{unit})</div>;
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1382 Field of View Calculator
// ============================================================================
const FieldOfViewTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sensorId, setSensorId] = useState('ff');
  const [sensorW, setSensorW] = useState('36');
  const [sensorH, setSensorH] = useState('24');
  const [focalMm, setFocalMm] = useState('35');
  const [distM, setDistM] = useState('5');

  const res = useMemo(() => calculateFieldOfView({
    focalMm: Number(focalMm), sensorWmm: Number(sensorW), sensorHmm: Number(sensorH), subjectDistM: Number(distM),
  }), [focalMm, sensorW, sensorH, distM]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <label>Sensor Preset<select value={sensorId} onChange={(e) => { setSensorId(e.target.value); const p = SENSOR_PRESETS.find((x) => x.id === e.target.value); if (p) { setSensorW(String(p.widthMm)); setSensorH(String(p.heightMm)); } }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{SENSOR_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          <label>Width (mm)<input type="number" step="0.1" value={sensorW} onChange={(e) => setSensorW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Height (mm)<input type="number" step="0.1" value={sensorH} onChange={(e) => setSensorH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Focal (mm)<input type="number" value={focalMm} onChange={(e) => setFocalMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Distance (m)<input type="number" step="0.5" value={distM} onChange={(e) => setDistM(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Horizontal FoV</div><div className="text-lg font-bold">{res.fovHorizontalDeg}°</div></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Vertical FoV</div><div className="text-lg font-bold">{res.fovVerticalDeg}°</div></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Diagonal FoV</div><div className="text-lg font-bold">{res.fovDiagonalDeg}°</div></div>
            <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30"><div className="text-slate-500">Scene Coverage @{distM}m</div><div className="text-base font-bold">{res.coverageWidthM} × {res.coverageHeightM} m</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1383 Equivalent Focal Length Calculator
// ============================================================================
const EquivalentFocalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sensorId, setSensorId] = useState('apsc-std');
  const [focalMm, setFocalMm] = useState('35');
  const [fStop, setFStop] = useState('1.8');
  const [cropFactor, setCropFactor] = useState('1.5');

  const res = calculateEquivalentFocalLength(Number(focalMm), Number(fStop), Number(cropFactor));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Physical lens focal length and light-gathering exposure f-stop never physically change on a cropped sensor; only Field of View and Depth-of-Field framing behave like a multiplied full-frame focal length & f-stop.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <label>Sensor Format<select value={sensorId} onChange={(e) => { setSensorId(e.target.value); const p = SENSOR_PRESETS.find((x) => x.id === e.target.value); if (p) setCropFactor(String(p.cropFactor)); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{SENSOR_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label} ({p.cropFactor}×)</option>)}</select></label>
          <label>Crop Factor<input type="number" step="0.01" value={cropFactor} onChange={(e) => setCropFactor(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Lens Focal (mm)<input type="number" value={focalMm} onChange={(e) => setFocalMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Lens Aperture (f/)<input type="number" step="0.1" value={fStop} onChange={(e) => setFStop(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30"><div className="text-slate-500">Full-Frame FoV Equivalent</div><div className="text-xl font-bold">{res.equivalentFocalMm} mm</div></div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Equivalent DoF Aperture</div><div className="text-xl font-bold">f/{res.equivalentDofFStop}</div></div>
            <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30"><div className="text-slate-500">True Exposure Light Ratio</div><div className="text-xl font-bold">f/{res.exposureFStopUnchanged} (unchanged)</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1384 Flash Exposure Reference Calculator
// ============================================================================
const FlashGuideTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [solveFor, setSolveFor] = useState<'distance' | 'aperture' | 'gn100'>('distance');
  const [gn100m, setGn100m] = useState('60');
  const [distanceM, setDistanceM] = useState('4');
  const [fStop, setFStop] = useState('5.6');
  const [iso, setIso] = useState('100');
  const [powerFrac, setPowerFrac] = useState('1');

  const res = calculateFlashGuideNumber({
    solveFor, gn100m: Number(gn100m), distanceM: Number(distanceM), fStop: Number(fStop), iso: Number(iso), powerFraction: Number(powerFrac),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Direct-flash inverse-square reference: GN_eff = GN_100 × √(ISO / 100) × √(Power). Softboxes, bounces, and ambient spill reduce effective on-subject output.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2">
          <label>Solve For<select value={solveFor} onChange={(e) => setSolveFor(e.target.value as typeof solveFor)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="distance">Max Distance (m)</option><option value="aperture">Aperture (f/)</option><option value="gn100">Base GN (m @100)</option></select></label>
          <label>GN (m @ISO100)<input type="number" disabled={solveFor === 'gn100'} value={solveFor === 'gn100' ? res.gn100m : gn100m} onChange={(e) => setGn100m(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-60" /></label>
          <label>Distance (m)<input type="number" step="0.1" disabled={solveFor === 'distance'} value={solveFor === 'distance' ? res.distanceM : distanceM} onChange={(e) => setDistanceM(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-60" /></label>
          <label>Aperture (f/)<input type="number" step="0.1" disabled={solveFor === 'aperture'} value={solveFor === 'aperture' ? res.fStop : fStop} onChange={(e) => setFStop(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-60" /></label>
          <label>ISO<select value={iso} onChange={(e) => setIso(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">{[100, 200, 400, 800, 1600, 3200].map((v) => <option key={v}>{v}</option>)}</select></label>
          <label>Power<select value={powerFrac} onChange={(e) => setPowerFrac(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="1">1/1</option><option value="0.5">1/2</option><option value="0.25">1/4</option><option value="0.125">1/8</option><option value="0.0625">1/16</option><option value="0.03125">1/32</option><option value="0.015625">1/64</option><option value="0.0078125">1/128</option></select></label>
        </div>
        {res.ok && (
          <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 font-mono flex flex-wrap gap-6">
            <div>Effective GN: <strong>{res.effectiveGnM} m</strong> ({(res.effectiveGnM * 3.28084).toFixed(1)} ft)</div>
            <div>Flash Distance: <strong>{res.distanceM} m</strong> ({(res.distanceM * 3.28084).toFixed(1)} ft)</div>
            <div>Recommended Aperture: <strong>f/{res.fStop}</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1385 Long Exposure Planning Calculator (+ Live Bulb Countdown Timer)
// ============================================================================
const LongExposureTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [baseSec, setBaseSec] = useState('0.008'); // 1/125s
  const [mode, setMode] = useState<'stops' | 'factor'>('stops');
  const [ndStops, setNdStops] = useState('10'); // ND1000
  const [ndFactor, setNdFactor] = useState('1000');
  const [remainingSec, setRemainingSec] = useState(0);
  const [running, setRunning] = useState(false);

  const res = useMemo(() => calculateLongExposureNd({
    baseShutterSec: Number(baseSec), mode, ndStops: Number(ndStops), ndFactor: Number(ndFactor),
  }), [baseSec, mode, ndStops, ndFactor]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) { setRunning(false); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  const targetRounded = res.ok ? Math.max(1, Math.round(res.targetShutterSec)) : 1;
  const pct = targetRounded > 0 ? Math.min(100, Math.round(((targetRounded - remainingSec) / targetRounded) * 100)) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <label>Metered Shutter (sec)<input type="number" step="0.001" value={baseSec} onChange={(e) => setBaseSec(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>ND Mode<select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="stops">ND Stops (e.g. 10)</option><option value="factor">ND Optical Factor (e.g. ND1000)</option></select></label>
          {mode === 'stops'
            ? <label>Stops (0–20)<input type="number" step="1" min={0} max={20} value={ndStops} onChange={(e) => setNdStops(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            : <label>ND Factor<input type="number" step="1" min={1} value={ndFactor} onChange={(e) => setNdFactor(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
          <div className="flex flex-col justify-end"><div className="flex flex-wrap gap-1">{[3, 6, 10, 15].map((st) => <button key={st} type="button" onClick={() => { setMode('stops'); setNdStops(String(st)); }} className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-mono">{st}-stop</button>)}</div></div>
        </div>
        {res.ok && (
          <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-4 space-y-3">
            <div className="font-mono flex flex-wrap gap-6 items-center">
              <div>Filtered Target: <strong className="text-lg">{res.formattedTarget}</strong></div>
              <div>({res.stops} stops · ND{res.factor})</div>
            </div>
            <div className="pt-2 border-t border-blue-200 dark:border-blue-800 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => { if (remainingSec === 0) setRemainingSec(targetRounded); setRunning((r) => !r); }} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1">
                  {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />} {running ? 'Pause Timer' : remainingSec > 0 ? 'Resume Timer' : `Start Bulb Timer (${formatShutterSpeed(targetRounded)})`}
                </button>
                <button type="button" onClick={() => { setRunning(false); setRemainingSec(targetRounded); }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" /> Reset</button>
                <span className="font-mono text-base font-bold">{remainingSec > 0 ? formatShutterSpeed(remainingSec) : (running ? '0s' : 'Ready')}</span>
              </div>
              <div className="h-2 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-2 bg-blue-600 transition-all" style={{width: `${remainingSec === 0 && !running ? 0 : pct}%`}} /></div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1386 Timelapse Interval Calculator
// ============================================================================
const TimelapseCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [solveFor, setSolveFor] = useState<'frames' | 'interval' | 'duration'>('frames');
  const [intervalSec, setIntervalSec] = useState('5');
  const [eventMin, setEventMin] = useState('60');
  const [frameCount, setFrameCount] = useState('720');
  const [fps, setFps] = useState('24');
  const [mbPerFrame, setMbPerFrame] = useState('28');

  const res = calculateTimelapse({
    solveFor, intervalSec: Number(intervalSec), eventDurationMin: Number(eventMin), frameCount: Number(frameCount), fps: Number(fps), mbPerFrame: Number(mbPerFrame),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <label>Solve For<select value={solveFor} onChange={(e) => setSolveFor(e.target.value as typeof solveFor)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="frames">Total Frames</option><option value="interval">Interval (sec)</option><option value="duration">Event Duration (min)</option></select></label>
          <label>Interval (sec)<input type="number" step="0.5" disabled={solveFor === 'interval'} value={solveFor === 'interval' ? res.intervalSec : intervalSec} onChange={(e) => setIntervalSec(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-60" /></label>
          <label>Event (min)<input type="number" disabled={solveFor === 'duration'} value={solveFor === 'duration' ? res.eventDurationMin : eventMin} onChange={(e) => setEventMin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-60" /></label>
          <label>Frames<input type="number" disabled={solveFor === 'frames'} value={solveFor === 'frames' ? res.frameCount : frameCount} onChange={(e) => setFrameCount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-60" /></label>
          <label>Output FPS<select value={fps} onChange={(e) => setFps(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">{[24, 25, 30, 60].map((v) => <option key={v}>{v}</option>)}</select></label>
          <label>Avg MB/Frame<input type="number" value={mbPerFrame} onChange={(e) => setMbPerFrame(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Total Shots</div><div className="text-lg font-bold">{res.frameCount}</div></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Shoot Interval</div><div className="text-lg font-bold">{res.intervalSec} s</div></div>
            <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30"><div className="text-slate-500">Playback Clip (@{fps}fps)</div><div className="text-lg font-bold">{res.clipDurationSec} s</div></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Estimated Card Storage</div><div className="text-lg font-bold">{res.estimatedStorageGb} GB</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1387 Star Trail Exposure Planner
// ============================================================================
const StarTrailPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [exposureSec, setExposureSec] = useState('30');
  const [writeGapSec, setWriteGapSec] = useState('2');
  const [mode, setMode] = useState<'by_duration' | 'by_shots'>('by_duration');
  const [totalMinutes, setTotalMinutes] = useState('90');
  const [shotCount, setShotCount] = useState('160');
  const [focalMm, setFocalMm] = useState('14');
  const [cropFactor, setCropFactor] = useState('1');
  const [fStop, setFStop] = useState('2.8');

  const res = calculateStarTrailPlan({
    frameExposureSec: Number(exposureSec), writeGapSec: Number(writeGapSec), mode,
    shotCount: Number(shotCount), totalMinutes: Number(totalMinutes),
    focalMm: Number(focalMm), cropFactor: Number(cropFactor), fStop: Number(fStop), pixelPitchUm: 5.9,
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Plans stacked star-trail interval sequences and compares against 500-Rule & simplified NPF pinpoint shutter thresholds.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <label>Frame Exposure (s)<input type="number" value={exposureSec} onChange={(e) => setExposureSec(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Buffer / Write Gap (s)<input type="number" value={writeGapSec} onChange={(e) => setWriteGapSec(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Plan By<select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="by_duration">Target Night Duration (min)</option><option value="by_shots">Target Shot Count</option></select></label>
          {mode === 'by_duration'
            ? <label>Total Minutes<input type="number" value={totalMinutes} onChange={(e) => setTotalMinutes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            : <label>Shot Count<input type="number" value={shotCount} onChange={(e) => setShotCount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
          <label>Focal (mm)<input type="number" value={focalMm} onChange={(e) => setFocalMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Crop Factor<input type="number" step="0.1" value={cropFactor} onChange={(e) => setCropFactor(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Aperture (f/)<input type="number" step="0.1" value={fStop} onChange={(e) => setFStop(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Frames / Cycle</div><div className="text-lg font-bold">{res.shotCount} shots</div><div className="text-slate-500">{res.cycleSec}s intervalometer</div></div>
            <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30"><div className="text-slate-500">Trail Arc Sweep</div><div className="text-lg font-bold">{res.earthRotationDeg}°</div><div className="text-slate-500">{res.totalDurationMin}m clock ({res.totalIntegrationMin}m light)</div></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">500 Rule Pinpoint Max</div><div className="text-lg font-bold">{res.rule500MaxSec} s</div></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Approx NPF Pinpoint</div><div className="text-lg font-bold">{res.npfApproxSec} s</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1388 Panoramic Photo Planner
// ============================================================================
const PanoramicPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sensorId, setSensorId] = useState('ff');
  const [sensorW, setSensorW] = useState('36');
  const [sensorH, setSensorH] = useState('24');
  const [focalMm, setFocalMm] = useState('50');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [targetH, setTargetH] = useState('140');
  const [targetV, setTargetV] = useState('45');
  const [overlap, setOverlap] = useState('30');

  const res = calculatePanoramaGrid({
    focalMm: Number(focalMm), sensorWmm: Number(sensorW), sensorHmm: Number(sensorH),
    orientation, targetFovH: Number(targetH), targetFovV: Number(targetV), overlapPct: Number(overlap),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <label>Sensor<select value={sensorId} onChange={(e) => { setSensorId(e.target.value); const p = SENSOR_PRESETS.find((x) => x.id === e.target.value); if (p) { setSensorW(String(p.widthMm)); setSensorH(String(p.heightMm)); } }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{SENSOR_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          <label>Focal (mm)<input type="number" value={focalMm} onChange={(e) => setFocalMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Body Orient<select value={orientation} onChange={(e) => setOrientation(e.target.value as typeof orientation)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="portrait">Portrait (Vertical)</option><option value="landscape">Landscape (Horiz)</option></select></label>
          <label>Target Horiz°<input type="number" value={targetH} onChange={(e) => setTargetH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Target Vert°<input type="number" value={targetV} onChange={(e) => setTargetV(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Overlap (%)<input type="number" min={0} max={85} value={overlap} onChange={(e) => setOverlap(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok && (
          <>
            <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 font-mono flex flex-wrap gap-6">
              <div>Grid: <strong className="text-base">{res.cols} cols × {res.rows} rows = {res.totalShots} shots</strong></div>
              <div>Frame FoV: <strong>{res.frameFovH}° × {res.frameFovV}°</strong></div>
              <div>Head Rotation Step: <strong>{res.stepH}° H · {res.stepV}° V</strong></div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
              <div className="font-semibold mb-2 flex items-center gap-1.5"><Camera className="w-4 h-4" /> Capture Grid Sequence ({res.cols}×{res.rows})</div>
              <svg width={Math.min(720, Math.max(240, res.cols * 44 + 20))} height={Math.min(360, Math.max(90, res.rows * 44 + 20))} className="mx-auto">
                {Array.from({length: res.rows}).map((_, r) => Array.from({length: res.cols}).map((__, c) => (
                  <g key={`${r}-${c}`}>
                    <rect x={10 + c * 42} y={10 + r * 42} width={36} height={36} rx="4" fill="#3b82f6" fillOpacity="0.18" stroke="#2563eb" strokeWidth="1.2" />
                    <text x={28 + c * 42} y={31 + r * 42} fontSize="10" textAnchor="middle" fill="#1e40af">{r * res.cols + c + 1}</text>
                  </g>
                )))}
              </svg>
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch14PhotoPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b14-1376': return <PhotoSessionPlannerTool {...props} />;
    case 'b14-1377': return <ShotListBuilderTool {...props} />;
    case 'b14-1378': return <CameraExposureTool {...props} />;
    case 'b14-1379': return <ExposureTriangleTool {...props} />;
    case 'b14-1380': return <DepthOfFieldTool {...props} />;
    case 'b14-1381': return <HyperfocalTool {...props} />;
    case 'b14-1382': return <FieldOfViewTool {...props} />;
    case 'b14-1383': return <EquivalentFocalTool {...props} />;
    case 'b14-1384': return <FlashGuideTool {...props} />;
    case 'b14-1385': return <LongExposureTool {...props} />;
    case 'b14-1386': return <TimelapseCalculatorTool {...props} />;
    case 'b14-1387': return <StarTrailPlannerTool {...props} />;
    case 'b14-1388': return <PanoramicPlannerTool {...props} />;
    default: return null;
  }
}
