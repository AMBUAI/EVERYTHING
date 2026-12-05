import React, {useEffect, useRef, useState} from 'react';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {sanitizeFilename, stripExtension} from '../../utils/fileValidation';
import {downloadBlob, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {encodePcmWav} from './audioEngines';

export async function decodeAudioBuffer(file: File): Promise<AudioBuffer> {
  const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
  const ctx = new Ctx();
  try {
    return await ctx.decodeAudioData(await file.arrayBuffer());
  } finally {
    await ctx.close();
  }
}

export function extractChannels(buf: AudioBuffer): Float32Array[] {
  return Array.from({length: buf.numberOfChannels}, (_, c) => new Float32Array(buf.getChannelData(c)));
}

export async function resampleChannelsOffline(
  channels: Float32Array[],
  srcRate: number,
  dstRate: number
): Promise<Float32Array[]> {
  if (srcRate === dstRate) return channels.map((c) => new Float32Array(c));
  const len = channels[0]?.length ?? 0;
  const ab = new AudioBuffer({length: Math.max(1, len), numberOfChannels: channels.length, sampleRate: srcRate});
  channels.forEach((c, idx) => ab.copyToChannel(new Float32Array(c), idx));
  const outLen = Math.max(1, Math.round((len / srcRate) * dstRate));
  const off = new OfflineAudioContext(channels.length, outLen, dstRate);
  const src = off.createBufferSource();
  src.buffer = ab;
  src.connect(off.destination);
  src.start();
  const rendered = await off.startRendering();
  return extractChannels(rendered);
}

export function channelsToWavBlob(channels: Float32Array[], sampleRate: number, bitDepth: 16 | 24 = 16): Blob {
  const bytes = encodePcmWav(channels, sampleRate, bitDepth);
  return new Blob([bytes as BlobPart], {type: 'audio/wav'});
}

export function getSupportedAudioMediaMimes(): Array<{mime: string; ext: string; label: string}> {
  if (typeof MediaRecorder === 'undefined') return [];
  const candidates = [
    {mime: 'audio/webm;codecs=opus', ext: 'webm', label: 'WebM (Opus)'},
    {mime: 'audio/webm', ext: 'webm', label: 'WebM Audio'},
    {mime: 'audio/ogg;codecs=opus', ext: 'ogg', label: 'OGG (Opus)'},
    {mime: 'audio/mp4', ext: 'm4a', label: 'MP4 / AAC Audio'},
  ];
  return candidates.filter((c) => {
    try { return MediaRecorder.isTypeSupported(c.mime); } catch { return false; }
  });
}

export async function encodeChannelsWithMediaRecorder(
  channels: Float32Array[],
  sampleRate: number,
  mimeType: string,
  audioBitsPerSecond = 96000
): Promise<Blob> {
  const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
  const ctx = new Ctx({sampleRate});
  const ab = ctx.createBuffer(channels.length, channels[0].length, sampleRate);
  channels.forEach((c, idx) => ab.copyToChannel(new Float32Array(c), idx));
  const src = ctx.createBufferSource();
  src.buffer = ab;
  const dest = ctx.createMediaStreamDestination();
  src.connect(dest);

  const rec = new MediaRecorder(dest.stream, {mimeType, audioBitsPerSecond});
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

  const done = new Promise<Blob>((resolve) => {
    rec.onstop = () => resolve(new Blob(chunks, {type: mimeType}));
  });
  rec.start();
  src.start();
  src.onended = () => {
    setTimeout(() => {
      if (rec.state === 'recording') rec.stop();
      ctx.close();
    }, 80);
  };
  return done;
}

// #161 Audio Format Converter
export const AudioFormatConverterB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState('wav16');
  const [status, setStatus] = useState('');
  const supported = getSupportedAudioMediaMimes();

  const convert = async () => {
    if (!file) return;
    setStatus('Decoding audio locally...');
    try {
      const buf = await decodeAudioBuffer(file);
      const chs = extractChannels(buf);
      const base = stripExtension(file.name);
      if (target === 'wav16' || target === 'wav24') {
        const depth = target === 'wav24' ? 24 : 16;
        const blob = channelsToWavBlob(chs, buf.sampleRate, depth);
        downloadBlob(blob, sanitizeFilename(`${base}.wav`));
        setStatus(`Exported ${depth}-bit PCM WAV (${formatBytes(blob.size)}).`);
      } else {
        const picked = supported.find((s) => s.mime === target);
        if (!picked) { setStatus('Selected browser MediaRecorder codec is unavailable.'); return; }
        setStatus(`Encoding real-time stream to ${picked.label} (${buf.duration.toFixed(1)}s)...`);
        const blob = await encodeChannelsWithMediaRecorder(chs, buf.sampleRate, picked.mime, 128000);
        downloadBlob(blob, sanitizeFilename(`${base}.${picked.ext}`));
        setStatus(`Exported ${picked.label} (${formatBytes(blob.size)}).`);
      }
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Unable to decode audio codec in this browser.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Decodes browser-playable audio via Web Audio API. Exports genuine uncompressed 16/24-bit WAV instantly, or browser-supported WebM/OGG Opus streams. Note: native MP3 encoding is not shipped in this client-only build.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="audio/*" label="Drop audio file to convert" onFiles={(f) => { if (f[0]) { setFile(f[0]); setStatus(`Selected ${f[0].name} (${formatBytes(f[0].size)})`); } }} />
        <div>
          <label>Output Format</label>
          <select value={target} onChange={(e) => setTarget(e.target.value)} className="w-full max-w-sm h-9 px-2 mt-1 block rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="wav16">WAV (16-bit PCM — Lossless & Fast)</option>
            <option value="wav24">WAV (24-bit PCM — Studio Lossless)</option>
            {supported.map((s) => <option key={s.mime} value={s.mime}>{s.label} (Real-time Encode)</option>)}
          </select>
        </div>
        <button type="button" disabled={!file} onClick={convert} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Convert & Download</button>
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #162 Audio Compressor
export const AudioCompressorB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const supported = getSupportedAudioMediaMimes();
  const [file, setFile] = useState<File | null>(null);
  const [bitrateKbps, setBitrateKbps] = useState(64);
  const [targetRate, setTargetRate] = useState(22050);
  const [mono, setMono] = useState(true);
  const [previewUrl, setPreviewUrl] = useState('');
  const [warning, setWarning] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const compress = async () => {
    if (!file) return;
    setWarning('');
    setStatus('Decoding and resampling...');
    try {
      const buf = await decodeAudioBuffer(file);
      let chs = extractChannels(buf);
      if (mono && chs.length > 1) {
        const m = new Float32Array(chs[0].length);
        for (let i = 0; i < m.length; i++) m[i] = chs.reduce((s, c) => s + c[i], 0) / chs.length;
        chs = [m];
      }
      if (buf.sampleRate !== targetRate) {
        chs = await resampleChannelsOffline(chs, buf.sampleRate, targetRate);
      }

      let outBlob: Blob;
      let ext = 'wav';
      if (supported.length > 0) {
        const codec = supported[0];
        setStatus(`Encoding ${codec.label} at ${bitrateKbps} kbps (${buf.duration.toFixed(1)}s)...`);
        outBlob = await encodeChannelsWithMediaRecorder(chs, targetRate, codec.mime, bitrateKbps * 1000);
        ext = codec.ext;
      } else {
        outBlob = channelsToWavBlob(chs, targetRate, 16);
      }
      setPreviewUrl(URL.createObjectURL(outBlob));
      if (outBlob.size >= file.size) {
        setWarning(`Notice: Output (${formatBytes(outBlob.size)}) is not smaller than input (${formatBytes(file.size)}). Try lowering bitrate or sample rate.`);
      }
      downloadBlob(outBlob, sanitizeFilename(`compressed-${stripExtension(file.name)}.${ext}`));
      setStatus(`Done! ${formatBytes(file.size)} -> ${formatBytes(outBlob.size)}`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Compression failed.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="audio/*" label="Drop audio file to reduce size" onFiles={(f) => { if (f[0]) { setFile(f[0]); setStatus(`Selected ${f[0].name} (${formatBytes(f[0].size)})`); } }} />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
          <div><label>Target Bitrate ({bitrateKbps} kbps)</label><input type="range" min={24} max={192} step={8} value={bitrateKbps} onChange={(e) => setBitrateKbps(Number(e.target.value))} className="w-full mt-2" /></div>
          <div><label>Sample Rate</label><select value={targetRate} onChange={(e) => setTargetRate(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value={16000}>16 kHz (Voice)</option><option value={22050}>22.05 kHz (Compact)</option><option value={44100}>44.1 kHz (Full)</option></select></div>
          <label className="inline-flex items-center gap-2 pt-4"><input type="checkbox" checked={mono} onChange={(e) => setMono(e.target.checked)} /> Downmix to Mono</label>
        </div>
        {warning && <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">{warning}</div>}
        {previewUrl && <audio src={previewUrl} controls className="w-full" />}
        <button type="button" disabled={!file} onClick={compress} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Compress & Download</button>
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #163 Audio Cutter (Interactive Waveform Selection + Preview)
export const AudioCutterB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [audioBuf, setAudioBuf] = useState<AudioBuffer | null>(null);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [previewUrl, setPreviewUrl] = useState('');
  const [status, setStatus] = useState('');
  const cvRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{sx: number; active: boolean} | null>(null);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    try {
      const buf = await decodeAudioBuffer(f);
      setFile(f); setAudioBuf(buf);
      setStartSec(0); setEndSec(Number(buf.duration.toFixed(2)));
      setStatus(`Decoded ${buf.duration.toFixed(2)}s (${buf.sampleRate} Hz, ${buf.numberOfChannels} ch)`);
    } catch {
      setStatus('Browser could not decode this audio file.');
    }
  };

  useEffect(() => {
    if (!audioBuf || !cvRef.current) return;
    const c = cvRef.current;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, c.width, c.height);

    const data = audioBuf.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / c.width));
    const sx = (startSec / audioBuf.duration) * c.width;
    const ex = (endSec / audioBuf.duration) * c.width;
    ctx.fillStyle = 'rgba(59, 130, 246, 0.25)';
    ctx.fillRect(sx, 0, Math.max(2, ex - sx), c.height);

    ctx.fillStyle = '#60a5fa';
    for (let x = 0; x < c.width; x++) {
      let mn = 1, mx = -1;
      for (let i = 0; i < step; i++) {
        const v = data[x * step + i] ?? 0;
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
      const y = ((1 - mx) / 2) * c.height;
      const h = Math.max(1, ((mx - mn) / 2) * c.height);
      ctx.fillRect(x, y, 1, h);
    }
  }, [audioBuf, startSec, endSec]);

  const buildTrimmedBlob = () => {
    if (!audioBuf) return null;
    const s = Math.max(0, Math.floor(startSec * audioBuf.sampleRate));
    const e = Math.min(audioBuf.length, Math.floor(endSec * audioBuf.sampleRate));
    if (e <= s) return null;
    const chs = extractChannels(audioBuf).map((c) => c.slice(s, e));
    return channelsToWavBlob(chs, audioBuf.sampleRate, 16);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="audio/*" label="Drop audio track and drag across the waveform to select trim region" onFiles={onFiles} />
        {audioBuf && (
          <>
            <canvas
              ref={cvRef}
              width={720}
              height={130}
              onPointerDown={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const t = Math.max(0, Math.min(audioBuf.duration, ((e.clientX - r.left) / r.width) * audioBuf.duration));
                dragRef.current = {sx: t, active: true};
              }}
              onPointerMove={(e) => {
                if (!dragRef.current?.active) return;
                const r = e.currentTarget.getBoundingClientRect();
                const t = Math.max(0, Math.min(audioBuf.duration, ((e.clientX - r.left) / r.width) * audioBuf.duration));
                setStartSec(Number(Math.min(dragRef.current.sx, t).toFixed(2)));
                setEndSec(Number(Math.max(dragRef.current.sx, t).toFixed(2)));
              }}
              onPointerUp={() => { if (dragRef.current) dragRef.current.active = false; }}
              className="w-full h-32 rounded-lg border border-slate-200 dark:border-slate-800 cursor-col-resize touch-none"
            />
            <div className="grid grid-cols-2 gap-3">
              <div><label>Start (s)</label><input type="number" step="0.05" min={0} max={audioBuf.duration} value={startSec} onChange={(e) => setStartSec(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div><label>End (s)</label><input type="number" step="0.05" min={0} max={audioBuf.duration} value={endSec} onChange={(e) => setEndSec(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { const b = buildTrimmedBlob(); if (b) setPreviewUrl(URL.createObjectURL(b)); }} className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Preview Selection</button>
              <button type="button" onClick={() => { const b = buildTrimmedBlob(); if (b && file) downloadBlob(b, sanitizeFilename(`cut-${stripExtension(file.name)}.wav`)); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Cut WAV ({Math.max(0, endSec - startSec).toFixed(2)}s)</button>
            </div>
            {previewUrl && <audio src={previewUrl} controls className="w-full" />}
          </>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #164 Audio Merger
export const AudioMergerB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [gapSec, setGapSec] = useState(0);
  const [previewUrl, setPreviewUrl] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const move = (idx: number, dir: -1 | 1) => {
    const nxt = [...files];
    const t = idx + dir;
    if (t < 0 || t >= nxt.length) return;
    [nxt[idx], nxt[t]] = [nxt[t], nxt[idx]];
    setFiles(nxt);
  };

  const merge = async (download: boolean) => {
    if (files.length < 2) return;
    setStatus('Decoding & resampling tracks...');
    const decoded = await Promise.all(files.map(decodeAudioBuffer));
    const sr = decoded[0].sampleRate;
    const chCount = Math.max(...decoded.map((b) => b.numberOfChannels));
    const tracks = await Promise.all(decoded.map((b) => resampleChannelsOffline(extractChannels(b), b.sampleRate, sr)));
    const gapSamples = Math.max(0, Math.round(gapSec * sr));
    const totalLen = tracks.reduce((s, chs) => s + chs[0].length, 0) + gapSamples * Math.max(0, tracks.length - 1);
    const out = Array.from({length: chCount}, () => new Float32Array(totalLen));
    let off = 0;
    tracks.forEach((chs, ti) => {
      for (let c = 0; c < chCount; c++) {
        out[c].set(chs[Math.min(c, chs.length - 1)], off);
      }
      off += chs[0].length + (ti < tracks.length - 1 ? gapSamples : 0);
    });
    const blob = channelsToWavBlob(out, sr, 16);
    setPreviewUrl(URL.createObjectURL(blob));
    if (download) downloadBlob(blob, 'merged-audio.wav');
    setStatus(`Merged ${files.length} tracks (${(totalLen / sr).toFixed(2)}s, ${sr} Hz WAV).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="audio/*" multiple label="Drop 2 or more audio tracks to concatenate" onFiles={(f) => setFiles((p) => [...p, ...f])} />
        {files.length > 0 && (
          <div className="space-y-1">
            {files.map((f, i) => (
              <div key={`${f.name}-${i}`} className="flex items-center justify-between px-3 py-1.5 rounded border border-slate-200 dark:border-slate-800">
                <span>{i + 1}. {f.name}</span>
                <div className="flex gap-1">
                  <button type="button" onClick={() => move(i, -1)} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">↑</button>
                  <button type="button" onClick={() => move(i, 1)} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">↓</button>
                  <button type="button" onClick={() => setFiles((p) => p.filter((_, idx) => idx !== i))} className="px-2 py-0.5 text-rose-600">×</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="max-w-xs"><label>Gap Silence Between Tracks (s)</label><input type="number" step="0.1" min={0} max={5} value={gapSec} onChange={(e) => setGapSec(Math.max(0, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={files.length < 2} onClick={() => merge(false)} className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 font-semibold">Preview Merged</button>
          <button type="button" disabled={files.length < 2} onClick={() => merge(true)} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Merge & Export WAV</button>
        </div>
        {previewUrl && <audio src={previewUrl} controls className="w-full" />}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #165 Audio Mixer
export const AudioMixerB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tracks, setTracks] = useState<Array<{file: File; gainPct: number; offsetSec: number; muted: boolean}>>([]);
  const [previewUrl, setPreviewUrl] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const mix = async (download: boolean) => {
    const active = tracks.filter((t) => !t.muted);
    if (!active.length) { setStatus('Unmute at least one track to mix.'); return; }
    setStatus('Mixing tracks...');
    const decoded = await Promise.all(active.map((t) => decodeAudioBuffer(t.file)));
    const sr = decoded[0].sampleRate;
    const chCount = Math.max(...decoded.map((b) => b.numberOfChannels));
    const resampled = await Promise.all(decoded.map((b) => resampleChannelsOffline(extractChannels(b), b.sampleRate, sr)));

    let maxSamples = 0;
    active.forEach((t, i) => {
      const end = Math.round(t.offsetSec * sr) + resampled[i][0].length;
      if (end > maxSamples) maxSamples = end;
    });

    const out = Array.from({length: chCount}, () => new Float32Array(Math.max(1, maxSamples)));
    active.forEach((t, i) => {
      const off = Math.max(0, Math.round(t.offsetSec * sr));
      const gain = t.gainPct / 100;
      const chs = resampled[i];
      for (let c = 0; c < chCount; c++) {
        const src = chs[Math.min(c, chs.length - 1)];
        const dst = out[c];
        for (let k = 0; k < src.length; k++) dst[off + k] += src[k] * gain;
      }
    });
    // Soft clip protection
    for (const ch of out) {
      for (let i = 0; i < ch.length; i++) {
        if (Math.abs(ch[i]) > 0.99) ch[i] = Math.tanh(ch[i]);
      }
    }
    const blob = channelsToWavBlob(out, sr, 16);
    setPreviewUrl(URL.createObjectURL(blob));
    if (download) downloadBlob(blob, 'mixed-audio.wav');
    setStatus(`Mixed ${active.length} active track(s) (${(maxSamples / sr).toFixed(2)}s WAV).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="audio/*" multiple label="Drop 2 or more tracks to layer/mix simultaneously" onFiles={(f) => setTracks((p) => [...p, ...f.map((file) => ({file, gainPct: 100, offsetSec: 0, muted: false}))])} />
        {tracks.map((t, i) => (
          <div key={`${t.file.name}-${i}`} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center p-2.5 rounded border border-slate-200 dark:border-slate-800">
            <span className="truncate font-medium">{t.file.name}</span>
            <div><label>Volume ({t.gainPct}%)</label><input type="range" min={0} max={200} value={t.gainPct} onChange={(e) => setTracks((p) => p.map((x, idx) => idx === i ? {...x, gainPct: Number(e.target.value)} : x))} className="w-full" /></div>
            <div><label>Start Offset (s)</label><input type="number" step="0.1" min={0} value={t.offsetSec} onChange={(e) => setTracks((p) => p.map((x, idx) => idx === i ? {...x, offsetSec: Math.max(0, Number(e.target.value))} : x))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setTracks((p) => p.map((x, idx) => idx === i ? {...x, muted: !x.muted} : x))} className={`px-2.5 py-1 rounded ${t.muted ? 'bg-amber-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>{t.muted ? 'Muted' : 'Mute'}</button>
              <button type="button" onClick={() => setTracks((p) => p.filter((_, idx) => idx !== i))} className="px-2 py-1 text-rose-600">×</button>
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!tracks.length} onClick={() => mix(false)} className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 font-semibold">Preview Mix</button>
          <button type="button" disabled={!tracks.length} onClick={() => mix(true)} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Export Mixed WAV</button>
        </div>
        {previewUrl && <audio src={previewUrl} controls className="w-full" />}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};
