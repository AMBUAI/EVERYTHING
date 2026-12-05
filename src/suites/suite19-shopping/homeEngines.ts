import Decimal from 'decimal.js';

export type AreaUnit = 'm2' | 'ft2' | 'yd2';
export type LengthUnit = 'm' | 'cm' | 'ft' | 'in';

export function toMeters(value: number, unit: LengthUnit): number {
  switch (unit) {
    case 'm': return value;
    case 'cm': return value / 100;
    case 'ft': return value * 0.3048;
    case 'in': return value * 0.0254;
  }
}

export function convertAreaFromM2(m2: number, unit: AreaUnit): number {
  switch (unit) {
    case 'm2': return m2;
    case 'ft2': return m2 / 0.09290304;
    case 'yd2': return m2 / 0.83612736;
  }
}

export function areaToM2(val: number, unit: AreaUnit): number {
  switch (unit) {
    case 'm2': return val;
    case 'ft2': return val * 0.09290304;
    case 'yd2': return val * 0.83612736;
  }
}

export interface RoomSectionInput {
  id: string;
  label: string;
  shape: 'rectangle' | 'square' | 'triangle' | 'circle';
  a: number; // width / side / base / radius
  b?: number; // length / height
  unit: LengthUnit;
}

export function calcRoomArea(sections: RoomSectionInput[]):
  | {
      ok: true;
      sections: Array<{id: string; label: string; shape: string; areaM2: number; areaFt2: number; areaYd2: number}>;
      totalM2: number;
      totalFt2: number;
      totalYd2: number;
    }
  | {ok: false; error: string} {
  if (!sections.length) return {ok: false, error: 'Add at least one room section.'};
  const breakdown: Array<{id: string; label: string; shape: string; areaM2: number; areaFt2: number; areaYd2: number}> = [];
  let totalM2 = 0;

  for (const s of sections) {
    const aM = toMeters(s.a, s.unit);
    const bM = toMeters(s.b ?? s.a, s.unit);
    if (!Number.isFinite(aM) || aM <= 0) return {ok: false, error: `Section "${s.label}" requires positive dimensions.`};
    if ((s.shape === 'rectangle' || s.shape === 'triangle') && (!Number.isFinite(bM) || bM <= 0)) {
      return {ok: false, error: `Section "${s.label}" requires both dimensions > 0.`};
    }

    let areaM2 = 0;
    if (s.shape === 'rectangle') areaM2 = aM * bM;
    else if (s.shape === 'square') areaM2 = aM * aM;
    else if (s.shape === 'triangle') areaM2 = 0.5 * aM * bM;
    else areaM2 = Math.PI * aM * aM;

    totalM2 += areaM2;
    breakdown.push({
      id: s.id,
      label: s.label || s.shape,
      shape: s.shape,
      areaM2: Number(areaM2.toFixed(4)),
      areaFt2: Number(convertAreaFromM2(areaM2, 'ft2').toFixed(2)),
      areaYd2: Number(convertAreaFromM2(areaM2, 'yd2').toFixed(2)),
    });
  }

  return {
    ok: true,
    sections: breakdown,
    totalM2: Number(totalM2.toFixed(4)),
    totalFt2: Number(convertAreaFromM2(totalM2, 'ft2').toFixed(2)),
    totalYd2: Number(convertAreaFromM2(totalM2, 'yd2').toFixed(2)),
  };
}

export interface WallOpeningInput {
  label: string;
  width: number;
  height: number;
  count: number;
}

export function calcWallArea(params: {
  wallWidth: number;
  wallHeight: number;
  wallCount: number;
  unit: LengthUnit;
  openings: WallOpeningInput[];
}):
  | {
      ok: true;
      grossM2: number;
      excludedM2: number;
      netM2: number;
      netFt2: number;
      exceededWarning: boolean;
    }
  | {ok: false; error: string} {
  const wM = toMeters(params.wallWidth, params.unit);
  const hM = toMeters(params.wallHeight, params.unit);
  const count = Math.floor(params.wallCount);
  if (!Number.isFinite(wM) || wM <= 0 || !Number.isFinite(hM) || hM <= 0 || count <= 0) {
    return {ok: false, error: 'Wall width, height, and count must all be positive.'};
  }
  const grossM2 = wM * hM * count;
  let excludedM2 = 0;
  for (const op of params.openings) {
    const ow = toMeters(op.width, params.unit);
    const oh = toMeters(op.height, params.unit);
    const oc = Math.max(0, Math.floor(op.count));
    if (!Number.isFinite(ow) || ow < 0 || !Number.isFinite(oh) || oh < 0) {
      return {ok: false, error: `Invalid opening dimension for "${op.label}".`};
    }
    excludedM2 += ow * oh * oc;
  }
  const exceededWarning = excludedM2 > grossM2;
  const netM2 = Math.max(0, grossM2 - excludedM2);
  return {
    ok: true,
    grossM2: Number(grossM2.toFixed(3)),
    excludedM2: Number(excludedM2.toFixed(3)),
    netM2: Number(netM2.toFixed(3)),
    netFt2: Number(convertAreaFromM2(netM2, 'ft2').toFixed(2)),
    exceededWarning,
  };
}

