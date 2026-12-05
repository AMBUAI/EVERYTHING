import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Play, Plus, Square, Trash2, Volume2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  buildChordNotes,
  calculateMusicInterval,
  CHORD_TYPES,
  computeTapTempoStats,
  frequencyToNoteInfo,
  getScaleNotes,
  identifyChordsFromNotes,
  KEY_SIGNATURES,
  makeMusicId,
  midiToFrequencyHz,
  MUSIC_SCALES,
  NOTE_FLATS,
  NOTE_SHARPS,
  noteToFrequencyInfo,
  noteToMidi,
  playFrequenciesWebAudio,
  transposeChordSheet,
  transposeChordToken,
} from './batch13MusicTheoryEngines';

// #1201 Musical Note Frequency Calculator
const NoteFrequencyCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [note, setNote] = useState('A');
  const [octave, setOctave] = useState(4);
  const [a4Hz, setA4Hz] = useState('440');

  const refHz = Number(a4Hz);
  const res = useMemo(() => noteToFrequencyInfo(note, octave, refHz), [note, octave, refHz]);

  const octaveTable = useMemo(() => {
    const validRef = Number.isFinite(refHz) && refHz >= 300 && refHz <= 600 ? refHz : 440;
    return Array.from({length: 9}, (_, oct) => {
      const m = noteToMidi(note, oct);
      return {
        octave: oct,
        label: `${note}${oct}`,
        midi: m ?? 0,
        hz: m !== null ? midiToFrequencyHz(m, validRef) : 0,
      };
    });
  }, [note, refHz]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Calculates 12-tone equal temperament frequency f = A4 · 2^((MIDI − 69)/12). Concert pitch A4 defaults to 440 Hz, with baroque (415 Hz) and orchestral (442/443 Hz) presets."
      copyText={res.ok ? `${note}${octave} (A4=${refHz} Hz) = ${res.frequencyHz.toFixed(3)} Hz | MIDI ${res.midi}` : undefined}
      onReset={() => { setNote('A'); setOctave(4); setA4Hz('440'); }}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block font-medium mb-1">Note</label>
            <select value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {NOTE_SHARPS.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Octave (0–8)</label>
            <select value={octave} onChange={(e) => setOctave(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {Array.from({length: 9}, (_, i) => <option key={i} value={i}>{i}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">A4 Reference (Hz)</label>
            <div className="flex gap-1.5">
              <input type="number" step="0.5" value={a4Hz} onChange={(e) => setA4Hz(e.target.value)} className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              {[415, 432, 440, 442].map((p) => (
                <button key={p} type="button" onClick={() => setA4Hz(String(p))} className={`px-2 rounded border font-mono ${Number(a4Hz) === p ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{p}</button>
              ))}
            </div>
          </div>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-slate-500">Frequency</div>
              <div className="text-xl font-bold tabular-nums mt-1">{res.frequencyHz.toFixed(3)} Hz</div>
              <button type="button" onClick={() => playFrequenciesWebAudio([res.frequencyHz], 0.8, 'sine')} className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 text-white font-sans font-medium">
                <Volume2 className="w-3.5 h-3.5" /> Play Tone
              </button>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-slate-500">MIDI Note</div>
              <div className="text-xl font-bold tabular-nums mt-1">{res.midi}</div>
              <div className="text-[11px] text-slate-400 mt-1">{res.sharpLabel} / {res.flatLabel}</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-slate-500">Period</div>
              <div className="text-xl font-bold tabular-nums mt-1">{res.periodMs.toFixed(3)} ms</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-slate-500">Air Wavelength (343 m/s)</div>
              <div className="text-xl font-bold tabular-nums mt-1">{res.wavelengthM.toFixed(3)} m</div>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="font-bold text-sm mb-2">All Octaves for {note} (A4 = {a4Hz || '440'} Hz)</div>
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 font-mono">
            {octaveTable.map((row) => (
              <button
                key={row.octave}
                type="button"
                onClick={() => { setOctave(row.octave); playFrequenciesWebAudio([row.hz], 0.5, 'triangle'); }}
                className={`p-2 rounded-lg border text-left ${row.octave === octave ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
              >
                <div className="font-bold">{row.label}</div>
                <div className="text-[11px] text-slate-500 tabular-nums">{row.hz.toFixed(2)} Hz</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1202 Frequency to Musical Note Converter
const FrequencyToNoteTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [hzStr, setHzStr] = useState('442');
  const [a4Str, setA4Str] = useState('440');
  const [preferFlats, setPreferFlats] = useState(false);

  const res = useMemo(() => frequencyToNoteInfo(Number(hzStr), Number(a4Str), preferFlats), [hzStr, a4Str, preferFlats]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Converts any frequency (15–20,000 Hz) to its nearest equal-temperament note and deviation in cents (±50 cents half-step range)."
      copyText={res.ok ? `${hzStr} Hz → ${res.label} (${res.cents >= 0 ? '+' : ''}${res.cents.toFixed(1)} cents, exact ${res.targetHz.toFixed(2)} Hz)` : undefined}
      onReset={() => { setHzStr('442'); setA4Str('440'); setPreferFlats(false); }}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block font-medium mb-1">Frequency (Hz)</label>
            <input type="number" step="0.01" value={hzStr} onChange={(e) => setHzStr(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div>
            <label className="block font-medium mb-1">A4 Tuning Reference (Hz)</label>
            <input type="number" step="0.5" value={a4Str} onChange={(e) => setA4Str(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <label className="inline-flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <input type="checkbox" checked={preferFlats} onChange={(e) => setPreferFlats(e.target.checked)} />
            <span>Spell Accidentals as Flats (b)</span>
          </label>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Nearest Note</div>
                <div className="text-2xl font-bold mt-1">{res.label}</div>
                {res.enharmonic && <div className="text-[11px] text-slate-400">Enharmonic: {res.enharmonic}</div>}
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Cents Deviation</div>
                <div className={`text-2xl font-bold tabular-nums mt-1 ${Math.abs(res.cents) < 5 ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {res.cents >= 0 ? '+' : ''}{res.cents.toFixed(1)} ¢
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Exact Target Pitch</div>
                <div className="text-xl font-bold tabular-nums mt-1">{res.targetHz.toFixed(3)} Hz</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">MIDI / Oct</div>
                <div className="text-xl font-bold tabular-nums mt-1">MIDI {res.midi}</div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] font-mono text-slate-500">
                <span>−50¢ (Flat)</span>
                <span>0¢ (In Tune)</span>
                <span>+50¢ (Sharp)</span>
              </div>
              <div className="relative h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-slate-400" />
                <div
                  className={`absolute top-0.5 bottom-0.5 w-2 rounded-full ${Math.abs(res.cents) < 5 ? 'bg-emerald-600' : 'bg-blue-600'}`}
                  style={{left: `calc(${Math.max(2, Math.min(98, 50 + res.cents))}% - 4px)`}}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => playFrequenciesWebAudio([Number(hzStr)], 0.7, 'sine')} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium inline-flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5" /> Play Input ({hzStr} Hz)
              </button>
              <button type="button" onClick={() => playFrequenciesWebAudio([res.targetHz], 0.7, 'sine')} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-medium inline-flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5" /> Play Target ({res.label} · {res.targetHz.toFixed(1)} Hz)
              </button>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1203 Scale Finder & Mode Explorer
const ScaleFinderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [root, setRoot] = useState('C');
  const [scaleId, setScaleId] = useState('major');
  const [preferFlats, setPreferFlats] = useState(false);

  const scaleRes = useMemo(() => getScaleNotes(root, scaleId, preferFlats), [root, scaleId, preferFlats]);

  const playScale = () => {
    const baseMidi = 60 + (NOTE_SHARPS.indexOf(root as typeof NOTE_SHARPS[number]) >= 0 ? NOTE_SHARPS.indexOf(root as typeof NOTE_SHARPS[number]) : NOTE_FLATS.indexOf(root as typeof NOTE_FLATS[number]));
    const midis = scaleRes.scale.intervals.map((i) => baseMidi + i).concat([baseMidi + 12]);
    playFrequenciesWebAudio(midis.map((m) => midiToFrequencyHz(m)), 0.35, 'triangle', 0.24);
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Displays scale degrees, whole/half step formula, relative notes, and lets you audition the ascending scale via Web Audio."
      copyText={`${scaleRes.root} ${scaleRes.scale.name}: ${scaleRes.notes.join(' - ')} (${scaleRes.scale.stepsFormula})`}
      onReset={() => { setRoot('C'); setScaleId('major'); setPreferFlats(false); }}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block font-medium mb-1">Root Note</label>
            <select value={root} onChange={(e) => setRoot(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {NOTE_SHARPS.map((n, i) => (
                <option key={n} value={preferFlats ? NOTE_FLATS[i] : n}>
                  {preferFlats ? NOTE_FLATS[i] : n}{NOTE_SHARPS[i] !== NOTE_FLATS[i] ? ` (${NOTE_SHARPS[i]} / ${NOTE_FLATS[i]})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Scale / Mode</label>
            <select value={scaleId} onChange={(e) => setScaleId(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {MUSIC_SCALES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <label className="flex-1 inline-flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <input type="checkbox" checked={preferFlats} onChange={(e) => setPreferFlats(e.target.checked)} />
              <span>Flats</span>
            </label>
            <button type="button" onClick={playScale} className="h-10 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
              <Play className="w-3.5 h-3.5" /> Play Scale
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">{scaleRes.root} {scaleRes.scale.name}</h3>
            <span className="font-mono text-slate-500">Formula: {scaleRes.scale.stepsFormula}</span>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-7 gap-2 font-mono">
            {scaleRes.notes.map((n, i) => (
              <div key={`${n}-${i}`} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-center">
                <div className="text-[11px] text-slate-400">Deg {scaleRes.scale.degrees[i]}</div>
                <div className="text-lg font-bold mt-0.5">{n}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1204 Chord Finder & Identifier
const ChordFinderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [root, setRoot] = useState('C');
  const [chordId, setChordId] = useState('maj7');
  const [selectedNotes, setSelectedNotes] = useState<string[]>(['C', 'E', 'G', 'B']);
  const [preferFlats, setPreferFlats] = useState(false);

  const built = useMemo(() => buildChordNotes(root, chordId, 4, preferFlats), [root, chordId, preferFlats]);
  const detected = useMemo(() => identifyChordsFromNotes(selectedNotes, preferFlats), [selectedNotes, preferFlats]);

  const toggleNote = (n: string) => {
    setSelectedNotes((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]));
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Two-way chord lab: build chords from Root + Quality or select individual pitch classes to identify matching chord symbols and slash-bass inversions."
      copyText={`${built.symbol} (${built.chordName}): ${built.notes.join(' - ')}`}
      onReset={() => { setRoot('C'); setChordId('maj7'); setSelectedNotes(['C', 'E', 'G', 'B']); }}
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Chord Generator</h3>
          <div className="grid grid-cols-2 gap-2">
            <select value={root} onChange={(e) => setRoot(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {NOTE_SHARPS.map((n, i) => <option key={n} value={preferFlats ? NOTE_FLATS[i] : n}>{preferFlats ? NOTE_FLATS[i] : n}</option>)}
            </select>
            <select value={chordId} onChange={(e) => setChordId(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {CHORD_TYPES.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.symbol || 'maj'})</option>)}
            </select>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
            <div className="text-lg font-bold">{built.symbol} — {built.chordName}</div>
            <div>Notes: <strong>{built.notes.join(' · ')}</strong></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => playFrequenciesWebAudio(built.midis.map((m) => midiToFrequencyHz(m)), 0.9, 'triangle')} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5" /> Play Block Chord
            </button>
            <button type="button" onClick={() => playFrequenciesWebAudio(built.midis.map((m) => midiToFrequencyHz(m)), 0.7, 'triangle', 0.14)} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
              Play Arpeggio
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Reverse Chord Identifier</h3>
            <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={preferFlats} onChange={(e) => setPreferFlats(e.target.checked)} /> Flats</label>
          </div>
          <div className="grid grid-cols-6 gap-1.5 font-mono">
            {(preferFlats ? NOTE_FLATS : NOTE_SHARPS).map((n) => {
              const on = selectedNotes.includes(n);
              return (
                <button key={n} type="button" onClick={() => toggleNote(n)} className={`h-9 rounded border font-bold ${on ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>
                  {n}
                </button>
              );
            })}
          </div>
          <div className="text-slate-500">Selected (first is bass): <strong className="font-mono text-slate-900 dark:text-white">{selectedNotes.join(', ') || 'None'}</strong></div>
          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {detected.length === 0 ? (
              <div className="text-slate-500">Select at least 2 distinct notes to identify chord matches.</div>
            ) : detected.map((m, idx) => (
              <div key={`${m.symbol}-${idx}`} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between font-mono">
                <strong>{m.symbol}</strong>
                <span className="font-sans text-slate-500">{m.chordName} · {m.inversion}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1205 Chord Progression Builder
const ChordProgressionBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [keyMajor, setKeyMajor] = useState('C');
  const [bpm, setBpm] = useState(100);
  const [progression, setProgression] = useState<Array<{roman: string; chord: string; quality: string}>>([
    {roman: 'I', chord: 'C', quality: 'Major'},
    {roman: 'V', chord: 'G', quality: 'Major'},
    {roman: 'vi', chord: 'Am', quality: 'Minor'},
    {roman: 'IV', chord: 'F', quality: 'Major'},
  ]);
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const keyRec = useMemo(() => KEY_SIGNATURES.find((k) => k.major === keyMajor) || KEY_SIGNATURES[0], [keyMajor]);

  const stopPlay = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    setPlayingIdx(null);
  };

  useEffect(() => () => stopPlay(), []);

  const chordMidisFromSymbol = (sym: string) => {
    const m = sym.match(/^([A-G][#b]?)(m|dim)?/);
    const root = m ? m[1] : 'C';
    const qual = m?.[2] === 'm' ? 'min' : m?.[2] === 'dim' ? 'dim' : 'maj';
    return buildChordNotes(root, qual, 4).midis;
  };

  const playProgression = () => {
    stopPlay();
    if (progression.length === 0) return;
    let step = 0;
    const ms = Math.round((60000 / Math.max(40, bpm)) * 2); // 2 beats per chord
    const trigger = () => {
      const item = progression[step % progression.length];
      setPlayingIdx(step % progression.length);
      playFrequenciesWebAudio(chordMidisFromSymbol(item.chord).map((m) => midiToFrequencyHz(m)), Math.max(0.4, ms / 1000 - 0.05), 'triangle');
      step++;
      if (step >= progression.length) {
        setTimeout(stopPlay, ms);
      }
    };
    trigger();
    if (progression.length > 1) {
      timerRef.current = window.setInterval(() => {
        if (step >= progression.length) { stopPlay(); return; }
        trigger();
      }, ms);
    }
  };

  const applyPreset = (romans: string[]) => {
    const mapped = romans.map((r) => keyRec.diatonicChords.find((d) => d.roman === r)).filter((x): x is NonNullable<typeof x> => Boolean(x));
    setProgression(mapped);
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Compose diatonic chord progressions with Roman numeral analysis, common templates (I–V–vi–IV, ii–V–I), tempo playback, and TXT export."
      copyText={`Key of ${keyMajor} Major: ${progression.map((p) => `${p.chord} (${p.roman})`).join(' | ')}`}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-end">
          <div>
            <label className="block font-medium mb-1">Major Key</label>
            <select value={keyMajor} onChange={(e) => { setKeyMajor(e.target.value); }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {KEY_SIGNATURES.map((k) => <option key={k.major} value={k.major}>{k.major} Major ({k.minor})</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Tempo ({bpm} BPM)</label>
            <input type="range" min={50} max={200} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} className="h-9" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([['I–V–vi–IV', ['I', 'V', 'vi', 'IV']], ['ii–V–I', ['ii', 'V', 'I']], ['I–IV–V–I', ['I', 'IV', 'V', 'I']], ['I–vi–IV–V', ['I', 'vi', 'IV', 'V']]] as const).map(([lbl, r]) => (
              <button key={lbl} type="button" onClick={() => applyPreset([...r])} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 font-mono hover:bg-slate-50 dark:hover:bg-slate-800">
                {lbl}
              </button>
            ))}
          </div>
          <div className="flex gap-2 ml-auto">
            <button type="button" onClick={playingIdx !== null ? stopPlay : playProgression} className={`h-9 px-4 rounded-lg text-white font-semibold inline-flex items-center gap-1.5 ${playingIdx !== null ? 'bg-rose-600' : 'bg-blue-600'}`}>
              {playingIdx !== null ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playingIdx !== null ? 'Stop' : 'Play'}
            </button>
            <button type="button" onClick={() => downloadText(`Key: ${keyMajor} Major\nTempo: ${bpm} BPM\nProgression: ${progression.map((p) => `${p.chord} (${p.roman})`).join(' - ')}\n`, 'chord-progression.txt')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Export TXT</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Add Diatonic Chord in {keyMajor} Major</div>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 font-mono">
            {keyRec.diatonicChords.map((dc) => (
              <button key={dc.roman} type="button" onClick={() => setProgression((p) => [...p, dc])} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-center">
                <div className="text-[11px] text-slate-400">{dc.roman}</div>
                <div className="font-bold text-sm">{dc.chord}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-bold">Progression Timeline ({progression.length} bars)</span>
            <button type="button" onClick={() => setProgression([])} className="text-rose-600 hover:underline">Clear</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {progression.map((item, idx) => (
              <div key={`${item.chord}-${idx}`} className={`px-3 py-2 rounded-lg border font-mono flex items-center gap-2 ${playingIdx === idx ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40' : 'border-slate-200 dark:border-slate-800'}`}>
                <div>
                  <div className="text-[10px] text-slate-400">{item.roman}</div>
                  <div className="text-sm font-bold">{item.chord}</div>
                </div>
                <button type="button" onClick={() => setProgression((p) => p.filter((_, i) => i !== idx))} className="text-rose-500" aria-label="Remove chord">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1206 Circle of Fifths Explorer
const CircleOfFifthsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const wheelKeys = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
  const [selectedMajor, setSelectedMajor] = useState('C');
  const activeRec = useMemo(() => KEY_SIGNATURES.find((k) => k.major === selectedMajor) || KEY_SIGNATURES[0], [selectedMajor]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Interactive Circle of Fifths illustrating clockwise fifth intervals (sharp keys), counterclockwise fourths (flat keys), relative minors, and diatonic triads."
      copyText={`Key ${activeRec.major} Major / ${activeRec.minor} · Accidentals (${activeRec.accidentals.length}): ${activeRec.accidentals.join(', ') || 'None'}`}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs items-center">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex justify-center">
          <svg viewBox="0 0 320 320" className="w-full max-w-[310px] h-auto">
            <circle cx="160" cy="160" r="146" fill="none" stroke="#cbd5e1" strokeWidth="1.5" />
            <circle cx="160" cy="160" r="98" fill="none" stroke="#cbd5e1" strokeWidth="1" />
            <circle cx="160" cy="160" r="52" fill="none" stroke="#cbd5e1" strokeWidth="1" />
            {wheelKeys.map((maj, idx) => {
              const rec = KEY_SIGNATURES.find((k) => k.major === maj) || KEY_SIGNATURES[0];
              const angle = ((idx * 30 - 90) * Math.PI) / 180;
              const mx = 160 + Math.cos(angle) * 122;
              const my = 160 + Math.sin(angle) * 122;
              const rx = 160 + Math.cos(angle) * 75;
              const ry = 160 + Math.sin(angle) * 75;
              const active = selectedMajor === maj;
              return (
                <g key={maj} onClick={() => setSelectedMajor(maj)} className="cursor-pointer">
                  <circle cx={mx} cy={my} r="19" fill={active ? '#2563eb' : '#f1f5f9'} stroke={active ? '#1d4ed8' : '#cbd5e1'} />
                  <text x={mx} y={my + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill={active ? '#ffffff' : '#0f172a'}>{maj}</text>
                  <text x={rx} y={ry + 4} textAnchor="middle" fontSize="10" fontWeight="600" fill={active ? '#2563eb' : '#64748b'}>{rec.minor}</text>
                </g>
              );
            })}
            <text x="160" y="156" textAnchor="middle" fontSize="15" fontWeight="700" fill="#0f172a">{activeRec.major} / {activeRec.minor}</text>
            <text x="160" y="174" textAnchor="middle" fontSize="11" fill="#64748b">
              {activeRec.count === 0 ? '0 sharps/flats' : activeRec.count > 0 ? `${activeRec.count} sharp(s)` : `${Math.abs(activeRec.count)} flat(s)`}
            </text>
          </svg>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div>
            <h3 className="font-bold text-base">{activeRec.major} Major &amp; Relative Minor {activeRec.minor}</h3>
            <p className="text-slate-500 mt-0.5 font-mono">
              Accidentals: {activeRec.accidentals.length ? activeRec.accidentals.join(', ') : 'None (natural key)'}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
            {activeRec.diatonicChords.map((dc) => (
              <button
                key={dc.roman}
                type="button"
                onClick={() => {
                  const m = dc.chord.match(/^([A-G][#b]?)(m|dim)?/);
                  const r = m ? m[1] : 'C';
                  const q = m?.[2] === 'm' ? 'min' : m?.[2] === 'dim' ? 'dim' : 'maj';
                  playFrequenciesWebAudio(buildChordNotes(r, q, 4).midis.map((x) => midiToFrequencyHz(x)), 0.7, 'triangle');
                }}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-left hover:border-blue-500"
              >
                <div className="text-[10px] text-slate-400">{dc.roman} · {dc.quality}</div>
                <div className="font-bold text-sm">{dc.chord}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1207 Key Signature Identifier
const KeySignatureIdentifierTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [accType, setAccType] = useState<'sharps' | 'flats'>('sharps');
  const [accCount, setAccCount] = useState(2);

  const signed = accCount === 0 ? 0 : accType === 'sharps' ? accCount : -accCount;
  const match = useMemo(() => KEY_SIGNATURES.find((k) => k.count === signed) || KEY_SIGNATURES[0], [signed]);

  const sharpStaffY = [24, 42, 18, 36, 54, 30, 48];
  const flatStaffY = [48, 30, 54, 36, 60, 42, 66];

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Identify major and relative minor keys by choosing the number of sharps (F-C-G-D-A-E-B) or flats (B-E-A-D-G-C-F), rendered on a treble staff."
      copyText={`${match.major} Major / ${match.minor} (${accCount} ${accType}): ${match.accidentals.join(', ') || 'No accidentals'}`}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
          <div className="flex gap-2">
            {(['sharps', 'flats'] as const).map((t) => (
              <button key={t} type="button" onClick={() => setAccType(t)} className={`h-9 px-3.5 rounded-lg font-medium capitalize ${accType === t ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border border-slate-300 dark:border-slate-700'}`}>
                {t}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 font-mono">
            {[0, 1, 2, 3, 4, 5, 6].map((n) => (
              <button key={n} type="button" onClick={() => setAccCount(n)} className={`w-9 h-9 rounded-lg border font-bold ${accCount === n ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <svg viewBox="0 0 420 100" className="w-full max-w-md h-auto bg-white rounded-lg border border-slate-200">
            {[24, 36, 48, 60, 72].map((y) => (
              <line key={y} x1="16" y1={y} x2="404" y2={y} stroke="#334155" strokeWidth="1.2" />
            ))}
            <text x="24" y="68" fontSize="48" fill="#0f172a" fontFamily="serif">𝄞</text>
            {Array.from({length: accCount}, (_, i) => {
              const x = 86 + i * 24;
              const y = accType === 'sharps' ? sharpStaffY[i] : flatStaffY[i];
              return (
                <text key={i} x={x} y={y + 6} fontSize="22" fontWeight="700" fill="#2563eb">
                  {accType === 'sharps' ? '♯' : '♭'}
                </text>
              );
            })}
          </svg>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 font-sans">Major Key</div>
              <div className="text-lg font-bold mt-0.5">{match.major} Major</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 font-sans">Relative Minor</div>
              <div className="text-lg font-bold mt-0.5">{match.minor}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 font-sans">Accidentals</div>
              <div className="text-sm font-bold mt-1">{match.accidentals.join(', ') || 'None'}</div>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1208 Interval Identifier & Calculator
const IntervalIdentifierTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [noteA, setNoteA] = useState('C');
  const [octA, setOctA] = useState(4);
  const [noteB, setNoteB] = useState('G');
  const [octB, setOctB] = useState(4);

  const midiA = noteToMidi(noteA, octA) ?? 60;
  const midiB = noteToMidi(noteB, octB) ?? 67;
  const res = useMemo(() => calculateMusicInterval(midiA, midiB), [midiA, midiB]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Measures exact semitone distance, ascending/descending direction, compound interval name, harmonic inversion, and equal-temperament frequency ratio."
      copyText={`${noteA}${octA} → ${noteB}${octB}: ${res.compoundName} (${res.semitones} semitones, ${res.direction})`}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block font-medium mb-1">First Note</label>
            <select value={noteA} onChange={(e) => setNoteA(e.target.value)} className="w-full h-10 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {NOTE_SHARPS.map((n) => <option key={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Octave A</label>
            <select value={octA} onChange={(e) => setOctA(Number(e.target.value))} className="w-full h-10 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {[2, 3, 4, 5, 6].map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Second Note</label>
            <select value={noteB} onChange={(e) => setNoteB(e.target.value)} className="w-full h-10 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {NOTE_SHARPS.map((n) => <option key={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Octave B</label>
            <select value={octB} onChange={(e) => setOctB(Number(e.target.value))} className="w-full h-10 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {[2, 3, 4, 5, 6].map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500 font-sans">Interval</div>
            <div className="text-base font-bold mt-1">{res.compoundName}</div>
            <div className="text-[11px] text-slate-400">{res.direction}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500 font-sans">Semitones</div>
            <div className="text-xl font-bold tabular-nums mt-1">{res.semitones}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500 font-sans">Inversion</div>
            <div className="text-sm font-bold mt-1">{res.inversionName}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500 font-sans">12-TET Freq Ratio</div>
            <div className="text-xl font-bold tabular-nums mt-1">{res.freqRatio}×</div>
          </div>
        </div>

        <div className="flex gap-2">
          <button type="button" onClick={() => playFrequenciesWebAudio([midiToFrequencyHz(midiA), midiToFrequencyHz(midiB)], 0.55, 'triangle', 0.35)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            Play Melodic (Sequential)
          </button>
          <button type="button" onClick={() => playFrequenciesWebAudio([midiToFrequencyHz(midiA), midiToFrequencyHz(midiB)], 0.85, 'triangle', 0)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
            Play Harmonic (Simultaneous)
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

// #1209 Precision Metronome (Lookahead Web Audio scheduler)
const PrecisionMetronomeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [bpm, setBpm] = useState(110);
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [subdiv, setSubdiv] = useState<1 | 2 | 3 | 4>(1);
  const [accentBeat1, setAccentBeat1] = useState(true);
  const [running, setRunning] = useState(false);
  const [activeBeat, setActiveBeat] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const nextNoteTimeRef = useRef(0);
  const stepIndexRef = useRef(0);
  const bpmRef = useRef(bpm);
  const beatsRef = useRef(beatsPerBar);
  const subdivRef = useRef(subdiv);
  const accentRef = useRef(accentBeat1);

  bpmRef.current = bpm;
  beatsRef.current = beatsPerBar;
  subdivRef.current = subdiv;
  accentRef.current = accentBeat1;

  useEffect(() => {
    dbGetAll<{id: string; bpm?: number}>('toolState').then((all) => {
      const handoff = all.find((x) => x.id === 'b13_metronome_handoff');
      if (handoff?.bpm && handoff.bpm >= 20 && handoff.bpm <= 300) setBpm(Math.round(handoff.bpm));
    });
  }, []);

  useEffect(() => {
    if (!running) {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      setActiveBeat(0);
      return;
    }

    const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audioCtxRef.current = ctx;
    stepIndexRef.current = 0;
    nextNoteTimeRef.current = ctx.currentTime + 0.04;

    const scheduleStep = (time: number, stepIdx: number) => {
      const sub = subdivRef.current;
      const totalSteps = beatsRef.current * sub;
      const posInBar = stepIdx % totalSteps;
      const beatNum = Math.floor(posInBar / sub) + 1;
      const isMainBeat = posInBar % sub === 0;
      const isDownbeat = posInBar === 0 && accentRef.current;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(isDownbeat ? 1320 : isMainBeat ? 880 : 620, time);
      gain.gain.setValueAtTime(isDownbeat ? 0.35 : isMainBeat ? 0.2 : 0.1, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
      osc.connect(gain).connect(ctx.destination);
      osc.start(time);
      osc.stop(time + 0.055);

      const delayMs = Math.max(0, (time - ctx.currentTime) * 1000);
      window.setTimeout(() => setActiveBeat(beatNum), delayMs);
    };

    const timer = window.setInterval(() => {
      while (nextNoteTimeRef.current < ctx.currentTime + 0.1) {
        scheduleStep(nextNoteTimeRef.current, stepIndexRef.current);
        const secPerSub = 60 / bpmRef.current / subdivRef.current;
        nextNoteTimeRef.current += secPerSub;
        stepIndexRef.current++;
      }
    }, 25);

    return () => {
      window.clearInterval(timer);
      ctx.close().catch(() => {});
      audioCtxRef.current = null;
    };
  }, [running]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Lookahead-scheduled Web Audio metronome (25 ms scheduler looking 100 ms ahead) for drift-free click timing across 20–300 BPM and subdivisions."
      onReset={() => { setRunning(false); setBpm(110); setBeatsPerBar(4); setSubdiv(1); setAccentBeat1(true); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-slate-500">Tempo</div>
            <div className="text-4xl font-mono font-bold tabular-nums">{bpm} <span className="text-base font-normal text-slate-400">BPM</span></div>
          </div>
          <button type="button" onClick={() => setRunning((r) => !r)} className={`min-h-[44px] px-6 rounded-lg text-white font-semibold inline-flex items-center gap-2 ${running ? 'bg-rose-600' : 'bg-blue-600'}`}>
            {running ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? 'Stop Click' : 'Start Metronome'}
          </button>
        </div>

        <input type="range" min={20} max={300} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} className="w-full" />

        <div className="flex gap-2 justify-center py-2">
          {Array.from({length: beatsPerBar}, (_, i) => i + 1).map((b) => {
            const on = running && activeBeat === b;
            return (
              <div key={b} className={`w-12 h-12 rounded-xl border font-mono font-bold flex items-center justify-center text-base transition-colors ${on ? (b === 1 && accentBeat1 ? 'bg-amber-500 text-white border-transparent' : 'bg-blue-600 text-white border-transparent') : 'border-slate-200 dark:border-slate-800 text-slate-500'}`}>
                {b}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-medium mb-1">Beats / Bar</label>
            <select value={beatsPerBar} onChange={(e) => setBeatsPerBar(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {[2, 3, 4, 5, 6, 7, 8, 9, 12].map((b) => <option key={b} value={b}>{b} beats</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Subdivision</label>
            <select value={subdiv} onChange={(e) => setSubdiv(Number(e.target.value) as 1 | 2 | 3 | 4)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value={1}>Quarter notes (1×)</option>
              <option value={2}>Eighth notes (2×)</option>
              <option value={3}>Triplets (3×)</option>
              <option value={4}>Sixteenths (4×)</option>
            </select>
          </div>
          <label className="inline-flex items-center gap-2 h-9 self-end px-3 rounded border border-slate-200 dark:border-slate-800">
            <input type="checkbox" checked={accentBeat1} onChange={(e) => setAccentBeat1(e.target.checked)} />
            <span>Accent Beat 1</span>
          </label>
        </div>
      </div>
    </ToolShell>
  );
};

// #1210 Tap Tempo Detector
const TapTempoDetectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [taps, setTaps] = useState<number[]>([]);
  const stats = useMemo(() => computeTapTempoStats(taps), [taps]);

  const recordTap = () => {
    const now = performance.now();
    setTaps((prev) => {
      if (prev.length > 0 && now - prev[prev.length - 1] > 3000) return [now];
      return [...prev.slice(-15), now];
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes((e.target as HTMLElement)?.tagName || '')) {
        e.preventDefault();
        recordTap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openInMetronome = async () => {
    if (!stats.bpm) return;
    await dbPut('toolState', {id: 'b13_metronome_handoff', bpm: stats.bpm});
    onOpenTool?.('b13-1209-precision-metronome');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Click the Tap Pad or press Spacebar rhythmically to measure average BPM and tap timing consistency." onReset={() => setTaps([])}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <button type="button" onClick={recordTap} className="w-full min-h-[120px] rounded-xl border-2 border-dashed border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 hover:bg-blue-100/60 dark:hover:bg-blue-950/40 text-center space-y-1">
          <div className="text-3xl font-mono font-bold tabular-nums">{stats.bpm ? `${stats.bpm} BPM` : 'Tap Here or Press Spacebar'}</div>
          <div className="text-slate-500">{taps.length} tap(s) recorded (resets automatically after 3 s pause)</div>
        </button>

        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 font-sans">Last Tap BPM</div>
            <div className="text-lg font-bold tabular-nums mt-0.5">{stats.lastBpm ?? '—'}</div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 font-sans">Avg Interval</div>
            <div className="text-lg font-bold tabular-nums mt-0.5">{stats.avgIntervalMs ? `${stats.avgIntervalMs} ms` : '—'}</div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 font-sans">Stability</div>
            <div className="text-lg font-bold tabular-nums mt-0.5">{stats.stabilityPct !== null ? `${stats.stabilityPct}%` : '—'}</div>
          </div>
        </div>

        <div className="flex gap-2">
          <button type="button" onClick={() => setTaps([])} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Reset Taps</button>
          {stats.bpm && onOpenTool && (
            <button type="button" onClick={openInMetronome} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Open {Math.round(stats.bpm)} BPM in Metronome</button>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #1211 Rhythm Pattern Builder
const TRACK_LABELS = ['Kick', 'Snare', 'Hi-Hat', 'Rim/Clap'] as const;
const RhythmPatternBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [stepsCount, setStepsCount] = useState(16);
  const [bpm, setBpm] = useState(105);
  const [playing, setPlaying] = useState(false);
  const [curStep, setCurStep] = useState(-1);
  const [grid, setGrid] = useState<boolean[][]>([
    Array.from({length: 16}, (_, i) => i % 4 === 0),
    Array.from({length: 16}, (_, i) => i === 4 || i === 12),
    Array.from({length: 16}, (_, i) => i % 2 === 0),
    Array.from({length: 16}, (_, i) => i === 14),
  ]);

  const gridRef = useRef(grid);
  const stepsRef = useRef(stepsCount);
  const bpmRef = useRef(bpm);
  gridRef.current = grid;
  stepsRef.current = stepsCount;
  bpmRef.current = bpm;

  useEffect(() => {
    if (!playing) { setCurStep(-1); return; }
    const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    let step = 0;

    const triggerHit = (track: number, t: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      if (track === 0) {
        o.frequency.setValueAtTime(140, t);
        o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
        g.gain.setValueAtTime(0.5, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      } else if (track === 1) {
        o.type = 'triangle';
        o.frequency.setValueAtTime(220, t);
        g.gain.setValueAtTime(0.32, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      } else if (track === 2) {
        o.type = 'square';
        o.frequency.setValueAtTime(980, t);
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      } else {
        o.type = 'sine';
        o.frequency.setValueAtTime(660, t);
        g.gain.setValueAtTime(0.2, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      }
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.15);
    };

    const stepMs = () => Math.round(60000 / bpmRef.current / 4);
    let timerId = 0;
    const tick = () => {
      const n = stepsRef.current;
      const idx = step % n;
      setCurStep(idx);
      const t = ctx.currentTime;
      for (let tr = 0; tr < 4; tr++) {
        if (gridRef.current[tr]?.[idx]) triggerHit(tr, t);
      }
      step++;
      timerId = window.setTimeout(tick, stepMs());
    };
    tick();
    return () => {
      window.clearTimeout(timerId);
      ctx.close().catch(() => {});
    };
  }, [playing]);

  const toggleCell = (tr: number, st: number) => {
    setGrid((prev) => prev.map((row, r) => (r === tr ? row.map((v, c) => (c === st ? !v : v)) : row)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="4-track Web Audio drum step sequencer supporting 8, 12, or 16 steps and JSON pattern export.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setPlaying((p) => !p)} className={`h-9 px-4 rounded-lg text-white font-semibold inline-flex items-center gap-1.5 ${playing ? 'bg-rose-600' : 'bg-blue-600'}`}>
            {playing ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {playing ? 'Stop' : 'Play Loop'}
          </button>
          <label className="font-mono">BPM {bpm}<input type="range" min={50} max={200} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} className="ml-2 align-middle" /></label>
          <select value={stepsCount} onChange={(e) => { const n = Number(e.target.value); setStepsCount(n); setGrid((g) => g.map((r) => Array.from({length: n}, (_, i) => Boolean(r[i])))); }} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value={8}>8 Steps</option><option value={12}>12 Steps (3/4 or 12/8)</option><option value={16}>16 Steps (4/4)</option>
          </select>
          <button type="button" onClick={() => downloadText(JSON.stringify({bpm, steps: stepsCount, tracks: TRACK_LABELS, grid}, null, 2), 'rhythm-pattern.json', 'application/json')} className="ml-auto h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
        </div>

        <div className="space-y-2 overflow-x-auto">
          {TRACK_LABELS.map((lbl, tr) => (
            <div key={lbl} className="flex items-center gap-1.5">
              <span className="w-20 shrink-0 font-semibold">{lbl}</span>
              {Array.from({length: stepsCount}, (_, st) => {
                const active = grid[tr]?.[st];
                const isNow = curStep === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => toggleCell(tr, st)}
                    className={`w-7 h-8 rounded border font-mono text-[10px] ${active ? 'bg-blue-600 text-white border-transparent' : st % 4 === 0 ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700' : 'border-slate-200 dark:border-slate-800'} ${isNow ? 'ring-2 ring-amber-400' : ''}`}
                  >
                    {st + 1}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1212 Time Signature Explorer
const TIME_SIGS = [
  {sig: '4/4', kind: 'Simple Quadruple', groups: [1, 1, 1, 1], accentIndices: [0], beatHz: 880, stepMs: 480, note: 'Strong-weak-medium-weak pulse common across pop, rock, and classical.'},
  {sig: '3/4', kind: 'Simple Triple (Waltz)', groups: [1, 1, 1], accentIndices: [0], beatHz: 880, stepMs: 460, note: 'Three quarter-note beats per measure (ONE-two-three).'},
  {sig: '6/8', kind: 'Compound Duple', groups: [3, 3], accentIndices: [0, 3], beatHz: 780, stepMs: 240, note: 'Two dotted-quarter main pulses felt as two groups of 3 eighth notes.'},
  {sig: '9/8', kind: 'Compound Triple', groups: [3, 3, 3], accentIndices: [0, 3, 6], beatHz: 780, stepMs: 230, note: 'Three dotted-quarter beats per bar divided 3+3+3.'},
  {sig: '5/4', kind: 'Asymmetric / Odd (3+2)', groups: [3, 2], accentIndices: [0, 3], beatHz: 880, stepMs: 420, note: 'Commonly grouped 3+2 (Take Five) or 2+3.'},
  {sig: '7/8', kind: 'Asymmetric / Odd (2+2+3)', groups: [2, 2, 3], accentIndices: [0, 2, 4], beatHz: 780, stepMs: 240, note: 'Balkan/progressive meter grouped 2+2+3 or 3+2+2.'},
];

const TimeSignatureExplorerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [selected, setSelected] = useState(TIME_SIGS[2]);
  const [playing, setPlaying] = useState(false);
  const [pulseIdx, setPulseIdx] = useState(-1);

  const totalSub = selected.groups.reduce((a, b) => a + b, 0);

  useEffect(() => {
    if (!playing) { setPulseIdx(-1); return; }
    const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    let idx = 0;
    const tick = () => {
      const pos = idx % totalSub;
      setPulseIdx(pos);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const isPrimary = pos === 0;
      const isGroup = selected.accentIndices.includes(pos);
      o.frequency.value = isPrimary ? 1240 : isGroup ? 900 : 540;
      g.gain.setValueAtTime(isPrimary ? 0.3 : isGroup ? 0.18 : 0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.06);
      idx++;
    };
    tick();
    const id = window.setInterval(tick, selected.stepMs);
    return () => { window.clearInterval(id); ctx.close().catch(() => {}); };
  }, [playing, selected, totalSub]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Inspect simple, compound, and asymmetric time signatures with accent grouping visualisation and Web Audio rhythmic audition.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {TIME_SIGS.map((ts) => (
            <button key={ts.sig} type="button" onClick={() => { setPlaying(false); setSelected(ts); }} className={`px-4 py-2 rounded-lg font-mono font-bold border ${selected.sig === ts.sig ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>
              {ts.sig}
            </button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h3 className="text-lg font-bold font-mono">{selected.sig} — <span className="font-sans text-base">{selected.kind}</span></h3>
              <p className="text-slate-500 mt-0.5">{selected.note}</p>
            </div>
            <button type="button" onClick={() => setPlaying((p) => !p)} className={`h-10 px-4 rounded-lg text-white font-semibold inline-flex items-center gap-1.5 ${playing ? 'bg-rose-600' : 'bg-blue-600'}`}>
              {playing ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing ? 'Stop Meter' : 'Play Meter'}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {Array.from({length: totalSub}, (_, i) => {
              const isAcc = selected.accentIndices.includes(i);
              const on = pulseIdx === i;
              return (
                <div key={i} className={`w-11 h-12 rounded-lg border flex flex-col items-center justify-center font-mono ${on ? 'bg-blue-600 text-white border-transparent' : isAcc ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-400 font-bold' : 'border-slate-200 dark:border-slate-800 text-slate-500'}`}>
                  <span>{i + 1}</span>
                  <span className="text-[9px]">{i === 0 ? 'STRONG' : isAcc ? 'ACC' : '·'}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1213 Music Transposition Calculator
const MusicTranspositionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [semitones, setSemitones] = useState(2);
  const [preferFlats, setPreferFlats] = useState(false);
  const [singleChord, setSingleChord] = useState('F#m7/C#');
  const [sheet, setSheet] = useState('C        G/B      Am7       F\nC        F        Dm7   G7  C');

  const transposedToken = useMemo(() => transposeChordToken(singleChord, semitones, preferFlats), [singleChord, semitones, preferFlats]);
  const transposedSheet = useMemo(() => transposeChordSheet(sheet, semitones, preferFlats), [sheet, semitones, preferFlats]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Transposes individual slash chords and full multi-line chord charts by ±11 semitones (or capo equivalents) with sharp/flat enharmonic control."
      copyText={transposedSheet}
      onReset={() => { setSemitones(2); setPreferFlats(false); setSingleChord('F#m7/C#'); }}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
          <div className="flex items-center gap-2 font-mono">
            <button type="button" onClick={() => setSemitones((s) => Math.max(-11, s - 1))} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 font-bold">−1 st</button>
            <span className="px-3 font-bold text-sm tabular-nums">{semitones >= 0 ? `+${semitones}` : semitones} semitone(s)</span>
            <button type="button" onClick={() => setSemitones((s) => Math.min(11, s + 1))} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 font-bold">+1 st</button>
          </div>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={preferFlats} onChange={(e) => setPreferFlats(e.target.checked)} />
            <span>Prefer Flats (Bb, Eb, Ab)</span>
          </label>
          <div className="flex items-center gap-2 font-mono">
            <input value={singleChord} onChange={(e) => setSingleChord(e.target.value)} className="w-28 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <span>→ <strong className="text-sm text-blue-600">{transposedToken}</strong></span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold">Source Chord / Progression Sheet</div>
            <textarea rows={6} value={sheet} onChange={(e) => setSheet(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-bold">Transposed Output</span>
              <button type="button" onClick={() => downloadText(transposedSheet, 'transposed-chords.txt')} className="text-blue-600 hover:underline font-medium">Download TXT</button>
            </div>
            <pre className="w-full min-h-[126px] p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono whitespace-pre-wrap">{transposedSheet}</pre>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch13MusicPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b13-1201': return <NoteFrequencyCalcTool {...props} />;
    case 'b13-1202': return <FrequencyToNoteTool {...props} />;
    case 'b13-1203': return <ScaleFinderTool {...props} />;
    case 'b13-1204': return <ChordFinderTool {...props} />;
    case 'b13-1205': return <ChordProgressionBuilderTool {...props} />;
    case 'b13-1206': return <CircleOfFifthsTool {...props} />;
    case 'b13-1207': return <KeySignatureIdentifierTool {...props} />;
    case 'b13-1208': return <IntervalIdentifierTool {...props} />;
    case 'b13-1209': return <PrecisionMetronomeTool {...props} />;
    case 'b13-1210': return <TapTempoDetectorTool {...props} />;
    case 'b13-1211': return <RhythmPatternBuilderTool {...props} />;
    case 'b13-1212': return <TimeSignatureExplorerTool {...props} />;
    case 'b13-1213': return <MusicTranspositionTool {...props} />;
    default: return null;
  }
}
