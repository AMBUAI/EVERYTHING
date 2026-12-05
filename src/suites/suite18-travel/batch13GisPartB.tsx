import React, {useEffect, useMemo, useState} from 'react';
import {AlertCircle, CheckCircle2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {parseCsvRfc4180} from '../suite15-files/batch10ResearchEngines';
import {buildCsv} from '../suite17-health/batch12PetEngines';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  computeCoordinateBearing,
  computeCoordinateDistance,
  computeSphericalCentroid,
  csvRowsToGeoJson,
  decodeGeohash,
  decodePlusCode,
  encodeGeohash,
  encodePlusCode,
  extractGeoJsonFeatures,
  geoJsonToCsvString,
  makeGisId,
  pointInRing,
  validateGeospatialText,
} from './batch13GisEngines';
import {parseCoordLines, SAMPLE_GEOJSON, VectorMapCanvas} from './batch13GisPartA';

// #1239 GeoJSON to CSV Converter
const GeoJsonToCsvTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState(SAMPLE_GEOJSON);
  const res = useMemo(() => geoJsonToCsvString(raw), [raw]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Extracts GeoJSON Point coordinates, representative coordinates, WKT geometries, and flattened attributes into RFC 4180 CSV." copyText={res.ok ? res.csv : undefined}>
      <div className="space-y-4 text-xs">
        <textarea rows={6} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono" />
        {!res.ok ? <div className="p-3 rounded border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div> : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-bold">CSV Output ({res.rowCount} features)</span>
              <button type="button" onClick={() => downloadText(res.csv, 'geojson-export.csv', 'text/csv')} className="px-3.5 py-1.5 rounded bg-blue-600 text-white font-semibold">Download CSV</button>
            </div>
            <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono overflow-x-auto">{res.csv}</pre>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1240 CSV Coordinates to GeoJSON Converter
const CsvToGeoJsonTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csvText, setCsvText] = useState('name,lat,lon,elevation_m\nBasecamp,44.2700,-71.3030,1120\nSummit,44.2790,-71.2925,1490\nBadRow,99.9,-200,0');
  const parsedCsv = useMemo(() => parseCsvRfc4180(csvText), [csvText]);
  const headers = parsedCsv[0] || [];
  const dataRows = parsedCsv.slice(1);
  const [latCol, setLatCol] = useState(1);
  const [lonCol, setLonCol] = useState(2);

  const safeLatCol = Math.min(latCol, Math.max(0, headers.length - 1));
  const safeLonCol = Math.min(lonCol, Math.max(0, headers.length - 1));
  const res = useMemo(() => csvRowsToGeoJson(dataRows, headers, safeLatCol, safeLonCol), [dataRows, headers, safeLatCol, safeLonCol]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Maps CSV latitude/longitude columns and attributes into GeoJSON Points while isolating invalid coordinate rows." copyText={res.geoJsonText}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Latitude Column
              <select value={safeLatCol} onChange={(e) => setLatCol(Number(e.target.value))} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
              </select>
            </label>
            <label>Longitude Column
              <select value={safeLonCol} onChange={(e) => setLonCol(Number(e.target.value))} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
              </select>
            </label>
          </div>
          <textarea rows={4} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <span className="font-bold">Generated {res.validCount} Feature(s) · Skipped {res.skippedRows.length} invalid row(s)</span>
            <button type="button" onClick={() => downloadText(res.geoJsonText, 'points.geojson', 'application/geo+json')} className="px-3.5 py-1.5 rounded bg-blue-600 text-white font-semibold">Download .geojson</button>
          </div>
          {res.skippedRows.length > 0 && <div className="text-amber-600 font-mono">{res.skippedRows.map((s) => `Row ${s.rowNumber}: ${s.reason}`).join(' | ')}</div>}
          <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono overflow-auto max-h-60">{res.geoJsonText}</pre>
        </div>
      </div>
    </ToolShell>
  );
};

