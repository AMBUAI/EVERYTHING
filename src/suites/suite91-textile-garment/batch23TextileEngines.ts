import Decimal from 'decimal.js';

export function calcFabricConsumption(perGarmentM: number, garmentQty: number, wastagePct: number) {
  const netM = new Decimal(Math.max(0, perGarmentM || 0)).mul(Math.max(0, garmentQty || 0));
  const grossM = netM.mul(new Decimal(1).plus(new Decimal(Math.max(0, wastagePct || 0)).div(100)));
  const grossYards = grossM.div(0.9144);
  return {
    netMetres: Number(netM.toFixed(2)),
    grossMetres: Number(grossM.toFixed(2)),
    grossYards: Number(grossYards.toFixed(2)),
  };
}

export function calcFabricGsm(params: {
  sampleWeightG: number;
  mode: 'rect_cm' | 'circular_cm' | 'area_m2';
  widthCm?: number;
  heightCm?: number;
  diameterCm?: number;
  areaM2?: number;
}) {
  let areaM2 = 0;
  if (params.mode === 'rect_cm') {
    areaM2 = (Math.max(0, params.widthCm || 0) * Math.max(0, params.heightCm || 0)) / 10000;
  } else if (params.mode === 'circular_cm') {
    const rM = Math.max(0, params.diameterCm || 0) / 200;
    areaM2 = Math.PI * rM * rM;
  } else {
    areaM2 = Math.max(0, params.areaM2 || 0);
  }
  if (areaM2 <= 0) return {valid: false, areaM2: 0, gsm: 0, ozPerYd2: 0};
  const gsm = Math.max(0, params.sampleWeightG) / areaM2;
  const ozPerYd2 = gsm * 0.0294935247828;
  return {
    valid: true,
    areaM2: Number(areaM2.toFixed(5)),
    gsm: Number(gsm.toFixed(2)),
    ozPerYd2: Number(ozPerYd2.toFixed(2)),
  };
}

export function convertFabricLengthWeight(params: {
  value: number;
  unit: 'm' | 'yd' | 'kg' | 'lb';
  widthCm: number;
  gsm: number;
}) {
  const kgPerMetre = (Math.max(0, params.widthCm) / 100) * (Math.max(0, params.gsm) / 1000);
  if (kgPerMetre <= 0) {
    return {valid: false, metres: 0, yards: 0, kg: 0, lbs: 0, kgPerMetre: 0};
  }
  let metres = 0;
  const v = Math.max(0, params.value);
  if (params.unit === 'm') metres = v;
  else if (params.unit === 'yd') metres = v * 0.9144;
  else if (params.unit === 'kg') metres = v / kgPerMetre;
  else metres = (v * 0.45359237) / kgPerMetre;

  const yards = metres / 0.9144;
  const kg = metres * kgPerMetre;
  const lbs = kg / 0.45359237;
  return {
    valid: true,
    metres: Number(metres.toFixed(3)),
    yards: Number(yards.toFixed(3)),
    kg: Number(kg.toFixed(3)),
    lbs: Number(lbs.toFixed(3)),
    kgPerMetre: Number(kgPerMetre.toFixed(4)),
  };
}

export type YarnUnit = 'tex' | 'denier' | 'dtex' | 'nm' | 'ne';

export function convertYarnCount(value: number, unit: YarnUnit) {
  if (value <= 0) {
    return {valid: false, tex: 0, denier: 0, dtex: 0, nm: 0, ne: 0};
  }
  // Convert input to Tex (g per 1000 m)
  // Ne cotton constant: 590.541 / Tex (590.5414 = 1000 / (1.0936133 * 840 * 0.00220462...))
  const NE_CONST = 590.541;
  let tex = 0;
  if (unit === 'tex') tex = value;
  else if (unit === 'denier') tex = value / 9;
  else if (unit === 'dtex') tex = value / 10;
  else if (unit === 'nm') tex = 1000 / value;
  else tex = NE_CONST / value;

  return {
    valid: true,
    tex: Number(tex.toFixed(3)),
    denier: Number((tex * 9).toFixed(3)),
    dtex: Number((tex * 10).toFixed(3)),
    nm: Number((1000 / tex).toFixed(3)),
    ne: Number((NE_CONST / tex).toFixed(3)),
  };
}

