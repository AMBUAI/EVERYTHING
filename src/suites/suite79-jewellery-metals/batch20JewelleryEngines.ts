import Decimal from 'decimal.js';

Decimal.set({precision: 24});

export type MetalWeightUnit = 'g' | 'mg' | 'kg' | 'ozt' | 'dwt' | 'gr' | 'tola';
export type GemstoneWeightUnit = 'ct' | 'g' | 'mg' | 'pt' | 'gr_pearl' | 'momme';

// Exact international definitions in grams
export const METAL_UNIT_TO_GRAMS: Record<MetalWeightUnit, number> = {
  g: 1,
  mg: 0.001,
  kg: 1000,
  ozt: 31.1034768,
  dwt: 1.55517384, // exactly 1/20 troy oz
  gr: 0.06479891, // international grain
  tola: 11.6638038, // Indian standard tola (3/8 troy oz)
};

export const GEM_UNIT_TO_CARATS: Record<GemstoneWeightUnit, number> = {
  ct: 1,
  g: 5, // 1 ct = 0.2 g
  mg: 0.005, // 1 ct = 200 mg
  pt: 0.01, // 100 points = 1 ct
  gr_pearl: 0.25, // 1 pearl grain = 0.05 g = 0.25 ct
  momme: 18.75, // 1 momme = 3.75 g = 18.75 ct
};

export interface MetalWeightConversion {
  valid: boolean;
  error?: string;
  originalSummary: string;
  g: string;
  mg: string;
  kg: string;
  ozt: string;
  dwt: string;
  gr: string;
  tola: string;
}

export function convertPreciousMetalWeight(value: number, unit: MetalWeightUnit): MetalWeightConversion {
  if (!Number.isFinite(value) || value < 0) {
    return {valid: false, error: 'Weight must be zero or positive.', originalSummary: '', g: '0', mg: '0', kg: '0', ozt: '0', dwt: '0', gr: '0', tola: '0'};
  }
  const grams = new Decimal(value).times(METAL_UNIT_TO_GRAMS[unit]);
  return {
    valid: true,
    originalSummary: `${value} ${unit}`,
    g: grams.toDecimalPlaces(4).toString(),
    mg: grams.div(METAL_UNIT_TO_GRAMS.mg).toDecimalPlaces(2).toString(),
    kg: grams.div(METAL_UNIT_TO_GRAMS.kg).toDecimalPlaces(6).toString(),
    ozt: grams.div(METAL_UNIT_TO_GRAMS.ozt).toDecimalPlaces(5).toString(),
    dwt: grams.div(METAL_UNIT_TO_GRAMS.dwt).toDecimalPlaces(4).toString(),
    gr: grams.div(METAL_UNIT_TO_GRAMS.gr).toDecimalPlaces(3).toString(),
    tola: grams.div(METAL_UNIT_TO_GRAMS.tola).toDecimalPlaces(5).toString(),
  };
}

export interface KaratConversionResult {
  valid: boolean;
  error?: string;
  karat: string;
  purityPct: string;
  finenessPerMille: string;
  pureGoldPerGram: string;
  alloyPct: string;
  formulaSummary: string;
}

export function convertGoldKaratPurity(value: number, mode: 'fromKarat' | 'fromPurityPct' | 'fromFineness'): KaratConversionResult {
  const fail = (error: string): KaratConversionResult => ({
    valid: false,
    error,
    karat: '0',
    purityPct: '0',
    finenessPerMille: '0',
    pureGoldPerGram: '0',
    alloyPct: '0',
    formulaSummary: '',
  });
  if (!Number.isFinite(value) || value < 0) return fail('Value cannot be negative.');

  let k = new Decimal(0);
  if (mode === 'fromKarat') {
    if (value > 24) return fail('Karat value must be between 0 and 24K.');
    k = new Decimal(value);
  } else if (mode === 'fromPurityPct') {
    if (value > 100) return fail('Purity percentage must be between 0 and 100%.');
    k = new Decimal(value).times(24).div(100);
  } else {
    if (value > 1000) return fail('Millesimal fineness must be between 0 and 1000‰.');
    k = new Decimal(value).times(24).div(1000);
  }

  const purity = k.div(24).times(100);
  const fineness = k.div(24).times(1000);
  return {
    valid: true,
    karat: k.toDecimalPlaces(2).toString(),
    purityPct: purity.toDecimalPlaces(3).toString(),
    finenessPerMille: fineness.toDecimalPlaces(1).toString(),
    pureGoldPerGram: purity.div(100).toDecimalPlaces(4).toString(),
    alloyPct: new Decimal(100).minus(purity).toDecimalPlaces(3).toString(),
    formulaSummary: 'Purity (%) = (Karat / 24) × 100 | Fineness (‰) = (Karat / 24) × 1000',
  };
}

