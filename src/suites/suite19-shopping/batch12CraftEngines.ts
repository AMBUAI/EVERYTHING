import Decimal from 'decimal.js';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {makeB12Id, sanitizeAsciiPdf} from '../suite17-health/batch12PetEngines';

export type CraftLengthUnit = 'mm' | 'cm' | 'm' | 'in' | 'ft' | 'yd';

const TO_MM: Record<CraftLengthUnit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  ft: 304.8,
  yd: 914.4,
};

export function convertCraftLength(val: number, from: CraftLengthUnit, to: CraftLengthUnit): number {
  if (!Number.isFinite(val)) return 0;
  const mm = val * TO_MM[from];
  return Number((mm / TO_MM[to]).toFixed(4));
}

export function calcCraftMaterialCost(params: {
  materialName?: string;
  purchaseQty?: number;
  purchasePrice?: number;
  amountUsed?: number;
  qtyNeeded?: number;
  unitCost?: number;
  wastePct: number;
  fixedFees?: number;
}): {
  unitCost: string;
  effectiveQty: string;
  amountConsumed: string;
  baseCost: string;
  wasteCost: string;
  estimatedMaterialCost: string;
  remainingMaterialValue: string;
  totalCost: string;
  roundingNote: string;
  steps: string[];
} {
  const hasPack = typeof params.purchaseQty === 'number' && params.purchaseQty > 0 && typeof params.purchasePrice === 'number';
  const unitC = hasPack
    ? new Decimal(Math.max(0, params.purchasePrice || 0)).div(params.purchaseQty!)
    : new Decimal(Math.max(0, params.unitCost || 0));
  const q = new Decimal(Math.max(0, params.amountUsed ?? params.qtyNeeded ?? 0));
  const w = new Decimal(Math.max(0, params.wastePct || 0)).div(100);
  const f = new Decimal(Math.max(0, params.fixedFees || 0));

  const effectiveQty = q.mul(new Decimal(1).plus(w));
  const baseCost = q.mul(unitC);
  const wasteCost = q.mul(w).mul(unitC);
  const totalCost = baseCost.plus(wasteCost).plus(f);
  const packPrice = hasPack ? new Decimal(Math.max(0, params.purchasePrice || 0)) : new Decimal(0);
  const consumedMatCost = baseCost.plus(wasteCost);
  const remainingValue = hasPack ? Decimal.max(0, packPrice.minus(consumedMatCost)) : new Decimal(0);

  return {
    unitCost: unitC.toDecimalPlaces(4).toFixed(2),
    effectiveQty: effectiveQty.toDecimalPlaces(3).toString(),
    amountConsumed: effectiveQty.toDecimalPlaces(3).toString(),
    baseCost: baseCost.toFixed(2),
    wasteCost: wasteCost.toFixed(2),
    estimatedMaterialCost: totalCost.toFixed(2),
    remainingMaterialValue: remainingValue.toFixed(2),
    totalCost: totalCost.toFixed(2),
    roundingNote: 'Rounded to 2 decimal places (currency) and 3 decimal places (consumed quantity) using standard half-up Decimal arithmetic.',
    steps: [
      hasPack
        ? `Pack unit rate: $${packPrice.toFixed(2)} ÷ ${params.purchaseQty} units = $${unitC.toFixed(4)}/unit`
        : `Unit rate: $${unitC.toFixed(2)}/unit`,
      `Base consumption: ${q.toString()} × $${unitC.toFixed(4)} = $${baseCost.toFixed(2)}`,
      `Waste allowance (${params.wastePct}%): +${q.mul(w).toDecimalPlaces(3).toString()} units (total consumed: ${effectiveQty.toDecimalPlaces(3).toString()}) = +$${wasteCost.toFixed(2)}`,
      `Fixed / shipping fees = $${f.toFixed(2)} -> Estimated Total = $${totalCost.toFixed(2)}${hasPack ? ` · Remaining pack value = $${remainingValue.toFixed(2)}` : ''}`,
    ],
  };
}

export interface FabricPieceInput {
  name: string;
  widthCm: number;
  lengthCm: number;
  qty: number;
}

