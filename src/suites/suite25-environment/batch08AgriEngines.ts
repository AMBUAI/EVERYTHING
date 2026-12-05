// Pure TypeScript Engines for Batch 08 Agriculture & Environment (#751-#775)

export function areaToSquareMeters(val: number, unit: 'm2' | 'ha' | 'acre' | 'ft2'): number {
  switch (unit) {
    case 'm2': return val;
    case 'ha': return val * 10000;
    case 'acre': return val * 4046.8564224;
    case 'ft2': return val * 0.09290304;
  }
}

// #751 Crop Plant Population
export function calcCropPopulation(
  fieldArea: number,
  areaUnit: 'm2' | 'ha' | 'acre',
  rowSpacingCm: number,
  plantSpacingCm: number
): {ok: true; plantsTotal: number; plantsPerHa: number; areaM2: number; areaPerPlantM2: number} | {ok: false; error: string} {
  if (fieldArea <= 0 || rowSpacingCm <= 0 || plantSpacingCm <= 0) {
    return {ok: false, error: 'Field area, row spacing, and plant spacing must be positive.'};
  }
  const areaM2 = areaToSquareMeters(fieldArea, areaUnit);
  const areaPerPlantM2 = (rowSpacingCm / 100) * (plantSpacingCm / 100);
  const plantsTotal = Math.floor(areaM2 / areaPerPlantM2);
  const plantsPerHa = Math.floor(10000 / areaPerPlantM2);
  return {ok: true, plantsTotal, plantsPerHa, areaM2, areaPerPlantM2};
}

// #752 Seed Rate Calculator
export function calcSeedRate(params: {
  areaHa: number;
  targetPlantsPerM2: number;
  weightMode: 'tsw' | 'seedsPerKg'; // TSW = grams per 1000 seeds
  weightValue: number;
  germinationPct: number;
  establishmentPct: number;
}): {ok: true; requiredKg: number; kgPerHa: number; pureLiveSeedFactor: number} | {ok: false; error: string} {
  const {areaHa, targetPlantsPerM2, weightMode, weightValue, germinationPct, establishmentPct} = params;
  if (areaHa <= 0 || targetPlantsPerM2 <= 0 || weightValue <= 0 || germinationPct <= 0 || germinationPct > 100 || establishmentPct <= 0 || establishmentPct > 100) {
    return {ok: false, error: 'Enter positive area, target population, seed weight, and 1–100% germination & establishment.'};
  }
  const pureLiveSeedFactor = (germinationPct / 100) * (establishmentPct / 100);
  const tswGrams = weightMode === 'tsw' ? weightValue : (1000 / weightValue) * 1000;
  // kg/ha = (plants/m² * TSW(g)) / (100 * germRatio * estRatio)
  // Derivation: (plants/m2 * 10,000 m2/ha) / pureLiveSeedFactor seeds needed * (tswGrams / 1,000,000 kg/seed)
  const totalSeedsNeeded = (targetPlantsPerM2 * 10000 * areaHa) / pureLiveSeedFactor;
  const requiredKg = totalSeedsNeeded * (tswGrams / 1e6);
  return {
    ok: true,
    requiredKg: Number(requiredKg.toFixed(2)),
    kgPerHa: Number((requiredKg / areaHa).toFixed(2)),
    pureLiveSeedFactor: Number(pureLiveSeedFactor.toFixed(4)),
  };
}

// #753 Fertilizer Requirement Calculator
export function calcFertilizerRequirement(targetNutrientKgPerHa: number, fertilizerGradePct: number, areaHa: number):
  | {ok: true; fertilizerKgPerHa: number; totalFertilizerKg: number}
  | {ok: false; error: string} {
  if (targetNutrientKgPerHa < 0 || fertilizerGradePct <= 0 || fertilizerGradePct > 100 || areaHa <= 0) {
    return {ok: false, error: 'Enter non-negative target rate, grade (0–100%], and positive area.'};
  }
  const fertilizerKgPerHa = targetNutrientKgPerHa / (fertilizerGradePct / 100);
  return {
    ok: true,
    fertilizerKgPerHa: Number(fertilizerKgPerHa.toFixed(2)),
    totalFertilizerKg: Number((fertilizerKgPerHa * areaHa).toFixed(2)),
  };
}

// #754 Fertilizer Nutrient Mix Calculator (oxide N-P2O5-K2O, elemental P/K, and optional custom micronutrient/other)
export interface FertilizerBlendComponent {
  id: string;
  name: string;
  massKg: number;
  nPct: number;
  p2o5Pct: number;
  k2oPct: number;
  otherLabel?: string;
  otherPct?: number;
}