export interface AlloyMixResult {
  valid: boolean;
  error?: string;
  pureGoldGrams: string;
  masterAlloyGrams: string;
  existingScrapGrams?: string;
  targetPurityPct: string;
  assumptions: string;
}

export function calcGoldAlloyMix(
  targetWeightG: number,
  targetKarat: number,
  sourceKarat = 24
): AlloyMixResult {
  const fail = (error: string): AlloyMixResult => ({
    valid: false,
    error,
    pureGoldGrams: '0',
    masterAlloyGrams: '0',
    targetPurityPct: '0',
    assumptions: '',
  });
  if (!Number.isFinite(targetWeightG) || targetWeightG <= 0) return fail('Target alloy weight must be positive.');
  if (!Number.isFinite(targetKarat) || targetKarat <= 0 || targetKarat > 24) return fail('Target karat must be > 0 and ≤ 24.');
  if (!Number.isFinite(sourceKarat) || sourceKarat <= 0 || sourceKarat > 24) return fail('Starting gold karat must be > 0 and ≤ 24.');
  if (targetKarat > sourceKarat) {
    return fail(`Cannot dilute ${sourceKarat}K stock upward to ${targetKarat}K using master alloy alone; add fine 24K gold or choose sourceKarat ≥ targetKarat.`);
  }

  const targetFrac = new Decimal(targetKarat).div(24);
  const sourceFrac = new Decimal(sourceKarat).div(24);
  const pureGoldNeeded = new Decimal(targetWeightG).times(targetFrac);
  const startingGoldQty = pureGoldNeeded.div(sourceFrac);
  const masterAlloy = new Decimal(targetWeightG).minus(startingGoldQty);

  return {
    valid: true,
    pureGoldGrams: pureGoldNeeded.toDecimalPlaces(4).toString(),
    masterAlloyGrams: masterAlloy.toDecimalPlaces(4).toString(),
    existingScrapGrams: startingGoldQty.toDecimalPlaces(4).toString(),
    targetPurityPct: targetFrac.times(100).toDecimalPlaces(2).toString(),
    assumptions: `Assumes ${sourceKarat}K gold stock (${sourceFrac.times(100).toDecimalPlaces(2)}%) + 0% gold master alloy with 100% mass conservation (casting melt loss not included).`,
  };
}

export interface GoldPricePerGramResult {
  valid: boolean;
  error?: string;
  pricePerGram24k: string;
  pricePerGramAtKarat: string;
  originalReferenceSummary: string;
}

export function calcGoldPricePerGram(
  referencePrice: number,
  priceUnit: MetalWeightUnit | '10g' | '100g',
  referencePurityPct: number,
  targetKarat: number
): GoldPricePerGramResult {
  const fail = (error: string): GoldPricePerGramResult => ({
    valid: false,
    error,
    pricePerGram24k: '0',
    pricePerGramAtKarat: '0',
    originalReferenceSummary: '',
  });
  if (!Number.isFinite(referencePrice) || referencePrice <= 0) return fail('Reference price must be positive.');
  if (!Number.isFinite(referencePurityPct) || referencePurityPct <= 0 || referencePurityPct > 100) return fail('Reference purity must be between 0 and 100%.');
  if (!Number.isFinite(targetKarat) || targetKarat <= 0 || targetKarat > 24) return fail('Target karat must be between 0 and 24K.');

  const unitGrams = priceUnit === '10g' ? 10 : priceUnit === '100g' ? 100 : METAL_UNIT_TO_GRAMS[priceUnit];
  const pricePerGramAsEntered = new Decimal(referencePrice).div(unitGrams);
  const pricePerGram24k = pricePerGramAsEntered.div(new Decimal(referencePurityPct).div(100));
  const priceAtKarat = pricePerGram24k.times(new Decimal(targetKarat).div(24));

  return {
    valid: true,
    pricePerGram24k: pricePerGram24k.toDecimalPlaces(2).toString(),
    pricePerGramAtKarat: priceAtKarat.toDecimalPlaces(2).toString(),
    originalReferenceSummary: `${referencePrice} per ${priceUnit} @ ${referencePurityPct}% purity`,
  };
}

