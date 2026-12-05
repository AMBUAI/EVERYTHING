import * as ngeohashMod from 'ngeohash';
import * as olcMod from 'open-location-code';
import * as utm from 'utm';
import {buildCsv, makeB12Id} from '../suite17-health/batch12PetEngines';
import {parseGpxXml, type GpxTrack} from './batch12OutdoorEngines';

export const EARTH_RADIUS_KM = 6371.0088;
export const EARTH_RADIUS_M = 6371008.8;

const ngeohash = (ngeohashMod as unknown as {default?: typeof ngeohashMod}).default ?? ngeohashMod;
const OpenLocationCodeCtor =
  (olcMod as unknown as {OpenLocationCode?: typeof olcMod.OpenLocationCode; default?: {OpenLocationCode: typeof olcMod.OpenLocationCode}})
    .OpenLocationCode ??
  (olcMod as unknown as {default: {OpenLocationCode: typeof olcMod.OpenLocationCode}}).default.OpenLocationCode;

export function makeGisId(prefix: string): string {
  return makeB12Id(prefix);
}

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

export function isValidLatLon(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

// #1226 Spherical Haversine distance & midpoint
export function computeCoordinateDistance(lat1: number, lon1: number, lat2: number, lon2: number): {
  ok: true;
  km: number;
  meters: number;
  miles: number;
  nauticalMiles: number;
  midpoint: {lat: number; lon: number};
} | {ok: false; error: string} {
  if (!isValidLatLon(lat1, lon1) || !isValidLatLon(lat2, lon2)) {
    return {ok: false, error: 'Coordinates must satisfy Latitude in [-90, 90] and Longitude in [-180, 180].'};
  }
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dPhi = toRad(lat2 - lat1);
  const dLam = toRad(lon2 - lon1);
  const a = Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  const km = EARTH_RADIUS_KM * c;

  const bx = Math.cos(phi2) * Math.cos(dLam);
  const by = Math.cos(phi2) * Math.sin(dLam);
  const midPhi = Math.atan2(Math.sin(phi1) + Math.sin(phi2), Math.sqrt((Math.cos(phi1) + bx) ** 2 + by ** 2));
  const midLam = toRad(lon1) + Math.atan2(by, Math.cos(phi1) + bx);
  const midLon = ((toDeg(midLam) + 540) % 360) - 180;

  return {
    ok: true,
    km,
    meters: km * 1000,
    miles: km * 0.621371192,
    nauticalMiles: km / 1.852,
    midpoint: {lat: Number(toDeg(midPhi).toFixed(6)), lon: Number(midLon.toFixed(6))},
  };
}

const COMPASS_16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'] as const;

export function degreesToCompass16(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  return COMPASS_16[Math.round(norm / 22.5) % 16];
}

// #1227 Forward & final azimuth bearing
export function computeCoordinateBearing(lat1: number, lon1: number, lat2: number, lon2: number): {
  ok: true;
  initialBearingDeg: number;
  finalBearingDeg: number;
  backAzimuthDeg: number;
  cardinal: string;
} | {ok: false; error: string} {
  if (!isValidLatLon(lat1, lon1) || !isValidLatLon(lat2, lon2)) {
    return {ok: false, error: 'Invalid WGS84 coordinates.'};
  }
  if (lat1 === lat2 && lon1 === lon2) {
    return {ok: false, error: 'Start and destination coordinates are identical; bearing is undefined.'};
  }
  const bearingRaw = (aLat: number, aLon: number, bLat: number, bLon: number) => {
    const phi1 = toRad(aLat);
    const phi2 = toRad(bLat);
    const dLam = toRad(bLon - aLon);
    const y = Math.sin(dLam) * Math.cos(phi2);
    const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLam);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  };
  const initial = bearingRaw(lat1, lon1, lat2, lon2);
  const rev = bearingRaw(lat2, lon2, lat1, lon1);
  const finalB = (rev + 180) % 360;
  const back = (initial + 180) % 360;
  return {
    ok: true,
    initialBearingDeg: Number(initial.toFixed(2)),
    finalBearingDeg: Number(finalB.toFixed(2)),
    backAzimuthDeg: Number(back.toFixed(2)),
    cardinal: degreesToCompass16(initial),
  };
}

