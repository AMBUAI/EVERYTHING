import React, {useEffect, useRef, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';

// 326. Device Information Viewer
const DeviceInfoViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dims, setDims] = useState({w: window.innerWidth, h: window.innerHeight});
  useEffect(() => {
    const onResize = () => setDims({w: window.innerWidth, h: window.innerHeight});
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const navAny = navigator as unknown as {userAgentData?: {platform?: string; mobile?: boolean; brands?: Array<{brand: string; version: string}>}};
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unavailable';
  const rows: Array<[string, string]> = [
    ['Browser Brands / UA Hints', navAny.userAgentData?.brands?.map((b) => `${b.brand} ${b.version}`).join(', ') || 'Via User-Agent only'],
    ['User-Agent String (Advisory Hint)', navigator.userAgent],
    ['OS / Platform Hint', navAny.userAgentData?.platform || navigator.platform || 'Unavailable'],
    ['Mobile Hint', navAny.userAgentData ? String(navAny.userAgentData.mobile) : (/Mobi|Android/i.test(navigator.userAgent) ? 'Likely Mobile' : 'Likely Desktop')],
    ['Screen Dimensions', `${window.screen.width} × ${window.screen.height} px`],
    ['Viewport Dimensions', `${dims.w} × ${dims.h} CSS px`],
    ['Device Pixel Ratio', `${window.devicePixelRatio}×`],
    ['Language(s)', (navigator.languages?.join(', ') || navigator.language || 'Unavailable')],
    ['System Timezone', tz],
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={rows.map(([k, v]) => `${k}: ${v}`).join('\n')}>
      <div className="space-y-4 text-xs">
        <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          Browser User-Agent and platform hints are intentionally reduced/frozen on modern browsers for privacy and cannot identify exact hardware models or Android OS build serials.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map(([k, v]) => (
            <div key={k} className="px-4 py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
              <span className="font-semibold text-slate-600 dark:text-slate-400">{k}</span>
              <span className="font-mono text-slate-900 dark:text-white break-all sm:text-right">{v}</span>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 327. Screen Resolution Detector
const ScreenResolutionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const readMetrics = () => ({
    sw: window.screen.width,
    sh: window.screen.height,
    aw: window.screen.availWidth,
    ah: window.screen.availHeight,
    vw: window.innerWidth,
    vh: window.innerHeight,
    dpr: window.devicePixelRatio,
    orient: window.screen.orientation?.type || (window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait'),
  });
  const [m, setM] = useState(readMetrics);

  useEffect(() => {
    const update = () => setM(readMetrics());
    window.addEventListener('resize', update);
    window.screen.orientation?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.screen.orientation?.removeEventListener?.('change', update);
    };
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={`Screen ${m.sw}x${m.sh}, Avail ${m.aw}x${m.ah}, Viewport ${m.vw}x${m.vh}, DPR ${m.dpr}`}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Screen Size: <strong className="text-base block mt-1">{m.sw} × {m.sh} px</strong></div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Available Screen: <strong className="text-base block mt-1">{m.aw} × {m.ah} px</strong></div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">CSS Viewport: <strong className="text-base block mt-1 text-blue-600 dark:text-blue-400">{m.vw} × {m.vh} px</strong></div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Device Pixel Ratio: <strong className="text-base block mt-1">{m.dpr}×</strong></div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Physical Est.: <strong className="text-base block mt-1">{Math.round(m.sw * m.dpr)} × {Math.round(m.sh * m.dpr)} px</strong></div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Orientation: <strong className="text-base block mt-1">{m.orient}</strong></div>
      </div>
    </ToolShell>
  );
};

// 328. Internet Connection Status
const ConnectionStatusTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [online, setOnline] = useState(navigator.onLine);
  const [events, setEvents] = useState<Array<{ts: string; state: string}>>([{ts: new Date().toLocaleTimeString(), state: navigator.onLine ? 'Online' : 'Offline'}]);

  useEffect(() => {
    const onUp = () => { setOnline(true); setEvents((p) => [{ts: new Date().toLocaleTimeString(), state: 'Online event'}, ...p.slice(0, 19)]); };
    const onDown = () => { setOnline(false); setEvents((p) => [{ts: new Date().toLocaleTimeString(), state: 'Offline event'}, ...p.slice(0, 19)]); };
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => { window.removeEventListener('online', onUp); window.removeEventListener('offline', onDown); };
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex items-center gap-3">
          <span className={`px-3 py-1.5 rounded-lg font-mono font-bold text-sm ${online ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'}`}>
            navigator.onLine = {String(online)} ({online ? 'Online' : 'Offline'})
          </span>
        </div>
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Important Caveat:</strong> <code>navigator.onLine</code> only reflects whether the device has a local network interface link. It does <strong>not</strong> guarantee actual internet reachability behind captive portals or firewalls.
        </div>
        <div className="font-mono divide-y divide-slate-200 dark:divide-slate-800">
          {events.map((ev, i) => (
            <div key={i} className="py-1.5 flex justify-between">
              <span>{ev.state}</span>
              <span className="text-slate-500">{ev.ts}</span>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 329. Browser Information Viewer
const BrowserInfoViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const ua = navigator.userAgent;
  const family = /Edg\//i.test(ua) ? 'Microsoft Edge' : /Chrome\//i.test(ua) ? 'Chrome / Chromium' : /Firefox\//i.test(ua) ? 'Firefox' : /Safari\//i.test(ua) ? 'Safari' : 'Other';
  const rows: Array<[string, string]> = [
    ['Browser Family Hint', family],
    ['JavaScript Enabled', 'Yes (active)'],
    ['Primary Language', navigator.language],
    ['Cookies Enabled', String(navigator.cookieEnabled)],
    ['localStorage Available', (() => { try { return String(typeof window.localStorage !== 'undefined'); } catch { return 'Blocked'; } })()],
    ['IndexedDB Available', String(typeof indexedDB !== 'undefined')],
    ['Service Worker API', String('serviceWorker' in navigator)],
    ['Web Crypto API', String(Boolean(globalThis.crypto?.subtle))],
    ['PDF Viewer Enabled', String(Boolean((navigator as unknown as {pdfViewerEnabled?: boolean}).pdfViewerEnabled))],
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={rows.map(([k, v]) => `${k}: ${v}`).join('\n')}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="px-4 py-3 flex justify-between gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-400">{k}</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">{v}</span>
          </div>
        ))}
      </div>
    </ToolShell>
  );
};

// 330. Battery Status Viewer
const BatteryStatusViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [status, setStatus] = useState<'loading' | 'supported' | 'unsupported'>('loading');
  const [bat, setBat] = useState<{level: number; charging: boolean; chargingTime: number; dischargingTime: number} | null>(null);

  useEffect(() => {
    const nav = navigator as unknown as {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        chargingTime: number;
        dischargingTime: number;
        addEventListener: (ev: string, fn: () => void) => void;
        removeEventListener: (ev: string, fn: () => void) => void;
      }>;
    };
    if (typeof nav.getBattery !== 'function') {
      setStatus('unsupported');
      return;
    }
    let mounted = true;
    let mgr: Awaited<ReturnType<NonNullable<typeof nav.getBattery>>> | null = null;
    const sync = () => {
      if (!mgr || !mounted) return;
      setBat({
        level: Math.round(mgr.level * 100),
        charging: mgr.charging,
        chargingTime: mgr.chargingTime,
        dischargingTime: mgr.dischargingTime,
      });
    };
    nav.getBattery()
      .then((b) => {
        if (!mounted) return;
        mgr = b;
        setStatus('supported');
        sync();
        b.addEventListener('levelchange', sync);
        b.addEventListener('chargingchange', sync);
      })
      .catch(() => {
        if (mounted) setStatus('unsupported');
      });
    return () => {
      mounted = false;
      if (mgr) {
        mgr.removeEventListener('levelchange', sync);
        mgr.removeEventListener('chargingchange', sync);
      }
    };
  }, []);

  const fmtTime = (sec: number) => (!Number.isFinite(sec) ? 'Unavailable / Not charging' : `${Math.round(sec / 60)} min`);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs space-y-3">
        {status === 'supported' && bat ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Battery Level: <strong className="text-lg">{bat.level}%</strong></div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Charging Status: <strong>{bat.charging ? 'Charging' : 'Discharging'}</strong></div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Est. Time to Full: <strong>{fmtTime(bat.chargingTime)}</strong></div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Est. Discharge Time: <strong>{fmtTime(bat.dischargingTime)}</strong></div>
          </div>
        ) : status === 'unsupported' ? (
          <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
            The Battery Status API (<code>navigator.getBattery</code>) is blocked or unsupported in this browser (Firefox/Safari restrict it for anti-fingerprinting privacy).
          </div>
        ) : (
          <div>Checking Battery Status API...</div>
        )}
      </div>
    </ToolShell>
  );
};

// 331. Device Memory Estimator
const DeviceMemoryEstimatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const mem = (navigator as unknown as {deviceMemory?: number}).deviceMemory;
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white">
          {mem ? `~${mem} GiB (browser memory class)` : 'Not exposed by this browser'}
        </div>
        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
          <code>navigator.deviceMemory</code> returns a coarse, privacy-capped power-of-two bucket (typically capped at 8 GiB) rather than exact installed physical RAM. Safari and Firefox omit this API entirely.
        </p>
      </div>
    </ToolShell>
  );
};