export interface PreciousMetalValResult {
  valid: boolean;
  error?: string;
  fineMetalGrams: string;
  pureMetalValue: string;
  craftsmanshipAndExtras: string;
  totalIndicativePieceValue: string;
}

export function calcPreciousMetalValue(
  grossWeightG: number,
  purityPct: number,
  fineRatePerGram: number,
  craftsmanshipCharges = 0,
  stoneAndMarginCharges = 0
): PreciousMetalValResult {
  const fail = (error: string): PreciousMetalValResult => ({
    valid: false,
    error,
    fineMetalGrams: '0',
    pureMetalValue: '0',
    craftsmanshipAndExtras: '0',
    totalIndicativePieceValue: '0',
  });
  if (!Number.isFinite(grossWeightG) || grossWeightG <= 0) return fail('Gross metal weight must be positive.');
  if (!Number.isFinite(purityPct) || purityPct <= 0 || purityPct > 100) return fail('Purity % must be between 0 and 100.');
  if (!Number.isFinite(fineRatePerGram) || fineRatePerGram < 0 || !Number.isFinite(craftsmanshipCharges) || craftsmanshipCharges < 0 || !Number.isFinite(stoneAndMarginCharges) || stoneAndMarginCharges < 0) {
    return fail('Rates and charges cannot be negative.');
  }
  const fineG = new Decimal(grossWeightG).times(purityPct).div(100);
  const metalVal = fineG.times(fineRatePerGram);
  const extras = new Decimal(craftsmanshipCharges).plus(stoneAndMarginCharges);
  return {
    valid: true,
    fineMetalGrams: fineG.toDecimalPlaces(4).toString(),
    pureMetalValue: metalVal.toDecimalPlaces(2).toString(),
    craftsmanshipAndExtras: extras.toDecimalPlaces(2).toString(),
    totalIndicativePieceValue: metalVal.plus(extras).toDecimalPlaces(2).toString(),
  };
}

export interface JewelleryMakingCostResult {
  valid: boolean;
  error?: string;
  metalCost: string;
  wastageCost: string;
  totalMakingCost: string;
}

export function calcJewelleryMakingCost(input: {
  metalWeightG: number;
  metalPricePerG: number;
  wastagePct: number;
  stoneCost: number;
  labourCharge: number;
  overheadCost: number;
  finishingCost: number;
}): JewelleryMakingCostResult {
  const fail = (error: string): JewelleryMakingCostResult => ({valid: false, error, metalCost: '0', wastageCost: '0', totalMakingCost: '0'});
  if (Object.values(input).some((v) => !Number.isFinite(v) || v < 0)) {
    return fail('All manufacturing cost inputs must be zero or positive.');
  }
  const baseMetal = new Decimal(input.metalWeightG).times(input.metalPricePerG);
  const wastage = baseMetal.times(input.wastagePct).div(100);
  const total = baseMetal.plus(wastage).plus(input.stoneCost).plus(input.labourCharge).plus(input.overheadCost).plus(input.finishingCost);
  return {
    valid: true,
    metalCost: baseMetal.toDecimalPlaces(2).toString(),
    wastageCost: wastage.toDecimalPlaces(2).toString(),
    totalMakingCost: total.toDecimalPlaces(2).toString(),
  };
}

export interface WastageResult {
  valid: boolean;
  error?: string;
  grossWastageG: string;
  grossWastagePct: string;
  netLossG: string;
  netLossPct: string;
  yieldPct: string;
}

