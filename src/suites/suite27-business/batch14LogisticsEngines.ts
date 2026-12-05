import Decimal from 'decimal.js';

export interface FreightCostInput {
  weightKg: number;
  volumeCbm: number;
  distanceKm: number;
  ratePerKg: number;
  ratePerCbm: number;
  ratePerKm: number;
  handlingFee: number;
  fuelSurchargePct: number;
  flatSurcharge: number;
}

export interface FreightCostResult {
  ok: boolean;
  error?: string;
  weightCharge: number;
  volumeCharge: number;
  distanceCharge: number;
  baseFreight: number;
  handlingFee: number;
  fuelSurcharge: number;
  flatSurcharge: number;
  totalEstimatedCost: number;
}

export function calculateFreightCost(input: FreightCostInput): FreightCostResult {
  const vals = Object.values(input);
  if (vals.some((v) => !Number.isFinite(v) || v < 0)) {
    return {
      ok: false,
      error: 'All freight parameters must be zero or positive numbers.',
      weightCharge: 0,
      volumeCharge: 0,
      distanceCharge: 0,
      baseFreight: 0,
      handlingFee: 0,
      fuelSurcharge: 0,
      flatSurcharge: 0,
      totalEstimatedCost: 0,
    };
  }
  const weightCharge = new Decimal(input.weightKg).mul(input.ratePerKg);
  const volumeCharge = new Decimal(input.volumeCbm).mul(input.ratePerCbm);
  const distanceCharge = new Decimal(input.distanceKm).mul(input.ratePerKm);
  const baseFreight = weightCharge.add(volumeCharge).add(distanceCharge);
  const handlingFee = new Decimal(input.handlingFee);
  const fuelSurcharge = baseFreight.mul(input.fuelSurchargePct).div(100);
  const flatSurcharge = new Decimal(input.flatSurcharge);
  const total = baseFreight.add(handlingFee).add(fuelSurcharge).add(flatSurcharge);

  return {
    ok: true,
    weightCharge: weightCharge.toDecimalPlaces(2).toNumber(),
    volumeCharge: volumeCharge.toDecimalPlaces(2).toNumber(),
    distanceCharge: distanceCharge.toDecimalPlaces(2).toNumber(),
    baseFreight: baseFreight.toDecimalPlaces(2).toNumber(),
    handlingFee: handlingFee.toDecimalPlaces(2).toNumber(),
    fuelSurcharge: fuelSurcharge.toDecimalPlaces(2).toNumber(),
    flatSurcharge: flatSurcharge.toDecimalPlaces(2).toNumber(),
    totalEstimatedCost: total.toDecimalPlaces(2).toNumber(),
  };
}

export interface ChargeableWeightResult {
  ok: boolean;
  error?: string;
  totalVolumeCm3: number;
  totalVolumeCbm: number;
  volumetricWeightKg: number;
  actualWeightKg: number;
  chargeableWeightKg: number;
  basis: 'Actual Weight' | 'Volumetric Weight' | 'Equal';
}

