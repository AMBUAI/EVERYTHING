import Decimal from 'decimal.js';

export type IngredientUnit =
  | 'g'
  | 'kg'
  | 'oz'
  | 'lb'
  | 'ml'
  | 'l'
  | 'tsp'
  | 'tbsp'
  | 'cup';

export interface DensitySpec {
  id: string;
  name: string;
  gramsPerMl: number;
  note: string;
}

export const INGREDIENT_DENSITIES: DensitySpec[] = [
  {id: 'water', name: 'Water / Broth', gramsPerMl: 1.0, note: '1.00 g/mL standard liquid density'},
  {id: 'milk', name: 'Whole Milk', gramsPerMl: 1.03, note: '1.03 g/mL (~244 g per 236.6 mL cup)'},
  {id: 'olive_oil', name: 'Olive / Vegetable Oil', gramsPerMl: 0.91, note: '0.91 g/mL (~215 g per cup)'},
  {id: 'ap_flour', name: 'All-Purpose Flour (scooped/spooned)', gramsPerMl: 0.53, note: '0.53 g/mL (~125 g per US cup)'},
  {id: 'bread_flour', name: 'Bread Flour', gramsPerMl: 0.55, note: '0.55 g/mL (~130 g per US cup)'},
  {id: 'sugar_gran', name: 'Granulated White Sugar', gramsPerMl: 0.85, note: '0.85 g/mL (~200 g per US cup)'},
  {id: 'sugar_brown', name: 'Packed Brown Sugar', gramsPerMl: 0.93, note: '0.93 g/mL (~220 g per US cup)'},
  {id: 'sugar_powdered', name: 'Powdered / Icing Sugar', gramsPerMl: 0.51, note: '0.51 g/mL (~120 g per US cup)'},
  {id: 'butter', name: 'Butter', gramsPerMl: 0.96, note: '0.96 g/mL (~227 g per US cup / 2 sticks)'},
  {id: 'honey', name: 'Honey', gramsPerMl: 1.42, note: '1.42 g/mL (~336 g per US cup)'},
  {id: 'rolled_oats', name: 'Rolled Oats', gramsPerMl: 0.38, note: '0.38 g/mL (~90 g per US cup)'},
  {id: 'cocoa', name: 'Cocoa Powder (unsweetened)', gramsPerMl: 0.42, note: '0.42 g/mL (~100 g per US cup)'},
  {id: 'salt_table', name: 'Fine Table Salt', gramsPerMl: 1.22, note: '1.22 g/mL (~288 g per US cup)'},
  {id: 'rice_uncooked', name: 'Uncooked White Rice', gramsPerMl: 0.82, note: '0.82 g/mL (~195 g per US cup)'},
];

const MASS_GRAMS: Record<'g' | 'kg' | 'oz' | 'lb', number> = {
  g: 1,
  kg: 1000,
  oz: 28.349523125,
  lb: 453.59237,
};

// US standard kitchen volume in mL
const VOL_ML: Record<'ml' | 'l' | 'tsp' | 'tbsp' | 'cup', number> = {
  ml: 1,
  l: 1000,
  tsp: 4.92892,
  tbsp: 14.7868,
  cup: 236.588,
};

export function isMassUnit(u: string): u is 'g' | 'kg' | 'oz' | 'lb' {
  return u === 'g' || u === 'kg' || u === 'oz' || u === 'lb';
}

export function isVolumeUnit(u: string): u is 'ml' | 'l' | 'tsp' | 'tbsp' | 'cup' {
  return u === 'ml' || u === 'l' || u === 'tsp' || u === 'tbsp' || u === 'cup';
}

