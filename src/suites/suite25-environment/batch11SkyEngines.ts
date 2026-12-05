import {fetchWithTimeout} from '../../utils/toolHelpers';
import {getZoneOffsetMinutes, getZoneParts, isValidTimeZone} from '../../utils/timezoneService';

// ============================================================================
// Batch 11 Suite 42 Engines — Real Open-Meteo / NWS Providers, WMO Decoding,
// Atmospheric Math (Domain-Checked), NOAA Solar/Twilight/Golden/Blue Hour,
// Meeus Lunar Phase/Calendar/Moonrise-Moonset, Verified Sky Events
// ============================================================================

export function decodeWmoWeatherCode(code: number): string {
  const map: Record<number, string> = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Depositing rime fog',
    51: 'Light drizzle',
    53: 'Moderate drizzle',
    55: 'Dense drizzle',
    61: 'Slight rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    71: 'Slight snow fall',
    73: 'Moderate snow fall',
    75: 'Heavy snow fall',
    80: 'Slight rain showers',
    81: 'Moderate rain showers',
    82: 'Violent rain showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with slight hail',
    99: 'Thunderstorm with heavy hail',
  };
  return map[code] ?? `WMO code ${code}`;
}

export interface GeoPlaceResult {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface WeatherForecastSnapshot {
  latitude: number;
  longitude: number;
  timezone: string;
  fetchedAtIso: string;
  providerCurrentTime: string;
  current: {
    tempC: number;
    apparentTempC: number;
    humidity: number;
    windKmh: number;
    cloudCoverPct: number;
    precipMm: number;
    weatherCode: number;
    uvIndex: number | null;
  };
  hourly: Array<{
    time: string;
    tempC: number;
    precipProbPct: number;
    windKmh: number;
    humidity: number;
    uvIndex: number;
  }>;
  daily: Array<{
    date: string;
    weatherCode: number;
    tempMaxC: number;
    tempMinC: number;
    precipProbMaxPct: number;
    windMaxKmh: number;
    uvIndexMax: number;
  }>;
}

export interface AirQualitySnapshot {
  latitude: number;
  longitude: number;
  fetchedAtIso: string;
  providerTime: string;
  usAqi: number | null;
  europeanAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  ozone: number | null;
  no2: number | null;
}

export async function geocodeLocationName(query: string): Promise<GeoPlaceResult[]> {
  const clean = query.trim();
  if (!clean) throw new Error('Enter a city or place name.');
  const res = await fetchWithTimeout(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=5`
  );
  if (!res.ok) throw new Error(`Geocoding service returned HTTP ${res.status}`);
  const data = (await res.json()) as {
    results?: Array<{name: string; country?: string; latitude: number; longitude: number; timezone?: string}>;
  };
  return (data.results || []).map((r) => ({
    name: r.name,
    country: r.country || '',
    latitude: r.latitude,
    longitude: r.longitude,
    timezone: r.timezone || 'UTC',
  }));
}

export async function fetchOpenMeteoForecast(lat: number, lon: number): Promise<WeatherForecastSnapshot> {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new Error('Coordinates must have latitude in [-90, 90] and longitude in [-180, 180].');
  }
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,cloud_cover,precipitation,weather_code,uv_index` +
    `&hourly=temperature_2m,precipitation_probability,wind_speed_10m,relative_humidity_2m,uv_index` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,uv_index_max` +
    `&timezone=auto&forecast_days=7`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Open-Meteo returned HTTP ${res.status}`);
  const j = (await res.json()) as {
    latitude: number;
    longitude: number;
    timezone: string;
    current: Record<string, unknown>;
    hourly: {time: string[]; temperature_2m: number[]; precipitation_probability: number[]; wind_speed_10m: number[]; relative_humidity_2m: number[]; uv_index: number[]};
    daily: {time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: number[]; wind_speed_10m_max: number[]; uv_index_max: number[]};
  };
  return {
    latitude: j.latitude,
    longitude: j.longitude,
    timezone: j.timezone || 'UTC',
    fetchedAtIso: new Date().toISOString(),
    providerCurrentTime: String(j.current?.time || ''),
    current: {
      tempC: Number(j.current?.temperature_2m ?? 0),
      apparentTempC: Number(j.current?.apparent_temperature ?? 0),
      humidity: Number(j.current?.relative_humidity_2m ?? 0),
      windKmh: Number(j.current?.wind_speed_10m ?? 0),
      cloudCoverPct: Number(j.current?.cloud_cover ?? 0),
      precipMm: Number(j.current?.precipitation ?? 0),
      weatherCode: Number(j.current?.weather_code ?? 0),
      uvIndex: typeof j.current?.uv_index === 'number' ? j.current.uv_index : null,
    },
    hourly: (j.hourly?.time || []).slice(0, 48).map((time, i) => ({
      time,
      tempC: j.hourly.temperature_2m?.[i] ?? 0,
      precipProbPct: j.hourly.precipitation_probability?.[i] ?? 0,
      windKmh: j.hourly.wind_speed_10m?.[i] ?? 0,
      humidity: j.hourly.relative_humidity_2m?.[i] ?? 0,
      uvIndex: j.hourly.uv_index?.[i] ?? 0,
    })),
    daily: (j.daily?.time || []).map((date, i) => ({
      date,
      weatherCode: j.daily.weather_code?.[i] ?? 0,
      tempMaxC: j.daily.temperature_2m_max?.[i] ?? 0,
      tempMinC: j.daily.temperature_2m_min?.[i] ?? 0,
      precipProbMaxPct: j.daily.precipitation_probability_max?.[i] ?? 0,
      windMaxKmh: j.daily.wind_speed_10m_max?.[i] ?? 0,
      uvIndexMax: j.daily.uv_index_max?.[i] ?? 0,
    })),
  };
}

export async function fetchOpenMeteoAirQuality(lat: number, lon: number): Promise<AirQualitySnapshot> {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new Error('Invalid coordinates.');
  }
  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    `&current=us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide&timezone=auto`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Air quality service returned HTTP ${res.status}`);
  const j = (await res.json()) as {latitude: number; longitude: number; current: Record<string, unknown>};
  return {
    latitude: j.latitude,
    longitude: j.longitude,
    fetchedAtIso: new Date().toISOString(),
    providerTime: String(j.current?.time || ''),
    usAqi: typeof j.current?.us_aqi === 'number' ? j.current.us_aqi : null,
    europeanAqi: typeof j.current?.european_aqi === 'number' ? j.current.european_aqi : null,
    pm25: typeof j.current?.pm2_5 === 'number' ? j.current.pm2_5 : null,
    pm10: typeof j.current?.pm10 === 'number' ? j.current.pm10 : null,
    ozone: typeof j.current?.ozone === 'number' ? j.current.ozone : null,
    no2: typeof j.current?.nitrogen_dioxide === 'number' ? j.current.nitrogen_dioxide : null,
  };
}

export interface WeatherAlertItem {
  id: string;
  event: string;
  severity: string;
  senderName: string;
  headline: string;
  areaDesc: string;
  sent: string;
  onset: string;
  expires: string;
  officialUrl: string;
}

export async function fetchNwsAlerts(lat: number, lon: number): Promise<{
  supportedRegion: boolean;
  alerts: WeatherAlertItem[];
  message: string;
}> {
  const url = `https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`;
  const res = await fetchWithTimeout(url, {headers: {Accept: 'application/geo+json'}});
  if (res.status === 404 || res.status === 400) {
    return {
      supportedRegion: false,
      alerts: [],
      message: 'US National Weather Service (api.weather.gov) alert feed only covers US territories. For other countries, consult your national meteorological service below.',
    };
  }
  if (!res.ok) throw new Error(`Weather alert provider returned HTTP ${res.status}`);
  const j = (await res.json()) as {
    features?: Array<{
      id: string;
      properties?: {
        event?: string;
        severity?: string;
        senderName?: string;
        headline?: string;
        areaDesc?: string;
        sent?: string;
        effective?: string;
        onset?: string;
        ends?: string;
        expires?: string;
        web?: string;
      };
    }>;
  };
  const alerts: WeatherAlertItem[] = (j.features || []).map((f) => ({
    id: f.id,
    event: f.properties?.event || 'Weather Alert',
    severity: f.properties?.severity || 'Unknown',
    senderName: f.properties?.senderName || 'National Weather Service (NOAA)',
    headline: f.properties?.headline || '',
    areaDesc: f.properties?.areaDesc || '',
    sent: f.properties?.sent || f.properties?.effective || '',
    onset: f.properties?.onset || f.properties?.effective || '',
    expires: f.properties?.ends || f.properties?.expires || '',
    officialUrl: f.properties?.web && /^https:\/\//i.test(f.properties.web) ? f.properties.web : 'https://alerts.weather.gov/',
  }));
  return {
    supportedRegion: true,
    alerts,
    message: alerts.length === 0 ? 'No active US NWS advisories/warnings for this point.' : `${alerts.length} active alert(s) returned by NWS.`,
  };
}

// ============================================================================
// WEATHER CALCULATIONS (Domain-checked formulas)
// ============================================================================
export function calcDewPointMagnus(tempC: number, rhPct: number): {ok: true; dewPointC: number; dewPointF: number} | {ok: false; error: string} {
  if (!Number.isFinite(tempC) || tempC < -60 || tempC > 60) {
    return {ok: false, error: 'Temperature must be within [-60°C, 60°C] for Magnus-Tetens saturation vapour approximation.'};
  }
  if (!Number.isFinite(rhPct) || rhPct < 1 || rhPct > 100) {
    return {ok: false, error: 'Relative humidity must be between 1% and 100%.'};
  }
  const a = 17.625;
  const b = 243.04;
  const gamma = Math.log(rhPct / 100) + (a * tempC) / (b + tempC);
  const dewPointC = Number(((b * gamma) / (a - gamma)).toFixed(2));
  const dewPointF = Number(((dewPointC * 9) / 5 + 32).toFixed(2));
  return {ok: true, dewPointC, dewPointF};
}

export function calcHeatIndexChecked(tempC: number, rhPct: number): {
  ok: true;
  inDomain: boolean;
  heatIndexC: number;
  heatIndexF: number;
  category: string;
  warning: string | null;
} | {ok: false; error: string} {
  if (!Number.isFinite(tempC) || !Number.isFinite(rhPct) || rhPct < 0 || rhPct > 100) {
    return {ok: false, error: 'Provide finite temperature and humidity (0–100%).'};
  }
  const tf = (tempC * 9) / 5 + 32;
  if (tf < 80 || rhPct < 40) {
    return {
      ok: true,
      inDomain: false,
      heatIndexC: Number(tempC.toFixed(2)),
      heatIndexF: Number(tf.toFixed(2)),
      category: 'Outside NOAA Heat Index Domain',
      warning: 'NOAA Rothfusz Heat Index is only defined for temperatures >= 26.7°C (80°F) and relative humidity >= 40%. Air temperature is shown without invalid extrapolation.',
    };
  }
  let hiF =
    -42.379 +
    2.04901523 * tf +
    10.14333127 * rhPct -
    0.22475541 * tf * rhPct -
    0.00683783 * tf * tf -
    0.05481717 * rhPct * rhPct +
    0.00122874 * tf * tf * rhPct +
    0.00085282 * tf * rhPct * rhPct -
    0.00000199 * tf * tf * rhPct * rhPct;
  if (rhPct < 13 && tf >= 80 && tf <= 112) {
    hiF -= ((13 - rhPct) / 4) * Math.sqrt((17 - Math.abs(tf - 95)) / 17);
  } else if (rhPct > 85 && tf >= 80 && tf <= 87) {
    hiF += ((rhPct - 85) / 10) * ((87 - tf) / 5);
  }
  const hiC = ((hiF - 32) * 5) / 9;
  const category =
    hiC >= 54 ? 'Extreme Danger' : hiC >= 41 ? 'Danger' : hiC >= 32 ? 'Extreme Caution' : 'Caution';
  return {
    ok: true,
    inDomain: true,
    heatIndexC: Number(hiC.toFixed(1)),
    heatIndexF: Number(hiF.toFixed(1)),
    category,
    warning: null,
  };
}

export function calcWindChillChecked(tempC: number, windKmh: number): {
  ok: true;
  inDomain: boolean;
  windChillC: number;
  windChillF: number;
  warning: string | null;
} | {ok: false; error: string} {
  if (!Number.isFinite(tempC) || !Number.isFinite(windKmh) || windKmh < 0) {
    return {ok: false, error: 'Provide finite temperature and non-negative wind speed.'};
  }
  if (tempC > 10 || windKmh <= 4.8) {
    return {
      ok: true,
      inDomain: false,
      windChillC: Number(tempC.toFixed(1)),
      windChillF: Number(((tempC * 9) / 5 + 32).toFixed(1)),
      warning: 'NWS / Environment Canada Wind Chill applies only when air temperature <= 10°C (50°F) and wind speed > 4.8 km/h (3 mph).',
    };
  }
  const wcC = 13.12 + 0.6215 * tempC - 11.37 * Math.pow(windKmh, 0.16) + 0.3965 * tempC * Math.pow(windKmh, 0.16);
  return {
    ok: true,
    inDomain: true,
    windChillC: Number(wcC.toFixed(1)),
    windChillF: Number(((wcC * 9) / 5 + 32).toFixed(1)),
    warning: null,
  };
}

export function analyseHumidityComfort(tempC: number, rhPct: number) {
  const dp = calcDewPointMagnus(tempC, rhPct);
  if (!dp.ok) return dp;
  const d = dp.dewPointC;
  let comfortBand = 'Comfortable';
  if (d < 5) comfortBand = 'Very Dry (crisp air; skin/throat dryness possible)';
  else if (d < 10) comfortBand = 'Dry & Pleasant';
  else if (d < 16) comfortBand = 'Comfortable';
  else if (d < 18) comfortBand = 'Noticeably Humid';
  else if (d < 21) comfortBand = 'Muggy / Sticky';
  else comfortBand = 'Oppressive / Very High Moisture';
  return {ok: true as const, dewPointC: d, comfortBand};
}

export const WEATHER_UNIT_FACTORS: Record<string, {label: string; units: Record<string, number>}> = {
  wind: {label: 'Wind Speed', units: {'km/h': 1 / 3.6, 'm/s': 1, mph: 0.44704, knots: 0.514444}},
  rain: {label: 'Rainfall Depth', units: {mm: 1, cm: 10, inches: 25.4}},
  pressure: {label: 'Barometric Pressure', units: {hPa: 1, mbar: 1, kPa: 10, atm: 1013.25, inHg: 33.8639, mmHg: 1.33322}},
  visibility: {label: 'Visibility Distance', units: {km: 1000, m: 1, miles: 1609.344, nm: 1852}},
  irradiance: {label: 'Solar Irradiance', units: {'W/m²': 1, 'kW/m²': 1000, 'MJ/(m²·h)': 1000 / 3.6}},
};

export function convertWeatherUnit(category: string, value: number, fromUnit: string, toUnit: string): number {
  if (category === 'temperature') {
    const c = fromUnit === '°F' ? ((value - 32) * 5) / 9 : fromUnit === 'K' ? value - 273.15 : value;
    return toUnit === '°F' ? (c * 9) / 5 + 32 : toUnit === 'K' ? c + 273.15 : c;
  }
  const cat = WEATHER_UNIT_FACTORS[category];
  if (!cat) return value;
  const f = cat.units[fromUnit] ?? 1;
  const t = cat.units[toUnit] ?? 1;
  return (value * f) / t;
}

// ============================================================================
// NOAA SOLAR POSITION & TWILIGHT / GOLDEN HOUR / BLUE HOUR CALCULATIONS
// ============================================================================
function degToRad(d: number) { return (d * Math.PI) / 180; }
function radToDeg(r: number) { return (r * 180) / Math.PI; }

function julianDayFromYmd(ymd: string): number | null {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const utc = Date.UTC(y, mo - 1, d, 12, 0, 0);
  if (Number.isNaN(utc)) return null;
  return utc / 86400000 + 2440587.5;
}

function formatUtcMinutesInTz(utcMinutesFromMidnight: number, dateYmd: string, tz: string): string {
  const dm = dateYmd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dm) return 'Invalid';
  const baseUtc = Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), 0, 0, 0);
  const targetMs = baseUtc + Math.round(utcMinutesFromMidnight * 60000);
  const p = getZoneParts(new Date(targetMs), tz);
  return `${p.hhmm} (${p.ymd})`;
}

export interface SolarDayReport {
  sunrise: string;
  sunset: string;
  solarNoon: string;
  dayLengthText: string;
  dayLengthHours: number;
  polarState: 'normal' | 'polar-day' | 'polar-night';
  civilDawn: string;
  civilDusk: string;
  nauticalDawn: string;
  nauticalDusk: string;
  astronomicalDawn: string;
  astronomicalDusk: string;
  morningGoldenHour: string;
  eveningGoldenHour: string;
  morningBlueHour: string;
  eveningBlueHour: string;
}

export function calcSolarDayMetrics(params: {
  lat: number;
  lon: number;
  dateYmd: string;
  tz?: string;
}): {ok: true; report: SolarDayReport} | {ok: false; error: string} {
  const {lat, lon, dateYmd} = params;
  const tz = params.tz && isValidTimeZone(params.tz) ? params.tz : 'UTC';
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    return {ok: false, error: 'Latitude must be in [-90, 90] and Longitude in [-180, 180].'};
  }
  const jd = julianDayFromYmd(dateYmd);
  if (jd === null) return {ok: false, error: 'Invalid YYYY-MM-DD date.'};

  const t = (jd - 2451545.0) / 36525.0;
  const geomMeanLongSun = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
  const geomMeanAnomSun = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const eccentEarthOrbit = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const sunEqOfCtr =
    Math.sin(degToRad(geomMeanAnomSun)) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(degToRad(2 * geomMeanAnomSun)) * (0.019993 - 0.000101 * t) +
    Math.sin(degToRad(3 * geomMeanAnomSun)) * 0.000289;
  const sunTrueLong = geomMeanLongSun + sunEqOfCtr;
  const sunAppLong = sunTrueLong - 0.00569 - 0.00478 * Math.sin(degToRad(125.04 - 1934.136 * t));
  const meanObliqEcliptic = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliqCorr = meanObliqEcliptic + 0.00256 * Math.cos(degToRad(125.04 - 1934.136 * t));
  const declRad = Math.asin(Math.sin(degToRad(obliqCorr)) * Math.sin(degToRad(sunAppLong)));
  const varY = Math.tan(degToRad(obliqCorr / 2)) ** 2;
  const eqOfTime =
    4 *
    radToDeg(
      varY * Math.sin(2 * degToRad(geomMeanLongSun)) -
        2 * eccentEarthOrbit * Math.sin(degToRad(geomMeanAnomSun)) +
        4 * eccentEarthOrbit * varY * Math.sin(degToRad(geomMeanAnomSun)) * Math.cos(2 * degToRad(geomMeanLongSun)) -
        0.5 * varY * varY * Math.sin(4 * degToRad(geomMeanLongSun)) -
        1.25 * eccentEarthOrbit * eccentEarthOrbit * Math.sin(2 * degToRad(geomMeanAnomSun))
    );

  const noonUtcMin = 720 - 4 * lon - eqOfTime;
  const latRad = degToRad(Math.max(-89.9, Math.min(89.9, lat)));

  const solveZenith = (zenithDeg: number): {riseMin: number | null; setMin: number | null; state: 'normal' | 'always-above' | 'always-below'} => {
    const cosH =
      Math.cos(degToRad(zenithDeg)) / (Math.cos(latRad) * Math.cos(declRad)) -
      Math.tan(latRad) * Math.tan(declRad);
    if (cosH > 1) return {riseMin: null, setMin: null, state: 'always-below'};
    if (cosH < -1) return {riseMin: null, setMin: null, state: 'always-above'};
    const haDeg = radToDeg(Math.acos(cosH));
    return {
      riseMin: noonUtcMin - 4 * haDeg,
      setMin: noonUtcMin + 4 * haDeg,
      state: 'normal',
    };
  };

  const sun = solveZenith(90.833);
  const civ = solveZenith(96);
  const naut = solveZenith(102);
  const astro = solveZenith(108);
  const goldLow = solveZenith(94); // elevation -4 deg
  const goldHigh = solveZenith(84); // elevation +6 deg

  const fmtZ = (m: number | null, fallback: string) => (m === null ? fallback : formatUtcMinutesInTz(m, dateYmd, tz));
  const polarState: SolarDayReport['polarState'] =
    sun.state === 'always-above' ? 'polar-day' : sun.state === 'always-below' ? 'polar-night' : 'normal';
  const dayLenHours =
    sun.state === 'always-above' ? 24 : sun.state === 'always-below' ? 0 : Number((((sun.setMin! - sun.riseMin!) / 60)).toFixed(2));
  const hrs = Math.floor(dayLenHours);
  const mins = Math.round((dayLenHours - hrs) * 60);

  const fmtWindow = (a: number | null, b: number | null, fb: string) =>
    a !== null && b !== null ? `${formatUtcMinutesInTz(a, dateYmd, tz)} – ${formatUtcMinutesInTz(b, dateYmd, tz)}` : fb;

  return {
    ok: true,
    report: {
      sunrise: fmtZ(sun.riseMin, polarState === 'polar-day' ? 'Midnight Sun (No sunset)' : 'Polar Night (No sunrise)'),
      sunset: fmtZ(sun.setMin, polarState === 'polar-day' ? 'Midnight Sun (No sunset)' : 'Polar Night (No sunrise)'),
      solarNoon: formatUtcMinutesInTz(noonUtcMin, dateYmd, tz),
      dayLengthText: `${hrs}h ${mins}m`,
      dayLengthHours: dayLenHours,
      polarState,
      civilDawn: fmtZ(civ.riseMin, civ.state === 'always-above' ? 'Continuous twilight/day' : 'No civil twilight'),
      civilDusk: fmtZ(civ.setMin, civ.state === 'always-above' ? 'Continuous twilight/day' : 'No civil twilight'),
      nauticalDawn: fmtZ(naut.riseMin, naut.state === 'always-above' ? 'Continuous twilight' : 'No nautical twilight'),
      nauticalDusk: fmtZ(naut.setMin, naut.state === 'always-above' ? 'Continuous twilight' : 'No nautical twilight'),
      astronomicalDawn: fmtZ(astro.riseMin, astro.state === 'always-above' ? 'No true astronomical night' : 'Continuous darkness'),
      astronomicalDusk: fmtZ(astro.setMin, astro.state === 'always-above' ? 'No true astronomical night' : 'Continuous darkness'),
      morningGoldenHour: fmtWindow(goldLow.riseMin, goldHigh.riseMin, 'Sun does not cross -4° to +6°'),
      eveningGoldenHour: fmtWindow(goldHigh.setMin, goldLow.setMin, 'Sun does not cross +6° to -4°'),
      morningBlueHour: fmtWindow(civ.riseMin, goldLow.riseMin, 'Sun does not cross -6° to -4°'),
      eveningBlueHour: fmtWindow(goldLow.setMin, civ.setMin, 'Sun does not cross -4° to -6°'),
    },
  };
}

// ============================================================================
// MEEUS SYNODIC LUNAR PHASE, CALENDAR & HORIZON CROSSING MOONRISE / MOONSET
// ============================================================================
const SYNODIC_MONTH = 29.53058867;
const KNOWN_NEW_MOON_UTC = Date.UTC(2000, 0, 6, 18, 14, 0);

export interface MoonPhaseDetails {
  dateYmd: string;
  ageDays: number;
  illuminationPct: number;
  phaseFraction: number;
  phaseName: string;
  emoji: string;
  nextNewMoonYmd: string;
  nextFullMoonYmd: string;
}

export function calcMoonPhaseDetails(dateYmd: string): MoonPhaseDetails {
  const utc = new Date(`${dateYmd}T12:00:00Z`).getTime();
  const ageDays = Number((((utc - KNOWN_NEW_MOON_UTC) / 86400000) % SYNODIC_MONTH + SYNODIC_MONTH) % SYNODIC_MONTH);
  const phaseFraction = ageDays / SYNODIC_MONTH;
  const illuminationPct = Number((50 * (1 - Math.cos(2 * Math.PI * phaseFraction))).toFixed(1));

  let phaseName = 'New Moon';
  let emoji = '🌑';
  if (phaseFraction < 0.03 || phaseFraction >= 0.97) { phaseName = 'New Moon'; emoji = '🌑'; }
  else if (phaseFraction < 0.22) { phaseName = 'Waxing Crescent'; emoji = '🌒'; }
  else if (phaseFraction < 0.28) { phaseName = 'First Quarter'; emoji = '🌓'; }
  else if (phaseFraction < 0.47) { phaseName = 'Waxing Gibbous'; emoji = '🌔'; }
  else if (phaseFraction < 0.53) { phaseName = 'Full Moon'; emoji = '🌕'; }
  else if (phaseFraction < 0.72) { phaseName = 'Waning Gibbous'; emoji = '🌖'; }
  else if (phaseFraction < 0.78) { phaseName = 'Last Quarter'; emoji = '🌗'; }
  else { phaseName = 'Waning Crescent'; emoji = '🌘'; }

  const daysToNew = (SYNODIC_MONTH - ageDays) % SYNODIC_MONTH;
  const daysToFull = ((SYNODIC_MONTH / 2 - ageDays) % SYNODIC_MONTH + SYNODIC_MONTH) % SYNODIC_MONTH;
  const nextNewMoonYmd = new Date(utc + daysToNew * 86400000).toISOString().slice(0, 10);
  const nextFullMoonYmd = new Date(utc + daysToFull * 86400000).toISOString().slice(0, 10);

  return {
    dateYmd,
    ageDays: Number(ageDays.toFixed(2)),
    illuminationPct,
    phaseFraction: Number(phaseFraction.toFixed(4)),
    phaseName,
    emoji,
    nextNewMoonYmd,
    nextFullMoonYmd,
  };
}

export function buildLunarMonthCalendar(year: number, month1to12: number) {
  const daysInMonth = new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
  const rows = [];
  let minIllumIdx = 0;
  let maxIllumIdx = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const ymd = `${year}-${String(month1to12).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const info = calcMoonPhaseDetails(ymd);
    rows.push({...info, day: d, isExactFullHighlight: false, isExactNewHighlight: false});
    if (info.illuminationPct < rows[minIllumIdx].illuminationPct) minIllumIdx = rows.length - 1;
    if (info.illuminationPct > rows[maxIllumIdx].illuminationPct) maxIllumIdx = rows.length - 1;
  }
  if (rows[minIllumIdx] && rows[minIllumIdx].illuminationPct < 5) rows[minIllumIdx].isExactNewHighlight = true;
  if (rows[maxIllumIdx] && rows[maxIllumIdx].illuminationPct > 95) rows[maxIllumIdx].isExactFullHighlight = true;
  return rows;
}