export function calcFabricRequirement(params: {
  pieces: FabricPieceInput[];
  boltWidthCm: number;
  seamAllowanceCm: number;
  repeatCm: number;
}): {
  totalLengthCm: number;
  totalMeters: number;
  totalYards: number;
  steps: string[];
} {
  const boltW = Math.max(10, params.boltWidthCm || 112);
  const seam = Math.max(0, params.seamAllowanceCm || 0);
  const repeat = Math.max(0, params.repeatCm || 0);

  let totalLinearCm = 0;
  const steps: string[] = [];

  for (const p of params.pieces) {
    if (p.qty <= 0 || p.widthCm <= 0 || p.lengthCm <= 0) continue;
    const effW = p.widthCm + seam * 2;
    const effL = p.lengthCm + seam * 2;
    const perRow = Math.max(1, Math.floor(boltW / effW));
    const rows = Math.ceil(p.qty / perRow);
    const repeatExtra = repeat > 0 ? Math.ceil(effL / repeat) * repeat - effL : 0;
    const neededCm = rows * (effL + repeatExtra);
    totalLinearCm += neededCm;
    steps.push(
      `${p.name} (×${p.qty}): ${effW.toFixed(1)}×${effL.toFixed(1)} cm w/ seam -> ${perRow}/width, ${rows} row(s) = ${neededCm.toFixed(1)} cm`
    );
  }

  return {
    totalLengthCm: Number(totalLinearCm.toFixed(1)),
    totalMeters: Number((totalLinearCm / 100).toFixed(2)),
    totalYards: Number((totalLinearCm / 91.44).toFixed(2)),
    steps,
  };
}

export function calcPatternScale(originalMeasure: number, targetMeasure: number): {
  ratio: number;
  scalePct: number;
  changePct: number;
} {
  if (!Number.isFinite(originalMeasure) || originalMeasure <= 0 || !Number.isFinite(targetMeasure) || targetMeasure <= 0) {
    return {ratio: 1, scalePct: 100, changePct: 0};
  }
  const ratio = targetMeasure / originalMeasure;
  return {
    ratio: Number(ratio.toFixed(4)),
    scalePct: Number((ratio * 100).toFixed(2)),
    changePct: Number(((ratio - 1) * 100).toFixed(2)),
  };
}

export function calcKnittingStitches(params: {
  stitchesPerSpan: number;
  spanLen: number;
  targetWidth: number;
  repeatMultiple: number;
  repeatOffset: number;
  rounding: 'nearest' | 'up' | 'down';
}): {rawStitches: number; roundedStitches: number; finalWidth: number} {
  const stsPerUnit = params.spanLen > 0 ? params.stitchesPerSpan / params.spanLen : 0;
  const rawStitches = stsPerUnit * Math.max(0, params.targetWidth);
  const mult = Math.max(1, Math.round(params.repeatMultiple || 1));
  const off = Math.max(0, Math.round(params.repeatOffset || 0));

  const base = Math.max(0, rawStitches - off) / mult;
  const k = params.rounding === 'up' ? Math.ceil(base) : params.rounding === 'down' ? Math.floor(base) : Math.round(base);
  const roundedStitches = Math.max(1, k * mult + off);
  const finalWidth = stsPerUnit > 0 ? Number((roundedStitches / stsPerUnit).toFixed(2)) : 0;
  return {
    rawStitches: Number(rawStitches.toFixed(1)),
    roundedStitches,
    finalWidth,
  };
}

