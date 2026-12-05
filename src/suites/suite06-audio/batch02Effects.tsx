import React, {useEffect, useState} from 'react';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {sanitizeFilename, stripExtension} from '../../utils/fileValidation';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  applyFadeEnvelope,
  applyGainWithSoftClip,
  measurePeakAndRmsDb,
  mixChannelsToMono,
  monoToStereoDuplicate,
  normaliseChannels,
  pitchShiftChannels,
  reverseChannelBuffers,
  spectralNoiseGate,
  timeStretchWsola,
} from './audioEngines';
import {channelsToWavBlob, decodeAudioBuffer, extractChannels} from './batch02EditMix';

// #166 Audio Speed Changer & #167 Audio Pitch Changer
export const AudioSpeedPitchB2Tool: React.FC<ToolComponentProps & {mode: 'speed' | 'pitch'}> = ({
  tool,
  onBack,
  onSelectSuite,
  mode,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [speed, setSpeed] = useState(1.25);
  const [preservePitch, setPreservePitch] = useState(true);
  const [semitones, setSemitones] = useState(2);
  const [previewUrl, setPreviewUrl] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const process = async (download: boolean) => {
    if (!file) return;
    setStatus('Processing DSP buffers locally...');
    const buf = await decodeAudioBuffer(file);
    const chs = extractChannels(buf);
    let out: Float32Array[];

    if (mode === 'speed') {
      if (preservePitch) {
        out = timeStretchWsola(chs, buf.sampleRate, speed);
      } else {
        const outLen = Math.max(1, Math.round(chs[0].length / speed));
        out = chs.map((c) => {
          const res = new Float32Array(outLen);
          for (let i = 0; i < outLen; i++) {
            const p = Math.min(c.length - 1, i * speed);
            const i0 = Math.floor(p), i1 = Math.min(c.length - 1, i0 + 1);
            res[i] = c[i0] * (1 - (p - i0)) + c[i1] * (p - i0);
          }
          return res;
        });
      }
    } else {
      out = pitchShiftChannels(chs, buf.sampleRate, semitones);
    }

    const blob = channelsToWavBlob(out, buf.sampleRate, 16);
    setPreviewUrl(URL.createObjectURL(blob));
    if (download) downloadBlob(blob, sanitizeFilename(`${mode}-${stripExtension(file.name)}.wav`));
    const newDur = (out[0].length / buf.sampleRate).toFixed(2);
    setStatus(`Done! Original duration ${buf.duration.toFixed(2)}s -> Output duration ${newDur}s`);
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation={
        mode === 'pitch'
          ? 'Uses WSOLA time-stretching + linear resampling so musical pitch shifts in semitones while preserving original track duration.'
          : 'Supports both WSOLA pitch-preserving tempo stretching and classic varispeed resampling.'
      }
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="audio/*" label="Drop audio file" onFiles={(f) => f[0] && setFile(f[0])} />
        {mode === 'speed' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div><label>Speed Multiplier ({speed}×)</label><input type="range" min={0.5} max={2.5} step={0.05} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="w-full mt-2" /></div>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={preservePitch} onChange={(e) => setPreservePitch(e.target.checked)} /> Preserve Pitch (WSOLA Time-Stretch)</label>
          </div>
        ) : (
          <div>
            <label>Pitch Shift ({semitones > 0 ? `+${semitones}` : semitones} semitones)</label>
            <input type="range" min={-12} max={12} step={1} value={semitones} onChange={(e) => setSemitones(Number(e.target.value))} className="w-full mt-2" />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!file} onClick={() => process(false)} className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 font-semibold">Render & Preview</button>
          <button type="button" disabled={!file} onClick={() => process(true)} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Export WAV</button>
        </div>
        {previewUrl && <audio src={previewUrl} controls className="w-full" />}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #168 Volume Booster, #169 Normaliser, #170 Fade, #171 Reverse, #172 Noise Reduction, #178 Channel Converter
export const AudioDspEffectsB2Tool: React.FC<
  ToolComponentProps & {effect: 'boost' | 'normalise' | 'fade' | 'reverse' | 'denoise' | 'channels'}
> = ({tool, onBack, onSelectSuite, effect}) => {
  const [file, setFile] = useState<File | null>(null);
  const [gainPct, setGainPct] = useState(140);
  const [softClip, setSoftClip] = useState(true);
  const [normMode, setNormMode] = useState<'peak' | 'rms'>('peak');
  const [targetDb, setTargetDb] = useState(-1);
  const [fadeIn, setFadeIn] = useState(1.5);
  const [fadeOut, setFadeOut] = useState(1.5);
  const [fadeCurve, setFadeCurve] = useState<'linear' | 'sine'>('sine');
  const [gateDb, setGateDb] = useState(-36);
  const [reductionPct, setReductionPct] = useState(80);
  const [hpHz, setHpHz] = useState(80);
  const [chTarget, setChTarget] = useState<'mono-avg' | 'mono-left' | 'mono-right' | 'stereo'>('mono-avg');
  const [previewUrl, setPreviewUrl] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const run = async (download: boolean) => {
    if (!file) return;
    const buf = await decodeAudioBuffer(file);
    const chs = extractChannels(buf);
    const before = measurePeakAndRmsDb(chs);
    let out = chs;
    let extraNote = '';

    if (effect === 'boost') {
      const res = applyGainWithSoftClip(chs, gainPct / 100, softClip);
      out = res.channels;
      if (res.clippedSamples > 0) extraNote = ` (${res.clippedSamples} peak samples ${softClip ? 'soft-limited' : 'hard-clipped'})`;
    } else if (effect === 'normalise') {
      const res = normaliseChannels(chs, normMode, targetDb);
      out = res.channels;
      extraNote = ` (applied ${res.appliedGainLinear.toFixed(2)}× gain)`;
    } else if (effect === 'fade') {
      out = applyFadeEnvelope(chs, buf.sampleRate, fadeIn, fadeOut, fadeCurve);
    } else if (effect === 'reverse') {
      out = reverseChannelBuffers(chs);
    } else if (effect === 'denoise') {
      out = spectralNoiseGate(chs, buf.sampleRate, gateDb, reductionPct / 100, hpHz);
    } else if (effect === 'channels') {
      if (chTarget === 'stereo') {
        const mono = chs.length === 1 ? chs[0] : mixChannelsToMono(chs, 'average')[0];
        out = monoToStereoDuplicate(mono);
      } else {
        const m = chTarget === 'mono-left' ? 'left' : chTarget === 'mono-right' ? 'right' : 'average';
        out = mixChannelsToMono(chs, m);
      }
    }

    const after = measurePeakAndRmsDb(out);
    const blob = channelsToWavBlob(out, buf.sampleRate, 16);
    setPreviewUrl(URL.createObjectURL(blob));
    if (download) downloadBlob(blob, sanitizeFilename(`${effect}-${stripExtension(file.name)}.wav`));
    setStatus(`Peak ${before.peakDb.toFixed(1)} -> ${after.peakDb.toFixed(1)} dBFS · RMS ${before.rmsDb.toFixed(1)} -> ${after.rmsDb.toFixed(1)} dBFS${extraNote}`);
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation={
        effect === 'normalise'
          ? 'Normalises audio digitally to Peak or RMS dBFS targets (distinct from broadcast perceptual EBU R128 / LUFS metering).'
          : effect === 'denoise'
            ? 'Applies a local stationary RMS noise gate + optional low-rumble high-pass filter (not neural speech isolation).'
            : effect === 'channels'
              ? 'Mono to Stereo duplicates identical audio to L/R channels (does not synthesize artificial spatial reverb).'
              : undefined
      }
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="audio/*" label="Drop audio file to process" onFiles={(f) => f[0] && setFile(f[0])} />
        {effect === 'boost' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div><label>Volume Gain ({gainPct}%)</label><input type="range" min={25} max={350} step={5} value={gainPct} onChange={(e) => setGainPct(Number(e.target.value))} className="w-full mt-2" /></div>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={softClip} onChange={(e) => setSoftClip(e.target.checked)} /> Soft-Clip Limiter (Prevent Harsh Digital Distortion)</label>
          </div>
        )}
        {effect === 'normalise' && (
          <div className="grid grid-cols-2 gap-3">
            <div><label>Mode</label><select value={normMode} onChange={(e) => setNormMode(e.target.value as 'peak' | 'rms')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="peak">Peak dBFS</option><option value="rms">RMS Average dBFS</option></select></div>
            <div><label>Target Level (dBFS)</label><input type="number" step="0.5" min={-24} max={-0.1} value={targetDb} onChange={(e) => setTargetDb(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          </div>
        )}
        {effect === 'fade' && (
          <div className="grid grid-cols-3 gap-3">
            <div><label>Fade In (s)</label><input type="number" step="0.2" min={0} max={20} value={fadeIn} onChange={(e) => setFadeIn(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div><label>Fade Out (s)</label><input type="number" step="0.2" min={0} max={20} value={fadeOut} onChange={(e) => setFadeOut(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div><label>Curve</label><select value={fadeCurve} onChange={(e) => setFadeCurve(e.target.value as 'linear' | 'sine')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="sine">Equal-Power Sine</option><option value="linear">Linear</option></select></div>
          </div>
        )}
        {effect === 'denoise' && (
          <div className="grid grid-cols-3 gap-3">
            <div><label>Gate Threshold ({gateDb} dB)</label><input type="range" min={-60} max={-12} value={gateDb} onChange={(e) => setGateDb(Number(e.target.value))} className="w-full mt-2" /></div>
            <div><label>Reduction ({reductionPct}%)</label><input type="range" min={10} max={98} value={reductionPct} onChange={(e) => setReductionPct(Number(e.target.value))} className="w-full mt-2" /></div>
            <div><label>High-Pass Cut ({hpHz} Hz)</label><input type="range" min={0} max={250} step={10} value={hpHz} onChange={(e) => setHpHz(Number(e.target.value))} className="w-full mt-2" /></div>
          </div>
        )}
        {effect === 'channels' && (
          <div>
            <label>Channel Layout</label>
            <select value={chTarget} onChange={(e) => setChTarget(e.target.value as typeof chTarget)} className="w-full max-w-sm h-9 px-2 mt-1 block rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="mono-avg">Stereo to Mono (Average L+R)</option>
              <option value="mono-left">Stereo to Mono (Left Channel Only)</option>
              <option value="mono-right">Stereo to Mono (Right Channel Only)</option>
              <option value="stereo">Mono to Stereo (Dual Channel Copy)</option>
            </select>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!file} onClick={() => run(false)} className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 font-semibold">Render & Preview</button>
          <button type="button" disabled={!file} onClick={() => run(true)} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Export WAV</button>
        </div>
        {previewUrl && <audio src={previewUrl} controls className="w-full" />}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #173 Audio Equalizer (5-Band Real-time Preview + OfflineAudioContext Export)
export const AudioEqualizerB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const freqs = [60, 230, 910, 3600, 14000];
  const labels = ['Bass', 'Low Mid', 'Mid', 'High Mid', 'Treble'];
  const [file, setFile] = useState<File | null>(null);
  const [gains, setGains] = useState([0, 0, 0, 0, 0]);
  const [previewUrl, setPreviewUrl] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const applyOffline = async (download: boolean) => {
    if (!file) return;
    setStatus('Rendering 5-band biquad EQ graph...');
    const buf = await decodeAudioBuffer(file);
    const off = new OfflineAudioContext(buf.numberOfChannels, buf.length, buf.sampleRate);
    const src = off.createBufferSource();
    src.buffer = buf;
    let prev: AudioNode = src;
    freqs.forEach((f, idx) => {
      const bq = off.createBiquadFilter();
      bq.type = idx === 0 ? 'lowshelf' : idx === freqs.length - 1 ? 'highshelf' : 'peaking';
      bq.frequency.value = f;
      bq.gain.value = gains[idx];
      prev.connect(bq);
      prev = bq;
    });
    prev.connect(off.destination);
    src.start();
    const rendered = await off.startRendering();
    const blob = channelsToWavBlob(extractChannels(rendered), rendered.sampleRate, 16);
    setPreviewUrl(URL.createObjectURL(blob));
    if (download) downloadBlob(blob, sanitizeFilename(`eq-${stripExtension(file.name)}.wav`));
    setStatus(`EQ rendered cleanly (${buf.duration.toFixed(2)}s WAV).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="audio/*" label="Drop audio file to equalize" onFiles={(f) => f[0] && setFile(f[0])} />
        <div className="flex flex-wrap gap-2">
          {[
            ['Flat', [0, 0, 0, 0, 0]],
            ['Bass Boost', [7, 4, 0, 0, 1]],
            ['Vocal Presence', [-2, 1, 5, 4, 2]],
            ['Warm', [4, 2, 0, -2, -4]],
            ['Bright', [-2, 0, 1, 4, 6]],
          ].map(([lbl, vals]) => (
            <button key={String(lbl)} type="button" onClick={() => setGains(vals as number[])} className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 font-medium">{lbl}</button>
          ))}
        </div>
        <div className="grid grid-cols-5 gap-2 text-center">
          {freqs.map((f, i) => (
            <div key={f} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="font-semibold">{labels[i]}</div>
              <div className="font-mono text-slate-400">{f >= 1000 ? `${f / 1000}k` : f} Hz</div>
              <input type="range" min={-12} max={12} step={1} value={gains[i]} onChange={(e) => setGains((g) => g.map((v, idx) => idx === i ? Number(e.target.value) : v))} className="w-full my-2" />
              <div className="font-mono font-bold">{gains[i] > 0 ? `+${gains[i]}` : gains[i]} dB</div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!file} onClick={() => applyOffline(false)} className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 font-semibold">Render & Preview</button>
          <button type="button" disabled={!file} onClick={() => applyOffline(true)} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Export EQ WAV</button>
        </div>
        {previewUrl && <audio src={previewUrl} controls className="w-full" />}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};
