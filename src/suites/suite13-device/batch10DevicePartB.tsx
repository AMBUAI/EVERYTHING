import React, {useEffect, useRef, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  APP_VERSION_LABEL,
  analyzePrintConditions,
  checkToolRegistryHealth,
  countPrimesBounded,
  exportCapabilityReportPdf,
  inspectMediaCapabilities,
  inspectPwaReadiness,
  inspectServiceWorkerStatus,
  inspectStorageSnapshot,
  queryBrowserPermissions,
  runOfflineReadinessChecks,
  runWebCryptoSelfTest,
  triggerServiceWorkerUpdateCheck,
  type MediaCapabilitySnapshot,
  type OfflineReadinessReport,
  type PwaReadinessReport,
  type ServiceWorkerStatusReport,
  type StorageSnapshot,
  type WebCryptoSelfTestResult,
} from './batch10DeviceEngines';
import {BrowserBoundaryBanner} from './batch10DevicePartA';

// #989 CPU Core Count Viewer
const CpuCoreCountTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const cores = navigator.hardwareConcurrency;
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="navigator.hardwareConcurrency reports logical hardware threads available to the browser, which may differ from physical CPU cores due to SMT/Hyper-Threading, big.LITTLE cores, OS power modes, or privacy capping." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <div className="text-slate-500">Exposed Logical Processors (navigator.hardwareConcurrency)</div>
          <div className="text-3xl font-extrabold font-mono">{typeof cores === 'number' ? cores : 'Unavailable'}</div>
          <p className="text-slate-600 dark:text-slate-400">
            This number indicates how many parallel worker threads the browser estimates can run effectively, not necessarily the count of physical silicon cores, clock speed, or thermal headroom.
          </p>
        </div>
      </div>
    </ToolShell>
  );
};