export function calculateChargeableWeight(params: {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  pieces: number;
  actualWeightPerPieceKg: number;
  divisorCm3PerKg: number;
}): ChargeableWeightResult {
  const {lengthCm, widthCm, heightCm, pieces, actualWeightPerPieceKg, divisorCm3PerKg} = params;
  if (
    ![lengthCm, widthCm, heightCm, pieces, actualWeightPerPieceKg, divisorCm3PerKg].every(Number.isFinite) ||
    lengthCm <= 0 ||
    widthCm <= 0 ||
    heightCm <= 0 ||
    pieces <= 0 ||
    actualWeightPerPieceKg < 0 ||
    divisorCm3PerKg <= 0
  ) {
    return {
      ok: false,
      error: 'Dimensions, piece count, and volumetric divisor must be positive numbers.',
      totalVolumeCm3: 0,
      totalVolumeCbm: 0,
      volumetricWeightKg: 0,
      actualWeightKg: 0,
      chargeableWeightKg: 0,
      basis: 'Equal',
    };
  }
  const totalVolumeCm3 = lengthCm * widthCm * heightCm * pieces;
  const totalVolumeCbm = totalVolumeCm3 / 1_000_000;
  const volumetricWeightKg = totalVolumeCm3 / divisorCm3PerKg;
  const actualWeightKg = actualWeightPerPieceKg * pieces;
  const chargeableWeightKg = Math.max(actualWeightKg, volumetricWeightKg);
  const basis =
    Math.abs(actualWeightKg - volumetricWeightKg) < 0.005
      ? 'Equal'
      : volumetricWeightKg > actualWeightKg
        ? 'Volumetric Weight'
        : 'Actual Weight';

  return {
    ok: true,
    totalVolumeCm3: Number(totalVolumeCm3.toFixed(2)),
    totalVolumeCbm: Number(totalVolumeCbm.toFixed(4)),
    volumetricWeightKg: Number(volumetricWeightKg.toFixed(3)),
    actualWeightKg: Number(actualWeightKg.toFixed(3)),
    chargeableWeightKg: Number(chargeableWeightKg.toFixed(3)),
    basis,
  };
}

export function calculateDimensionalWeight(params: {
  length: number;
  width: number;
  height: number;
  unit: 'cm' | 'm' | 'in';
  dimFactor: number;
  factorBasis: 'cm3_per_kg' | 'in3_per_lb';
}): {
  ok: boolean;
  error?: string;
  dimWeightKg: number;
  dimWeightLb: number;
  volumeCm3: number;
  volumeIn3: number;
} {
  const {length, width, height, unit, dimFactor, factorBasis} = params;
  if (![length, width, height, dimFactor].every(Number.isFinite) || length <= 0 || width <= 0 || height <= 0 || dimFactor <= 0) {
    return {ok: false, error: 'All dimensions and DIM factor must be positive.', dimWeightKg: 0, dimWeightLb: 0, volumeCm3: 0, volumeIn3: 0};
  }
  const toCm = unit === 'cm' ? 1 : unit === 'm' ? 100 : 2.54;
  const lCm = length * toCm;
  const wCm = width * toCm;
  const hCm = height * toCm;
  const volumeCm3 = lCm * wCm * hCm;
  const volumeIn3 = volumeCm3 / Math.pow(2.54, 3);

  let dimWeightKg = 0;
  let dimWeightLb = 0;
  if (factorBasis === 'cm3_per_kg') {
    dimWeightKg = volumeCm3 / dimFactor;
    dimWeightLb = dimWeightKg * 2.2046226218;
  } else {
    dimWeightLb = volumeIn3 / dimFactor;
    dimWeightKg = dimWeightLb / 2.2046226218;
  }

  return {
    ok: true,
    dimWeightKg: Number(dimWeightKg.toFixed(3)),
    dimWeightLb: Number(dimWeightLb.toFixed(3)),
    volumeCm3: Number(volumeCm3.toFixed(1)),
    volumeIn3: Number(volumeIn3.toFixed(1)),
  };
}

export interface ContainerPlanResult {
  ok: boolean;
  error?: string;
  containerVolumeCbm: number;
  boxVolumeCbm: number;
  fixedCount: number;
  bestOrientationCount: number;
  bestOrientationDims: [number, number, number];
  bestGrid: [number, number, number];
  fixedGrid: [number, number, number];
  maxByWeight: number | null;
  effectiveCount: number;
  volumeUtilPct: number;
  weightUtilPct: number | null;
  totalCargoWeightKg: number;
}