export function convertIngredientUnit(input: {
  amount: number;
  fromUnit: IngredientUnit;
  toUnit: IngredientUnit;
  ingredientId?: string;
}): {ok: true; value: number; densityUsed?: DensitySpec; formulaNote: string} | {ok: false; error: string} {
  const {amount, fromUnit, toUnit, ingredientId} = input;
  if (!Number.isFinite(amount) || amount < 0) {
    return {ok: false, error: 'Quantity must be a non-negative number.'};
  }
  if (fromUnit === toUnit) {
    return {ok: true, value: Number(amount.toFixed(4)), formulaNote: 'Same unit.'};
  }
  const fromMass = isMassUnit(fromUnit);
  const toMass = isMassUnit(toUnit);
  const fromVol = isVolumeUnit(fromUnit);
  const toVol = isVolumeUnit(toUnit);

  if (fromMass && toMass) {
    const g = amount * MASS_GRAMS[fromUnit];
    return {
      ok: true,
      value: Number((g / MASS_GRAMS[toUnit]).toFixed(3)),
      formulaNote: 'Direct mass conversion (density independent).',
    };
  }
  if (fromVol && toVol) {
    const ml = amount * VOL_ML[fromUnit];
    return {
      ok: true,
      value: Number((ml / VOL_ML[toUnit]).toFixed(3)),
      formulaNote: 'Direct US kitchen volume conversion (1 cup = 236.59 mL, 1 tbsp = 14.79 mL).',
    };
  }
  const density = INGREDIENT_DENSITIES.find((d) => d.id === ingredientId);
  if (!density) {
    return {
      ok: false,
      error: 'Converting between weight and volume requires selecting a specific ingredient density (not all foods equal water).',
    };
  }
  if (fromVol && toMass) {
    const ml = amount * VOL_ML[fromUnit];
    const g = ml * density.gramsPerMl;
    return {
      ok: true,
      value: Number((g / MASS_GRAMS[toUnit]).toFixed(2)),
      densityUsed: density,
      formulaNote: `Used ${density.name} approximate density (${density.gramsPerMl} g/mL).`,
    };
  }
  if (fromMass && toVol) {
    const g = amount * MASS_GRAMS[fromUnit];
    const ml = g / density.gramsPerMl;
    return {
      ok: true,
      value: Number((ml / VOL_ML[toUnit]).toFixed(2)),
      densityUsed: density,
      formulaNote: `Used ${density.name} approximate density (${density.gramsPerMl} g/mL).`,
    };
  }
  return {ok: false, error: 'Unsupported unit combination.'};
}

export function formatKitchenFraction(val: number): string {
  if (!Number.isFinite(val)) return '0';
  const whole = Math.floor(val + 1e-9);
  const rem = val - whole;
  const fracs: Array<[number, string]> = [
    [0.125, '1/8'],
    [0.25, '1/4'],
    [1 / 3, '1/3'],
    [0.375, '3/8'],
    [0.5, '1/2'],
    [0.625, '5/8'],
    [2 / 3, '2/3'],
    [0.75, '3/4'],
    [0.875, '7/8'],
  ];
  for (const [f, lbl] of fracs) {
    if (Math.abs(rem - f) < 0.03) {
      return whole > 0 ? `${whole} ${lbl}` : lbl;
    }
  }
  if (rem < 0.02) return String(whole);
  if (rem > 0.98) return String(whole + 1);
  return Number(val.toFixed(2)).toString();
}

export interface RecipeIngredient {
  name: string;
  quantity: number;
  unit: string;
}

export function scaleIngredients(
  ingredients: RecipeIngredient[],
  originalServings: number,
  targetServings: number
): {ok: true; factor: number; scaled: Array<RecipeIngredient & {originalQty: number; formattedQty: string; reviewNote?: string}>} | {ok: false; error: string} {
  if (originalServings <= 0 || targetServings <= 0) {
    return {ok: false, error: 'Original and target servings must be positive numbers.'};
  }
  const factor = targetServings / originalServings;
  const scaled = ingredients.map((ing) => {
    const newQty = Number((ing.quantity * factor).toFixed(3));
    const lower = ing.name.toLowerCase();
    const needsReview =
      (factor >= 2 || factor <= 0.5) &&
      /(salt|pepper|chili|cayenne|baking powder|baking soda|yeast|vanilla|garlic|spice|herb)/.test(lower);
    return {
      ...ing,
      originalQty: ing.quantity,
      quantity: newQty,
      formattedQty: formatKitchenFraction(newQty),
      reviewNote: needsReview ? 'Strong seasoning/leavening — taste or verify when scaling significantly.' : undefined,
    };
  });
  return {ok: true, factor: Number(factor.toFixed(4)), scaled};
}

