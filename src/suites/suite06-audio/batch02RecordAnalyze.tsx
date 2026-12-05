import React, {useEffect, useRef, useState} from 'react';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {sanitizeFilename, stripExtension} from '../../utils/fileValidation';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {detectSilenceSegments, parseAudioContainerMetadata, type SilenceSegment} from './audioEngines';
import {decodeAudioBuffer, extractChannels} from './batch02EditMix';

// #174 Audio Recorder & #175 Voice Recorder
export const AudioVoiceRecorderB2Tool: React.FC<ToolComponentProps & {voiceMemo?: boolean}> = ({
  tool,
  onBack,
  onSelectSuite,
  voiceMemo = false,
}) => {
  const [state, setState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [levelPct, setLevelPct] = useState(0);
  const [clipTitle, setClipTitle] = useState(voiceMemo ? 'voice-memo' : 'recording');
  const [clips, setClips] = useState<Array<{name: string; mime: string; url: string; blob: Blob}>>([]);
  const [err, setErr] = useState('');
  const recRef = useRef<{rec: MediaRecorder; stream: MediaStream; ctx: AudioContext; raf: number} | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const clipsRef = useRef(clips);
  clipsRef.current = clips;

  useEffect(() => () => {
    clipsRef.current.forEach((c) => URL.revokeObjectURL(c.url));
    if (timerRef.current) clearInterval(timerRef.current);
    if (recRef.current) {
      cancelAnimationFrame(recRef.current.raf);
      recRef.current.stream.getTracks().forEach((t) => t.stop());
      recRef.current.ctx.close();
    }
  }, []);

  const start = async () => {
    setErr('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErr('Microphone recording is unavailable in this browser context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        const mime = rec.mimeType || 'audio/webm';
        const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm';
        const blob = new Blob(chunksRef.current, {type: mime});
        const name = sanitizeFilename(`${clipTitle.trim() || 'clip'}-${clipsRef.current.length + 1}.${ext}`);
        setClips((p) => [{name, mime, url: URL.createObjectURL(blob), blob}, ...p]);
        stream.getTracks().forEach((t) => t.stop());
      };

      const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new Ctx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tickMeter = () => {
        if (!recRef.current) return;
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128) / 128);
        setLevelPct(Math.round(peak * 100));
        recRef.current.raf = requestAnimationFrame(tickMeter);
      };

      rec.start(200);
      recRef.current = {rec, stream, ctx, raf: requestAnimationFrame(tickMeter)};
      setElapsedSec(0);
      setState('recording');
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Microphone permission denied.');
    }
  };

  const pauseResume = () => {
    const r = recRef.current?.rec;
    if (!r) return;
    if (r.state === 'recording') {
      r.pause();
      if (timerRef.current) clearInterval(timerRef.current);
      setState('paused');
    } else if (r.state === 'paused') {
      r.resume();
      timerRef.current = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
      setState('recording');
    }
  };

  const stop = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (recRef.current) {
      cancelAnimationFrame(recRef.current.raf);
      if (recRef.current.rec.state !== 'inactive') recRef.current.rec.stop();
      recRef.current.ctx.close();
      recRef.current = null;
    }
    setLevelPct(0);
    setState('idle');
  };

  const mmss = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Microphone permission is requested only when you click Start Recording.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {voiceMemo && (
            <input type="text" value={clipTitle} onChange={(e) => setClipTitle(e.target.value)} placeholder="Clip name..." className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          )}
          {state === 'idle' ? (
            <button type="button" onClick={start} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold">Start Recording</button>
          ) : (
            <>
              <button type="button" onClick={pauseResume} className="px-3 py-2 rounded-lg bg-amber-600 text-white font-semibold">{state === 'paused' ? 'Resume' : 'Pause'}</button>
              <button type="button" onClick={stop} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Stop</button>
              <span className="font-mono font-bold text-sm">{mmss}</span>
            </>
          )}
        </div>
        {state !== 'idle' && (
          <div className="space-y-1">
            <div className="text-slate-500">Live Input Level ({levelPct}%)</div>
            <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-emerald-500 transition-all" style={{width: `${levelPct}%`}} /></div>
          </div>
        )}
        {err && <p className="text-rose-600">{err}</p>}
        <div className="space-y-2">
          {clips.map((c, idx) => (
            <div key={idx} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    aria-label={`Rename clip ${idx + 1}`}
                    value={c.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setClips((prev) => prev.map((item, i) => (i === idx ? {...item, name: nextName} : item)));
                    }}
                    onBlur={(e) => {
                      const clean = sanitizeFilename(e.target.value.trim() || `clip-${idx + 1}.webm`);
                      setClips((prev) => prev.map((item, i) => (i === idx ? {...item, name: clean} : item)));
                    }}
                    className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold text-xs"
                  />
                  <span className="text-slate-500">{c.mime} · {formatBytes(c.blob.size)}</span>
                </div>
                <button type="button" onClick={() => downloadBlob(c.blob, sanitizeFilename(c.name || `clip-${idx + 1}.webm`))} className="text-blue-600 font-sans font-semibold">Download</button>
              </div>
              <audio src={c.url} controls className="w-full" />
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #176 Audio Waveform Viewer
export const AudioWaveformViewerB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('');
  const [buf, setBuf] = useState<AudioBuffer | null>(null);
  const [zoom, setZoom] = useState(1);
  const [panPct, setPanPct] = useState(0);
  const [curTime, setCurTime] = useState(0);
  const [selRange, setSelRange] = useState<{start: number; end: number} | null>(null);
  const dragRef = useRef<{anchorTime: number; anchorX: number; moved: boolean} | null>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const timeFromClientX = (clientX: number, rect: DOMRect) => {
    if (!buf) return 0;
    const windowDur = buf.duration / zoom;
    const winStart = ((buf.duration - windowDur) * panPct) / 100;
    const t = winStart + ((clientX - rect.left) / Math.max(1, rect.width)) * windowDur;
    return Math.max(0, Math.min(buf.duration, t));
  };

  const onFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (url) URL.revokeObjectURL(url);
    setUrl(URL.createObjectURL(f));
    setBuf(await decodeAudioBuffer(f));
    setZoom(1); setPanPct(0); setCurTime(0); setSelRange(null);
  };

  useEffect(() => {
    if (!buf || !cvRef.current) return;
    const c = cvRef.current;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, c.width, c.height);

    const data = buf.getChannelData(0);
    const windowSamples = Math.max(100, Math.floor(data.length / zoom));
    const startSample = Math.floor(((data.length - windowSamples) * panPct) / 100);
    const step = Math.max(1, Math.floor(windowSamples / c.width));

    if (selRange) {
      const s0 = Math.min(selRange.start, selRange.end) * buf.sampleRate;
      const s1 = Math.max(selRange.start, selRange.end) * buf.sampleRate;
      const x0 = Math.max(0, ((s0 - startSample) / windowSamples) * c.width);
      const x1 = Math.min(c.width, ((s1 - startSample) / windowSamples) * c.width);
      if (x1 > x0) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
        ctx.fillRect(x0, 0, x1 - x0, c.height);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x0, 0, 1.5, c.height);
        ctx.fillRect(x1 - 1.5, 0, 1.5, c.height);
      }
    }

    ctx.fillStyle = '#38bdf8';
    for (let x = 0; x < c.width; x++) {
      const idx = startSample + x * step;
      let mn = 1, mx = -1;
      for (let i = 0; i < step && idx + i < data.length; i++) {
        const v = data[idx + i];
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
      const y = ((1 - mx) / 2) * c.height;
      const h = Math.max(1, ((mx - mn) / 2) * c.height);
      ctx.fillRect(x, y, 1, h);
    }

    const curSample = curTime * buf.sampleRate;
    if (curSample >= startSample && curSample <= startSample + windowSamples) {
      const cx = ((curSample - startSample) / windowSamples) * c.width;
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(cx, 0, 2, c.height);
    }
  }, [buf, zoom, panPct, curTime, selRange]);

  const selStart = selRange ? Math.min(selRange.start, selRange.end) : 0;
  const selEnd = selRange ? Math.max(selRange.start, selRange.end) : 0;
  const selDur = Math.max(0, selEnd - selStart);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="audio/*" label="Drop audio file to inspect waveform" onFiles={onFiles} />
        {url && buf && (
          <>
            <audio ref={audioRef} src={url} controls onTimeUpdate={(e) => setCurTime(e.currentTarget.currentTime)} className="w-full" />
            <div className="grid grid-cols-2 gap-3">
              <div><label>Zoom ({zoom}×)</label><input type="range" min={1} max={20} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full" /></div>
              <div><label>Pan Offset ({panPct}%)</label><input type="range" min={0} max={100} value={panPct} onChange={(e) => setPanPct(Number(e.target.value))} className="w-full" /></div>
            </div>
            <canvas
              ref={cvRef}
              width={720}
              height={160}
              onMouseDown={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const t = timeFromClientX(e.clientX, r);
                dragRef.current = {anchorTime: t, anchorX: e.clientX, moved: false};
              }}
              onMouseMove={(e) => {
                if (!dragRef.current) return;
                if (Math.abs(e.clientX - dragRef.current.anchorX) >= 4) {
                  dragRef.current.moved = true;
                  const t = timeFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
                  setSelRange({start: dragRef.current.anchorTime, end: t});
                }
              }}
              onMouseUp={(e) => {
                if (!dragRef.current) return;
                const {anchorTime, moved} = dragRef.current;
                dragRef.current = null;
                if (!moved && audioRef.current) {
                  audioRef.current.currentTime = anchorTime;
                  setCurTime(anchorTime);
                } else if (moved) {
                  const t = timeFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
                  const start = Math.min(anchorTime, t);
                  setSelRange({start, end: Math.max(anchorTime, t)});
                  if (audioRef.current) {
                    audioRef.current.currentTime = start;
                    setCurTime(start);
                  }
                }
              }}
              onMouseLeave={() => { dragRef.current = null; }}
              className="w-full h-40 rounded-lg border border-slate-200 dark:border-slate-800 cursor-crosshair select-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-slate-500">
              <span>Cursor: {curTime.toFixed(2)}s / {buf.duration.toFixed(2)}s · {buf.sampleRate} Hz · {buf.numberOfChannels} ch</span>
              {selRange && selDur > 0.01 ? (
                <span className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                  Selection: {selStart.toFixed(2)}s – {selEnd.toFixed(2)}s ({selDur.toFixed(2)}s)
                  <button type="button" onClick={() => setSelRange(null)} className="underline text-slate-500 font-sans">Clear</button>
                </span>
              ) : (
                <span className="font-sans text-[11px]">Click to seek · Drag to select time range</span>
              )}
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #177 Audio Spectrum Analyser
export const AudioSpectrumAnalyserB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('');
  const [peakHz, setPeakHz] = useState(0);
  const [micActive, setMicActive] = useState(false);
  const [err, setErr] = useState('');
  const cvRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const graphRef = useRef<{ctx: AudioContext; analyser: AnalyserNode; raf: number; stream?: MediaStream} | null>(null);
  const hookedElRef = useRef(false);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
    if (graphRef.current) {
      cancelAnimationFrame(graphRef.current.raf);
      graphRef.current.stream?.getTracks().forEach((t) => t.stop());
      graphRef.current.ctx.close();
    }
  }, [url]);

  const startLoop = (ctx: AudioContext, analyser: AnalyserNode, stream?: MediaStream) => {
    const bins = new Uint8Array(analyser.frequencyBinCount);
    const render = () => {
      if (!cvRef.current || !graphRef.current) return;
      analyser.getByteFrequencyData(bins);
      const c = cvRef.current;
      const g = c.getContext('2d')!;
      g.fillStyle = '#0f172a';
      g.fillRect(0, 0, c.width, c.height);
      let bestBin = 0, bestVal = -1;
      const bw = c.width / bins.length;
      g.fillStyle = '#10b981';
      for (let i = 0; i < bins.length; i++) {
        if (bins[i] > bestVal) { bestVal = bins[i]; bestBin = i; }
        const h = (bins[i] / 255) * c.height;
        g.fillRect(i * bw, c.height - h, Math.max(1, bw - 1), h);
      }
      setPeakHz(Math.round((bestBin * ctx.sampleRate) / analyser.fftSize));
      graphRef.current.raf = requestAnimationFrame(render);
    };
    graphRef.current = {ctx, analyser, raf: requestAnimationFrame(render), stream};
  };

  const hookAudioFile = () => {
    if (!audioRef.current || hookedElRef.current) return;
    const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    const ctx = new Ctx();
    const src = ctx.createMediaElementSource(audioRef.current);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser).connect(ctx.destination);
    hookedElRef.current = true;
    startLoop(ctx, analyser);
  };

  const toggleMic = async () => {
    setErr('');
    if (micActive && graphRef.current) {
      cancelAnimationFrame(graphRef.current.raf);
      graphRef.current.stream?.getTracks().forEach((t) => t.stop());
      graphRef.current.ctx.close();
      graphRef.current = null;
      setMicActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new Ctx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      setMicActive(true);
      startLoop(ctx, analyser, stream);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Microphone permission denied.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="audio/*" label="Drop audio file to analyse frequency spectrum" onFiles={(f) => f[0] && setUrl(URL.createObjectURL(f[0]))} />
        {url && <audio ref={audioRef} src={url} controls onPlay={hookAudioFile} className="w-full" />}
        <div className="flex items-center justify-between">
          <span className="font-mono">Dominant Frequency Peak: <strong>{peakHz} Hz</strong></span>
          <button type="button" onClick={toggleMic} className={`px-3 py-1.5 rounded-lg text-white font-semibold ${micActive ? 'bg-rose-600' : 'bg-emerald-600'}`}>
            {micActive ? 'Stop Live Mic FFT' : 'Use Optional Live Microphone'}
          </button>
        </div>
        {err && <p className="text-rose-600">{err}</p>}
        <canvas ref={cvRef} width={700} height={180} className="w-full h-44 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950" />
      </div>
    </ToolShell>
  );
};