// #1228 Destination coordinate from start, bearing, distance
export function computeDestinationCoordinate(
  latDeg: number,
  lonDeg: number,
  bearingDeg: number,
  distanceKm: number
): {ok: true; lat: number; lon: number} | {ok: false; error: string} {
  if (!isValidLatLon(latDeg, lonDeg)) return {ok: false, error: 'Invalid start coordinate.'};
  if (!Number.isFinite(bearingDeg)) return {ok: false, error: 'Bearing must be a finite number.'};
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return {ok: false, error: 'Distance must be non-negative.'};

  const phi1 = toRad(latDeg);
  const lam1 = toRad(lonDeg);
  const theta = toRad(bearingDeg);
  const delta = distanceKm / EARTH_RADIUS_KM;

  const sinPhi2 = Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta);
  const phi2 = Math.asin(Math.max(-1, Math.min(1, sinPhi2)));
  const y = Math.sin(theta) * Math.sin(delta) * Math.cos(phi1);
  const x = Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2);
  const lam2 = lam1 + Math.atan2(y, x);
  const lon2 = ((toDeg(lam2) + 540) % 360) - 180;
  return {ok: true, lat: Number(toDeg(phi2).toFixed(6)), lon: Number(lon2.toFixed(6))};
}

// #1229 Coordinate format conversions DD / DMS / DDM
export function formatCoordinateFormats(lat: number, lon: number): {
  ok: true;
  dd: string;
  dms: string;
  ddm: string;
} | {ok: false; error: string} {
  if (!isValidLatLon(lat, lon)) return {ok: false, error: 'Latitude must be [-90,90] and Longitude [-180,180].'};
  const fmtOne = (val: number, posH: string, negH: string) => {
    const hemi = val >= 0 ? posH : negH;
    const abs = Math.abs(val);
    const deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    const minInt = Math.floor(minFloat);
    const sec = (minFloat - minInt) * 60;
    return {
      dms: `${deg}° ${String(minInt).padStart(2, '0')}' ${sec.toFixed(2).padStart(5, '0')}" ${hemi}`,
      ddm: `${deg}° ${minFloat.toFixed(4).padStart(7, '0')}' ${hemi}`,
    };
  };
  const la = fmtOne(lat, 'N', 'S');
  const lo = fmtOne(lon, 'E', 'W');
  return {
    ok: true,
    dd: `${lat.toFixed(6)}, ${lon.toFixed(6)}`,
    dms: `${la.dms}, ${lo.dms}`,
    ddm: `${la.ddm}, ${lo.ddm}`,
  };
}

export function parseFlexibleCoordinateAxis(raw: string, axis: 'lat' | 'lon'): number | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return null;
  const hasS = cleaned.includes('S');
  const hasW = cleaned.includes('W');
  const hasMinus = cleaned.startsWith('-');
  const nums = cleaned.match(/\d+(?:\.\d+)?/g)?.map(Number);
  if (!nums || nums.length === 0 || nums.some((n) => !Number.isFinite(n))) return null;

  let val = 0;
  if (nums.length === 1) {
    val = nums[0];
  } else if (nums.length === 2) {
    if (nums[1] >= 60) return null;
    val = nums[0] + nums[1] / 60;
  } else {
    if (nums[1] >= 60 || nums[2] >= 60) return null;
    val = nums[0] + nums[1] / 60 + nums[2] / 3600;
  }
  if (hasS || hasW || hasMinus) val = -Math.abs(val);
  const maxAbs = axis === 'lat' ? 90 : 180;
  if (Math.abs(val) > maxAbs) return null;
  return Number(val.toFixed(7));
}