export function scaleCookingTime(originalMinutes: number, originalBatch: number, targetBatch: number): {
  ok: true;
  linearEstimateMin: number;
  suggestedRangeMin: [number, number];
  guidance: string;
} | {ok: false; error: string} {
  if (originalMinutes <= 0 || originalBatch <= 0 || targetBatch <= 0) {
    return {ok: false, error: 'Time and batch sizes must be positive.'};
  }
  const ratio = targetBatch / originalBatch;
  // Thermal mass typically scales sub-linearly (~ratio^0.55 for baking/roasting in thicker pans)
  const sublinear = originalMinutes * Math.pow(ratio, 0.55);
  const linear = originalMinutes * ratio;
  const lo = Math.max(1, Math.round(Math.min(sublinear, linear * 0.95)));
  const hi = Math.max(lo, Math.round(Math.max(sublinear * 1.15, originalMinutes)));
  return {
    ok: true,
    linearEstimateMin: Number(linear.toFixed(1)),
    suggestedRangeMin: [lo, hi],
    guidance:
      'Cooking does NOT scale strictly linearly! Oven/pan heat transfer depends on thickness and surface area. Check doneness/internal temperature early instead of multiplying time blindly.',
  };
}

export const GAS_MARK_TABLE: Array<{mark: string; celsius: number; fahrenheit: number; desc: string}> = [
  {mark: '1/4', celsius: 110, fahrenheit: 225, desc: 'Very slow / low'},
  {mark: '1/2', celsius: 120, fahrenheit: 250, desc: 'Very slow'},
  {mark: '1', celsius: 140, fahrenheit: 275, desc: 'Slow'},
  {mark: '2', celsius: 150, fahrenheit: 300, desc: 'Very moderate'},
  {mark: '3', celsius: 165, fahrenheit: 325, desc: 'Moderately slow'},
  {mark: '4', celsius: 180, fahrenheit: 350, desc: 'Moderate'},
  {mark: '5', celsius: 190, fahrenheit: 375, desc: 'Moderately hot'},
  {mark: '6', celsius: 200, fahrenheit: 400, desc: 'Hot'},
  {mark: '7', celsius: 220, fahrenheit: 425, desc: 'Very hot'},
  {mark: '8', celsius: 230, fahrenheit: 450, desc: 'Very hot'},
  {mark: '9', celsius: 245, fahrenheit: 475, desc: 'Extremely hot'},
  {mark: '10', celsius: 260, fahrenheit: 500, desc: 'Maximum'},
];

export function convertOvenTemp(value: number, unit: 'C' | 'F'): {
  celsius: number;
  fahrenheit: number;
  fanCelsius: number;
  fanFahrenheit: number;
  nearestGasMark: string;
} {
  const c = unit === 'C' ? value : ((value - 32) * 5) / 9;
  const f = unit === 'F' ? value : (value * 9) / 5 + 32;
  const fanC = c - 20;
  const fanF = (fanC * 9) / 5 + 32;
  let nearest = GAS_MARK_TABLE[0];
  let bestDiff = Infinity;
  for (const row of GAS_MARK_TABLE) {
    const diff = Math.abs(row.celsius - c);
    if (diff < bestDiff) {
      bestDiff = diff;
      nearest = row;
    }
  }
  return {
    celsius: Math.round(c),
    fahrenheit: Math.round(f),
    fanCelsius: Math.round(fanC),
    fanFahrenheit: Math.round(fanF),
    nearestGasMark: `Gas Mark ${nearest.mark} (${nearest.desc})`,
  };
}

export interface GroceryDraftItem {
  name: string;
  quantity: number;
  unit: string;
  category?: string;
}

export interface CombinedGroceryItem {
  name: string;
  quantity: number;
  unit: string;
  category: string;
  incompatibleConflict?: boolean;
}