export function calcJewelleryWastage(startG: number, finishedG: number, recoveredScrapG: number): WastageResult {
  const fail = (error: string): WastageResult => ({valid: false, error, grossWastageG: '0', grossWastagePct: '0', netLossG: '0', netLossPct: '0', yieldPct: '0'});
  if (!Number.isFinite(startG) || startG <= 0) return fail('Starting metal weight must be positive.');
  if (!Number.isFinite(finishedG) || finishedG < 0 || !Number.isFinite(recoveredScrapG) || recoveredScrapG < 0) {
    return fail('Finished and recovered weights cannot be negative.');
  }
  if (new Decimal(finishedG).plus(recoveredScrapG).gt(new Decimal(startG).plus(0.0001))) {
    return fail('Finished weight plus recovered scrap cannot exceed starting weight.');
  }
  const gross = new Decimal(startG).minus(finishedG);
  const net = Decimal.max(0, new Decimal(startG).minus(finishedG).minus(recoveredScrapG));
  return {
    valid: true,
    grossWastageG: gross.toDecimalPlaces(4).toString(),
    grossWastagePct: gross.div(startG).times(100).toDecimalPlaces(2).toString(),
    netLossG: net.toDecimalPlaces(4).toString(),
    netLossPct: net.div(startG).times(100).toDecimalPlaces(2).toString(),
    yieldPct: new Decimal(finishedG).div(startG).times(100).toDecimalPlaces(2).toString(),
  };
}

export interface ProfitMarginResult {
  valid: boolean;
  error?: string;
  totalCost: string;
  sellingPrice: string;
  grossProfit: string;
  markupPct: string;
  marginPct: string;
}

export function calcJewelleryProfitMargin(
  materialCost: number,
  labourCost: number,
  overheadCost: number,
  otherExpenses: number,
  sellingPrice: number
): ProfitMarginResult {
  const fail = (error: string): ProfitMarginResult => ({valid: false, error, totalCost: '0', sellingPrice: '0', grossProfit: '0', markupPct: '0', marginPct: '0'});
  if ([materialCost, labourCost, overheadCost, otherExpenses].some((v) => !Number.isFinite(v) || v < 0)) {
    return fail('Cost components cannot be negative.');
  }
  if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) return fail('Selling price must be positive.');
  const cost = new Decimal(materialCost).plus(labourCost).plus(overheadCost).plus(otherExpenses);
  const price = new Decimal(sellingPrice);
  const profit = price.minus(cost);
  const markup = cost.gt(0) ? profit.div(cost).times(100) : new Decimal(0);
  const margin = profit.div(price).times(100);
  return {
    valid: true,
    totalCost: cost.toDecimalPlaces(2).toString(),
    sellingPrice: price.toDecimalPlaces(2).toString(),
    grossProfit: profit.toDecimalPlaces(2).toString(),
    markupPct: markup.toDecimalPlaces(2).toString(),
    marginPct: margin.toDecimalPlaces(2).toString(),
  };
}

export interface GemstoneWeightResult {
  valid: boolean;
  error?: string;
  originalSummary: string;
  ct: string;
  g: string;
  mg: string;
  pt: string;
  grPearl: string;
  momme: string;
}

export function convertGemstoneWeight(value: number, unit: GemstoneWeightUnit): GemstoneWeightResult {
  if (!Number.isFinite(value) || value < 0) {
    return {valid: false, error: 'Gemstone weight must be zero or positive.', originalSummary: '', ct: '0', g: '0', mg: '0', pt: '0', grPearl: '0', momme: '0'};
  }
  const carats = new Decimal(value).times(GEM_UNIT_TO_CARATS[unit]);
  return {
    valid: true,
    originalSummary: `${value} ${unit}`,
    ct: carats.toDecimalPlaces(4).toString(),
    g: carats.div(GEM_UNIT_TO_CARATS.g).toDecimalPlaces(4).toString(),
    mg: carats.div(GEM_UNIT_TO_CARATS.mg).toDecimalPlaces(2).toString(),
    pt: carats.div(GEM_UNIT_TO_CARATS.pt).toDecimalPlaces(2).toString(),
    grPearl: carats.div(GEM_UNIT_TO_CARATS.gr_pearl).toDecimalPlaces(3).toString(),
    momme: carats.div(GEM_UNIT_TO_CARATS.momme).toDecimalPlaces(4).toString(),
  };
}