export function calcPaintQuantity(params: {
  wallAreaM2: number;
  ceilingAreaM2?: number;
  coats: number;
  coverageM2PerLitre: number;
  wastagePct: number;
}):
  | {
      ok: true;
      totalSurfaceM2: number;
      totalCoatAreaM2: number;
      baseLitres: number;
      totalLitresWithWastage: number;
      gallonsUs: number;
    }
  | {ok: false; error: string} {
  const wall = params.wallAreaM2;
  const ceil = params.ceilingAreaM2 ?? 0;
  const coats = Math.floor(params.coats);
  const cov = params.coverageM2PerLitre;
  const waste = params.wastagePct;

  if (!Number.isFinite(wall) || wall < 0 || !Number.isFinite(ceil) || ceil < 0 || wall + ceil <= 0) {
    return {ok: false, error: 'Total surface area must be greater than zero.'};
  }
  if (coats < 1 || !Number.isFinite(cov) || cov <= 0 || !Number.isFinite(waste) || waste < 0) {
    return {ok: false, error: 'Coats (>=1), coverage (>0), and wastage (>=0%) must be valid.'};
  }

  const totalSurfaceM2 = wall + ceil;
  const totalCoatAreaM2 = totalSurfaceM2 * coats;
  const baseLitres = totalCoatAreaM2 / cov;
  const totalLitresWithWastage = baseLitres * (1 + waste / 100);
  return {
    ok: true,
    totalSurfaceM2: Number(totalSurfaceM2.toFixed(2)),
    totalCoatAreaM2: Number(totalCoatAreaM2.toFixed(2)),
    baseLitres: Number(baseLitres.toFixed(2)),
    totalLitresWithWastage: Number(totalLitresWithWastage.toFixed(2)),
    gallonsUs: Number((totalLitresWithWastage / 3.785411784).toFixed(2)),
  };
}

export function calcFlooringMaterials(params: {
  floorAreaM2: number;
  pieceLengthCm: number;
  pieceWidthCm: number;
  groutMm: number;
  wastagePct: number;
}):
  | {
      ok: true;
      singlePieceM2: number;
      effectiveCellM2: number;
      netPieces: number;
      totalPieces: number;
      extraPieces: number;
      totalCoverageM2: number;
      extraMaterialM2: number;
    }
  | {ok: false; error: string} {
  const {floorAreaM2, pieceLengthCm, pieceWidthCm, groutMm, wastagePct} = params;
  if (!Number.isFinite(floorAreaM2) || floorAreaM2 <= 0 || pieceLengthCm <= 0 || pieceWidthCm <= 0 || groutMm < 0 || wastagePct < 0) {
    return {ok: false, error: 'Enter positive floor area, tile dimensions, and non-negative grout/wastage.'};
  }
  const lenM = pieceLengthCm / 100;
  const widM = pieceWidthCm / 100;
  const groutM = groutMm / 1000;
  const singlePieceM2 = lenM * widM;
  const effectiveCellM2 = (lenM + groutM) * (widM + groutM);

  const netPieces = Math.ceil(floorAreaM2 / effectiveCellM2);
  const totalPieces = Math.ceil((floorAreaM2 / effectiveCellM2) * (1 + wastagePct / 100));
  const extraPieces = totalPieces - netPieces;
  const totalCoverageM2 = totalPieces * singlePieceM2;
  const extraMaterialM2 = Math.max(0, totalCoverageM2 - floorAreaM2);

  return {
    ok: true,
    singlePieceM2: Number(singlePieceM2.toFixed(4)),
    effectiveCellM2: Number(effectiveCellM2.toFixed(4)),
    netPieces,
    totalPieces,
    extraPieces,
    totalCoverageM2: Number(totalCoverageM2.toFixed(2)),
    extraMaterialM2: Number(extraMaterialM2.toFixed(2)),
  };
}