// Low-precision Meeus lunar altitude (degrees) at utcMs for (lat, lon)
function lunarAltitudeDeg(utcMs: number, lat: number, lon: number): number {
  const d = (utcMs - Date.UTC(2000, 0, 1, 12, 0, 0)) / 86400000;
  const L = (218.316 + 13.176396 * d) % 360;
  const M = (134.963 + 13.064993 * d) % 360;
  const F = (93.272 + 13.229350 * d) % 360;
  const lam = L + 6.289 * Math.sin(degToRad(M));
  const bet = 5.128 * Math.sin(degToRad(F));
  const eps = 23.4397;

  const lamR = degToRad(lam), betR = degToRad(bet), epsR = degToRad(eps);
  const ra = Math.atan2(
    Math.sin(lamR) * Math.cos(epsR) - Math.tan(betR) * Math.sin(epsR),
    Math.cos(lamR)
  );
  const dec = Math.asin(
    Math.sin(betR) * Math.cos(epsR) + Math.cos(betR) * Math.sin(epsR) * Math.sin(lamR)
  );
  const gmstDeg = (280.46061837 + 360.98564736629 * d) % 360;
  const haRad = degToRad(gmstDeg + lon) - ra;
  const latR = degToRad(lat);
  const sinAlt = Math.sin(latR) * Math.sin(dec) + Math.cos(latR) * Math.cos(dec) * Math.cos(haRad);
  return radToDeg(Math.asin(Math.max(-1, Math.min(1, sinAlt))));
}