// 332. CPU Core Information
const CpuCoreInfoTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const cores = navigator.hardwareConcurrency;
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white">
          {cores ? `${cores} logical processor threads` : 'Not exposed by this browser'}
        </div>
        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
          <code>navigator.hardwareConcurrency</code> reports the browser-permitted number of logical worker threads. It does not expose CPU brand, clock speed, temperature, or physical core count.
        </p>
      </div>
    </ToolShell>
  );
};

// 333. Screen Orientation Viewer
const ScreenOrientationViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const snap = () => ({
    type: window.screen.orientation?.type || (window.innerWidth >= window.innerHeight ? 'landscape-primary' : 'portrait-primary'),
    angle: window.screen.orientation?.angle ?? 0,
    w: window.innerWidth,
    h: window.innerHeight,
  });
  const [info, setInfo] = useState(snap);
  const [history, setHistory] = useState<string[]>([]);

  useEffect(() => {
    const onChg = () => {
      const next = snap();
      setInfo(next);
      setHistory((p) => [`${new Date().toLocaleTimeString()} · ${next.type} (${next.angle}°, ${next.w}×${next.h})`, ...p.slice(0, 9)]);
    };
    window.addEventListener('resize', onChg);
    window.screen.orientation?.addEventListener?.('change', onChg);
    return () => {
      window.removeEventListener('resize', onChg);
      window.screen.orientation?.removeEventListener?.('change', onChg);
    };
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Orientation: <strong>{info.type}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Angle: <strong>{info.angle}°</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Viewport: <strong>{info.w} × {info.h}</strong></div>
        </div>
        <p className="text-slate-600 dark:text-slate-400">
          Rotate your phone/tablet (or resize the browser window) with OS auto-rotate unlocked to observe live orientation changes. Browsers do not permit forcing screen rotation outside fullscreen mode.
        </p>
        {history.length > 0 && (
          <div className="font-mono text-[11px] space-y-1 border-t border-slate-200 dark:border-slate-800 pt-2">
            {history.map((h, i) => <div key={i}>{h}</div>)}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 334. Fullscreen Manager
const FullscreenManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const [isFs, setIsFs] = useState(Boolean(document.fullscreenElement));
  const [err, setErr] = useState('');
  const supported = Boolean(document.fullscreenEnabled);

  useEffect(() => {
    const onChg = () => setIsFs(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChg);
    return () => document.removeEventListener('fullscreenchange', onChg);
  }, []);

  const enterFs = async (target: Element) => {
    setErr('');
    try {
      await target.requestFullscreen();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Fullscreen was blocked by browser or iframe policy.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div ref={panelRef} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="font-mono">Fullscreen API Enabled: <strong>{String(supported)}</strong> · Currently Active: <strong>{String(isFs)}</strong></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => enterFs(document.documentElement)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Enter Page Fullscreen</button>
          <button type="button" onClick={() => panelRef.current && enterFs(panelRef.current)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Fullscreen This Panel</button>
          {isFs && <button type="button" onClick={() => document.exitFullscreen().catch(() => {})} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold">Exit Fullscreen</button>}
        </div>
        {err && <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{err}</div>}
      </div>
    </ToolShell>
  );
};

// 335. Screen Wake Lock
const ScreenWakeLockTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [active, setActive] = useState(false);
  const [autoReacquire, setAutoReacquire] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const sentinelRef = useRef<{release: () => Promise<void>; addEventListener: (ev: string, fn: () => void) => void} | null>(null);
  const supported = 'wakeLock' in navigator;

  const acquire = async () => {
    setStatusMsg('');
    try {
      const wl = (navigator as unknown as {wakeLock: {request: (t: 'screen') => Promise<typeof sentinelRef.current>}}).wakeLock;
      const sent = await wl.request('screen');
      sentinelRef.current = sent;
      setActive(true);
      setStatusMsg('Wake lock active — screen sleep prevented while tab stays visible.');
      sent?.addEventListener('release', () => setActive(false));
    } catch (e) {
      setActive(false);
      setStatusMsg(e instanceof Error ? e.message : 'Wake lock permission rejected.');
    }
  };

  const release = async () => {
    try {
      await sentinelRef.current?.release();
    } finally {
      sentinelRef.current = null;
      setActive(false);
      setStatusMsg('Wake lock released.');
    }
  };

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && autoReacquire && sentinelRef.current && !active) {
        acquire().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      sentinelRef.current?.release().catch(() => {});
    };
  }, [autoReacquire, active]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="font-mono">Wake Lock API Supported: <strong>{String(supported)}</strong> · Status: <strong className={active ? 'text-emerald-600' : ''}>{active ? 'Active' : 'Inactive'}</strong></div>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={autoReacquire} onChange={(e) => setAutoReacquire(e.target.checked)} />
          Automatically reacquire when returning to this tab
        </label>
        <div className="flex gap-2">
          <button type="button" disabled={!supported || active} onClick={acquire} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Enable Wake Lock</button>
          <button type="button" disabled={!active} onClick={release} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-50 font-semibold">Disable Wake Lock</button>
        </div>
        {statusMsg && <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">{statusMsg}</div>}
      </div>
    </ToolShell>
  );
};

// 336. Device Storage Viewer
const DeviceStorageViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [usage, setUsage] = useState<number | null>(null);
  const [quota, setQuota] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  const load = async () => {
    try {
      const est = await navigator.storage?.estimate?.();
      setUsage(est?.usage ?? null);
      setQuota(est?.quota ?? null);
      const p = await navigator.storage?.persisted?.();
      setPersisted(typeof p === 'boolean' ? p : null);
    } catch {
      // Unsupported
    }
  };
  useEffect(() => { load(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          Browser Storage API estimates reflect <strong>origin quota</strong> assigned to this web app, NOT total physical device storage capacity.
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Estimated Origin Usage: <strong>{usage !== null ? formatBytes(usage) : 'Unavailable'}</strong></div>
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Estimated Origin Quota: <strong>{quota !== null ? formatBytes(quota) : 'Unavailable'}</strong></div>
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Persistent Storage: <strong>{persisted === null ? 'Unsupported' : persisted ? 'Granted' : 'Best-effort'}</strong></div>
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              const ok = await navigator.storage?.persist?.();
              setPersisted(Boolean(ok));
            } catch {
              // Ignore
            }
          }}
          className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
        >
          Request Persistent Origin Storage
        </button>
      </div>
    </ToolShell>
  );
};

// 337. Browser Cache Information
const BrowserCacheInfoTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cachesList, setCachesList] = useState<Array<{name: string; count: number}>>([]);
  const [supported, setSupported] = useState(true);

  const inspect = async () => {
    if (typeof caches === 'undefined') { setSupported(false); return; }
    const keys = await caches.keys();
    const out: Array<{name: string; count: number}> = [];
    for (const k of keys) {
      const c = await caches.open(k);
      const reqs = await c.keys();
      out.push({name: k, count: reqs.length});
    }
    setCachesList(out);
  };
  useEffect(() => { inspect(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <p className="text-slate-600 dark:text-slate-400">
          Inspects only the Service Worker / Cache Storage buckets managed by the EVERYTHING origin. Browsers do not expose your complete browser-wide HTTP cache.
        </p>
        {!supported ? (
          <p className="text-amber-600">Cache Storage API unavailable in this context.</p>
        ) : cachesList.length === 0 ? (
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">0 application Cache Storage buckets currently stored (dev or uncached mode).</div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
            {cachesList.map((c) => (
              <div key={c.name} className="py-2 flex justify-between">
                <span>{c.name}</span>
                <strong>{c.count} cached entries</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 338. PWA Installation Status
const PwaInstallStatusTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as {standalone?: boolean}).standalone === true;
  const swSupported = 'serviceWorker' in navigator;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Running Mode: <strong>{standalone ? 'Installed PWA (Standalone)' : 'Browser Tab Mode'}</strong></div>
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Service Worker API: <strong>{swSupported ? 'Supported' : 'Unsupported'}</strong></div>
        </div>
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 space-y-1 leading-relaxed">
          <div className="font-bold">How to install as a PWA:</div>
          <div>• Chrome / Edge Desktop: Click the install icon in the address bar or Menu → Install EVERYTHING.</div>
          <div>• Android Chrome: Tap Menu (⋮) → Install app / Add to Home screen.</div>
          <div>• iOS Safari: Tap Share → Add to Home Screen.</div>
        </div>
      </div>
    </ToolShell>
  );
};

// 339. PWA Update Checker
const PwaUpdateCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [status, setStatus] = useState('Click "Check for App Update" to inspect active Service Worker registration.');
  const [waitingSw, setWaitingSw] = useState<ServiceWorker | null>(null);

  const checkUpdate = async () => {
    if (!('serviceWorker' in navigator)) {
      setStatus('Service Workers are not supported in this browser.');
      return;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        setStatus('No active Service Worker registration found (normal in development server mode).');
        return;
      }
      await reg.update();
      if (reg.waiting) {
        setWaitingSw(reg.waiting);
        setStatus('A new application version is downloaded and waiting. Confirm reload below when ready.');
      } else if (reg.installing) {
        setStatus('A Service Worker update is currently installing in the background...');
      } else {
        setStatus('No newer waiting Service Worker detected; current registration is up to date.');
      }
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Service Worker update check failed.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <button type="button" onClick={checkUpdate} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Check for App Update</button>
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">{status}</div>
        {waitingSw && (
          <button
            type="button"
            onClick={() => {
              waitingSw.postMessage({type: 'SKIP_WAITING'});
              window.location.reload();
            }}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold"
          >
            Confirm & Reload to Activate Update
          </button>
        )}
      </div>
    </ToolShell>
  );
};

// 340. Clipboard Tester
const ClipboardTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sample, setSample] = useState('EVERYTHING clipboard verification sample');
  const [pasted, setPasted] = useState('');
  const [msg, setMsg] = useState('');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="font-mono">
          Write API: <strong>{typeof navigator.clipboard?.writeText === 'function' ? 'Supported' : 'Unsupported'}</strong> · Read API: <strong>{typeof navigator.clipboard?.readText === 'function' ? 'Supported (permission-gated)' : 'Unsupported'}</strong>
        </div>
        <input value={sample} onChange={(e) => setSample(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(sample);
                setMsg('Copied test string to clipboard.');
              } catch {
                setMsg('Clipboard write was denied or unsupported.');
              }
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
          >
            Copy Test Text
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                const txt = await navigator.clipboard.readText();
                setPasted(txt);
                setMsg(`Read ${txt.length} characters from clipboard.`);
              } catch {
                setMsg('Clipboard read permission was denied or blocked by browser policy.');
              }
            }}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
          >
            Paste on Explicit Click
          </button>
        </div>
        {msg && <div className="font-mono text-slate-600 dark:text-slate-400">{msg}</div>}
        {pasted && <textarea readOnly value={pasted} rows={3} className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />}
      </div>
    </ToolShell>
  );
};

