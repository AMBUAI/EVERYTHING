import Decimal from 'decimal.js';
import {makeB12Id} from '../suite17-health/batch12PetEngines';

export interface GpxPoint {
  lat: number;
  lon: number;
  ele?: number;
  time?: string;
}

export interface GpxSegment {
  points: GpxPoint[];
}

export interface GpxTrack {
  name: string;
  desc: string;
  segments: GpxSegment[];
}

export interface GpxParseResult {
  ok: true;
  track: GpxTrack;
}

export interface GpxParseError {
  ok: false;
  error: string;
}

function unescapeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function extractFirstTagText(xml: string, tag: string): string {
  const m = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? unescapeXml(m[1].trim()) : '';
}

function parseAttr(attrs: string, name: string): string | null {
  const m = attrs.match(new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, 'i'));
  return m ? m[1] : null;
}

export function parseGpxXml(xmlText: string): GpxParseResult | GpxParseError {
  const cleaned = xmlText.trim();
  if (!cleaned) return {ok: false, error: 'GPX file is empty.'};
  if (!/<gpx[\s>]/i.test(cleaned) || !/<\/gpx>/i.test(cleaned)) {
    return {ok: false, error: 'Malformed GPX XML: missing valid <gpx>...</gpx> root element.'};
  }

  const trkName = extractFirstTagText(cleaned, 'name') || 'Untitled Track';
  const trkDesc = extractFirstTagText(cleaned, 'desc') || '';

  const segBlocks = Array.from(cleaned.matchAll(/<trkseg(?:\s[^>]*)?>([\s\S]*?)<\/trkseg>/gi));
  const rawSegmentContents = segBlocks.length > 0 ? segBlocks.map((m) => m[1]) : [cleaned];

  const segments: GpxSegment[] = [];
  const ptRegex = /<(trkpt|rtept)\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/gi;

  for (const segBody of rawSegmentContents) {
    const pts: GpxPoint[] = [];
    let match: RegExpExecArray | null;
    ptRegex.lastIndex = 0;
    while ((match = ptRegex.exec(segBody)) !== null) {
      const attrs = match[2] || '';
      const inner = match[3] || '';
      const latRaw = parseAttr(attrs, 'lat');
      const lonRaw = parseAttr(attrs, 'lon');
      if (latRaw === null || lonRaw === null) {
        return {ok: false, error: 'Invalid GPX trackpoint missing lat/lon attributes.'};
      }
      const lat = Number(latRaw);
      const lon = Number(lonRaw);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return {ok: false, error: `Invalid GPX coordinates: lat=${latRaw}, lon=${lonRaw}.`};
      }
      const eleStr = extractFirstTagText(inner, 'ele');
      const eleNum = eleStr ? Number(eleStr) : undefined;
      const timeStr = extractFirstTagText(inner, 'time');
      pts.push({
        lat,
        lon,
        ele: eleNum !== undefined && Number.isFinite(eleNum) ? eleNum : undefined,
        time: timeStr || undefined,
      });
    }
    if (pts.length > 0) {
      segments.push({points: pts});
    }
  }

  if (segments.length === 0) {
    return {ok: false, error: 'GPX contains zero valid trackpoints (<trkpt> or <rtept>).'};
  }

  return {
    ok: true,
    track: {
      name: trkName,
      desc: trkDesc,
      segments,
    },
  };
}