export function calcYarnRequirement(fabricWeightKg: number, warpPct: number, wastagePct: number) {
  const grossFabricKg = new Decimal(Math.max(0, fabricWeightKg)).mul(
    new Decimal(1).plus(new Decimal(Math.max(0, wastagePct)).div(100))
  );
  const clampedWarp = Math.min(100, Math.max(0, warpPct));
  const warpKg = grossFabricKg.mul(clampedWarp).div(100);
  const weftKg = grossFabricKg.minus(warpKg);
  return {
    totalYarnKg: Number(grossFabricKg.toFixed(2)),
    warpKg: Number(warpKg.toFixed(2)),
    weftKg: Number(weftKg.toFixed(2)),
  };
}

export function calcDyeRecipe(params: {
  fabricWeightKg: number;
  liquorRatio: number; // e.g. 10 means 1:10
  items: Array<{id: string; name: string; basis: 'owf_pct' | 'g_per_l'; rate: number}>;
}) {
  const fabricGrams = new Decimal(Math.max(0, params.fabricWeightKg)).mul(1000);
  const waterLitres = new Decimal(Math.max(0, params.fabricWeightKg)).mul(Math.max(0, params.liquorRatio));
  const rows = params.items.map((it) => {
    const qtyGrams =
      it.basis === 'owf_pct'
        ? fabricGrams.mul(Math.max(0, it.rate)).div(100)
        : waterLitres.mul(Math.max(0, it.rate));
    return {
      ...it,
      qtyGrams: Number(qtyGrams.toFixed(2)),
      qtyKg: Number(qtyGrams.div(1000).toFixed(4)),
    };
  });
  return {
    fabricGrams: Number(fabricGrams.toFixed(1)),
    waterLitres: Number(waterLitres.toFixed(2)),
    rows,
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [0, 0, 0];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToLab([r8, g8, b8]: [number, number, number]): [number, number, number] {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = lin(r8);
  const g = lin(g8);
  const b = lin(b8);
  // D65 observer 2deg
  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  const y = (r * 0.2126729 + g * 0.7151522 + b * 0.072175) / 1.0;
  const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function compareColoursLab(hex1: string, hex2: string) {
  const rgb1 = hexToRgb(hex1);
  const rgb2 = hexToRgb(hex2);
  const lab1 = rgbToLab(rgb1);
  const lab2 = rgbToLab(rgb2);
  const deltaRgb = Math.sqrt(
    Math.pow(rgb1[0] - rgb2[0], 2) + Math.pow(rgb1[1] - rgb2[1], 2) + Math.pow(rgb1[2] - rgb2[2], 2)
  );
  const deltaE = Math.sqrt(
    Math.pow(lab1[0] - lab2[0], 2) + Math.pow(lab1[1] - lab2[1], 2) + Math.pow(lab1[2] - lab2[2], 2)
  );
  let band = 'Very Large Difference';
  if (deltaE < 1) band = 'Imperceptible (<1)';
  else if (deltaE < 2) band = 'Close Match (1–2)';
  else if (deltaE < 5) band = 'Noticeable Tolerance (2–5)';
  else if (deltaE < 12) band = 'Distinct Shade Shift (5–12)';
  return {
    rgb1,
    rgb2,
    lab1: lab1.map((v) => Number(v.toFixed(2))) as [number, number, number],
    lab2: lab2.map((v) => Number(v.toFixed(2))) as [number, number, number],
    deltaRgb: Number(deltaRgb.toFixed(2)),
    deltaE76: Number(deltaE.toFixed(2)),
    band,
  };
}

export interface RectPatternPiece {
  id: string;
  label: string;
  widthCm: number;
  heightCm: number;
  qty: number;
}

export interface PackedPiecePlacement {
  id: string;
  label: string;
  xCm: number;
  yCm: number;
  wCm: number;
  hCm: number;
}

/**
 * Simple shelf bin-packing for rectangular blocks onto fixed rollWidthCm.
 */
export function packRectangularLayout(pieces: RectPatternPiece[], rollWidthCm: number) {
  const W = Math.max(10, rollWidthCm || 150);
  const expanded: Array<{label: string; w: number; h: number}> = [];
  for (const p of pieces) {
    const count = Math.max(0, Math.round(p.qty));
    const pw = Math.max(1, p.widthCm);
    const ph = Math.max(1, p.heightCm);
    for (let i = 0; i < count; i++) {
      // Optionally rotate if portrait fits width better while keeping shelf low
      const fitsNormal = pw <= W;
      const fitsRot = ph <= W;
      if (fitsNormal) expanded.push({label: p.label, w: pw, h: ph});
      else if (fitsRot) expanded.push({label: p.label, w: ph, h: pw});
    }
  }
  expanded.sort((a, b) => b.h - a.h || b.w - a.w);

  const placements: PackedPiecePlacement[] = [];
  let cursorX = 0;
  let cursorY = 0;
  let shelfH = 0;
  let usedAreaCm2 = 0;

  expanded.forEach((item, idx) => {
    if (cursorX + item.w > W) {
      cursorX = 0;
      cursorY += shelfH;
      shelfH = 0;
    }
    placements.push({
      id: `pl-${idx}`,
      label: item.label,
      xCm: cursorX,
      yCm: cursorY,
      wCm: item.w,
      hCm: item.h,
    });
    cursorX += item.w;
    shelfH = Math.max(shelfH, item.h);
    usedAreaCm2 += item.w * item.h;
  });

  const totalLengthCm = Number((cursorY + shelfH).toFixed(1));
  const totalRollArea = W * totalLengthCm;
  const efficiencyPct = totalRollArea > 0 ? Number(((usedAreaCm2 / totalRollArea) * 100).toFixed(1)) : 0;

  return {
    rollWidthCm: W,
    placements,
    totalLengthCm,
    totalLengthM: Number((totalLengthCm / 100).toFixed(2)),
    efficiencyPct,
  };
}

export function analyseLineBalance(
  operations: Array<{id: string; name: string; samMin: number; workstations: number}>,
  targetOutputPerHr: number
) {
  const totalSam = operations.reduce((s, o) => s + Math.max(0, o.samMin), 0);
  const totalWorkstations = operations.reduce((s, o) => s + Math.max(1, o.workstations), 0);
  const cycleTimes = operations.map((o) => ({
    ...o,
    effectiveTimeMin: Number((Math.max(0, o.samMin) / Math.max(1, o.workstations)).toFixed(3)),
  }));
  const bottleneck = cycleTimes.reduce(
    (best, cur) => (cur.effectiveTimeMin > best.effectiveTimeMin ? cur : best),
    cycleTimes[0] || {name: 'None', effectiveTimeMin: 0}
  );
  const taktTimeMin = targetOutputPerHr > 0 ? Number((60 / targetOutputPerHr).toFixed(3)) : 0;
  const theoreticalWorkstations = taktTimeMin > 0 ? Number((totalSam / taktTimeMin).toFixed(2)) : 0;
  const lineEfficiencyPct =
    totalWorkstations > 0 && bottleneck.effectiveTimeMin > 0
      ? Number(((totalSam / (totalWorkstations * bottleneck.effectiveTimeMin)) * 100).toFixed(1))
      : 0;
  const lineHourlyCapacity = bottleneck.effectiveTimeMin > 0 ? Math.floor(60 / bottleneck.effectiveTimeMin) : 0;

  return {
    totalSam: Number(totalSam.toFixed(2)),
    totalWorkstations,
    taktTimeMin,
    theoreticalWorkstations,
    bottleneckName: bottleneck.name,
    bottleneckTimeMin: bottleneck.effectiveTimeMin,
    lineEfficiencyPct,
    lineHourlyCapacity,
    cycleTimes,
  };
}

export function calcTextileCapacity(machines: number, outputPerHr: number, efficiencyPct: number, shiftHours: number, days: number) {
  const dailyOut = new Decimal(Math.max(0, machines))
    .mul(Math.max(0, outputPerHr))
    .mul(Math.min(100, Math.max(0, efficiencyPct)) / 100)
    .mul(Math.max(0, shiftHours));
  const periodOut = dailyOut.mul(Math.max(0, days));
  return {
    dailyOutput: Math.round(dailyOut.toNumber()),
    periodOutput: Math.round(periodOut.toNumber()),
  };
}

export function calcGarmentCosting(params: {
  fabricCost: number;
  trimsCost: number;
  cmLabourCost: number;
  washFinishCost: number;
  packagingCost: number;
  overheadCost: number;
  marginPct: number;
}) {
  const unitCost = new Decimal(Math.max(0, params.fabricCost))
    .plus(Math.max(0, params.trimsCost))
    .plus(Math.max(0, params.cmLabourCost))
    .plus(Math.max(0, params.washFinishCost))
    .plus(Math.max(0, params.packagingCost))
    .plus(Math.max(0, params.overheadCost));
  const sellingPrice = unitCost.mul(new Decimal(1).plus(new Decimal(Math.max(0, params.marginPct)).div(100)));
  const profitPerUnit = sellingPrice.minus(unitCost);
  return {
    unitCost: Number(unitCost.toFixed(2)),
    sellingPrice: Number(sellingPrice.toFixed(2)),
    profitPerUnit: Number(profitPerUnit.toFixed(2)),
  };
}
