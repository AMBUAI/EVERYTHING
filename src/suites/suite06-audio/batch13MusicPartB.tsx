import React, {useEffect, useMemo, useRef, useState} from 'react';
import {AlertCircle, Mic, MicOff, Play, Square, Trash2, Volume2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  buildChordNotes,
  buildMusicXmlDocument,
  detectPitchFromPcmBuffer,
  estimateStringTension,
  frequencyToNoteInfo,
  getScaleNotes,
  INSTRUMENT_TUNINGS,
  makeMusicId,
  midiToFrequencyHz,
  midiToNoteName,
  MUSIC_SCALES,
  NOTE_SHARPS,
  noteNameToSemitone,
  noteToMidi,
  playFrequenciesWebAudio,
} from './batch13MusicTheoryEngines';

// #1214 Guitar Fretboard Explorer
const GuitarFretboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const guitarTunings = INSTRUMENT_TUNINGS.filter((t) => t.id.startsWith('guitar_'));
  const [tuningId, setTuningId] = useState('guitar_std');
  const [root, setRoot] = useState('E');
  const [scaleId, setScaleId] = useState('minor_pent');
  const [maxFrets, setMaxFrets] = useState(15);

  const tuning = useMemo(() => guitarTunings.find((t) => t.id === tuningId) || guitarTunings[0], [tuningId]);
  const scaleInfo = useMemo(() => getScaleNotes(root, scaleId), [root, scaleId]);
  const rootPc = noteNameToSemitone(root) ?? 0;

  // Display top-to-bottom from 1st string (high) to 6th string (low)
  const displayStrings = useMemo(() => [...tuning.strings].reverse(), [tuning]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Interactive 6-string fretboard highlighting scale degrees and root notes across Standard, Drop D, DADGAD, and Open G tunings. Click any fret to audition its exact pitch."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block font-medium mb-1">Tuning</label>
            <select value={tuningId} onChange={(e) => setTuningId(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {guitarTunings.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Scale Root</label>
            <select value={root} onChange={(e) => setRoot(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {NOTE_SHARPS.map((n) => <option key={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Scale Overlay</label>
            <select value={scaleId} onChange={(e) => setScaleId(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {MUSIC_SCALES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Frets Shown</label>
            <select value={maxFrets} onChange={(e) => setMaxFrets(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              <option value={12}>0 – 12 frets</option><option value={15}>0 – 15 frets</option><option value={24}>0 – 24 frets</option>
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
          <div className="min-w-[720px] space-y-1.5 font-mono">
            <div className="flex text-[10px] text-slate-400">
              <span className="w-16 shrink-0">String</span>
              {Array.from({length: maxFrets + 1}, (_, f) => (
                <span key={f} className="flex-1 text-center">{f}{[3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(f) ? '•' : ''}</span>
              ))}
            </div>
            {displayStrings.map((st, sIdx) => {
              const openMidi = noteToMidi(st.note, st.octave) ?? 40;
              return (
                <div key={`${st.name}-${sIdx}`} className="flex items-center gap-0.5">
                  <span className="w-16 shrink-0 text-[11px] font-bold">{st.note}{st.octave}</span>
                  {Array.from({length: maxFrets + 1}, (_, f) => {
                    const midi = openMidi + f;
                    const pc = midi % 12;
                    const inScale = scaleInfo.semitones.includes(pc);
                    const isRoot = pc === rootPc;
                    const noteName = midiToNoteName(midi).note;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => playFrequenciesWebAudio([midiToFrequencyHz(midi)], 0.55, 'triangle')}
                        className={`flex-1 h-7 rounded text-[10px] font-bold border transition-colors ${isRoot ? 'bg-amber-500 text-white border-transparent' : inScale ? 'bg-blue-600 text-white border-transparent' : 'border-slate-200 dark:border-slate-800 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'} ${f === 0 ? 'border-r-2 border-r-slate-500' : ''}`}
                      >
                        {noteName}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1215 Guitar Chord Diagram Builder
interface SavedChordDiagram {
  id: string;
  kind: 'b13_chord_diagram';
  name: string;
  baseFret: number;
  frets: number[]; // -1 = mute, 0 = open, 1..5 relative fret
}

const GuitarChordDiagramBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [name, setName] = useState('C Major');
  const [baseFret, setBaseFret] = useState(1);
  const [frets, setFrets] = useState<number[]>([-1, 3, 2, 0, 1, 0]);
  const [saved, setSaved] = useState<SavedChordDiagram[]>([]);

  useEffect(() => {
    dbGetAll<SavedChordDiagram>('toolState').then((all) => setSaved(all.filter((x) => x.kind === 'b13_chord_diagram')));
  }, []);

  const setStringFret = (strIdx: number, relFret: number) => {
    setFrets((prev) => prev.map((v, i) => (i === strIdx ? relFret : v)));
  };

  const saveDiagram = async () => {
    if (!name.trim()) return;
    const item: SavedChordDiagram = {id: makeMusicId('chordsvg'), kind: 'b13_chord_diagram', name: name.trim(), baseFret, frets};
    await dbPut('toolState', item);
    setSaved((p) => [item, ...p]);
  };

  const exportPng = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 400; c.height = 460;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 400, 460);
      ctx.drawImage(img, 0, 0, 400, 460);
      c.toBlob((b) => b && downloadBlob(b, `${name.toLowerCase().replace(/\s+/g, '-')}-chord.png`));
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Click fret cells or Mute/Open buttons to craft custom guitar chord charts, save to your local library, and export SVG or PNG.">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label>Chord Title<input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" /></label>
            <label>Starting Fret<input type="number" min={1} max={15} value={baseFret} onChange={(e) => setBaseFret(Math.max(1, Math.min(15, Number(e.target.value) || 1)))} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="space-y-1.5 font-mono">
            {['6 (E)', '5 (A)', '4 (D)', '3 (G)', '2 (B)', '1 (e)'].map((lbl, idx) => (
              <div key={lbl} className="flex items-center gap-1.5">
                <span className="w-12">{lbl}</span>
                {[-1, 0, 1, 2, 3, 4, 5].map((f) => (
                  <button key={f} type="button" onClick={() => setStringFret(idx, f)} className={`flex-1 h-8 rounded border ${frets[idx] === f ? 'bg-blue-600 text-white border-transparent' : 'border-slate-200 dark:border-slate-800'}`}>
                    {f === -1 ? 'X' : f === 0 ? 'O' : f + baseFret - 1}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={saveDiagram} className="h-9 px-3.5 rounded-lg bg-blue-600 text-white font-semibold">Save to Library</button>
            <button type="button" onClick={() => svgRef.current && downloadText(svgRef.current.outerHTML, 'chord-diagram.svg', 'image/svg+xml')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">SVG</button>
            <button type="button" onClick={exportPng} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">PNG</button>
          </div>
          {saved.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-bold">Saved Diagrams ({saved.length})</div>
              <div className="flex flex-wrap gap-1.5">
                {saved.map((d) => (
                  <div key={d.id} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-800">
                    <button type="button" onClick={() => { setName(d.name); setBaseFret(d.baseFret); setFrets(d.frets); }} className="font-semibold hover:text-blue-600">{d.name}</button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', d.id); setSaved((p) => p.filter((x) => x.id !== d.id)); }} className="text-rose-500">×</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex justify-center items-center">
          <svg ref={svgRef} viewBox="0 0 200 230" className="w-56 h-auto bg-white rounded-lg border border-slate-200">
            <text x="100" y="24" textAnchor="middle" fontSize="16" fontWeight="700" fill="#0f172a">{name || 'Chord'}</text>
            {baseFret > 1 && <text x="20" y="76" fontSize="11" fontWeight="700" fill="#475569">{baseFret}fr</text>}
            <line x1="40" y1="54" x2="160" y2="54" stroke="#0f172a" strokeWidth={baseFret === 1 ? 4 : 1.5} />
            {[1, 2, 3, 4, 5].map((r) => (
              <line key={r} x1="40" y1={54 + r * 30} x2="160" y2={54 + r * 30} stroke="#64748b" strokeWidth="1.2" />
            ))}
            {[0, 1, 2, 3, 4, 5].map((c) => {
              const x = 40 + c * 24;
              const f = frets[c];
              return (
                <g key={c}>
                  <line x1={x} y1="54" x2={x} y2="204" stroke="#334155" strokeWidth="1.2" />
                  {f === -1 && <text x={x} y="46" textAnchor="middle" fontSize="12" fontWeight="700" fill="#dc2626">X</text>}
                  {f === 0 && <circle cx={x} cy="42" r="4" fill="none" stroke="#16a34a" strokeWidth="1.8" />}
                  {f > 0 && <circle cx={x} cy={54 + (f - 0.5) * 30} r="7.5" fill="#2563eb" />}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </ToolShell>
  );
};

// #1216 Guitar Tuning Reference
const TuningReferenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [tuningId, setTuningId] = useState(INSTRUMENT_TUNINGS[0].id);
  const [a4, setA4] = useState(440);
  const active = useMemo(() => INSTRUMENT_TUNINGS.find((t) => t.id === tuningId) || INSTRUMENT_TUNINGS[0], [tuningId]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Pure Web Audio tuning reference tones for guitar, bass, ukulele, and violin tunings.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
          <span>Generates pure ear-reference tones only (not microphone pitch sensing).</span>
          {onOpenTool && (
            <button type="button" onClick={() => onOpenTool('b13-1222-audio-pitch-detector')} className="underline font-semibold whitespace-nowrap">
              Open Mic Pitch Detector (#1222)
            </button>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
          <select value={tuningId} onChange={(e) => setTuningId(e.target.value)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium">
            {INSTRUMENT_TUNINGS.map((t) => <option key={t.id} value={t.id}>{t.label} ({t.instrument})</option>)}
          </select>
          <label className="font-mono">A4 Ref: <input type="number" value={a4} onChange={(e) => setA4(Number(e.target.value) || 440)} className="w-20 h-9 px-2 ml-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /> Hz</label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {active.strings.map((st) => {
            const m = noteToMidi(st.note, st.octave) ?? 40;
            const hz = midiToFrequencyHz(m, a4);
            return (
              <div key={st.name} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between">
                <div>
                  <div className="font-bold text-sm">{st.name}</div>
                  <div className="font-mono text-slate-500 mt-0.5">{st.note}{st.octave} · {hz.toFixed(2)} Hz</div>
                </div>
                <button type="button" onClick={() => playFrequenciesWebAudio([hz], 1.8, 'sine')} className="h-9 px-3.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5" /> Play
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #1217 Guitar String Tension Estimator
const StringTensionEstimatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [scaleIn, setScaleIn] = useState('25.5');
  const [tuningId, setTuningId] = useState('guitar_std');
  const baseTuning = useMemo(() => INSTRUMENT_TUNINGS.find((t) => t.id === tuningId) || INSTRUMENT_TUNINGS[0], [tuningId]);
  const [gauges, setGauges] = useState<string[]>(baseTuning.strings.map((s) => s.gaugeIn.toFixed(3)));

  useEffect(() => {
    setScaleIn(String(baseTuning.scaleLengthIn));
    setGauges(baseTuning.strings.map((s) => s.gaugeIn.toFixed(3)));
  }, [baseTuning]);

  const rows = useMemo(() => {
    const L = Math.max(10, Number(scaleIn) || 25.5);
    return baseTuning.strings.map((st, idx) => {
      const m = noteToMidi(st.note, st.octave) ?? 40;
      const hz = midiToFrequencyHz(m, 440);
      const gIn = Math.max(0.004, Number(gauges[idx]) || st.gaugeIn);
      const est = estimateStringTension({scaleLengthInches: L, gaugeInches: gIn, frequencyHz: hz, wound: st.wound});
      return {...st, hz, gIn, ...est};
    });
  }, [baseTuning, scaleIn, gauges]);

  const totalLbs = rows.reduce((a, b) => a + b.tensionLbs, 0);
  const totalKg = rows.reduce((a, b) => a + b.tensionKg, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses the Mersenne vibrating-string equation T = (μ·(2Lf)²)/g with nominal steel/nickel-wound density assumptions.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Approximate engineering estimate assuming standard steel/nickel-plated wound linear densities; exact string tensions depend on specific core-to-wrap ratios and alloy specifications.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
          <select value={tuningId} onChange={(e) => setTuningId(e.target.value)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {INSTRUMENT_TUNINGS.filter((t) => t.id.startsWith('guitar') || t.id.startsWith('bass')).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <label className="font-mono">Scale Length (in): <input type="number" step="0.1" value={scaleIn} onChange={(e) => setScaleIn(e.target.value)} className="w-24 h-9 px-2 ml-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="font-mono font-bold text-sm tabular-nums">Total Neck Tension: {totalLbs.toFixed(1)} lbs ({totalKg.toFixed(1)} kg)</div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2.5 px-3">String</th><th className="py-2.5 px-3">Pitch (Hz)</th><th className="py-2.5 px-3">Gauge (in)</th><th className="py-2.5 px-3">Type</th><th className="py-2.5 px-3">Tension (lbs)</th><th className="py-2.5 px-3">Tension (kg)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {rows.map((r, i) => (
                <tr key={r.name}>
                  <td className="py-2 px-3 font-sans font-semibold">{r.name}</td>
                  <td className="py-2 px-3 tabular-nums">{r.note}{r.octave} ({r.hz.toFixed(1)})</td>
                  <td className="py-2 px-3"><input type="number" step="0.001" value={gauges[i] || ''} onChange={(e) => setGauges((p) => p.map((x, j) => (j === i ? e.target.value : x)))} className="w-20 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></td>
                  <td className="py-2 px-3 font-sans">{r.wound ? 'Wound' : 'Plain'}</td>
                  <td className="py-2 px-3 font-bold tabular-nums">{r.tensionLbs.toFixed(2)} lb</td>
                  <td className="py-2 px-3 tabular-nums">{r.tensionKg.toFixed(2)} kg</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// Shared Mini Keyboard SVG/Interactive Buttons (C3..B5)
const PianoKeyboardWidget: React.FC<{
  startOctave?: number;
  octaveCount?: number;
  highlightedMidis?: number[];
  onPressMidi: (midi: number) => void;
}> = ({startOctave = 3, octaveCount = 3, highlightedMidis = [], onPressMidi}) => {
  const keys = useMemo(() => {
    const start = (startOctave + 1) * 12;
    const total = octaveCount * 12;
    return Array.from({length: total + 1}, (_, i) => {
      const midi = start + i;
      const pc = midi % 12;
      const isBlack = [1, 3, 6, 8, 10].includes(pc);
      return {midi, pc, isBlack, label: midiToNoteName(midi).label};
    });
  }, [startOctave, octaveCount]);

  const whiteKeys = keys.filter((k) => !k.isBlack);

  return (
    <div className="relative flex select-none overflow-x-auto pb-2">
      {whiteKeys.map((wk) => {
        const hl = highlightedMidis.includes(wk.midi);
        const blackAfter = keys.find((k) => k.midi === wk.midi + 1 && k.isBlack);
        const bHl = blackAfter ? highlightedMidis.includes(blackAfter.midi) : false;
        return (
          <div key={wk.midi} className="relative shrink-0">
            <button
              type="button"
              onClick={() => onPressMidi(wk.midi)}
              className={`w-10 h-36 border border-slate-300 dark:border-slate-700 rounded-b-lg flex flex-col justify-end items-center pb-2 text-[10px] font-mono ${hl ? 'bg-blue-600 text-white font-bold' : 'bg-white dark:bg-slate-100 text-slate-700 hover:bg-slate-100'}`}
            >
              {wk.label}
            </button>
            {blackAfter && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onPressMidi(blackAfter.midi); }}
                className={`absolute top-0 -right-3 z-10 w-6 h-22 rounded-b-md border border-slate-800 text-[9px] font-mono flex flex-col justify-end items-center pb-1.5 ${bHl ? 'bg-amber-500 text-white font-bold' : 'bg-slate-900 text-slate-200 hover:bg-slate-700'}`}
              >
                {blackAfter.label.replace(/\d/, '')}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};

// #1218 Piano Keyboard Note Explorer
const PianoKeyboardExplorerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [root, setRoot] = useState('C');
  const [scaleId, setScaleId] = useState('major');
  const [lastPlayed, setLastPlayed] = useState('C4 (261.63 Hz)');

  const scale = useMemo(() => getScaleNotes(root, scaleId), [root, scaleId]);
  const highlighted = useMemo(() => {
    const out: number[] = [];
    for (let m = 48; m <= 84; m++) {
      if (scale.semitones.includes(m % 12)) out.push(m);
    }
    return out;
  }, [scale]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Playable 3-octave Web Audio piano keyboard highlighting scale tones across C3–C6.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
          <div className="flex flex-wrap gap-2">
            <select value={root} onChange={(e) => setRoot(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {NOTE_SHARPS.map((n) => <option key={n}>{n}</option>)}
            </select>
            <select value={scaleId} onChange={(e) => setScaleId(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {MUSIC_SCALES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="font-mono font-bold">Last Note: {lastPlayed}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <PianoKeyboardWidget
            startOctave={3}
            octaveCount={3}
            highlightedMidis={highlighted}
            onPressMidi={(midi) => {
              const hz = midiToFrequencyHz(midi);
              playFrequenciesWebAudio([hz], 0.55, 'triangle');
              setLastPlayed(`${midiToNoteName(midi).label} (${hz.toFixed(2)} Hz)`);
            }}
          />
        </div>
      </div>
    </ToolShell>
  );
};

// #1219 Piano Chord Practice Tool
const PRACTICE_CHORDS = [
  {root: 'C', id: 'maj'}, {root: 'F', id: 'maj'}, {root: 'G', id: 'maj'}, {root: 'A', id: 'min'},
  {root: 'D', id: 'min'}, {root: 'E', id: 'min'}, {root: 'G', id: '7'}, {root: 'C', id: 'maj7'}, {root: 'D', id: 'm7'},
];

const PianoChordPracticeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [targetIdx, setTargetIdx] = useState(0);
  const [pickedMidis, setPickedMidis] = useState<number[]>([]);
  const [feedback, setFeedback] = useState('');
  const [score, setScore] = useState({correct: 0, attempts: 0});

  const target = useMemo(() => buildChordNotes(PRACTICE_CHORDS[targetIdx].root, PRACTICE_CHORDS[targetIdx].id, 4), [targetIdx]);

  const checkAnswer = async () => {
    const targetPcs = new Set(target.semitones);
    const pickedPcs = new Set(pickedMidis.map((m) => m % 12));
    const ok = targetPcs.size === pickedPcs.size && Array.from(targetPcs).every((p) => pickedPcs.has(p));
    const nextScore = {correct: score.correct + (ok ? 1 : 0), attempts: score.attempts + 1};
    setScore(nextScore);
    setFeedback(ok ? `Correct! ${target.symbol} (${target.notes.join(' - ')})` : `Expected ${target.notes.join(' - ')}`);
    await dbPut('toolState', {id: 'b13_piano_practice_stats', kind: 'b13_practice_stat', ...nextScore, updatedAt: new Date().toISOString()});
  };

  const nextChallenge = () => {
    const rand = new Uint32Array(1);
    crypto.getRandomValues(rand);
    setTargetIdx(rand[0] % PRACTICE_CHORDS.length);
    setPickedMidis([]);
    setFeedback('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Select the keys belonging to the prompted chord on the interactive keyboard and check your accuracy.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-slate-500">Build This Chord</div>
            <div className="text-2xl font-bold font-mono">{target.symbol} <span className="text-sm font-sans font-normal text-slate-500">({target.chordName})</span></div>
          </div>
          <div className="flex flex-wrap gap-2 items-center font-mono">
            <span>Score: <strong>{score.correct}/{score.attempts}</strong></span>
            <button type="button" onClick={() => playFrequenciesWebAudio(target.midis.map((m) => midiToFrequencyHz(m)), 0.8, 'triangle')} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Volume2 className="w-3.5 h-3.5" /> Hear</button>
            <button type="button" onClick={checkAnswer} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">Check</button>
            <button type="button" onClick={nextChallenge} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Next</button>
          </div>
        </div>
        {feedback && (
          <div className={`p-3 rounded-lg border font-medium ${feedback.startsWith('Correct') ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200' : 'border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-200'}`}>
            {feedback}
          </div>
        )}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <PianoKeyboardWidget
            startOctave={4}
            octaveCount={2}
            highlightedMidis={pickedMidis}
            onPressMidi={(midi) => {
              playFrequenciesWebAudio([midiToFrequencyHz(midi)], 0.4, 'triangle');
              setPickedMidis((p) => (p.includes(midi) ? p.filter((x) => x !== midi) : [...p, midi]));
            }}
          />
        </div>
      </div>
    </ToolShell>
  );
};

// #1220 Staff Notation Note Identifier
const STAFF_NOTES_TREBLE = [
  {note: 'C4', label: 'C4 (Middle C)', stepFromE4: -2, midi: 60},
  {note: 'D4', label: 'D4', stepFromE4: -1, midi: 62},
  {note: 'E4', label: 'E4 (Bottom line)', stepFromE4: 0, midi: 64},
  {note: 'F4', label: 'F4', stepFromE4: 1, midi: 65},
  {note: 'G4', label: 'G4', stepFromE4: 2, midi: 67},
  {note: 'A4', label: 'A4 (440 Hz)', stepFromE4: 3, midi: 69},
  {note: 'B4', label: 'B4', stepFromE4: 4, midi: 71},
  {note: 'C5', label: 'C5', stepFromE4: 5, midi: 72},
  {note: 'D5', label: 'D5', stepFromE4: 6, midi: 74},
  {note: 'E5', label: 'E5', stepFromE4: 7, midi: 76},
  {note: 'F5', label: 'F5 (Top line)', stepFromE4: 8, midi: 77},
  {note: 'G5', label: 'G5', stepFromE4: 9, midi: 79},
  {note: 'A5', label: 'A5 (Ledger)', stepFromE4: 10, midi: 81},
];

const StaffNotationIdentifierTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [idx, setIdx] = useState(5); // A4
  const [quizMode, setQuizMode] = useState(false);
  const [guessResult, setGuessResult] = useState('');
  const cur = STAFF_NOTES_TREBLE[idx] || STAFF_NOTES_TREBLE[0];
  // Bottom line E4 = y=96; each diatonic step up = -7 px
  const noteY = 96 - cur.stepFromE4 * 7;

  const pickRandomNote = () => {
    const r = new Uint32Array(1);
    crypto.getRandomValues(r);
    setIdx(r[0] % STAFF_NOTES_TREBLE.length);
    setGuessResult('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Inspect treble clef staff positions including ledger lines above and below the staff, or switch to sight-reading quiz mode.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-3">
          <div className="flex gap-2">
            <button type="button" onClick={() => { setQuizMode(false); setGuessResult(''); }} className={`h-9 px-3 rounded-lg font-medium ${!quizMode ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border border-slate-300 dark:border-slate-700'}`}>Explore</button>
            <button type="button" onClick={() => { setQuizMode(true); pickRandomNote(); }} className={`h-9 px-3 rounded-lg font-medium ${quizMode ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border border-slate-300 dark:border-slate-700'}`}>Sight-Reading Quiz</button>
          </div>
          <button type="button" onClick={() => playFrequenciesWebAudio([midiToFrequencyHz(cur.midi)], 0.65, 'sine')} className="h-9 px-3.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5" /> Play Pitch
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col items-center gap-4">
          <svg viewBox="0 0 360 136" className="w-full max-w-md h-auto bg-white rounded-lg border border-slate-200">
            {[40, 54, 68, 82, 96].map((y) => (
              <line key={y} x1="20" y1={y} x2="340" y2={y} stroke="#334155" strokeWidth="1.4" />
            ))}
            <text x="28" y="92" fontSize="64" fontFamily="serif" fill="#0f172a">𝄞</text>
            {cur.stepFromE4 <= -2 && <line x1="168" y1="110" x2="212" y2="110" stroke="#0f172a" strokeWidth="1.6" />}
            {cur.stepFromE4 >= 10 && <line x1="168" y1="26" x2="212" y2="26" stroke="#0f172a" strokeWidth="1.6" />}
            <ellipse cx="190" cy={noteY} rx="10" ry="7.2" transform={`rotate(-18 190 ${noteY})`} fill="#2563eb" />
            <line x1={cur.stepFromE4 >= 4 ? 181 : 199} y1={noteY} x2={cur.stepFromE4 >= 4 ? 181 : 199} y2={cur.stepFromE4 >= 4 ? noteY + 34 : noteY - 34} stroke="#2563eb" strokeWidth="2" />
          </svg>

          {!quizMode ? (
            <div className="space-y-3 w-full text-center">
              <div className="text-lg font-mono font-bold">{cur.label} · MIDI {cur.midi} · {midiToFrequencyHz(cur.midi).toFixed(2)} Hz</div>
              <div className="flex flex-wrap justify-center gap-1.5 font-mono">
                {STAFF_NOTES_TREBLE.map((n, i) => (
                  <button key={n.note} type="button" onClick={() => setIdx(i)} className={`px-2.5 py-1.5 rounded border ${i === idx ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{n.note}</button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3 w-full text-center">
              {guessResult && <div className="font-bold text-sm">{guessResult}</div>}
              <div className="flex flex-wrap justify-center gap-1.5 font-mono">
                {['C', 'D', 'E', 'F', 'G', 'A', 'B'].map((letter) => (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => {
                      const ok = cur.note.startsWith(letter);
                      setGuessResult(ok ? `Correct! That note is ${cur.label}.` : `Not quite — that note is ${cur.label}.`);
                    }}
                    className="w-10 h-10 rounded-lg border border-slate-300 dark:border-slate-700 font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {letter}
                  </button>
                ))}
                <button type="button" onClick={pickRandomNote} className="h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-sans font-semibold">Next Note</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #1221 Musical Transcription Workspace (Audio Slowdown + MusicXML Export)
const MusicalTranscriptionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [speed, setSpeed] = useState(0.75);
  const [loopA, setLoopA] = useState(0);
  const [loopB, setLoopB] = useState(0);
  const [loopOn, setLoopOn] = useState(false);
  const [title, setTitle] = useState('Transcription Study');
  const [composer, setComposer] = useState('Musician');
  const [tempoBpm, setTempoBpm] = useState(100);
  const [notesText, setNotesText] = useState('0:00 | Am7 | A4(1), C5(1), E5(1), G5(1)\n0:04 | D7  | F#4(2), D5(2)');

  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);
  useEffect(() => { if (audioRef.current) audioRef.current.playbackRate = speed; }, [speed]);

  const exportMusicXml = () => {
    const parsedNotes: Array<{step: string; alter?: number; octave: number; durationQuarters: number; chordSymbol?: string}> = [];
    for (const line of notesText.split('\n')) {
      const m = line.match(/\|\s*([A-G][#b]?\S*)\s*\|\s*(.*)$/);
      const chord = m?.[1];
      const body = m ? m[2] : line;
      let first = true;
      for (const tok of body.split(/[,\s]+/)) {
        const nm = tok.match(/^([A-G])([#b]?)(-?\d)(?:\(([0-9.]+)\))?$/i);
        if (!nm) continue;
        parsedNotes.push({
          step: nm[1].toUpperCase(),
          alter: nm[2] === '#' ? 1 : nm[2] === 'b' ? -1 : undefined,
          octave: Number(nm[3]),
          durationQuarters: Number(nm[4]) || 1,
          chordSymbol: first ? chord : undefined,
        });
        first = false;
      }
    }
    const fallbackNotes = parsedNotes.length ? parsedNotes : [{step: 'C', octave: 4, durationQuarters: 4, chordSymbol: 'C'}];
    const xml = buildMusicXmlDocument({title, composer, tempoBpm, timeBeats: 4, timeBeatType: 4, notes: fallbackNotes});
    downloadText(xml, `${title.toLowerCase().replace(/\s+/g, '-') || 'transcription'}.musicxml`, 'application/vnd.recordare.musicxml+xml');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Load local audio with variable speed (0.25×–1.5×) and A/B looping alongside timestamped chord & MusicXML 3.1 note export.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input type="file" accept="audio/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) setAudioUrl(URL.createObjectURL(f)); }} />
            <label className="font-mono">Speed {speed}×<input type="range" min={0.25} max={1.5} step={0.05} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="ml-2 align-middle" /></label>
          </div>
          {audioUrl && (
            <>
              <audio
                ref={audioRef}
                src={audioUrl}
                controls
                onTimeUpdate={() => {
                  const a = audioRef.current;
                  if (a && loopOn && loopB > loopA && (a.currentTime >= loopB || a.currentTime < loopA)) a.currentTime = loopA;
                }}
                className="w-full"
              />
              <div className="flex flex-wrap gap-2 items-center">
                <button type="button" onClick={() => audioRef.current && setLoopA(Number(audioRef.current.currentTime.toFixed(2)))} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-mono">Set A ({loopA}s)</button>
                <button type="button" onClick={() => audioRef.current && setLoopB(Number(audioRef.current.currentTime.toFixed(2)))} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-mono">Set B ({loopB}s)</button>
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={loopOn} onChange={(e) => setLoopOn(e.target.checked)} /> Loop A–B</label>
              </div>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={composer} onChange={(e) => setComposer(e.target.value)} placeholder="Artist / Composer" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" value={tempoBpm} onChange={(e) => setTempoBpm(Number(e.target.value) || 100)} placeholder="BPM" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <textarea rows={6} value={notesText} onChange={(e) => setNotesText(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => downloadText(notesText, `${title || 'sheet'}.txt`)} className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Export TXT</button>
            <button type="button" onClick={exportMusicXml} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Export MusicXML (.musicxml)</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1222 Audio Pitch Detector (Web Audio Microphone Autocorrelation)
const AudioPitchDetectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [listening, setListening] = useState(false);
  const [a4Ref, setA4Ref] = useState(440);
  const [err, setErr] = useState('');
  const [reading, setReading] = useState<{hz: number; clarity: number; label: string; cents: number} | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const a4RefVal = useRef(a4Ref);
  a4RefVal.current = a4Ref;

  const stopMic = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setListening(false);
  };

  useEffect(() => () => stopMic(), []);

  const startMic = async () => {
    setErr('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setErr('Microphone capture is unsupported in this browser context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false}});
      const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      if (!Ctx) throw new Error('Web Audio API unavailable.');
      const ctx = new Ctx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      src.connect(analyser);

      streamRef.current = stream;
      ctxRef.current = ctx;
      setListening(true);

      const buf = new Float32Array(analyser.fftSize);
      const loop = () => {
        analyser.getFloatTimeDomainData(buf);
        const pitch = detectPitchFromPcmBuffer(buf, ctx.sampleRate);
        if (pitch) {
          const info = frequencyToNoteInfo(pitch.hz, a4RefVal.current);
          if (info.ok) {
            setReading({hz: pitch.hz, clarity: pitch.clarity, label: info.label, cents: info.cents});
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Microphone permission denied.');
      stopMic();
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses local Web Audio normalized autocorrelation on live microphone audio to estimate fundamental pitch in real time without network upload.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={listening ? stopMic : startMic} className={`min-h-[44px] px-5 rounded-lg text-white font-semibold inline-flex items-center gap-2 ${listening ? 'bg-rose-600' : 'bg-blue-600'}`}>
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {listening ? 'Stop Microphone' : 'Start Pitch Detection'}
          </button>
          <label className="font-mono">A4 Ref: <input type="number" value={a4Ref} onChange={(e) => setA4Ref(Number(e.target.value) || 440)} className="w-20 h-9 px-2 ml-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /> Hz</label>
        </div>

        {err && (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> {err}
          </div>
        )}

        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-center space-y-3">
          <div className="text-4xl font-mono font-bold tabular-nums">{reading ? reading.label : '—'}</div>
          <div className="font-mono text-sm text-slate-500 tabular-nums">
            {reading ? `${reading.hz.toFixed(2)} Hz · ${reading.cents >= 0 ? '+' : ''}${reading.cents.toFixed(1)} cents · Clarity ${Math.round(reading.clarity * 100)}%` : listening ? 'Listening for steady pitched tone...' : 'Click Start Pitch Detection and allow microphone access.'}
          </div>
          {reading && (
            <div className="relative max-w-md mx-auto h-3 rounded-full bg-slate-200 dark:bg-slate-800">
              <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-slate-500" />
              <div className={`absolute top-0.5 bottom-0.5 w-2.5 rounded-full ${Math.abs(reading.cents) < 6 ? 'bg-emerald-600' : 'bg-amber-500'}`} style={{left: `calc(${Math.max(2, Math.min(98, 50 + reading.cents))}% - 5px)`}} />
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #1223 Musical Ear Training Tool
const EAR_INTERVALS = [
  {name: 'Minor 2nd', st: 1}, {name: 'Major 2nd', st: 2}, {name: 'Minor 3rd', st: 3},
  {name: 'Major 3rd', st: 4}, {name: 'Perfect 4th', st: 5}, {name: 'Tritone', st: 6},
  {name: 'Perfect 5th', st: 7}, {name: 'Minor 6th', st: 8}, {name: 'Major 6th', st: 9},
  {name: 'Minor 7th', st: 10}, {name: 'Major 7th', st: 11}, {name: 'Octave', st: 12},
];

const EarTrainingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'interval' | 'chord'>('interval');
  const [targetIdx, setTargetIdx] = useState(4); // Perfect 4th / Maj7
  const [answered, setAnswered] = useState<string | null>(null);
  const [score, setScore] = useState({correct: 0, total: 0});

  const chordChoices = ['maj', 'min', 'dim', 'aug', '7', 'maj7', 'm7'];

  const playQuestion = () => {
    if (mode === 'interval') {
      const iv = EAR_INTERVALS[targetIdx % EAR_INTERVALS.length];
      playFrequenciesWebAudio([midiToFrequencyHz(60), midiToFrequencyHz(60 + iv.st)], 0.55, 'triangle', 0.45);
    } else {
      const cid = chordChoices[targetIdx % chordChoices.length];
      const ch = buildChordNotes('C', cid, 4);
      playFrequenciesWebAudio(ch.midis.map((m) => midiToFrequencyHz(m)), 0.85, 'triangle', 0.08);
    }
  };

  const nextQuestion = () => {
    const r = new Uint32Array(1);
    crypto.getRandomValues(r);
    setTargetIdx(r[0] % (mode === 'interval' ? EAR_INTERVALS.length : chordChoices.length));
    setAnswered(null);
  };

  const submitAnswer = async (choiceLabel: string, expectedLabel: string) => {
    if (answered) return;
    const ok = choiceLabel === expectedLabel;
    const next = {correct: score.correct + (ok ? 1 : 0), total: score.total + 1};
    setScore(next);
    setAnswered(ok ? `Correct! (${expectedLabel})` : `Incorrect — it was ${expectedLabel}`);
    await dbPut('toolState', {id: 'b13_ear_training_stats', kind: 'b13_ear_stat', ...next, updatedAt: new Date().toISOString()});
  };

  const expected = mode === 'interval' ? EAR_INTERVALS[targetIdx % EAR_INTERVALS.length].name : chordChoices[targetIdx % chordChoices.length];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Web Audio interval and chord quality recognition trainer with instant auditory replay and persistent accuracy scoring.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-3">
          <div className="flex gap-2">
            <button type="button" onClick={() => { setMode('interval'); setAnswered(null); }} className={`h-9 px-3 rounded-lg font-medium ${mode === 'interval' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border border-slate-300 dark:border-slate-700'}`}>Interval Drill</button>
            <button type="button" onClick={() => { setMode('chord'); setAnswered(null); }} className={`h-9 px-3 rounded-lg font-medium ${mode === 'chord' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border border-slate-300 dark:border-slate-700'}`}>Chord Quality Drill</button>
          </div>
          <div className="flex gap-2 items-center font-mono">
            <span>Score: <strong>{score.correct}/{score.total}</strong></span>
            <button type="button" onClick={playQuestion} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><Volume2 className="w-3.5 h-3.5" /> Play Sound</button>
            <button type="button" onClick={nextQuestion} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">New Prompt</button>
          </div>
        </div>

        {answered && (
          <div className={`p-3 rounded-lg border font-medium ${answered.startsWith('Correct') ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200' : 'border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-200'}`}>
            {answered}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(mode === 'interval' ? EAR_INTERVALS.map((i) => i.name) : chordChoices).map((opt) => (
            <button key={opt} type="button" onClick={() => submitAnswer(opt, expected)} className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-500 font-semibold">
              {mode === 'chord' ? `C${opt === 'maj' ? '' : opt}` : opt}
            </button>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1224 Instrument Practice Log
export interface PracticeLogItem {
  id: string;
  kind: 'b13_practice_log';
  dateYmd: string;
  instrument: string;
  piece: string;
  focus: string;
  durationMin: number;
  bpm: number;
  notes: string;
}

const InstrumentPracticeLogTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<PracticeLogItem[]>([]);
  const [instrument, setInstrument] = useState('Acoustic Guitar');
  const [piece, setPiece] = useState('');
  const [focus, setFocus] = useState('Scales & Metronome');
  const [durationMin, setDurationMin] = useState('30');
  const [bpm, setBpm] = useState('104');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<PracticeLogItem>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b13_practice_log').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd))));
  }, []);

  const addLog = async () => {
    if (!piece.trim()) return;
    const rec: PracticeLogItem = {
      id: makeMusicId('prac'),
      kind: 'b13_practice_log',
      dateYmd: new Date().toISOString().slice(0, 10),
      instrument: instrument.trim() || 'Instrument',
      piece: piece.trim(),
      focus: focus.trim(),
      durationMin: Math.max(1, Number(durationMin) || 15),
      bpm: Math.max(20, Number(bpm) || 80),
      notes: notes.trim(),
    };
    await dbPut('toolState', rec);
    setLogs((p) => [rec, ...p]);
    setPiece(''); setNotes('');
  };

  const totalMin = logs.reduce((a, b) => a + b.durationMin, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Locally persisted practice journal tracking instrument sessions, BPM targets, and cumulative practice hours.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Log Practice Session</h3>
            <span className="font-mono font-bold tabular-nums">Total: {(totalMin / 60).toFixed(1)} hrs ({logs.length} sessions)</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input value={instrument} onChange={(e) => setInstrument(e.target.value)} placeholder="Instrument" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={piece} onChange={(e) => setPiece(e.target.value)} placeholder="Piece / Exercise *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Technique focus" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" value={durationMin} onChange={(e) => setDurationMin(e.target.value)} placeholder="Minutes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="number" value={bpm} onChange={(e) => setBpm(e.target.value)} placeholder="BPM" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="flex gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observations, measure goals..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addLog} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save Session</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {logs.length === 0 ? <div className="p-6 text-center text-slate-500">No practice sessions logged yet.</div> : logs.map((l) => (
            <div key={l.id} className="p-3 flex justify-between items-center gap-3">
              <div>
                <div className="font-semibold">{l.piece} <span className="text-slate-400 font-normal">· {l.instrument} · {l.focus}</span></div>
                <div className="font-mono text-[11px] text-slate-500 mt-0.5">{l.dateYmd} · {l.durationMin} min · {l.bpm} BPM {l.notes ? `· ${l.notes}` : ''}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600 hover:underline">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1225 Music Practice Dashboard
const MusicPracticeDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [logs, setLogs] = useState<PracticeLogItem[]>([]);
  const [diagramCount, setDiagramCount] = useState(0);
  const [earStat, setEarStat] = useState<{correct: number; total: number} | null>(null);
  const [pianoStat, setPianoStat] = useState<{correct: number; attempts: number} | null>(null);

  useEffect(() => {
    dbGetAll<{id: string; kind?: string; correct?: number; total?: number; attempts?: number; durationMin?: number}>('toolState').then((all) => {
      setLogs(all.filter((x) => x.kind === 'b13_practice_log') as PracticeLogItem[]);
      setDiagramCount(all.filter((x) => x.kind === 'b13_chord_diagram').length);
      const ear = all.find((x) => x.id === 'b13_ear_training_stats');
      if (ear && typeof ear.correct === 'number' && typeof ear.total === 'number') setEarStat({correct: ear.correct, total: ear.total});
      const pia = all.find((x) => x.id === 'b13_piano_practice_stats');
      if (pia && typeof pia.correct === 'number' && typeof pia.attempts === 'number') setPianoStat({correct: pia.correct, attempts: pia.attempts});
    });
  }, []);

  const totalMin = logs.reduce((a, b) => a + (b.durationMin || 0), 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Aggregates local music practice logs, saved chord diagrams, and ear/piano quiz accuracy across Suite 48.">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500 font-sans">Practice Time</div>
            <div className="text-2xl font-bold tabular-nums mt-1">{(totalMin / 60).toFixed(1)} h</div>
            <div className="text-[11px] text-slate-400">{logs.length} sessions</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500 font-sans">Saved Chord Diagrams</div>
            <div className="text-2xl font-bold tabular-nums mt-1">{diagramCount}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500 font-sans">Ear Training</div>
            <div className="text-2xl font-bold tabular-nums mt-1">{earStat && earStat.total > 0 ? `${Math.round((earStat.correct / earStat.total) * 100)}%` : '—'}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500 font-sans">Piano Drills</div>
            <div className="text-2xl font-bold tabular-nums mt-1">{pianoStat && pianoStat.attempts > 0 ? `${Math.round((pianoStat.correct / pianoStat.attempts) * 100)}%` : '—'}</div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold text-sm">Quick Launch Music Tools</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              ['b13-1209-precision-metronome', 'Precision Metronome'],
              ['b13-1206-circle-of-fifths-explorer', 'Circle of Fifths'],
              ['b13-1214-guitar-fretboard-explorer', 'Guitar Fretboard'],
              ['b13-1218-piano-keyboard-note-explorer', 'Piano Keyboard'],
              ['b13-1222-audio-pitch-detector', 'Audio Pitch Detector'],
              ['b13-1223-musical-ear-training-tool', 'Ear Training'],
              ['b13-1221-musical-transcription-workspace', 'Transcription & MusicXML'],
              ['b13-1224-instrument-practice-log', 'Practice Log'],
            ].map(([id, label]) => (
              <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-500 font-medium text-left">
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch13MusicPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b13-1214': return <GuitarFretboardTool {...props} />;
    case 'b13-1215': return <GuitarChordDiagramBuilderTool {...props} />;
    case 'b13-1216': return <TuningReferenceTool {...props} />;
    case 'b13-1217': return <StringTensionEstimatorTool {...props} />;
    case 'b13-1218': return <PianoKeyboardExplorerTool {...props} />;
    case 'b13-1219': return <PianoChordPracticeTool {...props} />;
    case 'b13-1220': return <StaffNotationIdentifierTool {...props} />;
    case 'b13-1221': return <MusicalTranscriptionTool {...props} />;
    case 'b13-1222': return <AudioPitchDetectorTool {...props} />;
    case 'b13-1223': return <EarTrainingTool {...props} />;
    case 'b13-1224': return <InstrumentPracticeLogTool {...props} />;
    case 'b13-1225': return <MusicPracticeDashboardTool {...props} />;
    default: return null;
  }
}