export function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(lat2 - lat1);
  const dLon = toR(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface GpxAnalysis {
  pointCount: number;
  segmentCount: number;
  totalDistanceKm: number;
  totalDistanceMi: number;
  hasTimestamps: boolean;
  startTimeIso: string | null;
  endTimeIso: string | null;
  elapsedMinutes: number | null;
  movingMinutes: number | null;
  avgPaceMinPerKm: number | null;
  avgSpeedKmh: number | null;
  hasElevation: boolean;
  elevationMissingCount: number;
  minEleM: number | null;
  maxEleM: number | null;
  totalAscentM: number | null;
  totalDescentM: number | null;
  bounds: {minLat: number; maxLat: number; minLon: number; maxLon: number};
  profilePoints: Array<{distKm: number; eleM: number}>;
}

export function analyseGpxTrack(track: GpxTrack): GpxAnalysis {
  let pointCount = 0;
  let totalDistanceKm = 0;
  let elapsedMsTotal = 0;
  let movingMsTotal = 0;
  let hasTimestamps = true;
  let firstTime: string | null = null;
  let lastTime: string | null = null;

  let eleCount = 0;
  let eleMissing = 0;
  let minEle = Infinity;
  let maxEle = -Infinity;
  let ascent = 0;
  let descent = 0;

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;

  const profilePoints: Array<{distKm: number; eleM: number}> = [];

  for (const seg of track.segments) {
    let prevPt: GpxPoint | null = null;
    for (const pt of seg.points) {
      pointCount++;
      minLat = Math.min(minLat, pt.lat);
      maxLat = Math.max(maxLat, pt.lat);
      minLon = Math.min(minLon, pt.lon);
      maxLon = Math.max(maxLon, pt.lon);

      if (pt.time) {
        if (!firstTime) firstTime = pt.time;
        lastTime = pt.time;
      } else {
        hasTimestamps = false;
      }

      if (pt.ele !== undefined) {
        eleCount++;
        minEle = Math.min(minEle, pt.ele);
        maxEle = Math.max(maxEle, pt.ele);
      } else {
        eleMissing++;
      }

      if (prevPt) {
        const dKm = haversineDistanceKm(prevPt.lat, prevPt.lon, pt.lat, pt.lon);
        totalDistanceKm += dKm;

        if (prevPt.ele !== undefined && pt.ele !== undefined) {
          const diff = pt.ele - prevPt.ele;
          if (diff > 0) ascent += diff;
          else if (diff < 0) descent += Math.abs(diff);
        }

        if (prevPt.time && pt.time) {
          const t1 = Date.parse(prevPt.time);
          const t2 = Date.parse(pt.time);
          if (Number.isFinite(t1) && Number.isFinite(t2) && t2 > t1) {
            const dtMs = t2 - t1;
            elapsedMsTotal += dtMs;
            const segSpeedKmh = dKm / (dtMs / 3600000);
            if (segSpeedKmh >= 0.4) {
              movingMsTotal += dtMs;
            }
          }
        }
      }

      if (pt.ele !== undefined) {
        profilePoints.push({distKm: Number(totalDistanceKm.toFixed(3)), eleM: pt.ele});
      }
      prevPt = pt;
    }
  }

  const hasElevation = eleCount > 0;
  const elapsedMinutes = hasTimestamps && elapsedMsTotal > 0 ? Number((elapsedMsTotal / 60000).toFixed(2)) : null;
  const movingMinutes = hasTimestamps && movingMsTotal > 0 ? Number((movingMsTotal / 60000).toFixed(2)) : null;
  const effectiveMin = movingMinutes ?? elapsedMinutes;
  const avgPaceMinPerKm = effectiveMin && totalDistanceKm > 0 ? Number((effectiveMin / totalDistanceKm).toFixed(2)) : null;
  const avgSpeedKmh = effectiveMin && totalDistanceKm > 0 ? Number((totalDistanceKm / (effectiveMin / 60)).toFixed(2)) : null;

  return {
    pointCount,
    segmentCount: track.segments.length,
    totalDistanceKm: Number(totalDistanceKm.toFixed(3)),
    totalDistanceMi: Number((totalDistanceKm * 0.621371).toFixed(3)),
    hasTimestamps: hasTimestamps && firstTime !== null,
    startTimeIso: firstTime,
    endTimeIso: lastTime,
    elapsedMinutes,
    movingMinutes,
    avgPaceMinPerKm,
    avgSpeedKmh,
    hasElevation,
    elevationMissingCount: eleMissing,
    minEleM: hasElevation ? Number(minEle.toFixed(1)) : null,
    maxEleM: hasElevation ? Number(maxEle.toFixed(1)) : null,
    totalAscentM: hasElevation ? Number(ascent.toFixed(1)) : null,
    totalDescentM: hasElevation ? Number(descent.toFixed(1)) : null,
    bounds: {
      minLat: Number.isFinite(minLat) ? minLat : 0,
      maxLat: Number.isFinite(maxLat) ? maxLat : 0,
      minLon: Number.isFinite(minLon) ? minLon : 0,
      maxLon: Number.isFinite(maxLon) ? maxLon : 0,
    },
    profilePoints,
  };
}

export function serializeGpx11(track: GpxTrack): string {
  const segXml = track.segments
    .map((seg) => {
      const pts = seg.points
        .map((p) => {
          const children: string[] = [];
          if (p.ele !== undefined) children.push(`<ele>${p.ele}</ele>`);
          if (p.time) children.push(`<time>${escapeXml(p.time)}</time>`);
          return children.length
            ? `      <trkpt lat="${p.lat}" lon="${p.lon}">${children.join('')}</trkpt>`
            : `      <trkpt lat="${p.lat}" lon="${p.lon}" />`;
        })
        .join('\n');
      return `    <trkseg>\n${pts}\n    </trkseg>`;
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="EVERYTHING Outdoor Suite" xmlns="http://www.topografix.com/GPX/1/1">',
    '  <metadata>',
    `    <name>${escapeXml(track.name)}</name>`,
    track.desc ? `    <desc>${escapeXml(track.desc)}</desc>` : null,
    '  </metadata>',
    '  <trk>',
    `    <name>${escapeXml(track.name)}</name>`,
    segXml,
    '  </trk>',
    '</gpx>',
  ]
    .filter(Boolean)
    .join('\n');
}

export function cloneGpxTrack(track: GpxTrack): GpxTrack {
  return {
    name: track.name,
    desc: track.desc,
    segments: track.segments.map((s) => ({points: s.points.map((p) => ({...p}))})),
  };
}

export function removeGpxPoint(track: GpxTrack, segIdx: number, ptIdx: number): GpxTrack {
  const next = cloneGpxTrack(track);
  if (!next.segments[segIdx]) return next;
  next.segments[segIdx].points = next.segments[segIdx].points.filter((_, idx) => idx !== ptIdx);
  next.segments = next.segments.filter((s) => s.points.length > 0);
  return next;
}

export function splitGpxSegment(track: GpxTrack, segIdx: number, atPtIdx: number): GpxTrack {
  const next = cloneGpxTrack(track);
  const seg = next.segments[segIdx];
  if (!seg || atPtIdx <= 0 || atPtIdx >= seg.points.length) return next;
  const left = {points: seg.points.slice(0, atPtIdx)};
  const right = {points: seg.points.slice(atPtIdx)};
  next.segments.splice(segIdx, 1, left, right);
  return next;
}

export function joinGpxSegments(track: GpxTrack, firstSegIdx: number): GpxTrack {
  const next = cloneGpxTrack(track);
  if (firstSegIdx < 0 || firstSegIdx + 1 >= next.segments.length) return next;
  const merged = {
    points: [...next.segments[firstSegIdx].points, ...next.segments[firstSegIdx + 1].points],
  };
  next.segments.splice(firstSegIdx, 2, merged);
  return next;
}

export function planTentCapacity(params: {
  adults: number;
  children: number;
  pets: number;
  statedBerth: number;
  floorWidthCm: number;
  floorLengthCm: number;
  padWidthCm: number;
  storeGearInside: boolean;
}): {
  recommendedMinBerth: number;
  fitsByStatedBerth: boolean;
  padColumns: number;
  usableWidthCm: number;
  summary: string;
} {
  const occupantUnits = params.adults + params.children * 0.75 + params.pets * 0.5;
  const gearAllowance = params.storeGearInside ? 1 : 0;
  const recommendedMinBerth = Math.ceil(occupantUnits + gearAllowance);
  const usableWidthCm = Math.max(0, params.floorWidthCm - (params.storeGearInside ? 45 : 0));
  const padColumns = params.padWidthCm > 0 ? Math.floor(usableWidthCm / params.padWidthCm) : 0;
  const fitsByStatedBerth = params.statedBerth >= recommendedMinBerth && padColumns >= params.adults + params.children;

  const summary = fitsByStatedBerth
    ? `Estimated comfortable fit (~${padColumns} pad bays across ${usableWidthCm} cm usable width; ${recommendedMinBerth}-person target vs ${params.statedBerth}P stated).`
    : `Tight fit: ${recommendedMinBerth}-person target recommended for occupants${params.storeGearInside ? ' + inside gear' : ''}, and ${padColumns} pad bay(s) fit widthwise.`;

  return {recommendedMinBerth, fitsByStatedBerth, padColumns, usableWidthCm, summary};
}

export interface OutdoorSplitParticipant {
  name: string;
  paid: number;
  exactShare?: number;
  percentShare?: number;
}

export interface OutdoorSettlement {
  from: string;
  to: string;
  amount: string;
}

export function computeOutdoorTripSplit(
  participants: OutdoorSplitParticipant[],
  mode: 'equal' | 'exact' | 'percent'
): {
  ok: true;
  totalAmount: string;
  rows: Array<{name: string; paid: string; share: string; net: string}>;
  settlements: OutdoorSettlement[];
} | {ok: false; error: string} {
  if (participants.length < 2) return {ok: false, error: 'Add at least 2 participants to split costs.'};
  if (participants.some((p) => !p.name.trim())) return {ok: false, error: 'Every participant needs a name.'};

  const totalPaid = participants.reduce((acc, p) => acc.plus(new Decimal(p.paid || 0)), new Decimal(0));
  if (totalPaid.lte(0)) return {ok: false, error: 'Total trip expenses must be greater than zero.'};

  const n = participants.length;
  const shares: Decimal[] = [];

  if (mode === 'equal') {
    const base = totalPaid.div(n).toDecimalPlaces(2, Decimal.ROUND_DOWN);
    let remCents = totalPaid.minus(base.mul(n)).mul(100).round().toNumber();
    for (let i = 0; i < n; i++) {
      const extra = remCents > 0 ? new Decimal('0.01') : new Decimal(0);
      if (remCents > 0) remCents--;
      shares.push(base.plus(extra));
    }
  } else if (mode === 'exact') {
    const exactSum = participants.reduce((acc, p) => acc.plus(new Decimal(p.exactShare || 0)), new Decimal(0));
    if (exactSum.minus(totalPaid).abs().gt('0.02')) {
      return {ok: false, error: `Exact shares (${exactSum.toFixed(2)}) must equal total paid (${totalPaid.toFixed(2)}).`};
    }
    for (const p of participants) shares.push(new Decimal(p.exactShare || 0).toDecimalPlaces(2));
  } else {
    const pctSum = participants.reduce((acc, p) => acc.plus(new Decimal(p.percentShare || 0)), new Decimal(0));
    if (pctSum.minus(100).abs().gt('0.1')) {
      return {ok: false, error: `Percentages (${pctSum.toFixed(1)}%) must total 100%.`};
    }
    let allocated = new Decimal(0);
    for (let i = 0; i < n; i++) {
      if (i === n - 1) {
        shares.push(totalPaid.minus(allocated).toDecimalPlaces(2));
      } else {
        const s = totalPaid.mul(new Decimal(participants[i].percentShare || 0)).div(100).toDecimalPlaces(2);
        allocated = allocated.plus(s);
        shares.push(s);
      }
    }
  }

  const rows = participants.map((p, i) => {
    const paidDec = new Decimal(p.paid || 0).toDecimalPlaces(2);
    const shareDec = shares[i];
    const netDec = paidDec.minus(shareDec).toDecimalPlaces(2);
    return {
      name: p.name.trim(),
      paid: paidDec.toFixed(2),
      share: shareDec.toFixed(2),
      net: netDec.toFixed(2),
      netNum: netDec,
    };
  });

  const debtors = rows.filter((r) => r.netNum.lt('-0.005')).map((r) => ({name: r.name, amt: r.netNum.abs()}));
  const creditors = rows.filter((r) => r.netNum.gt('0.005')).map((r) => ({name: r.name, amt: r.netNum}));
  const settlements: OutdoorSettlement[] = [];
  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const transfer = Decimal.min(debtors[di].amt, creditors[ci].amt).toDecimalPlaces(2);
    if (transfer.gt(0)) {
      settlements.push({from: debtors[di].name, to: creditors[ci].name, amount: transfer.toFixed(2)});
    }
    debtors[di].amt = debtors[di].amt.minus(transfer);
    creditors[ci].amt = creditors[ci].amt.minus(transfer);
    if (debtors[di].amt.lte('0.005')) di++;
    if (creditors[ci].amt.lte('0.005')) ci++;
  }

  return {
    ok: true,
    totalAmount: totalPaid.toFixed(2),
    rows: rows.map(({name, paid, share, net}) => ({name, paid, share, net})),
    settlements,
  };
}

export const CAMPFIRE_AUTHORITIES = [
  {name: 'US Forest Service Fire Information', url: 'https://www.fs.usda.gov/managing-land/fire', region: 'United States'},
  {name: 'NIFC Active Fire Maps & Outlooks', url: 'https://www.nifc.gov/', region: 'United States'},
  {name: 'CAL FIRE Fire Incidents & Restrictions', url: 'https://www.fire.ca.gov/', region: 'California, US'},
  {name: 'Parks Canada Campfire & Fire Bans', url: 'https://parks.canada.ca/', region: 'Canada'},
  {name: 'Australia Bureau of Meteorology Fire Warnings', url: 'https://www.bom.gov.au/', region: 'Australia'},
  {name: 'UK Countryside Code Fire Safety', url: 'https://www.gov.uk/government/publications/the-countryside-code', region: 'United Kingdom'},
] as const;

export const STARTER_BIRDS = [
  {commonName: 'American Robin', scientificName: 'Turdus migratorius', habitat: 'Woodland & Yards'},
  {commonName: 'Mallard', scientificName: 'Anas platyrhynchos', habitat: 'Wetlands & Lakes'},
  {commonName: 'Barn Swallow', scientificName: 'Hirundo rustica', habitat: 'Open Country & Barns'},
  {commonName: 'Peregrine Falcon', scientificName: 'Falco peregrinus', habitat: 'Cliffs & Urban'},
  {commonName: 'Great Blue Heron', scientificName: 'Ardea herodias', habitat: 'Marshes & Shorelines'},
  {commonName: 'European Goldfinch', scientificName: 'Carduelis carduelis', habitat: 'Meadows & Gardens'},
  {commonName: 'Osprey', scientificName: 'Pandion haliaetus', habitat: 'Lakes & Rivers'},
  {commonName: 'Common Kingfisher', scientificName: 'Alcedo atthis', habitat: 'Streams & Ponds'},
  {commonName: 'Red-tailed Hawk', scientificName: 'Buteo jamaicensis', habitat: 'Fields & Highways'},
  {commonName: 'Northern Cardinal', scientificName: 'Cardinalis cardinalis', habitat: 'Thickets & Woodlands'},
] as const;

export function makeOutdoorId(prefix: string): string {
  return makeB12Id(prefix);
}
