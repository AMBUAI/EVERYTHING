import React, {useMemo, useRef, useState} from 'react';
import {Globe, Printer, Upload} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';
import {buildCsv} from '../suite17-health/batch12PetEngines';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {analyseGpxTrack, parseGpxXml} from './batch12OutdoorEngines';
import {
  computeCoordinateBearing,
  computeCoordinateDistance,
  computeCoordinatePathSegments,
  computeDestinationCoordinate,
  computeSphericalPolygonArea,
  EARTH_RADIUS_KM,
  extractGeoJsonFeatures,
  formatCoordinateFormats,
  gpxTrackToLineGeoJson,
  latLonToOsmTileCoords,
  latLonToUtm,
  parseFlexibleCoordinateAxis,
  utmToLatLon,
} from './batch13GisEngines';

export const SAMPLE_GEOJSON = JSON.stringify({
  type: 'FeatureCollection',
  features: [
    {type: 'Feature', properties: {name: 'Central Park South', kind: 'Park'}, geometry: {type: 'Point', coordinates: [-73.974, 40.768]}},
    {type: 'Feature', properties: {name: 'Midtown Transect'}, geometry: {type: 'LineString', coordinates: [[-73.985, 40.758], [-73.977, 40.764], [-73.968, 40.772]]}},
    {type: 'Feature', properties: {name: 'Study Zone A'}, geometry: {type: 'Polygon', coordinates: [[[-73.982, 40.766], [-73.972, 40.766], [-73.972, 40.774], [-73.982, 40.774], [-73.982, 40.766]]]}},
  ],
}, null, 2);

const SAMPLE_GPX_TRACK = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="GIS Track Demo">
  <trk><name>Harbor Loop</name><trkseg>
    <trkpt lat="37.8076" lon="-122.4193"><ele>12</ele><time>2026-09-12T08:00:00Z</time></trkpt>
    <trkpt lat="37.8091" lon="-122.4265"><ele>28</ele><time>2026-09-12T08:08:00Z</time></trkpt>
    <trkpt lat="37.8070" lon="-122.4330"><ele>44</ele><time>2026-09-12T08:16:00Z</time></trkpt>
    <trkpt lat="37.8045" lon="-122.4250"><ele>18</ele><time>2026-09-12T08:25:00Z</time></trkpt>
  </trkseg></trk>
