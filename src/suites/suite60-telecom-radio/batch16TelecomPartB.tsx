import React, {useMemo, useRef, useState} from 'react';
import {Download, Play, Radio, Square, Upload} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbGetAll} from '../../storage/db';
import {buildCsv} from '../../utils/batch14Shared';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {SuiteNotice} from '../../utils/batch16Shared';
import {
  DEFAULT_FREQUENCY_BANDS,
  SPEED_OF_LIGHT_MPS,
  calcAntennaLengths,
  calcFreeSpacePathLoss,
  calcRadioLinkBudget,
  convertRfPower,
  decodeDtmfGoertzel,
  decodeMorseAudioSamples,
  encodeMorseText,
  encodeWavPcm16,
  planRadioChannels,
  rfFrequencyToWavelength,
  rfWavelengthToFrequency,
  synthesizeDtmfSequence,
  synthesizeMorseAudio,
  synthesizeToneSamples,
  type FreqUnit,
  type LenUnit,
  type RfPowerUnit,
  type ToneWaveform,
} from './batch16TelecomEngines';

async function decodeUploadedAudioFile(file: File): Promise<{samples: Float32Array; sampleRate: number}> {
  const buf = await file.arrayBuffer();
  const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
  if (!Ctx) throw new Error('Web Audio AudioContext is not supported in this browser.');
  const ctx = new Ctx();
  try {
    const audioBuf = await ctx.decodeAudioData(buf);
    const ch = audioBuf.getChannelData(0);
    return {samples: new Float32Array(ch), sampleRate: audioBuf.sampleRate};
  } finally {
    await ctx.close();
  }
}

function playPcmBuffer(samples: Float32Array, sampleRate: number): () => void {
  const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
  if (!Ctx) return () => {};
  const ctx = new Ctx();
  const buf = ctx.createBuffer(1, samples.length, sampleRate);
  buf.getChannelData(0).set(samples);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start();
  src.onended = () => { void ctx.close(); };
  return () => {
    try { src.stop(); } catch { /* ignore */ }
    void ctx.close();
  };
}

