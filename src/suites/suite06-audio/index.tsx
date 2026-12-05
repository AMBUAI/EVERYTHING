import React, {useEffect, useRef, useState} from 'react';
import JSZip from 'jszip';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadBlob, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  AudioCompressorB2Tool,
  AudioCutterB2Tool,
  AudioFormatConverterB2Tool,
  AudioMergerB2Tool,
  AudioMixerB2Tool,
} from './batch02EditMix';
import {
  AudioDspEffectsB2Tool,
  AudioEqualizerB2Tool,
  AudioSpeedPitchB2Tool,
} from './batch02Effects';
import {
  AudioMetadataViewerB2Tool,
  AudioSpectrumAnalyserB2Tool,
  AudioVoiceRecorderB2Tool,
  AudioWaveformViewerB2Tool,
  SilenceDetectorB2Tool,
} from './batch02RecordAnalyze';
import {renderBatch13MusicPartA} from './batch13MusicPartA';
import {renderBatch13MusicPartB} from './batch13MusicPartB';

function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numCh = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const len = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numCh * bytesPerSample;
  const dataSize = len * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  const channels = Array.from({length: numCh}, (_, c) => buffer.getChannelData(c));
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([ab], {type: 'audio/wav'});
}

async function decodeFileAudio(file: File): Promise<AudioBuffer> {
  const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
  const ctx = new Ctx();
  try {
    return await ctx.decodeAudioData(await file.arrayBuffer());
  } finally {
    await ctx.close();
  }
}

