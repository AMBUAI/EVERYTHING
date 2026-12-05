import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbGetById, dbPut} from '../../storage/db';
import {type ToolComponentProps} from '../../utils/toolHelpers';
import {DEFAULT_WORLD_ZONES, getSupportedTimeZones} from '../../utils/timezoneService';
import {
  analyseHumidityComfort,
  calcDewPointMagnus,
  calcHeatIndexChecked,
  calcSolarDayMetrics,
  calcWindChillChecked,
  convertWeatherUnit,
  decodeWmoWeatherCode,
  fetchNwsAlerts,
  fetchOpenMeteoAirQuality,
  fetchOpenMeteoForecast,
  geocodeLocationName,
  OFFICIAL_WEATHER_AUTHORITIES,
  WEATHER_UNIT_FACTORS,
  type AirQualitySnapshot,
  type GeoPlaceResult,
  type WeatherAlertItem,
  type WeatherForecastSnapshot,
} from './batch11SkyEngines';

const SKY_COORDS_ID = 'b11_sky_coords';

interface SavedSkyCoords {
  id: string;
  kind: 'b11_sky_coords';
  place: string;
  lat: number;
  lon: number;
  tz: string;
}

function useSharedSkyLocation() {
  const [place, setPlace] = useState('London, UK');
  const [latStr, setLatStr] = useState('51.5074');
  const [lonStr, setLonStr] = useState('-0.1278');
  const [tz, setTz] = useState('Europe/London');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeoPlaceResult[]>([]);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState('');

  useEffect(() => {
    dbGetById<SavedSkyCoords>('toolState', SKY_COORDS_ID).then((saved) => {
      if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lon)) {
        setPlace(saved.place || 'Saved Location');
        setLatStr(String(saved.lat));
        setLonStr(String(saved.lon));
        if (saved.tz) setTz(saved.tz);
      }
    });
  }, []);

  const persistCoords = async (nextPlace: string, lat: number, lon: number, nextTz: string) => {
    await dbPut('toolState', {
      id: SKY_COORDS_ID,
      kind: 'b11_sky_coords',
      place: nextPlace,
      lat,
      lon,
      tz: nextTz,
    });
  };

  const applyGeoResult = async (r: GeoPlaceResult) => {
    const label = r.country ? `${r.name}, ${r.country}` : r.name;
    setPlace(label);
    setLatStr(String(r.latitude));
    setLonStr(String(r.longitude));
    setTz(r.timezone || 'UTC');
    setSearchResults([]);
    await persistCoords(label, r.latitude, r.longitude, r.timezone || 'UTC');
  };

  const searchCity = async () => {
    setGeoLoading(true);
    setGeoError('');
    try {
      const results = await geocodeLocationName(searchQuery);
      setSearchResults(results);
      if (results.length === 0) setGeoError('No matching locations found.');
    } catch (e) {
      setGeoError(e instanceof Error ? e.message : 'Geocoding lookup failed.');
    } finally {
      setGeoLoading(false);
    }
  };

  const lat = Number(latStr);
  const lon = Number(lonStr);

  return {
    place,
    setPlace,
    latStr,
    setLatStr,
    lonStr,
    setLonStr,
    tz,
    setTz,
    lat,
    lon,
    searchQuery,
    setSearchQuery,
    searchResults,
    geoLoading,
    geoError,
    searchCity,
    applyGeoResult,
    persistCoords,
  };
}

