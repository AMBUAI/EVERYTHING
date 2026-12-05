import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyzeDocumentReadability,
  calcWcagContrast,
  inspectHtmlAccessibility,
} from '../suite20-productivity/batch08ProdAccessEngines';
import {simulateCvdRgb, type CvdSimMode} from './accessibilityEngines';

function uid(prefix: string): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

// =========================================================================
// #787 TEXT-TO-SPEECH READER
// =========================================================================
const TextToSpeechReaderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [text, setText] = useState(
    'Accessible design ensures that every person can read, navigate, and interact with digital tools comfortably regardless of ability or device context.'
  );
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState('');
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(1);
  const [status, setStatus] = useState<'idle' | 'speaking' | 'paused'>('idle');
  const [boundaryIdx, setBoundaryIdx] = useState<{start: number; len: number} | null>(null);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!supported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
      if (list.length > 0 && !selectedVoiceUri) {
        const def = list.find((v) => v.default) || list[0];
        if (def) setSelectedVoiceUri(def.voiceURI);
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.cancel();
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [supported, selectedVoiceUri]);

  const speak = () => {
    if (!supported) {
      showToast('Speech Synthesis is unavailable in this browser.', 'error');
      return;
    }
    const clean = text.trim();
    if (!clean) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(clean);
    const chosen = voices.find((v) => v.voiceURI === selectedVoiceUri);
    if (chosen) utt.voice = chosen;
    utt.rate = rate;
    utt.pitch = pitch;
    utt.onstart = () => setStatus('speaking');
    utt.onpause = () => setStatus('paused');
    utt.onresume = () => setStatus('speaking');
    utt.onend = () => {
      setStatus('idle');
      setBoundaryIdx(null);
    };
    utt.onerror = () => {
      setStatus('idle');
      setBoundaryIdx(null);
    };
    utt.onboundary = (e) => {
      const len = e.charLength || clean.slice(e.charIndex).search(/\s|$/) || 1;
      setBoundaryIdx({start: e.charIndex, len});
    };
    window.speechSynthesis.speak(utt);
  };

  const pauseOrResume = () => {
    if (!supported) return;
    if (status === 'speaking') {
      window.speechSynthesis.pause();
      setStatus('paused');
    } else if (status === 'paused') {
      window.speechSynthesis.resume();
      setStatus('speaking');
    }
  };

  const stop = () => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setStatus('idle');
    setBoundaryIdx(null);
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Read text aloud using your browser's Speech Synthesis voices with rate/pitch sliders, pause/resume controls, and live spoken word highlight when supported by the selected voice."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Voice availability, offline capability, and word-boundary highlighting depend on your operating system and browser speech engine ({voices.length} voice(s) detected).
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label>
              Voice
              <select value={selectedVoiceUri} onChange={(e) => setSelectedVoiceUri(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {voices.length === 0 ? (
                  <option value="">Default browser voice</option>
                ) : (
                  voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>
                  ))
                )}
              </select>
            </label>
            <label>
              Rate: <span className="font-mono">{rate.toFixed(2)}x</span>
              <input type="range" min={0.5} max={2} step={0.05} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="block w-full mt-2" />
            </label>
            <label>
              Pitch: <span className="font-mono">{pitch.toFixed(2)}</span>
              <input type="range" min={0.5} max={2} step={0.05} value={pitch} onChange={(e) => setPitch(Number(e.target.value))} className="block w-full mt-2" />
            </label>
          </div>

          <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed" />

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={speak} disabled={!supported} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold disabled:opacity-50">Speak</button>
            <button type="button" onClick={pauseOrResume} disabled={!supported || status === 'idle'} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium disabled:opacity-40">
              {status === 'paused' ? 'Resume' : 'Pause'}
            </button>
            <button type="button" onClick={stop} disabled={!supported || status === 'idle'} className="h-8 px-3 rounded bg-red-600 text-white font-medium disabled:opacity-40">Stop</button>
          </div>

          {boundaryIdx && (
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-sm leading-relaxed">
              <span>{text.slice(0, boundaryIdx.start)}</span>
              <mark className="bg-amber-300 text-slate-900 px-0.5 rounded">{text.slice(boundaryIdx.start, boundaryIdx.start + boundaryIdx.len)}</mark>
              <span>{text.slice(boundaryIdx.start + boundaryIdx.len)}</span>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #788 SPEECH-TO-TEXT NOTEPAD
// =========================================================================
interface SttDraftRecord {
  id: string;
  kind: 'b8_stt_note';
  title: string;
  body: string;
  lang: string;
  updatedAt: number;
}

interface SpeechRecognitionAlt {
  transcript: string;
}
interface SpeechRecognitionRes {
  isFinal: boolean;
  0: SpeechRecognitionAlt;
}
interface SpeechRecognitionEvt {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionRes>;
}
interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEvt) => void) | null;
  onerror: ((ev: {error: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const SpeechToTextNotepadTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [title, setTitle] = useState('Voice Note');
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [lang, setLang] = useState('en-US');
  const [listening, setListening] = useState(false);
  const [drafts, setDrafts] = useState<SttDraftRecord[]>([]);
  const recRef = useRef<BrowserSpeechRecognition | null>(null);

  const getCtor = (): (new () => BrowserSpeechRecognition) | null => {
    if (typeof window === 'undefined') return null;
    const w = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    return w.SpeechRecognition || w.webkitSpeechRecognition || null;
  };
  const supported = getCtor() !== null;

  useEffect(() => {
    dbGetAll<SttDraftRecord>('toolState').then((all) =>
      setDrafts(all.filter((x) => x.kind === 'b8_stt_note').sort((a, b) => b.updatedAt - a.updatedAt))
    );
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore cleanup stop errors
      }
    };
  }, []);

  const startDictation = () => {
    const Ctor = getCtor();
    if (!Ctor) {
      showToast('Web Speech Recognition is unsupported in this browser.', 'error');
      return;
    }
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = lang;
    rec.onresult = (ev) => {
      let fin = '';
      let int = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const chunk = ev.results[i][0]?.transcript || '';
        if (ev.results[i].isFinal) fin += `${chunk} `;
        else int += chunk;
      }
      if (fin) setTranscript((p) => (p ? `${p.trimEnd()} ${fin.trim()}` : fin.trim()));
      setInterim(int);
    };
    rec.onerror = (e) => {
      setListening(false);
      showToast(`Dictation stopped: ${e.error}`, 'error');
    };
    rec.onend = () => {
      setListening(false);
      setInterim('');
    };
    recRef.current = rec;
    rec.start();
    setListening(true);
  };

  const stopDictation = () => {
    recRef.current?.stop();
    setListening(false);
    setInterim('');
  };

  const saveDraft = async () => {
    const rec: SttDraftRecord = {
      id: uid('b8stt'),
      kind: 'b8_stt_note',
      title: title.trim() || 'Voice Note',
      body: transcript,
      lang,
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setDrafts((p) => [rec, ...p]);
    showToast('Transcript draft saved locally', 'success');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Dictate notes using explicit Start/Stop microphone controls. Microphone access starts only when you click Start Dictation."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Browser Speech Recognition ({supported ? 'Detected' : 'Unavailable here'}) may transmit audio to your browser vendor&apos;s speech service when active. Saved notes remain stored locally in IndexedDB.
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-end justify-between">
            <div className="flex flex-wrap gap-2">
              <label>
                Note Title
                <input value={title} onChange={(e) => setTitle(e.target.value)} className="block h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
              <label>
                Language
                <select value={lang} onChange={(e) => setLang(e.target.value)} className="block h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="en-US">English (US)</option>
                  <option value="en-GB">English (UK)</option>
                  <option value="es-ES">Spanish</option>
                  <option value="fr-FR">French</option>
                  <option value="de-DE">German</option>
                </select>
              </label>
            </div>
            <div className="flex gap-2">
              {!listening ? (
                <button type="button" onClick={startDictation} disabled={!supported} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold disabled:opacity-50">
                  Start Dictation
                </button>
              ) : (
                <button type="button" onClick={stopDictation} className="h-8 px-3 rounded bg-red-600 text-white font-semibold">
                  Stop Microphone
                </button>
              )}
              <button type="button" onClick={saveDraft} className="h-8 px-3 rounded bg-emerald-600 text-white font-semibold">Save Draft</button>
              <button
                type="button"
                onClick={async () => {
                  if (!transcript.trim()) {
                    showToast('No transcript text to copy', 'info');
                    return;
                  }
                  try {
                    if (navigator.clipboard?.writeText) {
                      await navigator.clipboard.writeText(transcript);
                      showToast('Copied transcript', 'success');
                    } else {
                      showToast('Clipboard unavailable in this context', 'info');
                    }
                  } catch {
                    showToast('Unable to copy automatically — select text manually', 'error');
                  }
                }}
                className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium"
              >
                Copy
              </button>
              <button type="button" onClick={() => downloadText(transcript, `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'voice-note'}.txt`)} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium">
                Export TXT
              </button>
            </div>
          </div>

          <textarea rows={8} value={transcript} onChange={(e) => setTranscript(e.target.value)} placeholder="Your dictated or typed text appears here..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed" />

          {interim && (
            <div className="rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2 text-slate-500 italic">
              Listening: {interim}
            </div>
          )}
        </div>

        {drafts.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold text-sm">Saved Dictation Drafts ({drafts.length})</div>
            {drafts.map((d) => (
              <div key={d.id} className="flex items-center justify-between px-3 py-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span><strong>{d.title}</strong> ({d.lang}) — {d.body.slice(0, 60)}...</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setTitle(d.title); setLang(d.lang); setTranscript(d.body); }} className="text-blue-600 hover:underline">Load</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', d.id); setDrafts((p) => p.filter((x) => x.id !== d.id)); }} className="text-red-600 hover:underline">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #789 READING FOCUS MODE
// =========================================================================
const ReadingFocusModeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [source, setSource] = useState(
    'Focus reading removes sidebar clutter and dims surrounding paragraphs so your eyes stay anchored on a single block at a time.\n\nPress Next or click any paragraph below to advance through long articles calmly without losing your place.\n\nAdjust column width in characters, font size, and soothing paper surface colours to match your lighting environment.'
  );
  const [activeIdx, setActiveIdx] = useState(0);
  const [fontSize, setFontSize] = useState(18);
  const [maxCh, setMaxCh] = useState(62);
  const [lineSpacing, setLineSpacing] = useState(1.65);
  const [theme, setTheme] = useState<'light' | 'sepia' | 'dark'>('sepia');

  const paragraphs = useMemo(
    () => source.split(/\n+/).map((p) => p.trim()).filter(Boolean),
    [source]
  );

  const safeIdx = Math.min(activeIdx, Math.max(0, paragraphs.length - 1));
  const themeClass =
    theme === 'sepia'
      ? 'bg-amber-50 text-stone-900 border-amber-200'
      : theme === 'dark'
        ? 'bg-slate-950 text-slate-100 border-slate-800'
        : 'bg-white text-slate-900 border-slate-200';

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Spotlight one paragraph at a time while dimming surrounding paragraphs, with customizable font size, line spacing, measure (ch), and paper surface."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <div className="flex flex-wrap gap-3 items-center">
              <label>
                Font Size: <span className="font-mono">{fontSize}px</span>
                <input type="range" min={14} max={28} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="ml-2 align-middle" />
              </label>
              <label>
                Line Spacing: <span className="font-mono">{lineSpacing.toFixed(2)}</span>
                <input type="range" min={1.2} max={2.6} step={0.05} value={lineSpacing} onChange={(e) => setLineSpacing(Number(e.target.value))} className="ml-2 align-middle" />
              </label>
              <label>
                Width: <span className="font-mono">{maxCh}ch</span>
                <input type="range" min={40} max={85} value={maxCh} onChange={(e) => setMaxCh(Number(e.target.value))} className="ml-2 align-middle" />
              </label>
              <select value={theme} onChange={(e) => setTheme(e.target.value as 'light' | 'sepia' | 'dark')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="sepia">Warm Paper</option>
                <option value="light">Crisp White</option>
                <option value="dark">Night Dark</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setActiveIdx((i) => Math.max(0, i - 1))} disabled={safeIdx === 0} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-40">Prev</button>
              <span className="font-mono">{paragraphs.length > 0 ? `${safeIdx + 1} / ${paragraphs.length}` : '0 / 0'}</span>
              <button type="button" onClick={() => setActiveIdx((i) => Math.min(paragraphs.length - 1, i + 1))} disabled={safeIdx >= paragraphs.length - 1} className="h-8 px-3 rounded bg-blue-600 text-white disabled:opacity-40">Next</button>
            </div>
          </div>

          <textarea rows={4} value={source} onChange={(e) => { setSource(e.target.value); setActiveIdx(0); }} placeholder="Paste reading passage..." className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>

        <div className={`rounded-xl border p-6 transition-colors ${themeClass}`}>
          <div className="mx-auto space-y-5" style={{maxWidth: `${maxCh}ch`, fontSize: `${fontSize}px`, lineHeight: lineSpacing}}>
            {paragraphs.map((p, idx) => (
              <p
                key={idx}
                onClick={() => setActiveIdx(idx)}
                className={`cursor-pointer rounded p-2 transition-opacity ${
                  idx === safeIdx ? 'opacity-100 ring-2 ring-blue-500/40' : 'opacity-25 hover:opacity-55'
                }`}
              >
                {p}
              </p>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #790 DYSLEXIA-FRIENDLY READING VIEW
// =========================================================================
const DyslexiaFriendlyViewTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState(
    'Clear letter spacing, generous line height, muted background tints, and a horizontal reading guide can make dense pages much easier to track visually.\n\nCustomize each control below to find what feels most comfortable for your eyes.'
  );
  const [tint, setTint] = useState<'cream' | 'yellow' | 'blue' | 'hcDark'>('cream');
  const [fontFamily, setFontFamily] = useState<'atkinson' | 'sans' | 'mono'>('atkinson');
  const [letterSpacing, setLetterSpacing] = useState(0.06);
  const [wordSpacing, setWordSpacing] = useState(0.16);
  const [lineHeight, setLineHeight] = useState(1.9);
  const [paragraphSpacing, setParagraphSpacing] = useState(1.2);
  const [rulerY, setRulerY] = useState(64);
  const [rulerEnabled, setRulerEnabled] = useState(true);

  const tintStyles: Record<string, string> = {
    cream: '#FAF6EB',
    yellow: '#FFF8D6',
    blue: '#EAF4FF',
    hcDark: '#0F172A',
  };
  const fgStyles: Record<string, string> = {
    cream: '#1E293B',
    yellow: '#1F2937',
    blue: '#0F172A',
    hcDark: '#F8FAFC',
  };
  const fontCss =
    fontFamily === 'mono'
      ? 'ui-monospace, SFMono-Regular, Menlo, monospace'
      : fontFamily === 'sans'
        ? 'Verdana, system-ui, sans-serif'
        : '"Atkinson Hyperlegible", Verdana, "Segoe UI", sans-serif';

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Personalize typography with tinted paper presets, wide character/word spacing, generous line height, and an interactive reading ruler. Visual reading customization tool only (non-diagnostic)."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label>
              Tinted Surface
              <select value={tint} onChange={(e) => setTint(e.target.value as 'cream' | 'yellow' | 'blue' | 'hcDark')} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="cream">Soft Cream</option>
                <option value="yellow">Soft Yellow</option>
                <option value="blue">Pale Blue</option>
                <option value="hcDark">High-Contrast Dark</option>
              </select>
            </label>
            <label>
              Font Style
              <select value={fontFamily} onChange={(e) => setFontFamily(e.target.value as 'atkinson' | 'sans' | 'mono')} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="atkinson">Atkinson / Humanist Sans</option>
                <option value="sans">Wide Sans (Verdana)</option>
                <option value="mono">Monospace</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pt-5">
              <input type="checkbox" checked={rulerEnabled} onChange={(e) => setRulerEnabled(e.target.checked)} />
              Show Reading Ruler Guide (move pointer or slider)
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <label>
              Letter Spacing: <span className="font-mono">{letterSpacing.toFixed(2)}em</span>
              <input type="range" min={0} max={0.2} step={0.01} value={letterSpacing} onChange={(e) => setLetterSpacing(Number(e.target.value))} className="block w-full mt-1" />
            </label>
            <label>
              Word Spacing: <span className="font-mono">{wordSpacing.toFixed(2)}em</span>
              <input type="range" min={0} max={0.4} step={0.02} value={wordSpacing} onChange={(e) => setWordSpacing(Number(e.target.value))} className="block w-full mt-1" />
            </label>
            <label>
              Line Height: <span className="font-mono">{lineHeight.toFixed(1)}</span>
              <input type="range" min={1.2} max={2.8} step={0.1} value={lineHeight} onChange={(e) => setLineHeight(Number(e.target.value))} className="block w-full mt-1" />
            </label>
            <label>
              Paragraph Gap: <span className="font-mono">{paragraphSpacing.toFixed(1)}em</span>
              <input type="range" min={0.5} max={2.5} step={0.1} value={paragraphSpacing} onChange={(e) => setParagraphSpacing(Number(e.target.value))} className="block w-full mt-1" />
            </label>
            <label>
              Ruler Y Offset: <span className="font-mono">{rulerY}px</span>
              <input type="range" min={16} max={260} value={rulerY} onChange={(e) => setRulerY(Number(e.target.value))} className="block w-full mt-1" />
            </label>
          </div>

          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>

        <div
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setRulerY(Math.max(8, Math.min(rect.height - 40, Math.round(e.clientY - rect.top - 16))));
          }}
          className="relative rounded-xl border border-slate-300 dark:border-slate-700 p-6 overflow-hidden min-h-[220px]"
          style={{
            backgroundColor: tintStyles[tint],
            color: fgStyles[tint],
            fontFamily: fontCss,
            letterSpacing: `${letterSpacing}em`,
            wordSpacing: `${wordSpacing}em`,
            lineHeight,
            fontSize: '17px',
          }}
        >
          {rulerEnabled && (
            <div
              className="pointer-events-none absolute left-0 right-0 h-9 border-y-2 border-blue-500/60 bg-blue-400/15"
              style={{top: `${rulerY}px`}}
            />
          )}
          <div className="relative z-10">
            {text.split(/\n+/).map((para, idx, arr) => (
              <p key={idx} style={{marginBottom: idx < arr.length - 1 ? `${paragraphSpacing}em` : 0}}>
                {para}
              </p>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #791 HIGH CONTRAST VIEW TESTER
// =========================================================================
const HighContrastViewTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fg, setFg] = useState('#0F172A');
  const [bg, setBg] = useState('#F8FAFC');
  const res = useMemo(() => calcWcagContrast(fg, bg), [fg, bg]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Verify foreground/background hex pairs against WCAG 2.1 AA and AAA contrast thresholds for normal text (4.5:1 / 7:1) and large text (3:1 / 4.5:1)."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-4 items-end">
          <label>
            Foreground Hex
            <div className="flex gap-2 mt-1">
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(fg) ? fg : '#000000'} onChange={(e) => setFg(e.target.value)} className="h-8 w-10 rounded border" />
              <input value={fg} onChange={(e) => setFg(e.target.value)} className="h-8 w-28 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          </label>
          <label>
            Background Hex
            <div className="flex gap-2 mt-1">
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(bg) ? bg : '#ffffff'} onChange={(e) => setBg(e.target.value)} className="h-8 w-10 rounded border" />
              <input value={bg} onChange={(e) => setBg(e.target.value)} className="h-8 w-28 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          </label>
          <button type="button" onClick={() => { setFg(bg); setBg(fg); }} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium">
            Swap Colors
          </button>
        </div>

        {!res.ok ? (
          <div className="rounded-xl border border-red-300 bg-red-50 text-red-700 p-4">{res.error}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-3" style={{backgroundColor: bg, color: fg}}>
              <div className="text-2xl font-bold">Large Sample Heading (24px Bold)</div>
              <p className="text-sm leading-relaxed">
                Normal body text preview. Crisp contrast protects legibility under bright glare and low-vision reading conditions.
              </p>
              <button type="button" className="px-3 py-1.5 rounded border font-semibold" style={{borderColor: fg, color: fg}}>
                Sample Action Button
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-2xl font-mono font-bold">{res.ratio}:1</div>
              <div className="grid grid-cols-2 gap-2 pt-1 font-mono">
                <div className={`p-2 rounded border ${res.aaNormal ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300' : 'border-red-300 bg-red-50 text-red-800'}`}>
                  AA Normal (&ge;4.5): {res.aaNormal ? 'PASS' : 'FAIL'}
                </div>
                <div className={`p-2 rounded border ${res.aaaNormal ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300' : 'border-red-300 bg-red-50 text-red-800'}`}>
                  AAA Normal (&ge;7.0): {res.aaaNormal ? 'PASS' : 'FAIL'}
                </div>
                <div className={`p-2 rounded border ${res.aaLarge ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300' : 'border-red-300 bg-red-50 text-red-800'}`}>
                  AA Large (&ge;3.0): {res.aaLarge ? 'PASS' : 'FAIL'}
                </div>
                <div className={`p-2 rounded border ${res.aaaLarge ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300' : 'border-red-300 bg-red-50 text-red-800'}`}>
                  AAA Large (&ge;4.5): {res.aaaLarge ? 'PASS' : 'FAIL'}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #792 COLOUR BLINDNESS SIMULATOR
// =========================================================================
const SAMPLE_SWATCHES = ['#DC2626', '#16A34A', '#2563EB', '#D97706', '#9333EA', '#0D9488'];

const ColourBlindnessSimulatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<CvdSimMode>('deuteranopia');
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const simCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const renderCanvases = useCallback((src: string, simMode: CvdSimMode) => {
    const img = new Image();
    img.onload = () => {
      const maxW = 420;
      const scale = Math.min(1, maxW / img.width);
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const oc = origCanvasRef.current;
      const sc = simCanvasRef.current;
      if (!oc || !sc) return;
      oc.width = w;
      oc.height = h;
      sc.width = w;
      sc.height = h;
      const octx = oc.getContext('2d');
      const sctx = sc.getContext('2d');
      if (!octx || !sctx) return;
      octx.drawImage(img, 0, 0, w, h);
      const data = octx.getImageData(0, 0, w, h);
      const d = data.data;
      for (let i = 0; i < d.length; i += 4) {
        const [nr, ng, nb] = simulateCvdRgb(d[i], d[i + 1], d[i + 2], simMode);
        d[i] = nr;
        d[i + 1] = ng;
        d[i + 2] = nb;
      }
      sctx.putImageData(data, 0, 0);
    };
    img.src = src;
  }, []);

  useEffect(() => {
    if (imgSrc) renderCanvases(imgSrc, mode);
  }, [imgSrc, mode, renderCanvases]);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImgSrc(reader.result);
    };
    reader.readAsDataURL(f);
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Approximate colour-vision deficiency (CVD) filter simulator for UI swatches and uploaded local images. Mathematical approximation for design inspection only — non-diagnostic."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['protanopia', 'Protanopia (Red-blind)'],
                ['deuteranopia', 'Deuteranopia (Green-blind)'],
                ['tritanopia', 'Tritanopia (Blue-blind)'],
                ['grayscale', 'Achromatopsia'],
              ] as Array<[CvdSimMode, string]>
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setMode(k)}
                className={`h-8 px-3 rounded font-medium ${mode === k ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <label className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 flex items-center cursor-pointer font-medium">
            Upload Local Image
            <input type="file" accept="image/*" onChange={onFile} className="hidden" />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold">Original UI Swatches</div>
            <div className="grid grid-cols-6 gap-2">
              {SAMPLE_SWATCHES.map((hex) => (
                <div key={hex} className="space-y-1 text-center">
                  <div className="h-10 rounded border" style={{backgroundColor: hex}} />
                  <div className="font-mono text-[10px]">{hex}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold">Simulated Preview ({mode === 'grayscale' ? 'achromatopsia' : mode})</div>
            <div className="grid grid-cols-6 gap-2">
              {SAMPLE_SWATCHES.map((hex) => {
                const r = parseInt(hex.slice(1, 3), 16);
                const g = parseInt(hex.slice(3, 5), 16);
                const b = parseInt(hex.slice(5, 7), 16);
                const [sr, sg, sb] = simulateCvdRgb(r, g, b, mode);
                const out = `rgb(${sr}, ${sg}, ${sb})`;
                return (
                  <div key={hex} className="space-y-1 text-center">
                    <div className="h-10 rounded border" style={{backgroundColor: out}} />
                    <div className="font-mono text-[10px]">{sr},{sg},{sb}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {imgSrc && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="font-semibold">Original Image</div>
              <canvas ref={origCanvasRef} className="max-w-full rounded border" />
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="font-semibold">Simulated Image</div>
              <canvas ref={simCanvasRef} className="max-w-full rounded border" />
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #793 SCREEN MAGNIFICATION VIEWER
// =========================================================================
const ScreenMagnificationViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [zoom, setZoom] = useState(200);
  const [offset, setOffset] = useState({x: 0, y: 0});
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef<{mx: number; my: number; ox: number; oy: number} | null>(null);
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [sampleText, setSampleText] = useState(
    'Magnify fine-print labels, UI mockups, schematics, or uploaded photos cleanly up to 500% inside this workspace viewport.'
  );

  const onUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImgSrc(reader.result);
        setOffset({x: 0, y: 0});
      }
    };
    reader.readAsDataURL(f);
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Inspect text or uploaded local images at 100%–500% zoom with drag-to-pan viewport controls. Note: browser sandboxing limits magnification to content inside this workspace."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label>
              Zoom: <strong className="font-mono">{zoom}%</strong>
              <input type="range" min={100} max={500} step={25} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="ml-2 align-middle" />
            </label>
            <button type="button" onClick={() => { setZoom(100); setOffset({x: 0, y: 0}); }} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium">
              Fit / Reset (100%)
            </button>
            <button type="button" onClick={() => setImgSrc(null)} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium">
              Text Mode
            </button>
          </div>
          <label className="h-8 px-3 rounded bg-blue-600 text-white flex items-center cursor-pointer font-semibold">
            Load Local Image
            <input type="file" accept="image/*" onChange={onUpload} className="hidden" />
          </label>
        </div>

        {!imgSrc && (
          <textarea rows={2} value={sampleText} onChange={(e) => setSampleText(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        )}

        <div
          onMouseDown={(e) => {
            setDragging(true);
            dragOrigin.current = {mx: e.clientX, my: e.clientY, ox: offset.x, oy: offset.y};
          }}
          onMouseMove={(e) => {
            if (!dragging || !dragOrigin.current) return;
            setOffset({
              x: dragOrigin.current.ox + (e.clientX - dragOrigin.current.mx),
              y: dragOrigin.current.oy + (e.clientY - dragOrigin.current.my),
            });
          }}
          onMouseUp={() => setDragging(false)}
          onMouseLeave={() => setDragging(false)}
          className="h-80 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 overflow-hidden cursor-grab active:cursor-grabbing flex items-center justify-center select-none"
        >
          <div style={{transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom / 100})`, transformOrigin: 'center center'}}>
            {imgSrc ? (
              <img src={imgSrc} alt="Magnified preview" draggable={false} className="max-h-64 max-w-full rounded" />
            ) : (
              <div className="max-w-md p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm leading-relaxed">
                {sampleText}
              </div>
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #794 KEYBOARD NAVIGATION TESTER
// =========================================================================
interface FocusableAuditRow {
  idx: number;
  tag: string;
  role: string;
  name: string;
  tabIndex: string;
  missingName: boolean;
}

const KeyboardNavigationTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const testBedRef = useRef<HTMLDivElement | null>(null);
  const [rows, setRows] = useState<FocusableAuditRow[]>([]);
  const [activeTrace, setActiveTrace] = useState<string[]>([]);

  const scanTestBed = useCallback(() => {
    const root = testBedRef.current;
    if (!root) return;
    const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const els = Array.from(root.querySelectorAll<HTMLElement>(selector));
    const list: FocusableAuditRow[] = els.map((el, idx) => {
      const aria = el.getAttribute('aria-label') || '';
      const title = el.getAttribute('title') || '';
      const txt = (el.textContent || '').trim();
      let labelText = '';
      if (el.id) {
        const lbl = root.querySelector(`label[for="${el.id}"]`);
        if (lbl) labelText = (lbl.textContent || '').trim();
      }
      const name = aria || labelText || txt || title;
      return {
        idx: idx + 1,
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute('role') || 'implicit',
        name: name || '(missing accessible name)',
        tabIndex: el.getAttribute('tabindex') || '0 (natural)',
        missingName: !name,
      };
    });
    setRows(list);
  }, []);

  useEffect(() => {
    scanTestBed();
  }, [scanTestBed]);

  const onFocusCapture = (e: React.FocusEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const label = target.getAttribute('aria-label') || (target.textContent || '').trim() || target.id || target.tagName.toLowerCase();
    setActiveTrace((p) => [`<${target.tagName.toLowerCase()}> ${label}`, ...p].slice(0, 8));
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Inspect tab order, accessible names, tabindex values, and live keyboard focus transitions across a controlled interactive test-bed."
    >
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            ref={testBedRef}
            onFocusCapture={onFocusCapture}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">Interactive Tab-Order Sandbox</span>
              <button type="button" onClick={scanTestBed} className="h-7 px-2.5 rounded bg-blue-600 text-white font-medium">Re-scan DOM</button>
            </div>
            <p className="text-slate-500">Click inside and press Tab / Shift+Tab to verify focus visibility and sequence:</p>
            <div className="flex flex-wrap gap-2 items-center">
              <button type="button" className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 focus:ring-2 focus:ring-blue-500">Primary Action</button>
              <a href="#preview-anchor" onClick={(e) => e.preventDefault()} className="px-2 py-1 text-blue-600 underline focus:ring-2 focus:ring-blue-500 rounded">Sample Documentation Link</a>
              <button type="button" aria-label="Icon Menu" className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 focus:ring-2 focus:ring-blue-500">Menu</button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label htmlFor="kbd-email">
                Email Field
                <input id="kbd-email" type="email" placeholder="user@example.com" className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:ring-2 focus:ring-blue-500" />
              </label>
              <div>
                <span className="block mb-1 text-amber-600">Intentional Unlabeled Test Input:</span>
                <input type="text" placeholder="Missing label test" className="block w-full h-8 px-2 rounded border border-amber-300 bg-white dark:bg-slate-950 focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>

            {activeTrace.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="font-semibold text-[11px] text-slate-500 mb-1">Recent Focus Trace (newest first)</div>
                <div className="flex flex-wrap gap-1.5">
                  {activeTrace.map((t, i) => (
                    <span key={i} className={`px-2 py-0.5 rounded font-mono ${i === 0 ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold text-sm">Focusable Sequence Audit ({rows.length})</div>
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {rows.map((r) => (
                <div key={r.idx} className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border ${r.missingName ? 'border-amber-300 bg-amber-50/50 dark:bg-amber-950/20' : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'}`}>
                  <span>
                    <strong className="font-mono mr-1.5">#{r.idx}</strong>
                    <code className="text-blue-600">&lt;{r.tag}&gt;</code> {r.name}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">tabindex={r.tabIndex}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #795 SCREEN READER TEXT CHECKER
// =========================================================================
const DEFAULT_AUDIT_HTML = `<header>
  <h1>Quarterly Accessibility Review</h1>
  <h3>Skipped Heading Level Example</h3>
</header>
<main>
  <img src="chart.png" />
  <p>For metrics details, <a href="/report">click here</a>.</p>
  <form>
    <input type="text" placeholder="Search..." />
    <button></button>
  </form>
</main>`;

const ScreenReaderTextCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [html, setHtml] = useState(DEFAULT_AUDIT_HTML);
  const report = useMemo(() => inspectHtmlAccessibility(html), [html]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Audit pasted HTML snippets for skipped heading hierarchy, missing image alt text, generic link labels, unlabeled form fields, and empty interactive controls."
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold text-sm">HTML Snippet Input</div>
          <textarea rows={14} value={html} onChange={(e) => setHtml(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm">Accessibility Findings</span>
            <span className={`px-2 py-0.5 rounded font-mono font-semibold ${report.totalIssues === 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
              {report.totalIssues} Issue(s)
            </span>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto">
            {[
              ['Heading Hierarchy Skips', report.headingSkips],
              ['Images Missing Alt', report.imagesMissingAlt],
              ['Generic Link Labels', report.genericLinkTexts],
              ['Unlabeled Inputs', report.unlabeledInputs],
              ['Empty Buttons / Links', report.emptyInteractive],
            ].map(([title, list]) => {
              const arr = list as string[];
              return (
                <div key={title as string} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
                  <div className="font-semibold flex justify-between">
                    <span>{title as string}</span>
                    <span className="font-mono">{arr.length}</span>
                  </div>
                  {arr.length === 0 ? (
                    <div className="text-emerald-600 text-[11px]">No issues found</div>
                  ) : (
                    arr.map((msg, i) => (
                      <div key={i} className="text-[11px] text-amber-700 dark:text-amber-300">- {msg}</div>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #796 IMAGE ALT TEXT ORGANISER
// =========================================================================
interface AltTextItemRecord {
  id: string;
  kind: 'b8_alt_text_item';
  filename: string;
  thumbnailDataUrl: string;
  decorative: boolean;
  altText: string;
  purposeNote: string;
  updatedAt: number;
}

const ImageAltTextOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [items, setItems] = useState<AltTextItemRecord[]>([]);
  const [filename, setFilename] = useState('');
  const [thumb, setThumb] = useState('');
  const [decorative, setDecorative] = useState(false);
  const [altText, setAltText] = useState('');
  const [purposeNote, setPurposeNote] = useState('');

  useEffect(() => {
    dbGetAll<AltTextItemRecord>('toolState').then((all) =>
      setItems(all.filter((x) => x.kind === 'b8_alt_text_item').sort((a, b) => b.updatedAt - a.updatedAt))
    );
  }, []);

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 160 / img.width);
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        setThumb(canvas.toDataURL('image/jpeg', 0.75));
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const saveEntry = async () => {
    const cleanName = filename.trim();
    if (!cleanName) {
      showToast('Provide an image filename or upload a local image.', 'error');
      return;
    }
    const rec: AltTextItemRecord = {
      id: uid('b8alt'),
      kind: 'b8_alt_text_item',
      filename: cleanName,
      thumbnailDataUrl: thumb,
      decorative,
      altText: decorative ? '' : altText.trim(),
      purposeNote: purposeNote.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setItems((p) => [rec, ...p]);
    setFilename('');
    setThumb('');
    setDecorative(false);
    setAltText('');
    setPurposeNote('');
    showToast('Alt text entry saved', 'success');
  };

  const exportCsv = () => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      ['filename', 'decorative', 'alt_attribute', 'purpose_note'].join(','),
      ...items.map((it) => [esc(it.filename), String(it.decorative), esc(it.decorative ? '' : it.altText), esc(it.purposeNote)].join(',')),
    ];
    downloadText(rows.join('\n'), 'image-alt-text.csv', 'text/csv;charset=utf-8');
  };

  const overSoftLimit = !decorative && altText.length > 125;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Author and organize image alt attributes with local thumbnail previews, decorative alt='' toggle, 125-character soft length guidance, and CSV/JSON export."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <label>
              Image Filename
              <input value={filename} onChange={(e) => setFilename(e.target.value)} placeholder="hero-banner.jpg" className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer font-medium">
              Attach Local Image
              <input type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
            </label>
            <label className="flex items-center gap-2 h-8">
              <input type="checkbox" checked={decorative} onChange={(e) => setDecorative(e.target.checked)} />
              Decorative Image (outputs alt=&quot;&quot;)
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="block">
              Alt Text ({decorative ? 0 : altText.length}/125 recommended)
              <input
                disabled={decorative}
                value={decorative ? '' : altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder={decorative ? 'Decorative image (empty alt="")' : 'Concise description of visual meaning...'}
                className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
              {overSoftLimit && <span className="text-[11px] text-amber-600">Tip: Keep alt text concise (under ~125 characters) when possible.</span>}
            </label>
            <label className="block">
              Target Page / Context Note
              <input value={purposeNote} onChange={(e) => setPurposeNote(e.target.value)} placeholder="Homepage hero card, documentation step 2..." className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={saveEntry} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Save Alt Entry</button>
            <button type="button" onClick={exportCsv} disabled={items.length === 0} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium disabled:opacity-40">Export CSV</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(items, null, 2), 'image-alt-text.json', 'application/json')} disabled={items.length === 0} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium disabled:opacity-40">Export JSON</button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((it) => (
            <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-start gap-3">
              {it.thumbnailDataUrl && (
                <img src={it.thumbnailDataUrl} alt={it.decorative ? '' : it.altText} className="w-16 h-16 object-cover rounded border shrink-0" />
              )}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="font-semibold truncate">{it.filename}</div>
                <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {it.decorative ? 'alt="" (decorative)' : `alt="${it.altText}"`}
                </div>
                {it.purposeNote && <div className="text-[11px] text-slate-500">{it.purposeNote}</div>}
              </div>
              <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-red-600 hover:underline shrink-0">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #797 DOCUMENT READABILITY ANALYSER
// =========================================================================
const DocumentReadabilityAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState(
    'Plain language helps readers understand technical instructions quickly. Short sentences reduce cognitive load and make complex steps easier to follow.\n\nReview average sentence length and Flesch Reading Ease scores to spot dense sections that may benefit from editing.'
  );
  const report = useMemo(() => analyzeDocumentReadability(text), [text]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Compute word, sentence, and paragraph statistics alongside Flesch Reading Ease and Flesch-Kincaid Grade Level using an English syllable heuristic."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste document text to analyze..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ['Flesch Reading Ease', String(report.fleschReadingEase)],
            ['Flesch-Kincaid Grade', String(report.fleschKincaidGrade)],
            ['Words', String(report.words)],
            ['Sentences', String(report.sentences)],
            ['Paragraphs', String(report.paragraphs)],
            ['Avg Sentence Length', `${report.avgSentenceLength} words`],
            ['Avg Paragraph Length', `${report.avgParagraphLengthWords} words`],
            ['Avg Syllables / Word', String(report.avgSyllablesPerWord)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <div className="text-[11px] text-slate-500">{k}</div>
              <div className="text-lg font-mono font-bold mt-0.5">{v}</div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-semibold">Readability Band: </span>
            <span className="text-blue-600 dark:text-blue-400 font-semibold">{report.interpretation}</span>
          </div>
          <span className="text-[11px] text-slate-500">Heuristic English syllable count estimate; advisory readability metric only.</span>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch08AccessPartA(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b8-787':
      return <TextToSpeechReaderTool {...props} />;
    case 'b8-788':
      return <SpeechToTextNotepadTool {...props} />;
    case 'b8-789':
      return <ReadingFocusModeTool {...props} />;
    case 'b8-790':
      return <DyslexiaFriendlyViewTool {...props} />;
    case 'b8-791':
      return <HighContrastViewTesterTool {...props} />;
    case 'b8-792':
      return <ColourBlindnessSimulatorTool {...props} />;
    case 'b8-793':
      return <ScreenMagnificationViewerTool {...props} />;
    case 'b8-794':
      return <KeyboardNavigationTesterTool {...props} />;
    case 'b8-795':
      return <ScreenReaderTextCheckerTool {...props} />;
    case 'b8-796':
      return <ImageAltTextOrganiserTool {...props} />;
    case 'b8-797':
      return <DocumentReadabilityAnalyserTool {...props} />;
    default:
      return null;
  }
}