export function calcTileLayout(params: {
  roomWidthM: number;
  roomLengthM: number;
  tileWidthCm: number;
  tileLengthCm: number;
  orientation: 'standard' | 'rotated90' | 'diagonal45';
  groutMm: number;
  wastagePct: number;
}):
  | {
      ok: true;
      areaM2: number;
      cols: number;
      rows: number;
      gridCount: number;
      totalWithWastage: number;
      effTileWcm: number;
      effTileLcm: number;
    }
  | {ok: false; error: string} {
  const {roomWidthM, roomLengthM, tileWidthCm, tileLengthCm, orientation, groutMm, wastagePct} = params;
  if (roomWidthM <= 0 || roomLengthM <= 0 || tileWidthCm <= 0 || tileLengthCm <= 0 || groutMm < 0 || wastagePct < 0) {
    return {ok: false, error: 'Room and tile dimensions must be positive.'};
  }
  const effTileWcm = orientation === 'rotated90' ? tileLengthCm : tileWidthCm;
  const effTileLcm = orientation === 'rotated90' ? tileWidthCm : tileLengthCm;
  const stepWm = (effTileWcm + groutMm / 10) / 100;
  const stepLm = (effTileLcm + groutMm / 10) / 100;

  const cols = Math.ceil(roomWidthM / stepWm);
  const rows = Math.ceil(roomLengthM / stepLm);
  const areaM2 = roomWidthM * roomLengthM;
  const baseTiles = orientation === 'diagonal45'
    ? Math.ceil((areaM2 / (stepWm * stepLm)) * 1.1) // 10% inherent diagonal edge cut allowance before wastage
    : cols * rows;
  const totalWithWastage = Math.ceil(baseTiles * (1 + wastagePct / 100));

  return {
    ok: true,
    areaM2: Number(areaM2.toFixed(2)),
    cols,
    rows,
    gridCount: baseTiles,
    totalWithWastage,
    effTileWcm,
    effTileLcm,
  };
}

export function calcWallpaperRolls(params: {
  wallWidthM: number;
  wallHeightM: number;
  wallCount: number;
  rollWidthCm: number;
  rollLengthM: number;
  patternRepeatCm: number;
  wastagePct: number;
}):
  | {
      ok: true;
      effectiveDropM: number;
      stripsNeeded: number;
      stripsPerRoll: number;
      estimatedRolls: number;
      totalWallAreaM2: number;
    }
  | {ok: false; error: string} {
  const {wallWidthM, wallHeightM, wallCount, rollWidthCm, rollLengthM, patternRepeatCm, wastagePct} = params;
  if (wallWidthM <= 0 || wallHeightM <= 0 || wallCount < 1 || rollWidthCm <= 0 || rollLengthM <= 0 || patternRepeatCm < 0 || wastagePct < 0) {
    return {ok: false, error: 'Enter valid positive dimensions for walls and wallpaper rolls.'};
  }
  const rollWidthM = rollWidthCm / 100;
  const repeatM = patternRepeatCm / 100;
  // Each vertical drop needs height + trim (0.1m) rounded up to next multiple of pattern repeat if repeat > 0
  const baseDropM = wallHeightM + 0.1;
  const effectiveDropM = repeatM > 0 ? Math.ceil(baseDropM / repeatM) * repeatM : baseDropM;
  const stripsPerRoll = Math.floor(rollLengthM / effectiveDropM);
  if (stripsPerRoll < 1) {
    return {ok: false, error: 'Roll length is shorter than a single wall drop + pattern repeat.'};
  }
  const stripsPerWall = Math.ceil(wallWidthM / rollWidthM);
  const stripsNeeded = stripsPerWall * Math.floor(wallCount);
  const rollsBase = Math.ceil(stripsNeeded / stripsPerRoll);
  const estimatedRolls = Math.ceil(rollsBase * (1 + wastagePct / 100));

  return {
    ok: true,
    effectiveDropM: Number(effectiveDropM.toFixed(2)),
    stripsNeeded,
    stripsPerRoll,
    estimatedRolls,
    totalWallAreaM2: Number((wallWidthM * wallHeightM * wallCount).toFixed(2)),
  };
}

export function calcCurtainSize(params: {
  windowWidthCm: number;
  desiredDropCm: number;
  fullnessRatio: number;
  panels: number;
  hemAllowanceCm: number;
  sideAllowanceCm?: number;
}):
  | {
      ok: true;
      totalGatheredWidthCm: number;
      widthPerPanelCm: number;
      cutDropPerPanelCm: number;
      totalFabricLengthM: number;
    }
  | {ok: false; error: string} {
  const {windowWidthCm, desiredDropCm, fullnessRatio, panels, hemAllowanceCm, sideAllowanceCm = 8} = params;
  if (windowWidthCm <= 0 || desiredDropCm <= 0 || fullnessRatio < 1 || panels < 1 || hemAllowanceCm < 0) {
    return {ok: false, error: 'Window width, drop, fullness (>=1), and panels (>=1) must be positive.'};
  }
  const totalGatheredWidthCm = windowWidthCm * fullnessRatio;
  const widthPerPanelCm = totalGatheredWidthCm / panels + sideAllowanceCm;
  const cutDropPerPanelCm = desiredDropCm + hemAllowanceCm;
  const totalFabricLengthM = (cutDropPerPanelCm * panels) / 100;
  return {
    ok: true,
    totalGatheredWidthCm: Number(totalGatheredWidthCm.toFixed(1)),
    widthPerPanelCm: Number(widthPerPanelCm.toFixed(1)),
    cutDropPerPanelCm: Number(cutDropPerPanelCm.toFixed(1)),
    totalFabricLengthM: Number(totalFabricLengthM.toFixed(2)),
  };
}

