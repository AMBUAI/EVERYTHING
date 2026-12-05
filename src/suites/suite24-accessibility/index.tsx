import React, {useMemo, useState} from 'react';
import QRCode from 'qrcode';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import type {CvdMode} from '../../types/tool';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch05AccessibilityTool} from './batch05Accessibility';
import {renderBatch08AccessPartA} from './batch08AccessPartA';

const VisualReadingAidsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, updateSettings} = useApp();
  const [sampleText, setSampleText] = useState('Adjust the magnifier scale, dyslexia spacing, high contrast, reading ruler, or color vision deficiency filter app-wide.');
  const [magSize, setMagSize] = useState(24);
  const [pickColor, setPickColor] = useState('#2563eb');

  const colorLabel = (() => {
    const hex = pickColor.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (max - min < 20) return max < 60 ? 'Near Black / Charcoal' : max > 210 ? 'Off-White' : 'Neutral Grey';
    if (r >= g && r >= b) return g > 140 ? 'Amber / Yellow-Orange' : 'Red / Crimson';
    if (g >= r && g >= b) return b > 140 ? 'Teal / Cyan' : 'Green / Emerald';
    return r > 140 ? 'Violet / Magenta' : 'Blue / Cobalt';
  })();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Every toggle here directly updates global application settings immediately.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span>Dyslexia-Friendly Spacing</span>
            <input type="checkbox" checked={settings.dyslexiaMode} onChange={(e) => updateSettings({dyslexiaMode: e.target.checked})} />
          </label>
          <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span>High Contrast Mode</span>
            <input type="checkbox" checked={settings.highContrastMode} onChange={(e) => updateSettings({highContrastMode: e.target.checked})} />
          </label>
          <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span>Reading Ruler Overlay</span>
            <input type="checkbox" checked={settings.readingRulerEnabled} onChange={(e) => updateSettings({readingRulerEnabled: e.target.checked})} />
          </label>
          <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <span>Color Vision Filter</span>
            <select value={settings.cvdMode} onChange={(e) => updateSettings({cvdMode: e.target.value as CvdMode})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="none">None</option>
              <option value="protanopia">Protanopia</option>
              <option value="deuteranopia">Deuteranopia</option>
              <option value="tritanopia">Tritanopia</option>
              <option value="achromatopsia">Achromatopsia</option>
            </select>
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">Text Magnifier Preview ({magSize}px)</h3>
            <input type="range" min={16} max={48} value={magSize} onChange={(e) => setMagSize(Number(e.target.value))} />
          </div>
          <textarea value={sampleText} onChange={(e) => setSampleText(e.target.value)} rows={2} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 leading-relaxed" style={{fontSize: `${magSize}px`}}>{sampleText}</div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <input type="color" value={pickColor} onChange={(e) => setPickColor(e.target.value)} />
            <span className="font-mono font-bold">{pickColor}</span>
          </div>
          <span className="font-semibold">Perceptual Color Family: {colorLabel}</span>
        </div>
      </div>
    </ToolShell>
  );
};

interface CaptionCue { idx: number; time: string; text: string; }

function parseCaptions(raw: string): CaptionCue[] {
  const blocks = raw.replace(/\r/g, '').replace(/^WEBVTT[^\n]*\n+/, '').split(/\n{2,}/);
  const cues: CaptionCue[] = [];
  blocks.forEach((b, i) => {
    const lines = b.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) return;
    cues.push({
      idx: cues.length + 1,
      time: lines[timeIdx],
      text: lines.slice(timeIdx + 1).join(' ').replace(/<[^>]+>/g, ''),
    });
    if (i < 0) return;
  });
  return cues;
}

const MotorAudioAidsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, updateSettings, triggerHaptic} = useApp();
  const [freq, setFreq] = useState(1000);
  const [ttsText, setTtsText] = useState('Tap Speak to hear this message read aloud clearly.');
  const [ttsRate, setTtsRate] = useState(1);
  const [sttOut, setSttOut] = useState('');
  const [sttStatus, setSttStatus] = useState('');
  const [captionRaw, setCaptionRaw] = useState('1\n00:00:01,000 --> 00:00:04,200\nWelcome to the offline caption viewer.\n\n2\n00:00:04,500 --> 00:00:08,000\nUpload an .srt or .vtt file to read cues cleanly.');
  const [captionFilter, setCaptionFilter] = useState('');
  const [qrInput, setQrInput] = useState('https://example.org/accessible-guide');
  const [qrDataUrl, setQrDataUrl] = useState('');

  const cues = useMemo(() => {
    const all = parseCaptions(captionRaw);
    const q = captionFilter.trim().toLowerCase();
    return q ? all.filter((c) => c.text.toLowerCase().includes(q) || c.time.toLowerCase().includes(q)) : all;
  }, [captionRaw, captionFilter]);

  const playTone = () => {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    gain.gain.value = 0.08;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    setTimeout(() => { osc.stop(); ctx.close(); }, 600);
  };

  const speakTts = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(ttsText);
    u.rate = ttsRate;
    window.speechSynthesis.speak(u);
  };

  const listenStt = () => {
    const Rec = (window as unknown as {SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown}).SpeechRecognition
      || (window as unknown as {webkitSpeechRecognition?: new () => unknown}).webkitSpeechRecognition;
    if (!Rec) {
      setSttStatus('SpeechRecognition API is not supported in this browser.');
      return;
    }
    const rec = new Rec() as {
      lang: string; interimResults: boolean;
      onresult: (e: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void;
      onerror: () => void; onend: () => void; start: () => void;
    };
    rec.lang = 'en-US';
    rec.interimResults = false;
    setSttStatus('Listening...');
    rec.onresult = (e) => {
      const t = Array.from(e.results).map((r) => r[0].transcript).join(' ');
      setSttOut((p) => (p ? `${p} ${t}` : t));
    };
    rec.onerror = () => setSttStatus('Microphone permission denied or speech unavailable.');
    rec.onend = () => setSttStatus('Stopped.');
    rec.start();
  };

  const buildHcQr = async () => {
    if (!qrInput.trim()) return;
    const url = await QRCode.toDataURL(qrInput.trim(), {
      width: 240,
      margin: 4,
      errorCorrectionLevel: 'H',
      color: {dark: '#000000', light: '#FFFFFF'},
    });
    setQrDataUrl(url);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span>Large-Button Touch Mode</span>
            <input type="checkbox" checked={settings.largeButtonsMode} onChange={(e) => updateSettings({largeButtonsMode: e.target.checked})} />
          </label>
          <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span>One-Handed Bottom Reach Layout</span>
            <input type="checkbox" checked={settings.oneHandedMode} onChange={(e) => updateSettings({oneHandedMode: e.target.checked})} />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="font-bold text-sm">Hearing Frequency Tone Check ({freq} Hz)</h3>
            <input type="range" min={125} max={12000} step={25} value={freq} onChange={(e) => setFreq(Number(e.target.value))} className="w-full" />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={playTone} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium">Play 0.6s Tone</button>
              <button type="button" onClick={() => triggerHaptic(80)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Test Haptic Pulse</button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">Quick TTS Reader &amp; Dictation</h3>
              <span className="font-mono">Rate: {ttsRate.toFixed(1)}×</span>
            </div>
            <input type="range" min={0.6} max={1.8} step={0.1} value={ttsRate} onChange={(e) => setTtsRate(Number(e.target.value))} className="w-full" />
            <textarea value={ttsText} onChange={(e) => setTtsText(e.target.value)} rows={2} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={speakTts} className="px-3 py-1.5 rounded bg-blue-600 text-white font-medium">Speak TTS</button>
              <button type="button" onClick={() => window.speechSynthesis?.cancel()} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Stop</button>
              <button type="button" onClick={listenStt} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Voice Dictate (STT)</button>
            </div>
            {(sttStatus || sttOut) && <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">{sttStatus} {sttOut}</div>}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">.SRT / .VTT Caption Viewer</h3>
              <label className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">
                Load File
                <input type="file" accept=".srt,.vtt,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCaptionRaw(await f.text()); }} className="hidden" />
              </label>
            </div>
            <input value={captionFilter} onChange={(e) => setCaptionFilter(e.target.value)} placeholder="Filter captions..." className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <textarea value={captionRaw} onChange={(e) => setCaptionRaw(e.target.value)} rows={3} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
              {cues.map((c) => (
                <div key={c.idx} className="py-1.5">
                  <div className="font-mono text-[11px] text-slate-500">#{c.idx} · {c.time}</div>
                  <div className="text-sm font-medium">{c.text}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Accessible High-Contrast QR Generator (ECC H)</h3>
            <div className="flex gap-2">
              <input value={qrInput} onChange={(e) => setQrInput(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={buildHcQr} className="h-8 px-3 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium">Generate</button>
            </div>
            {qrDataUrl && (
              <div className="p-3 bg-white rounded-lg inline-flex flex-col items-center gap-2 border border-slate-200">
                <img src={qrDataUrl} alt="High-contrast QR code" className="w-40 h-40" />
                <a href={qrDataUrl} download="accessible-high-contrast-qr.png" className="text-blue-600 font-medium underline">Download PNG</a>
              </div>
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const A11yGuidesTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => (
  <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs leading-relaxed">
      <h3 className="font-bold text-sm">Keyboard Shortcuts, Switch Access &amp; Flash Alert Guidance</h3>
      <ul className="space-y-1.5 list-disc pl-5 text-slate-600 dark:text-slate-300">
        <li><strong>Tab / Shift+Tab:</strong> Move focus sequentially between interactive controls, tabs, and tool cards.</li>
        <li><strong>Enter / Space:</strong> Activate focused buttons, toggles, checkboxes, and tool launch cards.</li>
        <li><strong>Android TalkBack / Switch Access:</strong> All controls expose semantic labels and ≥48px touch targets when Large-Button Mode is enabled in Settings or Visual/Motor Aids.</li>
        <li><strong>Flash Alerts (PWA Boundary):</strong> Browsers cannot control OS-wide camera flash notifications in the background; enable Flash Notifications inside Android Settings → Accessibility → Flash notifications.</li>
      </ul>
    </div>
  </ToolShell>
);

export default function Suite24Accessibility(props: ToolComponentProps) {
  const b8Access = renderBatch08AccessPartA(props);
  if (b8Access) return b8Access;
  const b5 = renderBatch05AccessibilityTool(props);
  if (b5) return b5;
  switch (props.tool.componentKey) {
    case 's24-visual': return <VisualReadingAidsTool {...props} />;
    case 's24-motor': return <MotorAudioAidsTool {...props} />;
    case 's24-guides': return <A11yGuidesTool {...props} />;
    default: return <VisualReadingAidsTool {...props} />;
  }
}