</gpx>`;

export function parseCoordLines(raw: string): Array<{lat: number; lon: number; label: string}> {
  return raw
    .split('\n')
    .map((line, i) => {
      const parts = line.split(/[,\t;]+/).map((s) => s.trim()).filter(Boolean);
      if (parts.length < 2) return null;
      const lat = Number(parts[0]);
      const lon = Number(parts[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      return {lat, lon, label: parts[2] || `P${i + 1}`};
    })
    .filter((x): x is {lat: number; lon: number; label: string} => Boolean(x));
}

export const VectorMapCanvas: React.FC<{
  points?: Array<{lat: number; lon: number; label?: string; color?: string}>;
  lines?: Array<Array<{lat: number; lon: number}>>;
  polygons?: Array<Array<{lat: number; lon: number}>>;
  allowOsmTiles?: boolean;
  svgRef?: React.RefObject<SVGSVGElement | null>;
}> = ({points = [], lines = [], polygons = [], allowOsmTiles = true, svgRef}) => {
  const isOnline = useOnlineStatus();
  const [useOsm, setUseOsm] = useState(false);

  const allPts = useMemo(() => [...points, ...lines.flat(), ...polygons.flat()], [points, lines, polygons]);
  const bounds = useMemo(() => {
    if (allPts.length === 0) return {minLat: 40.7, maxLat: 40.8, minLon: -74.05, maxLon: -73.9};
    const lats = allPts.map((p) => p.lat);
    const lons = allPts.map((p) => p.lon);
    const padLat = Math.max(0.004, (Math.max(...lats) - Math.min(...lats)) * 0.18);
    const padLon = Math.max(0.004, (Math.max(...lons) - Math.min(...lons)) * 0.18);
    return {
      minLat: Math.max(-85, Math.min(...lats) - padLat),
      maxLat: Math.min(85, Math.max(...lats) + padLat),
      minLon: Math.max(-180, Math.min(...lons) - padLon),
      maxLon: Math.min(180, Math.max(...lons) + padLon),
    };
  }, [allPts]);

  const W = 640;
  const H = 360;
  const project = (lat: number, lon: number) => {
    const x = ((lon - bounds.minLon) / Math.max(1e-6, bounds.maxLon - bounds.minLon)) * (W - 40) + 20;
    const y = H - 20 - ((lat - bounds.minLat) / Math.max(1e-6, bounds.maxLat - bounds.minLat)) * (H - 40);
    return {x, y};
  };

  const centerTile = useMemo(() => {
    const cLat = (bounds.minLat + bounds.maxLat) / 2;
    const cLon = (bounds.minLon + bounds.maxLon) / 2;
    const span = Math.max(bounds.maxLat - bounds.minLat, bounds.maxLon - bounds.minLon, 0.01);
    const z = Math.max(2, Math.min(15, Math.round(Math.log2(360 / span))));
    return {z, ...latLonToOsmTileCoords(cLat, cLon, z)};
  }, [bounds]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-mono text-slate-500">
          Extent: [{bounds.minLat.toFixed(4)}, {bounds.minLon.toFixed(4)}] → [{bounds.maxLat.toFixed(4)}, {bounds.maxLon.toFixed(4)}]
        </span>
        {allowOsmTiles && (
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => setUseOsm((u) => !u)}
            className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Globe className="w-3.5 h-3.5" />
            {isOnline ? (useOsm ? 'Hide Online OSM Tiles' : 'Overlay Online OSM Center Tile') : 'Offline Vector Mode'}
          </button>
        )}
      </div>

      <div className="relative rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden">
        {useOsm && isOnline && (
          <img
            src={`https://tile.openstreetmap.org/${centerTile.z}/${centerTile.x}/${centerTile.y}.png`}
            alt="OpenStreetMap reference tile"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
          />
        )}
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="relative w-full h-auto">
          {[0.25, 0.5, 0.75].map((f) => (
            <g key={f}>
              <line x1={W * f} y1={0} x2={W * f} y2={H} stroke="#94a3b8" strokeOpacity="0.25" strokeDasharray="3 3" />
              <line x1={0} y1={H * f} x2={W} y2={H * f} stroke="#94a3b8" strokeOpacity="0.25" strokeDasharray="3 3" />
            </g>
          ))}
          {polygons.map((ring, idx) => {
            const ptsStr = ring.map((p) => { const pt = project(p.lat, p.lon); return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`; }).join(' ');
            return <polygon key={idx} points={ptsStr} fill="#2563eb" fillOpacity="0.16" stroke="#2563eb" strokeWidth="2" />;
          })}
          {lines.map((line, idx) => {
            const ptsStr = line.map((p) => { const pt = project(p.lat, p.lon); return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`; }).join(' ');
            return <polyline key={idx} points={ptsStr} fill="none" stroke="#059669" strokeWidth="2.5" strokeLinejoin="round" />;
          })}
          {points.map((p, idx) => {
            const pt = project(p.lat, p.lon);
            return (
              <g key={idx}>
                <circle cx={pt.x} cy={pt.y} r="5" fill={p.color || '#dc2626'} stroke="#ffffff" strokeWidth="1.5" />
                {p.label && <text x={pt.x + 8} y={pt.y + 4} fontSize="10" fontWeight="600" fill="#1e293b">{p.label}</text>}
              </g>
            );
          })}
          <text x="8" y="14" fontSize="10" fill="#64748b">{bounds.maxLat.toFixed(3)}°, {bounds.minLon.toFixed(3)}°</text>
          <text x={W - 8} y={H - 8} textAnchor="end" fontSize="10" fill="#64748b">{bounds.minLat.toFixed(3)}°, {bounds.maxLon.toFixed(3)}°</text>
        </svg>
        {useOsm && isOnline && (
          <div className="px-2 py-0.5 text-[10px] text-slate-500 bg-white/80 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800">
            Map tile backdrop © OpenStreetMap contributors (vector geometry plotted by extent)
          </div>
        )}
      </div>
    </div>
  );
};