export function calcMoonriseMoonsetLocal(lat: number, lon: number, dateYmd: string, tz = 'UTC'): {
  ok: true;
  moonrise: string;
  moonset: string;
  note: string;
} | {ok: false; error: string} {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    return {ok: false, error: 'Invalid coordinates.'};
  }
  const dm = dateYmd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dm) return {ok: false, error: 'Invalid date.'};
  const zone = isValidTimeZone(tz) ? tz : 'UTC';
  const noonUtc = Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), 12, 0, 0);
  const offMs = getZoneOffsetMinutes(noonUtc, zone) * 60000;
  const localMidnightUtc = Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), 0, 0, 0) - offMs;

  // Horizon crossing threshold (-0.583° accounts for lunar semi-diameter & atmospheric refraction)
  const targetAlt = -0.583;
  let moonrise: string | null = null;
  let moonset: string | null = null;

  let prevMs = localMidnightUtc;
  let prevAlt = lunarAltitudeDeg(prevMs, lat, lon) - targetAlt;

  for (let m = 5; m <= 1440; m += 5) {
    const curMs = localMidnightUtc + m * 60000;
    const curAlt = lunarAltitudeDeg(curMs, lat, lon) - targetAlt;
    if (prevAlt < 0 && curAlt >= 0 && !moonrise) {
      let lo = prevMs, hi = curMs;
      for (let k = 0; k < 8; k++) {
        const mid = (lo + hi) / 2;
        if (lunarAltitudeDeg(mid, lat, lon) - targetAlt < 0) lo = mid; else hi = mid;
      }
      moonrise = `${getZoneParts(new Date((lo + hi) / 2), zone).hhmm} (${zone})`;
    } else if (prevAlt >= 0 && curAlt < 0 && !moonset) {
      let lo = prevMs, hi = curMs;
      for (let k = 0; k < 8; k++) {
        const mid = (lo + hi) / 2;
        if (lunarAltitudeDeg(mid, lat, lon) - targetAlt >= 0) lo = mid; else hi = mid;
      }
      moonset = `${getZoneParts(new Date((lo + hi) / 2), zone).hhmm} (${zone})`;
    }
    prevMs = curMs;
    prevAlt = curAlt;
  }

  return {
    ok: true,
    moonrise: moonrise ?? 'No moonrise on this calendar date',
    moonset: moonset ?? 'No moonset on this calendar date',
    note: 'Calculated using Meeus lunar ecliptic coordinates with -0.58° horizon correction. Because the lunar day averages ~24h 50m, some dates naturally skip moonrise or moonset.',
  };
}