const RfWaveTool: React.FC<{mode: 'freqToWave' | 'waveToFreq'}> = ({mode}) => {
  const [freq, setFreq] = useState(145.5);
  const [freqUnit, setFreqUnit] = useState<FreqUnit>('MHz');
  const [wave, setWave] = useState(2.06);
  const [lenUnit, setLenUnit] = useState<LenUnit>('m');
  const [vf, setVf] = useState(1.0);
  const [nIdx, setNIdx] = useState(1.0);

  const f2w = useMemo(() => rfFrequencyToWavelength({frequency: freq, freqUnit, velocityFactor: vf, refractiveIndex: nIdx}), [freq, freqUnit, vf, nIdx]);
  const w2f = useMemo(() => rfWavelengthToFrequency({wavelength: wave, lenUnit, velocityFactor: vf, refractiveIndex: nIdx}), [wave, lenUnit, vf, nIdx]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text={`Formula: v = (c × VF) / n, λ = v / f with c = ${SPEED_OF_LIGHT_MPS.toLocaleString()} m/s. Set VF < 1 for coaxial cables (e.g. RG-58 ≈ 0.66) or n > 1 for dielectrics.`} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {mode === 'freqToWave' ? (
          <>
            <label className="space-y-1"><span className="text-slate-500">Frequency</span><input type="number" step="any" value={freq} onChange={(e) => setFreq(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Unit</span><select value={freqUnit} onChange={(e) => setFreqUnit(e.target.value as FreqUnit)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['Hz', 'kHz', 'MHz', 'GHz'].map((u) => <option key={u}>{u}</option>)}</select></label>
          </>
        ) : (
          <>
            <label className="space-y-1"><span className="text-slate-500">Wavelength</span><input type="number" step="any" value={wave} onChange={(e) => setWave(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Unit</span><select value={lenUnit} onChange={(e) => setLenUnit(e.target.value as LenUnit)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['mm', 'cm', 'm', 'km', 'in', 'ft'].map((u) => <option key={u}>{u}</option>)}</select></label>
          </>
        )}
        <label className="space-y-1"><span className="text-slate-500">Velocity Factor (0–1]</span><input type="number" step="0.01" value={vf} onChange={(e) => setVf(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Refractive Index (≥1)</span><input type="number" step="0.01" value={nIdx} onChange={(e) => setNIdx(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>

      {mode === 'freqToWave' ? (
        !f2w.ok ? <div className="text-rose-600">{f2w.error}</div> : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-base font-bold">{f2w.wavelengthMeters.toPrecision(6)} m</div><div className="text-slate-500 font-sans">Wavelength (m)</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-base font-bold">{f2w.wavelengthCm.toPrecision(6)} cm</div><div className="text-slate-500 font-sans">Wavelength (cm)</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-base font-bold">{f2w.halfWaveMeters.toPrecision(5)} m</div><div className="text-slate-500 font-sans">Half-Wave (λ/2)</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-base font-bold">{f2w.quarterWaveMeters.toPrecision(5)} m</div><div className="text-slate-500 font-sans">Quarter-Wave (λ/4)</div></div>
          </div>
        )
      ) : (
        !w2f.ok ? <div className="text-rose-600">{w2f.error}</div> : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-base font-bold">{w2f.frequencyHz.toPrecision(6)} Hz</div><div className="text-slate-500 font-sans">Hertz</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-base font-bold">{w2f.frequencyKHz.toPrecision(6)} kHz</div><div className="text-slate-500 font-sans">Kilohertz</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-base font-bold">{w2f.frequencyMHz.toPrecision(6)} MHz</div><div className="text-slate-500 font-sans">Megahertz</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-base font-bold">{w2f.frequencyGHz.toPrecision(6)} GHz</div><div className="text-slate-500 font-sans">Gigahertz</div></div>
          </div>
        )
      )}
    </div>
  );
};

const LinkBudgetTool: React.FC = () => {
  const [p, setP] = useState({txPowerDbm: 20, txAntennaGainDbi: 6, txCableLossDb: 1.5, pathLossDb: 112, miscLossDb: 3, rxAntennaGainDbi: 6, rxCableLossDb: 1.5, rxSensitivityDbm: -95});
  const res = useMemo(() => calcRadioLinkBudget(p), [p]);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Ideal link budget planning tool (P_rx = P_tx + G_tx - L_tx - FSPL - L_misc + G_rx - L_rx). Always allocate practical fade margin for terrain, multipath, and rain attenuation." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(Object.keys(p) as Array<keyof typeof p>).map((key) => (
          <label key={key} className="space-y-1">
            <span className="text-slate-500">{key}</span>
            <input type="number" step="any" value={p[key]} onChange={(e) => setP({...p, [key]: Number(e.target.value)})} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        ))}
      </div>
      {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.eirpDbm} dBm</div><div className="text-slate-500 font-sans">EIRP</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.receivedSignalDbm} dBm</div><div className="text-slate-500 font-sans">Received Power (P_rx)</div></div>
          <div className={`rounded-xl border p-3 ${res.viable ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30' : 'border-rose-300 bg-rose-50 dark:bg-rose-950/30'}`}><div className="text-lg font-bold">{res.fadeMarginDb} dB</div><div className="font-sans">Fade Margin ({res.viable ? 'Above Sensitivity' : 'Below Sensitivity'})</div></div>
        </div>
      )}
    </div>
  );
};

const FsplTool: React.FC = () => {
  const [dist, setDist] = useState(5);
  const [unit, setUnit] = useState<'m' | 'km'>('km');
  const [freq, setFreq] = useState(2.4);
  const [freqUnit, setFreqUnit] = useState<FreqUnit>('GHz');
  const res = useMemo(() => calcFreeSpacePathLoss({distance: dist, distanceUnit: unit, frequency: freq, freqUnit}), [dist, unit, freq, freqUnit]);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Assumes unobstructed line-of-sight vacuum/free space with isotropic radiators: FSPL = 20·log10(4π·d·f / c)." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Distance</span><input type="number" step="any" value={dist} onChange={(e) => setDist(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Dist Unit</span><select value={unit} onChange={(e) => setUnit(e.target.value as 'm' | 'km')} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="m">m</option><option value="km">km</option></select></label>
        <label className="space-y-1"><span className="text-slate-500">Frequency</span><input type="number" step="any" value={freq} onChange={(e) => setFreq(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Freq Unit</span><select value={freqUnit} onChange={(e) => setFreqUnit(e.target.value as FreqUnit)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['Hz', 'kHz', 'MHz', 'GHz'].map((u) => <option key={u}>{u}</option>)}</select></label>
      </div>
      {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-4 font-mono">
          <div className="text-2xl font-bold text-blue-700 dark:text-blue-300">{res.fsplDb} dB</div>
          <div className="text-slate-600 dark:text-slate-400 font-sans mt-1">Free Space Path Loss at {res.distanceMeters} m</div>
        </div>
      )}
    </div>
  );
};