// #1230 UTM Converter using validated `utm` package
export function latLonToUtm(lat: number, lon: number): {
  ok: true;
  easting: number;
  northing: number;
  zoneNum: number;
  zoneLetter: string;
  hemisphere: 'N' | 'S';
  formatted: string;
} | {ok: false; error: string} {
  if (!isValidLatLon(lat, lon)) return {ok: false, error: 'Invalid WGS84 coordinates.'};
  if (lat < -80 || lat > 84) {
    return {ok: false, error: 'UTM is defined between 80°S and 84°N (UPS applies at polar latitudes).'};
  }
  const r = utm.fromLatLon(lat, lon);
  const hemi = lat >= 0 ? 'N' : 'S';
  return {
    ok: true,
    easting: Number(r.easting.toFixed(2)),
    northing: Number(r.northing.toFixed(2)),
    zoneNum: r.zoneNum,
    zoneLetter: r.zoneLetter,
    hemisphere: hemi,
    formatted: `${r.zoneNum}${r.zoneLetter} ${Math.round(r.easting)}E ${Math.round(r.northing)}N`,
  };
}

export function utmToLatLon(
  easting: number,
  northing: number,
  zoneNum: number,
  hemisphere: 'N' | 'S'
): {ok: true; lat: number; lon: number} | {ok: false; error: string} {
  if (!Number.isInteger(zoneNum) || zoneNum < 1 || zoneNum > 60) {
    return {ok: false, error: 'UTM Zone must be an integer between 1 and 60.'};
  }
  if (!Number.isFinite(easting) || easting < 100000 || easting > 900000) {
    return {ok: false, error: 'UTM Easting is typically between 100,000 m and 900,000 m.'};
  }
  if (!Number.isFinite(northing) || northing < 0 || northing > 10000000) {
    return {ok: false, error: 'UTM Northing must be between 0 m and 10,000,000 m.'};
  }
  const res = utm.toLatLon(easting, northing, zoneNum, undefined, hemisphere === 'N', false);
  return {ok: true, lat: Number(res.latitude.toFixed(6)), lon: Number(res.longitude.toFixed(6))};
}

// #1232 Geodesic Spherical Polygon Area + Self-Intersection Check
export function segmentsIntersect(
  a: {lat: number; lon: number},
  b: {lat: number; lon: number},
  c: {lat: number; lon: number},
  d: {lat: number; lon: number}
): boolean {
  const ccw = (p1: {lat: number; lon: number}, p2: {lat: number; lon: number}, p3: {lat: number; lon: number}) =>
    (p3.lat - p1.lat) * (p2.lon - p1.lon) > (p2.lat - p1.lat) * (p3.lon - p1.lon);
  return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
}

export function polygonHasSelfIntersection(pts: Array<{lat: number; lon: number}>): boolean {
  const n = pts.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = pts[j];
      const d = pts[(j + 1) % n];
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

export function computeSphericalPolygonArea(pts: Array<{lat: number; lon: number}>): {
  ok: true;
  areaM2: number;
  areaKm2: number;
  hectares: number;
  acres: number;
  selfIntersecting: boolean;
} | {ok: false; error: string} {
  if (pts.length < 3) return {ok: false, error: 'A polygon requires at least 3 vertices.'};
  if (pts.some((p) => !isValidLatLon(p.lat, p.lon))) {
    return {ok: false, error: 'All polygon vertices must have valid lat [-90,90] and lon [-180,180].'};
  }
  // Chamberlain & Duquette spherical ring area approximation
  let total = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    total += toRad(p2.lon - p1.lon) * (2 + Math.sin(toRad(p1.lat)) + Math.sin(toRad(p2.lat)));
  }
  const areaM2 = Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
  return {
    ok: true,
    areaM2,
    areaKm2: areaM2 / 1e6,
    hectares: areaM2 / 10000,
    acres: areaM2 / 4046.8564224,
    selfIntersecting: polygonHasSelfIntersection(pts),
  };
}

