import React, {useEffect, useState} from 'react';
import QRCode from 'qrcode';
import {ToolShell} from '../../components/ui/ToolShell';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch04Suite14Tool} from './batch04Network';
import {renderBatch09NetPartA} from './batch09NetPartA';
import {renderBatch09NetPartB} from './batch09NetPartB';

const SubnetCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ip, setIp] = useState('192.168.1.42');
  const [cidr, setCidr] = useState(24);

  const octets = ip.trim().split('.').map(Number);
  const validIp = octets.length === 4 && octets.every((o) => Number.isInteger(o) && o >= 0 && o <= 255);
  const ipNum = validIp ? ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0 : 0;
  const mask = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0;
  const net = (ipNum & mask) >>> 0;
  const bcast = (net | (~mask >>> 0)) >>> 0;
  const toIp = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  const hosts = cidr >= 31 ? (cidr === 32 ? 1 : 2) : Math.pow(2, 32 - cidr) - 2;

  const [ipv6, setIpv6] = useState('2001:0db8::1');
  const [mac, setMac] = useState('aa-bb-cc-dd-ee-ff');

  const expandIpv6 = (addr: string) => {
    const clean = addr.trim().toLowerCase();
    const parts = clean.split('::');
    if (parts.length > 2) return null;
    const left = parts[0] ? parts[0].split(':') : [];
    const right = parts[1] !== undefined ? (parts[1] ? parts[1].split(':') : []) : [];
    const groups = parts.length === 2
      ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right]
      : left;
    if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
    return groups.map((g) => g.padStart(4, '0')).join(':');
  };
  const v6Full = expandIpv6(ipv6);
  const v6Compact = v6Full
    ? v6Full.split(':').map((g) => g.replace(/^0+/, '') || '0').join(':').replace(/(^|:)(0:)+0(:|$)/, '::')
    : null;
  const macHex = mac.replace(/[^0-9a-fA-F]/g, '').toLowerCase();
  const validMac = macHex.length === 12;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div><label>IPv4 Address</label><input type="text" value={ip} onChange={(e) => setIp(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div><label>CIDR Prefix (/{cidr})</label><input type="range" min={0} max={32} value={cidr} onChange={(e) => setCidr(Number(e.target.value))} className="w-full mt-3" /></div>
          </div>
          {validIp ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Network: <strong>{toIp(net)}/{cidr}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Subnet Mask: <strong>{toIp(mask)}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Broadcast: <strong>{toIp(bcast)}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">First Host: <strong>{cidr < 31 ? toIp(net + 1) : toIp(net)}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Last Host: <strong>{cidr < 31 ? toIp(bcast - 1) : toIp(bcast)}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Usable Hosts: <strong>{hosts.toLocaleString()}</strong></div>
            </div>
          ) : <p className="text-xs text-rose-600">Enter a valid IPv4 address (e.g. 10.0.0.1).</p>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold text-sm">IPv6 Expand / Compress</div>
            <input type="text" value={ipv6} onChange={(e) => setIpv6(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            {v6Full ? (
              <div className="font-mono space-y-1"><div>Expanded: <strong>{v6Full}</strong></div><div>Compressed: <strong>{v6Compact}</strong></div></div>
            ) : <div className="text-rose-600">Invalid IPv6 address</div>}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold text-sm">MAC Address Normalizer</div>
            <input type="text" value={mac} onChange={(e) => setMac(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            {validMac ? (
              <div className="font-mono space-y-1">
                <div>Colon: <strong>{macHex.match(/.{2}/g)?.join(':').toUpperCase()}</strong></div>
                <div>Hyphen: <strong>{macHex.match(/.{2}/g)?.join('-').toUpperCase()}</strong> · Cisco: <strong>{macHex.match(/.{4}/g)?.join('.')}</strong></div>
              </div>
            ) : <div className="text-rose-600">Enter 12 hex characters</div>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const NetworkOfflineRefTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [q, setQ] = useState('');
  const [uaInput, setUaInput] = useState(navigator.userAgent);
  const [urlCodec, setUrlCodec] = useState('https://example.com/search?q=hello world&tag=a+b');
  const [ssid, setSsid] = useState('HomeWiFi');
  const [wifiPass, setWifiPass] = useState('SuperSecret2026');
  const [wifiQr, setWifiQr] = useState('');

  useEffect(() => {
    const payload = `WIFI:T:WPA;S:${ssid};P:${wifiPass};;`;
    QRCode.toDataURL(payload, {width: 160, margin: 1}).then(setWifiQr).catch(() => {});
  }, [ssid, wifiPass]);

  const parsedUa = (() => {
    const os = /Android/i.test(uaInput) ? 'Android' : /iPhone|iPad/i.test(uaInput) ? 'iOS' : /Windows/i.test(uaInput) ? 'Windows' : /Mac OS X/i.test(uaInput) ? 'macOS' : /Linux/i.test(uaInput) ? 'Linux' : 'Unknown OS';
    const browser = /Edg\//i.test(uaInput) ? 'Edge' : /Chrome\//i.test(uaInput) ? 'Chrome/Chromium' : /Firefox\//i.test(uaInput) ? 'Firefox' : /Safari\//i.test(uaInput) ? 'Safari' : 'Other';
    const engine = /Gecko\//i.test(uaInput) && /Firefox/i.test(uaInput) ? 'Gecko' : /AppleWebKit/i.test(uaInput) ? 'WebKit/Blink' : 'Other';
    return `${os} · ${browser} · ${engine}`;
  })();

  const PORTS = [
    [20, 'TCP', 'FTP Data'], [21, 'TCP', 'FTP Control'], [22, 'TCP', 'SSH'], [25, 'TCP', 'SMTP'], [53, 'TCP/UDP', 'DNS'],
    [80, 'TCP', 'HTTP'], [110, 'TCP', 'POP3'], [123, 'UDP', 'NTP'], [143, 'TCP', 'IMAP'], [443, 'TCP/UDP', 'HTTPS / QUIC'],
    [465, 'TCP', 'SMTPS'], [587, 'TCP', 'SMTP Submission'], [993, 'TCP', 'IMAPS'], [3306, 'TCP', 'MySQL'], [5432, 'TCP', 'PostgreSQL'], [6379, 'TCP', 'Redis'], [8080, 'TCP', 'HTTP Alt'],
  ] as const;
  const filtered = PORTS.filter(([p, , name]) => !q || String(p).includes(q) || name.toLowerCase().includes(q.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="font-bold text-sm">User-Agent Parser & URL Codec</div>
          <input type="text" value={uaInput} onChange={(e) => setUaInput(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="font-mono text-slate-600 dark:text-slate-400">Detected: <strong>{parsedUa}</strong></div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <input type="text" value={urlCodec} onChange={(e) => setUrlCodec(e.target.value)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="flex gap-2">
              <button type="button" onClick={() => setUrlCodec(encodeURIComponent(urlCodec))} className="px-3 py-1.5 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">URL Encode</button>
              <button type="button" onClick={() => { try { setUrlCodec(decodeURIComponent(urlCodec)); } catch {} }} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">URL Decode</button>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center gap-4">
          {wifiQr && <img src={wifiQr} alt="Wi-Fi QR" className="w-28 h-28 rounded border border-slate-200 bg-white p-1" />}
          <div className="flex-1 min-w-[200px] space-y-2">
            <div className="font-bold text-sm">Offline Wi-Fi QR Helper</div>
            <div className="grid grid-cols-2 gap-2">
              <input type="text" value={ssid} onChange={(e) => setSsid(e.target.value)} placeholder="SSID" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="text" value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} placeholder="WPA Password" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <p className="text-slate-500">Browsers cannot run raw ICMP ping, traceroute, or arbitrary TCP port scans; use OS tools or the HTTP RTT & Inspector tools.</p>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter TCP/UDP ports (e.g. 443, ssh, postgres)..." className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono">
            {filtered.map(([p, proto, name]) => (
              <div key={`${p}-${name}`} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex justify-between">
                <span><strong>{p}</strong> ({proto})</span>
                <span className="text-slate-600 dark:text-slate-400">{name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const DnsRdapIpTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [domain, setDomain] = useState('example.com');
  const [rtype, setRtype] = useState('A');
  const [out, setOut] = useState('');
  const [propRows, setPropRows] = useState<Array<{provider: string; ms: number; answers: string[]; status: number | string}>>([]);
  const [busy, setBusy] = useState(false);

  const lookupDns = async () => {
    setBusy(true); setPropRows([]);
    try {
      const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${rtype}`, {headers: {Accept: 'application/dns-json'}});
      setOut(JSON.stringify(await r.json(), null, 2));
    } catch (e) {
      setOut(e instanceof Error ? e.message : 'DNS lookup failed');
    } finally {
      setBusy(false);
    }
  };

  const checkPropagation = async () => {
    setBusy(true); setOut('');
    const queryProvider = async (provider: string, url: string, hdr?: Record<string, string>) => {
      const t0 = performance.now();
      try {
        const res = await fetch(url, {headers: hdr});
        const data = await res.json() as {Status?: number; Answer?: Array<{data: string; TTL: number}>};
        const answers = (data.Answer || []).map((a) => `${a.data} (TTL ${a.TTL}s)`);
        return {provider, ms: Math.round(performance.now() - t0), answers: answers.length ? answers : ['No records'], status: data.Status ?? res.status};
      } catch (e) {
        return {provider, ms: Math.round(performance.now() - t0), answers: [e instanceof Error ? e.message : 'Error'], status: 'ERR'};
      }
    };
    const results = await Promise.all([
      queryProvider('Cloudflare DoH (1.1.1.1)', `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${rtype}`, {Accept: 'application/dns-json'}),
      queryProvider('Google Public DNS (8.8.8.8)', `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=${rtype}`),
    ]);
    setPropRows(results);
    setBusy(false);
  };

  const lookupRdap = async () => {
    setBusy(true); setPropRows([]);
    try {
      const r = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`);
      setOut(JSON.stringify(await r.json(), null, 2));
    } catch (e) {
      setOut(e instanceof Error ? e.message : 'RDAP lookup failed');
    } finally {
      setBusy(false);
    }
  };

  const lookupIp = async () => {
    setBusy(true); setPropRows([]);
    try {
      const r = await fetch('/api/net/ip');
      setOut(JSON.stringify(await r.json(), null, 2));
    } catch (e) {
      setOut(e instanceof Error ? e.message : 'IP lookup failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          <input type="text" value={domain} onChange={(e) => setDomain(e.target.value)} className="flex-1 min-w-[180px] h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={rtype} onChange={(e) => setRtype(e.target.value)} className="h-10 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option>A</option><option>AAAA</option><option>MX</option><option>TXT</option><option>CNAME</option><option>NS</option>
          </select>
          <button type="button" onClick={lookupDns} disabled={busy} className="px-3.5 h-10 rounded-lg bg-blue-600 text-white font-semibold">DNS (DoH)</button>
          <button type="button" onClick={checkPropagation} disabled={busy} className="px-3.5 h-10 rounded-lg bg-emerald-600 text-white font-semibold">Multi-Resolver Propagation</button>
          <button type="button" onClick={lookupRdap} disabled={busy} className="px-3.5 h-10 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold">RDAP</button>
          <button type="button" onClick={lookupIp} disabled={busy} className="px-3.5 h-10 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">My IP</button>
        </div>
        {propRows.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
            {propRows.map((row) => (
              <div key={row.provider} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1">
                <div className="flex justify-between font-bold">
                  <span>{row.provider}</span>
                  <span>{row.ms} ms (Status {row.status})</span>
                </div>
                {row.answers.map((ans, idx) => <div key={idx} className="break-all text-slate-600 dark:text-slate-300">{ans}</div>)}
              </div>
            ))}
          </div>
        )}
        {out && <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] max-h-80 overflow-auto">{out}</pre>}
      </div>
    </ToolShell>
  );
};

const HttpTlsInspectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [target, setTarget] = useState('https://example.com');
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);

  const inspectUrl = async (urlToCheck: string, mode: 'headers' | 'body') => {
    setBusy(true);
    try {
      const r = await fetch('/api/net/inspect', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({url: urlToCheck, mode}),
      });
      setOut(JSON.stringify(await r.json(), null, 2));
    } catch (e) {
      setOut(e instanceof Error ? e.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  const inspectSubPath = async (suffix: string) => {
    try {
      const origin = new URL(target).origin;
      await inspectUrl(`${origin}${suffix}`, 'body');
    } catch {
      setOut('Enter a valid URL first (e.g. https://example.com)');
    }
  };

  const inspectTls = async () => {
    setBusy(true);
    try {
      const host = new URL(target).hostname;
      const r = await fetch('/api/net/tls', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({host, port: 443}),
      });
      setOut(JSON.stringify(await r.json(), null, 2));
    } catch (e) {
      setOut(e instanceof Error ? e.message : 'TLS lookup failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          <input type="url" value={target} onChange={(e) => setTarget(e.target.value)} className="flex-1 min-w-[200px] h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={() => inspectUrl(target, 'headers')} disabled={busy} className="px-3.5 h-10 rounded-lg bg-blue-600 text-white font-semibold">Headers & Redirects</button>
          <button type="button" onClick={inspectTls} disabled={busy} className="px-3.5 h-10 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold">TLS Cert</button>
          <button type="button" onClick={() => inspectSubPath('/robots.txt')} disabled={busy} className="px-3 h-10 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">robots.txt</button>
          <button type="button" onClick={() => inspectSubPath('/sitemap.xml')} disabled={busy} className="px-3 h-10 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">sitemap.xml</button>
        </div>
        {out && <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] max-h-80 overflow-auto whitespace-pre-wrap">{out}</pre>}
      </div>
    </ToolShell>
  );
};

const SpeedLatencyTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [samples, setSamples] = useState<number[]>([]);
  const [droppedCount, setDroppedCount] = useState(0);
  const [payloadBytes, setPayloadBytes] = useState(1048576);
  const [mbps, setMbps] = useState<number | null>(null);
  const [dlMs, setDlMs] = useState<number | null>(null);
  const [running, setRunning] = useState(false);

  const runCheck = async () => {
    setRunning(true);
    const rtts: number[] = [];
    let dropped = 0;
    for (let i = 0; i < 6; i++) {
      const t0 = performance.now();
      try {
        const res = await fetch(`/api/net/ip?t=${Date.now()}-${i}`, {cache: 'no-store'});
        if (!res.ok) dropped++;
        else rtts.push(Math.round(performance.now() - t0));
      } catch {
        dropped++;
      }
    }
    setSamples(rtts);
    setDroppedCount(dropped);

    const dlStart = performance.now();
    try {
      const resp = await fetch(`/api/net/speedtest?bytes=${payloadBytes}&t=${Date.now()}`, {cache: 'no-store'});
      if (resp.ok) {
        const buf = await resp.arrayBuffer();
        const elapsedSec = Math.max(0.001, (performance.now() - dlStart) / 1000);
        setDlMs(Math.round(elapsedSec * 1000));
        setMbps((buf.byteLength * 8) / (elapsedSec * 1_000_000));
      }
    } catch {
      setMbps(null);
    }
    setRunning(false);
  };

  const avg = samples.length ? samples.reduce((s, n) => s + n, 0) / samples.length : 0;
  const jitter = samples.length > 1
    ? samples.slice(1).reduce((s, v, i) => s + Math.abs(v - samples[i]), 0) / (samples.length - 1)
    : 0;
  const lossPct = samples.length + droppedCount > 0 ? (droppedCount / (samples.length + droppedCount)) * 100 : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Measures real HTTP round-trip latency, jitter, HTTP request drop rate, and binary payload download throughput (/api/net/speedtest). Browsers cannot send raw ICMP pings or traceroute hops.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>ICMP Ping & Traceroute Limitation:</strong> Browsers do not expose raw ICMP or UDP TTL sockets; use OS <code>ping</code> / <code>traceroute</code> for hop-level routing, and use this tool for HTTP RTT + binary throughput.
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={payloadBytes} onChange={(e) => setPayloadBytes(Number(e.target.value))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value={262144}>256 KB Payload</option>
            <option value={1048576}>1 MB Payload</option>
            <option value={2097152}>2 MB Payload</option>
          </select>
          <button type="button" onClick={runCheck} disabled={running} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {running ? 'Running RTT + Throughput Test...' : 'Run Latency & Speed Test'}
          </button>
        </div>
        {(samples.length > 0 || mbps !== null) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Download Speed: <strong className="text-emerald-600">{mbps !== null ? `${mbps.toFixed(2)} Mbps` : 'N/A'}</strong>{dlMs !== null ? ` (${dlMs}ms)` : ''}</div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Average HTTP RTT: <strong>{avg.toFixed(1)} ms</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Jitter: <strong>{jitter.toFixed(1)} ms</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Probe Drop Rate: <strong>{lossPct.toFixed(0)}%</strong> ({samples.join('ms, ')}ms)</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const Suite14View: React.FC<ToolComponentProps> = (props) => {
  const b9A = renderBatch09NetPartA(props);
  if (b9A) return b9A;
  const b9B = renderBatch09NetPartB(props);
  if (b9B) return b9B;
  const b4 = renderBatch04Suite14Tool(props);
  if (b4) return b4;
  switch (props.tool.componentKey) {
    case 's14-subnet': return <SubnetCalcTool {...props} />;
    case 's14-offline': return <NetworkOfflineRefTool {...props} />;
    case 's14-dns': return <DnsRdapIpTool {...props} />;
    case 's14-http': return <HttpTlsInspectorTool {...props} />;
    case 's14-speed': return <SpeedLatencyTool {...props} />;
    default: return <SubnetCalcTool {...props} />;
  }
};

export default Suite14View;
