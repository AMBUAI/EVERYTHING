import React, {useMemo, useState} from 'react';
import {ConfirmDialog} from '../../components/ui/ConfirmDialog';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  PORT_DATABASE,
  analyzeIpv6,
  calcBandwidthRequirements,
  calcIpv4Subnet,
  calcTransferTime,
  evaluateSpfCandidates,
  explainIpv4ToIpv6,
  formatMacAddress,
  generateIpv4Range,
  inspectUrlEncoding,
  parseIpv4ToUint32,
  parseUserAgentBestEffort,
} from './networkEngines';

interface InspectApiResponse {
  finalUrl?: string;
  status?: number;
  statusText?: string;
  elapsedMs?: number;
  hops?: Array<{url: string; status: number; location?: string}>;
  headers?: Record<string, string>;
  bodyPreview?: string;
  error?: string;
}

interface TlsApiResponse {
  host?: string;
  port?: number;
  authorized?: boolean;
  authorizationError?: string | null;
  protocol?: string | null;
  cipher?: string | null;
  subject?: Record<string, string> | null;
  issuer?: Record<string, string> | null;
  validFrom?: string | null;
  validTo?: string | null;
  fingerprint256?: string | null;
  serialNumber?: string | null;
  subjectAltName?: string | null;
  error?: string;
}

function normalizeUrlInput(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s}`;
}

function validateDomainInput(raw: string): string | null {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0]
    .replace(/\.$/, '');
  if (!clean || clean.length > 253 || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(clean)) return null;
  return clean;
}

async function queryDohRecords(
  domain: string,
  rrtype: string
): Promise<{provider: string; elapsedMs: number; status: number; answers: Array<{name: string; type: number; TTL: number; data: string}>}> {
  const started = performance.now();
  const cfUrl = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${encodeURIComponent(rrtype)}`;
  try {
    const res = await fetch(cfUrl, {headers: {Accept: 'application/dns-json'}});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return {
      provider: 'Cloudflare DoH (cloudflare-dns.com)',
      elapsedMs: Math.round(performance.now() - started),
      status: Number(data.Status ?? 0),
      answers: Array.isArray(data.Answer) ? data.Answer : [],
    };
  } catch {
    const gStart = performance.now();
    const gUrl = `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=${encodeURIComponent(rrtype)}`;
    const res = await fetch(gUrl);
    if (!res.ok) throw new Error(`DoH query failed (HTTP ${res.status})`);
    const data = await res.json();
    return {
      provider: 'Google Public DNS DoH (dns.google)',
      elapsedMs: Math.round(performance.now() - gStart),
      status: Number(data.Status ?? 0),
      answers: Array.isArray(data.Answer) ? data.Answer : [],
    };
  }
}