// 341. Vibration Tester
const VibrationTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [patternStr, setPatternStr] = useState('100, 60, 200');
  const [msg, setMsg] = useState('');
  const supported = typeof navigator !== 'undefined' && 'vibrate' in navigator;

  const fire = (pattern: number | number[]) => {
    if (!supported) {
      setMsg('navigator.vibrate is not supported in this browser (unavailable on desktop/iOS Safari).');
      return;
    }
    const ok = navigator.vibrate(pattern);
    setMsg(ok ? `Triggered vibration pattern: ${JSON.stringify(pattern)}` : 'Vibration call returned false (blocked or no vibrator motor).');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="font-mono">Vibration API Present: <strong>{String(supported)}</strong></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => fire(80)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Short Pulse (80ms)</button>
          <button type="button" onClick={() => fire(450)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Long Pulse (450ms)</button>
          <button type="button" onClick={() => fire(0)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Stop Vibration</button>
        </div>
        <div className="flex gap-2">
          <input value={patternStr} onChange={(e) => setPatternStr(e.target.value)} placeholder="ms comma pattern e.g. 100,50,200" className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button
            type="button"
            onClick={() => {
              const nums = patternStr.split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n) && n >= 0 && n <= 5000);
              if (nums.length) fire(nums);
            }}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold"
          >
            Run Custom Pattern
          </button>
        </div>
        {msg && <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">{msg}</div>}
      </div>
    </ToolShell>
  );
};

