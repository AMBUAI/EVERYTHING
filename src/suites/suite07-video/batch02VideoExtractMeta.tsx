import React, {useEffect, useRef, useState} from 'react';
import JSZip from 'jszip';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {sanitizeFilename, stripExtension} from '../../utils/fileValidation';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {encodePcmWav} from '../suite06-audio/audioEngines';
import {getSupportedVideoContainers} from './batch02VideoEdit';
import {
  calcVideoPlaybackTiming,
  parseGifFrames,
  parseSrtSubtitles,
  parseVideoContainerSignature,
} from './videoEngines';

// #190 Video Audio Extractor
export const VideoAudioExtractorB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const extract = async () => {
    if (!file) return;
    setStatus('Decoding audio stream via Web Audio API...');
    try {
      const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new Ctx();
      const buf = await ctx.decodeAudioData(await file.arrayBuffer());
      await ctx.close();
      const chs = Array.from({length: buf.numberOfChannels}, (_, i) => new Float32Array(buf.getChannelData(i)));
      const wavBytes = encodePcmWav(chs, buf.sampleRate, 16);
      const blob = new Blob([wavBytes as BlobPart], {type: 'audio/wav'});
      setPreviewUrl(URL.createObjectURL(blob));
      downloadBlob(blob, sanitizeFilename(`${stripExtension(file.name)}-audio.wav`));
      setStatus(`Extracted ${buf.duration.toFixed(2)}s WAV (${buf.sampleRate} Hz, ${buf.numberOfChannels} ch, ${formatBytes(blob.size)}).`);
    } catch {
      setStatus('This video contains no audio track or uses a container/audio codec that the browser Web Audio API cannot decode directly.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="video/*" label="Drop video to extract its audio track into 16-bit WAV" onFiles={(f) => { if (f[0]) { setFile(f[0]); setStatus(`Selected ${f[0].name} (${formatBytes(f[0].size)})`); } }} />
        <button type="button" disabled={!file} onClick={extract} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Extract Audio → WAV</button>
        {previewUrl && <audio src={previewUrl} controls className="w-full" />}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #191 Video Thumbnail Generator & #194 Video Frame Extractor
export const VideoThumbFramesB2Tool: React.FC<ToolComponentProps & {mode: 'thumbnail' | 'frames'}> = ({
  tool,
  onBack,
  onSelectSuite,
  mode,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [dur, setDur] = useState(0);
  const [timeSec, setTimeSec] = useState(0);
  const [intervalSec, setIntervalSec] = useState(2);
  const [imgFmt, setImgFmt] = useState<'image/png' | 'image/jpeg'>('image/png');
  const [thumbs, setThumbs] = useState<Array<{t: number; url: string}>>([]);
  const [status, setStatus] = useState('');
  const vidRef = useRef<HTMLVideoElement>(null);
  const thumbsRef = useRef(thumbs);
  thumbsRef.current = thumbs;

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => () => { thumbsRef.current.forEach((th) => URL.revokeObjectURL(th.url)); }, []);

  const captureCurrent = async () => {
    const v = vidRef.current;
    if (!v || !file) return;
    const cv = document.createElement('canvas');
    cv.width = v.videoWidth; cv.height = v.videoHeight;
    cv.getContext('2d')!.drawImage(v, 0, 0);
    const ext = imgFmt === 'image/png' ? 'png' : 'jpg';
    cv.toBlob((b) => b && downloadBlob(b, sanitizeFilename(`${stripExtension(file.name)}-t${v.currentTime.toFixed(1)}s.${ext}`)), imgFmt, 0.92);
    setStatus(`Captured ${v.videoWidth}×${v.videoHeight} ${ext.toUpperCase()} at ${v.currentTime.toFixed(2)}s.`);
  };

  const extractIntervalZip = async () => {
    if (!url || !file || dur <= 0) return;
    setStatus('Sampling frames at regular intervals...');
    const v = document.createElement('video');
    v.src = url; v.muted = true;
    await new Promise<void>((r) => { v.onloadedmetadata = () => r(); });
    const cv = document.createElement('canvas');
    cv.width = v.videoWidth; cv.height = v.videoHeight;
    const ctx = cv.getContext('2d')!;
    const zip = new JSZip();
    const step = Math.max(0.25, intervalSec);
    const ext = imgFmt === 'image/png' ? 'png' : 'jpg';
    const previews: Array<{t: number; url: string}> = [];
    let count = 0;

    for (let t = 0; t <= dur && count < 60; t += step) {
      v.currentTime = Math.min(dur, t);
      await new Promise<void>((r) => { v.onseeked = () => r(); });
      ctx.drawImage(v, 0, 0);
      const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, imgFmt, 0.9));
      if (blob) {
        count++;
        zip.file(`frame-${String(count).padStart(3, '0')}-${t.toFixed(1)}s.${ext}`, blob);
        if (previews.length < 12) previews.push({t, url: URL.createObjectURL(blob)});
      }
    }
    thumbsRef.current.forEach((th) => URL.revokeObjectURL(th.url));
    setThumbs(previews);
    downloadBlob(await zip.generateAsync({type: 'blob'}), sanitizeFilename(`${stripExtension(file.name)}-frames.zip`));
    setStatus(`Extracted ${count} frame(s) into ZIP archive.`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="video/*" label="Drop video to scrub or extract still frames" onFiles={(f) => { if (f[0]) { if (url) URL.revokeObjectURL(url); thumbsRef.current.forEach((th) => URL.revokeObjectURL(th.url)); setThumbs([]); setFile(f[0]); setUrl(URL.createObjectURL(f[0])); } }} />
        {url && (
          <video
            ref={vidRef}
            src={url}
            controls
            onLoadedMetadata={() => setDur(vidRef.current?.duration || 0)}
            onTimeUpdate={() => setTimeSec(vidRef.current?.currentTime || 0)}
            className="w-full max-h-64 rounded bg-black"
          />
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div><label>Output Image Format</label><select value={imgFmt} onChange={(e) => setImgFmt(e.target.value as typeof imgFmt)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="image/png">PNG (Lossless)</option><option value="image/jpeg">JPEG (Compact)</option></select></div>
          {dur > 0 && (
            <div className="flex gap-1.5">
              <button type="button" onClick={() => { if (vidRef.current) vidRef.current.currentTime = Math.max(0, vidRef.current.currentTime - 1 / 30); }} className="h-9 px-2.5 rounded bg-slate-100 dark:bg-slate-800">-1 Frame</button>
              <button type="button" onClick={() => { if (vidRef.current) vidRef.current.currentTime = Math.min(dur, vidRef.current.currentTime + 1 / 30); }} className="h-9 px-2.5 rounded bg-slate-100 dark:bg-slate-800">+1 Frame</button>
              <button type="button" onClick={captureCurrent} className="h-9 px-3 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Save Frame ({timeSec.toFixed(2)}s)</button>
            </div>
          )}
          {mode === 'frames' && (
            <div className="flex gap-2 items-end">
              <div className="flex-1"><label>Every (s)</label><input type="number" step="0.5" min={0.25} value={intervalSec} onChange={(e) => setIntervalSec(Math.max(0.25, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <button type="button" disabled={!url} onClick={extractIntervalZip} className="h-9 px-3 rounded bg-blue-600 disabled:opacity-50 text-white font-semibold">Extract ZIP</button>
            </div>
          )}
        </div>
        {thumbs.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {thumbs.map((th, i) => (
              <div key={i} className="rounded border border-slate-200 dark:border-slate-800 overflow-hidden">
                <img src={th.url} alt={`${th.t}s`} className="w-full h-16 object-cover" />
                <div className="text-[10px] font-mono text-center py-0.5">{th.t.toFixed(1)}s</div>
              </div>
            ))}
          </div>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #193 GIF to Video Converter
export const GifToVideoB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const formats = getSupportedVideoContainers();
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ReturnType<typeof parseGifFrames> | null>(null);
  const [mime, setMime] = useState(formats[0]?.mime || 'video/webm');
  const [loops, setLoops] = useState(1);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    try {
      const res = parseGifFrames(new Uint8Array(await f.arrayBuffer()));
      setFile(f); setParsed(res);
      setStatus(`Decoded animated GIF: ${res.width}×${res.height}, ${res.frames.length} frame(s), total loop ${(res.totalDurationMs / 1000).toFixed(2)}s.`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Unable to parse GIF frames.');
    }
  };

  const convert = async () => {
    if (!parsed || !file || busy) return;
    setBusy(true);
    setStatus('Playing parsed GIF frame schedule into Canvas + MediaRecorder...');
    const cv = document.createElement('canvas');
    cv.width = parsed.width; cv.height = parsed.height;
    const ctx = cv.getContext('2d')!;
    const stream = cv.captureStream(30);
    const rec = new MediaRecorder(stream, {mimeType: mime, videoBitsPerSecond: 1400000});
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    const done = new Promise<Blob>((res) => { rec.onstop = () => res(new Blob(chunks, {type: mime})); });

    rec.start(100);
    for (let l = 0; l < loops; l++) {
      for (let i = 0; i < parsed.frames.length; i++) {
        const fr = parsed.frames[i];
        const imgData = ctx.createImageData(parsed.width, parsed.height);
        imgData.data.set(fr.rgba);
        ctx.putImageData(imgData, 0, 0);
        await new Promise((r) => setTimeout(r, fr.delayMs));
      }
    }
    rec.stop();
    const blob = await done;
    const picked = formats.find((f) => f.mime === mime);
    const ext = picked?.ext || 'webm';
    downloadBlob(blob, sanitizeFilename(`${stripExtension(file.name)}.${ext}`));
    setStatus(`Exported ${ext.toUpperCase()} video (${formatBytes(blob.size)}).`);
    setBusy(false);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/gif,.gif" label="Drop animated GIF to convert to smooth WebM/MP4 video" onFiles={onFiles} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label>Output Video Format</label><select value={mime} onChange={(e) => setMime(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{formats.map((f) => <option key={f.mime} value={f.mime}>{f.label}</option>)}</select></div>
          <div><label>Loop Repeats ({loops}×)</label><input type="number" min={1} max={10} value={loops} onChange={(e) => setLoops(Math.max(1, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <button type="button" disabled={!parsed || busy} onClick={convert} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">{busy ? 'Recording Video...' : 'Convert GIF → Video'}</button>
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #195 Video Metadata Viewer
export const VideoMetadataViewerB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<Array<{label: string; value: string}>>([]);

  const inspect = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const head = new Uint8Array(await f.slice(0, 64).arrayBuffer());
    const sig = parseVideoContainerSignature(head);
    const objUrl = URL.createObjectURL(f);
    const v = document.createElement('video');
    v.src = objUrl;
    v.onloadedmetadata = () => {
      const bitrateMbps = v.duration > 0 ? ((f.size * 8) / v.duration / 1_000_000).toFixed(2) : '—';
      const hasAudio = (v as unknown as {mozHasAudio?: boolean; webkitAudioDecodedByteCount?: number; audioTracks?: {length: number}}).audioTracks?.length
        ? 'Present'
        : 'Detected on playback / container dependent';
      setRows([
        {label: 'File Name', value: f.name},
        {label: 'Container Signature', value: `${sig.label}${sig.brand ? ` (${sig.brand})` : ''}`},
        {label: 'Reported MIME', value: f.type || 'unknown'},
        {label: 'Dimensions', value: `${v.videoWidth} × ${v.videoHeight} px`},
        {label: 'Duration', value: `${v.duration.toFixed(2)} s`},
        {label: 'File Size', value: `${formatBytes(f.size)} (${f.size.toLocaleString()} bytes)`},
        {label: 'Estimated Total Bitrate', value: `${bitrateMbps} Mbps`},
        {label: 'Audio Track Hint', value: hasAudio},
      ]);
      URL.revokeObjectURL(objUrl);
    };
    v.onerror = () => {
      setRows([
        {label: 'File Name', value: f.name},
        {label: 'Container Signature', value: sig.label},
        {label: 'File Size', value: formatBytes(f.size)},
        {label: 'Decode Note', value: 'Container signature inspected; browser could not decode video tracks.'},
      ]);
      URL.revokeObjectURL(objUrl);
    };
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="video/*" label="Drop MP4, WebM, MOV, or AVI video to inspect metadata" onFiles={inspect} />
        {rows.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {rows.map((r) => (
              <div key={r.label} className="flex justify-between px-3 py-2 font-mono">
                <span className="text-slate-500">{r.label}</span>
                <span className="font-semibold text-right">{r.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #199 Video Subtitle Embedder
export const VideoSubtitleEmbedderB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [srtText, setSrtText] = useState('1\n00:00:00,500 --> 00:00:03,500\nHardcoded caption preview\n\n2\n00:00:04,000 --> 00:00:08,000\nRendered directly onto video frames');
  const [position, setPosition] = useState<'bottom' | 'top'>('bottom');
  const [fontPx, setFontPx] = useState(26);
  const [pct, setPct] = useState(0);
  const [status, setStatus] = useState('');
  const [running, setRunning] = useState(false);
  const [vttUrl, setVttUrl] = useState('');
  const cancelRef = useRef(false);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const cues = parseSrtSubtitles(srtText);

  useEffect(() => {
    const vttBody = 'WEBVTT\n\n' + srtText.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    const nextUrl = URL.createObjectURL(new Blob([vttBody], {type: 'text/vtt'}));
    setVttUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [srtText]);

  const exportHardcoded = async () => {
    if (!url || !file || !cues.length || running) return;
    cancelRef.current = false; setRunning(true); setPct(0);
    const v = document.createElement('video');
    v.src = url; v.muted = true; v.playsInline = true;
    await new Promise<void>((r) => { v.onloadedmetadata = () => r(); });
    const cv = document.createElement('canvas');
    cv.width = v.videoWidth || 854; cv.height = v.videoHeight || 480;
    const ctx = cv.getContext('2d')!;
    const stream = cv.captureStream(30);
    if ('captureStream' in v) {
      try {
        (v as unknown as {captureStream: () => MediaStream}).captureStream().getAudioTracks().forEach((t) => stream.addTrack(t));
      } catch { /* ignore */ }
    }
    const rec = new MediaRecorder(stream, {mimeType: 'video/webm', videoBitsPerSecond: 1800000});
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    const done = new Promise<Blob>((res) => { rec.onstop = () => res(new Blob(chunks, {type: 'video/webm'})); });

    rec.start(250);
    await v.play();
    const draw = () => {
      if (cancelRef.current || v.paused || v.ended) {
        v.pause();
        if (rec.state === 'recording') rec.stop();
        return;
      }
      const p = v.duration ? Math.min(99, Math.round((v.currentTime / v.duration) * 100)) : 0;
      setPct(p); setStatus(`Burning captions at ${v.currentTime.toFixed(1)}s (${p}%)...`);
      ctx.drawImage(v, 0, 0, cv.width, cv.height);
      const active = cues.filter((c) => v.currentTime >= c.startSec && v.currentTime <= c.endSec);
      if (active.length) {
        const lines = active.map((a) => a.text).join('\n').split('\n');
        ctx.font = `bold ${fontPx}px sans-serif`;
        ctx.textAlign = 'center';
        const baseY = position === 'top' ? 38 + fontPx : cv.height - 28 - (lines.length - 1) * (fontPx * 1.25);
        lines.forEach((ln, idx) => {
          const w = ctx.measureText(ln).width + 20;
          const y = baseY + idx * (fontPx * 1.25);
          ctx.fillStyle = 'rgba(0,0,0,0.72)';
          ctx.fillRect(cv.width / 2 - w / 2, y - fontPx, w, fontPx * 1.3);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(ln, cv.width / 2, y);
        });
      }
      requestAnimationFrame(draw);
    };
    draw();
    v.onended = () => { if (rec.state === 'recording') rec.stop(); };
    const blob = await done;
    if (!cancelRef.current) {
      downloadBlob(blob, sanitizeFilename(`subtitled-${stripExtension(file.name)}.webm`));
      setPct(100); setStatus(`Burned ${cues.length} subtitle cue(s) cleanly (${formatBytes(blob.size)}).`);
    } else {
      setStatus('Cancelled.');
    }
    setRunning(false);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Renders hardcoded (burned-in) subtitles onto exported WebM video frames, or lets you export a sidecar WebVTT track for soft-subtitle HTML5 players.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="video/*" label="Drop video file" onFiles={(f) => { if (f[0]) { if (url) URL.revokeObjectURL(url); setFile(f[0]); setUrl(URL.createObjectURL(f[0])); } }} />
        {url && (
          <video src={url} controls className="w-full max-h-64 rounded bg-black">
            {vttUrl && <track kind="subtitles" src={vttUrl} srcLang="en" label="Preview Captions" default />}
          </video>
        )}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <label className="font-semibold">Subtitles (.SRT) — {cues.length} valid cue(s) parsed</label>
            <input type="file" accept=".srt,text/plain" onChange={async (e) => e.target.files?.[0] && setSrtText(await e.target.files[0].text())} />
          </div>
          <textarea rows={5} value={srtText} onChange={(e) => setSrtText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label>Position</label><select value={position} onChange={(e) => setPosition(e.target.value as 'bottom' | 'top')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="bottom">Bottom Safe Area</option><option value="top">Top Overlay</option></select></div>
          <div><label>Font Size ({fontPx}px)</label><input type="range" min={14} max={48} value={fontPx} onChange={(e) => setFontPx(Number(e.target.value))} className="w-full mt-3" /></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!url || !cues.length || running} onClick={exportHardcoded} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Burn Subtitles & Export WebM</button>
          <button type="button" onClick={() => downloadText('WEBVTT\n\n' + srtText.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2'), 'subtitles.vtt', 'text/vtt')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Export Soft .VTT Sidecar</button>
          {running && <button type="button" onClick={() => { cancelRef.current = true; }} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold">Cancel</button>}
        </div>
        {running && <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-blue-600 transition-all" style={{width: `${pct}%`}} /></div>}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #200 Video Playback Speed Analyser (Calculations-only Inspector)
export const VideoSpeedAnalyserB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [durSec, setDurSec] = useState(120);
  const [fps, setFps] = useState(30);
  const [speed, setSpeed] = useState(1.5);

  const onFiles = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const objUrl = URL.createObjectURL(f);
    const v = document.createElement('video');
    v.src = objUrl;
    v.onloadedmetadata = () => {
      setDurSec(Number(v.duration.toFixed(2)));
      URL.revokeObjectURL(objUrl);
    };
  };

  const res = calcVideoPlaybackTiming(durSec, fps, speed);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Calculates resulting watch duration, saved time, and frame budget across playback multipliers without altering or re-encoding video files (use Video Speed Changer to export modified video)."
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="video/*" label="Optional: Drop video to load exact duration automatically" onFiles={onFiles} />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label>Duration (seconds)</label><input type="number" min={0} step="1" value={durSec} onChange={(e) => setDurSec(Math.max(0, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Source Frame Rate (fps)</label><input type="number" min={1} max={240} value={fps} onChange={(e) => setFps(Math.max(1, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Playback Speed ({speed}×)</label><input type="number" min={0.25} max={8} step="0.05" value={speed} onChange={(e) => setSpeed(Math.max(0.25, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">New Duration</div><div className="text-sm font-bold">{res.resultingDurationSec} s</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Delta</div><div className="text-sm font-bold">{res.deltaSec > 0 ? `+${res.deltaSec}` : res.deltaSec} s</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Effective FPS</div><div className="text-sm font-bold">{res.effectiveFps} fps</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Resampled Frames</div><div className="text-sm font-bold">{res.resampledFrames.toLocaleString()}</div></div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
          {res.presets.map((p) => (
            <button key={p.speed} type="button" onClick={() => setSpeed(p.speed)} className={`p-2.5 rounded-lg border text-left ${p.speed === speed ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
              <div className="font-bold">{p.speed}×</div>
              <div className="text-slate-500">{p.resultingDurationSec}s · {p.resampledFrames} fr</div>
            </button>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};
