export interface DxfPair {
  code: number;
  value: string;
}

export type DxfEntity =
  | {
      id: string;
      type: 'LINE';
      layer: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      rawPairs: DxfPair[];
    }
  | {
      id: string;
      type: 'CIRCLE';
      layer: string;
      cx: number;
      cy: number;
      r: number;
      rawPairs: DxfPair[];
    }
  | {
      id: string;
      type: 'ARC';
      layer: string;
      cx: number;
      cy: number;
      r: number;
      startAngleDeg: number;
      endAngleDeg: number;
      rawPairs: DxfPair[];
    }
  | {
      id: string;
      type: 'LWPOLYLINE' | 'POLYLINE';
      layer: string;
      closed: boolean;
      points: Array<{x: number; y: number}>;
      rawPairs: DxfPair[];
    }
  | {
      id: string;
      type: 'TEXT' | 'MTEXT';
      layer: string;
      x: number;
      y: number;
      text: string;
      height: number;
      rawPairs: DxfPair[];
    }
  | {
      id: string;
      type: 'UNSUPPORTED';
      entityName: string;
      layer: string;
      rawPairs: DxfPair[];
    };

export interface ParsedDxfDocument {
  prefixPairs: DxfPair[];
  entities: DxfEntity[];
  suffixPairs: DxfPair[];
  layers: string[];
  entityTypeCounts: Record<string, number>;
  extents: {minX: number; minY: number; maxX: number; maxY: number} | null;
  unsupportedCount: number;
}