export function calcFertilizerBlend(items: FertilizerBlendComponent[]):
  | {ok: true; totalMassKg: number; totalN: number; totalP2O5: number; totalK2O: number; elementalP: number; elementalK: number; otherTotals: Array<{label: string; kg: number}>; blendRatioStr: string}
  | {ok: false; error: string} {
  if (items.length === 0) return {ok: false, error: 'Add at least one fertilizer component.'};
  let totalMassKg = 0, totalN = 0, totalP2O5 = 0, totalK2O = 0;
  const otherMap = new Map<string, number>();
  for (const it of items) {
    const otherPct = it.otherPct ?? 0;
    if (it.massKg < 0 || it.nPct < 0 || it.nPct > 100 || it.p2o5Pct < 0 || it.p2o5Pct > 100 || it.k2oPct < 0 || it.k2oPct > 100 || otherPct < 0 || otherPct > 100) {
      return {ok: false, error: `Invalid mass or percentage in "${it.name}".`};
    }
    totalMassKg += it.massKg;
    totalN += (it.massKg * it.nPct) / 100;
    totalP2O5 += (it.massKg * it.p2o5Pct) / 100;
    totalK2O += (it.massKg * it.k2oPct) / 100;
    if (otherPct > 0) {
      const lbl = (it.otherLabel || 'Other').trim() || 'Other';
      otherMap.set(lbl, (otherMap.get(lbl) || 0) + (it.massKg * otherPct) / 100);
    }
  }
  // Standard stoichiometric conversions: P = P2O5 * 0.4364, K = K2O * 0.8301
  const elementalP = totalP2O5 * 0.4364;
  const elementalK = totalK2O * 0.8301;
  const p = totalMassKg > 0 ? (v: number) => ((v / totalMassKg) * 100).toFixed(1) : () => '0.0';
  const otherTotals = Array.from(otherMap.entries()).map(([label, kg]) => ({label, kg: Number(kg.toFixed(2))}));
  return {
    ok: true,
    totalMassKg: Number(totalMassKg.toFixed(2)),
    totalN: Number(totalN.toFixed(2)),
    totalP2O5: Number(totalP2O5.toFixed(2)),
    totalK2O: Number(totalK2O.toFixed(2)),
    elementalP: Number(elementalP.toFixed(2)),
    elementalK: Number(elementalK.toFixed(2)),
    otherTotals,
    blendRatioStr: `${p(totalN)}-${p(totalP2O5)}-${p(totalK2O)}`,
  };
}

// #755 Field Area Measurer (Shoelace polygon + standard shapes)
export function calcPolygonAreaShoelace(vertices: Array<{x: number; y: number}>):
  | {ok: true; areaSqUnits: number}
  | {ok: false; error: string} {
  if (vertices.length < 3) return {ok: false, error: 'Polygon requires at least 3 vertices.'};
  let sum = 0;
  for (let i = 0; i < vertices.length; i++) {
    const curr = vertices[i];
    const next = vertices[(i + 1) % vertices.length];
    if (!Number.isFinite(curr.x) || !Number.isFinite(curr.y)) return {ok: false, error: 'All coordinates must be finite numbers.'};
    sum += curr.x * next.y - next.x * curr.y;
  }
  const area = Math.abs(sum) / 2;
  if (area <= 0) return {ok: false, error: 'Polygon vertices are collinear or zero-area.'};
  return {ok: true, areaSqUnits: area};
}

// #756 Irrigation Water Requirement
export function calcIrrigationVolume(areaM2: number, depthMm: number, efficiencyPct: number):
  | {ok: true; netVolumeM3: number; grossVolumeM3: number; grossLiters: number}
  | {ok: false; error: string} {
  if (areaM2 <= 0 || depthMm < 0 || efficiencyPct <= 0 || efficiencyPct > 100) {
    return {ok: false, error: 'Area must be > 0, depth ≥ 0, efficiency 1–100%.'};
  }
  const netVolumeM3 = areaM2 * (depthMm / 1000);
  const grossVolumeM3 = netVolumeM3 / (efficiencyPct / 100);
  return {
    ok: true,
    netVolumeM3: Number(netVolumeM3.toFixed(3)),
    grossVolumeM3: Number(grossVolumeM3.toFixed(3)),
    grossLiters: Number((grossVolumeM3 * 1000).toFixed(1)),
  };
}

// #757 Drip Irrigation Flow
export function calcDripFlow(emitterCount: number, lphPerEmitter: number, durationMinutes: number):
  | {ok: true; totalFlowLph: number; totalLiters: number; totalM3: number}
  | {ok: false; error: string} {
  if (emitterCount <= 0 || lphPerEmitter <= 0 || durationMinutes < 0) {
    return {ok: false, error: 'Emitter count and L/h rate must be > 0; duration ≥ 0.'};
  }
  const totalFlowLph = emitterCount * lphPerEmitter;
  const totalLiters = totalFlowLph * (durationMinutes / 60);
  return {ok: true, totalFlowLph, totalLiters, totalM3: totalLiters / 1000};
}