// 342. Device Camera Test
const DeviceCameraTestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [active, setActive] = useState(false);
  const [err, setErr] = useState('');

  const stopPreview = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
  };

  useEffect(() => () => stopPreview(), []);

  const startPreview = async (deviceId?: string) => {
    setErr('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setErr('Camera MediaDevices API is unavailable in this browser context.');
      return;
    }
    stopPreview();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: deviceId ? {deviceId: {exact: deviceId}} : {facingMode: 'environment'},
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setActive(true);
      const list = await navigator.mediaDevices.enumerateDevices();
      const cams = list.filter((d) => d.kind === 'videoinput');
      setDevices(cams);
      if (!selectedId && cams[0]) setSelectedId(cams[0].deviceId);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Camera permission was denied.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => startPreview(selectedId || undefined)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Start Camera Preview</button>
          <button type="button" onClick={stopPreview} disabled={!active} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-50 font-semibold">Stop Preview</button>
          {devices.length > 0 && (
            <select value={selectedId} onChange={(e) => { setSelectedId(e.target.value); if (active) startPreview(e.target.value); }} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
            </select>
          )}
        </div>
        {err && <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{err}</div>}
        <video ref={videoRef} playsInline muted className="w-full max-h-72 rounded-xl bg-slate-950 object-contain border border-slate-800" />
        <p className="text-slate-500">Frames remain strictly in live preview memory; nothing is saved or uploaded.</p>
      </div>
    </ToolShell>
  );
};