// #1233 Perimeter / Polyline Calculator
export function computeCoordinatePathSegments(
  pts: Array<{lat: number; lon: number}>,
  closed: boolean
): {
  ok: true;
  segmentsKm: Array<{fromIdx: number; toIdx: number; km: number; bearingDeg: number}>;
  totalKm: number;
  totalMeters: number;
  totalMiles: number;
  totalFeet: number;
} | {ok: false; error: string} {
  if (pts.length < (closed ? 3 : 2)) {
    return {ok: false, error: closed ? 'Closed perimeter needs at least 3 vertices.' : 'Polyline needs at least 2 vertices.'};
  }
  if (pts.some((p) => !isValidLatLon(p.lat, p.lon))) return {ok: false, error: 'Invalid coordinate vertex.'};
  const segmentsKm: Array<{fromIdx: number; toIdx: number; km: number; bearingDeg: number}> = [];
  const count = closed ? pts.length : pts.length - 1;
  let totalKm = 0;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % pts.length;
    const d = computeCoordinateDistance(pts[i].lat, pts[i].lon, pts[j].lat, pts[j].lon);
    const b = computeCoordinateBearing(pts[i].lat, pts[i].lon, pts[j].lat, pts[j].lon);
    const km = d.ok ? d.km : 0;
    totalKm += km;
    segmentsKm.push({fromIdx: i + 1, toIdx: j + 1, km, bearingDeg: b.ok ? b.initialBearingDeg : 0});
  }
  return {
    ok: true,
    segmentsKm,
    totalKm,
    totalMeters: totalKm * 1000,
    totalMiles: totalKm * 0.621371192,
    totalFeet: totalKm * 3280.839895,
  };
}

// #1242 Point in Polygon (ray-casting + boundary check + holes)
function pointOnSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): boolean {
  const cross = (px - x1) * (y2 - y1) - (py - y1) * (x2 - x1);
  if (Math.abs(cross) > 1e-9) return false;
  const minX = Math.min(x1, x2) - 1e-9;
  const maxX = Math.max(x1, x2) + 1e-9;
  const minY = Math.min(y1, y2) - 1e-9;
  const maxY = Math.max(y1, y2) + 1e-9;
  return px >= minX && px <= maxX && py >= minY && py <= maxY;
}

export function pointInRing(
  lat: number,
  lon: number,
  ring: Array<{lat: number; lon: number}>
): 'inside' | 'boundary' | 'outside' {
  if (ring.length < 3) return 'outside';
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].lon;
    const yi = ring[i].lat;
    const xj = ring[j].lon;
    const yj = ring[j].lat;
    if (pointOnSegment(lon, lat, xi, yi, xj, yj)) return 'boundary';
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside ? 'inside' : 'outside';
}

// #1243 3D Spherical Cartesian Centroid
export function computeSphericalCentroid(pts: Array<{lat: number; lon: number}>): {
  ok: true;
  lat: number;
  lon: number;
  meanRadiusKm: number;
  maxRadiusKm: number;
  crossesAntimeridianLikely: boolean;
} | {ok: false; error: string} {
  if (pts.length === 0) return {ok: false, error: 'Provide at least one coordinate point.'};
  if (pts.some((p) => !isValidLatLon(p.lat, p.lon))) return {ok: false, error: 'Invalid lat/lon coordinate in set.'};

  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of pts) {
    const latR = toRad(p.lat);
    const lonR = toRad(p.lon);
    x += Math.cos(latR) * Math.cos(lonR);
    y += Math.cos(latR) * Math.sin(lonR);
    z += Math.sin(latR);
  }
  x /= pts.length;
  y /= pts.length;
  z /= pts.length;

  const hyp = Math.sqrt(x * x + y * y);
  const norm = Math.sqrt(hyp * hyp + z * z);
  if (norm < 1e-6) {
    return {ok: false, error: 'Points are antipodal or symmetrically balanced across the globe; geographic centroid is indeterminate.'};
  }
  const cenLat = toDeg(Math.atan2(z, hyp));
  const cenLon = toDeg(Math.atan2(y, x));

  let sumKm = 0;
  let maxKm = 0;
  for (const p of pts) {
    const d = computeCoordinateDistance(cenLat, cenLon, p.lat, p.lon);
    if (d.ok) {
      sumKm += d.km;
      maxKm = Math.max(maxKm, d.km);
    }
  }
  const lons = pts.map((p) => p.lon);
  const rawSpan = Math.max(...lons) - Math.min(...lons);

  return {
    ok: true,
    lat: Number(cenLat.toFixed(6)),
    lon: Number(cenLon.toFixed(6)),
    meanRadiusKm: Number((sumKm / pts.length).toFixed(3)),
    maxRadiusKm: Number(maxKm.toFixed(3)),
    crossesAntimeridianLikely: rawSpan > 180,
  };
}