// #758 Water Tank Capacity (Rectangular & Vertical Cylindrical & Horizontal Cylindrical)
export function calcWaterTankCapacity(params:
  | {shape: 'rect'; lengthM: number; widthM: number; heightM: number}
  | {shape: 'cyl_v'; radiusM: number; heightM: number}
  | {shape: 'cyl_h'; radiusM: number; lengthM: number; fillHeightM?: number}
): {ok: true; volumeM3: number; liters: number; usGallons: number} | {ok: false; error: string} {
  if (params.shape === 'rect') {
    if (params.lengthM <= 0 || params.widthM <= 0 || params.heightM <= 0) return {ok: false, error: 'All dimensions must be > 0 m.'};
    const m3 = params.lengthM * params.widthM * params.heightM;
    return {ok: true, volumeM3: m3, liters: m3 * 1000, usGallons: m3 * 264.172052};
  }
  if (params.shape === 'cyl_v') {
    if (params.radiusM <= 0 || params.heightM <= 0) return {ok: false, error: 'Radius and height must be > 0 m.'};
    const m3 = Math.PI * params.radiusM * params.radiusM * params.heightM;
    return {ok: true, volumeM3: m3, liters: m3 * 1000, usGallons: m3 * 264.172052};
  }
  const r = params.radiusM, L = params.lengthM;
  const h = params.fillHeightM ?? 2 * r;
  if (r <= 0 || L <= 0 || h < 0 || h > 2 * r) return {ok: false, error: 'Radius & length must be > 0, and fill depth between 0 and diameter (2R).'};
  const segArea = r * r * Math.acos((r - h) / r) - (r - h) * Math.sqrt(Math.max(0, 2 * r * h - h * h));
  const m3 = segArea * L;
  return {ok: true, volumeM3: m3, liters: m3 * 1000, usGallons: m3 * 264.172052};
}

// #759 Rainwater Harvesting
export function calcRainwaterHarvest(roofAreaM2: number, rainfallMm: number, runoffCoeff: number):
  | {ok: true; grossLiters: number; collectedLiters: number; collectedM3: number}
  | {ok: false; error: string} {
  if (roofAreaM2 <= 0 || rainfallMm < 0 || runoffCoeff <= 0 || runoffCoeff > 1) {
    return {ok: false, error: 'Roof area > 0, rainfall ≥ 0, runoff coefficient in (0, 1].'};
  }
  const grossLiters = roofAreaM2 * rainfallMm; // 1 mm over 1 m² = 1 L
  const collectedLiters = grossLiters * runoffCoeff;
  return {ok: true, grossLiters, collectedLiters, collectedM3: collectedLiters / 1000};
}

// #761 & #762 Crop Yield & Harvest Loss
export function calcCropYield(sampleAreaM2: number, sampleWeightKg: number, totalFieldHa: number):
  | {ok: true; kgPerHa: number; tonnesPerHa: number; projectedTotalKg: number; projectedTotalTonnes: number}
  | {ok: false; error: string} {
  if (sampleAreaM2 <= 0 || sampleWeightKg < 0 || totalFieldHa <= 0) {
    return {ok: false, error: 'Sample area and field area must be > 0; sample weight ≥ 0.'};
  }
  const kgPerM2 = sampleWeightKg / sampleAreaM2;
  const kgPerHa = kgPerM2 * 10000;
  const tonnesPerHa = kgPerHa / 1000;
  const projectedTotalKg = kgPerHa * totalFieldHa;
  return {ok: true, kgPerHa, tonnesPerHa, projectedTotalKg, projectedTotalTonnes: projectedTotalKg / 1000};
}

export function calcHarvestLoss(expectedQty: number, lostQty: number):
  | {ok: true; lossPct: number; netQty: number}
  | {ok: false; error: string} {
  if (expectedQty <= 0 || lostQty < 0 || lostQty > expectedQty) {
    return {ok: false, error: 'Expected quantity must be > 0 and lost quantity between 0 and expected.'};
  }
  return {ok: true, lossPct: (lostQty / expectedQty) * 100, netQty: expectedQty - lostQty};
}