// 343. Microphone Test
const MicrophoneTestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [active, setActive] = useState(false);
  const [levelPct, setLevelPct] = useState(0);
  const [mics, setMics] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);

  const stopMic = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setActive(false);
    setLevelPct(0);
  };

  useEffect(() => () => stopMic(), []);

  const startMic = async () => {
    setErr('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setErr('Microphone MediaDevices API unavailable.');
      return;
    }
    stopMic();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true, video: false});
      streamRef.current = stream;
      const list = await navigator.mediaDevices.enumerateDevices();
      setMics(list.filter((d) => d.kind === 'audioinput').map((d, i) => d.label || `Microphone ${i + 1}`));
      const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new AudioCtx();
      ctxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      setActive(true);

      const meter = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i] - 128));
        setLevelPct(Math.min(100, Math.round((peak / 64) * 100)));
        rafRef.current = requestAnimationFrame(meter);
      };
      meter();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Microphone access denied.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex gap-2">
          <button type="button" onClick={startMic} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Test Microphone</button>
          <button type="button" onClick={stopMic} disabled={!active} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-50 font-semibold">Stop</button>
        </div>
        {err && <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{err}</div>}
        <div className="space-y-1">
          <div className="font-mono">Input Level Meter: <strong>{levelPct}%</strong></div>
          <div className="h-4 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-emerald-500 transition-all duration-75" style={{width: `${levelPct}%`}} />
          </div>
        </div>
        {mics.length > 0 && <div className="font-mono text-slate-500">Accessible Microphones: {mics.join(' · ')}</div>}
        <p className="text-slate-500">Live audio levels are analyzed locally in memory only — no recording or transmission occurs.</p>
      </div>
    </ToolShell>
  );
};