const AntennaLengthTool: React.FC = () => {
  const [freqMHz, setFreqMHz] = useState(146.0);
  const [vf, setVf] = useState(0.95);
  const res = useMemo(() => calcAntennaLengths({frequencyMHz: freqMHz, velocityFactor: vf}), [freqMHz, vf]);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Theoretical initial element lengths (default end-effect factor 0.95 for bare wire dipoles). Practical impedance tuning requires an SWR analyser or VNA." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Center Frequency (MHz)</span><input type="number" step="any" value={freqMHz} onChange={(e) => setFreqMHz(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Velocity / End-Effect Factor (0.01–1.0)</span><input type="number" step="0.01" value={vf} onChange={(e) => setVf(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.quarterWaveMonopoleM} m</div><div className="text-slate-500 font-sans">1/4-Wave ({res.quarterWaveMonopoleCm} cm)</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.halfWaveDipoleM} m</div><div className="text-slate-500 font-sans">1/2-Wave Total ({res.halfWaveDipoleFt} ft)</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.halfWaveArmM} m</div><div className="text-slate-500 font-sans">Each Dipole Leg (λ/4)</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.fullWaveM} m</div><div className="text-slate-500 font-sans">Full-Wave Loop</div></div>
        </div>
      )}
    </div>
  );
};

const RfPowerTool: React.FC = () => {
  const [val, setVal] = useState(20);
  const [unit, setUnit] = useState<RfPowerUnit>('dBm');
  const res = useMemo(() => convertRfPower(val, unit), [val, unit]);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Formulas: dBm = 10·log10(P_mW) · dBW = dBm − 30 · 0 dBm = 1 mW. Linear W and mW inputs must be strictly > 0." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Power Value</span><input type="number" step="any" value={val} onChange={(e) => setVal(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Unit</span><select value={unit} onChange={(e) => setUnit(e.target.value as RfPowerUnit)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['dBm', 'dBW', 'mW', 'W'].map((u) => <option key={u}>{u}</option>)}</select></label>
      </div>
      {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.dBm.toFixed(3)} dBm</div><div className="text-slate-500 font-sans">Decibel-milliwatts</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.dBW.toFixed(3)} dBW</div><div className="text-slate-500 font-sans">Decibel-watts</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.milliwatts.toPrecision(5)} mW</div><div className="text-slate-500 font-sans">Milliwatts</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.watts.toPrecision(5)} W</div><div className="text-slate-500 font-sans">Watts</div></div>
        </div>
      )}
    </div>
  );
};

