import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  CheckCircle2, Copy, Download, Eye, Keyboard, Mic, MicOff, Pause, Play,
  RotateCcw, Save, Square, Trash2, Upload, Volume2,
} from 'lucide-react';
import {ConfirmDialog} from '../../components/ui/ConfirmDialog';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbGetById, dbPut} from '../../storage/db';
import {DEFAULT_SETTINGS, useApp} from '../../storage/settingsContext';
import type {AppSettings, CvdMode} from '../../types/tool';
type ContrastPreset = NonNullable<AppSettings['contrastPreset']>;
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {loadPdfJsDoc} from '../suite04-pdf/pdfShared';
import {secureRandomId} from '../suite20-productivity/notesEngines';
import {
  analyzeTextLegibility,
  auditHtmlImagesPure,
  auditScreenReaderStructure,
  calcReadingWpm,
  calcWcagContrast,
  evaluateImageAttributes,
  simplifyTextLayout,
  simulateCvdHex,
  simulateCvdRgb,
  type CvdSimMode,
  type ImageAltAuditFinding,
} from './accessibilityEngines';

// Helper to extract embedded text from an uploaded .txt, .md, or .pdf file safely
async function extractReadableFileText(file: File): Promise<{text: string; sourceNote: string}> {
  const nameLower = file.name.toLowerCase();
  if (nameLower.endsWith('.pdf') || file.type === 'application/pdf') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const doc = await loadPdfJsDoc(bytes);
    const pageTexts: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const line = content.items
        .map((it) => ('str' in it ? String((it as {str: string}).str) : ''))
        .join(' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (line) pageTexts.push(line);
    }
    const text = pageTexts.join('\n\n').trim();
    return {
      text: text || '(No embedded selectable text found in this PDF. Scanned image-only PDFs require OCR.)',
      sourceNote: `PDF (${doc.numPages} page${doc.numPages === 1 ? '' : 's'})`,
    };
  }
  const text = await file.text();
  return {
    text,
    sourceNote: nameLower.endsWith('.md') ? 'Markdown (.md)' : 'Plain text',
  };
}

// Pure React Markdown/plain-text block renderer (no raw HTML injection)
const AccessibleMarkdownView: React.FC<{
  text: string;
  fontSize: number;
  lineHeight: number;
  letterSpacingEm: number;
  fontFamily: string;
}> = ({text, fontSize, lineHeight, letterSpacingEm, fontFamily}) => {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let listBuf: string[] = [];

  const flushList = (keyBase: number) => {
    if (listBuf.length === 0) return;
    blocks.push(
      <ul key={`ul-${keyBase}`} className="list-disc pl-6 my-2 space-y-1">
        {listBuf.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>
    );
    listBuf = [];
  };

  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) {
      flushList(i);
      return;
    }
    const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      flushList(i);
      const lvl = hMatch[1].length;
      const cls =
        lvl === 1
          ? 'text-[1.45em] font-bold mt-4 mb-2'
          : lvl === 2
            ? 'text-[1.22em] font-bold mt-3 mb-1.5'
            : 'text-[1.08em] font-semibold mt-2 mb-1';
      blocks.push(
        <div key={`h-${i}`} role="heading" aria-level={lvl} className={cls}>
          {hMatch[2]}
        </div>
      );
      return;
    }
    const liMatch = line.match(/^[-*+]\s+(.+)$/);
    if (liMatch) {
      listBuf.push(liMatch[1]);
      return;
    }
    flushList(i);
    blocks.push(
      <p key={`p-${i}`} className="my-2">
        {line}
      </p>
    );
  });
  flushList(lines.length);

  return (
    <div style={{fontSize: `${fontSize}px`, lineHeight, letterSpacing: `${letterSpacingEm}em`, fontFamily}}>
      {blocks.length > 0 ? blocks : <p className="opacity-60">Load a file or paste text to begin reading.</p>}
    </div>
  );
};

// Shared SpeechSynthesis voice hook
function useSpeechVoices() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    supported ? window.speechSynthesis.getVoices() : []
  );

  useEffect(() => {
    if (!supported) return;
    const sync = () => setVoices(window.speechSynthesis.getVoices());
    sync();
    window.speechSynthesis.addEventListener?.('voiceschanged', sync);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', sync);
    };
  }, [supported]);

  return {supported, voices};
}