export function parseAsciiDxf(text: string): ParsedDxfDocument {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const pairs: DxfPair[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number.parseInt(lines[i].trim(), 10);
    if (!Number.isFinite(code)) continue;
    pairs.push({code, value: lines[i + 1] ?? ''});
  }

  let entitiesStartIdx = -1;
  let entitiesEndIdx = -1;

  for (let i = 0; i < pairs.length - 1; i++) {
    if (
      pairs[i].code === 0 &&
      pairs[i].value.trim().toUpperCase() === 'SECTION' &&
      pairs[i + 1].code === 2 &&
      pairs[i + 1].value.trim().toUpperCase() === 'ENTITIES'
    ) {
      entitiesStartIdx = i + 2;
      for (let j = entitiesStartIdx; j < pairs.length; j++) {
        if (pairs[j].code === 0 && pairs[j].value.trim().toUpperCase() === 'ENDSEC') {
          entitiesEndIdx = j;
          break;
        }
      }
      break;
    }
  }

  const prefixPairs = entitiesStartIdx >= 0 ? pairs.slice(0, entitiesStartIdx) : [];
  const entityPairs =
    entitiesStartIdx >= 0 && entitiesEndIdx >= entitiesStartIdx
      ? pairs.slice(entitiesStartIdx, entitiesEndIdx)
      : pairs;
  const suffixPairs =
    entitiesEndIdx >= 0 ? pairs.slice(entitiesEndIdx) : [{code: 0, value: 'ENDSEC'}, {code: 0, value: 'EOF'}];

  // Group entityPairs into entity chunks starting at code 0
  const chunks: DxfPair[][] = [];
  let cur: DxfPair[] = [];
  for (const p of entityPairs) {
    if (p.code === 0) {
      if (cur.length > 0) chunks.push(cur);
      cur = [p];
    } else if (cur.length > 0) {
      cur.push(p);
    }
  }
  if (cur.length > 0) chunks.push(cur);

  const entities: DxfEntity[] = [];
  const counts: Record<string, number> = {};
  const layerSet = new Set<string>();
  let unsupportedCount = 0;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const expandBounds = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (let idx = 0; idx < chunks.length; idx++) {
    const ch = chunks[idx];
    const kind = ch[0].value.trim().toUpperCase();
    const layer = ch.find((p) => p.code === 8)?.value.trim() || '0';
    layerSet.add(layer);
    counts[kind] = (counts[kind] || 0) + 1;
    const eid = `ent-${idx + 1}`;

    if (kind === 'LINE') {
      const x1 = Number(ch.find((p) => p.code === 10)?.value || 0);
      const y1 = Number(ch.find((p) => p.code === 20)?.value || 0);
      const x2 = Number(ch.find((p) => p.code === 11)?.value || 0);
      const y2 = Number(ch.find((p) => p.code === 21)?.value || 0);
      expandBounds(x1, y1);
      expandBounds(x2, y2);
      entities.push({id: eid, type: 'LINE', layer, x1, y1, x2, y2, rawPairs: ch});
    } else if (kind === 'CIRCLE') {
      const cx = Number(ch.find((p) => p.code === 10)?.value || 0);
      const cy = Number(ch.find((p) => p.code === 20)?.value || 0);
      const r = Math.abs(Number(ch.find((p) => p.code === 40)?.value || 0));
      expandBounds(cx - r, cy - r);
      expandBounds(cx + r, cy + r);
      entities.push({id: eid, type: 'CIRCLE', layer, cx, cy, r, rawPairs: ch});
    } else if (kind === 'ARC') {
      const cx = Number(ch.find((p) => p.code === 10)?.value || 0);
      const cy = Number(ch.find((p) => p.code === 20)?.value || 0);
      const r = Math.abs(Number(ch.find((p) => p.code === 40)?.value || 0));
      const startAngleDeg = Number(ch.find((p) => p.code === 50)?.value || 0);
      const endAngleDeg = Number(ch.find((p) => p.code === 51)?.value || 360);
      expandBounds(cx - r, cy - r);
      expandBounds(cx + r, cy + r);
      entities.push({id: eid, type: 'ARC', layer, cx, cy, r, startAngleDeg, endAngleDeg, rawPairs: ch});
    } else if (kind === 'LWPOLYLINE') {
      const flags = Number(ch.find((p) => p.code === 70)?.value || 0);
      const closed = (flags & 1) === 1;
      const pts: Array<{x: number; y: number}> = [];
      let pendingX: number | null = null;
      for (const p of ch) {
        if (p.code === 10) pendingX = Number(p.value || 0);
        else if (p.code === 20 && pendingX !== null) {
          const y = Number(p.value || 0);
          pts.push({x: pendingX, y});
          expandBounds(pendingX, y);
          pendingX = null;
        }
      }
      entities.push({id: eid, type: 'LWPOLYLINE', layer, closed, points: pts, rawPairs: ch});
    } else if (kind === 'TEXT' || kind === 'MTEXT') {
      const x = Number(ch.find((p) => p.code === 10)?.value || 0);
      const y = Number(ch.find((p) => p.code === 20)?.value || 0);
      const height = Number(ch.find((p) => p.code === 40)?.value || 2.5);
      const txt = ch.filter((p) => p.code === 1 || p.code === 3).map((p) => p.value).join('');
      expandBounds(x, y);
      entities.push({id: eid, type: kind, layer, x, y, text: txt, height, rawPairs: ch});
    } else {
      unsupportedCount++;
      entities.push({id: eid, type: 'UNSUPPORTED', entityName: kind, layer, rawPairs: ch});
    }
  }

  return {
    prefixPairs: prefixPairs.length ? prefixPairs : [{code: 0, value: 'SECTION'}, {code: 2, value: 'ENTITIES'}],
    entities,
    suffixPairs,
    layers: Array.from(layerSet),
    entityTypeCounts: counts,
    extents: Number.isFinite(minX) ? {minX, minY, maxX, maxY} : null,
    unsupportedCount,
  };
}