// #990 Browser Connection Information Viewer
const BrowserConnectionInfoTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const readConn = () => {
    const c = (navigator as unknown as {
      connection?: {effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean; type?: string};
    }).connection;
    return {
      onLine: navigator.onLine,
      supported: Boolean(c),
      effectiveType: c?.effectiveType || 'Unavailable',
      downlink: typeof c?.downlink === 'number' ? `${c.downlink} Mbps (hint)` : 'Unavailable',
      rtt: typeof c?.rtt === 'number' ? `${c.rtt} ms (hint)` : 'Unavailable',
      saveData: typeof c?.saveData === 'boolean' ? (c.saveData ? 'Enabled' : 'Disabled') : 'Unavailable',
      type: c?.type || 'Unavailable',
    };
  };
  const [conn, setConn] = useState(readConn);

  useEffect(() => {
    const refresh = () => setConn(readConn());
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Network Information API values are passive, coarse browser hints — NOT a formal throughput speed test." />
        <button type="button" onClick={() => setConn(readConn())} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Refresh Connection Hints</button>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {[
            ['navigator.onLine', conn.onLine ? 'Online (interface attached)' : 'Offline'],
            ['Network Information API', conn.supported ? 'Exposed' : 'Not exposed in this browser'],
            ['Effective Connection Type', conn.effectiveType],
            ['Downlink Estimate Hint', conn.downlink],
            ['Round-Trip Time (RTT) Hint', conn.rtt],
            ['Save-Data Preference', conn.saveData],
            ['Connection Type Hint', conn.type],
          ].map(([k, v]) => (
            <div key={k} className="px-4 py-3 flex justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-400">{k}</span>
              <span className="font-mono">{v}</span>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #991 Screen Wake Lock Controller
const ScreenWakeLockTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState(supported ? 'Idle (released)' : 'Screen Wake Lock API unavailable in this browser.');
  const sentinelRef = useRef<{release: () => Promise<void>; addEventListener?: (t: string, cb: () => void) => void} | null>(null);

  const releaseLock = async () => {
    try {
      await sentinelRef.current?.release();
    } catch {
      // ignore
    }
    sentinelRef.current = null;
    setActive(false);
    setStatus('Wake lock released.');
  };

  const requestLock = async () => {
    if (!supported) return;
    try {
      const wl = (navigator as unknown as {
        wakeLock: {request: (t: 'screen') => Promise<{release: () => Promise<void>; addEventListener: (e: string, cb: () => void) => void}>};
      }).wakeLock;
      const sent = await wl.request('screen');
      sentinelRef.current = sent;
      setActive(true);
      setStatus('Screen Wake Lock active while this page stays visible.');
      sent.addEventListener('release', () => {
        sentinelRef.current = null;
        setActive(false);
        setStatus('Wake lock released (manual, visibility change, or OS policy override).');
      });
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Unable to acquire Screen Wake Lock.');
    }
  };

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden' && sentinelRef.current) {
        void releaseLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void sentinelRef.current?.release().catch(() => {});
    };
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Wake locks automatically release when the tab becomes inactive, and the operating system / battery saver mode can override or release a wake lock at any time." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!supported || active} onClick={() => void requestLock()} className="h-9 px-3 rounded-lg bg-blue-600 disabled:opacity-40 text-white font-semibold">Enable Screen Wake Lock</button>
            <button type="button" disabled={!active} onClick={() => void releaseLock()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40 font-medium">Release Wake Lock</button>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">
            State: <strong>{active ? 'ACTIVE' : 'INACTIVE'}</strong> · {status}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #992 Fullscreen Mode Controller
const FullscreenModeControllerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [fsElement, setFsElement] = useState<string>(typeof document !== 'undefined' && document.fullscreenElement ? 'Active' : 'None');
  const [errMsg, setErrMsg] = useState('');
  const fsEnabled = typeof document !== 'undefined' ? Boolean(document.fullscreenEnabled) : false;

  useEffect(() => {
    const onFs = () => {
      setFsElement(document.fullscreenElement ? (document.fullscreenElement === cardRef.current ? 'Preview Card' : 'Document Root') : 'None');
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const enterDoc = async () => {
    setErrMsg('');
    try {
      await document.documentElement.requestFullscreen();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Fullscreen blocked by browser or iframe policy.');
    }
  };

  const enterCard = async () => {
    setErrMsg('');
    try {
      if (cardRef.current?.requestFullscreen) {
        await cardRef.current.requestFullscreen();
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Element fullscreen blocked by browser/iframe policy.');
    }
  };

  const exitFs = async () => {
    setErrMsg('');
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to exit fullscreen.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Fullscreen is strictly user-initiated and may be restricted inside embedded iframes without allowFullscreen." />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void enterDoc()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Enter Page Fullscreen</button>
          <button type="button" onClick={() => void enterCard()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Fullscreen Preview Card</button>
          <button type="button" onClick={() => void exitFs()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Exit Fullscreen</button>
        </div>
        {errMsg && <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-mono">{errMsg}</div>}
        <div ref={cardRef} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-2">
          <div className="font-bold text-sm">Fullscreen Preview Target</div>
          <div className="font-mono">
            document.fullscreenEnabled: <strong>{fsEnabled ? 'true' : 'false'}</strong> · Current fullscreen target: <strong>{fsElement}</strong>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #993 Browser Print Diagnostic
const BrowserPrintDiagnosticTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [paper, setPaper] = useState<'A4' | 'Letter'>('A4');
  const [marginsMm, setMarginsMm] = useState('12');
  const [sampleText, setSampleText] = useState('Sample printable layout verification block. Inspect horizontal overflow, printable content box, and @media print CSS rule detection.');
  const [diag, setDiag] = useState(() => analyzePrintConditions({paperFormat: 'A4', marginsMm: 12}));

  const run = () => {
    setDiag(analyzePrintConditions({paperFormat: paper, marginsMm: Number(marginsMm) || 12}));
  };

  useEffect(() => {
    run();
  }, [paper, marginsMm]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Inspects page layout geometry, CSS @media print rules, and overflow only. Browsers cannot inspect physical printer ink, paper tray, or hardware status." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-end print:hidden">
          <label className="space-y-1">
            <span className="font-semibold block">Paper Format</span>
            <select value={paper} onChange={(e) => setPaper(e.target.value as 'A4' | 'Letter')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="A4">A4 (210 × 297 mm)</option>
              <option value="Letter">US Letter (215.9 × 279.4 mm)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold block">Margin (mm)</span>
            <input type="number" min={0} max={50} value={marginsMm} onChange={(e) => setMarginsMm(e.target.value)} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <button type="button" onClick={run} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium">Re-check Layout</button>
          <button type="button" onClick={() => window.print()} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">Open Browser Print Preview</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {[
            ['Paper Size', `${diag.paperFormat} (${diag.paperWidthMm} × ${diag.paperHeightMm} mm)`],
            ['Printable Area (after margins)', `${diag.printableWidthMm} × ${diag.printableHeightMm} mm (~${diag.printableWidthPx96} × ${diag.printableHeightPx96} CSS px @96dpi)`],
            ['@media print Rules Detected', diag.hasPrintCssRules ? `${diag.printRulesCount} rule(s) detected` : 'None detected in accessible stylesheets'],
            ['Cross-Origin Restricted Stylesheets', String(diag.stylesheetsRestricted)],
            ['Horizontal Overflow Warning', diag.horizontalOverflowPx > 0 ? `Warning: +${diag.horizontalOverflowPx}px overflow detected` : 'None (0px horizontal overflow)'],
            ['Estimated Pages (current doc height)', `${diag.estimatedPages} page(s)`],
          ].map(([k, v]) => (
            <div key={k} className="px-4 py-2.5 flex justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-400">{k}</span>
              <span className="font-mono text-right">{v}</span>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Print Preview Region</div>
          <textarea value={sampleText} onChange={(e) => setSampleText(e.target.value)} rows={3} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 print:hidden" />
          <div className="p-4 border border-dashed border-slate-400 rounded bg-white text-slate-900">{sampleText}</div>
        </div>
      </div>
    </ToolShell>
  );
};

// #994 Browser File API Tester
const BrowserFileApiTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [readResult, setReadResult] = useState<string>('');
  const [dropResult, setDropResult] = useState<string>('');
  const [blobTestStatus, setBlobTestStatus] = useState<string>('');
  const fsAccessSupported = typeof window !== 'undefined' && 'showOpenFilePicker' in window;

  const inspectPickedFile = async (f: File, source: 'input' | 'drop') => {
    try {
      const slice = f.slice(0, 256);
      const buf = await slice.arrayBuffer();
      const headHex = Array.from(new Uint8Array(buf).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join(' ');
      const msg = `${f.name} · ${formatBytes(f.size)} · type="${f.type || 'unknown'}" · first bytes: ${headHex || '(empty)'}`;
      if (source === 'input') setReadResult(msg);
      else setDropResult(msg);
    } catch (err) {
      const e = err instanceof Error ? err.message : 'File read failed.';
      if (source === 'input') setReadResult(e);
      else setDropResult(e);
    }
  };

  const runBlobDownloadTest = () => {
    const content = `EVERYTHING File API Test\nTimestamp: ${new Date().toISOString()}\n`;
    const blob = new Blob([content], {type: 'text/plain;charset=utf-8'});
    downloadBlob(blob, 'everything-file-api-test.txt');
    setBlobTestStatus(`Created Blob (${blob.size} bytes) and triggered download via Object URL.`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Tests real File, FileReader/Blob, Object URL downloads, drag-and-drop, and File System Access API feature availability locally." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {[
            ['File & FileReader API', typeof File !== 'undefined' && typeof FileReader !== 'undefined' ? 'Supported' : 'Unavailable'],
            ['Blob & URL.createObjectURL', typeof Blob !== 'undefined' && typeof URL.createObjectURL === 'function' ? 'Supported' : 'Unavailable'],
            ['File System Access API (showOpenFilePicker)', fsAccessSupported ? 'Supported' : 'Unavailable in this browser'],
          ].map(([k, v]) => (
            <div key={k} className="px-4 py-2.5 flex justify-between"><span className="font-semibold text-slate-600 dark:text-slate-400">{k}</span><span className="font-mono">{v}</span></div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold">1. File Input &amp; Byte Slice Read Test</div>
            <input type="file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void inspectPickedFile(f, 'input'); }} />
            {readResult && <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono break-all">{readResult}</div>}
          </div>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer?.files?.[0];
              if (f) void inspectPickedFile(f, 'drop');
            }}
            className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-2"
          >
            <div className="font-bold">2. Drag-and-Drop Zone Test</div>
            <p className="text-slate-500">Drop any local file here to test FileTransfer reading (nothing is uploaded).</p>
            {dropResult && <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono break-all">{dropResult}</div>}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <button type="button" onClick={runBlobDownloadTest} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">
            3. Run Blob Creation &amp; Download Sample
          </button>
          {blobTestStatus && <div className="font-mono text-emerald-700 dark:text-emerald-400">{blobTestStatus}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// #995 Web Crypto Capability Tester
const WebCryptoCapabilityTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sample, setSample] = useState('EVERYTHING-ephemeral-crypto-check');
  const [res, setRes] = useState<WebCryptoSelfTestResult | null>(null);

  const run = async () => {
    setRes(await runWebCryptoSelfTest(sample));
  };

  useEffect(() => {
    void run();
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Runs ephemeral test data only. Non-extractable AES-GCM test keys stay inside Web Crypto and are never exported or displayed." />
        <div className="flex flex-wrap gap-2">
          <input value={sample} onChange={(e) => setSample(e.target.value)} className="flex-1 min-w-48 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={() => void run()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Run Crypto Self-Test</button>
        </div>
        {res && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {[
              ['Secure Context (HTTPS / localhost)', res.secureContext ? 'Yes' : 'No'],
              ['crypto.getRandomValues', res.getRandomValuesAvailable ? `Supported (sample: ${res.randomSampleHex})` : 'Unavailable'],
              ['crypto.subtle API', res.subtleAvailable ? 'Available' : 'Unavailable'],
              ['SHA-256 Digest (test input)', res.sha256Hex || 'Unavailable'],
              ['AES-256-GCM Ephemeral Round-Trip', res.aesGcmRoundTripOk ? 'Passed (non-extractable key)' : 'Failed / Unavailable'],
            ].map(([k, v]) => (
              <div key={k} className="px-4 py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1">
                <span className="font-semibold text-slate-600 dark:text-slate-400">{k}</span>
                <span className="font-mono break-all sm:text-right">{v}</span>
              </div>
            ))}
            {res.error && <div className="px-4 py-2.5 text-rose-600 font-mono">{res.error}</div>}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #996 Web Worker Performance Tester
const WebWorkerPerfTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const workerSupported = typeof Worker !== 'undefined';
  const [limit, setLimit] = useState('150000');
  const [running, setRunning] = useState(false);
  const [mainRes, setMainRes] = useState<{limit: number; primeCount: number; durationMs: number} | null>(null);
  const [workerRes, setWorkerRes] = useState<{limit: number; primeCount: number; durationMs: number} | null>(null);
  const [errMsg, setErrMsg] = useState('');

  const runBenchmark = () => {
    setErrMsg('');
    const num = Math.max(100, Math.min(500000, Math.floor(Number(limit) || 100000)));
    const m = countPrimesBounded(num);
    setMainRes(m);

    if (!workerSupported) {
      setErrMsg('Web Workers (window.Worker) are unavailable in this environment.');
      return;
    }
    setRunning(true);
    try {
      const w = new Worker(new URL('./batch10PerfWorker.ts', import.meta.url), {type: 'module'});
      w.onmessage = (ev: MessageEvent<{limit: number; primeCount: number; durationMs: number}>) => {
        setWorkerRes({
          limit: ev.data.limit,
          primeCount: ev.data.primeCount,
          durationMs: Number(ev.data.durationMs.toFixed(3)),
        });
        setRunning(false);
        w.terminate();
      };
      w.onerror = (ev) => {
        setErrMsg(ev.message || 'Web Worker execution failed.');
        setRunning(false);
        w.terminate();
      };
      w.postMessage({limit: num});
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to instantiate module Web Worker.');
      setRunning(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Uses a bounded prime-sieve workload (100 to 500,000) to verify Web Worker responsiveness vs main-thread blocking—not a hardware CPU benchmark." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-end">
          <label className="space-y-1">
            <span className="font-semibold block">Sieve Upper Bound (100–500,000)</span>
            <input type="number" min={100} max={500000} value={limit} onChange={(e) => setLimit(e.target.value)} className="w-40 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <button type="button" disabled={running} onClick={runBenchmark} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
            {running ? 'Running Worker…' : 'Run Main vs Worker Comparison'}
          </button>
          <span className="font-mono text-slate-500">Worker API: <strong>{workerSupported ? 'Available' : 'Unavailable'}</strong></span>
        </div>
        {errMsg && <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-mono">{errMsg}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="font-sans font-bold text-slate-600 dark:text-slate-400">Main Thread Run</div>
            {mainRes ? (
              <>
                <div className="text-lg font-bold">{mainRes.durationMs} ms</div>
                <div>Primes ≤ {mainRes.limit.toLocaleString()}: {mainRes.primeCount.toLocaleString()}</div>
              </>
            ) : <div className="text-slate-500">Not run yet.</div>}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="font-sans font-bold text-slate-600 dark:text-slate-400">Dedicated Web Worker Run</div>
            {workerRes ? (
              <>
                <div className="text-lg font-bold">{workerRes.durationMs} ms</div>
                <div>Primes ≤ {workerRes.limit.toLocaleString()}: {workerRes.primeCount.toLocaleString()}</div>
              </>
            ) : <div className="text-slate-500">Not run yet.</div>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #997 Browser Media Capability Tester
const BrowserMediaCapabilityTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [snap, setSnap] = useState<MediaCapabilitySnapshot | null>(null);
  const [toneStatus, setToneStatus] = useState('');

  useEffect(() => {
    void inspectMediaCapabilities().then(setSnap);
  }, []);

  const testRealAudioOutput = () => {
    try {
      const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      if (!Ctx) { setToneStatus('Web Audio API unavailable for real playback test.'); return; }
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 440;
      gain.gain.value = 0.05;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      setTimeout(() => {
        osc.stop();
        void ctx.close();
      }, 220);
      setToneStatus('Triggered real 220ms 440Hz Web Audio playback test.');
    } catch (err) {
      setToneStatus(err instanceof Error ? err.message : 'Playback test blocked.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="canPlayType() and MediaCapabilities report advertised browser codec support; actual audio/video playback requires a real decode/playback test." />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void inspectMediaCapabilities().then(setSnap)} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Re-check Advertised Codecs</button>
          <button type="button" onClick={testRealAudioOutput} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Run Real Web Audio Playback Test (440Hz)</button>
        </div>
        {toneStatus && <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono">{toneStatus}</div>}
        {snap && (
          <>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono flex flex-wrap gap-4">
              <span>HTMLMediaElement: <strong>{snap.htmlMediaAvailable ? 'Available' : 'Unavailable'}</strong></span>
              <span>MediaRecorder API: <strong>{snap.mediaRecorderAvailable ? 'Available' : 'Unavailable'}</strong></span>
              <span>MediaCapabilities API: <strong>{snap.mediaCapabilitiesApiAvailable ? 'Available' : 'Unavailable'}</strong></span>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="p-3">Kind</th>
                    <th className="p-3">Container / Codec MIME</th>
                    <th className="p-3">canPlayType</th>
                    <th className="p-3">MediaRecorder</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                  {snap.codecs.map((c) => (
                    <tr key={c.mime}>
                      <td className="p-3 uppercase">{c.kind}</td>
                      <td className="p-3">{c.mime}</td>
                      <td className="p-3">{c.canPlayType || '"" (not advertised)'}</td>
                      <td className="p-3">{c.recorderSupported === null ? 'Unavailable' : c.recorderSupported ? 'Supported' : 'No'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {snap.decodeHints.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5 font-mono">
                <div className="font-sans font-bold">MediaCapabilities Decode Hints (Advisory)</div>
                {snap.decodeHints.map((h) => (
                  <div key={h.label}>{h.label}: supported={String(h.supported)}, smooth={String(h.smooth)}, powerEfficient={String(h.powerEfficient)}</div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #998 PWA Update Status Manager
const PwaUpdateManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [sw, setSw] = useState<ServiceWorkerStatusReport | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmReload, setConfirmReload] = useState(false);

  const refresh = async () => {
    setSw(await inspectServiceWorkerStatus());
  };

  useEffect(() => {
    void refresh();
  }, []);

  const checkForUpdate = async () => {
    const res = await triggerServiceWorkerUpdateCheck();
    setStatusMsg(res.message);
    await refresh();
  };

  const applyWaitingAndReload = async () => {
    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      if (reg?.waiting) {
        reg.waiting.postMessage({type: 'SKIP_WAITING'});
      }
      window.location.reload();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to trigger update reload.');
      setConfirmReload(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Never reloads the application automatically without explicit user confirmation." />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void checkForUpdate()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Check for Updates</button>
          <button type="button" onClick={() => void refresh()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Refresh Registration State</button>
          {confirmReload ? (
            <>
              <button type="button" onClick={() => void applyWaitingAndReload()} className="h-9 px-3 rounded-lg bg-emerald-600 text-white font-semibold">Confirm Reload Now</button>
              <button type="button" onClick={() => setConfirmReload(false)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmReload(true)} className="h-9 px-3 rounded-lg border border-amber-400 text-amber-800 dark:text-amber-300 font-medium">
              User-Controlled Reload to Apply Update…
            </button>
          )}
          {onOpenTool && (
            <button type="button" onClick={() => onOpenTool('b10-1000-everything-system-health-dashboard')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
              System Health Dashboard (#1000)
            </button>
          )}
        </div>
        {statusMsg && <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono">{statusMsg}</div>}
        {sw && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {[
              ['Registered Service Worker', sw.registered ? 'Yes' : 'No active SW registration'],
              ['Active Worker', sw.activeState || 'None'],
              ['Waiting Update Worker', sw.waitingState ? `${sw.waitingState} (update ready to apply)` : 'None waiting'],
              ['Installing Worker', sw.installingState || 'None'],
              ['Update Error', sw.error || 'None'],
            ].map(([k, v]) => (
              <div key={k} className="px-4 py-3 flex justify-between gap-2"><span className="font-semibold text-slate-600 dark:text-slate-400">{k}</span><span className="font-mono">{v}</span></div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #999 Device Capability Report Builder
const DeviceCapabilityReportTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);

  const compileReport = async () => {
    setBusy(true);
    const [storage, pwa, permissions, media, cryptoTest] = await Promise.all([
      inspectStorageSnapshot(),
      inspectPwaReadiness(),
      queryBrowserPermissions(),
      inspectMediaCapabilities(),
      runWebCryptoSelfTest(),
    ]);

    const nav = navigator as unknown as {
      deviceMemory?: number;
      connection?: {effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean};
      getBattery?: () => Promise<{level: number; charging: boolean}>;
    };
    let battery: unknown = 'Battery Status API not exposed in this browser';
    if (typeof nav.getBattery === 'function') {
      try {
        const b = await nav.getBattery();
        battery = {levelPct: Math.round(b.level * 100), charging: b.charging};
      } catch {
        battery = 'Battery API call rejected';
      }
    }

    const compiled: Record<string, unknown> = {
      generatedAt: new Date().toISOString(),
      storage,
      pwa: {
        secureContext: pwa.secureContext,
        manifestFetched: pwa.manifestFetched,
        serviceWorkerRegistered: pwa.serviceWorkerRegistered,
        standaloneActive: pwa.standaloneActive,
      },
      permissions: permissions.items,
      display: {
        screen: `${window.screen.width}x${window.screen.height}`,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        dpr: window.devicePixelRatio,
        colorDepth: window.screen.colorDepth,
      },
      motionAndHardware: {
        deviceMotionEventSupported: typeof DeviceMotionEvent !== 'undefined',
        logicalCpuThreadsEstimate: navigator.hardwareConcurrency || 'Unavailable',
        deviceMemoryBucketGiB: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 'Unavailable',
      },
      battery,
      networkHints: nav.connection
        ? {
            onLine: navigator.onLine,
            effectiveType: nav.connection.effectiveType || 'Unavailable',
            downlinkHintMbps: nav.connection.downlink ?? 'Unavailable',
            rttHintMs: nav.connection.rtt ?? 'Unavailable',
            saveData: nav.connection.saveData ?? false,
          }
        : {onLine: navigator.onLine, networkInfoApi: 'Unavailable'},
      media: {
        htmlMediaAvailable: media.htmlMediaAvailable,
        mediaRecorderAvailable: media.mediaRecorderAvailable,
        supportedAudioCount: media.codecs.filter((c) => c.kind === 'audio' && c.canPlayType).length,
        supportedVideoCount: media.codecs.filter((c) => c.kind === 'video' && c.canPlayType).length,
      },
      cryptography: cryptoTest,
      workers: {
        webWorkerSupported: typeof Worker !== 'undefined',
        serviceWorkerSupported: 'serviceWorker' in navigator,
      },
    };
    setReport(compiled);
    setBusy(false);
  };

  useEffect(() => {
    void compileReport();
  }, []);

  const exportPdf = async () => {
    if (!report) return;
    const bytes = await exportCapabilityReportPdf(report);
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'device-capability-report.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Compiles only browser-exposed values; unavailable APIs and privacy-bucketed estimates are labelled transparently." />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void compileReport()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">{busy ? 'Compiling…' : 'Rebuild Capability Snapshot'}</button>
          <button type="button" disabled={!report} onClick={() => report && downloadText(JSON.stringify(report, null, 2), 'device-capability-report.json', 'application/json')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Export JSON</button>
          <button type="button" disabled={!report} onClick={() => void exportPdf()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Export PDF</button>
          {onOpenTool && (
            <button type="button" onClick={() => onOpenTool('b10-1000-everything-system-health-dashboard')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
              System Health Dashboard (#1000)
            </button>
          )}
        </div>
        {report && (
          <pre className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-[11px] overflow-x-auto max-h-[32rem]">
            {JSON.stringify(report, null, 2)}
          </pre>
        )}
      </div>
    </ToolShell>
  );
};

// #1000 EVERYTHING System Health Dashboard
const SystemHealthDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const regHealth = checkToolRegistryHealth();
  const [storage, setStorage] = useState<StorageSnapshot | null>(null);
  const [sw, setSw] = useState<ServiceWorkerStatusReport | null>(null);
  const [pwa, setPwa] = useState<PwaReadinessReport | null>(null);
  const [offline, setOffline] = useState<OfflineReadinessReport | null>(null);
  const [lastCheck, setLastCheck] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const runHealthCheck = async () => {
    setRunning(true);
    const [st, s, p, off] = await Promise.all([
      inspectStorageSnapshot(),
      inspectServiceWorkerStatus(),
      inspectPwaReadiness(),
      runOfflineReadinessChecks(),
    ]);
    setStorage(st);
    setSw(s);
    setPwa(p);
    setOffline(off);
    const ts = new Date().toISOString();
    setLastCheck(ts);
    await dbPut('toolState', {id: 'b10_system_health_last', kind: 'b10_system_health', checkedAt: ts});
    setRunning(false);
  };

  useEffect(() => {
    dbGetAll<{id: string; kind?: string; checkedAt?: string}>('toolState').then((all) => {
      const rec = all.find((x) => x.kind === 'b10_system_health');
      if (rec?.checkedAt) setLastCheck(rec.checkedAt);
    });
    void runHealthCheck();
  }, []);

  const apiCaps = [
    ['Web Crypto (subtle)', typeof crypto !== 'undefined' && Boolean(crypto.subtle)],
    ['Web Workers', typeof Worker !== 'undefined'],
    ['IndexedDB', typeof indexedDB !== 'undefined'],
    ['Cache Storage', typeof caches !== 'undefined'],
    ['Service Worker API', typeof navigator !== 'undefined' && 'serviceWorker' in navigator],
    ['Permissions API', typeof navigator !== 'undefined' && Boolean(navigator.permissions)],
  ] as const;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Monitors only the EVERYTHING web application's own registry, storage, service worker, and browser APIs. Does not monitor the Android OS or external applications." />
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void runHealthCheck()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">
              {running ? 'Checking Systems…' : 'Run System Health Check'}
            </button>
            {onOpenTool && (
              <>
                <button type="button" onClick={() => onOpenTool('b10-976-browser-storage-usage-inspector')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Storage (#976)</button>
                <button type="button" onClick={() => onOpenTool('b10-979-pwa-installation-readiness-checker')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">PWA Readiness (#979)</button>
                <button type="button" onClick={() => onOpenTool('b10-999-device-capability-report-builder')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Capability Report (#999)</button>
              </>
            )}
          </div>
          <div className="font-mono text-slate-500">
            Version: <strong>{APP_VERSION_LABEL}</strong>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Registered Tools</div>
            <div className="text-2xl font-extrabold font-mono mt-1">{regHealth.totalTools.toLocaleString()}</div>
            <div className="text-slate-500 mt-0.5">{regHealth.totalSuites} suites · {regHealth.statusOk ? 'Registry healthy' : 'Check registry'}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">IndexedDB Status</div>
            <div className={`text-lg font-bold mt-1 ${offline?.indexedDbOk ? 'text-emerald-600' : 'text-amber-600'}`}>
              {offline ? (offline.indexedDbOk ? 'Healthy' : 'Error') : 'Checking…'}
            </div>
            <div className="text-slate-500 mt-0.5 font-mono">14 object stores</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Storage Estimate</div>
            <div className="text-base font-bold font-mono mt-1">
              {storage?.usageBytes !== null && storage?.usageBytes !== undefined ? formatBytes(storage.usageBytes) : 'Unavailable'}
            </div>
            <div className="text-slate-500 mt-0.5 font-mono">
              Quota: {storage?.quotaBytes ? formatBytes(storage.quotaBytes) : 'Unavailable'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Service Worker / PWA</div>
            <div className="text-base font-bold font-mono mt-1">
              {sw?.registered ? (sw.activeState || 'Registered') : 'Unregistered'}
            </div>
            <div className="text-slate-500 mt-0.5">
              {pwa ? `${pwa.checks.filter((c) => c.passed).length}/${pwa.checks.length} PWA checks` : 'Checking…'}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Browser API Capabilities (This Origin)</div>
          <div className="flex flex-wrap gap-2 font-mono">
            {apiCaps.map(([name, ok]) => (
              <span key={name} className={`px-2.5 py-1 rounded ${ok ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                {name}: {ok ? 'Supported' : 'Unavailable'}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          <div className="px-4 py-3 flex justify-between gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-400">Tool Registry Integrity</span>
            <span className="font-mono">
              {regHealth.uniqueIdCount} unique IDs · {regHealth.offlineReadyCount} offline/hybrid tools · duplicates: {regHealth.duplicateIds.length}
            </span>
          </div>
          <div className="px-4 py-3 flex justify-between gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-400">Offline Shell Readiness</span>
            <span className="font-mono">{offline ? `${offline.cachedEntryCount} cached entries · ${offline.rootShellCached ? 'Shell cached' : 'Dev/Uncached'}` : 'Checking…'}</span>
          </div>
          <div className="px-4 py-3 flex justify-between gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-400">Application Version</span>
            <span className="font-mono">{APP_VERSION_LABEL}</span>
          </div>
          <div className="px-4 py-3 flex justify-between gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-400">Last Successful Health Check</span>
            <span className="font-mono">{lastCheck ? new Date(lastCheck).toLocaleString() : 'Never'}</span>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch10DevicePartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b10-989': return <CpuCoreCountTool {...props} />;
    case 'b10-990': return <BrowserConnectionInfoTool {...props} />;
    case 'b10-991': return <ScreenWakeLockTool {...props} />;
    case 'b10-992': return <FullscreenModeControllerTool {...props} />;
    case 'b10-993': return <BrowserPrintDiagnosticTool {...props} />;
    case 'b10-994': return <BrowserFileApiTesterTool {...props} />;
    case 'b10-995': return <WebCryptoCapabilityTool {...props} />;
    case 'b10-996': return <WebWorkerPerfTesterTool {...props} />;
    case 'b10-997': return <BrowserMediaCapabilityTool {...props} />;
    case 'b10-998': return <PwaUpdateManagerTool {...props} />;
    case 'b10-999': return <DeviceCapabilityReportTool {...props} />;
    case 'b10-1000': return <SystemHealthDashboardTool {...props} />;
    default: return null;
  }
}