// ============================================================================
// #1069 / #1070 VERIFIED ASTRONOMICAL EVENTS & MESSIER/STAR TARGETS
// ============================================================================
export interface AstronomyEventEntry {
  date: string;
  title: string;
  category: 'Solar Eclipse' | 'Lunar Eclipse' | 'Meteor Shower' | 'Solstice / Equinox';
  visibility: string;
  source: string;
}

export const ASTRONOMY_EVENTS_2025_2027: AstronomyEventEntry[] = [
  {date: '2025-03-14', title: 'Total Lunar Eclipse', category: 'Lunar Eclipse', visibility: 'Americas, Western Europe, Western Africa', source: 'NASA Eclipse Predictions'},
  {date: '2025-03-29', title: 'Partial Solar Eclipse', category: 'Solar Eclipse', visibility: 'Europe, Northern Asia, NW Africa, NE North America', source: 'NASA Eclipse Predictions'},
  {date: '2025-08-12', title: 'Perseids Meteor Shower Peak', category: 'Meteor Shower', visibility: 'Best in Northern Hemisphere dark skies (pre-dawn)', source: 'IMO Meteor Shower Calendar'},
  {date: '2025-09-07', title: 'Total Lunar Eclipse', category: 'Lunar Eclipse', visibility: 'Europe, Africa, Asia, Australia', source: 'NASA Eclipse Predictions'},
  {date: '2025-09-21', title: 'Partial Solar Eclipse', category: 'Solar Eclipse', visibility: 'South Pacific, New Zealand, Antarctica', source: 'NASA Eclipse Predictions'},
  {date: '2025-12-14', title: 'Geminids Meteor Shower Peak', category: 'Meteor Shower', visibility: 'Global (strongest Northern Hemisphere)', source: 'IMO Meteor Shower Calendar'},
  {date: '2026-02-17', title: 'Annular Solar Eclipse', category: 'Solar Eclipse', visibility: 'Antarctica; partial in Southern Africa & South America', source: 'NASA Eclipse Predictions'},
  {date: '2026-03-03', title: 'Total Lunar Eclipse', category: 'Lunar Eclipse', visibility: 'Americas, East Asia, Oceania', source: 'NASA Eclipse Predictions'},
  {date: '2026-06-21', title: 'June Solstice', category: 'Solstice / Equinox', visibility: 'Global astronomical epoch', source: 'USNO / Astronomical Almanac'},
  {date: '2026-08-12', title: 'Total Solar Eclipse', category: 'Solar Eclipse', visibility: 'Greenland, Iceland, Spain; partial across Europe/North America', source: 'NASA Eclipse Predictions'},
  {date: '2026-08-13', title: 'Perseids Meteor Shower Peak', category: 'Meteor Shower', visibility: 'Northern Hemisphere favourable dark moon window', source: 'IMO Meteor Shower Calendar'},
  {date: '2026-08-28', title: 'Partial Lunar Eclipse', category: 'Lunar Eclipse', visibility: 'Americas, Europe, Africa', source: 'NASA Eclipse Predictions'},
  {date: '2026-12-14', title: 'Geminids Meteor Shower Peak', category: 'Meteor Shower', visibility: 'Global night skies', source: 'IMO Meteor Shower Calendar'},
  {date: '2027-02-06', title: 'Annular Solar Eclipse', category: 'Solar Eclipse', visibility: 'South America, West/Southern Africa', source: 'NASA Eclipse Predictions'},
  {date: '2027-08-02', title: 'Total Solar Eclipse', category: 'Solar Eclipse', visibility: 'North Africa, Southern Spain, Arabian Peninsula', source: 'NASA Eclipse Predictions'},
];