// 344. Speaker Output Test
const SpeakerOutputTestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [freq, setFreq] = useState(440);
  const [volume, setVolume] = useState(0.2);
  const [wave, setWave] = useState<'sine' | 'triangle' | 'square'>('sine');
  const [playing, setPlaying] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  const stop = () => {
    try { oscRef.current?.stop(); } catch { /* ignore */ }
    ctxRef.current?.close().catch(() => {});
    oscRef.current = null;
    ctxRef.current = null;
    gainRef.current = null;
    setPlaying(false);
  };
  useEffect(() => () => stop(), []);

  const start = () => {
    stop();
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    gain.gain.value = volume;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    ctxRef.current = ctx;
    oscRef.current = osc;
    gainRef.current = gain;
    setPlaying(true);
  };

  useEffect(() => {
    if (oscRef.current) oscRef.current.frequency.value = freq;
    if (oscRef.current) oscRef.current.type = wave;
    if (gainRef.current) gainRef.current.gain.value = volume;
  }, [freq, wave, volume]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div><label className="font-semibold">Frequency: {freq} Hz</label><input type="range" min={100} max={4000} value={freq} onChange={(e) => setFreq(Number(e.target.value))} className="w-full mt-2" /></div>
          <div><label className="font-semibold">Gain: {Math.round(volume * 100)}%</label><input type="range" min={0.02} max={0.8} step={0.02} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="w-full mt-2" /></div>
          <div>
            <label className="font-semibold">Waveform</label>
            <select value={wave} onChange={(e) => setWave(e.target.value as typeof wave)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="sine">Sine (pure tone)</option>
              <option value="triangle">Triangle</option>
              <option value="square">Square</option>
            </select>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={playing ? stop : start} className={`px-5 py-2 rounded-lg text-white font-semibold ${playing ? 'bg-rose-600' : 'bg-blue-600'}`}>
            {playing ? 'Stop Test Tone' : 'Play Test Tone'}
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

// 345. Touchscreen Test
const TouchscreenTestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [touches, setTouches] = useState<Array<{id: number; x: number; y: number; type: string}>>([]);
  const [lastEvent, setLastEvent] = useState('Touch or tap inside the test surface below.');
  const padRef = useRef<HTMLDivElement>(null);

  const readPointers = (e: React.TouchEvent<HTMLDivElement>) => {
    const rect = padRef.current?.getBoundingClientRect();
    const list = Array.from(e.touches).map((t) => ({
      id: t.identifier,
      x: Math.round(t.clientX - (rect?.left || 0)),
      y: Math.round(t.clientY - (rect?.top || 0)),
      type: e.type,
    }));
    setTouches(list);
    setLastEvent(`${e.type} · ${list.length} active touch point(s)`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <div className="font-mono">Max Touch Points Reported: <strong>{navigator.maxTouchPoints}</strong> · {lastEvent}</div>
        <div
          ref={padRef}
          onTouchStart={readPointers}
          onTouchMove={readPointers}
          onTouchEnd={readPointers}
          onPointerDown={(e) => setLastEvent(`Pointer ${e.pointerType} down @ (${Math.round(e.nativeEvent.offsetX)}, ${Math.round(e.nativeEvent.offsetY)})`)}
          className="relative h-60 rounded-xl border-2 border-dashed border-blue-400 dark:border-blue-800 bg-slate-50 dark:bg-slate-950 touch-none select-none overflow-hidden flex items-center justify-center text-slate-400"
        >
          <span>Touch / Multi-Touch Surface</span>
          {touches.map((t) => (
            <div key={t.id} style={{left: t.x - 18, top: t.y - 18}} className="absolute w-9 h-9 rounded-full bg-blue-600/30 border-2 border-blue-600 flex items-center justify-center font-mono text-[10px] font-bold text-blue-900 dark:text-blue-100">
              {t.id}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 346. Pointer and Mouse Test
const PointerMouseTestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [info, setInfo] = useState({x: 0, y: 0, pointerType: '—', button: '—', event: 'Move or click inside the box'});
  const [clicks, setClicks] = useState(0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Coords: <strong>{info.x}, {info.y}</strong></div>
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Pointer Type: <strong>{info.pointerType}</strong></div>
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Button: <strong>{info.button}</strong></div>
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Click Count: <strong>{clicks}</strong></div>
        </div>
        <div className="font-mono text-slate-500">Hover supported: <strong>{String(window.matchMedia('(hover: hover)').matches)}</strong> · Fine pointer: <strong>{String(window.matchMedia('(pointer: fine)').matches)}</strong></div>
        <div
          onPointerMove={(e) => setInfo((p) => ({...p, x: Math.round(e.nativeEvent.offsetX), y: Math.round(e.nativeEvent.offsetY), pointerType: e.pointerType, event: 'pointermove'}))}
          onPointerDown={(e) => { setClicks((c) => c + 1); setInfo({x: Math.round(e.nativeEvent.offsetX), y: Math.round(e.nativeEvent.offsetY), pointerType: e.pointerType, button: String(e.button), event: 'pointerdown'}); }}
          onContextMenu={(e) => e.preventDefault()}
          className="h-48 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-center font-mono text-slate-500 select-none"
        >
          {info.event}
        </div>
      </div>
    </ToolShell>
  );
};

// 347. Sensor Availability Checker
const SensorAvailabilityCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [motionTestMsg, setMotionTestMsg] = useState('');
  const winAny = window as unknown as Record<string, unknown>;
  const apis = [
    ['DeviceMotionEvent', 'ondevicemotion' in window || 'DeviceMotionEvent' in window],
    ['DeviceOrientationEvent', 'ondeviceorientation' in window || 'DeviceOrientationEvent' in window],
    ['Accelerometer (Generic Sensor API)', typeof winAny.Accelerometer === 'function'],
    ['Gyroscope (Generic Sensor API)', typeof winAny.Gyroscope === 'function'],
    ['Magnetometer (Generic Sensor API)', typeof winAny.Magnetometer === 'function'],
    ['AmbientLightSensor', typeof winAny.AmbientLightSensor === 'function'],
    ['AbsoluteOrientationSensor', typeof winAny.AbsoluteOrientationSensor === 'function'],
  ] as const;

  const requestMotionPermission = async () => {
    const dm = DeviceMotionEvent as unknown as {requestPermission?: () => Promise<string>};
    if (typeof dm?.requestPermission === 'function') {
      try {
        const res = await dm.requestPermission();
        setMotionTestMsg(`iOS/Safari motion permission result: ${res}`);
      } catch {
        setMotionTestMsg('Motion permission request was blocked or cancelled.');
      }
    } else {
      setMotionTestMsg('No explicit DeviceMotionEvent.requestPermission() gate on this browser; sensors depend on hardware presence.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
          {apis.map(([name, ok]) => (
            <div key={name} className="py-2 flex justify-between">
              <span>{name}</span>
              <strong className={ok ? 'text-emerald-600' : 'text-slate-500'}>{ok ? 'API Exposed' : 'Unsupported'}</strong>
            </div>
          ))}
        </div>
        <button type="button" onClick={requestMotionPermission} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
          Check / Request Motion Sensor Permission
        </button>
        {motionTestMsg && <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">{motionTestMsg}</div>}
      </div>
    </ToolShell>
  );
};

// 348. Network Information Viewer
const NetworkInfoViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const conn = (navigator as unknown as {connection?: {effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean; addEventListener?: (e: string, f: () => void) => void; removeEventListener?: (e: string, f: () => void) => void}}).connection;
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!conn?.addEventListener) return;
    const fn = () => setTick((t) => t + 1);
    conn.addEventListener('change', fn);
    return () => conn.removeEventListener?.('change', fn);
  }, [conn]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          Values come from the browser's <code>navigator.connection</code> heuristics and are <strong>estimates</strong>, not live measured throughput. Use Tool #351 for real speed measurements.
        </div>
        {conn ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Effective Type: <strong>{conn.effectiveType || 'Unavailable'}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Downlink Estimate: <strong>{conn.downlink !== undefined ? `${conn.downlink} Mbps` : 'Unavailable'}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">RTT Estimate: <strong>{conn.rtt !== undefined ? `${conn.rtt} ms` : 'Unavailable'}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Save-Data: <strong>{conn.saveData ? 'Enabled' : 'Off'}</strong></div>
          </div>
        ) : (
          <p className="font-mono text-slate-500">Network Information API is not exposed in this browser (Safari/Firefox omit it).</p>
        )}
      </div>
    </ToolShell>
  );
};

// 349. Browser Permission Status Viewer
const BrowserPermissionStatusTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [results, setResults] = useState<Array<{name: string; state: string}>>([]);

  const refresh = async () => {
    const names = ['camera', 'microphone', 'notifications', 'geolocation', 'clipboard-read', 'clipboard-write', 'persistent-storage'];
    if (!navigator.permissions?.query) {
      setResults(names.map((name) => ({name, state: 'Permissions API unsupported'})));
      return;
    }
    const out: Array<{name: string; state: string}> = [];
    for (const name of names) {
      try {
        const res = await navigator.permissions.query({name: name as PermissionName});
        out.push({name, state: res.state});
      } catch {
        out.push({name, state: 'Unsupported query in this browser'});
      }
    }
    setResults(out);
  };
  useEffect(() => { refresh(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex justify-between items-center">
          <span className="text-slate-600 dark:text-slate-400">Read-only inspection via Permissions API (changes must be made in browser site settings).</span>
          <button type="button" onClick={refresh} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Refresh</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
          {results.map((r) => (
            <div key={r.name} className="py-2 flex justify-between">
              <span>{r.name}</span>
              <strong className={r.state === 'granted' ? 'text-emerald-600' : r.state === 'denied' ? 'text-rose-600' : 'text-slate-600 dark:text-slate-300'}>{r.state}</strong>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 350. Device Compatibility Report
const DeviceCompatibilityReportTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const checks: Array<{capability: string; status: 'Supported' | 'Unsupported' | 'Unknown'; detail: string}> = [
    {capability: 'PWA Standalone Support', status: typeof window.matchMedia === 'function' ? 'Supported' : 'Unknown', detail: window.matchMedia('(display-mode: standalone)').matches ? 'Running standalone' : 'Running in browser mode'},
    {capability: 'Service Workers', status: 'serviceWorker' in navigator ? 'Supported' : 'Unsupported', detail: 'serviceWorker' in navigator ? 'navigator.serviceWorker available' : 'Unavailable'},
    {capability: 'IndexedDB', status: typeof indexedDB !== 'undefined' ? 'Supported' : 'Unsupported', detail: typeof indexedDB !== 'undefined' ? 'Local database ready' : 'Unavailable'},
    {capability: 'Web Crypto', status: globalThis.crypto?.subtle ? 'Supported' : 'Unsupported', detail: globalThis.crypto?.subtle ? 'SubtleCrypto + CSPRNG active' : 'Requires HTTPS / secure context'},
    {capability: 'Camera API', status: typeof navigator.mediaDevices?.getUserMedia === 'function' ? 'Supported' : 'Unsupported', detail: 'Requires user permission on click'},
    {capability: 'Microphone API', status: typeof navigator.mediaDevices?.getUserMedia === 'function' ? 'Supported' : 'Unsupported', detail: 'Requires user permission on click'},
    {capability: 'Clipboard API', status: navigator.clipboard ? 'Supported' : 'Unsupported', detail: typeof navigator.clipboard?.readText === 'function' ? 'Read + Write exposed' : 'Limited / unsupported'},
    {capability: 'Notifications API', status: typeof Notification !== 'undefined' ? 'Supported' : 'Unsupported', detail: typeof Notification !== 'undefined' ? `Current permission: ${Notification.permission}` : 'Unavailable'},
    {capability: 'File APIs', status: typeof FileReader !== 'undefined' && typeof Blob !== 'undefined' ? 'Supported' : 'Unsupported', detail: 'showOpenFilePicker' in window ? 'File System Access API + File picker' : 'Standard <input type="file"> picker'},
    {capability: 'Web Audio API', status: typeof AudioContext !== 'undefined' || 'webkitAudioContext' in window ? 'Supported' : 'Unsupported', detail: 'Local audio synthesis available'},
    {capability: 'WebAssembly', status: typeof WebAssembly === 'object' ? 'Supported' : 'Unsupported', detail: typeof WebAssembly === 'object' ? 'WASM runtime present' : 'Unavailable'},
    {capability: 'Fullscreen API', status: document.fullscreenEnabled ? 'Supported' : 'Unsupported', detail: document.fullscreenEnabled ? 'requestFullscreen enabled' : 'Restricted or unsupported'},
    {capability: 'Screen Wake Lock', status: 'wakeLock' in navigator ? 'Supported' : 'Unsupported', detail: 'wakeLock' in navigator ? 'Screen wake lock exposed' : 'Unavailable'},
  ];

  const reportJson = JSON.stringify({generatedAt: new Date().toISOString(), userAgent: navigator.userAgent, checks}, null, 2);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={reportJson}>
      <div className="space-y-3 text-xs">
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => downloadText(reportJson, 'device-compatibility-report.json', 'application/json')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            Download JSON Report
          </button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {checks.map((c) => (
            <div key={c.capability} className="px-4 py-3 flex flex-wrap justify-between gap-2 items-center">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">{c.capability}</div>
                <div className="text-slate-500 font-mono text-[11px]">{c.detail}</div>
              </div>
              <span className={`px-2.5 py-0.5 rounded font-mono font-bold ${c.status === 'Supported' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                {c.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch04Suite13Tool(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b4-326': return <DeviceInfoViewerTool {...props} />;
    case 'b4-327': return <ScreenResolutionTool {...props} />;
    case 'b4-328': return <ConnectionStatusTool {...props} />;
    case 'b4-329': return <BrowserInfoViewerTool {...props} />;
    case 'b4-330': return <BatteryStatusViewerTool {...props} />;
    case 'b4-331': return <DeviceMemoryEstimatorTool {...props} />;
    case 'b4-332': return <CpuCoreInfoTool {...props} />;
    case 'b4-333': return <ScreenOrientationViewerTool {...props} />;
    case 'b4-334': return <FullscreenManagerTool {...props} />;
    case 'b4-335': return <ScreenWakeLockTool {...props} />;
    case 'b4-336': return <DeviceStorageViewerTool {...props} />;
    case 'b4-337': return <BrowserCacheInfoTool {...props} />;
    case 'b4-338': return <PwaInstallStatusTool {...props} />;
    case 'b4-339': return <PwaUpdateCheckerTool {...props} />;
    case 'b4-340': return <ClipboardTesterTool {...props} />;
    case 'b4-341': return <VibrationTesterTool {...props} />;
    case 'b4-342': return <DeviceCameraTestTool {...props} />;
    case 'b4-343': return <MicrophoneTestTool {...props} />;
    case 'b4-344': return <SpeakerOutputTestTool {...props} />;
    case 'b4-345': return <TouchscreenTestTool {...props} />;
    case 'b4-346': return <PointerMouseTestTool {...props} />;
    case 'b4-347': return <SensorAvailabilityCheckerTool {...props} />;
    case 'b4-348': return <NetworkInfoViewerTool {...props} />;
    case 'b4-349': return <BrowserPermissionStatusTool {...props} />;
    case 'b4-350': return <DeviceCompatibilityReportTool {...props} />;
    default: return null;
  }
}