// 351. Internet Speed Test
const InternetSpeedTestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [payloadBytes, setPayloadBytes] = useState(1048576);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    samplesMs: number[];
    avgLatencyMs: number;
    jitterMs: number;
    downloadMbps: number;
    downloadMs: number;
    uploadMbps: number;
    uploadMs: number;
    totalDurationMs: number;
    timestamp: string;
  } | null>(null);

  const runTest = async () => {
    setRunning(true);
    setError('');
    const overallStart = performance.now();
    try {
      const samplesMs: number[] = [];
      for (let i = 0; i < 4; i++) {
        const s0 = performance.now();
        const r = await fetch(`/api/net/ip?t=${Date.now()}_${i}`, {cache: 'no-store'});
        if (!r.ok) throw new Error('Latency probe failed.');
        await r.text();
        samplesMs.push(Math.round(performance.now() - s0));
      }
      const avgLatencyMs = samplesMs.reduce((a, b) => a + b, 0) / samplesMs.length;
      const jitterMs =
        samplesMs.slice(1).reduce((acc, v, idx) => acc + Math.abs(v - samplesMs[idx]), 0) /
        Math.max(1, samplesMs.length - 1);

      const dlStart = performance.now();
      const dlRes = await fetch(`/api/net/speedtest?bytes=${payloadBytes}&t=${Date.now()}`, {cache: 'no-store'});
      if (!dlRes.ok) throw new Error(`Download test returned HTTP ${dlRes.status}`);
      const buf = await dlRes.arrayBuffer();
      const downloadMs = Math.max(1, performance.now() - dlStart);
      const downloadMbps = (buf.byteLength * 8) / (downloadMs / 1000) / 1e6;

      const upPayload = new Uint8Array(Math.min(payloadBytes, 2097152));
      upPayload.fill(0x41);
      const ulStart = performance.now();
      const ulRes = await fetch(`/api/net/upload?t=${Date.now()}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/octet-stream'},
        body: upPayload,
        cache: 'no-store',
      });
      if (!ulRes.ok) throw new Error(`Upload test returned HTTP ${ulRes.status}`);
      await ulRes.json();
      const uploadMs = Math.max(1, performance.now() - ulStart);
      const uploadMbps = (upPayload.byteLength * 8) / (uploadMs / 1000) / 1e6;

      setResult({
        samplesMs,
        avgLatencyMs,
        jitterMs,
        downloadMbps,
        downloadMs: Math.round(downloadMs),
        uploadMbps,
        uploadMs: Math.round(uploadMs),
        totalDurationMs: Math.round(performance.now() - overallStart),
        timestamp: new Date().toLocaleString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Speed test failed. Ensure you are online and connected to the app server.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 text-blue-900 dark:text-blue-200">
          Measures round-trip latency, binary download throughput (<code>GET /api/net/speedtest</code>), and binary upload throughput (<code>POST /api/net/upload</code>) against this EVERYTHING server origin ({typeof window !== 'undefined' ? window.location.origin : 'localhost'}). Results reflect connection to this server, not global ISP peak capacity.
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={payloadBytes} onChange={(e) => setPayloadBytes(Number(e.target.value))} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value={524288}>512 KB Payload</option>
            <option value={1048576}>1 MB Payload</option>
            <option value={2097152}>2 MB Payload</option>
          </select>
          <button type="button" onClick={runTest} disabled={running} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-60">
            {running ? 'Testing Latency, Download & Upload...' : 'Run Full Speed Test'}
          </button>
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">{error}</div>}
        {result && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Download</div>
                <div className="text-lg font-bold text-emerald-600">{result.downloadMbps.toFixed(2)} Mbps</div>
                <div className="text-[11px] text-slate-500">{result.downloadMs} ms</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Upload</div>
                <div className="text-lg font-bold text-blue-600">{result.uploadMbps.toFixed(2)} Mbps</div>
                <div className="text-[11px] text-slate-500">{result.uploadMs} ms</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">HTTP Latency</div>
                <div className="text-lg font-bold">{result.avgLatencyMs.toFixed(1)} ms</div>
                <div className="text-[11px] text-slate-500">Jitter: {result.jitterMs.toFixed(1)} ms</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Test Summary</div>
                <div className="font-semibold">{result.totalDurationMs} ms total</div>
                <div className="text-[11px] text-slate-500">{result.timestamp}</div>
              </div>
            </div>
            <div className="font-mono text-[11px] text-slate-500">Latency samples: {result.samplesMs.join(' ms, ')} ms</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 352. Ping Test
const PingTestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [target, setTarget] = useState('https://example.com');
  const [samplesCount, setSamplesCount] = useState(5);
  const [mode, setMode] = useState<'proxy' | 'browser'>('proxy');
  const [running, setRunning] = useState(false);
  const [samples, setSamples] = useState<Array<{seq: number; ok: boolean; ms: number; status?: number; note?: string}>>([]);

  const runPing = async () => {
    setRunning(true);
    setSamples([]);
    const url = normalizeUrlInput(target);
    const out: Array<{seq: number; ok: boolean; ms: number; status?: number; note?: string}> = [];
    for (let i = 1; i <= samplesCount; i++) {
      const t0 = performance.now();
      try {
        if (mode === 'proxy') {
          const res = await fetch('/api/net/inspect', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({url, mode: 'headers'}),
          });
          const data = (await res.json()) as InspectApiResponse;
          if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
          out.push({seq: i, ok: true, ms: data.elapsedMs ?? Math.round(performance.now() - t0), status: data.status});
        } else {
          await fetch(url, {method: 'HEAD', mode: 'no-cors', cache: 'no-store'});
          out.push({seq: i, ok: true, ms: Math.round(performance.now() - t0), note: 'opaque CORS-less timing'});
        }
      } catch (err) {
        out.push({seq: i, ok: false, ms: Math.round(performance.now() - t0), note: err instanceof Error ? err.message : 'Failed'});
      }
      setSamples([...out]);
    }
    setRunning(false);
  };

  const okTimes = samples.filter((s) => s.ok).map((s) => s.ms);
  const min = okTimes.length ? Math.min(...okTimes) : 0;
  const max = okTimes.length ? Math.max(...okTimes) : 0;
  const avg = okTimes.length ? okTimes.reduce((a, b) => a + b, 0) / okTimes.length : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>HTTP Ping vs OS ICMP Ping:</strong> Web browsers cannot send raw ICMP echo packets. This tool runs repeated HTTP/HTTPS timing probes and reports min/average/max/jitter RTT instead of OS ICMP ping.
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <input type="text" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="https://example.com" className="md:col-span-2 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={mode} onChange={(e) => setMode(e.target.value as 'proxy' | 'browser')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="proxy">Server HTTP Probe (accurate status)</option>
            <option value="browser">Direct Browser Fetch Probe</option>
          </select>
          <select value={samplesCount} onChange={(e) => setSamplesCount(Number(e.target.value))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value={3}>3 samples</option>
            <option value={5}>5 samples</option>
            <option value={8}>8 samples</option>
          </select>
        </div>
        <button type="button" onClick={runPing} disabled={running} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-60">
          {running ? 'Probing...' : 'Start HTTP RTT Ping'}
        </button>
        {samples.length > 0 && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Min: <strong>{min} ms</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Avg: <strong>{avg.toFixed(1)} ms</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Max: <strong>{max} ms</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Success: <strong>{okTimes.length}/{samples.length}</strong></div>
            </div>
            <div className="space-y-1 font-mono">
              {samples.map((s) => (
                <div key={s.seq} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between">
                  <span>Probe #{s.seq}</span>
                  <span className={s.ok ? 'text-emerald-600' : 'text-rose-600'}>
                    {s.ok ? `${s.ms} ms${s.status ? ` (HTTP ${s.status})` : ''}${s.note ? ` · ${s.note}` : ''}` : `Failed (${s.note})`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 353. Website Response Time Test
const WebsiteResponseTimeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [urlInput, setUrlInput] = useState('https://example.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resData, setResData] = useState<{
    startedAt: string;
    completedAt: string;
    directMs: number | null;
    directError: string | null;
    serverMs: number | null;
    serverStatus: number | null;
    finalUrl: string | null;
  } | null>(null);

  const measure = async () => {
    setLoading(true);
    setError('');
    setResData(null);
    try {
      const normalized = normalizeUrlInput(urlInput);
      const parsed = new URL(normalized);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('Only HTTP/HTTPS URLs are supported.');

      const startedAt = new Date().toISOString();
      let directMs: number | null = null;
      let directError: string | null = null;
      const t0 = performance.now();
      try {
        await fetch(parsed.toString(), {method: 'GET', cache: 'no-store'});
        directMs = Math.round(performance.now() - t0);
      } catch (e) {
        directError = e instanceof Error ? `Direct browser fetch blocked/failed (${e.message}) — usually CORS policy.` : 'Direct fetch failed (CORS).';
      }

      const srvRes = await fetch('/api/net/inspect', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({url: parsed.toString(), mode: 'body'}),
      });
      const srvJson = (await srvRes.json()) as InspectApiResponse;
      if (!srvRes.ok) throw new Error(srvJson.error || `Inspector returned HTTP ${srvRes.status}`);

      setResData({
        startedAt,
        completedAt: new Date().toISOString(),
        directMs,
        directError,
        serverMs: srvJson.elapsedMs ?? null,
        serverStatus: srvJson.status ?? null,
        finalUrl: srvJson.finalUrl ?? parsed.toString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid URL or unreachable target.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input type="text" value={urlInput} onChange={(e) => setUrlInput(e.target.value)} placeholder="https://example.com" className="flex-1 min-w-[220px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={measure} disabled={loading} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {loading ? 'Measuring...' : 'Measure Response Time'}
          </button>
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">{error}</div>}
        {resData && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-bold">Server Proxy HTTP Timing</div>
              <div>Status: <strong>HTTP {resData.serverStatus}</strong></div>
              <div>Duration: <strong>{resData.serverMs} ms</strong></div>
              <div className="break-all text-slate-500">Final URL: {resData.finalUrl}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-bold">Direct Browser Fetch</div>
              {resData.directMs !== null ? <div>Duration: <strong>{resData.directMs} ms</strong></div> : <div className="text-amber-600">{resData.directError}</div>}
              <div className="text-[11px] text-slate-500">Start: {resData.startedAt}</div>
              <div className="text-[11px] text-slate-500">End: {resData.completedAt}</div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 354. HTTP Header Viewer
const HttpHeaderViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('https://example.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<InspectApiResponse | null>(null);

  const inspect = async () => {
    setLoading(true);
    setError('');
    setData(null);
    try {
      const res = await fetch('/api/net/inspect', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({url: normalizeUrlInput(url), mode: 'headers'}),
      });
      const json = (await res.json()) as InspectApiResponse;
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Header inspection failed.');
    } finally {
      setLoading(false);
    }
  };

  const keyHighlights = ['content-type', 'content-length', 'cache-control', 'server', 'strict-transport-security'];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="text-slate-500">
          Direct browser requests only expose CORS-safelisted headers; this viewer inspects public URLs through the app proxy so full response headers are visible.
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1 min-w-[220px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={inspect} disabled={loading} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {loading ? 'Fetching Headers...' : 'Inspect Headers'}
          </button>
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">{error}</div>}
        {data?.headers && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono">
              {keyHighlights.map((k) => (
                <div key={k} className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] uppercase text-slate-500">{k}</div>
                  <div className="font-semibold break-all">{data.headers?.[k] || 'Not returned'}</div>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-left font-mono">
                <thead className="bg-slate-50 dark:bg-slate-950">
                  <tr><th className="p-2">Header</th><th className="p-2">Value</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {Object.entries(data.headers).map(([k, v]) => (
                    <tr key={k}><td className="p-2 font-semibold whitespace-nowrap">{k}</td><td className="p-2 break-all">{v}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 355. DNS Record Lookup
const DnsRecordLookupTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [domainInput, setDomainInput] = useState('example.com');
  const [rrtype, setRrtype] = useState<'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS' | 'SOA'>('A');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{provider: string; elapsedMs: number; status: number; answers: Array<{name: string; type: number; TTL: number; data: string}>} | null>(null);

  const runLookup = async () => {
    setLoading(true);
    setError('');
    setResult(null);
    const domain = validateDomainInput(domainInput);
    if (!domain) {
      setError('Enter a valid public domain name (e.g. example.com).');
      setLoading(false);
      return;
    }
    try {
      const res = await queryDohRecords(domain, rrtype);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'DNS lookup failed. Ensure you have internet access.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input type="text" value={domainInput} onChange={(e) => setDomainInput(e.target.value)} placeholder="example.com" className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={rrtype} onChange={(e) => setRrtype(e.target.value as typeof rrtype)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            {['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA'].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button type="button" onClick={runLookup} disabled={loading} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {loading ? 'Querying DoH...' : 'Lookup DNS'}
          </button>
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">{error}</div>}
        {result && (
          <div className="space-y-2">
            <div className="font-mono text-slate-500">Provider: <strong>{result.provider}</strong> · Query time: <strong>{result.elapsedMs} ms</strong> · RCODE: <strong>{result.status}</strong></div>
            {result.answers.length === 0 ? (
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500">No {rrtype} answer records returned for this domain.</div>
            ) : (
              <div className="space-y-1.5 font-mono">
                {result.answers.map((a, i) => (
                  <div key={i} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between gap-2">
                    <span className="break-all font-semibold">{a.data}</span>
                    <span className="text-slate-500">TTL {a.TTL}s</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 356. Domain Information Lookup (RDAP)
const DomainInfoLookupTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [domainInput, setDomainInput] = useState('example.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState<{
    ldhName: string;
    handle: string;
    registrar: string;
    statuses: string[];
    registeredAt: string;
    expiresAt: string;
    updatedAt: string;
    nameservers: string[];
  } | null>(null);

  const runRdap = async () => {
    setLoading(true);
    setError('');
    setInfo(null);
    const domain = validateDomainInput(domainInput);
    if (!domain) {
      setError('Enter a valid public domain name.');
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`);
      if (!res.ok) throw new Error(`RDAP registry returned HTTP ${res.status} (TLD may not support rdap.org).`);
      const json = await res.json();
      const events: Array<{eventAction?: string; eventDate?: string}> = Array.isArray(json.events) ? json.events : [];
      const findEvent = (act: string) => events.find((e) => e.eventAction === act)?.eventDate || 'Redacted / Unavailable';
      let registrar = 'Unavailable / Redacted';
      if (Array.isArray(json.entities)) {
        const regEnt = json.entities.find((e: {roles?: string[]}) => Array.isArray(e.roles) && e.roles.includes('registrar'));
        const fnField = regEnt?.vcardArray?.[1]?.find((row: unknown[]) => row[0] === 'fn');
        if (fnField?.[3]) registrar = String(fnField[3]);
      }
      setInfo({
        ldhName: json.ldhName || domain,
        handle: json.handle || 'Not listed',
        registrar,
        statuses: Array.isArray(json.status) ? json.status : [],
        registeredAt: findEvent('registration'),
        expiresAt: findEvent('expiration'),
        updatedAt: findEvent('last changed'),
        nameservers: Array.isArray(json.nameservers) ? json.nameservers.map((n: {ldhName?: string}) => n.ldhName || '').filter(Boolean) : [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'RDAP lookup failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input type="text" value={domainInput} onChange={(e) => setDomainInput(e.target.value)} className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={runRdap} disabled={loading} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {loading ? 'Querying RDAP...' : 'Lookup Domain RDAP'}
          </button>
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">{error}</div>}
        {info && (
          <div className="space-y-3 font-mono">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Domain: <strong>{info.ldhName}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Registrar: <strong>{info.registrar}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Registered: <strong>{info.registeredAt}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Expires: <strong>{info.expiresAt}</strong></div>
            </div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
              Nameservers: <strong>{info.nameservers.join(', ') || 'None returned'}</strong>
            </div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
              Status Codes: {info.statuses.join(', ') || 'None'}
            </div>
            <div className="text-[11px] font-sans text-slate-500">
              Note: Registrars redact personal registrant contact fields under GDPR/ICANN privacy policies; redacted fields are never fabricated.
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 357. IP Address Information
const IpAddressInfoTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ipInfo, setIpInfo] = useState<{
    ip: string;
    version: string;
    org: string;
    region: string;
    country: string;
    timezone: string;
    note: string;
  } | null>(null);

  const checkIp = async () => {
    setLoading(true);
    setError('');
    try {
      const localRes = await fetch('/api/net/ip', {cache: 'no-store'});
      const localData = await localRes.json();
      let ip = String(localData.ip || 'Unavailable');
      let org = 'Local / Proxy Address';
      let region = 'Unavailable';
      let country = 'Unavailable';
      let timezone = 'Unavailable';
      let note = 'Resolved from EVERYTHING server endpoint.';

      try {
        const pubRes = await fetch('https://ipwho.is/', {cache: 'no-store'});
        if (pubRes.ok) {
          const pub = await pubRes.json();
          if (pub.success !== false && pub.ip) {
            ip = pub.ip;
            org = pub.connection?.isp || pub.connection?.org || 'Unavailable';
            region = [pub.city, pub.region].filter(Boolean).join(', ') || 'Unavailable';
            country = pub.country || 'Unavailable';
            timezone = pub.timezone?.id || 'Unavailable';
            note = 'Public IP metadata retrieved from ipwho.is.';
          }
        }
      } catch {
        // Keep local server IP fallback
      }

      setIpInfo({
        ip,
        version: ip.includes(':') ? 'IPv6' : /^\d+\./.test(ip) ? 'IPv4' : 'Unknown',
        org,
        region,
        country,
        timezone,
        note,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to determine IP information.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <button type="button" onClick={checkIp} disabled={loading} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
          {loading ? 'Checking IP...' : 'Detect My IP & Network Info'}
        </button>
        {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{error}</div>}
        {ipInfo && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono">
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800">IP Address: <strong>{ipInfo.ip}</strong></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Protocol: <strong>{ipInfo.version}</strong></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800">ISP / Org: <strong>{ipInfo.org}</strong></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Approximate Region: <strong>{ipInfo.region}</strong></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Country: <strong>{ipInfo.country}</strong></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Timezone: <strong>{ipInfo.timezone}</strong></div>
            </div>
            <div className="text-slate-500">
              {ipInfo.note} IP geolocation is strictly approximate city/ISP routing level and never provides precise street or GPS coordinates.
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 358. IP Address Calculator (IPv4 & IPv6)
const IpAddressCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [family, setFamily] = useState<'ipv4' | 'ipv6'>('ipv4');
  const [v4Ip, setV4Ip] = useState('192.168.10.45');
  const [v4Cidr, setV4Cidr] = useState(24);
  const [v6Input, setV6Input] = useState('2001:db8:85a3::8a2e:370:7334/64');

  const v4 = useMemo(() => calcIpv4Subnet(v4Ip, v4Cidr), [v4Ip, v4Cidr]);
  const v6 = useMemo(() => analyzeIpv6(v6Input), [v6Input]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex gap-2">
          <button type="button" onClick={() => setFamily('ipv4')} className={`px-3 py-1.5 rounded-lg font-semibold ${family === 'ipv4' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>IPv4 Calculator</button>
          <button type="button" onClick={() => setFamily('ipv6')} className={`px-3 py-1.5 rounded-lg font-semibold ${family === 'ipv6' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>IPv6 Analyzer</button>
        </div>

        {family === 'ipv4' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input type="text" value={v4Ip} onChange={(e) => setV4Ip(e.target.value)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={v4Cidr} onChange={(e) => setV4Cidr(Number(e.target.value))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                {Array.from({length: 33}, (_, i) => <option key={i} value={i}>/{i}</option>)}
              </select>
            </div>
            {!v4.ok ? <div className="text-rose-600">{v4.error}</div> : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono">
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Network: <strong>{v4.networkAddress}</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Broadcast: <strong>{v4.broadcastAddress}</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Subnet Mask: <strong>{v4.subnetMask}</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Usable Range: <strong>{v4.firstHost} – {v4.lastHost}</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Usable Hosts: <strong>{v4.usableHosts.toLocaleString()}</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Class / Scope: <strong>{v4.ipClass} · {v4.scope}</strong></div>
                <div className="sm:col-span-2 lg:col-span-3 p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">Binary IP: <strong>{v4.binaryIp}</strong></div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <input type="text" value={v6Input} onChange={(e) => setV6Input(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            {!v6.ok ? <div className="text-rose-600">{v6.error}</div> : (
              <div className="space-y-2 font-mono">
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">Expanded: <strong>{v6.expanded}</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">Compressed (RFC 5952): <strong>{v6.compressed}</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">Network Prefix: <strong>{v6.networkPrefix}</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Classification: <strong>{v6.classification}</strong></div>
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 359. Subnet Calculator
const SubnetCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ip, setIp] = useState('10.20.30.40');
  const [maskOrCidr, setMaskOrCidr] = useState('255.255.255.0');
  const res = useMemo(() => calcIpv4Subnet(ip, maskOrCidr), [ip, maskOrCidr]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="font-semibold block">IPv4 Address</span>
            <input type="text" value={ip} onChange={(e) => setIp(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold block">CIDR (/24) or Subnet Mask (255.255.255.0)</span>
            <input type="text" value={maskOrCidr} onChange={(e) => setMaskOrCidr(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['/8', '/16', '/24', '/26', '/30', '/31', '/32'].map((p) => (
            <button key={p} type="button" onClick={() => setMaskOrCidr(p)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-mono">{p}</button>
          ))}
        </div>
        {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono">
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">CIDR: <strong>/{res.cidr}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Network: <strong>{res.networkAddress}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Broadcast: <strong>{res.broadcastAddress}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Subnet Mask: <strong>{res.subnetMask}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Wildcard Mask: <strong>{res.wildcardMask}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Usable Hosts: <strong>{res.usableHosts.toLocaleString()}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">First Host: <strong>{res.firstHost}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Last Host: <strong>{res.lastHost}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Total IPs: <strong>{res.totalAddresses.toLocaleString()}</strong></div>
            <div className="sm:col-span-2 lg:col-span-3 p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">Mask Binary: <strong>{res.binaryMask}</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 360. MAC Address Formatter
const MacAddressFormatterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [macInput, setMacInput] = useState('aa-bb-cc-11-22-33');
  const res = useMemo(() => formatMacAddress(macInput), [macInput]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="text-slate-500">Web browsers cannot read hardware MAC addresses for privacy; this tool validates and normalizes MAC addresses you paste.</div>
        <input type="text" value={macInput} onChange={(e) => setMacInput(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono">
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Colon: <strong>{res.colonUpper}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Hyphen: <strong>{res.hyphenUpper}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Cisco Dot: <strong>{res.dotLower}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Bare Hex: <strong>{res.bareUpper}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Transmission: <strong>{res.transmissionType}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Scope Bit: <strong>{res.administration}</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 361. Port Reference Lookup
const PortReferenceLookupTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [query, setQuery] = useState('');
  const [proto, setProto] = useState<'ALL' | 'TCP' | 'UDP'>('ALL');
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PORT_DATABASE.filter((p) => {
      if (proto !== 'ALL' && !p.protocol.includes(proto)) return false;
      if (!q) return true;
      return String(p.port).includes(q) || p.service.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    });
  }, [query, proto]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
          Offline IANA/service port reference table. Listing a port here describes standard protocol assignment and does <strong>not</strong> probe or indicate whether a port is open on any host.
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search port (443), protocol (SSH), or description..." className="flex-1 min-w-[220px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={proto} onChange={(e) => setProto(e.target.value as typeof proto)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value="ALL">All Protocols</option><option value="TCP">TCP</option><option value="UDP">UDP</option>
          </select>
        </div>
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg max-h-96 overflow-y-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 sticky top-0">
              <tr><th className="p-2">Port</th><th className="p-2">Protocol</th><th className="p-2">Service</th><th className="p-2">Description</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
              {rows.map((r) => (
                <tr key={`${r.port}-${r.protocol}`}>
                  <td className="p-2 font-bold">{r.port}</td>
                  <td className="p-2">{r.protocol}</td>
                  <td className="p-2 font-sans font-semibold">{r.service}</td>
                  <td className="p-2 font-sans text-slate-600 dark:text-slate-400">{r.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// 362. URL Redirect Inspector
const UrlRedirectInspectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('http://example.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<InspectApiResponse | null>(null);

  const trace = async () => {
    setLoading(true);
    setError('');
    setData(null);
    try {
      const res = await fetch('/api/net/inspect', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({url: normalizeUrlInput(url), mode: 'headers'}),
      });
      const json = (await res.json()) as InspectApiResponse;
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Redirect trace failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1 min-w-[220px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={trace} disabled={loading} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {loading ? 'Tracing Hops...' : 'Inspect Redirect Chain'}
          </button>
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{error}</div>}
        {data?.hops && (
          <div className="space-y-2 font-mono">
            <div className="text-slate-500">Final Destination: <strong className="text-emerald-600">{data.finalUrl}</strong> ({data.hops.length} hop{data.hops.length === 1 ? '' : 's'})</div>
            {data.hops.map((h, i) => (
              <div key={i} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="flex justify-between">
                  <span className="font-bold">Hop #{i + 1} · HTTP {h.status}</span>
                </div>
                <div className="break-all">{h.url}</div>
                {h.location && <div className="text-blue-600 dark:text-blue-400 break-all">Location → {h.location}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 363. Website Availability Checker
const WebsiteAvailabilityCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('https://example.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusReport, setStatusReport] = useState<{
    reachable: boolean;
    status: number | null;
    statusText: string;
    elapsedMs: number;
    checkedAt: string;
    finalUrl: string;
  } | null>(null);

  const check = async () => {
    setLoading(true);
    setError('');
    setStatusReport(null);
    try {
      const target = normalizeUrlInput(url);
      const res = await fetch('/api/net/inspect', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({url: target, mode: 'headers'}),
      });
      const json = (await res.json()) as InspectApiResponse;
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setStatusReport({
        reachable: true,
        status: json.status ?? null,
        statusText: json.statusText || '',
        elapsedMs: json.elapsedMs ?? 0,
        checkedAt: new Date().toLocaleString(),
        finalUrl: json.finalUrl || target,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Host unreachable from inspector.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1 min-w-[220px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={check} disabled={loading} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {loading ? 'Checking...' : 'Check Reachability'}
          </button>
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">Reachability failed: {error} (Could also indicate firewall blocking, DNS error, or server outage).</div>}
        {statusReport && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 font-mono">
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Status: <strong className="text-emerald-600">HTTP {statusReport.status} {statusReport.statusText}</strong></div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Latency: <strong>{statusReport.elapsedMs} ms</strong></div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Checked: <strong>{statusReport.checkedAt}</strong></div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 break-all">Final URL: <strong>{statusReport.finalUrl}</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 364. SSL Expiry Checker
const SslExpiryCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [host, setHost] = useState('example.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cert, setCert] = useState<TlsApiResponse | null>(null);

  const inspectCert = async () => {
    setLoading(true);
    setError('');
    setCert(null);
    try {
      const res = await fetch('/api/net/tls', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({host: host.trim(), port: 443}),
      });
      const json = (await res.json()) as TlsApiResponse;
      if (!res.ok) throw new Error(json.error || `TLS check failed (HTTP ${res.status})`);
      setCert(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'TLS inspection failed.');
    } finally {
      setLoading(false);
    }
  };

  const daysRemaining = useMemo(() => {
    if (!cert?.validTo) return null;
    const ms = Date.parse(cert.validTo) - Date.now();
    return Math.floor(ms / 86400000);
  }, [cert]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input type="text" value={host} onChange={(e) => setHost(e.target.value)} placeholder="example.com" className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={inspectCert} disabled={loading} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {loading ? 'Handshaking TLS...' : 'Check SSL Expiry'}
          </button>
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{error}</div>}
        {cert && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono">
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Hostname: <strong>{cert.host}:{cert.port}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
              Trust Status: <strong className={cert.authorized ? 'text-emerald-600' : 'text-rose-600'}>{cert.authorized ? 'Trusted / Valid' : `Untrusted (${cert.authorizationError})`}</strong>
            </div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Valid From: <strong>{cert.validFrom || 'Unavailable'}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
              Valid Until: <strong>{cert.validTo || 'Unavailable'}</strong> {daysRemaining !== null && <span>({daysRemaining} days remaining)</span>}
            </div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Issuer: <strong>{cert.issuer?.O || cert.issuer?.CN || 'Unavailable'}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">TLS / Cipher: <strong>{cert.protocol || 'N/A'} · {cert.cipher || 'N/A'}</strong></div>
            <div className="sm:col-span-2 p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">SANs: <strong>{cert.subjectAltName || 'None'}</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 365. Network Data Size Calculator
const NetworkDataSizeCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sizeVal, setSizeVal] = useState(1.5);
  const [sizeUnit, setSizeUnit] = useState<'B' | 'KB' | 'MB' | 'GB' | 'TB' | 'KiB' | 'MiB' | 'GiB'>('GB');
  const [speedVal, setSpeedVal] = useState(100);
  const [speedUnit, setSpeedUnit] = useState<'bps' | 'Kbps' | 'Mbps' | 'Gbps' | 'KB/s' | 'MB/s'>('Mbps');
  const [eff, setEff] = useState(85);

  const res = useMemo(() => calcTransferTime(sizeVal, sizeUnit, speedVal, speedUnit, eff), [sizeVal, sizeUnit, speedVal, speedUnit, eff]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <input type="number" min={0} step="any" value={sizeVal} onChange={(e) => setSizeVal(Number(e.target.value))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={sizeUnit} onChange={(e) => setSizeUnit(e.target.value as typeof sizeUnit)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            {['B', 'KB', 'MB', 'GB', 'TB', 'KiB', 'MiB', 'GiB'].map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
          <input type="number" min={0.01} step="any" value={speedVal} onChange={(e) => setSpeedVal(Number(e.target.value))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={speedUnit} onChange={(e) => setSpeedUnit(e.target.value as typeof speedUnit)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            {['bps', 'Kbps', 'Mbps', 'Gbps', 'KB/s', 'MB/s'].map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
          <label className="flex items-center gap-1 font-mono">Eff%:<input type="number" min={1} max={100} value={eff} onChange={(e) => setEff(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono">
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Estimated Time: <strong className="text-blue-600">{res.formatted}</strong></div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Total Seconds: <strong>{res.seconds.toFixed(2)} s</strong></div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Effective Throughput: <strong>{(res.effectiveBps / 1e6).toFixed(2)} Mbps</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 366. Bandwidth Calculator
const BandwidthCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [concurrentTransfers, setConcurrentTransfers] = useState(2);
  const [transferTargetMbps, setTransferTargetMbps] = useState(25);
  const [videoStreams, setVideoStreams] = useState(4);
  const [videoBitrateMbps, setVideoBitrateMbps] = useState(6);
  const [concurrentUsers, setConcurrentUsers] = useState(15);
  const [perUserMbps, setPerUserMbps] = useState(2);
  const [overheadPct, setOverheadPct] = useState(20);

  const res = useMemo(
    () => calcBandwidthRequirements({concurrentTransfers, transferTargetMbps, videoStreams, videoBitrateMbps, concurrentUsers, perUserMbps, overheadPct}),
    [concurrentTransfers, transferTargetMbps, videoStreams, videoBitrateMbps, concurrentUsers, perUserMbps, overheadPct]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <label className="space-y-1"><span className="block font-sans">Transfers</span><input type="number" min={0} value={concurrentTransfers} onChange={(e) => setConcurrentTransfers(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="block font-sans">Mbps / Transfer</span><input type="number" min={0} value={transferTargetMbps} onChange={(e) => setTransferTargetMbps(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="block font-sans">Video Streams</span><input type="number" min={0} value={videoStreams} onChange={(e) => setVideoStreams(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="block font-sans">Mbps / Stream</span><input type="number" min={0} value={videoBitrateMbps} onChange={(e) => setVideoBitrateMbps(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="block font-sans">Active Users</span><input type="number" min={0} value={concurrentUsers} onChange={(e) => setConcurrentUsers(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="block font-sans">Mbps / User</span><input type="number" min={0} value={perUserMbps} onChange={(e) => setPerUserMbps(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="block font-sans">Protocol Overhead %</span><input type="number" min={0} max={200} value={overheadPct} onChange={(e) => setOverheadPct(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 font-mono">
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Base Demand: <strong>{res.rawMbps.toFixed(1)} Mbps</strong></div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Recommended Link: <strong className="text-blue-600">{res.recommendedMbps.toFixed(1)} Mbps</strong></div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Byte Rate: <strong>{res.recommendedMBps.toFixed(2)} MB/s</strong></div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Breakdown: <strong>{res.transferMbps} + {res.streamingMbps} + {res.usersMbps} Mbps</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 367. IP Range Generator
const IpRangeGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'cidr' | 'range'>('cidr');
  const [arg1, setArg1] = useState('192.168.1.0');
  const [arg2, setArg2] = useState('/28');

  const res = useMemo(() => generateIpv4Range(mode, arg1, arg2, 512), [mode, arg1, arg2]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <select value={mode} onChange={(e) => { const m = e.target.value as 'cidr' | 'range'; setMode(m); setArg2(m === 'cidr' ? '/28' : '192.168.1.15'); }} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="cidr">CIDR Block Mode</option>
            <option value="range">Start–End IP Mode</option>
          </select>
          <input type="text" value={arg1} onChange={(e) => setArg1(e.target.value)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="text" value={arg2} onChange={(e) => setArg2(e.target.value)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          {res.ok && (
            <button type="button" onClick={() => downloadText(res.ips.join('\n'), 'ip-range.txt')} className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">
              Export TXT ({res.totalCount})
            </button>
          )}
        </div>
        {!res.ok ? (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono max-h-72 overflow-y-auto">
            {res.ips.join('\n')}
          </pre>
        )}
      </div>
    </ToolShell>
  );
};

// 368. IPv4 to IPv6 Format Explainer
const Ipv4ToIpv6ExplainerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ipv4, setIpv4] = useState('192.0.2.128');
  const res = useMemo(() => explainIpv4ToIpv6(ipv4), [ipv4]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="text" value={ipv4} onChange={(e) => setIpv4(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
          <div className="space-y-2 font-mono">
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Dotted Mapped Form: <strong>{res.dottedMapped}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Compressed Hex Mapped: <strong>{res.hexMappedCompressed}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">Expanded 128-bit Form: <strong>{res.hexMappedFull}</strong></div>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 font-sans">{res.explanation}</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 369. User Agent Parser
const UserAgentParserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ua, setUa] = useState(() => (typeof navigator !== 'undefined' ? navigator.userAgent : 'Mozilla/5.0'));
  const parsed = useMemo(() => parseUserAgentBestEffort(ua), [ua]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <textarea value={ua} onChange={(e) => setUa(e.target.value)} rows={3} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 font-mono">
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Browser: <strong>{parsed.browser}</strong></div>
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">OS Family: <strong>{parsed.os}</strong></div>
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Engine: <strong>{parsed.engine}</strong></div>
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Device Class: <strong>{parsed.deviceCategory}</strong></div>
        </div>
        <div className="text-slate-500">{parsed.note}</div>
      </div>
    </ToolShell>
  );
};

// 370. HTTP Request Generator
const HttpRequestGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [method, setMethod] = useState<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'>('GET');
  const [url, setUrl] = useState('/api/net/ip');
  const [headersJson, setHeadersJson] = useState('{\n  "Accept": "application/json"\n}');
  const [bodyText, setBodyText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resp, setResp] = useState<{status: number; statusText: string; elapsedMs: number; headers: Array<[string, string]>; body: string} | null>(null);

  const sendReq = async () => {
    setLoading(true);
    setError('');
    setResp(null);
    try {
      const trimmedUrl = url.trim();
      const isRelativeApi = trimmedUrl.startsWith('/') && !trimmedUrl.startsWith('//');
      if (!isRelativeApi) {
        const parsedTarget = new URL(trimmedUrl);
        if (parsedTarget.protocol !== 'http:' && parsedTarget.protocol !== 'https:') {
          throw new Error('Only http://, https://, or relative / paths are permitted.');
        }
      }
      const parsedHeaders = headersJson.trim() ? JSON.parse(headersJson) : {};
      if (!parsedHeaders || typeof parsedHeaders !== 'object' || Array.isArray(parsedHeaders)) {
        throw new Error('Headers must be a JSON object.');
      }
      const started = performance.now();
      const init: RequestInit = {method, headers: parsedHeaders as Record<string, string>};
      if (method !== 'GET' && method !== 'DELETE' && bodyText.length > 0) init.body = bodyText;
      const r = await fetch(trimmedUrl, init);
      const text = await r.text();
      const hdrs: Array<[string, string]> = [];
      r.headers.forEach((v, k) => hdrs.push([k, v]));
      setResp({
        status: r.status,
        statusText: r.statusText,
        elapsedMs: Math.round(performance.now() - started),
        headers: hdrs,
        body: text.slice(0, 64000),
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message}. Note: cross-origin targets block direct browser requests unless CORS permits them.`
          : 'Request failed.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <select value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1 min-w-[220px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={sendReq} disabled={loading} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {loading ? 'Sending...' : 'Send HTTP Request'}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="font-semibold block">Headers (JSON)</span>
            <textarea value={headersJson} onChange={(e) => setHeadersJson(e.target.value)} rows={4} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold block">Request Body (POST/PUT/PATCH)</span>
            <textarea value={bodyText} onChange={(e) => setBodyText(e.target.value)} rows={4} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{error}</div>}
        {resp && (
          <div className="space-y-2 font-mono">
            <div>Status: <strong>{resp.status} {resp.statusText}</strong> · Duration: <strong>{resp.elapsedMs} ms</strong></div>
            <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 max-h-60 overflow-auto">{resp.body || '(empty body)'}</pre>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 371. Webhook Tester
const WebhookTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [endpoint, setEndpoint] = useState('/api/net/upload');
  const [method, setMethod] = useState<'POST' | 'PUT' | 'PATCH'>('POST');
  const [headersRaw, setHeadersRaw] = useState('{"Content-Type": "application/json"}');
  const [payloadRaw, setPayloadRaw] = useState('{\n  "event": "test.webhook",\n  "source": "everything-app",\n  "ok": true\n}');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{status: number; ms: number; responseText: string} | null>(null);

  const jsonValid = useMemo(() => {
    try {
      JSON.parse(payloadRaw);
      JSON.parse(headersRaw || '{}');
      return {ok: true, msg: ''};
    } catch (e) {
      return {ok: false, msg: e instanceof Error ? e.message : 'Invalid JSON'};
    }
  }, [payloadRaw, headersRaw]);

  const dispatchWebhook = async () => {
    setConfirmOpen(false);
    setSending(true);
    setError('');
    setResult(null);
    try {
      const trimmedEndpoint = endpoint.trim();
      const isRelativeApi = trimmedEndpoint.startsWith('/') && !trimmedEndpoint.startsWith('//');
      if (!isRelativeApi) {
        const parsedTarget = new URL(trimmedEndpoint);
        if (parsedTarget.protocol !== 'http:' && parsedTarget.protocol !== 'https:') {
          throw new Error('Only http://, https://, or relative / endpoints are permitted.');
        }
      }
      const hdrs = JSON.parse(headersRaw || '{}') as Record<string, string>;
      const t0 = performance.now();
      const res = await fetch(trimmedEndpoint, {
        method,
        headers: hdrs,
        body: payloadRaw,
      });
      const txt = await res.text();
      setResult({status: res.status, ms: Math.round(performance.now() - t0), responseText: txt.slice(0, 16000)});
    } catch (err) {
      setError(err instanceof Error ? `${err.message} (Cross-origin webhook receivers must allow CORS for direct browser dispatch).` : 'Webhook request failed.');
    } finally {
      setSending(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Sensitive Payload Warning:</strong> Do not transmit production secrets, private tokens, or personal credentials to untrusted third-party webhook endpoints. Requests execute only upon explicit confirmation.
        </div>
        <div className="flex flex-wrap gap-2">
          <select value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value="POST">POST</option><option value="PUT">PUT</option><option value="PATCH">PATCH</option>
          </select>
          <input type="text" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} className="flex-1 min-w-[220px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" disabled={!jsonValid.ok || sending} onClick={() => setConfirmOpen(true)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
            {sending ? 'Dispatching...' : 'Send Webhook Request'}
          </button>
        </div>
        {!jsonValid.ok && <div className="text-rose-600 font-mono">JSON Syntax Error: {jsonValid.msg}</div>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea value={headersRaw} onChange={(e) => setHeadersRaw(e.target.value)} rows={5} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <textarea value={payloadRaw} onChange={(e) => setPayloadRaw(e.target.value)} rows={5} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{error}</div>}
        {result && (
          <div className="space-y-2 font-mono">
            <div>Response: <strong>HTTP {result.status}</strong> in <strong>{result.ms} ms</strong></div>
            <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 max-h-48 overflow-auto">{result.responseText}</pre>
          </div>
        )}
        <ConfirmDialog
          open={confirmOpen}
          title="Confirm Webhook Dispatch"
          description={`Send a ${method} payload to "${endpoint.trim()}"? Only proceed if you trust this endpoint.`}
          confirmLabel="Send Payload"
          onConfirm={dispatchWebhook}
          onCancel={() => setConfirmOpen(false)}
        />
      </div>
    </ToolShell>
  );
};

// 372. URL Encoding Inspector
const UrlEncodingInspectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('https://example.com/search?q=hello%20world&tag=c%2B%2B&page=1');
  const info = useMemo(() => inspectUrlEncoding(input), [input]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={3} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {info.hasInvalidEscapes && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-mono">
            Invalid Escape Sequences Detected: {info.invalidEscapes.join(' · ')}
          </div>
        )}
        <div className="space-y-2 font-mono">
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">encodeURIComponent: <strong>{info.encodedComponent}</strong></div>
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">encodeURI: <strong>{info.encodedFullUri}</strong></div>
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">Decoded Form: <strong>{info.decodedForm}</strong></div>
        </div>
        {info.queryParameters.length > 0 && (
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <table className="w-full text-left font-mono">
              <thead className="bg-slate-50 dark:bg-slate-950"><tr><th className="p-2">Query Key</th><th className="p-2">Decoded Value</th></tr></thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {info.queryParameters.map((q, i) => <tr key={i}><td className="p-2 font-bold">{q.key}</td><td className="p-2 break-all">{q.value}</td></tr>)}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 373. Email Server Record Checker
const EmailServerRecordCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [domainInput, setDomainInput] = useState('gmail.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<{
    mx: Array<{priority: string; host: string; ttl: number}>;
    spfRecords: string[];
    warnings: string[];
    dmarc: string[];
  } | null>(null);

  const inspectMail = async () => {
    setLoading(true);
    setError('');
    setReport(null);
    const domain = validateDomainInput(domainInput);
    if (!domain) {
      setError('Enter a valid email domain (e.g. example.com).');
      setLoading(false);
      return;
    }
    try {
      const [mxRes, txtRes, dmarcRes] = await Promise.all([
        queryDohRecords(domain, 'MX'),
        queryDohRecords(domain, 'TXT'),
        queryDohRecords(`_dmarc.${domain}`, 'TXT').catch(() => ({answers: []})),
      ]);
      const mx = mxRes.answers.map((a) => {
        const parts = a.data.trim().split(/\s+/);
        return {priority: parts[0] || '', host: parts.slice(1).join(' ') || a.data, ttl: a.TTL};
      });
      const txtValues = txtRes.answers.map((a) => a.data);
      const spfEval = evaluateSpfCandidates(txtValues);
      const dmarc = dmarcRes.answers.map((a) => a.data);
      setReport({mx, spfRecords: spfEval.spfRecords, warnings: spfEval.warnings, dmarc});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email DNS record lookup failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input type="text" value={domainInput} onChange={(e) => setDomainInput(e.target.value)} className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={inspectMail} disabled={loading} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {loading ? 'Checking MX & SPF...' : 'Inspect Mail Records'}
          </button>
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{error}</div>}
        {report && (
          <div className="space-y-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-sans font-bold">MX Records ({report.mx.length})</div>
              {report.mx.length === 0 ? <div className="text-slate-500">No MX records found.</div> : report.mx.map((m, i) => (
                <div key={i}>Priority {m.priority} → <strong>{m.host}</strong> (TTL {m.ttl}s)</div>
              ))}
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-sans font-bold">SPF Records (TXT)</div>
              {report.spfRecords.length === 0 ? <div className="text-slate-500">None</div> : report.spfRecords.map((s, i) => <div key={i} className="break-all">{s}</div>)}
              {report.warnings.map((w, i) => <div key={i} className="text-amber-600 font-sans">⚠ {w}</div>)}
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-sans font-bold">_dmarc TXT</div>
              <div className="break-all">{report.dmarc.join(' | ') || 'No _dmarc record returned'}</div>
            </div>
            <div className="font-sans text-slate-500">
              Note: DNS presence and syntax checks cannot verify SMTP inbox deliverability, DKIM private keys, or spam reputation.
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 374. Website TLS Connectivity Checker
const WebsiteTlsConnectivityTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [host, setHost] = useState('example.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{tls: TlsApiResponse; http: InspectApiResponse} | null>(null);

  const runCheck = async () => {
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const cleanHost = host.trim().replace(/^https?:\/\//i, '').split('/')[0].split(':')[0];
      const [tlsRes, httpRes] = await Promise.all([
        fetch('/api/net/tls', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({host: cleanHost, port: 443}),
        }),
        fetch('/api/net/inspect', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({url: `https://${cleanHost}`, mode: 'headers'}),
        }),
      ]);
      const tlsJson = (await tlsRes.json()) as TlsApiResponse;
      const httpJson = (await httpRes.json()) as InspectApiResponse;
      if (!tlsRes.ok) throw new Error(tlsJson.error || 'TLS handshake failed');
      if (!httpRes.ok) throw new Error(httpJson.error || 'HTTPS probe failed');
      setResult({tls: tlsJson, http: httpJson});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'TLS connectivity check failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input type="text" value={host} onChange={(e) => setHost(e.target.value)} className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={runCheck} disabled={loading} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {loading ? 'Testing TLS & HTTPS...' : 'Test HTTPS / TLS'}
          </button>
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{error}</div>}
        {result && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono">
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">TLS Version: <strong>{result.tls.protocol}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Cipher Suite: <strong>{result.tls.cipher}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Certificate Trust: <strong>{result.tls.authorized ? 'Valid' : result.tls.authorizationError}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">HTTPS Status: <strong>{result.http.status} ({result.http.elapsedMs} ms)</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Redirect Hops: <strong>{result.http.hops?.length ?? 1}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Expires: <strong>{result.tls.validTo}</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 375. Network Diagnostic Report
const NetworkDiagnosticReportTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [targetDomain, setTargetDomain] = useState('example.com');
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<Record<string, unknown> | null>(null);

  const generateReport = async () => {
    setRunning(true);
    const navConn = (navigator as unknown as {connection?: {effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean}}).connection;
    let rttMs: number | null = null;
    try {
      const t0 = performance.now();
      await fetch(`/api/net/ip?t=${Date.now()}`, {cache: 'no-store'});
      rttMs = Math.round(performance.now() - t0);
    } catch {
      rttMs = null;
    }

    let dnsResult: unknown = 'Skipped or offline';
    const domain = validateDomainInput(targetDomain);
    if (domain) {
      try {
        dnsResult = await queryDohRecords(domain, 'A');
      } catch (e) {
        dnsResult = e instanceof Error ? e.message : 'DoH unreachable';
      }
    }

    let httpResult: unknown = 'Skipped';
    if (domain) {
      try {
        const res = await fetch('/api/net/inspect', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({url: `https://${domain}`, mode: 'headers'}),
        });
        httpResult = await res.json();
      } catch (e) {
        httpResult = e instanceof Error ? e.message : 'Inspect failed';
      }
    }

    setReport({
      generatedAt: new Date().toISOString(),
      browserOnline: typeof navigator !== 'undefined' ? navigator.onLine : null,
      networkInformationApi: navConn
        ? {effectiveType: navConn.effectiveType, downlinkMbpsEstimate: navConn.downlink, rttMsEstimate: navConn.rtt, saveData: navConn.saveData}
        : 'Unavailable in this browser',
      measuredOriginRttMs: rttMs,
      targetDomain: domain || targetDomain,
      dnsProbe: dnsResult,
      httpProbe: httpResult,
      limitations: [
        'Browsers cannot access OS Wi-Fi SSID/BSSID, raw ICMP ping, traceroute hops, ARP tables, or device MAC addresses.',
        'NetworkInformation metrics are coarse browser heuristics.',
      ],
    });
    setRunning(false);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input type="text" value={targetDomain} onChange={(e) => setTargetDomain(e.target.value)} placeholder="example.com" className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={generateReport} disabled={running} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {running ? 'Building Diagnostic Report...' : 'Run Diagnostic Report'}
          </button>
          {report && (
            <>
              <button type="button" onClick={() => downloadText(JSON.stringify(report, null, 2), 'network-diagnostic-report.json', 'application/json')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
                Export JSON
              </button>
              <button type="button" onClick={() => downloadText(JSON.stringify(report, null, 2), 'network-diagnostic-report.txt')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
                Export TXT
              </button>
            </>
          )}
        </div>
        {report && (
          <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono max-h-96 overflow-auto">
            {JSON.stringify(report, null, 2)}
          </pre>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch04Suite14Tool(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b4-351': return <InternetSpeedTestTool {...props} />;
    case 'b4-352': return <PingTestTool {...props} />;
    case 'b4-353': return <WebsiteResponseTimeTool {...props} />;
    case 'b4-354': return <HttpHeaderViewerTool {...props} />;
    case 'b4-355': return <DnsRecordLookupTool {...props} />;
    case 'b4-356': return <DomainInfoLookupTool {...props} />;
    case 'b4-357': return <IpAddressInfoTool {...props} />;
    case 'b4-358': return <IpAddressCalculatorTool {...props} />;
    case 'b4-359': return <SubnetCalculatorTool {...props} />;
    case 'b4-360': return <MacAddressFormatterTool {...props} />;
    case 'b4-361': return <PortReferenceLookupTool {...props} />;
    case 'b4-362': return <UrlRedirectInspectorTool {...props} />;
    case 'b4-363': return <WebsiteAvailabilityCheckerTool {...props} />;
    case 'b4-364': return <SslExpiryCheckerTool {...props} />;
    case 'b4-365': return <NetworkDataSizeCalcTool {...props} />;
    case 'b4-366': return <BandwidthCalculatorTool {...props} />;
    case 'b4-367': return <IpRangeGeneratorTool {...props} />;
    case 'b4-368': return <Ipv4ToIpv6ExplainerTool {...props} />;
    case 'b4-369': return <UserAgentParserTool {...props} />;
    case 'b4-370': return <HttpRequestGeneratorTool {...props} />;
    case 'b4-371': return <WebhookTesterTool {...props} />;
    case 'b4-372': return <UrlEncodingInspectorTool {...props} />;
    case 'b4-373': return <EmailServerRecordCheckerTool {...props} />;
    case 'b4-374': return <WebsiteTlsConnectivityTool {...props} />;
    case 'b4-375': return <NetworkDiagnosticReportTool {...props} />;
    default: return null;
  }
}

export {parseIpv4ToUint32, formatBytes};