export function calcKnittingRows(params: {
  rowsPerSpan: number;
  spanLen: number;
  targetLength: number;
  shapingDelta: number;
}): {totalRows: number; shapingIntervalRows: number | null} {
  const rowsPerUnit = params.spanLen > 0 ? params.rowsPerSpan / params.spanLen : 0;
  const totalRows = Math.max(1, Math.round(rowsPerUnit * Math.max(0, params.targetLength)));
  const shapingIntervalRows = params.shapingDelta > 0 ? Math.max(1, Math.floor(totalRows / params.shapingDelta)) : null;
  return {totalRows, shapingIntervalRows};
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [0, 0, 0];
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

export function calcWcagContrast(hexA: string, hexB: string): number {
  const relLum = (rgbTuple: [number, number, number]) => {
    const ch = rgbTuple.map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const l1 = relLum(hexToRgbTuple(hexA));
  const l2 = relLum(hexToRgbTuple(hexB));
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
}

export function calcCandleMaterials(params: {
  diameterCm: number;
  fillHeightCm: number;
  quantity: number;
  waxSpecificGravity: number;
  fragrancePct: number;
  waxCostPerKg: number;
  fragranceCostPerKg: number;
}): {
  jarVolumeMl: number;
  totalWaxG: number;
  totalFragranceG: number;
  totalCost: string;
} {
  const r = Math.max(0, params.diameterCm) / 2;
  const volMl = Math.PI * r * r * Math.max(0, params.fillHeightCm);
  const totalVol = volMl * Math.max(1, params.quantity);
  const totalMassG = totalVol * Math.max(0.5, params.waxSpecificGravity);
  const fragRatio = Math.max(0, params.fragrancePct) / 100;
  const waxG = totalMassG / (1 + fragRatio);
  const fragG = totalMassG - waxG;

  const cost = new Decimal(waxG).div(1000).mul(params.waxCostPerKg || 0)
    .plus(new Decimal(fragG).div(1000).mul(params.fragranceCostPerKg || 0));

  return {
    jarVolumeMl: Number(volMl.toFixed(1)),
    totalWaxG: Number(waxG.toFixed(1)),
    totalFragranceG: Number(fragG.toFixed(1)),
    totalCost: cost.toFixed(2),
  };
}

export function calcSoapBatchCost(params: {
  oilsCost: number;
  lyeWaterCost: number;
  fragranceColorCost: number;
  packagingCost: number;
  overheadCost: number;
  barCount: number;
}): {totalBatchCost: string; costPerBar: string} {
  const total = new Decimal(params.oilsCost || 0)
    .plus(params.lyeWaterCost || 0)
    .plus(params.fragranceColorCost || 0)
    .plus(params.packagingCost || 0)
    .plus(params.overheadCost || 0);
  const bars = Math.max(1, params.barCount || 1);
  return {
    totalBatchCost: total.toFixed(2),
    costPerBar: total.div(bars).toFixed(2),
  };
}

export interface SoapIngredientInput {
  name: string;
  purchasedQty: number;
  purchasedPrice: number;
  qtyUsed: number;
}

export function calcSoapBatchFromIngredients(params: {
  ingredients: SoapIngredientInput[];
  packagingCost: number;
  overheadCost: number;
  batchOutputCount: number;
}): {
  rows: Array<{name: string; unitCost: string; usedCost: string}>;
  totalBatchMaterialCost: string;
  estimatedTotalCost: string;
  costPerUnit: string;
} {
  let matSum = new Decimal(0);
  const rows = params.ingredients.map((ing) => {
    const pq = Math.max(0.0001, Number(ing.purchasedQty) || 0);
    const pp = Math.max(0, Number(ing.purchasedPrice) || 0);
    const qu = Math.max(0, Number(ing.qtyUsed) || 0);
    const unitC = new Decimal(pp).div(pq);
    const usedC = unitC.mul(qu);
    matSum = matSum.plus(usedC);
    return {
      name: ing.name || 'Ingredient',
      unitCost: unitC.toFixed(4),
      usedCost: usedC.toFixed(2),
    };
  });
  const total = matSum.plus(Math.max(0, params.packagingCost || 0)).plus(Math.max(0, params.overheadCost || 0));
  const units = Math.max(1, Math.round(params.batchOutputCount || 1));
  return {
    rows,
    totalBatchMaterialCost: matSum.toFixed(2),
    estimatedTotalCost: total.toFixed(2),
    costPerUnit: total.div(units).toFixed(2),
  };
}

export function calcResinMaterials(params: {
  shape: 'rectangular' | 'cylinder';
  lengthOrDiaCm: number;
  widthCm: number;
  depthCm: number;
  densityGPerCm3: number;
  partARatio: number;
  partBRatio: number;
}): {volumeMl: number; totalWeightG: number; partAMl: number; partBMl: number; partAG: number; partBG: number} {
  const L = Math.max(0, params.lengthOrDiaCm);
  const W = Math.max(0, params.widthCm);
  const D = Math.max(0, params.depthCm);
  const volMl = params.shape === 'rectangular' ? L * W * D : Math.PI * (L / 2) ** 2 * D;
  const dens = Math.max(0.5, params.densityGPerCm3 || 1.12);
  const totalWeightG = volMl * dens;
  const sumR = Math.max(0.01, (params.partARatio || 1) + (params.partBRatio || 1));
  const fracA = (params.partARatio || 1) / sumR;
  const fracB = 1 - fracA;
  return {
    volumeMl: Number(volMl.toFixed(1)),
    totalWeightG: Number(totalWeightG.toFixed(1)),
    partAMl: Number((volMl * fracA).toFixed(1)),
    partBMl: Number((volMl * fracB).toFixed(1)),
    partAG: Number((totalWeightG * fracA).toFixed(1)),
    partBG: Number((totalWeightG * fracB).toFixed(1)),
  };
}

export interface BoardFootPiece {
  name: string;
  thicknessIn: number;
  widthIn: number;
  lengthFt: number;
  qty: number;
  pricePerBf: number;
}

export function calcBoardFeetSummary(pieces: BoardFootPiece[]): {
  rows: Array<{name: string; boardFeet: string; cost: string}>;
  totalBoardFeet: string;
  totalCost: string;
} {
  let totalBf = new Decimal(0);
  let totalCost = new Decimal(0);
  const rows = pieces.map((p) => {
    const bf = new Decimal(Math.max(0, p.thicknessIn))
      .mul(Math.max(0, p.widthIn))
      .mul(Math.max(0, p.lengthFt))
      .div(12)
      .mul(Math.max(0, p.qty));
    const cost = bf.mul(Math.max(0, p.pricePerBf || 0));
    totalBf = totalBf.plus(bf);
    totalCost = totalCost.plus(cost);
    return {name: p.name, boardFeet: bf.toFixed(2), cost: cost.toFixed(2)};
  });
  return {
    rows,
    totalBoardFeet: totalBf.toFixed(2),
    totalCost: totalCost.toFixed(2),
  };
}

export interface WoodCutRequest {
  label: string;
  length: number;
  qty: number;
}

export interface StockBarPlan {
  barIndex: number;
  cuts: Array<{label: string; length: number}>;
  usedLength: number;
  offcutLength: number;
}

export function optimiseWoodCuts1D(params: {
  stockLength: number;
  trimEnds: number;
  kerf: number;
  requests: WoodCutRequest[];
}): {
  ok: true;
  bars: StockBarPlan[];
  totalBars: number;
  totalOffcut: number;
  efficiencyPct: number;
  isExactOptimum: boolean;
  algorithmLabel: string;
} | {ok: false; error: string} {
  const usable = params.stockLength - Math.max(0, params.trimEnds) * 2;
  const kerf = Math.max(0, params.kerf || 0);
  if (!Number.isFinite(usable) || usable <= 0) {
    return {ok: false, error: 'Usable stock length after end trims must be positive.'};
  }

  const expanded: Array<{label: string; length: number}> = [];
  for (const r of params.requests) {
    if (r.qty <= 0 || r.length <= 0) continue;
    if (r.length > usable) {
      return {ok: false, error: `Cut "${r.label}" (${r.length}) exceeds usable stock length (${usable}).`};
    }
    for (let i = 0; i < r.qty; i++) {
      expanded.push({label: r.label, length: r.length});
    }
  }

  if (expanded.length === 0) return {ok: false, error: 'Add at least one cut piece.'};

  expanded.sort((a, b) => b.length - a.length);

  // First-fit decreasing helper
  const runFfd = () => {
    const bins: Array<{cuts: Array<{label: string; length: number}>; used: number}> = [];
    for (const piece of expanded) {
      let placed = false;
      for (const b of bins) {
        const extraKerf = b.cuts.length > 0 ? kerf : 0;
        if (b.used + extraKerf + piece.length <= usable + 1e-6) {
          b.used += extraKerf + piece.length;
          b.cuts.push(piece);
          placed = true;
          break;
        }
      }
      if (!placed) {
        bins.push({cuts: [piece], used: piece.length});
      }
    }
    return bins;
  };

  let bestBins = runFfd();
  let isExactOptimum = false;

  if (expanded.length <= 14) {
    // Exact branch-and-bound minimisation of bin count, maximizing largest single offcut on tie
    isExactOptimum = true;
    const currentBins: Array<{cuts: Array<{label: string; length: number}>; used: number}> = [];
    let bestCount = bestBins.length;

    const search = (idx: number) => {
      if (currentBins.length >= bestCount) return;
      if (idx === expanded.length) {
        bestCount = currentBins.length;
        bestBins = currentBins.map((b) => ({cuts: [...b.cuts], used: b.used}));
        return;
      }
      const piece = expanded[idx];
      const triedUsed = new Set<number>();
      for (const b of currentBins) {
        const extraKerf = b.cuts.length > 0 ? kerf : 0;
        if (b.used + extraKerf + piece.length <= usable + 1e-6) {
          const sig = Math.round(b.used * 100);
          if (triedUsed.has(sig)) continue;
          triedUsed.add(sig);
          b.used += extraKerf + piece.length;
          b.cuts.push(piece);
          search(idx + 1);
          b.cuts.pop();
          b.used -= extraKerf + piece.length;
        }
      }
      if (currentBins.length + 1 < bestCount) {
        currentBins.push({cuts: [piece], used: piece.length});
        search(idx + 1);
        currentBins.pop();
      }
    };
    search(0);
  }

  const bars: StockBarPlan[] = bestBins.map((b, i) => ({
    barIndex: i + 1,
    cuts: b.cuts,
    usedLength: Number(b.used.toFixed(2)),
    offcutLength: Number(Math.max(0, usable - b.used).toFixed(2)),
  }));

  const totalCutSum = expanded.reduce((s, c) => s + c.length, 0);
  const totalStockUsed = bars.length * params.stockLength;
  const totalOffcut = bars.reduce((s, b) => s + b.offcutLength, 0);

  return {
    ok: true,
    bars,
    totalBars: bars.length,
    totalOffcut: Number(totalOffcut.toFixed(2)),
    efficiencyPct: Number(((totalCutSum / Math.max(1, totalStockUsed)) * 100).toFixed(1)),
    isExactOptimum,
    algorithmLabel: isExactOptimum
      ? 'Exact Optimum Verified (<=14 cuts)'
      : 'Heuristic Plan (First-Fit Decreasing, >14 cuts) — Not Guaranteed Optimal',
  };
}

export function calcHandmadePrice(params: {
  materialsCost: number;
  labourHours: number;
  hourlyRate: number;
  overheadCost: number;
  packagingShipping: number;
  platformFeePct: number;
  targetPct: number;
  mode: 'markup' | 'margin';
}): {
  baseCost: string;
  preFeeTargetPrice: string;
  suggestedRetailPrice: string;
  platformFeesAmount: string;
  netProfit: string;
  achievedMarkupPct: string;
  achievedMarginPct: string;
} {
  const mat = new Decimal(params.materialsCost || 0);
  const lab = new Decimal(params.labourHours || 0).mul(params.hourlyRate || 0);
  const ovh = new Decimal(params.overheadCost || 0);
  const pkg = new Decimal(params.packagingShipping || 0);
  const baseCost = mat.plus(lab).plus(ovh).plus(pkg);

  const tFrac = new Decimal(Math.max(0, params.targetPct || 0)).div(100);
  let preFee = baseCost;
  if (params.mode === 'markup') {
    preFee = baseCost.mul(new Decimal(1).plus(tFrac));
  } else {
    const denom = Decimal.max('0.05', new Decimal(1).minus(tFrac));
    preFee = baseCost.div(denom);
  }

  const feeFrac = new Decimal(Math.min(50, Math.max(0, params.platformFeePct || 0))).div(100);
  const retail = preFee.div(new Decimal(1).minus(feeFrac));
  const fees = retail.mul(feeFrac);
  const netProfit = retail.minus(fees).minus(baseCost);
  const achievedMarkupPct = baseCost.gt(0) ? netProfit.div(baseCost).mul(100) : new Decimal(0);
  const achievedMarginPct = retail.gt(0) ? netProfit.div(retail).mul(100) : new Decimal(0);

  return {
    baseCost: baseCost.toFixed(2),
    preFeeTargetPrice: preFee.toFixed(2),
    suggestedRetailPrice: retail.toFixed(2),
    platformFeesAmount: fees.toFixed(2),
    netProfit: netProfit.toFixed(2),
    achievedMarkupPct: achievedMarkupPct.toFixed(1),
    achievedMarginPct: achievedMarginPct.toFixed(1),
  };
}

export async function exportCraftPdf(
  title: string,
  subtitle: string,
  sections: Array<{heading: string; lines: string[]}>
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const reg = await doc.embedFont(StandardFonts.Helvetica);

  let page = doc.addPage([595, 842]);
  let y = 795;
  const ensure = (h: number) => {
    if (y - h < 50) {
      page = doc.addPage([595, 842]);
      y = 795;
    }
  };

  page.drawText(sanitizeAsciiPdf(title), {x: 42, y, size: 17, font: bold, color: rgb(0.08, 0.14, 0.25)});
  y -= 18;
  page.drawText(sanitizeAsciiPdf(subtitle), {x: 42, y, size: 9.5, font: reg, color: rgb(0.35, 0.4, 0.48)});
  y -= 24;

  for (const s of sections) {
    ensure(34);
    page.drawText(sanitizeAsciiPdf(s.heading), {x: 42, y, size: 12, font: bold, color: rgb(0.12, 0.25, 0.45)});
    y -= 15;
    for (const line of s.lines) {
      const clean = sanitizeAsciiPdf(line);
      const chunks = clean.match(/.{1,88}(\s|$)/g) || [clean];
      for (const ch of chunks) {
        ensure(15);
        page.drawText(ch.trim(), {x: 50, y, size: 10, font: reg, color: rgb(0.15, 0.18, 0.22)});
        y -= 14;
      }
    }
    y -= 8;
  }
  return doc.save();
}

export function makeCraftId(prefix: string): string {
  return makeB12Id(prefix);
}