export function calculateContainerLoad(params: {
  contLcm: number;
  contWcm: number;
  contHcm: number;
  maxPayloadKg: number;
  boxLcm: number;
  boxWcm: number;
  boxHcm: number;
  boxWeightKg: number;
  allowRotation: boolean;
}): ContainerPlanResult {
  const {contLcm, contWcm, contHcm, maxPayloadKg, boxLcm, boxWcm, boxHcm, boxWeightKg, allowRotation} = params;
  if (
    ![contLcm, contWcm, contHcm, boxLcm, boxWcm, boxHcm, boxWeightKg, maxPayloadKg].every(Number.isFinite) ||
    contLcm <= 0 ||
    contWcm <= 0 ||
    contHcm <= 0 ||
    boxLcm <= 0 ||
    boxWcm <= 0 ||
    boxHcm <= 0 ||
    boxWeightKg < 0 ||
    maxPayloadKg < 0
  ) {
    return {
      ok: false,
      error: 'Container and carton dimensions must be positive numbers.',
      containerVolumeCbm: 0,
      boxVolumeCbm: 0,
      fixedCount: 0,
      bestOrientationCount: 0,
      bestOrientationDims: [0, 0, 0],
      bestGrid: [0, 0, 0],
      fixedGrid: [0, 0, 0],
      maxByWeight: null,
      effectiveCount: 0,
      volumeUtilPct: 0,
      weightUtilPct: null,
      totalCargoWeightKg: 0,
    };
  }

  const fixedGrid: [number, number, number] = [
    Math.floor(contLcm / boxLcm),
    Math.floor(contWcm / boxWcm),
    Math.floor(contHcm / boxHcm),
  ];
  const fixedCount = fixedGrid[0] * fixedGrid[1] * fixedGrid[2];

  const perms: Array<[number, number, number]> = allowRotation
    ? [
        [boxLcm, boxWcm, boxHcm],
        [boxLcm, boxHcm, boxWcm],
        [boxWcm, boxLcm, boxHcm],
        [boxWcm, boxHcm, boxLcm],
        [boxHcm, boxLcm, boxWcm],
        [boxHcm, boxWcm, boxLcm],
      ]
    : [[boxLcm, boxWcm, boxHcm]];

  let bestCount = -1;
  let bestDims: [number, number, number] = [boxLcm, boxWcm, boxHcm];
  let bestGrid: [number, number, number] = [0, 0, 0];

  for (const [bl, bw, bh] of perms) {
    const nx = Math.floor(contLcm / bl);
    const ny = Math.floor(contWcm / bw);
    const nz = Math.floor(contHcm / bh);
    const cnt = nx * ny * nz;
    if (cnt > bestCount) {
      bestCount = cnt;
      bestDims = [bl, bw, bh];
      bestGrid = [nx, ny, nz];
    }
  }

  const maxByWeight = boxWeightKg > 0 && maxPayloadKg > 0 ? Math.floor(maxPayloadKg / boxWeightKg) : null;
  const effectiveCount = maxByWeight !== null ? Math.min(bestCount, maxByWeight) : bestCount;
  const containerVolumeCbm = (contLcm * contWcm * contHcm) / 1_000_000;
  const boxVolumeCbm = (boxLcm * boxWcm * boxHcm) / 1_000_000;
  const volumeUtilPct = containerVolumeCbm > 0 ? Math.min(100, ((effectiveCount * boxVolumeCbm) / containerVolumeCbm) * 100) : 0;
  const totalCargoWeightKg = effectiveCount * boxWeightKg;
  const weightUtilPct = maxPayloadKg > 0 ? Math.min(100, (totalCargoWeightKg / maxPayloadKg) * 100) : null;

  return {
    ok: true,
    containerVolumeCbm: Number(containerVolumeCbm.toFixed(3)),
    boxVolumeCbm: Number(boxVolumeCbm.toFixed(5)),
    fixedCount,
    bestOrientationCount: Math.max(0, bestCount),
    bestOrientationDims: bestDims,
    bestGrid,
    fixedGrid,
    maxByWeight,
    effectiveCount: Math.max(0, effectiveCount),
    volumeUtilPct: Number(volumeUtilPct.toFixed(1)),
    weightUtilPct: weightUtilPct !== null ? Number(weightUtilPct.toFixed(1)) : null,
    totalCargoWeightKg: Number(totalCargoWeightKg.toFixed(2)),
  };
}