// #1241 Geographic Bounding Box Calculator
const BoundingBoxTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState(SAMPLE_GEOJSON);
  const parsed = useMemo(() => extractGeoJsonFeatures(input), [input]);
  const fallbackPts = useMemo(() => parseCoordLines(input), [input]);
  const bbox = useMemo(() => {
    if (parsed.ok && parsed.bbox) return parsed.bbox;
    if (fallbackPts.length) {
      const lats = fallbackPts.map((p) => p.lat);
      const lons = fallbackPts.map((p) => p.lon);
      return {minLon: Math.min(...lons), minLat: Math.min(...lats), maxLon: Math.max(...lons), maxLat: Math.max(...lats)};
    }
    return null;
  }, [parsed, fallbackPts]);

  const diagKm = useMemo(() => {
    if (!bbox) return null;
    const d = computeCoordinateDistance(bbox.minLat, bbox.minLon, bbox.maxLat, bbox.maxLon);
    return d.ok ? d.km : null;
  }, [bbox]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Accepts GeoJSON or lat,lon lines and outputs standard RFC 7946 [minLon, minLat, maxLon, maxLat] bbox arrays plus center and diagonal span.">
      <div className="space-y-4 text-xs">
        <textarea rows={5} value={input} onChange={(e) => setInput(e.target.value)} className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono" />
        {bbox && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">BBox Array</div><strong>[{bbox.minLon.toFixed(5)}, {bbox.minLat.toFixed(5)}, {bbox.maxLon.toFixed(5)}, {bbox.maxLat.toFixed(5)}]</strong></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Center Point</div><strong>{((bbox.minLat + bbox.maxLat) / 2).toFixed(5)}, {((bbox.minLon + bbox.maxLon) / 2).toFixed(5)}</strong></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Diagonal Span</div><strong>{diagKm !== null ? `${diagKm.toFixed(3)} km` : '—'}</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1242 Point-in-Polygon Checker
const PointInPolygonTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [polyText, setPolyText] = useState('40.766, -73.982\n40.766, -73.972\n40.774, -73.972\n40.774, -73.982');
  const [qLat, setQLat] = useState('40.770');
  const [qLon, setQLon] = useState('-73.977');

  const ring = useMemo(() => parseCoordLines(polyText), [polyText]);
  const status = useMemo(() => pointInRing(Number(qLat), Number(qLon), ring), [qLat, qLon, ring]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Ray-casting point-in-polygon and boundary edge inclusion test with visual vector plot.">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label>Query Lat<input type="number" step="any" value={qLat} onChange={(e) => setQLat(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Query Lon<input type="number" step="any" value={qLon} onChange={(e) => setQLon(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <label className="block">Polygon Ring Vertices (`lat, lon` per line)<textarea rows={5} value={polyText} onChange={(e) => setPolyText(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className={`p-3 rounded-lg border font-bold uppercase ${status === 'inside' ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200' : status === 'boundary' ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-rose-300 bg-rose-50 text-rose-800 dark:bg-rose-950/30 dark:text-rose-200'}`}>
            Result: Point is {status}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <VectorMapCanvas polygons={ring.length >= 3 ? [ring] : []} points={Number.isFinite(Number(qLat)) && Number.isFinite(Number(qLon)) ? [{lat: Number(qLat), lon: Number(qLon), label: `Query (${status})`, color: status === 'inside' ? '#16a34a' : '#dc2626'}] : []} />
        </div>
      </div>
    </ToolShell>
  );
};

// #1243 Coordinate Averaging Tool (Spherical 3D Centroid)
const CoordinateAveragingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('35.6762, 139.6503, Tokyo\n21.3069, -157.8583, Honolulu\n37.7749, -122.4194, San Francisco');
  const pts = useMemo(() => parseCoordLines(text), [text]);
  const res = useMemo(() => computeSphericalCentroid(pts), [pts]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses 3D Earth-centered Cartesian vector averaging (x, y, z) to compute true spherical geographic centroids accurately even across the 180° antimeridian.">
      <div className="space-y-4 text-xs">
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono" />
        {!res.ok ? <div className="p-3 rounded border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div> : (
          <div className="space-y-3">
            {res.crossesAntimeridianLikely && <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">Note: Points span &gt; 180° longitude; naive arithmetic averaging would break across the antimeridian, whereas 3D spherical averaging finds the true Pacific/hemispheric midpoint.</div>}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Spherical Centroid</div><strong className="text-base">{res.lat}, {res.lon}</strong></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Mean Spread Radius</div><strong className="text-base">{res.meanRadiusKm} km</strong></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Max Point Distance</div><strong className="text-base">{res.maxRadiusKm} km</strong></div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1244 Geohash Encoder / Decoder
const GeohashTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'encode' | 'decode'>('encode');
  const [lat, setLat] = useState('40.7128');
  const [lon, setLon] = useState('-74.0060');
  const [prec, setPrec] = useState(7);
  const [hashInput, setHashInput] = useState('dr5regw');

  const enc = useMemo(() => encodeGeohash(Number(lat), Number(lon), prec), [lat, lon, prec]);
  const dec = useMemo(() => decodeGeohash(hashInput), [hashInput]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Encode coordinates into Geohash strings (precision 1–12), inspect cell bounds and 8 neighboring cells, or decode hashes back to coordinates.">
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          <button type="button" onClick={() => setMode('encode')} className={`h-9 px-3.5 rounded-lg font-medium ${mode === 'encode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border border-slate-300 dark:border-slate-700'}`}>Encode Lat/Lon → Geohash</button>
          <button type="button" onClick={() => setMode('decode')} className={`h-9 px-3.5 rounded-lg font-medium ${mode === 'decode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border border-slate-300 dark:border-slate-700'}`}>Decode Geohash → Lat/Lon</button>
        </div>

        {mode === 'encode' ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-3 gap-3">
              <label>Latitude<input type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Longitude<input type="number" step="any" value={lon} onChange={(e) => setLon(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Precision ({prec})<input type="range" min={1} max={12} value={prec} onChange={(e) => setPrec(Number(e.target.value))} className="w-full h-9 mt-1" /></label>
            </div>
            {!enc.ok ? <div className="text-rose-600">{enc.error}</div> : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
                <div className="text-2xl font-bold text-blue-600">{enc.hash}</div>
                <div className="text-slate-500">Cell Bounds: [{enc.bbox.map((x) => x.toFixed(5)).join(', ')}]</div>
                <div className="text-slate-500">8 Neighbors: {enc.neighbors.join(', ')}</div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <input value={hashInput} onChange={(e) => setHashInput(e.target.value)} placeholder="Enter Geohash (e.g. dr5regw)" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
            {!dec.ok ? <div className="text-rose-600">{dec.error}</div> : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1 font-mono">
                <div className="text-lg font-bold">Center: {dec.lat}, {dec.lon}</div>
                <div className="text-slate-500">Bounds: [{dec.bbox.map((x) => x.toFixed(5)).join(', ')}]</div>
                <div className="text-slate-500">Neighbors: {dec.neighbors.join(', ')}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1245 Plus Code Converter (Open Location Code)
const PlusCodeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lat, setLat] = useState('40.7128');
  const [lon, setLon] = useState('-74.0060');
  const [codeInput, setCodeInput] = useState('87G7PX7V+4H');

  const enc = useMemo(() => encodePlusCode(Number(lat), Number(lon), 10), [lat, lon]);
  const dec = useMemo(() => decodePlusCode(codeInput, Number(lat), Number(lon)), [codeInput, lat, lon]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Standard Open Location Code (Plus Code) encoder/decoder supporting full and shortened local codes.">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Encode Coordinates → Plus Code</h3>
          <div className="grid grid-cols-2 gap-2">
            <label>Latitude<input type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Longitude<input type="number" step="any" value={lon} onChange={(e) => setLon(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {!enc.ok ? <div className="text-rose-600">{enc.error}</div> : <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono text-lg font-bold text-blue-600">{enc.code}</div>}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Decode Plus Code → Coordinates</h3>
          <input value={codeInput} onChange={(e) => setCodeInput(e.target.value)} placeholder="Full (87G7PX7V+4H) or short + ref lat/lon" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          {!dec.ok ? <div className="text-rose-600">{dec.error}</div> : (
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div className="font-bold text-sm">{dec.lat}, {dec.lon}</div>
              <div className="text-slate-500">Full Code: {dec.fullCode}</div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #1246 Map Waypoint Planner
export interface GisWaypointItem {
  id: string;
  kind: 'b13_gis_waypoint';
  name: string;
  lat: number;
  lon: number;
  ele?: number;
  notes: string;
}

const MapWaypointPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [wps, setWps] = useState<GisWaypointItem[]>([]);
  const [name, setName] = useState('');
  const [lat, setLat] = useState('44.2700');
  const [lon, setLon] = useState('-71.3030');
  const [ele, setEle] = useState('1120');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<GisWaypointItem>('toolState').then((all) => setWps(all.filter((x) => x.kind === 'b13_gis_waypoint')));
  }, []);

  const addWp = async () => {
    const la = Number(lat);
    const lo = Number(lon);
    if (!name.trim() || !Number.isFinite(la) || !Number.isFinite(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) return;
    const item: GisWaypointItem = {id: makeGisId('wpt'), kind: 'b13_gis_waypoint', name: name.trim(), lat: la, lon: lo, ele: ele.trim() ? Number(ele) : undefined, notes: notes.trim()};
    await dbPut('toolState', item);
    setWps((p) => [...p, item]);
    setName(''); setNotes('');
  };

  const exportGpx = () => {
    const body = wps.map((w) => `  <wpt lat="${w.lat}" lon="${w.lon}">${w.ele !== undefined ? `<ele>${w.ele}</ele>` : ''}<name>${w.name}</name></wpt>`).join('\n');
    downloadText(`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="EVERYTHING GIS">\n${body}\n</gpx>`, 'waypoints.gpx', 'application/gpx+xml');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Manage ordered navigation waypoints locally in IndexedDB with cumulative leg distances, bearings, and GPX/GeoJSON/CSV export.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Waypoint name *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="Lat" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="number" step="any" value={lon} onChange={(e) => setLon(e.target.value)} placeholder="Lon" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="number" step="any" value={ele} onChange={(e) => setEle(e.target.value)} placeholder="Ele (m)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={addWp} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">Add Waypoint</button>
          </div>
          {wps.length > 0 && (
            <div className="flex gap-2">
              <button type="button" onClick={exportGpx} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export GPX</button>
              <button type="button" onClick={() => downloadText(buildCsv(['Name', 'Lat', 'Lon', 'Ele_m', 'Notes'], wps.map((w) => [w.name, String(w.lat), String(w.lon), w.ele !== undefined ? String(w.ele) : '', w.notes])), 'waypoints.csv', 'text/csv')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
            </div>
          )}
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {wps.length === 0 ? <div className="p-6 text-center text-slate-500">No waypoints saved yet.</div> : wps.map((w, idx) => {
            const prev = idx > 0 ? wps[idx - 1] : null;
            const legDist = prev ? computeCoordinateDistance(prev.lat, prev.lon, w.lat, w.lon) : null;
            const legBrg = prev ? computeCoordinateBearing(prev.lat, prev.lon, w.lat, w.lon) : null;
            return (
              <div key={w.id} className="p-3 flex justify-between items-center gap-2 font-mono">
                <div>
                  <strong className="font-sans">{idx + 1}. {w.name}</strong> · {w.lat}, {w.lon}
                  {legDist?.ok && <span className="text-slate-500 ml-2">({legDist.km.toFixed(2)} km @ {legBrg?.ok ? `${legBrg.initialBearingDeg}°` : '—'})</span>}
                </div>
                <button type="button" onClick={async () => { await dbDelete('toolState', w.id); setWps((p) => p.filter((x) => x.id !== w.id)); }} className="text-rose-600 font-sans">Delete</button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #1248 Geographic Data Validator
const GeographicDataValidatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState(SAMPLE_GEOJSON);
  const report = useMemo(() => validateGeospatialText(raw), [raw]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Audits GeoJSON and GPX payloads for WGS84 coordinate bounds, unclosed polygon rings, duplicate vertices, and timestamp monotonicity.">
      <div className="space-y-4 text-xs">
        <textarea rows={6} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="Paste GeoJSON or GPX XML..." className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono" />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm">
            {report.valid ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <AlertCircle className="w-5 h-5 text-rose-600" />}
            <span>{report.format} Validation: {report.valid ? 'Passed' : `${report.errors.length} Error(s)`} · {report.featureCount} feature(s)/point(s)</span>
          </div>
          {report.errors.map((e, i) => <div key={i} className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-mono">{e}</div>)}
          {report.warnings.map((w, i) => <div key={i} className="p-2 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 font-mono">{w}</div>)}
        </div>
      </div>
    </ToolShell>
  );
};

// #1249 Map Data Layer Organiser
interface GisLayerRec {
  id: string;
  kind: 'b13_gis_layer';
  name: string;
  visible: boolean;
  color: string;
  geoJsonText: string;
}

const MapDataLayerOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [layers, setLayers] = useState<GisLayerRec[]>([]);
  const [name, setName] = useState('Study Zone');
  const [color, setColor] = useState('#2563eb');
  const [jsonText, setJsonText] = useState(SAMPLE_GEOJSON);

  useEffect(() => {
    dbGetAll<GisLayerRec>('toolState').then((all) => setLayers(all.filter((x) => x.kind === 'b13_gis_layer')));
  }, []);

  const addLayer = async () => {
    const ext = extractGeoJsonFeatures(jsonText);
    if (!ext.ok || !name.trim()) return;
    const rec: GisLayerRec = {id: makeGisId('layer'), kind: 'b13_gis_layer', name: name.trim(), visible: true, color, geoJsonText: jsonText};
    await dbPut('toolState', rec);
    setLayers((p) => [...p, rec]);
  };

  const composite = useMemo(() => {
    const pts: Array<{lat: number; lon: number; color: string}> = [];
    const lines: Array<Array<{lat: number; lon: number}>> = [];
    const polys: Array<Array<{lat: number; lon: number}>> = [];
    for (const l of layers.filter((x) => x.visible)) {
      const ext = extractGeoJsonFeatures(l.geoJsonText);
      if (!ext.ok) continue;
      for (const f of ext.features) {
        if (f.type === 'Point') f.coordinatesList.flat().forEach((p) => pts.push({...p, color: l.color}));
        if (f.type === 'LineString') lines.push(...f.coordinatesList);
        if (f.type === 'Polygon') polys.push(...f.coordinatesList);
      }
    }
    return {pts, lines, polys};
  }, [layers]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Organise saved GeoJSON map layers in local IndexedDB, toggle visibility, and preview combined extents.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Layer name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-12 rounded border border-slate-300 dark:border-slate-700" />
            <button type="button" onClick={addLayer} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">Save Layer</button>
          </div>
          <textarea rows={3} value={jsonText} onChange={(e) => setJsonText(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {layers.length === 0 ? <div className="p-6 text-center text-slate-500">No saved layers yet.</div> : layers.map((l) => (
              <div key={l.id} className="p-3 flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 font-semibold">
                  <input type="checkbox" checked={l.visible} onChange={async (e) => { const u = {...l, visible: e.target.checked}; await dbPut('toolState', u); setLayers((p) => p.map((x) => (x.id === u.id ? u : x))); }} />
                  <span className="w-3 h-3 rounded-sm" style={{backgroundColor: l.color}} />
                  {l.name}
                </label>
                <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLayers((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600">Delete</button>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <VectorMapCanvas points={composite.pts} lines={composite.lines} polygons={composite.polys} />
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1250 GIS Workspace Dashboard
const GisWorkspaceDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [wpCount, setWpCount] = useState(0);
  const [layerCount, setLayerCount] = useState(0);

  useEffect(() => {
    dbGetAll<{kind?: string}>('toolState').then((all) => {
      setWpCount(all.filter((x) => x.kind === 'b13_gis_waypoint').length);
      setLayerCount(all.filter((x) => x.kind === 'b13_gis_layer').length);
    });
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Central geospatial workspace summarising saved layers, waypoints, and linking directly to all Suite 49 GIS & Elevation tools.">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Saved Map Layers</div><div className="text-2xl font-bold mt-1">{layerCount}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Saved Waypoints</div><div className="text-2xl font-bold mt-1">{wpCount}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Geodetic Datum</div><div className="text-lg font-bold mt-1">WGS84</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Spatial Indexes</div><div className="text-sm font-bold mt-1">UTM · Geohash · OLC</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold text-sm">Geospatial Tools Quick Launch</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              ['b13-1226-coordinate-distance-calculator', 'Coordinate Distance'],
              ['b13-1230-utm-coordinate-converter', 'UTM Converter'],
              ['b13-1232-polygon-area-calculator', 'Polygon Area'],
              ['b13-1235-gps-track-viewer', 'GPS Track Viewer'],
              ['b13-1237-geojson-viewer', 'GeoJSON Viewer'],
              ['b13-1244-geohash-encoder-decoder', 'Geohash Encoder'],
              ['b13-1246-map-waypoint-planner', 'Waypoint Planner'],
              ['b12-1136-elevation-profile-viewer', 'Route Elevation Profile (#1136)'],
            ].map(([id, lbl]) => (
              <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-500 font-medium text-left">
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch13GisPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b13-1239': return <GeoJsonToCsvTool {...props} />;
    case 'b13-1240': return <CsvToGeoJsonTool {...props} />;
    case 'b13-1241': return <BoundingBoxTool {...props} />;
    case 'b13-1242': return <PointInPolygonTool {...props} />;
    case 'b13-1243': return <CoordinateAveragingTool {...props} />;
    case 'b13-1244': return <GeohashTool {...props} />;
    case 'b13-1245': return <PlusCodeTool {...props} />;
    case 'b13-1246': return <MapWaypointPlannerTool {...props} />;
    case 'b13-1248': return <GeographicDataValidatorTool {...props} />;
    case 'b13-1249': return <MapDataLayerOrganiserTool {...props} />;
    case 'b13-1250': return <GisWorkspaceDashboardTool {...props} />;
    default: return null;
  }
}
