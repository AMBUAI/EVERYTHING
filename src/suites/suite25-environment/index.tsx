import React, {useEffect, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {fetchWithTimeout, type ToolComponentProps} from '../../utils/toolHelpers';
import {computeMoonPhase, computeSolarTimes} from '../suite18-travel';
import {renderBatch08AgriPartA} from './batch08AgriPartA';
import {renderBatch08AgriPartB} from './batch08AgriPartB';
import {renderBatch11SkyPartA} from './batch11SkyPartA';
import {renderBatch11SkyPartB} from './batch11SkyPartB';

function fmtHhMm(hFloat: number): string {
  const m = Math.round(((hFloat % 24) + 24) % 24 * 60);
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} UTC`;
}

const GeoSolarTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lat1, setLat1] = useState('37.7749');
  const [lon1, setLon1] = useState('-122.4194');
  const [lat2, setLat2] = useState('34.0522');
  const [lon2, setLon2] = useState('-118.2437');
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));

  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(Number(lat2) - Number(lat1)), dLon = toR(Number(lon2) - Number(lon1));
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toR(Number(lat1))) * Math.cos(toR(Number(lat2))) * Math.sin(dLon / 2) ** 2;
  const distKm = 2 * 6371 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const y = Math.sin(dLon) * Math.cos(toR(Number(lat2)));
  const x = Math.cos(toR(Number(lat1))) * Math.sin(toR(Number(lat2))) - Math.sin(toR(Number(lat1))) * Math.cos(toR(Number(lat2))) * Math.cos(dLon);
  const bearing = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;

  const solar = computeSolarTimes(Number(lat1), Number(lon1), dateStr);
  const moon = computeMoonPhase(dateStr);
  const parseUtc = (s: string) => {
    const [hh, mm] = s.replace(' UTC', '').split(':').map(Number);
    return Number.isFinite(hh) ? hh + (mm || 0) / 60 : 6;
  };
  const srH = parseUtc(solar.sunrise);
  const ssH = parseUtc(solar.sunset);
  const dayHrs = Math.floor(solar.dayLenHours);
  const dayMins = Math.round((solar.dayLenHours - dayHrs) * 60);
  const blueMorning = `${fmtHhMm(srH - 0.65)} – ${fmtHhMm(srH - 0.15)}`;
  const blueEvening = `${fmtHhMm(ssH + 0.15)} – ${fmtHhMm(ssH + 0.65)}`;
  const moonShift = (moon.age / 29.53) * 24;
  const moonriseEst = fmtHhMm(srH + moonShift);
  const moonsetEst = fmtHhMm(srH + moonShift + 12.2);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2">
          <label>Lat 1<input type="number" step="any" value={lat1} onChange={(e) => setLat1(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Lon 1<input type="number" step="any" value={lon1} onChange={(e) => setLon1(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Lat 2<input type="number" step="any" value={lat2} onChange={(e) => setLat2(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Lon 2<input type="number" step="any" value={lon2} onChange={(e) => setLon2(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Date<input type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-3">
            <svg viewBox="0 0 64 64" className="w-12 h-12 shrink-0">
              <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
              <text x="32" y="10" textAnchor="middle" fontSize="8" fill="currentColor">N</text>
              <g transform={`rotate(${bearing} 32 32)`}>
                <polygon points="32,12 36,32 32,28 28,32" fill="#2563eb" />
              </g>
            </svg>
            <div>
              <div className="text-slate-500">Distance &amp; Bearing</div>
              <div className="text-sm font-bold mt-1">{distKm.toFixed(2)} km · {bearing.toFixed(1)}°</div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Solar &amp; Day Length</div>
            <div className="mt-1">Rise {solar.sunrise} · Set {solar.sunset}</div>
            <div className="text-slate-500 mt-0.5">Daylight: <strong>{dayHrs}h {dayMins}m</strong></div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Blue Hour Window</div>
            <div className="mt-1">AM: {blueMorning}</div>
            <div>PM: {blueEvening}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Lunar Phase &amp; Est. Rise/Set</div>
            <div className="text-sm font-bold mt-1">{moon.name} ({moon.illum.toFixed(0)}%)</div>
            <div className="text-slate-500 mt-0.5">~Rise {moonriseEst} · Set {moonsetEst}</div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const AtmosphericMathTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tempC, setTempC] = useState('28');
  const [rh, setRh] = useState('65');
  const [windKmh, setWindKmh] = useState('18');
  const [pressHpa, setPressHpa] = useState('1013.25');
  const [rainMm, setRainMm] = useState('12');

  const T = Number(tempC), RH = Number(rh), V = Number(windKmh);
  const gamma = Math.log(Math.max(1, RH) / 100) + (17.625 * T) / (243.04 + T);
  const dewPoint = (243.04 * gamma) / (17.625 - gamma);
  const windChill = T <= 10 && V > 4.8 ? 13.12 + 0.6215 * T - 11.37 * Math.pow(V, 0.16) + 0.3965 * T * Math.pow(V, 0.16) : T;
  const Tf = (T * 9) / 5 + 32;
  const heatIndexC = Tf >= 80
    ? (((-42.379 + 2.04901523 * Tf + 10.14333127 * RH - 0.22475541 * Tf * RH - 0.00683783 * Tf * Tf - 0.05481717 * RH * RH + 0.00122874 * Tf * Tf * RH + 0.00085282 * Tf * RH * RH - 0.00000199 * Tf * Tf * RH * RH) - 32) * 5) / 9
    : T;
  const cloudBaseM = Math.max(0, (T - dewPoint) * 125);
  const wetBulbC = T * Math.atan(0.151977 * Math.sqrt(RH + 8.313659)) + Math.atan(T + RH) - Math.atan(RH - 1.676331) + 0.00391838 * Math.pow(RH, 1.5) * Math.atan(0.023101 * RH) - 4.686035;
  const altM = 44330 * (1 - Math.pow(Number(pressHpa) / 1013.25, 0.1903));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Air Temp (°C)<input type="number" value={tempC} onChange={(e) => setTempC(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rel. Humidity (%)<input type="number" min={1} max={100} value={rh} onChange={(e) => setRh(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Wind Speed (km/h)<input type="number" value={windKmh} onChange={(e) => setWindKmh(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Pressure (hPa)<input type="number" step="0.1" value={pressHpa} onChange={(e) => setPressHpa(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rainfall (mm)<input type="number" value={rainMm} onChange={(e) => setRainMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Magnus Dew Point</div><div className="text-lg font-bold mt-1">{dewPoint.toFixed(1)} °C</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">NOAA Heat Index</div><div className="text-lg font-bold mt-1">{heatIndexC.toFixed(1)} °C</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Wind Chill</div><div className="text-lg font-bold mt-1">{windChill.toFixed(1)} °C</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Stull Wet-Bulb</div><div className="text-lg font-bold mt-1">{wetBulbC.toFixed(1)} °C</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Est. Cloud Base (AGL)</div><div className="text-lg font-bold mt-1">{Math.round(cloudBaseM)} m</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Pressure Altitude</div><div className="text-lg font-bold mt-1">{Math.round(altM)} m</div></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div>Temp: <strong>{T.toFixed(1)} °C = {Tf.toFixed(1)} °F</strong></div>
          <div>Wind: <strong>{(V * 0.621371).toFixed(1)} mph · {(V / 3.6).toFixed(1)} m/s · {(V * 0.539957).toFixed(1)} kt</strong></div>
          <div>Pressure: <strong>{(Number(pressHpa) * 0.02953).toFixed(2)} inHg</strong></div>
          <div>Rainfall: <strong>{rainMm} mm = {(Number(rainMm) / 25.4).toFixed(2)} in</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

interface EnvLog { id: string; note: string; metric: string; createdAt: number; }

const SustainabilityLogsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [kwPv, setKwPv] = useState('5');
  const [sunHrs, setSunHrs] = useState('4.5');
  const [kwhMonth, setKwhMonth] = useState('350');
  const [showersMin, setShowersMin] = useState('12');
  const [people, setPeople] = useState('2');
  const [noiseDb, setNoiseDb] = useState('88');
  const [logs, setLogs] = useState<EnvLog[]>([]);
  const [note, setNote] = useState('');
  const [metric, setMetric] = useState('');

  useEffect(() => {
    dbGetAll<EnvLog>('environment').then(setLogs);
  }, []);

  const dailySolarKwh = Number(kwPv) * Number(sunHrs) * 0.78;
  const co2KgYr = Number(kwhMonth) * 12 * 0.42;
  const dailyWaterL = Number(people) * (Number(showersMin) * 9 + 45);
  const nioshHours = 8 / Math.pow(2, (Number(noiseDb) - 85) / 3);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="font-bold text-sm">Solar PV, CO₂, Water Usage &amp; NIOSH Noise Limit</h3>
            <div className="grid grid-cols-3 gap-2">
              <label>PV Array (kW)<input type="number" value={kwPv} onChange={(e) => setKwPv(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Peak Sun (h/d)<input type="number" step="0.1" value={sunHrs} onChange={(e) => setSunHrs(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Grid kWh/mo<input type="number" value={kwhMonth} onChange={(e) => setKwhMonth(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Household Size<input type="number" min={1} value={people} onChange={(e) => setPeople(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Shower min/day<input type="number" value={showersMin} onChange={(e) => setShowersMin(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Noise Level (dBA)<input type="number" value={noiseDb} onChange={(e) => setNoiseDb(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div>Solar (78% PR): <strong>{dailySolarKwh.toFixed(1)} kWh/day</strong> · Grid CO₂e (~0.42 kg/kWh): <strong>{Math.round(co2KgYr)} kg/yr</strong></div>
              <div>Est. Water Use: <strong>{Math.round(dailyWaterL)} L/day</strong> ({(dailyWaterL * 30 / 1000).toFixed(1)} m³/mo)</div>
              <div>NIOSH Max Safe Exposure ({noiseDb} dBA): <strong>{nioshHours >= 1 ? `${nioshHours.toFixed(1)} hrs` : `${Math.round(nioshHours * 60)} min`}</strong></div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Environment Observation Log</h3>
            <div className="flex gap-2">
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Observation" className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={metric} onChange={(e) => setMetric(e.target.value)} placeholder="e.g. 22°C, 60dB" className="w-28 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={async () => { if (!note.trim()) return; const rec: EnvLog = {id: `env_${Date.now()}`, note: note.trim(), metric, createdAt: Date.now()}; await dbPut('environment', rec); setLogs((p) => [rec, ...p]); setNote(''); setMetric(''); }} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Log</button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-36 overflow-y-auto">
              {logs.map((l) => (
                <div key={l.id} className="py-1.5 flex justify-between">
                  <span>{l.note} ({l.metric})</span>
                  <button type="button" onClick={async () => { await dbDelete('environment', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600">Delete</button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <h4 className="font-bold">US EPA AQI Reference Scale</h4>
            <div className="font-mono text-[11px] space-y-0.5 text-slate-600 dark:text-slate-300">
              <div>0–50 Good · 51–100 Moderate · 101–150 Sensitive Groups</div>
              <div>151–200 Unhealthy · 201–300 Very Unhealthy · 301+ Hazardous</div>
            </div>
          </div>
          <div className="space-y-1">
            <h4 className="font-bold">WHO UV Index Reference Scale</h4>
            <div className="font-mono text-[11px] space-y-0.5 text-slate-600 dark:text-slate-300">
              <div>0–2 Low · 3–5 Moderate (SPF) · 6–7 High (Shade/Hat)</div>
              <div>8–10 Very High · 11+ Extreme (Avoid midday sun)</div>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export interface WeatherResult {
  place: string;
  tempC: number;
  windKmh: number;
  humidity: number;
  usAqi?: number;
  pm25?: number;
  alderPollen?: number;
  grassPollen?: number;
  birchPollen?: number;
}

const LiveWeatherAqiTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [city, setCity] = useState('London');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<WeatherResult | null>(null);

  const fetchLive = async () => {
    setLoading(true);
    setError('');
    setData(null);
    try {
      const geoRes = await fetchWithTimeout(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`);
      if (!geoRes.ok) throw new Error(`Geocoding service failed (HTTP ${geoRes.status})`);
      const geoJson = await geoRes.json();
      const loc = geoJson.results?.[0];
      if (!loc) throw new Error('Location not found');

      const [wxRes, aqRes] = await Promise.all([
        fetchWithTimeout(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`),
        fetchWithTimeout(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.latitude}&longitude=${loc.longitude}&current=us_aqi,pm2_5,alder_pollen,birch_pollen,grass_pollen`),
      ]);
      if (!wxRes.ok) throw new Error(`Weather endpoint failed (HTTP ${wxRes.status})`);
      const wx = await wxRes.json();
      const aq = aqRes.ok ? await aqRes.json() : null;

      setData({
        place: `${loc.name}, ${loc.country || ''}`,
        tempC: wx.current.temperature_2m,
        windKmh: wx.current.wind_speed_10m,
        humidity: wx.current.relative_humidity_2m,
        usAqi: aq?.current?.us_aqi,
        pm25: aq?.current?.pm2_5,
        alderPollen: aq?.current?.alder_pollen,
        birchPollen: aq?.current?.birch_pollen,
        grassPollen: aq?.current?.grass_pollen,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to reach Open-Meteo');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Queries live geocoding, weather, AQI, and pollen from Open-Meteo APIs with zero fabricated fallback data.">
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City name (e.g. Tokyo, Berlin)" className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" disabled={loading} onClick={fetchLive} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-medium disabled:opacity-50">{loading ? 'Fetching...' : 'Fetch Live Snapshot'}</button>
        </div>
        {error && <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{error}</div>}
        {data && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
            <div className="text-sm font-bold font-sans">{data.place}</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
              <div>Temperature: <strong>{data.tempC} °C</strong></div>
              <div>Humidity: <strong>{data.humidity}%</strong></div>
              <div>Wind: <strong>{data.windKmh} km/h</strong></div>
              <div>US AQI: <strong>{data.usAqi ?? 'N/A'}</strong></div>
              <div>PM2.5: <strong>{data.pm25 ?? 'N/A'} µg/m³</strong></div>
              <div>Grass/Birch Pollen: <strong>{data.grassPollen ?? 'N/A'} / {data.birchPollen ?? 'N/A'}</strong></div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export default function Suite25Environment(props: ToolComponentProps) {
  const b11 = renderBatch11SkyPartA(props) ?? renderBatch11SkyPartB(props);
  if (b11) return b11;
  const b8A = renderBatch08AgriPartA(props);
  if (b8A) return b8A;
  const b8B = renderBatch08AgriPartB(props);
  if (b8B) return b8B;
  switch (props.tool.componentKey) {
    case 's25-geosolar': return <GeoSolarTool {...props} />;
    case 's25-atmos': return <AtmosphericMathTool {...props} />;
    case 's25-sustain': return <SustainabilityLogsTool {...props} />;
    case 's25-live': return <LiveWeatherAqiTool {...props} />;
    default: return <GeoSolarTool {...props} />;
  }
}
