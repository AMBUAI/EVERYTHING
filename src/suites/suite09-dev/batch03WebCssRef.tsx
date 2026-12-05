import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  ASCII_TABLE_128,
  evaluateRegexSafe,
  explainCronExpression,
  explainRegexTokens,
  generateUuidV4,
  generateUuidV7,
  HTML_ENTITIES_REF,
  HTTP_STATUS_CODES,
  MIME_TYPES_REF,
  parseAndConvertColor,
} from './devEngines';

// 237. Regex Tester
export const RegexTesterB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pattern, setPattern] = useState('(?<word>\\b[a-z]{4,})');
  const [flags, setFlags] = useState('gi');
  const [text, setText] = useState('Quick brown foxes jump over sleepy dogs every morning.');
  const [replaceWith, setReplaceWith] = useState('[$<word>]');

  const res = useMemo(() => evaluateRegexSafe(pattern, flags, text, replaceWith), [pattern, flags, text, replaceWith]);

  const toggleFlag = (f: string) => setFlags((prev) => (prev.includes(f) ? prev.replace(f, '') : prev + f));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.replacedText}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3">
          <input value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="Regular expression..." className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="flex gap-1 items-center">
            {['g', 'i', 'm', 's', 'u'].map((f) => (
              <button key={f} type="button" onClick={() => toggleFlag(f)} className={`w-8 h-9 rounded font-mono font-bold ${flags.includes(f) ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                {f}
              </button>
            ))}
          </div>
        </div>
        {res.warning && <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">{res.warning}</div>}
        {!res.valid && <div className="p-2.5 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-mono">{res.error}</div>}
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono whitespace-pre-wrap leading-relaxed">
          {res.segments.map((seg, i) =>
            seg.isMatch ? <mark key={i} className="bg-amber-300 dark:bg-amber-700 text-slate-950 dark:text-white px-0.5 rounded">{seg.text}</mark> : <span key={i}>{seg.text}</span>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="font-semibold">Matches ({res.matches.length})</div>
            <div className="max-h-40 overflow-y-auto space-y-1 font-mono">
              {res.matches.slice(0, 50).map((m, idx) => (
                <div key={idx} className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  #{idx + 1} @{m.index}: <strong>{JSON.stringify(m.match)}</strong>
                  {m.groups.length > 0 && <span className="text-slate-500 ml-2">groups: {JSON.stringify(m.groups)}</span>}
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="font-semibold">Replace Preview</div>
            <input value={replaceWith} onChange={(e) => setReplaceWith(e.target.value)} placeholder="Replacement string..." className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <pre className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono whitespace-pre-wrap">{res.replacedText}</pre>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 238. Regex Explainer
export const RegexExplainerB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pattern, setPattern] = useState('^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$');
  const explained = useMemo(() => explainRegexTokens(pattern), [pattern]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="Enter regex to explain..." className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {explained.limitations.map((lim, i) => (
          <div key={i} className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">{lim}</div>
        ))}
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {explained.tokens.map((t, i) => (
            <div key={i} className="px-3 py-2 flex items-center gap-4 bg-white dark:bg-slate-900">
              <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 min-w-[70px] text-center">{t.token}</span>
              <span className="text-slate-700 dark:text-slate-300">{t.explanation}</span>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 239. URL Parser
export const UrlParserB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rawUrl, setRawUrl] = useState('https://example.org:8443/api/v2/items?sort=asc&tag=dev&tag=qr#results');
  const [showCreds, setShowCreds] = useState(false);

  const parsed = useMemo(() => {
    try {
      const u = new URL(rawUrl.trim());
      return {ok: true as const, u, params: Array.from(u.searchParams.entries())};
    } catch {
      return {ok: false as const, error: 'Enter a valid full URL including scheme (e.g. https://example.com/path).'};
    }
  }, [rawUrl]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={parsed.ok ? parsed.u.href : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input value={rawUrl} onChange={(e) => setRawUrl(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {!parsed.ok ? (
          <div className="text-rose-600">{parsed.error}</div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono">
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Protocol: <strong>{parsed.u.protocol}</strong></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Hostname: <strong>{parsed.u.hostname}</strong></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Port: <strong>{parsed.u.port || '(default)'}</strong></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Pathname: <strong>{parsed.u.pathname}</strong></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Fragment: <strong>{parsed.u.hash || '(none)'}</strong></div>
              {(parsed.u.username || parsed.u.password) && (
                <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/30 flex items-center justify-between">
                  <span>Userinfo: <strong>{showCreds ? `${parsed.u.username}:${parsed.u.password}` : '••••••'}</strong></span>
                  <button type="button" onClick={() => setShowCreds((s) => !s)} className="underline ml-2">{showCreds ? 'Hide' : 'Reveal'}</button>
                </div>
              )}
            </div>
            <div>
              <div className="font-semibold mb-1.5">Query Parameters ({parsed.params.length})</div>
              {parsed.params.length === 0 ? (
                <div className="text-slate-500">No query parameters.</div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                  {parsed.params.map(([k, v], i) => (
                    <div key={i} className="px-3 py-1.5 flex justify-between gap-4">
                      <span className="font-semibold">{k}</span>
                      <span className="break-all text-slate-600 dark:text-slate-300">{v}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 240. URL Query String Builder
export const UrlQueryBuilderB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [baseUrl, setBaseUrl] = useState('https://api.example.com/search');
  const [rows, setRows] = useState<Array<{k: string; v: string}>>([
    {k: 'q', v: 'solar panel'},
    {k: 'page', v: '1'},
    {k: 'sort', v: 'relevance'},
  ]);

  const builtUrl = useMemo(() => {
    const qs = new URLSearchParams();
    for (const r of rows) if (r.k.trim()) qs.append(r.k.trim(), r.v);
    const qStr = qs.toString();
    const cleanBase = baseUrl.trim().replace(/\?$/, '');
    return qStr ? `${cleanBase}${cleanBase.includes('?') ? '&' : '?'}${qStr}` : cleanBase;
  }, [baseUrl, rows]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={builtUrl}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div><label className="font-semibold">Base URL</label><input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        <div className="space-y-2">
          <div className="flex justify-between items-center"><span className="font-semibold">Query Key-Value Pairs</span><button type="button" onClick={() => setRows((r) => [...r, {k: '', v: ''}])} className="px-2.5 py-1 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">+ Add Param</button></div>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <input value={r.k} onChange={(e) => setRows((prev) => prev.map((x, idx) => idx === i ? {...x, k: e.target.value} : x))} placeholder="Key" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input value={r.v} onChange={(e) => setRows((prev) => prev.map((x, idx) => idx === i ? {...x, v: e.target.value} : x))} placeholder="Value" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={() => setRows((prev) => prev.filter((_, idx) => idx !== i))} className="px-2.5 rounded text-rose-600">×</button>
            </div>
          ))}
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono break-all">{builtUrl}</div>
      </div>
    </ToolShell>
  );
};

// 241. UUID Generator
export const UuidGeneratorB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [version, setVersion] = useState<'v4' | 'v7'>('v4');
  const [count, setCount] = useState(5);
  const [uppercase, setUppercase] = useState(false);
  const [list, setList] = useState<string[]>(() => Array.from({length: 5}, () => generateUuidV4()));

  const regen = () => {
    const items = Array.from({length: Math.min(100, Math.max(1, count))}, (_, i) => {
      const id = version === 'v4' ? generateUuidV4() : generateUuidV7(Date.now() + i);
      return uppercase ? id.toUpperCase() : id;
    });
    setList(items);
  };

  useEffect(() => { regen(); }, [version, count, uppercase]);

  const joined = list.join('\n');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={joined}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center">
          <select value={version} onChange={(e) => setVersion(e.target.value as 'v4' | 'v7')} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="v4">UUID v4 (CSPRNG Random)</option>
            <option value="v7">UUID v7 (RFC 9562 Time-Ordered)</option>
          </select>
          <label>Count <input type="number" min={1} max={100} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-20 h-9 px-2 ml-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={uppercase} onChange={(e) => setUppercase(e.target.checked)} /> Uppercase</label>
          <button type="button" onClick={regen} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Generate</button>
          <button type="button" onClick={() => downloadText(joined, `uuids-${version}.txt`)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Download .txt</button>
        </div>
        <textarea readOnly rows={Math.min(12, Math.max(4, list.length))} value={joined} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />
      </div>
    </ToolShell>
  );
};

// 242. Hash Generator (Dev)
export const HashGeneratorB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [alg, setAlg] = useState<'SHA-256' | 'SHA-384' | 'SHA-512'>('SHA-256');
  const [text, setText] = useState('hello world');
  const [digest, setDigest] = useState('');

  const compute = async (buf: ArrayBuffer) => {
    const d = await crypto.subtle.digest(alg, buf);
    setDigest(Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join(''));
  };

  useEffect(() => { void compute(new TextEncoder().encode(text).buffer); }, [alg, text]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={digest} explanation="Cryptographic digests are one-way fingerprints (hashing), not reversible encryption.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center">
          <select value={alg} onChange={(e) => setAlg(e.target.value as typeof alg)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value="SHA-256">SHA-256</option><option value="SHA-384">SHA-384</option><option value="SHA-512">SHA-512</option>
          </select>
          <label>Or hash file: <input type="file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) await compute(await f.arrayBuffer()); }} className="ml-1" /></label>
        </div>
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono break-all">{digest}</div>
      </div>
    </ToolShell>
  );
};

// 243. Password Generator (Dev CSPRNG)
export const DevPasswordGenB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [len, setLen] = useState(20);
  const [count, setCount] = useState(3);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [digits, setDigits] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [noAmbiguous, setNoAmbiguous] = useState(true);
  const [outputs, setOutputs] = useState<string[]>([]);

  const gen = () => {
    let pool = '';
    if (upper) pool += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (lower) pool += 'abcdefghijklmnopqrstuvwxyz';
    if (digits) pool += '0123456789';
    if (symbols) pool += '!@#$%^&*-_=+?';
    if (noAmbiguous) pool = pool.replace(/[0O1lI]/g, '');
    if (!pool) pool = 'abcdefghijkmnopqrstuvwxyz23456789';
    const next: string[] = [];
    for (let c = 0; c < Math.min(20, Math.max(1, count)); c++) {
      const rnd = crypto.getRandomValues(new Uint32Array(len));
      next.push(Array.from(rnd, (x) => pool[x % pool.length]).join(''));
    }
    setOutputs(next);
  };

  useEffect(() => { gen(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={outputs.join('\n')} explanation="Generated locally via Web Crypto CSPRNG (crypto.getRandomValues). Passwords are never saved.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-4 items-center">
          <label>Length ({len}) <input type="range" min={8} max={64} value={len} onChange={(e) => setLen(Number(e.target.value))} /></label>
          <label>Count <input type="number" min={1} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label><input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} /> A-Z</label>
          <label><input type="checkbox" checked={lower} onChange={(e) => setLower(e.target.checked)} /> a-z</label>
          <label><input type="checkbox" checked={digits} onChange={(e) => setDigits(e.target.checked)} /> 0-9</label>
          <label><input type="checkbox" checked={symbols} onChange={(e) => setSymbols(e.target.checked)} /> Symbols</label>
          <label><input type="checkbox" checked={noAmbiguous} onChange={(e) => setNoAmbiguous(e.target.checked)} /> Exclude 0O1lI</label>
          <button type="button" onClick={gen} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Regenerate</button>
        </div>
        <div className="space-y-1.5 font-mono">
          {outputs.map((pw, i) => <div key={i} className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 break-all">{pw}</div>)}
        </div>
      </div>
    </ToolShell>
  );
};

// 244. API Request Builder
export const ApiRequestBuilderB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [method, setMethod] = useState<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'>('GET');
  const [url, setUrl] = useState('https://api.frankfurter.app/latest?from=USD&to=EUR');
  const [headersJson, setHeadersJson] = useState('{\n  "Accept": "application/json"\n}');
  const [body, setBody] = useState('{\n  "example": true\n}');
  const [loading, setLoading] = useState(false);
  const [resp, setResp] = useState<{status: number; timeMs: number; headers: string; body: string} | null>(null);
  const [err, setErr] = useState('');

  const send = async () => {
    setErr('');
    setResp(null);
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url.trim());
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') throw new Error('Only http/https allowed.');
    } catch {
      setErr('Enter a valid http:// or https:// endpoint URL.');
      return;
    }
    let headers: Record<string, string> = {};
    try {
      headers = JSON.parse(headersJson || '{}');
    } catch {
      setErr('Headers must be valid JSON key-value pairs.');
      return;
    }
    setLoading(true);
    const t0 = performance.now();
    try {
      const init: RequestInit = {method, headers};
      if (method !== 'GET' && body.trim()) init.body = body;
      const r = await fetch(parsedUrl.href, init);
      const elapsed = Math.round(performance.now() - t0);
      const hdrs = Array.from(r.headers.entries()).map(([k, v]) => `${k}: ${v}`).join('\n');
      const txt = await r.text();
      setResp({status: r.status, timeMs: elapsed, headers: hdrs || '(No CORS-exposed headers)', body: txt});
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Request failed';
      setErr(`${msg}. Note: Browser fetch enforces target CORS policies — if the remote server lacks Access-Control-Allow-Origin, the browser blocks cross-origin reads.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={resp?.body || ''} explanation="Sends HTTP requests directly from your browser. Requests fail cleanly when a target server blocks CORS.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <select value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono font-bold">
            {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => <option key={m}>{m}</option>)}
          </select>
          <input value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1 min-w-[220px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" disabled={loading} onClick={send} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">{loading ? 'Sending...' : 'Send Request'}</button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div><div className="font-semibold mb-1">Request Headers (JSON)</div><textarea rows={4} value={headersJson} onChange={(e) => setHeadersJson(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><div className="font-semibold mb-1">Request Body</div><textarea rows={4} disabled={method === 'GET'} value={body} onChange={(e) => setBody(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-40" /></div>
        </div>
        {err && <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">{err}</div>}
        {resp && (
          <div className="space-y-2">
            <div className="font-mono font-bold">HTTP {resp.status} · {resp.timeMs} ms</div>
            <pre className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] overflow-x-auto max-h-32">{resp.headers}</pre>
            <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] overflow-x-auto max-h-72">{resp.body}</pre>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 245. HTTP Status Code Lookup
export const HttpStatusLookupB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? HTTP_STATUS_CODES.filter((c) => String(c.code).includes(s) || c.phrase.toLowerCase().includes(s) || c.usage.toLowerCase().includes(s)) : HTTP_STATUS_CODES;
  }, [q]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search status code (e.g. 429, gateway, redirect)..." className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.map((c) => (
            <div key={c.code} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="font-mono font-bold text-blue-600 dark:text-blue-400 mr-2">{c.code}</span>
                <span className="font-semibold">{c.phrase}</span>
                <span className="ml-2 text-[11px] text-slate-500">({c.category})</span>
              </div>
              <div className="text-slate-600 dark:text-slate-400">{c.usage}</div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 246. Timestamp Converter
export const TimestampConverterB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [epochInput, setEpochInput] = useState(String(Math.floor(Date.now() / 1000)));
  const [unit, setUnit] = useState<'s' | 'ms'>('s');
  const [dateText, setDateText] = useState(new Date().toISOString().slice(0, 19));

  const parsedMs = useMemo(() => {
    const n = Number(epochInput.trim());
    if (!epochInput.trim() || !Number.isFinite(n)) return null;
    return unit === 's' ? n * 1000 : n;
  }, [epochInput, unit]);

  const dateObj = useMemo(() => (parsedMs !== null ? new Date(parsedMs) : null), [parsedMs]);
  const validDate = dateObj && !Number.isNaN(dateObj.getTime()) ? dateObj : null;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={validDate ? validDate.toISOString() : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <input value={epochInput} onChange={(e) => setEpochInput(e.target.value)} className="flex-1 min-w-[180px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={unit} onChange={(e) => setUnit(e.target.value as 's' | 'ms')} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="s">Seconds (10-digit)</option><option value="ms">Milliseconds (13-digit)</option>
          </select>
          <button type="button" onClick={() => setEpochInput(String(unit === 's' ? Math.floor(Date.now() / 1000) : Date.now()))} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">Now</button>
        </div>
        {validDate ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono">
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">ISO 8601: <strong>{validDate.toISOString()}</strong></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">UTC: <strong>{validDate.toUTCString()}</strong></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Local: <strong>{validDate.toLocaleString()}</strong></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Seconds / ms: <strong>{Math.floor(validDate.getTime() / 1000)} / {validDate.getTime()}</strong></div>
          </div>
        ) : (
          <div className="text-rose-600">Invalid numeric timestamp.</div>
        )}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 items-center">
          <span>Date string → Epoch:</span>
          <input value={dateText} onChange={(e) => setDateText(e.target.value)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={() => {
            const ms = Date.parse(dateText);
            if (!Number.isNaN(ms)) setEpochInput(String(unit === 's' ? Math.floor(ms / 1000) : ms));
          }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 font-semibold">Convert to Epoch</button>
        </div>
      </div>
    </ToolShell>
  );
};

// 247. Cron Expression Generator
export const CronGeneratorB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [variant, setVariant] = useState<'5-posix' | '6-seconds'>('5-posix');
  const [expr, setExpr] = useState('*/15 9-17 * * 1-5');
  const explained = useMemo(() => explainCronExpression(expr, variant), [expr, variant]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={expr}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={variant} onChange={(e) => {
            const v = e.target.value as '5-posix' | '6-seconds';
            setVariant(v);
            setExpr(v === '5-posix' ? '*/15 9-17 * * 1-5' : '0 */15 9-17 * * 1-5');
          }} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="5-posix">Standard POSIX/Unix (5 fields)</option>
            <option value="6-seconds">Extended Seconds/Quartz (6 fields)</option>
          </select>
          <input value={expr} onChange={(e) => setExpr(e.target.value)} className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(variant === '5-posix'
            ? [['Every 5 min', '*/5 * * * *'], ['Daily midnight', '0 0 * * *'], ['Weekdays 9 AM', '0 9 * * 1-5'], ['1st of month', '0 8 1 * *']]
            : [['Every 30 sec', '*/30 * * * * *'], ['Hourly :00', '0 0 * * * *']]
          ).map(([lbl, preset]) => (
            <button key={lbl} type="button" onClick={() => setExpr(preset)} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800">{lbl}</button>
          ))}
        </div>
        {explained.ok ? (
          <div className="space-y-3">
            <div className="p-3 rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 font-medium">{explained.summary}</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono">
              {explained.fields.map((f) => (
                <div key={f.label} className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">{f.label}</div>
                  <div className="font-bold text-sm">{f.value}</div>
                  <div className="font-sans text-slate-600 dark:text-slate-400">{f.meaning}</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-rose-600">{explained.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// 248. Colour Code Converter
export const ColourConverterB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('#2563eb');
  const parsed = useMemo(() => parseAndConvertColor(input), [input]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={parsed?.hex || ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center">
          <input type="color" value={parsed?.hex || '#2563eb'} onChange={(e) => setInput(e.target.value)} className="w-12 h-10 rounded" />
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="HEX, rgb(...), rgba(...), hsl(...), hsla(...)" className="flex-1 min-w-[220px] h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        {parsed ? (
          <div className="grid grid-cols-1 md:grid-cols-[120px_1fr] gap-4 items-center">
            <div className="h-24 rounded-xl border border-slate-300 dark:border-slate-700" style={{backgroundColor: parsed.rgba}} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono">
              {[
                ['HEX', parsed.hex],
                ['HEX8', parsed.hex8],
                ['RGB', parsed.rgb],
                ['RGBA', parsed.rgba],
                ['HSL', parsed.hsl],
                ['HSLA', parsed.hsla],
              ].map(([k, v]) => (
                <div key={k} className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <span><span className="text-slate-500 mr-2">{k}</span><strong>{v}</strong></span>
                  <button type="button" onClick={() => navigator.clipboard?.writeText(v)} className="text-blue-600 underline">Copy</button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-rose-600">Enter valid HEX (#rrggbb), rgb(), rgba(), hsl(), or hsla().</div>
        )}
      </div>
    </ToolShell>
  );
};

// 249. CSS Gradient Generator
export const CssGradientGenB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [kind, setKind] = useState<'linear' | 'radial'>('linear');
  const [angle, setAngle] = useState(135);
  const [stops, setStops] = useState<Array<{color: string; pos: number}>>([
    {color: '#2563eb', pos: 0},
    {color: '#06b6d4', pos: 100},
  ]);

  const cssVal = useMemo(() => {
    const s = stops.map((st) => `${st.color} ${st.pos}%`).join(', ');
    return kind === 'linear' ? `linear-gradient(${angle}deg, ${s})` : `radial-gradient(circle, ${s})`;
  }, [kind, angle, stops]);

  const cssRule = `background: ${cssVal};`;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={cssRule}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="h-36 rounded-xl border border-slate-200 dark:border-slate-800" style={{background: cssVal}} />
        <div className="flex flex-wrap gap-3 items-center">
          <select value={kind} onChange={(e) => setKind(e.target.value as 'linear' | 'radial')} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="linear">Linear Gradient</option><option value="radial">Radial Gradient</option>
          </select>
          {kind === 'linear' && <label>Angle ({angle}°)<input type="range" min={0} max={360} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="ml-2" /></label>}
          <button type="button" onClick={() => setStops((prev) => [...prev, {color: '#8b5cf6', pos: 50}])} className="px-3 py-1.5 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">+ Add Stop</button>
        </div>
        <div className="space-y-2">
          {stops.map((st, idx) => (
            <div key={idx} className="flex flex-wrap gap-3 items-center">
              <input type="color" value={st.color} onChange={(e) => setStops((p) => p.map((x, i) => i === idx ? {...x, color: e.target.value} : x))} />
              <input type="range" min={0} max={100} value={st.pos} onChange={(e) => setStops((p) => p.map((x, i) => i === idx ? {...x, pos: Number(e.target.value)} : x))} />
              <span className="font-mono">{st.pos}%</span>
              {stops.length > 2 && <button type="button" onClick={() => setStops((p) => p.filter((_, i) => i !== idx))} className="text-rose-600">Remove</button>}
            </div>
          ))}
        </div>
        <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">{cssRule}</pre>
      </div>
    </ToolShell>
  );
};

// 250. CSS Box Shadow Generator
export const CssShadowGenB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [x, setX] = useState(0);
  const [y, setY] = useState(12);
  const [blur, setBlur] = useState(28);
  const [spread, setSpread] = useState(-4);
  const [opacity, setOpacity] = useState(0.25);
  const [color, setColor] = useState('#0f172a');
  const [inset, setInset] = useState(false);

  const parsedCol = parseAndConvertColor(color) || {r: 15, g: 23, b: 42};
  const shadowVal = `${inset ? 'inset ' : ''}${x}px ${y}px ${blur}px ${spread}px rgba(${parsedCol.r}, ${parsedCol.g}, ${parsedCol.b}, ${opacity})`;
  const cssRule = `box-shadow: ${shadowVal};`;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={cssRule}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 text-xs">
        <div className="p-10 rounded-xl bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
          <div className="w-40 h-24 rounded-xl bg-white dark:bg-slate-800 flex items-center justify-center font-semibold" style={{boxShadow: shadowVal}}>Preview Card</div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Offset X ({x}px)<input type="range" min={-50} max={50} value={x} onChange={(e) => setX(Number(e.target.value))} className="w-full" /></label>
          <label>Offset Y ({y}px)<input type="range" min={-50} max={50} value={y} onChange={(e) => setY(Number(e.target.value))} className="w-full" /></label>
          <label>Blur ({blur}px)<input type="range" min={0} max={100} value={blur} onChange={(e) => setBlur(Number(e.target.value))} className="w-full" /></label>
          <label>Spread ({spread}px)<input type="range" min={-40} max={40} value={spread} onChange={(e) => setSpread(Number(e.target.value))} className="w-full" /></label>
          <label>Opacity ({opacity})<input type="range" min={0} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full" /></label>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5">Color <input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={inset} onChange={(e) => setInset(e.target.checked)} /> Inset</label>
          </div>
        </div>
        <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">{cssRule}</pre>
      </div>
    </ToolShell>
  );
};

// 251. CSS Border Radius Generator
export const CssRadiusGenB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [unit, setUnit] = useState<'px' | '%'>('px');
  const [linked, setLinked] = useState(false);
  const [tl, setTl] = useState(16);
  const [tr, setTr] = useState(16);
  const [br, setBr] = useState(16);
  const [bl, setBl] = useState(16);

  const updateCorner = (setter: (v: number) => void, v: number) => {
    if (linked) { setTl(v); setTr(v); setBr(v); setBl(v); } else setter(v);
  };

  const val = `${tl}${unit} ${tr}${unit} ${br}${unit} ${bl}${unit}`;
  const cssRule = `border-radius: ${val};`;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={cssRule}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 text-xs">
        <div className="p-8 rounded-xl bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
          <div className="w-40 h-28 bg-blue-600 text-white flex items-center justify-center font-mono font-bold" style={{borderRadius: val}}>{val}</div>
        </div>
        <div className="flex gap-4 items-center">
          <select value={unit} onChange={(e) => setUnit(e.target.value as 'px' | '%')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="px">Pixels (px)</option><option value="%">Percent (%)</option>
          </select>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={linked} onChange={(e) => setLinked(e.target.checked)} /> Link all 4 corners</label>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Top-Left ({tl}{unit})<input type="range" min={0} max={unit === 'px' ? 100 : 50} value={tl} onChange={(e) => updateCorner(setTl, Number(e.target.value))} className="w-full" /></label>
          <label>Top-Right ({tr}{unit})<input type="range" min={0} max={unit === 'px' ? 100 : 50} value={tr} onChange={(e) => updateCorner(setTr, Number(e.target.value))} className="w-full" /></label>
          <label>Bottom-Right ({br}{unit})<input type="range" min={0} max={unit === 'px' ? 100 : 50} value={br} onChange={(e) => updateCorner(setBr, Number(e.target.value))} className="w-full" /></label>
          <label>Bottom-Left ({bl}{unit})<input type="range" min={0} max={unit === 'px' ? 100 : 50} value={bl} onChange={(e) => updateCorner(setBl, Number(e.target.value))} className="w-full" /></label>
        </div>
        <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">{cssRule}</pre>
      </div>
    </ToolShell>
  );
};

// 252. HTML Entity Reference
export const HtmlEntityRefB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? HTML_ENTITIES_REF.filter((e) => e.entity.includes(s) || e.desc.toLowerCase().includes(s) || e.char.includes(s)) : HTML_ENTITIES_REF;
  }, [q]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter entities (e.g. copyright, arrow, amp)..." className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {list.map((e) => (
            <div key={e.entity} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-base font-bold">{e.char}</span>
                <div>
                  <div className="font-mono font-bold">{e.entity} <span className="text-slate-500 font-normal">{e.numeric}</span></div>
                  <div className="text-[11px] text-slate-500">{e.desc}</div>
                </div>
              </div>
              <button type="button" onClick={() => navigator.clipboard?.writeText(e.entity)} className="text-blue-600 underline">Copy</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 253. ASCII Table Viewer
export const AsciiTableB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? ASCII_TABLE_128.filter((r) => String(r.dec) === s || r.hex.toLowerCase().includes(s) || r.char.toLowerCase().includes(s) || r.desc.toLowerCase().includes(s)) : ASCII_TABLE_128;
  }, [q]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search decimal, hex (0x41), binary, or control character..." className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="max-h-96 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left font-mono text-[11px]">
            <thead className="bg-slate-50 dark:bg-slate-950 sticky top-0">
              <tr><th className="p-2">Dec</th><th className="p-2">Hex</th><th className="p-2">Binary</th><th className="p-2">Char</th><th className="p-2 font-sans">Description</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {rows.map((r) => (
                <tr key={r.dec}>
                  <td className="p-2">{r.dec}</td><td className="p-2">{r.hex}</td><td className="p-2">{r.bin}</td><td className="p-2 font-bold text-blue-600 dark:text-blue-400">{r.char}</td><td className="p-2 font-sans">{r.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// 254. MIME Type Lookup
export const MimeLookupB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? MIME_TYPES_REF.filter((m) => m.ext.includes(s) || m.mime.includes(s) || m.category.toLowerCase().includes(s) || m.desc.toLowerCase().includes(s)) : MIME_TYPES_REF;
  }, [q]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search extension (.pdf), MIME type (application/json), or category..." className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {list.map((m) => (
            <div key={m.ext} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="font-mono font-bold mr-2">{m.ext}</span>
                <span className="font-mono text-blue-600 dark:text-blue-400">{m.mime}</span>
              </div>
              <div className="text-slate-500">{m.category} · {m.desc}</div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};