export function calcRoomVolume(sections: Array<{label: string; length: number; width: number; height: number; unit: LengthUnit}>):
  | {
      ok: true;
      sections: Array<{label: string; cubicMeters: number; litres: number; cubicFeet: number}>;
      totalM3: number;
      totalLitres: number;
      totalFt3: number;
    }
  | {ok: false; error: string} {
  if (!sections.length) return {ok: false, error: 'Add at least one room section.'};
  const out: Array<{label: string; cubicMeters: number; litres: number; cubicFeet: number}> = [];
  let totalM3 = 0;

  for (const s of sections) {
    const l = toMeters(s.length, s.unit);
    const w = toMeters(s.width, s.unit);
    const h = toMeters(s.height, s.unit);
    if (!Number.isFinite(l) || l <= 0 || !Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) {
      return {ok: false, error: `Section "${s.label}" dimensions must be positive.`};
    }
    const m3 = l * w * h;
    totalM3 += m3;
    out.push({
      label: s.label,
      cubicMeters: Number(m3.toFixed(3)),
      litres: Math.round(m3 * 1000),
      cubicFeet: Number((m3 * 35.3146667).toFixed(2)),
    });
  }

  return {
    ok: true,
    sections: out,
    totalM3: Number(totalM3.toFixed(3)),
    totalLitres: Math.round(totalM3 * 1000),
    totalFt3: Number((totalM3 * 35.3146667).toFixed(2)),
  };
}

export interface ConcreteSectionInput {
  id: string;
  label: string;
  type: 'slab' | 'footing' | 'column' | 'beam';
  lengthM: number; // for column: heightM
  widthM: number; // for column: diameterM
  depthM: number; // thickness / depth (unused for column)
  quantity: number;
}

export function calcConcreteVolume(sections: ConcreteSectionInput[], wastagePct: number):
  | {
      ok: true;
      breakdown: Array<{id: string; label: string; type: string; unitM3: number; subtotalM3: number}>;
      netM3: number;
      wastageM3: number;
      totalM3: number;
      totalFt3: number;
      totalYd3: number;
    }
  | {ok: false; error: string} {
  if (!sections.length || wastagePct < 0 || !Number.isFinite(wastagePct)) {
    return {ok: false, error: 'Provide at least one concrete section and non-negative wastage.'};
  }
  let netM3 = 0;
  const breakdown: Array<{id: string; label: string; type: string; unitM3: number; subtotalM3: number}> = [];

  for (const s of sections) {
    const qty = Math.max(1, Math.floor(s.quantity));
    if (s.lengthM <= 0 || s.widthM <= 0 || (s.type !== 'column' && s.depthM <= 0)) {
      return {ok: false, error: `All dimensions in "${s.label}" must be > 0.`};
    }
    const unitM3 = s.type === 'column'
      ? Math.PI * Math.pow(s.widthM / 2, 2) * s.lengthM
      : s.lengthM * s.widthM * s.depthM;
    const subtotalM3 = unitM3 * qty;
    netM3 += subtotalM3;
    breakdown.push({
      id: s.id,
      label: s.label,
      type: s.type,
      unitM3: Number(unitM3.toFixed(4)),
      subtotalM3: Number(subtotalM3.toFixed(4)),
    });
  }

  const wastageM3 = netM3 * (wastagePct / 100);
  const totalM3 = netM3 + wastageM3;
  return {
    ok: true,
    breakdown,
    netM3: Number(netM3.toFixed(3)),
    wastageM3: Number(wastageM3.toFixed(3)),
    totalM3: Number(totalM3.toFixed(3)),
    totalFt3: Number((totalM3 * 35.3146667).toFixed(2)),
    totalYd3: Number((totalM3 * 1.30795062).toFixed(2)),
  };
}