export function combineGroceryIngredients(items: GroceryDraftItem[]): CombinedGroceryItem[] {
  const grouped = new Map<string, CombinedGroceryItem>();

  const normalizeForMerge = (rawUnit: string, qty: number): {dim: 'mass' | 'vol' | 'raw'; baseUnit: string; baseQty: number} => {
    const u = rawUnit.trim().toLowerCase();
    if (u === 'kg') return {dim: 'mass', baseUnit: 'g', baseQty: qty * 1000};
    if (u === 'g') return {dim: 'mass', baseUnit: 'g', baseQty: qty};
    if (u === 'lb' || u === 'lbs') return {dim: 'mass', baseUnit: 'g', baseQty: qty * 453.59237};
    if (u === 'oz') return {dim: 'mass', baseUnit: 'g', baseQty: qty * 28.34952};
    if (u === 'l' || u === 'liter' || u === 'liters') return {dim: 'vol', baseUnit: 'ml', baseQty: qty * 1000};
    if (u === 'ml') return {dim: 'vol', baseUnit: 'ml', baseQty: qty};
    if (u === 'tbsp') return {dim: 'vol', baseUnit: 'ml', baseQty: qty * 14.7868};
    if (u === 'tsp') return {dim: 'vol', baseUnit: 'ml', baseQty: qty * 4.92892};
    if (u === 'cup' || u === 'cups') return {dim: 'vol', baseUnit: 'ml', baseQty: qty * 236.588};
    return {dim: 'raw', baseUnit: u || 'unit', baseQty: qty};
  };

  for (const item of items) {
    const cleanName = item.name.trim();
    if (!cleanName) continue;
    const norm = normalizeForMerge(item.unit, item.quantity);
    // Strict key includes normalized dimension & unit so incompatible units (e.g. grams vs pieces) NEVER merge!
    const key = `${cleanName.toLowerCase()}__${norm.dim}__${norm.baseUnit}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.quantity = Number((existing.quantity + norm.baseQty).toFixed(2));
    } else {
      grouped.set(key, {
        name: cleanName,
        quantity: Number(norm.baseQty.toFixed(2)),
        unit: norm.baseUnit,
        category: item.category?.trim() || 'Pantry',
      });
    }
  }

  // Flag same ingredient name that appeared with incompatible units so user can see both cleanly
  const byNameCount = new Map<string, number>();
  for (const g of grouped.values()) {
    const k = g.name.toLowerCase();
    byNameCount.set(k, (byNameCount.get(k) || 0) + 1);
  }
  const out = Array.from(grouped.values()).map((g) => {
    const conflict = (byNameCount.get(g.name.toLowerCase()) || 0) > 1;
    // Pretty upgrade g -> kg and ml -> l if >= 1000
    if (g.unit === 'g' && g.quantity >= 1000) {
      return {...g, quantity: Number((g.quantity / 1000).toFixed(2)), unit: 'kg', incompatibleConflict: conflict};
    }
    if (g.unit === 'ml' && g.quantity >= 1000) {
      return {...g, quantity: Number((g.quantity / 1000).toFixed(2)), unit: 'l', incompatibleConflict: conflict};
    }
    return {...g, incompatibleConflict: conflict};
  });
  return out;
}

export interface FoodNutritionReference {
  id: string;
  name: string;
  servingG: number;
  servingLabel: string;
  kcal: number;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fiberG: number | null;
  sodiumMg: number | null;
  source: string;
}

export const FOOD_NUTRITION_DATASET: FoodNutritionReference[] = [
  {id: 'oats', name: 'Rolled Oats (dry)', servingG: 40, servingLabel: '1/2 cup dry (40g)', kcal: 389, proteinG: 16.9, carbsG: 66.3, fatG: 6.9, fiberG: 10.6, sodiumMg: 2, source: 'USDA FDC Ref'},
  {id: 'chicken_breast', name: 'Chicken Breast (cooked, skinless)', servingG: 100, servingLabel: '100g cooked', kcal: 165, proteinG: 31.0, carbsG: 0, fatG: 3.6, fiberG: 0, sodiumMg: 74, source: 'USDA FDC Ref'},
  {id: 'salmon', name: 'Atlantic Salmon (cooked)', servingG: 100, servingLabel: '100g fillet', kcal: 206, proteinG: 22.1, carbsG: 0, fatG: 12.4, fiberG: 0, sodiumMg: 59, source: 'USDA FDC Ref'},
  {id: 'egg', name: 'Whole Egg (boiled)', servingG: 50, servingLabel: '1 large egg (50g)', kcal: 155, proteinG: 12.6, carbsG: 1.1, fatG: 10.6, fiberG: 0, sodiumMg: 124, source: 'USDA FDC Ref'},
  {id: 'brown_rice', name: 'Brown Rice (cooked)', servingG: 150, servingLabel: '1 cup cooked (150g)', kcal: 112, proteinG: 2.3, carbsG: 23.5, fatG: 0.8, fiberG: 1.8, sodiumMg: 1, source: 'USDA FDC Ref'},
  {id: 'white_rice', name: 'White Rice (cooked)', servingG: 158, servingLabel: '1 cup cooked (158g)', kcal: 130, proteinG: 2.7, carbsG: 28.2, fatG: 0.3, fiberG: 0.4, sodiumMg: 1, source: 'USDA FDC Ref'},
  {id: 'banana', name: 'Banana (raw)', servingG: 118, servingLabel: '1 medium (118g)', kcal: 89, proteinG: 1.1, carbsG: 22.8, fatG: 0.3, fiberG: 2.6, sodiumMg: 1, source: 'USDA FDC Ref'},
  {id: 'apple', name: 'Apple with skin (raw)', servingG: 182, servingLabel: '1 medium (182g)', kcal: 52, proteinG: 0.3, carbsG: 13.8, fatG: 0.2, fiberG: 2.4, sodiumMg: 1, source: 'USDA FDC Ref'},
  {id: 'broccoli', name: 'Broccoli (steamed)', servingG: 100, servingLabel: '100g chopped', kcal: 35, proteinG: 2.4, carbsG: 7.2, fatG: 0.4, fiberG: 3.3, sodiumMg: 41, source: 'USDA FDC Ref'},
  {id: 'greek_yogurt', name: 'Plain Nonfat Greek Yogurt', servingG: 170, servingLabel: '170g container', kcal: 59, proteinG: 10.2, carbsG: 3.6, fatG: 0.4, fiberG: 0, sodiumMg: 36, source: 'USDA FDC Ref'},
  {id: 'almonds', name: 'Almonds (raw)', servingG: 28, servingLabel: '1 oz / ~23 nuts (28g)', kcal: 579, proteinG: 21.2, carbsG: 21.6, fatG: 49.9, fiberG: 12.5, sodiumMg: 1, source: 'USDA FDC Ref'},
  {id: 'olive_oil', name: 'Olive Oil', servingG: 14, servingLabel: '1 tbsp (14g)', kcal: 884, proteinG: 0, carbsG: 0, fatG: 100, fiberG: 0, sodiumMg: 2, source: 'USDA FDC Ref'},
  {id: 'lentils', name: 'Lentils (cooked)', servingG: 100, servingLabel: '1/2 cup cooked (100g)', kcal: 116, proteinG: 9.0, carbsG: 20.1, fatG: 0.4, fiberG: 7.9, sodiumMg: 2, source: 'USDA FDC Ref'},
  {id: 'avocado', name: 'Avocado (raw)', servingG: 100, servingLabel: '100g (~1/2 medium)', kcal: 160, proteinG: 2.0, carbsG: 8.5, fatG: 14.7, fiberG: 6.7, sodiumMg: 7, source: 'USDA FDC Ref'},
];

export function scaleFoodNutrition(food: FoodNutritionReference, mode: 'per100g' | 'perServing'): {
  kcal: number;
  proteinG: string;
  carbsG: string;
  fatG: string;
  fiberG: string;
  sodiumMg: string;
} {
  const factor = mode === 'per100g' ? 1 : food.servingG / 100;
  const fmt = (v: number | null, dec = 1) => (v === null ? 'N/A' : Number((v * factor).toFixed(dec)).toString());
  return {
    kcal: Math.round(food.kcal * factor),
    proteinG: fmt(food.proteinG),
    carbsG: fmt(food.carbsG),
    fatG: fmt(food.fatG),
    fiberG: fmt(food.fiberG),
    sodiumMg: fmt(food.sodiumMg, 0),
  };
}

export function parseNutritionLabelText(raw: string): {
  servingSize: string;
  calories: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  sugarsG: string;
  sodiumMg: string;
} {
  const findNum = (re: RegExp) => {
    const m = re.exec(raw);
    return m ? m[1] : '';
  };
  const srvMatch = /serving size[:\s]+([^\n\r]+)/i.exec(raw);
  return {
    servingSize: srvMatch ? srvMatch[1].trim() : '',
    calories: findNum(/calories[:\s]+(\d+(?:\.\d+)?)/i),
    proteinG: findNum(/protein[:\s]+(\d+(?:\.\d+)?)\s*g?/i),
    carbsG: findNum(/(?:total\s+)?carb(?:ohydrate)?s?[:\s]+(\d+(?:\.\d+)?)\s*g?/i),
    fatG: findNum(/(?:total\s+)?fat[:\s]+(\d+(?:\.\d+)?)\s*g?/i),
    sugarsG: findNum(/(?:total\s+)?sugars?[:\s]+(\d+(?:\.\d+)?)\s*g?/i),
    sodiumMg: findNum(/sodium[:\s]+(\d+(?:\.\d+)?)\s*(?:mg)?/i),
  };
}

export interface CostIngredientInput {
  name: string;
  usedQty: string;
  packageQty: string;
  packagePrice: string;
}

export function calcRecipeIngredientCost(items: CostIngredientInput[], servings: number): {
  rows: Array<{name: string; lineCost: string; missingPrice: boolean}>;
  totalCost: string;
  costPerServing: string;
  missingCount: number;
} {
  let total = new Decimal(0);
  let missingCount = 0;
  const rows = items.map((it) => {
    const price = Number(it.packagePrice);
    const pkgQty = Number(it.packageQty);
    const usedQty = Number(it.usedQty);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(pkgQty) || pkgQty <= 0 || !Number.isFinite(usedQty) || usedQty < 0) {
      missingCount++;
      return {name: it.name, lineCost: '0.00', missingPrice: true};
    }
    const line = new Decimal(usedQty).div(pkgQty).times(price);
    total = total.plus(line);
    return {name: it.name, lineCost: line.toFixed(2), missingPrice: false};
  });
  const srv = Math.max(1, Number.isFinite(servings) && servings > 0 ? servings : 1);
  return {
    rows,
    totalCost: total.toFixed(2),
    costPerServing: total.div(srv).toFixed(2),
    missingCount,
  };
}

export function calcCostPerServingExtras(baseCost: string, servings: number, extras: Array<{label: string; amount: string}>): {
  baseCost: string;
  extrasTotal: string;
  grandTotal: string;
  perServing: string;
} {
  const base = new Decimal(Number(baseCost) || 0);
  let ex = new Decimal(0);
  for (const e of extras) {
    const v = Number(e.amount);
    if (Number.isFinite(v) && v >= 0) ex = ex.plus(v);
  }
  const grand = base.plus(ex);
  const srv = Math.max(1, Number.isFinite(servings) && servings > 0 ? servings : 1);
  return {
    baseCost: base.toFixed(2),
    extrasTotal: ex.toFixed(2),
    grandTotal: grand.toFixed(2),
    perServing: grand.div(srv).toFixed(2),
  };
}

export function calcBakersPercentages(flourG: number, items: Array<{name: string; grams: number}>): {
  ok: true;
  totalDoughWeightG: number;
  rows: Array<{name: string; grams: number; bakerPct: number}>;
} | {ok: false; error: string} {
  if (!Number.isFinite(flourG) || flourG <= 0) {
    return {ok: false, error: 'Total flour weight must be > 0 g.'};
  }
  let total = flourG;
  const rows = items.map((it) => {
    const g = Math.max(0, Number(it.grams) || 0);
    total += g;
    return {name: it.name, grams: Number(g.toFixed(1)), bakerPct: Number(((g / flourG) * 100).toFixed(1))};
  });
  return {ok: true, totalDoughWeightG: Number(total.toFixed(1)), rows};
}

export function reverseBakersWeights(targetTotalDoughG: number, items: Array<{name: string; bakerPct: number}>): {
  ok: true;
  flourG: number;
  rows: Array<{name: string; bakerPct: number; grams: number}>;
} | {ok: false; error: string} {
  if (!Number.isFinite(targetTotalDoughG) || targetTotalDoughG <= 0) {
    return {ok: false, error: 'Target total dough weight must be > 0 g.'};
  }
  const sumPct = 100 + items.reduce((s, i) => s + Math.max(0, Number(i.bakerPct) || 0), 0);
  const flourG = (targetTotalDoughG * 100) / sumPct;
  return {
    ok: true,
    flourG: Number(flourG.toFixed(1)),
    rows: items.map((it) => ({
      name: it.name,
      bakerPct: it.bakerPct,
      grams: Number(((flourG * Math.max(0, it.bakerPct)) / 100).toFixed(1)),
    })),
  };
}

export function calcDoughHydration(floursG: number[], liquidsG: number[]): {
  ok: true;
  totalFlourG: number;
  totalLiquidG: number;
  hydrationPct: number;
} | {ok: false; error: string} {
  const totalFlourG = floursG.reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);
  const totalLiquidG = liquidsG.reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);
  if (totalFlourG <= 0) return {ok: false, error: 'Total flour weight must exceed 0 g.'};
  return {
    ok: true,
    totalFlourG: Number(totalFlourG.toFixed(1)),
    totalLiquidG: Number(totalLiquidG.toFixed(1)),
    hydrationPct: Number(((totalLiquidG / totalFlourG) * 100).toFixed(1)),
  };
}

export function calcCoffeeBrewRatio(input: {
  solveFor: 'water' | 'coffee';
  coffeeG: number;
  waterMl: number;
  ratioWaterPerCoffee: number; // e.g. 16 for 1:16
}): {ok: true; coffeeG: number; waterMl: number; ratioText: string} | {ok: false; error: string} {
  if (input.ratioWaterPerCoffee <= 0) return {ok: false, error: 'Brew ratio must be positive.'};
  if (input.solveFor === 'water') {
    if (input.coffeeG <= 0) return {ok: false, error: 'Coffee weight must be > 0 g.'};
    const waterMl = Number((input.coffeeG * input.ratioWaterPerCoffee).toFixed(0));
    return {ok: true, coffeeG: input.coffeeG, waterMl, ratioText: `1 : ${input.ratioWaterPerCoffee}`};
  }
  if (input.waterMl <= 0) return {ok: false, error: 'Water volume must be > 0 mL.'};
  const coffeeG = Number((input.waterMl / input.ratioWaterPerCoffee).toFixed(1));
  return {ok: true, coffeeG, waterMl: input.waterMl, ratioText: `1 : ${input.ratioWaterPerCoffee}`};
}

export function convertRecipeToSystem(
  lines: Array<{name: string; quantity: number; unit: string; ingredientId?: string}>,
  targetSystem: 'metric' | 'imperial'
): Array<{
  name: string;
  original: string;
  converted: string;
  needsReview: boolean;
  note?: string;
}> {
  return lines.map((line) => {
    const u = line.unit.trim().toLowerCase();
    const original = `${line.quantity} ${line.unit}`.trim();
    if (targetSystem === 'metric') {
      if (u === 'oz' || u === 'lb' || u === 'lbs') {
        const res = convertIngredientUnit({
          amount: line.quantity,
          fromUnit: (u === 'lbs' ? 'lb' : u) as IngredientUnit,
          toUnit: 'g',
        });
        if (res.ok) return {name: line.name, original, converted: `${res.value} g`, needsReview: false};
      }
      if (u === 'cup' || u === 'cups' || u === 'tbsp' || u === 'tsp') {
        const fromU = (u === 'cups' ? 'cup' : u) as IngredientUnit;
        const mlRes = convertIngredientUnit({amount: line.quantity, fromUnit: fromU, toUnit: 'ml'});
        if (mlRes.ok) {
          if (line.ingredientId) {
            const gRes = convertIngredientUnit({amount: line.quantity, fromUnit: fromU, toUnit: 'g', ingredientId: line.ingredientId});
            if (gRes.ok) {
              return {name: line.name, original, converted: `${gRes.value} g (${mlRes.value} mL)`, needsReview: false, note: gRes.formulaNote};
            }
          }
          return {name: line.name, original, converted: `${mlRes.value} mL`, needsReview: false};
        }
      }
      if (u === 'g' || u === 'kg' || u === 'ml' || u === 'l') {
        return {name: line.name, original, converted: original, needsReview: false};
      }
      return {
        name: line.name,
        original,
        converted: original,
        needsReview: true,
        note: 'Count or descriptive unit ("eggs", "pinch", etc.) preserved for manual review.',
      };
    }

    // Target Imperial
    if (u === 'g' || u === 'kg') {
      const gAmt = u === 'kg' ? line.quantity * 1000 : line.quantity;
      const toU: IngredientUnit = gAmt >= 453.6 ? 'lb' : 'oz';
      const res = convertIngredientUnit({amount: gAmt, fromUnit: 'g', toUnit: toU});
      if (res.ok) return {name: line.name, original, converted: `${res.value} ${toU}`, needsReview: false};
    }
    if (u === 'ml' || u === 'l') {
      const mlAmt = u === 'l' ? line.quantity * 1000 : line.quantity;
      const toU: IngredientUnit = mlAmt >= 60 ? 'cup' : mlAmt >= 15 ? 'tbsp' : 'tsp';
      const res = convertIngredientUnit({amount: mlAmt, fromUnit: 'ml', toUnit: toU});
      if (res.ok) return {name: line.name, original, converted: `${formatKitchenFraction(res.value)} ${toU}`, needsReview: false};
    }
    if (u === 'oz' || u === 'lb' || u === 'cup' || u === 'tbsp' || u === 'tsp') {
      return {name: line.name, original, converted: original, needsReview: false};
    }
    return {
      name: line.name,
      original,
      converted: original,
      needsReview: true,
      note: 'Count or descriptive unit preserved for manual review.',
    };
  });
}