export interface PalletPlacementRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PalletPlanResult {
  ok: boolean;
  error?: string;
  selectedMode: 'lengthwise' | 'crosswise' | 'mixed';
  boxesPerLayer: number;
  layers: number;
  totalBoxes: number;
  maxByWeight: number | null;
  effectiveBoxes: number;
  stackHeightCm: number;
  totalLoadHeightCm: number;
  footprintUtilPct: number;
  totalCargoWeightKg: number;
  rects: PalletPlacementRect[];
}

export function calculatePalletPlan(params: {
  palletLcm: number;
  palletWcm: number;
  palletDeckHeightCm: number;
  maxStackHeightCm: number;
  maxPayloadKg: number;
  boxLcm: number;
  boxWcm: number;
  boxHcm: number;
  boxWeightKg: number;
  orientation: 'auto' | 'lengthwise' | 'crosswise' | 'mixed';
}): PalletPlanResult {
  const {palletLcm, palletWcm, palletDeckHeightCm, maxStackHeightCm, maxPayloadKg, boxLcm, boxWcm, boxHcm, boxWeightKg, orientation} = params;
  if (
    ![palletLcm, palletWcm, palletDeckHeightCm, maxStackHeightCm, maxPayloadKg, boxLcm, boxWcm, boxHcm, boxWeightKg].every(Number.isFinite) ||
    palletLcm <= 0 ||
    palletWcm <= 0 ||
    maxStackHeightCm <= palletDeckHeightCm ||
    boxLcm <= 0 ||
    boxWcm <= 0 ||
    boxHcm <= 0
  ) {
    return {
      ok: false,
      error: 'Pallet dimensions, max height (above deck), and carton size must be positive.',
      selectedMode: 'lengthwise',
      boxesPerLayer: 0,
      layers: 0,
      totalBoxes: 0,
      maxByWeight: null,
      effectiveBoxes: 0,
      stackHeightCm: 0,
      totalLoadHeightCm: 0,
      footprintUtilPct: 0,
      totalCargoWeightKg: 0,
      rects: [],
    };
  }

  const buildGrid = (bw: number, bh: number): PalletPlacementRect[] => {
    const cols = Math.floor(palletLcm / bw);
    const rows = Math.floor(palletWcm / bh);
    const out: PalletPlacementRect[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        out.push({x: c * bw, y: r * bh, w: bw, h: bh});
      }
    }
    return out;
  };

  const buildMixed = (): PalletPlacementRect[] => {
    // Try packing strips along Y using boxW first, then remaining strip using boxL
    let best: PalletPlacementRect[] = [];
    const maxColsA = Math.floor(palletLcm / boxLcm);
    for (let colsA = 0; colsA <= maxColsA; colsA++) {
      const usedX = colsA * boxLcm;
      const rowsA = Math.floor(palletWcm / boxWcm);
      const remX = palletLcm - usedX;
      const colsB = Math.floor(remX / boxWcm);
      const rowsB = Math.floor(palletWcm / boxLcm);
      const rects: PalletPlacementRect[] = [];
      for (let r = 0; r < rowsA; r++) {
        for (let c = 0; c < colsA; c++) {
          rects.push({x: c * boxLcm, y: r * boxWcm, w: boxLcm, h: boxWcm});
        }
      }
      for (let r = 0; r < rowsB; r++) {
        for (let c = 0; c < colsB; c++) {
          rects.push({x: usedX + c * boxWcm, y: r * boxLcm, w: boxWcm, h: boxLcm});
        }
      }
      if (rects.length > best.length) best = rects;
    }
    return best;
  };

  const lenRects = buildGrid(boxLcm, boxWcm);
  const crossRects = buildGrid(boxWcm, boxLcm);
  const mixRects = buildMixed();

  let selectedMode: 'lengthwise' | 'crosswise' | 'mixed' = 'lengthwise';
  let chosen = lenRects;

  if (orientation === 'crosswise') {
    selectedMode = 'crosswise';
    chosen = crossRects;
  } else if (orientation === 'mixed') {
    selectedMode = 'mixed';
    chosen = mixRects;
  } else if (orientation === 'auto') {
    if (crossRects.length > chosen.length) {
      selectedMode = 'crosswise';
      chosen = crossRects;
    }
    if (mixRects.length > chosen.length) {
      selectedMode = 'mixed';
      chosen = mixRects;
    }
  }

  const usableHeight = Math.max(0, maxStackHeightCm - palletDeckHeightCm);
  const layers = Math.floor(usableHeight / boxHcm);
  const boxesPerLayer = chosen.length;
  const totalBoxes = boxesPerLayer * layers;
  const maxByWeight = boxWeightKg > 0 && maxPayloadKg > 0 ? Math.floor(maxPayloadKg / boxWeightKg) : null;
  const effectiveBoxes = maxByWeight !== null ? Math.min(totalBoxes, maxByWeight) : totalBoxes;
  const actualLayers = boxesPerLayer > 0 ? Math.ceil(effectiveBoxes / boxesPerLayer) : 0;
  const stackHeightCm = actualLayers * boxHcm;
  const totalLoadHeightCm = stackHeightCm + palletDeckHeightCm;
  const usedArea = chosen.reduce((s, r) => s + r.w * r.h, 0);
  const palletArea = palletLcm * palletWcm;
  const footprintUtilPct = palletArea > 0 ? Math.min(100, (usedArea / palletArea) * 100) : 0;

  return {
    ok: true,
    selectedMode,
    boxesPerLayer,
    layers,
    totalBoxes,
    maxByWeight,
    effectiveBoxes,
    stackHeightCm: Number(stackHeightCm.toFixed(1)),
    totalLoadHeightCm: Number(totalLoadHeightCm.toFixed(1)),
    footprintUtilPct: Number(footprintUtilPct.toFixed(1)),
    totalCargoWeightKg: Number((effectiveBoxes * boxWeightKg).toFixed(2)),
    rects: chosen,
  };
}