function entityToDxfPairs(ent: DxfEntity): DxfPair[] {
  if (ent.type === 'UNSUPPORTED') {
    return ent.rawPairs;
  }
  if (ent.type === 'LINE') {
    return [
      {code: 0, value: 'LINE'},
      {code: 8, value: ent.layer},
      {code: 10, value: String(ent.x1)},
      {code: 20, value: String(ent.y1)},
      {code: 30, value: '0.0'},
      {code: 11, value: String(ent.x2)},
      {code: 21, value: String(ent.y2)},
      {code: 31, value: '0.0'},
    ];
  }
  if (ent.type === 'CIRCLE') {
    return [
      {code: 0, value: 'CIRCLE'},
      {code: 8, value: ent.layer},
      {code: 10, value: String(ent.cx)},
      {code: 20, value: String(ent.cy)},
      {code: 30, value: '0.0'},
      {code: 40, value: String(ent.r)},
    ];
  }
  if (ent.type === 'ARC') {
    return [
      {code: 0, value: 'ARC'},
      {code: 8, value: ent.layer},
      {code: 10, value: String(ent.cx)},
      {code: 20, value: String(ent.cy)},
      {code: 30, value: '0.0'},
      {code: 40, value: String(ent.r)},
      {code: 50, value: String(ent.startAngleDeg)},
      {code: 51, value: String(ent.endAngleDeg)},
    ];
  }
  if (ent.type === 'LWPOLYLINE' || ent.type === 'POLYLINE') {
    const res: DxfPair[] = [
      {code: 0, value: 'LWPOLYLINE'},
      {code: 8, value: ent.layer},
      {code: 90, value: String(ent.points.length)},
      {code: 70, value: ent.closed ? '1' : '0'},
    ];
    for (const pt of ent.points) {
      res.push({code: 10, value: String(pt.x)});
      res.push({code: 20, value: String(pt.y)});
    }
    return res;
  }
  if (ent.type === 'TEXT' || ent.type === 'MTEXT') {
    return [
      {code: 0, value: ent.type},
      {code: 8, value: ent.layer},
      {code: 10, value: String(ent.x)},
      {code: 20, value: String(ent.y)},
      {code: 40, value: String(ent.height)},
      {code: 1, value: ent.text},
    ];
  }
  return [];
}

export function serializeAsciiDxf(doc: ParsedDxfDocument): string {
  const outPairs: DxfPair[] = [...doc.prefixPairs];
  for (const ent of doc.entities) {
    outPairs.push(...entityToDxfPairs(ent));
  }
  outPairs.push(...doc.suffixPairs);
  return outPairs.map((p) => `  ${p.code}\n${p.value}`).join('\n') + '\n';
}

export function calcPolygonAreaPerimeter(points: Array<{x: number; y: number}>): {
  area: number;
  perimeter: number;
} {
  if (points.length < 3) return {area: 0, perimeter: 0};
  let sum = 0;
  let perim = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
    perim += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return {
    area: Number((Math.abs(sum) / 2).toFixed(4)),
    perimeter: Number(perim.toFixed(4)),
  };
}

export function convertDrawingScale(params: {
  realValueMm: number;
  scaleDenominator: number;
}): {paperMm: number; realMeters: number; paperCm: number} {
  const denom = Math.max(0.01, params.scaleDenominator);
  const paperMm = params.realValueMm / denom;
  return {
    paperMm: Number(paperMm.toFixed(3)),
    paperCm: Number((paperMm / 10).toFixed(4)),
    realMeters: Number((params.realValueMm / 1000).toFixed(4)),
  };
}