// #1244 Geohash Wrapper
export function encodeGeohash(lat: number, lon: number, precision = 7): {
  ok: true;
  hash: string;
  bbox: [number, number, number, number];
  neighbors: string[];
} | {ok: false; error: string} {
  if (!isValidLatLon(lat, lon)) return {ok: false, error: 'Invalid WGS84 lat/lon coordinates.'};
  const p = Math.max(1, Math.min(12, Math.round(precision)));
  const hash = ngeohash.encode(lat, lon, p);
  const bbox = ngeohash.decode_bbox(hash); // [minlat, minlon, maxlat, maxlon]
  const neighbors = ngeohash.neighbors(hash);
  return {ok: true, hash, bbox, neighbors};
}

export function decodeGeohash(hash: string): {
  ok: true;
  lat: number;
  lon: number;
  bbox: [number, number, number, number];
  neighbors: string[];
} | {ok: false; error: string} {
  const cleaned = hash.trim().toLowerCase();
  if (!/^[0-9bcdefghjkmnpqrstuvwxyz]{1,12}$/.test(cleaned)) {
    return {ok: false, error: 'Invalid Geohash characters (allowed base-32: 0–9, b–z excluding a, i, l, o).'};
  }
  const d = ngeohash.decode(cleaned);
  const bbox = ngeohash.decode_bbox(cleaned);
  const neighbors = ngeohash.neighbors(cleaned);
  return {
    ok: true,
    lat: Number(d.latitude.toFixed(6)),
    lon: Number(d.longitude.toFixed(6)),
    bbox,
    neighbors,
  };
}

// #1245 Open Location Code / Plus Code Wrapper
export function encodePlusCode(lat: number, lon: number, codeLength = 10): {
  ok: true;
  code: string;
  bounds: {latLo: number; lonLo: number; latHi: number; lonHi: number};
} | {ok: false; error: string} {
  if (!isValidLatLon(lat, lon)) return {ok: false, error: 'Invalid WGS84 coordinates.'};
  const olc = new OpenLocationCodeCtor();
  const len = Math.max(2, Math.min(15, codeLength));
  const code = olc.encode(lat, lon, len);
  const area = olc.decode(code);
  return {
    ok: true,
    code,
    bounds: {latLo: area.latitudeLo, lonLo: area.longitudeLo, latHi: area.latitudeHi, lonHi: area.longitudeHi},
  };
}

export function decodePlusCode(code: string, refLat?: number, refLon?: number): {
  ok: true;
  fullCode: string;
  lat: number;
  lon: number;
  bounds: {latLo: number; lonLo: number; latHi: number; lonHi: number};
} | {ok: false; error: string} {
  const olc = new OpenLocationCodeCtor();
  const trimmed = code.trim().toUpperCase();
  if (!olc.isValid(trimmed)) return {ok: false, error: 'Invalid Plus Code / Open Location Code.'};
  let fullCode = trimmed;
  if (olc.isShort(trimmed)) {
    if (refLat === undefined || refLon === undefined || !isValidLatLon(refLat, refLon)) {
      return {ok: false, error: 'Short Plus Code requires valid reference Latitude and Longitude.'};
    }
    fullCode = olc.recoverNearest(trimmed, refLat, refLon);
  }
  const area = olc.decode(fullCode);
  return {
    ok: true,
    fullCode,
    lat: Number(area.latitudeCenter.toFixed(6)),
    lon: Number(area.longitudeCenter.toFixed(6)),
    bounds: {latLo: area.latitudeLo, lonLo: area.longitudeLo, latHi: area.latitudeHi, lonHi: area.longitudeHi},
  };
}