export function calcBrickQuantity(params: {
  wallLengthM: number;
  wallHeightM: number;
  brickLengthMm: number;
  brickHeightMm: number;
  mortarMm: number;
  wythes: 1 | 2;
  openingsM2: number;
  wastagePct: number;
}):
  | {
      ok: true;
      grossAreaM2: number;
      netAreaM2: number;
      bricksPerM2: number;
      netBricks: number;
      totalBricks: number;
    }
  | {ok: false; error: string} {
  const {wallLengthM, wallHeightM, brickLengthMm, brickHeightMm, mortarMm, wythes, openingsM2, wastagePct} = params;
  if (wallLengthM <= 0 || wallHeightM <= 0 || brickLengthMm <= 0 || brickHeightMm <= 0 || mortarMm < 0 || openingsM2 < 0 || wastagePct < 0) {
    return {ok: false, error: 'Wall and brick dimensions must be positive.'};
  }
  const grossAreaM2 = wallLengthM * wallHeightM;
  const netAreaM2 = Math.max(0, grossAreaM2 - openingsM2);
  const effCellM2 = ((brickLengthMm + mortarMm) / 1000) * ((brickHeightMm + mortarMm) / 1000);
  const bricksPerM2 = (1 / effCellM2) * wythes;
  const netBricks = Math.ceil(netAreaM2 * bricksPerM2);
  const totalBricks = Math.ceil(netBricks * (1 + wastagePct / 100));
  return {
    ok: true,
    grossAreaM2: Number(grossAreaM2.toFixed(2)),
    netAreaM2: Number(netAreaM2.toFixed(2)),
    bricksPerM2: Number(bricksPerM2.toFixed(1)),
    netBricks,
    totalBricks,
  };
}

export function calcRoofArea(params: {
  type: 'flat' | 'single_slope' | 'gable';
  footprintLengthM: number;
  footprintWidthM: number;
  overhangM: number;
  slopeMode: 'degrees' | 'pitch12';
  slopeValue: number;
}):
  | {
      ok: true;
      projectedAreaM2: number;
      pitchAngleDeg: number;
      slopeFactor: number;
      surfaceAreaM2: number;
      surfaceAreaFt2: number;
    }
  | {ok: false; error: string} {
  const {type, footprintLengthM, footprintWidthM, overhangM, slopeMode, slopeValue} = params;
  if (footprintLengthM <= 0 || footprintWidthM <= 0 || overhangM < 0 || slopeValue < 0) {
    return {ok: false, error: 'Footprint dimensions must be positive.'};
  }
  const effLen = footprintLengthM + 2 * overhangM;
  const effWid = footprintWidthM + 2 * overhangM;
  const projectedAreaM2 = effLen * effWid;

  let pitchAngleDeg = 0;
  if (type !== 'flat') {
    pitchAngleDeg = slopeMode === 'degrees'
      ? Math.min(80, slopeValue)
      : (Math.atan(slopeValue / 12) * 180) / Math.PI;
  }
  const rad = (pitchAngleDeg * Math.PI) / 180;
  const slopeFactor = 1 / Math.cos(rad);
  // Both single-slope and symmetric gable span total footprint width at cos(theta) projection: sum of sloped spans = projectedArea / cos(theta)
  const surfaceAreaM2 = projectedAreaM2 * slopeFactor;
  return {
    ok: true,
    projectedAreaM2: Number(projectedAreaM2.toFixed(2)),
    pitchAngleDeg: Number(pitchAngleDeg.toFixed(2)),
    slopeFactor: Number(slopeFactor.toFixed(4)),
    surfaceAreaM2: Number(surfaceAreaM2.toFixed(2)),
    surfaceAreaFt2: Number(convertAreaFromM2(surfaceAreaM2, 'ft2').toFixed(2)),
  };
}

export function calcStaircaseDimensions(params: {
  totalHeightCm: number;
  mode: 'byRisers' | 'byTargetRiser';
  riserCountOrTargetCm: number;
  treadDepthCm: number;
}):
  | {
      ok: true;
      riserCount: number;
      treadCount: number;
      riserHeightCm: number;
      treadDepthCm: number;
      totalRunCm: number;
      slopeDeg: number;
      comfortRuleSumCm: number;
      stringerCm: number;
    }
  | {ok: false; error: string} {
  const {totalHeightCm, mode, riserCountOrTargetCm, treadDepthCm} = params;
  if (totalHeightCm <= 0 || riserCountOrTargetCm <= 0 || treadDepthCm <= 0) {
    return {ok: false, error: 'Height, riser parameter, and tread depth must all be positive.'};
  }
  const riserCount = mode === 'byRisers'
    ? Math.max(1, Math.round(riserCountOrTargetCm))
    : Math.max(1, Math.round(totalHeightCm / riserCountOrTargetCm));
  const riserHeightCm = totalHeightCm / riserCount;
  const treadCount = Math.max(1, riserCount - 1);
  const totalRunCm = treadCount * treadDepthCm;
  const slopeDeg = (Math.atan2(riserHeightCm, treadDepthCm) * 180) / Math.PI;
  const stringerCm = Math.hypot(totalHeightCm, totalRunCm);
  return {
    ok: true,
    riserCount,
    treadCount,
    riserHeightCm: Number(riserHeightCm.toFixed(2)),
    treadDepthCm: Number(treadDepthCm.toFixed(2)),
    totalRunCm: Number(totalRunCm.toFixed(1)),
    slopeDeg: Number(slopeDeg.toFixed(2)),
    comfortRuleSumCm: Number((2 * riserHeightCm + treadDepthCm).toFixed(1)),
    stringerCm: Number(stringerCm.toFixed(1)),
  };
}