export function calcStaircaseGeometry(params: {
  floorHeightMm: number;
  riserCount: number;
  treadDepthMm: number;
  stairWidthMm: number;
  landingDepthMm: number;
}): {
  riserHeightMm: number;
  treadCount: number;
  totalRunMm: number;
  slopeDegrees: number;
  blondel2RPlusT: number;
  comfortNote: string;
} {
  const risers = Math.max(1, Math.round(params.riserCount));
  const treadCount = Math.max(0, risers - 1);
  const riserHeightMm = params.floorHeightMm / risers;
  const runWithoutLanding = treadCount * Math.max(50, params.treadDepthMm);
  const totalRunMm = runWithoutLanding + Math.max(0, params.landingDepthMm);
  const slopeDegrees =
    runWithoutLanding > 0 ? (Math.atan(params.floorHeightMm / runWithoutLanding) * 180) / Math.PI : 90;
  const blondel = 2 * riserHeightMm + params.treadDepthMm;
  let comfortNote = 'Within typical 600–650 mm Blondel comfort range (verify local building code).';
  if (riserHeightMm > 200 || slopeDegrees > 42) {
    comfortNote = 'WARNING: Riser height exceeds 200 mm or slope > 42° — steep/uncomfortable for standard stairs.';
  } else if (blondel < 580 || blondel > 660) {
    comfortNote = 'Note: 2R + T sits outside standard 580–660 mm comfort guideline; review riser/tread balance.';
  }
  return {
    riserHeightMm: Number(riserHeightMm.toFixed(1)),
    treadCount,
    totalRunMm: Number(totalRunMm.toFixed(1)),
    slopeDegrees: Number(slopeDegrees.toFixed(1)),
    blondel2RPlusT: Number(blondel.toFixed(1)),
    comfortNote,
  };
}

export function calcRoofGeometry(params: {
  roofType: 'Gable' | 'Hip' | 'Shed' | 'Flat';
  spanMeters: number;
  lengthMeters: number;
  pitchDegrees: number;
  overhangMeters: number;
}): {
  riseMeters: number;
  rafterLengthMeters: number;
  slopedAreaM2: number;
  planAreaM2: number;
} {
  const span = Math.max(0.5, params.spanMeters);
  const len = Math.max(0.5, params.lengthMeters);
  const ovh = Math.max(0, params.overhangMeters);
  const pitchRad = (Math.max(0, Math.min(75, params.pitchDegrees)) * Math.PI) / 180;
  const run = params.roofType === 'Shed' || params.roofType === 'Flat' ? span : span / 2;
  const riseMeters = params.roofType === 'Flat' ? 0 : run * Math.tan(pitchRad);
  const effRun = run + ovh;
  const rafter = params.roofType === 'Flat' ? span + 2 * ovh : effRun / Math.cos(pitchRad);
  const effLen = len + 2 * ovh;
  const planArea = (span + 2 * ovh) * effLen;
  const slopedArea = params.roofType === 'Flat' ? planArea : planArea / Math.cos(pitchRad);
  return {
    riseMeters: Number(riseMeters.toFixed(3)),
    rafterLengthMeters: Number(rafter.toFixed(3)),
    slopedAreaM2: Number(slopedArea.toFixed(2)),
    planAreaM2: Number(planArea.toFixed(2)),
  };
}

export function calcParkingLayout(params: {
  siteWidthM: number;
  siteLengthM: number;
  stallWidthM: number;
  stallDepthM: number;
  aisleWidthM: number;
}): {
  baysCount: number;
  stallsPerRow: number;
  totalStalls: number;
  stallAreaM2: number;
  circulationAreaM2: number;
  siteAreaM2: number;
} {
  const siteW = Math.max(1, params.siteWidthM);
  const siteL = Math.max(1, params.siteLengthM);
  const stallW = Math.max(1.8, params.stallWidthM);
  const stallD = Math.max(3, params.stallDepthM);
  const aisleW = Math.max(3, params.aisleWidthM);
  const moduleWidth = 2 * stallD + aisleW;
  const doubleBays = Math.floor(siteW / moduleWidth);
  const rem = siteW - doubleBays * moduleWidth;
  const extraSingleRow = rem >= stallD + aisleW ? 1 : 0;
  const totalRows = doubleBays * 2 + extraSingleRow;
  const stallsPerRow = Math.floor(siteL / stallW);
  const totalStalls = totalRows * stallsPerRow;
  const siteArea = siteW * siteL;
  const stallArea = totalStalls * stallW * stallD;
  const circArea = Math.max(0, siteArea - stallArea);
  return {
    baysCount: totalRows,
    stallsPerRow,
    totalStalls,
    stallAreaM2: Number(stallArea.toFixed(2)),
    circulationAreaM2: Number(circArea.toFixed(2)),
    siteAreaM2: Number(siteArea.toFixed(2)),
  };
}