export function calculateReorderPoint(params: {
  mode: 'fixed' | 'variability';
  avgDailyDemand: number;
  leadTimeDays: number;
  fixedSafetyStock: number;
  demandStdDevDaily: number;
  leadTimeStdDevDays: number;
  zScore: number;
}): {
  ok: boolean;
  error?: string;
  leadTimeDemand: number;
  safetyStock: number;
  reorderPoint: number;
} {
  const {mode, avgDailyDemand, leadTimeDays, fixedSafetyStock, demandStdDevDaily, leadTimeStdDevDays, zScore} = params;
  if (![avgDailyDemand, leadTimeDays, fixedSafetyStock, demandStdDevDaily, leadTimeStdDevDays, zScore].every(Number.isFinite) || avgDailyDemand < 0 || leadTimeDays < 0) {
    return {ok: false, error: 'Demand and lead time must be non-negative.', leadTimeDemand: 0, safetyStock: 0, reorderPoint: 0};
  }
  const leadTimeDemand = avgDailyDemand * leadTimeDays;
  let safetyStock = Math.max(0, fixedSafetyStock);
  if (mode === 'variability') {
    const variance = leadTimeDays * demandStdDevDaily * demandStdDevDaily + avgDailyDemand * avgDailyDemand * leadTimeStdDevDays * leadTimeStdDevDays;
    safetyStock = Math.max(0, zScore) * Math.sqrt(Math.max(0, variance));
  }
  const reorderPoint = leadTimeDemand + safetyStock;
  return {
    ok: true,
    leadTimeDemand: Number(leadTimeDemand.toFixed(2)),
    safetyStock: Number(safetyStock.toFixed(2)),
    reorderPoint: Math.ceil(reorderPoint),
  };
}