export function calcSolarOutput(params: {
  panelWatts: number;
  panelCount: number;
  peakSunHours: number;
  efficiencyPct: number;
}):
  | {ok: true; systemKw: number; dailyKwh: number; monthlyKwh: number; yearlyKwh: number}
  | {ok: false; error: string} {
  const {panelWatts, panelCount, peakSunHours, efficiencyPct} = params;
  if (panelWatts <= 0 || panelCount < 1 || peakSunHours <= 0 || efficiencyPct <= 0 || efficiencyPct > 100) {
    return {ok: false, error: 'Provide valid panel capacity, count (>=1), peak sun hours, and efficiency (1–100%).'};
  }
  const systemKw = (panelWatts * panelCount) / 1000;
  const dailyKwh = systemKw * peakSunHours * (efficiencyPct / 100);
  return {
    ok: true,
    systemKw: Number(systemKw.toFixed(2)),
    dailyKwh: Number(dailyKwh.toFixed(2)),
    monthlyKwh: Number((dailyKwh * 30).toFixed(1)),
    yearlyKwh: Number((dailyKwh * 365).toFixed(1)),
  };
}

export function calcSolarRequirement(params: {
  dailyDemandKwh: number;
  peakSunHours: number;
  efficiencyPct: number;
  panelRatingWatts: number;
}):
  | {ok: true; requiredSystemKw: number; panelsNeeded: number; actualInstalledKw: number}
  | {ok: false; error: string} {
  const {dailyDemandKwh, peakSunHours, efficiencyPct, panelRatingWatts} = params;
  if (dailyDemandKwh <= 0 || peakSunHours <= 0 || efficiencyPct <= 0 || efficiencyPct > 100 || panelRatingWatts <= 0) {
    return {ok: false, error: 'Provide positive energy demand, sun hours, panel rating, and efficiency (1–100%).'};
  }
  const requiredSystemKw = dailyDemandKwh / (peakSunHours * (efficiencyPct / 100));
  const panelsNeeded = Math.ceil((requiredSystemKw * 1000) / panelRatingWatts);
  return {
    ok: true,
    requiredSystemKw: Number(requiredSystemKw.toFixed(2)),
    panelsNeeded,
    actualInstalledKw: Number(((panelsNeeded * panelRatingWatts) / 1000).toFixed(2)),
  };
}

export interface ElectricitySlab {
  label: string;
  unitsInSlab: number | null; // null => remaining/unlimited
  ratePerUnit: string;
}

export function calcElectricityBill(params: {
  unitsKwh: number;
  slabs: ElectricitySlab[];
  fixedCharge: string;
  extraCharges: Array<{label: string; amount: string}>;
}):
  | {
      ok: true;
      slabBreakdown: Array<{label: string; units: number; rate: string; amount: string}>;
      energyCharge: string;
      fixedCharge: string;
      extraChargeTotal: string;
      grandTotal: string;
    }
  | {ok: false; error: string} {
  if (!Number.isFinite(params.unitsKwh) || params.unitsKwh < 0) {
    return {ok: false, error: 'Consumed units must be zero or greater.'};
  }
  if (!params.slabs.length) {
    return {ok: false, error: 'Define at least one tariff slab.'};
  }
  let rem = new Decimal(params.unitsKwh);
  let energyTotal = new Decimal(0);
  const slabBreakdown: Array<{label: string; units: number; rate: string; amount: string}> = [];

  for (const s of params.slabs) {
    const rate = new Decimal(s.ratePerUnit || '0');
    if (rate.isNegative()) return {ok: false, error: `Tariff rate cannot be negative (${s.label}).`};
    const cap = s.unitsInSlab === null ? rem : Decimal.min(rem, new Decimal(Math.max(0, s.unitsInSlab)));
    const amt = cap.mul(rate);
    energyTotal = energyTotal.plus(amt);
    rem = rem.minus(cap);
    slabBreakdown.push({
      label: s.label,
      units: cap.toNumber(),
      rate: rate.toFixed(4).replace(/\.?0+$/, ''),
      amount: amt.toFixed(2),
    });
  }

  if (rem.gt(0)) {
    const lastRate = new Decimal(params.slabs[params.slabs.length - 1].ratePerUnit || '0');
    const amt = rem.mul(lastRate);
    energyTotal = energyTotal.plus(amt);
    slabBreakdown.push({
      label: 'Overflow units (last slab rate)',
      units: rem.toNumber(),
      rate: lastRate.toFixed(4).replace(/\.?0+$/, ''),
      amount: amt.toFixed(2),
    });
  }

  const fixedDec = new Decimal(params.fixedCharge || '0');
  let extraDec = new Decimal(0);
  for (const ex of params.extraCharges) {
    extraDec = extraDec.plus(new Decimal(ex.amount || '0'));
  }
  const grandTotal = energyTotal.plus(fixedDec).plus(extraDec);

  return {
    ok: true,
    slabBreakdown,
    energyCharge: energyTotal.toFixed(2),
    fixedCharge: fixedDec.toFixed(2),
    extraChargeTotal: extraDec.toFixed(2),
    grandTotal: grandTotal.toFixed(2),
  };
}

