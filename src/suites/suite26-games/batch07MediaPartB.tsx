import React, {useEffect, useMemo, useRef, useState} from 'react';
import JSZip from 'jszip';
import {Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbGetById, dbPut} from '../../storage/db';
import {detectFileSignature} from '../../utils/fileValidation';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {MediaNotice, newMediaUid, sessionMediaFiles, type StoredPlaylistDoc} from './batch07MediaPartA';
import {
  analyzeGifOptimizationMetrics,
  comparePlaybackSpeeds,
  computeScoreboardStandings,
  formatDurationHms,
  inspectGifBytes,
  pickRandomEntertainmentItem,
  type InspectedGifSummary,
} from './mediaEngines';

function frameRgbaToDataUrl(rgba: Uint8ClampedArray, width: number, height: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  img.data.set(rgba);
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

// #689 Video Format Support Checker
const VideoFormatCheckerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [report, setReport] = useState<{name: string; mime: string; sig: string; canPlay: string; res: string; dur: string} | null>(null);
  const codecs = useMemo(() => {
    const v = typeof document !== 'undefined' ? document.createElement('video') : null;
    return [
      {label: 'MP4 (H.264 / AVC)', mime: 'video/mp4; codecs="avc1.42E01E"'},
      {label: 'WebM (VP9)', mime: 'video/webm; codecs="vp9"'},
      {label: 'WebM (VP8)', mime: 'video/webm; codecs="vp8"'},
      {label: 'MP4 (AV1)', mime: 'video/mp4; codecs="av01.0.04M.08"'},
      {label: 'OGG (Theora)', mime: 'video/ogg; codecs="theora"'},
    ].map((x) => ({...x, support: v ? v.canPlayType(x.mime) || 'no' : 'unavailable'}));
  }, []);

  const inspectVideo = async (file: File | null) => {
    if (!file) return;
    const sig = detectFileSignature(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
    const mime = file.type || (sig !== 'unknown' ? `video/${sig}` : 'unknown');
    const v = document.createElement('video');
    const canPlay = mime !== 'unknown' ? v.canPlayType(mime) || 'no' : 'unknown';
    const url = URL.createObjectURL(file);
    v.preload = 'metadata';
    v.src = url;
    await new Promise<void>((res) => {
      v.onloadedmetadata = () => res();
      v.onerror = () => res();
    });
    const resStr = v.videoWidth ? `${v.videoWidth}×${v.videoHeight}px` : 'Unavailable';
    const durStr = Number.isFinite(v.duration) && v.duration > 0 ? formatDurationHms(v.duration) : 'Metadata unreadable';
    URL.revokeObjectURL(url);
    setReport({name: file.name, mime, sig: sig !== 'unknown' ? sig.toUpperCase() : 'Unrecognized container', canPlay, res: resStr, dur: durStr});
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <label className="font-semibold">Inspect Local Video File <input type="file" accept="video/*" onChange={(e) => inspectVideo(e.target.files?.[0] || null)} className="ml-2 font-normal" /></label>
          {report && (
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div>File: <strong>{report.name}</strong> · Signature: <strong>{report.sig}</strong></div>
              <div>MIME: <strong>{report.mime}</strong> · canPlayType(): <strong>{report.canPlay}</strong></div>
              <div>Dimensions: <strong>{report.res}</strong> · Duration: <strong>{report.dur}</strong></div>
            </div>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <strong className="text-sm">Browser Video Codec Matrix</strong>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono">
            {codecs.map((c) => (
              <div key={c.label} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex justify-between">
                <span>{c.label}</span>
                <span className={c.support === 'probably' ? 'text-emerald-600 font-bold' : c.support === 'maybe' ? 'text-amber-600 font-bold' : 'text-rose-600'}>{c.support}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #690 GIF Frame Inspector
const GifFrameInspectorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [summary, setSummary] = useState<InspectedGifSummary | null>(null);
  const [frameIdx, setFrameIdx] = useState(0);
  const [err, setErr] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const onFile = async (file: File | null) => {
    if (!file) return;
    setErr('');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const info = inspectGifBytes(bytes);
      setSummary(info);
      setFrameIdx(0);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to parse GIF.');
      setSummary(null);
    }
  };

  useEffect(() => {
    if (!summary || !summary.frames[frameIdx] || !canvasRef.current) return;
    const c = canvasRef.current;
    c.width = summary.width;
    c.height = summary.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(summary.width, summary.height);
    img.data.set(summary.frames[frameIdx].rgba);
    ctx.putImageData(img, 0, 0);
  }, [summary, frameIdx]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <label className="font-semibold">Open Animated GIF <input type="file" accept="image/gif,.gif" onChange={(e) => onFile(e.target.files?.[0] || null)} className="ml-2 font-normal" /></label>
          {err && <div className="p-2.5 rounded bg-rose-50 text-rose-700">{err}</div>}
          {summary && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Dimensions</div><div className="text-lg font-bold">{summary.width}×{summary.height}px</div></div>
                <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Frame Count</div><div className="text-lg font-bold text-blue-600">{summary.frameCount}</div></div>
                <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Duration</div><div className="text-lg font-bold">{summary.totalDurationMs} ms</div></div>
                <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Loop Count</div><div className="text-lg font-bold">{summary.loopCount === null ? 'Single pass' : summary.loopCount === 0 ? 'Infinite (0)' : summary.loopCount}</div></div>
              </div>
              {summary.frameCount > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <span>Frame #{frameIdx + 1} / {summary.frameCount} (Delay: {summary.frames[frameIdx].delayMs} ms)</span>
                    <input type="range" min={0} max={summary.frameCount - 1} value={frameIdx} onChange={(e) => setFrameIdx(Number(e.target.value))} className="flex-1" />
                  </div>
                  <canvas ref={canvasRef} className="max-w-full max-h-80 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950" />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #691 GIF Frame Extractor
const GifFrameExtractorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [frames, setFrames] = useState<Array<{idx: number; delayMs: number; url: string; selected: boolean}>>([]);
  const [err, setErr] = useState('');

  const onFile = async (file: File | null) => {
    if (!file) return;
    setErr('');
    try {
      const info = inspectGifBytes(new Uint8Array(await file.arrayBuffer()));
      setFrames(info.frames.map((f, idx) => ({
        idx,
        delayMs: f.delayMs,
        url: frameRgbaToDataUrl(f.rgba, info.width, info.height),
        selected: true,
      })));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to decode GIF frames.');
      setFrames([]);
    }
  };

  const downloadZip = async () => {
    const picked = frames.filter((f) => f.selected);
    if (!picked.length) return;
    const zip = new JSZip();
    for (const f of picked) {
      const base64 = f.url.split(',')[1];
      zip.file(`frame-${String(f.idx + 1).padStart(3, '0')}.png`, base64, {base64: true});
    }
    const blob = await zip.generateAsync({type: 'blob'});
    downloadBlob(blob, 'gif-frames.zip');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-3">
          <label className="font-semibold">Select GIF <input type="file" accept="image/gif,.gif" onChange={(e) => onFile(e.target.files?.[0] || null)} className="ml-2 font-normal" /></label>
          {frames.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setFrames((p) => p.map((f) => ({...f, selected: true})))} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Select All</button>
              <button type="button" onClick={() => setFrames((p) => p.map((f) => ({...f, selected: false})))} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Clear</button>
              <button type="button" onClick={downloadZip} className="px-4 py-1.5 rounded bg-blue-600 text-white font-semibold">Download Selected ZIP ({frames.filter((f) => f.selected).length})</button>
            </div>
          )}
        </div>
        {err && <div className="p-3 rounded bg-rose-50 text-rose-700">{err}</div>}
        {frames.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {frames.map((f) => (
              <div key={f.idx} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 space-y-1.5">
                <img src={f.url} alt={`Frame ${f.idx + 1}`} className="w-full h-24 object-contain rounded bg-slate-100 dark:bg-slate-950" />
                <div className="flex justify-between items-center font-mono text-[10px]">
                  <label className="flex items-center gap-1"><input type="checkbox" checked={f.selected} onChange={(e) => setFrames((p) => p.map((x) => (x.idx === f.idx ? {...x, selected: e.target.checked} : x)))} /> #{f.idx + 1}</label>
                  <span>{f.delayMs}ms</span>
                </div>
                <a href={f.url} download={`frame-${f.idx + 1}.png`} className="block text-center py-1 rounded border border-slate-300 dark:border-slate-700 font-medium">PNG</a>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #692 GIF Optimisation Estimator
const GifOptimisationEstimatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [report, setReport] = useState<{
    name: string;
    fileBytes: number;
    details: InspectedGifSummary;
    metrics: ReturnType<typeof analyzeGifOptimizationMetrics>;
  } | null>(null);
  const [err, setErr] = useState('');

  const analyze = async (file: File | null) => {
    if (!file) return;
    setErr('');
    try {
      const details = inspectGifBytes(new Uint8Array(await file.arrayBuffer()));
      const metrics = analyzeGifOptimizationMetrics(details, file.size);
      setReport({name: file.name, fileBytes: file.size, details, metrics});
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to inspect GIF file.');
      setReport(null);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <MediaNotice text="Analyses actual decoded GIF dimensions, frame count, and byte density without claiming fabricated compression percentages." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <label className="font-semibold">Analyse Local GIF <input type="file" accept="image/gif,.gif" onChange={(e) => analyze(e.target.files?.[0] || null)} className="ml-2 font-normal" /></label>
        </div>
        {err && <div className="p-3 rounded bg-rose-50 text-rose-700">{err}</div>}
        {report && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Current File Size</div><div className="text-lg font-bold text-blue-600">{formatBytes(report.fileBytes)}</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Raw RGBA Buffer</div><div className="text-lg font-bold">{formatBytes(report.metrics.uncompressedRgbaBytes)}</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Avg Bytes / Frame</div><div className="text-lg font-bold">{formatBytes(report.metrics.averageBytesPerFrame)}</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Delay Range</div><div className="text-lg font-bold">{report.metrics.minFrameDelayMs}–{report.metrics.maxFrameDelayMs} ms</div></div>
            </div>
            <div>
              <strong>Data-Backed Optimisation Approaches:</strong>
              <ul className="list-disc pl-5 mt-1 space-y-1">{report.metrics.approaches.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #693 Playback Speed Comparator
const PlaybackSpeedComparatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [hours, setHours] = useState('1');
  const [minutes, setMinutes] = useState('30');
  const [seconds, setSeconds] = useState('0');
  const [customSpeed, setCustomSpeed] = useState('1.35');
  const totalSec = (Number(hours) || 0) * 3600 + (Number(minutes) || 0) * 60 + (Number(seconds) || 0);
  const speeds = [0.75, 1, 1.25, 1.5, 1.75, 2, Number(customSpeed)].filter((s, i, a) => s > 0 && a.indexOf(s) === i);
  const res = comparePlaybackSpeeds(totalSec, speeds);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Hours<input type="number" min={0} value={hours} onChange={(e) => setHours(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Minutes<input type="number" min={0} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Seconds<input type="number" min={0} value={seconds} onChange={(e) => setSeconds(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Custom Speed (x)<input type="number" step="0.05" min="0.25" value={customSpeed} onChange={(e) => setCustomSpeed(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
            {res.rows.map((r) => (
              <div key={r.speed} className="p-3 rounded bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500">{r.speed}x Speed</div>
                <div className="text-xl font-bold text-blue-600">{r.formattedResult}</div>
                <div className="text-[11px] text-emerald-600">{r.formattedSaved}</div>
              </div>
            ))}
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #694 Podcast Episode Organiser
const PodcastEpisodeOrganiserB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type PodcastEp = {id: string; kind: 'b7_podcast_ep'; show: string; episodeNo: string; title: string; durationMin: number; status: 'Queued' | 'In Progress' | 'Completed'; notes: string};
  const [eps, setEps] = useState<PodcastEp[]>([]);
  const [show, setShow] = useState('Systems Craft');
  const [episodeNo, setEpisodeNo] = useState('42');
  const [title, setTitle] = useState('Designing Offline Software');
  const [durationMin, setDurationMin] = useState('48');
  const [status, setStatus] = useState<PodcastEp['status']>('Queued');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<PodcastEp>('toolState').then((all) => setEps(all.filter((x) => x.kind === 'b7_podcast_ep')));
  }, []);

  const add = async () => {
    if (!title.trim()) return;
    const it: PodcastEp = {id: newMediaUid('pod'), kind: 'b7_podcast_ep', show, episodeNo, title, durationMin: Number(durationMin) || 0, status, notes};
    await dbPut('toolState', it);
    setEps((p) => [it, ...p]);
  };

  const importAudioFile = async (file: File | null) => {
    if (!file) return;
    setTitle(file.name.replace(/\.[^.]+$/, ''));
    const a = document.createElement('audio');
    const url = URL.createObjectURL(file);
    a.preload = 'metadata';
    a.src = url;
    await new Promise<void>((res) => { a.onloadedmetadata = () => res(); a.onerror = () => res(); });
    if (Number.isFinite(a.duration) && a.duration > 0) setDurationMin(String(Math.max(1, Math.round(a.duration / 60))));
    URL.revokeObjectURL(url);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label className="col-span-2 sm:col-span-5">Optional Local Podcast Audio File <input type="file" accept="audio/*" onChange={(e) => importAudioFile(e.target.files?.[0] || null)} className="ml-2" /></label>
          <label>Show / Podcast<input value={show} onChange={(e) => setShow(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Episode #<input value={episodeNo} onChange={(e) => setEpisodeNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Duration (min)<input type="number" value={durationMin} onChange={(e) => setDurationMin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Status<select value={status} onChange={(e) => setStatus(e.target.value as PodcastEp['status'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Queued</option><option>In Progress</option><option>Completed</option></select></label>
          <label className="col-span-2 sm:col-span-4">Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="flex items-end"><button type="button" onClick={add} className="w-full h-9 rounded-lg bg-blue-600 text-white font-semibold">+ Add Episode</button></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {eps.map((ep) => (
            <div key={ep.id} className="py-2 flex justify-between items-center gap-2">
              <div><strong>{ep.show} #{ep.episodeNo}</strong>: {ep.title} · <span className="font-mono">{ep.durationMin}m</span> · [{ep.status}]</div>
              <button type="button" onClick={async () => { await dbDelete('toolState', ep.id); setEps((p) => p.filter((x) => x.id !== ep.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #695 Podcast Listening Progress Tracker
const PodcastProgressTrackerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type PodProg = {id: string; kind: 'b7_podcast_progress'; show: string; episode: string; currentMin: number; totalMin: number; completed: boolean; updatedAt: string};
  const [list, setList] = useState<PodProg[]>([]);
  const [show, setShow] = useState('History Unpacked');
  const [episode, setEpisode] = useState('Ep 18: Ocean Trade Routes');
  const [currentMin, setCurrentMin] = useState('24');
  const [totalMin, setTotalMin] = useState('60');

  useEffect(() => {
    dbGetAll<PodProg>('toolState').then((all) => setList(all.filter((x) => x.kind === 'b7_podcast_progress')));
  }, []);

  const add = async () => {
    if (!episode.trim()) return;
    const cur = Math.max(0, Number(currentMin) || 0);
    const tot = Math.max(1, Number(totalMin) || 1);
    const it: PodProg = {id: newMediaUid('pprog'), kind: 'b7_podcast_progress', show, episode, currentMin: cur, totalMin: tot, completed: cur >= tot, updatedAt: new Date().toISOString().slice(0, 10)};
    await dbPut('toolState', it);
    setList((p) => [it, ...p]);
  };

  const bump = async (it: PodProg, addMins: number) => {
    const nextMin = Math.min(it.totalMin, it.currentMin + addMins);
    const updated: PodProg = {...it, currentMin: nextMin, completed: nextMin >= it.totalMin, updatedAt: new Date().toISOString().slice(0, 10)};
    await dbPut('toolState', updated);
    setList((p) => p.map((x) => (x.id === it.id ? updated : x)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
          <label>Podcast Show<input value={show} onChange={(e) => setShow(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Episode Title<input value={episode} onChange={(e) => setEpisode(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Position (min)<input type="number" min={0} value={currentMin} onChange={(e) => setCurrentMin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Total (min)<input type="number" min={1} value={totalMin} onChange={(e) => setTotalMin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={add} className="h-9 rounded-lg bg-blue-600 text-white font-semibold">+ Track Episode</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {list.map((it) => {
            const pct = Math.min(100, Math.round((it.currentMin / Math.max(1, it.totalMin)) * 100));
            return (
              <div key={it.id} className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <span><strong>{it.show}</strong> — {it.episode} ({it.currentMin}/{it.totalMin} min · {pct}%)</span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => bump(it, 5)} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700">+5m</button>
                    <button type="button" onClick={() => bump(it, it.totalMin)} className="px-2 py-0.5 rounded border border-emerald-400 text-emerald-600">{it.completed ? 'Done' : 'Complete'}</button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setList((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
                <div className="h-2 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className={`h-full ${it.completed ? 'bg-emerald-600' : 'bg-blue-600'}`} style={{width: `${pct}%`}} /></div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #696 Entertainment Watchlist
const EntertainmentWatchlistB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type WatchItem = {id: string; kind: 'b7_watchlist'; title: string; mediaType: string; year: string; genre: string; status: 'Planned' | 'Watching' | 'Completed' | 'Paused'; rating: number; notes: string};
  const [items, setItems] = useState<WatchItem[]>([]);
  const [filterStatus, setFilterStatus] = useState('All');
  const [title, setTitle] = useState('Arrival');
  const [mediaType, setMediaType] = useState('Movie');
  const [year, setYear] = useState('2016');
  const [genre, setGenre] = useState('Sci-Fi');
  const [status, setStatus] = useState<WatchItem['status']>('Planned');
  const [rating, setRating] = useState('9');

  useEffect(() => {
    dbGetAll<WatchItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b7_watchlist')));
  }, []);

  const add = async () => {
    if (!title.trim()) return;
    const it: WatchItem = {id: newMediaUid('wlst'), kind: 'b7_watchlist', title, mediaType, year, genre, status, rating: Number(rating) || 0, notes: ''};
    await dbPut('toolState', it);
    setItems((p) => [it, ...p]);
  };

  const visible = filterStatus === 'All' ? items : items.filter((i) => i.status === filterStatus);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
          <label className="col-span-2">Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Type<select value={mediaType} onChange={(e) => setMediaType(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Movie</option><option>Series</option><option>Documentary</option><option>Anime</option></select></label>
          <label>Year / Genre<input value={year} onChange={(e) => setYear(e.target.value)} placeholder="Year" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Status<select value={status} onChange={(e) => setStatus(e.target.value as WatchItem['status'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Planned</option><option>Watching</option><option>Completed</option><option>Paused</option></select></label>
          <label>Rating (1–10)<input type="number" min={0} max={10} value={rating} onChange={(e) => setRating(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="col-span-2 sm:col-span-6 flex justify-between items-center">
            <button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Add to Watchlist</button>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>All</option><option>Planned</option><option>Watching</option><option>Completed</option><option>Paused</option></select>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {visible.map((i) => (
            <div key={i.id} className="py-2 flex justify-between items-center">
              <span><strong>{i.title}</strong> ({i.mediaType}, {i.year}) · [{i.status}] · ★ {i.rating}/10</span>
              <button type="button" onClick={async () => { await dbDelete('toolState', i.id); setItems((p) => p.filter((x) => x.id !== i.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #697 Game Scoreboard
const GameScoreboardB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type MatchHist = {id: string; kind: 'b7_game_match'; gameName: string; dateYmd: string; winner: string; summary: string};
  const [gameName, setGameName] = useState('Board Game Night');
  const [players, setPlayers] = useState([
    {id: 'pl1', name: 'Player 1', roundScores: [12, 18, 15]},
    {id: 'pl2', name: 'Player 2', roundScores: [14, 15, 22]},
  ]);
  const [newName, setNewName] = useState('');
  const [history, setHistory] = useState<MatchHist[]>([]);

  useEffect(() => {
    dbGetAll<MatchHist>('toolState').then((all) => setHistory(all.filter((x) => x.kind === 'b7_game_match')));
  }, []);

  const roundCount = players[0]?.roundScores.length ?? 1;
  const standings = computeScoreboardStandings(players);

  const addRound = () => setPlayers((p) => p.map((pl) => ({...pl, roundScores: [...pl.roundScores, 0]})));
  const addPlayer = () => {
    if (!newName.trim()) return;
    setPlayers((p) => [...p, {id: newMediaUid('pl'), name: newName.trim(), roundScores: Array.from({length: roundCount}, () => 0)}]);
    setNewName('');
  };

  const saveMatch = async () => {
    if (!standings.length) return;
    const rec: MatchHist = {
      id: newMediaUid('gm'),
      kind: 'b7_game_match',
      gameName,
      dateYmd: new Date().toISOString().slice(0, 10),
      winner: standings[0].name,
      summary: standings.map((s) => `${s.name}: ${s.total}`).join(' | '),
    };
    await dbPut('toolState', rec);
    setHistory((p) => [rec, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 overflow-x-auto">
          <div className="flex flex-wrap gap-2 items-center">
            <input value={gameName} onChange={(e) => setGameName(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" />
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New player name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addPlayer} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">+ Player</button>
            <button type="button" onClick={addRound} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">+ Round</button>
            <button type="button" onClick={saveMatch} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">Save Match</button>
          </div>
          <table className="w-full text-left border-collapse font-mono">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="py-1.5 pr-3">Player</th>
                {Array.from({length: roundCount}, (_, r) => <th key={r} className="py-1.5 px-2">R{r + 1}</th>)}
                <th className="py-1.5 px-2">Total</th>
              </tr>
            </thead>
            <tbody>
              {players.map((pl) => {
                const st = standings.find((s) => s.id === pl.id);
                return (
                  <tr key={pl.id} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-1.5 pr-3 font-sans font-semibold">{pl.name} <span className="text-[10px] text-slate-500">#{st?.rank}</span></td>
                    {pl.roundScores.map((val, rIdx) => (
                      <td key={rIdx} className="py-1 px-1"><input type="number" value={val} onChange={(e) => setPlayers((p) => p.map((x) => (x.id === pl.id ? {...x, roundScores: x.roundScores.map((v, i) => (i === rIdx ? Number(e.target.value) : v))} : x)))} className="w-16 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></td>
                    ))}
                    <td className="py-1.5 px-2 font-bold text-blue-600">{st?.total ?? 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {history.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
            {history.map((m) => (
              <div key={m.id} className="py-1.5 flex justify-between"><span><strong>{m.gameName}</strong> ({m.dateYmd}) · Winner: <strong>{m.winner}</strong> — {m.summary}</span><button type="button" onClick={async () => { await dbDelete('toolState', m.id); setHistory((p) => p.filter((x) => x.id !== m.id)); }} className="text-rose-600">Del</button></div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #698 Random Entertainment Picker
const RandomEntertainmentPickerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type RandItem = {id: string; kind: 'b7_random_ent'; category: 'Movies' | 'Games' | 'Songs' | 'Activities' | 'Challenges'; label: string};
  const [items, setItems] = useState<RandItem[]>([]);
  const [category, setCategory] = useState<RandItem['category']>('Movies');
  const [label, setLabel] = useState('Spirited Away');
  const [filterCat, setFilterCat] = useState('All');
  const [avoidRepeats, setAvoidRepeats] = useState(true);
  const [historyIds, setHistoryIds] = useState<string[]>([]);
  const [picked, setPicked] = useState<RandItem | null>(null);

  useEffect(() => {
    dbGetAll<RandItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b7_random_ent')));
  }, []);

  const add = async () => {
    if (!label.trim()) return;
    const it: RandItem = {id: newMediaUid('rent'), kind: 'b7_random_ent', category, label: label.trim()};
    await dbPut('toolState', it);
    setItems((p) => [...p, it]);
    setLabel('');
  };

  const pickNow = () => {
    const choice = pickRandomEntertainmentItem({items, categoryFilter: filterCat, excludeIds: avoidRepeats ? historyIds : []});
    setPicked(choice);
    if (choice && avoidRepeats) setHistoryIds((h) => [...h, choice.id]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-end">
          <label>Category<select value={category} onChange={(e) => setCategory(e.target.value as RandItem['category'])} className="h-9 px-2 mt-1 block rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Movies</option><option>Games</option><option>Songs</option><option>Activities</option><option>Challenges</option></select></label>
          <label className="flex-1 min-w-[180px]">Item Title<input value={label} onChange={(e) => setLabel(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={add} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">+ Add Option</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-3 items-center">
            <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>All</option><option>Movies</option><option>Games</option><option>Songs</option><option>Activities</option><option>Challenges</option></select>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={avoidRepeats} onChange={(e) => setAvoidRepeats(e.target.checked)} /> Avoid Repeats</label>
            <button type="button" onClick={pickNow} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold">Pick Random Item (CSPRNG)</button>
            <button type="button" onClick={() => { setHistoryIds([]); setPicked(null); }} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Reset History</button>
          </div>
          {picked && <div className="p-4 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-base font-bold">Selected ({picked.category}): {picked.label}</div>}
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((it) => (
              <div key={it.id} className="py-1.5 flex justify-between"><span>[{it.category}] <strong>{it.label}</strong></span><button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600">Del</button></div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #699 Media Collection Catalogue
const MediaCollectionCatalogueB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type CatItem = {id: string; kind: 'b7_media_cat'; title: string; mediaType: string; format: string; year: string; tags: string};
  const [items, setItems] = useState<CatItem[]>([]);
  const [q, setQ] = useState('');
  const [title, setTitle] = useState('Kind of Blue');
  const [mediaType, setMediaType] = useState('Music');
  const [format, setFormat] = useState('Vinyl LP');
  const [year, setYear] = useState('1959');
  const [tags, setTags] = useState('jazz, classic');

  useEffect(() => {
    dbGetAll<CatItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b7_media_cat')));
  }, []);

  const add = async () => {
    if (!title.trim()) return;
    const it: CatItem = {id: newMediaUid('mcat'), kind: 'b7_media_cat', title, mediaType, format, year, tags};
    await dbPut('toolState', it);
    setItems((p) => [it, ...p]);
  };

  const visible = q.trim() ? items.filter((i) => `${i.title} ${i.mediaType} ${i.format} ${i.tags}`.toLowerCase().includes(q.toLowerCase())) : items;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
          <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Category<select value={mediaType} onChange={(e) => setMediaType(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Music</option><option>Movie</option><option>Series</option><option>Game</option><option>Podcast</option><option>Book / Custom</option></select></label>
          <label>Format<input value={format} onChange={(e) => setFormat(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Year<input value={year} onChange={(e) => setYear(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Tags<input value={tags} onChange={(e) => setTags(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="col-span-2 sm:col-span-5 flex gap-2">
            <button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Add to Collection</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(visible, null, 2), 'media-catalogue.json', 'application/json')} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search personal collection..." className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          {visible.map((i) => (
            <div key={i.id} className="py-1.5 flex justify-between border-b border-slate-100 dark:border-slate-800"><span><strong>{i.title}</strong> ({i.mediaType} · {i.format} · {i.year}) — {i.tags}</span><button type="button" onClick={async () => { await dbDelete('toolState', i.id); setItems((p) => p.filter((x) => x.id !== i.id)); }} className="text-rose-600">Del</button></div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #700 Entertainment Dashboard
const EntertainmentDashboardB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [playlists, setPlaylists] = useState<StoredPlaylistDoc[]>([]);
  const [recentMedia, setRecentMedia] = useState<Array<{id: string; name: string; mediaType: string; durationSec: number}>>([]);
  const [watchlist, setWatchlist] = useState<Array<{id: string; title: string; status: string}>>([]);
  const [podcasts, setPodcasts] = useState<Array<{id: string; show: string; episode: string; currentMin: number; totalMin: number}>>([]);
  const [matches, setMatches] = useState<Array<{id: string; gameName: string; winner: string}>>([]);
  const [catalogueCount, setCatalogueCount] = useState(0);
  const [randomItems, setRandomItems] = useState<Array<{id: string; category: string; label: string}>>([]);
  const [quickPick, setQuickPick] = useState('');
  const [widgets, setWidgets] = useState<Record<string, boolean>>({
    playlists: true,
    recent: true,
    watchlist: true,
    podcasts: true,
    games: true,
    catalogue: true,
  });

  useEffect(() => {
    dbGetById<{id: string; widgets: Record<string, boolean>}>('toolState', 'b7_ent_dashboard_prefs').then((pref) => {
      if (pref?.widgets) setWidgets(pref.widgets);
    });
    dbGetAll<Record<string, unknown>>('toolState').then((all) => {
      setPlaylists(all.filter((x) => x.kind === 'b7_audio_playlist' || x.kind === 'b7_video_playlist') as unknown as StoredPlaylistDoc[]);
      setRecentMedia(all.filter((x) => x.kind === 'b7_recent_media').slice(0, 5) as never);
      setWatchlist(all.filter((x) => x.kind === 'b7_watchlist') as never);
      setPodcasts(all.filter((x) => x.kind === 'b7_podcast_progress') as never);
      setMatches(all.filter((x) => x.kind === 'b7_game_match') as never);
      setCatalogueCount(all.filter((x) => x.kind === 'b7_media_cat').length);
      setRandomItems(all.filter((x) => x.kind === 'b7_random_ent') as never);
    });
  }, []);

  const toggleWidget = async (k: string) => {
    const next = {...widgets, [k]: !widgets[k]};
    setWidgets(next);
    await dbPut('toolState', {id: 'b7_ent_dashboard_prefs', widgets: next});
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <MediaNotice text="All widgets read strictly from your locally stored browser IndexedDB records — no external streaming APIs or network calls." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
          <div className="flex flex-wrap gap-3">
            {[['playlists', 'Playlists'], ['recent', 'Recent Media'], ['watchlist', 'Watchlist'], ['podcasts', 'Podcasts'], ['games', 'Game Scores'], ['catalogue', 'Catalogue']].map(([k, lbl]) => (
              <label key={k} className="flex items-center gap-1.5 font-medium"><input type="checkbox" checked={widgets[k] !== false} onChange={() => toggleWidget(k)} /> {lbl}</label>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { const p = pickRandomEntertainmentItem({items: randomItems, categoryFilter: 'All', excludeIds: []}); setQuickPick(p ? `${p.category}: ${p.label}` : 'Add options in #698'); }} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold">Random Pick (#698)</button>
            {quickPick && <span className="font-bold text-blue-600">{quickPick}</span>}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {widgets.playlists !== false && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between"><strong>Saved Playlists ({playlists.length})</strong>{onOpenTool && <button type="button" onClick={() => onOpenTool('b7-676-playlist-organiser')} className="text-blue-600">Open #676</button>}</div>
              {playlists.slice(0, 4).map((p) => <div key={p.id} className="text-slate-600 dark:text-slate-300">• {p.name} ({p.tracks.length} items)</div>)}
            </div>
          )}
          {widgets.recent !== false && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between"><strong>Recent Local Media ({recentMedia.length})</strong>{onOpenTool && <button type="button" onClick={() => onOpenTool('b7-677-local-audio-player')} className="text-blue-600">Player #677</button>}</div>
              {recentMedia.map((r) => <div key={r.id}>• [{r.mediaType}] {r.name}</div>)}
            </div>
          )}
          {widgets.watchlist !== false && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between"><strong>Watchlist ({watchlist.length})</strong>{onOpenTool && <button type="button" onClick={() => onOpenTool('b7-696-entertainment-watchlist')} className="text-blue-600">Open #696</button>}</div>
              {watchlist.slice(0, 4).map((w) => <div key={w.id}>• {w.title} ({w.status})</div>)}
            </div>
          )}
          {widgets.podcasts !== false && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between"><strong>Podcast Progress ({podcasts.length})</strong>{onOpenTool && <button type="button" onClick={() => onOpenTool('b7-695-podcast-progress-tracker')} className="text-blue-600">Open #695</button>}</div>
              {podcasts.slice(0, 4).map((p) => <div key={p.id}>• {p.episode} ({p.currentMin}/{p.totalMin}m)</div>)}
            </div>
          )}
          {widgets.games !== false && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between"><strong>Saved Game Matches ({matches.length})</strong>{onOpenTool && <button type="button" onClick={() => onOpenTool('b7-697-game-scoreboard')} className="text-blue-600">Open #697</button>}</div>
              {matches.slice(0, 4).map((m) => <div key={m.id}>• {m.gameName} — Winner: {m.winner}</div>)}
            </div>
          )}
          {widgets.catalogue !== false && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between"><strong>Personal Catalogue (#699)</strong>{onOpenTool && <button type="button" onClick={() => onOpenTool('b7-699-media-collection-catalogue')} className="text-blue-600">Manage</button>}</div>
              <div className="text-2xl font-mono font-bold text-blue-600">{catalogueCount} entries</div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch07MediaPartB(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b7-689': return <VideoFormatCheckerB7 {...props} />;
    case 'b7-690': return <GifFrameInspectorB7 {...props} />;
    case 'b7-691': return <GifFrameExtractorB7 {...props} />;
    case 'b7-692': return <GifOptimisationEstimatorB7 {...props} />;
    case 'b7-693': return <PlaybackSpeedComparatorB7 {...props} />;
    case 'b7-694': return <PodcastEpisodeOrganiserB7 {...props} />;
    case 'b7-695': return <PodcastProgressTrackerB7 {...props} />;
    case 'b7-696': return <EntertainmentWatchlistB7 {...props} />;
    case 'b7-697': return <GameScoreboardB7 {...props} />;
    case 'b7-698': return <RandomEntertainmentPickerB7 {...props} />;
    case 'b7-699': return <MediaCollectionCatalogueB7 {...props} />;
    case 'b7-700': return <EntertainmentDashboardB7 {...props} />;
    default: return null;
  }
}