// GeoJSON Extraction, Bounding Box, CSV Conversions, and Validation (#1237..#1241, #1248)
export interface NormalizedGeoFeature {
  index: number;
  type: 'Point' | 'LineString' | 'Polygon' | 'Other';
  coordinatesList: Array<Array<{lat: number; lon: number}>>;
  properties: Record<string, unknown>;
}

export function extractGeoJsonFeatures(rawJsonText: string): {
  ok: true;
  features: NormalizedGeoFeature[];
  allPoints: Array<{lat: number; lon: number}>;
  bbox: {minLon: number; minLat: number; maxLon: number; maxLat: number} | null;
} | {ok: false; error: string} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch (e) {
    return {ok: false, error: e instanceof Error ? e.message : 'Invalid JSON syntax.'};
  }
  if (!parsed || typeof parsed !== 'object') return {ok: false, error: 'GeoJSON root must be a JSON object.'};

  const obj = parsed as {type?: string; features?: unknown[]; geometry?: unknown; coordinates?: unknown; properties?: Record<string, unknown>};
  const rawFeatures: Array<{geometry?: unknown; properties?: Record<string, unknown>}> =
    obj.type === 'FeatureCollection' && Array.isArray(obj.features)
      ? (obj.features as Array<{geometry?: unknown; properties?: Record<string, unknown>}>)
      : obj.type === 'Feature'
        ? [{geometry: obj.geometry, properties: obj.properties}]
        : [{geometry: obj, properties: {}}];

  const features: NormalizedGeoFeature[] = [];
  const allPoints: Array<{lat: number; lon: number}> = [];

  const pushPt = (arr: unknown, target: Array<{lat: number; lon: number}>) => {
    if (Array.isArray(arr) && arr.length >= 2 && Number.isFinite(Number(arr[0])) && Number.isFinite(Number(arr[1]))) {
      const pt = {lon: Number(arr[0]), lat: Number(arr[1])};
      target.push(pt);
      allPoints.push(pt);
    }
  };

  rawFeatures.forEach((f, idx) => {
    const geom = f.geometry as {type?: string; coordinates?: unknown} | undefined;
    const gType = geom?.type;
    const coords = geom?.coordinates;
    const list: Array<Array<{lat: number; lon: number}>> = [];
    let normType: NormalizedGeoFeature['type'] = 'Other';

    if (gType === 'Point') {
      normType = 'Point';
      const ring: Array<{lat: number; lon: number}> = [];
      pushPt(coords, ring);
      if (ring.length) list.push(ring);
    } else if (gType === 'LineString' && Array.isArray(coords)) {
      normType = 'LineString';
      const line: Array<{lat: number; lon: number}> = [];
      coords.forEach((c) => pushPt(c, line));
      if (line.length) list.push(line);
    } else if (gType === 'Polygon' && Array.isArray(coords)) {
      normType = 'Polygon';
      coords.forEach((r) => {
        if (Array.isArray(r)) {
          const ring: Array<{lat: number; lon: number}> = [];
          r.forEach((c) => pushPt(c, ring));
          if (ring.length) list.push(ring);
        }
      });
    } else if (gType === 'MultiPolygon' && Array.isArray(coords)) {
      normType = 'Polygon';
      coords.forEach((poly) => {
        if (Array.isArray(poly)) {
          poly.forEach((r) => {
            if (Array.isArray(r)) {
              const ring: Array<{lat: number; lon: number}> = [];
              r.forEach((c) => pushPt(c, ring));
              if (ring.length) list.push(ring);
            }
          });
        }
      });
    }
    features.push({index: idx, type: normType, coordinatesList: list, properties: f.properties || {}});
  });

  if (allPoints.length === 0) {
    return {ok: true, features, allPoints: [], bbox: null};
  }
  const lons = allPoints.map((p) => p.lon);
  const lats = allPoints.map((p) => p.lat);
  return {
    ok: true,
    features,
    allPoints,
    bbox: {minLon: Math.min(...lons), minLat: Math.min(...lats), maxLon: Math.max(...lons), maxLat: Math.max(...lats)},
  };
}