export function calcApplianceConsumption(appliances: Array<{id: string; name: string; watts: number; hoursPerDay: number; qty: number}>) {
  let totalDailyKwh = 0;
  const rows = appliances.map((a) => {
    const w = Math.max(0, a.watts);
    const h = Math.max(0, Math.min(24, a.hoursPerDay));
    const q = Math.max(0, Math.floor(a.qty));
    const dailyKwh = (w * h * q) / 1000;
    totalDailyKwh += dailyKwh;
    return {
      ...a,
      dailyKwh: Number(dailyKwh.toFixed(3)),
      monthlyKwh: Number((dailyKwh * 30).toFixed(2)),
    };
  });
  return {
    rows: rows.map((r) => ({
      ...r,
      sharePct: totalDailyKwh > 0 ? Number(((r.dailyKwh / totalDailyKwh) * 100).toFixed(1)) : 0,
    })),
    totalDailyKwh: Number(totalDailyKwh.toFixed(3)),
    totalMonthlyKwh: Number((totalDailyKwh * 30).toFixed(2)),
  };
}

export function calcApplianceRunningCost(params: {
  powerWatts: number;
  hoursPerDay: number;
  daysUsed: number;
  tariffPerKwh: string;
}):
  | {ok: true; kwhPerDay: number; totalKwh: number; dailyCost: string; totalCost: string}
  | {ok: false; error: string} {
  if (params.powerWatts <= 0 || params.hoursPerDay < 0 || params.hoursPerDay > 24 || params.daysUsed < 0) {
    return {ok: false, error: 'Provide positive power rating and valid hours (0–24) / days.'};
  }
  const kwhDay = (params.powerWatts * params.hoursPerDay) / 1000;
  const totalKwh = kwhDay * params.daysUsed;
  const rate = new Decimal(params.tariffPerKwh || '0');
  return {
    ok: true,
    kwhPerDay: Number(kwhDay.toFixed(3)),
    totalKwh: Number(totalKwh.toFixed(2)),
    dailyCost: rate.mul(kwhDay).toFixed(2),
    totalCost: rate.mul(totalKwh).toFixed(2),
  };
}

export function calcHomeMaintenanceTotal(
  tasks: Array<{category: string; labour: string; material: string}>,
  contingencyPct: string,
) {
  let labourSub = new Decimal(0);
  let matSub = new Decimal(0);
  for (const t of tasks) {
    labourSub = labourSub.plus(new Decimal(t.labour || '0'));
    matSub = matSub.plus(new Decimal(t.material || '0'));
  }
  const subtotal = labourSub.plus(matSub);
  const contAmt = subtotal.mul(new Decimal(contingencyPct || '0')).div(100);
  const grandTotal = subtotal.plus(contAmt);
  return {
    labourSubtotal: labourSub.toFixed(2),
    materialSubtotal: matSub.toFixed(2),
    subtotal: subtotal.toFixed(2),
    contingencyAmount: contAmt.toFixed(2),
    grandTotal: grandTotal.toFixed(2),
  };
}

export function compareRentalProperties(
  props: Array<{id: string; label: string; monthlyRent: string; deposit: string; maintenance: string; utilities: string}>,
) {
  return props.map((p) => {
    const rent = new Decimal(p.monthlyRent || '0');
    const dep = new Decimal(p.deposit || '0');
    const maint = new Decimal(p.maintenance || '0');
    const util = new Decimal(p.utilities || '0');
    const monthlyRecurring = rent.plus(maint).plus(util);
    const initialPayment = dep.plus(rent).plus(maint);
    const yearlyRecurringCost = monthlyRecurring.mul(12);
    const firstYearCashOut = yearlyRecurringCost.plus(dep);
    return {
      ...p,
      monthlyRecurring: monthlyRecurring.toFixed(2),
      initialPayment: initialPayment.toFixed(2),
      yearlyRecurringCost: yearlyRecurringCost.toFixed(2),
      firstYearCashOut: firstYearCashOut.toFixed(2),
    };
  });
}