// #1226 Coordinate Distance Calculator
const CoordinateDistanceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lat1, setLat1] = useState('40.7128');
  const [lon1, setLon1] = useState('-74.0060');
  const [lat2, setLat2] = useState('51.5074');
  const [lon2, setLon2] = useState('-0.1278');

  const res = useMemo(() => computeCoordinateDistance(Number(lat1), Number(lon1), Number(lat2), Number(lon2)), [lat1, lon1, lat2, lon2]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation={`Spherical great-circle distance using the Haversine formula with mean WGS84 Earth radius R = ${EARTH_RADIUS_KM} km.`}
      copyText={res.ok ? `${res.km.toFixed(3)} km (${res.miles.toFixed(3)} mi, ${res.nauticalMiles.toFixed(2)} nmi)` : undefined}
      onReset={() => { setLat1('40.7128'); setLon1('-74.0060'); setLat2('51.5074'); setLon2('-0.1278'); }}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Origin Lat<input type="number" step="any" value={lat1} onChange={(e) => setLat1(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Origin Lon<input type="number" step="any" value={lon1} onChange={(e) => setLon1(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Destination Lat<input type="number" step="any" value={lat2} onChange={(e) => setLat2(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Destination Lon<input type="number" step="any" value={lon2} onChange={(e) => setLon2(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Kilometers</div><div className="text-lg font-bold tabular-nums mt-1">{res.km.toFixed(3)} km</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Meters</div><div className="text-lg font-bold tabular-nums mt-1">{Math.round(res.meters).toLocaleString()} m</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Statute Miles</div><div className="text-lg font-bold tabular-nums mt-1">{res.miles.toFixed(3)} mi</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Nautical Miles</div><div className="text-lg font-bold tabular-nums mt-1">{res.nauticalMiles.toFixed(2)} nmi</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Midpoint</div><div className="text-xs font-bold tabular-nums mt-1">{res.midpoint.lat}, {res.midpoint.lon}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1227 Coordinate Bearing Calculator
const CoordinateBearingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lat1, setLat1] = useState('37.7749');
  const [lon1, setLon1] = useState('-122.4194');
  const [lat2, setLat2] = useState('35.6762');
  const [lon2, setLon2] = useState('139.6503');

  const res = useMemo(() => computeCoordinateBearing(Number(lat1), Number(lon1), Number(lat2), Number(lon2)), [lat1, lon1, lat2, lon2]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Calculates initial forward true azimuth (0° = North clockwise), final arrival bearing along the great-circle arc, back-azimuth, and 16-point compass rose label."
      copyText={res.ok ? `Initial ${res.initialBearingDeg}° (${res.cardinal}) | Final ${res.finalBearingDeg}° | Back ${res.backAzimuthDeg}°` : undefined}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Start Lat<input type="number" step="any" value={lat1} onChange={(e) => setLat1(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Start Lon<input type="number" step="any" value={lon1} onChange={(e) => setLon1(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>End Lat<input type="number" step="any" value={lat2} onChange={(e) => setLat2(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>End Lon<input type="number" step="any" value={lon2} onChange={(e) => setLon2(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Initial Bearing</div><div className="text-xl font-bold tabular-nums mt-1">{res.initialBearingDeg}° ({res.cardinal})</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Final Bearing</div><div className="text-xl font-bold tabular-nums mt-1">{res.finalBearingDeg}°</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Back Azimuth</div><div className="text-xl font-bold tabular-nums mt-1">{res.backAzimuthDeg}°</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-center items-center">
              <svg viewBox="0 0 80 80" className="w-16 h-16">
                <circle cx="40" cy="40" r="32" fill="none" stroke="#94a3b8" strokeWidth="1.2" />
                <text x="40" y="13" textAnchor="middle" fontSize="9" fill="#64748b">N</text>
                <g transform={`rotate(${res.initialBearingDeg} 40 40)`}>
                  <line x1="40" y1="40" x2="40" y2="14" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="40" cy="14" r="3" fill="#dc2626" />
                </g>
              </svg>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1228 Destination Coordinate Calculator
const DestinationCoordinateTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lat, setLat] = useState('51.5074');
  const [lon, setLon] = useState('-0.1278');
  const [bearing, setBearing] = useState('90');
  const [dist, setDist] = useState('100');
  const [unit, setUnit] = useState<'km' | 'm' | 'mi' | 'nmi'>('km');

  const distKm = Number(dist) * (unit === 'km' ? 1 : unit === 'm' ? 0.001 : unit === 'mi' ? 1.609344 : 1.852);
  const res = useMemo(() => computeDestinationCoordinate(Number(lat), Number(lon), Number(bearing), distKm), [lat, lon, bearing, distKm]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation={`Computes destination coordinates given a start point, initial forward azimuth, and travel distance on a spherical Earth (R = ${EARTH_RADIUS_KM} km).`}
      copyText={res.ok ? `${res.lat}, ${res.lon}` : undefined}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Start Lat<input type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Start Lon<input type="number" step="any" value={lon} onChange={(e) => setLon(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Bearing (0–360°)<input type="number" step="any" value={bearing} onChange={(e) => setBearing(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div>
            <label className="block">Distance</label>
            <div className="flex gap-1 mt-1">
              <input type="number" step="any" value={dist} onChange={(e) => setDist(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                <option value="km">km</option><option value="m">m</option><option value="mi">mi</option><option value="nmi">nmi</option>
              </select>
            </div>
          </div>
        </div>
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono">
            <div className="text-slate-500 font-sans">Destination Coordinate (WGS84)</div>
            <div className="text-2xl font-bold tabular-nums mt-1">{res.lat}, {res.lon}</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1229 Geographic Coordinate Format Converter
const CoordFormatConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [latInput, setLatInput] = useState("40° 42' 46.08\" N");
  const [lonInput, setLonInput] = useState("74° 00' 21.60\" W");

  const parsedLat = useMemo(() => parseFlexibleCoordinateAxis(latInput, 'lat'), [latInput]);
  const parsedLon = useMemo(() => parseFlexibleCoordinateAxis(lonInput, 'lon'), [lonInput]);
  const formatted = useMemo(() => (parsedLat !== null && parsedLon !== null ? formatCoordinateFormats(parsedLat, parsedLon) : null), [parsedLat, parsedLon]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Flexible parser accepting Decimal Degrees (DD), Degrees Minutes Seconds (DMS), or Degrees Decimal Minutes (DDM) with N/S/E/W or signed notation."
      copyText={formatted?.ok ? `DD: ${formatted.dd} | DMS: ${formatted.dms} | DDM: ${formatted.ddm}` : undefined}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Latitude (DD / DMS / DDM)<input value={latInput} onChange={(e) => setLatInput(e.target.value)} placeholder={'e.g. 40.7128 or 40° 42\' 46" N'} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Longitude (DD / DMS / DDM)<input value={lonInput} onChange={(e) => setLonInput(e.target.value)} placeholder="e.g. -74.0060 or 74° 00.36' W" className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {!formatted?.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">Enter valid Latitude (−90 to 90) and Longitude (−180 to 180) with minutes/seconds &lt; 60.</div>
        ) : (
          <div className="space-y-2 font-mono">
            {[
              ['Decimal Degrees (DD)', formatted.dd],
              ['Degrees Minutes Seconds (DMS)', formatted.dms],
              ['Degrees Decimal Minutes (DDM)', formatted.ddm],
            ].map(([lbl, val]) => (
              <div key={lbl} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
                <span className="font-sans text-slate-500">{lbl}</span>
                <strong className="text-sm tabular-nums">{val}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1230 UTM Coordinate Converter
const UtmConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'toUtm' | 'toLatLon'>('toUtm');
  const [lat, setLat] = useState('40.7128');
  const [lon, setLon] = useState('-74.0060');
  const [zone, setZone] = useState('18');
  const [hemi, setHemi] = useState<'N' | 'S'>('N');
  const [easting, setEasting] = useState('583959');
  const [northing, setNorthing] = useState('4507351');

  const utmOut = useMemo(() => latLonToUtm(Number(lat), Number(lon)), [lat, lon]);
  const ddOut = useMemo(() => utmToLatLon(Number(easting), Number(northing), Number(zone), hemi), [easting, northing, zone, hemi]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Bidirectional WGS84 Latitude/Longitude ↔ UTM (Universal Transverse Mercator) Easting/Northing/Zone conversion across 80°S to 84°N.">
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          <button type="button" onClick={() => setMode('toUtm')} className={`h-9 px-3.5 rounded-lg font-medium ${mode === 'toUtm' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border border-slate-300 dark:border-slate-700'}`}>Lat / Lon → UTM</button>
          <button type="button" onClick={() => setMode('toLatLon')} className={`h-9 px-3.5 rounded-lg font-medium ${mode === 'toLatLon' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border border-slate-300 dark:border-slate-700'}`}>UTM → Lat / Lon</button>
        </div>

        {mode === 'toUtm' ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3">
              <label>Latitude<input type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Longitude<input type="number" step="any" value={lon} onChange={(e) => setLon(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            {!utmOut.ok ? <div className="p-3 rounded border border-rose-300 bg-rose-50 text-rose-700">{utmOut.error}</div> : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Zone</div><div className="text-lg font-bold mt-1">{utmOut.zoneNum}{utmOut.zoneLetter} ({utmOut.hemisphere})</div></div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Easting (m)</div><div className="text-lg font-bold tabular-nums mt-1">{utmOut.easting}</div></div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Northing (m)</div><div className="text-lg font-bold tabular-nums mt-1">{utmOut.northing}</div></div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Grid Ref</div><div className="text-xs font-bold mt-1">{utmOut.formatted}</div></div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label>Zone (1–60)<input type="number" value={zone} onChange={(e) => setZone(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Hemisphere
                <select value={hemi} onChange={(e) => setHemi(e.target.value as 'N' | 'S')} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="N">Northern (N)</option><option value="S">Southern (S)</option>
                </select>
              </label>
              <label>Easting (m)<input type="number" step="any" value={easting} onChange={(e) => setEasting(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Northing (m)<input type="number" step="any" value={northing} onChange={(e) => setNorthing(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            {!ddOut.ok ? <div className="p-3 rounded border border-rose-300 bg-rose-50 text-rose-700">{ddOut.error}</div> : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono">
                <div className="text-slate-500 font-sans">Converted WGS84 Coordinate</div>
                <div className="text-xl font-bold tabular-nums mt-1">{ddOut.lat}, {ddOut.lon}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1231 Map Scale Distance Calculator (with dynamic graphic scale bar & printable reference)
const MapScaleDistanceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [scaleDenom, setScaleDenom] = useState(50000);
  const [mapCm, setMapCm] = useState('4.2');

  const groundM = (Math.max(0, Number(mapCm)) * scaleDenom) / 100;
  const barKm = (5 * scaleDenom) / 100000; // 5 cm bar

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Cartographic representative fraction (1:N) calculator with dynamic SVG graphic scale bar and printable scale guide.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5 font-mono">
            {[10000, 24000, 25000, 50000, 100000, 250000].map((s) => (
              <button key={s} type="button" onClick={() => setScaleDenom(s)} className={`px-3 py-1.5 rounded border ${scaleDenom === s ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>
                1:{s.toLocaleString()}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Representative Fraction Denominator (1 : N)<input type="number" min={1} value={scaleDenom} onChange={(e) => setScaleDenom(Math.max(1, Number(e.target.value) || 1))} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Map Measurement (cm)<input type="number" step="0.1" value={mapCm} onChange={(e) => setMapCm(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Ground (km)</div><div className="text-lg font-bold tabular-nums mt-1">{(groundM / 1000).toFixed(3)} km</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Ground (m)</div><div className="text-lg font-bold tabular-nums mt-1">{groundM.toFixed(1)} m</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Ground (miles)</div><div className="text-lg font-bold tabular-nums mt-1">{(groundM / 1609.344).toFixed(3)} mi</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">1 cm on Map</div><div className="text-lg font-bold tabular-nums mt-1">{(scaleDenom / 100000).toFixed(2)} km</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-bold">Graphic Scale Bar Reference (1:{scaleDenom.toLocaleString()})</span>
            <button type="button" onClick={() => window.print()} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 print:hidden"><Printer className="w-3.5 h-3.5" /> Print Scale</button>
          </div>
          <svg viewBox="0 0 420 56" className="w-full max-w-lg h-auto">
            {[0, 1, 2, 3, 4].map((i) => (
              <rect key={i} x={20 + i * 72} y="16" width="72" height="12" fill={i % 2 === 0 ? '#0f172a' : '#ffffff'} stroke="#0f172a" strokeWidth="1.2" />
            ))}
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <text key={i} x={20 + i * 72} y="44" textAnchor="middle" fontSize="10" fontFamily="monospace" fill="#475569">
                {((barKm / 5) * i).toFixed(2)} km
              </text>
            ))}
          </svg>
        </div>
      </div>
    </ToolShell>
  );
};

// #1232 Polygon Area Calculator
const PolygonAreaTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [coordsText, setCoordsText] = useState('40.768, -73.982, NW\n40.768, -73.972, NE\n40.774, -73.972, SE\n40.774, -73.982, SW');
  const pts = useMemo(() => parseCoordLines(coordsText), [coordsText]);
  const res = useMemo(() => computeSphericalPolygonArea(pts), [pts]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Computes spherical geodesic parcel area in m², km², hectares, and acres with self-intersection checks.">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="font-bold">Polygon Vertices (lat, lon per line)</div>
          <textarea rows={6} value={coordsText} onChange={(e) => setCoordsText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
            <>
              {res.selfIntersecting && <div className="p-2 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-300 text-amber-800 dark:text-amber-200">Warning: polygon edges cross each other (self-intersecting); verify vertex ordering.</div>}
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500 font-sans">Square Meters</div><strong className="text-sm">{Math.round(res.areaM2).toLocaleString()} m²</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500 font-sans">Square km</div><strong className="text-sm">{res.areaKm2.toFixed(4)} km²</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500 font-sans">Hectares</div><strong className="text-sm">{res.hectares.toFixed(2)} ha</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500 font-sans">Acres</div><strong className="text-sm">{res.acres.toFixed(2)} ac</strong></div>
              </div>
            </>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <VectorMapCanvas points={pts} polygons={pts.length >= 3 ? [pts] : []} />
        </div>
      </div>
    </ToolShell>
  );
};

// #1233 Geographic Perimeter Calculator
const GeographicPerimeterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [coordsText, setCoordsText] = useState('44.2700, -71.3030, Trailhead\n44.2745, -71.2980, Ridge\n44.2790, -71.2925, Summit\n44.2702, -71.2915, Return');
  const [closed, setClosed] = useState(true);
  const pts = useMemo(() => parseCoordLines(coordsText), [coordsText]);
  const res = useMemo(() => computeCoordinatePathSegments(pts, closed), [pts, closed]);

  const exportCsv = () => {
    if (!res.ok) return;
    downloadText(buildCsv(['Segment', 'From', 'To', 'Distance (km)', 'Bearing (deg)'], res.segmentsKm.map((s, i) => [String(i + 1), String(s.fromIdx), String(s.toIdx), s.km.toFixed(4), String(s.bearingDeg)])), 'perimeter-segments.csv', 'text/csv');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Measures closed polygon perimeter or open polyline distance with individual leg distances and bearings.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <label className="inline-flex items-center gap-2 font-medium"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /> Close Boundary Ring (Perimeter)</label>
            {res.ok && <button type="button" onClick={exportCsv} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium">Export Segments CSV</button>}
          </div>
          <textarea rows={4} value={coordsText} onChange={(e) => setCoordsText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500 font-sans">Total km</div><strong>{res.totalKm.toFixed(3)} km</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500 font-sans">Meters</div><strong>{Math.round(res.totalMeters).toLocaleString()} m</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500 font-sans">Miles</div><strong>{res.totalMiles.toFixed(3)} mi</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500 font-sans">Feet</div><strong>{Math.round(res.totalFeet).toLocaleString()} ft</strong></div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #1234 Coordinate Point Plotter
const CoordinatePointPlotterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [text, setText] = useState('40.7680, -73.9820, Station A\n40.7740, -73.9720, Station B\n40.7580, -73.9850, Times Sq');
  const pts = useMemo(() => parseCoordLines(text), [text]);

  const exportGeoJson = () => {
    const fc = {
      type: 'FeatureCollection',
      features: pts.map((p) => ({type: 'Feature', properties: {name: p.label}, geometry: {type: 'Point', coordinates: [p.lon, p.lat]}})),
    };
    downloadText(JSON.stringify(fc, null, 2), 'plotted-points.geojson', 'application/geo+json');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Plots named lat/lon points on an interactive offline vector canvas with optional online OpenStreetMap center tile underlay and GeoJSON/SVG export.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-bold">Points (lat, lon, optional label)</span>
            <div className="flex gap-2">
              <button type="button" onClick={exportGeoJson} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Export GeoJSON</button>
              <button type="button" onClick={() => svgRef.current && downloadText(svgRef.current.outerHTML, 'points-plot.svg', 'image/svg+xml')} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">SVG</button>
            </div>
          </div>
          <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <VectorMapCanvas points={pts} svgRef={svgRef} />
        </div>
      </div>
    </ToolShell>
  );
};

// #1235 GPS Track Viewer
const GpsTrackViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [gpxText, setGpxText] = useState(SAMPLE_GPX_TRACK);
  const parsed = useMemo(() => parseGpxXml(gpxText), [gpxText]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Visualise local GPX GPS tracks offline (with optional online OSM backdrop) and export routes to GeoJSON.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <label className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer inline-flex items-center gap-1.5 font-medium">
              <Upload className="w-3.5 h-3.5" /> Load .GPX File
              <input type="file" accept=".gpx,.xml" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setGpxText(await f.text()); }} />
            </label>
            {parsed.ok && <button type="button" onClick={() => downloadText(gpxTrackToLineGeoJson(parsed.track), 'track.geojson', 'application/geo+json')} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Export GeoJSON</button>}
          </div>
          <textarea rows={4} value={gpxText} onChange={(e) => setGpxText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>

        {!parsed.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-rose-700">{parsed.error}</div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold">{parsed.track.name} ({parsed.track.segments.reduce((a, s) => a + s.points.length, 0)} trackpoints)</div>
            <VectorMapCanvas
              lines={parsed.track.segments.map((s) => s.points)}
              points={parsed.track.segments[0]?.points.length ? [{...parsed.track.segments[0].points[0], label: 'Start', color: '#16a34a'}, {...parsed.track.segments[parsed.track.segments.length - 1].points.slice(-1)[0], label: 'End', color: '#dc2626'}] : []}
            />
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1236 GPX Track Statistics Analyser
const GpxTrackStatsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [gpxText, setGpxText] = useState(SAMPLE_GPX_TRACK);
  const parsed = useMemo(() => parseGpxXml(gpxText), [gpxText]);
  const stats = useMemo(() => (parsed.ok ? analyseGpxTrack(parsed.track) : null), [parsed]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Calculates distance, moving vs elapsed time, speed/pace, and elevation gain/loss while explicitly reporting missing <time> or <ele> tags without inventing data.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <label className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer inline-flex items-center gap-1.5 font-medium">
              <Upload className="w-3.5 h-3.5" /> Import GPX
              <input type="file" accept=".gpx,.xml" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setGpxText(await f.text()); }} />
            </label>
          </div>
          <textarea rows={4} value={gpxText} onChange={(e) => setGpxText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        {!parsed.ok ? <div className="p-3 rounded border border-rose-300 bg-rose-50 text-rose-700">{parsed.error}</div> : stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Distance</div><strong className="text-lg">{stats.totalDistanceKm} km ({stats.totalDistanceMi} mi)</strong></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Elapsed / Moving</div><strong className="text-sm">{stats.hasTimestamps && stats.elapsedMinutes !== null ? `${stats.elapsedMinutes} / ${stats.movingMinutes ?? stats.elapsedMinutes} min` : 'No timestamps in GPX'}</strong></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Avg Speed / Pace</div><strong className="text-sm">{stats.avgSpeedKmh !== null ? `${stats.avgSpeedKmh} km/h (${stats.avgPaceMinPerKm} min/km)` : 'Unavailable'}</strong></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500 font-sans">Elevation Gain / Loss</div><strong className="text-sm">{stats.hasElevation ? `+${stats.totalAscentM}m / −${stats.totalDescentM}m` : 'No elevation tags'}</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1237 GeoJSON Viewer
const GeoJsonViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [jsonText, setJsonText] = useState(SAMPLE_GEOJSON);
  const parsed = useMemo(() => extractGeoJsonFeatures(jsonText), [jsonText]);

  const points = parsed.ok ? parsed.features.filter((f) => f.type === 'Point').flatMap((f) => f.coordinatesList.flat().map((p) => ({...p, label: String(f.properties.name || `Pt ${f.index + 1}`)}))) : [];
  const lines = parsed.ok ? parsed.features.filter((f) => f.type === 'LineString').flatMap((f) => f.coordinatesList) : [];
  const polys = parsed.ok ? parsed.features.filter((f) => f.type === 'Polygon').flatMap((f) => f.coordinatesList) : [];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Inspect GeoJSON Points, LineStrings, and Polygons with interactive vector map preview, bounding box, and feature table.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-bold">GeoJSON Input</span>
            <label className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">
              Upload .geojson
              <input type="file" accept=".geojson,.json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setJsonText(await f.text()); }} />
            </label>
          </div>
          <textarea rows={5} value={jsonText} onChange={(e) => setJsonText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>

        {!parsed.ok ? <div className="p-3 rounded border border-rose-300 bg-rose-50 text-rose-700">{parsed.error}</div> : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="font-bold">Features: {parsed.features.length} · Points: {points.length} · Lines: {lines.length} · Polygons: {polys.length}</div>
            <VectorMapCanvas points={points} lines={lines} polygons={polys} />
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1238 GeoJSON Editor
const GeoJsonEditorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [geomType, setGeomType] = useState<'Point' | 'LineString' | 'Polygon'>('Polygon');
  const [name, setName] = useState('Custom Parcel');
  const [coordsRaw, setCoordsRaw] = useState('-73.982, 40.766\n-73.972, 40.766\n-73.972, 40.774\n-73.982, 40.774');
  const [features, setFeatures] = useState<unknown[]>([]);

  const addFeature = () => {
    const pairs = coordsRaw
      .split('\n')
      .map((l) => l.split(/[,\s]+/).map(Number))
      .filter((a) => a.length >= 2 && Number.isFinite(a[0]) && Number.isFinite(a[1]))
      .map(([lon, lat]) => [lon, lat]);
    if (pairs.length === 0) return;

    let geometry: unknown;
    if (geomType === 'Point') geometry = {type: 'Point', coordinates: pairs[0]};
    else if (geomType === 'LineString') geometry = {type: 'LineString', coordinates: pairs};
    else {
      const closedRing = pairs[0][0] === pairs[pairs.length - 1][0] && pairs[0][1] === pairs[pairs.length - 1][1] ? pairs : [...pairs, pairs[0]];
      geometry = {type: 'Polygon', coordinates: [closedRing]};
    }
    setFeatures((p) => [...p, {type: 'Feature', properties: {name: name.trim() || 'Feature'}, geometry}]);
  };

  const fcText = useMemo(() => JSON.stringify({type: 'FeatureCollection', features}, null, 2), [features]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Author validated GeoJSON Points, LineStrings, and auto-closed Polygons (in standard [lon, lat] RFC 7946 order) and export .geojson." copyText={fcText}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <select value={geomType} onChange={(e) => setGeomType(e.target.value as typeof geomType)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="Point">Point</option><option value="LineString">LineString</option><option value="Polygon">Polygon</option>
            </select>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Feature name property" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <label className="block">Coordinates (`longitude, latitude` per line)<textarea rows={5} value={coordsRaw} onChange={(e) => setCoordsRaw(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="flex gap-2">
            <button type="button" onClick={addFeature} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Feature</button>
            <button type="button" onClick={() => setFeatures([])} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Clear ({features.length})</button>
            <button type="button" onClick={() => downloadText(fcText, 'edited.geojson', 'application/geo+json')} className="ml-auto h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Download .geojson</button>
          </div>
        </div>
        <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-mono overflow-auto max-h-72">{fcText}</pre>
      </div>
    </ToolShell>
  );
};

export function renderBatch13GisPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b13-1226': return <CoordinateDistanceTool {...props} />;
    case 'b13-1227': return <CoordinateBearingTool {...props} />;
    case 'b13-1228': return <DestinationCoordinateTool {...props} />;
    case 'b13-1229': return <CoordFormatConverterTool {...props} />;
    case 'b13-1230': return <UtmConverterTool {...props} />;
    case 'b13-1231': return <MapScaleDistanceTool {...props} />;
    case 'b13-1232': return <PolygonAreaTool {...props} />;
    case 'b13-1233': return <GeographicPerimeterTool {...props} />;
    case 'b13-1234': return <CoordinatePointPlotterTool {...props} />;
    case 'b13-1235': return <GpsTrackViewerTool {...props} />;
    case 'b13-1236': return <GpxTrackStatsTool {...props} />;
    case 'b13-1237': return <GeoJsonViewerTool {...props} />;
    case 'b13-1238': return <GeoJsonEditorTool {...props} />;
    default: return null;
  }
}
