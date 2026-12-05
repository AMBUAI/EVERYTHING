import React, {useEffect, useState} from 'react';
import JSZip from 'jszip';
import {AlertCircle, ArrowUp, ArrowDown, Trash2} from 'lucide-react';
import {PDFDocument, StandardFonts} from 'pdf-lib';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbGetById, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, fetchWithTimeout, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  buildLocationShareUrls,
  calcFlightDuration,
  calcGreatCircleDistance,
  calcHotelCostSplit,
  calcMultiWaypointRoute,
  calcPassportValidityCountdown,
  calcRoadTripFuel,
  calcTravelSpeed,
  calcTripDayCounts,
  compareTravelTimeZones,
  convertTravelCurrency,
  ddmToDecimal,
  decimalToDdmParts,
  decimalToDmsParts,
  dmsToDecimal,
  settleGroupExpenses,
  validateLatLon,
  type GroupExpenseItem,
} from './travelEngines';

function newUid(prefix: string): string {
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  return `${prefix}_${Date.now()}_${r[0].toString(36)}`;
}

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

const TravelNotice: React.FC<{text: string}> = ({text}) => (
  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
    <span>{text}</span>
  </div>
);

const IANA_TZS = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Rome',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Pacific/Auckland',
];

// #551 Distance Between Locations
const DistanceBetweenLocationsB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lat1, setLat1] = useState('40.7128');
  const [lon1, setLon1] = useState('-74.0060');
  const [lat2, setLat2] = useState('48.8566');
  const [lon2, setLon2] = useState('2.3522');

  const res = calcGreatCircleDistance(Number(lat1), Number(lon1), Number(lat2), Number(lon2), 'haversine');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <TravelNotice text="Computes straight-line great-circle (Haversine) distance over Earth's sphere — NOT road driving distance or transit route mileage." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>Start Latitude<input type="number" step="any" value={lat1} onChange={(e) => setLat1(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Start Longitude<input type="number" step="any" value={lon1} onChange={(e) => setLon1(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>End Latitude<input type="number" step="any" value={lat2} onChange={(e) => setLat2(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>End Longitude<input type="number" step="any" value={lon2} onChange={(e) => setLon2(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {res.ok ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Kilometers</div><div className="text-lg font-bold text-blue-600">{res.km.toLocaleString()} km</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Miles</div><div className="text-lg font-bold">{res.miles.toLocaleString()} mi</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Meters</div><div className="text-lg font-bold">{res.meters.toLocaleString()} m</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Nautical Miles</div><div className="text-lg font-bold">{res.nauticalMiles.toLocaleString()} NM</div></div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #552 GPS Coordinate Viewer
const GpsCoordinateViewerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [coords, setCoords] = useState<{lat: number; lon: number; accuracy: number; altitude: number | null; ts: number} | null>(null);
  const [status, setStatus] = useState('Click "Read Device Location" to request browser geolocation permission.');
  const [manualLat, setManualLat] = useState('37.7749');
  const [manualLon, setManualLon] = useState('-122.4194');

  const requestGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('Geolocation API is unavailable in this browser environment. Use manual inspection below.');
      return;
    }
    setStatus('Requesting location fix...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
          altitude: pos.coords.altitude,
          ts: pos.timestamp,
        });
        setManualLat(pos.coords.latitude.toFixed(6));
        setManualLon(pos.coords.longitude.toFixed(6));
        setStatus('Live coordinate fix captured locally.');
      },
      (err) => {
        setStatus(`Location unavailable (${err.message}). You can still inspect coordinates manually below.`);
      },
      {enableHighAccuracy: true, timeout: 10000}
    );
  };

  const validManual = validateLatLon(Number(manualLat), Number(manualLon));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={requestGps} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Read Device Location</button>
            <span className="text-slate-600 dark:text-slate-300">{status}</span>
          </div>
          {coords && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Latitude</div><div className="font-bold text-base">{coords.lat.toFixed(6)}°</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Longitude</div><div className="font-bold text-base">{coords.lon.toFixed(6)}°</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Accuracy</div><div className="font-bold text-base">±{coords.accuracy} m</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Altitude / Time</div><div className="font-bold">{coords.altitude !== null ? `${coords.altitude.toFixed(1)} m` : 'N/A'} · {new Date(coords.ts).toLocaleTimeString()}</div></div>
            </div>
          )}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-bold">Manual Coordinate Inspector</div>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="any" value={manualLat} onChange={(e) => setManualLat(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" step="any" value={manualLon} onChange={(e) => setManualLon(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            {validManual.ok ? (
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">
                {decimalToDmsParts(Number(manualLat), true).formatted} · {decimalToDmsParts(Number(manualLon), false).formatted}
              </div>
            ) : (
              <div className="text-rose-600">{validManual.error}</div>
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #553 Coordinate Format Converter
const CoordinateFormatConverterB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ddLat, setDdLat] = useState('40.7128');
  const [ddLon, setDdLon] = useState('-74.0060');
  const [dmsDeg, setDmsDeg] = useState('40');
  const [dmsMin, setDmsMin] = useState('42');
  const [dmsSec, setDmsSec] = useState('46.08');
  const [dmsDir, setDmsDir] = useState<'N' | 'S' | 'E' | 'W'>('N');
  const [ddmDeg, setDdmDeg] = useState('40');
  const [ddmMin, setDdmMin] = useState('42.768');
  const [ddmDir, setDdmDir] = useState<'N' | 'S' | 'E' | 'W'>('N');

  const valid = validateLatLon(Number(ddLat), Number(ddLon));
  const dmsFromInput = dmsToDecimal(Number(dmsDeg), Number(dmsMin), Number(dmsSec), dmsDir);
  const ddmFromInput = ddmToDecimal(Number(ddmDeg), Number(ddmMin), ddmDir);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Decimal Degrees (DD) → DMS & DDM</h3>
          <div className="grid grid-cols-2 gap-3">
            <label>Latitude (−90 to +90)<input type="number" step="any" value={ddLat} onChange={(e) => setDdLat(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Longitude (−180 to +180)<input type="number" step="any" value={ddLon} onChange={(e) => setDdLon(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {valid.ok ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 font-sans">Degrees Minutes Seconds (DMS)</div>
                <div className="font-bold mt-1">{decimalToDmsParts(Number(ddLat), true).formatted}</div>
                <div className="font-bold">{decimalToDmsParts(Number(ddLon), false).formatted}</div>
              </div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 font-sans">Degrees Decimal Minutes (DDM)</div>
                <div className="font-bold mt-1">{decimalToDdmParts(Number(ddLat), true).formatted}</div>
                <div className="font-bold">{decimalToDdmParts(Number(ddLon), false).formatted}</div>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{valid.error}</div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">DMS → Decimal Degrees</h3>
            <div className="grid grid-cols-4 gap-2 font-mono">
              <input type="number" value={dmsDeg} onChange={(e) => setDmsDeg(e.target.value)} placeholder="Deg" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" value={dmsMin} onChange={(e) => setDmsMin(e.target.value)} placeholder="Min" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" step="any" value={dmsSec} onChange={(e) => setDmsSec(e.target.value)} placeholder="Sec" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={dmsDir} onChange={(e) => setDmsDir(e.target.value as 'N' | 'S' | 'E' | 'W')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>N</option><option>S</option><option>E</option><option>W</option></select>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">
              {dmsFromInput.ok ? <strong>{dmsFromInput.value}°</strong> : <span className="text-rose-600 font-sans">{dmsFromInput.error}</span>}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">DDM → Decimal Degrees</h3>
            <div className="grid grid-cols-3 gap-2 font-mono">
              <input type="number" value={ddmDeg} onChange={(e) => setDdmDeg(e.target.value)} placeholder="Deg" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" step="any" value={ddmMin} onChange={(e) => setDdmMin(e.target.value)} placeholder="Dec Min" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={ddmDir} onChange={(e) => setDdmDir(e.target.value as 'N' | 'S' | 'E' | 'W')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>N</option><option>S</option><option>E</option><option>W</option></select>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">
              {ddmFromInput.ok ? <strong>{ddmFromInput.value}°</strong> : <span className="text-rose-600 font-sans">{ddmFromInput.error}</span>}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #554 Compass Viewer
const CompassViewerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [heading, setHeading] = useState<number | null>(null);
  const [active, setActive] = useState(false);
  const [sensorStatus, setSensorStatus] = useState('Sensor inactive. Click "Activate Compass Sensor" on a mobile device with a magnetometer.');

  useEffect(() => {
    if (!active) return;
    const handler = (e: DeviceOrientationEvent) => {
      const webkitHeading = (e as DeviceOrientationEvent & {webkitCompassHeading?: number}).webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        setHeading(webkitHeading);
        setSensorStatus('Receiving magnetometer heading (iOS webkitCompassHeading).');
      } else if (typeof e.alpha === 'number' && Number.isFinite(e.alpha)) {
        setHeading((360 - e.alpha) % 360);
        setSensorStatus(e.absolute ? 'Receiving absolute orientation heading.' : 'Receiving relative orientation alpha (may drift without absolute magnetometer).');
      } else {
        setSensorStatus('Orientation event fired without heading values (hardware compass unavailable on this device).');
      }
    };
    window.addEventListener('deviceorientation', handler);
    return () => window.removeEventListener('deviceorientation', handler);
  }, [active]);

  const activate = async () => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setSensorStatus('DeviceOrientation API is unavailable in this browser.');
      return;
    }
    const reqPerm = (DeviceOrientationEvent as unknown as {requestPermission?: () => Promise<'granted' | 'denied'>}).requestPermission;
    if (typeof reqPerm === 'function') {
      try {
        const res = await reqPerm();
        if (res !== 'granted') {
          setSensorStatus('Motion/orientation sensor permission denied.');
          return;
        }
      } catch (e) {
        setSensorStatus(e instanceof Error ? e.message : 'Compass permission prompt failed.');
        return;
      }
    }
    setActive(true);
    setSensorStatus('Listening for device orientation sensor... (Desktop browsers without magnetometers will remain idle)');
  };

  const cardinal = (deg: number) => {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(deg / 45) % 8];
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <TravelNotice text="Hardware magnetometer access varies by device and browser. Desktop PCs generally lack compass sensors and will show unavailable/idle instead of simulating readings." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4">
          <button type="button" onClick={activate} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {active ? 'Compass Listener Active' : 'Activate Compass Sensor'}
          </button>
          <div className="mx-auto w-36 h-36 rounded-full border-4 border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center font-mono">
            {heading !== null ? (
              <>
                <div className="text-3xl font-bold text-blue-600">{Math.round(heading)}°</div>
                <div className="text-sm font-bold">{cardinal(heading)}</div>
              </>
            ) : (
              <div className="text-slate-400 px-3 font-sans">No Heading</div>
            )}
          </div>
          <div className="text-slate-600 dark:text-slate-300">{sensorStatus}</div>
        </div>
      </div>
    </ToolShell>
  );
};

// #555 Travel Distance Estimator
const TravelDistanceEstimatorB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [method, setMethod] = useState<'haversine' | 'spherical_cosines'>('haversine');
  const [waypoints, setWaypoints] = useState([
    {label: 'New York', lat: 40.7128, lon: -74.006},
    {label: 'Reykjavik', lat: 64.1466, lon: -21.9426},
    {label: 'London', lat: 51.5074, lon: -0.1278},
  ]);

  const res = calcMultiWaypointRoute(waypoints, method);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <TravelNotice text="Multi-leg great-circle estimator (point-to-point sphere arc distance, not road/flight airway mileage)." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <label className="block max-w-xs">Spherical Formula
            <select value={method} onChange={(e) => setMethod(e.target.value as 'haversine' | 'spherical_cosines')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="haversine">Haversine Formula</option>
              <option value="spherical_cosines">Spherical Law of Cosines</option>
            </select>
          </label>
          {waypoints.map((w, idx) => (
            <div key={idx} className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-center">
              <input value={w.label} onChange={(e) => setWaypoints((p) => p.map((x, i) => (i === idx ? {...x, label: e.target.value} : x)))} placeholder="Waypoint" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" step="any" value={w.lat} onChange={(e) => setWaypoints((p) => p.map((x, i) => (i === idx ? {...x, lat: Number(e.target.value)} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" step="any" value={w.lon} onChange={(e) => setWaypoints((p) => p.map((x, i) => (i === idx ? {...x, lon: Number(e.target.value)} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" disabled={waypoints.length <= 2} onClick={() => setWaypoints((p) => p.filter((_, i) => i !== idx))} className="text-rose-600 text-left disabled:opacity-40">Remove</button>
            </div>
          ))}
          <button type="button" onClick={() => setWaypoints((p) => [...p, {label: `Stop ${p.length + 1}`, lat: 48.8566, lon: 2.3522}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Waypoint</button>
          {res.ok ? (
            <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1.5">
              <div className="text-lg font-bold text-blue-600">Cumulative Total: {res.totalKm.toLocaleString()} km ({res.totalMiles.toLocaleString()} mi)</div>
              {res.legs.map((l, i) => (
                <div key={i}>Leg {i + 1}: {l.from} → {l.to}: <strong>{l.km} km</strong> ({l.miles} mi)</div>
              ))}
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// Shared Travel Store Types
export interface TripItineraryItem {
  id: string;
  kind: 'b6_trip_itinerary';
  tripName: string;
  dateYmd: string;
  timeEst: string;
  activity: string;
  place: string;
  transport: string;
  notes: string;
  orderIdx: number;
}

export interface TripBudgetDoc {
  id: string;
  kind: 'b6_trip_budget';
  tripName: string;
  currency: string;
  caps: Record<'Transport' | 'Accommodation' | 'Food' | 'Activities' | 'Shopping' | 'Other', number>;
}

export interface TravelExpenseItem {
  id: string;
  kind: 'b6_travel_expense';
  tripName: string;
  dateYmd: string;
  location: string;
  category: 'Transport' | 'Accommodation' | 'Food' | 'Activities' | 'Shopping' | 'Other';
  amount: string;
  currency: string;
  description: string;
}

export interface PackingListItem {
  id: string;
  kind: 'b6_packing_list';
  category: 'Clothing' | 'Electronics' | 'Documents' | 'Toiletries' | 'Other';
  name: string;
  qty: number;
  weightKg: number;
  packed: boolean;
}

// #556 Trip Itinerary Builder
const TripItineraryBuilderB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<TripItineraryItem[]>([]);
  const [tripName, setTripName] = useState('Kyoto & Tokyo Trip');
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [timeEst, setTimeEst] = useState('09:30');
  const [activity, setActivity] = useState('');
  const [place, setPlace] = useState('');
  const [transport, setTransport] = useState('Train');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<TripItineraryItem>('toolState').then((all) =>
      setItems(all.filter((x) => x.kind === 'b6_trip_itinerary').sort((a, b) => a.orderIdx - b.orderIdx || a.dateYmd.localeCompare(b.dateYmd)))
    );
  }, []);

  const addStop = async () => {
    if (!activity.trim()) return;
    const it: TripItineraryItem = {
      id: newUid('itin'),
      kind: 'b6_trip_itinerary',
      tripName: tripName.trim() || 'Trip',
      dateYmd,
      timeEst,
      activity: activity.trim(),
      place: place.trim(),
      transport: transport.trim(),
      notes: notes.trim(),
      orderIdx: items.length,
    };
    await dbPut('toolState', it);
    setItems((p) => [...p, it]);
    setActivity('');
    setPlace('');
    setNotes('');
  };

  const swap = async (idx: number, dir: -1 | 1) => {
    const tgt = idx + dir;
    if (tgt < 0 || tgt >= items.length) return;
    const next = [...items];
    const tmp = next[idx];
    next[idx] = next[tgt];
    next[tgt] = tmp;
    const updated = next.map((x, i) => ({...x, orderIdx: i}));
    setItems(updated);
    for (const u of updated) await dbPut('toolState', u);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input value={tripName} onChange={(e) => setTripName(e.target.value)} placeholder="Trip name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="time" value={timeEst} onChange={(e) => setTimeEst(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={transport} onChange={(e) => setTransport(e.target.value)} placeholder="Transport (Train/Walk)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={activity} onChange={(e) => setActivity(e.target.value)} placeholder="Activity (e.g. Museum visit)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Place / Address" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes / booking ref" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={addStop} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Add Itinerary Item</button>
            <button type="button" onClick={() => downloadText(items.map((x) => `${x.dateYmd} ${x.timeEst} [${x.tripName}] ${x.activity} @ ${x.place} (${x.transport}) ${x.notes}`).join('\n'), 'itinerary.txt')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export TXT</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(items, null, 2), 'itinerary.json', 'application/json')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export JSON</button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {items.map((it, idx) => (
            <div key={it.id} className="p-3 flex justify-between items-center gap-2">
              <div>
                <span className="font-mono text-blue-600 font-bold">{it.dateYmd} {it.timeEst}</span> · <strong>{it.activity}</strong> {it.place ? `@ ${it.place}` : ''} <span className="text-slate-500">({it.transport})</span>
                {it.notes && <div className="text-slate-500">{it.notes}</div>}
              </div>
              <div className="flex gap-1">
                <button type="button" onClick={() => swap(idx, -1)} className="p-1 rounded border border-slate-300 dark:border-slate-700"><ArrowUp className="w-3 h-3" /></button>
                <button type="button" onClick={() => swap(idx, 1)} className="p-1 rounded border border-slate-300 dark:border-slate-700"><ArrowDown className="w-3 h-3" /></button>
                <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="p-1 text-rose-600"><Trash2 className="w-3 h-3" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #557 Trip Budget Planner
const TRIP_CATS = ['Transport', 'Accommodation', 'Food', 'Activities', 'Shopping', 'Other'] as const;

const TripBudgetPlannerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [tripName, setTripName] = useState('Summer Trip');
  const [currency, setCurrency] = useState('$');
  const [caps, setCaps] = useState<TripBudgetDoc['caps']>({
    Transport: 500,
    Accommodation: 800,
    Food: 400,
    Activities: 250,
    Shopping: 150,
    Other: 100,
  });
  const [expenses, setExpenses] = useState<TravelExpenseItem[]>([]);

  useEffect(() => {
    dbGetById<TripBudgetDoc>('toolState', 'b6_trip_budget_main').then((b) => {
      if (b) {
        setTripName(b.tripName);
        setCurrency(b.currency);
        setCaps(b.caps);
      }
    });
    dbGetAll<TravelExpenseItem>('toolState').then((all) => setExpenses(all.filter((x) => x.kind === 'b6_travel_expense')));
  }, []);

  const saveCap = (nextCaps: TripBudgetDoc['caps'], nextName = tripName, nextCur = currency) => {
    setCaps(nextCaps);
    void dbPut('toolState', {id: 'b6_trip_budget_main', kind: 'b6_trip_budget', tripName: nextName, currency: nextCur, caps: nextCaps});
  };

  const spentByCat = TRIP_CATS.reduce((acc, c) => {
    acc[c] = expenses.filter((e) => e.category === c).reduce((s, e) => s + (Number(e.amount) || 0), 0);
    return acc;
  }, {} as Record<typeof TRIP_CATS[number], number>);

  const totalCap = TRIP_CATS.reduce((s, c) => s + (caps[c] || 0), 0);
  const totalSpent = TRIP_CATS.reduce((s, c) => s + spentByCat[c], 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="flex gap-2">
              <input value={tripName} onChange={(e) => { setTripName(e.target.value); saveCap(caps, e.target.value, currency); }} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
              <input value={currency} onChange={(e) => { setCurrency(e.target.value); saveCap(caps, tripName, e.target.value); }} className="w-16 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            {onOpenTool && (
              <button type="button" onClick={() => onOpenTool('b6-558-travel-expense-tracker')} className="text-blue-600 hover:underline font-medium">
                Log Travel Expenses (#558) →
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Planned Cap</div><div className="text-lg font-bold">{currency}{totalCap.toFixed(2)}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Logged Spent (#558)</div><div className="text-lg font-bold text-blue-600">{currency}{totalSpent.toFixed(2)}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Remaining</div><div className={`text-lg font-bold ${totalCap - totalSpent < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{currency}{(totalCap - totalSpent).toFixed(2)}</div></div>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {TRIP_CATS.map((c) => {
              const cap = caps[c] || 0;
              const spent = spentByCat[c];
              return (
                <div key={c} className="py-2.5 grid grid-cols-3 gap-2 items-center font-mono">
                  <strong className="font-sans">{c}</strong>
                  <input type="number" value={cap} onChange={(e) => saveCap({...caps, [c]: Math.max(0, Number(e.target.value) || 0)})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <span className={spent > cap ? 'text-rose-600 font-bold' : ''}>Spent: {currency}{spent.toFixed(2)} / Rem: {currency}{(cap - spent).toFixed(2)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #558 Travel Expense Tracker
const TravelExpenseTrackerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [expenses, setExpenses] = useState<TravelExpenseItem[]>([]);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<TravelExpenseItem['category']>('Food');
  const [amount, setAmount] = useState('24.50');
  const [currency, setCurrency] = useState('$');
  const [description, setDescription] = useState('');

  useEffect(() => {
    dbGetAll<TravelExpenseItem>('toolState').then((all) => setExpenses(all.filter((x) => x.kind === 'b6_travel_expense')));
  }, []);

  const total = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="font-mono text-lg font-bold text-blue-600">Total Travel Spend (synced to Trip Budget #557): {currency}{total.toFixed(2)}</div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={category} onChange={(e) => setCategory(e.target.value as TravelExpenseItem['category'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {TRIP_CATS.map((c) => <option key={c}>{c}</option>)}
            </select>
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button
              type="button"
              onClick={async () => {
                if (!description.trim() && !location.trim()) return;
                const it: TravelExpenseItem = {
                  id: newUid('texp'),
                  kind: 'b6_travel_expense',
                  tripName: 'Main Trip',
                  dateYmd,
                  location: location.trim(),
                  category,
                  amount: String(Math.max(0, Number(amount) || 0).toFixed(2)),
                  currency,
                  description: description.trim() || category,
                };
                await dbPut('toolState', it);
                setExpenses((p) => [it, ...p]);
                setDescription('');
              }}
              className="h-9 px-3 rounded bg-blue-600 text-white font-semibold"
            >
              Log Expense
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {expenses.map((e) => (
              <div key={e.id} className="py-2 flex justify-between items-center">
                <span><strong className="font-mono">{e.dateYmd}</strong> · [{e.category}] <strong>{e.description}</strong> {e.location ? `(${e.location})` : ''} · <strong className="font-mono">{e.currency}{e.amount}</strong></span>
                <button type="button" onClick={async () => { await dbDelete('toolState', e.id); setExpenses((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-600">Del</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #559 Travel Packing Checklist
const TravelPackingChecklistB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<PackingListItem[]>([]);
  const [category, setCategory] = useState<PackingListItem['category']>('Clothing');
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [weightKg, setWeightKg] = useState('0.4');

  useEffect(() => {
    dbGetAll<PackingListItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b6_packing_list')));
  }, []);

  const addTemplate = async (preset: 'Weekend' | 'International' | 'Work') => {
    const map: Record<typeof preset, Array<[PackingListItem['category'], string, number, number]>> = {
      Weekend: [['Clothing', 'T-Shirts & Socks', 3, 0.9], ['Electronics', 'USB-C Charger', 1, 0.2], ['Toiletries', 'Travel Wash Bag', 1, 0.5]],
      International: [['Documents', 'Passport & Boarding Pass', 1, 0.1], ['Electronics', 'Universal Power Adapter', 1, 0.2], ['Documents', 'Travel Insurance Copy', 1, 0.05]],
      Work: [['Electronics', 'Laptop & Sleeve', 1, 1.8], ['Clothing', 'Formal Shirt', 2, 0.6], ['Other', 'Badge & Notebook', 1, 0.3]],
    };
    const added: PackingListItem[] = [];
    for (const [cat, lbl, q, w] of map[preset]) {
      const it: PackingListItem = {id: newUid('pck'), kind: 'b6_packing_list', category: cat, name: lbl, qty: q, weightKg: w, packed: false};
      await dbPut('toolState', it);
      added.push(it);
    }
    setItems((p) => [...added, ...p]);
  };

  const packedCount = items.filter((i) => i.packed).length;
  const totalWeight = items.reduce((s, i) => s + i.qty * i.weightKg, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <span className="font-mono font-bold">Packed {packedCount}/{items.length} · Est. Weight {totalWeight.toFixed(2)} kg</span>
            <div className="flex gap-1.5">
              {(['Weekend', 'International', 'Work'] as const).map((t) => (
                <button key={t} type="button" onClick={() => addTemplate(t)} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 font-medium">+ {t} Kit</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <select value={category} onChange={(e) => setCategory(e.target.value as PackingListItem['category'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Clothing</option><option>Electronics</option><option>Documents</option><option>Toiletries</option><option>Other</option>
            </select>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Item name" className="col-span-2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1">
              <input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} title="Qty" className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" step="0.1" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} title="Weight kg" className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <button
              type="button"
              onClick={async () => {
                if (!name.trim()) return;
                const it: PackingListItem = {id: newUid('pck'), kind: 'b6_packing_list', category, name: name.trim(), qty: Math.max(1, Number(qty) || 1), weightKg: Math.max(0, Number(weightKg) || 0), packed: false};
                await dbPut('toolState', it);
                setItems((p) => [it, ...p]);
                setName('');
              }}
              className="h-9 px-3 rounded bg-blue-600 text-white font-semibold"
            >
              Add Item
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((it) => (
              <div key={it.id} className="py-2 flex justify-between items-center">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={it.packed} onChange={async () => { const u = {...it, packed: !it.packed}; await dbPut('toolState', u); setItems((p) => p.map((x) => (x.id === u.id ? u : x))); }} />
                  <span className={it.packed ? 'line-through text-slate-400' : ''}><strong>[{it.category}]</strong> {it.qty}× {it.name} <span className="font-mono text-slate-500">({(it.qty * it.weightKg).toFixed(2)} kg)</span></span>
                </label>
                <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600">Remove</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #560 Luggage Weight Calculator
const LuggageWeightCalcB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [allowanceKg, setAllowanceKg] = useState('23');
  const [rows, setRows] = useState([
    {name: 'Empty Suitcase', weightKg: 3.6},
    {name: 'Apparel & Shoes', weightKg: 9.2},
    {name: 'Electronics & Toiletries', weightKg: 4.5},
  ]);
  const [savedPack, setSavedPack] = useState<PackingListItem[]>([]);

  useEffect(() => {
    dbGetAll<PackingListItem>('toolState').then((all) => setSavedPack(all.filter((x) => x.kind === 'b6_packing_list')));
  }, []);

  const totalKg = rows.reduce((s, r) => s + Math.max(0, Number(r.weightKg) || 0), 0);
  const remKg = Number(allowanceKg) - totalKg;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <TravelNotice text="Enter your ticket's specific airline baggage weight limit; airline allowances vary by fare class and route." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <label>Airline Allowance (kg)<input type="number" step="0.5" value={allowanceKg} onChange={(e) => setAllowanceKg(e.target.value)} className="w-24 h-8 px-2 ml-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            {savedPack.length > 0 && (
              <button type="button" onClick={() => setRows(savedPack.map((s) => ({name: `${s.qty}× ${s.name}`, weightKg: Number((s.qty * s.weightKg).toFixed(2))})))} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">
                Import Packing List (#559)
              </button>
            )}
          </div>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-3 gap-2">
              <input value={r.name} onChange={(e) => setRows((p) => p.map((x, idx) => (idx === i ? {...x, name: e.target.value} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" step="0.1" value={r.weightKg} onChange={(e) => setRows((p) => p.map((x, idx) => (idx === i ? {...x, weightKg: Number(e.target.value)} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          ))}
          <button type="button" onClick={() => setRows((p) => [...p, {name: 'Extra Bag Item', weightKg: 1.0}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Item</button>
          <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono flex flex-wrap justify-between gap-2">
            <span>Total Weight: <strong>{totalKg.toFixed(2)} kg</strong> ({(totalKg * 2.20462).toFixed(1)} lb)</span>
            <span className={remKg < 0 ? 'text-rose-600 font-bold' : 'text-emerald-600 font-bold'}>
              {remKg < 0 ? `Overweight by ${Math.abs(remKg).toFixed(2)} kg` : `Remaining Allowance: ${remKg.toFixed(2)} kg`}
            </span>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #561 Flight Duration Calculator
const FlightDurationCalcB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [depDate, setDepDate] = useState('2026-06-15');
  const [depTime, setDepTime] = useState('18:30');
  const [depTz, setDepTz] = useState('America/New_York');
  const [arrDate, setArrDate] = useState('2026-06-16');
  const [arrTime, setArrTime] = useState('06:45');
  const [arrTz, setArrTz] = useState('Europe/London');

  const res = calcFlightDuration({depDate, depTime, depTz, arrDate, arrTime, arrTz});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <TravelNotice text="Calculates exact scheduled elapsed time from your entered departure/arrival dates and IANA time zones (DST & date-line safe). Does not query live airline radar." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="font-bold">Departure</div>
              <input type="date" value={depDate} onChange={(e) => setDepDate(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="time" value={depTime} onChange={(e) => setDepTime(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={depTz} onChange={(e) => setDepTz(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {IANA_TZS.map((tz) => <option key={tz}>{tz}</option>)}
              </select>
            </div>
            <div className="space-y-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="font-bold">Arrival</div>
              <input type="date" value={arrDate} onChange={(e) => setArrDate(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="time" value={arrTime} onChange={(e) => setArrTime(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={arrTz} onChange={(e) => setArrTz(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {IANA_TZS.map((tz) => <option key={tz}>{tz}</option>)}
              </select>
            </div>
          </div>
          {res.ok ? (
            <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono">
              <div className="text-2xl font-bold text-blue-600">{res.formatted} ({res.durationMinutes} min)</div>
              <div className="text-slate-500 mt-1">Timezone offset shift: {res.tzOffsetDiffHours >= 0 ? '+' : ''}{res.tzOffsetDiffHours} hours</div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #562 Travel Time Zone Planner
const TravelTimezonePlannerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [timeHm, setTimeHm] = useState('14:00');
  const [origTz, setOrigTz] = useState('America/New_York');
  const [destTz, setDestTz] = useState('Asia/Tokyo');
  const res = compareTravelTimeZones(dateYmd, timeHm, origTz, destTz);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Origin Time<input type="time" value={timeHm} onChange={(e) => setTimeHm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Origin TZ<select value={origTz} onChange={(e) => setOrigTz(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{IANA_TZS.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label>Dest TZ<select value={destTz} onChange={(e) => setDestTz(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{IANA_TZS.map((t) => <option key={t}>{t}</option>)}</select></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Origin ({origTz})</div><div className="font-bold mt-1">{res.origFormatted}</div></div>
            <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30"><div className="text-slate-500 font-sans">Destination ({destTz})</div><div className="font-bold text-blue-600 mt-1">{res.destFormatted}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">DST-Aware Difference</div><div className="font-bold mt-1">{res.diffHours >= 0 ? '+' : ''}{res.diffHours} hrs</div><div className="font-sans text-slate-500">{res.dayShiftNote}</div></div>
          </div>
        ) : (
          <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// #563 Currency Travel Calculator (HYBRID: Manual offline rate + explicit online fetch)
const CurrencyTravelCalcB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [amount, setAmount] = useState('100');
  const [fromCur, setFromCur] = useState('USD');
  const [toCur, setToCur] = useState('EUR');
  const [manualRate, setManualRate] = useState('0.92');
  const [rateMeta, setRateMeta] = useState('User-entered offline rate (never assumed live)');

  const res = convertTravelCurrency(amount, manualRate);

  const fetchLive = async () => {
    setRateMeta('Fetching ECB rate from Frankfurter...');
    try {
      const r = await fetchWithTimeout(`https://api.frankfurter.app/latest?from=${fromCur}&to=${toCur}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const json = await r.json();
      const val = json.rates?.[toCur];
      if (typeof val !== 'number') throw new Error('Currency pair unavailable');
      setManualRate(String(val));
      setRateMeta(`Live ECB rate (${json.date}) via Frankfurter API`);
    } catch (e) {
      setRateMeta(e instanceof Error ? `Offline/Error: ${e.message}. Using manual rate above.` : 'Fetch failed; enter your card/exchange rate manually.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <TravelNotice text="Works offline using your entered exchange rate or bank conversion rate. Click 'Fetch Live ECB Rate' only when online to update from Frankfurter." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label>Amount<input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>From<select value={fromCur} onChange={(e) => setFromCur(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">{['USD', 'EUR', 'GBP', 'JPY', 'INR', 'CAD', 'AUD', 'CHF'].map((c) => <option key={c}>{c}</option>)}</select></label>
            <label>To<select value={toCur} onChange={(e) => setToCur(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">{['EUR', 'USD', 'GBP', 'JPY', 'INR', 'CAD', 'AUD', 'CHF'].map((c) => <option key={c}>{c}</option>)}</select></label>
            <label>Rate (1 {fromCur} = ? {toCur})<input type="number" step="0.0001" value={manualRate} onChange={(e) => { setManualRate(e.target.value); setRateMeta('User-entered manual rate'); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="flex items-end"><button type="button" onClick={fetchLive} className="w-full h-9 rounded bg-blue-600 text-white font-semibold">Fetch Live ECB Rate</button></div>
          </div>
          {res.ok ? (
            <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div className="text-2xl font-bold text-blue-600">{amount} {fromCur} = {res.converted} {toCur}</div>
              <div>Inverse: 1 {toCur} = {res.inverseRate} {fromCur} · <span className="font-sans text-slate-500">{rateMeta}</span></div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #564 Travel Checklist Manager
export interface TravelChecklistTask {
  id: string;
  kind: 'b6_travel_checklist';
  phase: 'Pre-Travel' | 'Departure Day' | 'During Trip';
  task: string;
  dueYmd: string;
  done: boolean;
}

const TravelChecklistManagerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tasks, setTasks] = useState<TravelChecklistTask[]>([]);
  const [phase, setPhase] = useState<TravelChecklistTask['phase']>('Pre-Travel');
  const [task, setTask] = useState('');
  const [dueYmd, setDueYmd] = useState(todayYmd);

  useEffect(() => {
    dbGetAll<TravelChecklistTask>('toolState').then((all) => setTasks(all.filter((x) => x.kind === 'b6_travel_checklist')));
  }, []);

  const loadTemplate = async () => {
    const defs: Array<[TravelChecklistTask['phase'], string]> = [
      ['Pre-Travel', 'Notify bank / enable international card access'],
      ['Pre-Travel', 'Download offline maps & save boarding passes'],
      ['Departure Day', 'Verify passport, keys, and phone charger'],
    ];
    const added: TravelChecklistTask[] = [];
    for (const [ph, txt] of defs) {
      const it: TravelChecklistTask = {id: newUid('tchk'), kind: 'b6_travel_checklist', phase: ph, task: txt, dueYmd, done: false};
      await dbPut('toolState', it);
      added.push(it);
    }
    setTasks((p) => [...added, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <span className="font-bold text-sm">Completed {tasks.filter((t) => t.done).length}/{tasks.length}</span>
          <button type="button" onClick={loadTemplate} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Essential Travel Tasks</button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <select value={phase} onChange={(e) => setPhase(e.target.value as TravelChecklistTask['phase'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option>Pre-Travel</option><option>Departure Day</option><option>During Trip</option>
          </select>
          <input value={task} onChange={(e) => setTask(e.target.value)} placeholder="Travel task" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={dueYmd} onChange={(e) => setDueYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button
            type="button"
            onClick={async () => {
              if (!task.trim()) return;
              const it: TravelChecklistTask = {id: newUid('tchk'), kind: 'b6_travel_checklist', phase, task: task.trim(), dueYmd, done: false};
              await dbPut('toolState', it);
              setTasks((p) => [it, ...p]);
              setTask('');
            }}
            className="h-9 px-3 rounded bg-blue-600 text-white font-semibold"
          >
            Add Task
          </button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {tasks.map((t) => (
            <div key={t.id} className="py-2 flex justify-between items-center">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={t.done} onChange={async () => { const u = {...t, done: !t.done}; await dbPut('toolState', u); setTasks((p) => p.map((x) => (x.id === u.id ? u : x))); }} />
                <span className={t.done ? 'line-through text-slate-400' : ''}><strong>[{t.phase}]</strong> {t.task} <span className="font-mono text-slate-400">({t.dueYmd})</span></span>
              </label>
              <button type="button" onClick={async () => { await dbDelete('toolState', t.id); setTasks((p) => p.filter((x) => x.id !== t.id)); }} className="text-rose-600">Del</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #565 Passport Expiry Calculator
const PassportExpiryCalcB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [expiryYmd, setExpiryYmd] = useState('2028-08-15');
  const [bufferMonths, setBufferMonths] = useState('6');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    dbGetById<{id: string; expiryYmd: string; bufferMonths: number}>('toolState', 'b6_passport_reminder').then((d) => {
      if (d?.expiryYmd) {
        setExpiryYmd(d.expiryYmd);
        setBufferMonths(String(d.bufferMonths || 6));
      }
    });
  }, []);

  const res = calcPassportValidityCountdown(expiryYmd, todayYmd(), Number(bufferMonths));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <TravelNotice text="Destination passport validity requirements vary (3 vs 6 months past departure or return date, blank page rules). Always confirm official destination immigration guidance." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <label>Passport Expiration Date<input type="date" value={expiryYmd} onChange={(e) => setExpiryYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Renewal Buffer (months)<input type="number" min={0} max={24} value={bufferMonths} onChange={(e) => setBufferMonths(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button
              type="button"
              onClick={async () => {
                await dbPut('toolState', {id: 'b6_passport_reminder', expiryYmd, bufferMonths: Number(bufferMonths) || 6});
                setSavedMsg('Saved passport reminder locally.');
              }}
              className="h-9 px-3 rounded bg-blue-600 text-white font-semibold"
            >
              Save Reminder Locally
            </button>
          </div>
          {savedMsg && <div className="text-emerald-600">{savedMsg}</div>}
          {res.ok ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Days Remaining</div><div className={`text-xl font-bold ${res.isExpired ? 'text-rose-600' : 'text-blue-600'}`}>{res.daysRemaining} days</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Renew By ({bufferMonths}m buffer)</div><div className="text-xl font-bold">{res.recommendedRenewBeforeYmd}</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Buffer Alert</div><div className={`font-bold ${res.withinBufferWindow ? 'text-amber-600' : 'text-emerald-600'}`}>{res.withinBufferWindow ? 'Inside renewal window' : 'Outside buffer window'}</div></div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #566 Visa Document Checklist
interface VisaDocItem {
  id: string;
  kind: 'b6_visa_checklist';
  destination: string;
  purpose: string;
  docName: string;
  notes: string;
  ready: boolean;
}

const VisaDocChecklistB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [docs, setDocs] = useState<VisaDocItem[]>([]);
  const [destination, setDestination] = useState('Japan');
  const [purpose, setPurpose] = useState('Tourism');
  const [docName, setDocName] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<VisaDocItem>('toolState').then((all) => setDocs(all.filter((x) => x.kind === 'b6_visa_checklist')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <TravelNotice text="Offline user-authored checklist ONLY — does NOT represent verified embassy or legal immigration advice. Confirm requirements directly with official consulate portals." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Destination country" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Purpose (Tourism/Work)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="Required document" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button
                type="button"
                onClick={async () => {
                  if (!docName.trim()) return;
                  const it: VisaDocItem = {id: newUid('vdoc'), kind: 'b6_visa_checklist', destination: destination.trim(), purpose: purpose.trim(), docName: docName.trim(), notes: notes.trim(), ready: false};
                  await dbPut('toolState', it);
                  setDocs((p) => [it, ...p]);
                  setDocName('');
                  setNotes('');
                }}
                className="h-9 px-3 rounded bg-blue-600 text-white font-semibold"
              >
                Add
              </button>
            </div>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {docs.map((d) => (
              <div key={d.id} className="py-2 flex justify-between items-center">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={d.ready} onChange={async () => { const u = {...d, ready: !d.ready}; await dbPut('toolState', u); setDocs((p) => p.map((x) => (x.id === u.id ? u : x))); }} />
                  <span className={d.ready ? 'line-through text-slate-400' : ''}><strong>[{d.destination} · {d.purpose}]</strong> {d.docName} {d.notes ? `— ${d.notes}` : ''}</span>
                </label>
                <button type="button" onClick={async () => { await dbDelete('toolState', d.id); setDocs((p) => p.filter((x) => x.id !== d.id)); }} className="text-rose-600">Del</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #567 Travel Document Organiser
export interface StoredTravelDoc {
  id: string;
  kind: 'b6_travel_doc';
  name: string;
  docType: 'Flight Ticket' | 'Hotel Voucher' | 'Insurance' | 'ID / Visa' | 'Other';
  expiryYmd: string;
  notes: string;
  fileName?: string;
}

const TravelDocOrganiserB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [docs, setDocs] = useState<StoredTravelDoc[]>([]);
  const [name, setName] = useState('');
  const [docType, setDocType] = useState<StoredTravelDoc['docType']>('Flight Ticket');
  const [expiryYmd, setExpiryYmd] = useState('');
  const [notes, setNotes] = useState('');
  const [fileName, setFileName] = useState('');

  useEffect(() => {
    dbGetAll<StoredTravelDoc>('toolState').then((all) => setDocs(all.filter((x) => x.kind === 'b6_travel_doc')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <TravelNotice text="Security note: Travel records and reference metadata stay strictly locally in browser IndexedDB. Avoid storing unencrypted sensitive passport scans on shared/public computers." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Document title / Booking #" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={docType} onChange={(e) => setDocType(e.target.value as StoredTravelDoc['docType'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Flight Ticket</option><option>Hotel Voucher</option><option>Insurance</option><option>ID / Visa</option><option>Other</option>
            </select>
            <input type="date" value={expiryYmd} onChange={(e) => setExpiryYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="file" onChange={(e) => setFileName(e.target.files?.[0]?.name || '')} className="text-xs file:mr-2 file:py-1.5 file:px-2 file:rounded file:border-0 file:bg-slate-200 dark:file:bg-slate-800" />
          </div>
          <div className="flex gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Confirmation code, policy phone, notes..." className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={async () => {
                if (!name.trim()) return;
                const it: StoredTravelDoc = {id: newUid('tdoc'), kind: 'b6_travel_doc', name: name.trim(), docType, expiryYmd, notes: notes.trim(), fileName: fileName || undefined};
                await dbPut('toolState', it);
                setDocs((p) => [it, ...p]);
                setName('');
                setNotes('');
                setFileName('');
              }}
              className="h-9 px-4 rounded bg-blue-600 text-white font-semibold"
            >
              Save Record
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {docs.map((d) => (
              <div key={d.id} className="py-2 flex justify-between items-center">
                <span><strong>[{d.docType}] {d.name}</strong> {d.expiryYmd ? `· Exp ${d.expiryYmd}` : ''} {d.fileName ? `· File: ${d.fileName}` : ''} {d.notes ? `· ${d.notes}` : ''}</span>
                <button type="button" onClick={async () => { await dbDelete('toolState', d.id); setDocs((p) => p.filter((x) => x.id !== d.id)); }} className="text-rose-600">Delete</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #568 Hotel Cost Splitter
const HotelCostSplitterB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [totalCost, setTotalCost] = useState('640.00');
  const [nights, setNights] = useState('4');
  const [guests, setGuests] = useState('3');
  const res = calcHotelCostSplit(totalCost, Number(nights), Number(guests));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-3 gap-3">
          <label>Total Stay Cost ($)<input type="number" step="0.01" value={totalCost} onChange={(e) => setTotalCost(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Nights<input type="number" min={1} value={nights} onChange={(e) => setNights(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Travellers<input type="number" min={1} value={guests} onChange={(e) => setGuests(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Cost Per Night</div><div className="text-xl font-bold">${res.perNight}</div></div>
            <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30"><div className="text-slate-500 font-sans">Per Person (Entire Stay)</div><div className="text-xl font-bold text-blue-600">${res.perPersonTotal}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Per Person / Night</div><div className="text-xl font-bold">${res.perPersonPerNight}</div></div>
          </div>
        ) : (
          <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// #569 Group Trip Expense Splitter
const GroupTripExpenseSplitterB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [membersText, setMembersText] = useState('Alice, Bob, Carol');
  const [expenses, setExpenses] = useState<GroupExpenseItem[]>([
    {id: 'ge1', description: 'Rental Car', amount: '180.00', paidBy: 'Alice', participants: ['Alice', 'Bob', 'Carol']},
    {id: 'ge2', description: 'Dinner', amount: '90.00', paidBy: 'Bob', participants: ['Alice', 'Bob', 'Carol']},
  ]);
  const [desc, setDesc] = useState('');
  const [amt, setAmt] = useState('45.00');
  const [paidBy, setPaidBy] = useState('Alice');

  const members = membersText.split(',').map((s) => s.trim()).filter(Boolean);
  const res = settleGroupExpenses(members, expenses);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <label className="block">Trip Members (comma-separated)
            <input value={membersText} onChange={(e) => setMembersText(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Shared expense" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.01" value={amt} onChange={(e) => setAmt(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {members.map((m) => <option key={m}>{m}</option>)}
            </select>
            <button
              type="button"
              onClick={() => {
                if (!desc.trim()) return;
                setExpenses((p) => [...p, {id: newUid('gexp'), description: desc.trim(), amount: amt, paidBy: paidBy || members[0], participants: members}]);
                setDesc('');
              }}
              className="h-9 px-3 rounded bg-blue-600 text-white font-semibold"
            >
              Add Shared Expense
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {expenses.map((e) => (
              <div key={e.id} className="py-1.5 flex justify-between font-mono">
                <span><span className="font-sans font-semibold">{e.description}</span> · ${e.amount} paid by {e.paidBy}</span>
                <button type="button" onClick={() => setExpenses((p) => p.filter((x) => x.id !== e.id))} className="text-rose-600 font-sans">Del</button>
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
            <div className="font-sans font-bold text-sm">Net Balances (Total: ${res.totalSpend})</div>
            {res.balances.map((b) => (
              <div key={b.member} className="flex justify-between">
                <span className="font-sans">{b.member} (paid ${b.paid})</span>
                <strong className={Number(b.net) < 0 ? 'text-rose-600' : 'text-emerald-600'}>{Number(b.net) >= 0 ? '+' : ''}${b.net}</strong>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
            <div className="font-sans font-bold text-sm">Suggested Transfers</div>
            {res.settlements.length === 0 ? <div className="text-slate-500 font-sans">All settled evenly!</div> : res.settlements.map((s, idx) => (
              <div key={idx}><strong>{s.from}</strong> → <strong>{s.to}</strong>: <span className="text-blue-600 font-bold">${s.amount}</span></div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #570 Road Trip Fuel Estimator
const RoadTripFuelB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dist, setDist] = useState('420');
  const [distUnit, setDistUnit] = useState<'km' | 'mi'>('km');
  const [econVal, setEconVal] = useState('7.2');
  const [econUnit, setEconUnit] = useState<'L_per_100km' | 'mpg_us'>('L_per_100km');
  const [fuelPrice, setFuelPrice] = useState('1.65');
  const [roundTrip, setRoundTrip] = useState(true);

  const res = calcRoadTripFuel({
    distance: Number(dist),
    distanceUnit: distUnit,
    economyValue: Number(econVal),
    economyUnit: econUnit,
    fuelPricePerUnit: Number(fuelPrice),
    roundTrip,
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <label>Distance<input type="number" value={dist} onChange={(e) => setDist(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Unit<select value={distUnit} onChange={(e) => setDistUnit(e.target.value as 'km' | 'mi')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="km">km</option><option value="mi">miles</option></select></label>
          <label>Economy<input type="number" step="0.1" value={econVal} onChange={(e) => setEconVal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Economy Scale<select value={econUnit} onChange={(e) => setEconUnit(e.target.value as 'L_per_100km' | 'mpg_us')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="L_per_100km">L / 100km</option><option value="mpg_us">US MPG</option></select></label>
          <label>Fuel Price / Unit ($)<input type="number" step="0.01" value={fuelPrice} onChange={(e) => setFuelPrice(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={roundTrip} onChange={(e) => setRoundTrip(e.target.checked)} />
          Include return journey (round trip ×2)
        </label>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Total Distance</div><div className="text-lg font-bold">{res.totalDistanceKm} km</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Fuel Required</div><div className="text-lg font-bold">{res.fuelLiters} L ({res.fuelGallons} gal)</div></div>
            <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30"><div className="text-slate-500 font-sans">Est. Fuel Cost</div><div className="text-xl font-bold text-blue-600">${res.estimatedCost}</div></div>
          </div>
        ) : (
          <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// #571 Travel Speed Calculator
const TravelSpeedCalcB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dist, setDist] = useState('240');
  const [unit, setUnit] = useState<'km' | 'mi'>('km');
  const [hrs, setHrs] = useState('2');
  const [mins, setMins] = useState('45');
  const distKm = unit === 'km' ? Number(dist) : Number(dist) * 1.609344;
  const elapsedMin = Number(hrs) * 60 + Number(mins);
  const res = calcTravelSpeed(distKm, elapsedMin);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Distance<input type="number" value={dist} onChange={(e) => setDist(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Unit<select value={unit} onChange={(e) => setUnit(e.target.value as 'km' | 'mi')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="km">km</option><option value="mi">miles</option></select></label>
          <label>Hours<input type="number" min={0} value={hrs} onChange={(e) => setHrs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Minutes<input type="number" min={0} max={59} value={mins} onChange={(e) => setMins(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">km/h</div><div className="text-xl font-bold text-blue-600">{res.kmh}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">mph</div><div className="text-xl font-bold">{res.mph}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Knots</div><div className="text-xl font-bold">{res.knots}</div></div>
          </div>
        ) : (
          <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// #572 Trip Day Counter
const TripDayCounterB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [depYmd, setDepYmd] = useState('2026-12-20');
  const [retYmd, setRetYmd] = useState('2026-12-27');
  const res = calcTripDayCounts(depYmd, retYmd, todayYmd());

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <label>Departure Date<input type="date" value={depYmd} onChange={(e) => setDepYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Return Date<input type="date" value={retYmd} onChange={(e) => setRetYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Total Nights</div><div className="text-xl font-bold text-blue-600">{res.nights}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Inclusive Days</div><div className="text-xl font-bold">{res.inclusiveDays}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Exclusive Span</div><div className="text-xl font-bold">{res.exclusiveDays}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Days Until Departure</div><div className="text-xl font-bold">{res.daysUntilDeparture}</div></div>
          </div>
        ) : (
          <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// #573 Location Bookmark Library
export interface SavedLocationBookmark {
  id: string;
  kind: 'b6_saved_location';
  name: string;
  lat: string;
  lon: string;
  address: string;
  category: string;
  notes: string;
}

const LocationBookmarkLibraryB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [places, setPlaces] = useState<SavedLocationBookmark[]>([]);
  const [name, setName] = useState('');
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [address, setAddress] = useState('');
  const [category, setCategory] = useState('Hotel');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<SavedLocationBookmark>('toolState').then((all) => setPlaces(all.filter((x) => x.kind === 'b6_saved_location')));
  }, []);

  const fillCurrentGps = () => {
    navigator.geolocation?.getCurrentPosition((pos) => {
      setLat(pos.coords.latitude.toFixed(6));
      setLon(pos.coords.longitude.toFixed(6));
    });
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Place name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category (Hotel/Station)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={lat} onChange={(e) => setLat(e.target.value)} placeholder="Latitude (optional)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={lon} onChange={(e) => setLon(e.target.value)} placeholder="Longitude (optional)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={fillCurrentGps} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700">Use Current GPS</button>
            <button
              type="button"
              onClick={async () => {
                if (!name.trim()) return;
                const it: SavedLocationBookmark = {id: newUid('loc'), kind: 'b6_saved_location', name: name.trim(), lat, lon, address: address.trim(), category: category.trim(), notes: notes.trim()};
                await dbPut('toolState', it);
                setPlaces((p) => [it, ...p]);
                setName('');
                setAddress('');
                setNotes('');
              }}
              className="h-9 px-3 rounded bg-blue-600 text-white font-semibold"
            >
              Bookmark Place
            </button>
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Directions / door code / notes" className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {places.map((p) => (
            <div key={p.id} className="p-3 flex justify-between items-center">
              <div><strong>[{p.category}] {p.name}</strong> {p.lat && p.lon ? <span className="font-mono text-slate-500">({p.lat}, {p.lon})</span> : ''} {p.address ? `· ${p.address}` : ''} {p.notes ? `· ${p.notes}` : ''}</div>
              <button type="button" onClick={async () => { await dbDelete('toolState', p.id); setPlaces((x) => x.filter((i) => i.id !== p.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #574 Location Sharing Link Creator
const LocationSharingLinkB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lat, setLat] = useState('48.8584');
  const [lon, setLon] = useState('2.2945');
  const [label, setLabel] = useState('Meeting Spot');
  const [copied, setCopied] = useState('');

  const res = buildLocationShareUrls(Number(lat), Number(lon), label);

  const copyLink = async (txt: string, tag: string) => {
    await navigator.clipboard?.writeText(txt);
    setCopied(`Copied ${tag} link.`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <TravelNotice text="Privacy first: Coordinates are NEVER automatically transmitted. Inspect generated links below before explicitly copying or opening them." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label>Latitude<input type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Longitude<input type="number" step="any" value={lon} onChange={(e) => setLon(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Pin Label<input value={label} onChange={(e) => setLabel(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          {res.ok ? (
            <div className="space-y-2 font-mono">
              {[
                ['OpenStreetMap', res.osmUrl],
                ['Google Maps', res.googleMapsUrl],
                ['Standard Geo URI', res.geoUri],
              ].map(([tag, link]) => (
                <div key={tag} className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 flex flex-wrap justify-between items-center gap-2">
                  <span className="truncate flex-1"><strong className="font-sans">{tag}:</strong> {link}</span>
                  <button type="button" onClick={() => copyLink(link, tag)} className="px-3 py-1 rounded bg-blue-600 text-white font-sans font-semibold">Copy</button>
                </div>
              ))}
              {copied && <div className="font-sans text-emerald-600">{copied}</div>}
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #575 Travel Information Pack Builder
const TravelInfoPackBuilderB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [packTitle, setPackTitle] = useState('Trip Information Pack');
  const [itin, setItin] = useState<TripItineraryItem[]>([]);
  const [pack, setPack] = useState<PackingListItem[]>([]);
  const [docs, setDocs] = useState<StoredTravelDoc[]>([]);
  const [places, setPlaces] = useState<SavedLocationBookmark[]>([]);
  const [expenses, setExpenses] = useState<TravelExpenseItem[]>([]);
  const [emergencyContact, setEmergencyContact] = useState('ICE: +1-555-0199 · Travel Assistance');

  useEffect(() => {
    dbGetAll<TripItineraryItem | PackingListItem | StoredTravelDoc | SavedLocationBookmark | TravelExpenseItem>('toolState').then((all) => {
      setItin(all.filter((x): x is TripItineraryItem => x.kind === 'b6_trip_itinerary'));
      setPack(all.filter((x): x is PackingListItem => x.kind === 'b6_packing_list'));
      setDocs(all.filter((x): x is StoredTravelDoc => x.kind === 'b6_travel_doc'));
      setPlaces(all.filter((x): x is SavedLocationBookmark => x.kind === 'b6_saved_location'));
      setExpenses(all.filter((x): x is TravelExpenseItem => x.kind === 'b6_travel_expense'));
    });
  }, []);

  const buildSummaryText = () => {
    const lines: string[] = [
      `=== ${packTitle} ===`,
      `Emergency Contact: ${emergencyContact}`,
      '',
      `--- Itinerary (${itin.length}) ---`,
      ...itin.map((i) => `* ${i.dateYmd} ${i.timeEst}: ${i.activity} @ ${i.place} (${i.transport})`),
      '',
      `--- Packing Checklist (${pack.length}) ---`,
      ...pack.map((p) => `[${p.packed ? 'x' : ' '}] ${p.qty}x ${p.name} (${p.category})`),
      '',
      `--- Travel Documents (${docs.length}) ---`,
      ...docs.map((d) => `* [${d.docType}] ${d.name} ${d.expiryYmd ? `Exp ${d.expiryYmd}` : ''}`),
      '',
      `--- Saved Locations (${places.length}) ---`,
      ...places.map((l) => `* ${l.name} (${l.lat}, ${l.lon}) ${l.address}`),
      '',
      `--- Expenses Logged (${expenses.length}) ---`,
      ...expenses.map((e) => `* ${e.dateYmd} ${e.category}: ${e.description} (${e.currency}${e.amount})`),
    ];
    return lines.join('\n');
  };

  const exportPdf = async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    let page = doc.addPage([595, 842]);
    let y = 800;
    for (const line of buildSummaryText().split('\n')) {
      if (y < 48) {
        page = doc.addPage([595, 842]);
        y = 800;
      }
      const isHead = line.startsWith('===') || line.startsWith('---');
      page.drawText(line.replace(/[^\x20-\x7e]/g, ' ').slice(0, 95), {x: 40, y, size: isHead ? 12 : 10, font: isHead ? bold : font});
      y -= isHead ? 18 : 14;
    }
    const bytes = new Uint8Array(await doc.save());
    downloadBlob(new Blob([bytes], {type: 'application/pdf'}), 'travel-info-pack.pdf');
  };

  const exportZip = async () => {
    const zip = new JSZip();
    zip.file('summary.txt', buildSummaryText());
    zip.file('itinerary.json', JSON.stringify(itin, null, 2));
    zip.file('packing.json', JSON.stringify(pack, null, 2));
    zip.file('documents.json', JSON.stringify(docs, null, 2));
    zip.file('locations.json', JSON.stringify(places, null, 2));
    zip.file('expenses.json', JSON.stringify(expenses, null, 2));
    const blob = await zip.generateAsync({type: 'blob'});
    downloadBlob(blob, 'travel-info-pack.zip');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label>Pack Title<input value={packTitle} onChange={(e) => setPackTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Emergency Contact Note<input value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono">
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Itinerary: <strong>{itin.length}</strong></div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Packing: <strong>{pack.length}</strong></div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Docs: <strong>{docs.length}</strong></div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Places: <strong>{places.length}</strong></div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Expenses: <strong>{expenses.length}</strong></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Printable PDF Pack</button>
          <button type="button" onClick={exportZip} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold">Export Complete ZIP Archive</button>
          <button type="button" onClick={() => downloadText(buildSummaryText(), 'travel-pack.txt')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export TXT</button>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch06TravelTool(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b6-551': return <DistanceBetweenLocationsB6 {...props} />;
    case 'b6-552': return <GpsCoordinateViewerB6 {...props} />;
    case 'b6-553': return <CoordinateFormatConverterB6 {...props} />;
    case 'b6-554': return <CompassViewerB6 {...props} />;
    case 'b6-555': return <TravelDistanceEstimatorB6 {...props} />;
    case 'b6-556': return <TripItineraryBuilderB6 {...props} />;
    case 'b6-557': return <TripBudgetPlannerB6 {...props} />;
    case 'b6-558': return <TravelExpenseTrackerB6 {...props} />;
    case 'b6-559': return <TravelPackingChecklistB6 {...props} />;
    case 'b6-560': return <LuggageWeightCalcB6 {...props} />;
    case 'b6-561': return <FlightDurationCalcB6 {...props} />;
    case 'b6-562': return <TravelTimezonePlannerB6 {...props} />;
    case 'b6-563': return <CurrencyTravelCalcB6 {...props} />;
    case 'b6-564': return <TravelChecklistManagerB6 {...props} />;
    case 'b6-565': return <PassportExpiryCalcB6 {...props} />;
    case 'b6-566': return <VisaDocChecklistB6 {...props} />;
    case 'b6-567': return <TravelDocOrganiserB6 {...props} />;
    case 'b6-568': return <HotelCostSplitterB6 {...props} />;
    case 'b6-569': return <GroupTripExpenseSplitterB6 {...props} />;
    case 'b6-570': return <RoadTripFuelB6 {...props} />;
    case 'b6-571': return <TravelSpeedCalcB6 {...props} />;
    case 'b6-572': return <TripDayCounterB6 {...props} />;
    case 'b6-573': return <LocationBookmarkLibraryB6 {...props} />;
    case 'b6-574': return <LocationSharingLinkB6 {...props} />;
    case 'b6-575': return <TravelInfoPackBuilderB6 {...props} />;
    default: return null;
  }
}
