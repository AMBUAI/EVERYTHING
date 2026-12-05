import {makeB12Id} from '../suite17-health/batch12PetEngines';

export const NOTE_SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export const NOTE_FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export const ENHARMONIC_EQUIV: Record<string, string> = {
  'C#': 'Db', 'Db': 'C#',
  'D#': 'Eb', 'Eb': 'D#',
  'F#': 'Gb', 'Gb': 'F#',
  'G#': 'Ab', 'Ab': 'G#',
  'A#': 'Bb', 'Bb': 'A#',
};

const NOTE_SEMITONE_MAP: Record<string, number> = {
  C: 0, 'B#': 0,
  'C#': 1, DB: 1,
  D: 2,
  'D#': 3, EB: 3,
  E: 4, FB: 4,
  F: 5, 'E#': 5,
  'F#': 6, GB: 6,
  G: 7,
  'G#': 8, AB: 8,
  A: 9,
  'A#': 10, BB: 10,
  B: 11, CB: 11,
};

export function makeMusicId(prefix: string): string {
  return makeB12Id(prefix);
}

export function noteNameToSemitone(name: string): number | null {
  const cleaned = name.trim().replace(/♯/g, '#').replace(/♭/g, 'b');
  if (!cleaned) return null;
  const upper = cleaned[0].toUpperCase() + cleaned.slice(1).toUpperCase();
  return NOTE_SEMITONE_MAP[upper] ?? null;
}

export function noteToMidi(noteName: string, octave: number): number | null {
  const pc = noteNameToSemitone(noteName);
  if (pc === null || !Number.isInteger(octave) || octave < -1 || octave > 9) return null;
  return (octave + 1) * 12 + pc;
}