export function calcRentDeposit(params: {
  monthlyRent: string;
  depositMode: 'months' | 'fixed';
  depositValue: string;
  advanceRentMonths: number;
  brokerage: string;
  otherCharges: string;
}) {
  const rent = new Decimal(params.monthlyRent || '0');
  const dep = params.depositMode === 'months' ? rent.mul(params.depositValue || '0') : new Decimal(params.depositValue || '0');
  const adv = rent.mul(Math.max(0, params.advanceRentMonths));
  const brok = new Decimal(params.brokerage || '0');
  const other = new Decimal(params.otherCharges || '0');
  const totalUpfront = dep.plus(adv).plus(brok).plus(other);
  return {
    depositAmount: dep.toFixed(2),
    advanceRentAmount: adv.toFixed(2),
    totalUpfront: totalUpfront.toFixed(2),
    refundableAmount: dep.toFixed(2),
    nonRefundableAmount: brok.plus(other).toFixed(2),
  };
}

export interface PropertyAreaUnitDef {
  id: string;
  label: string;
  factorM2: number;
  basisNote: string;
}

export const PROPERTY_AREA_UNITS: PropertyAreaUnitDef[] = [
  {id: 'm2', label: 'Square Metres (m²)', factorM2: 1, basisNote: 'SI standard base unit'},
  {id: 'ft2', label: 'Square Feet (ft²)', factorM2: 0.09290304, basisNote: 'International foot (1 ft = 0.3048 m)'},
  {id: 'yd2', label: 'Square Yards (yd²)', factorM2: 0.83612736, basisNote: '9 sq ft exact'},
  {id: 'acre', label: 'Acres (ac)', factorM2: 4046.8564224, basisNote: 'International acre (43,560 sq ft)'},
  {id: 'hectare', label: 'Hectares (ha)', factorM2: 10000, basisNote: '10,000 m² metric land unit'},
  {id: 'cent_south_india', label: 'Cent (South India / TN / KL)', factorM2: 40.468564224, basisNote: '1/100 Acre = 435.6 sq ft'},
  {id: 'guntha_mh_ka', label: 'Guntha (Maharashtra / Karnataka)', factorM2: 101.17141056, basisNote: '1/40 Acre = 1,089 sq ft'},
  {id: 'marla_punjab', label: 'Marla (Punjab / North India 272.25 ft²)', factorM2: 25.29285264, basisNote: 'Standard 272.25 sq ft Marla basis'},
  {id: 'kanal_20marla', label: 'Kanal (20 Marla North India)', factorM2: 505.8570528, basisNote: '1/8 Acre = 5,445 sq ft'},
  {id: 'bigha_up_raj', label: 'Pucca Bigha (UP / Rajasthan / Bihar)', factorM2: 2529.285264, basisNote: '3,025 sq yd (27,225 sq ft) standard Pucca Bigha'},
  {id: 'bigha_wb', label: 'Bigha (West Bengal / Assam)', factorM2: 1337.803776, basisNote: '20 Katha = 1,600 sq yd (14,400 sq ft)'},
  {id: 'tsubo_jp', label: 'Tsubo (Japan)', factorM2: 3.305785124, basisNote: '400/121 m² (~35.583 sq ft)'},
];

export function convertPropertyArea(value: number, fromUnitId: string):
  | {ok: true; m2: number; conversions: Array<PropertyAreaUnitDef & {value: number}>}
  | {ok: false; error: string} {
  if (!Number.isFinite(value) || value < 0) {
    return {ok: false, error: 'Area must be non-negative.'};
  }
  const src = PROPERTY_AREA_UNITS.find((u) => u.id === fromUnitId);
  if (!src) return {ok: false, error: 'Unsupported property area unit.'};
  const m2 = value * src.factorM2;
  return {
    ok: true,
    m2,
    conversions: PROPERTY_AREA_UNITS.map((u) => ({
      ...u,
      value: Number((m2 / u.factorM2).toFixed(6)),
    })),
  };
}

export function calcMovingVolume(items: Array<{id: string; name: string; qty: number; lCm: number; wCm: number; hCm: number}>) {
  let totalM3 = 0;
  const rows = items.map((it) => {
    const qty = Math.max(0, Math.floor(it.qty));
    const singleM3 = (Math.max(0, it.lCm) * Math.max(0, it.wCm) * Math.max(0, it.hCm)) / 1_000_000;
    const rowM3 = singleM3 * qty;
    totalM3 += rowM3;
    return {
      ...it,
      singleM3: Number(singleM3.toFixed(4)),
      rowM3: Number(rowM3.toFixed(3)),
      rowFt3: Number((rowM3 * 35.3146667).toFixed(2)),
    };
  });
  return {
    rows,
    totalM3: Number(totalM3.toFixed(3)),
    totalFt3: Number((totalM3 * 35.3146667).toFixed(2)),
  };
}