const ChannelPlannerTool: React.FC = () => {
  const [startMHz, setStartMHz] = useState(446.0);
  const [endMHz, setEndMHz] = useState(446.2);
  const [spacingKHz, setSpacingKHz] = useState(12.5);
  const [bwKHz, setBwKHz] = useState(12.5);
  const res = useMemo(() => planRadioChannels({startMHz, endMHz, channelSpacingKHz: spacingKHz, channelBandwidthKHz: bwKHz}), [startMHz, endMHz, spacingKHz, bwKHz]);
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Band Start (MHz)</span><input type="number" step="any" value={startMHz} onChange={(e) => setStartMHz(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Band End (MHz)</span><input type="number" step="any" value={endMHz} onChange={(e) => setEndMHz(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Step Spacing (kHz)</span><input type="number" step="any" value={spacingKHz} onChange={(e) => setSpacingKHz(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Occupied BW (kHz)</span><input type="number" step="any" value={bwKHz} onChange={(e) => setBwKHz(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span><strong>{res.channels.length}</strong> channels · Overlaps: <strong className={res.overlapCount ? 'text-rose-600' : 'text-emerald-600'}>{res.overlapCount}</strong> · Out-of-band edges: <strong>{res.outOfBandCount}</strong></span>
            <button type="button" onClick={() => downloadText(buildCsv(['Ch', 'Center MHz', 'Low MHz', 'High MHz', 'Overlap', 'OutOfBand'], res.channels.map((c) => [c.channelNumber, c.centerMHz, c.lowEdgeMHz, c.highEdgeMHz, c.overlapsPrevious, c.exceedsBand])), 'radio-channels.csv', 'text/csv')} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3 h-3" /> Export CSV</button>
          </div>
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left border-collapse font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-sans"><th className="py-1.5 pr-3">Ch</th><th className="py-1.5 pr-3">Center (MHz)</th><th className="py-1.5 pr-3">Lower Edge</th><th className="py-1.5 pr-3">Upper Edge</th><th className="py-1.5">Flag</th></tr></thead>
              <tbody>
                {res.channels.map((c) => (
                  <tr key={c.channelNumber} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-1 pr-3">{c.channelNumber}</td>
                    <td className="py-1 pr-3">{c.centerMHz}</td>
                    <td className="py-1 pr-3">{c.lowEdgeMHz}</td>
                    <td className="py-1 pr-3">{c.highEdgeMHz}</td>
                    <td className="py-1 font-sans">{c.overlapsPrevious ? 'Overlap' : c.exceedsBand ? 'Band Edge' : 'OK'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

const BandReferenceTool: React.FC = () => {
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('All');
  const filtered = DEFAULT_FREQUENCY_BANDS.filter(
    (b) => (region === 'All' || b.region === region) && (!q.trim() || b.designation.toLowerCase().includes(q.toLowerCase()) || b.notes.toLowerCase().includes(q.toLowerCase()))
  );
  return (
    <div className="space-y-3 text-xs">
      <SuiteNotice text="Allocations vary by national telecom regulator. Verify local licensing rules before transmitting." />
      <div className="flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search frequency bands..." className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        <select value={region} onChange={(e) => setRegion(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
          <option>All</option><option>ITU Global</option><option>Region 1 (EMEA)</option><option>Region 2 (Americas)</option><option>Region 3 (APAC)</option>
        </select>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto p-3">
        <table className="w-full text-left border-collapse">
          <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-2 pr-3">Designation</th><th className="py-2 pr-3">Range (MHz)</th><th className="py-2 pr-3">Region</th><th className="py-2 pr-3">Notes</th><th className="py-2">Updated</th></tr></thead>
          <tbody>
            {filtered.map((b) => (
              <tr key={b.id} className="border-b border-slate-100 dark:border-slate-800">
                <td className="py-2 pr-3 font-semibold">{b.designation}</td>
                <td className="py-2 pr-3 font-mono">{b.minMHz} – {b.maxMHz}</td>
                <td className="py-2 pr-3">{b.region}</td>
                <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{b.notes}</td>
                <td className="py-2 font-mono text-slate-400">{b.updatedAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const AudioToneTool: React.FC = () => {
  const [freq, setFreq] = useState(1000);
  const [dur, setDur] = useState(1.5);
  const [wf, setWf] = useState<ToneWaveform>('sine');
  const stopRef = useRef<(() => void) | null>(null);
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Frequency (20–20000 Hz)</span><input type="number" value={freq} onChange={(e) => setFreq(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Duration (sec)</span><input type="number" step="0.1" value={dur} onChange={(e) => setDur(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Waveform</span><select value={wf} onChange={(e) => setWf(e.target.value as ToneWaveform)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['sine', 'square', 'triangle', 'sawtooth'].map((w) => <option key={w}>{w}</option>)}</select></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => { stopRef.current?.(); stopRef.current = playPcmBuffer(synthesizeToneSamples({freqHz: freq, durationSec: dur, waveform: wf}), 22050); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><Play className="w-3.5 h-3.5" /> Play Tone</button>
        <button type="button" onClick={() => stopRef.current?.()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Square className="w-3.5 h-3.5" /> Stop</button>
        <button type="button" onClick={() => { const wav = encodeWavPcm16(synthesizeToneSamples({freqHz: freq, durationSec: dur, waveform: wf}), 22050); downloadBlob(new Blob([wav as BlobPart], {type: 'audio/wav'}), `tone-${freq}hz.wav`); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export WAV</button>
      </div>
    </div>
  );
};

const DtmfGeneratorTool: React.FC = () => {
  const [seq, setSeq] = useState('1234*0#');
  const keys = ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'];
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-4 gap-2 max-w-xs">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setSeq((prev) => prev + k);
              const {samples, sampleRate} = synthesizeDtmfSequence(k, 160, 20);
              playPcmBuffer(samples, sampleRate);
            }}
            className="h-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-base font-bold hover:bg-blue-50 dark:hover:bg-blue-950/40"
          >
            {k}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <input value={seq} onChange={(e) => setSeq(e.target.value.toUpperCase())} className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
        <button type="button" onClick={() => { const {samples, sampleRate} = synthesizeDtmfSequence(seq); playPcmBuffer(samples, sampleRate); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Play Sequence</button>
        <button type="button" onClick={() => { const {samples, sampleRate} = synthesizeDtmfSequence(seq); const wav = encodeWavPcm16(samples, sampleRate); downloadBlob(new Blob([wav as BlobPart], {type: 'audio/wav'}), 'dtmf-sequence.wav'); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export WAV</button>
      </div>
    </div>
  );
};

const DtmfDecoderTool: React.FC = () => {
  const {showToast} = useApp();
  const [result, setResult] = useState<{decoded: string; detections: Array<{timeSec: number; symbol: string; confidencePct: number; status: string}>} | null>(null);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Decodes recorded WAV/MP3/OGG audio using an 8-bin ITU Goertzel DTMF filter bank. Noisy or distorted clips are reported with '?' ambiguous markers rather than guessed." />
      <div className="flex flex-wrap gap-3 items-center">
        <label className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer">
          <Upload className="w-3.5 h-3.5" /> Import Audio File
          <input
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const {samples, sampleRate} = await decodeUploadedAudioFile(f);
                setResult(decodeDtmfGoertzel(samples, sampleRate));
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Audio decode failed.', 'error');
              }
            }}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            const {samples, sampleRate} = synthesizeDtmfSequence('911*42#');
            setResult(decodeDtmfGoertzel(samples, sampleRate));
          }}
          className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700"
        >
          Self-Test Synthesised 911*42#
        </button>
      </div>
      {result && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Decoded Sequence: <span className="font-mono text-base text-blue-600">{result.decoded || 'No DTMF tones detected'}</span></div>
          {result.detections.map((d, i) => (
            <div key={i} className="font-mono text-slate-600 dark:text-slate-300">
              t={d.timeSec}s · Symbol <strong>{d.symbol}</strong> · Confidence {d.confidencePct}% ({d.status})
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const MorseTransmitterTool: React.FC = () => {
  const [text, setText] = useState('CQ CQ DE TEST K');
  const [wpm, setWpm] = useState(18);
  const [toneHz, setToneHz] = useState(700);
  const encoded = useMemo(() => encodeMorseText(text), [text]);
  return (
    <div className="space-y-4 text-xs">
      <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Speed (WPM 5–45)</span><input type="number" min={5} max={45} value={wpm} onChange={(e) => setWpm(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Audio Pitch (Hz)</span><input type="number" min={300} max={2500} value={toneHz} onChange={(e) => setToneHz(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-sm">{encoded.morse || '—'}</div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => { const {samples, sampleRate} = synthesizeMorseAudio({text, wpm, toneHz}); playPcmBuffer(samples, sampleRate); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold"><Play className="w-3.5 h-3.5 inline mr-1" /> Play Morse Audio</button>
        <button type="button" onClick={() => { const {samples, sampleRate} = synthesizeMorseAudio({text, wpm, toneHz}); downloadBlob(new Blob([encodeWavPcm16(samples, sampleRate) as BlobPart], {type: 'audio/wav'}), 'morse-cw.wav'); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export WAV</button>
      </div>
    </div>
  );
};

const MorseDecoderTool: React.FC = () => {
  const {showToast} = useApp();
  const [toneHz, setToneHz] = useState(700);
  const [dotMs, setDotMs] = useState(0);
  const [decoded, setDecoded] = useState<{morse: string; text: string; estimatedDotMs: number} | null>(null);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Decodes recorded CW/Morse audio via Goertzel tone envelope tracking. Set Dot ms = 0 for auto-estimation; uncertain sequences are shown as '?' and remain editable." />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Center Pitch Hz (0 for wideband)</span><input type="number" value={toneHz} onChange={(e) => setToneHz(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Manual Dot Length ms (0 = Auto)</span><input type="number" value={dotMs} onChange={(e) => setDotMs(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer">
          <Upload className="w-3.5 h-3.5" /> Import Morse Audio
          <input
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const {samples, sampleRate} = await decodeUploadedAudioFile(f);
                setDecoded(decodeMorseAudioSamples({samples, sampleRate, dotMs: dotMs || undefined, toneHz: toneHz || undefined}));
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Audio decode failed.', 'error');
              }
            }}
          />
        </label>
        <button type="button" onClick={() => { const {samples, sampleRate} = synthesizeMorseAudio({text: 'HELLO RADIO', wpm: 18, toneHz: 700}); setDecoded(decodeMorseAudioSamples({samples, sampleRate, toneHz: 700})); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Self-Test Synthesised CW</button>
      </div>
      {decoded && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div>Estimated dot unit: <strong className="font-mono">{decoded.estimatedDotMs} ms</strong></div>
          <div className="font-mono text-slate-500">Morse: {decoded.morse}</div>
          <input value={decoded.text} onChange={(e) => setDecoded({...decoded, text: e.target.value})} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono font-bold" />
        </div>
      )}
    </div>
  );
};

const TelecomDashboardTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const [counts, setCounts] = useState({sims: 0, recharges: 0, complaints: 0, outages: 0, signals: 0, templates: 0});
  React.useEffect(() => {
    Promise.all([dbGetAll('contacts'), dbGetAll('finance'), dbGetAll('business'), dbGetAll('environment'), dbGetAll('notes')]).then(([c, f, b, e, n]) => {
      const k = (arr: Array<{kind?: string}>, kind: string) => arr.filter((x) => x.kind === kind).length;
      setCounts({
        sims: k(c, 'b16_tel_sim'),
        recharges: k(f, 'b16_tel_recharge'),
        complaints: k(b, 'b16_tel_complaint'),
        outages: k(e, 'b16_tel_outage'),
        signals: k(e, 'b16_tel_signal'),
        templates: k(n, 'b16_tel_sms_tpl'),
      });
    });
  }, []);
  const shortcuts = [
    ['b16-1501-phone-number-normaliser', 'Phone Normaliser'],
    ['b16-1507-data-recharge-expiry-tracker', 'Recharge Expiry'],
    ['b16-1514-radio-link-budget-calculator', 'RF Link Budget'],
    ['b16-1521-dtmf-tone-generator', 'DTMF Keypad'],
    ['b16-1523-morse-code-audio-transmitter', 'Morse Transmitter'],
  ];
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {Object.entries(counts).map(([label, val]) => (
          <div key={label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-xl font-bold font-mono">{val}</div>
            <div className="capitalize text-slate-500">{label}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {shortcuts.map(([id, label]) => (
          <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 font-medium inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-blue-600" /> {label}
          </button>
        ))}
      </div>
    </div>
  );
};

export function renderBatch16TelecomPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!['b16-1512', 'b16-1513', 'b16-1514', 'b16-1515', 'b16-1516', 'b16-1517', 'b16-1518', 'b16-1519', 'b16-1520', 'b16-1521', 'b16-1522', 'b16-1523', 'b16-1524', 'b16-1525'].includes(k)) return null;
  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b16-1512' && <RfWaveTool mode="freqToWave" />}
      {k === 'b16-1513' && <RfWaveTool mode="waveToFreq" />}
      {k === 'b16-1514' && <LinkBudgetTool />}
      {k === 'b16-1515' && <FsplTool />}
      {k === 'b16-1516' && <AntennaLengthTool />}
      {k === 'b16-1517' && <RfPowerTool />}
      {k === 'b16-1518' && <ChannelPlannerTool />}
      {k === 'b16-1519' && <BandReferenceTool />}
      {k === 'b16-1520' && <AudioToneTool />}
      {k === 'b16-1521' && <DtmfGeneratorTool />}
      {k === 'b16-1522' && <DtmfDecoderTool />}
      {k === 'b16-1523' && <MorseTransmitterTool />}
      {k === 'b16-1524' && <MorseDecoderTool />}
      {k === 'b16-1525' && <TelecomDashboardTool onOpenTool={props.onOpenTool} />}
    </ToolShell>
  );
}
