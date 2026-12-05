import React, {useEffect, useRef, useState} from 'react';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {sanitizeFilename, stripExtension} from '../../utils/fileValidation';
import {downloadBlob, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {calcAspectGeometry, calcVideoPlaybackTiming} from './videoEngines';

export function getSupportedVideoContainers(): Array<{mime: string; ext: string; label: string}> {
  if (typeof MediaRecorder === 'undefined') return [];
  const list = [
    {mime: 'video/webm;codecs=vp9,opus', ext: 'webm', label: 'WebM (VP9 + Opus)'},
    {mime: 'video/webm;codecs=vp8,opus', ext: 'webm', label: 'WebM (VP8 + Opus)'},
    {mime: 'video/webm', ext: 'webm', label: 'WebM (Browser Default)'},
    {mime: 'video/mp4', ext: 'mp4', label: 'MP4 (Browser Supported)'},
  ];
  return list.filter((c) => {
    try { return MediaRecorder.isTypeSupported(c.mime); } catch { return false; }
  });
}

interface VideoPipelineConfig {
  url: string;
  mimeType: string;
  bitrateKbps: number;
  fps: number;
  startSec?: number;
  endSec?: number;
  speed?: number;
  outWidth?: number;
  outHeight?: number;
  rotateDeg?: number;
  flipH?: boolean;
  flipV?: boolean;
  muteAudio?: boolean;
  aspectMode?: 'crop' | 'fit' | 'stretch';
  padColor?: string;
  cssFilter?: string;
  watermark?: {
    kind: 'text' | 'image';
    text?: string;
    imgEl?: HTMLImageElement | null;
    position: 'center' | 'tl' | 'tr' | 'bl' | 'br';
    sizePct: number;
    opacity: number;
    color: string;
    startSec: number;
    endSec: number;
  };
  onProgress: (pct: number, label: string) => void;
  cancelRef: React.MutableRefObject<boolean>;
}

async function runCanvasVideoPipeline(cfg: VideoPipelineConfig): Promise<Blob> {
  const v = document.createElement('video');
  v.src = cfg.url;
  v.playsInline = true;
  v.muted = true;
  await new Promise<void>((res, rej) => {
    v.onloadedmetadata = () => res();
    v.onerror = () => rej(new Error('Browser could not decode this video file.'));
  });

  const dur = v.duration || 0;
  const tStart = Math.max(0, Math.min(dur, cfg.startSec ?? 0));
  const tEnd = cfg.endSec && cfg.endSec > tStart && cfg.endSec <= dur ? cfg.endSec : dur;
  v.currentTime = tStart;
  await new Promise<void>((res) => { v.onseeked = () => res(); });

  const rot = ((cfg.rotateDeg ?? 0) % 360 + 360) % 360;
  const swap = rot === 90 || rot === 270;
  const baseW = cfg.outWidth || v.videoWidth || 640;
  const baseH = cfg.outHeight || v.videoHeight || 360;
  const cv = document.createElement('canvas');
  cv.width = Math.max(16, swap ? baseH : baseW);
  cv.height = Math.max(16, swap ? baseW : baseH);
  const ctx = cv.getContext('2d')!;

  const stream = cv.captureStream(cfg.fps);
  if (!cfg.muteAudio && 'captureStream' in v) {
    try {
      const vs = (v as unknown as {captureStream: () => MediaStream}).captureStream();
      vs.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    } catch {
      // Browser audio track capture unavailable
    }
  }

  const supported = getSupportedVideoContainers();
  const safeMime = supported.find((s) => s.mime === cfg.mimeType)?.mime || supported[0]?.mime || 'video/webm';
  const rec = new MediaRecorder(stream, {mimeType: safeMime, videoBitsPerSecond: cfg.bitrateKbps * 1000});
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

  v.playbackRate = cfg.speed ?? 1;
  const donePromise = new Promise<Blob>((resolve, reject) => {
    rec.onstop = () => {
      v.pause();
      if (cfg.cancelRef.current) reject(new Error('Cancelled by user.'));
      else resolve(new Blob(chunks, {type: safeMime}));
    };
  });

  rec.start(250);
  await v.play();

  const span = Math.max(0.1, tEnd - tStart);
  const drawFrame = () => {
    if (cfg.cancelRef.current || v.paused || v.ended || (tEnd > 0 && v.currentTime >= tEnd)) {
      if (!v.paused) v.pause();
      if (rec.state === 'recording') rec.stop();
      return;
    }
    const pct = Math.min(99, Math.round(((v.currentTime - tStart) / span) * 100));
    cfg.onProgress(pct, `Rendering frame at ${v.currentTime.toFixed(1)}s / ${tEnd.toFixed(1)}s (${pct}%)...`);

    ctx.save();
    ctx.fillStyle = cfg.padColor || '#000000';
    ctx.fillRect(0, 0, cv.width, cv.height);
    if (cfg.cssFilter) ctx.filter = cfg.cssFilter;
    ctx.translate(cv.width / 2, cv.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(cfg.flipH ? -1 : 1, cfg.flipV ? -1 : 1);

    const geom = calcAspectGeometry(v.videoWidth, v.videoHeight, baseW, baseH, cfg.aspectMode || 'fit');
    ctx.drawImage(v, geom.sx, geom.sy, geom.sw, geom.sh, geom.dx - baseW / 2, geom.dy - baseH / 2, geom.dw, geom.dh);
    ctx.restore();

    const wm = cfg.watermark;
    if (wm && v.currentTime >= wm.startSec && v.currentTime <= wm.endSec) {
      const pad = Math.round(Math.min(cv.width, cv.height) * 0.05);
      const wx = wm.position === 'center' ? cv.width / 2 : wm.position.endsWith('l') ? pad + cv.width * 0.14 : cv.width - pad - cv.width * 0.14;
      const wy = wm.position === 'center' ? cv.height / 2 : wm.position.startsWith('t') ? pad + cv.height * 0.08 : cv.height - pad - cv.height * 0.08;
      ctx.save();
      ctx.globalAlpha = wm.opacity / 100;
      if (wm.kind === 'image' && wm.imgEl) {
        const w = (wm.sizePct / 100) * cv.width * 2;
        const h = (wm.imgEl.naturalHeight / Math.max(1, wm.imgEl.naturalWidth)) * w;
        ctx.drawImage(wm.imgEl, wx - w / 2, wy - h / 2, w, h);
      } else if (wm.text?.trim()) {
        const px = Math.max(14, Math.round((wm.sizePct / 100) * cv.width));
        ctx.font = `bold ${px}px sans-serif`;
        ctx.fillStyle = wm.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(wm.text, wx, wy);
      }
      ctx.restore();
    }

    requestAnimationFrame(drawFrame);
  };
  drawFrame();
  v.onended = () => { if (rec.state === 'recording') rec.stop(); };
  return donePromise;
}

// #181 Video Format Converter & #182 Video Compressor
export const VideoConvertCompressB2Tool: React.FC<ToolComponentProps & {mode: 'convert' | 'compress'}> = ({
  tool,
  onBack,
  onSelectSuite,
  mode,
}) => {
  const formats = getSupportedVideoContainers();
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [meta, setMeta] = useState<{w: number; h: number; dur: number} | null>(null);
  const [mime, setMime] = useState(formats[0]?.mime || 'video/webm');
  const [heightCap, setHeightCap] = useState(mode === 'compress' ? 720 : 0);
  const [bitrateKbps, setBitrateKbps] = useState(mode === 'compress' ? 900 : 1800);
  const [fps, setFps] = useState(30);
  const [mute, setMute] = useState(false);
  const [pct, setPct] = useState(0);
  const [status, setStatus] = useState('');
  const [warning, setWarning] = useState('');
  const [running, setRunning] = useState(false);
  const cancelRef = useRef(false);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const onFiles = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (url) URL.revokeObjectURL(url);
    const u = URL.createObjectURL(f);
    setFile(f); setUrl(u); setWarning('');
    const v = document.createElement('video');
    v.src = u;
    v.onloadedmetadata = () => {
      setMeta({w: v.videoWidth, h: v.videoHeight, dur: v.duration});
      setStatus(`Loaded ${f.name} (${v.videoWidth}×${v.videoHeight}, ${v.duration.toFixed(1)}s, ${formatBytes(f.size)})`);
    };
  };

  const run = async () => {
    if (!url || !file || !meta || running) return;
    cancelRef.current = false;
    setRunning(true); setPct(0); setWarning('');
    try {
      let outW = meta.w, outH = meta.h;
      if (heightCap > 0 && meta.h > heightCap) {
        outH = heightCap;
        outW = Math.max(16, Math.round((meta.w / meta.h) * heightCap));
      }
      const blob = await runCanvasVideoPipeline({
        url, mimeType: mime, bitrateKbps, fps, outWidth: outW, outHeight: outH, muteAudio: mute,
        onProgress: (p, l) => { setPct(p); setStatus(l); },
        cancelRef,
      });
      const picked = formats.find((f) => f.mime === mime);
      const ext = picked?.ext || 'webm';
      if (mode === 'compress' && blob.size >= file.size) {
        setWarning(`Notice: Exported ${ext.toUpperCase()} (${formatBytes(blob.size)}) is not smaller than input (${formatBytes(file.size)}). Lower bitrate or resolution cap to shrink further.`);
      }
      downloadBlob(blob, sanitizeFilename(`${mode}-${stripExtension(file.name)}.${ext}`));
      setPct(100);
      setStatus(`Completed: ${formatBytes(file.size)} -> ${formatBytes(blob.size)}`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Video encode failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Transcodes playable videos in real time via Canvas + MediaRecorder into browser-supported WebM/MP4 containers.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="video/*" label="Drop video file" onFiles={onFiles} />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label>Container / Codec</label>
            <select value={mime} onChange={(e) => setMime(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {formats.map((f) => <option key={f.mime} value={f.mime}>{f.label}</option>)}
            </select>
          </div>
          <div>
            <label>Resolution Cap</label>
            <select value={heightCap} onChange={(e) => setHeightCap(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value={0}>Keep Original</option><option value={1080}>1080p</option><option value={720}>720p</option><option value={480}>480p</option><option value={360}>360p</option>
            </select>
          </div>
          <div><label>Bitrate ({bitrateKbps} kbps)</label><input type="range" min={250} max={4000} step={100} value={bitrateKbps} onChange={(e) => setBitrateKbps(Number(e.target.value))} className="w-full mt-3" /></div>
          <div><label>Frame Rate ({fps} fps)</label><select value={fps} onChange={(e) => setFps(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value={30}>30 fps</option><option value={24}>24 fps</option><option value={15}>15 fps</option></select></div>
        </div>
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={mute} onChange={(e) => setMute(e.target.checked)} /> Strip Audio Track</label>
        <div className="flex gap-2">
          <button type="button" disabled={!meta || running} onClick={run} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">{mode === 'compress' ? 'Compress & Export' : 'Convert & Export'}</button>
          {running && <button type="button" onClick={() => { cancelRef.current = true; }} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold">Cancel</button>}
        </div>
        {running && <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-blue-600 transition-all" style={{width: `${pct}%`}} /></div>}
        {warning && <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">{warning}</div>}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #183 Video Trimmer & #184 Video Merger
export const VideoTrimMergeB2Tool: React.FC<ToolComponentProps & {mode: 'trim' | 'merge'}> = ({
  tool,
  onBack,
  onSelectSuite,
  mode,
}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [url, setUrl] = useState('');
  const [dur, setDur] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [targetRes, setTargetRes] = useState<'first' | '720p' | '480p'>('720p');
  const [pct, setPct] = useState(0);
  const [status, setStatus] = useState('');
  const [running, setRunning] = useState(false);
  const vidRef = useRef<HTMLVideoElement>(null);
  const cancelRef = useRef(false);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const exportTrim = async () => {
    if (!url || !files[0] || running) return;
    cancelRef.current = false; setRunning(true); setPct(0);
    try {
      const blob = await runCanvasVideoPipeline({
        url, mimeType: 'video/webm', bitrateKbps: 1600, fps: 30, startSec, endSec,
        onProgress: (p, l) => { setPct(p); setStatus(l); },
        cancelRef,
      });
      downloadBlob(blob, sanitizeFilename(`trimmed-${stripExtension(files[0].name)}.webm`));
      setPct(100); setStatus(`Exported trimmed clip (${formatBytes(blob.size)}).`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Trim failed.');
    } finally { setRunning(false); }
  };

  const exportMerged = async () => {
    if (files.length < 2 || running) return;
    cancelRef.current = false; setRunning(true); setPct(0);
    const urls = files.map((f) => URL.createObjectURL(f));
    try {
      const firstV = document.createElement('video');
      firstV.src = urls[0];
      await new Promise<void>((r) => { firstV.onloadedmetadata = () => r(); });
      const outW = targetRes === '720p' ? 1280 : targetRes === '480p' ? 854 : (firstV.videoWidth || 854);
      const outH = targetRes === '720p' ? 720 : targetRes === '480p' ? 480 : (firstV.videoHeight || 480);

      const cv = document.createElement('canvas');
      cv.width = outW; cv.height = outH;
      const ctx = cv.getContext('2d')!;
      const stream = cv.captureStream(30);
      const rec = new MediaRecorder(stream, {mimeType: 'video/webm', videoBitsPerSecond: 1800000});
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      const finished = new Promise<Blob>((res) => { rec.onstop = () => res(new Blob(chunks, {type: 'video/webm'})); });
      rec.start(250);

      for (let i = 0; i < urls.length; i++) {
        if (cancelRef.current) break;
        const v = document.createElement('video');
        v.src = urls[i]; v.muted = true; v.playsInline = true;
        await new Promise<void>((r) => { v.onloadedmetadata = () => r(); });
        setStatus(`Merging clip ${i + 1} / ${urls.length}: ${files[i].name}...`);
        setPct(Math.round((i / urls.length) * 100));
        await v.play();
        await new Promise<void>((doneClip) => {
          const tick = () => {
            if (cancelRef.current || v.paused || v.ended) { v.pause(); doneClip(); return; }
            ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, outW, outH);
            const g = calcAspectGeometry(v.videoWidth, v.videoHeight, outW, outH, 'fit');
            ctx.drawImage(v, g.sx, g.sy, g.sw, g.sh, g.dx, g.dy, g.dw, g.dh);
            requestAnimationFrame(tick);
          };
          v.onended = () => doneClip();
          tick();
        });
      }
      if (rec.state === 'recording') rec.stop();
      const blob = await finished;
      if (!cancelRef.current) {
        downloadBlob(blob, 'merged-videos.webm');
        setPct(100); setStatus(`Merged ${files.length} clips (${formatBytes(blob.size)}).`);
      } else {
        setStatus('Merge cancelled.');
      }
    } finally {
      urls.forEach((u) => URL.revokeObjectURL(u));
      setRunning(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        {mode === 'trim' ? (
          <>
            <FileDropZone accept="video/*" label="Drop video to trim" onFiles={(f) => { if (f[0]) { if (url) URL.revokeObjectURL(url); setFiles([f[0]]); setUrl(URL.createObjectURL(f[0])); } }} />
            {url && <video ref={vidRef} src={url} controls onLoadedMetadata={() => { const d = vidRef.current?.duration || 0; setDur(d); setStartSec(0); setEndSec(Number(d.toFixed(2))); }} className="w-full max-h-64 rounded bg-black" />}
            {dur > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                <div><label>Start (s)</label><input type="number" step="0.1" min={0} max={dur} value={startSec} onChange={(e) => setStartSec(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
                <div><label>End (s)</label><input type="number" step="0.1" min={0} max={dur} value={endSec} onChange={(e) => setEndSec(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
                <button type="button" onClick={() => vidRef.current && setStartSec(Number(vidRef.current.currentTime.toFixed(2)))} className="h-9 rounded bg-slate-100 dark:bg-slate-800">Use Current as Start</button>
                <button type="button" onClick={() => vidRef.current && setEndSec(Number(vidRef.current.currentTime.toFixed(2)))} className="h-9 rounded bg-slate-100 dark:bg-slate-800">Use Current as End</button>
              </div>
            )}
            <div className="flex gap-2">
              <button type="button" disabled={!url || running} onClick={exportTrim} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Trim & Export WebM</button>
              {running && <button type="button" onClick={() => { cancelRef.current = true; }} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold">Cancel</button>}
            </div>
          </>
        ) : (
          <>
            <FileDropZone accept="video/*" multiple label="Drop 2 or more videos to merge sequentially" onFiles={(f) => setFiles((p) => [...p, ...f])} />
            {files.length > 0 && (
              <div className="space-y-1">
                {files.map((f, i) => (
                  <div key={`${f.name}-${i}`} className="flex items-center justify-between px-3 py-1.5 rounded border border-slate-200 dark:border-slate-800">
                    <span>{i + 1}. {f.name} ({formatBytes(f.size)})</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={i === 0}
                        onClick={() => setFiles((p) => { const n = [...p]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })}
                        className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-40"
                        title="Move clip up"
                      >↑</button>
                      <button
                        type="button"
                        disabled={i === files.length - 1}
                        onClick={() => setFiles((p) => { const n = [...p]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; return n; })}
                        className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-40"
                        title="Move clip down"
                      >↓</button>
                      <button type="button" onClick={() => setFiles((p) => p.filter((_, idx) => idx !== i))} className="text-rose-600 font-bold px-1" title="Remove clip">×</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="max-w-xs"><label>Normalize Resolution</label><select value={targetRes} onChange={(e) => setTargetRes(e.target.value as typeof targetRes)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="720p">1280 × 720 (HD Fit)</option><option value="480p">854 × 480 (SD Fit)</option><option value="first">Match First Clip Size</option></select></div>
            <div className="flex gap-2">
              <button type="button" disabled={files.length < 2 || running} onClick={exportMerged} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Merge {files.length} Clips → WebM</button>
              {running && <button type="button" onClick={() => { cancelRef.current = true; }} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold">Cancel</button>}
            </div>
          </>
        )}
        {running && <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-blue-600 transition-all" style={{width: `${pct}%`}} /></div>}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #185–#189, #196–#198 Video Visual Adjustments (Resize, Rotate, Flip, Speed, Mute, Aspect, Tone, Watermark)
export const VideoTransformEffectsB2Tool: React.FC<
  ToolComponentProps & {mode: 'resize' | 'rotate' | 'flip' | 'speed' | 'mute' | 'aspect' | 'tone' | 'watermark'}
> = ({tool, onBack, onSelectSuite, mode}) => {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [meta, setMeta] = useState<{w: number; h: number; dur: number} | null>(null);
  const [outW, setOutW] = useState(1280);
  const [outH, setOutH] = useState(720);
  const [lockAspect, setLockAspect] = useState(true);
  const [rot, setRot] = useState(90);
  const [flipH, setFlipH] = useState(true);
  const [flipV, setFlipV] = useState(false);
  const [speed, setSpeed] = useState(1.5);
  const [muteSpeedAudio, setMuteSpeedAudio] = useState(false);
  const [aspectPreset, setAspectPreset] = useState<'16:9' | '9:16' | '1:1' | '4:3' | '3:2' | 'custom'>('9:16');
  const [customAspectW, setCustomAspectW] = useState(21);
  const [customAspectH, setCustomAspectH] = useState(9);
  const [aspectFitMode, setAspectFitMode] = useState<'crop' | 'fit' | 'stretch'>('fit');
  const [padColor, setPadColor] = useState('#000000');
  const [brightness, setBrightness] = useState(105);
  const [contrast, setContrast] = useState(110);
  const [saturation, setSaturation] = useState(105);
  const [wmKind, setWmKind] = useState<'text' | 'image'>('text');
  const [wmText, setWmText] = useState('EVERYTHING');
  const [wmImgEl, setWmImgEl] = useState<HTMLImageElement | null>(null);
  const [wmPos, setWmPos] = useState<'center' | 'tl' | 'tr' | 'bl' | 'br'>('br');
  const [wmOpacity, setWmOpacity] = useState(75);
  const [wmSize, setWmSize] = useState(6);
  const [wmColor, setWmColor] = useState('#ffffff');
  const [wmStart, setWmStart] = useState(0);
  const [wmEnd, setWmEnd] = useState(60);
  const [pct, setPct] = useState(0);
  const [status, setStatus] = useState('');
  const [running, setRunning] = useState(false);
  const cancelRef = useRef(false);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const onFiles = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (url) URL.revokeObjectURL(url);
    const u = URL.createObjectURL(f);
    setFile(f); setUrl(u);
    const v = document.createElement('video');
    v.src = u;
    v.onloadedmetadata = () => {
      setMeta({w: v.videoWidth, h: v.videoHeight, dur: v.duration});
      setOutW(v.videoWidth || 1280); setOutH(v.videoHeight || 720);
      setWmEnd(Number(v.duration.toFixed(1)));
      setStatus(`Loaded ${f.name} (${v.videoWidth}×${v.videoHeight}, ${v.duration.toFixed(1)}s)`);
    };
  };

  const getCustomAspectDims = (rw: number, rh: number): [number, number] => {
    const safeW = Math.max(1, rw);
    const safeH = Math.max(1, rh);
    if (safeW >= safeH) {
      return [Math.max(16, Math.round((safeW / safeH) * 720)), 720];
    }
    return [720, Math.max(16, Math.round((safeH / safeW) * 720))];
  };

  const applyAspectDims = (p: typeof aspectPreset) => {
    setAspectPreset(p);
    if (p === 'custom') {
      const [cw, ch] = getCustomAspectDims(customAspectW, customAspectH);
      setOutW(cw); setOutH(ch);
      return;
    }
    const map: Record<Exclude<typeof aspectPreset, 'custom'>, [number, number]> = {
      '16:9': [1280, 720],
      '9:16': [720, 1280],
      '1:1': [720, 720],
      '4:3': [960, 720],
      '3:2': [1080, 720],
    };
    setOutW(map[p][0]); setOutH(map[p][1]);
  };

  const renderExport = async () => {
    if (!url || !file || !meta || running) return;
    cancelRef.current = false; setRunning(true); setPct(0);
    try {
      const targetDims = mode === 'aspect'
        ? (() => {
            if (aspectPreset === 'custom') return getCustomAspectDims(customAspectW, customAspectH);
            const map: Record<Exclude<typeof aspectPreset, 'custom'>, [number, number]> = {
              '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [720, 720], '4:3': [960, 720], '3:2': [1080, 720],
            };
            return map[aspectPreset];
          })()
        : [outW, outH];

      const blob = await runCanvasVideoPipeline({
        url,
        mimeType: 'video/webm',
        bitrateKbps: 1600,
        fps: 30,
        outWidth: mode === 'resize' || mode === 'aspect' ? targetDims[0] : meta.w,
        outHeight: mode === 'resize' || mode === 'aspect' ? targetDims[1] : meta.h,
        rotateDeg: mode === 'rotate' ? rot : 0,
        flipH: mode === 'flip' ? flipH : false,
        flipV: mode === 'flip' ? flipV : false,
        speed: mode === 'speed' ? speed : 1,
        muteAudio: mode === 'mute' || (mode === 'speed' && muteSpeedAudio),
        aspectMode: mode === 'aspect' ? aspectFitMode : 'fit',
        padColor: mode === 'aspect' ? padColor : '#000000',
        cssFilter: mode === 'tone' ? `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)` : undefined,
        watermark: mode === 'watermark'
          ? {kind: wmKind, text: wmText, imgEl: wmImgEl, position: wmPos, sizePct: wmSize, opacity: wmOpacity, color: wmColor, startSec: wmStart, endSec: wmEnd}
          : undefined,
        onProgress: (p, l) => { setPct(p); setStatus(l); },
        cancelRef,
      });
      downloadBlob(blob, sanitizeFilename(`${mode}-${stripExtension(file.name)}.webm`));
      setPct(100);
      setStatus(`Exported ${formatBytes(blob.size)}.`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Export failed.');
    } finally { setRunning(false); }
  };

  const timingPreview = meta && mode === 'speed' ? calcVideoPlaybackTiming(meta.dur, 30, speed) : null;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation={
        mode === 'speed'
          ? 'Browser playback-capture speed changes accelerate/decelerate both video and captured audio together (changing audio pitch), unless Mute Audio is enabled.'
          : undefined
      }
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="video/*" label="Drop video file" onFiles={onFiles} />
        {url && (
          <video
            src={url}
            controls
            muted={mode === 'mute'}
            className="w-full max-h-60 rounded bg-black"
            style={{
              transform: mode === 'flip' ? `scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})` : mode === 'rotate' ? `rotate(${rot}deg)` : undefined,
              filter: mode === 'tone' ? `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)` : undefined,
            }}
          />
        )}

        {mode === 'resize' && meta && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[[426, 240, '240p'], [640, 360, '360p'], [854, 480, '480p'], [1280, 720, '720p'], [1920, 1080, '1080p']].map(([w, h, lbl]) => (
                <button key={String(lbl)} type="button" onClick={() => { setOutW(Number(w)); setOutH(Number(h)); }} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800">{lbl}</button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-3 items-center">
              <div><label>Width</label><input type="number" min={16} value={outW} onChange={(e) => { const nw = Math.max(16, Number(e.target.value)); setOutW(nw); if (lockAspect) setOutH(Math.max(16, Math.round((nw * meta.h) / meta.w))); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div><label>Height</label><input type="number" min={16} value={outH} onChange={(e) => { const nh = Math.max(16, Number(e.target.value)); setOutH(nh); if (lockAspect) setOutW(Math.max(16, Math.round((nh * meta.w) / meta.h))); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <label className="inline-flex items-center gap-2 pt-4"><input type="checkbox" checked={lockAspect} onChange={(e) => setLockAspect(e.target.checked)} /> Lock Aspect</label>
            </div>
          </div>
        )}

        {mode === 'rotate' && (
          <div className="flex gap-2">
            {[90, 180, 270].map((d) => (
              <button key={d} type="button" onClick={() => setRot(d)} className={`px-3 py-1.5 rounded ${rot === d ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>{d}°</button>
            ))}
          </div>
        )}

        {mode === 'flip' && (
          <div className="flex gap-4">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={flipH} onChange={(e) => setFlipH(e.target.checked)} /> Mirror Horizontal</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={flipV} onChange={(e) => setFlipV(e.target.checked)} /> Flip Vertical</label>
          </div>
        )}

        {mode === 'speed' && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2 items-center">
              {[0.5, 0.75, 1.25, 1.5, 2, 3].map((s) => (
                <button key={s} type="button" onClick={() => setSpeed(s)} className={`px-3 py-1.5 rounded ${speed === s ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>{s}×</button>
              ))}
              <label className="inline-flex items-center gap-2 ml-3"><input type="checkbox" checked={muteSpeedAudio} onChange={(e) => setMuteSpeedAudio(e.target.checked)} /> Mute Audio</label>
            </div>
            {timingPreview && <div className="font-mono text-slate-500">New Duration: {timingPreview.resultingDurationSec}s (Original {timingPreview.originalDurationSec}s)</div>}
          </div>
        )}

        {mode === 'aspect' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div><label>Target Aspect</label><select value={aspectPreset} onChange={(e) => applyAspectDims(e.target.value as typeof aspectPreset)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="16:9">16:9 Landscape</option><option value="9:16">9:16 Vertical (Reels/Shorts)</option><option value="1:1">1:1 Square</option><option value="4:3">4:3 Classic</option><option value="3:2">3:2 Photo</option><option value="custom">Custom Ratio</option></select></div>
              <div><label>Fit Behavior</label><select value={aspectFitMode} onChange={(e) => setAspectFitMode(e.target.value as typeof aspectFitMode)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="fit">Fit with Letterbox/Matte</option><option value="crop">Center Crop (Fill)</option><option value="stretch">Stretch to Frame</option></select></div>
              <div><label>Matte Pad Colour</label><input type="color" value={padColor} onChange={(e) => setPadColor(e.target.value)} className="w-full h-9 mt-1" /></div>
            </div>
            {aspectPreset === 'custom' && (
              <div className="grid grid-cols-3 gap-3 items-end">
                <div><label>Custom Ratio Width</label><input type="number" min={1} max={100} value={customAspectW} onChange={(e) => setCustomAspectW(Math.max(1, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
                <div><label>Custom Ratio Height</label><input type="number" min={1} max={100} value={customAspectH} onChange={(e) => setCustomAspectH(Math.max(1, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
                <div className="font-mono text-slate-500 pb-2">Output: {getCustomAspectDims(customAspectW, customAspectH)[0]}×{getCustomAspectDims(customAspectW, customAspectH)[1]} px</div>
              </div>
            )}
          </div>
        )}

        {mode === 'tone' && (
          <div className="grid grid-cols-3 gap-3">
            <div><label>Brightness ({brightness}%)</label><input type="range" min={30} max={200} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full mt-2" /></div>
            <div><label>Contrast ({contrast}%)</label><input type="range" min={30} max={200} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full mt-2" /></div>
            <div><label>Saturation ({saturation}%)</label><input type="range" min={0} max={220} value={saturation} onChange={(e) => setSaturation(Number(e.target.value))} className="w-full mt-2" /></div>
          </div>
        )}

        {mode === 'watermark' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div><label>Type</label><select value={wmKind} onChange={(e) => setWmKind(e.target.value as 'text' | 'image')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="text">Text</option><option value="image">Image Logo</option></select></div>
            {wmKind === 'text' ? (
              <div><label>Text</label><input type="text" value={wmText} onChange={(e) => setWmText(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            ) : (
              <div><label>Logo PNG</label><input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const img = new Image(); img.src = URL.createObjectURL(f); img.onload = () => setWmImgEl(img); }} className="mt-1" /></div>
            )}
            <div><label>Position</label><select value={wmPos} onChange={(e) => setWmPos(e.target.value as typeof wmPos)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="br">Bottom Right</option><option value="bl">Bottom Left</option><option value="tr">Top Right</option><option value="tl">Top Left</option><option value="center">Center</option></select></div>
            <div><label>Colour</label><input type="color" value={wmColor} onChange={(e) => setWmColor(e.target.value)} className="w-full h-9 mt-1" /></div>
            <div><label>Size ({wmSize}%)</label><input type="range" min={2} max={18} value={wmSize} onChange={(e) => setWmSize(Number(e.target.value))} className="w-full mt-2" /></div>
            <div><label>Opacity ({wmOpacity}%)</label><input type="range" min={10} max={100} value={wmOpacity} onChange={(e) => setWmOpacity(Number(e.target.value))} className="w-full mt-2" /></div>
            <div><label>Show From (s)</label><input type="number" step="0.5" min={0} value={wmStart} onChange={(e) => setWmStart(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div><label>Show Until (s)</label><input type="number" step="0.5" min={0} value={wmEnd} onChange={(e) => setWmEnd(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          </div>
        )}

        <div className="flex gap-2">
          <button type="button" disabled={!meta || running} onClick={renderExport} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Process & Export WebM</button>
          {running && <button type="button" onClick={() => { cancelRef.current = true; }} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold">Cancel</button>}
        </div>
        {running && <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-blue-600 transition-all" style={{width: `${pct}%`}} /></div>}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};