// #179 Audio Metadata Viewer
export const AudioMetadataViewerB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<Array<{label: string; value: string}>>([]);
  const [tags, setTags] = useState<Array<{key: string; value: string}>>([]);

  const inspect = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const raw = new Uint8Array(await f.arrayBuffer());
    const meta = parseAudioContainerMetadata(raw, f.size);
    const outRows = [
      {label: 'File Name', value: f.name},
      {label: 'File Size', value: formatBytes(f.size)},
      {label: 'Container / Format', value: meta.container},
    ];
    try {
      const buf = await decodeAudioBuffer(f);
      const estKbps = meta.estimatedBitrateKbps ?? Math.round((f.size * 8) / Math.max(0.1, buf.duration) / 1000);
      outRows.push(
        {label: 'Duration', value: `${buf.duration.toFixed(2)} s`},
        {label: 'Sample Rate', value: `${meta.sampleRate ?? buf.sampleRate} Hz`},
        {label: 'Channels', value: String(meta.channels ?? buf.numberOfChannels)},
        {label: 'Estimated Bitrate', value: `${estKbps} kbps`}
      );
      if (meta.bitsPerSample) outRows.push({label: 'Bit Depth', value: `${meta.bitsPerSample}-bit`});
    } catch {
      outRows.push({label: 'Audio Decode', value: 'Container metadata parsed; codec decode unsupported by browser.'});
    }
    setRows(outRows);
    setTags(meta.tags);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="audio/*" label="Drop WAV, MP3, FLAC, OGG, or M4A audio file to inspect tags" onFiles={inspect} />
        {rows.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {rows.map((r) => (
              <div key={r.label} className="flex justify-between px-3 py-2 font-mono">
                <span className="text-slate-500">{r.label}</span>
                <span className="font-semibold">{r.value}</span>
              </div>
            ))}
          </div>
        )}
        {tags.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {tags.map((t, i) => (
              <div key={`${t.key}-${i}`} className="flex justify-between px-3 py-2 font-mono">
                <span className="text-slate-500">{t.key}</span>
                <span className="font-semibold">{t.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #180 Silence Detector
export const SilenceDetectorB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [threshDb, setThreshDb] = useState(-40);
  const [minSec, setMinSec] = useState(0.5);
  const [segments, setSegments] = useState<SilenceSegment[]>([]);
  const [status, setStatus] = useState('');

  const scan = async (f: File, db: number, sec: number) => {
    setStatus('Scanning audio signal...');
    try {
      const buf = await decodeAudioBuffer(f);
      const found = detectSilenceSegments(extractChannels(buf), buf.sampleRate, db, sec);
      setSegments(found);
      setStatus(`Found ${found.length} silent interval(s) below ${db} dBFS lasting >= ${sec}s.`);
    } catch {
      setStatus('Unable to decode audio track.');
    }
  };

  useEffect(() => {
    if (file) scan(file, threshDb, minSec);
  }, [file, threshDb, minSec]);

  const exportCsv = () => {
    const csv = ['start_sec,end_sec,duration_sec', ...segments.map((s) => `${s.startSec},${s.endSec},${s.durationSec}`)].join('\n');
    downloadText(csv, `${stripExtension(file?.name || 'audio')}-silence.csv`, 'text/csv');
  };

  const exportTxt = () => {
    const lines = [
      `Silence Detection Report`,
      `File: ${file?.name || 'audio'}`,
      `Threshold: ${threshDb} dBFS | Min Duration: ${minSec}s`,
      `Detected Intervals: ${segments.length}`,
      '----------------------------------------',
      ...segments.map((s, idx) => `${idx + 1}. ${s.startSec}s -> ${s.endSec}s (${s.durationSec}s)`),
    ];
    downloadText(lines.join('\n'), `${stripExtension(file?.name || 'audio')}-silence.txt`, 'text/plain');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="audio/*" label="Drop audio file to detect silent intervals" onFiles={(f) => f[0] && setFile(f[0])} />
        <div className="grid grid-cols-2 gap-3">
          <div><label>Silence Threshold ({threshDb} dBFS)</label><input type="range" min={-65} max={-15} value={threshDb} onChange={(e) => setThreshDb(Number(e.target.value))} className="w-full mt-2" /></div>
          <div><label>Minimum Duration (s)</label><input type="number" step="0.1" min={0.1} max={10} value={minSec} onChange={(e) => setMinSec(Math.max(0.1, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        {status && <p className="font-mono text-slate-500">{status}</p>}
        {segments.length > 0 && (
          <>
            <div className="max-h-60 overflow-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left font-mono">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                  <tr><th className="p-2">#</th><th className="p-2">Start (s)</th><th className="p-2">End (s)</th><th className="p-2">Duration</th></tr>
                </thead>
                <tbody>
                  {segments.map((s, idx) => (
                    <tr key={idx} className="border-b border-slate-100 dark:border-slate-800/50">
                      <td className="p-2">{idx + 1}</td><td className="p-2">{s.startSec}s</td><td className="p-2">{s.endSec}s</td><td className="p-2">{s.durationSec}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={exportCsv} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Export CSV</button>
              <button type="button" onClick={() => downloadText(JSON.stringify(segments, null, 2), `${stripExtension(file?.name || 'audio')}-silence.json`, 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export JSON</button>
              <button type="button" onClick={exportTxt} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export TXT</button>
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};