export function geoJsonToCsvString(rawJsonText: string): {ok: true; csv: string; rowCount: number} | {ok: false; error: string} {
  const parsed = extractGeoJsonFeatures(rawJsonText);
  if (!parsed.ok) return parsed;
  const propKeys = Array.from(new Set(parsed.features.flatMap((f) => Object.keys(f.properties))));
  const headers = ['feature_index', 'geometry_type', 'latitude', 'longitude', 'wkt', ...propKeys];
  const rows: string[][] = [];
  for (const f of parsed.features) {
    const firstRing = f.coordinatesList[0] || [];
    const rep = firstRing.length ? firstRing[0] : {lat: NaN, lon: NaN};
    const wkt =
      f.type === 'Point' && firstRing[0]
        ? `POINT (${firstRing[0].lon} ${firstRing[0].lat})`
        : f.type === 'LineString'
          ? `LINESTRING (${firstRing.map((p) => `${p.lon} ${p.lat}`).join(', ')})`
          : f.type === 'Polygon'
            ? `POLYGON ((${firstRing.map((p) => `${p.lon} ${p.lat}`).join(', ')}))`
            : '';
    rows.push([
      String(f.index),
      f.type,
      Number.isFinite(rep.lat) ? String(rep.lat) : '',
      Number.isFinite(rep.lon) ? String(rep.lon) : '',
      wkt,
      ...propKeys.map((k) => {
        const v = f.properties[k];
        return v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      }),
    ]);
  }
  return {ok: true, csv: buildCsv(headers, rows), rowCount: rows.length};
}

export function csvRowsToGeoJson(
  rows: string[][],
  headers: string[],
  latColIdx: number,
  lonColIdx: number
): {
  geoJsonText: string;
  validCount: number;
  skippedRows: Array<{rowNumber: number; reason: string}>;
} {
  const features: unknown[] = [];
  const skippedRows: Array<{rowNumber: number; reason: string}> = [];

  rows.forEach((row, idx) => {
    const lat = Number(row[latColIdx]);
    const lon = Number(row[lonColIdx]);
    if (!isValidLatLon(lat, lon)) {
      skippedRows.push({rowNumber: idx + 1, reason: `Invalid lat/lon (${row[latColIdx] ?? ''}, ${row[lonColIdx] ?? ''})`});
      return;
    }
    const props: Record<string, string> = {};
    headers.forEach((h, col) => {
      if (col !== latColIdx && col !== lonColIdx) props[h || `col_${col}`] = row[col] ?? '';
    });
    features.push({
      type: 'Feature',
      geometry: {type: 'Point', coordinates: [lon, lat]},
      properties: props,
    });
  });

  return {
    geoJsonText: JSON.stringify({type: 'FeatureCollection', features}, null, 2),
    validCount: features.length,
    skippedRows,
  };
}