export function calculateEoq(params: {
  annualDemand: number;
  orderingCostPerOrder: number;
  holdingCostPerUnitYear: number;
}): {
  ok: boolean;
  error?: string;
  eoq: number;
  ordersPerYear: number;
  cycleDays: number;
  annualOrderingCost: number;
  annualHoldingCost: number;
  totalRelevantCost: number;
} {
  const {annualDemand, orderingCostPerOrder, holdingCostPerUnitYear} = params;
  if (![annualDemand, orderingCostPerOrder, holdingCostPerUnitYear].every(Number.isFinite) || annualDemand <= 0 || orderingCostPerOrder <= 0 || holdingCostPerUnitYear <= 0) {
    return {
      ok: false,
      error: 'Annual demand, ordering cost, and holding cost must all be strictly positive.',
      eoq: 0,
      ordersPerYear: 0,
      cycleDays: 0,
      annualOrderingCost: 0,
      annualHoldingCost: 0,
      totalRelevantCost: 0,
    };
  }
  const eoq = Math.sqrt((2 * annualDemand * orderingCostPerOrder) / holdingCostPerUnitYear);
  const ordersPerYear = annualDemand / eoq;
  const cycleDays = 365 / ordersPerYear;
  const annualOrderingCost = ordersPerYear * orderingCostPerOrder;
  const annualHoldingCost = (eoq / 2) * holdingCostPerUnitYear;
  return {
    ok: true,
    eoq: Number(eoq.toFixed(2)),
    ordersPerYear: Number(ordersPerYear.toFixed(2)),
    cycleDays: Number(cycleDays.toFixed(1)),
    annualOrderingCost: Number(annualOrderingCost.toFixed(2)),
    annualHoldingCost: Number(annualHoldingCost.toFixed(2)),
    totalRelevantCost: Number((annualOrderingCost + annualHoldingCost).toFixed(2)),
  };
}

export function forecastDemandMovingAverage(values: number[], windowSize: number, weights?: number[]): {
  ok: boolean;
  error?: string;
  smaForecast: number;
  wmaForecast: number;
  smaSeries: Array<number | null>;
  maeSma: number | null;
} {
  if (values.length < 2) {
    return {ok: false, error: 'Enter at least 2 historical periods.', smaForecast: 0, wmaForecast: 0, smaSeries: [], maeSma: null};
  }
  const w = Math.max(1, Math.min(values.length, Math.round(windowSize)));
  const tail = values.slice(-w);
  const smaForecast = tail.reduce((s, x) => s + x, 0) / w;

  const activeWeights =
    weights && weights.length === w && weights.every((x) => Number.isFinite(x) && x >= 0) && weights.some((x) => x > 0)
      ? weights
      : Array.from({length: w}, (_, idx) => idx + 1); // linear recency weights 1..w
  const weightSum = activeWeights.reduce((s, x) => s + x, 0);
  const wmaForecast = tail.reduce((s, x, idx) => s + x * activeWeights[idx], 0) / (weightSum || 1);

  const smaSeries: Array<number | null> = values.map((_, i) => {
    if (i < w) return null;
    const slice = values.slice(i - w, i);
    return Number((slice.reduce((s, x) => s + x, 0) / w).toFixed(2));
  });
  const errors = values
    .map((actual, i) => (smaSeries[i] !== null ? Math.abs(actual - (smaSeries[i] as number)) : null))
    .filter((x): x is number => x !== null);
  const maeSma = errors.length ? Number((errors.reduce((s, x) => s + x, 0) / errors.length).toFixed(2)) : null;

  return {
    ok: true,
    smaForecast: Number(smaForecast.toFixed(2)),
    wmaForecast: Number(wmaForecast.toFixed(2)),
    smaSeries,
    maeSma,
  };
}

