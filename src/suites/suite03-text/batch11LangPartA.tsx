import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, fetchWithTimeout, type ToolComponentProps} from '../../utils/toolHelpers';
import {runLazyTesseractOcr} from '../suite08-camera/cameraEngines';
import {
  CURATED_CONJUGATIONS,
  CURATED_GRAMMAR_GUIDES,
  CURATED_LEXICON,
  CURATED_PHONETICS,
  SUPPORTED_LANG_OPTIONS,
} from './batch11LangData';
import {
  detectLanguageAndScript,
  detectOnDeviceTranslationSupport,
  extractDocxParagraphs,
  extractHtmlParagraphs,
  extractPdfPlainText,
  translateTextViaService,
  transliterateText,
  type GlossaryTerm,
  type TranslationHistoryEntry,
  type TranslationProviderMode,
  type TransliterationPair,
} from './batch11LangEngines';

function uid(prefix: string): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

function speakBrowserTts(text: string, langCode: string) {
  if (!text.trim() || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = langCode;
  window.speechSynthesis.speak(u);
}

// =========================================================================
// #1026 LANGUAGE TRANSLATOR
// =========================================================================
const LanguageTranslatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [srcLang, setSrcLang] = useState('auto');
  const [tgtLang, setTgtLang] = useState('es');
  const [providerMode, setProviderMode] = useState<TranslationProviderMode>('auto');
  const [customEndpoint, setCustomEndpoint] = useState('');
  const [inputText, setInputText] = useState('Please meet near the main exit if an emergency happens.');
  const [outputText, setOutputText] = useState('');
  const [providerUsed, setProviderUsed] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [glossary, setGlossary] = useState<GlossaryTerm[]>([]);
  const [applyGlossary, setApplyGlossary] = useState(true);
  const [history, setHistory] = useState<TranslationHistoryEntry[]>([]);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'fav'>('all');
  const [phraseSavedMsg, setPhraseSavedMsg] = useState('');
  const caps = useMemo(() => detectOnDeviceTranslationSupport(), []);

  useEffect(() => {
    dbGetAll<GlossaryTerm | TranslationHistoryEntry>('toolState').then((all) => {
      setGlossary(all.filter((x): x is GlossaryTerm => (x as GlossaryTerm).kind === 'b11_lang_glossary'));
      setHistory(all.filter((x): x is TranslationHistoryEntry => (x as TranslationHistoryEntry).kind === 'b11_lang_history').sort((a, b) => b.timestamp - a.timestamp));
    });
  }, []);

  const saveToPhrasebook = async (phrase: string, translation: string, langCode: string) => {
    if (!phrase.trim() || !translation.trim()) return;
    const langObj = SUPPORTED_LANG_OPTIONS.find((l) => l.code === langCode);
    await dbPut('study', {
      id: uid('phr'),
      kind: 'b8_phrasebook_entry',
      language: langObj?.name || langCode,
      category: 'Translator (#1026)',
      phrase: phrase.trim(),
      translation: translation.trim(),
      pronunciation: '',
    });
    setPhraseSavedMsg('Saved to Language Phrasebook (#719).');
  };

  const matchedGlossary = useMemo(
    () => glossary.filter((g) => inputText.toLowerCase().includes(g.sourceTerm.toLowerCase())),
    [glossary, inputText]
  );

  const runTranslate = async () => {
    setLoading(true);
    setStatusMsg('');
    const res = await translateTextViaService({
      text: inputText,
      sourceLang: srcLang,
      targetLang: tgtLang,
      mode: providerMode,
      customEndpoint,
      glossary,
      applyGlossaryReplacements: applyGlossary,
    });
    setLoading(false);
    if (!res.ok) {
      setStatusMsg(res.error);
      return;
    }
    setOutputText(res.translatedText);
    setProviderUsed(res.providerUsed + (res.detectedSourceLang ? ` · detected "${res.detectedSourceLang}"` : ''));
    if (res.notice) setStatusMsg(res.notice);

    const rec: TranslationHistoryEntry = {
      id: uid('tr'),
      kind: 'b11_lang_history',
      sourceText: inputText.trim().slice(0, 300),
      translatedText: res.translatedText.slice(0, 300),
      sourceLang: res.detectedSourceLang || srcLang,
      targetLang: tgtLang,
      providerUsed: res.providerUsed,
      favorite: false,
      timestamp: Date.now(),
    };
    await dbPut('toolState', rec);
    setHistory((p) => [rec, ...p].slice(0, 40));
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      copyText={outputText}
      explanation="Translates via Chrome's On-Device Translator API when installed or a real online provider (MyMemory or your LibreTranslate server). Offline mode without an installed browser model never invents fake translations."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <select value={srcLang} onChange={(e) => setSrcLang(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="auto">Auto-detect Script/Lang</option>
            {SUPPORTED_LANG_OPTIONS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
          <button
            type="button"
            onClick={() => {
              if (srcLang !== 'auto') {
                setSrcLang(tgtLang);
                setTgtLang(srcLang);
                setInputText(outputText || inputText);
                setOutputText('');
              }
            }}
            className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 font-semibold"
          >
            ⇄ Swap
          </button>
          <select value={tgtLang} onChange={(e) => setTgtLang(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {SUPPORTED_LANG_OPTIONS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
          <select value={providerMode} onChange={(e) => setProviderMode(e.target.value as TranslationProviderMode)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ml-auto">
            <option value="auto">Auto (On-Device → MyMemory)</option>
            <option value="on-device">On-Device Browser Model Only</option>
            <option value="mymemory">Online: MyMemory Public API</option>
            <option value="libretranslate">Online: Custom LibreTranslate URL</option>
          </select>
        </div>

        {providerMode === 'libretranslate' && (
          <input value={customEndpoint} onChange={(e) => setCustomEndpoint(e.target.value)} placeholder="https://your-libretranslate-host/translate or http://localhost:5000/translate" className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
        )}

        <div className="flex flex-wrap gap-3 items-center font-mono text-[11px] text-slate-500">
          <span>Browser On-Device API: <strong>{caps.translatorApi ? 'Available' : 'Not exposed'}</strong></span>
          <span>Status: <strong>{navigator.onLine ? 'Online' : 'Offline'}</strong></span>
          <label className="inline-flex items-center gap-1.5 font-sans"><input type="checkbox" checked={applyGlossary} onChange={(e) => setApplyGlossary(e.target.checked)} /> Apply Glossary Terms ({matchedGlossary.length} matched)</label>
          {onOpenTool && <button type="button" onClick={() => onOpenTool('b8-787-text-to-speech-reader')} className="text-blue-600 hover:underline font-sans ml-auto">Open TTS Reader (#787)</button>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <strong className="text-sm">Source Text</strong>
              <div className="flex gap-2">
                <button type="button" onClick={() => speakBrowserTts(inputText, srcLang === 'auto' ? 'en' : srcLang)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Speak</button>
                <button type="button" onClick={() => { setInputText(''); setOutputText(''); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Clear</button>
              </div>
            </div>
            <textarea rows={6} value={inputText} onChange={(e) => setInputText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            {matchedGlossary.length > 0 && (
              <div className="p-2 rounded bg-blue-50 dark:bg-blue-950/30 text-[11px]">
                <strong>Glossary Matches:</strong> {matchedGlossary.map((g) => `${g.sourceTerm} → ${g.targetTerm}`).join(' · ')}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <strong className="text-sm">Translation Output</strong>
              <button type="button" disabled={!outputText} onClick={() => speakBrowserTts(outputText, tgtLang)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Speak Output</button>
            </div>
            <textarea rows={6} readOnly value={outputText} placeholder="Real translation appears here after pressing Translate..." className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            {providerUsed && <div className="text-[11px] font-mono text-emerald-600">{providerUsed}</div>}
          </div>
        </div>

        <div className="flex flex-wrap gap-3 items-center">
          <button type="button" disabled={loading} onClick={runTranslate} className="px-5 py-2.5 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
            {loading ? 'Translating...' : 'Translate Text'}
          </button>
          <button
            type="button"
            disabled={!outputText.trim()}
            onClick={() => void saveToPhrasebook(inputText, outputText, tgtLang)}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium disabled:opacity-40"
          >
            Save to Phrasebook (#719)
          </button>
          {onOpenTool && (
            <button type="button" onClick={() => onOpenTool('b8-719-language-phrasebook')} className="text-blue-600 hover:underline font-medium">
              Open Phrasebook (#719)
            </button>
          )}
          {statusMsg && <span className="text-rose-600 dark:text-rose-400">{statusMsg}</span>}
          {phraseSavedMsg && <span className="text-emerald-600 font-semibold">{phraseSavedMsg}</span>}
        </div>

        {history.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div className="font-bold text-sm">Saved Translation History ({history.length})</div>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => setHistoryFilter('all')} className={`px-2.5 py-1 rounded border ${historyFilter === 'all' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>All</button>
                <button type="button" onClick={() => setHistoryFilter('fav')} className={`px-2.5 py-1 rounded border ${historyFilter === 'fav' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>Favourites ★ ({history.filter((x) => x.favorite).length})</button>
              </div>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
              {history
                .filter((h) => historyFilter === 'all' || h.favorite)
                .map((h) => (
                  <div key={h.id} className="py-2 flex justify-between gap-2 items-start">
                    <div>
                      <div className="font-mono text-[10px] text-slate-400">{h.sourceLang} → {h.targetLang} ({h.providerUsed})</div>
                      <div><strong>{h.sourceText}</strong> → {h.translatedText}</div>
                    </div>
                    <div className="flex gap-2 shrink-0 items-center">
                      <button type="button" onClick={() => void saveToPhrasebook(h.sourceText, h.translatedText, h.targetLang)} className="text-blue-600 text-[11px]">+719</button>
                      <button type="button" onClick={async () => { const u = {...h, favorite: !h.favorite}; await dbPut('toolState', u); setHistory((p) => p.map((x) => (x.id === u.id ? u : x))); }}>{h.favorite ? '★' : '☆'}</button>
                      <button type="button" onClick={async () => { await dbDelete('toolState', h.id); setHistory((p) => p.filter((x) => x.id !== h.id)); }} className="text-rose-600">Del</button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1027 SPEECH TRANSLATOR
// =========================================================================
const SpeechTranslatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [srcLang, setSrcLang] = useState('en');
  const [tgtLang, setTgtLang] = useState('es');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [translation, setTranslation] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [status, setStatus] = useState('');
  const sttSupported = typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const startSpeech = () => {
    type RecCtor = new () => {
      lang: string;
      interimResults: boolean;
      onresult: (e: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void;
      onerror: (e: {error?: string}) => void;
      onend: () => void;
      start: () => void;
    };
    const w = window as unknown as {SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor};
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setStatus('SpeechRecognition API is not supported in this browser; type text manually below or use Speech-to-Text Notepad (#788).');
      return;
    }
    const rec = new Ctor();
    rec.lang = srcLang;
    rec.interimResults = false;
    rec.onresult = async (ev) => {
      const txt = ev.results[0]?.[0]?.transcript || '';
      setTranscript(txt);
      if (txt) {
        const res = await translateTextViaService({text: txt, sourceLang: srcLang, targetLang: tgtLang, mode: 'auto'});
        if (res.ok) {
          setTranslation(res.translatedText);
          setStatus(`Translated via ${res.providerUsed}`);
          if (autoSpeak) speakBrowserTts(res.translatedText, tgtLang);
        } else {
          setStatus(res.error);
        }
      }
    };
    rec.onerror = (ev) => { setStatus(`Speech recognition error: ${ev.error || 'denied'}`); setListening(false); };
    rec.onend = () => setListening(false);
    setListening(true);
    setStatus('Listening for a spoken phrase (turn-based segment recognition)...');
    rec.start();
  };

  const translateTyped = async () => {
    const res = await translateTextViaService({text: transcript, sourceLang: srcLang, targetLang: tgtLang, mode: 'auto'});
    if (res.ok) {
      setTranslation(res.translatedText);
      setStatus(`Translated via ${res.providerUsed}`);
      if (autoSpeak) speakBrowserTts(res.translatedText, tgtLang);
    } else {
      setStatus(res.error);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Recognises one spoken segment at a time via Web SpeechRecognition (browser/online service dependent), lets you verify/edit the transcript, translates via TranslationService, and optionally speaks the result.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={srcLang} onChange={(e) => setSrcLang(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {SUPPORTED_LANG_OPTIONS.map((l) => <option key={l.code} value={l.code}>Speak: {l.name}</option>)}
          </select>
          <span>→</span>
          <select value={tgtLang} onChange={(e) => setTgtLang(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {SUPPORTED_LANG_OPTIONS.map((l) => <option key={l.code} value={l.code}>Translate: {l.name}</option>)}
          </select>
          <label className="inline-flex items-center gap-1.5 ml-2"><input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} /> Auto-speak result</label>
          {onOpenTool && <button type="button" onClick={() => onOpenTool('b8-788-speech-to-text-notepad')} className="ml-auto text-blue-600 hover:underline">Open STT Notepad (#788)</button>}
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={listening} onClick={startSpeech} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
            {listening ? 'Listening...' : sttSupported ? 'Speak Phrase (Mic)' : 'SpeechRecognition Unavailable'}
          </button>
          <button type="button" onClick={translateTyped} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Translate Edited Transcript</button>
        </div>
        {status && <p className="font-mono text-slate-600 dark:text-slate-400">{status}</p>}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <textarea rows={4} value={transcript} onChange={(e) => setTranscript(e.target.value)} placeholder="Recognised speech (editable)..." className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <div className="space-y-2">
            <textarea rows={4} readOnly value={translation} placeholder="Translation..." className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            <button type="button" disabled={!translation} onClick={() => speakBrowserTts(translation, tgtLang)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Replay TTS</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1028 CONVERSATION TRANSLATOR (Two-person explicit turns + separate mics)
// =========================================================================
const ConversationTranslatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [langA, setLangA] = useState('en');
  const [langB, setLangB] = useState('es');
  const [draftA, setDraftA] = useState('');
  const [draftB, setDraftB] = useState('');
  const [activeMic, setActiveMic] = useState<'A' | 'B' | null>(null);
  const [autoSpeakTurn, setAutoSpeakTurn] = useState(false);
  const [turns, setTurns] = useState<Array<{id: string; speaker: 'A' | 'B'; original: string; translated: string; src: string; tgt: string}>>([]);
  const [err, setErr] = useState('');
  const activeRecRef = useRef<{stop?: () => void} | null>(null);

  useEffect(() => () => { activeRecRef.current?.stop?.(); }, []);

  const sendTurn = async (speaker: 'A' | 'B', text: string) => {
    const src = speaker === 'A' ? langA : langB;
    const tgt = speaker === 'A' ? langB : langA;
    setErr('');
    const res = await translateTextViaService({text, sourceLang: src, targetLang: tgt, mode: 'auto'});
    if (!res.ok) { setErr(res.error); return; }
    setTurns((p) => [...p, {id: uid('turn'), speaker, original: text, translated: res.translatedText, src, tgt}]);
    if (autoSpeakTurn) speakBrowserTts(res.translatedText, tgt);
    if (speaker === 'A') setDraftA(''); else setDraftB('');
  };

  const dictateForSpeaker = (speaker: 'A' | 'B') => {
    type RecCtor = new () => {
      lang: string;
      interimResults: boolean;
      onresult: (e: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void;
      onerror: (e: {error?: string}) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    const w = window as unknown as {SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor};
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setErr('SpeechRecognition API unavailable in this browser; type speaker turns manually.');
      return;
    }
    activeRecRef.current?.stop?.();
    const rec = new Ctor();
    activeRecRef.current = rec;
    rec.lang = speaker === 'A' ? langA : langB;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const txt = ev.results[0]?.[0]?.transcript || '';
      if (txt) {
        if (speaker === 'A') setDraftA(txt);
        else setDraftB(txt);
        void sendTurn(speaker, txt);
      }
    };
    rec.onerror = (ev) => {
      setErr(`Mic ${speaker} error: ${ev.error || 'denied'}`);
      setActiveMic(null);
    };
    rec.onend = () => setActiveMic(null);
    setErr('');
    setActiveMic(speaker);
    rec.start();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Turn-based two-person dialogue screen with separate per-speaker microphone controls. Never listens continuously in the background; each turn is explicitly triggered.">
      <div className="space-y-4 text-xs">
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={autoSpeakTurn} onChange={(e) => setAutoSpeakTurn(e.target.checked)} /> Auto-speak translated turns</label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <strong className="text-sm text-blue-600">Speaker A</strong>
              <select value={langA} onChange={(e) => setLangA(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {SUPPORTED_LANG_OPTIONS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
              </select>
            </div>
            <div className="flex gap-2">
              <input value={draftA} onChange={(e) => setDraftA(e.target.value)} placeholder="Speaker A message..." className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" disabled={activeMic !== null} onClick={() => dictateForSpeaker('A')} className="h-9 px-2.5 rounded border border-blue-400 text-blue-700 dark:text-blue-300 font-semibold disabled:opacity-40">{activeMic === 'A' ? 'Listening...' : 'Mic A'}</button>
              <button type="button" onClick={() => sendTurn('A', draftA)} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">→ B</button>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <strong className="text-sm text-emerald-600">Speaker B</strong>
              <select value={langB} onChange={(e) => setLangB(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {SUPPORTED_LANG_OPTIONS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
              </select>
            </div>
            <div className="flex gap-2">
              <input value={draftB} onChange={(e) => setDraftB(e.target.value)} placeholder="Speaker B message..." className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" disabled={activeMic !== null} onClick={() => dictateForSpeaker('B')} className="h-9 px-2.5 rounded border border-emerald-400 text-emerald-700 dark:text-emerald-300 font-semibold disabled:opacity-40">{activeMic === 'B' ? 'Listening...' : 'Mic B'}</button>
              <button type="button" onClick={() => sendTurn('B', draftB)} className="h-9 px-3 rounded bg-emerald-600 text-white font-semibold">→ A</button>
            </div>
          </div>
        </div>
        {err && <p className="text-rose-600">{err}</p>}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <strong className="text-sm">Conversation Log ({turns.length})</strong>
            <button type="button" onClick={() => setTurns([])} className="text-rose-600">Clear Conversation</button>
          </div>
          {turns.map((t) => (
            <div key={t.id} className={`p-3 rounded-lg flex justify-between items-start gap-2 ${t.speaker === 'A' ? 'bg-blue-50 dark:bg-blue-950/30' : 'bg-emerald-50 dark:bg-emerald-950/30'}`}>
              <div>
                <div className="font-mono text-[10px] text-slate-500">Speaker {t.speaker} ({t.src} → {t.tgt})</div>
                <div>{t.original}</div>
                <div className="font-bold mt-0.5">{t.translated}</div>
              </div>
              <button type="button" onClick={() => speakBrowserTts(t.translated, t.tgt)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 shrink-0">Speak</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1029 IMAGE TEXT TRANSLATOR (Tesseract OCR -> Edit -> Translate)
// =========================================================================
const ImageTextTranslatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [previewUrl, setPreviewUrl] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [ocrConf, setOcrConf] = useState<number | null>(null);
  const [ocrProgress, setOcrProgress] = useState('');
  const [tgtLang, setTgtLang] = useState('es');
  const [translated, setTranslated] = useState('');
  const [status, setStatus] = useState('');
  const fileRef = useRef<File | null>(null);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const handleFile = async (file: File) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    fileRef.current = file;
    setPreviewUrl(URL.createObjectURL(file));
    setOcrProgress('Loading OCR engine...');
    setStatus('');
    try {
      const res = await runLazyTesseractOcr(file, (msg, pct) => setOcrProgress(`${msg} (${pct}%)`));
      setOcrText(res.text);
      setOcrConf(res.confidence);
      setOcrProgress('');
    } catch (e) {
      setOcrProgress('');
      setStatus(e instanceof Error ? e.message : 'OCR failed.');
    }
  };

  const translateOcr = async () => {
    const res = await translateTextViaService({text: ocrText, sourceLang: 'auto', targetLang: tgtLang, mode: 'auto'});
    if (res.ok) {
      setTranslated(res.translatedText);
      setStatus(`Translated via ${res.providerUsed}`);
    } else {
      setStatus(res.error);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Extracts visible text locally using Tesseract OCR (English traineddata), allows manual correction before translating, and reports only genuine OCR confidence.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); }} />
          <select value={tgtLang} onChange={(e) => setTgtLang(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ml-auto">
            {SUPPORTED_LANG_OPTIONS.map((l) => <option key={l.code} value={l.code}>Translate to: {l.name}</option>)}
          </select>
          <button type="button" disabled={!ocrText.trim()} onClick={translateOcr} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40">Translate Extracted Text</button>
        </div>
        {ocrProgress && <div className="font-mono text-blue-600">{ocrProgress}</div>}
        {status && <div className="text-slate-600 dark:text-slate-400">{status}</div>}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-center justify-center min-h-[160px]">
            {previewUrl ? <img src={previewUrl} alt="OCR source" className="max-h-56 object-contain rounded" /> : <span className="text-slate-400">Select an image</span>}
          </div>
          <div className="space-y-1">
            <div className="font-semibold">Recognised Text {ocrConf !== null && `(OCR conf: ${ocrConf}%)`}</div>
            <textarea rows={7} value={ocrText} onChange={(e) => setOcrText(e.target.value)} placeholder="OCR output (editable)..." className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </div>
          <div className="space-y-1">
            <div className="font-semibold">Translated Text</div>
            <textarea rows={7} readOnly value={translated} placeholder="Translation appears here..." className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1030 DOCUMENT TRANSLATOR (TXT, CSV, PDF, DOCX)
// =========================================================================
const DocumentTranslatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [blocks, setBlocks] = useState<string[]>([]);
  const [translatedBlocks, setTranslatedBlocks] = useState<string[]>([]);
  const [batchStart, setBatchStart] = useState(0);
  const [fileName, setFileName] = useState('');
  const [tgtLang, setTgtLang] = useState('es');
  const [status, setStatus] = useState('Supported: TXT, CSV, extractable text PDF, and DOCX. Scanned PDFs require Image Text Translator (#1029).');
  const [busy, setBusy] = useState(false);
  const BATCH_SIZE = 25;

  const onFile = async (f: File) => {
    setFileName(f.name);
    setTranslatedBlocks([]);
    setBatchStart(0);
    setStatus('Extracting document text locally...');
    try {
      const lower = f.name.toLowerCase();
      let extracted: string[] = [];
      if (lower.endsWith('.docx')) {
        extracted = await extractDocxParagraphs(await f.arrayBuffer());
      } else if (lower.endsWith('.pdf')) {
        extracted = await extractPdfPlainText(await f.arrayBuffer());
      } else {
        const txt = await f.text();
        extracted = txt.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      }
      if (extracted.length === 0) {
        setStatus('No extractable text found (file may be empty or a scanned image PDF).');
      } else {
        setStatus(`Extracted ${extracted.length} block(s) from ${f.name}. Translating in batches of ${BATCH_SIZE}.`);
      }
      setBlocks(extracted);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Unable to parse document.');
    }
  };

  const activeSlice = blocks.slice(batchStart, batchStart + BATCH_SIZE);

  const translateDoc = async () => {
    setBusy(true);
    const out: string[] = [];
    for (const blk of activeSlice) {
      const res = await translateTextViaService({text: blk, sourceLang: 'auto', targetLang: tgtLang, mode: 'auto'});
      if (!res.ok) {
        setStatus(res.error);
        setBusy(false);
        return;
      }
      out.push(res.translatedText);
    }
    setTranslatedBlocks(out);
    setBusy(false);
    setStatus(`Translated blocks ${batchStart + 1}–${batchStart + out.length} of ${blocks.length}. Export creates a new file without altering your original.`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Extracts plain text locally from TXT, CSV, PDF, and DOCX without altering your original file. Large files translate in 25-block batches to prevent rate-limit lockups.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <input type="file" accept=".txt,.csv,.pdf,.docx" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); }} />
          <select value={tgtLang} onChange={(e) => setTgtLang(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ml-auto">
            {SUPPORTED_LANG_OPTIONS.map((l) => <option key={l.code} value={l.code}>Target: {l.name}</option>)}
          </select>
          <button type="button" disabled={busy || activeSlice.length === 0} onClick={translateDoc} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40">{busy ? 'Translating...' : `Translate Batch (${activeSlice.length})`}</button>
          <button type="button" disabled={translatedBlocks.length === 0} onClick={() => downloadText(translatedBlocks.join('\n\n'), `translated-${fileName || 'doc'}.txt`)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Export Batch TXT</button>
        </div>
        {blocks.length > BATCH_SIZE && (
          <div className="flex flex-wrap gap-2 items-center font-mono text-[11px]">
            <span>Batch Window: {batchStart + 1}–{Math.min(blocks.length, batchStart + BATCH_SIZE)} / {blocks.length}</span>
            <button type="button" disabled={batchStart === 0} onClick={() => { setBatchStart((s) => Math.max(0, s - BATCH_SIZE)); setTranslatedBlocks([]); }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">← Prev {BATCH_SIZE}</button>
            <button type="button" disabled={batchStart + BATCH_SIZE >= blocks.length} onClick={() => { setBatchStart((s) => s + BATCH_SIZE); setTranslatedBlocks([]); }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Next {BATCH_SIZE} →</button>
          </div>
        )}
        <div className="font-mono text-slate-500">{status}</div>
        {blocks.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
              <div className="font-bold">Original ({batchStart + 1}–{batchStart + activeSlice.length} of {blocks.length})</div>
              {activeSlice.map((b, i) => <p key={i} className="p-2 rounded bg-slate-50 dark:bg-slate-950">{b}</p>)}
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
              <div className="font-bold">Translated</div>
              {translatedBlocks.map((b, i) => <p key={i} className="p-2 rounded bg-blue-50 dark:bg-blue-950/30">{b}</p>)}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1031 WEBPAGE TEXT TRANSLATOR
// =========================================================================
const WebpageTextTranslatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rawHtmlOrText, setRawHtmlOrText] = useState('<article><h1>Emergency Shelter Notice</h1><p>Keep drinking water, flashlight, and identification ready.</p></article>');
  const [tgtLang, setTgtLang] = useState('fr');
  const [pairs, setPairs] = useState<Array<{orig: string; trans: string}>>([]);
  const [status, setStatus] = useState('');

  const paragraphs = useMemo(() => extractHtmlParagraphs(rawHtmlOrText), [rawHtmlOrText]);

  const translateParagraphs = async () => {
    setStatus('');
    const out: Array<{orig: string; trans: string}> = [];
    for (const p of paragraphs.slice(0, 15)) {
      const res = await translateTextViaService({text: p, sourceLang: 'auto', targetLang: tgtLang, mode: 'auto'});
      if (!res.ok) { setStatus(res.error); return; }
      out.push({orig: p, trans: res.translatedText});
    }
    setPairs(out);
    setStatus(`Translated ${out.length} paragraph(s).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Extracts clean readable paragraphs from pasted webpage text or HTML source and translates side-by-side. Browsers block silent cross-origin scraping via CORS.">
      <div className="space-y-4 text-xs">
        <textarea rows={5} value={rawHtmlOrText} onChange={(e) => setRawHtmlOrText(e.target.value)} placeholder="Paste webpage text or HTML source..." className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
        <div className="flex flex-wrap gap-2 items-center">
          <span>Detected paragraphs: <strong>{paragraphs.length}</strong></span>
          <select value={tgtLang} onChange={(e) => setTgtLang(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ml-auto">
            {SUPPORTED_LANG_OPTIONS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
          <button type="button" onClick={translateParagraphs} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Translate Paragraphs</button>
        </div>
        {status && <p className="font-mono text-slate-500">{status}</p>}
        {pairs.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {pairs.map((p, i) => (
              <div key={i} className="p-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>{p.orig}</div>
                <div className="font-semibold text-blue-700 dark:text-blue-300">{p.trans}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1032 LANGUAGE DETECTOR
// =========================================================================
const LanguageDetectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Bonjour, merci beaucoup pour votre aide.');
  const [browserApiHits, setBrowserApiHits] = useState<Array<{detectedLanguage: string; confidence: number}> | null>(null);
  const analysis = useMemo(() => detectLanguageAndScript(text), [text]);

  const runBrowserDetector = async () => {
    const g = globalThis as unknown as {LanguageDetector?: {create: () => Promise<{detect: (t: string) => Promise<Array<{detectedLanguage: string; confidence: number}>>}>}};
    if (!g.LanguageDetector?.create) return;
    try {
      const det = await g.LanguageDetector.create();
      const hits = await det.detect(text);
      setBrowserApiHits(hits.slice(0, 4));
    } catch {
      setBrowserApiHits(null);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Separates deterministic Unicode script identification (100% character-code exact) from statistical language probability estimates.">
      <div className="space-y-4 text-xs">
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste multilingual text..." className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        {analysis.shortTextWarning && <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">{analysis.shortTextWarning}</div>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Deterministic Unicode Scripts</h3>
            <div>Dominant Script: <strong>{analysis.dominantScript}</strong></div>
            {analysis.scripts.map((s) => (
              <div key={s.script} className="flex justify-between font-mono py-1 border-b border-slate-100 dark:border-slate-800">
                <span>{s.script}</span><span>{s.count} chars ({s.pct}%)</span>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">Language Candidates</h3>
              {detectOnDeviceTranslationSupport().languageDetectorApi && (
                <button type="button" onClick={runBrowserDetector} className="px-2.5 py-1 rounded bg-blue-600 text-white">Query Chrome Model</button>
              )}
            </div>
            {analysis.candidates.map((c) => (
              <div key={`${c.code}-${c.name}`} className="py-1 border-b border-slate-100 dark:border-slate-800 flex justify-between gap-2">
                <span><strong>[{c.code}]</strong> {c.name} <span className="text-slate-400">({c.basis})</span></span>
                <span className="font-mono">{Math.round(c.score * 100)}%</span>
              </div>
            ))}
            {browserApiHits && (
              <div className="pt-2 font-mono text-[11px] text-blue-600">Chrome LanguageDetector: {browserApiHits.map((h) => `${h.detectedLanguage} (${(h.confidence * 100).toFixed(0)}%)`).join(', ')}</div>
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1033 TRANSLITERATION CONVERTER
// =========================================================================
const TransliterationConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pair, setPair] = useState<TransliterationPair>('devanagari-to-latin');
  const [input, setInput] = useState('नमस्ते दुनिया');
  const output = useMemo(() => transliterateText(input, pair), [input, pair]);
  const isRtl = pair === 'arabic-to-latin';

  const loadSample = (p: TransliterationPair) => {
    setPair(p);
    if (p === 'cyrillic-to-latin') setInput('Привет мир');
    else if (p === 'greek-to-latin') setInput('Καλημέρα κόσμε');
    else if (p === 'devanagari-to-latin') setInput('नमस्ते दुनिया');
    else if (p === 'arabic-to-latin') setInput('السلام عليكم');
    else setInput('こんにちは さくら');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={output} explanation="Performs deterministic character-by-character script conversion to Latin/Romaji. Transliteration preserves approximate pronunciation only — it does NOT translate word meanings.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {([
            ['devanagari-to-latin', 'Devanagari → IAST'],
            ['cyrillic-to-latin', 'Cyrillic → Latin'],
            ['greek-to-latin', 'Greek → Latin'],
            ['arabic-to-latin', 'Arabic → Latin'],
            ['kana-to-romaji', 'Hiragana/Katakana → Romaji'],
          ] as Array<[TransliterationPair, string]>).map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => loadSample(k)} className={`px-3 py-1.5 rounded-lg border font-medium ${pair === k ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>{lbl}</button>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <textarea rows={4} dir={isRtl ? 'rtl' : 'ltr'} value={input} onChange={(e) => setInput(e.target.value)} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base" />
          <textarea rows={4} readOnly value={output} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-base" />
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1034 PRONUNCIATION PRACTICE TOOL
// =========================================================================
const PronunciationPracticeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [phrase, setPhrase] = useState('The quick brown fox jumps calmly.');
  const [lang, setLang] = useState('en-US');
  const [recording, setRecording] = useState(false);
  const [recUrl, setRecUrl] = useState('');
  const [status, setStatus] = useState('');
  const recRef = useRef<MediaRecorder | null>(null);

  useEffect(() => () => { if (recUrl) URL.revokeObjectURL(recUrl); }, [recUrl]);

  const startRec = async () => {
    try {
      if (recUrl) { URL.revokeObjectURL(recUrl); setRecUrl(''); }
      const s = await navigator.mediaDevices.getUserMedia({audio: true});
      const mr = new MediaRecorder(s);
      const chunks: BlobPart[] = [];
      mr.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };
      mr.onstop = () => {
        s.getTracks().forEach((t) => t.stop());
        setRecUrl(URL.createObjectURL(new Blob(chunks, {type: mr.mimeType || 'audio/webm'})));
        setRecording(false);
        setStatus('Recording saved in memory. Play back side-by-side against reference TTS.');
      };
      recRef.current = mr;
      mr.start();
      setRecording(true);
      setStatus('Recording microphone...');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Microphone permission denied.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Provides reference TTS audio alongside personal microphone recording for honest self-comparison. No arbitrary pronunciation scores are fabricated without acoustic scoring hardware.">
      <div className="space-y-4 text-xs">
        <textarea rows={2} value={phrase} onChange={(e) => setPhrase(e.target.value)} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        <div className="flex flex-wrap gap-2 items-center">
          <select value={lang} onChange={(e) => setLang(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="en-US">English (US)</option>
            <option value="es-ES">Spanish</option>
            <option value="fr-FR">French</option>
            <option value="de-DE">German</option>
            <option value="ja-JP">Japanese</option>
          </select>
          <button type="button" onClick={() => speakBrowserTts(phrase, lang)} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Play Reference TTS</button>
          <button type="button" onClick={recording ? () => recRef.current?.stop() : startRec} className={`h-9 px-4 rounded-lg text-white font-semibold ${recording ? 'bg-rose-600' : 'bg-emerald-600'}`}>
            {recording ? 'Stop Recording' : 'Record Your Attempt'}
          </button>
        </div>
        {status && <p className="font-mono text-slate-500">{status}</p>}
        {recUrl && <audio controls src={recUrl} className="w-full" />}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1035 PHONETIC TRANSCRIPTION TOOL
// =========================================================================
const PhoneticTranscriptionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [query, setQuery] = useState('schedule');
  const clean = query.trim().toLowerCase();
  const matches = CURATED_PHONETICS.filter((e) => !clean || e.word.toLowerCase().includes(clean));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Looks up verified IPA and ARPAbet entries from the curated offline pronunciation dataset. Unlisted words are reported transparently instead of guessing approximate spellings.">
      <div className="space-y-4 text-xs">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${CURATED_PHONETICS.length} verified entries (e.g. schedule, phoenix, merci)...`} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        {matches.length === 0 ? (
          <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30">
            No curated verified IPA transcription found for &ldquo;{query}&rdquo; in the offline lexicon. Rather than fabricating an incorrect phonetic spelling, try another word or clear the filter to browse all {CURATED_PHONETICS.length} verified words.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {matches.map((m) => (
              <div key={`${m.lang}-${m.word}`} className="p-3 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong className="text-sm">{m.word}</strong> <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{m.lang}</span>
                  {m.notes && <span className="text-slate-500 ml-2">{m.notes}</span>}
                </div>
                <div className="font-mono text-right">
                  <div className="text-blue-600 dark:text-blue-400 font-bold">{m.ipa}</div>
                  {m.arpabet && <div className="text-[10px] text-slate-400">{m.arpabet}</div>}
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
// #1036 LANGUAGE CONJUGATION REFERENCE
// =========================================================================
const ConjugationReferenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lang, setLang] = useState<'all' | 'en' | 'es' | 'fr' | 'de'>('es');
  const [search, setSearch] = useState('');
  const verbs = CURATED_CONJUGATIONS.filter((v) => {
    if (lang !== 'all' && v.lang !== lang) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const allForms = Object.values(v.tenses).flatMap((t) => Object.values(t)).join(' ').toLowerCase();
    return v.infinitive.toLowerCase().includes(q) || v.meaning.toLowerCase().includes(q) || allForms.includes(q);
  });
  const [verbInf, setVerbInf] = useState(verbs[0]?.infinitive || '');
  const active = verbs.find((v) => v.infinitive === verbInf) || verbs[0];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Searchable offline reference for regular patterns, irregular verbs, tenses, and grammatical moods across English, Spanish, French, and German.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          {([['all', 'All'], ['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German']] as const).map(([c, lbl]) => (
            <button key={c} type="button" onClick={() => { setLang(c); setVerbInf(CURATED_CONJUGATIONS.find((v) => c === 'all' || v.lang === c)?.infinitive || ''); }} className={`px-3 py-1.5 rounded-lg border font-medium ${lang === c ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>{lbl}</button>
          ))}
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search verb, meaning, or conjugated form..." className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        </div>
        <div className="flex flex-wrap gap-2">
          {verbs.map((v) => (
            <button key={`${v.lang}-${v.infinitive}`} type="button" onClick={() => setVerbInf(v.infinitive)} className={`px-3 py-1.5 rounded-lg border ${active?.infinitive === v.infinitive ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 font-bold' : 'border-slate-300 dark:border-slate-700'}`}>
              [{v.lang}] {v.infinitive} ({v.regularity})
            </button>
          ))}
        </div>
        {active ? (
          <div className="space-y-3">
            <div className="font-bold text-sm">{active.infinitive} — {active.meaning}</div>
            {active.moodsSummary && <div className="text-[11px] font-mono text-slate-500">Moods covered: {active.moodsSummary}</div>}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {Object.entries(active.tenses).map(([tense, table]) => (
                <div key={tense} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
                  <div className="font-bold text-blue-600">{tense}</div>
                  {Object.entries(table).map(([pronoun, form]) => (
                    <div key={pronoun} className="flex justify-between font-mono border-b border-slate-100 dark:border-slate-800 py-1">
                      <span className="text-slate-500">{pronoun}</span><strong>{form}</strong>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500">No curated verb matched &ldquo;{search}&rdquo;.</div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1037 LANGUAGE GRAMMAR REFERENCE
// =========================================================================
const GrammarReferenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [selected, setSelected] = useState(CURATED_GRAMMAR_GUIDES[0].lang);
  const [search, setSearch] = useState('');
  const filteredGuides = CURATED_GRAMMAR_GUIDES.filter((g) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const blob = [g.lang, g.partsOfSpeech, g.wordOrder, g.tensesOverview, g.articles, g.cases, g.genderNumber, g.punctuation, ...g.keyExamples.map((e) => `${e.rule} ${e.example}`)].join(' ').toLowerCase();
    return blob.includes(q);
  });
  const guide = filteredGuides.find((g) => g.lang === selected) || filteredGuides[0];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Searchable offline reference covering Parts of Speech, Sentence Structure, Tenses, Articles, Grammatical Cases, Agreement, and Punctuation Rules.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search grammar rules (e.g. cases, SVO, subjunctive, articles)..." className="flex-1 min-w-[220px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        </div>
        <div className="flex flex-wrap gap-2">
          {filteredGuides.map((g) => (
            <button key={g.lang} type="button" onClick={() => setSelected(g.lang)} className={`px-3 py-1.5 rounded-lg border font-medium ${guide?.lang === g.lang ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>{g.lang}</button>
          ))}
        </div>
        {guide ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
            <h3 className="font-bold text-base">{guide.lang} Core Grammar Summary</h3>
            <div><strong>Parts of Speech:</strong> {guide.partsOfSpeech}</div>
            <div><strong>Sentence Structure &amp; Word Order:</strong> {guide.wordOrder}</div>
            <div><strong>Tenses &amp; Aspect System:</strong> {guide.tensesOverview}</div>
            <div><strong>Articles &amp; Determiners:</strong> {guide.articles}</div>
            <div><strong>Grammatical Cases:</strong> {guide.cases}</div>
            <div><strong>Gender &amp; Agreement:</strong> {guide.genderNumber}</div>
            <div><strong>Punctuation Rules:</strong> {guide.punctuation}</div>
            <div className="pt-2 space-y-1.5">
              <div className="font-bold">Examples</div>
              {guide.keyExamples.map((ex) => (
                <div key={ex.rule} className="p-2 rounded bg-slate-50 dark:bg-slate-950"><strong>{ex.rule}:</strong> {ex.example}</div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500">No grammar guide matched &ldquo;{search}&rdquo;.</div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1038 MULTILINGUAL DICTIONARY
// =========================================================================
const MultilingualDictionaryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [query, setQuery] = useState('resilient');
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [onlineEntries, setOnlineEntries] = useState<Array<{word: string; pos: string; def: string; ex?: string}>>([]);
  const [onlineMsg, setOnlineMsg] = useState('');

  useEffect(() => {
    dbGetAll<{id: string; kind?: string; word?: string}>('toolState').then((all) =>
      setBookmarks(all.filter((x) => x.kind === 'b11_dict_bookmark' && x.word).map((x) => x.word!))
    );
  }, []);

  const offlineMatches = CURATED_LEXICON.filter((e) => !query.trim() || e.word.toLowerCase().includes(query.toLowerCase()) || e.meaning.toLowerCase().includes(query.toLowerCase()));

  const lookupOnlineEnglish = async () => {
    setOnlineMsg('Searching Free Dictionary API...');
    setOnlineEntries([]);
    try {
      const res = await fetchWithTimeout(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(query.trim())}`);
      if (!res.ok) throw new Error(res.status === 404 ? 'Word not found in online English dictionary.' : `HTTP ${res.status}`);
      const json = (await res.json()) as Array<{word: string; meanings?: Array<{partOfSpeech?: string; definitions?: Array<{definition?: string; example?: string}>}>}>;
      const flat: Array<{word: string; pos: string; def: string; ex?: string}> = [];
      for (const item of json.slice(0, 2)) {
        for (const m of item.meanings || []) {
          for (const d of (m.definitions || []).slice(0, 2)) {
            if (d.definition) flat.push({word: item.word, pos: m.partOfSpeech || '', def: d.definition, ex: d.example});
          }
        }
      }
      setOnlineEntries(flat);
      setOnlineMsg(flat.length ? 'Live online English definitions loaded.' : 'No definitions returned.');
    } catch (e) {
      setOnlineMsg(e instanceof Error ? e.message : 'Online lookup unavailable.');
    }
  };

  const toggleBookmark = async (word: string) => {
    const id = `dictbm_${word.toLowerCase()}`;
    if (bookmarks.includes(word)) {
      await dbDelete('toolState', id);
      setBookmarks((p) => p.filter((x) => x !== word));
    } else {
      await dbPut('toolState', {id, kind: 'b11_dict_bookmark', word});
      setBookmarks((p) => [...p, word]);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Searches verified curated offline multilingual entries and optionally queries the English Free Dictionary API on button click. Definitions are never invented.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search word..." className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" disabled={!query.trim()} onClick={lookupOnlineEnglish} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40">Search Online (English)</button>
        </div>
        {onlineMsg && <div className="font-mono text-slate-500">{onlineMsg}</div>}
        {onlineEntries.length > 0 && (
          <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 p-4 space-y-2">
            <div className="font-bold">Online English Results</div>
            {onlineEntries.map((r, i) => (
              <div key={i} className="border-b border-blue-100 dark:border-blue-900/40 pb-1.5">
                <strong>{r.word}</strong> <em>({r.pos})</em>: {r.def}
                {r.ex && <div className="text-slate-500 italic">&ldquo;{r.ex}&rdquo;</div>}
              </div>
            ))}
          </div>
        )}
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {offlineMatches.map((m) => (
            <div key={`${m.lang}-${m.word}`} className="p-3.5 flex justify-between gap-3 items-start">
              <div>
                <div className="font-bold text-sm">{m.word} <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{m.lang} · {m.pos}</span></div>
                <div className="mt-0.5">{m.meaning}</div>
                <div className="text-slate-500 italic mt-0.5">&ldquo;{m.example}&rdquo;</div>
              </div>
              <button type="button" onClick={() => toggleBookmark(m.word)} className="text-base">{bookmarks.includes(m.word) ? '★' : '☆'}</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch11LangPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b11-1026': return <LanguageTranslatorTool {...props} />;
    case 'b11-1027': return <SpeechTranslatorTool {...props} />;
    case 'b11-1028': return <ConversationTranslatorTool {...props} />;
    case 'b11-1029': return <ImageTextTranslatorTool {...props} />;
    case 'b11-1030': return <DocumentTranslatorTool {...props} />;
    case 'b11-1031': return <WebpageTextTranslatorTool {...props} />;
    case 'b11-1032': return <LanguageDetectorTool {...props} />;
    case 'b11-1033': return <TransliterationConverterTool {...props} />;
    case 'b11-1034': return <PronunciationPracticeTool {...props} />;
    case 'b11-1035': return <PhoneticTranscriptionTool {...props} />;
    case 'b11-1036': return <ConjugationReferenceTool {...props} />;
    case 'b11-1037': return <GrammarReferenceTool {...props} />;
    case 'b11-1038': return <MultilingualDictionaryTool {...props} />;
    default: return null;
  }
}
