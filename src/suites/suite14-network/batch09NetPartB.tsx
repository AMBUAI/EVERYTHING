import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, fetchWithTimeout, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  lookupMacVendor,
  OUI_DATASET_VERSION,
  validateDomainSyntax,
  validateWebhookUrl,
} from './batch09NetEngines';
import {parseUserAgentBestEffort, PORT_DATABASE} from './networkEngines';

function genId(prefix: string): string {
  const arr = new Uint32Array(2);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100';
const btnPrimaryCls =
  'h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40';
const btnGhostCls =
  'h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800';

// #864 MAC Address Vendor Reference (OFFLINE)
const MacVendorReferenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('B8:27:EB:11:22:33');
  const res = useMemo(() => lookupMacVendor(input), [input]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap justify-between gap-2 text-slate-500">
          <span>Enter a full MAC address or 6-hex-character OUI prefix.</span>
          <span className="font-mono">{OUI_DATASET_VERSION}</span>
        </div>
        <input value={input} onChange={(e) => setInput(e.target.value)} className={`${inputCls} font-mono`} />
        {res.ok ? (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 font-mono space-y-1">
            <div>OUI Prefix: <strong>{res.prefix}</strong></div>
            <div className="font-sans text-sm">Vendor / Organisation: <strong className={res.matched ? 'text-emerald-600' : 'text-amber-600'}>{res.vendor}</strong></div>
            <div className="font-sans text-slate-500">Administration Bit: {res.locallyAdministered ? 'Locally Administered / Randomized' : 'Universally Administered (OUI)'}</div>
          </div>
        ) : <div className="text-rose-600">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #865 Port Number Reference (OFFLINE)
const PortNumberReferenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [query, setQuery] = useState('');
  const [proto, setProto] = useState<'ALL' | 'TCP' | 'UDP' | 'TCP/UDP'>('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PORT_DATABASE.filter((p) => {
      if (proto !== 'ALL' && p.protocol !== proto) return false;
      return !q || String(p.port).includes(q) || p.service.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    });
  }, [query, proto]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Reference Catalogue Only:</strong> Lists standard IANA service port assignments. Does not scan hosts or confirm which services are actively listening on a target machine.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search port #, service (SSH, 443, PostgreSQL)..." className={`${inputCls} flex-1 min-w-[200px]`} />
            <select value={proto} onChange={(e) => setProto(e.target.value as typeof proto)} className={`${inputCls} w-36`}>
              <option value="ALL">All Protocols</option><option value="TCP">TCP</option><option value="UDP">UDP</option><option value="TCP/UDP">TCP/UDP</option>
            </select>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((p) => (
              <div key={`${p.port}-${p.protocol}`} className="py-2.5 flex flex-wrap justify-between gap-2">
                <div className="font-mono"><strong>{p.port}</strong> · {p.protocol} · <strong>{p.service}</strong></div>
                <div className="text-slate-500">{p.description}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #866 HTTP Request Header Inspector (ONLINE_REQUIRED)
const HttpRequestHeaderInspectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('https://example.com');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{status: number; statusText: string; elapsedMs: number; finalUrl: string; headers: Record<string, string>} | null>(null);
  const [err, setErr] = useState('');

  const inspect = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await fetchWithTimeout('/api/net/inspect', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({url: url.trim(), mode: 'headers'}),
      }, 10000);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
      setOut(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Header inspection failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Header Inspection Scope:</strong> Uses the app backend proxy (<code>/api/net/inspect</code>) over public HTTPS/HTTP endpoints so CORS restrictions do not hide server response headers. Private/local IPs are blocked.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex gap-2">
            <input value={url} onChange={(e) => setUrl(e.target.value)} className={`${inputCls} flex-1 font-mono`} />
            <button type="button" onClick={inspect} disabled={busy} className={btnPrimaryCls}>{busy ? 'Inspecting...' : 'Inspect Headers'}</button>
          </div>
          {err && <div className="text-rose-600 font-mono">{err}</div>}
          {out && (
            <div className="space-y-2 font-mono">
              <div className="font-bold">HTTP {out.status} {out.statusText} · {out.elapsedMs} ms · Final URL: {out.finalUrl}</div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {Object.entries(out.headers).map(([k, v]) => (
                  <div key={k} className="p-2 flex flex-wrap gap-2"><span className="font-semibold w-52 shrink-0">{k}:</span><span className="break-all text-slate-600 dark:text-slate-300">{v}</span></div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #867 User Agent Information Viewer (OFFLINE)
const UserAgentInfoViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ua, setUa] = useState(() => navigator.userAgent);
  const parsed = useMemo(() => parseUserAgentBestEffort(ua), [ua]);
  const uaData = (navigator as Navigator & {userAgentData?: {platform?: string; mobile?: boolean; brands?: Array<{brand: string; version: string}>}}).userAgentData;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={ua}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          {parsed.note} Modern browsers may freeze or reduce OS/model tokens in <code>navigator.userAgent</code> for privacy.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex gap-2">
            <input value={ua} onChange={(e) => setUa(e.target.value)} className={`${inputCls} flex-1 font-mono`} />
            <button type="button" onClick={() => setUa(navigator.userAgent)} className={btnGhostCls}>Reset to Mine</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Browser: <strong>{parsed.browser}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">OS (Heuristic): <strong>{parsed.os}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Engine: <strong>{parsed.engine}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Category: <strong>{parsed.deviceCategory}</strong></div>
          </div>
          {uaData && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">
              NavigatorUAData: platform={uaData.platform || '-'} · mobile={String(uaData.mobile)} · brands={(uaData.brands || []).map((b) => `${b.brand}/${b.version}`).join(', ')}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #868 Browser Feature Detector (DEVICE_DEPENDENT)
const BrowserFeatureDetectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [perms, setPerms] = useState<Record<string, string>>({});

  const features = useMemo(
    () => [
      ['IndexedDB', typeof indexedDB !== 'undefined'],
      ['Web Crypto (crypto.subtle)', typeof crypto !== 'undefined' && Boolean(crypto.subtle)],
      ['Service Workers', 'serviceWorker' in navigator],
      ['Web Workers', typeof Worker !== 'undefined'],
      ['File & Blob APIs', typeof File !== 'undefined' && typeof Blob !== 'undefined'],
      ['SpeechSynthesis (TTS)', 'speechSynthesis' in window],
      ['SpeechRecognition', 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window],
      ['Notifications API', 'Notification' in window],
      ['Camera / MediaDevices', Boolean(navigator.mediaDevices?.getUserMedia)],
      ['Geolocation API', 'geolocation' in navigator],
      ['Clipboard API', Boolean(navigator.clipboard)],
      ['WebAssembly', typeof WebAssembly !== 'undefined'],
    ] as const,
    []
  );

  const checkPermissionStates = async () => {
    if (!navigator.permissions?.query) return;
    const names = ['notifications', 'geolocation', 'camera', 'microphone'] as const;
    const out: Record<string, string> = {};
    for (const name of names) {
      try {
        const res = await navigator.permissions.query({name: name as PermissionName});
        out[name] = res.state;
      } catch {
        out[name] = 'unsupported/unknown';
      }
    }
    setPerms(out);
  };

  useEffect(() => { void checkPermissionStates(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 font-mono">
            {features.map(([label, ok]) => (
              <div key={label} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <span className="font-sans">{label}</span>
                <strong className={ok ? 'text-emerald-600' : 'text-rose-600'}>{ok ? 'Supported' : 'Unavailable'}</strong>
              </div>
            ))}
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-semibold">Read-Only Permission States (Without Triggering Prompts)</span>
              <button type="button" onClick={checkPermissionStates} className={btnGhostCls}>Refresh Permissions</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
              {Object.entries(perms).map(([k, v]) => (
                <div key={k} className="p-2.5 rounded border border-slate-200 dark:border-slate-800">{k}: <strong>{v}</strong></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #869 Web Request Timing Analyser (ONLINE_REQUIRED)
const WebRequestTimingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('/api/net/ip');
  const [busy, setBusy] = useState(false);
  const [timing, setTiming] = useState<{status: number; headersMs: number; totalMs: number; bytes: number; resourceTiming?: {dnsMs: number; tcpMs: number; ttfbMs: number; transferSize: number}} | null>(null);
  const [err, setErr] = useState('');

  const measure = async () => {
    setBusy(true);
    setErr('');
    try {
      const sep = url.includes('?') ? '&' : '?';
      const reqUrl = `${url.trim()}${sep}_t=${Date.now()}`;
      const t0 = performance.now();
      const r = await fetchWithTimeout(reqUrl, {cache: 'no-store'}, 10000);
      const headersMs = Math.round(performance.now() - t0);
      const buf = await r.arrayBuffer();
      const totalMs = Math.round(performance.now() - t0);

      const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      const match = entries.reverse().find((e) => e.name.includes('_t='));
      const resourceTiming = match
        ? {
            dnsMs: Math.round(match.domainLookupEnd - match.domainLookupStart),
            tcpMs: Math.round(match.connectEnd - match.connectStart),
            ttfbMs: Math.round(match.responseStart - match.requestStart),
            transferSize: match.transferSize || 0,
          }
        : undefined;
      setTiming({status: r.status, headersMs, totalMs, bytes: buf.byteLength, resourceTiming});
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Request timing failed (CORS or network error).');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Resource Timing Scope:</strong> Cross-origin DNS/TCP/TTFB breakdown requires the remote server to send <code>Timing-Allow-Origin</code> and <code>Access-Control-Allow-Origin</code> headers; otherwise browsers zero out sub-phase timings.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex gap-2">
            <input value={url} onChange={(e) => setUrl(e.target.value)} className={`${inputCls} flex-1 font-mono`} />
            <button type="button" onClick={measure} disabled={busy} className={btnPrimaryCls}>{busy ? 'Measuring...' : 'Measure Request Timing'}</button>
          </div>
          {err && <div className="text-rose-600 font-mono">{err}</div>}
          {timing && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">HTTP Status: <strong>{timing.status}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Response Start: <strong>{timing.headersMs} ms</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Full Download: <strong>{timing.totalMs} ms</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Payload: <strong>{timing.bytes} B</strong></div>
              {timing.resourceTiming && (
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 col-span-2 sm:col-span-4 text-slate-500">
                  ResourceTiming API: DNS {timing.resourceTiming.dnsMs}ms · TCP {timing.resourceTiming.tcpMs}ms · TTFB {timing.resourceTiming.ttfbMs}ms · TransferSize {timing.resourceTiming.transferSize}B
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #870 URL Redirect Observer (ONLINE_REQUIRED)
const UrlRedirectObserverTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('http://example.com');
  const [busy, setBusy] = useState(false);
  const [hops, setHops] = useState<Array<{url: string; status: number; location?: string}>>([]);
  const [finalUrl, setFinalUrl] = useState('');
  const [err, setErr] = useState('');

  const trace = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await fetchWithTimeout('/api/net/inspect', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({url: url.trim(), mode: 'headers'}),
      }, 10000);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
      setHops(data.hops || []);
      setFinalUrl(data.finalUrl || '');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Redirect check failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex gap-2">
            <input value={url} onChange={(e) => setUrl(e.target.value)} className={`${inputCls} flex-1 font-mono`} />
            <button type="button" onClick={trace} disabled={busy} className={btnPrimaryCls}>{busy ? 'Tracing...' : 'Observe Redirect Hops'}</button>
          </div>
          <p className="text-slate-500">Follows up to 6 server-visible HTTP 3xx hops via /api/net/inspect; client-side JavaScript/meta-refresh redirects are not executed.</p>
          {err && <div className="text-rose-600 font-mono">{err}</div>}
          {hops.length > 0 && (
            <div className="space-y-2 font-mono">
              {hops.map((h, i) => (
                <div key={i} className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  Hop #{i + 1}: <strong>HTTP {h.status}</strong> · {h.url} {h.location ? `-> ${h.location}` : '(Final)'}
                </div>
              ))}
              {finalUrl && <div className="font-sans font-semibold text-emerald-600">Final Destination: {finalUrl}</div>}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #871 Domain Name Format Validator (OFFLINE)
const DomainFormatValidatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [domain, setDomain] = useState('sub.example.com');
  const res = useMemo(() => validateDomainSyntax(domain), [domain]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="Enter domain (ASCII or IDN e.g. bücher.example)" className={`${inputCls} font-mono`} />
        <div className={`text-sm font-bold ${res.valid ? 'text-emerald-600' : 'text-rose-600'}`}>
          {res.valid ? 'Valid Domain Syntax (RFC 1035 / IDNA)' : 'Invalid Domain Format'}
        </div>
        <div className="font-mono space-y-1">
          <div>ASCII / Punycode Form: <strong>{res.asciiDomain || '-'}</strong> ({res.asciiDomain.length}/253 octets) {res.isIdn ? '· IDN Detected' : ''}</div>
          <div>Labels ({res.labels.length}): {res.labels.map((l) => `${l} (${l.length})`).join(' · ')}</div>
        </div>
        {res.issues.length > 0 && (
          <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 space-y-1">
            {res.issues.map((iss, i) => <div key={i}>- {iss}</div>)}
          </div>
        )}
        <div className="text-slate-500">{res.note}</div>
      </div>
    </ToolShell>
  );
};

// #872 Email Domain MX Checker (ONLINE_REQUIRED)
const EmailDomainMxCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('example.com');
  const [busy, setBusy] = useState(false);
  const [mxRows, setMxRows] = useState<Array<{priority: number; exchange: string; ttl: number}>>([]);
  const [err, setErr] = useState('');

  const checkMx = async () => {
    setBusy(true);
    setErr('');
    const domain = input.includes('@') ? input.split('@').pop()!.trim() : input.trim();
    try {
      const r = await fetchWithTimeout(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`, {headers: {Accept: 'application/dns-json'}}, 8000);
      const j = (await r.json()) as {Answer?: Array<{data: string; TTL: number}>};
      const parsed = (j.Answer || []).map((a) => {
        const parts = a.data.trim().split(/\s+/);
        return {priority: Number(parts[0]) || 0, exchange: parts.slice(1).join(' ') || a.data, ttl: a.TTL};
      }).sort((a, b) => a.priority - b.priority);
      setMxRows(parsed);
      if (!parsed.length) setErr(`No MX records published for ${domain}.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'MX lookup failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Deliverability Notice:</strong> Verifies published DNS MX records via DoH only. Does not verify SMTP mailbox existence or mail deliverability.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex gap-2">
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="domain.com or user@domain.com" className={`${inputCls} flex-1 font-mono`} />
            <button type="button" onClick={checkMx} disabled={busy} className={btnPrimaryCls}>{busy ? 'Querying MX...' : 'Check MX Records'}</button>
          </div>
          {err && <div className="text-amber-600 font-mono">{err}</div>}
          {mxRows.length > 0 && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg font-mono">
              {mxRows.map((m, i) => (
                <div key={i} className="p-2.5 flex justify-between"><span>Priority <strong>{m.priority}</strong> · {m.exchange}</span><span className="text-slate-500">TTL {m.ttl}s</span></div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #873 Webhook Request Tester (ONLINE_REQUIRED)
const WebhookRequestTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [method, setMethod] = useState<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'>('POST');
  const [url, setUrl] = useState('https://httpbin.org/post');
  const [headersJson, setHeadersJson] = useState('{\n  "Content-Type": "application/json"\n}');
  const [bodyText, setBodyText] = useState('{\n  "event": "test_ping",\n  "source": "offline-utility"\n}');
  const [busy, setBusy] = useState(false);
  const [resp, setResp] = useState<{status: number; ms: number; body: string} | null>(null);
  const [err, setErr] = useState('');

  const send = async () => {
    const check = validateWebhookUrl(url);
    if (!check.ok) { setErr(check.error || 'Invalid URL'); return; }
    let hdrs: Record<string, string> = {};
    try {
      hdrs = JSON.parse(headersJson || '{}');
    } catch {
      setErr('Headers must be valid JSON.');
      return;
    }
    setBusy(true);
    setErr('');
    const t0 = performance.now();
    try {
      const r = await fetchWithTimeout(url.trim(), {
        method,
        headers: hdrs,
        body: method === 'GET' || method === 'DELETE' ? undefined : bodyText,
      }, 10000);
      const txt = await r.text();
      setResp({status: r.status, ms: Math.round(performance.now() - t0), body: txt.slice(0, 16000)});
    } catch (e) {
      setErr(`${e instanceof Error ? e.message : 'Request failed'}. Note: Browser requests require the target server to permit CORS.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Credential Warning:</strong> Never enter production passwords, private API secrets, or authentication tokens into untrusted webhook endpoints. Browser CORS policies apply to target servers.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <select value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className={`${inputCls} w-28 font-mono font-bold`}>
              <option>GET</option><option>POST</option><option>PUT</option><option>PATCH</option><option>DELETE</option>
            </select>
            <input value={url} onChange={(e) => setUrl(e.target.value)} className={`${inputCls} flex-1 min-w-[200px] font-mono`} />
            <button type="button" onClick={send} disabled={busy} className={btnPrimaryCls}>{busy ? 'Sending...' : 'Send Request'}</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1"><span>Headers JSON</span><textarea rows={5} value={headersJson} onChange={(e) => setHeadersJson(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span>Request Body</span><textarea rows={5} value={bodyText} onChange={(e) => setBodyText(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {err && <div className="text-rose-600 font-mono">{err}</div>}
          {resp && (
            <div className="space-y-2">
              <div className="font-mono font-bold">HTTP {resp.status} · {resp.ms} ms</div>
              <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono max-h-60 overflow-auto">{resp.body}</pre>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #874 Network Data Usage Logger (OFFLINE)
interface NetUsageRec {
  id: string;
  kind: 'b9_net_usage';
  dateYmd: string;
  connectionLabel: string;
  downloadMb: number;
  uploadMb: number;
  notes: string;
}

const NetworkDataUsageLoggerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<NetUsageRec[]>([]);
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const [connectionLabel, setConnectionLabel] = useState('Wi-Fi');
  const [downloadMb, setDownloadMb] = useState('');
  const [uploadMb, setUploadMb] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<NetUsageRec>('toolState').then((all) => setRows(all.filter((x) => x.kind === 'b9_net_usage').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd))));
  }, []);

  const addEntry = async () => {
    const dl = Number(downloadMb) || 0;
    const ul = Number(uploadMb) || 0;
    if (dl <= 0 && ul <= 0) return;
    const rec: NetUsageRec = {id: genId('netu'), kind: 'b9_net_usage', dateYmd, connectionLabel, downloadMb: dl, uploadMb: ul, notes: notes.trim()};
    await dbPut('toolState', rec);
    setRows((p) => [rec, ...p]);
    setDownloadMb(''); setUploadMb(''); setNotes('');
  };

  const monthKey = dateYmd.slice(0, 7);
  const monthRows = rows.filter((r) => r.dateYmd.startsWith(monthKey));
  const totalDl = monthRows.reduce((s, r) => s + r.downloadMb, 0);
  const totalUl = monthRows.reduce((s, r) => s + r.uploadMb, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Manual Logger Only:</strong> Browsers cannot read OS or Android system-wide cellular/Wi-Fi byte counters automatically. Log daily readings manually here.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className={`${inputCls} font-mono`} />
            <input value={connectionLabel} onChange={(e) => setConnectionLabel(e.target.value)} placeholder="Wi-Fi / Mobile 5G" className={inputCls} />
            <input type="number" step="0.1" value={downloadMb} onChange={(e) => setDownloadMb(e.target.value)} placeholder="Download (MB)" className={`${inputCls} font-mono`} />
            <input type="number" step="0.1" value={uploadMb} onChange={(e) => setUploadMb(e.target.value)} placeholder="Upload (MB)" className={`${inputCls} font-mono`} />
            <button type="button" onClick={addEntry} className={btnPrimaryCls}>Log Usage</button>
          </div>
          <div className="flex flex-wrap justify-between items-center gap-2 font-mono pt-1">
            <span>Month ({monthKey}): Download <strong>{totalDl.toFixed(1)} MB</strong> · Upload <strong>{totalUl.toFixed(1)} MB</strong> · Total <strong>{(totalDl + totalUl).toFixed(1)} MB</strong></span>
            <button type="button" onClick={() => downloadText(['Date,Network,DownloadMB,UploadMB,Notes', ...rows.map((r) => `${r.dateYmd},${r.connectionLabel},${r.downloadMb},${r.uploadMb},"${r.notes.replace(/"/g, '""')}"`)].join('\n'), 'network-usage-log.csv', 'text/csv')} className={btnGhostCls}>Export CSV</button>
          </div>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono">
          {rows.map((r) => (
            <div key={r.id} className="p-3 flex justify-between items-center gap-2">
              <span>{r.dateYmd} · {r.connectionLabel} · ↓ {r.downloadMb} MB · ↑ {r.uploadMb} MB {r.notes ? `(${r.notes})` : ''}</span>
              <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600 font-sans">Del</button>
            </div>
          ))}
          {rows.length === 0 && <div className="p-6 text-center font-sans text-slate-500">No usage entries logged yet.</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// #875 Network Diagnostic Report Builder (HYBRID)
const NetworkDiagnosticReportTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [domain, setDomain] = useState('example.com');
  const [runOnline, setRunOnline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<string[]>([]);

  const buildReport = async () => {
    setBusy(true);
    const nav = navigator as Navigator & {connection?: {effectiveType?: string; downlink?: number; rtt?: number}};
    const out: string[] = [
      `Generated At: ${new Date().toISOString()}`,
      `Online State (navigator.onLine): ${navigator.onLine ? 'Online' : 'Offline'}`,
      `User-Agent: ${navigator.userAgent}`,
      `Effective Connection: ${nav.connection?.effectiveType || '[UNAVAILABLE]'} · Downlink: ${nav.connection?.downlink ?? '[UNAVAILABLE]'} Mbps`,
      `Local Private IP / Gateway / MAC: [UNAVAILABLE — Browser privacy restriction]`,
    ];

    if (!runOnline) {
      out.push('Public IP Check: [NOT RUN — Online checks disabled]');
      out.push('HTTP Latency Probe: [NOT RUN — Online checks disabled]');
      out.push('DNS DoH Check: [NOT RUN — Online checks disabled]');
    } else {
      try {
        const t0 = performance.now();
        const r = await fetchWithTimeout('/api/net/ip', {cache: 'no-store'}, 6000);
        const ms = Math.round(performance.now() - t0);
        const j = (await r.json()) as {ip?: string};
        out.push(`Public IP (/api/net/ip): ${j.ip || '[UNAVAILABLE]'} (HTTP ${r.status}, ${ms} ms)`);
      } catch (e) {
        out.push(`Public IP / HTTP Probe: [FAILED — ${e instanceof Error ? e.message : 'Network error'}]`);
      }
      try {
        const t0 = performance.now();
        const r = await fetchWithTimeout(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain.trim())}&type=A`, {headers: {Accept: 'application/dns-json'}}, 6000);
        const ms = Math.round(performance.now() - t0);
        const j = (await r.json()) as {Answer?: Array<{data: string}>};
        const ans = (j.Answer || []).map((a) => a.data).join(', ') || 'None';
        out.push(`DNS DoH (${domain} A): ${ans} (${ms} ms)`);
      } catch (e) {
        out.push(`DNS DoH (${domain}): [FAILED — ${e instanceof Error ? e.message : 'Blocked/Offline'}]`);
      }
    }
    setLines(out);
    setBusy(false);
  };

  const exportPdf = async () => {
    if (!lines.length) return;
    const bytes = await generateStructuredPdf('Network Diagnostic Report', `Target Domain: ${domain}`, [{heading: 'Observed Checks', lines}]);
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'network-diagnostic-report.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="Domain to check" className={`${inputCls} max-w-xs font-mono`} />
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={runOnline} onChange={(e) => setRunOnline(e.target.checked)} />
              Include Live Online Probes (requires internet)
            </label>
            <button type="button" onClick={buildReport} disabled={busy} className={btnPrimaryCls}>{busy ? 'Collecting...' : 'Generate Report'}</button>
            <button type="button" disabled={!lines.length} onClick={() => downloadText(lines.join('\n'), 'network-diagnostic-report.txt')} className={btnGhostCls}>Download TXT</button>
            <button type="button" disabled={!lines.length} onClick={exportPdf} className={btnGhostCls}>Download PDF</button>
          </div>
          {lines.length > 0 && (
            <pre className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono whitespace-pre-wrap">{lines.join('\n')}</pre>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch09NetPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b9-864': return <MacVendorReferenceTool {...props} />;
    case 'b9-865': return <PortNumberReferenceTool {...props} />;
    case 'b9-866': return <HttpRequestHeaderInspectorTool {...props} />;
    case 'b9-867': return <UserAgentInfoViewerTool {...props} />;
    case 'b9-868': return <BrowserFeatureDetectorTool {...props} />;
    case 'b9-869': return <WebRequestTimingTool {...props} />;
    case 'b9-870': return <UrlRedirectObserverTool {...props} />;
    case 'b9-871': return <DomainFormatValidatorTool {...props} />;
    case 'b9-872': return <EmailDomainMxCheckerTool {...props} />;
    case 'b9-873': return <WebhookRequestTesterTool {...props} />;
    case 'b9-874': return <NetworkDataUsageLoggerTool {...props} />;
    case 'b9-875': return <NetworkDiagnosticReportTool {...props} />;
    default: return null;
  }
}