export function calculateInventoryTurnover(params: {
  cogs: number;
  beginningInventory: number;
  endingInventory: number;
  periodDays?: number;
}): {
  ok: boolean;
  error?: string;
  averageInventory: number;
  turnoverRatio: number;
  daysInventoryOutstanding: number;
} {
  const {cogs, beginningInventory, endingInventory, periodDays = 365} = params;
  if (![cogs, beginningInventory, endingInventory, periodDays].every(Number.isFinite) || cogs < 0 || beginningInventory < 0 || endingInventory < 0 || periodDays <= 0) {
    return {ok: false, error: 'COGS, inventories, and period days must be valid non-negative inputs.', averageInventory: 0, turnoverRatio: 0, daysInventoryOutstanding: 0};
  }
  const averageInventory = (beginningInventory + endingInventory) / 2;
  if (averageInventory <= 0) {
    return {ok: false, error: 'Average inventory must be greater than zero.', averageInventory: 0, turnoverRatio: 0, daysInventoryOutstanding: 0};
  }
  const turnoverRatio = cogs / averageInventory;
  const daysInventoryOutstanding = turnoverRatio > 0 ? periodDays / turnoverRatio : 0;
  return {
    ok: true,
    averageInventory: Number(averageInventory.toFixed(2)),
    turnoverRatio: Number(turnoverRatio.toFixed(2)),
    daysInventoryOutstanding: Number(daysInventoryOutstanding.toFixed(1)),
  };
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface RouteStop {
  id: string;
  label: string;
  address: string;
  lat: number | null;
  lon: number | null;
  notes: string;
}

export function computeStopSequenceStats(stops: RouteStop[]): {
  totalStraightLineKm: number;
  missingCoordCount: number;
  legDistancesKm: Array<number | null>;
} {
  let total = 0;
  let missingCoordCount = 0;
  const legDistancesKm: Array<number | null> = [];
  for (let i = 0; i < stops.length; i++) {
    const s = stops[i];
    if (s.lat === null || s.lon === null || !Number.isFinite(s.lat) || !Number.isFinite(s.lon)) {
      missingCoordCount++;
    }
    if (i === 0) {
      legDistancesKm.push(0);
    } else {
      const prev = stops[i - 1];
      if (
        prev.lat !== null &&
        prev.lon !== null &&
        s.lat !== null &&
        s.lon !== null &&
        Number.isFinite(prev.lat) &&
        Number.isFinite(prev.lon) &&
        Number.isFinite(s.lat) &&
        Number.isFinite(s.lon)
      ) {
        const d = haversineKm(prev.lat, prev.lon, s.lat, s.lon);
        total += d;
        legDistancesKm.push(Number(d.toFixed(2)));
      } else {
        legDistancesKm.push(null);
      }
    }
  }
  return {totalStraightLineKm: Number(total.toFixed(2)), missingCoordCount, legDistancesKm};
}

export function nearestNeighborOrderStops(stops: RouteStop[]): RouteStop[] {
  if (stops.length <= 2) return [...stops];
  const withCoords = stops.filter((s) => s.lat !== null && s.lon !== null && Number.isFinite(s.lat) && Number.isFinite(s.lon));
  const withoutCoords = stops.filter((s) => !(s.lat !== null && s.lon !== null && Number.isFinite(s.lat) && Number.isFinite(s.lon)));
  if (withCoords.length <= 2) return [...withCoords, ...withoutCoords];

  const remaining = [...withCoords];
  const ordered: RouteStop[] = [remaining.shift()!];
  while (remaining.length) {
    const last = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(last.lat!, last.lon!, remaining[i].lat!, remaining[i].lon!);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return [...ordered, ...withoutCoords];
}

export function scoreSupplierWeighted(params: {
  onTimePct: number;
  defectFreePct: number;
  costScorePct: number;
  wDelivery: number;
  wQuality: number;
  wCost: number;
}): {ok: boolean; error?: string; weightedScore: number} {
  const {onTimePct, defectFreePct, costScorePct, wDelivery, wQuality, wCost} = params;
  const sumW = wDelivery + wQuality + wCost;
  if (![onTimePct, defectFreePct, costScorePct, wDelivery, wQuality, wCost].every(Number.isFinite) || sumW <= 0) {
    return {ok: false, error: 'Weights must sum to a positive number.', weightedScore: 0};
  }
  const weighted = (onTimePct * wDelivery + defectFreePct * wQuality + costScorePct * wCost) / sumW;
  return {ok: true, weightedScore: Number(weighted.toFixed(2))};
}