export interface RingSizeRow {
  circumferenceMm: number;
  diameterMm: number;
  us: string;
  uk: string;
  euIso: number;
  jpCn: number;
}

// ISO 8653 circumference = EU size (mm); inner diameter = circumference / pi
export const RING_SIZE_TABLE: RingSizeRow[] = [
  {circumferenceMm: 44.2, diameterMm: 14.1, us: '3', uk: 'F', euIso: 44, jpCn: 4},
  {circumferenceMm: 45.5, diameterMm: 14.5, us: '3.5', uk: 'G', euIso: 45, jpCn: 5},
  {circumferenceMm: 46.8, diameterMm: 14.9, us: '4', uk: 'H', euIso: 47, jpCn: 7},
  {circumferenceMm: 48.0, diameterMm: 15.3, us: '4.5', uk: 'I', euIso: 48, jpCn: 8},
  {circumferenceMm: 49.3, diameterMm: 15.7, us: '5', uk: 'J½', euIso: 49, jpCn: 9},
  {circumferenceMm: 50.6, diameterMm: 16.1, us: '5.5', uk: 'K½', euIso: 51, jpCn: 10},
  {circumferenceMm: 51.9, diameterMm: 16.5, us: '6', uk: 'L½', euIso: 52, jpCn: 12},
  {circumferenceMm: 53.1, diameterMm: 16.9, us: '6.5', uk: 'M½', euIso: 53, jpCn: 13},
  {circumferenceMm: 54.4, diameterMm: 17.3, us: '7', uk: 'N½', euIso: 54, jpCn: 14},
  {circumferenceMm: 55.7, diameterMm: 17.7, us: '7.5', uk: 'O½', euIso: 56, jpCn: 15},
  {circumferenceMm: 57.0, diameterMm: 18.1, us: '8', uk: 'P½', euIso: 57, jpCn: 16},
  {circumferenceMm: 58.3, diameterMm: 18.5, us: '8.5', uk: 'Q½', euIso: 58, jpCn: 17},
  {circumferenceMm: 59.5, diameterMm: 19.0, us: '9', uk: 'R½', euIso: 60, jpCn: 18},
  {circumferenceMm: 60.8, diameterMm: 19.4, us: '9.5', uk: 'S½', euIso: 61, jpCn: 19},
  {circumferenceMm: 62.1, diameterMm: 19.8, us: '10', uk: 'T½', euIso: 62, jpCn: 20},
  {circumferenceMm: 63.4, diameterMm: 20.2, us: '10.5', uk: 'U½', euIso: 63, jpCn: 22},
  {circumferenceMm: 64.6, diameterMm: 20.6, us: '11', uk: 'V½', euIso: 65, jpCn: 23},
  {circumferenceMm: 65.9, diameterMm: 21.0, us: '11.5', uk: 'W½', euIso: 66, jpCn: 24},
  {circumferenceMm: 67.2, diameterMm: 21.4, us: '12', uk: 'Y', euIso: 67, jpCn: 25},
  {circumferenceMm: 68.5, diameterMm: 21.8, us: '12.5', uk: 'Z', euIso: 69, jpCn: 26},
  {circumferenceMm: 69.7, diameterMm: 22.2, us: '13', uk: 'Z+1', euIso: 70, jpCn: 27},
];

export function convertRingSizeByCircumference(circMm: number): {valid: boolean; error?: string; diameterMm: string; nearest: RingSizeRow | null} {
  if (!Number.isFinite(circMm) || circMm < 35 || circMm > 85) {
    return {valid: false, error: 'Inner circumference must be between 35 mm and 85 mm.', diameterMm: '0', nearest: null};
  }
  const dia = new Decimal(circMm).div(Math.PI);
  let best = RING_SIZE_TABLE[0];
  let bestDiff = Math.abs(circMm - best.circumferenceMm);
  for (const row of RING_SIZE_TABLE) {
    const diff = Math.abs(circMm - row.circumferenceMm);
    if (diff < bestDiff) {
      best = row;
      bestDiff = diff;
    }
  }
  return {valid: true, diameterMm: dia.toDecimalPlaces(2).toString(), nearest: best};
}