const LocationSelectorBar: React.FC<{
  sky: ReturnType<typeof useSharedSkyLocation>;
  showTz?: boolean;
}> = ({sky, showTz = false}) => {
  const zones = useMemo(() => getSupportedTimeZones(), []);
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-bold text-slate-800 dark:text-slate-100">Location &amp; Coordinates ({sky.place})</div>
        <button
          type="button"
          onClick={() => sky.persistCoords(sky.place, sky.lat, sky.lon, sky.tz)}
          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px]"
        >
          Save Location Across Tools
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          value={sky.searchQuery}
          onChange={(e) => sky.setSearchQuery(e.target.value)}
          placeholder="Search city via Open-Meteo Geocoding (e.g. Tokyo, New York, Nairobi)..."
          className="flex-1 min-w-[200px] h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        />
        <button
          type="button"
          disabled={sky.geoLoading}
          onClick={sky.searchCity}
          className="h-8 px-3 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium disabled:opacity-50"
        >
          {sky.geoLoading ? 'Searching...' : 'Find City'}
        </button>
      </div>
      {sky.geoError && <div className="text-rose-600 dark:text-rose-400">{sky.geoError}</div>}
      {sky.searchResults.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {sky.searchResults.map((r, idx) => (
            <button
              key={`${r.latitude}-${r.longitude}-${idx}`}
              type="button"
              onClick={() => sky.applyGeoResult(r)}
              className="px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
            >
              {r.name}{r.country ? `, ${r.country}` : ''} ({r.latitude.toFixed(2)}, {r.longitude.toFixed(2)})
            </button>
          ))}
        </div>
      )}
      <div className={`grid grid-cols-1 ${showTz ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-2`}>
        <label>
          Label
          <input value={sky.place} onChange={(e) => sky.setPlace(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label>
          Latitude (-90..90)
          <input type="number" step="any" value={sky.latStr} onChange={(e) => sky.setLatStr(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label>
          Longitude (-180..180)
          <input type="number" step="any" value={sky.lonStr} onChange={(e) => sky.setLonStr(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        {showTz && (
          <label>
            IANA Timezone
            <select value={sky.tz} onChange={(e) => sky.setTz(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {DEFAULT_WORLD_ZONES.map((z) => <option key={`d-${z}`} value={z}>{z}</option>)}
              {zones.slice(0, 120).map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </label>
        )}
      </div>
    </div>
  );
};

// #1051 Live Weather Viewer, #1052 Hourly Forecast, #1053 Weekly Forecast, #1055 UV Index Viewer
const OpenMeteoForecastTool: React.FC<ToolComponentProps & {mode: 'live' | 'hourly' | 'weekly' | 'uv'}> = ({
  tool, onBack, onSelectSuite, mode,
}) => {
  const sky = useSharedSkyLocation();
  const [unit, setUnit] = useState<'C' | 'F'>('C');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<WeatherForecastSnapshot | null>(null);

  const fmtT = (c: number) => (unit === 'C' ? `${c.toFixed(1)} °C` : `${((c * 9) / 5 + 32).toFixed(1)} °F`);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const snap = await fetchOpenMeteoForecast(sky.lat, sky.lon);
      setData(snap);
      await sky.persistCoords(sky.place, snap.latitude, snap.longitude, snap.timezone);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to reach Open-Meteo.');
    } finally {
      setLoading(false);
    }
  };

  const uvBand = (uv: number | null) => {
    if (uv === null || !Number.isFinite(uv)) return {label: 'Unavailable', color: 'text-slate-500'};
    if (uv < 3) return {label: 'Low (0–2)', color: 'text-emerald-600'};
    if (uv < 6) return {label: 'Moderate (3–5 — wear SPF 30+)', color: 'text-amber-600'};
    if (uv < 8) return {label: 'High (6–7 — shade & hat advised)', color: 'text-orange-600'};
    if (uv < 11) return {label: 'Very High (8–10 — minimise midday exposure)', color: 'text-rose-600'};
    return {label: 'Extreme (11+ — avoid unprotected exposure)', color: 'text-purple-700'};
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Queries live meteorological forecasts directly from Open-Meteo APIs with explicit grid coordinates and timestamps. Never fabricates cached or synthetic forecasts when offline."
    >
      <div className="space-y-4 text-xs">
        <LocationSelectorBar sky={sky} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={load}
            className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50"
          >
            {loading ? 'Fetching Open-Meteo...' : 'Fetch Live Open-Meteo Data'}
          </button>
          <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
            {(['C', 'F'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnit(u)}
                className={`px-3 py-1.5 font-mono ${unit === u ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-white dark:bg-slate-900'}`}
              >
                °{u}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-700 dark:text-rose-300">
            <strong>Live Fetch Unavailable:</strong> {error}
          </div>
        )}

        {data && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-[11px] flex flex-wrap justify-between gap-2">
              <span>Grid: {data.latitude.toFixed(3)}, {data.longitude.toFixed(3)} · TZ: {data.timezone}</span>
              <span>Provider time: {data.providerCurrentTime} · Fetched: {data.fetchedAtIso}</span>
            </div>

            {mode === 'live' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-slate-500">Temperature</div>
                  <div className="text-xl font-bold mt-1">{fmtT(data.current.tempC)}</div>
                  <div className="text-[11px] text-slate-500 mt-1">Feels like {fmtT(data.current.apparentTempC)}</div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-slate-500">Condition (WMO {data.current.weatherCode})</div>
                  <div className="text-sm font-bold font-sans mt-1">{decodeWmoWeatherCode(data.current.weatherCode)}</div>
                  <div className="text-[11px] text-slate-500 mt-1">Cloud cover: {data.current.cloudCoverPct}%</div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-slate-500">Humidity &amp; Precip</div>
                  <div className="text-lg font-bold mt-1">{data.current.humidity}% RH</div>
                  <div className="text-[11px] text-slate-500 mt-1">Precip: {data.current.precipMm} mm</div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-slate-500">Wind &amp; UV</div>
                  <div className="text-lg font-bold mt-1">{data.current.windKmh.toFixed(1)} km/h</div>
                  <div className="text-[11px] text-slate-500 mt-1">UV Index: {data.current.uvIndex ?? 'N/A'}</div>
                </div>
              </div>
            )}

            {mode === 'hourly' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
                <table className="w-full text-left font-mono">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                    <tr>
                      <th className="p-2.5">Local Hour</th>
                      <th className="p-2.5">Temp</th>
                      <th className="p-2.5">Precip Prob</th>
                      <th className="p-2.5">Wind</th>
                      <th className="p-2.5">Humidity</th>
                      <th className="p-2.5">UV</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {data.hourly.slice(0, 24).map((h) => (
                      <tr key={h.time}>
                        <td className="p-2">{h.time.replace('T', ' ')}</td>
                        <td className="p-2 font-bold">{fmtT(h.tempC)}</td>
                        <td className="p-2">{h.precipProbPct}%</td>
                        <td className="p-2">{h.windKmh.toFixed(1)} km/h</td>
                        <td className="p-2">{h.humidity}%</td>
                        <td className="p-2">{h.uvIndex.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {mode === 'weekly' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {data.daily.map((d) => (
                  <div key={d.date} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-1 font-mono">
                    <div className="font-bold text-sm">{d.date}</div>
                    <div className="font-sans text-slate-600 dark:text-slate-300">{decodeWmoWeatherCode(d.weatherCode)}</div>
                    <div className="pt-1">High: <strong>{fmtT(d.tempMaxC)}</strong> · Low: <strong>{fmtT(d.tempMinC)}</strong></div>
                    <div className="text-[11px] text-slate-500">Precip max: {d.precipProbMaxPct}% · Peak wind: {d.windMaxKmh.toFixed(1)} km/h · UV max: {d.uvIndexMax.toFixed(1)}</div>
                  </div>
                ))}
              </div>
            )}

            {mode === 'uv' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-slate-500">Current Clear-Sky/Modelled UV Index</div>
                    <div className="text-3xl font-bold font-mono mt-1">{data.current.uvIndex ?? 'N/A'}</div>
                    <div className={`font-semibold mt-1 ${uvBand(data.current.uvIndex).color}`}>{uvBand(data.current.uvIndex).label}</div>
                  </div>
                  <div className="max-w-md text-[11px] text-slate-500 space-y-1">
                    <div>WHO Guidance: Seek shade midday when UV &gt;= 3; wear broad-spectrum SPF, hat, and UV-blocking sunglasses.</div>
                    <div>Caveat: Ground cloud shading, snow/water reflection, and altitude can alter personal exposure versus gridded forecasts.</div>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="font-bold mb-2">Next 24-Hour UV Curve</div>
                  <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5 font-mono text-[10px]">
                    {data.hourly.slice(0, 24).map((h) => (
                      <div key={h.time} className="p-1.5 rounded bg-slate-50 dark:bg-slate-950 text-center">
                        <div className="text-slate-500">{h.time.slice(11, 16)}</div>
                        <div className="font-bold text-sm mt-0.5">{h.uvIndex.toFixed(1)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1054 Weather Alert Viewer
const WeatherAlertViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const sky = useSharedSkyLocation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{supportedRegion: boolean; alerts: WeatherAlertItem[]; message: string} | null>(null);

  const checkAlerts = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchNwsAlerts(sky.lat, sky.lon);
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to query weather alert feed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Checks live US National Weather Service advisories for US coordinates and links official national meteorological agencies globally. Never generates synthetic severe-weather warnings.">
      <div className="space-y-4 text-xs">
        <LocationSelectorBar sky={sky} />
        <button type="button" disabled={loading} onClick={checkAlerts} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
          {loading ? 'Checking NWS Feed...' : 'Check Official Alerts for Coordinates'}
        </button>
        {error && <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{error}</div>}
        {result && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold">{result.message}</div>
            {result.alerts.map((a) => (
              <div key={a.id} className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 space-y-1">
                <div className="flex flex-wrap justify-between gap-2 items-center">
                  <div className="font-bold">{a.event} · Severity: {a.severity}</div>
                  <a href={a.officialUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline font-semibold">Official Source ↗</a>
                </div>
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Authority: {a.senderName}</div>
                {a.headline && <div>{a.headline}</div>}
                <div className="text-[11px] text-slate-600 dark:text-slate-400">Affected Area: {a.areaDesc || 'N/A'}</div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                  Issued: {a.sent || 'N/A'} · Valid: {a.onset || 'Immediate'} → {a.expires || 'Until cancelled'}
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Official National &amp; Regional Meteorological Authorities</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {OFFICIAL_WEATHER_AUTHORITIES.map((a) => (
              <a
                key={a.url}
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 flex justify-between items-center"
              >
                <span><strong>{a.region}</strong> — {a.agency}</span>
                <span className="text-blue-600">Open ↗</span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1056 Air Quality Viewer
const AirQualityViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const sky = useSharedSkyLocation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [aq, setAq] = useState<AirQualitySnapshot | null>(null);

  const loadAq = async () => {
    setLoading(true);
    setError('');
    try {
      setAq(await fetchOpenMeteoAirQuality(sky.lat, sky.lon));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to fetch Open-Meteo Air Quality.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Displays US EPA AQI and European EAQI scales strictly separately alongside pollutant concentrations (µg/m³) from Open-Meteo.">
      <div className="space-y-4 text-xs">
        <LocationSelectorBar sky={sky} />
        <button type="button" disabled={loading} onClick={loadAq} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
          {loading ? 'Fetching AQI...' : 'Fetch Live Air Quality'}
        </button>
        {error && <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{error}</div>}
        {aq && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 font-mono text-[11px]">
              Grid: {aq.latitude.toFixed(3)}, {aq.longitude.toFixed(3)} · Provider time: {aq.providerTime} · Fetched: {aq.fetchedAtIso}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-slate-500">US EPA AQI Scale (0–500)</div>
                <div className="text-2xl font-bold mt-1">{aq.usAqi ?? 'N/A'}</div>
                <div className="text-[11px] font-sans text-slate-500 mt-1">0–50 Good · 51–100 Moderate · 101–150 USG · 151+ Unhealthy</div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-slate-500">European EAQI Scale (0–100+)</div>
                <div className="text-2xl font-bold mt-1">{aq.europeanAqi ?? 'N/A'}</div>
                <div className="text-[11px] font-sans text-slate-500 mt-1">Separate European index (0–20 Good, 20–40 Fair, 40–60 Moderate, 60+ Poor) — never conflate with US AQI.</div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">PM2.5</div><div className="text-lg font-bold">{aq.pm25 ?? 'N/A'} µg/m³</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">PM10</div><div className="text-lg font-bold">{aq.pm10 ?? 'N/A'} µg/m³</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Ozone (O₃)</div><div className="text-lg font-bold">{aq.ozone ?? 'N/A'} µg/m³</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">NO₂</div><div className="text-lg font-bold">{aq.no2 ?? 'N/A'} µg/m³</div></div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1057, #1058, #1059, #1060 Atmospheric Domain-Checked Calculators
const AtmosphericCheckedTool: React.FC<ToolComponentProps & {kind: 'humidity' | 'heat' | 'chill' | 'dew'}> = ({
  tool, onBack, onSelectSuite, kind,
}) => {
  const [tempC, setTempC] = useState(kind === 'chill' ? '2' : kind === 'heat' ? '32' : '24');
  const [rh, setRh] = useState('65');
  const [windKmh, setWindKmh] = useState('25');

  const T = Number(tempC);
  const RH = Number(rh);
  const V = Number(windKmh);

  const dew = calcDewPointMagnus(T, RH);
  const humidity = analyseHumidityComfort(T, RH);
  const heat = calcHeatIndexChecked(T, RH);
  const chill = calcWindChillChecked(T, V);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Offline meteorological equations with explicit NOAA/NWS domain validation and non-medical advisory labels.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>
            Air Temperature (°C)
            <input type="number" step="0.1" value={tempC} onChange={(e) => setTempC(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          {kind !== 'chill' && (
            <label>
              Relative Humidity (%)
              <input type="number" min={1} max={100} step="1" value={rh} onChange={(e) => setRh(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
          )}
          {kind === 'chill' && (
            <label>
              Wind Speed (km/h)
              <input type="number" min={0} step="0.5" value={windKmh} onChange={(e) => setWindKmh(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
          )}
        </div>

        {kind === 'dew' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono">
            {dew.ok ? (
              <div className="space-y-1">
                <div className="text-slate-500">Magnus-Tetens Dew Point</div>
                <div className="text-2xl font-bold">{dew.dewPointC} °C ({dew.dewPointF} °F)</div>
              </div>
            ) : (
              <div className="text-rose-600">{dew.error}</div>
            )}
          </div>
        )}

        {kind === 'humidity' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            {humidity.ok ? (
              <>
                <div className="text-lg font-bold">{humidity.comfortBand}</div>
                <div className="font-mono text-slate-600 dark:text-slate-300">Derived Dew Point: <strong>{humidity.dewPointC} °C</strong> · Relative Humidity: <strong>{RH}%</strong></div>
                <div className="text-[11px] text-slate-500">Informational thermal comfort reference only — not medical or clinical advice.</div>
              </>
            ) : (
              <div className="text-rose-600">{humidity.error}</div>
            )}
          </div>
        )}

        {kind === 'heat' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            {heat.ok ? (
              <>
                <div className="font-mono text-2xl font-bold">{heat.heatIndexC} °C ({heat.heatIndexF} °F)</div>
                <div className="font-semibold">Category: {heat.category}</div>
                {heat.warning && <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-300 text-amber-800 dark:text-amber-300">{heat.warning}</div>}
              </>
            ) : (
              <div className="text-rose-600">{heat.error}</div>
            )}
          </div>
        )}

        {kind === 'chill' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            {chill.ok ? (
              <>
                <div className="font-mono text-2xl font-bold">{chill.windChillC} °C ({chill.windChillF} °F)</div>
                {chill.warning && <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-300 text-amber-800 dark:text-amber-300">{chill.warning}</div>}
              </>
            ) : (
              <div className="text-rose-600">{chill.error}</div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1061 Weather Unit Converter
const WeatherUnitConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cat, setCat] = useState<'temperature' | 'wind' | 'rain' | 'pressure' | 'visibility' | 'irradiance'>('wind');
  const [valStr, setValStr] = useState('25');
  const [fromU, setFromU] = useState('km/h');
  const [toU, setToU] = useState('mph');

  const unitList = cat === 'temperature' ? ['°C', '°F', 'K'] : Object.keys(WEATHER_UNIT_FACTORS[cat].units);
  const effectiveFrom = unitList.includes(fromU) ? fromU : unitList[0];
  const effectiveTo = unitList.includes(toU) ? toU : unitList[1] || unitList[0];
  const num = Number(valStr);
  const converted = Number.isFinite(num) ? convertWeatherUnit(cat, num, effectiveFrom, effectiveTo) : NaN;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {(['temperature', 'wind', 'rain', 'pressure', 'visibility', 'irradiance'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCat(c);
                const list = c === 'temperature' ? ['°C', '°F', 'K'] : Object.keys(WEATHER_UNIT_FACTORS[c].units);
                setFromU(list[0]);
                setToU(list[1] || list[0]);
              }}
              className={`px-3 py-1.5 rounded-lg border font-medium capitalize ${cat === c ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
            >
              {c === 'temperature' ? 'Temperature' : WEATHER_UNIT_FACTORS[c].label}
            </button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>
            Value
            <input type="number" step="any" value={valStr} onChange={(e) => setValStr(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label>
            From
            <select value={effectiveFrom} onChange={(e) => setFromU(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {unitList.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </label>
          <label>
            To
            <select value={effectiveTo} onChange={(e) => setToU(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {unitList.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </label>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono">
          <div className="text-slate-500">Converted Result</div>
          <div className="text-2xl font-bold mt-1">{Number.isFinite(converted) ? `${converted.toFixed(4)} ${effectiveTo}` : 'Enter a valid number'}</div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1062 Sunrise/Sunset & #1063 Golden Hour (shared NOAA Solar Engine UI)
export const SolarMetricsTool: React.FC<ToolComponentProps & {focus: 'sunrise' | 'golden' | 'blue' | 'twilight'}> = ({
  tool, onBack, onSelectSuite, focus,
}) => {
  const sky = useSharedSkyLocation();
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10));

  const calc = useMemo(
    () => calcSolarDayMetrics({lat: sky.lat, lon: sky.lon, dateYmd, tz: sky.tz}),
    [sky.lat, sky.lon, dateYmd, sky.tz]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Calculated offline using NOAA solar position equations with -0.833° refraction for sunrise/sunset, -6°/-4°/+6° thresholds for photography hours, and polar day/night protection.">
      <div className="space-y-4 text-xs">
        <LocationSelectorBar sky={sky} showTz />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-end gap-3">
          <label>
            Date (YYYY-MM-DD)
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="block h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <div className="text-slate-500 pb-2">Selected timezone: <strong className="font-mono">{sky.tz}</strong></div>
        </div>

        {!calc.ok ? (
          <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{calc.error}</div>
        ) : (
          <div className="space-y-3">
            {calc.report.polarState !== 'normal' && (
              <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-semibold">
                Polar Phenomenon Detected: {calc.report.polarState === 'polar-day' ? 'Midnight Sun (Sun remains above horizon all 24h)' : 'Polar Night (Sun remains below horizon all 24h)'}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
              <div className={`rounded-xl border p-4 bg-white dark:bg-slate-900 ${focus === 'sunrise' ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-200 dark:border-slate-800'}`}>
                <div className="text-slate-500">Sunrise</div>
                <div className="text-base font-bold mt-1">{calc.report.sunrise}</div>
              </div>
              <div className={`rounded-xl border p-4 bg-white dark:bg-slate-900 ${focus === 'sunrise' ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-200 dark:border-slate-800'}`}>
                <div className="text-slate-500">Sunset</div>
                <div className="text-base font-bold mt-1">{calc.report.sunset}</div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-slate-500">Solar Noon</div>
                <div className="text-base font-bold mt-1">{calc.report.solarNoon}</div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-slate-500">Daylight Duration</div>
                <div className="text-base font-bold mt-1">{calc.report.dayLengthText}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
              <div className={`rounded-xl border p-4 bg-white dark:bg-slate-900 space-y-1 ${focus === 'golden' ? 'border-amber-500 ring-1 ring-amber-500' : 'border-slate-200 dark:border-slate-800'}`}>
                <div className="font-sans font-bold text-slate-700 dark:text-slate-200">Golden Hour (-4° to +6° Solar Elevation)</div>
                <div>Morning: <strong>{calc.report.morningGoldenHour}</strong></div>
                <div>Evening: <strong>{calc.report.eveningGoldenHour}</strong></div>
                <div className="font-sans text-[11px] text-slate-500 pt-1">Cloud cover or terrain horizons can shorten visible golden light.</div>
              </div>
              <div className={`rounded-xl border p-4 bg-white dark:bg-slate-900 space-y-1 ${focus === 'blue' ? 'border-indigo-500 ring-1 ring-indigo-500' : 'border-slate-200 dark:border-slate-800'}`}>
                <div className="font-sans font-bold text-slate-700 dark:text-slate-200">Blue Hour (-6° to -4° Solar Elevation)</div>
                <div>Morning: <strong>{calc.report.morningBlueHour}</strong></div>
                <div>Evening: <strong>{calc.report.eveningBlueHour}</strong></div>
                <div className="font-sans text-[11px] text-slate-500 pt-1">Standard atmospheric refraction (-0.833° horizon, civil -6°) assumed.</div>
              </div>
            </div>

            <div className={`rounded-xl border p-4 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono ${focus === 'twilight' ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-200 dark:border-slate-800'}`}>
              <div>
                <div className="text-slate-500 font-sans font-semibold">Civil Twilight (-6°)</div>
                <div>Dawn: {calc.report.civilDawn}</div>
                <div>Dusk: {calc.report.civilDusk}</div>
              </div>
              <div>
                <div className="text-slate-500 font-sans font-semibold">Nautical Twilight (-12°)</div>
                <div>Dawn: {calc.report.nauticalDawn}</div>
                <div>Dusk: {calc.report.nauticalDusk}</div>
              </div>
              <div>
                <div className="text-slate-500 font-sans font-semibold">Astronomical Twilight (-18°)</div>
                <div>Dawn: {calc.report.astronomicalDawn}</div>
                <div>Dusk: {calc.report.astronomicalDusk}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch11SkyPartA(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b11-1051': return <OpenMeteoForecastTool {...props} mode="live" />;
    case 'b11-1052': return <OpenMeteoForecastTool {...props} mode="hourly" />;
    case 'b11-1053': return <OpenMeteoForecastTool {...props} mode="weekly" />;
    case 'b11-1054': return <WeatherAlertViewerTool {...props} />;
    case 'b11-1055': return <OpenMeteoForecastTool {...props} mode="uv" />;
    case 'b11-1056': return <AirQualityViewerTool {...props} />;
    case 'b11-1057': return <AtmosphericCheckedTool {...props} kind="humidity" />;
    case 'b11-1058': return <AtmosphericCheckedTool {...props} kind="heat" />;
    case 'b11-1059': return <AtmosphericCheckedTool {...props} kind="chill" />;
    case 'b11-1060': return <AtmosphericCheckedTool {...props} kind="dew" />;
    case 'b11-1061': return <WeatherUnitConverterTool {...props} />;
    case 'b11-1062': return <SolarMetricsTool {...props} focus="sunrise" />;
    case 'b11-1063': return <SolarMetricsTool {...props} focus="golden" />;
    default: return null;
  }
}