const AudioPlayerLoop: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('');
  const [rate, setRate] = useState(1);
  const [loopA, setLoopA] = useState(0);
  const [loopB, setLoopB] = useState(0);
  const [abEnabled, setAbEnabled] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [rate]);

  const onTimeUpdate = () => {
    const a = audioRef.current;
    if (!a || !abEnabled || loopB <= loopA) return;
    if (a.currentTime >= loopB || a.currentTime < loopA) a.currentTime = loopA;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="audio/*" onChange={(e) => e.target.files?.[0] && setUrl(URL.createObjectURL(e.target.files[0]))} className="text-xs" />
        {url && (
          <>
            <audio ref={audioRef} src={url} controls onTimeUpdate={onTimeUpdate} className="w-full" />
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label>Speed ({rate}×)<input type="range" min={0.5} max={2} step={0.1} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="ml-2" /></label>
              <button type="button" onClick={() => audioRef.current && setLoopA(Number(audioRef.current.currentTime.toFixed(2)))} className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800">Set A ({loopA}s)</button>
              <button type="button" onClick={() => audioRef.current && setLoopB(Number(audioRef.current.currentTime.toFixed(2)))} className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800">Set B ({loopB}s)</button>
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={abEnabled} onChange={(e) => setAbEnabled(e.target.checked)} /> A-B Loop</label>
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

const AudioRecorderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [recording, setRecording] = useState(false);
  const [clips, setClips] = useState<Array<{name: string; url: string; blob: Blob}>>([]);
  const [err, setErr] = useState('');
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const clipsRef = useRef(clips);
  clipsRef.current = clips;

  useEffect(() => () => { clipsRef.current.forEach((c) => URL.revokeObjectURL(c.url)); }, []);

  const startRecording = async () => {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, {type: rec.mimeType || 'audio/webm'});
        setClips((prev) => [{name: `memo-${new Date().toLocaleTimeString()}.webm`, url: URL.createObjectURL(blob), blob}, ...prev]);
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start();
      recRef.current = rec;
      setRecording(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Microphone permission denied or unavailable.');
    }
  };

  const stopRecording = () => {
    recRef.current?.stop();
    setRecording(false);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Microphone permission is requested only when you tap Start Recording.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2">
          {!recording ? (
            <button type="button" onClick={startRecording} className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold">Start Recording</button>
          ) : (
            <button type="button" onClick={stopRecording} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold">Stop Recording</button>
          )}
        </div>
        {err && <p className="text-xs text-rose-600">{err}</p>}
        <div className="space-y-2">
          {clips.map((c, i) => (
            <div key={i} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex justify-between text-xs"><span className="font-mono">{c.name} ({formatBytes(c.blob.size)})</span><button type="button" onClick={() => downloadBlob(c.blob, c.name)} className="text-blue-600 font-medium">Download</button></div>
              <audio src={c.url} controls className="w-full" />
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

const AudioEditorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [mergeFiles, setMergeFiles] = useState<File[]>([]);
  const [duration, setDuration] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(5);
  const [splitSec, setSplitSec] = useState(2.5);
  const [msg, setMsg] = useState('');

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const buf = await decodeFileAudio(f);
      setFile(f);
      setDuration(buf.duration);
      setStartSec(0);
      setEndSec(Number(Math.min(buf.duration, 10).toFixed(2)));
      setSplitSec(Number((buf.duration / 2).toFixed(2)));
      setMsg(`Decoded ${buf.duration.toFixed(2)}s (${buf.sampleRate} Hz, ${buf.numberOfChannels} ch)`);
    } catch {
      setMsg('Browser could not decode this audio codec.');
    }
  };

  const exportTrimmed = async () => {
    if (!file) return;
    const buf = await decodeFileAudio(file);
    const sIdx = Math.max(0, Math.floor(startSec * buf.sampleRate));
    const eIdx = Math.min(buf.length, Math.floor(endSec * buf.sampleRate));
    if (eIdx <= sIdx) { setMsg('End time must be greater than start time.'); return; }
    const out = new AudioBuffer({length: eIdx - sIdx, numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate});
    for (let c = 0; c < buf.numberOfChannels; c++) {
      out.copyToChannel(buf.getChannelData(c).slice(sIdx, eIdx), c);
    }
    downloadBlob(encodeAudioBufferToWav(out), 'trimmed-audio.wav');
  };

  const exportSplitZip = async () => {
    if (!file) return;
    const buf = await decodeFileAudio(file);
    const cut = Math.max(1, Math.min(buf.length - 1, Math.floor(splitSec * buf.sampleRate)));
    const p1 = new AudioBuffer({length: cut, numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate});
    const p2 = new AudioBuffer({length: buf.length - cut, numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate});
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const ch = buf.getChannelData(c);
      p1.copyToChannel(ch.slice(0, cut), c);
      p2.copyToChannel(ch.slice(cut), c);
    }
    const zip = new JSZip();
    zip.file('part-1.wav', encodeAudioBufferToWav(p1));
    zip.file('part-2.wav', encodeAudioBufferToWav(p2));
    downloadBlob(await zip.generateAsync({type: 'blob'}), 'split-audio.zip');
    setMsg(`Split into 2 WAV parts at ${splitSec}s.`);
  };

  const mergeTracks = async () => {
    if (mergeFiles.length < 2) return;
    setMsg('Decoding and merging tracks...');
    try {
      const buffers = await Promise.all(mergeFiles.map(decodeFileAudio));
      const sr = buffers[0].sampleRate;
      const chCount = Math.max(...buffers.map((b) => b.numberOfChannels));
      const resampled = await Promise.all(
        buffers.map(async (b) => {
          if (b.sampleRate === sr) return b;
          const off = new OfflineAudioContext(chCount, Math.ceil(b.duration * sr), sr);
          const s = off.createBufferSource();
          s.buffer = b;
          s.connect(off.destination);
          s.start();
          return off.startRendering();
        }),
      );
      const totalLen = resampled.reduce((sum, b) => sum + b.length, 0);
      const merged = new AudioBuffer({length: totalLen, numberOfChannels: chCount, sampleRate: sr});
      for (let c = 0; c < chCount; c++) {
        const dest = merged.getChannelData(c);
        let offset = 0;
        for (const b of resampled) {
          const src = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
          dest.set(src, offset);
          offset += b.length;
        }
      }
      downloadBlob(encodeAudioBufferToWav(merged), 'merged-tracks.wav');
      setMsg(`Merged ${buffers.length} tracks (${(totalLen / sr).toFixed(2)}s).`);
    } catch {
      setMsg('One or more files could not be decoded.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="space-y-3">
          <div className="text-xs font-semibold">Trim, Split & Ringtone Cut (30s)</div>
          <input type="file" accept="audio/*" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs" />
          {msg && <p className="text-xs font-mono text-slate-500">{msg}</p>}
          {duration > 0 && (
            <>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div><label>Start (sec)</label><input type="number" step="0.1" min={0} max={duration} value={startSec} onChange={(e) => setStartSec(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
                <div><label>End (sec)</label><input type="number" step="0.1" min={0} max={duration} value={endSec} onChange={(e) => setEndSec(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
                <div><label>Split Point (sec)</label><input type="number" step="0.1" min={0.1} max={duration} value={splitSec} onChange={(e) => setSplitSec(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={exportTrimmed} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Trim & Export WAV</button>
                <button type="button" onClick={() => { setStartSec(0); setEndSec(Number(Math.min(30, duration).toFixed(2))); }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium">Ringtone 30s Preset</button>
                <button type="button" onClick={exportSplitZip} className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold">Split at {splitSec}s → ZIP</button>
              </div>
            </>
          )}
        </div>
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="font-semibold">Audio Merger (Concatenate 2+ Tracks → WAV)</div>
          <input type="file" accept="audio/*" multiple onChange={(e) => setMergeFiles(Array.from(e.target.files || []))} />
          <div>
            <button type="button" disabled={mergeFiles.length < 2} onClick={mergeTracks} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Merge {mergeFiles.length} Tracks → WAV</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const AudioProcessTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [normalize, setNormalize] = useState(true);
  const [reverse, setReverse] = useState(false);
  const [fadeSec, setFadeSec] = useState(1);
  const [boostPct, setBoostPct] = useState(100);
  const [compressor, setCompressor] = useState(false);
  const [trimSilence, setTrimSilence] = useState(false);
  const [padSilenceSec, setPadSilenceSec] = useState(0);
  const [channelMode, setChannelMode] = useState<'keep' | 'mono' | 'stereo'>('keep');

  const processWav = async () => {
    if (!file) return;
    let buf = await decodeFileAudio(file);
    if (compressor) {
      const off = new OfflineAudioContext(buf.numberOfChannels, buf.length, buf.sampleRate);
      const src = off.createBufferSource();
      src.buffer = buf;
      const comp = off.createDynamicsCompressor();
      comp.threshold.value = -24; comp.knee.value = 18; comp.ratio.value = 6;
      src.connect(comp).connect(off.destination);
      src.start();
      buf = await off.startRendering();
    }
    let channels: Float32Array[] = Array.from({length: buf.numberOfChannels}, (_, c) => new Float32Array(buf.getChannelData(c)));
    if (channelMode === 'mono' && channels.length > 1) {
      const mono = new Float32Array(buf.length);
      for (let i = 0; i < buf.length; i++) mono[i] = channels.reduce((s, ch) => s + ch[i], 0) / channels.length;
      channels = [mono];
    } else if (channelMode === 'stereo' && channels.length === 1) {
      channels = [channels[0], new Float32Array(channels[0])];
    }
    let startIdx = 0, endIdx = buf.length;
    if (trimSilence) {
      const thresh = 0.005;
      while (startIdx < endIdx && channels.every((ch) => Math.abs(ch[startIdx]) < thresh)) startIdx++;
      while (endIdx > startIdx && channels.every((ch) => Math.abs(ch[endIdx - 1]) < thresh)) endIdx--;
      if (endIdx <= startIdx) { startIdx = 0; endIdx = buf.length; }
    }
    const padSamples = Math.max(0, Math.round(padSilenceSec * buf.sampleRate));
    const coreLen = endIdx - startIdx;
    const out = new AudioBuffer({length: coreLen + padSamples * 2, numberOfChannels: channels.length, sampleRate: buf.sampleRate});
    let maxPeak = 0;
    for (const ch of channels) for (let i = startIdx; i < endIdx; i++) maxPeak = Math.max(maxPeak, Math.abs(ch[i]));
    const normGain = normalize && maxPeak > 0.001 ? 0.95 / maxPeak : 1;
    const userGain = boostPct / 100;
    const fadeSamples = Math.min(Math.floor(coreLen / 2), Math.floor(fadeSec * buf.sampleRate));
    for (let c = 0; c < channels.length; c++) {
      const src = channels[c].slice(startIdx, endIdx);
      if (reverse) src.reverse();
      const dest = out.getChannelData(c);
      for (let i = 0; i < coreLen; i++) {
        let s = src[i] * normGain * userGain;
        if (fadeSamples > 0 && i < fadeSamples) s *= i / fadeSamples;
        if (fadeSamples > 0 && i > coreLen - fadeSamples) s *= (coreLen - i) / fadeSamples;
        dest[padSamples + i] = Math.abs(s) > 1 ? Math.tanh(s) : s;
      }
    }
    downloadBlob(encodeAudioBufferToWav(out), 'processed-audio.wav');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="audio/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={normalize} onChange={(e) => setNormalize(e.target.checked)} /> Peak Normalize (95%)</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={compressor} onChange={(e) => setCompressor(e.target.checked)} /> Dynamic Range Compressor</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} /> Reverse Audio</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={trimSilence} onChange={(e) => setTrimSilence(e.target.checked)} /> Auto-Trim Leading/Trailing Silence</label>
          <div><label>Volume Boost ({boostPct}%)</label><input type="range" min={25} max={300} step={5} value={boostPct} onChange={(e) => setBoostPct(Number(e.target.value))} className="w-full" /></div>
          <div className="flex gap-2">
            <div className="flex-1"><label>Fade (s)</label><input type="number" min={0} max={5} step={0.5} value={fadeSec} onChange={(e) => setFadeSec(Number(e.target.value))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div className="flex-1"><label>Pad Silence (s)</label><input type="number" min={0} max={10} step={0.5} value={padSilenceSec} onChange={(e) => setPadSilenceSec(Number(e.target.value))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          </div>
          <div>
            <label>Channel Mode</label>
            <select value={channelMode} onChange={(e) => setChannelMode(e.target.value as typeof channelMode)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="keep">Keep Original Channels</option>
              <option value="mono">Convert to Mono (1 ch)</option>
              <option value="stereo">Convert to Stereo (2 ch)</option>
            </select>
          </div>
        </div>
        <button type="button" disabled={!file} onClick={processWav} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Process & Export WAV</button>
      </div>
    </ToolShell>
  );
};

const AudioEqPitchTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('');
  const [gains, setGains] = useState([0, 0, 0, 0, 0]);
  const [rate, setRate] = useState(1);
  const audioRef = useRef<HTMLAudioElement>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const freqs = [60, 230, 910, 3600, 14000];

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const setupGraph = () => {
    if (!audioRef.current || filtersRef.current.length) return;
    const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    const ctx = new Ctx();
    const src = ctx.createMediaElementSource(audioRef.current);
    const nodes = freqs.map((f, i) => {
      const bq = ctx.createBiquadFilter();
      bq.type = i === 0 ? 'lowshelf' : i === freqs.length - 1 ? 'highshelf' : 'peaking';
      bq.frequency.value = f;
      bq.gain.value = gains[i];
      return bq;
    });
    src.connect(nodes[0]);
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    nodes[nodes.length - 1].connect(ctx.destination);
    filtersRef.current = nodes;
  };

  useEffect(() => {
    filtersRef.current.forEach((n, i) => { n.gain.value = gains[i]; });
  }, [gains]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [rate]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="audio/*" onChange={(e) => e.target.files?.[0] && setUrl(URL.createObjectURL(e.target.files[0]))} className="text-xs" />
        {url && <audio ref={audioRef} src={url} controls onPlay={setupGraph} className="w-full" />}
        <div className="grid grid-cols-5 gap-2 text-xs text-center">
          {freqs.map((f, i) => (
            <div key={f} className="p-2 rounded border border-slate-200 dark:border-slate-800">
              <div className="font-mono">{f >= 1000 ? `${f / 1000}k` : f}Hz</div>
              <input type="range" min={-12} max={12} value={gains[i]} onChange={(e) => setGains((g) => g.map((v, idx) => (idx === i ? Number(e.target.value) : v)))} className="w-full my-2" />
              <div className="font-mono">{gains[i]} dB</div>
            </div>
          ))}
        </div>
        <div className="text-xs"><label>Tempo / Speed: {rate}×</label><input type="range" min={0.5} max={2} step={0.05} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="ml-3" /></div>
      </div>
    </ToolShell>
  );
};

const AudioConvertTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [msg, setMsg] = useState('');

  const convertAll = async () => {
    if (!files.length) return;
    setMsg('Decoding & encoding WAV locally...');
    if (files.length === 1) {
      try {
        const buf = await decodeFileAudio(files[0]);
        downloadBlob(encodeAudioBufferToWav(buf), `${files[0].name.replace(/\.[^.]+$/, '')}.wav`);
        setMsg('Converted to WAV.');
      } catch {
        setMsg('Unsupported codec in this browser.');
      }
      return;
    }
    const zip = new JSZip();
    for (const f of files) {
      try {
        const buf = await decodeFileAudio(f);
        zip.file(`${f.name.replace(/\.[^.]+$/, '')}.wav`, encodeAudioBufferToWav(buf));
      } catch {
        zip.file(`${f.name}.ERROR.txt`, 'Unsupported codec in browser Web Audio API.');
      }
    }
    downloadBlob(await zip.generateAsync({type: 'blob'}), 'converted-wav-batch.zip');
    setMsg(`Processed ${files.length} files.`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Decodes browser-playable formats (MP3, OGG, AAC, WAV, WebM) via Web Audio API and encodes uncompressed 16-bit PCM WAV.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="audio/*" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} className="text-xs" />
        <button type="button" disabled={!files.length} onClick={convertAll} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Convert {files.length} File(s) → WAV</button>
        {msg && <p className="text-xs font-mono text-slate-500">{msg}</p>}
      </div>
    </ToolShell>
  );
};

const AudioAnalyzeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [info, setInfo] = useState('');
  const [fftOn, setFftOn] = useState(false);
  const [fftErr, setFftErr] = useState('');
  const cvRef = useRef<HTMLCanvasElement>(null);
  const fftCvRef = useRef<HTMLCanvasElement>(null);
  const micRef = useRef<{stream: MediaStream; ctx: AudioContext; raf: number} | null>(null);

  useEffect(() => () => {
    if (micRef.current) {
      cancelAnimationFrame(micRef.current.raf);
      micRef.current.stream.getTracks().forEach((t) => t.stop());
      micRef.current.ctx.close();
    }
  }, []);

  const onFile = async (f: File | undefined) => {
    if (!f || !cvRef.current) return;
    try {
      const buf = await decodeFileAudio(f);
      setInfo(`Duration: ${buf.duration.toFixed(2)}s · Sample Rate: ${buf.sampleRate} Hz · Channels: ${buf.numberOfChannels}`);
      const c = cvRef.current;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, c.width, c.height);
      const data = buf.getChannelData(0);
      const step = Math.max(1, Math.floor(data.length / c.width));
      ctx.fillStyle = '#2563eb';
      for (let x = 0; x < c.width; x++) {
        let min = 1, max = -1;
        for (let i = 0; i < step; i++) {
          const v = data[x * step + i] ?? 0;
          if (v < min) min = v;
          if (v > max) max = v;
        }
        const y = ((1 + min) / 2) * c.height;
        const h = Math.max(1, ((max - min) / 2) * c.height);
        ctx.fillRect(x, y, 1, h);
      }
    } catch {
      setInfo('Unable to decode audio waveform.');
    }
  };

  const toggleLiveFft = async () => {
    setFftErr('');
    if (fftOn && micRef.current) {
      cancelAnimationFrame(micRef.current.raf);
      micRef.current.stream.getTracks().forEach((t) => t.stop());
      micRef.current.ctx.close();
      micRef.current = null;
      setFftOn(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new Ctx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const bins = new Uint8Array(analyser.frequencyBinCount);
      setFftOn(true);
      const draw = () => {
        if (!fftCvRef.current || !micRef.current) return;
        analyser.getByteFrequencyData(bins);
        const cv = fftCvRef.current;
        const g = cv.getContext('2d')!;
        g.clearRect(0, 0, cv.width, cv.height);
        const bw = cv.width / bins.length;
        g.fillStyle = '#10b981';
        for (let i = 0; i < bins.length; i++) {
          const h = (bins[i] / 255) * cv.height;
          g.fillRect(i * bw, cv.height - h, Math.max(1, bw - 1), h);
        }
        micRef.current.raf = requestAnimationFrame(draw);
      };
      micRef.current = {stream, ctx, raf: requestAnimationFrame(draw)};
    } catch (e) {
      setFftErr(e instanceof Error ? e.message : 'Microphone permission required for live FFT.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="text-xs font-semibold">Static File Waveform Visualizer</div>
        <input type="file" accept="audio/*" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs" />
        {info && <div className="text-xs font-mono text-slate-500">{info}</div>}
        <canvas ref={cvRef} width={640} height={140} className="w-full h-36 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950" />
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Live Microphone FFT Spectrum Analyzer</span>
            <button type="button" onClick={toggleLiveFft} className={`px-3 py-1.5 rounded-lg text-white text-xs font-semibold ${fftOn ? 'bg-rose-600' : 'bg-emerald-600'}`}>
              {fftOn ? 'Stop FFT' : 'Start Live FFT'}
            </button>
          </div>
          {fftErr && <p className="text-xs text-rose-600">{fftErr}</p>}
          <canvas ref={fftCvRef} width={640} height={120} className="w-full h-32 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950" />
        </div>
      </div>
    </ToolShell>
  );
};

const AudioSynthTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [freq, setFreq] = useState(440);
  const [wave, setWave] = useState<OscillatorType>('sine');
  const [playing, setPlaying] = useState(false);
  const [bpm, setBpm] = useState(120);
  const [metroOn, setMetroOn] = useState(false);
  const [carrierHz, setCarrierHz] = useState(200);
  const [beatHz, setBeatHz] = useState(10);
  const [binOn, setBinOn] = useState(false);
  const oscRef = useRef<{osc: OscillatorNode; ctx: AudioContext} | null>(null);
  const binRef = useRef<{left: OscillatorNode; right: OscillatorNode; ctx: AudioContext} | null>(null);

  const toggleTone = () => {
    if (playing && oscRef.current) {
      oscRef.current.osc.stop();
      oscRef.current.ctx.close();
      oscRef.current = null;
      setPlaying(false);
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    gain.gain.value = 0.15;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    oscRef.current = {osc, ctx};
    setPlaying(true);
  };

  const toggleBinaural = () => {
    if (binOn && binRef.current) {
      binRef.current.left.stop();
      binRef.current.right.stop();
      binRef.current.ctx.close();
      binRef.current = null;
      setBinOn(false);
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    const ctx = new Ctx();
    const left = ctx.createOscillator();
    const right = ctx.createOscillator();
    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    const g = ctx.createGain();
    g.gain.value = 0.12;
    panL.pan.value = -1;
    panR.pan.value = 1;
    left.frequency.value = carrierHz;
    right.frequency.value = carrierHz + beatHz;
    left.connect(panL).connect(g);
    right.connect(panR).connect(g);
    g.connect(ctx.destination);
    left.start();
    right.start();
    binRef.current = {left, right, ctx};
    setBinOn(true);
  };

  useEffect(() => {
    if (binRef.current) {
      binRef.current.left.frequency.value = carrierHz;
      binRef.current.right.frequency.value = carrierHz + beatHz;
    }
  }, [carrierHz, beatHz]);

  useEffect(() => {
    if (oscRef.current) {
      oscRef.current.osc.frequency.value = freq;
      oscRef.current.osc.type = wave;
    }
  }, [freq, wave]);

  useEffect(() => {
    if (!metroOn) return;
    const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    const ctx = new Ctx();
    const tick = () => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.2, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.06);
    };
    tick();
    const id = setInterval(tick, Math.round(60000 / Math.max(30, bpm)));
    return () => { clearInterval(id); ctx.close(); };
  }, [metroOn, bpm]);

  useEffect(() => () => {
    if (oscRef.current) { oscRef.current.osc.stop(); oscRef.current.ctx.close(); }
    if (binRef.current) { binRef.current.left.stop(); binRef.current.right.stop(); binRef.current.ctx.close(); }
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">Tone Generator</h3>
          <div className="text-xs font-mono">Frequency: <strong>{freq} Hz</strong></div>
          <input type="range" min={20} max={4000} value={freq} onChange={(e) => setFreq(Number(e.target.value))} className="w-full" />
          <select value={wave} onChange={(e) => setWave(e.target.value as OscillatorType)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs">
            <option value="sine">Sine</option><option value="square">Square</option><option value="triangle">Triangle</option><option value="sawtooth">Sawtooth</option>
          </select>
          <button type="button" onClick={toggleTone} className={`px-4 py-2 rounded-lg text-white text-xs font-semibold ${playing ? 'bg-rose-600' : 'bg-blue-600'}`}>{playing ? 'Stop Tone' : 'Play Tone'}</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">Precision Metronome</h3>
          <div className="text-xs font-mono">Tempo: <strong>{bpm} BPM</strong></div>
          <input type="range" min={40} max={240} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} className="w-full" />
          <button type="button" onClick={() => setMetroOn((m) => !m)} className={`px-4 py-2 rounded-lg text-white text-xs font-semibold ${metroOn ? 'bg-rose-600' : 'bg-blue-600'}`}>{metroOn ? 'Stop Metronome' : 'Start Metronome'}</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">Binaural Beat (Stereo)</h3>
          <div className="text-xs font-mono">L: {carrierHz} Hz · R: {carrierHz + beatHz} Hz (Δ {beatHz} Hz)</div>
          <label className="block text-xs">Carrier ({carrierHz} Hz)<input type="range" min={100} max={500} value={carrierHz} onChange={(e) => setCarrierHz(Number(e.target.value))} className="w-full" /></label>
          <label className="block text-xs">Beat Offset ({beatHz} Hz)<input type="range" min={1} max={40} value={beatHz} onChange={(e) => setBeatHz(Number(e.target.value))} className="w-full" /></label>
          <button type="button" onClick={toggleBinaural} className={`px-4 py-2 rounded-lg text-white text-xs font-semibold ${binOn ? 'bg-rose-600' : 'bg-indigo-600'}`}>{binOn ? 'Stop Binaural' : 'Play Binaural'}</button>
        </div>
      </div>
    </ToolShell>
  );
};

const AudioTagsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [summary, setSummary] = useState('');
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const head = new Uint8Array(await f.slice(0, 4096).arrayBuffer());
    const sig = String.fromCharCode(...head.slice(0, 4));
    const readable = Array.from(head, (b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : ' ')).join('').replace(/\s+/g, ' ').trim();
    setSummary(`File: ${f.name} (${formatBytes(f.size)})\nContainer signature: ${sig}\nHeader strings: ${readable.slice(0, 320)}`);
  };
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="audio/*" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs" />
        {summary && <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs whitespace-pre-wrap">{summary}</pre>}
      </div>
    </ToolShell>
  );
};

const Suite06View: React.FC<ToolComponentProps> = (props) => {
  const b13 = renderBatch13MusicPartA(props) ?? renderBatch13MusicPartB(props);
  if (b13) return b13;
  switch (props.tool.componentKey) {
    case 's06-player': return <AudioPlayerLoop {...props} />;
    case 's06-recorder': return <AudioRecorderTool {...props} />;
    case 's06-editor': return <AudioEditorTool {...props} />;
    case 's06-process': return <AudioProcessTool {...props} />;
    case 's06-eq': return <AudioEqPitchTool {...props} />;
    case 's06-convert': return <AudioConvertTool {...props} />;
    case 's06-analyze': return <AudioAnalyzeTool {...props} />;
    case 's06-synth': return <AudioSynthTool {...props} />;
    case 's06-tags': return <AudioTagsTool {...props} />;
    // Batch 02 (161–180)
    case 's06-b2-convert': return <AudioFormatConverterB2Tool {...props} />;
    case 's06-b2-compress': return <AudioCompressorB2Tool {...props} />;
    case 's06-b2-cut': return <AudioCutterB2Tool {...props} />;
    case 's06-b2-merge': return <AudioMergerB2Tool {...props} />;
    case 's06-b2-mix': return <AudioMixerB2Tool {...props} />;
    case 's06-b2-speed': return <AudioSpeedPitchB2Tool {...props} mode="speed" />;
    case 's06-b2-pitch': return <AudioSpeedPitchB2Tool {...props} mode="pitch" />;
    case 's06-b2-boost': return <AudioDspEffectsB2Tool {...props} effect="boost" />;
    case 's06-b2-normalise': return <AudioDspEffectsB2Tool {...props} effect="normalise" />;
    case 's06-b2-fade': return <AudioDspEffectsB2Tool {...props} effect="fade" />;
    case 's06-b2-reverse': return <AudioDspEffectsB2Tool {...props} effect="reverse" />;
    case 's06-b2-denoise': return <AudioDspEffectsB2Tool {...props} effect="denoise" />;
    case 's06-b2-eq': return <AudioEqualizerB2Tool {...props} />;
    case 's06-b2-recorder': return <AudioVoiceRecorderB2Tool {...props} />;
    case 's06-b2-voice': return <AudioVoiceRecorderB2Tool {...props} voiceMemo />;
    case 's06-b2-waveform': return <AudioWaveformViewerB2Tool {...props} />;
    case 's06-b2-spectrum': return <AudioSpectrumAnalyserB2Tool {...props} />;
    case 's06-b2-channels': return <AudioDspEffectsB2Tool {...props} effect="channels" />;
    case 's06-b2-meta-view': return <AudioMetadataViewerB2Tool {...props} />;
    case 's06-b2-silence': return <SilenceDetectorB2Tool {...props} />;
    default: return <AudioPlayerLoop {...props} />;
  }
};

export default Suite06View;