// =========================================================================
// #476 TEXT TO SPEECH READER
// =========================================================================
const TextToSpeechReaderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, updateSettings, showToast} = useApp();
  const {supported, voices} = useSpeechVoices();
  const [text, setText] = useState(
    'Welcome to the Text to Speech Reader. Enter or paste any passage here, pick an available system voice, and adjust reading speed or pitch.'
  );
  const [voiceURI, setVoiceURI] = useState(settings.ttsVoiceURI || '');
  const [rate, setRate] = useState(settings.ttsRate ?? 1);
  const [pitch, setPitch] = useState(settings.ttsPitch ?? 1);
  const [status, setStatus] = useState<'idle' | 'speaking' | 'paused'>('idle');

  useEffect(() => {
    return () => {
      if (supported) window.speechSynthesis.cancel();
    };
  }, [supported]);

  const speak = () => {
    if (!supported) {
      showToast('SpeechSynthesis is not supported in this browser.', 'error');
      return;
    }
    const clean = text.trim();
    if (!clean) {
      showToast('Enter text to read aloud.', 'error');
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean);
    u.rate = rate;
    u.pitch = pitch;
    const picked = voices.find((v) => v.voiceURI === voiceURI);
    if (picked) u.voice = picked;
    u.onstart = () => setStatus('speaking');
    u.onpause = () => setStatus('paused');
    u.onresume = () => setStatus('speaking');
    u.onend = () => setStatus('idle');
    u.onerror = () => setStatus('idle');
    window.speechSynthesis.speak(u);
    setStatus('speaking');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Uses your browser's SpeechSynthesis API. Available voices, offline availability, and pause/resume fidelity vary by OS and browser."
    >
      <div className="space-y-4 text-xs">
        <div className={`p-3 rounded-xl border ${supported ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200' : 'border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'}`}>
          <strong>SpeechSynthesis Status:</strong>{' '}
          {supported
            ? `Available — ${voices.length} browser/OS voice${voices.length === 1 ? '' : 's'} detected.`
            : 'Unavailable in this browser environment.'}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <label className="block font-semibold">
            Text to Read Aloud
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              className="mt-1 w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              Voice
              <select
                value={voiceURI}
                onChange={(e) => setVoiceURI(e.target.value)}
                disabled={!supported || voices.length === 0}
                className="mt-1 w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">System Default Voice</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              Rate ({rate.toFixed(2)}x)
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.05}
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </label>
            <label className="block">
              Pitch ({pitch.toFixed(2)})
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.05}
                value={pitch}
                onChange={(e) => setPitch(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <button
              type="button"
              disabled={!supported}
              onClick={speak}
              className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5 disabled:opacity-40"
            >
              <Play className="w-3.5 h-3.5" /> Play
            </button>
            <button
              type="button"
              disabled={!supported || status !== 'speaking'}
              onClick={() => {
                window.speechSynthesis.pause();
                setStatus('paused');
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1 disabled:opacity-40"
            >
              <Pause className="w-3.5 h-3.5" /> Pause
            </button>
            <button
              type="button"
              disabled={!supported || status !== 'paused'}
              onClick={() => {
                window.speechSynthesis.resume();
                setStatus('speaking');
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1 disabled:opacity-40"
            >
              <Play className="w-3.5 h-3.5" /> Resume
            </button>
            <button
              type="button"
              disabled={!supported}
              onClick={() => {
                window.speechSynthesis.cancel();
                setStatus('idle');
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1 disabled:opacity-40"
            >
              <Square className="w-3.5 h-3.5" /> Stop
            </button>
            <button
              type="button"
              onClick={() => {
                updateSettings({ttsRate: rate, ttsPitch: pitch, ttsVoiceURI: voiceURI});
                showToast('Saved TTS voice/rate/pitch defaults', 'success');
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1 ml-auto"
            >
              <Save className="w-3.5 h-3.5" /> Save App Defaults
            </button>
          </div>
          <div className="text-[11px] text-slate-500">Playback state: <strong className="uppercase">{status}</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #477 DOCUMENT READER
// =========================================================================
const DocumentReaderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const {supported} = useSpeechVoices();
  const [rawText, setRawText] = useState(
    '# Accessible Document Reader\n\nLoad a local plain text (.txt), Markdown (.md), or PDF (.pdf) file with embedded text, or paste content below.\n\n- Adjust font size, line height, and letter spacing.\n- Switch between Light, Sepia, Dark, and High-Contrast paper surfaces.\n- Read aloud anytime with built-in SpeechSynthesis controls.'
  );
  const [sourceInfo, setSourceInfo] = useState('Built-in guide');
  const [fontSize, setFontSize] = useState(18);
  const [lineHeight, setLineHeight] = useState(1.7);
  const [letterSpacing, setLetterSpacing] = useState(0.01);
  const [surface, setSurface] = useState<'light' | 'sepia' | 'dark' | 'hc'>('light');
  const [editing, setEditing] = useState(false);

  useEffect(() => () => { if (supported) window.speechSynthesis.cancel(); }, [supported]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await extractReadableFileText(file);
      setRawText(res.text);
      setSourceInfo(`${file.name} (${res.sourceNote})`);
      showToast('Document loaded for accessible reading', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to extract document text', 'error');
    }
  };

  const surfaceCls =
    surface === 'sepia'
      ? 'bg-[#f8f1e3] text-[#2e2418] border-[#e2d4b7]'
      : surface === 'dark'
        ? 'bg-slate-950 text-slate-100 border-slate-800'
        : surface === 'hc'
          ? 'bg-black text-yellow-200 border-yellow-400'
          : 'bg-white text-slate-900 border-slate-200';

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Supports plain text (.txt), Markdown (.md), and embedded-text PDFs (.pdf via pdfjs-dist). Scanned image-only PDFs without OCR text or proprietary binary formats (e.g. legacy .doc) are not supported."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <label className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Load .txt / .md / .pdf
              <input type="file" accept=".txt,.md,.markdown,.pdf,text/plain,text/markdown,application/pdf" onChange={handleFile} className="hidden" />
            </label>
            <button type="button" onClick={() => setEditing((v) => !v)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
              {editing ? 'View Reader Surface' : 'Edit Source Text'}
            </button>
            {supported && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    window.speechSynthesis.cancel();
                    window.speechSynthesis.speak(new SpeechSynthesisUtterance(rawText));
                  }}
                  className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Read Aloud
                </button>
                <button type="button" onClick={() => window.speechSynthesis.cancel()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">
                  Stop Audio
                </button>
              </>
            )}
            <span className="ml-auto text-slate-500">Source: <strong>{sourceInfo}</strong></span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <label>
              Font ({fontSize}px)
              <input type="range" min={14} max={32} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full" />
            </label>
            <label>
              Line Spacing ({lineHeight.toFixed(2)})
              <input type="range" min={1.25} max={2.3} step={0.05} value={lineHeight} onChange={(e) => setLineHeight(Number(e.target.value))} className="w-full" />
            </label>
            <label>
              Letter Spacing ({letterSpacing.toFixed(2)}em)
              <input type="range" min={0} max={0.12} step={0.01} value={letterSpacing} onChange={(e) => setLetterSpacing(Number(e.target.value))} className="w-full" />
            </label>
            <label>
              Theme
              <select value={surface} onChange={(e) => setSurface(e.target.value as 'light' | 'sepia' | 'dark' | 'hc')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="light">Light Paper</option>
                <option value="sepia">Warm Sepia</option>
                <option value="dark">Dark Reader</option>
                <option value="hc">High Contrast Yellow/Black</option>
              </select>
            </label>
          </div>
        </div>

        {editing ? (
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={12}
            className="w-full p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
          />
        ) : (
          <div className={`rounded-2xl border p-6 sm:p-8 max-h-[540px] overflow-y-auto ${surfaceCls}`}>
            <AccessibleMarkdownView
              text={rawText}
              fontSize={fontSize}
              lineHeight={lineHeight}
              letterSpacingEm={letterSpacing}
              fontFamily="var(--font-sans)"
            />
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #478 READING MODE (Distraction-Free Surface + Scroll Progress)
// =========================================================================
const ReadingModeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [content, setContent] = useState(
    '# Focus & Calm Reading\n\nReading Mode removes interface distractions and frames pasted articles, notes, or extracted PDF/Markdown files in a clean reading column.\n\nAdjust page width, font family, line spacing, and background tint to match your comfort. Scroll down inside the reading surface to track exact reading progress.\n\nLonger sessions benefit from comfortable line widths between 55 and 75 characters per line, generous line spacing, and low-glare backgrounds such as warm sepia or dark slate.\n\nPaste any long essay or upload a document above to begin reading uninterrupted.'
  );
  const [width, setWidth] = useState<'narrow' | 'medium' | 'wide'>('medium');
  const [fontFace, setFontFace] = useState<'sans' | 'serif' | 'mono'>('serif');
  const [fontSize, setFontSize] = useState(19);
  const [lineSpacing, setLineSpacing] = useState(1.8);
  const [bgTheme, setBgTheme] = useState<'light' | 'sepia' | 'dark'>('sepia');
  const [fullscreen, setFullscreen] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [showEditor, setShowEditor] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const wordCount = useMemo(() => (content.trim() ? content.trim().split(/\s+/).length : 0), [content]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    setScrollPct(max <= 0 ? 100 : Math.min(100, Math.round((el.scrollTop / max) * 100)));
  };

  const maxWCls = width === 'narrow' ? 'max-w-lg' : width === 'wide' ? 'max-w-4xl' : 'max-w-2xl';
  const fontFam =
    fontFace === 'serif'
      ? 'Georgia, Cambria, "Times New Roman", serif'
      : fontFace === 'mono'
        ? 'var(--font-mono)'
        : 'var(--font-sans)';
  const themeCls =
    bgTheme === 'sepia'
      ? 'bg-[#fbf4e4] text-[#2c2216]'
      : bgTheme === 'dark'
        ? 'bg-slate-950 text-slate-100'
        : 'bg-white text-slate-900';

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <label className="h-8 px-3 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Import .txt/.md/.pdf
            <input
              type="file"
              accept=".txt,.md,.pdf"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const res = await extractReadableFileText(f);
                  setContent(res.text);
                  setScrollPct(0);
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Failed to load file', 'error');
                }
              }}
              className="hidden"
            />
          </label>
          <button type="button" onClick={() => setShowEditor((s) => !s)} className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700">
            {showEditor ? 'Done Editing' : 'Paste / Edit Text'}
          </button>
          <select value={width} onChange={(e) => setWidth(e.target.value as 'narrow' | 'medium' | 'wide')} aria-label="Column width" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="narrow">Narrow Column</option>
            <option value="medium">Medium Column</option>
            <option value="wide">Wide Column</option>
          </select>
          <select value={fontFace} onChange={(e) => setFontFace(e.target.value as 'sans' | 'serif' | 'mono')} aria-label="Font family" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="serif">Serif</option>
            <option value="sans">Sans-Serif</option>
            <option value="mono">Monospace</option>
          </select>
          <select value={bgTheme} onChange={(e) => setBgTheme(e.target.value as 'light' | 'sepia' | 'dark')} aria-label="Reader background" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="light">Light</option>
            <option value="sepia">Sepia</option>
            <option value="dark">Dark</option>
          </select>
          <label className="flex items-center gap-1.5">
            Size {fontSize}px
            <input type="range" min={14} max={30} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-20" />
          </label>
          <label className="flex items-center gap-1.5">
            Line {lineSpacing.toFixed(1)}
            <input type="range" min={1.3} max={2.3} step={0.1} value={lineSpacing} onChange={(e) => setLineSpacing(Number(e.target.value))} className="w-20" />
          </label>
          <button type="button" onClick={() => setFullscreen(true)} className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold ml-auto">
            Distraction-Free Overlay
          </button>
        </div>

        {showEditor && (
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={8}
            className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
          />
        )}

        <div className={fullscreen ? `fixed inset-0 z-50 flex flex-col ${themeCls}` : `rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden ${themeCls}`}>
          <div className="px-4 py-2 border-b border-black/10 dark:border-white/10 flex items-center justify-between text-[11px]">
            <span>{wordCount} words · Scroll progress: <strong>{scrollPct}%</strong></span>
            {fullscreen && (
              <button type="button" onClick={() => setFullscreen(false)} className="px-3 py-1 rounded bg-blue-600 text-white font-semibold">
                Exit Fullscreen
              </button>
            )}
          </div>
          <div className="h-1 bg-black/10 dark:bg-white/10">
            <div className="h-full bg-blue-600 transition-all" style={{width: `${scrollPct}%`}} />
          </div>
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className={`overflow-y-auto p-6 sm:p-10 ${fullscreen ? 'flex-1' : 'max-h-[420px]'}`}
          >
            <div className={`${maxWCls} mx-auto`}>
              <AccessibleMarkdownView
                text={content}
                fontSize={fontSize}
                lineHeight={lineSpacing}
                letterSpacingEm={0}
                fontFamily={fontFam}
              />
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #479 FONT SIZE ACCESSIBILITY ADJUSTER
// =========================================================================
const FontSizeAdjusterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, updateSettings, showToast} = useApp();
  const pct = Math.round(settings.fontScale * 100);

  const setScale = (val: number) => {
    const clamped = Math.max(0.8, Math.min(1.6, Number(val.toFixed(2))));
    updateSettings({fontScale: clamped});
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Updates root html font-size across EVERYTHING immediately and saves your choice to local preferences."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-slate-500">Current App Text Scale</div>
              <div className="text-2xl font-bold font-mono">{pct}% ({Math.round(settings.fontScale * 16)}px base)</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setScale(settings.fontScale - 0.1)} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 font-bold text-sm">
                A- Decrease
              </button>
              <button type="button" onClick={() => setScale(settings.fontScale + 0.1)} className="h-10 px-4 rounded-lg bg-blue-600 text-white font-bold text-sm">
                A+ Increase
              </button>
              <button
                type="button"
                onClick={() => {
                  setScale(1);
                  showToast('Restored default 100% font scale', 'info');
                }}
                className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restore Default (100%)
              </button>
            </div>
          </div>

          <input
            type="range"
            aria-label="Application font scale"
            min={0.8}
            max={1.6}
            step={0.05}
            value={settings.fontScale}
            onChange={(e) => setScale(Number(e.target.value))}
            className="w-full"
          />
          <div className="flex justify-between text-[11px] text-slate-500 font-mono">
            <span>80% (Compact)</span>
            <span>100% (Default)</span>
            <span>130% (Large)</span>
            <span>160% (Extra Large)</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Live Interface Specimen</div>
          <h4 className="text-lg font-bold">Section Heading Preview</h4>
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            Body text scales proportionally across navigation tabs, tool cards, calculator outputs, and reader panels without horizontal clipping.
          </p>
          <div className="pt-2 flex gap-2">
            <span className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold">Primary Action</span>
            <span className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-mono">12,345.67</span>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #480 HIGH CONTRAST READING MODE
// =========================================================================
const HighContrastModeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, updateSettings, showToast} = useApp();
  const preset = settings.contrastPreset || 'default';
  const customFg = settings.customTextColor || '#0f172a';
  const customBg = settings.customBgColor || '#ffffff';

  const contrast = useMemo(() => {
    if (preset === 'light-hc') return calcWcagContrast('#000000', '#ffffff');
    if (preset === 'dark-hc') return calcWcagContrast('#f8fafc', '#000000');
    if (preset === 'custom') return calcWcagContrast(customFg, customBg);
    return calcWcagContrast('#0f172a', '#ffffff');
  }, [preset, customFg, customBg]);

  const setPreset = (p: ContrastPreset) => {
    updateSettings({
      contrastPreset: p,
      highContrastMode: p !== 'default',
    });
    showToast(`Applied ${p} contrast preset`, 'success');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Applies light high-contrast, dark high-contrast, or custom foreground/background colors across EVERYTHING while preserving focus rings."
    >
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {([
            ['default', 'Standard Theme', 'Follows light/dark theme default'],
            ['light-hc', 'Light High Contrast', 'Pure #000000 text on #FFFFFF background'],
            ['dark-hc', 'Dark High Contrast', 'Bright #F8FAFC text on #000000 background'],
            ['custom', 'Custom Contrast Colors', 'Choose custom text & surface hex colors'],
          ] as Array<[ContrastPreset, string, string]>).map(([id, title, desc]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreset(id)}
              className={`p-4 rounded-xl border text-left transition ${preset === id ? 'border-blue-600 ring-2 ring-blue-500/30 bg-blue-50/40 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}
            >
              <div className="font-bold text-sm">{title}</div>
              <div className="mt-1 text-slate-500">{desc}</div>
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1">
              <span className="font-semibold">Custom Text Color</span>
              <div className="flex gap-2 items-center">
                <input type="color" value={customFg} onChange={(e) => updateSettings({customTextColor: e.target.value})} />
                <input
                  value={customFg}
                  onChange={(e) => updateSettings({customTextColor: e.target.value})}
                  className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Custom Background Color</span>
              <div className="flex gap-2 items-center">
                <input type="color" value={customBg} onChange={(e) => updateSettings({customBgColor: e.target.value})} />
                <input
                  value={customBg}
                  onChange={(e) => updateSettings({customBgColor: e.target.value})}
                  className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
            </label>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-sm">Contrast Preview &amp; WCAG Check</div>
            {contrast.ok ? (
              <div className="flex gap-2 items-center font-mono">
                <span className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 font-bold">{contrast.ratio} : 1</span>
                <span className={`px-2 py-1 rounded font-semibold ${contrast.aaNormal ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                  AA {contrast.aaNormal ? 'PASS' : 'FAIL'}
                </span>
                <span className={`px-2 py-1 rounded font-semibold ${contrast.aaaNormal ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                  AAA {contrast.aaaNormal ? 'PASS' : 'FAIL'}
                </span>
              </div>
            ) : (
              <span className="text-rose-600">{contrast.error}</span>
            )}
          </div>
          <div
            className="p-5 rounded-xl border"
            style={{
              color: preset === 'light-hc' ? '#000000' : preset === 'dark-hc' ? '#f8fafc' : preset === 'custom' ? customFg : '#0f172a',
              backgroundColor: preset === 'light-hc' ? '#ffffff' : preset === 'dark-hc' ? '#000000' : preset === 'custom' ? customBg : '#ffffff',
            }}
          >
            <div className="text-base font-bold">High-Contrast Sample Heading</div>
            <p className="mt-1 text-sm">
              Clear separation between foreground text and background surface reduces eye strain. Keyboard focus outlines remain prominent on interactive buttons.
            </p>
            <button type="button" onClick={() => setPreset('default')} className="mt-3 px-3 py-1.5 rounded border border-current font-semibold">
              Reset Contrast Mode
            </button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #481 DYSLEXIA-FRIENDLY READING MODE
// =========================================================================
const DyslexiaReadingModeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, updateSettings} = useApp();
  const [sample, setSample] = useState(
    'Wider letter spacing, clear word gaps, and taller line height help prevent visual crowding while reading longer paragraphs. Toggle Dyslexia-Friendly Reading Mode below to apply these adjustments across EVERYTHING.'
  );
  const [sansChoice, setSansChoice] = useState<'sans' | 'verdana' | 'mono'>('sans');

  const fontStack =
    sansChoice === 'verdana'
      ? 'Verdana, Geneva, sans-serif'
      : sansChoice === 'mono'
        ? 'var(--font-mono)'
        : 'var(--font-sans)';

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-blue-950 dark:text-blue-200">
          <strong>Important Non-Medical Notice:</strong> Dyslexia-Friendly Reading Mode provides typography, spacing, and visual-clutter comfort adjustments. It does <strong>not</strong> diagnose, treat, or cure dyslexia.
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="font-semibold">App-Wide Dyslexia-Friendly Spacing</span>
            <input
              type="checkbox"
              checked={settings.dyslexiaMode}
              onChange={(e) =>
                updateSettings({
                  dyslexiaMode: e.target.checked,
                  preferredReadingLayout: e.target.checked ? 'focused' : 'standard',
                })
              }
            />
          </label>
          <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="font-semibold">Reduce Motion / Visual Distractions</span>
            <input
              type="checkbox"
              checked={Boolean(settings.reducedMotion)}
              onChange={(e) => updateSettings({reducedMotion: e.target.checked})}
            />
          </label>
          <label className="block sm:col-span-2">
            Preview Typeface
            <select value={sansChoice} onChange={(e) => setSansChoice(e.target.value as 'sans' | 'verdana' | 'mono')} className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="sans">DM Sans (Clean Geometric Sans)</option>
              <option value="verdana">Verdana (Wide Counters &amp; Distinct Letterforms)</option>
              <option value="mono">JetBrains Mono (Fixed Character Width)</option>
            </select>
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <textarea value={sample} onChange={(e) => setSample(e.target.value)} rows={3} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div
            className="p-5 rounded-xl bg-[#fdfbf6] dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
            style={{
              fontFamily: fontStack,
              fontSize: '18px',
              letterSpacing: settings.dyslexiaMode ? '0.04em' : '0em',
              wordSpacing: settings.dyslexiaMode ? '0.1em' : '0em',
              lineHeight: settings.dyslexiaMode ? 1.9 : 1.5,
              maxWidth: '65ch',
            }}
          >
            {sample}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #482 LINE FOCUS READER
// =========================================================================
const LineFocusReaderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState(
    'Click any line or press Up / Down arrow keys to move the focus window.\nReading one or two lines at a time keeps your eyes anchored.\nIncrease focus window height to show up to five consecutive lines.\nDimming surrounding lines reduces distraction from adjacent sentences.\nYou can paste your own notes or reading passage right here.\nThis works smoothly with keyboard, mouse, or touch tap.'
  );
  const [activeLine, setActiveLine] = useState(0);
  const [windowLines, setWindowLines] = useState(1);
  const [dimOpacity, setDimOpacity] = useState(0.28);

  const lines = useMemo(() => raw.replace(/\r\n?/g, '\n').split('\n'), [raw]);
  const safeActive = Math.max(0, Math.min(lines.length - 1, activeLine));

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      setActiveLine((i) => Math.min(lines.length - 1, i + 1));
    } else if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      setActiveLine((i) => Math.max(0, i - 1));
    }
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Click/tap any line or focus the reading box and press ArrowUp / ArrowDown (or J / K) to step line by line."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
          <label>
            Focus Window Height ({windowLines} line{windowLines === 1 ? '' : 's'})
            <input type="range" min={1} max={5} value={windowLines} onChange={(e) => setWindowLines(Number(e.target.value))} className="w-full" />
          </label>
          <label>
            Surrounding Opacity ({Math.round(dimOpacity * 100)}%)
            <input type="range" min={0.1} max={0.75} step={0.05} value={dimOpacity} onChange={(e) => setDimOpacity(Number(e.target.value))} className="w-full" />
          </label>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setActiveLine((i) => Math.max(0, i - 1))} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
              Prev Line
            </button>
            <button type="button" onClick={() => setActiveLine((i) => Math.min(lines.length - 1, i + 1))} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">
              Next Line
            </button>
          </div>
        </div>

        <textarea value={raw} onChange={(e) => setRaw(e.target.value)} rows={4} aria-label="Source lines" className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />

        <div
          tabIndex={0}
          onKeyDown={onKey}
          aria-label="Interactive line focus reader — use Up and Down arrow keys to move focus"
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 space-y-1.5 focus:outline-blue-600"
        >
          {lines.map((line, i) => {
            const inWindow = i >= safeActive && i < safeActive + windowLines;
            return (
              <div
                key={i}
                onClick={() => setActiveLine(i)}
                style={{opacity: inWindow ? 1 : dimOpacity}}
                className={`px-3 py-2 rounded-lg text-base leading-relaxed cursor-pointer transition ${
                  inWindow
                    ? 'bg-amber-100/80 dark:bg-amber-500/20 border-l-4 border-amber-500 font-medium text-slate-900 dark:text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-900'
                }`}
              >
                {line || '\u00A0'}
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #483 WORD HIGHLIGHT READER
// =========================================================================
const WordHighlightReaderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {supported} = useSpeechVoices();
  const [text, setText] = useState(
    'Guided word highlighting lets you follow spoken or paced text word by word. When your browser fires speech boundary events, each spoken word lights up automatically; otherwise a smooth timer steps at your chosen pace.'
  );
  const [mode, setMode] = useState<'word' | 'sentence'>('word');
  const [wpm, setWpm] = useState(150);
  const [activeIdx, setActiveIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [driver, setDriver] = useState<'idle' | 'speech-boundary' | 'timer-fallback'>('idle');
  const timerRef = useRef<number | null>(null);

  const tokens = useMemo(() => {
    const out: Array<{text: string; start: number; end: number}> = [];
    const re = mode === 'word' ? /\S+/g : /[^.!?]+[.!?]*/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const s = m[0].trim();
      if (s) out.push({text: s, start: m.index, end: m.index + m[0].length});
    }
    return out;
  }, [text, mode]);

  const stopAll = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (supported) window.speechSynthesis.cancel();
    setPlaying(false);
    setDriver('idle');
  };

  useEffect(() => () => stopAll(), []);

  const startTimerFallback = (startAt: number) => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    const msPerUnit = mode === 'word' ? Math.round(60000 / Math.max(40, wpm)) : Math.round((60000 / Math.max(40, wpm)) * 8);
    setDriver('timer-fallback');
    let cur = startAt;
    timerRef.current = window.setInterval(() => {
      cur += 1;
      if (cur >= tokens.length) {
        stopAll();
        return;
      }
      setActiveIdx(cur);
    }, msPerUnit);
  };

  const playSynced = () => {
    if (tokens.length === 0) return;
    stopAll();
    setPlaying(true);
    setActiveIdx(0);

    if (supported) {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = Number((wpm / 155).toFixed(2));
      let boundaryFired = false;
      u.onboundary = (ev) => {
        boundaryFired = true;
        setDriver('speech-boundary');
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const idx = tokens.findIndex((tok) => ev.charIndex >= tok.start && ev.charIndex < tok.end + 1);
        if (idx >= 0) setActiveIdx(idx);
      };
      u.onend = () => stopAll();
      u.onerror = () => stopAll();
      window.speechSynthesis.speak(u);
      // Start fallback timer that yields immediately if onboundary events arrive
      startTimerFallback(0);
      window.setTimeout(() => {
        if (boundaryFired && timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
      }, 450);
    } else {
      startTimerFallback(0);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center">
          <select value={mode} onChange={(e) => { stopAll(); setMode(e.target.value as 'word' | 'sentence'); setActiveIdx(0); }} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="word">Highlight Word by Word</option>
            <option value="sentence">Highlight Sentence by Sentence</option>
          </select>
          <label className="flex items-center gap-2">
            Pace ({wpm} WPM)
            <input type="range" min={70} max={300} step={10} value={wpm} onChange={(e) => setWpm(Number(e.target.value))} />
          </label>
          <button type="button" onClick={playSynced} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1">
            <Play className="w-3.5 h-3.5" /> {supported ? 'Read & Highlight' : 'Timer Highlight'}
          </button>
          <button type="button" onClick={stopAll} disabled={!playing} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">
            Stop
          </button>
          <button type="button" onClick={() => setActiveIdx((i) => Math.max(0, i - 1))} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">
            Prev
          </button>
          <button type="button" onClick={() => setActiveIdx((i) => Math.min(tokens.length - 1, i + 1))} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">
            Next
          </button>
          <span className="ml-auto text-slate-500">
            Sync: <strong>{driver === 'speech-boundary' ? 'SpeechSynthesis boundary' : driver === 'timer-fallback' ? 'Calibrated WPM timer' : 'Manual / Ready'}</strong>
          </span>
        </div>

        <textarea value={text} onChange={(e) => { stopAll(); setText(e.target.value); }} rows={3} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-6 text-lg leading-loose flex flex-wrap gap-1.5">
          {tokens.map((tok, i) => (
            <button
              key={`${tok.start}-${i}`}
              type="button"
              onClick={() => setActiveIdx(i)}
              className={`px-1.5 py-0.5 rounded transition text-left ${
                i === activeIdx
                  ? 'bg-blue-600 text-white font-bold shadow-sm'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-900'
              }`}
            >
              {tok.text}
            </button>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #484 READING RULER
// =========================================================================
const ReadingRulerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, updateSettings} = useApp();
  const [inlinePos, setInlinePos] = useState(64);
  const height = settings.readingRulerHeight ?? 44;
  const opacity = settings.readingRulerOpacity ?? 0.16;
  const color = settings.readingRulerColor || 'amber';
  const fixedTop = settings.readingRulerTop;

  const colorRgba: Record<string, string> = {
    amber: `rgba(251, 191, 36, ${opacity})`,
    sky: `rgba(56, 189, 248, ${opacity})`,
    emerald: `rgba(52, 211, 153, ${opacity})`,
    rose: `rgba(251, 113, 133, ${opacity})`,
    slate: `rgba(148, 163, 184, ${opacity})`,
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Configure the app-wide Reading Ruler overlay (tracks pointer/touch or locks to a fixed vertical position) and preview it inline below."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="font-semibold">Enable App-Wide Ruler Overlay</span>
            <input type="checkbox" checked={settings.readingRulerEnabled} onChange={(e) => updateSettings({readingRulerEnabled: e.target.checked})} />
          </label>
          <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="font-semibold">Lock Vertical Position (vs Pointer)</span>
            <input
              type="checkbox"
              checked={fixedTop != null}
              onChange={(e) => updateSettings({readingRulerTop: e.target.checked ? 260 : null})}
            />
          </label>
          <label className="block">
            Tint Color
            <select value={color} onChange={(e) => updateSettings({readingRulerColor: e.target.value as AppSettings['readingRulerColor']})} className="mt-1 w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="amber">Warm Amber</option>
              <option value="sky">Calm Sky Blue</option>
              <option value="emerald">Soft Mint Green</option>
              <option value="rose">Gentle Rose</option>
              <option value="slate">Neutral Slate</option>
            </select>
          </label>
          <label>
            Ruler Height ({height}px)
            <input type="range" min={24} max={120} value={height} onChange={(e) => updateSettings({readingRulerHeight: Number(e.target.value)})} className="w-full" />
          </label>
          <label>
            Opacity ({Math.round(opacity * 100)}%)
            <input type="range" min={0.06} max={0.5} step={0.02} value={opacity} onChange={(e) => updateSettings({readingRulerOpacity: Number(e.target.value)})} className="w-full" />
          </label>
          {fixedTop != null && (
            <label>
              Locked Y Position ({fixedTop}px)
              <input type="range" min={80} max={720} value={fixedTop} onChange={(e) => updateSettings({readingRulerTop: Number(e.target.value)})} className="w-full" />
            </label>
          )}
        </div>

        <div
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setInlinePos(Math.max(10, Math.min(rect.height - height, e.clientY - rect.top - height / 2)));
          }}
          className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-6 text-base leading-loose overflow-hidden select-none"
        >
          <div
            aria-hidden="true"
            className="absolute left-0 right-0 pointer-events-none border-y-2 border-amber-500"
            style={{top: inlinePos, height, backgroundColor: colorRgba[color] || colorRgba.amber}}
          />
          <p>Move your pointer across this preview paragraph to align the horizontal guide bar across individual lines of dense prose.</p>
          <p className="mt-2">Enable the App-Wide Ruler Overlay above to keep this visual anchor active across calculators, study flashcards, and document readers.</p>
          <p className="mt-2">Keyboard-only or tablet readers can lock the ruler at a fixed vertical height while scrolling text underneath.</p>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #485 TEXT SPACING ADJUSTER
// =========================================================================
const TextSpacingAdjusterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, updateSettings, showToast} = useApp();
  const [letterEm, setLetterEm] = useState(0.03);
  const [wordEm, setWordEm] = useState(0.08);
  const [lineHeight, setLineHeight] = useState(1.7);
  const [paraRem, setParaRem] = useState(1.1);
  const [sample, setSample] = useState(
    'Adjust letter spacing, word spacing, line height, and paragraph gaps below.\n\nNotice how opening up tight line and word spacing dramatically improves scannability across multi-paragraph passages.'
  );

  const paras = sample.split(/\n{2,}/).filter((p) => p.trim());

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label>
            Letter Spacing ({letterEm.toFixed(2)}em)
            <input type="range" min={0} max={0.14} step={0.01} value={letterEm} onChange={(e) => setLetterEm(Number(e.target.value))} className="w-full" />
          </label>
          <label>
            Word Spacing ({wordEm.toFixed(2)}em)
            <input type="range" min={0} max={0.4} step={0.02} value={wordEm} onChange={(e) => setWordEm(Number(e.target.value))} className="w-full" />
          </label>
          <label>
            Line Height ({lineHeight.toFixed(2)})
            <input type="range" min={1.2} max={2.5} step={0.05} value={lineHeight} onChange={(e) => setLineHeight(Number(e.target.value))} className="w-full" />
          </label>
          <label>
            Paragraph Gap ({paraRem.toFixed(2)}rem)
            <input type="range" min={0.4} max={2.5} step={0.1} value={paraRem} onChange={(e) => setParaRem(Number(e.target.value))} className="w-full" />
          </label>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <button
            type="button"
            onClick={() => {
              const scale = Math.max(1, Math.min(2, Number((1 + letterEm * 6 + wordEm * 1.2).toFixed(2))));
              updateSettings({readingSpacingScale: scale});
              showToast(`Applied ${scale}x spacing scale across EVERYTHING`, 'success');
            }}
            className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold"
          >
            Apply Spacing Across EVERYTHING ({settings.readingSpacingScale?.toFixed(2) ?? '1.00'}x active)
          </button>
          <button
            type="button"
            onClick={() => {
              setLetterEm(0);
              setWordEm(0);
              setLineHeight(1.45);
              setParaRem(0.75);
              updateSettings({readingSpacingScale: 1});
              showToast('Reset text spacing to standard defaults', 'info');
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Spacing
          </button>
        </div>

        <textarea value={sample} onChange={(e) => setSample(e.target.value)} rows={3} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />

        <div
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-6 text-base"
          style={{letterSpacing: `${letterEm}em`, wordSpacing: `${wordEm}em`, lineHeight}}
        >
          {paras.map((p, idx) => (
            <p key={idx} style={{marginBottom: idx < paras.length - 1 ? `${paraRem}rem` : 0}}>
              {p}
            </p>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #486 SIMPLIFIED TEXT VIEWER
// =========================================================================
const SimplifiedTextViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState(
    'Overview of   Accessible   Formatting\nMany pasted   documents   contain uneven\t\ttabs, awkward\nmid-sentence line breaks, and compressed blocks.\n\n\nKey Principle\nClean layout separation highlights headings and unfolds crowded lines into evenly spaced paragraphs while keeping every original word unchanged.'
  );
  const [fontSize, setFontSize] = useState(18);

  const blocks = useMemo(() => simplifyTextLayout(raw), [raw]);
  const origWords = useMemo(() => (raw.trim() ? raw.trim().split(/\s+/).length : 0), [raw]);
  const viewWords = useMemo(
    () =>
      blocks
        .map((b) => b.text)
        .join(' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean).length,
    [blocks]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Cleans whitespace clutter, unfolds broken lines, and separates headings and paragraphs while preserving 100% of your original wording (no AI rewriting)."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <span className="font-semibold">Paste Cluttered Text</span>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5">
                Text Size {fontSize}px
                <input type="range" min={14} max={28} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} />
              </label>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono">
                Words preserved: {viewWords} / {origWords}
              </span>
            </div>
          </div>
          <textarea value={raw} onChange={(e) => setRaw(e.target.value)} rows={5} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-6 space-y-4 max-w-3xl" style={{fontSize: `${fontSize}px`, lineHeight: 1.75}}>
          {blocks.map((b, i) =>
            b.kind === 'heading' ? (
              <h4 key={i} className="font-bold text-blue-700 dark:text-blue-400 border-b border-slate-200 dark:border-slate-800 pb-1" style={{fontSize: `${Math.round(fontSize * 1.2)}px`}}>
                {b.text}
              </h4>
            ) : (
              <p key={i} className="text-slate-800 dark:text-slate-200">{b.text}</p>
            )
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #487 TEXT LEGIBILITY ANALYSER
// =========================================================================
const TextLegibilityAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState(
    'Clear prose uses concise sentences and focused paragraphs. When sentences grow excessively long without natural pauses, readers may lose track of the main subject.\n\nWARNING: EXCESSIVE ALL CAPS OR REPEATED PUNCTUATION!!! CAN MAKE SCREEN READERS AND VISUAL READERS WORK HARDER.'
  );
  const report = useMemo(() => analyzeTextLegibility(text), [text]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200">
          <strong>Heuristic Estimate Notice:</strong> These metrics (including the Flesch Reading Ease formula) are structural estimates only — they do not guarantee accessibility compliance or reading comprehension for every audience.
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          placeholder="Paste text to evaluate sentence length, density, caps, and heuristic readability..."
          className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
        />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ['Words', report.words],
            ['Sentences', report.sentences],
            ['Paragraphs', report.paragraphs],
            ['Avg Sentence Length', `${report.avgSentenceLength} words`],
            ['Avg Paragraph Words', report.avgParagraphWords],
            ['Avg Word Length', `${report.avgWordLength} chars`],
            ['ALL-CAPS Words', report.allCapsWordCount],
            ['Repeated Punctuation', report.repeatedPunctuationCount],
          ].map(([label, val]) => (
            <div key={String(label)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <div className="text-slate-500">{label}</div>
              <div className="text-lg font-bold font-mono mt-0.5">{val}</div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-slate-500">Flesch Reading Ease Estimate (0–100+ heuristic)</div>
            <div className="text-base font-bold mt-0.5">{report.fleschReadingEaseEstimate} — {report.readabilityNote}</div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #488 COLOUR CONTRAST CHECKER
// =========================================================================
const ColourContrastCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fg, setFg] = useState('#1e293b');
  const [bg, setBg] = useState('#f8fafc');
  const res = useMemo(() => calcWcagContrast(fg, bg), [fg, bg]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Calculates exact WCAG 2.1 relative luminance contrast ratios and evaluates Normal Text (AA 4.5:1, AAA 7:1) and Large Text (AA 3:1, AAA 4.5:1) thresholds."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <label className="block">
            Foreground Text Color
            <div className="mt-1 flex gap-2 items-center">
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(fg) ? fg : '#000000'} onChange={(e) => setFg(e.target.value)} />
              <input value={fg} onChange={(e) => setFg(e.target.value)} className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          </label>
          <label className="block">
            Background Surface Color
            <div className="mt-1 flex gap-2 items-center">
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(bg) ? bg : '#ffffff'} onChange={(e) => setBg(e.target.value)} />
              <input value={bg} onChange={(e) => setBg(e.target.value)} className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          </label>
          <button
            type="button"
            onClick={() => {
              setFg(bg);
              setBg(fg);
            }}
            className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
          >
            Swap Colors
          </button>
        </div>

        {res.ok ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-slate-500">Contrast Ratio</div>
                <div className="text-2xl font-bold font-mono mt-1">{res.ratio}:1</div>
              </div>
              {[
                ['Normal Text AA (≥4.5)', res.aaNormal],
                ['Normal Text AAA (≥7.0)', res.aaaNormal],
                ['Large Text AA (≥3.0)', res.aaLarge],
                ['Large Text AAA (≥4.5)', res.aaaLarge],
              ].map(([lbl, pass]) => (
                <div key={String(lbl)} className={`rounded-xl border p-4 ${pass ? 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30' : 'border-rose-300 bg-rose-50/70 dark:bg-rose-950/30'}`}>
                  <div className="text-slate-600 dark:text-slate-300">{lbl}</div>
                  <div className={`text-lg font-bold mt-1 ${pass ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
                    {pass ? 'PASS' : 'FAIL'}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border p-6 space-y-2" style={{color: fg, backgroundColor: bg}}>
              <div className="text-2xl font-bold">Large Heading Text (18pt+ / 14pt+ Bold)</div>
              <p className="text-sm">Normal body text sample at standard weight. Adequate contrast keeps letters distinct under glare and on low-brightness screens.</p>
            </div>
          </>
        ) : (
          <div className="p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-800">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #489 COLOUR BLINDNESS SIMULATOR
// =========================================================================
const ColourBlindnessSimulatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<CvdSimMode>('deuteranopia');
  const [palette, setPalette] = useState<string[]>(['#ef4444', '#22c55e', '#3b82f6', '#eab308', '#a855f7']);
  const [newHex, setNewHex] = useState('#14b8a6');
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const simCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    return () => {
      if (imgUrl) URL.revokeObjectURL(imgUrl);
    };
  }, [imgUrl]);

  useEffect(() => {
    if (!imgUrl) return;
    const img = new Image();
    img.onload = () => {
      const maxW = 480;
      const scale = Math.min(1, maxW / img.width);
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const origC = origCanvasRef.current;
      const simC = simCanvasRef.current;
      if (!origC || !simC) return;
      origC.width = simC.width = w;
      origC.height = simC.height = h;
      const oCtx = origC.getContext('2d');
      const sCtx = simC.getContext('2d');
      if (!oCtx || !sCtx) return;
      oCtx.drawImage(img, 0, 0, w, h);
      const frame = oCtx.getImageData(0, 0, w, h);
      const data = frame.data;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = simulateCvdRgb(data[i], data[i + 1], data[i + 2], mode);
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
      sCtx.putImageData(frame, 0, 0);
    };
    img.src = imgUrl;
  }, [imgUrl, mode]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200">
          <strong>Educational Approximation Notice:</strong> Matrix color simulations approximate Protan-type, Deutan-type, Tritan-type, and Grayscale perception to help evaluate color contrast. They are <strong>not</strong> medical vision tests or diagnostic tools.
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center">
          <label className="flex items-center gap-2 font-semibold">
            Simulation Type
            <select value={mode} onChange={(e) => setMode(e.target.value as CvdSimMode)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-normal">
              <option value="none">Original (Normal Trichromatic)</option>
              <option value="protanopia">Protan-type (Red-weak / Protanopia)</option>
              <option value="deuteranopia">Deutan-type (Green-weak / Deuteranopia)</option>
              <option value="tritanopia">Tritan-type (Blue-yellow / Tritanopia)</option>
              <option value="grayscale">Grayscale / Achromatopsia</option>
            </select>
          </label>
          <label className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5 cursor-pointer ml-auto">
            <Upload className="w-3.5 h-3.5" /> Test Local Image
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (imgUrl) URL.revokeObjectURL(imgUrl);
                setImgUrl(URL.createObjectURL(f));
              }}
              className="hidden"
            />
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h4 className="font-bold text-sm">Color Palette Swatch Comparison</h4>
            <div className="flex gap-2 items-center">
              <input type="color" value={newHex} onChange={(e) => setNewHex(e.target.value)} />
              <button
                type="button"
                onClick={() => setPalette((p) => (p.includes(newHex) ? p : [...p, newHex]))}
                className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
              >
                + Add Swatch
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {palette.map((hex, i) => {
              const sim = simulateCvdHex(hex, mode);
              return (
                <div key={`${hex}-${i}`} className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="h-10 flex items-center justify-center text-[10px] font-mono text-white font-bold" style={{backgroundColor: hex}}>
                    Orig {hex}
                  </div>
                  <div className="h-10 flex items-center justify-center text-[10px] font-mono text-white font-bold" style={{backgroundColor: sim}}>
                    Sim {sim}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPalette((p) => p.filter((_, j) => j !== i))}
                    className="w-full py-1 text-[10px] text-rose-500 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {imgUrl && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
              <div className="font-semibold">Original Image</div>
              <canvas ref={origCanvasRef} className="max-w-full rounded border border-slate-200 dark:border-slate-800" />
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
              <div className="font-semibold">Simulated ({mode})</div>
              <canvas ref={simCanvasRef} className="max-w-full rounded border border-slate-200 dark:border-slate-800" />
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #490 ALT TEXT WRITER
// =========================================================================
const AltTextWriterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('example-chart.png');
  const [decorative, setDecorative] = useState(false);
  const [altText, setAltText] = useState('');

  useEffect(() => () => { if (imgUrl) URL.revokeObjectURL(imgUrl); }, [imgUrl]);

  const effectiveAlt = decorative ? '' : altText.trim();
  const htmlSnippet = `<img src="${fileName}" alt="${effectiveAlt.replace(/"/g, '&quot;')}" />`;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-blue-950 dark:text-blue-200">
          <strong>Offline Manual Drafting Tool:</strong> No image-recognition vision AI is bundled offline — inspect the uploaded image yourself and write concise, context-appropriate alternative text using the checklist below.
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <label className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Preview Local Image
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (imgUrl) URL.revokeObjectURL(imgUrl);
                  setImgUrl(URL.createObjectURL(f));
                  setFileName(f.name);
                }}
                className="hidden"
              />
            </label>
            {imgUrl ? (
              <img src={imgUrl} alt={effectiveAlt || 'Uploaded preview for manual alt text drafting'} className="max-h-64 rounded-lg border border-slate-200 dark:border-slate-800 object-contain" />
            ) : (
              <div className="h-44 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-400">
                Upload an image to inspect alongside your alt-text draft.
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
              <span className="font-semibold">Purely Decorative Image (uses alt=&quot;&quot;)</span>
              <input type="checkbox" checked={decorative} onChange={(e) => setDecorative(e.target.checked)} />
            </label>

            {!decorative && (
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold">Draft Alt Text</span>
                  <span className={`font-mono ${altText.length > 140 ? 'text-amber-600 font-bold' : 'text-slate-500'}`}>
                    {altText.length} chars (aim ≤125 where practical)
                  </span>
                </div>
                <textarea
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  rows={4}
                  placeholder="Describe what the image communicates in its page context..."
                  className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
            )}

            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-[11px] break-all flex justify-between items-center gap-2">
              <span>{htmlSnippet}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(htmlSnippet);
                  showToast('Copied <img> HTML snippet', 'success');
                }}
                className="px-2.5 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shrink-0 flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>

            <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-300">
              <li>State the essential information or function, not just visual trivia.</li>
              <li>Avoid redundant prefixes like &quot;Image of&quot; or &quot;Picture of&quot;.</li>
              <li>Include important visible text (e.g. chart takeaways or button labels).</li>
            </ul>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #491 IMAGE ALT TEXT AUDITOR
// =========================================================================
const ImageAltAuditorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [html, setHtml] = useState(
    `<article>\n  <img src="/hero.jpg" alt="Bar chart showing quarterly energy savings rising 18%" />\n  <img src="/divider.svg" alt="" />\n  <img src="/avatar.png" />\n  <img src="/logo.png" alt="logo" />\n</article>`
  );

  const findings: ImageAltAuditFinding[] = useMemo(() => {
    if (typeof DOMParser !== 'undefined') {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const imgs = Array.from(doc.querySelectorAll('img')).map((el) => ({
        src: el.getAttribute('src') || '',
        hasAltAttr: el.hasAttribute('alt'),
        altValue: el.getAttribute('alt'),
      }));
      return evaluateImageAttributes(imgs);
    }
    return auditHtmlImagesPure(html);
  }, [html]);

  const counts = useMemo(() => ({
    total: findings.length,
    missing: findings.filter((f) => f.status === 'missing').length,
    emptyReview: findings.filter((f) => f.status === 'empty_review').length,
    unhelpful: findings.filter((f) => f.status === 'unhelpful').length,
    ok: findings.filter((f) => f.status === 'ok').length,
  }), [findings]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Inspects pasted HTML locally using DOMParser. Note: empty alt='' is valid for decorative images and is marked for manual context verification rather than automatically failing."
    >
      <div className="space-y-4 text-xs">
        <textarea value={html} onChange={(e) => setHtml(e.target.value)} rows={6} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Images: <strong>{counts.total}</strong></div>
          <div className="p-3 rounded-xl border border-rose-300 bg-rose-50/70 dark:bg-rose-950/30">Missing alt: <strong>{counts.missing}</strong></div>
          <div className="p-3 rounded-xl border border-amber-300 bg-amber-50/70 dark:bg-amber-950/30">Empty alt=&quot;&quot; (Review): <strong>{counts.emptyReview}</strong></div>
          <div className="p-3 rounded-xl border border-orange-300 bg-orange-50/70 dark:bg-orange-950/30">Unhelpful alt: <strong>{counts.unhelpful}</strong></div>
          <div className="p-3 rounded-xl border border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30">Descriptive: <strong>{counts.ok}</strong></div>
        </div>

        <div className="space-y-2">
          {findings.map((f) => (
            <div key={f.index} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap justify-between gap-2">
              <div>
                <div className="font-mono font-bold">#{f.index} · src=&quot;{f.src}&quot;</div>
                <div className="text-slate-600 dark:text-slate-300 mt-0.5">{f.message}</div>
              </div>
              <span className={`self-start px-2.5 py-0.5 rounded font-bold uppercase text-[10px] ${
                f.status === 'missing' ? 'bg-rose-100 text-rose-800'
                : f.status === 'unhelpful' ? 'bg-orange-100 text-orange-800'
                : f.status === 'empty_review' ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-100 text-emerald-800'
              }`}>
                {f.status.replace('_', ' ')}
              </span>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #492 KEYBOARD NAVIGATION TESTER
// =========================================================================
const KeyboardNavigationTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [trace, setTrace] = useState<string[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [escTested, setEscTested] = useState(false);
  const [tabCount, setTabCount] = useState(0);
  const [shiftTabCount, setShiftTabCount] = useState(0);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (drawerOpen) closeRef.current?.focus();
  }, [drawerOpen]);

  const logFocus = (label: string) => {
    setTrace((prev) => [`Focused: ${label}`, ...prev].slice(0, 14));
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Click inside the test bench and navigate exclusively with Tab, Shift+Tab, Enter/Space, and Escape to inspect focus reachability and modal Escape dismissal."
    >
      <div className="space-y-4 text-xs">
        <div
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              if (e.shiftKey) setShiftTabCount((c) => c + 1);
              else setTabCount((c) => c + 1);
            }
            if (e.key === 'Escape' && drawerOpen) {
              setDrawerOpen(false);
              setEscTested(true);
              setTrace((prev) => ['Escape closed dialog and restored focus', ...prev].slice(0, 14));
              window.setTimeout(() => triggerRef.current?.focus(), 0);
            }
          }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-bold text-sm flex items-center gap-1.5"><Keyboard className="w-4 h-4 text-blue-600" /> Interactive Keyboard Test Bench</h4>
            <button type="button" onClick={() => { setTrace([]); setTabCount(0); setShiftTabCount(0); setEscTested(false); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">
              Reset Log
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <button type="button" onFocus={() => logFocus('1. Primary Button')} className="h-10 px-4 rounded-lg bg-blue-600 text-white font-semibold">
              1. Primary Button
            </button>
            <a href="#kb-target" onClick={(e) => e.preventDefault()} onFocus={() => logFocus('2. Anchor Link')} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center font-medium underline text-blue-600">
              2. Keyboard Link
            </a>
            <input type="text" placeholder="3. Text Field" onFocus={() => logFocus('3. Text Field')} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select onFocus={() => logFocus('4. Select Menu')} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>4. Option A</option>
              <option>4. Option B</option>
            </select>
            <label className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-2 cursor-pointer">
              <input type="checkbox" onFocus={() => logFocus('5. Checkbox')} /> 5. Toggle Option
            </label>
            <button
              ref={triggerRef}
              type="button"
              onFocus={() => logFocus('6. Open Test Modal Button')}
              onClick={() => setDrawerOpen(true)}
              className="h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold"
            >
              6. Open Escape-Test Modal
            </button>
          </div>

          {drawerOpen && (
            <div role="dialog" aria-modal="true" aria-label="Keyboard Escape Test Dialog" className="p-4 rounded-xl border-2 border-amber-500 bg-amber-50 dark:bg-amber-950/40 space-y-2">
              <div className="font-bold">Modal Open — Press <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border">Escape</kbd> to test dismissal &amp; focus return.</div>
              <button
                ref={closeRef}
                type="button"
                onFocus={() => logFocus('Modal Close Button')}
                onClick={() => {
                  setDrawerOpen(false);
                  triggerRef.current?.focus();
                }}
                className="px-3 py-1.5 rounded bg-slate-900 text-white font-semibold"
              >
                Close Dialog
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950">Tab presses: <strong className="font-mono">{tabCount}</strong></div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950">Shift+Tab presses: <strong className="font-mono">{shiftTabCount}</strong></div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950">Escape dismissal: <strong>{escTested ? 'Verified ✓' : 'Not tested yet'}</strong></div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 max-h-40 overflow-y-auto space-y-1 font-mono text-[11px]">
            {trace.length === 0 ? (
              <div className="text-slate-400">Focus trace will appear here as you Tab through controls above...</div>
            ) : (
              trace.map((item, idx) => <div key={idx}>{item}</div>)
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #493 FOCUS INDICATOR TESTER
// =========================================================================
const FocusIndicatorTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, updateSettings} = useApp();
  const [ringColor, setRingColor] = useState('#f59e0b');
  const [surfaceBg, setSurfaceBg] = useState('#ffffff');
  const ringContrast = useMemo(() => calcWcagContrast(ringColor, surfaceBg), [ringColor, surfaceBg]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Compare focus indicator visibility with Tab navigation across buttons, links, and inputs, and toggle High-Visibility Focus Rings across EVERYTHING."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2.5 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={settings.focusIndicatorStyle === 'high-visibility'}
              onChange={(e) => updateSettings({focusIndicatorStyle: e.target.checked ? 'high-visibility' : 'default'})}
            />
            Enable High-Visibility Focus Rings Across EVERYTHING (3px solid #f59e0b)
          </label>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5">
              Ring <input type="color" value={ringColor} onChange={(e) => setRingColor(e.target.value)} />
            </label>
            <label className="flex items-center gap-1.5">
              Surface <input type="color" value={surfaceBg} onChange={(e) => setSurfaceBg(e.target.value)} />
            </label>
            {ringContrast.ok && (
              <span className={`px-2 py-1 rounded font-mono font-bold ${ringContrast.ratio >= 3 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                Non-text Contrast (≥3:1): {ringContrast.ratio}:1
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-emerald-300 dark:border-emerald-900 p-4 space-y-3" style={{backgroundColor: surfaceBg, color: '#0f172a'}}>
            <div className="font-bold text-sm">Visible Custom Focus Ring (Recommended — Press Tab)</div>
            <div className="flex flex-wrap gap-3 items-center">
              <button
                type="button"
                className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold focus:outline-none"
                onFocus={(e) => { e.currentTarget.style.outline = `3px solid ${ringColor}`; e.currentTarget.style.outlineOffset = '3px'; }}
                onBlur={(e) => { e.currentTarget.style.outline = ''; }}
              >
                Sample Button
              </button>
              <a
                href="#focus-ok"
                onClick={(e) => e.preventDefault()}
                className="px-2 py-1 rounded underline text-blue-700 font-semibold focus:outline-none"
                onFocus={(e) => { e.currentTarget.style.outline = `3px solid ${ringColor}`; e.currentTarget.style.outlineOffset = '3px'; }}
                onBlur={(e) => { e.currentTarget.style.outline = ''; }}
              >
                Sample Link
              </a>
              <input
                type="text"
                defaultValue="Sample Input"
                className="h-9 px-3 rounded border border-slate-400 bg-white focus:outline-none"
                onFocus={(e) => { e.currentTarget.style.outline = `3px solid ${ringColor}`; e.currentTarget.style.outlineOffset = '2px'; }}
                onBlur={(e) => { e.currentTarget.style.outline = ''; }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-rose-300 dark:border-rose-900 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="font-bold text-sm text-rose-700 dark:text-rose-400">Suppressed Focus Demo (Anti-Pattern: outline-none)</div>
            <p className="text-slate-500">Tabbing into the control below shows why removing outlines breaks keyboard orientation.</p>
            <button type="button" className="px-4 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 outline-none focus:outline-none focus:ring-0">
              Invisible Focus Button (Avoid!)
            </button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #494 SCREEN READER CONTENT CHECKER
// =========================================================================
const ScreenReaderCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [html, setHtml] = useState(
    `<main>\n  <h1>Accessibility Report</h1>\n  <h3>Skipped Subheading (h1 -> h3)</h3>\n  <form>\n    <label for="email">Email Address</label>\n    <input id="email" type="email" />\n    <input type="text" placeholder="Unlabeled input" />\n    <button></button>\n    <button aria-label="Submit report">Send</button>\n  </form>\n</main>`
  );

  const summary = useMemo(() => {
    if (typeof DOMParser === 'undefined') {
      return auditScreenReaderStructure({headings: [], landmarksCount: 0, controls: [], buttonsAndLinks: []});
    }
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const headings = Array.from(doc.querySelectorAll('h1,h2,h3,h4,h5,h6')).map((h) => ({
      level: Number(h.tagName.slice(1)),
      text: (h.textContent || '').trim(),
    }));
    const landmarksCount = doc.querySelectorAll('main,nav,header,footer,aside,[role="main"],[role="navigation"],[role="banner"],[role="contentinfo"]').length;
    const controls = Array.from(doc.querySelectorAll('input,select,textarea')).map((el) => {
      const id = el.getAttribute('id');
      const byFor = id ? doc.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent?.trim() : '';
      const wrapped = el.closest('label')?.textContent?.trim() || '';
      const aria = el.getAttribute('aria-label')?.trim() || '';
      const ariaBy = el.getAttribute('aria-labelledby')?.trim() || '';
      return {tag: el.tagName.toLowerCase(), accessibleName: byFor || wrapped || aria || ariaBy};
    });
    const buttonsAndLinks = Array.from(doc.querySelectorAll('button,a[href]')).map((el) => ({
      tag: el.tagName.toLowerCase(),
      accessibleName:
        (el.getAttribute('aria-label') || '').trim() ||
        (el.textContent || '').trim() ||
        (el.querySelector('img[alt]')?.getAttribute('alt') || '').trim(),
    }));
    return auditScreenReaderStructure({headings, landmarksCount, controls, buttonsAndLinks});
  }, [html]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200">
          <strong>Testing Scope Notice:</strong> Automated DOM inspection catches structural omissions (missing labels, heading jumps, empty buttons) — it does <strong>not</strong> replace manual testing with real screen readers (NVDA, VoiceOver, TalkBack, JAWS).
        </div>

        <textarea value={html} onChange={(e) => setHtml(e.target.value)} rows={8} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold text-sm">Heading Outline &amp; Landmarks ({summary.landmarksCount} landmark{summary.landmarksCount === 1 ? '' : 's'})</div>
            {summary.headings.map((h, i) => (
              <div key={i} className="font-mono" style={{paddingLeft: `${(h.level - 1) * 14}px`}}>
                &lt;h{h.level}&gt; {h.text || '(empty)'}
              </div>
            ))}
            {summary.headingOrderIssues.map((msg, i) => (
              <div key={i} className="p-2 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">{msg}</div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold text-sm">Controls &amp; Interactive Name Findings</div>
            {summary.unlabeledControls.length === 0 && summary.emptyButtonsOrLinks.length === 0 && summary.landmarksCount > 0 ? (
              <div className="text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> No missing labels, empty interactive elements, or missing landmarks found.
              </div>
            ) : (
              <>
                {summary.landmarksCount === 0 && <div className="p-2 rounded bg-amber-50 text-amber-800">No HTML5/ARIA landmarks (&lt;main&gt;, &lt;nav&gt;, etc.) detected.</div>}
                {summary.unlabeledControls.map((u, i) => <div key={i} className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200">{u}</div>)}
                {summary.emptyButtonsOrLinks.map((b, i) => <div key={i} className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200">{b}</div>)}
              </>
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #495 SPEECH INPUT NOTEPAD
// =========================================================================
interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (ev: {resultIndex: number; results: ArrayLike<{isFinal: boolean; 0: {transcript: string}}>}) => void;
  onerror: (ev: {error?: string}) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecLike;
    webkitSpeechRecognition?: new () => SpeechRecLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const SpeechInputNotepadTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const Ctor = useMemo(() => getSpeechRecognitionCtor(), []);
  const [lang, setLang] = useState('en-US');
  const [noteTitle, setNoteTitle] = useState('Voice Dictation Note');
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [listening, setListening] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const recRef = useRef<SpeechRecLike | null>(null);

  useEffect(() => () => { recRef.current?.stop(); }, []);

  const start = () => {
    if (!Ctor) {
      setStatusMsg('SpeechRecognition is not supported in this browser.');
      return;
    }
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (ev) => {
      let finals = '';
      let inter = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) finals += res[0].transcript;
        else inter += res[0].transcript;
      }
      if (finals) setTranscript((p) => (p ? `${p.trimEnd()} ${finals.trim()}` : finals.trim()));
      setInterim(inter);
    };
    rec.onerror = (e) => {
      setStatusMsg(`Speech error: ${e.error || 'microphone permission or speech service unavailable'}`);
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
      setInterim('');
    };
    recRef.current = rec;
    rec.start();
    setListening(true);
    setStatusMsg('Listening via microphone...');
  };

  const stop = () => {
    recRef.current?.stop();
    setListening(false);
    setStatusMsg('Stopped.');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200">
          <strong>Privacy &amp; Compatibility Disclosure:</strong> Browser <code>SpeechRecognition</code> support varies by browser and commonly sends microphone audio to your browser vendor&apos;s online speech-recognition service. Notes you save remain strictly local on your device.
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <select value={lang} onChange={(e) => setLang(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="en-US">English (US)</option>
            <option value="en-GB">English (UK)</option>
            <option value="es-ES">Spanish</option>
            <option value="fr-FR">French</option>
            <option value="de-DE">German</option>
            <option value="hi-IN">Hindi</option>
            <option value="ja-JP">Japanese</option>
          </select>
          <button
            type="button"
            disabled={!Ctor || listening}
            onClick={start}
            className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Mic className="w-3.5 h-3.5" /> Start Dictation
          </button>
          <button
            type="button"
            disabled={!listening}
            onClick={stop}
            className="h-9 px-3 rounded-lg bg-rose-600 text-white font-semibold flex items-center gap-1.5 disabled:opacity-40"
          >
            <MicOff className="w-3.5 h-3.5" /> Stop
          </button>
          <span className="ml-auto text-slate-500">
            {Ctor ? (statusMsg || 'Ready') : 'SpeechRecognition unsupported in this browser — type or paste directly below.'}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <input value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder="Note title" className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            rows={8}
            placeholder="Dictated text appears here and remains fully editable..."
            className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed"
          />
          {interim && <div className="p-2 rounded bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-200 italic">Hearing: {interim}</div>}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(transcript);
                showToast('Copied transcript', 'success');
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!transcript.trim()) return;
                await dbPut('notes', {
                  id: secureRandomId('voice'),
                  title: noteTitle.trim() || 'Voice Note',
                  content: transcript,
                  tags: ['dictation'],
                  updatedAt: Date.now(),
                });
                showToast('Saved to Local Notes store', 'success');
              }}
              className="h-9 px-4 rounded-lg bg-emerald-600 text-white font-semibold flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5" /> Save to Local Notes
            </button>
            <button type="button" onClick={() => downloadText(`${noteTitle || 'voice-note'}.txt`, transcript)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1">
              <Download className="w-3.5 h-3.5" /> Export .txt
            </button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #496 LIVE CAPTION PAD
// =========================================================================
const LiveCaptionPadTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const Ctor = useMemo(() => getSpeechRecognitionCtor(), []);
  const [captionFont, setCaptionFont] = useState(26);
  const [highContrastStage, setHighContrastStage] = useState(true);
  const [lines, setLines] = useState<Array<{time: string; text: string}>>([]);
  const [interim, setInterim] = useState('');
  const [state, setState] = useState<'stopped' | 'active' | 'paused'>('stopped');
  const [notice, setNotice] = useState('');
  const recRef = useRef<SpeechRecLike | null>(null);

  useEffect(() => () => { recRef.current?.stop(); }, []);

  const startLive = () => {
    if (!Ctor) {
      setNotice('Web SpeechRecognition is not available in this browser.');
      return;
    }
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (ev) => {
      let inter = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) {
          const txt = res[0].transcript.trim();
          if (txt) {
            const time = new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'});
            setLines((p) => [...p, {time, text: txt}]);
          }
        } else {
          inter += res[0].transcript;
        }
      }
      setInterim(inter);
    };
    rec.onerror = (e) => {
      setNotice(`Microphone/speech error: ${e.error || 'unavailable'}`);
      setState('stopped');
    };
    rec.onend = () => {
      setInterim('');
      setState((prev) => (prev === 'paused' ? 'paused' : 'stopped'));
    };
    recRef.current = rec;
    rec.start();
    setState('active');
    setNotice('');
  };

  const pauseLive = () => {
    recRef.current?.stop();
    setState('paused');
  };

  const stopLive = () => {
    recRef.current?.stop();
    setState('stopped');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200">
          <strong>Read Before Starting:</strong> Live Caption Pad uses browser <code>SpeechRecognition</code>, which requires microphone permission and typically processes audio through your browser vendor&apos;s online speech engine. Do not use for confidential audio if offline processing is required.
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <button type="button" disabled={!Ctor || state === 'active'} onClick={startLive} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5 disabled:opacity-40">
            <Mic className="w-3.5 h-3.5" /> {state === 'paused' ? 'Resume Captions' : 'Start Captions'}
          </button>
          <button type="button" disabled={state !== 'active'} onClick={pauseLive} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">
            Pause
          </button>
          <button type="button" disabled={state === 'stopped'} onClick={stopLive} className="h-9 px-3 rounded-lg bg-rose-600 text-white font-semibold disabled:opacity-40">
            Stop
          </button>
          <label className="flex items-center gap-1.5 ml-2">
            Size ({captionFont}px)
            <input type="range" min={16} max={44} value={captionFont} onChange={(e) => setCaptionFont(Number(e.target.value))} />
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={highContrastStage} onChange={(e) => setHighContrastStage(e.target.checked)} /> High-Contrast Stage
          </label>
          <button type="button" onClick={() => { setLines([]); setInterim(''); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 ml-auto">
            Clear
          </button>
          <button
            type="button"
            disabled={lines.length === 0}
            onClick={() => downloadText('live-captions.txt', lines.map((l) => `[${l.time}] ${l.text}`).join('\n'))}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40 flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Export .txt
          </button>
        </div>

        {notice && <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800">{notice}</div>}

        <div
          aria-live="polite"
          className={`rounded-2xl border p-6 min-h-[240px] max-h-[420px] overflow-y-auto space-y-3 ${
            highContrastStage ? 'bg-black text-yellow-200 border-slate-700' : 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-800'
          }`}
          style={{fontSize: `${captionFont}px`, lineHeight: 1.5}}
        >
          {lines.length === 0 && !interim ? (
            <div className="opacity-60 text-base">
              {Ctor ? 'Press Start Captions to display live microphone speech.' : 'SpeechRecognition is not supported in this browser.'}
            </div>
          ) : (
            <>
              {lines.map((l, idx) => (
                <div key={idx}>
                  <span className="text-[0.5em] opacity-60 font-mono mr-2">[{l.time}]</span>
                  <span>{l.text}</span>
                </div>
              ))}
              {interim && <div className="opacity-80 italic">{interim}</div>}
            </>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #497 TEXT-TO-SPEECH PRONUNCIATION PRACTICE
// =========================================================================
interface DifficultWordEntry {
  id: string;
  word: string;
  lang: string;
}

const TtsPronunciationPracticeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const {supported, voices} = useSpeechVoices();
  const [phrase, setPhrase] = useState('accommodate');
  const [voiceURI, setVoiceURI] = useState('');
  const [rate, setRate] = useState(0.8);
  const [savedWords, setSavedWords] = useState<DifficultWordEntry[]>([]);
  const repeatCancelRef = useRef(false);

  useEffect(() => {
    dbGetById<{id: string; items: DifficultWordEntry[]}>('toolState', 'b5-497-difficult-words').then((rec) => {
      if (rec?.items) setSavedWords(rec.items);
    });
    return () => {
      repeatCancelRef.current = true;
      if (supported) window.speechSynthesis.cancel();
    };
  }, [supported]);

  const persistWords = async (items: DifficultWordEntry[]) => {
    setSavedWords(items);
    await dbPut('toolState', {id: 'b5-497-difficult-words', items});
  };

  const speakPhrase = (times = 1) => {
    if (!supported || !phrase.trim()) return;
    repeatCancelRef.current = false;
    window.speechSynthesis.cancel();

    let count = 0;
    const next = () => {
      if (repeatCancelRef.current || count >= times) return;
      count += 1;
      const u = new SpeechSynthesisUtterance(phrase.trim());
      u.rate = rate;
      const picked = voices.find((v) => v.voiceURI === voiceURI);
      if (picked) u.voice = picked;
      u.onend = () => {
        if (!repeatCancelRef.current && count < times) {
          window.setTimeout(next, 600);
        }
      };
      window.speechSynthesis.speak(u);
    };
    next();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 block font-semibold">
              Word or Phrase to Practise
              <input value={phrase} onChange={(e) => setPhrase(e.target.value)} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base font-normal" />
            </label>
            <label className="block font-semibold">
              Voice / Language
              <select value={voiceURI} onChange={(e) => setVoiceURI(e.target.value)} disabled={!supported} className="mt-1 w-full h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-normal">
                <option value="">System Default</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            Playback Speed ({rate.toFixed(2)}x)
            <input type="range" min={0.45} max={1.4} step={0.05} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full" />
          </label>

          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!supported} onClick={() => speakPhrase(1)} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5 disabled:opacity-40">
              <Volume2 className="w-3.5 h-3.5" /> Speak Once
            </button>
            <button type="button" disabled={!supported} onClick={() => speakPhrase(3)} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold disabled:opacity-40">
              Repeat 3x
            </button>
            <button type="button" disabled={!supported} onClick={() => { repeatCancelRef.current = true; window.speechSynthesis.cancel(); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">
              Stop
            </button>
            <button
              type="button"
              onClick={async () => {
                const clean = phrase.trim();
                if (!clean) return;
                const picked = voices.find((v) => v.voiceURI === voiceURI);
                await persistWords([{id: secureRandomId('word'), word: clean, lang: picked?.lang || 'default'}, ...savedWords]);
                showToast('Saved to difficult words list', 'success');
              }}
              className="h-9 px-3 rounded-lg bg-emerald-600 text-white font-semibold ml-auto"
            >
              + Save Difficult Word
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold text-sm">Saved Difficult Words ({savedWords.length})</div>
          {savedWords.length === 0 ? (
            <div className="text-slate-400">No difficult words saved yet.</div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {savedWords.map((w) => (
                <div key={w.id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                  <button type="button" onClick={() => { setPhrase(w.word); }} className="font-semibold hover:underline">
                    {w.word}
                  </button>
                  <button type="button" onClick={() => persistWords(savedWords.filter((x) => x.id !== w.id))} aria-label={`Remove ${w.word}`} className="text-rose-500">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #498 READING SPEED TEST
// =========================================================================
const WPM_PASSAGES = [
  {
    id: 'optics',
    title: 'Everyday Visual Ergonomics',
    text: 'Comfortable reading depends on both page layout and viewing conditions. When line lengths stay moderate and text contrast stays clear against the background, your eyes move smoothly from the end of one line to the start of the next. Taking brief visual breaks every twenty minutes also helps reduce fatigue during extended study sessions.',
    question: 'What does moderate line length and clear contrast help your eyes do?',
    options: [
      'Move smoothly from line to line',
      'Read without needing light',
      'Memorize pages instantly',
    ],
    answerIndex: 0,
  },
  {
    id: 'memory',
    title: 'Active Recall & Spacing',
    text: 'Spaced practice strengthens long-term retention far better than cramming all material into one late session. Each time you pause and retrieve an answer from memory before checking notes, neural pathways supporting that concept become easier to access days later.',
    question: 'According to the passage, what strengthens long-term retention better than cramming?',
    options: ['Listening at triple speed', 'Spaced practice and retrieval', 'Highlighting every sentence'],
    answerIndex: 1,
  },
];

const ReadingSpeedTestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [presetId, setPresetId] = useState(WPM_PASSAGES[0].id);
  const [customMode, setCustomMode] = useState(false);
  const [customText, setCustomText] = useState('');
  const [running, setRunning] = useState(false);
  const [startMs, setStartMs] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [history, setHistory] = useState<Array<{id: string; label: string; wpm: number; seconds: number}>>([]);

  useEffect(() => {
    dbGetAll<{id: string; kind?: string; label: string; wpm: number; seconds: number}>('study').then((all) => {
      setHistory(all.filter((x) => x.kind === 'b5_wpm'));
    });
  }, []);

  const preset = WPM_PASSAGES.find((p) => p.id === presetId) || WPM_PASSAGES[0];
  const activeText = customMode ? customText : preset.text;
  const wordCount = useMemo(() => (activeText.trim() ? activeText.trim().split(/\s+/).length : 0), [activeText]);
  const wpm = elapsedMs ? calcReadingWpm(wordCount, elapsedMs) : 0;

  const startTest = () => {
    if (wordCount < 5) return;
    setElapsedMs(null);
    setSelectedOpt(null);
    setStartMs(performance.now());
    setRunning(true);
  };

  const finishTest = async () => {
    if (!running || startMs === null) return;
    const delta = Math.max(500, performance.now() - startMs);
    setElapsedMs(delta);
    setRunning(false);
    const calcWpm = calcReadingWpm(wordCount, delta);
    const rec = {
      id: secureRandomId('wpm'),
      kind: 'b5_wpm',
      label: customMode ? 'Custom Passage' : preset.title,
      wpm: calcWpm,
      seconds: Number((delta / 1000).toFixed(1)),
    };
    await dbPut('study', rec);
    setHistory((p) => [rec, ...p].slice(0, 10));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-blue-950 dark:text-blue-200">
          <strong>Measurement Note:</strong> Words-per-minute (WPM) is calculated from monotonic elapsed time and word count presented. Results naturally vary with passage difficulty and reader engagement.
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <select
            value={customMode ? 'custom' : presetId}
            onChange={(e) => {
              setRunning(false);
              setElapsedMs(null);
              if (e.target.value === 'custom') setCustomMode(true);
              else {
                setCustomMode(false);
                setPresetId(e.target.value);
              }
            }}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {WPM_PASSAGES.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            <option value="custom">Custom Passage</option>
          </select>
          <span className="font-mono text-slate-500">{wordCount} words</span>
          {!running ? (
            <button type="button" disabled={wordCount < 5} onClick={startTest} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold ml-auto disabled:opacity-40">
              Start Reading Timer
            </button>
          ) : (
            <button type="button" onClick={finishTest} className="h-9 px-4 rounded-lg bg-emerald-600 text-white font-semibold ml-auto">
              I Finished Reading
            </button>
          )}
        </div>

        {customMode && !running && (
          <textarea
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            rows={4}
            placeholder="Paste at least 5 words to measure reading speed..."
            className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        )}

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-6 text-base leading-relaxed">
          {activeText || <span className="text-slate-400">Enter a custom passage above or choose a preset passage.</span>}
        </div>

        {elapsedMs !== null && (
          <div className="rounded-xl border border-emerald-300 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-3">
            <div className="text-base font-bold font-mono">
              Result: {wpm} WPM ({wordCount} words in {(elapsedMs / 1000).toFixed(1)}s)
            </div>
            {!customMode && (
              <div className="space-y-2 pt-2 border-t border-emerald-200 dark:border-emerald-900">
                <div className="font-semibold">Quick Comprehension Check: {preset.question}</div>
                <div className="flex flex-wrap gap-2">
                  {preset.options.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedOpt(idx)}
                      className={`px-3 py-1.5 rounded-lg border ${
                        selectedOpt === idx
                          ? idx === preset.answerIndex
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-rose-600 text-white border-rose-600'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {history.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="font-bold">Recent Reading Pace Log</div>
            {history.map((h) => (
              <div key={h.id} className="flex justify-between font-mono text-[11px] text-slate-600 dark:text-slate-300">
                <span>{h.label}</span>
                <span>{h.wpm} WPM ({h.seconds}s)</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #499 COMPREHENSION PRACTICE
// =========================================================================
interface CompQuestion {
  id: string;
  type: 'mcq' | 'short';
  prompt: string;
  options: string[];
  correctIndex: number;
  expectedAnswer: string;
}

interface CompSetRecord {
  id: string;
  kind: 'b5_comprehension_set';
  title: string;
  passage: string;
  questions: CompQuestion[];
}

const DEFAULT_COMP_SET: CompSetRecord = {
  id: 'comp-default-sample',
  kind: 'b5_comprehension_set',
  title: 'Sample: Urban Tree Canopies',
  passage:
    'City street trees lower summer pavement temperatures through direct shade and evapotranspiration. Beyond cooling sidewalks, diverse tree species slow stormwater runoff during heavy downpours and provide continuous habitat corridors for local birds.',
  questions: [
    {
      id: 'q1',
      type: 'mcq',
      prompt: 'Which two mechanisms help street trees cool summer pavements?',
      options: ['Reflection and wind', 'Direct shade and evapotranspiration', 'Asphalt sealing and drainage'],
      correctIndex: 1,
      expectedAnswer: '',
    },
    {
      id: 'q2',
      type: 'short',
      prompt: 'Name one benefit mentioned besides cooling sidewalks.',
      options: [],
      correctIndex: 0,
      expectedAnswer: 'stormwater runoff, habitat',
    },
  ],
};

const ComprehensionPracticeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [sets, setSets] = useState<CompSetRecord[]>([DEFAULT_COMP_SET]);
  const [activeId, setActiveId] = useState(DEFAULT_COMP_SET.id);
  const [mode, setMode] = useState<'practice' | 'author'>('practice');
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [submitted, setSubmitted] = useState(false);

  // Author form fields
  const [newTitle, setNewTitle] = useState('');
  const [newPassage, setNewPassage] = useState('');
  const [qType, setQType] = useState<'mcq' | 'short'>('mcq');
  const [qPrompt, setQPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [correctIdx, setCorrectIdx] = useState(0);
  const [expectedKey, setExpectedKey] = useState('');

  useEffect(() => {
    dbGetAll<CompSetRecord>('study').then((all) => {
      const saved = all.filter((x) => x.kind === 'b5_comprehension_set');
      if (saved.length > 0) setSets([DEFAULT_COMP_SET, ...saved.filter((s) => s.id !== DEFAULT_COMP_SET.id)]);
    });
  }, []);

  const active = sets.find((s) => s.id === activeId) || sets[0];

  const isQuestionCorrect = (q: CompQuestion): boolean => {
    const val = answers[q.id];
    if (q.type === 'mcq') return Number(val) === q.correctIndex;
    const given = String(val || '').trim().toLowerCase();
    if (!given) return false;
    const keywords = q.expectedAnswer
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    return keywords.some((kw) => given.includes(kw));
  };

  const score = active.questions.filter(isQuestionCorrect).length;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Practise reading passages with MCQ or short-answer questions graded strictly against your supplied answer keys (never invents factual answers)."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <select value={active.id} onChange={(e) => { setActiveId(e.target.value); setAnswers({}); setSubmitted(false); }} className="flex-1 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {sets.map((s) => <option key={s.id} value={s.id}>{s.title} ({s.questions.length} Qs)</option>)}
          </select>
          <button type="button" onClick={() => setMode('practice')} className={`h-9 px-3 rounded-lg font-semibold ${mode === 'practice' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>
            Practice Mode
          </button>
          <button type="button" onClick={() => setMode('author')} className={`h-9 px-3 rounded-lg font-semibold ${mode === 'author' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>
            Create / Edit Questions
          </button>
        </div>

        {mode === 'practice' ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 text-sm leading-relaxed">
              <div className="font-bold text-base mb-2">{active.title}</div>
              <p>{active.passage}</p>
            </div>

            {active.questions.map((q, idx) => (
              <div key={q.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="font-bold text-sm">Q{idx + 1}. {q.prompt}</div>
                {q.type === 'mcq' ? (
                  <div className="space-y-1.5">
                    {q.options.map((opt, oi) => (
                      <label key={oi} className="flex items-center gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          checked={Number(answers[q.id]) === oi}
                          onChange={() => setAnswers((p) => ({...p, [q.id]: oi}))}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <input
                    value={String(answers[q.id] || '')}
                    onChange={(e) => setAnswers((p) => ({...p, [q.id]: e.target.value}))}
                    placeholder="Type your answer..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                )}
                {submitted && (
                  <div className={`text-[11px] font-semibold ${isQuestionCorrect(q) ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {isQuestionCorrect(q)
                      ? 'Correct against supplied answer key ✓'
                      : `Expected key: ${q.type === 'mcq' ? q.options[q.correctIndex] : q.expectedAnswer}`}
                  </div>
                )}
              </div>
            ))}

            <div className="flex flex-wrap gap-2 items-center">
              <button type="button" onClick={() => setSubmitted(true)} className="h-9 px-4 rounded-lg bg-emerald-600 text-white font-semibold">
                Check Answers
              </button>
              <button type="button" onClick={() => { setAnswers({}); setSubmitted(false); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">
                Reset Attempt
              </button>
              {submitted && (
                <span className="font-bold text-sm ml-2">
                  Score: {score} / {active.questions.length} ({active.questions.length > 0 ? Math.round((score / active.questions.length) * 100) : 0}%)
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="font-bold text-sm">New Passage Set</div>
              <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Passage Title" className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <textarea value={newPassage} onChange={(e) => setNewPassage(e.target.value)} rows={4} placeholder="Paste reading passage..." className="w-full p-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button
                type="button"
                onClick={async () => {
                  if (!newTitle.trim() || !newPassage.trim()) return;
                  const created: CompSetRecord = {
                    id: secureRandomId('comp'),
                    kind: 'b5_comprehension_set',
                    title: newTitle.trim(),
                    passage: newPassage.trim(),
                    questions: [],
                  };
                  await dbPut('study', created);
                  setSets((p) => [...p, created]);
                  setActiveId(created.id);
                  setNewTitle('');
                  setNewPassage('');
                  showToast('Passage created — add questions below', 'success');
                }}
                className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold"
              >
                + Save New Passage
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="font-bold text-sm">Add Question to &quot;{active.title}&quot;</div>
              <select value={qType} onChange={(e) => setQType(e.target.value as 'mcq' | 'short')} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="mcq">Multiple Choice (MCQ)</option>
                <option value="short">Short Answer (Keyword Answer Key)</option>
              </select>
              <input value={qPrompt} onChange={(e) => setQPrompt(e.target.value)} placeholder="Question text..." className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              {qType === 'mcq' ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input value={optA} onChange={(e) => setOptA(e.target.value)} placeholder="Option 1" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input value={optB} onChange={(e) => setOptB(e.target.value)} placeholder="Option 2" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input value={optC} onChange={(e) => setOptC(e.target.value)} placeholder="Option 3" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  </div>
                  <select value={correctIdx} onChange={(e) => setCorrectIdx(Number(e.target.value))} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value={0}>Correct Answer: Option 1</option>
                    <option value={1}>Correct Answer: Option 2</option>
                    <option value={2}>Correct Answer: Option 3</option>
                  </select>
                </div>
              ) : (
                <input value={expectedKey} onChange={(e) => setExpectedKey(e.target.value)} placeholder="Expected answer keyword(s), comma-separated" className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              )}
              <button
                type="button"
                onClick={async () => {
                  if (!qPrompt.trim()) return;
                  const opts = [optA.trim(), optB.trim(), optC.trim()].filter(Boolean);
                  if (qType === 'mcq' && opts.length < 2) {
                    showToast('Provide at least 2 MCQ options', 'error');
                    return;
                  }
                  if (qType === 'short' && !expectedKey.trim()) {
                    showToast('Supply an expected answer key for grading', 'error');
                    return;
                  }
                  const q: CompQuestion = {
                    id: secureRandomId('cq'),
                    type: qType,
                    prompt: qPrompt.trim(),
                    options: opts,
                    correctIndex: Math.min(correctIdx, Math.max(0, opts.length - 1)),
                    expectedAnswer: expectedKey.trim(),
                  };
                  const upd: CompSetRecord = {...active, questions: [...active.questions, q]};
                  await dbPut('study', upd);
                  setSets((p) => p.map((s) => (s.id === upd.id ? upd : s)));
                  setQPrompt(''); setOptA(''); setOptB(''); setOptC(''); setExpectedKey('');
                  showToast('Question added', 'success');
                }}
                className="h-9 px-4 rounded-lg bg-emerald-600 text-white font-semibold"
              >
                + Add Question
              </button>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #500 PERSONAL ACCESSIBILITY PROFILE
// =========================================================================
interface SavedA11yProfile {
  id: string;
  kind: 'b5_a11y_profile';
  name: string;
  savedAt: number;
  prefs: Partial<AppSettings>;
}

const PersonalAccessibilityProfileTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, updateSettings, resetPreferences, showToast} = useApp();
  const {voices} = useSpeechVoices();
  const [profiles, setProfiles] = useState<SavedA11yProfile[]>([]);
  const [profileName, setProfileName] = useState('Evening Low-Strain Profile');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  useEffect(() => {
    dbGetAll<SavedA11yProfile>('toolState').then((all) => {
      setProfiles(all.filter((x) => x.kind === 'b5_a11y_profile'));
    });
  }, []);

  const currentPrefsSnapshot = (): Partial<AppSettings> => ({
    fontScale: settings.fontScale,
    contrastPreset: settings.contrastPreset,
    highContrastMode: settings.highContrastMode,
    customTextColor: settings.customTextColor,
    customBgColor: settings.customBgColor,
    dyslexiaMode: settings.dyslexiaMode,
    readingSpacingScale: settings.readingSpacingScale,
    reducedMotion: settings.reducedMotion,
    focusIndicatorStyle: settings.focusIndicatorStyle,
    preferredReadingLayout: settings.preferredReadingLayout,
    largeButtonsMode: settings.largeButtonsMode,
    oneHandedMode: settings.oneHandedMode,
    readingRulerEnabled: settings.readingRulerEnabled,
    cvdMode: settings.cvdMode,
    ttsRate: settings.ttsRate,
    ttsPitch: settings.ttsPitch,
    ttsVoiceURI: settings.ttsVoiceURI,
  });

  const exportProfileJson = () => {
    downloadText(
      'everything-accessibility-profile.json',
      JSON.stringify({app: 'EVERYTHING', schemaVersion: 1, exportedAt: Date.now(), prefs: currentPrefsSnapshot()}, null, 2),
      'application/json'
    );
  };

  const importProfileJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text()) as {prefs?: Partial<AppSettings>};
      if (!parsed || typeof parsed !== 'object' || !parsed.prefs) {
        throw new Error('Invalid accessibility profile JSON structure.');
      }
      const p = parsed.prefs;
      updateSettings({
        fontScale: typeof p.fontScale === 'number' ? Math.max(0.8, Math.min(1.6, p.fontScale)) : DEFAULT_SETTINGS.fontScale,
        contrastPreset: p.contrastPreset || 'default',
        highContrastMode: Boolean(p.highContrastMode),
        dyslexiaMode: Boolean(p.dyslexiaMode),
        reducedMotion: Boolean(p.reducedMotion),
        focusIndicatorStyle: p.focusIndicatorStyle === 'high-visibility' ? 'high-visibility' : 'default',
        readingSpacingScale: typeof p.readingSpacingScale === 'number' ? Math.max(1, Math.min(2, p.readingSpacingScale)) : 1,
        preferredReadingLayout: p.preferredReadingLayout || 'standard',
        largeButtonsMode: Boolean(p.largeButtonsMode),
        oneHandedMode: Boolean(p.oneHandedMode),
        readingRulerEnabled: Boolean(p.readingRulerEnabled),
        cvdMode: p.cvdMode || 'none',
        ttsRate: typeof p.ttsRate === 'number' ? p.ttsRate : 1,
        ttsPitch: typeof p.ttsPitch === 'number' ? p.ttsPitch : 1,
        ttsVoiceURI: typeof p.ttsVoiceURI === 'string' ? p.ttsVoiceURI : '',
      });
      showToast('Imported & applied accessibility profile', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import profile JSON', 'error');
    }
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Every adjustment here applies live across EVERYTHING and can be saved locally, exported as JSON, imported, or reset to factory defaults."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label>
            Font Scale ({Math.round(settings.fontScale * 100)}%)
            <input type="range" min={0.8} max={1.6} step={0.05} value={settings.fontScale} onChange={(e) => updateSettings({fontScale: Number(e.target.value)})} className="w-full" />
          </label>
          <label>
            Contrast Mode
            <select
              value={settings.contrastPreset || 'default'}
              onChange={(e) => updateSettings({contrastPreset: e.target.value as ContrastPreset, highContrastMode: e.target.value !== 'default'})}
              className="mt-1 w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="default">Standard</option>
              <option value="light-hc">Light High Contrast</option>
              <option value="dark-hc">Dark High Contrast</option>
              <option value="custom">Custom Colors</option>
            </select>
          </label>
          <label>
            Reading Spacing ({(settings.readingSpacingScale ?? 1).toFixed(2)}x)
            <input type="range" min={1} max={1.8} step={0.05} value={settings.readingSpacingScale ?? 1} onChange={(e) => updateSettings({readingSpacingScale: Number(e.target.value)})} className="w-full" />
          </label>
          <label>
            Preferred Reading Layout
            <select
              value={settings.preferredReadingLayout || 'standard'}
              onChange={(e) => updateSettings({preferredReadingLayout: e.target.value as AppSettings['preferredReadingLayout']})}
              className="mt-1 w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="standard">Standard</option>
              <option value="focused">Focused Column</option>
              <option value="wide">Wide Column</option>
            </select>
          </label>
          <label>
            Color Vision Filter
            <select value={settings.cvdMode} onChange={(e) => updateSettings({cvdMode: e.target.value as CvdMode})} className="mt-1 w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="none">None</option>
              <option value="protanopia">Protanopia</option>
              <option value="deuteranopia">Deuteranopia</option>
              <option value="tritanopia">Tritanopia</option>
              <option value="achromatopsia">Achromatopsia</option>
            </select>
          </label>
          <label>
            TTS Default Rate ({(settings.ttsRate ?? 1).toFixed(2)}x) &amp; Voice
            <div className="mt-1 flex gap-1.5">
              <input type="range" min={0.6} max={1.8} step={0.05} value={settings.ttsRate ?? 1} onChange={(e) => updateSettings({ttsRate: Number(e.target.value)})} className="w-24" />
              <select value={settings.ttsVoiceURI || ''} onChange={(e) => updateSettings({ttsVoiceURI: e.target.value})} className="flex-1 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="">Default Voice</option>
                {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>)}
              </select>
            </div>
          </label>

          {[
            ['Dyslexia-Friendly Mode', settings.dyslexiaMode, (v: boolean) => updateSettings({dyslexiaMode: v})],
            ['Reduced Motion', Boolean(settings.reducedMotion), (v: boolean) => updateSettings({reducedMotion: v})],
            ['High-Visibility Focus Rings', settings.focusIndicatorStyle === 'high-visibility', (v: boolean) => updateSettings({focusIndicatorStyle: v ? 'high-visibility' : 'default'})],
            ['Large Touch Buttons (≥48px)', settings.largeButtonsMode, (v: boolean) => updateSettings({largeButtonsMode: v})],
            ['One-Handed Reach Mode', settings.oneHandedMode, (v: boolean) => updateSettings({oneHandedMode: v})],
            ['Reading Ruler Overlay', settings.readingRulerEnabled, (v: boolean) => updateSettings({readingRulerEnabled: v})],
          ].map(([label, checked, setter]) => (
            <label key={String(label)} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
              <span>{String(label)}</span>
              <input type="checkbox" checked={Boolean(checked)} onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)} />
            </label>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <input value={profileName} onChange={(e) => setProfileName(e.target.value)} placeholder="Profile name..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={async () => {
                if (!profileName.trim()) return;
                const rec: SavedA11yProfile = {
                  id: secureRandomId('prof'),
                  kind: 'b5_a11y_profile',
                  name: profileName.trim(),
                  savedAt: Date.now(),
                  prefs: currentPrefsSnapshot(),
                };
                await dbPut('toolState', rec);
                setProfiles((p) => [rec, ...p]);
                showToast(`Saved profile "${rec.name}"`, 'success');
              }}
              className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5" /> Save Profile
            </button>
            <button type="button" onClick={exportProfileJson} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1">
              <Download className="w-3.5 h-3.5" /> Export JSON
            </button>
            <label className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Import JSON
              <input type="file" accept=".json,application/json" onChange={importProfileJson} className="hidden" />
            </label>
            <button type="button" onClick={() => setConfirmResetOpen(true)} className="h-9 px-3 rounded-lg border border-rose-300 text-rose-600 font-semibold flex items-center gap-1">
              <RotateCcw className="w-3.5 h-3.5" /> Reset App Defaults
            </button>
          </div>

          {profiles.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="font-bold">Saved Local Accessibility Profiles</div>
              {profiles.map((p) => (
                <div key={p.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <span className="font-semibold">{p.name}</span>
                    <span className="ml-2 text-slate-500 font-mono">
                      ({Math.round((p.prefs.fontScale ?? 1) * 100)}% scale · {p.prefs.contrastPreset || 'default'})
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        updateSettings(p.prefs);
                        showToast(`Applied "${p.name}" across EVERYTHING`, 'success');
                      }}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" /> Apply
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await dbDelete('toolState', p.id);
                        setProfiles((list) => list.filter((x) => x.id !== p.id));
                      }}
                      className="px-2.5 py-1 rounded border border-rose-300 text-rose-600"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <ConfirmDialog
          open={confirmResetOpen}
          title="Reset All Accessibility & App Preferences?"
          description="This restores default font size, contrast theme, spacing, motion, focus rings, reading ruler, and TTS settings across EVERYTHING."
          confirmLabel="Reset to Defaults"
          danger
          onCancel={() => setConfirmResetOpen(false)}
          onConfirm={() => {
            resetPreferences();
            setConfirmResetOpen(false);
            showToast('Restored all preferences to factory defaults', 'info');
          }}
        />
      </div>
    </ToolShell>
  );
};

// =========================================================================
// DISPATCHER (#476–#500)
// =========================================================================
export function renderBatch05AccessibilityTool(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b5-476': return <TextToSpeechReaderTool {...props} />;
    case 'b5-477': return <DocumentReaderTool {...props} />;
    case 'b5-478': return <ReadingModeTool {...props} />;
    case 'b5-479': return <FontSizeAdjusterTool {...props} />;
    case 'b5-480': return <HighContrastModeTool {...props} />;
    case 'b5-481': return <DyslexiaReadingModeTool {...props} />;
    case 'b5-482': return <LineFocusReaderTool {...props} />;
    case 'b5-483': return <WordHighlightReaderTool {...props} />;
    case 'b5-484': return <ReadingRulerTool {...props} />;
    case 'b5-485': return <TextSpacingAdjusterTool {...props} />;
    case 'b5-486': return <SimplifiedTextViewerTool {...props} />;
    case 'b5-487': return <TextLegibilityAnalyserTool {...props} />;
    case 'b5-488': return <ColourContrastCheckerTool {...props} />;
    case 'b5-489': return <ColourBlindnessSimulatorTool {...props} />;
    case 'b5-490': return <AltTextWriterTool {...props} />;
    case 'b5-491': return <ImageAltAuditorTool {...props} />;
    case 'b5-492': return <KeyboardNavigationTesterTool {...props} />;
    case 'b5-493': return <FocusIndicatorTesterTool {...props} />;
    case 'b5-494': return <ScreenReaderCheckerTool {...props} />;
    case 'b5-495': return <SpeechInputNotepadTool {...props} />;
    case 'b5-496': return <LiveCaptionPadTool {...props} />;
    case 'b5-497': return <TtsPronunciationPracticeTool {...props} />;
    case 'b5-498': return <ReadingSpeedTestTool {...props} />;
    case 'b5-499': return <ComprehensionPracticeTool {...props} />;
    case 'b5-500': return <PersonalAccessibilityProfileTool {...props} />;
    default: return null;
  }
}