export function checkAccessibleRouteCriteria(params: {
  corridorClearWidthMm: number;
  minCorridorWidthMm: number;
  doorClearWidthMm: number;
  minDoorWidthMm: number;
  rampSlopePercent: number;
  maxRampSlopePercent: number;
  turningCircleMm: number;
  minTurningCircleMm: number;
}): Array<{criterion: string; measured: string; target: string; pass: boolean}> {
  return [
    {
      criterion: 'Corridor Clear Width',
      measured: `${params.corridorClearWidthMm} mm`,
      target: `>= ${params.minCorridorWidthMm} mm`,
      pass: params.corridorClearWidthMm >= params.minCorridorWidthMm,
    },
    {
      criterion: 'Door Clear Opening Width',
      measured: `${params.doorClearWidthMm} mm`,
      target: `>= ${params.minDoorWidthMm} mm`,
      pass: params.doorClearWidthMm >= params.minDoorWidthMm,
    },
    {
      criterion: 'Ramp Longitudinal Slope',
      measured: `${params.rampSlopePercent.toFixed(2)}%`,
      target: `<= ${params.maxRampSlopePercent.toFixed(2)}%`,
      pass: params.rampSlopePercent <= params.maxRampSlopePercent,
    },
    {
      criterion: 'Wheelchair Turning Circle',
      measured: `${params.turningCircleMm} mm`,
      target: `>= ${params.minTurningCircleMm} mm`,
      pass: params.turningCircleMm >= params.minTurningCircleMm,
    },
  ];
}

export function calcArchitecturalTakeoff(params: {
  wallLengthM: number;
  wallHeightM: number;
  openingsAreaM2: number;
  floorAreaM2: number;
  doorOpeningWidthsM: number;
  roomPerimeterM: number;
  wastagePercent: number;
}): {
  grossWallM2: number;
  netWallM2: number;
  netWallWithWasteM2: number;
  floorWithWasteM2: number;
  skirtingLengthM: number;
  ceilingM2: number;
} {
  const grossWall = Math.max(0, params.wallLengthM * params.wallHeightM);
  const netWall = Math.max(0, grossWall - Math.max(0, params.openingsAreaM2));
  const factor = 1 + Math.max(0, params.wastagePercent) / 100;
  return {
    grossWallM2: Number(grossWall.toFixed(2)),
    netWallM2: Number(netWall.toFixed(2)),
    netWallWithWasteM2: Number((netWall * factor).toFixed(2)),
    floorWithWasteM2: Number((Math.max(0, params.floorAreaM2) * factor).toFixed(2)),
    skirtingLengthM: Number(Math.max(0, params.roomPerimeterM - params.doorOpeningWidthsM).toFixed(2)),
    ceilingM2: Number(Math.max(0, params.floorAreaM2).toFixed(2)),
  };
}

export function transformCadCoordinate(params: {
  x: number;
  y: number;
  originOffsetX: number;
  originOffsetY: number;
  rotationDeg: number;
  scaleFactor: number;
}): {
  polarRadius: number;
  polarAngleDeg: number;
  worldX: number;
  worldY: number;
} {
  const r = Math.hypot(params.x, params.y);
  const theta = (Math.atan2(params.y, params.x) * 180) / Math.PI;
  const rad = (params.rotationDeg * Math.PI) / 180;
  const sx = params.x * params.scaleFactor;
  const sy = params.y * params.scaleFactor;
  const worldX = params.originOffsetX + sx * Math.cos(rad) - sy * Math.sin(rad);
  const worldY = params.originOffsetY + sx * Math.sin(rad) + sy * Math.cos(rad);
  return {
    polarRadius: Number(r.toFixed(4)),
    polarAngleDeg: Number(theta.toFixed(3)),
    worldX: Number(worldX.toFixed(4)),
    worldY: Number(worldY.toFixed(4)),
  };
}