export function parseScientificNote(input: string): {note: string; octave: number; midi: number} | null {
  const m = input.trim().replace(/♯/g, '#').replace(/♭/g, 'b').match(/^([A-Ga-g][#b]?)(-?\d)$/);
  if (!m) return null;
  const rawNote = m[1][0].toUpperCase() + (m[1][1] ? m[1][1].toLowerCase() : '');
  const octave = Number(m[2]);
  const midi = noteToMidi(rawNote, octave);
  if (midi === null) return null;
  return {note: rawNote, octave, midi};
}

export function midiToNoteName(midi: number, preferFlats = false): {note: string; octave: number; label: string} {
  const rounded = Math.round(midi);
  const pc = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  const note = preferFlats ? NOTE_FLATS[pc] : NOTE_SHARPS[pc];
  return {note, octave, label: `${note}${octave}`};
}

export function midiToFrequencyHz(midi: number, a4Hz = 440): number {
  return a4Hz * Math.pow(2, (midi - 69) / 12);
}

export function noteToFrequencyInfo(
  noteName: string,
  octave: number,
  a4Hz = 440
): {ok: true; midi: number; frequencyHz: number; periodMs: number; wavelengthM: number; sharpLabel: string; flatLabel: string} | {ok: false; error: string} {
  if (!Number.isFinite(a4Hz) || a4Hz < 300 || a4Hz > 600) {
    return {ok: false, error: 'A4 reference pitch must be between 300 Hz and 600 Hz.'};
  }
  const midi = noteToMidi(noteName, octave);
  if (midi === null || midi < 0 || midi > 127) {
    return {ok: false, error: 'Specify a valid musical note across MIDI range (C-1 to G9).'};
  }
  const freq = midiToFrequencyHz(midi, a4Hz);
  const s = midiToNoteName(midi, false);
  const f = midiToNoteName(midi, true);
  return {
    ok: true,
    midi,
    frequencyHz: freq,
    periodMs: 1000 / freq,
    wavelengthM: 343 / freq,
    sharpLabel: s.label,
    flatLabel: f.label,
  };
}

export function frequencyToNoteInfo(
  hz: number,
  a4Hz = 440,
  preferFlats = false
): {
  ok: true;
  midi: number;
  note: string;
  octave: number;
  label: string;
  targetHz: number;
  cents: number;
  enharmonic: string | null;
} | {ok: false; error: string} {
  if (!Number.isFinite(hz) || hz < 15 || hz > 20000) {
    return {ok: false, error: 'Frequency must be between 15 Hz and 20,000 Hz.'};
  }
  if (!Number.isFinite(a4Hz) || a4Hz < 300 || a4Hz > 600) {
    return {ok: false, error: 'A4 reference pitch must be between 300 Hz and 600 Hz.'};
  }
  const midiFloat = 69 + 12 * Math.log2(hz / a4Hz);
  const nearestMidi = Math.round(midiFloat);
  const cents = (midiFloat - nearestMidi) * 100;
  const info = midiToNoteName(nearestMidi, preferFlats);
  const targetHz = midiToFrequencyHz(nearestMidi, a4Hz);
  return {
    ok: true,
    midi: nearestMidi,
    note: info.note,
    octave: info.octave,
    label: info.label,
    targetHz,
    cents,
    enharmonic: ENHARMONIC_EQUIV[info.note] ? `${ENHARMONIC_EQUIV[info.note]}${info.octave}` : null,
  };
}

export interface ScaleDef {
  id: string;
  name: string;
  intervals: number[];
  degrees: string[];
  stepsFormula: string;
}

export const MUSIC_SCALES: ScaleDef[] = [
  {id: 'major', name: 'Major (Ionian)', intervals: [0, 2, 4, 5, 7, 9, 11], degrees: ['1', '2', '3', '4', '5', '6', '7'], stepsFormula: 'W-W-H-W-W-W-H'},
  {id: 'natural_minor', name: 'Natural Minor (Aeolian)', intervals: [0, 2, 3, 5, 7, 8, 10], degrees: ['1', '2', 'b3', '4', '5', 'b6', 'b7'], stepsFormula: 'W-H-W-W-H-W-W'},
  {id: 'harmonic_minor', name: 'Harmonic Minor', intervals: [0, 2, 3, 5, 7, 8, 11], degrees: ['1', '2', 'b3', '4', '5', 'b6', '7'], stepsFormula: 'W-H-W-W-H-3H-H'},
  {id: 'melodic_minor', name: 'Melodic Minor (Asc.)', intervals: [0, 2, 3, 5, 7, 9, 11], degrees: ['1', '2', 'b3', '4', '5', '6', '7'], stepsFormula: 'W-H-W-W-W-W-H'},
  {id: 'dorian', name: 'Dorian Mode', intervals: [0, 2, 3, 5, 7, 9, 10], degrees: ['1', '2', 'b3', '4', '5', '6', 'b7'], stepsFormula: 'W-H-W-W-W-H-W'},
  {id: 'phrygian', name: 'Phrygian Mode', intervals: [0, 1, 3, 5, 7, 8, 10], degrees: ['1', 'b2', 'b3', '4', '5', 'b6', 'b7'], stepsFormula: 'H-W-W-W-H-W-W'},
  {id: 'lydian', name: 'Lydian Mode', intervals: [0, 2, 4, 6, 7, 9, 11], degrees: ['1', '2', '3', '#4', '5', '6', '7'], stepsFormula: 'W-W-W-H-W-W-H'},
  {id: 'mixolydian', name: 'Mixolydian Mode', intervals: [0, 2, 4, 5, 7, 9, 10], degrees: ['1', '2', '3', '4', '5', '6', 'b7'], stepsFormula: 'W-W-H-W-W-H-W'},
  {id: 'locrian', name: 'Locrian Mode', intervals: [0, 1, 3, 5, 6, 8, 10], degrees: ['1', 'b2', 'b3', '4', 'b5', 'b6', 'b7'], stepsFormula: 'H-W-W-H-W-W-W'},
  {id: 'major_pent', name: 'Major Pentatonic', intervals: [0, 2, 4, 7, 9], degrees: ['1', '2', '3', '5', '6'], stepsFormula: 'W-W-3H-W-3H'},
  {id: 'minor_pent', name: 'Minor Pentatonic', intervals: [0, 3, 5, 7, 10], degrees: ['1', 'b3', '4', '5', 'b7'], stepsFormula: '3H-W-W-3H-W'},
  {id: 'blues', name: 'Blues Scale', intervals: [0, 3, 5, 6, 7, 10], degrees: ['1', 'b3', '4', 'b5', '5', 'b7'], stepsFormula: '3H-W-H-H-3H-W'},
];

export const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

export function getScaleNotes(root: string, scaleId: string, preferFlats?: boolean): {
  root: string;
  scale: ScaleDef;
  notes: string[];
  semitones: number[];
} {
  const scale = MUSIC_SCALES.find((s) => s.id === scaleId) || MUSIC_SCALES[0];
  const rootPc = noteNameToSemitone(root) ?? 0;
  const useFlats = preferFlats ?? (root.includes('b') || FLAT_KEYS.has(root));
  const table = useFlats ? NOTE_FLATS : NOTE_SHARPS;
  const semitones = scale.intervals.map((i) => (rootPc + i) % 12);
  const notes = semitones.map((pc) => table[pc]);
  return {root: table[rootPc], scale, notes, semitones};
}

export interface ChordDef {
  id: string;
  symbol: string;
  name: string;
  intervals: number[];
  degrees: string[];
}

export const CHORD_TYPES: ChordDef[] = [
  {id: 'maj', symbol: '', name: 'Major Triad', intervals: [0, 4, 7], degrees: ['1', '3', '5']},
  {id: 'min', symbol: 'm', name: 'Minor Triad', intervals: [0, 3, 7], degrees: ['1', 'b3', '5']},
  {id: 'dim', symbol: 'dim', name: 'Diminished Triad', intervals: [0, 3, 6], degrees: ['1', 'b3', 'b5']},
  {id: 'aug', symbol: 'aug', name: 'Augmented Triad', intervals: [0, 4, 8], degrees: ['1', '3', '#5']},
  {id: 'sus2', symbol: 'sus2', name: 'Suspended 2nd', intervals: [0, 2, 7], degrees: ['1', '2', '5']},
  {id: 'sus4', symbol: 'sus4', name: 'Suspended 4th', intervals: [0, 5, 7], degrees: ['1', '4', '5']},
  {id: '5', symbol: '5', name: 'Power Chord (5)', intervals: [0, 7], degrees: ['1', '5']},
  {id: '7', symbol: '7', name: 'Dominant 7th', intervals: [0, 4, 7, 10], degrees: ['1', '3', '5', 'b7']},
  {id: 'maj7', symbol: 'maj7', name: 'Major 7th', intervals: [0, 4, 7, 11], degrees: ['1', '3', '5', '7']},
  {id: 'm7', symbol: 'm7', name: 'Minor 7th', intervals: [0, 3, 7, 10], degrees: ['1', 'b3', '5', 'b7']},
  {id: 'm7b5', symbol: 'm7b5', name: 'Half-Diminished 7th', intervals: [0, 3, 6, 10], degrees: ['1', 'b3', 'b5', 'b7']},
  {id: 'dim7', symbol: 'dim7', name: 'Diminished 7th', intervals: [0, 3, 6, 9], degrees: ['1', 'b3', 'b5', 'bb7']},
  {id: 'add9', symbol: 'add9', name: 'Major Add9', intervals: [0, 4, 7, 14], degrees: ['1', '3', '5', '9']},
  {id: 'maj9', symbol: 'maj9', name: 'Major 9th', intervals: [0, 4, 7, 11, 14], degrees: ['1', '3', '5', '7', '9']},
  {id: 'm9', symbol: 'm9', name: 'Minor 9th', intervals: [0, 3, 7, 10, 14], degrees: ['1', 'b3', '5', 'b7', '9']},
  {id: '6', symbol: '6', name: 'Major 6th', intervals: [0, 4, 7, 9], degrees: ['1', '3', '5', '6']},
  {id: 'm6', symbol: 'm6', name: 'Minor 6th', intervals: [0, 3, 7, 9], degrees: ['1', 'b3', '5', '6']},
];

export function buildChordNotes(root: string, chordId: string, baseOctave = 4, preferFlats?: boolean): {
  chordName: string;
  symbol: string;
  notes: string[];
  midis: number[];
  semitones: number[];
} {
  const def = CHORD_TYPES.find((c) => c.id === chordId) || CHORD_TYPES[0];
  const rootPc = noteNameToSemitone(root) ?? 0;
  const useFlats = preferFlats ?? (root.includes('b') || FLAT_KEYS.has(root));
  const table = useFlats ? NOTE_FLATS : NOTE_SHARPS;
  const rootMidi = (baseOctave + 1) * 12 + rootPc;
  const midis = def.intervals.map((i) => rootMidi + i);
  const semitones = def.intervals.map((i) => (rootPc + i) % 12);
  const notes = semitones.map((pc) => table[pc]);
  return {
    chordName: `${table[rootPc]} ${def.name}`,
    symbol: `${table[rootPc]}${def.symbol}`,
    notes,
    midis,
    semitones,
  };
}

export function identifyChordsFromNotes(noteNames: string[], preferFlats = false): Array<{
  symbol: string;
  root: string;
  chordName: string;
  inversion: string;
}> {
  const pcs = Array.from(
    new Set(noteNames.map(noteNameToSemitone).filter((x): x is number => x !== null))
  );
  if (pcs.length < 2) return [];
  const table = preferFlats ? NOTE_FLATS : NOTE_SHARPS;
  const firstPc = noteNameToSemitone(noteNames[0] || '') ?? pcs[0];
  const matches: Array<{symbol: string; root: string; chordName: string; inversion: string}> = [];

  for (const candRoot of pcs) {
    const relSet = new Set(pcs.map((p) => (p - candRoot + 12) % 12));
    for (const def of CHORD_TYPES) {
      const defSet = new Set(def.intervals.map((i) => i % 12));
      if (relSet.size === defSet.size && Array.from(defSet).every((x) => relSet.has(x))) {
        const rootName = table[candRoot];
        const bassName = table[firstPc];
        const isSlash = firstPc !== candRoot;
        matches.push({
          symbol: `${rootName}${def.symbol}${isSlash ? `/${bassName}` : ''}`,
          root: rootName,
          chordName: def.name,
          inversion: isSlash ? `Bass on ${bassName}` : 'Root position',
        });
      }
    }
  }
  return matches;
}

export interface KeySignatureRecord {
  major: string;
  minor: string;
  count: number; // + for sharps, - for flats
  accidentals: string[];
  diatonicChords: Array<{roman: string; chord: string; quality: string}>;
  circleAngleDeg: number;
}

export const KEY_SIGNATURES: KeySignatureRecord[] = [
  {major: 'C', minor: 'Am', count: 0, accidentals: [], circleAngleDeg: 0, diatonicChords: [
    {roman: 'I', chord: 'C', quality: 'Major'}, {roman: 'ii', chord: 'Dm', quality: 'Minor'}, {roman: 'iii', chord: 'Em', quality: 'Minor'},
    {roman: 'IV', chord: 'F', quality: 'Major'}, {roman: 'V', chord: 'G', quality: 'Major'}, {roman: 'vi', chord: 'Am', quality: 'Minor'}, {roman: 'vii°', chord: 'Bdim', quality: 'Diminished'},
  ]},
  {major: 'G', minor: 'Em', count: 1, accidentals: ['F#'], circleAngleDeg: 30, diatonicChords: [
    {roman: 'I', chord: 'G', quality: 'Major'}, {roman: 'ii', chord: 'Am', quality: 'Minor'}, {roman: 'iii', chord: 'Bm', quality: 'Minor'},
    {roman: 'IV', chord: 'C', quality: 'Major'}, {roman: 'V', chord: 'D', quality: 'Major'}, {roman: 'vi', chord: 'Em', quality: 'Minor'}, {roman: 'vii°', chord: 'F#dim', quality: 'Diminished'},
  ]},
  {major: 'D', minor: 'Bm', count: 2, accidentals: ['F#', 'C#'], circleAngleDeg: 60, diatonicChords: [
    {roman: 'I', chord: 'D', quality: 'Major'}, {roman: 'ii', chord: 'Em', quality: 'Minor'}, {roman: 'iii', chord: 'F#m', quality: 'Minor'},
    {roman: 'IV', chord: 'G', quality: 'Major'}, {roman: 'V', chord: 'A', quality: 'Major'}, {roman: 'vi', chord: 'Bm', quality: 'Minor'}, {roman: 'vii°', chord: 'C#dim', quality: 'Diminished'},
  ]},
  {major: 'A', minor: 'F#m', count: 3, accidentals: ['F#', 'C#', 'G#'], circleAngleDeg: 90, diatonicChords: [
    {roman: 'I', chord: 'A', quality: 'Major'}, {roman: 'ii', chord: 'Bm', quality: 'Minor'}, {roman: 'iii', chord: 'C#m', quality: 'Minor'},
    {roman: 'IV', chord: 'D', quality: 'Major'}, {roman: 'V', chord: 'E', quality: 'Major'}, {roman: 'vi', chord: 'F#m', quality: 'Minor'}, {roman: 'vii°', chord: 'G#dim', quality: 'Diminished'},
  ]},
  {major: 'E', minor: 'C#m', count: 4, accidentals: ['F#', 'C#', 'G#', 'D#'], circleAngleDeg: 120, diatonicChords: [
    {roman: 'I', chord: 'E', quality: 'Major'}, {roman: 'ii', chord: 'F#m', quality: 'Minor'}, {roman: 'iii', chord: 'G#m', quality: 'Minor'},
    {roman: 'IV', chord: 'A', quality: 'Major'}, {roman: 'V', chord: 'B', quality: 'Major'}, {roman: 'vi', chord: 'C#m', quality: 'Minor'}, {roman: 'vii°', chord: 'D#dim', quality: 'Diminished'},
  ]},
  {major: 'B', minor: 'G#m', count: 5, accidentals: ['F#', 'C#', 'G#', 'D#', 'A#'], circleAngleDeg: 150, diatonicChords: [
    {roman: 'I', chord: 'B', quality: 'Major'}, {roman: 'ii', chord: 'C#m', quality: 'Minor'}, {roman: 'iii', chord: 'D#m', quality: 'Minor'},
    {roman: 'IV', chord: 'E', quality: 'Major'}, {roman: 'V', chord: 'F#', quality: 'Major'}, {roman: 'vi', chord: 'G#m', quality: 'Minor'}, {roman: 'vii°', chord: 'A#dim', quality: 'Diminished'},
  ]},
  {major: 'F#', minor: 'D#m', count: 6, accidentals: ['F#', 'C#', 'G#', 'D#', 'A#', 'E#'], circleAngleDeg: 180, diatonicChords: [
    {roman: 'I', chord: 'F#', quality: 'Major'}, {roman: 'ii', chord: 'G#m', quality: 'Minor'}, {roman: 'iii', chord: 'A#m', quality: 'Minor'},
    {roman: 'IV', chord: 'B', quality: 'Major'}, {roman: 'V', chord: 'C#', quality: 'Major'}, {roman: 'vi', chord: 'D#m', quality: 'Minor'}, {roman: 'vii°', chord: 'E#dim', quality: 'Diminished'},
  ]},
  {major: 'Gb', minor: 'Ebm', count: -6, accidentals: ['Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'], circleAngleDeg: 180, diatonicChords: [
    {roman: 'I', chord: 'Gb', quality: 'Major'}, {roman: 'ii', chord: 'Abm', quality: 'Minor'}, {roman: 'iii', chord: 'Bbm', quality: 'Minor'},
    {roman: 'IV', chord: 'Cb', quality: 'Major'}, {roman: 'V', chord: 'Db', quality: 'Major'}, {roman: 'vi', chord: 'Ebm', quality: 'Minor'}, {roman: 'vii°', chord: 'Fdim', quality: 'Diminished'},
  ]},
  {major: 'Db', minor: 'Bbm', count: -5, accidentals: ['Bb', 'Eb', 'Ab', 'Db', 'Gb'], circleAngleDeg: 210, diatonicChords: [
    {roman: 'I', chord: 'Db', quality: 'Major'}, {roman: 'ii', chord: 'Ebm', quality: 'Minor'}, {roman: 'iii', chord: 'Fm', quality: 'Minor'},
    {roman: 'IV', chord: 'Gb', quality: 'Major'}, {roman: 'V', chord: 'Ab', quality: 'Major'}, {roman: 'vi', chord: 'Bbm', quality: 'Minor'}, {roman: 'vii°', chord: 'Cdim', quality: 'Diminished'},
  ]},
  {major: 'Ab', minor: 'Fm', count: -4, accidentals: ['Bb', 'Eb', 'Ab', 'Db'], circleAngleDeg: 240, diatonicChords: [
    {roman: 'I', chord: 'Ab', quality: 'Major'}, {roman: 'ii', chord: 'Bbm', quality: 'Minor'}, {roman: 'iii', chord: 'Cm', quality: 'Minor'},
    {roman: 'IV', chord: 'Db', quality: 'Major'}, {roman: 'V', chord: 'Eb', quality: 'Major'}, {roman: 'vi', chord: 'Fm', quality: 'Minor'}, {roman: 'vii°', chord: 'Gdim', quality: 'Diminished'},
  ]},
  {major: 'Eb', minor: 'Cm', count: -3, accidentals: ['Bb', 'Eb', 'Ab'], circleAngleDeg: 270, diatonicChords: [
    {roman: 'I', chord: 'Eb', quality: 'Major'}, {roman: 'ii', chord: 'Fm', quality: 'Minor'}, {roman: 'iii', chord: 'Gm', quality: 'Minor'},
    {roman: 'IV', chord: 'Ab', quality: 'Major'}, {roman: 'V', chord: 'Bb', quality: 'Major'}, {roman: 'vi', chord: 'Cm', quality: 'Minor'}, {roman: 'vii°', chord: 'Ddim', quality: 'Diminished'},
  ]},
  {major: 'Bb', minor: 'Gm', count: -2, accidentals: ['Bb', 'Eb'], circleAngleDeg: 300, diatonicChords: [
    {roman: 'I', chord: 'Bb', quality: 'Major'}, {roman: 'ii', chord: 'Cm', quality: 'Minor'}, {roman: 'iii', chord: 'Dm', quality: 'Minor'},
    {roman: 'IV', chord: 'Eb', quality: 'Major'}, {roman: 'V', chord: 'F', quality: 'Major'}, {roman: 'vi', chord: 'Gm', quality: 'Minor'}, {roman: 'vii°', chord: 'Adim', quality: 'Diminished'},
  ]},
  {major: 'F', minor: 'Dm', count: -1, accidentals: ['Bb'], circleAngleDeg: 330, diatonicChords: [
    {roman: 'I', chord: 'F', quality: 'Major'}, {roman: 'ii', chord: 'Gm', quality: 'Minor'}, {roman: 'iii', chord: 'Am', quality: 'Minor'},
    {roman: 'IV', chord: 'Bb', quality: 'Major'}, {roman: 'V', chord: 'C', quality: 'Major'}, {roman: 'vi', chord: 'Dm', quality: 'Minor'}, {roman: 'vii°', chord: 'Edim', quality: 'Diminished'},
  ]},
];

export const INTERVAL_NAMES_SIMPLE: Record<number, {name: string; short: string; quality: string}> = {
  0: {name: 'Perfect Unison', short: 'P1', quality: 'Perfect'},
  1: {name: 'Minor 2nd', short: 'm2', quality: 'Minor'},
  2: {name: 'Major 2nd', short: 'M2', quality: 'Major'},
  3: {name: 'Minor 3rd', short: 'm3', quality: 'Minor'},
  4: {name: 'Major 3rd', short: 'M3', quality: 'Major'},
  5: {name: 'Perfect 4th', short: 'P4', quality: 'Perfect'},
  6: {name: 'Tritone (Aug 4th / Dim 5th)', short: 'TT / d5', quality: 'Augmented / Diminished'},
  7: {name: 'Perfect 5th', short: 'P5', quality: 'Perfect'},
  8: {name: 'Minor 6th', short: 'm6', quality: 'Minor'},
  9: {name: 'Major 6th', short: 'M6', quality: 'Major'},
  10: {name: 'Minor 7th', short: 'm7', quality: 'Minor'},
  11: {name: 'Major 7th', short: 'M7', quality: 'Major'},
  12: {name: 'Perfect Octave', short: 'P8', quality: 'Perfect'},
};

export function calculateMusicInterval(midiA: number, midiB: number): {
  semitones: number;
  direction: 'Ascending' | 'Descending' | 'Unison';
  simpleName: string;
  compoundName: string;
  inversionName: string;
  freqRatio: string;
} {
  const diff = midiB - midiA;
  const absSt = Math.abs(diff);
  const direction = diff > 0 ? 'Ascending' : diff < 0 ? 'Descending' : 'Unison';
  const octaves = Math.floor(absSt / 12);
  const modSt = absSt % 12;
  const simple = INTERVAL_NAMES_SIMPLE[absSt <= 12 ? absSt : modSt];
  const compoundDegMap: Record<number, string> = {
    0: 'Octave', 1: 'Minor 9th', 2: 'Major 9th', 3: 'Minor 10th', 4: 'Major 10th',
    5: 'Perfect 11th', 6: 'Aug 11th / Dim 12th', 7: 'Perfect 12th', 8: 'Minor 13th',
    9: 'Major 13th', 10: 'Minor 14th', 11: 'Major 14th',
  };
  const compoundName = absSt <= 12
    ? simple.name
    : absSt === 24
      ? 'Double Octave (P15)'
      : octaves === 1
        ? `${compoundDegMap[modSt]} (Compound)`
        : `${simple.name} + ${octaves} octave(s)`;
  const invSt = (12 - modSt) % 12;
  const inversionName = modSt === 0 ? 'Perfect Octave / Unison' : INTERVAL_NAMES_SIMPLE[invSt].name;
  const ratio = Math.pow(2, absSt / 12);
  return {
    semitones: absSt,
    direction,
    simpleName: simple.name,
    compoundName,
    inversionName,
    freqRatio: ratio.toFixed(4),
  };
}

export function transposeNoteSymbol(noteStr: string, semitones: number, preferFlats: boolean): string {
  const pc = noteNameToSemitone(noteStr);
  if (pc === null) return noteStr;
  const nextPc = ((pc + semitones) % 12 + 12) % 12;
  return (preferFlats ? NOTE_FLATS : NOTE_SHARPS)[nextPc];
}

export function transposeChordToken(token: string, semitones: number, preferFlats: boolean): string {
  const m = token.match(/^([A-Ga-g][#b♯♭]?)(.*)$/);
  if (!m) return token;
  const root = m[1];
  let rest = m[2] || '';
  const slashIdx = rest.indexOf('/');
  if (slashIdx >= 0) {
    const quality = rest.slice(0, slashIdx);
    const bass = rest.slice(slashIdx + 1);
    const nextBass = transposeNoteSymbol(bass, semitones, preferFlats);
    rest = `${quality}/${nextBass}`;
  }
  const nextRoot = transposeNoteSymbol(root, semitones, preferFlats);
  return `${nextRoot}${rest}`;
}

export function transposeChordSheet(text: string, semitones: number, preferFlats: boolean): string {
  return text
    .split('\n')
    .map((line) =>
      line.replace(/(^|\s|\|)([A-G][#b]?(?:maj|min|m|dim|aug|sus|add|\d)*?(?:\/[A-G][#b]?)?)(?=\s|\||$)/g, (full, pre, tok) => {
        return `${pre}${transposeChordToken(tok, semitones, preferFlats)}`;
      })
    )
    .join('\n');
}

export function computeTapTempoStats(timestampsMs: number[]): {
  bpm: number | null;
  lastBpm: number | null;
  avgIntervalMs: number | null;
  stabilityPct: number | null;
} {
  if (timestampsMs.length < 2) {
    return {bpm: null, lastBpm: null, avgIntervalMs: null, stabilityPct: null};
  }
  const intervals: number[] = [];
  for (let i = 1; i < timestampsMs.length; i++) {
    const dt = timestampsMs[i] - timestampsMs[i - 1];
    if (dt > 100 && dt < 4000) intervals.push(dt);
  }
  if (intervals.length === 0) {
    return {bpm: null, lastBpm: null, avgIntervalMs: null, stabilityPct: null};
  }
  const recent = intervals.slice(-8);
  const avgMs = recent.reduce((a, b) => a + b, 0) / recent.length;
  const bpm = 60000 / avgMs;
  const lastBpm = 60000 / recent[recent.length - 1];
  const variance = recent.reduce((acc, x) => acc + (x - avgMs) ** 2, 0) / recent.length;
  const cv = Math.sqrt(variance) / avgMs;
  const stabilityPct = Math.max(0, Math.min(100, (1 - cv) * 100));
  return {
    bpm: Number(bpm.toFixed(1)),
    lastBpm: Number(lastBpm.toFixed(1)),
    avgIntervalMs: Number(avgMs.toFixed(1)),
    stabilityPct: Number(stabilityPct.toFixed(1)),
  };
}

export function estimateStringTension(params: {
  scaleLengthInches: number;
  gaugeInches: number;
  frequencyHz: number;
  wound: boolean;
}): {
  tensionLbs: number;
  tensionKg: number;
  tensionN: number;
  unitWeightLbPerIn: number;
} {
  // Approximate steel unit mass formula: plain wire density ~ 0.2836 lb/in^3; wound composite ~ 81% packing factor
  const radius = params.gaugeInches / 2;
  const area = Math.PI * radius * radius;
  const densityLbIn3 = params.wound ? 0.2836 * 0.81 : 0.2836;
  const uw = area * densityLbIn3; // lb/in
  // Mersenne law in imperial engineering units: T_lbs = (UW * (2 * L * f)^2) / 386.0886
  const v = 2 * params.scaleLengthInches * params.frequencyHz;
  const tensionLbs = (uw * v * v) / 386.0886;
  const tensionKg = tensionLbs * 0.45359237;
  const tensionN = tensionKg * 9.80665;
  return {
    tensionLbs: Number(tensionLbs.toFixed(2)),
    tensionKg: Number(tensionKg.toFixed(2)),
    tensionN: Number(tensionN.toFixed(1)),
    unitWeightLbPerIn: Number(uw.toFixed(7)),
  };
}

export function buildMusicXmlDocument(params: {
  title: string;
  composer: string;
  tempoBpm: number;
  timeBeats: number;
  timeBeatType: number;
  notes: Array<{step: string; alter?: number; octave: number; durationQuarters: number; chordSymbol?: string}>;
}): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const divisions = 4;
  const typeFromQuarters = (q: number) => (q >= 4 ? 'whole' : q >= 2 ? 'half' : q >= 1 ? 'quarter' : q >= 0.5 ? 'eighth' : '16th');
  const measureNotes = params.notes.map((n, idx) => {
    const dur = Math.max(1, Math.round(n.durationQuarters * divisions));
    const harmony = n.chordSymbol
      ? `      <harmony><root><root-step>${esc(n.chordSymbol[0] || 'C')}</root-step></root><kind text="${esc(n.chordSymbol)}">major</kind></harmony>\n`
      : '';
    const attr = idx === 0
      ? `      <attributes>\n        <divisions>${divisions}</divisions>\n        <key><fifths>0</fifths></key>\n        <time><beats>${params.timeBeats}</beats><beat-type>${params.timeBeatType}</beat-type></time>\n        <clef><sign>G</sign><line>2</line></clef>\n      </attributes>\n`
      : '';
    return `${attr}${harmony}      <note>\n        <pitch><step>${esc(n.step)}</step>${n.alter ? `<alter>${n.alter}</alter>` : ''}<octave>${n.octave}</octave></pitch>\n        <duration>${dur}</duration>\n        <type>${typeFromQuarters(n.durationQuarters)}</type>\n      </note>`;
  }).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">',
    '<score-partwise version="3.1">',
    `  <work><work-title>${esc(params.title || 'Untitled Transcription')}</work-title></work>`,
    `  <identification><creator type="composer">${esc(params.composer || 'User')}</creator></identification>`,
    '  <part-list><score-part id="P1"><part-name>Part 1</part-name></score-part></part-list>',
    '  <part id="P1">',
    '    <measure number="1">',
    `      <direction placement="above"><sound tempo="${Math.round(params.tempoBpm)}"/></direction>`,
    measureNotes,
    '    </measure>',
    '  </part>',
    '</score-partwise>',
  ].join('\n');
}

// Normalized autocorrelation / YIN-inspired pitch detector on Float32 PCM buffer
export function detectPitchFromPcmBuffer(
  buffer: Float32Array,
  sampleRate: number,
  minHz = 55,
  maxHz = 1400
): {hz: number; clarity: number; rms: number} | null {
  const n = buffer.length;
  if (n < 64 || sampleRate <= 0) return null;

  let rmsSum = 0;
  for (let i = 0; i < n; i++) rmsSum += buffer[i] * buffer[i];
  const rms = Math.sqrt(rmsSum / n);
  if (rms < 0.008) return null; // noise gate

  const minLag = Math.max(2, Math.floor(sampleRate / maxHz));
  const maxLag = Math.min(Math.floor(n / 2), Math.ceil(sampleRate / minHz));
  if (maxLag <= minLag) return null;

  const nsdf = new Float64Array(maxLag + 1);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let acf = 0;
    let norm = 0;
    const limit = n - lag;
    for (let i = 0; i < limit; i++) {
      const a = buffer[i];
      const b = buffer[i + lag];
      acf += a * b;
      norm += a * a + b * b;
    }
    nsdf[lag] = norm > 0 ? (2 * acf) / norm : 0;
  }

  // Pick first significant peak above clarity threshold after initial decline
  let bestLag = -1;
  let bestVal = -1;
  let maxOverall = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (nsdf[lag] > maxOverall) maxOverall = nsdf[lag];
  }
  if (maxOverall < 0.5) return null;

  const threshold = Math.max(0.55, maxOverall * 0.85);
  let inPeak = false;
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (nsdf[lag] >= threshold) {
      inPeak = true;
      if (nsdf[lag] > bestVal) {
        bestVal = nsdf[lag];
        bestLag = lag;
      }
    } else if (inPeak) {
      break;
    }
  }
  if (bestLag <= 0) return null;

  // Parabolic interpolation around bestLag for sub-sample precision
  const y0 = nsdf[bestLag - 1] ?? bestVal;
  const y1 = bestVal;
  const y2 = nsdf[bestLag + 1] ?? bestVal;
  const denom = 2 * (y0 - 2 * y1 + y2);
  const shift = denom !== 0 ? (y0 - y2) / denom : 0;
  const refinedLag = bestLag + Math.max(-0.5, Math.min(0.5, shift));
  const hz = sampleRate / refinedLag;
  if (!Number.isFinite(hz) || hz < minHz || hz > maxHz) return null;
  return {hz: Number(hz.toFixed(2)), clarity: Number(bestVal.toFixed(3)), rms: Number(rms.toFixed(4))};
}

export const INSTRUMENT_TUNINGS: Array<{
  id: string;
  label: string;
  instrument: string;
  scaleLengthIn: number;
  strings: Array<{name: string; note: string; octave: number; gaugeIn: number; wound: boolean}>;
}> = [
  {
    id: 'guitar_std',
    label: 'Guitar Standard (EADGBE)',
    instrument: '6-String Guitar',
    scaleLengthIn: 25.5,
    strings: [
      {name: '6th (Low E)', note: 'E', octave: 2, gaugeIn: 0.046, wound: true},
      {name: '5th (A)', note: 'A', octave: 2, gaugeIn: 0.036, wound: true},
      {name: '4th (D)', note: 'D', octave: 3, gaugeIn: 0.026, wound: true},
      {name: '3rd (G)', note: 'G', octave: 3, gaugeIn: 0.017, wound: false},
      {name: '2nd (B)', note: 'B', octave: 3, gaugeIn: 0.013, wound: false},
      {name: '1st (High E)', note: 'E', octave: 4, gaugeIn: 0.010, wound: false},
    ],
  },
  {
    id: 'guitar_drop_d',
    label: 'Guitar Drop D (DADGBE)',
    instrument: '6-String Guitar',
    scaleLengthIn: 25.5,
    strings: [
      {name: '6th (D)', note: 'D', octave: 2, gaugeIn: 0.048, wound: true},
      {name: '5th (A)', note: 'A', octave: 2, gaugeIn: 0.036, wound: true},
      {name: '4th (D)', note: 'D', octave: 3, gaugeIn: 0.026, wound: true},
      {name: '3rd (G)', note: 'G', octave: 3, gaugeIn: 0.017, wound: false},
      {name: '2nd (B)', note: 'B', octave: 3, gaugeIn: 0.013, wound: false},
      {name: '1st (High E)', note: 'E', octave: 4, gaugeIn: 0.010, wound: false},
    ],
  },
  {
    id: 'guitar_dadgad',
    label: 'Guitar DADGAD',
    instrument: '6-String Guitar',
    scaleLengthIn: 25.4,
    strings: [
      {name: '6th (D)', note: 'D', octave: 2, gaugeIn: 0.052, wound: true},
      {name: '5th (A)', note: 'A', octave: 2, gaugeIn: 0.038, wound: true},
      {name: '4th (D)', note: 'D', octave: 3, gaugeIn: 0.028, wound: true},
      {name: '3rd (G)', note: 'G', octave: 3, gaugeIn: 0.020, wound: false},
      {name: '2nd (A)', note: 'A', octave: 3, gaugeIn: 0.015, wound: false},
      {name: '1st (D)', note: 'D', octave: 4, gaugeIn: 0.012, wound: false},
    ],
  },
  {
    id: 'guitar_open_g',
    label: 'Guitar Open G (DGDGBD)',
    instrument: '6-String Guitar',
    scaleLengthIn: 25.5,
    strings: [
      {name: '6th (D)', note: 'D', octave: 2, gaugeIn: 0.048, wound: true},
      {name: '5th (G)', note: 'G', octave: 2, gaugeIn: 0.036, wound: true},
      {name: '4th (D)', note: 'D', octave: 3, gaugeIn: 0.026, wound: true},
      {name: '3rd (G)', note: 'G', octave: 3, gaugeIn: 0.017, wound: false},
      {name: '2nd (B)', note: 'B', octave: 3, gaugeIn: 0.013, wound: false},
      {name: '1st (D)', note: 'D', octave: 4, gaugeIn: 0.011, wound: false},
    ],
  },
  {
    id: 'bass_4',
    label: '4-String Bass Standard (EADG)',
    instrument: 'Bass Guitar',
    scaleLengthIn: 34,
    strings: [
      {name: '4th (E)', note: 'E', octave: 1, gaugeIn: 0.105, wound: true},
      {name: '3rd (A)', note: 'A', octave: 1, gaugeIn: 0.085, wound: true},
      {name: '2nd (D)', note: 'D', octave: 2, gaugeIn: 0.065, wound: true},
      {name: '1st (G)', note: 'G', octave: 2, gaugeIn: 0.045, wound: true},
    ],
  },
  {
    id: 'ukulele_std',
    label: 'Ukulele Standard (GCEA)',
    instrument: 'Ukulele',
    scaleLengthIn: 15,
    strings: [
      {name: '4th (G4)', note: 'G', octave: 4, gaugeIn: 0.028, wound: false},
      {name: '3rd (C4)', note: 'C', octave: 4, gaugeIn: 0.034, wound: false},
      {name: '2nd (E4)', note: 'E', octave: 4, gaugeIn: 0.030, wound: false},
      {name: '1st (A4)', note: 'A', octave: 4, gaugeIn: 0.024, wound: false},
    ],
  },
  {
    id: 'violin_std',
    label: 'Violin Standard (GDAE)',
    instrument: 'Violin',
    scaleLengthIn: 13,
    strings: [
      {name: 'G (G3)', note: 'G', octave: 3, gaugeIn: 0.030, wound: true},
      {name: 'D (D4)', note: 'D', octave: 4, gaugeIn: 0.024, wound: true},
      {name: 'A (A4)', note: 'A', octave: 4, gaugeIn: 0.018, wound: true},
      {name: 'E (E5)', note: 'E', octave: 5, gaugeIn: 0.010, wound: false},
    ],
  },
];

// Clean Web Audio helper for short polyphonic note/chord audition
export function playFrequenciesWebAudio(freqsHz: number[], durationSec = 0.6, wave: OscillatorType = 'triangle', staggerSec = 0): void {
  if (typeof window === 'undefined') return;
  const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.value = Math.min(0.35, 0.7 / Math.max(1, freqsHz.length));
  master.connect(ctx.destination);

  freqsHz.forEach((hz, idx) => {
    if (!Number.isFinite(hz) || hz <= 0) return;
    const t0 = now + idx * staggerSec;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(hz, t0);
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(1, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + durationSec);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.03);
  });

  setTimeout(() => {
    ctx.close().catch(() => {});
  }, (durationSec + freqsHz.length * staggerSec + 0.15) * 1000);
}
