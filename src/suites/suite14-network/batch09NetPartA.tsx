import React, {useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {fetchWithTimeout, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyzeIpv6,
  buildFormattedDnsRecord,
  calcIpRangeFromCidr,
  calcNetworkTimingStats,
  convertIpv4AllFormats,
  formatMacAddress,
} from './batch09NetEngines';
import {calcIpv4Subnet} from './networkEngines';

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100';
const btnPrimaryCls =
  'h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40';
const btnGhostCls =
  'h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800';

// #851 Public IP Information Viewer (ONLINE_REQUIRED)
const PublicIpViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [busy, setBusy] = useState(false);
  const [serverIp, setServerIp] = useState<{ip: string; userAgent: string; timestamp: string} | null>(null);
  const [ipifyIp, setIpifyIp] = useState<string>('');
  const [error, setError] = useState('');

  const fetchIp = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await fetchWithTimeout('/api/net/ip', {cache: 'no-store'}, 8000);
      if (!r.ok) throw new Error(`Server endpoint returned HTTP ${r.status}`);
      const data = (await r.json()) as {ip: string; userAgent: string; timestamp: string};
      setServerIp(data);
      try {
        const ext = await fetchWithTimeout('https://api64.ipify.org?format=json', {}, 5000);
        if (ext.ok) {
          const j = (await ext.json()) as {ip?: string};
          setIpifyIp(j.ip || '');
        }
      } catch {
        setIpifyIp('Blocked or unreachable from this browser context');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to determine public IP.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={fetchIp} disabled={busy} className={btnPrimaryCls}>
              {busy ? 'Querying IP Endpoints...' : 'Fetch Public IP'}
            </button>
            <span className="text-slate-500">Queries server request header IP (/api/net/ip) and optional external ipify echo.</span>
          </div>
          {error && <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{error}</div>}
          {serverIp && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="font-sans text-slate-500">Observed Client IP (via /api/net/ip)</div>
                <strong className="text-base">{serverIp.ip}</strong>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="font-sans text-slate-500">Public Echo (api64.ipify.org)</div>
                <strong className="text-base">{ipifyIp || 'Not queried'}</strong>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 md:col-span-2">
                <div>Checked At: {serverIp.timestamp}</div>
                <div className="text-slate-500 break-all mt-1">Observed User-Agent: {serverIp.userAgent || 'Unavailable'}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #852 Local Network Information Viewer (DEVICE_DEPENDENT)
const LocalNetworkViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tick, setTick] = useState(0);
  const info = useMemo(() => {
    void tick;
    const nav = navigator as Navigator & {
      connection?: {effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean; type?: string};
    };
    return {
      online: navigator.onLine,
      connectionSupported: Boolean(nav.connection),
      type: nav.connection?.type || 'Unavailable in this browser',
      effectiveType: nav.connection?.effectiveType || 'Unavailable',
      downlink: nav.connection?.downlink !== undefined ? `${nav.connection.downlink} Mbps (browser estimate)` : 'Unavailable',
      rtt: nav.connection?.rtt !== undefined ? `${nav.connection.rtt} ms (browser estimate)` : 'Unavailable',
      saveData: nav.connection?.saveData !== undefined ? String(nav.connection.saveData) : 'Unavailable',
    };
  }, [tick]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Browser Privacy Restriction:</strong> Web browsers intentionally withhold local private IPv4/IPv6 addresses, default gateway, subnet mask, DNS server IPs, Wi-Fi SSID, and hardware MAC addresses. Only standard Network Information API properties are shown below.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-semibold">Browser-Exposed Connection State</h3>
            <button type="button" onClick={() => setTick((t) => t + 1)} className={btnGhostCls}>Refresh Snapshot</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><span className="font-sans text-slate-500 block">Online State</span><strong>{info.online ? 'Online' : 'Offline'}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><span className="font-sans text-slate-500 block">Connection Type</span><strong>{info.type}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><span className="font-sans text-slate-500 block">Effective Type</span><strong>{info.effectiveType}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><span className="font-sans text-slate-500 block">Downlink Estimate</span><strong>{info.downlink}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><span className="font-sans text-slate-500 block">Estimated RTT</span><strong>{info.rtt}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><span className="font-sans text-slate-500 block">Save-Data Flag</span><strong>{info.saveData}</strong></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #853 Internet Speed Test (ONLINE_REQUIRED)
const InternetSpeedTestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [payloadBytes, setPayloadBytes] = useState(1048576);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState<{dlMbps: number; ulMbps: number; rttMs: number; testedAt: string} | null>(null);

  const runTest = async () => {
    setBusy(true);
    setErr('');
    try {
      const p0 = performance.now();
      await fetchWithTimeout(`/api/net/ip?t=${Date.now()}`, {cache: 'no-store'}, 8000);
      const rttMs = Math.round(performance.now() - p0);

      const d0 = performance.now();
      const dlResp = await fetchWithTimeout(`/api/net/speedtest?bytes=${payloadBytes}&t=${Date.now()}`, {cache: 'no-store'}, 20000);
      if (!dlResp.ok) throw new Error(`Download test failed (${dlResp.status})`);
      const dlBuf = await dlResp.arrayBuffer();
      const dlSec = Math.max(0.001, (performance.now() - d0) / 1000);
      const dlMbps = (dlBuf.byteLength * 8) / (dlSec * 1_000_000);

      const ulPayload = new Uint8Array(Math.min(payloadBytes, 2097152));
      ulPayload.fill(0x41);
      const u0 = performance.now();
      const ulResp = await fetchWithTimeout('/api/net/upload', {method: 'POST', body: ulPayload, headers: {'Content-Type': 'application/octet-stream'}}, 20000);
      if (!ulResp.ok) throw new Error(`Upload test failed (${ulResp.status})`);
      await ulResp.json();
      const ulSec = Math.max(0.001, (performance.now() - u0) / 1000);
      const ulMbps = (ulPayload.byteLength * 8) / (ulSec * 1_000_000);

      setRes({dlMbps, ulMbps, rttMs, testedAt: new Date().toISOString()});
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Speed test failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Measurement Note:</strong> Measures real HTTP download and upload throughput between your browser and the app backend (<code>/api/net/speedtest</code> and <code>/api/net/upload</code>). Results reflect link speed plus server proximity and browser overhead.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap gap-3 items-center">
            <select value={payloadBytes} onChange={(e) => setPayloadBytes(Number(e.target.value))} className={`${inputCls} w-48 font-mono`}>
              <option value={262144}>256 KB Payload</option>
              <option value={1048576}>1 MiB Payload</option>
              <option value={2097152}>2 MiB Payload</option>
            </select>
            <button type="button" onClick={runTest} disabled={busy} className={btnPrimaryCls}>{busy ? 'Measuring Transfer...' : 'Run Download & Upload Test'}</button>
          </div>
          {err && <div className="text-rose-600 font-mono">{err}</div>}
          {res && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono tabular-nums">
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800"><span className="font-sans text-slate-500 block">Download</span><strong className="text-xl text-emerald-600">{res.dlMbps.toFixed(2)} Mbps</strong></div>
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800"><span className="font-sans text-slate-500 block">Upload</span><strong className="text-xl text-blue-600">{res.ulMbps.toFixed(2)} Mbps</strong></div>
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800"><span className="font-sans text-slate-500 block">HTTP RTT</span><strong className="text-xl">{res.rttMs} ms</strong><div className="text-[11px] text-slate-400">{res.testedAt}</div></div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #854 Latency Tester (ONLINE_REQUIRED)
const LatencyTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [targetUrl, setTargetUrl] = useState('/api/net/ip');
  const [probeCount, setProbeCount] = useState('5');
  const [samples, setSamples] = useState<Array<{idx: number; ok: boolean; durationMs: number; status?: number; error?: string}>>([]);
  const [busy, setBusy] = useState(false);

  const runProbes = async () => {
    setBusy(true);
    const n = Math.max(1, Math.min(25, Number(probeCount) || 5));
    const out: typeof samples = [];
    for (let i = 0; i < n; i++) {
      const sep = targetUrl.includes('?') ? '&' : '?';
      const t0 = performance.now();
      try {
        const r = await fetchWithTimeout(`${targetUrl}${sep}_p=${Date.now()}-${i}`, {cache: 'no-store'}, 7000);
        const dur = Math.round(performance.now() - t0);
        out.push({idx: i + 1, ok: r.ok, durationMs: dur, status: r.status});
      } catch (e) {
        const dur = Math.round(performance.now() - t0);
        out.push({idx: i + 1, ok: false, durationMs: dur, error: e instanceof Error ? e.message : 'Request failed'});
      }
      setSamples([...out]);
    }
    setBusy(false);
  };

  const stats = useMemo(() => calcNetworkTimingStats(samples), [samples]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>HTTP Round-Trip Timing:</strong> Measures HTTP fetch response time, not raw OS ICMP ping packets (browsers do not expose raw ICMP sockets).
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} className={`${inputCls} flex-1 min-w-[220px] font-mono`} />
            <input type="number" min={1} max={25} value={probeCount} onChange={(e) => setProbeCount(e.target.value)} className={`${inputCls} w-24 font-mono`} />
            <button type="button" onClick={runProbes} disabled={busy} className={btnPrimaryCls}>{busy ? 'Probing...' : 'Run Latency Probes'}</button>
          </div>
          {samples.length > 0 && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono tabular-nums">
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Min: <strong>{stats.minMs ?? '-'} ms</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Avg: <strong>{stats.avgMs ?? '-'} ms</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Max: <strong>{stats.maxMs ?? '-'} ms</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Jitter: <strong>{stats.jitterMs ?? '-'} ms</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Failed: <strong>{stats.failed}/{stats.attempts}</strong></div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                {samples.map((s) => (
                  <div key={s.idx} className="py-1.5 flex justify-between">
                    <span>Probe #{s.idx}</span>
                    <span className={s.ok ? 'text-emerald-600' : 'text-rose-600'}>{s.ok ? `HTTP ${s.status} · ${s.durationMs} ms` : `${s.error || 'Error'} (${s.durationMs} ms)`}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #855 Packet Loss Observer (ONLINE_REQUIRED)
const PacketLossObserverTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [endpoint, setEndpoint] = useState('/api/net/ip');
  const [burstSize, setBurstSize] = useState('10');
  const [samples, setSamples] = useState<Array<{ok: boolean; durationMs: number; status?: number; error?: string}>>([]);
  const [busy, setBusy] = useState(false);

  const runBurst = async () => {
    setBusy(true);
    const total = Math.max(3, Math.min(30, Number(burstSize) || 10));
    const list: typeof samples = [];
    for (let i = 0; i < total; i++) {
      const sep = endpoint.includes('?') ? '&' : '?';
      const t0 = performance.now();
      try {
        const r = await fetchWithTimeout(`${endpoint}${sep}_b=${Date.now()}-${i}`, {cache: 'no-store'}, 5000);
        list.push({ok: r.ok, durationMs: Math.round(performance.now() - t0), status: r.status});
      } catch (e) {
        list.push({ok: false, durationMs: Math.round(performance.now() - t0), error: e instanceof Error ? e.message : 'Timeout/Network error'});
      }
      setSamples([...list]);
    }
    setBusy(false);
  };

  const stats = useMemo(() => calcNetworkTimingStats(samples), [samples]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>HTTP Failure vs IP Packet Loss:</strong> Browsers observe HTTP request success/timeout/failure rates rather than raw IP/UDP packet loss. CORS blocks or rate limits also register as failed requests.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input value={endpoint} onChange={(e) => setEndpoint(e.target.value)} className={`${inputCls} flex-1 min-w-[200px] font-mono`} />
            <select value={burstSize} onChange={(e) => setBurstSize(e.target.value)} className={`${inputCls} w-32 font-mono`}>
              <option value="5">5 Probes</option><option value="10">10 Probes</option><option value="20">20 Probes</option>
            </select>
            <button type="button" onClick={runBurst} disabled={busy} className={btnPrimaryCls}>{busy ? 'Observing Burst...' : 'Start Probe Burst'}</button>
          </div>
          {samples.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums pt-2">
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Attempts: <strong>{stats.attempts}</strong></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 text-emerald-600">Succeeded: <strong>{stats.succeeded}</strong></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 text-rose-600">Failed: <strong>{stats.failed}</strong></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Failure Rate: <strong>{stats.failurePct}%</strong></div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #856 DNS Record Lookup (ONLINE_REQUIRED)
const DnsRecordLookupTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [domain, setDomain] = useState('example.com');
  const [rtype, setRtype] = useState('A');
  const [provider, setProvider] = useState<'cloudflare' | 'google'>('cloudflare');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{providerLabel: string; ms: number; status: number; answers: Array<{name: string; type: number; TTL: number; data: string}>; error?: string} | null>(null);

  const queryDns = async () => {
    setBusy(true);
    const t0 = performance.now();
    const url =
      provider === 'cloudflare'
        ? `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain.trim())}&type=${rtype}`
        : `https://dns.google/resolve?name=${encodeURIComponent(domain.trim())}&type=${rtype}`;
    try {
      const r = await fetchWithTimeout(url, {headers: provider === 'cloudflare' ? {Accept: 'application/dns-json'} : undefined}, 8000);
      const data = (await r.json()) as {Status?: number; Answer?: Array<{name: string; type: number; TTL: number; data: string}>};
      setResult({
        providerLabel: provider === 'cloudflare' ? 'Cloudflare DoH (1.1.1.1)' : 'Google Public DNS (8.8.8.8)',
        ms: Math.round(performance.now() - t0),
        status: data.Status ?? r.status,
        answers: data.Answer || [],
      });
    } catch (e) {
      setResult({
        providerLabel: provider,
        ms: Math.round(performance.now() - t0),
        status: -1,
        answers: [],
        error: e instanceof Error ? e.message : 'DoH query failed',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="Domain (e.g. example.com)" className={`${inputCls} flex-1 min-w-[200px] font-mono`} />
            <select value={rtype} onChange={(e) => setRtype(e.target.value)} className={`${inputCls} w-28 font-mono`}>
              <option>A</option><option>AAAA</option><option>CNAME</option><option>MX</option><option>TXT</option><option>NS</option><option>SOA</option>
            </select>
            <select value={provider} onChange={(e) => setProvider(e.target.value as 'cloudflare' | 'google')} className={`${inputCls} w-44`}>
              <option value="cloudflare">Cloudflare DoH</option><option value="google">Google DNS DoH</option>
            </select>
            <button type="button" onClick={queryDns} disabled={busy || !domain.trim()} className={btnPrimaryCls}>{busy ? 'Querying...' : 'Lookup DNS'}</button>
          </div>

          {result && (
            <div className="space-y-2 pt-2">
              <div className="font-mono text-slate-500">Provider: {result.providerLabel} · Time: {result.ms} ms · DNS RCODE: {result.status}</div>
              {result.error ? (
                <div className="text-rose-600 font-mono">{result.error}</div>
              ) : result.answers.length === 0 ? (
                <div className="text-slate-500">No {rtype} answer records returned for {domain}.</div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg font-mono">
                  {result.answers.map((a, i) => (
                    <div key={i} className="p-2.5 flex flex-wrap justify-between gap-2">
                      <span className="break-all font-semibold">{a.data}</span>
                      <span className="text-slate-500">TTL {a.TTL}s</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #857 DNS Propagation Comparator (ONLINE_REQUIRED)
const DnsPropagationComparatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [domain, setDomain] = useState('example.com');
  const [rtype, setRtype] = useState('A');
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Array<{resolver: string; ms: number; answers: string[]; error?: string}>>([]);

  const compare = async () => {
    setBusy(true);
    const runOne = async (resolver: string, url: string, headers?: Record<string, string>) => {
      const t0 = performance.now();
      try {
        const r = await fetchWithTimeout(url, {headers}, 8000);
        const j = (await r.json()) as {Answer?: Array<{data: string; TTL: number}>};
        return {resolver, ms: Math.round(performance.now() - t0), answers: (j.Answer || []).map((a) => `${a.data} (TTL ${a.TTL}s)`)};
      } catch (e) {
        return {resolver, ms: Math.round(performance.now() - t0), answers: [], error: e instanceof Error ? e.message : 'Failed'};
      }
    };
    const out = await Promise.all([
      runOne('Cloudflare (1.1.1.1 DoH)', `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain.trim())}&type=${rtype}`, {Accept: 'application/dns-json'}),
      runOne('Google Public DNS (8.8.8.8 DoH)', `https://dns.google/resolve?name=${encodeURIComponent(domain.trim())}&type=${rtype}`),
    ]);
    setRows(out);
    setBusy(false);
  };

  const valuesMatch = useMemo(() => {
    if (rows.length < 2) return null;
    const norm = (arr: string[]) => arr.map((s) => s.replace(/\s+\(TTL \d+s\)$/, '')).sort().join('|');
    return norm(rows[0].answers) === norm(rows[1].answers);
  }, [rows]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Resolver Comparison Caveat:</strong> Compares responses across accessible public DoH resolvers (Cloudflare and Google) only; agreement between two resolvers does not prove complete global DNS propagation.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input value={domain} onChange={(e) => setDomain(e.target.value)} className={`${inputCls} flex-1 min-w-[200px] font-mono`} />
            <select value={rtype} onChange={(e) => setRtype(e.target.value)} className={`${inputCls} w-28 font-mono`}>
              <option>A</option><option>AAAA</option><option>CNAME</option><option>MX</option><option>TXT</option><option>NS</option>
            </select>
            <button type="button" onClick={compare} disabled={busy} className={btnPrimaryCls}>{busy ? 'Comparing...' : 'Compare Resolvers'}</button>
          </div>
          {valuesMatch !== null && (
            <div className={`font-semibold ${valuesMatch ? 'text-emerald-600' : 'text-amber-600'}`}>
              {valuesMatch ? 'Answer sets match between queried resolvers.' : 'Differences detected between queried resolvers.'}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono">
            {rows.map((r) => (
              <div key={r.resolver} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="flex justify-between font-bold"><span>{r.resolver}</span><span>{r.ms} ms</span></div>
                {r.error ? <div className="text-rose-600">{r.error}</div> : r.answers.length === 0 ? <div className="text-slate-500">No records</div> : r.answers.map((a, i) => <div key={i} className="break-all">{a}</div>)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #858 DNS Record Format Builder (OFFLINE)
const DnsRecordFormatBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [type, setType] = useState<'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS'>('A');
  const [host, setHost] = useState('@');
  const [ttl, setTtl] = useState('300');
  const [value, setValue] = useState('93.184.216.34');
  const [priority, setPriority] = useState('10');

  const res = useMemo(() => buildFormattedDnsRecord({type, host, ttl: Number(ttl) || 300, value, priority: Number(priority) || 10}), [type, host, ttl, value, priority]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? res.zoneLine : ''}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Formatting Helper Only:</strong> Generates BIND-style zone file syntax locally for copy-paste into your DNS registrar/provider. Does not publish or modify live DNS records.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span>Record Type</span>
              <select
                value={type}
                onChange={(e) => {
                  const next = e.target.value as typeof type;
                  setType(next);
                  if (next === 'A') setValue('93.184.216.34');
                  else if (next === 'AAAA') setValue('2001:db8::1');
                  else if (next === 'MX') setValue('mail.example.com');
                  else if (next === 'TXT') setValue('v=spf1 ~all');
                  else setValue('target.example.com');
                }}
                className={inputCls}
              >
                <option>A</option><option>AAAA</option><option>CNAME</option><option>MX</option><option>TXT</option><option>NS</option>
              </select>
            </label>
            <label className="space-y-1"><span>Host / Name</span><input value={host} onChange={(e) => setHost(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>TTL (seconds)</span><input type="number" value={ttl} onChange={(e) => setTtl(e.target.value)} className={`${inputCls} font-mono`} /></label>
            {type === 'MX' && <label className="space-y-1"><span>Priority</span><input type="number" value={priority} onChange={(e) => setPriority(e.target.value)} className={`${inputCls} font-mono`} /></label>}
          </div>
          <label className="block space-y-1"><span>Value / Target</span><input value={value} onChange={(e) => setValue(e.target.value)} className={`${inputCls} font-mono`} /></label>
          {res.ok ? (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div className="text-sm font-bold break-all">{res.zoneLine}</div>
              <div className="font-sans text-slate-500">{res.exampleHint}</div>
            </div>
          ) : (
            <div className="text-rose-600 font-mono">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #859 Subnet Calculator (OFFLINE)
const SubnetCalcToolB9: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ip, setIp] = useState('192.168.10.25');
  const [cidrOrMask, setCidrOrMask] = useState('24');
  const res = useMemo(() => calcIpv4Subnet(ip, cidrOrMask), [ip, cidrOrMask]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1"><span>IPv4 Address</span><input value={ip} onChange={(e) => setIp(e.target.value)} className={`${inputCls} font-mono`} /></label>
          <label className="space-y-1"><span>CIDR Prefix (/0–/32) or Subnet Mask</span><input value={cidrOrMask} onChange={(e) => setCidrOrMask(e.target.value)} className={`${inputCls} font-mono`} /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Network: <strong>{res.networkAddress}/{res.cidr}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Broadcast: <strong>{res.broadcastAddress}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Subnet Mask: <strong>{res.subnetMask}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">First Usable: <strong>{res.firstHost}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Last Usable: <strong>{res.lastHost}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Usable Hosts: <strong>{res.usableHosts.toLocaleString()}</strong> / {res.totalAddresses.toLocaleString()}</div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 sm:col-span-3">Scope: {res.scope} · {res.ipClass} · Binary IP: {res.binaryIp}</div>
          </div>
        ) : <div className="text-rose-600">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #860 IPv4 Address Converter (OFFLINE)
const Ipv4AddressConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('192.168.1.1');
  const [mode, setMode] = useState<'auto' | 'dotted' | 'binary' | 'hex' | 'integer'>('auto');
  const res = useMemo(() => convertIpv4AllFormats(input, mode), [input, mode]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="192.168.1.1, 0xC0A80101, or integer" className={`${inputCls} sm:col-span-2 font-mono`} />
          <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className={inputCls}>
            <option value="auto">Auto Detect Format</option><option value="dotted">Dotted Decimal</option><option value="binary">32-bit Binary</option><option value="hex">Hexadecimal</option><option value="integer">32-bit Integer</option>
          </select>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Dotted Decimal: <strong>{res.dotted}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Unsigned Integer: <strong>{res.integer}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Hexadecimal: <strong>{res.hexWithPrefix}</strong> ({res.hexPlain})</div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Binary (Grouped): <strong>{res.binaryGrouped}</strong></div>
          </div>
        ) : <div className="text-rose-600">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #861 IPv6 Address Expander and Compressor (OFFLINE)
const Ipv6ExpanderCompressorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('2001:db8:0:0:1::a/64');
  const res = useMemo(() => analyzeIpv6(input), [input]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Enter IPv6 address (with optional /prefix)" className={`${inputCls} font-mono`} />
        {res.ok ? (
          <div className="space-y-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Expanded (32 hex): <strong>{res.expanded}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">RFC 5952 Compressed: <strong>{res.compressed}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Network Prefix (/{res.prefixLength}): <strong>{res.networkPrefix}</strong> · {res.classification}</div>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {res.expanded.split(':').map((g, i) => (
                <div key={i} className="p-2 rounded border border-slate-200 dark:border-slate-800 text-center">
                  <div className="text-[10px] text-slate-400">H{i + 1}</div>
                  <strong>{g}</strong>
                </div>
              ))}
            </div>
          </div>
        ) : <div className="text-rose-600">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #862 IP Range Calculator (OFFLINE)
const IpRangeCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cidrInput, setCidrInput] = useState('10.20.0.0/22');
  const [splitPrefix, setSplitPrefix] = useState('24');
  const res = useMemo(() => calcIpRangeFromCidr(cidrInput, Number(splitPrefix)), [cidrInput, splitPrefix]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1"><span>IPv4 CIDR Block</span><input value={cidrInput} onChange={(e) => setCidrInput(e.target.value)} className={`${inputCls} font-mono`} /></label>
          <label className="space-y-1"><span>Optional Split Prefix (/0–/32)</span><input type="number" min={0} max={32} value={splitPrefix} onChange={(e) => setSplitPrefix(e.target.value)} className={`${inputCls} font-mono`} /></label>
        </div>
        {res.ok && res.subnet ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Start Address: <strong>{res.startAddress}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">End Address: <strong>{res.endAddress}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Total IPs: <strong>{res.subnet.totalAddresses.toLocaleString()}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Usable Hosts: <strong>{res.subnet.usableHosts.toLocaleString()}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 sm:col-span-2">Child /{splitPrefix} Subnets: <strong>{res.childSubnetCount !== null ? res.childSubnetCount.toLocaleString() : `Prefix must be ≥ /${res.subnet.cidr}`}</strong></div>
          </div>
        ) : <div className="text-rose-600">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #863 MAC Address Format Converter (OFFLINE)
const MacFormatConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [macInput, setMacInput] = useState('b8:27:eb:12:34:56');
  const res = useMemo(() => formatMacAddress(macInput), [macInput]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Offline Formatter:</strong> Formats user-provided MAC addresses across notation styles; browsers cannot read hardware MAC addresses from your device or local network.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <input value={macInput} onChange={(e) => setMacInput(e.target.value)} placeholder="Enter MAC address (colon, hyphen, dot, or bare hex)" className={`${inputCls} font-mono`} />
          {res.ok ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Colon Separated: <strong>{res.colonUpper}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Hyphen Separated: <strong>{res.hyphenUpper}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Cisco Dot Notation: <strong>{res.dotLower}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Bare Uppercase: <strong>{res.bareUpper}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 sm:col-span-2">{res.transmissionType} · {res.administration}</div>
            </div>
          ) : <div className="text-rose-600">{res.error}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch09NetPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b9-851': return <PublicIpViewerTool {...props} />;
    case 'b9-852': return <LocalNetworkViewerTool {...props} />;
    case 'b9-853': return <InternetSpeedTestTool {...props} />;
    case 'b9-854': return <LatencyTesterTool {...props} />;
    case 'b9-855': return <PacketLossObserverTool {...props} />;
    case 'b9-856': return <DnsRecordLookupTool {...props} />;
    case 'b9-857': return <DnsPropagationComparatorTool {...props} />;
    case 'b9-858': return <DnsRecordFormatBuilderTool {...props} />;
    case 'b9-859': return <SubnetCalcToolB9 {...props} />;
    case 'b9-860': return <Ipv4AddressConverterTool {...props} />;
    case 'b9-861': return <Ipv6ExpanderCompressorTool {...props} />;
    case 'b9-862': return <IpRangeCalculatorTool {...props} />;
    case 'b9-863': return <MacFormatConverterTool {...props} />;
    default: return null;
  }
}
