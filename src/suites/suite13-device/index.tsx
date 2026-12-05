import React, {useEffect, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch04Suite13Tool} from './batch04Device';
import {renderBatch10DevicePartA} from './batch10DevicePartA';
import {renderBatch10DevicePartB} from './batch10DevicePartB';
import {renderBatch11PhonePartA} from './batch11PhonePartA';
import {renderBatch11PhonePartB} from './batch11PhonePartB';

const DeviceSysInfoTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [battery, setBattery] = useState<{level: number; charging: boolean} | null>(null);
  const [quota, setQuota] = useState<{usage: number; quota: number} | null>(null);

  useEffect(() => {
    const nav = navigator as unknown as {getBattery?: () => Promise<{level: number; charging: boolean}>};
    nav.getBattery?.().then((b) => setBattery({level: Math.round(b.level * 100), charging: b.charging})).catch(() => {});
    navigator.storage?.estimate?.().then((e) => setQuota({usage: e.usage || 0, quota: e.quota || 0})).catch(() => {});
  }, []);

  const navConn = (navigator as unknown as {connection?: {effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean}}).connection;
  const rows = [
    ['Platform / OS', navigator.platform || 'Unavailable'],
    ['User Agent', navigator.userAgent],
    ['CPU Logical Cores', String(navigator.hardwareConcurrency || 'Unavailable')],
    ['Device Memory Estimate', (navigator as unknown as {deviceMemory?: number}).deviceMemory ? `~${(navigator as unknown as {deviceMemory?: number}).deviceMemory} GB (capped by browser)` : 'Not exposed by browser'],
    ['Viewport / Screen', `${window.innerWidth}×${window.innerHeight} CSS px · Screen ${window.screen.width}×${window.screen.height} · DPR ${window.devicePixelRatio}`],
    ['Color Gamut / Touch', `${window.matchMedia('(color-gamut: p3)').matches ? 'Display-P3' : 'sRGB'} · Max Touch Points: ${navigator.maxTouchPoints}`],
    ['Network Information', navConn ? `${navConn.effectiveType || '?'} · Downlink ${navConn.downlink ?? '?'} Mbps · RTT ${navConn.rtt ?? '?'}ms · Save-Data ${navConn.saveData ? 'On' : 'Off'}` : 'Not exposed by this browser'],
    ['Web Bluetooth API', 'bluetooth' in navigator ? 'Supported in browser (pairing requires user prompt)' : 'Not supported in this browser'],
    ['Battery API', battery ? `${battery.level}% (${battery.charging ? 'Charging' : 'Discharging'})` : 'Not exposed by this browser'],
    ['Browser Storage Quota', quota ? `${formatBytes(quota.usage)} used of ${formatBytes(quota.quota)}` : 'Unavailable'],
    ['Session Uptime', `${Math.round(performance.now() / 1000)}s since page load`],
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Displays only genuine hardware and browser values exposed by standard Web APIs. Browsers intentionally cap or omit exact RAM, serial numbers, and thermal metrics for privacy.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="px-4 py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
            <span className="font-semibold text-slate-600 dark:text-slate-400">{k}</span>
            <span className="font-mono text-slate-900 dark:text-white break-all sm:text-right">{v}</span>
          </div>
        ))}
      </div>
    </ToolShell>
  );
};

const DeviceSensorsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [motion, setMotion] = useState<{ax: number; ay: number; az: number} | null>(null);
  const [orient, setOrient] = useState<{alpha: number; beta: number; gamma: number} | null>(null);
  const [active, setActive] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!active) return;
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (a) setMotion({ax: a.x || 0, ay: a.y || 0, az: a.z || 0});
    };
    const onOrient = (e: DeviceOrientationEvent) => {
      setOrient({alpha: e.alpha || 0, beta: e.beta || 0, gamma: e.gamma || 0});
    };
    window.addEventListener('devicemotion', onMotion);
    window.addEventListener('deviceorientation', onOrient);
    return () => {
      window.removeEventListener('devicemotion', onMotion);
      window.removeEventListener('deviceorientation', onOrient);
    };
  }, [active]);

  const startSensors = async () => {
    setMsg('');
    const dm = DeviceMotionEvent as unknown as {requestPermission?: () => Promise<string>};
    if (typeof dm.requestPermission === 'function') {
      try {
        const res = await dm.requestPermission();
        if (res !== 'granted') { setMsg('Motion sensor permission denied.'); return; }
      } catch {
        setMsg('Motion permission prompt failed.');
        return;
      }
    }
    setActive(true);
    setMsg('Listening for device motion & orientation events (requires mobile hardware sensors).');
  };

  const winAny = window as unknown as Record<string, unknown>;
  const genericSensors = ['AmbientLightSensor', 'Magnetometer', 'Gyroscope', 'Accelerometer'].map(
    (k) => `${k}: ${typeof winAny[k] === 'function' ? 'Available' : 'Unavailable'}`
  );
  const bx = orient ? Math.max(-36, Math.min(36, orient.gamma * 0.8)) : 0;
  const by = orient ? Math.max(-36, Math.min(36, orient.beta * 0.8)) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <button type="button" onClick={startSensors} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">
          {active ? 'Sensors Active' : 'Enable Motion & Orientation Sensors'}
        </button>
        {msg && <p className="text-xs text-slate-500">{msg}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-slate-500">Accelerometer (with gravity)</div>
            <div>{motion ? `X: ${motion.ax.toFixed(2)} · Y: ${motion.ay.toFixed(2)} · Z: ${motion.az.toFixed(2)} m/s²` : 'No sensor events received yet'}</div>
            <div className="text-[11px] text-slate-500 pt-1">{genericSensors.join(' · ')}</div>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-slate-500">Compass Dial & 2D Spirit Bubble Level</div>
            <div>{orient ? `Heading α: ${orient.alpha.toFixed(1)}° · Pitch β: ${orient.beta.toFixed(1)}° · Roll γ: ${orient.gamma.toFixed(1)}°` : 'No orientation events received yet'}</div>
            <div className="flex items-center gap-6">
              <svg width="88" height="88" viewBox="0 0 88 88" className="shrink-0">
                <circle cx="44" cy="44" r="40" fill="none" stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeWidth="2" />
                <text x="44" y="14" textAnchor="middle" fontSize="9" fill="currentColor" className="text-slate-500">N</text>
                <g transform={`rotate(${-(orient?.alpha || 0)} 44 44)`}>
                  <polygon points="44,12 49,44 39,44" fill="#ef4444" />
                  <polygon points="44,76 49,44 39,44" fill="#94a3b8" />
                </g>
              </svg>
              <svg width="88" height="88" viewBox="0 0 88 88" className="shrink-0">
                <circle cx="44" cy="44" r="40" fill="none" stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeWidth="2" />
                <circle cx="44" cy="44" r="10" fill="none" stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeWidth="1" />
                <circle cx={44 + bx} cy={44 + by} r="8" fill="#10b981" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const DeviceControlsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [screenFlash, setScreenFlash] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [torchStream, setTorchStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState('');

  useEffect(() => () => { torchStream?.getTracks().forEach((t) => t.stop()); }, [torchStream]);

  const vibrate = (pattern: number[]) => {
    if ('vibrate' in navigator) {
      navigator.vibrate(pattern);
      setStatus(`Triggered vibration pattern: [${pattern.join(', ')}] ms`);
    } else {
      setStatus('Vibration API is not supported on this device/browser.');
    }
  };

  const toggleTorch = async () => {
    if (torchOn && torchStream) {
      torchStream.getTracks().forEach((t) => t.stop());
      setTorchStream(null);
      setTorchOn(false);
      setStatus('Camera torch turned off.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}});
      const track = stream.getVideoTracks()[0];
      const caps = (track.getCapabilities?.() || {}) as {torch?: boolean};
      if (!caps.torch) {
        stream.getTracks().forEach((t) => t.stop());
        setStatus('Hardware camera torch is not supported on this device/browser. Use Screen Flashlight instead.');
        return;
      }
      await track.applyConstraints({advanced: [{torch: true} as MediaTrackConstraintSet]});
      setTorchStream(stream);
      setTorchOn(true);
      setStatus('Hardware camera torch enabled.');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Camera permission denied or torch unavailable.');
    }
  };

  const nativeShare = async () => {
    if (!('share' in navigator)) {
      setStatus('Web Share API (navigator.share) is not supported in this browser.');
      return;
    }
    try {
      await navigator.share({title: 'EVERYTHING Utility App', text: 'Offline-first utility suite', url: window.location.href});
      setStatus('Shared via system share sheet.');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Share cancelled.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          <button type="button" onClick={() => vibrate([120])} className="px-3.5 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium">Vibrate Pulse (120ms)</button>
          <button type="button" onClick={() => vibrate([100, 80, 100, 80, 300])} className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Vibrate Pattern</button>
          <button type="button" onClick={toggleTorch} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-medium">{torchOn ? 'Turn Torch Off' : 'Hardware Torch Toggle'}</button>
          <button type="button" onClick={() => setScreenFlash(true)} className="px-3.5 py-2 rounded-lg bg-amber-500 text-white font-medium">Screen Flashlight Overlay</button>
          <button type="button" onClick={nativeShare} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Test Native Share Sheet</button>
        </div>
        {status && <p className="text-xs font-mono text-slate-500">{status}</p>}
        {screenFlash && (
          <div onClick={() => setScreenFlash(false)} className="fixed inset-0 z-50 bg-white flex items-center justify-center cursor-pointer">
            <span className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold">Tap anywhere to close Screen Flashlight</span>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const ANDROID_SETTINGS_GUIDE = [
  {title: 'Screen Brightness & Adaptive Display', path: 'Settings → Display → Brightness level', note: 'PWAs cannot write Android WRITE_SETTINGS; adjust slider or Quick Settings shade.'},
  {title: 'Screen Timeout & Always-On', path: 'Settings → Display → Screen timeout', note: 'Browsers may request temporary Screen Wake Lock only while active foreground tab.'},
  {title: 'Media, Ring & Alarm Volume', path: 'Settings → Sound & vibration', note: 'Hardware volume rockers and Android OS mixer control physical speaker levels.'},
  {title: 'Default Apps & Link Handlers', path: 'Settings → Apps → Default apps', note: 'Configure default browser, PDF viewer, SMS, and dialer directly in Android OS.'},
  {title: 'App Details, Battery & Notifications', path: 'Settings → Apps → Browser / PWA → App info', note: 'Inspect battery optimization, cache size, and OS push notification channels.'},
  {title: 'Storage & Photo Picker Scope', path: 'Settings → Privacy → Permission manager → Files & media', note: 'Prefer Android scoped Photo Picker and webkitdirectory grants over full storage.'},
] as const;

const AndroidDirectoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [folderStats, setFolderStats] = useState<{count: number; bytes: number} | null>(null);
  const diag = {
    exportedAt: new Date().toISOString(),
    userAgent: navigator.userAgent,
    online: navigator.onLine,
    cores: navigator.hardwareConcurrency,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    standalonePwa: window.matchMedia('(display-mode: standalone)').matches,
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs leading-relaxed">
        <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">
          <strong>Native Android Boundary:</strong> Web browsers and PWAs cannot silently modify OS brightness, screen timeout, system volume, Wi-Fi toggles, or default handlers. Below are exact Android Settings paths alongside real browser-permitted diagnostics.
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ANDROID_SETTINGS_GUIDE.map((item) => (
            <div key={item.title} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-bold text-slate-900 dark:text-white">{item.title}</div>
              <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400">{item.path}</div>
              <div className="text-slate-600 dark:text-slate-400">{item.note}</div>
            </div>
          ))}
        </div>
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="font-semibold">Scoped Folder Picker Test (webkitdirectory)</div>
          <input
            type="file"
            {...({webkitdirectory: ''} as Record<string, string>)}
            multiple
            onChange={(e) => {
              const list = Array.from(e.target.files || []);
              setFolderStats({count: list.length, bytes: list.reduce((s, f) => s + f.size, 0)});
            }}
          />
          {folderStats && <div className="font-mono">Selected folder: <strong>{folderStats.count}</strong> files · <strong>{formatBytes(folderStats.bytes)}</strong></div>}
        </div>
        <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono overflow-x-auto">
          {JSON.stringify(diag, null, 2)}
        </pre>
        <button type="button" onClick={() => downloadText(JSON.stringify(diag, null, 2), 'device-diagnostics.json', 'application/json')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
          Export Real Diagnostics JSON
        </button>
      </div>
    </ToolShell>
  );
};

const Suite13View: React.FC<ToolComponentProps> = (props) => {
  const b11 = renderBatch11PhonePartA(props) ?? renderBatch11PhonePartB(props);
  if (b11) return b11;
  const b10a = renderBatch10DevicePartA(props);
  if (b10a) return b10a;
  const b10b = renderBatch10DevicePartB(props);
  if (b10b) return b10b;
  const b4 = renderBatch04Suite13Tool(props);
  if (b4) return b4;
  switch (props.tool.componentKey) {
    case 's13-info': return <DeviceSysInfoTool {...props} />;
    case 's13-sensors': return <DeviceSensorsTool {...props} />;
    case 's13-controls': return <DeviceControlsTool {...props} />;
    case 's13-android': return <AndroidDirectoryTool {...props} />;
    default: return <DeviceSysInfoTool {...props} />;
  }
};

export default Suite13View;