// #763 Soil Bulk Density
export function calcSoilBulkDensity(dryMassG: number, volumeCm3: number):
  | {ok: true; gPerCm3: number; kgPerM3: number; estPorosityPct: number}
  | {ok: false; error: string} {
  if (dryMassG <= 0 || volumeCm3 <= 0) return {ok: false, error: 'Dry soil mass and core volume must be > 0.'};
  const gPerCm3 = dryMassG / volumeCm3;
  // Standard mineral particle density approximation 2.65 g/cm3 for educational porosity note
  const estPorosityPct = Math.max(0, Math.min(100, (1 - gPerCm3 / 2.65) * 100));
  return {ok: true, gPerCm3, kgPerM3: gPerCm3 * 1000, estPorosityPct};
}

// #765 Compost Mix Ratio
export function calcCompostMix(partsList: Array<{id: string; name: string; parts: number; cnRatio?: number}>, totalBatchKg: number):
  | {ok: true; items: Array<{id: string; name: string; parts: number; sharePct: number; qtyKg: number}>; weightedCnRatio: number | null}
  | {ok: false; error: string} {
  if (partsList.length === 0 || totalBatchKg <= 0) return {ok: false, error: 'Add materials and specify positive total batch quantity.'};
  const totalParts = partsList.reduce((s, p) => s + (p.parts > 0 ? p.parts : 0), 0);
  if (totalParts <= 0) return {ok: false, error: 'Total parts must be greater than zero.'};
  const items = partsList.map((p) => ({
    id: p.id,
    name: p.name,
    parts: p.parts,
    sharePct: (p.parts / totalParts) * 100,
    qtyKg: (p.parts / totalParts) * totalBatchKg,
  }));
  const allHaveCn = partsList.every((p) => typeof p.cnRatio === 'number' && p.cnRatio! > 0);
  const weightedCnRatio = allHaveCn
    ? partsList.reduce((s, p) => s + (p.parts / totalParts) * (p.cnRatio || 0), 0)
    : null;
  return {ok: true, items, weightedCnRatio};
}

// #767 & #768 Environmental Carbon Footprint & Transport Comparator (Explicit editable factors & references)
export interface EmissionFactorDef {
  id: string;
  label: string;
  unit: string;
  defaultFactorKgCo2ePerUnit: number;
  sourceNote: string;
}

export const DEFAULT_EMISSION_FACTORS: EmissionFactorDef[] = [
  {id: 'electricity', label: 'Grid Electricity', unit: 'kWh', defaultFactorKgCo2ePerUnit: 0.417, sourceNote: 'Editable placeholder (~IEA/EPA avg ~0.417 kg CO2e/kWh — update to local grid)'},
  {id: 'petrol_car', label: 'Passenger Car (Petrol)', unit: 'km', defaultFactorKgCo2ePerUnit: 0.171, sourceNote: 'DEFRA/UK Gov medium petrol car ~0.171 kg CO2e/km'},
  {id: 'diesel_car', label: 'Passenger Car (Diesel)', unit: 'km', defaultFactorKgCo2ePerUnit: 0.168, sourceNote: 'DEFRA/UK Gov medium diesel car ~0.168 kg CO2e/km'},
  {id: 'bus', label: 'Local Bus', unit: 'passenger-km', defaultFactorKgCo2ePerUnit: 0.096, sourceNote: 'DEFRA average local bus ~0.096 kg CO2e/passenger-km'},
  {id: 'rail', label: 'National / Intercity Rail', unit: 'passenger-km', defaultFactorKgCo2ePerUnit: 0.035, sourceNote: 'DEFRA national rail ~0.035 kg CO2e/passenger-km'},
  {id: 'flight_short', label: 'Short-Haul Flight', unit: 'passenger-km', defaultFactorKgCo2ePerUnit: 0.151, sourceNote: 'DEFRA short-haul economy excl. RF ~0.151 kg CO2e/pkm'},
  {id: 'natural_gas', label: 'Natural Gas', unit: 'm³', defaultFactorKgCo2ePerUnit: 2.02, sourceNote: 'Standard combustion factor ~2.02 kg CO2e/m³'},
];

export function calcTransportEmissionsCompare(distanceKm: number, passengers: number, factorKgPerPkm: number, modeType: 'per_vehicle' | 'per_passenger'):
  | {ok: true; totalKgCo2e: number; perPersonKgCo2e: number}
  | {ok: false; error: string} {
  if (distanceKm < 0 || passengers < 1 || factorKgPerPkm < 0) {
    return {ok: false, error: 'Distance and factor must be ≥ 0; passengers ≥ 1.'};
  }
  const totalKgCo2e = modeType === 'per_vehicle' ? distanceKm * factorKgPerPkm : distanceKm * passengers * factorKgPerPkm;
  const perPersonKgCo2e = totalKgCo2e / passengers;
  return {ok: true, totalKgCo2e, perPersonKgCo2e};
}