export const OBSERVATION_TARGETS = [
  {code: 'M42', name: 'Orion Nebula', type: 'Diffuse Nebula', constellation: 'Orion', mag: '4.0', season: 'Winter'},
  {code: 'M31', name: 'Andromeda Galaxy', type: 'Spiral Galaxy', constellation: 'Andromeda', mag: '3.4', season: 'Autumn / Winter'},
  {code: 'M45', name: 'Pleiades (Seven Sisters)', type: 'Open Cluster', constellation: 'Taurus', mag: '1.6', season: 'Autumn / Winter'},
  {code: 'M13', name: 'Hercules Globular Cluster', type: 'Globular Cluster', constellation: 'Hercules', mag: '5.8', season: 'Spring / Summer'},
  {code: 'M57', name: 'Ring Nebula', type: 'Planetary Nebula', constellation: 'Lyra', mag: '8.8', season: 'Summer / Autumn'},
  {code: 'Sirius', name: 'Sirius (Alpha Canis Majoris)', type: 'Brightest Star', constellation: 'Canis Major', mag: '-1.46', season: 'Winter'},
  {code: 'Saturn', name: 'Saturn (Rings & Titan)', type: 'Planet', constellation: 'Ecliptic', mag: '~0.6', season: 'Opposition varies'},
  {code: 'Jupiter', name: 'Jupiter (Galilean Moons)', type: 'Planet', constellation: 'Ecliptic', mag: '~-2.5', season: 'Opposition varies'},
] as const;

export const OFFICIAL_WEATHER_AUTHORITIES = [
  {region: 'United States', agency: 'National Weather Service (NOAA)', url: 'https://www.weather.gov/'},
  {region: 'Europe', agency: 'Meteoalarm (EUMETNET)', url: 'https://www.meteoalarm.org/'},
  {region: 'United Kingdom', agency: 'UK Met Office Warnings', url: 'https://www.metoffice.gov.uk/weather/warnings-and-advice/uk-warnings'},
  {region: 'India', agency: 'India Meteorological Department (IMD)', url: 'https://mausam.imd.gov.in/'},
  {region: 'Japan', agency: 'Japan Meteorological Agency (JMA)', url: 'https://www.jma.go.jp/jma/indexe.html'},
  {region: 'Australia', agency: 'Bureau of Meteorology (BoM)', url: 'http://www.bom.gov.au/australia/warnings/'},
  {region: 'Global Directory', agency: 'WMO Severe Weather Information Centre', url: 'https://severeweather.wmo.int/'},
] as const;