export function validateGeospatialText(raw: string): {
  format: 'GeoJSON' | 'GPX' | 'Unknown';
  valid: boolean;
  errors: string[];
  warnings: string[];
  featureCount: number;
} {
  const trimmed = raw.trim();
  if (!trimmed) return {format: 'Unknown', valid: false, errors: ['Input text is empty.'], warnings: [], featureCount: 0};

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const ext = extractGeoJsonFeatures(trimmed);
    if (!ext.ok) return {format: 'GeoJSON', valid: false, errors: [ext.error], warnings: [], featureCount: 0};
    const errors: string[] = [];
    const warnings: string[] = [];
    for (const f of ext.features) {
      for (const p of f.coordinatesList.flat()) {
        if (!isValidLatLon(p.lat, p.lon)) {
          errors.push(`Feature #${f.index}: Coordinate out of WGS84 range [lon=${p.lon}, lat=${p.lat}] (check lon/lat order!).`);
        }
      }
      if (f.type === 'Polygon') {
        f.coordinatesList.forEach((ring, rIdx) => {
          if (ring.length < 4) errors.push(`Feature #${f.index} ring ${rIdx}: Polygon ring needs ≥ 4 positions (first & last closed).`);
          else {
            const first = ring[0];
            const last = ring[ring.length - 1];
            if (first.lat !== last.lat || first.lon !== last.lon) {
              errors.push(`Feature #${f.index} ring ${rIdx}: Polygon linear ring is not closed (first position !== last).`);
            }
          }
        });
      }
      for (const ring of f.coordinatesList) {
        let dupes = 0;
        for (let i = 1; i < ring.length; i++) {
          if (ring[i].lat === ring[i - 1].lat && ring[i].lon === ring[i - 1].lon) dupes++;
        }
        if (dupes > 0) warnings.push(`Feature #${f.index}: Contains ${dupes} consecutive duplicate coordinate(s).`);
      }
    }
    return {format: 'GeoJSON', valid: errors.length === 0, errors, warnings, featureCount: ext.features.length};
  }

  if (/<gpx[\s>]/i.test(trimmed)) {
    const gpx = parseGpxXml(trimmed);
    if (!gpx.ok) return {format: 'GPX', valid: false, errors: [gpx.error], warnings: [], featureCount: 0};
    const warnings: string[] = [];
    let ptCount = 0;
    let missingEle = 0;
    let missingTime = 0;
    let nonMonoTime = 0;
    let prevTimeMs = -Infinity;
    for (const seg of gpx.track.segments) {
      for (const pt of seg.points) {
        ptCount++;
        if (pt.ele === undefined) missingEle++;
        if (!pt.time) missingTime++;
        else {
          const ms = Date.parse(pt.time);
          if (!Number.isFinite(ms)) warnings.push(`Unparseable timestamp "${pt.time}"`);
          else {
            if (ms < prevTimeMs) nonMonoTime++;
            prevTimeMs = ms;
          }
        }
      }
    }
    if (missingEle > 0) warnings.push(`${missingEle}/${ptCount} trackpoints omit <ele> elevation.`);
    if (missingTime > 0) warnings.push(`${missingTime}/${ptCount} trackpoints omit <time> timestamp.`);
    if (nonMonoTime > 0) warnings.push(`${nonMonoTime} trackpoint(s) have decreasing timestamps.`);
    return {format: 'GPX', valid: true, errors: [], warnings, featureCount: ptCount};
  }

  return {format: 'Unknown', valid: false, errors: ['Recognised formats are GeoJSON (.geojson/.json) or GPX (.gpx XML).'], warnings: [], featureCount: 0};
}

export function latLonToOsmTileCoords(lat: number, lon: number, zoom: number): {x: number; y: number; fracX: number; fracY: number} {
  const n = Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const fx = ((lon + 180) / 360) * n;
  const latRad = toRad(clampedLat);
  const fy = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return {x: Math.floor(fx), y: Math.floor(fy), fracX: fx, fracY: fy};
}

export function gpxTrackToLineGeoJson(track: GpxTrack): string {
  return JSON.stringify(
    {
      type: 'FeatureCollection',
      features: track.segments.map((seg, i) => ({
        type: 'Feature',
        properties: {name: track.name, segment: i + 1, pointCount: seg.points.length},
        geometry: {
          type: 'LineString',
          coordinates: seg.points.map((p) => (p.ele !== undefined ? [p.lon, p.lat, p.ele] : [p.lon, p.lat])),
        },
      })),
    },
    null,
    2
  );
}
