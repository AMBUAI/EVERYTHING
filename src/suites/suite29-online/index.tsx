import React, {useState} from 'react';
import QRCode from 'qrcode';
import {ToolShell} from '../../components/ui/ToolShell';
import {ALL_TOOLS} from '../../registry/toolsRegistry';
import {useApp} from '../../storage/settingsContext';
import {exportFullBackup} from '../../storage/db';
import {downloadText, fetchWithTimeout, type ToolComponentProps} from '../../utils/toolHelpers';

const CACHE_KEY = 'everything_fx_cache_v1';

const LiveCurrencyWeatherTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [amount, setAmount] = useState('100');
  const [fromCur, setFromCur] = useState('USD');
  const [toCur, setToCur] = useState('EUR');
  const [rateInfo, setRateInfo] = useState<{rate: number; date: string; cached?: boolean; pair?: string} | null>(() => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });
  const [status, setStatus] = useState('');

  const [city, setCity] = useState('New York');
  const [wxData, setWxData] = useState<{place: string; tempC: number; windKmh: number; rh: number; aqi?: number; grass?: number} | null>(null);
  const [wxErr, setWxErr] = useState('');

  const fetchRate = async () => {
    setStatus('Fetching ECB rate from Frankfurter...');
    try {
      const res = await fetchWithTimeout(`https://api.frankfurter.app/latest?from=${fromCur}&to=${toCur}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const rate = json.rates?.[toCur];
      if (typeof rate !== 'number') throw new Error('Currency pair unavailable');
      const info = {rate, date: json.date, cached: false, pair: `${fromCur}->${toCur}`};
      setRateInfo(info);
      localStorage.setItem(CACHE_KEY, JSON.stringify({...info, cached: true}));
      setStatus('');
    } catch (e) {
      setStatus(e instanceof Error ? `${e.message}${rateInfo ? ' — displaying cached rate below.' : ''}` : 'Failed to fetch live rates');
    }
  };

  const fetchWeather = async () => {
    setWxErr('');
    try {
      const g = await fetchWithTimeout(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`);
      if (!g.ok) throw new Error(`Geocoding error HTTP ${g.status}`);
      const gj = await g.json();
      const loc = gj.results?.[0];
      if (!loc) throw new Error('City not found');
      const [w, a] = await Promise.all([
        fetchWithTimeout(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`),
        fetchWithTimeout(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.latitude}&longitude=${loc.longitude}&current=us_aqi,grass_pollen`),
      ]);
      if (!w.ok) throw new Error(`Weather error HTTP ${w.status}`);
      const wj = await w.json();
      const aj = a.ok ? await a.json() : null;
      setWxData({
        place: `${loc.name}, ${loc.country || ''}`,
        tempC: wj.current.temperature_2m,
        windKmh: wj.current.wind_speed_10m,
        rh: wj.current.relative_humidity_2m,
        aqi: aj?.current?.us_aqi,
        grass: aj?.current?.grass_pollen,
      });
    } catch (e) {
      setWxErr(e instanceof Error ? e.message : 'Weather fetch failed');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Queries Frankfurter (ECB FX) & Open-Meteo (Weather/AQI/Pollen) only on explicit user action with zero fabricated fallback values.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Live ECB Currency Rates (Frankfurter)</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={fromCur} onChange={(e) => setFromCur(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {['USD', 'EUR', 'GBP', 'JPY', 'INR', 'CAD', 'AUD', 'CHF'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <select value={toCur} onChange={(e) => setToCur(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {['EUR', 'USD', 'GBP', 'JPY', 'INR', 'CAD', 'AUD', 'CHF'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <button type="button" onClick={fetchRate} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Fetch Live ECB Rate</button>
          </div>
          {status && <div className="text-amber-600">{status}</div>}
          {rateInfo && rateInfo.pair === `${fromCur}->${toCur}` ? (
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono">
              <div className="text-base font-bold">{amount} {fromCur} = {(Number(amount) * rateInfo.rate).toFixed(2)} {toCur}</div>
              <div className="text-slate-500 mt-0.5">Rate: {rateInfo.rate} · ECB Date: {rateInfo.date} {rateInfo.cached ? '(cached)' : '(live)'}</div>
            </div>
          ) : rateInfo ? (
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
              Cached rate is for <span className="font-mono font-semibold">{rateInfo.pair || 'another pair'}</span>. Click <strong>Fetch Live ECB Rate</strong> to load <span className="font-mono font-semibold">{fromCur} → {toCur}</span>.
            </div>
          ) : null}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Live Weather, AQI &amp; Pollen Snapshot (Open-Meteo)</h3>
          <div className="flex gap-2">
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City name..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={fetchWeather} className="h-9 px-4 rounded bg-blue-600 text-white font-medium">Fetch Live Weather</button>
          </div>
          {wxErr && <div className="text-rose-600">{wxErr}</div>}
          {wxData && (
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono">
              <div className="font-bold font-sans text-sm">{wxData.place}</div>
              <div className="mt-1">Temp: <strong>{wxData.tempC} °C</strong> · RH: <strong>{wxData.rh}%</strong> · Wind: <strong>{wxData.windKmh} km/h</strong> · US AQI: <strong>{wxData.aqi ?? 'N/A'}</strong> · Grass Pollen: <strong>{wxData.grass ?? 'N/A'}</strong></div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

const OnlineNetSecTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [urlIn, setUrlIn] = useState('https://example.com');
  const [out, setOut] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [loading, setLoading] = useState(false);

  const runReq = async (path: string, init?: RequestInit) => {
    setLoading(true);
    try {
      const res = await fetchWithTimeout(path, init);
      const data = await res.json();
      setOut(JSON.stringify(data, null, 2));
    } catch (e) {
      setOut(e instanceof Error ? e.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  const inspectDns = async () => {
    try {
      const host = new URL(urlIn).hostname;
      await runReq(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`, {headers: {Accept: 'application/dns-json'}});
    } catch { setOut('Enter a valid full URL including https://'); }
  };

  const inspectRdap = async () => {
    try {
      const host = new URL(urlIn).hostname;
      await runReq(`https://rdap.org/domain/${encodeURIComponent(host)}`);
    } catch { setOut('Enter a valid full URL including https://'); }
  };

  const localSafetyAudit = async () => {
    try {
      const u = new URL(urlIn);
      const issues: string[] = [];
      if (u.protocol !== 'https:') issues.push('Non-HTTPS protocol');
      if (u.hostname.includes('xn--')) issues.push('Punycode IDN domain (inspect for homoglyphs)');
      if (/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) issues.push('Raw IPv4 host');
      if (u.username || u.password) issues.push('Embedded credentials in URL');
      setOut(JSON.stringify({host: u.hostname, protocol: u.protocol, warnings: issues.length ? issues : ['No structural heuristic warnings']}, null, 2));
      setQrUrl(await QRCode.toDataURL(urlIn, {width: 140, margin: 1}));
    } catch { setOut('Invalid URL'); }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap gap-2">
          <input value={urlIn} onChange={(e) => setUrlIn(e.target.value)} className="flex-1 min-w-[220px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          <button type="button" disabled={loading} onClick={() => runReq('/api/net/ip')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">My Public IP</button>
          <button type="button" disabled={loading} onClick={() => runReq('/api/net/inspect', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({url: urlIn, mode: 'headers'})})} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-medium">Inspect HTTP / Redirects</button>
          <button type="button" disabled={loading} onClick={() => { try { const h = new URL(urlIn).hostname; runReq('/api/net/tls', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({host: h, port: 443})}); } catch { setOut('Invalid URL'); } }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Check TLS Cert</button>
          <button type="button" disabled={loading} onClick={inspectDns} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">DNS (DoH)</button>
          <button type="button" disabled={loading} onClick={inspectRdap} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">RDAP</button>
          <button type="button" onClick={localSafetyAudit} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Safety Check &amp; QR</button>
        </div>
        <div className="flex gap-3 text-[11px] text-slate-500">
          <span>External Handoff:</span>
          <a href={`https://www.virustotal.com/gui/search/${encodeURIComponent(urlIn)}`} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">Search in VirusTotal ↗</a>
        </div>
        {qrUrl && <img src={qrUrl} alt="URL Preview QR" className="w-28 h-28 rounded border border-slate-200 bg-white p-1" />}
        {out && <pre className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-[11px] overflow-x-auto max-h-80">{out}</pre>}
      </div>
    </ToolShell>
  );
};

const OnlineLangHolidayTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [srcText, setSrcText] = useState('Where is the nearest train station?');
  const [pair, setPair] = useState('en|es');
  const [translated, setTranslated] = useState('');
  const [country, setCountry] = useState('US');
  const [year, setYear] = useState('2026');
  const [holidays, setHolidays] = useState<Array<{date: string; localName: string}>>([]);
  const [error, setError] = useState('');
  const [syncMsg, setSyncMsg] = useState('');
  const [providerStatus, setProviderStatus] = useState<Array<{name: string; ok: boolean; detail: string; rttMs: number}>>([]);
  const [checkingNet, setCheckingNet] = useState(false);

  const translate = async () => {
    setError('');
    try {
      const res = await fetchWithTimeout(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(srcText)}&langpair=${encodeURIComponent(pair)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setTranslated(json.responseData?.translatedText || 'No translation returned');
    } catch (e) { setError(e instanceof Error ? e.message : 'Translation failed'); }
  };

  const fetchHolidays = async () => {
    setError('');
    try {
      const res = await fetchWithTimeout(`https://date.nager.at/api/v3/PublicHolidays/${year}/${country.toUpperCase()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setHolidays(await res.json());
    } catch (e) { setError(e instanceof Error ? e.message : 'Holiday lookup failed'); }
  };

  const checkTimeAndProviders = async () => {
    setCheckingNet(true);
    const t0 = performance.now();
    try {
      const res = await fetchWithTimeout('/api/net/ip');
      const json = await res.json();
      const t1 = performance.now();
      const serverMs = new Date(json.timestamp).getTime();
      const rtt = Math.round(t1 - t0);
      // Adjust server timestamp by half RTT for closer clock drift comparison
      const drift = Date.now() - (serverMs + rtt / 2);
      const absDrift = Math.abs(Math.round(drift));
      setSyncMsg(`Server UTC: ${json.timestamp} · Browser Clock Drift: ${drift >= 0 ? '+' : ''}${Math.round(drift)} ms (${absDrift < 2000 ? 'In Sync' : 'Clock Skewed'}) · RTT: ${rtt} ms`);
    } catch {
      setSyncMsg('Local server time sync unreachable');
    }

    const probes: Array<[string, string]> = [
      ['Local Proxy (/api/net/ip)', '/api/net/ip'],
      ['Speedtest Ping (/api/net/speedtest)', '/api/net/speedtest?bytes=16384'],
      ['Frankfurter FX API', 'https://api.frankfurter.app/latest?from=USD&to=EUR'],
      ['Open-Meteo Geocoding', 'https://geocoding-api.open-meteo.com/v1/search?name=London&count=1'],
      ['Nager.Date Holidays', 'https://date.nager.at/api/v3/AvailableCountries'],
    ];
    const results = await Promise.all(probes.map(async ([name, url]) => {
      const p0 = performance.now();
      try {
        const r = await fetchWithTimeout(url, {cache: 'no-store'});
        const rttMs = Math.round(performance.now() - p0);
        return {name, ok: r.ok, detail: r.ok ? 'Online' : `HTTP ${r.status}`, rttMs};
      } catch (err) {
        return {name, ok: false, detail: err instanceof Error ? err.message : 'Offline / Blocked', rttMs: Math.round(performance.now() - p0)};
      }
    }));
    setProviderStatus(results);
    setCheckingNet(false);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Online Translation (MyMemory)</h3>
            <textarea value={srcText} onChange={(e) => setSrcText(e.target.value)} rows={3} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-2">
              <select value={pair} onChange={(e) => setPair(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="en|es">EN → ES</option><option value="en|fr">EN → FR</option><option value="en|de">EN → DE</option><option value="en|hi">EN → HI</option><option value="en|ja">EN → JA</option>
              </select>
              <button type="button" onClick={translate} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Translate Online</button>
            </div>
            {translated && <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-medium">{translated}</div>}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Public Holidays Lookup (Nager.Date)</h3>
            <div className="flex gap-2">
              <input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="US, GB, DE, IN..." className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input value={year} onChange={(e) => setYear(e.target.value)} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={fetchHolidays} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Fetch</button>
            </div>
            {error && <div className="text-rose-600">{error}</div>}
            <div className="max-h-44 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
              {holidays.map((h) => <div key={h.date + h.localName} className="py-1.5 font-mono"><strong>{h.date}</strong> · <span className="font-sans">{h.localName}</span></div>)}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Time Sync (Clock Drift) &amp; Provider Latency Check</h3>
            <button type="button" disabled={checkingNet} onClick={checkTimeAndProviders} className="px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium disabled:opacity-50">{checkingNet ? 'Checking...' : 'Run Online Check'}</button>
          </div>
          {syncMsg && <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono text-emerald-700 dark:text-emerald-400">{syncMsg}</div>}
          {providerStatus.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono">
              {providerStatus.map((s) => (
                <div key={s.name} className="p-2 rounded bg-slate-50 dark:bg-slate-950 flex justify-between items-center gap-2">
                  <span className="truncate font-sans font-medium">{s.name}</span>
                  <span className={s.ok ? 'text-emerald-600 shrink-0' : 'text-rose-600 shrink-0'}>{s.detail} · {s.rttMs} ms</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

const SyncHandoffTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, favorites, recentTools, showToast} = useApp();
  const [place, setPlace] = useState('Central Park, New York');
  const [targetTool, setTargetTool] = useState(ALL_TOOLS[0].id);

  const osmUrl = `https://www.openstreetmap.org/search?query=${encodeURIComponent(place)}`;
  const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
  const deepLink = `${typeof window !== 'undefined' ? window.location.origin + window.location.pathname : ''}#tool=${encodeURIComponent(targetTool)}`;

  const exportBundle = async () => {
    const payload = await exportFullBackup(settings, favorites, recentTools);
    downloadText(JSON.stringify(payload, null, 2), `everything-cloud-handoff-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    showToast('Portable backup bundle exported', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">External Map / Route Handoff Builder</h3>
          <input value={place} onChange={(e) => setPlace(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-3">
            <a href={osmUrl} target="_blank" rel="noopener noreferrer" className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium">Open in OpenStreetMap ↗</a>
            <a href={gmapsUrl} target="_blank" rel="noopener noreferrer" className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Open in Google Maps ↗</a>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Shareable Tool Deep-Link Builder</h3>
          <div className="flex flex-wrap gap-2">
            <select value={targetTool} onChange={(e) => setTargetTool(e.target.value)} className="flex-1 min-w-[200px] h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {ALL_TOOLS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <button type="button" onClick={() => { navigator.clipboard?.writeText(deepLink); showToast('Tool deep-link copied', 'success'); }} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Copy Share Link</button>
          </div>
          <div className="font-mono text-[11px] text-slate-500 break-all">{deepLink}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3">
          <div>
            <div className="font-bold text-sm">Portable Cloud-Ready Backup Bundle</div>
            <div className="text-slate-500">Export a single JSON archive of all 14 IndexedDB stores for saving to Drive/iCloud/Nextcloud.</div>
          </div>
          <button type="button" onClick={exportBundle} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium shrink-0">Export Bundle</button>
        </div>
      </div>
    </ToolShell>
  );
};

export default function Suite29Online(props: ToolComponentProps) {
  switch (props.tool.componentKey) {
    case 's29-live': return <LiveCurrencyWeatherTool {...props} />;
    case 's29-netsec': return <OnlineNetSecTool {...props} />;
    case 's29-lang': return <OnlineLangHolidayTool {...props} />;
    case 's29-handoff': return <SyncHandoffTool {...props} />;
    default: return <LiveCurrencyWeatherTool {...props} />;
  }
}
